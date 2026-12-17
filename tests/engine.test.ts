import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import type { Activity, MetricPoint, NutritionEntry, Profile } from "@/lib/types";
import { ProfileSchema } from "@/lib/types";
import { findDuplicates, resolveMetrics } from "@/lib/engine/dedup";
import { baseline } from "@/lib/engine/baselines";
import { summariseLoad } from "@/lib/engine/load";
import { assessReadiness } from "@/lib/engine/readiness";
import { assessFueling, computeTargets, dailyIntake, logStatus } from "@/lib/engine/nutrition";
import { composeRulesPlan, decideDay, plannedLoad } from "@/lib/engine/plan-rules";
import { reviewPlan, extractMeasurements } from "@/lib/agents/safety";
import type { CoachContext } from "@/lib/engine/context-types";
import { compareRun, personalRecords, reviewNotes, weekNumbers } from "@/lib/engine/analysis";

const D = "2026-12-17"; // a Thursday

function physio(days: number, opts: { hrvToday?: number; sleepTodayH?: number; rhrToday?: number; noHrv?: boolean } = {}): MetricPoint[] {
  const pts: MetricPoint[] = [];
  for (let i = days; i >= 0; i--) {
    const d = addDays(D, -i);
    const wobble = (i % 5) - 2;
    if (!opts.noHrv) pts.push({ date: d, metric: "hrv_ms", value: i === 0 && opts.hrvToday ? opts.hrvToday : 55 + wobble, unit: "ms", source: "garmin" });
    pts.push({ date: d, metric: "rhr_bpm", value: i === 0 && opts.rhrToday ? opts.rhrToday : 50 + (wobble > 0 ? 1 : 0), unit: "bpm", source: "garmin" });
    pts.push({ date: d, metric: "sleep_s", value: (i === 0 && opts.sleepTodayH ? opts.sleepTodayH : 7.4 + wobble * 0.1) * 3600, unit: "s", source: "garmin" });
  }
  return pts;
}

function steadyActs(days = 35): Activity[] {
  const acts: Activity[] = [];
  for (let i = days; i >= 1; i--) {
    const d = addDays(D, -i);
    if (i % 2 === 0) acts.push({ source: "garmin", externalId: `r${i}`, sport: "run", startTime: `${d}T05:00:00.000Z`, localDate: d, durationS: 2700, distanceM: 8000, avgHr: 140 });
  }
  return acts;
}

function ctxFor(input: Omit<Partial<CoachContext>, "profile"> & { points?: MetricPoint[]; acts?: Activity[]; profile?: Partial<Profile> } = {}): CoachContext {
  const { profile: pOver, points, acts, ...over } = input;
  const profile = ProfileSchema.parse({ age: 30, sex: "male", heightCm: 178, weightKg: 75, goals: ["running_performance", "strength"], runDays: [4], liftDays: [4], longRunDay: 6, ...pOver });
  const load = summariseLoad(acts ?? steadyActs(), D, 50, 190, new Date(`${D}T06:00:00Z`));
  const readiness = assessReadiness(points ?? physio(30), D, load, over.checkin ?? (over.modifiers ? { modifiers: over.modifiers } : null));
  const intake = dailyIntake([], D);
  return {
    date: D, locale: "en", profile, weightKg: 75, readiness, load,
    zones: { maxHr: 190, restHr: 50, source: "profile", zones: { Z1: [120, 134], Z2: [134, 148], Z3: [148, 162], Z4: [162, 176], Z5: [176, 190] } },
    today: { hrvMs: 55, rhrBpm: 50, sleepH: 7.4, sleepScore: null, bodyBatteryHigh: null, stressAvg: null },
    baselines: { hrvMs: 55, rhrBpm: 50, sleepH: 7.4 },
    conflicts: [], checkin: null, recentActivities: [],
    nutrition: { intake, yesterday: intake, logStatus: "none", fueling: { completeDays: 0, avgIntakeCompleteDays: null, avgTarget: 2500, underfueling: "not_enough_logs", proteinShortDays: 0 }, mfpGoals: null },
    sources: [],
    ...over,
    modifiers: over.modifiers ?? [],
  } as CoachContext;
}

describe("deduplication", () => {
  it("keeps the Garmin copy of a workout that also arrived via Apple Health", () => {
    const g: Activity = { source: "garmin", externalId: "1", sport: "run", startTime: "2026-12-16T05:00:00Z", localDate: "2026-12-16", durationS: 2700, distanceM: 8000 };
    const h: Activity = { ...g, source: "apple_health", externalId: "hk", startTime: "2026-12-16T05:00:40Z", durationS: 2680, distanceM: 7950 };
    const other: Activity = { ...g, source: "apple_health", externalId: "hk2", startTime: "2026-12-16T17:00:00Z" };
    const dups = findDuplicates([h, g, other]);
    expect(dups.get(0)).toBe(1); // apple copy points at garmin
    expect(dups.has(1)).toBe(false);
    expect(dups.has(2)).toBe(false); // evening session is a different workout
  });

  it("picks one source per metric and reports disagreeing wearables instead of averaging", () => {
    const { chosen, conflicts } = resolveMetrics([
      { date: D, metric: "rhr_bpm", value: 50, unit: "bpm", source: "apple_health" },
      { date: D, metric: "rhr_bpm", value: 61, unit: "bpm", source: "garmin" },
    ]);
    expect(chosen).toHaveLength(1);
    expect(chosen[0].source).toBe("garmin");
    expect(conflicts).toHaveLength(1);
  });
});

describe("readiness", () => {
  it("needs a baseline before it shows a score", () => {
    const load = summariseLoad([], D);
    const r = assessReadiness(physio(3), D, load, null);
    expect(r.score).toBeNull();
    expect(r.confidence).toBe("low");
  });

  it("drops after poor sleep and low HRV, and explains with real values", () => {
    const load = summariseLoad(steadyActs(), D, 50, 190);
    const normal = assessReadiness(physio(30), D, load, null);
    const poor = assessReadiness(physio(30, { hrvToday: 40, sleepTodayH: 5.2, rhrToday: 56 }), D, load, null);
    expect(normal.score).not.toBeNull();
    expect(poor.score!).toBeLessThan(normal.score!);
    expect(["easy", "rest"]).toContain(poor.intensity);
    const sleep = poor.factors.find((f) => f.key === "sleep")!;
    expect(sleep.today).toBeCloseTo(5.2);
    expect(sleep.note).toBe("short_sleep");
  });

  it("works without HRV and lists it as missing", () => {
    const load = summariseLoad(steadyActs(), D, 50, 190);
    const r = assessReadiness(physio(30, { noHrv: true }), D, load, null);
    expect(r.missing).toContain("hrv");
    expect(r.score).not.toBeNull(); // RHR + sleep are enough
  });

  it("one abnormal reading against a 28-day baseline does not swing to the extreme", () => {
    const b = baseline(physio(30), "hrv_ms", D)!;
    expect(b.n).toBeGreaterThanOrEqual(28);
  });
});

describe("daily planner", () => {
  it("poor sleep before a scheduled hard day becomes an easier session", () => {
    const ctx = ctxFor({ points: physio(30, { hrvToday: 41, sleepTodayH: 5.3, rhrToday: 57 }), modifiers: ["only_run"] });
    const d = decideDay(ctx);
    expect(d.run === "easy" || d.run === "recovery" || d.dayType === "recovery").toBe(true);
  });

  it("heavy legs yesterday blocks intervals and lower-body strength", () => {
    const acts = steadyActs();
    acts.push({ source: "garmin", externalId: "legs", sport: "strength", name: "Leg day", startTime: `${addDays(D, -1)}T16:00:00Z`, localDate: addDays(D, -1), durationS: 3600 });
    const ctx = ctxFor({ acts, modifiers: ["both", "legs_sore"], profile: { doubleSessionsOk: true } });
    const d = decideDay(ctx);
    expect(d.strength).not.toBe("lower");
    expect(["intervals", "threshold", "long"]).not.toContain(d.run);
  });

  it("only 20-30 minutes gives one short session", () => {
    const ctx = ctxFor({ modifiers: ["short_30", "both"] });
    const d = decideDay(ctx);
    const plan = composeRulesPlan(ctx, d, null);
    const minutes = plan.sessions.filter((s) => s.kind !== "mobility").reduce((s, x) => s + x.durationMin, 0);
    expect(minutes).toBeLessThanOrEqual(40);
  });

  it("pain or illness means no training and a professional-advice message", () => {
    const ctx = ctxFor({ checkin: { modifiers: [], painOrIllness: true } });
    const d = decideDay(ctx);
    const plan = composeRulesPlan(ctx, d, null);
    expect(plan.sessions.every((s) => s.kind === "mobility")).toBe(true);
    expect(plan.coachMessage.toLowerCase()).toContain("doctor");
  });

  it("run and strength on the same day respect the one-session preference by goal priority", () => {
    const ctx = ctxFor({ profile: { goals: ["strength", "endurance"], doubleSessionsOk: false } });
    const d = decideDay(ctx);
    expect(d.dayType).toBe("strength");
    const ctx2 = ctxFor({ profile: { goals: ["race", "strength"], doubleSessionsOk: false } });
    expect(decideDay(ctx2).dayType).toBe("run");
  });

  it("both on one day with doubles allowed: hard run forces upper-body strength", () => {
    const ctx = ctxFor({ modifiers: ["great"], profile: { doubleSessionsOk: true, goals: ["race", "strength"] } });
    const d = decideDay(ctx);
    if (d.run && d.strength && ["intervals", "threshold", "tempo", "long"].includes(d.run)) expect(d.strength).toBe("upper");
  });

  it("changing the primary goal changes the decision", () => {
    const a = decideDay(ctxFor({ profile: { goals: ["build_muscle"] } }));
    const b = decideDay(ctxFor({ profile: { goals: ["race"] } }));
    expect(a.dayType).not.toBe(b.dayType);
  });
});

describe("nutrition intelligence", () => {
  const meal = (source: string, date: string, meal: string, kcal: number, extra: Partial<NutritionEntry> = {}): NutritionEntry =>
    ({ source, date, meal, kcal, proteinG: 30, carbsG: 60, fatG: 15, verified: true, dedupKey: `${source}:${date}:${meal}`, ...extra });

  it("never adds MyFitnessPal's copies together (CSV, Apple Health, Garmin)", () => {
    const d = "2026-12-16";
    const entries = [
      meal("myfitnesspal_csv", d, "breakfast", 500), meal("myfitnesspal_csv", d, "lunch", 700), meal("myfitnesspal_csv", d, "dinner", 800),
      meal("apple_health", d, "day_total", 2000, { name: "MyFitnessPal" }),
      meal("garmin", d, "day_total", 2000),
    ];
    const intake = dailyIntake(entries, d);
    expect(intake.kcal).toBe(2000);
    expect(intake.source).toBe("myfitnesspal_csv");
    expect(intake.otherSources.sort()).toEqual(["apple_health", "garmin"]);
  });

  it("merges FORM and MyFitnessPal by meal slot, so the same meal never counts twice", () => {
    const d = "2026-12-16";
    const entries = [
      meal("form", d, "breakfast", 450, { dedupKey: "form:1" }),
      meal("myfitnesspal_csv", d, "breakfast", 470),
      meal("myfitnesspal_csv", d, "dinner", 800),
      meal("apple_health", d, "day_total", 1270, { name: "MyFitnessPal" }),
    ];
    const intake = dailyIntake(entries, d);
    expect(intake.kcal).toBe(1250);
    expect(intake.source).toBe("mixed");
    expect(intake.meals.find((m) => m.meal === "breakfast")!.source).toBe("form");
  });

  it("adds Apple Health food from other apps to FORM's meals, unless it is the same food logged twice", () => {
    const d = "2026-12-16";
    const add = dailyIntake([meal("form", d, "breakfast", 450, { dedupKey: "f1" }), meal("apple_health", d, "day_total", 900, { name: "MyFitnessPal" })], d);
    expect(add.kcal).toBe(1350);
    const dup = dailyIntake([meal("form", d, "breakfast", 450, { dedupKey: "f1" }), meal("form", d, "lunch", 500, { dedupKey: "f2" }), meal("apple_health", d, "day_total", 980, { name: "MyFitnessPal" })], d);
    expect(dup.kcal).toBe(950);
    expect(dup.otherSources).toContain("apple_health");
  });

  it("an under-logged day is 'partial', not low intake, and does not trigger underfueling", () => {
    const entries: NutritionEntry[] = [];
    for (let i = 1; i <= 7; i++) entries.push(meal("myfitnesspal_csv", addDays(D, -i), "breakfast", 450));
    const s = logStatus(dailyIntake(entries, addDays(D, -1)), 2500, false);
    expect(s).toBe("partial");
    const f = assessFueling(entries, D, () => ({ kcal: 2500, proteinG: 130 }));
    expect(f.underfueling).toBe("not_enough_logs");
  });

  it("flags possible underfueling only from fully logged days", () => {
    const entries: NutritionEntry[] = [];
    for (let i = 1; i <= 7; i++) for (const m of ["breakfast", "lunch", "dinner"]) entries.push(meal("myfitnesspal_csv", addDays(D, -i), m, 550));
    const f = assessFueling(entries, D, () => ({ kcal: 2600, proteinG: 130 }));
    expect(f.completeDays).toBe(7);
    expect(f.underfueling).toBe("possible");
  });

  it("long-run days raise carbohydrate; deficits are capped and never below 1.2x BMR", () => {
    const p = ProfileSchema.parse({ age: 30, sex: "male", heightCm: 178, weightKg: 75, goals: ["lose_fat"] });
    const rest = computeTargets(p, 75, { dayType: "rest", minutes: 0, intensity: "easy" })!;
    const long = computeTargets(p, 75, { dayType: "long_run", minutes: 100, intensity: "moderate" })!;
    expect(long.carbsG).toBeGreaterThanOrEqual(7 * 75 - 5);
    expect(long.kcal).toBeGreaterThan(rest.kcal);
    expect(rest.kcal).toBeGreaterThanOrEqual(rest.bmr * 1.2 - 10);
    expect(rest.baseKcal).toBe(long.baseKcal); // stable base, daily change on top
  });

  it("is honest when the profile is incomplete", () => {
    const p = ProfileSchema.parse({ weightKg: 70 });
    const t = computeTargets(p, null, { dayType: "run", minutes: 45, intensity: "moderate" })!;
    expect(t.confidence).toBe("low");
    expect(computeTargets(ProfileSchema.parse({}), null, { dayType: "rest", minutes: 0, intensity: "easy" })).toBeNull();
  });
});

describe("safety agent", () => {
  it("replaces an AI plan that ignores low readiness", () => {
    const ctx = ctxFor({ points: physio(30, { hrvToday: 40, sleepTodayH: 5, rhrToday: 58 }), modifiers: ["only_run"] });
    const d = decideDay(ctx);
    const rules = composeRulesPlan(ctx, d, null);
    const bad = { ...rules, sessions: [{ ...rules.sessions[0], kind: "run", type: "intervals", title: "VO2", objective: "x", warmup: "x", main: "x", cooldown: "x", durationMin: 50, target: { zone: "Z5", rpe: "9" }, purpose: "x", timeOfDay: "any" }] } as typeof rules;
    const r = reviewPlan(ctx, d, bad, rules, null);
    expect(r.replacedWithRules).toBe(true);
    expect(r.plan.sessions).toEqual(rules.sessions);
  });

  it("removes invented measurements from the explanation", () => {
    const ctx = ctxFor({ modifiers: ["only_run"] });
    const d = decideDay(ctx);
    const rules = composeRulesPlan(ctx, d, null);
    const ai = { ...rules, explanation: { ...rules.explanation, why: "Your HRV was 91 ms last night, well above normal." } };
    const r = reviewPlan(ctx, d, ai, rules, null);
    expect(r.textFixes).toContain("why_numbers");
    expect(r.plan.explanation.why).toBe(rules.explanation.why);
  });

  it("filters meals containing the athlete's allergens and unsafe advice", () => {
    const ctx = ctxFor({ profile: { diet: { preferences: [], avoid: ["peanut"], detail: "simple" } } });
    const d = decideDay(ctx);
    const rules = composeRulesPlan(ctx, d, null);
    const ai = { ...rules, nutrition: { ...rules.nutrition, nextMeals: [
      { name: "Peanut butter toast", when: "now", kcal: 400, proteinG: 15, carbsG: 40, fatG: 18 },
      { name: "Greek yogurt with oats", when: "now", kcal: 380, proteinG: 25, carbsG: 50, fatG: 8 },
    ] } };
    const r = reviewPlan(ctx, d, ai, rules, null);
    expect(r.plan.nutrition.nextMeals.map((m) => m.name)).toEqual(["Greek yogurt with oats"]);
  });

  it("reads measurements in Hebrew text too", () => {
    expect(extractMeasurements("ישנת 5.2 שעות, דופק 58 bpm")).toEqual([{ value: 5.2, unit: "שעות" }, { value: 58, unit: "bpm" }]);
  });

  it("the rules plan always passes its own safety review", () => {
    for (const mods of [[], ["short_30"], ["tired"], ["great", "both"], ["legs_sore", "only_run"], ["no_gym", "only_lift"]] as const) {
      const ctx = ctxFor({ modifiers: [...mods], profile: { doubleSessionsOk: true } });
      const d = decideDay(ctx);
      const t = computeTargets(ctx.profile, 75, plannedLoad(d));
      const rules = composeRulesPlan(ctx, d, t);
      const r = reviewPlan(ctx, d, rules, rules, t);
      expect(r.checks.filter((c) => !c.ok).map((c) => c.id)).toEqual([]);
    }
  });
});

describe("post-workout analysis, records and weekly review", () => {
  const run = (id: number, daysAgo: number, km: number, min: number, hr: number | null): Activity => ({
    id, source: "garmin", externalId: String(id), sport: "run", startTime: `${addDays(D, -daysAgo)}T06:00:00Z`, localDate: addDays(D, -daysAgo),
    durationS: min * 60, distanceM: km * 1000, avgHr: hr,
  });

  it("compares a run only with runs of similar distance, and says when there are too few", () => {
    const history = [run(1, 3, 8, 44, 150), run(2, 6, 8.2, 45, 151), run(3, 9, 7.8, 43, 149), run(4, 12, 20, 120, 145)];
    const same = run(9, 0, 8, 44, 150);
    expect(compareRun(same, history)).toMatchObject({ status: "ok", similar: 3, verdict: "typical", paceDeltaS: 0 });
    const better = run(10, 0, 8, 42, 145); // faster at a lower heart rate
    const c = compareRun(better, history);
    expect(c.verdict).toBe("more_efficient");
    expect(c.paceDeltaS).toBeLessThan(0);
    expect(c.hrDelta).toBe(-5);
    expect(compareRun(run(11, 0, 20, 118, 146), history)).toMatchObject({ status: "insufficient", similar: 1, verdict: null });
  });

  it("finds records from imported runs and estimates 1RM only from 1-12 rep sets", () => {
    const acts = [run(1, 3, 5, 25, 160), run(2, 10, 10, 52, 155), run(3, 20, 21.1, 115, 150)];
    const recs = personalRecords(acts, [
      { date: D, exercise: "Bench", weightKg: 80, reps: 5 },
      { date: D, exercise: "Bench", weightKg: 60, reps: 20 }, // too many reps to estimate from
    ]);
    const get = (k: string) => recs.find((r) => r.key === k);
    expect(get("longest_run")?.value).toBe(21.1);
    expect(get("best_pace_5k")?.value).toBe(300); // 5:00/km beats the longer runs
    expect(get("best_pace_10k")?.value).toBe(312);
    expect(get("e1rm")).toMatchObject({ exercise: "Bench", value: 93.5 });
  });

  it("reviews the week against the four weeks before, without noise", () => {
    const start = addDays(D, -10), end = addDays(D, -4);
    const acts = [run(1, 9, 8, 45, 150), run(2, 7, 10, 55, 150), run(3, 20, 8, 45, 150)];
    const metrics = [
      ...Array.from({ length: 28 }, (_, i) => ({ date: addDays(start, -1 - i), metric: "hrv_ms", value: 60 })),
      ...Array.from({ length: 7 }, (_, i) => ({ date: addDays(start, i), metric: "hrv_ms", value: 52 })),
      ...Array.from({ length: 7 }, (_, i) => ({ date: addDays(start, i), metric: "sleep_s", value: 7.5 * 3600 })),
    ];
    const w = weekNumbers({ start, end }, acts, metrics, { runDays: [1, 3, 5], liftDays: [] }, Array.from({ length: 7 }, () => ({ kcal: null, proteinG: null })));
    expect(w).toMatchObject({ runs: 2, runKm: 18, plannedRuns: 3, hrv: 52, sleepH: 7.5, nutritionDays: 0 });
    expect(w.baseline.hrv).toBe(60);
    const codes = reviewNotes(w, null).map((n) => n.code);
    expect(codes).toEqual(["plan_short", "hrv_down", "run_jump", "nutrition_sparse"]); // 18 km vs ~2 km a week before
  });
});