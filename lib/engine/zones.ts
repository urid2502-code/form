import type { Activity, Profile } from "@/lib/types";

export interface HrZones {
  maxHr: number;
  restHr: number;
  source: "profile" | "garmin" | "observed" | "age_estimate";
  zones: Record<"Z1" | "Z2" | "Z3" | "Z4" | "Z5", [number, number]>;
}

/**
 * Heart-rate zones by heart-rate reserve (Karvonen), using the best individual data available:
 * profile value > Garmin's own zones > highest HR seen in recent runs > age formula (marked as an estimate).
 */
export function hrZones(profile: Profile, restHr: number | null, garminMax: number | null, recent: Activity[]): HrZones | null {
  const observed = recent.filter((a) => a.sport === "run" && a.maxHr).map((a) => a.maxHr!) ;
  const observedMax = observed.length >= 5 ? Math.max(...observed) : null;
  let maxHr: number | null = null;
  let source: HrZones["source"] = "age_estimate";
  if (profile.maxHr) { maxHr = profile.maxHr; source = "profile"; }
  else if (garminMax) { maxHr = garminMax; source = "garmin"; }
  else if (observedMax && observedMax > 150) { maxHr = observedMax; source = "observed"; }
  else if (profile.age) { maxHr = Math.round(208 - 0.7 * profile.age); source = "age_estimate"; }
  const rest = profile.restingHr ?? restHr;
  if (!maxHr || !rest) return null;
  const at = (p: number) => Math.round(rest + p * (maxHr! - rest));
  return {
    maxHr, restHr: Math.round(rest), source,
    zones: { Z1: [at(0.5), at(0.6)], Z2: [at(0.6), at(0.7)], Z3: [at(0.7), at(0.8)], Z4: [at(0.8), at(0.9)], Z5: [at(0.9), maxHr] },
  };
}
