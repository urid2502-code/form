import "server-only";
import { Buffer } from "node:buffer";
import { z } from "zod";
import { audit, type Db } from "@/lib/db";
import { REAL_USER, timingSafeEqualStr } from "@/lib/auth-token";
import { bearer, db, HttpError, json, rateLimit, requireSession, type Session } from "@/lib/server";
import { deleteAllData, ensureUser, exportAllData, getCheckin, getProfile, getSources, getUser, latestTargets, recentSyncRuns, saveCheckin, saveProfile, setLocale, setSource } from "@/lib/store";
import { createIngestToken, garminApiKey, ingestTokenInfo, removeGarminApiKey, revokeIngestToken, saveGarminApiKey, userForIngestToken } from "@/lib/connections";
import { GarminClient, GarminError } from "@/lib/integrations/garmin/client";
import { getToday, approveTargets } from "@/lib/today";
import { exerciseLibrary } from "@/lib/engine/plan-rules";
import { history, lastPerformance, saveWorkout, weekView, WorkoutSchema } from "@/lib/training";
import { progress, RANGES, type RangeKey } from "@/lib/progress";
import { activityDetail, records, weeklyReview } from "@/lib/analysis";
import { chatHistory, COACHES, sendChat, type ChatCoach } from "@/lib/coach-chat";
import { syncGarmin, importFitFile, importMyFitnessPal, ingestAppleHealth } from "@/lib/sync";
import { allFoodsLite, deleteMeal, getFood, listSavedMeals, logMeal, lookupBarcode, mealsForDate, recentFoods, resolveItems, saveFood, saveMealTemplate, searchFoods } from "@/lib/food/service";
import { parseMealText } from "@/lib/food/parse-text";
import { parseLabelText } from "@/lib/food/label";
import { parseMealWithAi, readLabel, recogniseMeal, visionProvider } from "@/lib/food/vision";
import { canUse, getAiSettings, monthSpend, recordUsage, saveAiSettings } from "@/lib/ai-usage";
import { aiConfig } from "@/lib/agents/provider";
import { plausible } from "@/lib/food/calc";
import { MODIFIERS, ProfileSchema } from "@/lib/types";
import { isDate, today } from "@/lib/dates";

export interface Ctx {
  req: Request;
  url: URL;
  /** Public base URL of this API, e.g. https://<ref>.supabase.co/functions/v1/api */
  apiBase: string;
}

type Handler = (c: Ctx) => Promise<Response>;

async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  return (await req.json().catch(() => ({}))) as T;
}

const authed = (fn: (c: Ctx, s: Session) => Promise<Response>): Handler => async (c) => fn(c, await requireSession(c.req));

// ---------- views for the static web app ----------

/** Garmin is pulled by the scheduled job (Supabase Cron) and again when the athlete opens the app, at most every 3 hours. */
const GARMIN_REFRESH_MS = 3 * 3600_000;

export async function refreshGarminIfStale(d: Db, s: Session): Promise<void> {
  if (s.isDemo || !(await garminApiKey(d, s.userId))) return;
  const last = (await recentSyncRuns(d, s.userId)).find((r) => r.provider === "garmin");
  if (last && Date.now() - new Date(last.started_at).getTime() < GARMIN_REFRESH_MS) return;
  await syncGarmin(d, s.userId).catch(() => undefined);
}

const me = authed(async (_c, s) => {
  const d = await db();
  const [user, { profile, exists }, sources, targets] = await Promise.all([getUser(d, s.userId), getProfile(d, s.userId), getSources(d, s.userId), latestTargets(d, s.userId)]);
  const alerts = (!exists && !s.isDemo ? 1 : 0) + (targets.some((t) => t.origin === "form" && t.status === "proposed") ? 1 : 0) + sources.filter((x) => x.status === "error").length;
  return json({ isDemo: s.isDemo, locale: user?.locale === "en" ? "en" : "he", name: exists ? profile.name : null, alerts });
});

const todayView = authed(async (_c, s) => {
  const d = await db();
  await refreshGarminIfStale(d, s);
  const [view, { exists }] = await Promise.all([getToday(d, s.userId), getProfile(d, s.userId)]);
  return json({ isDemo: s.isDemo, view, profileExists: exists });
});

const nutritionView = authed(async (_c, s) => {
  const d = await db();
  const view = await getToday(d, s.userId);
  return json({ isDemo: s.isDemo, view, formMeals: await mealsForDate(d, s.userId, view.ctx.date) });
});

const devicesView = authed(async ({ apiBase }, s) => {
  const d = await db();
  const [user, sources, runs, garminKey, ingest, nutritionApps] = await Promise.all([
    getUser(d, s.userId), getSources(d, s.userId), recentSyncRuns(d, s.userId), garminApiKey(d, s.userId), ingestTokenInfo(d, s.userId), nutritionVia(d, s.userId),
  ]);
  return json({
    isDemo: s.isDemo,
    locale: user?.locale === "en" ? "en" : "he",
    sources, runs,
    garminKey: s.isDemo ? true : Boolean(garminKey),
    ingest: s.isDemo ? { env: false, createdAt: null } : ingest,
    ingestUrl: `${apiBase}/ingest/apple-health`,
    nutritionApps,
  });
});

/**
 * MyFitnessPal has no public API. Its diary reaches FORM through the apps it syncs with:
 * Apple Health (nutrition) and Garmin Connect (food log). This reports where it was last seen.
 */
async function nutritionVia(d: Db, userId: string) {
  const rows = await d.query<{ source: string; name: string | null; date: string }>(
    `select source, name, max(date)::text as date from nutrition_entries
     where user_id = $1 and source in ('apple_health', 'garmin') and kcal is not null and date > current_date - 30
     group by source, name order by 3 desc limit 10`,
    [userId],
  );
  return rows.map((r) => ({ source: r.source, app: r.name, lastDate: r.date }));
}

// ---------- connections (Integrations screen) ----------

const GarminConnect = z.object({ apiKey: z.string().trim().min(16).max(600) });

/** Saves the Garmin Personal API key after Garmin accepts it, then runs the first sync (6 weeks, for baselines). */
const garminConnect = authed(async ({ req }, s) => {
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  rateLimit("garmin-connect:" + s.userId, 5, 10 * 60_000);
  const parsed = GarminConnect.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "invalid_key");
  const d = await db();
  const client = new GarminClient(d, s.userId, parsed.data.apiKey);
  try {
    await client.heartRateZones();
  } catch (e) {
    if (e instanceof GarminError && (e.status === 400 || e.status === 401 || e.status === 403)) throw new HttpError(400, "garmin_key_rejected");
    throw new HttpError(502, "garmin_unavailable");
  }
  await saveGarminApiKey(d, s.userId, parsed.data.apiKey);
  await audit(d, s.userId, "connect.garmin");
  const out = await syncGarmin(d, s.userId, { days: 42 });
  return json({ ok: true, sync: { status: out.status, records: out.records } });
});

const garminDisconnect = authed(async (_c, s) => {
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  const d = await db();
  await removeGarminApiKey(d, s.userId);
  await setSource(d, s.userId, "garmin", "not_connected", { error: null });
  await audit(d, s.userId, "disconnect.garmin");
  return json({ ok: true });
});

/** A new Apple Health upload token. Shown once; creating a new one revokes the previous token. */
const appleHealthToken = authed(async ({ apiBase }, s) => {
  if (s.isDemo || s.userId !== REAL_USER) throw new HttpError(400, "demo_mode");
  const d = await db();
  const token = await createIngestToken(d, s.userId);
  await audit(d, s.userId, "connect.apple_health");
  return json({ token, url: `${apiBase}/ingest/apple-health` });
});

const appleHealthRevoke = authed(async (_c, s) => {
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  const d = await db();
  await revokeIngestToken(d, s.userId);
  await setSource(d, s.userId, "apple_health", "not_connected", { error: null });
  await audit(d, s.userId, "disconnect.apple_health");
  return json({ ok: true });
});

const profileView = authed(async (_c, s) => {
  const d = await db();
  const [{ profile }, user, ai, spent] = await Promise.all([getProfile(d, s.userId), getUser(d, s.userId), getAiSettings(d, s.userId), monthSpend(d, s.userId)]);
  return json({
    isDemo: s.isDemo,
    profile,
    locale: user?.locale === "en" ? "en" : "he",
    ai,
    spent: Math.round(spent * 100) / 100,
    configured: { coaching: Boolean(aiConfig()), vision: Boolean(visionProvider()) },
  });
});

// ---------- machine endpoints ----------

/** Scheduled sync (Supabase Cron, every 3 hours): pull Garmin, then refresh the day's plan. "Authorization: Bearer <CRON_SECRET>". */
const cronDaily: Handler = async ({ req }) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(503, "CRON_SECRET is not set");
  if (!timingSafeEqualStr(bearer(req) ?? "", secret)) throw new HttpError(401, "unauthorized");
  const d = await db();
  const garmin = await syncGarmin(d, REAL_USER);
  const view = await getToday(d, REAL_USER);
  return json({ garmin: { status: garmin.status, records: garmin.records }, plan: { engine: view.result.engine, note: view.result.engineNote } });
};

/** Apple Health data from the athlete's iPhone. "Authorization: Bearer <token from the Integrations screen>". Writes only to the real account. */
const appleHealth: Handler = async ({ req }) => {
  rateLimit("ingest", 60, 60 * 60_000);
  const d = await db();
  const userId = await userForIngestToken(d, bearer(req) ?? req.headers.get("x-form-token") ?? "");
  if (!userId) throw new HttpError(401, "unauthorized");
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 15 * 1024 * 1024) throw new HttpError(413, "payload_too_large");
  const body = await req.json().catch(() => null);
  if (!body) throw new HttpError(400, "invalid_json");
  const out = await ingestAppleHealth(d, userId, body);
  return json(out, out.status === "error" ? 422 : 200);
};

// ---------- data ----------

const dataDelete = authed(async ({ req }, s) => {
  const { confirm } = await readJson<{ confirm?: string }>(req);
  if (confirm !== "DELETE") throw new HttpError(400, "confirmation_required");
  const d = await db();
  await deleteAllData(d, s.userId);
  await ensureUser(d, s.userId, s.isDemo);
  await audit(d, s.userId, "data.delete_all");
  return json({ ok: true });
});

const dataExport = authed(async (_c, s) => {
  const d = await db();
  const data = await exportAllData(d, s.userId);
  await audit(d, s.userId, "data.export");
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="form-export-${new Date().toISOString().slice(0, 10)}.json"` },
  });
});

// ---------- food ----------

const barcode = authed(async ({ url }, s) => {
  rateLimit("barcode:" + s.userId, 60, 60_000);
  const code = url.searchParams.get("code") ?? "";
  if (!/^\d{6,14}$/.test(code)) throw new HttpError(400, "bad_barcode");
  return json(await lookupBarcode(await db(), s.userId, code));
});

/**
 * Nutrition label -> per-100 g values.
 * JSON { ocrText } : free path, text from on-device OCR parsed deterministically.
 * multipart image   : AI reading, only if the athlete enabled it (used when on-device OCR could not read the label).
 */
const label = authed(async ({ req }, s) => {
  rateLimit("label:" + s.userId, 30, 60 * 60_000);
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const { ocrText } = await readJson<{ ocrText?: string }>(req);
    if (typeof ocrText !== "string" || ocrText.length > 8000) throw new HttpError(400, "bad_text");
    return json({ method: "ocr", ...parseLabelText(ocrText) });
  }
  const d = await db();
  const provider = visionProvider();
  const gate = await canUse(d, s.userId, "label", Boolean(provider));
  if (!gate.allowed || !provider) return json({ error: "ai_" + (gate.allowed ? "not_configured" : gate.reason) }, 409);
  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File) || file.size > 6 * 1024 * 1024) throw new HttpError(400, "bad_image");
  const r = await readLabel(provider, { mime: file.type, b64: Buffer.from(await file.arrayBuffer()).toString("base64") }, (u) => recordUsage(d, s.userId, "label", u));
  let p = r.per100;
  let basis: "per_100g" | "per_serving_converted" | "unknown" = "per_100g";
  if (r.columns === "per_serving_only" && r.per_serving && r.serving_g) {
    const k = 100 / r.serving_g;
    p = { kcal: (r.per_serving.kcal ?? 0) * k, protein: (r.per_serving.protein ?? 0) * k, carbs: (r.per_serving.carbs ?? 0) * k, fat: (r.per_serving.fat ?? 0) * k, fiber: null, sugar: null, sodium_mg: null };
    basis = "per_serving_converted";
  }
  if (p.kcal === null || p.protein === null || p.carbs === null || p.fat === null) {
    return json({ method: "ai", per100: null, servingG: r.serving_g, basis: "unknown", found: [], warnings: ["missing_core_values"], productName: r.product_name });
  }
  const per100 = { kcal_100: Math.round(p.kcal), protein_100: p.protein, carbs_100: p.carbs, fat_100: p.fat, fiber_100: p.fiber, sugar_100: p.sugar, sodium_mg_100: p.sodium_mg };
  const check = plausible(per100);
  return json({ method: "ai", per100, servingG: r.serving_g, basis, found: [], warnings: check.ok ? [] : [check.reason], productName: r.product_name });
});

const LogBody = z.object({
  date: z.string().optional(),
  meal: z.enum(["breakfast", "lunch", "dinner", "snacks"]),
  method: z.enum(["photo", "barcode", "label", "voice", "text", "search", "saved"]),
  items: z.array(z.object({ foodId: z.number().int().positive(), grams: z.number().positive().max(5000), estimated: z.boolean().optional() })).min(1).max(20),
});

const logGet = authed(async ({ url }, s) => {
  const d = await db();
  const user = await getUser(d, s.userId);
  const date = url.searchParams.get("date");
  return json({ meals: await mealsForDate(d, s.userId, isDate(date) ? date : today(user?.timezone)) });
});

/** Saves a confirmed meal. The plan and nutrition targets recalculate on the next view. */
const logPost = authed(async ({ req }, s) => {
  const parsed = LogBody.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  const user = await getUser(d, s.userId);
  const date = parsed.data.date && isDate(parsed.data.date) ? parsed.data.date : today(user?.timezone);
  return json(await logMeal(d, s.userId, { ...parsed.data, date }));
});

const logDelete = authed(async ({ url }, s) => {
  const id = url.searchParams.get("mealId") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, "bad_id");
  await deleteMeal(await db(), s.userId, id);
  return json({ ok: true });
});

/** Typed or spoken meal -> items. Free rules parser first; AI only if enabled and something was not understood. */
const parse = authed(async ({ req }, s) => {
  rateLimit("parse:" + s.userId, 40, 60_000);
  const { text } = await readJson<{ text?: string }>(req);
  if (typeof text !== "string" || !text.trim() || text.length > 600) throw new HttpError(400, "bad_text");
  const d = await db();
  const foods = await allFoodsLite(d, s.userId);
  const parsed = parseMealText(text, foods);
  let usedAi = false;
  let items = parsed.map((p) => ({ text: p.text, foodId: p.foodId, grams: p.grams, estimated: p.estimated }));
  if (parsed.some((p) => p.foodId === null)) {
    const provider = visionProvider();
    const gate = await canUse(d, s.userId, "text_parse", Boolean(provider));
    if (gate.allowed && provider) {
      try {
        const ai = await parseMealWithAi(provider, text, (u) => recordUsage(d, s.userId, "text_parse", u));
        items = ai.items.map((i) => ({ text: i.name_he || i.name_en, foodId: null, grams: i.grams, estimated: !i.grams_from_user, name_en: i.name_en, name_he: i.name_he }));
        usedAi = true;
      } catch { /* keep the rules result */ }
    }
  }
  return json({ items: await resolveItems(d, s.userId, items), usedAi });
});

/** Meal photo -> foods with gram ranges (AI), then deterministic nutrition from the database. */
const photo = authed(async ({ req }, s) => {
  rateLimit("photo:" + s.userId, 20, 60 * 60_000);
  const d = await db();
  const provider = visionProvider();
  const gate = await canUse(d, s.userId, "meal_photo", Boolean(provider));
  if (!gate.allowed || !provider) return json({ error: "ai_" + (gate.allowed ? "not_configured" : gate.reason) }, 409);
  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File)) throw new HttpError(400, "no_image");
  if (file.size > 6 * 1024 * 1024) throw new HttpError(413, "image_too_large");
  const mime = file.type;
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) throw new HttpError(415, "unsupported_image");
  const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const user = await getUser(d, s.userId);
  // The photo is sent to the AI provider and not stored by FORM.
  const rec = await recogniseMeal(provider, { mime, b64 }, user?.locale === "en" ? "en" : "he", (u) => recordUsage(d, s.userId, "meal_photo", u));
  const items = await resolveItems(d, s.userId, rec.items.map((i) => ({
    name_en: i.name_en, name_he: i.name_he, grams: Math.round(i.grams), gramsLow: Math.round(i.grams_low), gramsHigh: Math.round(i.grams_high), hidden: i.hidden, estimated: true,
  })));
  return json({ items, notes: rec.notes, provider });
});

const ProductBody = z.object({
  name: z.string().min(1).max(120),
  brand: z.string().max(80).nullable().optional(),
  barcode: z.string().regex(/^\d{6,14}$/).nullable().optional(),
  kcal_100: z.number().min(0).max(900),
  protein_100: z.number().min(0).max(100),
  carbs_100: z.number().min(0).max(100),
  fat_100: z.number().min(0).max(100),
  fiber_100: z.number().min(0).max(100).nullable().optional(),
  sugar_100: z.number().min(0).max(100).nullable().optional(),
  sodium_mg_100: z.number().min(0).max(40000).nullable().optional(),
  serving_g: z.number().min(1).max(2000).nullable().optional(),
  source: z.enum(["label", "user", "openfoodfacts"]).default("label"),
});

/** Saves a product the athlete confirmed (from a label or typed in) to their personal food database. */
const product = authed(async ({ req }, s) => {
  const parsed = ProductBody.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const b = parsed.data;
  const check = plausible(b);
  if (!check.ok) throw new HttpError(422, "implausible_values:" + check.reason);
  const he = /[\u0590-\u05FF]/.test(b.name);
  const d = await db();
  const id = await saveFood(d, s.userId, {
    name_en: he ? null : b.name, name_he: he ? b.name : null, brand: b.brand ?? null, barcode: b.barcode ?? null,
    kcal_100: b.kcal_100, protein_100: b.protein_100, carbs_100: b.carbs_100, fat_100: b.fat_100,
    fiber_100: b.fiber_100 ?? null, sugar_100: b.sugar_100 ?? null, sodium_mg_100: b.sodium_mg_100 ?? null,
    serving_g: b.serving_g ?? null, serving_label: b.serving_g ? `${b.serving_g} g` : null, source: b.source, verified: true,
  });
  return json({ food: await getFood(d, s.userId, id) });
});

const SavedBody = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(["meal", "recipe"]).default("meal"),
  servings: z.number().min(1).max(20).default(1),
  items: z.array(z.object({ foodId: z.number().int().positive(), grams: z.number().positive().max(5000), name: z.string().max(80) })).min(1).max(30),
});

const savedGet = authed(async (_c, s) => json({ saved: await listSavedMeals(await db(), s.userId) }));

const savedPost = authed(async ({ req }, s) => {
  const parsed = SavedBody.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const b = parsed.data;
  return json({ id: await saveMealTemplate(await db(), s.userId, b.name, b.items, b.kind, b.servings) });
});

const search = authed(async ({ url }, s) => {
  const q = url.searchParams.get("q")?.slice(0, 60) ?? "";
  const d = await db();
  if (!q.trim()) return json({ local: await recentFoods(d, s.userId), usda: [], saved: await listSavedMeals(d, s.userId) });
  return json({ ...(await searchFoods(d, s.userId, q)), saved: [] });
});

// ---------- imports and sync ----------

async function uploadedFiles(req: Request, s: Session): Promise<File[]> {
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) throw new HttpError(400, "no_files");
  return files;
}

const importFit = authed(async ({ req }, s) => {
  const files = await uploadedFiles(req, s);
  const d = await db();
  const results = [];
  for (const f of files.slice(0, 20)) {
    if (f.size > 10 * 1024 * 1024) continue;
    results.push(await importFitFile(d, s.userId, Buffer.from(await f.arrayBuffer()), f.name));
  }
  return json({ results });
});

/** MyFitnessPal Premium export: upload "Nutrition Summary" and/or "Progress" CSV files. */
const importMfp = authed(async ({ req }, s) => {
  const files = await uploadedFiles(req, s);
  const d = await db();
  const results = [];
  for (const f of files.slice(0, 5)) {
    if (f.size > 20 * 1024 * 1024) { results.push({ provider: "myfitnesspal", status: "error", records: 0, message: `${f.name}: too large` }); continue; }
    results.push(await importMyFitnessPal(d, s.userId, await f.text(), f.name));
  }
  return json({ results });
});

const garminSync = authed(async (_c, s) => {
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  rateLimit("garmin:" + s.userId, 6, 10 * 60_000);
  const out = await syncGarmin(await db(), s.userId);
  return json(out, out.status === "error" ? 502 : 200);
});

// ---------- settings and plan ----------

const locale = authed(async ({ req }, s) => {
  const { locale: l } = await readJson<{ locale?: string }>(req);
  if (l !== "he" && l !== "en") throw new HttpError(400, "bad_locale");
  await setLocale(await db(), s.userId, l);
  return json({ ok: true });
});

const Scale = z.number().int().min(1).max(5).nullable().optional();
const PlanBody = z.object({
  modifiers: z.array(z.enum(MODIFIERS)).max(6).optional(),
  energy: Scale,
  soreness: Scale,
  stress: Scale,
  motivation: Scale,
  sleepQuality: Scale,
  timeMin: z.number().int().min(10).max(240).nullable().optional(),
  painOrIllness: z.boolean().optional(),
  force: z.boolean().default(false),
});

/**
 * Saves today's check-in and/or modifiers and recalculates the plan immediately.
 * Fields left out keep their saved value, so the one-tap check-in and "Adjust today" don't overwrite each other.
 */
const plan = authed(async ({ req }, s) => {
  rateLimit("plan:" + s.userId, 30, 60_000);
  const parsed = PlanBody.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  const user = await getUser(d, s.userId);
  const date = today(user?.timezone);
  const b = parsed.data;
  const prev = await getCheckin(d, s.userId, date);
  const pick = <K extends keyof typeof b>(k: K, fallback: unknown) => (b[k] !== undefined ? b[k] : fallback);
  // Contradictory choices: the last one wins.
  const raw = b.modifiers ?? prev?.modifiers ?? [];
  const mods = raw.filter((m, i, arr) => !(m === "only_run" && arr.includes("only_lift") && arr.indexOf("only_lift") > i) && !(m === "only_lift" && arr.includes("only_run") && arr.indexOf("only_run") > i));
  await saveCheckin(d, s.userId, date, {
    modifiers: mods,
    energy: pick("energy", prev?.energy ?? null) as number | null,
    soreness: pick("soreness", prev?.soreness ?? null) as number | null,
    stress: pick("stress", prev?.stress ?? null) as number | null,
    motivation: pick("motivation", prev?.motivation ?? null) as number | null,
    sleepQuality: pick("sleepQuality", prev?.sleepQuality ?? null) as number | null,
    timeMin: pick("timeMin", prev?.timeMin ?? null) as number | null,
    painOrIllness: (pick("painOrIllness", prev?.painOrIllness ?? false) as boolean) ?? false,
  });
  const view = await getToday(d, s.userId, { force: b.force });
  return json({ ok: true, engine: view.result.engine, engineNote: view.result.engineNote });
});

const checkinGet = authed(async (_c, s) => {
  const d = await db();
  const user = await getUser(d, s.userId);
  return json({ checkin: await getCheckin(d, s.userId, today(user?.timezone)) });
});

// ---------- train ----------

const trainView = authed(async (_c, s) => {
  const d = await db();
  const view = await getToday(d, s.userId);
  const { ctx } = view;
  const [week, past] = await Promise.all([weekView(d, s.userId, ctx.profile, ctx.date, ctx.locale), history(d, s.userId, ctx.date)]);
  return json({
    isDemo: s.isDemo, locale: ctx.locale, date: ctx.date,
    sessions: view.result.plan.sessions, headline: view.result.plan.headline,
    modifiers: ctx.modifiers, pain: Boolean(ctx.checkin?.painOrIllness),
    week, history: past, library: exerciseLibrary(ctx.locale),
  });
});

/** One of today's sessions, with what was lifted last time for each exercise. */
const sessionView = authed(async ({ url }, s) => {
  const d = await db();
  const view = await getToday(d, s.userId);
  const i = Number(url.searchParams.get("i") ?? 0);
  const session = view.result.plan.sessions[i];
  if (!session) throw new HttpError(404, "no_session");
  const last = session.kind === "strength" ? await lastPerformance(d, s.userId, session.exercises.map((e) => e.name)) : {};
  return json({ isDemo: s.isDemo, locale: view.ctx.locale, date: view.ctx.date, index: i, session, last, zones: view.ctx.zones });
});

const workoutPost = authed(async ({ req }, s) => {
  const parsed = WorkoutSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  const out = await saveWorkout(d, s.userId, parsed.data);
  await audit(d, s.userId, "workout.save", { sets: out.sets });
  return json({ ok: true, ...out });
});

// ---------- progress ----------

const progressView = authed(async ({ url }, s) => {
  const d = await db();
  const user = await getUser(d, s.userId);
  const r = url.searchParams.get("range") ?? "30d";
  const range = (r in RANGES ? r : "30d") as RangeKey;
  const { profile } = await getProfile(d, s.userId);
  const goals = { goals: profile.goals, raceDistanceKm: profile.raceDistanceKm ?? null, raceDate: profile.raceDate ?? null };
  return json({ isDemo: s.isDemo, locale: user?.locale === "en" ? "en" : "he", goals, ...(await progress(d, s.userId, today(user?.timezone), range)) });
});

/** One imported activity: what Garmin/Apple Health recorded, plus a comparison with similar past runs. */
const activityView = authed(async ({ url }, s) => {
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "bad_id");
  const d = await db();
  const user = await getUser(d, s.userId);
  const detail = await activityDetail(d, s.userId, id);
  if (!detail) throw new HttpError(404, "not_found");
  return json({ isDemo: s.isDemo, locale: user?.locale === "en" ? "en" : "he", ...detail });
});

const recordsView = authed(async (_c, s) => {
  const d = await db();
  const user = await getUser(d, s.userId);
  return json({ isDemo: s.isDemo, locale: user?.locale === "en" ? "en" : "he", ...(await records(d, s.userId, today(user?.timezone))) });
});

const weeklyView = authed(async (_c, s) => {
  const d = await db();
  const [user, { profile }] = await Promise.all([getUser(d, s.userId), getProfile(d, s.userId)]);
  const locale = user?.locale === "en" ? "en" : "he";
  return json({ isDemo: s.isDemo, locale, ...(await weeklyReview(d, s.userId, profile, today(user?.timezone), locale)) });
});

// ---------- coaches ----------

const coachesView = authed(async (_c, s) => {
  const d = await db();
  const view = await getToday(d, s.userId);
  return json({
    isDemo: s.isDemo, locale: view.ctx.locale,
    coachMessage: view.result.plan.coachMessage, headline: view.result.plan.headline,
    notes: view.result.plan.specialistNotes, engine: view.result.engine, engineNote: view.result.engineNote,
    chatAvailable: Boolean(aiConfig()),
  });
});

const chatGet = authed(async ({ url }, s) => {
  const coach = url.searchParams.get("coach") as ChatCoach;
  if (!COACHES.includes(coach)) throw new HttpError(400, "bad_coach");
  const d = await db();
  const user = await getUser(d, s.userId);
  return json({ isDemo: s.isDemo, locale: user?.locale === "en" ? "en" : "he", messages: await chatHistory(d, s.userId, coach), chatAvailable: Boolean(aiConfig()) });
});

const chatPost = authed(async ({ req }, s) => {
  rateLimit("chat:" + s.userId, 20, 60_000);
  const { coach, text } = await readJson<{ coach?: string; text?: string }>(req);
  if (!COACHES.includes(coach as ChatCoach)) throw new HttpError(400, "bad_coach");
  if (typeof text !== "string" || !text.trim() || text.length > 1000) throw new HttpError(400, "bad_text");
  const d = await db();
  const out = await sendChat(d, s.userId, coach as ChatCoach, text.trim(), await getToday(d, s.userId));
  return json(out, out.ok ? 200 : 409);
});

// ---------- notifications ----------

/** Things that need the athlete: real states only (no engagement nudges). */
const notificationsView = authed(async (_c, s) => {
  const d = await db();
  const [{ exists }, sources, targets] = await Promise.all([getProfile(d, s.userId), getSources(d, s.userId), latestTargets(d, s.userId)]);
  const items: { kind: string; provider?: string; detail?: string | null; kcal?: number }[] = [];
  if (!exists && !s.isDemo) items.push({ kind: "onboarding" });
  const proposed = targets.find((t) => t.origin === "form" && t.status === "proposed");
  if (proposed) items.push({ kind: "targets", kcal: Number(proposed.kcal) });
  for (const src of sources) if (src.status === "error") items.push({ kind: "sync_error", provider: src.provider, detail: src.last_error });
  return json({ isDemo: s.isDemo, items });
});

const profileGet = authed(async (_c, s) => json(await getProfile(await db(), s.userId)));

const profilePost = authed(async ({ req }, s) => {
  const parsed = ProfileSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "invalid_profile: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  const d = await db();
  await saveProfile(d, s.userId, parsed.data);
  await audit(d, s.userId, "profile.update");
  return json({ ok: true });
});

const AiBody = z.object({
  coaching: z.boolean(), mealPhoto: z.boolean(), labelAi: z.boolean(), textParse: z.boolean(),
  monthlyLimitUsd: z.number().min(0).max(200),
});

const aiGet = authed(async (_c, s) => {
  const d = await db();
  return json({
    settings: await getAiSettings(d, s.userId),
    spentThisMonthUsd: Math.round((await monthSpend(d, s.userId)) * 100) / 100,
    configured: { coaching: Boolean(aiConfig()), vision: visionProvider(), usda: Boolean(process.env.USDA_FDC_API_KEY) },
  });
});

const aiPost = authed(async ({ req }, s) => {
  const parsed = AiBody.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  await saveAiSettings(d, s.userId, parsed.data);
  await audit(d, s.userId, "settings.ai", parsed.data);
  return json({ ok: true });
});

const targetsApprove = authed(async (_c, s) => {
  const d = await db();
  const ok = await approveTargets(d, s.userId);
  if (ok) await audit(d, s.userId, "targets.approve");
  return json({ ok });
});

/** "METHOD /path" -> handler. Paths are relative to the API base. */
export const ROUTES: Record<string, Handler> = {
  "GET /me": me,
  "GET /view/today": todayView,
  "GET /view/train": trainView,
  "GET /view/session": sessionView,
  "POST /workouts": workoutPost,
  "GET /view/progress": progressView,
  "GET /view/activity": activityView,
  "GET /view/records": recordsView,
  "GET /view/weekly": weeklyView,
  "GET /view/coaches": coachesView,
  "GET /coaches/chat": chatGet,
  "POST /coaches/chat": chatPost,
  "GET /view/notifications": notificationsView,
  "GET /checkin": checkinGet,
  "GET /view/nutrition": nutritionView,
  "GET /view/devices": devicesView,
  "GET /view/profile": profileView,
  "GET /cron/daily": cronDaily,
  "POST /ingest/apple-health": appleHealth,
  "POST /data/delete": dataDelete,
  "GET /data/export": dataExport,
  "GET /food/barcode": barcode,
  "POST /food/label": label,
  "GET /food/log": logGet,
  "POST /food/log": logPost,
  "DELETE /food/log": logDelete,
  "POST /food/parse": parse,
  "POST /food/photo": photo,
  "POST /food/product": product,
  "GET /food/saved": savedGet,
  "POST /food/saved": savedPost,
  "GET /food/search": search,
  "POST /import/fit": importFit,
  "POST /import/mfp": importMfp,
  "POST /locale": locale,
  "POST /plan": plan,
  "GET /profile": profileGet,
  "POST /profile": profilePost,
  "GET /settings/ai": aiGet,
  "POST /settings/ai": aiPost,
  "POST /sync/garmin": garminSync,
  "POST /connect/garmin": garminConnect,
  "DELETE /connect/garmin": garminDisconnect,
  "POST /connect/apple-health": appleHealthToken,
  "DELETE /connect/apple-health": appleHealthRevoke,
  "POST /targets/approve": targetsApprove,
};
