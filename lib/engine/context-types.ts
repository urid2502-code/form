import type { Activity, CheckIn, Modifier, Profile } from "@/lib/types";
import type { Readiness } from "./readiness";
import type { LoadSummary } from "./load";
import type { HrZones } from "./zones";
import type { DayIntake, FuelingAssessment, LogStatus, Remaining, Targets } from "./nutrition";
import type { MetricConflict } from "./dedup";

export type Locale = "he" | "en";

/** Everything the coaches may see. Compact on purpose: no raw history leaves the server. */
export interface CoachContext {
  date: string;
  locale: Locale;
  profile: Profile;
  weightKg: number | null;
  readiness: Readiness;
  load: LoadSummary;
  zones: HrZones | null;
  today: {
    hrvMs: number | null;
    rhrBpm: number | null;
    sleepH: number | null;
    sleepScore: number | null;
    bodyBatteryHigh: number | null;
    stressAvg: number | null;
  };
  baselines: { hrvMs: number | null; rhrBpm: number | null; sleepH: number | null };
  conflicts: MetricConflict[];
  checkin: CheckIn | null;
  modifiers: Modifier[];
  recentActivities: Pick<Activity, "localDate" | "sport" | "name" | "durationS" | "distanceM" | "avgHr">[];
  nutrition: {
    intake: DayIntake;
    yesterday: DayIntake;
    logStatus: LogStatus;
    fueling: FuelingAssessment;
    mfpGoals: { kcal?: number; proteinG?: number; carbsG?: number; fatG?: number } | null;
  };
  sources: { provider: string; status: string; lastSyncAt: string | null }[];
}

export interface NutritionPlanPart {
  targets: Targets | null;
  targetsStatus: "approved" | "proposed" | "none";
  remaining: Remaining | null;
}
