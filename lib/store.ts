import "server-only";
import type { Db } from "@/lib/db";
import type { Activity, CheckIn, MetricPoint, Modifier, NutritionEntry, Profile } from "@/lib/types";
import { ProfileSchema } from "@/lib/types";
import { findDuplicates } from "@/lib/engine/dedup";
import { addDays } from "@/lib/dates";

/** Data access. All writes are idempotent upserts so repeated syncs never double-count. */

export async function ensureUser(db: Db, userId: string, isDemo = false) {
  await db.query("insert into users (id, is_demo) values ($1, $2) on conflict (id) do nothing", [userId, isDemo]);
  for (const p of ["garmin", "apple_health", "myfitnesspal", "fit_file"]) {
    await db.query("insert into sources (user_id, provider) values ($1, $2) on conflict do nothing", [userId, p]);
  }
}

export async function getUser(db: Db, userId: string) {
  const r = await db.query<{ id: string; locale: string; timezone: string; is_demo: boolean }>("select id, locale, timezone, is_demo from users where id = $1", [userId]);
  return r[0] ?? null;
}

export async function setLocale(db: Db, userId: string, locale: "he" | "en") {
  await db.query("update users set locale = $2 where id = $1", [userId, locale]);
}

export async function getProfile(db: Db, userId: string): Promise<{ profile: Profile; version: number; exists: boolean }> {
  const r = await db.query<{ data: unknown; version: number }>("select data, version from profiles where user_id = $1 order by version desc limit 1", [userId]);
  if (!r[0]) return { profile: ProfileSchema.parse({}), version: 0, exists: false };
  return { profile: ProfileSchema.parse(r[0].data), version: r[0].version, exists: true };
}

export async function saveProfile(db: Db, userId: string, profile: Profile) {
  const { version } = await getProfile(db, userId);
  await db.query("insert into profiles (user_id, version, data) values ($1, $2, $3::text::jsonb)", [userId, version + 1, JSON.stringify(ProfileSchema.parse(profile))]);
}

export async function upsertMetrics(db: Db, userId: string, points: MetricPoint[]) {
  for (const p of points) {
    await db.query(
      `insert into daily_metrics (user_id, date, metric, value, unit, source) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id, date, metric, source) do update set value = excluded.value, unit = excluded.unit, updated_at = now()`,
      [userId, p.date, p.metric, p.value, p.unit, p.source],
    );
  }
  return points.length;
}

export async function upsertActivities(db: Db, userId: string, acts: Activity[]) {
  for (const a of acts) {
    await db.query(
      `insert into activities (user_id, source, external_id, sport, name, start_time, local_date, duration_s, distance_m, avg_hr, max_hr, calories, elevation_gain_m, avg_cadence, device_load, rpe)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       on conflict (user_id, source, external_id) do update set sport = excluded.sport, name = excluded.name, start_time = excluded.start_time,
         local_date = excluded.local_date, duration_s = excluded.duration_s, distance_m = excluded.distance_m, avg_hr = excluded.avg_hr,
         max_hr = excluded.max_hr, calories = excluded.calories, elevation_gain_m = excluded.elevation_gain_m, avg_cadence = excluded.avg_cadence,
         device_load = excluded.device_load`,
      [userId, a.source, a.externalId, a.sport, a.name ?? null, a.startTime, a.localDate, a.durationS, a.distanceM ?? null, a.avgHr ?? null, a.maxHr ?? null,
        a.calories ?? null, a.elevationGainM ?? null, a.avgCadence ?? null, a.deviceLoad ?? null, a.rpe ?? null],
    );
  }
  if (acts.length) {
    const dates = acts.map((a) => a.localDate).sort();
    await markDuplicates(db, userId, addDays(dates[0], -1), addDays(dates[dates.length - 1], 1));
  }
  return acts.length;
}

/** Re-runs cross-source duplicate detection for a date window. */
export async function markDuplicates(db: Db, userId: string, from: string, to: string) {
  const rows = await loadActivities(db, userId, from, to, true);
  const dups = findDuplicates(rows);
  for (let i = 0; i < rows.length; i++) {
    const keep = dups.get(i);
    await db.query("update activities set duplicate_of = $2 where id = $1", [rows[i].id, keep === undefined ? null : rows[keep].id]);
  }
}

export async function loadActivities(db: Db, userId: string, from: string, to: string, includeDuplicates = false): Promise<Activity[]> {
  const rows = await db.query<Record<string, unknown>>(
    `select id, source, external_id, sport, name, start_time, local_date::text as local_date, duration_s, distance_m, avg_hr, max_hr, calories,
            elevation_gain_m, avg_cadence, device_load, rpe, duplicate_of
     from activities where user_id = $1 and local_date between $2 and $3 ${includeDuplicates ? "" : "and duplicate_of is null"} order by start_time`,
    [userId, from, to],
  );
  return rows.map((r) => ({
    id: Number(r.id), source: r.source as string, externalId: r.external_id as string, sport: r.sport as Activity["sport"], name: r.name as string | null,
    startTime: new Date(r.start_time as string).toISOString(), localDate: r.local_date as string, durationS: Number(r.duration_s),
    distanceM: r.distance_m === null ? null : Number(r.distance_m), avgHr: r.avg_hr === null ? null : Number(r.avg_hr), maxHr: r.max_hr === null ? null : Number(r.max_hr),
    calories: r.calories === null ? null : Number(r.calories), elevationGainM: r.elevation_gain_m === null ? null : Number(r.elevation_gain_m),
    avgCadence: r.avg_cadence === null ? null : Number(r.avg_cadence), deviceLoad: r.device_load === null ? null : Number(r.device_load),
    rpe: r.rpe === null ? null : Number(r.rpe), duplicateOf: r.duplicate_of === null ? null : Number(r.duplicate_of),
  }));
}

export async function loadMetrics(db: Db, userId: string, from: string, to: string): Promise<MetricPoint[]> {
  const rows = await db.query<{ date: string; metric: string; value: number; unit: string; source: string }>(
    "select date::text as date, metric, value, unit, source from daily_metrics where user_id = $1 and date between $2 and $3",
    [userId, from, to],
  );
  return rows.map((r) => ({ ...r, value: Number(r.value) }));
}

export async function upsertNutrition(db: Db, userId: string, entries: NutritionEntry[]) {
  for (const e of entries) {
    await db.query(
      `insert into nutrition_entries (user_id, source, date, meal, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, water_ml, verified, dedup_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       on conflict (user_id, dedup_key) do update set kcal = excluded.kcal, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g, fat_g = excluded.fat_g,
         fiber_g = excluded.fiber_g, sugar_g = excluded.sugar_g, sodium_mg = excluded.sodium_mg, water_ml = excluded.water_ml, logged_at = excluded.logged_at, name = excluded.name`,
      [userId, e.source, e.date, e.meal ?? null, e.loggedAt ?? null, e.name ?? null, e.kcal ?? null, e.proteinG ?? null, e.carbsG ?? null, e.fatG ?? null,
        e.fiberG ?? null, e.sugarG ?? null, e.sodiumMg ?? null, e.waterMl ?? null, e.verified, e.dedupKey],
    );
  }
  return entries.length;
}

export async function loadNutrition(db: Db, userId: string, from: string, to: string): Promise<NutritionEntry[]> {
  const rows = await db.query<Record<string, unknown>>(
    "select source, date::text as date, meal, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, water_ml, verified, dedup_key from nutrition_entries where user_id = $1 and date between $2 and $3",
    [userId, from, to],
  );
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return rows.map((r) => ({
    source: r.source as string, date: r.date as string, meal: r.meal as string | null, loggedAt: r.logged_at ? new Date(r.logged_at as string).toISOString() : null,
    name: r.name as string | null, kcal: n(r.kcal), proteinG: n(r.protein_g), carbsG: n(r.carbs_g), fatG: n(r.fat_g), fiberG: n(r.fiber_g), sugarG: n(r.sugar_g),
    sodiumMg: n(r.sodium_mg), waterMl: n(r.water_ml), verified: Boolean(r.verified), dedupKey: r.dedup_key as string,
  }));
}

export async function getCheckin(db: Db, userId: string, date: string): Promise<CheckIn | null> {
  const r = await db.query<{ energy: number | null; soreness: number | null; stress: number | null; motivation: number | null; sleep_quality: number | null; time_min: number | null; pain_or_illness: boolean; notes: string | null; modifiers: Modifier[] }>(
    "select energy, soreness, stress, motivation, sleep_quality, time_min, pain_or_illness, notes, modifiers from checkins where user_id = $1 and date = $2",
    [userId, date],
  );
  if (!r[0]) return null;
  const x = r[0];
  return { energy: x.energy, soreness: x.soreness, stress: x.stress, motivation: x.motivation, sleepQuality: x.sleep_quality, timeMin: x.time_min, painOrIllness: x.pain_or_illness, notes: x.notes, modifiers: x.modifiers ?? [] };
}

export async function saveCheckin(db: Db, userId: string, date: string, c: CheckIn) {
  await db.query(
    `insert into checkins (user_id, date, energy, soreness, stress, motivation, sleep_quality, time_min, pain_or_illness, notes, modifiers)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::text::jsonb)
     on conflict (user_id, date) do update set energy = excluded.energy, soreness = excluded.soreness, stress = excluded.stress,
       motivation = excluded.motivation, sleep_quality = excluded.sleep_quality, time_min = excluded.time_min,
       pain_or_illness = excluded.pain_or_illness, notes = excluded.notes, modifiers = excluded.modifiers, updated_at = now()`,
    [userId, date, c.energy ?? null, c.soreness ?? null, c.stress ?? null, c.motivation ?? null, c.sleepQuality ?? null, c.timeMin ?? null,
      Boolean(c.painOrIllness), c.notes ?? null, JSON.stringify(c.modifiers)],
  );
}

export async function setSource(db: Db, userId: string, provider: string, status: string, opts: { error?: string | null; meta?: Record<string, unknown>; synced?: boolean } = {}) {
  await db.query(
    `update sources set status = $3, last_error = $4, meta = coalesce($5::text::jsonb, meta), last_sync_at = case when $6 then now() else last_sync_at end
     where user_id = $1 and provider = $2`,
    [userId, provider, status, opts.error ?? null, opts.meta ? JSON.stringify(opts.meta) : null, Boolean(opts.synced)],
  );
}

export async function getSources(db: Db, userId: string) {
  return db.query<{ provider: string; status: string; last_sync_at: string | null; last_error: string | null; meta: Record<string, unknown> }>(
    "select provider, status, last_sync_at, last_error, meta from sources where user_id = $1 order by provider",
    [userId],
  );
}

export async function startSyncRun(db: Db, userId: string, provider: string): Promise<number> {
  const r = await db.query<{ id: number }>("insert into sync_runs (user_id, provider) values ($1, $2) returning id", [userId, provider]);
  return Number(r[0].id);
}

export async function finishSyncRun(db: Db, id: number, status: string, records: number, message?: string) {
  await db.query("update sync_runs set finished_at = now(), status = $2, records = $3, message = $4 where id = $1", [id, status, records, message ?? null]);
}

export async function recentSyncRuns(db: Db, userId: string, limit = 12) {
  return db.query<{ provider: string; started_at: string; status: string; records: number; message: string | null }>(
    "select provider, started_at, status, records, message from sync_runs where user_id = $1 order by started_at desc limit $2",
    [userId, limit],
  );
}

export async function saveRaw(db: Db, userId: string, provider: string, kind: string, externalId: string, payload: unknown) {
  if (payload === null || payload === undefined) return;
  await db.query(
    `insert into raw_records (user_id, provider, kind, external_id, payload) values ($1,$2,$3,$4,$5::text::jsonb)
     on conflict (user_id, provider, kind, external_id) do update set payload = excluded.payload, received_at = now()`,
    [userId, provider, kind, externalId, JSON.stringify(payload)],
  );
}

export async function kvGet<T>(db: Db, userId: string, key: string): Promise<T | null> {
  const r = await db.query<{ value: T }>("select value from kv where user_id = $1 and key = $2 and (expires_at is null or expires_at > now())", [userId, key]);
  return r[0]?.value ?? null;
}

export async function kvSet(db: Db, userId: string, key: string, value: unknown) {
  await db.query(
    "insert into kv (user_id, key, value) values ($1, $2, $3::text::jsonb) on conflict (user_id, key) do update set value = excluded.value",
    [userId, key, JSON.stringify(value)],
  );
}

export async function latestTargets(db: Db, userId: string) {
  return db.query<{ id: number; origin: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; status: string; effective_from: string; rationale: string | null }>(
    "select id, origin, kcal, protein_g, carbs_g, fat_g, status, effective_from::text as effective_from, rationale from nutrition_targets where user_id = $1 order by created_at desc limit 5",
    [userId],
  );
}

/** Deletes every row of the athlete's data (account deletion). */
export async function deleteAllData(db: Db, userId: string) {
  await db.query("delete from users where id = $1", [userId]);
  await db.query("delete from audit_log where user_id = $1", [userId]);
}

export async function exportAllData(db: Db, userId: string) {
  const tables = ["users", "profiles", "sources", "sync_runs", "daily_metrics", "activities", "nutrition_entries", "nutrition_targets", "checkins", "plans", "memory_items", "workout_sets", "coach_messages"];
  const out: Record<string, unknown[]> = {};
  for (const t of tables) out[t] = await db.query(`select * from ${t} where ${t === "users" ? "id" : "user_id"} = $1`, [userId]);
  return out;
}
