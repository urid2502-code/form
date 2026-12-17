import "server-only";
import { z } from "zod";
import { createHash } from "node:crypto";
import type { Db } from "@/lib/db";
import type { CoachContext } from "@/lib/engine/context-types";
import { composeRulesPlan, decideDay, plannedLoad, type DayDecision } from "@/lib/engine/plan-rules";
import { DailyPlanSchema, type DailyPlan } from "@/lib/engine/plan-types";
import type { Targets } from "@/lib/engine/nutrition";
import { aiConfig, structuredCall, AiError } from "./provider";
import { HEAD_COACH_PROMPT, SPECIALIST_PROMPTS, SpecialistSchemas, type CoachId } from "./specialists";
import { reviewPlan, type SafetyCheck } from "./safety";
import { canUse, recordUsage } from "@/lib/ai-usage";

/**
 * Head Coach orchestration. Bounded: one round only.
 *   draft (rules) -> 4 specialists in parallel -> Head Coach merge -> Safety review.
 * At most 5 model calls per plan, cached by a hash of the inputs, with a daily cap.
 */
export interface PlanResult {
  plan: DailyPlan;
  engine: "ai" | "rules";
  engineNote: "ai_ok" | "ai_not_configured" | "ai_failed" | "ai_daily_cap" | "ai_disabled" | "ai_budget" | "cached";
  safety: { checks: SafetyCheck[]; replacedWithRules: boolean; textFixes: string[] };
  decision: DayDecision;
  generatedAt: string;
}

const DAILY_AI_CAP = Number(process.env.FORM_AI_DAILY_PLAN_CAP ?? 12);

export function compactContext(ctx: CoachContext, targets: Targets | null, d: DayDecision) {
  // Only what the coaches need. No name, no raw history, no identifiers.
  const { profile } = ctx;
  return {
    locale: ctx.locale,
    date: ctx.date,
    profile: {
      age: profile.age ?? null, sex: profile.sex ?? null, weightKg: ctx.weightKg, goals: profile.goals,
      raceDistanceKm: profile.raceDistanceKm ?? null, raceDate: profile.raceDate ?? null,
      minutesPerDay: profile.minutesPerDay, doubleSessionsOk: profile.doubleSessionsOk, equipment: profile.equipment,
      diet: profile.diet, coachingStyle: profile.coachingStyle,
    },
    readiness: { score: ctx.readiness.score, status: ctx.readiness.status, confidence: ctx.readiness.confidence, intensity: d.intensity, factors: ctx.readiness.factors, missing: ctx.readiness.missing, legsFatigued: ctx.readiness.legsFatigued, painOrIllness: ctx.readiness.medicalFlag },
    today: ctx.today,
    baselines: ctx.baselines,
    load: ctx.load,
    zones: ctx.zones,
    checkin: ctx.checkin,
    modifiers: ctx.modifiers,
    recentActivities: ctx.recentActivities,
    nutrition: { targets, intakeToday: ctx.nutrition.intake, logStatus: ctx.nutrition.logStatus, fueling: ctx.nutrition.fueling },
    decision: { dayType: d.dayType, run: d.run, strength: d.strength, capMinutes: d.capMinutes, reasons: d.reasons, scheduled: d.scheduled },
  };
}

export function inputsHash(obj: unknown): string {
  return createHash("sha256").update(JSON.stringify(obj)).digest("hex").slice(0, 32);
}

export async function generatePlan(db: Db, userId: string, ctx: CoachContext, targetsFor: (d: DayDecision) => Targets | null, opts: { force?: boolean } = {}): Promise<PlanResult> {
  const decision = decideDay(ctx);
  const targets = targetsFor(decision);
  const rulesPlan = composeRulesPlan(ctx, decision, targets);
  const context = compactContext(ctx, targets, decision);
  const hash = inputsHash(context);
  const generatedAt = new Date().toISOString();

  if (!opts.force) {
    const cached = await db.query<{ plan: DailyPlan; engine: "ai" | "rules"; safety: PlanResult["safety"]; created_at: string }>(
      "select plan, engine, safety, created_at from plans where user_id = $1 and date = $2 and inputs_hash = $3 order by created_at desc limit 1",
      [userId, ctx.date, hash],
    );
    // Reuse an AI plan for identical inputs; a rules plan is re-checked in case AI has since been configured.
    if (cached[0] && (cached[0].engine === "ai" || !aiConfig())) {
      return { plan: cached[0].plan, engine: cached[0].engine, engineNote: cached[0].engine === "ai" ? "cached" : "ai_not_configured", safety: cached[0].safety, decision, generatedAt: new Date(cached[0].created_at).toISOString() };
    }
  }

  const cfg = aiConfig();
  let engine: PlanResult["engine"] = "rules";
  let engineNote: PlanResult["engineNote"] = cfg ? "ai_ok" : "ai_not_configured";
  let candidate: DailyPlan = rulesPlan;

  const gate = await canUse(db, userId, "coaching", Boolean(cfg));
  if (cfg && !gate.allowed) engineNote = gate.reason === "budget" ? "ai_budget" : "ai_disabled";
  const onUsage = (u: Parameters<typeof recordUsage>[3]) => recordUsage(db, userId, "coaching", u);
  if (cfg && gate.allowed) {
    const used = await db.query<{ n: number }>("select count(*)::int as n from plans where user_id = $1 and date = $2 and engine = 'ai'", [userId, ctx.date]);
    if ((used[0]?.n ?? 0) >= DAILY_AI_CAP) engineNote = "ai_daily_cap";
    else {
      try {
        const payload = JSON.stringify({ CONTEXT: context, DRAFT: rulesPlan });
        const ids: CoachId[] = ["pace", "atlas", "reset", "fuel"];
        const specialists = await Promise.all(ids.map((id) =>
          structuredCall({ cfg, model: cfg.specialistModel, system: SPECIALIST_PROMPTS[id], user: payload, schema: SpecialistSchemas[id] as z.ZodTypeAny, toolName: `submit_${id}`, maxTokens: 1800, onUsage })
            .then((out) => ({ id, out }))
            .catch(() => ({ id, out: null })),
        ));
        const answered = specialists.filter((s) => s.out);
        if (answered.length < 2) throw new AiError("Too few specialists answered");
        candidate = await structuredCall({
          cfg, model: cfg.headModel, system: HEAD_COACH_PROMPT,
          user: JSON.stringify({ CONTEXT: context, DRAFT: rulesPlan, SPECIALISTS: Object.fromEntries(answered.map((s) => [s.id, s.out])) }),
          schema: DailyPlanSchema, toolName: "submit_daily_plan", maxTokens: 4000, onUsage,
        });
        engine = "ai";
      } catch {
        engineNote = "ai_failed";
        candidate = rulesPlan;
      }
    }
  }

  const review = reviewPlan(ctx, decision, candidate, rulesPlan, targets);
  if (review.replacedWithRules) engine = "rules";
  const safety = { checks: review.checks, replacedWithRules: review.replacedWithRules, textFixes: review.textFixes };
  await db.query(
    "insert into plans (user_id, date, inputs_hash, engine, plan, safety) values ($1, $2, $3, $4, $5::text::jsonb, $6::text::jsonb)",
    [userId, ctx.date, hash, engine, JSON.stringify(review.plan), JSON.stringify(safety)],
  );
  return { plan: review.plan, engine, engineNote, safety, decision, generatedAt };
}

export { plannedLoad };
