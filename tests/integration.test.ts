import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { assertSchema, createDb, type Db } from "@/lib/db";
import { ensureUser, loadActivities, loadNutrition, saveProfile, getSources } from "@/lib/store";
import { ingestAppleHealth, importMyFitnessPal, syncGarmin } from "@/lib/sync";
import { getToday } from "@/lib/today";
import { seedDemo, DEMO_USER } from "@/lib/demo";
import { seedReferenceFoods, allFoodsLite, resolveItems, logMeal, lookupBarcode } from "@/lib/food/service";
import { parseMealText } from "@/lib/food/parse-text";
import { parseLabelText } from "@/lib/food/label";
import { dailyIntake } from "@/lib/engine/nutrition";
import { mapOffProduct } from "@/lib/food/providers";
import { addDays, today } from "@/lib/dates";
import { ProfileSchema } from "@/lib/types";
import { saveAiSettings, DEFAULT_AI_SETTINGS } from "@/lib/ai-usage";
import { refreshGarminIfStale } from "@/lib/api/routes";
import { lastPerformance, saveWorkout, weekStart } from "@/lib/training";
import { progress } from "@/lib/progress";
import { saveCheckin } from "@/lib/store";

let db: Db;
const U = "me";
const D = today("Asia/Jerusalem");

beforeAll(async () => {
  db = await createDb(undefined, "memory");
  await ensureUser(db, U);
  await seedReferenceFoods(db);
  await saveProfile(db, U, ProfileSchema.parse({ name: "Uri", age: 30, sex: "male", heightCm: 178, weightKg: 75, goals: ["running_performance", "strength"], runDays: [0, 1, 2, 3, 4, 5, 6] }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.GARMIN_PERSONAL_API_KEY;
});

describe("shared database schema guard", () => {
  it("accepts a connection whose search_path resolves to the expected schema and rejects any other", async () => {
    const shared = await createDb(undefined, "memory");
    try {
      await expect(assertSchema(shared, "form")).rejects.toThrow(/"public" but DATABASE_SCHEMA is "form"/);
      await shared.exec("create schema form; set search_path to form");
      await expect(assertSchema(shared, "form")).resolves.toBeUndefined();
      await shared.exec("set search_path to missing_schema");
      await expect(assertSchema(shared, "form")).rejects.toThrow(/"none"/);
    } finally {
      await shared.close();
    }
  });
});

describe("demo mode", () => {
  it("seeds a separate demo account and builds a full day without AI", async () => {
    await seedDemo(db);
    const view = await getToday(db, DEMO_USER);
    expect(view.result.engine).toBe("rules");
    expect(view.result.engineNote).toBe("ai_not_configured");
    expect(view.ctx.readiness.score).not.toBeNull();
    expect(view.result.plan.sessions.length).toBeGreaterThan(0);
    // Garmin + Apple Health copies of the same runs are counted once.
    const all = await loadActivities(db, DEMO_USER, addDays(D, -40), D, true);
    expect(all.filter((a) => a.duplicateOf).length).toBe(all.filter((a) => a.source === "apple_health").length);
    // The demo never leaks into the real account.
    const real = await loadActivities(db, U, addDays(D, -40), D, true);
    expect(real.length).toBe(0);
  });
});

describe("Apple Health ingest (Health Auto Export format)", () => {
  it("stores metrics, sleep, workouts and MyFitnessPal nutrition", async () => {
    const day = addDays(D, -1);
    const body = {
      data: {
        metrics: [
          { name: "heart_rate_variability", units: "ms", data: [{ date: `${day} 07:00:00 +0200`, qty: 58, source: "Apple Watch" }] },
          { name: "resting_heart_rate", units: "count/min", data: [{ date: `${day} 07:00:00 +0200`, qty: 49 }] },
          { name: "sleep_analysis", units: "hr", data: [{ date: `${day} 07:00:00 +0200`, totalSleep: 7.2 }] },
          { name: "dietary_energy", units: "kcal", data: [{ date: `${day} 09:00:00 +0200`, qty: 600, source: "MyFitnessPal" }, { date: `${day} 14:00:00 +0200`, qty: 900, source: "MyFitnessPal" }] },
          { name: "protein", units: "g", data: [{ date: `${day} 09:00:00 +0200`, qty: 80, source: "MyFitnessPal" }] },
          { name: "unknown_metric", units: "x", data: [{ date: `${day} 09:00:00 +0200`, qty: 1 }] },
        ],
        workouts: [{ id: "hk-1", name: "Outdoor Run", start: `${day} 06:00:00 +0200`, end: `${day} 06:45:00 +0200`, duration: 2700, distance: { qty: 8, units: "km" }, avgHeartRate: { qty: 145 } }],
      },
    };
    const out = await ingestAppleHealth(db, U, body);
    expect(out.status).toBe("ok");
    const food = await loadNutrition(db, U, day, day);
    expect(dailyIntake(food, day).kcal).toBe(1500);
    const sources = await getSources(db, U);
    expect(sources.find((s) => s.provider === "myfitnesspal")?.status).toBe("connected");
  });

  it("rejects an unknown payload clearly", async () => {
    const out = await ingestAppleHealth(db, U, { hello: "world" });
    expect(out.status).toBe("error");
  });
});

describe("MyFitnessPal export import", () => {
  it("imports meal rows and does not double count the Apple Health copy", async () => {
    const day = addDays(D, -1);
    const [y, m, d] = day.split("-");
    const csv = `Date,Meal,Time,Calories,Fat (g),Saturated Fat,Polyunsaturated Fat,Monounsaturated Fat,Trans Fat,Cholesterol,Sodium (mg),Potassium,Carbohydrates (g),Fiber,Sugar,Protein (g),Vitamin A,Vitamin C,Calcium,Iron,Note
${day},Breakfast,8:10 AM,600,20,5,0,0,0,0,400,0,70,6,10,40,0,0,0,0,
${Number(m)}/${Number(d)}/${y},Lunch,2:00 PM,900,30,8,0,0,0,0,800,0,100,8,12,55,0,0,0,0,"with ""quotes"", commas"
`;
    const out = await importMyFitnessPal(db, U, csv, "Nutrition-Summary.csv");
    expect(out.status).toBe("ok");
    const food = await loadNutrition(db, U, day, day);
    const intake = dailyIntake(food, day);
    expect(intake.kcal).toBe(1500);
    expect(intake.source).toBe("myfitnesspal_csv");
    expect(intake.otherSources).toContain("apple_health");
    // Re-importing the same export changes nothing.
    await importMyFitnessPal(db, U, csv, "Nutrition-Summary.csv");
    expect(dailyIntake(await loadNutrition(db, U, day, day), day).kcal).toBe(1500);
  });
});

describe("Garmin Personal API sync (mocked network)", () => {
  it("gets a token, pulls data and deduplicates against Apple Health", async () => {
    process.env.GARMIN_PERSONAL_API_KEY = "test-key";
    const day = addDays(D, -1);
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const jwt = `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      calls.push(u);
      if (u.includes("/personal-api-key/token")) {
        expect((init?.headers as Record<string, string>).Authorization).toBe("ApiKey test-key");
        return new Response(jwt, { status: 200 });
      }
      if (u.includes("/usersummary-service/v2/dailysummaries")) return Response.json({ data: [{ calendarDate: day, heartRate: { restingHeartRate: 50 }, movement: { steps: 9000 } }] });
      if (u.includes("/hrv-service/hrv/daily/")) return Response.json({ hrvSummaries: [{ calendarDate: day, lastNightAvg: 57 }] });
      if (u.includes("/activitylist-service/")) return Response.json([{ activityId: 999, activityName: "Morning Run", activityType: { typeKey: "running" }, startTimeLocal: `${day} 06:00:20`, startTimeGMT: `${day} 04:00:20`, duration: 2690, distance: 8020, averageHR: 146, activityTrainingLoad: 80 }]);
      return new Response(null, { status: 204 });
    }));
    const out = await syncGarmin(db, U, { days: 3 });
    expect(out.status).toBe("ok");
    expect(calls.filter((c) => c.includes("/token")).length).toBe(1); // token cached
    const acts = await loadActivities(db, U, day, day, true);
    const hk = acts.find((a) => a.source === "apple_health")!;
    const g = acts.find((a) => a.source === "garmin")!;
    expect(hk.duplicateOf).toBe(g.id);
  });

  it("reports a bad key as an error, not as data", async () => {
    process.env.GARMIN_PERSONAL_API_KEY = "bad";
    await db.query("delete from kv where key = 'garmin_token'");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 401 })));
    const out = await syncGarmin(db, U, { days: 2 });
    expect(out.status).toBe("error");
    expect((await getSources(db, U)).find((s) => s.provider === "garmin")?.status).toBe("error");
  });

  it("pulls Garmin on app open at most every 3 hours, never for demo, even after a failed sync", async () => {
    process.env.GARMIN_PERSONAL_API_KEY = "bad";
    const fetchMock = vi.fn(async () => new Response("no", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    await db.query("delete from sync_runs where user_id = $1 and provider = 'garmin'", [U]);
    await refreshGarminIfStale(db, { userId: DEMO_USER, isDemo: true });
    expect(fetchMock).not.toHaveBeenCalled();
    await refreshGarminIfStale(db, { userId: U, isDemo: false });
    const afterFirst = fetchMock.mock.calls.length;
    expect(afterFirst).toBeGreaterThan(0);
    await refreshGarminIfStale(db, { userId: U, isDemo: false });
    expect(fetchMock.mock.calls.length).toBe(afterFirst);
  });

  it("without a key it says so", async () => {
    const out = await syncGarmin(db, U);
    expect(out.status).toBe("not_configured");
  });
});

describe("AI coaches (mocked)", () => {
  it("falls back to the labelled rules plan when the AI request fails", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-test";
    await saveAiSettings(db, U, DEFAULT_AI_SETTINGS);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("overloaded", { status: 529 })));
    const view = await getToday(db, U, { force: true });
    expect(view.result.engine).toBe("rules");
    expect(view.result.engineNote).toBe("ai_failed");
  });

  it("an AI plan that breaks safety limits is replaced by the rules plan", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-test";
    // Report pain: no training is allowed whatever the AI says.
    await db.query("insert into checkins (user_id, date, pain_or_illness, modifiers) values ($1, $2, true, '[]'::jsonb) on conflict (user_id, date) do update set pain_or_illness = true", [U, D]);
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const tool = body.tools[0].name as string;
      const input = tool === "submit_daily_plan"
        ? { dayType: "run", headline: "Intervals", sessions: [{ kind: "run", type: "intervals", title: "VO2", objective: "o", warmup: "w", main: "m", cooldown: "c", durationMin: 50, target: { zone: "Z5", rpe: "9" }, purpose: "p", timeOfDay: "any" }], alternatives: [], explanation: { what: "w", why: "y", how: "h", ifChanges: "i" }, coachMessage: "Go hard!", nutrition: { note: "n", nextMeals: [] }, recovery: { note: "r", mobility: [] }, specialistNotes: [] }
        : { stance: "agree", note: "ok", concerns: [], confidence: "high", run: null, strength: null, mobility: null, sleepAdvice: "sleep", preWorkout: null, postWorkout: null, nextMeals: [] };
      return Response.json({ content: [{ type: "tool_use", name: tool, input }], usage: { input_tokens: 1000, output_tokens: 200 } });
    }));
    const view = await getToday(db, U, { force: true });
    expect(view.result.safety.replacedWithRules).toBe(true);
    expect(view.result.plan.sessions.every((s) => s.kind === "mobility")).toBe(true);
    const usage = await db.query<{ n: number }>("select count(*)::int as n from ai_usage where user_id = $1", [U]);
    expect(usage[0].n).toBe(5); // 4 specialists + head coach, all tracked
    await db.query("update checkins set pain_or_illness = false where user_id = $1", [U]);
  });

  it("respects the monthly budget", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-test";
    await saveAiSettings(db, U, { ...DEFAULT_AI_SETTINGS, monthlyLimitUsd: 0.000001 });
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const view = await getToday(db, U, { force: true });
    expect(view.result.engineNote).toBe("ai_budget");
    expect(f).not.toHaveBeenCalled();
    await saveAiSettings(db, U, DEFAULT_AI_SETTINGS);
  });
});

describe("food intelligence", () => {
  it("parses Hebrew and English meal text against the food database", async () => {
    const foods = await allFoodsLite(db, U);
    const he = parseMealText("2 ביצים, פרוסת לחם מלא ו-150 גרם קוטג׳", foods);
    expect(he).toHaveLength(3);
    expect(he[0].grams).toBe(100); // 2 eggs x 50 g
    expect(he[2].grams).toBe(150);
    expect(he.every((i) => i.foodId !== null)).toBe(true);
    const en = parseMealText("a banana and 40g oats with a cup of milk", foods);
    expect(en.map((i) => i.grams)).toEqual([120, 40, 240]);
    const bread = parseMealText("a slice of whole wheat bread", foods)[0];
    expect(foods.find((f) => f.id === bread.foodId)?.name_en).toBe("Bread, whole wheat");
  });

  it("logs a meal deterministically and FORM's meal wins its slot over MyFitnessPal", async () => {
    const foods = await allFoodsLite(db, U);
    const egg = foods.find((f) => f.name_en === "Egg")!;
    const bread = foods.find((f) => f.name_en === "Bread, whole wheat")!;
    const res = await logMeal(db, U, { date: addDays(D, -1), meal: "breakfast", method: "text", items: [{ foodId: egg.id, grams: 100 }, { foodId: bread.id, grams: 60 }] });
    expect(res.totals.kcal).toBe(143 + Math.round(247 * 0.6));
    const day = addDays(D, -1);
    const intake = dailyIntake(await loadNutrition(db, U, day, day), day);
    // breakfast from FORM (291) + lunch from the MyFitnessPal export (900)
    expect(intake.kcal).toBe(res.totals.kcal + 900);
    expect(intake.source).toBe("mixed");
  });

  it("unknown foods stay unmatched instead of being guessed (no network)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    const r = await resolveItems(db, U, [{ name_en: "Mystery stew", grams: 200, estimated: true }]);
    expect(r[0].food).toBeNull();
    expect(r[0].nutrients).toBeNull();
  });

  it("barcode: Open Food Facts result is validated and cached", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => { calls++; return Response.json({ status: 1, product: { product_name: "Cottage 5%", product_name_he: "קוטג׳ 5%", brands: "Tnuva", serving_quantity: 125, nutriments: { "energy-kcal_100g": 95, proteins_100g: 11, carbohydrates_100g: 2.5, fat_100g: 5, sodium_100g: 0.33 } } }); }));
    const first = await lookupBarcode(db, U, "7290000000001");
    expect(first.from).toBe("openfoodfacts");
    expect(first.food?.sodium_mg_100).toBe(330);
    const second = await lookupBarcode(db, U, "7290000000001");
    expect(second.from).toBe("cache");
    expect(calls).toBe(1);
  });

  it("rejects implausible product data", () => {
    expect(mapOffProduct("1", { product_name: "x", nutriments: { "energy-kcal_100g": 50, proteins_100g: 40, carbohydrates_100g: 40, fat_100g: 30 } })).toBeNull();
  });

  it("reads a Hebrew nutrition label with per-100g and per-serving columns", () => {
    const text = `ערכים תזונתיים
ל-100 גרם למנה (30 גרם)
אנרגיה (קלוריות) 380 114
חלבונים (גרם) 12 3.6
פחמימות (גרם) 60 18
מתוכן סוכרים (גרם) 20 6
שומנים (גרם) 9.5 2.9
מתוכם שומן רווי (גרם) 1.2 0.4
נתרן (מ"ג) 250 75
גודל מנה 30 גרם`;
    const r = parseLabelText(text);
    expect(r.basis).toBe("per_100g");
    expect(r.per100).toMatchObject({ kcal_100: 380, protein_100: 12, carbs_100: 60, fat_100: 9.5, sugar_100: 20, sodium_mg_100: 250 });
    expect(r.servingG).toBe(30);
    expect(r.warnings).toEqual([]);
  });

  it("converts a per-serving-only English label to per 100 g", () => {
    const r = parseLabelText(`Nutrition Facts\nServing size 40 g\nPer serving\nCalories 160\nTotal Fat 4 g\nSaturated fat 1 g\nCarbohydrate 26 g\nSugars 8 g\nProtein 5 g\nSodium 120 mg`);
    expect(r.basis).toBe("per_serving_converted");
    expect(r.per100?.kcal_100).toBe(400);
    expect(r.per100?.protein_100).toBe(12.5);
  });
});

describe("training, progress and check-in", () => {
  it("starts the week on Sunday in Hebrew and Monday in English", () => {
    expect(weekStart("2026-12-17", "he")).toBe("2026-12-13");
    expect(weekStart("2026-12-17", "en")).toBe("2026-12-14");
  });

  it("saves a workout once even if the offline queue sends it twice, and remembers last time per exercise", async () => {
    const w = {
      workoutId: "7c9e6679-7425-40de-944b-e07fc1f90ae7", title: "Upper body", date: D,
      startedAt: new Date(Date.now() - 50 * 60000).toISOString(), finishedAt: new Date().toISOString(),
      sets: [
        { exercise: "Bench press", setIndex: 0, weightKg: 60, reps: 8, rir: 2, completedAt: new Date().toISOString() },
        { exercise: "Bench press", setIndex: 1, weightKg: 62.5, reps: 7, rir: 1, completedAt: new Date().toISOString() },
        { exercise: "Pull-up", setIndex: 0, weightKg: null, reps: 9, completedAt: new Date().toISOString() },
      ],
    };
    await saveWorkout(db, U, w);
    await saveWorkout(db, U, w);
    const n = await db.query<{ n: number }>("select count(*)::int as n from workout_sets where user_id = $1 and workout_id = $2", [U, w.workoutId]);
    expect(n[0].n).toBe(3);
    const acts = await loadActivities(db, U, D, D, true);
    expect(acts.filter((a) => a.source === "form" && a.externalId === w.workoutId)).toHaveLength(1);
    const last = await lastPerformance(db, U, ["Bench press", "Pull-up", "Never done"]);
    expect(last["Bench press"].sets).toEqual([{ weightKg: 60, reps: 8 }, { weightKg: 62.5, reps: 7 }]);
    expect(last["Pull-up"].sets[0].weightKg).toBeNull();
    expect(last["Never done"]).toBeUndefined();
    const p = await progress(db, U, D, "7d");
    expect(p.series.find((s) => s.key === "strength_sets")!.points.reduce((a, x) => a + x.value, 0)).toBeGreaterThanOrEqual(3);
  });

  it("charts run pace from measured runs only, averaged per week on long ranges", async () => {
    const p = await progress(db, DEMO_USER, today("Asia/Jerusalem"), "30d");
    const pace = p.series.find((s) => s.key === "pace")!;
    expect(pace.points.length).toBeGreaterThan(0);
    for (const pt of pace.points) expect(pt.value).toBeGreaterThan(150);
    const year = await progress(db, DEMO_USER, today("Asia/Jerusalem"), "1y");
    expect(year.series.find((s) => s.key === "pace")!.points.length).toBeLessThanOrEqual(pace.points.length);
  });

  it("caps today's session at the time the athlete has", async () => {
    await saveCheckin(db, U, D, { modifiers: [], timeMin: 25 });
    const view = await getToday(db, U);
    expect(view.result.decision.capMinutes).toBe(25);
    for (const s of view.result.plan.sessions) expect(s.durationMin).toBeLessThanOrEqual(25);
    await saveCheckin(db, U, D, { modifiers: [] });
  });
});
