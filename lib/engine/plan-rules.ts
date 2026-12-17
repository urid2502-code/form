import type { Profile } from "@/lib/types";
import { weekday } from "@/lib/dates";
import type { CoachContext, Locale } from "./context-types";
import type { DailyPlan, MobilitySession, RunSession, Session, StrengthSession } from "./plan-types";
import type { DayType, PlannedLoad, Targets } from "./nutrition";
import type { Intensity } from "./readiness";

/**
 * Deterministic planner. It runs on every request and does three jobs:
 *  1. Decides the day (what is scheduled, what readiness and modifiers allow, concurrent-training rules).
 *  2. Gives the AI coaches a safe, concrete starting point.
 *  3. Is the complete plan when AI is not configured or fails — labelled as such in the UI.
 */

type T = { he: string; en: string };
const L = (loc: Locale, t: T) => t[loc];
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

export interface DayDecision {
  dayType: DayType;
  intensity: Intensity;
  run: RunSession["type"] | null;
  strength: StrengthSession["focus"] | null;
  mobility: boolean;
  capMinutes: number;
  reasons: string[]; // machine codes, explained by the head coach / UI
  scheduled: { run: boolean; lift: boolean; longRun: boolean };
}

const DOWN: Record<Intensity, Intensity> = { hard: "moderate", moderate: "easy", easy: "easy", rest: "rest" };
const UP: Record<Intensity, Intensity> = { hard: "hard", moderate: "hard", easy: "moderate", rest: "rest" };

function primary(profile: Profile): "run" | "lift" | "balanced" {
  const runGoals = ["endurance", "running_performance", "race"];
  const liftGoals = ["build_muscle", "strength"];
  const top = profile.goals[0];
  if (runGoals.includes(top)) return "run";
  if (liftGoals.includes(top)) return "lift";
  return "balanced";
}

export function decideDay(ctx: CoachContext): DayDecision {
  const { profile, readiness, load, modifiers: mods } = ctx;
  const wd = weekday(ctx.date);
  const scheduled = {
    run: profile.runDays.includes(wd),
    lift: profile.liftDays.includes(wd),
    longRun: profile.longRunDay === wd && profile.runDays.includes(wd),
  };
  const reasons: string[] = [];
  let intensity = readiness.intensity;
  let capMinutes = profile.minutesPerDay;
  if (mods.includes("short_30")) { capMinutes = 30; reasons.push("short_on_time"); }
  const timeMin = ctx.checkin?.timeMin ?? null;
  if (timeMin && timeMin < capMinutes) { capMinutes = Math.max(15, timeMin); if (!reasons.includes("short_on_time")) reasons.push("short_on_time"); }
  if (mods.includes("tired") && intensity !== "rest") { intensity = DOWN[intensity]; reasons.push("feels_tired"); }
  if (mods.includes("great") && readiness.status !== "low" && readiness.status !== "very_low" && readiness.score !== null) { intensity = UP[intensity]; reasons.push("feels_great"); }
  if (load.flags.includes("load_spike") || load.flags.includes("run_volume_jump")) {
    if (intensity === "hard") intensity = "moderate";
    reasons.push(load.flags.includes("load_spike") ? "load_spike" : "run_volume_jump");
  }
  if (load.flags.includes("consecutive_hard") && intensity === "hard") { intensity = "moderate"; reasons.push("consecutive_hard"); }

  const base: DayDecision = { dayType: "rest", intensity, run: null, strength: null, mobility: false, capMinutes, reasons, scheduled };

  if (readiness.medicalFlag) {
    reasons.push("pain_or_illness");
    return { ...base, dayType: "rest", intensity: "rest" };
  }
  if (mods.includes("rest_day")) { reasons.push("user_rest"); return { ...base, dayType: "rest", intensity: "rest", mobility: true }; }
  if (intensity === "rest") { reasons.push("low_readiness"); return { ...base, dayType: "recovery", mobility: true }; }

  let wantRun = scheduled.run;
  let wantLift = scheduled.lift;
  if (mods.includes("only_run")) { wantRun = true; wantLift = false; reasons.push("user_only_run"); }
  if (mods.includes("only_lift")) { wantLift = true; wantRun = false; reasons.push("user_only_lift"); }
  if (mods.includes("both")) { wantRun = true; wantLift = true; reasons.push("user_both"); }
  if (!wantRun && !wantLift) { reasons.push("unscheduled_day"); return { ...base, dayType: "recovery", intensity: "easy", mobility: true }; }

  // Run type from intensity and goals.
  let run: DayDecision["run"] = null;
  if (wantRun) {
    if (scheduled.longRun && intensity !== "easy" && capMinutes >= 60 && !mods.includes("only_lift")) run = "long";
    else if (intensity === "hard") run = primary(profile) === "run" ? (load.sessions7 % 2 === 0 ? "intervals" : "threshold") : "tempo";
    else if (intensity === "moderate") run = primary(profile) === "run" ? "tempo" : "easy";
    else run = readiness.status === "low" ? "recovery" : "easy";
    if (readiness.legsFatigued && (run === "intervals" || run === "threshold" || run === "long")) { run = "easy"; reasons.push("legs_fatigued"); }
  }

  let strength: DayDecision["strength"] = null;
  if (wantLift) {
    const lowerToday = load.sessions7 % 2 === 0;
    strength = readiness.legsFatigued ? "upper" : lowerToday ? "lower" : "upper";
    if (readiness.legsFatigued) reasons.push("legs_fatigued_upper_body");
  }

  // Concurrent training: hard running plus heavy legs on one day only if the athlete accepts two sessions.
  if (run && strength) {
    const hardRun = run === "intervals" || run === "threshold" || run === "long" || run === "tempo";
    if (!profile.doubleSessionsOk && !mods.includes("both")) {
      const p = primary(profile);
      if (p === "lift") { reasons.push("one_session_lift_priority"); run = null; }
      else { reasons.push(p === "run" ? "one_session_run_priority" : "one_session_balanced"); strength = p === "run" ? null : strength; if (p === "balanced") run = null; }
    } else if (hardRun && strength === "lower") {
      strength = "upper";
      reasons.push("hard_run_so_upper_body");
    }
  }
  if (capMinutes <= 30 && run && strength) { strength = null; reasons.push("short_on_time_one_session"); }

  const dayType: DayType = run && strength ? "both" : run === "long" ? "long_run" : run ? "run" : strength ? "strength" : "recovery";
  return { ...base, dayType, intensity, run, strength, mobility: !run && !strength };
}

export function plannedLoad(d: DayDecision): PlannedLoad {
  const minutes = d.dayType === "rest" ? 0 : d.dayType === "recovery" ? 20 : d.capMinutes;
  const intensity = d.intensity === "hard" ? "hard" : d.intensity === "moderate" ? "moderate" : "easy";
  return { dayType: d.dayType, minutes, intensity };
}

// ---------- Session builders ----------

function zoneText(ctx: CoachContext, z: "Z1" | "Z2" | "Z3" | "Z4" | "Z5") {
  const zr = ctx.zones?.zones[z];
  return { zone: z, hrLow: zr?.[0] ?? null, hrHigh: zr?.[1] ?? null };
}

function buildRun(ctx: CoachContext, type: RunSession["type"], minutes: number): RunSession {
  const loc = ctx.locale;
  const hr = (z: "Z1" | "Z2" | "Z3" | "Z4" | "Z5") => {
    const r = ctx.zones?.zones[z];
    return r ? ` (${r[0]}–${r[1]} bpm)` : "";
  };
  const longMin = Math.round(Math.min(120, Math.max(60, (ctx.load.runKm7 || 20) * 0.3 * 6.5)));
  const spec: Record<RunSession["type"], () => RunSession> = {
    recovery: () => ({
      kind: "run", type, durationMin: Math.min(minutes, 30),
      title: L(loc, { he: "ריצת התאוששות", en: "Recovery run" }),
      objective: L(loc, { he: "להזיז את הגוף בלי להעמיס", en: "Move without adding fatigue" }),
      warmup: L(loc, { he: "5 דק׳ הליכה מהירה", en: "5 min brisk walk" }),
      main: fmt(L(loc, { he: "{m} דק׳ ריצה קלה מאוד, אזור 1{hr}. מותר לעצור להליכה.", en: "{m} min very easy running in Zone 1{hr}. Walk breaks are fine." }), { m: Math.min(minutes, 30) - 10, hr: hr("Z1") }),
      cooldown: L(loc, { he: "5 דק׳ הליכה ומתיחות קלות", en: "5 min walk and light stretching" }),
      target: { ...zoneText(ctx, "Z1"), rpe: "2–3/10" },
      purpose: L(loc, { he: "זרימת דם והתאוששות, בלי גירוי אימוני נוסף.", en: "Blood flow and recovery without another training stimulus." }),
      timeOfDay: "any",
    }),
    easy: () => ({
      kind: "run", type, durationMin: minutes,
      title: L(loc, { he: "ריצה קלה אירובית", en: "Easy aerobic run" }),
      objective: L(loc, { he: "לבנות בסיס אירובי", en: "Build aerobic base" }),
      warmup: L(loc, { he: "5 דק׳ ריצה איטית מאוד", en: "5 min very easy jog" }),
      main: fmt(L(loc, { he: "{m} דק׳ בקצב שיחה, אזור 2{hr}.", en: "{m} min at conversational pace, Zone 2{hr}." }), { m: minutes - 10, hr: hr("Z2") }),
      cooldown: L(loc, { he: "5 דק׳ הליכה", en: "5 min walk" }),
      target: { ...zoneText(ctx, "Z2"), rpe: "3–4/10" },
      purpose: L(loc, { he: "רוב הנפח צריך להיות קל: משפר כושר אירובי וחיסכון בריצה בעלות התאוששות נמוכה.", en: "Most volume should be easy: it builds aerobic fitness and economy at a low recovery cost." }),
      timeOfDay: "any",
    }),
    tempo: () => {
      const block = Math.max(10, Math.min(25, minutes - 25));
      return {
        kind: "run", type, durationMin: minutes,
        title: L(loc, { he: "ריצת טמפו", en: "Tempo run" }),
        objective: L(loc, { he: "להעלות את הקצב שאפשר להחזיק לאורך זמן", en: "Raise the pace you can hold for a long time" }),
        warmup: fmt(L(loc, { he: "12 דק׳ קלות באזור 2{hr} + 3 האצות של 20 שנ׳", en: "12 min easy in Zone 2{hr} + 3 × 20 s strides" }), { hr: hr("Z2") }),
        main: fmt(L(loc, { he: "{b} דק׳ רצוף \"נוח-קשה\", אזור 3{hr}.", en: "{b} min continuous \"comfortably hard\", Zone 3{hr}." }), { b: block, hr: hr("Z3") }),
        cooldown: L(loc, { he: "8–10 דק׳ קלות", en: "8–10 min easy" }),
        target: { ...zoneText(ctx, "Z3"), rpe: "6/10" },
        purpose: L(loc, { he: "משפר את הסף האירובי ואת היכולת להחזיק קצב במרוץ.", en: "Improves aerobic threshold and the ability to hold race pace." }),
        timeOfDay: "any",
      };
    },
    threshold: () => {
      const reps = minutes >= 55 ? 3 : 2;
      return {
        kind: "run", type, durationMin: minutes,
        title: L(loc, { he: "אינטרוולים בסף", en: "Threshold intervals" }),
        objective: L(loc, { he: "לשפר את סף הלקטט", en: "Lift lactate threshold" }),
        warmup: fmt(L(loc, { he: "15 דק׳ קלות באזור 2{hr} + 4 האצות", en: "15 min easy in Zone 2{hr} + 4 strides" }), { hr: hr("Z2") }),
        main: fmt(L(loc, { he: "{r} × 8 דק׳ באזור 4{hr}.", en: "{r} × 8 min in Zone 4{hr}." }), { r: reps, hr: hr("Z4") }),
        recovery: L(loc, { he: "2 דק׳ ריצה קלה בין חזרות", en: "2 min easy jog between reps" }),
        cooldown: L(loc, { he: "10 דק׳ קלות", en: "10 min easy" }),
        target: { ...zoneText(ctx, "Z4"), rpe: "7/10" },
        purpose: L(loc, { he: "אימון איכות שמזיז את הקצב שמתחתיו העייפות מצטברת לאט.", en: "Quality work that moves the pace below which fatigue builds slowly." }),
        timeOfDay: "any",
      };
    },
    intervals: () => ({
      kind: "run", type, durationMin: minutes,
      title: L(loc, { he: "אינטרוולים", en: "Intervals" }),
      objective: L(loc, { he: "לשפר VO2max ומהירות", en: "Develop VO2 max and speed" }),
      warmup: fmt(L(loc, { he: "15 דק׳ קלות באזור 2{hr} + 4 האצות", en: "15 min easy in Zone 2{hr} + 4 strides" }), { hr: hr("Z2") }),
      main: fmt(L(loc, { he: "{r} × 3 דק׳ חזק, אזור 5{hr}.", en: "{r} × 3 min hard, Zone 5{hr}." }), { r: minutes >= 55 ? 6 : 4, hr: hr("Z5") }),
      recovery: L(loc, { he: "2 דק׳ ריצה קלה מאוד בין חזרות", en: "2 min very easy jog between reps" }),
      cooldown: L(loc, { he: "10 דק׳ קלות", en: "10 min easy" }),
      target: { ...zoneText(ctx, "Z5"), rpe: "8–9/10" },
      purpose: L(loc, { he: "גירוי חזק לצריכת חמצן מרבית. עושים רק כשההתאוששות טובה.", en: "A strong stimulus for maximal oxygen uptake. Only when recovery is good." }),
      timeOfDay: "any",
    }),
    long: () => ({
      kind: "run", type, durationMin: longMin,
      title: L(loc, { he: "ריצה ארוכה", en: "Long run" }),
      objective: L(loc, { he: "סבולת ועמידות", en: "Endurance and durability" }),
      warmup: L(loc, { he: "10 דק׳ ראשונות איטיות במיוחד", en: "First 10 min extra easy" }),
      main: fmt(L(loc, { he: "{m} דק׳ סה״כ באזור 2{hr}. שתייה כל 15–20 דק׳, ופחמימה כל 30–45 דק׳ אם עוברים 75 דק׳.", en: "{m} min total in Zone 2{hr}. Drink every 15–20 min; take carbs every 30–45 min if over 75 min." }), { m: longMin, hr: hr("Z2") }),
      cooldown: L(loc, { he: "5 דק׳ הליכה", en: "5 min walk" }),
      target: { ...zoneText(ctx, "Z2"), rpe: "3–4/10" },
      purpose: L(loc, { he: "בונה סבולת, עמידות שרירית ותרגול תזונה תוך כדי ריצה.", en: "Builds endurance, muscular durability and in-run fueling practice." }),
      timeOfDay: "morning",
    }),
  };
  return spec[type]();
}

type Ex = { he: string; en: string; reps: string; rest: number; bw?: boolean; db?: boolean };
const LIB: Record<StrengthSession["focus"], Ex[]> = {
  lower: [
    { he: "סקוואט", en: "Back squat", reps: "5–8", rest: 150, db: true, bw: false },
    { he: "דדליפט רומני", en: "Romanian deadlift", reps: "6–10", rest: 120, db: true },
    { he: "מכרעים בהליכה", en: "Walking lunges", reps: "8–10/side", rest: 90, db: true, bw: true },
    { he: "גשר ירכיים", en: "Hip thrust", reps: "8–12", rest: 90, db: true, bw: true },
    { he: "הרמות עקבים", en: "Calf raises", reps: "12–15", rest: 60, db: true, bw: true },
    { he: "פלאנק צידי", en: "Side plank", reps: "30–45 s", rest: 45, db: true, bw: true },
  ],
  upper: [
    { he: "לחיצת חזה", en: "Bench press", reps: "5–8", rest: 150, db: true },
    { he: "חתירה", en: "Bent-over row", reps: "6–10", rest: 120, db: true },
    { he: "לחיצת כתפיים", en: "Overhead press", reps: "6–10", rest: 120, db: true },
    { he: "מתח / משיכה עליונה", en: "Pull-up / lat pulldown", reps: "6–10", rest: 120, bw: true },
    { he: "שכיבות סמיכה", en: "Push-ups", reps: "8–15", rest: 75, db: true, bw: true },
    { he: "פייס-פול / פרפר אחורי", en: "Face pull / rear-delt fly", reps: "12–15", rest: 60, db: true },
  ],
  full: [
    { he: "גובלט סקוואט", en: "Goblet squat", reps: "8–10", rest: 90, db: true },
    { he: "שכיבות סמיכה", en: "Push-ups", reps: "8–15", rest: 75, db: true, bw: true },
    { he: "חתירה ביד אחת", en: "One-arm row", reps: "8–10/side", rest: 75, db: true },
    { he: "דדליפט רומני", en: "Romanian deadlift", reps: "8–10", rest: 90, db: true },
    { he: "פלאנק", en: "Plank", reps: "30–45 s", rest: 45, db: true, bw: true },
  ],
  core: [
    { he: "דד באג", en: "Dead bug", reps: "8/side", rest: 45, db: true, bw: true },
    { he: "פלאנק צידי", en: "Side plank", reps: "30 s/side", rest: 45, db: true, bw: true },
    { he: "בירד דוג", en: "Bird dog", reps: "8/side", rest: 45, db: true, bw: true },
  ],
};

/** The exercise library the planner draws from, for the Train screen. */
export function exerciseLibrary(loc: Locale) {
  return (Object.keys(LIB) as StrengthSession["focus"][]).map((focus) => ({
    focus,
    exercises: LIB[focus].map((e) => ({ name: L(loc, e), reps: e.reps, restSec: e.rest, dumbbells: Boolean(e.db), bodyweight: Boolean(e.bw) })),
  }));
}

function buildStrength(ctx: CoachContext, focus: StrengthSession["focus"], intensity: Intensity, minutes: number, noGym: boolean): StrengthSession {
  const loc = ctx.locale;
  const equip = noGym ? "bodyweight" : ctx.profile.equipment;
  let pool = LIB[focus].filter((e) => equip === "full_gym" || (equip === "home_dumbbells" ? e.db : e.bw));
  if (pool.length < 3) pool = [...pool, ...LIB.core];
  const count = minutes <= 30 ? 4 : minutes <= 45 ? 5 : 6;
  const sets = intensity === "hard" ? 4 : intensity === "moderate" ? 3 : 2;
  const rir = intensity === "hard" ? "1–2" : intensity === "moderate" ? "2–3" : "3–4";
  const exercises = pool.slice(0, count).map((e, i) => ({
    name: L(loc, e), sets: i < 2 ? sets : Math.max(2, sets - 1), reps: e.reps, rir, restSec: e.rest,
    note: equip === "bodyweight" && !e.bw ? null : null,
  }));
  const focusName: Record<StrengthSession["focus"], T> = {
    lower: { he: "פלג גוף תחתון", en: "Lower body" },
    upper: { he: "פלג גוף עליון", en: "Upper body" },
    full: { he: "גוף מלא", en: "Full body" },
    core: { he: "ליבה", en: "Core" },
  };
  return {
    kind: "strength", focus, durationMin: minutes,
    title: fmt(L(loc, { he: "כוח: {f}", en: "Strength: {f}" }), { f: L(loc, focusName[focus]) }),
    objective: intensity === "hard"
      ? L(loc, { he: "עומס מתקדם: להוסיף משקל או חזרה מהפעם הקודמת", en: "Progressive overload: add load or a rep over last time" })
      : L(loc, { he: "לשמור על כוח בנפח מופחת", en: "Maintain strength at reduced volume" }),
    exercises,
    purpose: fmt(L(loc, { he: "{n} תרגילים, {s} סטים ראשיים, {r} חזרות ברזרבה. מתחילים מהתרגילים הכבדים.", en: "{n} exercises, {s} main sets, {r} reps in reserve. Heaviest lifts first." }), { n: exercises.length, s: sets, r: rir }),
    timeOfDay: "any",
  };
}

function buildMobility(loc: Locale): MobilitySession {
  return {
    kind: "mobility",
    title: L(loc, { he: "ניידות והתאוששות", en: "Mobility and recovery" }),
    durationMin: 20,
    items: [
      L(loc, { he: "מתיחת כופפי ירך, 60 שנ׳ לכל צד", en: "Hip flexor stretch, 60 s per side" }),
      L(loc, { he: "90/90 לירכיים, 8 מעברים", en: "90/90 hip switches, 8 reps" }),
      L(loc, { he: "חתול-פרה, 10 חזרות", en: "Cat-cow, 10 reps" }),
      L(loc, { he: "פתיחת חזה על הרצפה, 8 לכל צד", en: "Open-book thoracic rotation, 8 per side" }),
      L(loc, { he: "מתיחת שוקיים על מדרגה, 45 שנ׳", en: "Calf stretch on a step, 45 s" }),
      L(loc, { he: "10 דק׳ הליכה קלה", en: "10 min easy walk" }),
    ],
    purpose: L(loc, { he: "מגביר תנועתיות וזרימת דם בלי להעמיס.", en: "Restores range of motion and blood flow without adding load." }),
  };
}

// ---------- Explanation text ----------

const REASON_TEXT: Record<string, T> = {
  short_on_time: { he: "יש לך רק 30 דקות", en: "you have only 30 minutes" },
  feels_tired: { he: "דיווחת על עייפות", en: "you reported feeling tired" },
  feels_great: { he: "דיווחת שאתה מרגיש מצוין", en: "you said you feel great" },
  load_spike: { he: "העומס בשבוע האחרון קפץ מעל הממוצע שלך", en: "last week's load jumped above your usual" },
  run_volume_jump: { he: "נפח הריצה עלה ביותר מ-30% מהשבוע הקודם", en: "running volume rose over 30% on the week before" },
  consecutive_hard: { he: "היו שני אימונים קשים ב-3 הימים האחרונים", en: "you had two hard sessions in the last 3 days" },
  pain_or_illness: { he: "דיווחת על כאב או מחלה", en: "you reported pain or illness" },
  user_rest: { he: "ביקשת יום מנוחה", en: "you asked for a rest day" },
  low_readiness: { he: "המוכנות שלך נמוכה היום", en: "your readiness is low today" },
  unscheduled_day: { he: "היום לא מתוכנן בו אימון", en: "nothing is scheduled today" },
  legs_fatigued: { he: "הרגליים עייפות, אז אין ריצה עצימה", en: "your legs are fatigued, so no hard running" },
  legs_fatigued_upper_body: { he: "הרגליים עייפות, אז הכוח הוא לפלג גוף עליון", en: "your legs are fatigued, so strength is upper body" },
  one_session_lift_priority: { he: "המטרה הראשונה שלך היא כוח, ואתה מעדיף אימון אחד ביום", en: "strength is your top goal and you prefer one session a day" },
  one_session_run_priority: { he: "המטרה הראשונה שלך היא ריצה, ואתה מעדיף אימון אחד ביום", en: "running is your top goal and you prefer one session a day" },
  one_session_balanced: { he: "אתה מעדיף אימון אחד ביום", en: "you prefer one session a day" },
  hard_run_so_upper_body: { he: "ריצה עצימה היום, אז הכוח הוא לפלג גוף עליון", en: "a hard run today, so strength is upper body" },
  short_on_time_one_session: { he: "אין זמן לשני אימונים", en: "there's no time for two sessions" },
  user_only_run: { he: "ביקשת רק ריצה", en: "you asked to only run" },
  user_only_lift: { he: "ביקשת רק כוח", en: "you asked to only lift" },
  user_both: { he: "ביקשת גם וגם", en: "you asked for both" },
};

/** Numbers inside Hebrew sentences are wrapped in bidi isolates so they never reorder. */
const iso = (v: string | number) => `\u2068${v}\u2069`;

function factorSentence(ctx: CoachContext): string {
  const loc = ctx.locale;
  const parts: string[] = [];
  const f = (k: string) => ctx.readiness.factors.find((x) => x.key === k);
  const sleep = f("sleep");
  if (sleep?.today != null) {
    const h = iso(sleep.today.toFixed(1));
    const b = sleep.baselineMean != null ? iso(sleep.baselineMean.toFixed(1)) : null;
    parts.push(b ? fmt(L(loc, { he: "ישנת {h} שעות, לעומת {b} בדרך כלל", en: "you slept {h} h (your usual {b})" }), { h, b }) : fmt(L(loc, { he: "ישנת {h} שעות", en: "you slept {h} h" }), { h }));
  }
  const hrv = f("hrv");
  if (hrv?.today != null && hrv.baselineMean != null) parts.push(fmt(L(loc, { he: "ה-HRV היה {t} מ״ש, לעומת {b} בדרך כלל", en: "HRV {t} ms vs {b} usual" }), { t: iso(Math.round(hrv.today)), b: iso(Math.round(hrv.baselineMean)) }));
  const rhr = f("rhr");
  if (rhr?.today != null && rhr.baselineMean != null) parts.push(fmt(L(loc, { he: "דופק המנוחה {t}, לעומת {b} בדרך כלל", en: "resting HR {t} vs {b}" }), { t: iso(Math.round(rhr.today)), b: iso(Math.round(rhr.baselineMean)) }));
  return parts.join(", ");
}

export function composeRulesPlan(ctx: CoachContext, d: DayDecision, targets: Targets | null): DailyPlan {
  const loc = ctx.locale;
  const noGym = ctx.modifiers.includes("no_gym");
  const sessions: Session[] = [];
  const both = d.run && d.strength;
  const runMin = both ? Math.round(d.capMinutes * 0.55) : d.capMinutes;
  if (d.run) sessions.push(buildRun(ctx, d.run, Math.max(25, runMin)));
  if (d.strength) sessions.push(buildStrength(ctx, d.strength, d.intensity, both ? Math.max(25, d.capMinutes - (sessions[0]?.durationMin ?? 0)) : d.capMinutes, noGym));
  if (both && ctx.profile.doubleSessionsOk) {
    (sessions[0] as RunSession).timeOfDay = "morning";
    (sessions[1] as StrengthSession).timeOfDay = "evening";
  }
  if (d.mobility || sessions.length === 0) sessions.push(buildMobility(loc));

  const reasonList = d.reasons.map((r) => REASON_TEXT[r] ? L(loc, REASON_TEXT[r]) : null).filter(Boolean) as string[];
  const facts = factorSentence(ctx);
  const main = sessions[0];
  const headline = d.dayType === "rest" ? L(loc, { he: "יום מנוחה", en: "Rest day" })
    : d.dayType === "recovery" ? L(loc, { he: "התאוששות פעילה", en: "Active recovery" })
    : sessions.filter((s) => s.kind !== "mobility").map((s) => s.title).join(" + ");

  const why = [facts, ...reasonList].filter(Boolean).join("; ");
  const alternatives: DailyPlan["alternatives"] = [];
  if (d.dayType !== "rest") alternatives.push({ label: L(loc, { he: "רק 30 דקות", en: "Only 30 minutes" }), summary: L(loc, { he: "גרסה מקוצרת של האימון הראשי", en: "A shortened version of the main session" }) });
  if (d.run && d.run !== "easy" && d.run !== "recovery") alternatives.push({ label: L(loc, { he: "ריצה קלה במקום", en: "Easy run instead" }), summary: L(loc, { he: "אם הגוף לא מרגיש מוכן לעצימות", en: "If your body doesn't feel ready for intensity" }) });
  if (d.strength) alternatives.push({ label: L(loc, { he: "בלי חדר כושר", en: "No gym" }), summary: L(loc, { he: "אותו פוקוס עם משקל גוף", en: "Same focus with bodyweight" }) });

  const medical = ctx.readiness.medicalFlag;
  const coachMessage = medical
    ? L(loc, { he: "היום בלי אימון. אם הכאב או התסמינים נמשכים או מחמירים, כדאי להיבדק אצל רופא או פיזיותרפיסט לפני שחוזרים.", en: "No training today. If the pain or symptoms persist or get worse, see a doctor or physiotherapist before returning." })
    : d.dayType === "rest" || d.dayType === "recovery"
      ? L(loc, { he: "היום בונים את ההתאוששות. שינה טובה הלילה שווה יותר מעוד אימון.", en: "Today is for recovery. A good night's sleep is worth more than another session." })
      : main?.kind === "run" && (main.type === "intervals" || main.type === "threshold")
        ? L(loc, { he: "יום איכות. תחמם טוב, ותעצור את החזרות אם הקצב יורד הרבה.", en: "Quality day. Warm up well and stop the reps if your pace drops a lot." })
        : L(loc, { he: "יום עבודה רגוע. לעמוד באזור שנקבע זה כל הסיפור.", en: "A steady working day. Staying in the set zone is the whole job." });

  const preWorkout = targets && d.run
    ? (d.run === "long"
      ? L(loc, { he: "2–3 שעות לפני: ארוחה עשירה בפחמימות (למשל לחם או שיבולת שועל עם בננה). קח פחמימות לריצה עצמה.", en: "2–3 h before: a carb-rich meal (e.g. oats or bread with banana). Bring carbs for the run itself." })
      : L(loc, { he: "1–2 שעות לפני: חטיף קל עם פחמימה, למשל בננה או פרוסת לחם עם דבש.", en: "1–2 h before: a light carb snack, e.g. a banana or toast with honey." }))
    : d.strength ? L(loc, { he: "1–2 שעות לפני: ארוחה עם חלבון ופחמימה.", en: "1–2 h before: a meal with protein and carbs." }) : null;
  const postWorkout = d.run || d.strength
    ? L(loc, { he: "תוך שעתיים: ארוחה עם 25–40 גרם חלבון ופחמימה.", en: "Within 2 h: a meal with 25–40 g protein plus carbs." })
    : null;

  const fueling = ctx.nutrition.fueling;
  const nutritionNote = fueling.underfueling === "possible"
    ? L(loc, { he: "בימים שתועדו במלואם, הצריכה הייתה נמוכה מהיעד. שווה לבדוק אם זה משפיע על האנרגיה.", en: "On fully logged days intake ran below target. Worth checking whether it affects your energy." })
    : ctx.nutrition.logStatus === "none"
      ? L(loc, { he: "עוד לא הגיע תיעוד אוכל להיום.", en: "No food logged for today yet." })
      : L(loc, { he: "היעדים מותאמים לאימון של היום.", en: "Targets are set for today's training." });

  return {
    dayType: d.dayType,
    headline,
    sessions,
    alternatives: alternatives.slice(0, 3),
    explanation: {
      what: headline,
      why: why || L(loc, { he: "לפי לוח האימונים שלך.", en: "Based on your weekly schedule." }),
      how: main?.kind === "run" ? main.main : main?.kind === "strength" ? main.purpose : (main as MobilitySession | undefined)?.purpose ?? "",
      ifChanges: L(loc, { he: "אם משהו משתנה, בחר למטה (עייף, מעט זמן, רגליים כואבות) והתוכנית תתעדכן מיד.", en: "If anything changes, pick an option below (tired, short on time, sore legs) and the plan updates right away." }),
    },
    coachMessage,
    nutrition: { note: nutritionNote, preWorkout, postWorkout, nextMeals: [] },
    recovery: {
      note: ctx.readiness.status === "low" || ctx.readiness.status === "very_low"
        ? L(loc, { he: "המטרה הלילה: לפחות 8 שעות במיטה.", en: "Tonight's goal: at least 8 hours in bed." })
        : L(loc, { he: "התאוששות תקינה. לשמור על שגרת שינה קבועה.", en: "Recovery on track. Keep a consistent sleep schedule." }),
      mobility: [],
    },
    specialistNotes: [],
  };
}
