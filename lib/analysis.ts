import "server-only";
import type { Db } from "@/lib/db";
import { addDays } from "@/lib/dates";
import { resolveMetrics } from "@/lib/engine/dedup";
import { dailyIntake } from "@/lib/engine/nutrition";
import { compareRun, personalRecords, reviewNotes, weekNumbers, type SetRow } from "@/lib/engine/analysis";
import { latestTargets, loadActivities, loadMetrics, loadNutrition } from "@/lib/store";
import { weekStart, workoutSets } from "@/lib/training";
import type { Activity, Profile } from "@/lib/types";
import type { Locale } from "@/lib/engine/context-types";

/**
 * Garmin fields shown on the activity screen, exactly as Garmin reported them (§27–28: preserve original values).
 * Missing means Garmin didn't send it for this activity or device; nothing is estimated in its place.
 */
const GARMIN_FIELDS: [field: string, key: string, unit: string, scale?: number][] = [
  ["aerobicTrainingEffect", "te_aerobic", ""],
  ["anaerobicTrainingEffect", "te_anaerobic", ""],
  ["activityTrainingLoad", "training_load", ""],
  ["vO2MaxValue", "vo2max", "ml/kg/min"],
  ["movingDuration", "moving_time", "s"],
  ["averageRunningCadenceInStepsPerMinute", "cadence", "spm"],
  ["avgStrideLength", "stride", "cm"],
  ["avgGroundContactTime", "gct", "ms"],
  ["avgVerticalOscillation", "vert_osc", "cm"],
  ["avgVerticalRatio", "vert_ratio", "%"],
  ["avgPower", "power", "W"],
  ["elevationGain", "elev_gain", "m"],
  ["elevationLoss", "elev_loss", "m"],
  ["minTemperature", "temp_min", "°C"],
  ["maxTemperature", "temp_max", "°C"],
  ["waterEstimated", "sweat_loss", "ml"],
  ["differenceBodyBattery", "body_battery", ""],
  ["calories", "calories", "kcal"],
];

function findGarminActivity(payload: unknown, externalId: string): Record<string, unknown> | null {
  const list = Array.isArray(payload) ? payload : payload && typeof payload === "object" && Array.isArray((payload as { activityList?: unknown[] }).activityList) ? (payload as { activityList: unknown[] }).activityList : [];
  for (const a of list) if (a && typeof a === "object" && String((a as Record<string, unknown>).activityId ?? (a as Record<string, unknown>).id) === externalId) return a as Record<string, unknown>;
  return null;
}

async function garminDetails(db: Db, userId: string, externalId: string) {
  const rows = await db.query<{ payload: unknown }>(
    "select payload from raw_records where user_id = $1 and provider = 'garmin' and kind = 'activities' order by received_at desc limit 40",
    [userId],
  );
  for (const r of rows) {
    const a = findGarminActivity(typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload, externalId);
    if (!a) continue;
    const fields = GARMIN_FIELDS.flatMap(([f, key, unit]) => {
      const v = a[f];
      return typeof v === "number" && Number.isFinite(v) && v !== 0 ? [{ key, value: Math.round(v * 10) / 10, unit }] : [];
    });
    const zones = [1, 2, 3, 4, 5].map((z) => (typeof a[`hrTimeInZone_${z}`] === "number" ? Math.round(a[`hrTimeInZone_${z}`] as number) : null));
    return { fields, zones: zones.some((z) => z !== null) ? zones.map((z) => z ?? 0) : null, label: typeof a.trainingEffectLabel === "string" ? a.trainingEffectLabel : null };
  }
  return null;
}

async function activityById(db: Db, userId: string, id: number): Promise<Activity | null> {
  const r = await db.query<{ local_date: string }>("select local_date::text as local_date from activities where user_id = $1 and id = $2", [userId, id]);
  if (!r.length) return null;
  const acts = await loadActivities(db, userId, r[0].local_date, r[0].local_date, true);
  return acts.find((a) => a.id === id) ?? null;
}

export async function activityDetail(db: Db, userId: string, id: number) {
  const act = await activityById(db, userId, id);
  if (!act) return null;
  const history = act.sport === "run" ? await loadActivities(db, userId, addDays(act.localDate, -120), act.localDate) : [];
  const [garmin, sets] = await Promise.all([
    act.source === "garmin" ? garminDetails(db, userId, act.externalId) : Promise.resolve(null),
    workoutSets(db, userId, id),
  ]);
  return {
    activity: { ...act, paceSecPerKm: act.distanceM ? Math.round(act.durationS / (act.distanceM / 1000)) : null },
    comparison: act.sport === "run" ? compareRun(act, history.filter((a) => a.startTime < act.startTime)) : null,
    garmin,
    sets: sets.map((s) => ({ exercise: s.exercise, setIndex: Number(s.set_index), weightKg: s.weight_kg === null ? null : Number(s.weight_kg), reps: Number(s.reps) })),
  };
}

export async function records(db: Db, userId: string, today: string) {
  const acts = await loadActivities(db, userId, addDays(today, -730), today);
  const sets = await db.query<{ date: string; exercise: string; weight_kg: number | null; reps: number }>(
    "select date::text as date, exercise, weight_kg, reps from workout_sets where user_id = $1", [userId]);
  const rows: SetRow[] = sets.map((s) => ({ date: s.date, exercise: s.exercise, weightKg: s.weight_kg === null ? null : Number(s.weight_kg), reps: Number(s.reps) }));
  return { records: personalRecords(acts, rows), since: acts[0]?.localDate ?? null };
}

/** The last full week (Sunday–Saturday in Hebrew, Monday–Sunday in English) against the four weeks before it. */
export async function weeklyReview(db: Db, userId: string, profile: Profile, today: string, locale: Locale) {
  const start = addDays(weekStart(today, locale), -7);
  const end = addDays(start, 6);
  const from = addDays(start, -28);
  const [acts, metrics, nutrition, targets] = await Promise.all([
    loadActivities(db, userId, from, end), loadMetrics(db, userId, from, end), loadNutrition(db, userId, start, end), latestTargets(db, userId),
  ]);
  const { chosen } = resolveMetrics(metrics);
  const intake = Array.from({ length: 7 }, (_, i) => dailyIntake(nutrition, addDays(start, i)));
  const w = weekNumbers({ start, end }, acts, chosen, profile, intake);
  const approved = targets.find((t) => t.status === "approved");
  const t = approved ? { kcal: Number(approved.kcal), proteinG: Number(approved.protein_g) } : null;
  return { start, end, numbers: w, notes: reviewNotes(w, t), targets: t };
}
