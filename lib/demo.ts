import "server-only";
import type { Db } from "@/lib/db";
import { addDays, today, weekday } from "@/lib/dates";
import type { Activity, MetricPoint, NutritionEntry, Profile } from "@/lib/types";
import { ensureUser, saveProfile, setSource, upsertActivities, upsertMetrics, upsertNutrition } from "@/lib/store";

/**
 * Demo mode: clearly labelled synthetic data under its own user id ("demo").
 * It never touches the real athlete's rows and is never used as a silent fallback.
 */
export const DEMO_USER = "demo";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const g = globalThis as unknown as { __formDemoSeed?: Promise<void> };

/** Single-flight: concurrent requests share one seeding run. */
export function seedDemo(db: Db): Promise<void> {
  if (!g.__formDemoSeed) g.__formDemoSeed = seedDemoOnce(db).finally(() => { g.__formDemoSeed = undefined; });
  return g.__formDemoSeed;
}

async function seedDemoOnce(db: Db) {
  const existing = await db.query<{ n: number }>("select count(*)::int as n from daily_metrics where user_id = $1", [DEMO_USER]);
  const marker = await db.query<{ value: string }>("select value from kv where user_id = $1 and key = 'demo_seeded_for'", [DEMO_USER]).catch(() => []);
  const end = today("Asia/Jerusalem");
  if ((existing[0]?.n ?? 0) > 0 && marker[0]?.value === end) return;
  await db.query("delete from users where id = $1", [DEMO_USER]);
  await ensureUser(db, DEMO_USER, true);
  const profile: Profile = {
    name: "Noa", age: 29, sex: "female", heightCm: 168, weightKg: 61, dailyActivity: "light",
    goals: ["running_performance", "strength", "general_fitness"], raceDistanceKm: 21.1,
    runDays: [0, 2, 4, 5], liftDays: [1, 3], longRunDay: 5, minutesPerDay: 60, doubleSessionsOk: false,
    equipment: "full_gym", diet: { preferences: ["Mediterranean"], avoid: ["peanuts"], detail: "simple" },
    coachingStyle: "direct",
  };
  await saveProfile(db, DEMO_USER, profile);

  const r = rng(42);
  const n = (mean: number, sd: number) => mean + sd * (r() + r() + r() - 1.5) * 1.15;
  const metrics: MetricPoint[] = [];
  const acts: Activity[] = [];
  const food: NutritionEntry[] = [];
  const start = addDays(end, -44);
  for (let i = 0, d = start; d <= end; i++, d = addDays(d, 1)) {
    const isToday = d === end;
    const isYesterday = d === addDays(end, -1);
    // Physiology: a normal block, then last night slightly worse (short sleep, lower HRV).
    metrics.push({ date: d, metric: "hrv_ms", value: Math.round(isToday ? 51 : n(56, 4)), unit: "ms", source: "garmin" });
    metrics.push({ date: d, metric: "rhr_bpm", value: Math.round(isToday ? 53 : n(51, 1.5)), unit: "bpm", source: "garmin" });
    metrics.push({ date: d, metric: "sleep_s", value: Math.round((isToday ? 6.5 : n(7.4, 0.45)) * 3600), unit: "s", source: "garmin" });
    metrics.push({ date: d, metric: "sleep_score", value: Math.round(isToday ? 64 : n(80, 5)), unit: "score", source: "garmin" });
    metrics.push({ date: d, metric: "body_battery_high", value: Math.round(isToday ? 68 : n(84, 6)), unit: "score", source: "garmin" });
    metrics.push({ date: d, metric: "stress_avg", value: Math.round(n(28, 5)), unit: "score", source: "garmin" });
    if (!isToday) metrics.push({ date: d, metric: "steps", value: Math.round(n(9500, 1800)), unit: "count", source: "garmin" });
    if (i % 3 === 0) metrics.push({ date: d, metric: "weight_kg", value: Math.round(n(61, 0.25) * 10) / 10, unit: "kg", source: "apple_health" });
    // Apple Health also reports resting HR, slightly different: resolved by source priority, not averaged.
    metrics.push({ date: d, metric: "rhr_bpm", value: Math.round(isToday ? 54 : n(52, 1.5)), unit: "bpm", source: "apple_health" });

    if (isToday) continue;
    const wd = weekday(d);
    const at = (h: number) => new Date(`${d}T${String(h).padStart(2, "0")}:15:00+02:00`).toISOString();
    if (profile.runDays.includes(wd)) {
      const long = wd === profile.longRunDay;
      const tempo = wd === 2;
      const km = long ? n(15, 1) : tempo ? n(9, 0.5) : n(7.5, 0.8);
      const pace = long ? 6.1 : tempo ? 5.15 : 5.9; // min/km
      const a: Activity = {
        source: "garmin", externalId: `demo-run-${d}`, sport: "run", name: long ? "Long run" : tempo ? "Tempo" : "Easy run",
        startTime: at(6), localDate: d, durationS: Math.round(km * pace * 60), distanceM: Math.round(km * 1000),
        avgHr: Math.round(long ? n(146, 3) : tempo ? n(165, 3) : n(142, 3)), maxHr: Math.round(tempo ? n(182, 3) : n(163, 4)),
        calories: Math.round(km * 62), elevationGainM: Math.round(n(60, 20)), avgCadence: Math.round(n(172, 3)), deviceLoad: Math.round(long ? 160 : tempo ? 140 : 75),
      };
      acts.push(a);
      // The same run copied into Apple Health by Garmin Connect: must be detected as a duplicate.
      acts.push({ ...a, source: "apple_health", externalId: `demo-hk-run-${d}`, startTime: new Date(new Date(a.startTime).getTime() + 40000).toISOString(), durationS: a.durationS - 20, deviceLoad: null });
    }
    if (profile.liftDays.includes(wd)) {
      acts.push({
        source: "garmin", externalId: `demo-lift-${d}`, sport: "strength", name: wd === 1 ? "Leg day" : "Upper body",
        startTime: at(18), localDate: d, durationS: Math.round(n(55, 5) * 60), avgHr: Math.round(n(118, 5)), maxHr: Math.round(n(150, 5)), calories: 280,
      });
    }
  }
  // Food: MyFitnessPal export rows (meal level) for past days, plus the same days via Apple Health (MFP sync).
  for (let i = 1; i <= 10; i++) {
    const d = addDays(end, -i);
    const partial = i === 4; // one under-logged day: must be read as "incomplete log", not "ate little"
    const meals: [string, number, number, number, number, string][] = [
      ["breakfast", 480, 28, 60, 14, "08:00:00"],
      ["lunch", 690, 42, 78, 22, "13:30:00"],
      ["dinner", 640, 38, 62, 24, "20:00:00"],
      ["snacks", 260, 12, 30, 9, "16:30:00"],
    ];
    let sum = [0, 0, 0, 0];
    for (const [meal, kcal, p, c, f, time] of partial ? meals.slice(0, 1) : meals) {
      const k = Math.round(n(kcal, 40));
      food.push({ source: "myfitnesspal_csv", date: d, meal, loggedAt: `${d}T${time}`, name: meal, kcal: k, proteinG: Math.round(n(p, 3)), carbsG: Math.round(n(c, 5)), fatG: Math.round(n(f, 2)), verified: true, dedupKey: `myfitnesspal_csv:${d}:${meal}` });
      sum = [sum[0] + k, sum[1] + p, sum[2] + c, sum[3] + f];
    }
    food.push({ source: "apple_health", date: d, meal: "day_total", name: "MyFitnessPal", kcal: sum[0], proteinG: sum[1], carbsG: sum[2], fatG: sum[3], verified: true, dedupKey: `apple_health:nutrition:${d}:MyFitnessPal` });
    food.push({ source: "apple_health", date: d, meal: "day_total", name: "Apple Health", waterMl: Math.round(n(2100, 300)), verified: true, dedupKey: `apple_health:water:${d}` });
  }
  food.push({ source: "apple_health", date: end, meal: "day_total", name: "MyFitnessPal", kcal: 470, proteinG: 27, carbsG: 58, fatG: 14, verified: true, dedupKey: `apple_health:nutrition:${end}:MyFitnessPal` });
  food.push({ source: "apple_health", date: end, meal: "day_total", name: "Apple Health", waterMl: 650, verified: true, dedupKey: `apple_health:water:${end}` });

  await upsertMetrics(db, DEMO_USER, metrics);
  await upsertActivities(db, DEMO_USER, acts);
  await upsertNutrition(db, DEMO_USER, food);
  for (const p of ["garmin", "apple_health", "myfitnesspal"]) {
    await setSource(db, DEMO_USER, p, "connected", { synced: true, meta: { demo: true, via: p === "myfitnesspal" ? "apple_health" : undefined } });
  }
  await db.query("insert into kv (user_id, key, value) values ($1, 'demo_seeded_for', $2::text::jsonb) on conflict (user_id, key) do update set value = excluded.value", [DEMO_USER, JSON.stringify(end)]);
}
