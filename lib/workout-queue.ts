"use client";
import { api } from "@/lib/client";

/**
 * Workouts never get lost to a bad connection: the active workout lives in localStorage while it runs, and a
 * finished workout waits in a queue until the API confirms it. The API is idempotent on workoutId.
 */
export interface LoggedSet { exercise: string; setIndex: number; weightKg: number | null; reps: number; rir?: number | null; completedAt: string }
export interface ActiveWorkout {
  workoutId: string; sessionIndex: number; date: string; title: string; startedAt: string;
  exercises: { name: string; sets: number; reps: string; rir: string; restSec: number }[];
  ex: number; set: number; log: LoggedSet[]; restUntil: number | null;
}
export interface FinishedWorkout { workoutId: string; title: string; date: string; startedAt: string; finishedAt: string; sets: LoggedSet[] }

const ACTIVE = "form_workout_active";
const QUEUE = "form_workout_queue";

const read = <T,>(k: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return fallback; }
};

export const getActive = (): ActiveWorkout | null => read<ActiveWorkout | null>(ACTIVE, null);
export const setActive = (w: ActiveWorkout | null) => (w ? localStorage.setItem(ACTIVE, JSON.stringify(w)) : localStorage.removeItem(ACTIVE));

export async function flushWorkouts(): Promise<number> {
  const q = read<FinishedWorkout[]>(QUEUE, []);
  if (!q.length) return 0;
  const left: FinishedWorkout[] = [];
  for (const w of q) {
    try {
      const r = await api("/workouts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(w) });
      if (!r.ok && (r.status >= 500 || r.status === 401)) left.push(w);
    } catch { left.push(w); }
  }
  localStorage.setItem(QUEUE, JSON.stringify(left));
  return q.length - left.length;
}

/** Queues the workout, then tries to send everything queued. Returns true if this workout reached the server. */
export async function finishWorkout(w: FinishedWorkout): Promise<boolean> {
  const q = read<FinishedWorkout[]>(QUEUE, []).filter((x) => x.workoutId !== w.workoutId);
  localStorage.setItem(QUEUE, JSON.stringify([...q, w]));
  setActive(null);
  await flushWorkouts();
  return !read<FinishedWorkout[]>(QUEUE, []).some((x) => x.workoutId === w.workoutId);
}
