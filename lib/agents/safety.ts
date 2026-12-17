import type { CoachContext } from "@/lib/engine/context-types";
import type { DayDecision } from "@/lib/engine/plan-rules";
import type { DailyPlan, RunSession, StrengthSession } from "@/lib/engine/plan-types";
import type { Targets } from "@/lib/engine/nutrition";

/**
 * Safety and Quality agent. Deterministic on purpose: it checks every plan, AI or not,
 * before the athlete sees it. Session problems send the whole plan back to the safe rules plan;
 * text problems (an invented number, unsafe food advice) replace only that text.
 */
export interface SafetyCheck {
  id: string;
  ok: boolean;
  detail?: string;
}

export interface SafetyResult {
  plan: DailyPlan;
  checks: SafetyCheck[];
  replacedWithRules: boolean;
  textFixes: string[];
}

const HARD_RUNS: RunSession["type"][] = ["intervals", "threshold", "long", "tempo"];
const VERY_HARD: RunSession["type"][] = ["intervals", "threshold"];
const UNSAFE_FOOD = /(fast(ing)?\b|skip (a |the )?meal|under 1[0-2]00 ?kcal|laxative|diuretic|detox|sauna suit|צום|לדלג על ארוחה|משלשל|משתן)/i;

/** Numbers with units that the text claims as measurements. */
export function extractMeasurements(text: string): { value: number; unit: string }[] {
  const re = /(\d+(?:[.,]\d+)?)\s*(ms|מ״ש|מ"ש|bpm|h\b|hours?|שעות|kcal|קלוריות|km|ק״מ|ק"מ)/gi;
  const out: { value: number; unit: string }[] = [];
  for (const m of text.replace(/[\u2066-\u2069]/g, "").matchAll(re)) out.push({ value: Number(m[1].replace(",", ".")), unit: m[2].toLowerCase() });
  return out;
}

function unitKind(u: string): "ms" | "bpm" | "h" | "kcal" | "km" | null {
  if (u === "ms" || u.startsWith("מ")) return u.startsWith("מ") ? "ms" : "ms";
  if (u === "bpm") return "bpm";
  if (u === "h" || u.startsWith("hour") || u === "שעות") return "h";
  if (u === "kcal" || u === "קלוריות") return "kcal";
  if (u === "km" || u.startsWith("ק")) return "km";
  return null;
}

/** Every value the context or plan legitimately contains, by unit. */
function knownValues(ctx: CoachContext, targets: Targets | null, plan: DailyPlan): Record<string, number[]> {
  const k: Record<string, number[]> = { ms: [], bpm: [], h: [], kcal: [], km: [] };
  const push = (u: string, v: number | null | undefined) => { if (v !== null && v !== undefined && Number.isFinite(v)) k[u].push(v); };
  push("ms", ctx.today.hrvMs); push("ms", ctx.baselines.hrvMs);
  push("bpm", ctx.today.rhrBpm); push("bpm", ctx.baselines.rhrBpm); push("bpm", ctx.zones?.maxHr); push("bpm", ctx.zones?.restHr);
  for (const z of Object.values(ctx.zones?.zones ?? {})) { push("bpm", z[0]); push("bpm", z[1]); }
  push("h", ctx.today.sleepH); push("h", ctx.baselines.sleepH); [7, 8, 9, 1, 2, 3].forEach((h) => push("h", h));
  push("kcal", targets?.kcal); push("kcal", targets?.baseKcal); push("kcal", ctx.nutrition.intake.kcal); push("kcal", ctx.nutrition.yesterday.kcal);
  for (const m of plan.nutrition.nextMeals) push("kcal", m.kcal);
  push("km", ctx.load.runKm7); push("km", ctx.load.runKmPrev7);
  for (const s of plan.sessions) if (s.kind === "run") push("km", s.distanceKm ?? null);
  return k;
}

function textHasInventedNumbers(text: string, known: Record<string, number[]>): boolean {
  return extractMeasurements(text).some(({ value, unit }) => {
    const kind = unitKind(unit);
    if (!kind) return false;
    const tol = kind === "h" ? 0.35 : kind === "kcal" ? Math.max(60, value * 0.06) : kind === "km" ? 1 : 2.5;
    return !known[kind].some((v) => Math.abs(v - value) <= tol);
  });
}

export function reviewPlan(ctx: CoachContext, d: DayDecision, plan: DailyPlan, rulesPlan: DailyPlan, targets: Targets | null): SafetyResult {
  const checks: SafetyCheck[] = [];
  const training = plan.sessions.filter((s) => s.kind !== "mobility");
  const runs = plan.sessions.filter((s): s is RunSession => s.kind === "run");
  const lifts = plan.sessions.filter((s): s is StrengthSession => s.kind === "strength");
  const totalMin = training.reduce((s, x) => s + x.durationMin, 0);

  checks.push({ id: "no_training_when_unwell", ok: !(ctx.readiness.medicalFlag && training.length > 0) });
  checks.push({ id: "rest_respected", ok: !(d.intensity === "rest" && training.length > 0) });
  checks.push({
    id: "intensity_within_readiness",
    ok: !runs.some((r) => (d.intensity === "easy" && HARD_RUNS.includes(r.type)) || (d.intensity === "moderate" && VERY_HARD.includes(r.type))),
  });
  checks.push({ id: "load_flags_respected", ok: !((ctx.load.flags.includes("load_spike") || ctx.load.flags.includes("run_volume_jump")) && runs.some((r) => VERY_HARD.includes(r.type))) });
  checks.push({ id: "legs_fatigue_respected", ok: !(ctx.readiness.legsFatigued && (lifts.some((l) => l.focus === "lower") || runs.some((r) => VERY_HARD.includes(r.type) || r.type === "long"))) });
  const longRunOk = runs.some((r) => r.type === "long");
  checks.push({ id: "time_cap", ok: longRunOk ? totalMin <= Math.max(d.capMinutes, 130) : totalMin <= d.capMinutes + 10, detail: `${totalMin} min` });
  checks.push({ id: "session_count", ok: training.length <= (ctx.profile.doubleSessionsOk || ctx.modifiers.includes("both") ? 2 : 1) || (training.length === 2 && totalMin <= d.capMinutes + 10) });
  checks.push({ id: "easy_volume", ok: !(d.intensity === "easy" && lifts.some((l) => l.exercises.some((e) => e.sets > 3))) });

  const sessionFail = checks.some((c) => !c.ok);
  let out: DailyPlan = sessionFail ? { ...rulesPlan, nutrition: { ...rulesPlan.nutrition, nextMeals: plan.nutrition.nextMeals } } : plan;

  // Text-level checks.
  const textFixes: string[] = [];
  const known = knownValues(ctx, targets, out);
  if (!sessionFail) {
    if (textHasInventedNumbers(out.explanation.why, known)) { out = { ...out, explanation: { ...out.explanation, why: rulesPlan.explanation.why } }; textFixes.push("why_numbers"); }
    if (textHasInventedNumbers(out.coachMessage, known)) { out = { ...out, coachMessage: rulesPlan.coachMessage }; textFixes.push("coach_message_numbers"); }
    const notes = out.specialistNotes.filter((n) => !textHasInventedNumbers(n.note, known));
    if (notes.length !== out.specialistNotes.length) { out = { ...out, specialistNotes: notes }; textFixes.push("specialist_numbers"); }
  }
  // Food safety and the athlete's own exclusions.
  const avoid = ctx.profile.diet.avoid.map((a) => a.trim().toLowerCase()).filter(Boolean);
  const meals = out.nutrition.nextMeals.filter((m) => !avoid.some((a) => m.name.toLowerCase().includes(a)) && !UNSAFE_FOOD.test(m.name));
  if (meals.length !== out.nutrition.nextMeals.length) textFixes.push("meal_filtered");
  const remainingKcal = targets && ctx.nutrition.intake.kcal !== null ? targets.kcal - ctx.nutrition.intake.kcal : targets?.kcal ?? null;
  const mealsInBudget = remainingKcal === null ? meals : meals.filter((m) => m.kcal <= Math.max(remainingKcal, 0) + 400);
  if (mealsInBudget.length !== meals.length) textFixes.push("meal_over_budget");
  out = { ...out, nutrition: { ...out.nutrition, nextMeals: mealsInBudget } };
  for (const field of ["note", "preWorkout", "postWorkout"] as const) {
    const v = out.nutrition[field];
    if (v && UNSAFE_FOOD.test(v)) { out = { ...out, nutrition: { ...out.nutrition, [field]: rulesPlan.nutrition[field] ?? null } }; textFixes.push(`unsafe_${field}`); }
  }
  if (ctx.readiness.medicalFlag) out = { ...out, coachMessage: rulesPlan.coachMessage };

  checks.push({ id: "text_grounded", ok: textFixes.length === 0, detail: textFixes.join(",") || undefined });
  return { plan: out, checks, replacedWithRules: sessionFail, textFixes };
}
