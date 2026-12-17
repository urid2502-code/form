import type { NutritionEntry, MetricPoint } from "@/lib/types";

/**
 * MyFitnessPal has no open API: its developer page says it is not accepting requests for access.
 * FORM uses only official routes:
 *  1. MyFitnessPal -> Apple Health sync (see applehealth.ts), daily, automatic.
 *  2. The Premium "Export Data" CSVs (Nutrition, Progress), meal-level detail, uploaded by the user.
 * This file parses route 2. A future direct API would plug in as another adapter writing the same NutritionEntry rows.
 */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (h: string) => h.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, "");

function col(headers: string[], ...names: string[]): number {
  const n = headers.map(norm);
  for (const name of names) {
    const i = n.indexOf(norm(name));
    if (i >= 0) return i;
  }
  return -1;
}

function toNum(s: string | undefined): number | null {
  if (s === undefined) return null;
  const t = s.replace(/,/g, "").trim();
  if (t === "") return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/** Accepts M/D/YYYY, YYYY-MM-DD and D.M.YYYY. */
export function toIsoDate(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

export type MfpFileKind = "nutrition" | "progress" | "unknown";

export function detectKind(headers: string[]): MfpFileKind {
  const n = headers.map(norm);
  if (n.includes("meal") && n.includes("calories")) return "nutrition";
  if (n.includes("weight") && n.includes("date")) return "progress";
  return "unknown";
}

export interface MfpImport {
  kind: MfpFileKind;
  nutrition: NutritionEntry[];
  weights: MetricPoint[];
  rowsRead: number;
  rowsSkipped: number;
}

export function parseMfpExport(text: string): MfpImport {
  const rows = parseCsv(text);
  const result: MfpImport = { kind: "unknown", nutrition: [], weights: [], rowsRead: 0, rowsSkipped: 0 };
  if (rows.length < 2) return result;
  const headers = rows[0];
  result.kind = detectKind(headers);
  const iDate = col(headers, "Date");

  if (result.kind === "nutrition") {
    const iMeal = col(headers, "Meal");
    const iTime = col(headers, "Time");
    const iKcal = col(headers, "Calories");
    const iP = col(headers, "Protein (g)", "Protein");
    const iC = col(headers, "Carbohydrates (g)", "Carbohydrates");
    const iF = col(headers, "Fat (g)", "Fat");
    const iFib = col(headers, "Fiber");
    const iSug = col(headers, "Sugar");
    const iNa = col(headers, "Sodium (mg)", "Sodium");
    // Same date + meal can legitimately appear once per meal; repeated exports overwrite by key.
    const seen = new Map<string, number>();
    for (const r of rows.slice(1)) {
      result.rowsRead++;
      const date = toIsoDate(r[iDate] ?? "");
      const meal = (r[iMeal] ?? "").trim().toLowerCase() || "unknown";
      if (!date) { result.rowsSkipped++; continue; }
      const base = `myfitnesspal_csv:${date}:${meal}`;
      const k = (seen.get(base) ?? 0) + 1;
      seen.set(base, k);
      result.nutrition.push({
        source: "myfitnesspal_csv",
        date,
        meal,
        loggedAt: iTime >= 0 && r[iTime] ? `${date}T${normTime(r[iTime])}` : null,
        name: meal,
        kcal: toNum(r[iKcal]),
        proteinG: toNum(r[iP]),
        carbsG: toNum(r[iC]),
        fatG: toNum(r[iF]),
        fiberG: iFib >= 0 ? toNum(r[iFib]) : null,
        sugarG: iSug >= 0 ? toNum(r[iSug]) : null,
        sodiumMg: iNa >= 0 ? toNum(r[iNa]) : null,
        verified: true,
        dedupKey: k === 1 ? base : `${base}:${k}`,
      });
    }
  } else if (result.kind === "progress") {
    const iW = col(headers, "Weight");
    for (const r of rows.slice(1)) {
      result.rowsRead++;
      const date = toIsoDate(r[iDate] ?? "");
      let w = toNum(r[iW]);
      if (!date || w === null) { result.rowsSkipped++; continue; }
      if (w > 200) w = w * 0.45359237; // pounds
      result.weights.push({ date, metric: "weight_kg", value: Math.round(w * 10) / 10, unit: "kg", source: "myfitnesspal_csv" });
    }
  }
  return result;
}

function normTime(t: string): string {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!m) return "12:00:00";
  let h = Number(m[1]);
  if (m[3]?.toLowerCase() === "pm" && h < 12) h += 12;
  if (m[3]?.toLowerCase() === "am" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}:00`;
}
