import type { Activity } from "@/lib/types";
import { addDays } from "@/lib/dates";

/**
 * Session load in one consistent unit (session-RPE style: minutes x effort 1-10).
 * Effort comes from heart-rate reserve when HR is known, else from a logged RPE, else a sport default.
 * Device loads (Garmin's own figure) are shown separately and never mixed in.
 */
const DEFAULT_EFFORT: Record<string, number> = { run: 5, strength: 6, ride: 4.5, swim: 5, walk: 2, other: 4 };

export function effortFromHr(avgHr: number, restHr: number, maxHr: number): number {
  const hrr = Math.min(Math.max((avgHr - restHr) / Math.max(maxHr - restHr, 1), 0), 1);
  // 50% HRR ~ easy (3), 70% ~ steady (5), 85% ~ hard (8), 95% ~ max (10)
  return Math.min(10, Math.max(1, 1 + 9 * Math.pow(hrr, 1.6)));
}

export function sessionLoad(a: Activity, restHr?: number | null, maxHr?: number | null): { load: number; effort: number; basis: "hr" | "rpe" | "default" } {
  const minutes = a.durationS / 60;
  if (a.sport !== "strength" && a.avgHr && restHr && maxHr && maxHr > restHr) {
    const effort = effortFromHr(a.avgHr, restHr, maxHr);
    return { load: minutes * effort, effort, basis: "hr" };
  }
  if (a.rpe) return { load: minutes * a.rpe, effort: a.rpe, basis: "rpe" };
  const effort = DEFAULT_EFFORT[a.sport] ?? 4;
  return { load: minutes * effort, effort, basis: "default" };
}

export interface LoadSummary {
  acute7: number;
  chronic28: number; // weekly average over 28 days
  acwr: number | null;
  runKm7: number;
  runKmPrev7: number;
  runKmChangePct: number | null;
  sessions7: number;
  hardSessions3d: number;
  lastLowerBodyHoursAgo: number | null;
  daysWithData: number;
  flags: ("load_spike" | "run_volume_jump" | "detraining" | "consecutive_hard")[];
}

export function summariseLoad(acts: Activity[], asOf: string, restHr?: number | null, maxHr?: number | null, now = new Date()): LoadSummary {
  const valid = acts.filter((a) => !a.duplicateOf);
  const inRange = (a: Activity, from: string, to: string) => a.localDate >= from && a.localDate <= to;
  const sum = (from: string, to: string) => valid.filter((a) => inRange(a, from, to)).reduce((s, a) => s + sessionLoad(a, restHr, maxHr).load, 0);
  // Acute: the 7 days before today, chronic: the 28 days before today. Today's sessions are excluded
  // so a morning plan is not influenced by a half-finished day.
  const yesterday = addDays(asOf, -1);
  const acute7 = sum(addDays(asOf, -7), yesterday);
  const chronicTotal = sum(addDays(asOf, -28), yesterday);
  const chronic28 = chronicTotal / 4;
  const km = (from: string, to: string) =>
    valid.filter((a) => a.sport === "run" && inRange(a, from, to)).reduce((s, a) => s + (a.distanceM ?? 0) / 1000, 0);
  const runKm7 = km(addDays(asOf, -7), yesterday);
  const runKmPrev7 = km(addDays(asOf, -14), addDays(asOf, -8));
  const earliest = valid.reduce<string | null>((m, a) => (m === null || a.localDate < m ? a.localDate : m), null);
  const daysWithData = earliest ? Math.min(28, Math.max(0, Math.round((Date.parse(asOf) - Date.parse(earliest)) / 86400000))) : 0;
  const recent = valid.filter((a) => inRange(a, addDays(asOf, -3), yesterday));
  const hardSessions3d = recent.filter((a) => sessionLoad(a, restHr, maxHr).effort >= 7).length;
  const lower = valid
    .filter((a) => a.sport === "run" || (a.sport === "strength" && /leg|lower|squat|deadlift|רגל/i.test(a.name ?? "")))
    .map((a) => new Date(a.startTime).getTime() + a.durationS * 1000)
    .filter((t) => t <= now.getTime())
    .sort((x, y) => y - x)[0];

  const acwr = chronic28 > 0 && daysWithData >= 21 ? acute7 / chronic28 : null;
  const runKmChangePct = runKmPrev7 >= 5 ? ((runKm7 - runKmPrev7) / runKmPrev7) * 100 : null;
  const flags: LoadSummary["flags"] = [];
  if (acwr !== null && acwr > 1.5) flags.push("load_spike");
  if (acwr !== null && acwr < 0.6) flags.push("detraining");
  if (runKmChangePct !== null && runKmChangePct > 30) flags.push("run_volume_jump");
  if (hardSessions3d >= 2) flags.push("consecutive_hard");
  return {
    acute7: Math.round(acute7),
    chronic28: Math.round(chronic28),
    acwr: acwr === null ? null : Math.round(acwr * 100) / 100,
    runKm7: Math.round(runKm7 * 10) / 10,
    runKmPrev7: Math.round(runKmPrev7 * 10) / 10,
    runKmChangePct: runKmChangePct === null ? null : Math.round(runKmChangePct),
    sessions7: valid.filter((a) => inRange(a, addDays(asOf, -7), yesterday)).length,
    hardSessions3d,
    lastLowerBodyHoursAgo: lower ? Math.round((now.getTime() - lower) / 3600000) : null,
    daysWithData,
    flags,
  };
}
