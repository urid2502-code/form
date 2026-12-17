import { z } from "zod";

/** Athlete profile. Filled from the Profile screen now, from The Grill onboarding later. */
export const ProfileSchema = z.object({
  name: z.string().min(1).max(60).default("Athlete"),
  age: z.number().int().min(14).max(90).optional(),
  sex: z.enum(["male", "female"]).optional(), // only used for the BMR equation
  heightCm: z.number().min(120).max(230).optional(),
  weightKg: z.number().min(35).max(250).optional(),
  dailyActivity: z.enum(["sedentary", "light", "active"]).default("light"),
  goals: z
    .array(z.enum(["build_muscle", "lose_fat", "strength", "endurance", "running_performance", "race", "general_fitness", "recovery"]))
    .min(1)
    .default(["general_fitness"]), // ordered: first = top priority
  raceDistanceKm: z.number().min(1).max(100).optional(),
  raceDate: z.string().optional(),
  runDays: z.array(z.number().int().min(0).max(6)).default([1, 3, 5]), // 0 = Sunday
  liftDays: z.array(z.number().int().min(0).max(6)).default([0, 2, 4]),
  longRunDay: z.number().int().min(0).max(6).optional(),
  minutesPerDay: z.number().int().min(15).max(240).default(60),
  doubleSessionsOk: z.boolean().default(false),
  equipment: z.enum(["full_gym", "home_dumbbells", "bodyweight"]).default("full_gym"),
  maxHr: z.number().int().min(120).max(230).optional(),
  restingHr: z.number().int().min(30).max(100).optional(),
  diet: z.object({
    preferences: z.array(z.string().max(40)).max(20).default([]),
    avoid: z.array(z.string().max(40)).max(20).default([]), // allergies and dislikes, as the user wrote them
    detail: z.enum(["simple", "detailed"]).default("simple"),
  }).default({ preferences: [], avoid: [], detail: "simple" }),
  // Goals as set inside MyFitnessPal, typed by the athlete (MyFitnessPal's export does not include them).
  mfpGoals: z.object({
    kcal: z.number().min(800).max(6000).optional(),
    proteinG: z.number().min(0).max(400).optional(),
    carbsG: z.number().min(0).max(900).optional(),
    fatG: z.number().min(0).max(300).optional(),
  }).optional(),
  coachingStyle: z.enum(["supportive", "direct", "analytical", "competitive", "minimal", "detailed"]).default("direct"),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const MODIFIERS = [
  "only_run",
  "only_lift",
  "both",
  "short_30",
  "tired",
  "great",
  "legs_sore",
  "no_gym",
  "rest_day",
] as const;
export type Modifier = (typeof MODIFIERS)[number];

export type Sport = "run" | "strength" | "ride" | "walk" | "swim" | "other";

export interface Activity {
  id?: number;
  source: string;
  externalId: string;
  sport: Sport;
  name?: string | null;
  startTime: string; // ISO
  localDate: string; // YYYY-MM-DD
  durationS: number;
  distanceM?: number | null;
  avgHr?: number | null;
  maxHr?: number | null;
  calories?: number | null;
  elevationGainM?: number | null;
  avgCadence?: number | null;
  deviceLoad?: number | null;
  rpe?: number | null;
  duplicateOf?: number | null;
}

export interface MetricPoint {
  date: string;
  metric: string;
  value: number;
  unit: string;
  source: string;
}

export interface NutritionEntry {
  source: string;
  date: string;
  meal?: string | null;
  loggedAt?: string | null;
  name?: string | null;
  kcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  fiberG?: number | null;
  sugarG?: number | null;
  sodiumMg?: number | null;
  waterMl?: number | null;
  verified: boolean;
  dedupKey: string;
}

export interface CheckIn {
  energy?: number | null;
  soreness?: number | null;
  stress?: number | null;
  motivation?: number | null;
  sleepQuality?: number | null;
  timeMin?: number | null;
  painOrIllness?: boolean;
  notes?: string | null;
  modifiers: Modifier[];
}
