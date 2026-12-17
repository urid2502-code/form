import type { Activity, MetricPoint } from "@/lib/types";

/**
 * The same workout often arrives twice: Garmin directly, and again via Apple Health
 * (Garmin Connect writes workouts into Apple Health). FORM keeps one and marks the other a duplicate.
 */
export const ACTIVITY_SOURCE_PRIORITY = ["garmin", "fit_file", "form", "apple_health"];
export const METRIC_SOURCE_PRIORITY = ["garmin", "apple_health", "myfitnesspal_csv", "manual"];

function rank(list: string[], source: string): number {
  const i = list.indexOf(source);
  return i < 0 ? list.length : i;
}

const compatible = (a: Activity, b: Activity) =>
  a.sport === b.sport || a.sport === "other" || b.sport === "other";

export function isSameWorkout(a: Activity, b: Activity): boolean {
  if (a.source === b.source) return false;
  if (!compatible(a, b)) return false;
  const dt = Math.abs(new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  if (dt > 10 * 60 * 1000) return false;
  const longer = Math.max(a.durationS, b.durationS, 1);
  if (Math.abs(a.durationS - b.durationS) / longer > 0.2) return false;
  if (a.distanceM && b.distanceM) {
    const d = Math.max(a.distanceM, b.distanceM);
    if (Math.abs(a.distanceM - b.distanceM) / d > 0.15) return false;
  }
  return true;
}

/** Returns, for each activity index that is a duplicate, the index of the copy that is kept. */
export function findDuplicates(acts: Activity[]): Map<number, number> {
  const order = acts.map((_, i) => i).sort((i, j) => rank(ACTIVITY_SOURCE_PRIORITY, acts[i].source) - rank(ACTIVITY_SOURCE_PRIORITY, acts[j].source));
  const kept: number[] = [];
  const dup = new Map<number, number>();
  for (const i of order) {
    const match = kept.find((k) => isSameWorkout(acts[k], acts[i]));
    if (match !== undefined) dup.set(i, match);
    else kept.push(i);
  }
  return dup;
}

export interface MetricConflict {
  date: string;
  metric: string;
  values: { source: string; value: number }[];
}

/** One value per date and metric, picked by source priority. Disagreeing sources are reported, not averaged. */
export function resolveMetrics(points: MetricPoint[]): { chosen: MetricPoint[]; conflicts: MetricConflict[] } {
  const groups = new Map<string, MetricPoint[]>();
  for (const p of points) {
    const k = `${p.date}|${p.metric}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(p);
  }
  const chosen: MetricPoint[] = [];
  const conflicts: MetricConflict[] = [];
  for (const g of groups.values()) {
    g.sort((a, b) => rank(METRIC_SOURCE_PRIORITY, a.source) - rank(METRIC_SOURCE_PRIORITY, b.source));
    chosen.push(g[0]);
    if (g.length > 1) {
      const vals = g.map((p) => p.value);
      const spread = (Math.max(...vals) - Math.min(...vals)) / Math.max(Math.abs(g[0].value), 1e-9);
      if (spread > 0.15) conflicts.push({ date: g[0].date, metric: g[0].metric, values: g.map((p) => ({ source: p.source, value: p.value })) });
    }
  }
  return { chosen, conflicts };
}
