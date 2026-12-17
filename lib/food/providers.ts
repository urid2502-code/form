import "server-only";
import type { Per100 } from "./calc";
import { plausible } from "./calc";

/**
 * Food database providers.
 *  - Open Food Facts: packaged products by barcode. Free, no key, strong Israeli coverage (il.openfoodfacts.org).
 *  - USDA FoodData Central: standard values for generic foods. Free key (USDA_FDC_API_KEY).
 * Every row is checked for plausibility before it is offered to the athlete.
 */
export interface ProviderFood extends Per100 {
  name_en: string | null;
  name_he: string | null;
  brand: string | null;
  barcode: string | null;
  serving_g: number | null;
  serving_label: string | null;
  source: "openfoodfacts" | "usda";
}

const UA = "FORM-personal-coach/1.0 (personal use)";

export async function openFoodFactsByBarcode(barcode: string, fetchImpl: typeof fetch = fetch): Promise<ProviderFood | null> {
  if (!/^\d{6,14}$/.test(barcode)) return null;
  const url = `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_he,product_name_en,brands,nutriments,serving_size,serving_quantity`;
  const res = await fetchImpl(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const data = (await res.json()) as { status?: number; product?: Record<string, unknown> };
  if (data.status !== 1 || !data.product) return null;
  return mapOffProduct(barcode, data.product);
}

export function mapOffProduct(barcode: string, p: Record<string, unknown>): ProviderFood | null {
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const num = (k: string) => (typeof n[k] === "number" ? (n[k] as number) : typeof n[k] === "string" && n[k] !== "" ? Number(n[k]) : null);
  let kcal = num("energy-kcal_100g");
  if (kcal === null && num("energy_100g") !== null) kcal = num("energy_100g")! / 4.184; // kJ
  const protein = num("proteins_100g");
  const carbs = num("carbohydrates_100g");
  const fat = num("fat_100g");
  if (kcal === null || protein === null || carbs === null || fat === null) return null;
  const sodiumG = num("sodium_100g") ?? (num("salt_100g") !== null ? num("salt_100g")! / 2.5 : null);
  const food: ProviderFood = {
    name_en: (p.product_name_en as string) || (p.product_name as string) || null,
    name_he: (p.product_name_he as string) || null,
    brand: (p.brands as string) || null,
    barcode,
    kcal_100: Math.round(kcal), protein_100: protein, carbs_100: carbs, fat_100: fat,
    fiber_100: num("fiber_100g"), sugar_100: num("sugars_100g"), sodium_mg_100: sodiumG === null ? null : Math.round(sodiumG * 1000),
    serving_g: typeof p.serving_quantity === "number" ? p.serving_quantity : typeof p.serving_quantity === "string" ? Number(p.serving_quantity) || null : null,
    serving_label: (p.serving_size as string) || null,
    source: "openfoodfacts",
  };
  return plausible(food).ok ? food : null;
}

export async function usdaSearch(query: string, fetchImpl: typeof fetch = fetch): Promise<ProviderFood[]> {
  const key = process.env.USDA_FDC_API_KEY?.trim();
  if (!key || query.trim().length < 2) return [];
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("api_key", key);
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", "8");
  url.searchParams.set("dataType", "Foundation,SR Legacy,Survey (FNDDS)");
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const data = (await res.json()) as { foods?: { description: string; foodNutrients?: { nutrientNumber?: string; nutrientName?: string; value?: number; unitName?: string }[] }[] };
  return (data.foods ?? []).flatMap((f) => mapUsdaFood(f)).slice(0, 6);
}

export function mapUsdaFood(f: { description: string; foodNutrients?: { nutrientNumber?: string; nutrientName?: string; value?: number; unitName?: string }[] }): ProviderFood[] {
  const get = (num: string) => f.foodNutrients?.find((x) => x.nutrientNumber === num)?.value ?? null;
  const kcal = get("208") ?? (get("268") !== null ? get("268")! / 4.184 : null);
  const p = get("203"), c = get("205"), fat = get("204");
  if (kcal === null || p === null || c === null || fat === null) return [];
  const food: ProviderFood = {
    name_en: f.description, name_he: null, brand: null, barcode: null,
    kcal_100: Math.round(kcal), protein_100: p, carbs_100: c, fat_100: fat,
    fiber_100: get("291"), sugar_100: get("269"), sodium_mg_100: get("307"),
    serving_g: 100, serving_label: "100 g", source: "usda",
  };
  return plausible(food).ok ? [food] : [];
}
