import { z } from "zod";

/** The daily plan contract shared by the rules engine, the AI coaches and the UI. */

export const RunSessionSchema = z.object({
  kind: z.literal("run"),
  type: z.enum(["easy", "recovery", "tempo", "intervals", "threshold", "long"]),
  title: z.string().max(80),
  objective: z.string().max(200),
  warmup: z.string().max(200),
  main: z.string().max(400),
  cooldown: z.string().max(200),
  durationMin: z.number().min(10).max(240),
  distanceKm: z.number().min(1).max(60).nullable().optional(),
  target: z.object({
    zone: z.enum(["Z1", "Z2", "Z3", "Z4", "Z5"]),
    hrLow: z.number().nullable().optional(),
    hrHigh: z.number().nullable().optional(),
    rpe: z.string().max(20),
  }),
  recovery: z.string().max(200).nullable().optional(),
  purpose: z.string().max(300),
  timeOfDay: z.enum(["morning", "midday", "evening", "any"]).default("any"),
});

export const StrengthSessionSchema = z.object({
  kind: z.literal("strength"),
  focus: z.enum(["upper", "lower", "full", "core"]),
  title: z.string().max(80),
  objective: z.string().max(200),
  durationMin: z.number().min(10).max(150),
  exercises: z.array(z.object({
    name: z.string().max(60),
    sets: z.number().int().min(1).max(8),
    reps: z.string().max(20),
    rir: z.string().max(10),
    restSec: z.number().int().min(15).max(300),
    note: z.string().max(120).nullable().optional(),
  })).min(1).max(10),
  purpose: z.string().max(300),
  timeOfDay: z.enum(["morning", "midday", "evening", "any"]).default("any"),
});

export const MobilitySessionSchema = z.object({
  kind: z.literal("mobility"),
  title: z.string().max(80),
  durationMin: z.number().min(5).max(60),
  items: z.array(z.string().max(80)).min(1).max(10),
  purpose: z.string().max(300),
});

export const SessionSchema = z.discriminatedUnion("kind", [RunSessionSchema, StrengthSessionSchema, MobilitySessionSchema]);

export const MealIdeaSchema = z.object({
  name: z.string().max(80),
  when: z.string().max(40),
  kcal: z.number().min(0).max(2500),
  proteinG: z.number().min(0).max(250),
  carbsG: z.number().min(0).max(400),
  fatG: z.number().min(0).max(200),
});

export const DailyPlanSchema = z.object({
  dayType: z.enum(["rest", "recovery", "strength", "run", "long_run", "both", "race"]),
  headline: z.string().max(90),
  sessions: z.array(SessionSchema).max(3),
  alternatives: z.array(z.object({ label: z.string().max(60), summary: z.string().max(160) })).max(4),
  explanation: z.object({
    what: z.string().max(300),
    why: z.string().max(500),
    how: z.string().max(400),
    ifChanges: z.string().max(300),
  }),
  coachMessage: z.string().max(280),
  nutrition: z.object({
    note: z.string().max(300),
    preWorkout: z.string().max(240).nullable().optional(),
    postWorkout: z.string().max(240).nullable().optional(),
    nextMeals: z.array(MealIdeaSchema).max(3).default([]),
  }),
  recovery: z.object({ note: z.string().max(300), mobility: z.array(z.string().max(80)).max(8).default([]) }),
  specialistNotes: z.array(z.object({ coach: z.enum(["pace", "atlas", "fuel", "reset"]), note: z.string().max(300) })).max(4).default([]),
});

export type RunSession = z.infer<typeof RunSessionSchema>;
export type StrengthSession = z.infer<typeof StrengthSessionSchema>;
export type MobilitySession = z.infer<typeof MobilitySessionSchema>;
export type Session = z.infer<typeof SessionSchema>;
export type DailyPlan = z.infer<typeof DailyPlanSchema>;
export type MealIdea = z.infer<typeof MealIdeaSchema>;
