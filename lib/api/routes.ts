import "server-only";
import { Buffer } from "node:buffer";
import { z } from "zod";
import { audit } from "@/lib/db";
import { REAL_USER, signSession, timingSafeEqualStr } from "@/lib/auth-token";
import { bearer, db, HttpError, json, rateLimit, requireSession, type Session } from "@/lib/server";
import { deleteAllData, ensureUser, exportAllData, getProfile, getSources, getUser, recentSyncRuns, saveCheckin, saveProfile, setLocale } from "@/lib/store";
import { getToday, approveTargets } from "@/lib/today";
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

// ---------- auth ----------

const login: Handler = async ({ req }) => {
  rateLimit("login:" + (req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local"), 10, 15 * 60_000);
  const { password } = await readJson<{ password?: string }>(req);
  const expected = process.env.APP_PASSWORD;
  if (!expected) throw new HttpError(503, "APP_PASSWORD is not set");
  if (typeof password !== "string" || !timingSafeEqualStr(password, expected)) throw new HttpError(401, "wrong_password");
  return json({ ok: true, token: await signSession(REAL_USER) });
};

// ---------- views for the static web app ----------

const me = authed(async (_c, s) => {
  const user = await getUser(await db(), s.userId);
  return json({ isDemo: s.isDemo, locale: user?.locale === "en" ? "en" : "he" });
});

const todayView = authed(async (_c, s) => json({ isDemo: s.isDemo, view: await getToday(await db(), s.userId) }));

const nutritionView = authed(async (_c, s) => {
  const d = await db();
  const view = await getToday(d, s.userId);
  return json({ isDemo: s.isDemo, view, formMeals: await mealsForDate(d, s.userId, view.ctx.date) });
});

const devicesView = authed(async ({ apiBase }, s) => {
  const d = await db();
  const [user, sources, runs] = await Promise.all([getUser(d, s.userId), getSources(d, s.userId), recentSyncRuns(d, s.userId)]);
  return json({
    isDemo: s.isDemo,
    locale: user?.locale === "en" ? "en" : "he",
    sources, runs,
    garminKey: Boolean(process.env.GARMIN_PERSONAL_API_KEY),
    ingestReady: Boolean(process.env.INGEST_TOKEN),
    ingestUrl: `${apiBase}/ingest/apple-health`,
  });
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

/** Morning job (GitHub Actions schedule): pull Garmin, then build the day's plan. "Authorization: Bearer <CRON_SECRET>". */
const cronDaily: Handler = async ({ req }) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(503, "CRON_SECRET is not set");
  if (!timingSafeEqualStr(bearer(req) ?? "", secret)) throw new HttpError(401, "unauthorized");
  const d = await db();
  const garmin = await syncGarmin(d, REAL_USER);
  const view = await getToday(d, REAL_USER);
  return json({ garmin: { status: garmin.status, records: garmin.records }, plan: { engine: view.result.engine, note: view.result.engineNote } });
};

/** Apple Health data from the athlete's iPhone. "Authorization: Bearer <INGEST_TOKEN>". Writes only to the real account. */
const appleHealth: Handler = async ({ req }) => {
  const token = process.env.INGEST_TOKEN;
  if (!token || token.length < 24) throw new HttpError(503, "INGEST_TOKEN is not set");
  const given = bearer(req) ?? req.headers.get("x-form-token") ?? "";
  if (!timingSafeEqualStr(given, token)) throw new HttpError(401, "unauthorized");
  rateLimit("ingest", 60, 60 * 60_000);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 15 * 1024 * 1024) throw new HttpError(413, "payload_too_large");
  const body = await req.json().catch(() => null);
  if (!body) throw new HttpError(400, "invalid_json");
  const out = await ingestAppleHealth(await db(), REAL_USER, body);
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

const PlanBody = z.object({
  modifiers: z.array(z.enum(MODIFIERS)).max(6).default([]),
  energy: z.number().int().min(1).max(5).nullable().optional(),
  soreness: z.number().int().min(1).max(5).nullable().optional(),
  painOrIllness: z.boolean().default(false),
  force: z.boolean().default(false),
});

/** Saves today's check-in / modifiers and recalculates the plan immediately. */
const plan = authed(async ({ req }, s) => {
  rateLimit("plan:" + s.userId, 30, 60_000);
  const parsed = PlanBody.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  const user = await getUser(d, s.userId);
  const date = today(user?.timezone);
  const b = parsed.data;
  // Contradictory choices: the last one wins.
  const mods = b.modifiers.filter((m, i, arr) => !(m === "only_run" && arr.includes("only_lift") && arr.indexOf("only_lift") > i) && !(m === "only_lift" && arr.includes("only_run") && arr.indexOf("only_run") > i));
  await saveCheckin(d, s.userId, date, { modifiers: mods, energy: b.energy ?? null, soreness: b.soreness ?? null, painOrIllness: b.painOrIllness });
  const view = await getToday(d, s.userId, { force: b.force });
  return json({ ok: true, engine: view.result.engine, engineNote: view.result.engineNote });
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
  "POST /auth/login": login,
  "POST /auth/logout": async () => json({ ok: true }),
  "GET /me": me,
  "GET /view/today": todayView,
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
  "POST /targets/approve": targetsApprove,
};
