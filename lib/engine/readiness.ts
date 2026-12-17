import type { CheckIn, MetricPoint } from "@/lib/types";
import { deviation, type Deviation } from "./baselines";
import type { LoadSummary } from "./load";

/**
 * FORM readiness: an explainable blend of the athlete's own trends.
 * It is a training guide, not a clinically validated measurement, and the UI says so.
 * All arithmetic is here, deterministic; the AI coaches only read the result.
 */
export type Intensity = "hard" | "moderate" | "easy" | "rest";
export type FactorKey = "hrv" | "rhr" | "sleep" | "load" | "subjective";

export interface Factor {
  key: FactorKey;
  component: number; // -2.5..2.5, positive helps readiness
  weight: number;
  today: number | null;
  baselineMean: number | null;
  unit: string;
  note: string; // machine note used by the UI and the coaches, e.g. "below_baseline"
}

export interface Readiness {
  score: number | null;
  status: "high" | "moderate" | "low" | "very_low" | "unknown";
  confidence: "high" | "medium" | "low";
  intensity: Intensity;
  factors: Factor[];
  missing: FactorKey[];
  medicalFlag: boolean;
  legsFatigued: boolean;
}

const W: Record<FactorKey, number> = { hrv: 0.3, rhr: 0.2, sleep: 0.25, load: 0.15, subjective: 0.1 };
const clamp = (x: number, lo = -2.5, hi = 2.5) => Math.min(hi, Math.max(lo, x));

function devNote(d: Deviation, higherIsBetter: boolean): string {
  if (d.z === null) return "no_baseline";
  const good = higherIsBetter ? d.z : -d.z;
  if (good <= -1) return "worse_than_baseline";
  if (good >= 1) return "better_than_baseline";
  return "near_baseline";
}

export function assessReadiness(points: MetricPoint[], asOf: string, load: LoadSummary, checkin?: CheckIn | null): Readiness {
  const factors: Factor[] = [];
  const missing: FactorKey[] = [];

  const hrv = deviation(points, "hrv_ms", asOf);
  if (hrv.z !== null) factors.push({ key: "hrv", component: clamp(hrv.z), weight: W.hrv, today: hrv.today, baselineMean: hrv.baseline!.mean, unit: "ms", note: devNote(hrv, true) });
  else missing.push("hrv");

  const rhr = deviation(points, "rhr_bpm", asOf);
  if (rhr.z !== null) factors.push({ key: "rhr", component: clamp(-rhr.z), weight: W.rhr, today: rhr.today, baselineMean: rhr.baseline!.mean, unit: "bpm", note: devNote(rhr, false) });
  else missing.push("rhr");

  const sleep = deviation(points, "sleep_s", asOf);
  if (sleep.today !== null) {
    const hours = sleep.today / 3600;
    let c = sleep.z !== null ? clamp(sleep.z) : 0;
    if (hours < 6) c = Math.min(c, -1);
    if (hours < 5) c = Math.min(c, -2);
    if (sleep.z === null && hours >= 7) c = 0.5;
    factors.push({
      key: "sleep", component: c, weight: W.sleep, today: hours, baselineMean: sleep.baseline ? sleep.baseline.mean / 3600 : null, unit: "h",
      note: hours < 6 ? "short_sleep" : sleep.z === null ? "no_baseline" : devNote(sleep, true),
    });
  } else missing.push("sleep");

  if (load.daysWithData >= 7) {
    let c = 0;
    let note = "balanced";
    if (load.acwr !== null && load.acwr > 1.3) { c = clamp(-(load.acwr - 1.3) * 5); note = "load_spike"; }
    else if (load.acwr !== null && load.acwr < 0.8) { c = 0.5; note = "fresh"; }
    if (load.hardSessions3d >= 2) { c = Math.min(c, -1); note = "consecutive_hard"; }
    factors.push({ key: "load", component: c, weight: W.load, today: load.acwr, baselineMean: 1, unit: "ratio", note });
  } else missing.push("load");

  const mods = checkin?.modifiers ?? [];
  const subj: number[] = [];
  if (checkin?.energy) subj.push((checkin.energy - 3) * 0.8);
  if (checkin?.soreness) subj.push(-(checkin.soreness - 2) * 0.6);
  if (checkin?.stress) subj.push(-(checkin.stress - 2) * 0.4);
  if (checkin?.sleepQuality) subj.push((checkin.sleepQuality - 3) * 0.5);
  if (mods.includes("tired")) subj.push(-1.2);
  if (mods.includes("great")) subj.push(0.8);
  if (subj.length) {
    const c = clamp(subj.reduce((a, b) => a + b, 0) / subj.length);
    factors.push({ key: "subjective", component: c, weight: W.subjective * (subj.length > 1 ? 1.5 : 1), today: null, baselineMean: null, unit: "", note: c < -0.5 ? "feels_tired" : c > 0.5 ? "feels_good" : "feels_ok" });
  } else missing.push("subjective");

  const presentWeight = factors.reduce((s, f) => s + f.weight, 0);
  const hasPhysio = factors.some((f) => f.key === "hrv" || f.key === "rhr") && factors.some((f) => f.key === "sleep");
  const avg = presentWeight > 0 ? factors.reduce((s, f) => s + f.component * f.weight, 0) / presentWeight : 0;
  const score = hasPhysio ? Math.round(Math.min(100, Math.max(0, 62 + 13 * avg))) : null;

  const minN = Math.min(hrv.baseline?.n ?? 0, rhr.baseline?.n ?? 0, sleep.baseline?.n ?? 0);
  const confidence: Readiness["confidence"] = !hasPhysio ? "low" : presentWeight >= 0.8 && minN >= 14 ? "high" : presentWeight >= 0.55 ? "medium" : "low";

  let status: Readiness["status"] = "unknown";
  let intensity: Intensity = "moderate";
  const value = score ?? (factors.length ? 62 + 13 * avg : null);
  if (value !== null) {
    if (value >= 70) { status = "high"; intensity = "hard"; }
    else if (value >= 50) { status = "moderate"; intensity = "moderate"; }
    else if (value >= 35) { status = "low"; intensity = "easy"; }
    else { status = "very_low"; intensity = "rest"; }
    if (score === null) status = "unknown"; // no score shown without physiology, but intensity still guided
  }
  // Without physiology, never prescribe "hard" on subjective data alone.
  if (score === null && intensity === "hard") intensity = "moderate";

  const medicalFlag = Boolean(checkin?.painOrIllness);
  if (medicalFlag) intensity = "rest";
  if (mods.includes("rest_day")) intensity = "rest";

  const legsFatigued = mods.includes("legs_sore") || (checkin?.soreness ?? 0) >= 4 || (load.lastLowerBodyHoursAgo !== null && load.lastLowerBodyHoursAgo < 20 && load.hardSessions3d >= 1);

  return { score, status, confidence, intensity, factors, missing, medicalFlag, legsFatigued };
}
