import type { MetricPoint } from "@/lib/types";
import { addDays } from "@/lib/dates";

export interface Baseline {
  metric: string;
  mean: number;
  sd: number;
  n: number;
  windowDays: number;
}

export interface Deviation {
  metric: string;
  today: number | null;
  baseline: Baseline | null;
  z: number | null; // standardised distance from the athlete's own normal
}

/** Personal baseline from the previous `window` days (today excluded). Needs at least `minN` readings. */
export function baseline(points: MetricPoint[], metric: string, asOf: string, window = 28, minN = 7): Baseline | null {
  const from = addDays(asOf, -window);
  const vals = points.filter((p) => p.metric === metric && p.date >= from && p.date < asOf).map((p) => p.value);
  if (vals.length < minN) return null;
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(vals.length - 1, 1);
  // Floor the spread so a very stable metric does not turn tiny wobbles into big z-scores.
  const floor = Math.max(Math.abs(mean) * 0.03, 1e-6);
  return { metric, mean, sd: Math.max(Math.sqrt(variance), floor), n: vals.length, windowDays: window };
}

export function deviation(points: MetricPoint[], metric: string, asOf: string): Deviation {
  const todayPoint = points.find((p) => p.metric === metric && p.date === asOf);
  const b = baseline(points, metric, asOf);
  const today = todayPoint?.value ?? null;
  return { metric, today, baseline: b, z: today !== null && b ? (today - b.mean) / b.sd : null };
}

/** Last value within `maxAgeDays`, for metrics measured occasionally (weight, VO2 max). */
export function latest(points: MetricPoint[], metric: string, asOf: string, maxAgeDays = 14): MetricPoint | null {
  const from = addDays(asOf, -maxAgeDays);
  const xs = points.filter((p) => p.metric === metric && p.date <= asOf && p.date >= from).sort((a, b) => (a.date < b.date ? 1 : -1));
  return xs[0] ?? null;
}

export function series(points: MetricPoint[], metric: string, from: string, to: string): { date: string; value: number }[] {
  return points
    .filter((p) => p.metric === metric && p.date >= from && p.date <= to)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((p) => ({ date: p.date, value: p.value }));
}
