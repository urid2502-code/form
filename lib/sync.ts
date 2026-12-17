import "server-only";
import type { Db } from "@/lib/db";
import { audit } from "@/lib/db";
import { addDays, today } from "@/lib/dates";
import { GarminClient, GarminError } from "@/lib/integrations/garmin/client";
import * as G from "@/lib/integrations/garmin/mapper";
import { parseAppleHealth } from "@/lib/integrations/applehealth";
import { parseMfpExport } from "@/lib/integrations/myfitnesspal";
import { parseFit } from "@/lib/integrations/fit";
import {
  finishSyncRun, getSources, getUser, kvSet, saveRaw, setSource, startSyncRun, upsertActivities, upsertMetrics, upsertNutrition,
} from "@/lib/store";

/** Health Data Intelligence agent, collection side: pull, store raw, normalise, deduplicate. */

export interface SyncOutcome {
  provider: string;
  status: "ok" | "partial" | "error" | "not_configured";
  records: number;
  message?: string;
  details?: Record<string, number>;
}

export async function syncGarmin(db: Db, userId: string, opts: { days?: number; client?: GarminClient } = {}): Promise<SyncOutcome> {
  const client = opts.client ?? await GarminClient.forUser(db, userId);
  if (!client) {
    await setSource(db, userId, "garmin", "not_connected", { error: null });
    return { provider: "garmin", status: "not_configured", records: 0, message: "Garmin is not connected" };
  }
  const user = await getUser(db, userId);
  const tz = user?.timezone ?? "Asia/Jerusalem";
  const sources = await getSources(db, userId);
  const neverSynced = !sources.find((s) => s.provider === "garmin")?.last_sync_at;
  const days = opts.days ?? (neverSynced ? 42 : 4); // first sync builds the 28-day baselines
  const end = today(tz);
  const start = addDays(end, -(days - 1));
  const run = await startSyncRun(db, userId, "garmin");
  const details: Record<string, number> = {};
  const errors: string[] = [];

  const step = async (name: string, fn: () => Promise<number>) => {
    try { details[name] = await fn(); }
    catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : "failed"}`);
      if (e instanceof GarminError && (e.status === 401 || e.status === 403) && name === "summaries") throw e;
    }
  };

  try {
    await step("summaries", async () => {
      const p = await client.dailySummaries(start, end);
      await saveRaw(db, userId, "garmin", "daily_summaries", `${start}_${end}`, p);
      return upsertMetrics(db, userId, G.mapDailySummaries(p));
    });
    await step("hrv", async () => {
      const p = await client.hrvSummaries(start, end);
      await saveRaw(db, userId, "garmin", "hrv", `${start}_${end}`, p);
      return upsertMetrics(db, userId, G.mapHrv(p));
    });
    await step("sleep", async () => {
      let n = 0;
      const p = await client.sleepSummaries(start, end);
      await saveRaw(db, userId, "garmin", "sleep_summaries", `${start}_${end}`, p);
      n += await upsertMetrics(db, userId, G.mapSleep(p));
      // The newest night is fetched on its own too: summaries can lag behind.
      const last = await client.dailySleep(end);
      await saveRaw(db, userId, "garmin", "sleep", end, last);
      n += await upsertMetrics(db, userId, G.mapSleep(last, end));
      return n;
    });
    await step("weight", async () => {
      const p = await client.weight(addDays(end, -60), end);
      await saveRaw(db, userId, "garmin", "weight", end, p);
      return upsertMetrics(db, userId, G.mapWeight(p));
    });
    await step("vo2max", async () => {
      const p = await client.vo2max(start, end);
      await saveRaw(db, userId, "garmin", "vo2max", `${start}_${end}`, p);
      return upsertMetrics(db, userId, G.mapVo2(p));
    });
    await step("activities", async () => {
      const p = await client.activities(start, end, 200);
      await saveRaw(db, userId, "garmin", "activities", `${start}_${end}`, p);
      return upsertActivities(db, userId, G.mapActivities(p, tz));
    });
    await step("hydration", async () => {
      const p = await client.hydration(start, end);
      await saveRaw(db, userId, "garmin", "hydration", `${start}_${end}`, p);
      return upsertNutrition(db, userId, G.mapHydration(p));
    });
    await step("food", async () => {
      let n = 0;
      for (let i = 0; i < Math.min(days, 7); i++) {
        const d = addDays(end, -i);
        const p = await client.foodLog(d);
        await saveRaw(db, userId, "garmin", "food", d, p);
        n += await upsertNutrition(db, userId, G.mapFoodLog(p, d));
      }
      return n;
    });
    await step("zones", async () => {
      const p = await client.heartRateZones();
      const max = G.deepNumber(p, ["maxHeartRateUsed", "maxHeartRate", "maxHr"]);
      if (max) await kvSet(db, userId, "garmin_max_hr", max);
      return max ? 1 : 0;
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Garmin sync failed";
    await setSource(db, userId, "garmin", "error", { error: msg });
    await finishSyncRun(db, run, "error", 0, msg);
    return { provider: "garmin", status: "error", records: 0, message: msg };
  }
  const records = Object.values(details).reduce((a, b) => a + b, 0);
  const status = errors.length === 0 ? "ok" : records > 0 ? "partial" : "error";
  await setSource(db, userId, "garmin", status === "error" ? "error" : "connected", { error: errors.join("; ") || null, synced: status !== "error", meta: { lastDetails: details } });
  await finishSyncRun(db, run, status, records, errors.join("; ") || undefined);
  await audit(db, userId, "sync.garmin", { status, records });
  return { provider: "garmin", status, records, details, message: errors.join("; ") || undefined };
}

export async function ingestAppleHealth(db: Db, userId: string, body: unknown): Promise<SyncOutcome> {
  const user = await getUser(db, userId);
  const tz = user?.timezone ?? "Asia/Jerusalem";
  const run = await startSyncRun(db, userId, "apple_health");
  try {
    const batch = parseAppleHealth(body, tz);
    const details = {
      metrics: await upsertMetrics(db, userId, [...batch.metrics, ...batch.sleep]),
      workouts: await upsertActivities(db, userId, batch.activities),
      nutrition: await upsertNutrition(db, userId, batch.nutrition),
    };
    const records = details.metrics + details.workouts + details.nutrition;
    await setSource(db, userId, "apple_health", "connected", { synced: true, error: null, meta: { sourceApps: batch.sourceApps, skipped: batch.skipped } });
    if (batch.nutrition.some((n) => /myfitnesspal/i.test(n.name ?? ""))) {
      await setSource(db, userId, "myfitnesspal", "connected", { synced: true, error: null, meta: { via: "apple_health" } });
    }
    await finishSyncRun(db, run, "ok", records, batch.skipped ? `${batch.skipped} samples skipped (unsupported types)` : undefined);
    await audit(db, userId, "ingest.apple_health", { records });
    return { provider: "apple_health", status: "ok", records, details };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Apple Health import failed";
    await setSource(db, userId, "apple_health", "error", { error: msg });
    await finishSyncRun(db, run, "error", 0, msg);
    return { provider: "apple_health", status: "error", records: 0, message: msg };
  }
}

export async function importMyFitnessPal(db: Db, userId: string, csv: string, fileName: string): Promise<SyncOutcome> {
  const run = await startSyncRun(db, userId, "myfitnesspal");
  const parsed = parseMfpExport(csv);
  if (parsed.kind === "unknown") {
    const msg = `${fileName}: not a MyFitnessPal Nutrition or Progress export`;
    await finishSyncRun(db, run, "error", 0, msg);
    return { provider: "myfitnesspal", status: "error", records: 0, message: msg };
  }
  const records = (await upsertNutrition(db, userId, parsed.nutrition)) + (await upsertMetrics(db, userId, parsed.weights));
  await setSource(db, userId, "myfitnesspal", "connected", { synced: true, error: null, meta: { via: "csv_export", lastFile: fileName, kind: parsed.kind } });
  await finishSyncRun(db, run, parsed.rowsSkipped ? "partial" : "ok", records, parsed.rowsSkipped ? `${parsed.rowsSkipped} rows skipped` : undefined);
  await audit(db, userId, "import.myfitnesspal", { kind: parsed.kind, records });
  return { provider: "myfitnesspal", status: "ok", records, details: { rows: parsed.rowsRead, skipped: parsed.rowsSkipped } };
}

export async function importFitFile(db: Db, userId: string, buf: Buffer, fileName: string): Promise<SyncOutcome> {
  const user = await getUser(db, userId);
  const run = await startSyncRun(db, userId, "fit_file");
  try {
    const acts = await parseFit(buf, user?.timezone ?? "Asia/Jerusalem", fileName);
    const records = await upsertActivities(db, userId, acts);
    await setSource(db, userId, "fit_file", "connected", { synced: true, error: null });
    await finishSyncRun(db, run, "ok", records);
    return { provider: "fit_file", status: "ok", records };
  } catch {
    const msg = `${fileName}: could not read this FIT file`;
    await finishSyncRun(db, run, "error", 0, msg);
    return { provider: "fit_file", status: "error", records: 0, message: msg };
  }
}
