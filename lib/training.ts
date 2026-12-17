import "server-only";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { addDays, weekday } from "@/lib/dates";
import { loadActivities, upsertActivities } from "@/lib/store";
import type { Activity, Profile } from "@/lib/types";
import type { Locale } from "@/lib/engine/context-types";

/** Training data for the Train tab: the week around today, history, and sets logged in FORM's workout player. */

export interface WeekDay {
  date: string;
  isToday: boolean;
  isPast: boolean;
  /** What the athlete's schedule says for that day. Only today's session is fully planned; later days are re-planned each morning. */
  scheduled: { run: boolean; lift: boolean; longRun: boolean };
  completed: { id: number; sport: Activity["sport"]; name: string | null; durationS: number; distanceM: number | null; source: string }[];
}

/** Israel's week starts on Sunday; English users get Monday. */
export function weekStart(date: string, locale: Locale): string {
  const wd = weekday(date);
  const back = locale === "he" ? wd : (wd + 6) % 7;
  return addDays(date, -back);
}

export async function weekView(db: Db, userId: string, profile: Profile, today: string, locale: Locale): Promise<WeekDay[]> {
  const start = weekStart(today, locale);
  const end = addDays(start, 6);
  const acts = await loadActivities(db, userId, start, end);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const wd = weekday(date);
    return {
      date,
      isToday: date === today,
      isPast: date < today,
      scheduled: { run: profile.runDays.includes(wd), lift: profile.liftDays.includes(wd), longRun: profile.longRunDay === wd && profile.runDays.includes(wd) },
      completed: acts.filter((a) => a.localDate === date).map((a) => ({
        id: a.id!, sport: a.sport, name: a.name ?? null, durationS: a.durationS, distanceM: a.distanceM ?? null, source: a.source,
      })),
    };
  });
}

export async function history(db: Db, userId: string, today: string, days = 90) {
  const acts = await loadActivities(db, userId, addDays(today, -(days - 1)), today);
  return acts.reverse().map((a) => ({
    id: a.id!, date: a.localDate, sport: a.sport, name: a.name ?? null, durationS: a.durationS, distanceM: a.distanceM ?? null,
    avgHr: a.avgHr ?? null, source: a.source, paceSecPerKm: a.sport === "run" && a.distanceM ? Math.round(a.durationS / (a.distanceM / 1000)) : null,
  }));
}

export const WorkoutSchema = z.object({
  workoutId: z.string().uuid(),
  title: z.string().min(1).max(80),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime(),
  sets: z.array(z.object({
    exercise: z.string().min(1).max(60),
    setIndex: z.number().int().min(0).max(20),
    weightKg: z.number().min(0).max(500).nullable(),
    reps: z.number().int().min(0).max(100),
    rir: z.number().min(0).max(10).nullable().optional(),
    completedAt: z.string().datetime(),
  })).min(1).max(80),
});
export type Workout = z.infer<typeof WorkoutSchema>;

/**
 * Saves a finished workout. Idempotent on workoutId: the offline queue may send the same workout twice.
 * The workout becomes an activity (source "form") so load and deduplication against Garmin's copy work as for any import.
 */
export async function saveWorkout(db: Db, userId: string, w: Workout) {
  const durationS = Math.max(60, Math.round((new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) / 1000));
  await upsertActivities(db, userId, [{ source: "form", externalId: w.workoutId, sport: "strength", name: w.title, startTime: w.startedAt, localDate: w.date, durationS }]);
  const [act] = await db.query<{ id: number }>("select id from activities where user_id = $1 and source = 'form' and external_id = $2", [userId, w.workoutId]);
  for (const s of w.sets) {
    await db.query(
      `insert into workout_sets (user_id, workout_id, activity_id, date, exercise, set_index, weight_kg, reps, rir, completed_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       on conflict (user_id, workout_id, exercise, set_index) do update set weight_kg = excluded.weight_kg, reps = excluded.reps, rir = excluded.rir`,
      [userId, w.workoutId, act?.id ?? null, w.date, s.exercise, s.setIndex, s.weightKg, s.reps, s.rir ?? null, s.completedAt],
    );
  }
  return { activityId: act ? Number(act.id) : null, sets: w.sets.length };
}

/** The last time each exercise was done: date and its sets, to show "last time" and suggest a starting weight. */
export async function lastPerformance(db: Db, userId: string, exercises: string[]) {
  const out: Record<string, { date: string; sets: { weightKg: number | null; reps: number }[] }> = {};
  for (const ex of exercises.slice(0, 12)) {
    const rows = await db.query<{ workout_id: string; date: string; weight_kg: number | null; reps: number }>(
      `select workout_id, date::text as date, weight_kg, reps from workout_sets
       where user_id = $1 and exercise = $2 and workout_id = (
         select workout_id from workout_sets where user_id = $1 and exercise = $2 order by completed_at desc limit 1)
       order by set_index`,
      [userId, ex],
    );
    if (rows.length) out[ex] = { date: rows[0].date, sets: rows.map((r) => ({ weightKg: r.weight_kg === null ? null : Number(r.weight_kg), reps: Number(r.reps) })) };
  }
  return out;
}

/** Sets per workout logged in FORM, for history detail. */
export async function workoutSets(db: Db, userId: string, activityId: number) {
  return db.query<{ exercise: string; set_index: number; weight_kg: number | null; reps: number; rir: number | null }>(
    "select exercise, set_index, weight_kg, reps, rir from workout_sets where user_id = $1 and activity_id = $2 order by exercise, set_index",
    [userId, activityId],
  );
}
