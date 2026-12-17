import type { Activity } from "@/lib/types";
import { addDays, weekday } from "@/lib/dates";

/**
 * Deterministic post-workout analysis, records and weekly review (§30, §64, §61).
 * Plain arithmetic on imported values: medians of the athlete's own history, no models, no invented metrics.
 */

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const paceOf = (a: Pick<Activity, "durationS" | "distanceM">) => (a.distanceM && a.distanceM > 0 ? a.durationS / (a.distanceM / 1000) : null);
/** Meters covered per heartbeat: a common aerobic-efficiency proxy. Only comparable between similar runs. */
const metersPerBeat = (a: Pick<Activity, "durationS" | "distanceM" | "avgHr">) =>
  a.distanceM && a.avgHr && a.durationS > 0 ? a.distanceM / ((a.durationS / 60) * a.avgHr) : null;

export interface RunComparison {
  status: "ok" | "insufficient";
  similar: number;
  medianPaceS: number | null;
  paceDeltaS: number | null;      // this run minus the median; negative = faster
  medianHr: number | null;
  hrDelta: number | null;         // bpm
  efficiencyPct: number | null;   // meters per beat vs the median, in %
  verdict: "more_efficient" | "less_efficient" | "harder" | "easier" | "faster" | "slower" | "typical" | null;
}

/** Compares a run with the athlete's runs of similar distance (±25%) from the history given (usually 120 days). */
export function compareRun(run: Activity, history: Activity[]): RunComparison {
  const d = run.distanceM ?? 0;
  const similar = history.filter((a) => a.sport === "run" && a.id !== run.id && a.distanceM && d > 0 && Math.abs(a.distanceM - d) / d <= 0.25);
  const empty: RunComparison = { status: "insufficient", similar: similar.length, medianPaceS: null, paceDeltaS: null, medianHr: null, hrDelta: null, efficiencyPct: null, verdict: null };
  const pace = paceOf(run);
  if (similar.length < 3 || pace === null) return empty;
  const medianPaceS = median(similar.map((a) => paceOf(a)!).filter((x) => x !== null));
  const hrs = similar.map((a) => a.avgHr).filter((x): x is number => typeof x === "number" && x > 0);
  const medianHr = hrs.length >= 3 ? median(hrs) : null;
  const effs = similar.map(metersPerBeat).filter((x): x is number => x !== null);
  const eff = metersPerBeat(run);
  const medianEff = effs.length >= 3 ? median(effs) : null;
  const paceDeltaS = medianPaceS !== null ? Math.round(pace - medianPaceS) : null;
  const efficiencyPct = eff !== null && medianEff ? Math.round(((eff - medianEff) / medianEff) * 1000) / 10 : null;
  let verdict: RunComparison["verdict"] = "typical";
  const hrDelta = medianHr !== null && run.avgHr ? Math.round(run.avgHr - medianHr) : null;
  if (efficiencyPct !== null && efficiencyPct >= 3) verdict = "more_efficient";
  else if (efficiencyPct !== null && efficiencyPct <= -3) verdict = "less_efficient";
  // Same efficiency, different speed: the run was simply a harder or easier session than usual.
  else if (paceDeltaS !== null && hrDelta !== null && paceDeltaS <= -10 && hrDelta >= 5) verdict = "harder";
  else if (paceDeltaS !== null && hrDelta !== null && paceDeltaS >= 10 && hrDelta <= -5) verdict = "easier";
  else if (paceDeltaS !== null) verdict = paceDeltaS <= -10 ? "faster" : paceDeltaS >= 10 ? "slower" : "typical";
  return {
    status: "ok", similar: similar.length, medianPaceS: medianPaceS !== null ? Math.round(medianPaceS) : null, paceDeltaS,
    medianHr: medianHr !== null ? Math.round(medianHr) : null, hrDelta,
    efficiencyPct, verdict,
  };
}

// ---------- records ----------

export interface SetRow { date: string; exercise: string; weightKg: number | null; reps: number }
export interface RecordItem { key: string; value: number; unit: string; date: string; activityId?: number; exercise?: string }

/** Epley estimate, only from sets of 1–12 reps where it is reasonably reliable. */
export const estimated1Rm = (weightKg: number, reps: number) => (reps === 1 ? weightKg : weightKg * (1 + reps / 30));

const weekKey = (d: string) => addDays(d, -((weekday(d) + 6) % 7));

export function personalRecords(acts: Activity[], sets: SetRow[]): RecordItem[] {
  const out: RecordItem[] = [];
  const runs = acts.filter((a) => a.sport === "run" && a.distanceM && a.distanceM >= 1000 && a.durationS > 0);
  const best = <T,>(xs: T[], score: (x: T) => number) => xs.reduce<T | null>((b, x) => (b === null || score(x) > score(b) ? x : b), null);
  const longest = best(runs, (a) => a.distanceM!);
  if (longest) out.push({ key: "longest_run", value: Math.round(longest.distanceM! / 10) / 100, unit: "km", date: longest.localDate, activityId: longest.id });
  for (const [key, min] of [["best_pace_5k", 5000], ["best_pace_10k", 10000], ["best_pace_21k", 21097]] as const) {
    const r = best(runs.filter((a) => a.distanceM! >= min), (a) => -paceOf(a)!);
    if (r) out.push({ key, value: Math.round(paceOf(r)!), unit: "s_per_km", date: r.localDate, activityId: r.id });
  }
  const weeks = new Map<string, number>();
  for (const r of runs) weeks.set(weekKey(r.localDate), (weeks.get(weekKey(r.localDate)) ?? 0) + r.distanceM! / 1000);
  const topWeek = [...weeks.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topWeek) out.push({ key: "biggest_week", value: Math.round(topWeek[1] * 10) / 10, unit: "km", date: topWeek[0] });
  const byEx = new Map<string, SetRow>();
  for (const s of sets) {
    if (!s.weightKg || s.reps < 1 || s.reps > 12) continue;
    const cur = byEx.get(s.exercise);
    if (!cur || estimated1Rm(s.weightKg, s.reps) > estimated1Rm(cur.weightKg!, cur.reps)) byEx.set(s.exercise, s);
  }
  for (const [exercise, s] of byEx) out.push({ key: "e1rm", exercise, value: Math.round(estimated1Rm(s.weightKg!, s.reps) * 2) / 2, unit: "kg", date: s.date });
  return out;
}

// ---------- weekly review ----------

export interface DayMetric { date: string; metric: string; value: number }
export interface WeekNumbers {
  runs: number; runKm: number; lifts: number; trainingMin: number;
  plannedRuns: number; plannedLifts: number;
  sleepH: number | null; hrv: number | null; rhr: number | null;
  baseline: { sleepH: number | null; hrv: number | null; rhr: number | null; runKm: number | null };
  nutritionDays: number; avgKcal: number | null; avgProteinG: number | null;
}
export interface ReviewNote { code: string; values?: Record<string, number | string> }

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);

export function weekNumbers(
  week: { start: string; end: string }, acts: Activity[], metrics: DayMetric[], plan: { runDays: number[]; liftDays: number[] },
  intake: { kcal: number | null; proteinG: number | null }[],
): WeekNumbers {
  const inWeek = (d: string) => d >= week.start && d <= week.end;
  const before = (d: string) => d >= addDays(week.start, -28) && d < week.start;
  const wa = acts.filter((a) => inWeek(a.localDate));
  const runs = wa.filter((a) => a.sport === "run");
  const m = (name: string, f: (d: string) => boolean, k = 1) => r1(avg(metrics.filter((x) => x.metric === name && f(x.date)).map((x) => x.value * k)));
  const priorKm = acts.filter((a) => a.sport === "run" && before(a.localDate)).reduce((s, a) => s + (a.distanceM ?? 0) / 1000, 0);
  const logged = intake.filter((x) => x.kcal !== null && x.kcal > 0);
  return {
    runs: runs.length,
    runKm: r1(runs.reduce((s, a) => s + (a.distanceM ?? 0) / 1000, 0))!,
    lifts: wa.filter((a) => a.sport === "strength").length,
    trainingMin: Math.round(wa.reduce((s, a) => s + a.durationS, 0) / 60),
    plannedRuns: plan.runDays.length,
    plannedLifts: plan.liftDays.length,
    sleepH: m("sleep_s", inWeek, 1 / 3600), hrv: m("hrv_ms", inWeek), rhr: m("rhr_bpm", inWeek),
    baseline: { sleepH: m("sleep_s", before, 1 / 3600), hrv: m("hrv_ms", before), rhr: m("rhr_bpm", before), runKm: r1(priorKm / 4) },
    nutritionDays: logged.length,
    avgKcal: logged.length ? Math.round(avg(logged.map((x) => x.kcal!))!) : null,
    avgProteinG: logged.length ? Math.round(avg(logged.map((x) => x.proteinG ?? 0))!) : null,
  };
}

/** Plain observations, most important first. Thresholds are conservative so normal noise stays quiet. */
export function reviewNotes(w: WeekNumbers, targets: { kcal: number; proteinG: number } | null): ReviewNote[] {
  const n: ReviewNote[] = [];
  const done = w.runs + w.lifts, planned = w.plannedRuns + w.plannedLifts;
  if (planned > 0) n.push({ code: done >= planned ? "plan_met" : "plan_short", values: { done, planned } });
  if (w.hrv !== null && w.baseline.hrv !== null && w.hrv < w.baseline.hrv * 0.93) n.push({ code: "hrv_down", values: { v: w.hrv, b: w.baseline.hrv } });
  if (w.rhr !== null && w.baseline.rhr !== null && w.rhr >= w.baseline.rhr + 3) n.push({ code: "rhr_up", values: { v: w.rhr, b: w.baseline.rhr } });
  if (w.sleepH !== null && w.sleepH < 7) n.push({ code: "sleep_short", values: { v: w.sleepH } });
  if (w.baseline.runKm && w.runKm > w.baseline.runKm * 1.3 && w.runKm - w.baseline.runKm >= 5) n.push({ code: "run_jump", values: { v: w.runKm, b: w.baseline.runKm } });
  if (targets && w.nutritionDays >= 4 && w.avgProteinG !== null && w.avgProteinG < targets.proteinG * 0.8) n.push({ code: "protein_low", values: { v: w.avgProteinG, t: targets.proteinG } });
  if (w.nutritionDays < 4) n.push({ code: "nutrition_sparse", values: { d: w.nutritionDays } });
  return n;
}
