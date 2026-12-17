import { z } from "zod";
import type { Activity, MetricPoint, NutritionEntry } from "@/lib/types";
import { localDate } from "@/lib/dates";
import { sportFromType } from "@/lib/integrations/garmin/mapper";

/**
 * Apple Health has no cloud API: data must be sent from the iPhone.
 * FORM accepts two payload formats on POST <api>/ingest/apple-health:
 *  1. "Health Auto Export" app JSON (REST API automation) — { data: { metrics: [...], workouts: [...] } }
 *  2. FORM's own simple format, easy to build in an iOS Shortcut — { samples: [...], workouts: [...] }
 * MyFitnessPal writes its nutrition into Apple Health, so this path also carries MyFitnessPal data.
 */

// Apple Health identifiers (HAE metric names) -> FORM metric and unit conversion.
const METRIC_MAP: Record<string, { metric: string; unit: string; k?: number }> = {
  heart_rate_variability: { metric: "hrv_ms", unit: "ms" },
  resting_heart_rate: { metric: "rhr_bpm", unit: "bpm" },
  step_count: { metric: "steps", unit: "count" },
  weight_body_mass: { metric: "weight_kg", unit: "kg" },
  body_mass: { metric: "weight_kg", unit: "kg" },
  vo2_max: { metric: "vo2max", unit: "ml/kg/min" },
  respiratory_rate: { metric: "resp_rate", unit: "brpm" },
  blood_oxygen_saturation: { metric: "spo2", unit: "%" },
  body_fat_percentage: { metric: "body_fat_pct", unit: "%" },
};

// Nutrition identifiers -> NutritionEntry field.
const NUTRITION_MAP: Record<string, keyof NutritionEntry> = {
  dietary_energy: "kcal",
  protein: "proteinG",
  carbohydrates: "carbsG",
  total_fat: "fatG",
  fiber: "fiberG",
  dietary_sugar: "sugarG",
  sodium: "sodiumMg",
  dietary_water: "waterMl",
};

const HaeMetric = z.object({
  name: z.string(),
  units: z.string().optional(),
  data: z.array(z.record(z.string(), z.unknown())).default([]),
});
const HaeWorkout = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  start: z.string(),
  end: z.string().optional(),
  duration: z.number().optional(),
  distance: z.object({ qty: z.number(), units: z.string().optional() }).optional(),
  avgHeartRate: z.object({ qty: z.number() }).optional(),
  maxHeartRate: z.object({ qty: z.number() }).optional(),
  activeEnergyBurned: z.object({ qty: z.number(), units: z.string().optional() }).optional(),
  sourceName: z.string().optional(),
}).passthrough();
const HaePayload = z.object({ data: z.object({ metrics: z.array(HaeMetric).default([]), workouts: z.array(HaeWorkout).default([]) }) });

const SimpleSample = z.object({
  type: z.string(),
  value: z.number(),
  date: z.string(), // ISO date or datetime
  unit: z.string().optional(),
  source: z.string().optional(),
});
const SimpleWorkout = z.object({
  id: z.string().optional(),
  type: z.string(),
  start: z.string(),
  durationMin: z.number(),
  distanceKm: z.number().optional(),
  avgHr: z.number().optional(),
  maxHr: z.number().optional(),
  kcal: z.number().optional(),
  source: z.string().optional(),
});
const SimplePayload = z.object({ samples: z.array(SimpleSample).default([]), workouts: z.array(SimpleWorkout).default([]) });

export interface AppleHealthBatch {
  metrics: MetricPoint[];
  sleep: MetricPoint[];
  activities: Activity[];
  nutrition: NutritionEntry[];
  skipped: number;
  sourceApps: string[];
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** HAE dates look like "2026-12-16 07:00:00 +0200". */
function parseHaeDate(s: string): Date {
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})\s*([+-]\d{2})(\d{2})$/);
  if (m) return new Date(`${m[1]}T${m[2]}${m[3]}:${m[4]}`);
  return new Date(s);
}

function dayOf(s: string, tz: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : localDate(parseHaeDate(s), tz);
}

/** Merge nutrition values into one day-total entry per date and source app. */
function addNutrition(acc: Map<string, NutritionEntry>, date: string, app: string, field: keyof NutritionEntry, value: number) {
  const key = `${date}|${app}`;
  let e = acc.get(key);
  if (!e) {
    e = { source: "apple_health", date, meal: "day_total", name: app, verified: true, dedupKey: `apple_health:nutrition:${date}:${app}` };
    acc.set(key, e);
  }
  (e as unknown as Record<string, number>)[field] = ((e as unknown as Record<string, number>)[field] ?? 0) + value;
}

export function parseAppleHealth(body: unknown, tz: string): AppleHealthBatch {
  const out: AppleHealthBatch = { metrics: [], sleep: [], activities: [], nutrition: [], skipped: 0, sourceApps: [] };
  const nutrition = new Map<string, NutritionEntry>();
  const apps = new Set<string>();
  const metricAgg = new Map<string, { sum: number; n: number; p: MetricPoint }>();

  const pushMetric = (date: string, metric: string, value: number, unit: string, sum = false) => {
    const key = `${date}|${metric}`;
    const cur = metricAgg.get(key);
    if (!cur) metricAgg.set(key, { sum: value, n: 1, p: { date, metric, value, unit, source: "apple_health" } });
    else { cur.sum += value; cur.n += 1; cur.p.value = sum ? cur.sum : cur.sum / cur.n; }
  };

  const hae = HaePayload.safeParse(body);
  if (hae.success) {
    for (const m of hae.data.data.metrics) {
      const name = m.name.toLowerCase();
      for (const row of m.data) {
        const dateStr = typeof row.date === "string" ? row.date : null;
        if (!dateStr) { out.skipped++; continue; }
        const date = dayOf(dateStr, tz);
        const app = typeof row.source === "string" ? row.source : "Apple Health";
        if (name === "sleep_analysis") {
          // HAE aggregated sleep: totalSleep / asleep in hours.
          const hours = num(row.totalSleep) ?? num(row.asleep);
          if (hours !== null && hours > 0) out.sleep.push({ date, metric: "sleep_s", value: hours * 3600, unit: "s", source: "apple_health" });
          else out.skipped++;
          continue;
        }
        const qty = num(row.qty) ?? num(row.Avg) ?? num(row.avg);
        if (qty === null) { out.skipped++; continue; }
        if (name in NUTRITION_MAP) {
          let v = qty;
          if (name === "dietary_energy" && (m.units ?? "").toLowerCase() === "kj") v = qty / 4.184;
          if (name === "dietary_water" && (m.units ?? "").toLowerCase().includes("l") && !(m.units ?? "").toLowerCase().includes("ml")) v = qty * 1000;
          if (name === "sodium" && (m.units ?? "").toLowerCase() === "g") v = qty * 1000;
          addNutrition(nutrition, date, app, NUTRITION_MAP[name], v);
          apps.add(app);
          continue;
        }
        const map = METRIC_MAP[name];
        if (!map) { out.skipped++; continue; }
        let v = qty;
        if (map.metric === "weight_kg" && (m.units ?? "").toLowerCase() === "lb") v = qty * 0.45359237;
        pushMetric(date, map.metric, v, map.unit, map.metric === "steps");
      }
    }
    for (const w of hae.data.data.workouts) out.activities.push(haeWorkout(w, tz));
  } else {
    const simple = SimplePayload.safeParse(body);
    const hasKeys = typeof body === "object" && body !== null && ("samples" in body || "workouts" in body);
    if (!simple.success || !hasKeys) throw new Error("Unrecognised Apple Health payload. Send Health Auto Export JSON or FORM's { samples, workouts } format.");
    for (const s of simple.data.samples) {
      const type = s.type.toLowerCase();
      const date = dayOf(s.date, tz);
      const app = s.source ?? "Apple Health";
      if (type === "sleep_hours") { out.sleep.push({ date, metric: "sleep_s", value: s.value * 3600, unit: "s", source: "apple_health" }); continue; }
      if (type in NUTRITION_MAP) { addNutrition(nutrition, date, app, NUTRITION_MAP[type], s.value); apps.add(app); continue; }
      const map = METRIC_MAP[type];
      if (!map) { out.skipped++; continue; }
      pushMetric(date, map.metric, s.value, map.unit, map.metric === "steps");
    }
    for (const w of simple.data.workouts) {
      const start = new Date(w.start);
      out.activities.push({
        source: "apple_health",
        externalId: w.id ?? `${w.type}:${start.toISOString()}`,
        sport: sportFromType(w.type),
        name: w.type,
        startTime: start.toISOString(),
        localDate: localDate(start, tz),
        durationS: w.durationMin * 60,
        distanceM: w.distanceKm !== undefined ? w.distanceKm * 1000 : null,
        avgHr: w.avgHr ?? null,
        maxHr: w.maxHr ?? null,
        calories: w.kcal ?? null,
      });
    }
  }
  out.metrics = [...metricAgg.values()].map((x) => x.p);
  out.nutrition = [...nutrition.values()];
  out.sourceApps = [...apps];
  return out;
}

function haeWorkout(w: z.infer<typeof HaeWorkout>, tz: string): Activity {
  const start = parseHaeDate(w.start);
  const end = w.end ? parseHaeDate(w.end) : null;
  const durationS = w.duration ?? (end ? (end.getTime() - start.getTime()) / 1000 : 0);
  let distanceM: number | null = null;
  if (w.distance) {
    const u = (w.distance.units ?? "km").toLowerCase();
    distanceM = u === "mi" ? w.distance.qty * 1609.344 : u === "m" ? w.distance.qty : w.distance.qty * 1000;
  }
  let kcal = w.activeEnergyBurned?.qty ?? null;
  if (kcal !== null && (w.activeEnergyBurned?.units ?? "").toLowerCase() === "kj") kcal = kcal / 4.184;
  return {
    source: "apple_health",
    externalId: w.id ?? `${w.name ?? "workout"}:${start.toISOString()}`,
    sport: sportFromType(w.name),
    name: w.name ?? null,
    startTime: start.toISOString(),
    localDate: localDate(start, tz),
    durationS,
    distanceM,
    avgHr: w.avgHeartRate?.qty ?? null,
    maxHr: w.maxHeartRate?.qty ?? null,
    calories: kcal,
  };
}
