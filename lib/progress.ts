import "server-only";
import type { Db } from "@/lib/db";
import { addDays, weekday } from "@/lib/dates";
import { resolveMetrics } from "@/lib/engine/dedup";
import { loadActivities, loadMetrics } from "@/lib/store";

/**
 * Progress trends. Every point is a measured or imported value (or a plain sum/average of them); nothing is modelled.
 * Long ranges are averaged per week so day-to-day noise doesn't read as a trend.
 */
export const RANGES = { "7d": 7, "30d": 30, "90d": 90, "1y": 365 } as const;
export type RangeKey = keyof typeof RANGES;

export interface Series {
  key: string;
  unit: string;
  points: { date: string; value: number }[];
  /** "lower" when a falling line is the good direction (pace, resting HR). */
  better: "higher" | "lower" | "neutral";
}

const weekOf = (d: string) => addDays(d, -((weekday(d) + 6) % 7));

function bucket(points: { date: string; value: number }[], weekly: boolean, agg: "avg" | "sum") {
  if (!weekly) return points;
  const groups = new Map<string, number[]>();
  for (const p of points) {
    const k = weekOf(p.date);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(p.value);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({
    date, value: agg === "sum" ? v.reduce((a, b) => a + b, 0) : v.reduce((a, b) => a + b, 0) / v.length,
  }));
}

const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

export async function progress(db: Db, userId: string, today: string, range: RangeKey): Promise<{ range: RangeKey; from: string; series: Series[] }> {
  const days = RANGES[range];
  const from = addDays(today, -(days - 1));
  const weekly = days >= 90;
  const { chosen } = resolveMetrics(await loadMetrics(db, userId, from, today));
  const metric = (m: string, f = (v: number) => v) =>
    chosen.filter((p) => p.metric === m).sort((a, b) => a.date.localeCompare(b.date)).map((p) => ({ date: p.date, value: f(p.value) }));

  const acts = await loadActivities(db, userId, from, today);
  const runs = acts.filter((a) => a.sport === "run" && a.distanceM && a.distanceM >= 1000);
  const pace = runs.map((a) => ({ date: a.localDate, value: a.durationS / (a.distanceM! / 1000) }));
  const runKm = runs.map((a) => ({ date: a.localDate, value: a.distanceM! / 1000 }));
  const sets = await db.query<{ date: string; n: number }>(
    "select date::text as date, count(*)::int as n from workout_sets where user_id = $1 and date between $2 and $3 group by date order by date",
    [userId, from, today],
  );

  const series: Series[] = [
    { key: "pace", unit: "s_per_km", better: "lower", points: bucket(pace, weekly, "avg") },
    { key: "run_km", unit: "km", better: "neutral", points: bucket(runKm, true, "sum") },
    { key: "vo2max", unit: "ml_kg_min", better: "higher", points: bucket(metric("vo2max"), weekly, "avg") },
    { key: "hrv", unit: "ms", better: "higher", points: bucket(metric("hrv_ms"), weekly, "avg") },
    { key: "rhr", unit: "bpm", better: "lower", points: bucket(metric("rhr_bpm"), weekly, "avg") },
    { key: "sleep", unit: "h", better: "higher", points: bucket(metric("sleep_s", (v) => v / 3600), weekly, "avg") },
    { key: "weight", unit: "kg", better: "neutral", points: bucket(metric("weight_kg"), weekly, "avg") },
    { key: "strength_sets", unit: "sets", better: "neutral", points: bucket(sets.map((s) => ({ date: s.date, value: Number(s.n) })), true, "sum") },
  ];
  for (const s of series) s.points = s.points.map((p) => ({ date: p.date, value: round(p.value, s.key === "pace" ? 0 : 1) }));
  return { range, from, series };
}
