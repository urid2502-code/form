import type { NutritionEntry, Profile } from "@/lib/types";
import { addDays } from "@/lib/dates";

/**
 * Nutrition Intelligence (deterministic part).
 * - Picks ONE source per day, because MyFitnessPal's data reaches FORM up to three times
 *   (its own export, via Apple Health, via Garmin). Sources are never added together.
 * - Uses only food intake. Exercise calories that MyFitnessPal, Garmin or Apple Health add to a
 *   "budget" are ignored, so exercise is never counted twice.
 * - Tells an incomplete log apart from low intake, and never treats an unlogged meal as not eaten.
 */
export const NUTRITION_SOURCE_PRIORITY = ["form", "myfitnesspal_csv", "apple_health", "garmin"];
const MEAL_LEVEL = new Set(["form", "myfitnesspal_csv"]);

export interface DayIntake {
  date: string;
  source: string | null; // main source used for the day ("mixed" when meals come from FORM and MyFitnessPal)
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  waterMl: number | null;
  meals: { meal: string; kcal: number | null; at: string | null; source: string }[];
  otherSources: string[]; // sources holding a copy that was not used
}

const add = (a: number | null, b: number | null | undefined) => (b === null || b === undefined ? a : (a ?? 0) + b);
const hasFood = (e: NutritionEntry) => [e.kcal, e.proteinG, e.carbsG, e.fatG].some((v) => v !== null && v !== undefined);

/**
 * Meal-level sources (FORM's own log, MyFitnessPal export) are merged per meal slot:
 * each slot comes from one source only, FORM first. So breakfast logged in FORM and dinner in
 * MyFitnessPal both count, but the same breakfast logged in both counts once.
 * Day totals (Apple Health, Garmin) are used only when no meal-level record exists for the day.
 */
export function dailyIntake(entries: NutritionEntry[], date: string): DayIntake {
  const day = entries.filter((e) => e.date === date);
  const food = day.filter(hasFood);
  const present = new Set(food.map((e) => e.source));
  const out: DayIntake = { date, source: null, kcal: null, proteinG: null, carbsG: null, fatG: null, fiberG: null, waterMl: null, meals: [], otherSources: [] };
  const take = (e: NutritionEntry) => {
    out.kcal = add(out.kcal, e.kcal);
    out.proteinG = add(out.proteinG, e.proteinG);
    out.carbsG = add(out.carbsG, e.carbsG);
    out.fatG = add(out.fatG, e.fatG);
    out.fiberG = add(out.fiberG, e.fiberG);
  };
  const mealLevel = food.filter((e) => MEAL_LEVEL.has(e.source));
  const used = new Set<string>();
  if (mealLevel.length) {
    const slots = new Map<string, NutritionEntry[]>();
    for (const e of mealLevel) {
      const slot = e.meal ?? "unknown";
      (slots.get(slot) ?? slots.set(slot, []).get(slot)!).push(e);
    }
    for (const [slot, xs] of slots) {
      const src = NUTRITION_SOURCE_PRIORITY.find((s) => xs.some((x) => x.source === s))!;
      used.add(src);
      const chosen = xs.filter((x) => x.source === src);
      chosen.forEach(take);
      const kcal = chosen.reduce<number | null>((s, x) => add(s, x.kcal), null);
      const at = chosen.map((x) => x.loggedAt).filter(Boolean).sort()[0] ?? null;
      out.meals.push({ meal: slot, kcal, at, source: src });
    }
  }
  // Day totals (Apple Health, Garmin) are copies of what other apps logged, MyFitnessPal above all.
  // FORM never writes food to Apple Health, so such a total does not contain FORM's own meals.
  const hasCsv = mealLevel.some((e) => e.source === "myfitnesspal_csv");
  if (!hasCsv) {
    const src = ["apple_health", "garmin"].find((s) => present.has(s));
    if (src) {
      let chosen = food.filter((e) => e.source === src);
      // Apple Health can hold food from more than one app. Prefer MyFitnessPal's own copy when present.
      if (src === "apple_health") {
        const mfp = chosen.filter((e) => /myfitnesspal/i.test(e.name ?? ""));
        if (mfp.length) chosen = mfp;
      }
      const dayKcal = chosen.reduce((s, e) => s + (e.kcal ?? 0), 0);
      const formKcal = out.kcal ?? 0;
      // Same meals logged in FORM and in the other app: the totals match closely, so count them once.
      const looksDuplicated = formKcal > 0 && Math.abs(dayKcal - formKcal) / Math.max(dayKcal, formKcal) <= 0.15;
      if (!looksDuplicated) {
        chosen.forEach(take);
        used.add(src);
        if (formKcal > 0) out.meals.push({ meal: "unknown", kcal: dayKcal, at: null, source: src });
      }
    }
  }
  out.source = used.size > 1 ? "mixed" : [...used][0] ?? null;
  out.otherSources = [...present].filter((s) => !used.has(s));
  out.meals.sort((a, b) => (a.at ?? "~").localeCompare(b.at ?? "~"));
  // Water: take the single best source.
  const water = ["form", "apple_health", "garmin", "myfitnesspal_csv"]
    .map((s) => day.filter((e) => e.source === s && e.waterMl))
    .find((xs) => xs.length);
  if (water) out.waterMl = water.reduce((s, e) => s + (e.waterMl ?? 0), 0);
  return out;
}

export type LogStatus = "none" | "in_progress" | "partial" | "likely_complete";

export function logStatus(intake: DayIntake, targetKcal: number, isToday: boolean): LogStatus {
  if (intake.kcal === null || intake.kcal === 0) return "none";
  if (isToday) return "in_progress";
  const mealCount = new Set(intake.meals.map((m) => m.meal)).size;
  if (intake.kcal < targetKcal * 0.5) return "partial";
  if (intake.meals.length > 0 && mealCount < 2) return "partial";
  return "likely_complete";
}

export interface FuelingAssessment {
  completeDays: number;
  avgIntakeCompleteDays: number | null;
  avgTarget: number;
  underfueling: "possible" | "no_signal" | "not_enough_logs";
  proteinShortDays: number;
}

/** Underfueling is only suggested from days that look fully logged. */
export function assessFueling(entries: NutritionEntry[], asOf: string, targetFor: (date: string) => { kcal: number; proteinG: number }): FuelingAssessment {
  const days = Array.from({ length: 7 }, (_, i) => addDays(asOf, -(i + 1)));
  let complete = 0, sum = 0, tSum = 0, proteinShort = 0;
  for (const d of days) {
    const t = targetFor(d);
    tSum += t.kcal;
    const intake = dailyIntake(entries, d);
    if (logStatus(intake, t.kcal, false) !== "likely_complete") continue;
    complete++;
    sum += intake.kcal ?? 0;
    if ((intake.proteinG ?? 0) < t.proteinG * 0.8) proteinShort++;
  }
  const avgTarget = tSum / days.length;
  if (complete < 3) return { completeDays: complete, avgIntakeCompleteDays: complete ? sum / complete : null, avgTarget, underfueling: "not_enough_logs", proteinShortDays: proteinShort };
  const avg = sum / complete;
  return { completeDays: complete, avgIntakeCompleteDays: Math.round(avg), avgTarget: Math.round(avgTarget), underfueling: avg < avgTarget * 0.75 ? "possible" : "no_signal", proteinShortDays: proteinShort };
}

// ---------- Targets ----------

export type DayType = "rest" | "recovery" | "strength" | "run" | "long_run" | "both" | "race";

export interface PlannedLoad {
  dayType: DayType;
  minutes: number;
  intensity: "easy" | "moderate" | "hard";
}

export interface Targets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
  bmr: number;
  baseKcal: number; // stable weekly figure
  dayAdjustmentKcal: number; // today's change for the planned training
  confidence: "high" | "low";
  basis: string[]; // machine-readable reasons for the explanation
}

const NEAT: Record<Profile["dailyActivity"], number> = { sedentary: 1.3, light: 1.45, active: 1.6 };

function sessionKcal(weightKg: number, p: PlannedLoad): number {
  const met: Record<DayType, number> = { rest: 0, recovery: 3, strength: 5, run: 9, long_run: 9.5, both: 7.5, race: 11 };
  const intensityK = p.intensity === "hard" ? 1.1 : p.intensity === "easy" ? 0.85 : 1;
  // Net of resting burn already counted in BMR.
  return Math.max(0, (met[p.dayType] * intensityK - 1) * weightKg * (p.minutes / 60));
}

function weeklyAverageExercise(profile: Profile, weightKg: number): number {
  const runs = profile.runDays.length * sessionKcal(weightKg, { dayType: "run", minutes: 45, intensity: "moderate" });
  const lifts = profile.liftDays.length * sessionKcal(weightKg, { dayType: "strength", minutes: Math.min(profile.minutesPerDay, 70), intensity: "moderate" });
  return (runs + lifts) / 7;
}

export function computeTargets(profile: Profile, weightKg: number | null, planned: PlannedLoad): Targets | null {
  const w = weightKg ?? profile.weightKg;
  if (!w) return null;
  const basis: string[] = [];
  let bmr: number;
  let confidence: Targets["confidence"] = "high";
  if (profile.age && profile.heightCm && profile.sex) {
    bmr = 10 * w + 6.25 * profile.heightCm - 5 * profile.age + (profile.sex === "male" ? 5 : -161);
    basis.push("bmr_mifflin");
  } else {
    bmr = 22 * w;
    confidence = "low";
    basis.push("bmr_estimate_missing_profile");
  }
  const maintenance = bmr * NEAT[profile.dailyActivity] + weeklyAverageExercise(profile, w);
  const top = profile.goals[0];
  let goalK = 1;
  if (top === "lose_fat") goalK = profile.goals.some((g) => g === "race" || g === "running_performance" || g === "endurance") ? 0.9 : 0.85;
  else if (top === "build_muscle") goalK = 1.08;
  else if (profile.goals.includes("lose_fat")) goalK = 0.93;
  let base = maintenance * goalK;
  if (goalK < 1) {
    base = Math.max(base, maintenance - 500);
    basis.push("deficit_capped_500");
  }
  base = Math.max(base, bmr * 1.2);
  basis.push(`goal_${top}`);

  const avgEx = weeklyAverageExercise(profile, w);
  const todayEx = sessionKcal(w, planned);
  const dayAdj = Math.max(-300, Math.min(500, todayEx - avgEx));
  let kcal = base + dayAdj;

  const proteinPerKg = ["build_muscle", "lose_fat", "strength"].includes(top) ? 2.0 : top === "endurance" || top === "running_performance" || top === "race" ? 1.6 : 1.8;
  const proteinG = proteinPerKg * w;
  let fatG = Math.max(0.8 * w, (kcal * 0.22) / 9);
  // Carbohydrate guidance per kg, by day type (sports-nutrition ranges).
  const carbFloorPerKg: Record<DayType, number> = { rest: 3, recovery: 3, strength: 3.5, run: 5, both: 5.5, long_run: 7, race: 8 };
  const carbFloor = carbFloorPerKg[planned.dayType] * w;
  let carbsG = (kcal - proteinG * 4 - fatG * 9) / 4;
  if (carbsG < carbFloor && (planned.dayType === "long_run" || planned.dayType === "race" || planned.dayType === "both" || planned.dayType === "run")) {
    // Fuel the session first: raise energy rather than starve the run.
    kcal += (carbFloor - carbsG) * 4;
    carbsG = carbFloor;
    basis.push("carbs_raised_for_session");
  } else if (carbsG < 2.5 * w) {
    fatG = Math.max(0.6 * w, fatG - ((2.5 * w - carbsG) * 4) / 9);
    carbsG = (kcal - proteinG * 4 - fatG * 9) / 4;
  }
  const waterMl = 35 * w + 600 * (planned.minutes / 60);
  const r = (x: number, s = 5) => Math.round(x / s) * s;
  return {
    kcal: r(kcal, 10), proteinG: r(proteinG), carbsG: r(carbsG), fatG: r(fatG), waterMl: r(waterMl, 50),
    bmr: Math.round(bmr), baseKcal: r(base, 10), dayAdjustmentKcal: r(dayAdj, 10), confidence, basis,
  };
}

export interface Remaining {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  waterMl: number | null;
}

export function remaining(t: Targets, intake: DayIntake): Remaining {
  const left = (target: number, got: number | null) => (got === null ? null : Math.round(target - got));
  return {
    kcal: left(t.kcal, intake.kcal),
    proteinG: left(t.proteinG, intake.proteinG),
    carbsG: left(t.carbsG, intake.carbsG),
    fatG: left(t.fatG, intake.fatG),
    waterMl: left(t.waterMl, intake.waterMl),
  };
}

/** A meaningful change to the stable base target needs the athlete's approval. */
export function needsApproval(previousBaseKcal: number | null, newBaseKcal: number): boolean {
  if (previousBaseKcal === null) return true;
  return Math.abs(newBaseKcal - previousBaseKcal) / previousBaseKcal > 0.05;
}
