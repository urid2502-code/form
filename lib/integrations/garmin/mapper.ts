import type { Activity, MetricPoint, NutritionEntry, Sport } from "@/lib/types";
import { localDate } from "@/lib/dates";

/**
 * Turns Garmin Personal API responses into FORM records.
 * Garmin's OpenAPI spec defines the shapes, but field nesting differs between endpoints
 * and versions, so every lookup searches for the documented field names rather than one fixed path.
 * Raw payloads are stored separately, so a mapping fix can be re-run over old data.
 */

type J = unknown;

function isObj(v: J): v is Record<string, J> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** First finite number found under any of the keys, searched depth-first. */
export function deepNumber(obj: J, keys: string[], depth = 0): number | null {
  if (depth > 6 || obj === null || typeof obj !== "object") return null;
  if (isObj(obj)) {
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === "number" && Number.isFinite(v)) return v;
      if (isObj(v) && typeof v.value === "number") return v.value as number;
    }
  }
  for (const v of Object.values(obj as Record<string, J>)) {
    const found = deepNumber(v, keys, depth + 1);
    if (found !== null) return found;
  }
  return null;
}

export function deepString(obj: J, keys: string[], depth = 0): string | null {
  if (depth > 6 || obj === null || typeof obj !== "object") return null;
  if (isObj(obj)) {
    for (const k of keys) if (typeof obj[k] === "string") return obj[k] as string;
  }
  for (const v of Object.values(obj as Record<string, J>)) {
    const found = deepString(v, keys, depth + 1);
    if (found !== null) return found;
  }
  return null;
}

/** Arrays of per-day objects, wherever the endpoint put them. */
export function dayRows(payload: J): Record<string, J>[] {
  if (Array.isArray(payload)) return payload.filter(isObj);
  if (isObj(payload)) {
    for (const k of ["data", "hrvSummaries", "dailyWeightSummaries", "dateWeightList", "dailySleepSummaries", "summaries", "values"]) {
      const v = payload[k];
      if (Array.isArray(v)) return v.filter(isObj);
    }
    return [payload];
  }
  return [];
}

const DATE_KEYS = ["calendarDate", "summaryDate", "date"];

function rowDate(row: J): string | null {
  const s = deepString(row, DATE_KEYS);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

function point(date: string, metric: string, value: number | null, unit: string): MetricPoint[] {
  return value === null || !Number.isFinite(value) || value <= 0 ? [] : [{ date, metric, value, unit, source: "garmin" }];
}

export function mapDailySummaries(payload: J): MetricPoint[] {
  return dayRows(payload).flatMap((row) => {
    const date = rowDate(row);
    if (!date) return [];
    return [
      ...point(date, "rhr_bpm", deepNumber(row, ["restingHeartRate", "restingHeartRateValue", "restingValue"]), "bpm"),
      ...point(date, "steps", deepNumber(row, ["totalSteps", "steps"]), "count"),
      ...point(date, "stress_avg", deepNumber(row, ["averageStressLevel", "avgStressLevel", "overallStressLevel"]), "score"),
      ...point(date, "body_battery_high", deepNumber(row, ["bodyBatteryHighestValue", "highestValue", "maxBodyBattery"]), "score"),
    ];
  });
}

export function mapSleep(payload: J, fallbackDate?: string): MetricPoint[] {
  return dayRows(payload).flatMap((row) => {
    const date = rowDate(row) ?? fallbackDate;
    if (!date) return [];
    const total =
      deepNumber(row, ["sleepTimeSeconds", "totalSleepSeconds"]) ??
      sumOrNull([deepNumber(row, ["deepSleepSeconds"]), deepNumber(row, ["lightSleepSeconds"]), deepNumber(row, ["remSleepSeconds"])]);
    return [
      ...point(date, "sleep_s", total, "s"),
      ...point(date, "sleep_score", deepNumber(row, ["overall", "sleepScore", "overallSleepScore"]), "score"),
      ...point(date, "resp_rate", deepNumber(row, ["averageRespirationValue", "avgSleepRespirationValue"]), "brpm"),
    ];
  });
}

function sumOrNull(xs: (number | null)[]): number | null {
  if (xs.some((x) => x === null)) return null;
  return (xs as number[]).reduce((a, b) => a + b, 0);
}

export function mapHrv(payload: J): MetricPoint[] {
  return dayRows(payload).flatMap((row) => {
    const date = rowDate(row);
    if (!date) return [];
    return point(date, "hrv_ms", deepNumber(row, ["lastNightAvg", "lastNightAverage", "nightlyAvg"]), "ms");
  });
}

export function mapWeight(payload: J): MetricPoint[] {
  return dayRows(payload).flatMap((row) => {
    const date = rowDate(row);
    if (!date) return [];
    let w = deepNumber(row, ["weight", "weightInGrams"]);
    if (w !== null && w > 1000) w = w / 1000; // Garmin reports grams
    return point(date, "weight_kg", w, "kg");
  });
}

export function mapVo2(payload: J): MetricPoint[] {
  return dayRows(payload).flatMap((row) => {
    const date = rowDate(row);
    if (!date) return [];
    return point(date, "vo2max", deepNumber(row, ["vo2MaxPreciseValue", "vo2MaxValue", "vo2max"]), "ml/kg/min");
  });
}

const SPORT_MAP: [RegExp, Sport][] = [
  [/run|track|treadmill/, "run"],
  [/strength|weight|gym|hiit|indoor_cardio/, "strength"],
  [/cycl|bik|ride/, "ride"],
  [/walk|hik/, "walk"],
  [/swim/, "swim"],
];

export function sportFromType(typeKey: string | null | undefined): Sport {
  const k = (typeKey ?? "").toLowerCase();
  for (const [re, s] of SPORT_MAP) if (re.test(k)) return s;
  return "other";
}

export function mapActivities(payload: J, timeZone: string): Activity[] {
  const rows = Array.isArray(payload) ? payload : isObj(payload) && Array.isArray(payload.activityList) ? payload.activityList : dayRows(payload);
  return (rows as J[]).filter(isObj).flatMap((a) => {
    const id = a.activityId ?? a.id;
    const startGmt = (a.startTimeGMT ?? a.startTimeGmt ?? a.beginTimestamp) as string | number | undefined;
    const startLocal = a.startTimeLocal as string | undefined;
    const duration = deepNumber(a, ["duration", "elapsedDuration", "movingDuration"]);
    if (id === undefined || duration === null || (!startGmt && !startLocal)) return [];
    const startIso = startGmt !== undefined
      ? new Date(typeof startGmt === "number" ? startGmt : startGmt.replace(" ", "T") + (String(startGmt).endsWith("Z") ? "" : "Z")).toISOString()
      : new Date(startLocal!.replace(" ", "T")).toISOString();
    const typeKey = isObj(a.activityType) ? (a.activityType.typeKey as string) : (a.activityType as string | undefined);
    return [{
      source: "garmin",
      externalId: String(id),
      sport: sportFromType(typeKey),
      name: (a.activityName as string) ?? null,
      startTime: startIso,
      localDate: startLocal ? startLocal.slice(0, 10) : localDate(startIso, timeZone),
      durationS: duration,
      distanceM: deepNumber(a, ["distance"]),
      avgHr: deepNumber(a, ["averageHR", "averageHeartRate"]),
      maxHr: deepNumber(a, ["maxHR", "maxHeartRate"]),
      calories: deepNumber(a, ["calories"]),
      elevationGainM: deepNumber(a, ["elevationGain"]),
      avgCadence: deepNumber(a, ["averageRunningCadenceInStepsPerMinute", "averageBikingCadenceInRevPerMinute"]),
      deviceLoad: deepNumber(a, ["activityTrainingLoad"]),
      rpe: null,
    } satisfies Activity];
  });
}

/** Garmin's food log is usually MyFitnessPal's copy, so it is stored as a day total at the lowest priority. */
export function mapFoodLog(payload: J, date: string): NutritionEntry[] {
  if (!payload) return [];
  const kcal = deepNumber(payload, ["totalCalories", "calories", "consumedCalories"]);
  const protein = deepNumber(payload, ["totalProtein", "protein"]);
  const carbs = deepNumber(payload, ["totalCarbs", "carbohydrates", "carbs"]);
  const fat = deepNumber(payload, ["totalFat", "fat"]);
  if (kcal === null && protein === null && carbs === null && fat === null) return [];
  return [{
    source: "garmin",
    date,
    meal: "day_total",
    kcal, proteinG: protein, carbsG: carbs, fatG: fat,
    verified: true,
    dedupKey: `garmin:food:${date}`,
  }];
}

export function mapHydration(payload: J): NutritionEntry[] {
  return dayRows(payload).flatMap((row) => {
    const date = rowDate(row);
    const ml = deepNumber(row, ["valueInML", "hydrationValueInML", "value"]);
    if (!date || ml === null || ml <= 0) return [];
    return [{ source: "garmin", date, meal: "day_total", waterMl: ml, verified: true, dedupKey: `garmin:water:${date}` }];
  });
}
