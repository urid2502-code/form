import "server-only";
import type { Db } from "@/lib/db";
import { addDays, today as todayDate } from "@/lib/dates";
import type { Modifier } from "@/lib/types";
import { resolveMetrics } from "@/lib/engine/dedup";
import { baseline, latest, series } from "@/lib/engine/baselines";
import { summariseLoad } from "@/lib/engine/load";
import { assessReadiness } from "@/lib/engine/readiness";
import { hrZones } from "@/lib/engine/zones";
import { assessFueling, computeTargets, dailyIntake, logStatus, needsApproval, remaining, type Targets } from "@/lib/engine/nutrition";
import { decideDay, plannedLoad, type DayDecision } from "@/lib/engine/plan-rules";
import type { CoachContext, Locale } from "@/lib/engine/context-types";
import { generatePlan, type PlanResult } from "@/lib/agents/orchestrator";
import { getCheckin, getProfile, getSources, getUser, kvGet, latestTargets, loadActivities, loadMetrics, loadNutrition } from "@/lib/store";

export async function buildContext(db: Db, userId: string, modifiersOverride?: Modifier[]): Promise<CoachContext> {
  const user = await getUser(db, userId);
  const tz = user?.timezone ?? "Asia/Jerusalem";
  const date = todayDate(tz);
  const locale = (user?.locale === "en" ? "en" : "he") as Locale;
  const { profile } = await getProfile(db, userId);
  const from = addDays(date, -45);
  const [rawMetrics, acts, food, checkin, sources, garminMax] = await Promise.all([
    loadMetrics(db, userId, from, date),
    loadActivities(db, userId, addDays(date, -90), date),
    loadNutrition(db, userId, addDays(date, -8), date),
    getCheckin(db, userId, date),
    getSources(db, userId),
    kvGet<number>(db, userId, "garmin_max_hr"),
  ]);
  const { chosen: points, conflicts } = resolveMetrics(rawMetrics);
  const rhrBase = baseline(points, "rhr_bpm", date);
  const load = summariseLoad(acts, date, profile.restingHr ?? rhrBase?.mean ?? null, profile.maxHr ?? garminMax ?? null);
  const modifiers = modifiersOverride ?? checkin?.modifiers ?? [];
  const ci = checkin ? { ...checkin, modifiers } : modifiers.length ? { modifiers } : null;
  const readiness = assessReadiness(points, date, load, ci);
  const zones = hrZones(profile, rhrBase?.mean ?? null, garminMax, acts.filter((a) => a.localDate >= addDays(date, -90)));
  const val = (m: string) => points.find((p) => p.metric === m && p.date === date)?.value ?? null;
  const weight = latest(points, "weight_kg", date, 30)?.value ?? profile.weightKg ?? null;
  const intake = dailyIntake(food, date);
  const yesterday = dailyIntake(food, addDays(date, -1));
  const hrvB = baseline(points, "hrv_ms", date);
  const sleepB = baseline(points, "sleep_s", date);

  const ctxBase: CoachContext = {
    date, locale, profile, weightKg: weight, readiness, load, zones,
    today: {
      hrvMs: val("hrv_ms"), rhrBpm: val("rhr_bpm"), sleepH: val("sleep_s") !== null ? Math.round((val("sleep_s")! / 3600) * 10) / 10 : null,
      sleepScore: val("sleep_score"), bodyBatteryHigh: val("body_battery_high"), stressAvg: val("stress_avg"),
    },
    baselines: {
      hrvMs: hrvB ? Math.round(hrvB.mean) : null,
      rhrBpm: rhrBase ? Math.round(rhrBase.mean) : null,
      sleepH: sleepB ? Math.round((sleepB.mean / 3600) * 10) / 10 : null,
    },
    conflicts: conflicts.filter((c) => c.date >= addDays(date, -2)),
    checkin: ci,
    modifiers,
    recentActivities: acts.filter((a) => a.localDate >= addDays(date, -7)).map((a) => ({ localDate: a.localDate, sport: a.sport, name: a.name, durationS: Math.round(a.durationS), distanceM: a.distanceM ? Math.round(a.distanceM) : null, avgHr: a.avgHr })),
    nutrition: {
      intake, yesterday, logStatus: "none",
      fueling: { completeDays: 0, avgIntakeCompleteDays: null, avgTarget: 0, underfueling: "not_enough_logs", proteinShortDays: 0 },
      mfpGoals: profile.mfpGoals ?? null,
    },
    sources: sources.map((s) => ({ provider: s.provider, status: s.status, lastSyncAt: s.last_sync_at ? new Date(s.last_sync_at).toISOString() : null })),
  };
  // Nutrition context needs targets, which need the day decision.
  const d = decideDay(ctxBase);
  const t = computeTargets(profile, weight, plannedLoad(d));
  const typicalDay = (dt: string) => {
    const tt = computeTargets(profile, weight, { dayType: "run", minutes: 45, intensity: "moderate" });
    return { kcal: tt?.baseKcal ?? 2200, proteinG: tt?.proteinG ?? 120, date: dt };
  };
  ctxBase.nutrition.logStatus = logStatus(intake, t?.kcal ?? 2000, true);
  ctxBase.nutrition.fueling = assessFueling(food, date, typicalDay);
  return ctxBase;
}

export interface TodayView {
  ctx: CoachContext;
  result: PlanResult;
  targets: Targets | null;
  targetsStatus: "approved" | "proposed" | "none";
  remaining: ReturnType<typeof remaining> | null;
  hrvTrend: { date: string; value: number }[];
  sleepTrend: { date: string; value: number }[];
  lastSync: string | null;
}

export async function getToday(db: Db, userId: string, opts: { modifiers?: Modifier[]; force?: boolean } = {}): Promise<TodayView> {
  const ctx = await buildContext(db, userId, opts.modifiers);
  let targets: Targets | null = null;
  const targetsFor = (d: DayDecision) => {
    targets = computeTargets(ctx.profile, ctx.weightKg, plannedLoad(d));
    return targets;
  };
  const result = await generatePlan(db, userId, ctx, targetsFor, { force: opts.force });
  if (!targets) targets = targetsFor(result.decision);
  const t = targets as Targets | null;

  // Approval: the stable base target only changes with the athlete's OK.
  let targetsStatus: TodayView["targetsStatus"] = "none";
  if (t) {
    const rows = await latestTargets(db, userId);
    const approved = rows.find((r) => r.origin === "form" && r.status === "approved");
    const pending = rows.find((r) => r.origin === "form" && r.status === "proposed");
    if (approved && !needsApproval(Number(approved.kcal), t.baseKcal)) targetsStatus = "approved";
    else {
      targetsStatus = "proposed";
      if (!pending || Math.abs(Number(pending.kcal) - t.baseKcal) > 20) {
        await db.query("update nutrition_targets set status = 'superseded' where user_id = $1 and origin = 'form' and status = 'proposed'", [userId]);
        await db.query(
          "insert into nutrition_targets (user_id, origin, effective_from, kcal, protein_g, carbs_g, fat_g, status, rationale) values ($1, 'form', $2, $3, $4, $5, $6, 'proposed', $7)",
          [userId, ctx.date, t.baseKcal, t.proteinG, t.carbsG, t.fatG, t.basis.join(",")],
        );
      }
    }
  }
  const sources = ctx.sources.map((s) => s.lastSyncAt).filter(Boolean).sort() as string[];
  const metrics = await loadMetrics(db, userId, addDays(ctx.date, -13), ctx.date);
  const { chosen } = resolveMetrics(metrics);
  return {
    ctx, result, targets: t, targetsStatus,
    remaining: t ? remaining(t, ctx.nutrition.intake) : null,
    hrvTrend: series(chosen, "hrv_ms", addDays(ctx.date, -13), ctx.date),
    sleepTrend: series(chosen, "sleep_s", addDays(ctx.date, -13), ctx.date).map((p) => ({ date: p.date, value: p.value / 3600 })),
    lastSync: sources[sources.length - 1] ?? null,
  };
}

export async function approveTargets(db: Db, userId: string) {
  const rows = await latestTargets(db, userId);
  const pending = rows.find((r) => r.origin === "form" && r.status === "proposed");
  if (!pending) return false;
  await db.query("update nutrition_targets set status = 'superseded' where user_id = $1 and origin = 'form' and status = 'approved'", [userId]);
  await db.query("update nutrition_targets set status = 'approved' where id = $1", [pending.id]);
  return true;
}
