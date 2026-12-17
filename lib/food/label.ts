import { plausible, type Per100 } from "./calc";

/**
 * Nutrition label reading from OCR text (Hebrew or English).
 * OCR runs on the phone (Tesseract in the browser, heb+eng), and this parser turns the text into
 * per-100 g values deterministically. Israeli labels list "ל-100 גרם" and often "למנה" side by side;
 * when only per-serving values exist they are converted with the serving size.
 */
export interface LabelResult {
  per100: Per100 | null;
  servingG: number | null;
  basis: "per_100g" | "per_serving_converted" | "unknown";
  found: string[];
  warnings: string[];
}

type Key = "kcal" | "protein" | "carbs" | "fat" | "fiber" | "sugar" | "sodium";
const PATTERNS: Record<Key, RegExp> = {
  kcal: /(אנרגיה|קלוריות|energy|calories|kcal)/i,
  protein: /(חלבונים|חלבון|protein)/i,
  carbs: /(פחמימות|carbohydrate|carbs)/i,
  fat: /(שומנים|שומן|total fat|fat)/i,
  fiber: /(סיבים תזונתיים|סיבים|fiber|fibre)/i,
  sugar: /(סוכרים|מתוכן סוכרים|sugars?)/i,
  sodium: /(נתרן|sodium)/i,
};
// Lines that must not be read as the main nutrient.
const EXCLUDE: Partial<Record<Key, RegExp>> = {
  fat: /(רווי|טראנס|saturated|trans|כולסטרול|cholesterol)/i,
  carbs: /(סוכר|sugar)/i,
  kcal: /(kj|קילוג'אול|קילו ג'אול)/i,
};

function numbersIn(line: string): number[] {
  return [...line.replace(/(\d),(\d)/g, "$1.$2").matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
}

export function parseLabelText(text: string): LabelResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const warnings: string[] = [];
  const found: string[] = [];
  const header = lines.find((l) => /(100\s*(גרם|ג'|g|גר|מ"ל|ml))/i.test(l) || /(למנה|per serving|serving)/i.test(l)) ?? "";
  const per100First = /100/.test(header) ? header.search(/100/) < Math.max(header.search(/(למנה|serving)/i), 0) || !/(למנה|serving)/i.test(header) : true;
  const servingMatch = text.match(/(?:גודל מנה|מנה|serving size|serving)[^\d]{0,15}(\d+(?:[.,]\d+)?)\s*(גרם|ג'|g|גר|מ"ל|ml)/i);
  const servingG = servingMatch ? Number(servingMatch[1].replace(",", ".")) : null;

  const vals: Partial<Record<Key, { a: number; b?: number }>> = {};
  for (const line of lines) {
    for (const k of Object.keys(PATTERNS) as Key[]) {
      if (vals[k]) continue;
      if (!PATTERNS[k].test(line)) continue;
      if (EXCLUDE[k]?.test(line) && !(k === "kcal" && /kcal|קלוריות/i.test(line))) continue;
      let nums = numbersIn(line.replace(/100\s*(גרם|ג'|g|גר)/gi, ""));
      if (k === "kcal" && /kj/i.test(line)) {
        // "1046 kJ / 250 kcal": keep only kcal numbers.
        const kc = [...line.matchAll(/(\d+(?:[.,]\d+)?)\s*(kcal|קלוריות|קק"ל)/gi)].map((m) => Number(m[1].replace(",", ".")));
        if (kc.length) nums = kc;
      }
      if (!nums.length) continue;
      vals[k] = { a: nums[0], b: nums[1] };
      found.push(k);
    }
  }
  if (!vals.kcal || vals.protein === undefined || vals.carbs === undefined || vals.fat === undefined) {
    return { per100: null, servingG, basis: "unknown", found, warnings: ["missing_core_values"] };
  }
  const pick = (k: Key): number | null => {
    const v = vals[k];
    if (!v) return null;
    if (v.b === undefined) return v.a;
    return per100First ? v.a : v.b;
  };
  let per100: Per100 = {
    kcal_100: pick("kcal")!, protein_100: pick("protein")!, carbs_100: pick("carbs")!, fat_100: pick("fat")!,
    fiber_100: pick("fiber"), sugar_100: pick("sugar"), sodium_mg_100: pick("sodium"),
  };
  let basis: LabelResult["basis"] = "per_100g";
  const hasTwoColumns = Object.values(vals).some((v) => v?.b !== undefined);
  const onlyServing = !/100/.test(header) && /(למנה|serving)/i.test(header) && !hasTwoColumns;
  if (onlyServing) {
    if (!servingG) return { per100: null, servingG, basis: "unknown", found, warnings: ["serving_values_without_serving_size"] };
    const k = 100 / servingG;
    per100 = Object.fromEntries(Object.entries(per100).map(([key, v]) => [key, v === null || v === undefined ? v : Math.round(v * k * 10) / 10])) as unknown as Per100;
    basis = "per_serving_converted";
  }
  // Sodium sometimes printed in grams.
  if (per100.sodium_mg_100 !== null && per100.sodium_mg_100 !== undefined && per100.sodium_mg_100 < 5) per100.sodium_mg_100 = per100.sodium_mg_100 * 1000;
  const check = plausible(per100);
  if (!check.ok) warnings.push(check.reason!);
  return { per100, servingG, basis, found, warnings };
}
