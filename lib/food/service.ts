import "server-only";
import { randomUUID } from "node:crypto";
import type { Db } from "@/lib/db";
import { audit } from "@/lib/db";
import { REFERENCE_FOODS } from "./reference";
import { forGrams, sum, type Nutrients, type Per100 } from "./calc";
import { matchFood, type FoodLite } from "./parse-text";
import { openFoodFactsByBarcode, usdaSearch, type ProviderFood } from "./providers";

export interface FoodRow extends Per100 {
  id: number;
  user_id: string;
  name_en: string | null;
  name_he: string | null;
  brand: string | null;
  aliases: string;
  barcode: string | null;
  serving_g: number | null;
  serving_label: string | null;
  source: string;
  verified: boolean;
}

const COLS = "id, user_id, name_en, name_he, brand, aliases, barcode, kcal_100, protein_100, carbs_100, fat_100, fiber_100, sugar_100, sodium_mg_100, serving_g, serving_label, source, verified";

function norm(r: Record<string, unknown>): FoodRow {
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return { ...(r as unknown as FoodRow), id: Number(r.id), kcal_100: Number(r.kcal_100), protein_100: Number(r.protein_100), carbs_100: Number(r.carbs_100), fat_100: Number(r.fat_100), fiber_100: n(r.fiber_100), sugar_100: n(r.sugar_100), sodium_mg_100: n(r.sodium_mg_100), serving_g: n(r.serving_g) };
}

export async function seedReferenceFoods(db: Db) {
  const r = await db.query<{ n: number }>("select count(*)::int as n from foods where user_id = '*' and source = 'reference'");
  if ((r[0]?.n ?? 0) >= REFERENCE_FOODS.length) return;
  await db.query("delete from foods where user_id = '*' and source = 'reference'");
  for (const f of REFERENCE_FOODS) {
    await db.query(
      `insert into foods (user_id, name_en, name_he, aliases, kcal_100, protein_100, carbs_100, fat_100, fiber_100, sugar_100, sodium_mg_100, serving_g, serving_label, source, verified)
       values ('*', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'reference', false)`,
      [f.en, f.he, `${f.aliases} ${f.en} ${f.he}`.toLowerCase(), f.k, f.p, f.c, f.f, f.fib ?? null, f.sug ?? null, f.na ?? null, f.g, `${f.serving_en}|${f.serving_he}`],
    );
  }
}

export async function allFoodsLite(db: Db, userId: string): Promise<(FoodLite & FoodRow)[]> {
  const rows = await db.query<Record<string, unknown>>(`select ${COLS} from foods where user_id in ('*', $1) order by (user_id = $1) desc, use_count desc`, [userId]);
  return rows.map(norm);
}

export async function getFood(db: Db, userId: string, id: number): Promise<FoodRow | null> {
  const r = await db.query<Record<string, unknown>>(`select ${COLS} from foods where id = $1 and user_id in ('*', $2)`, [id, userId]);
  return r[0] ? norm(r[0]) : null;
}

export async function searchFoods(db: Db, userId: string, q: string): Promise<{ local: FoodRow[]; usda: ProviderFood[] }> {
  const term = `%${q.trim().toLowerCase()}%`;
  const local = (await db.query<Record<string, unknown>>(
    `select ${COLS} from foods where user_id in ('*', $1) and (lower(coalesce(name_en,'')) like $2 or lower(coalesce(name_he,'')) like $2 or aliases like $2 or lower(coalesce(brand,'')) like $2)
     order by (user_id = $1) desc, use_count desc, length(coalesce(name_en, name_he, '')) limit 12`,
    [userId, term],
  )).map(norm);
  let usda: ProviderFood[] = [];
  if (local.length < 4 && /[a-z]/i.test(q)) {
    try { usda = await usdaSearch(q); } catch { usda = []; }
  }
  return { local, usda };
}

export async function saveFood(db: Db, userId: string, f: Omit<ProviderFood, "source"> & { source: string; verified: boolean }): Promise<number> {
  const aliases = [f.name_en, f.name_he, f.brand].filter(Boolean).join(" ").toLowerCase();
  if (f.barcode) {
    const existing = await db.query<{ id: number }>("select id from foods where user_id = $1 and barcode = $2", [userId, f.barcode]);
    if (existing[0]) {
      await db.query(
        `update foods set name_en = $2, name_he = $3, brand = $4, kcal_100 = $5, protein_100 = $6, carbs_100 = $7, fat_100 = $8, fiber_100 = $9, sugar_100 = $10,
         sodium_mg_100 = $11, serving_g = $12, serving_label = $13, source = $14, verified = $15, aliases = $16 where id = $1`,
        [existing[0].id, f.name_en, f.name_he, f.brand, f.kcal_100, f.protein_100, f.carbs_100, f.fat_100, f.fiber_100 ?? null, f.sugar_100 ?? null, f.sodium_mg_100 ?? null, f.serving_g, f.serving_label, f.source, f.verified, aliases],
      );
      return Number(existing[0].id);
    }
  }
  const r = await db.query<{ id: number }>(
    `insert into foods (user_id, name_en, name_he, brand, aliases, barcode, kcal_100, protein_100, carbs_100, fat_100, fiber_100, sugar_100, sodium_mg_100, serving_g, serving_label, source, verified)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
    [userId, f.name_en, f.name_he, f.brand, aliases, f.barcode, f.kcal_100, f.protein_100, f.carbs_100, f.fat_100, f.fiber_100 ?? null, f.sugar_100 ?? null, f.sodium_mg_100 ?? null, f.serving_g, f.serving_label, f.source, f.verified],
  );
  return Number(r[0].id);
}

/** Barcode: personal/local cache first, then Open Food Facts (cached on success). */
export async function lookupBarcode(db: Db, userId: string, code: string): Promise<{ food: FoodRow | null; from: "cache" | "openfoodfacts" | "not_found" }> {
  const local = await db.query<Record<string, unknown>>(`select ${COLS} from foods where barcode = $1 and user_id in ('*', $2) order by (user_id = $2) desc limit 1`, [code, userId]);
  if (local[0]) return { food: norm(local[0]), from: "cache" };
  let off: ProviderFood | null = null;
  try { off = await openFoodFactsByBarcode(code); } catch { off = null; }
  if (!off) return { food: null, from: "not_found" };
  const id = await saveFood(db, userId, { ...off, verified: false });
  return { food: await getFood(db, userId, id), from: "openfoodfacts" };
}

export interface ResolvedItem {
  name: string;
  foodId: number | null;
  grams: number;
  gramsLow?: number;
  gramsHigh?: number;
  hidden?: boolean;
  estimated: boolean;
  food: Pick<FoodRow, "id" | "name_en" | "name_he" | "source" | "verified" | "kcal_100" | "protein_100" | "carbs_100" | "fat_100" | "fiber_100" | "sugar_100" | "sodium_mg_100" | "serving_g"> | null;
  nutrients: Nutrients | null;
}

/** Matches named items (from photo, voice or text) to the food database and calculates nutrients. */
export async function resolveItems(db: Db, userId: string, items: { name_en?: string; name_he?: string; text?: string; foodId?: number | null; grams: number | null; gramsLow?: number; gramsHigh?: number; hidden?: boolean; estimated: boolean }[]): Promise<ResolvedItem[]> {
  const foods = await allFoodsLite(db, userId);
  const out: ResolvedItem[] = [];
  for (const it of items) {
    let food: FoodRow | null = it.foodId ? foods.find((f) => f.id === it.foodId) ?? null : null;
    if (!food) food = (matchFood(it.name_he ?? "", foods) ?? matchFood(it.name_en ?? "", foods) ?? matchFood(it.text ?? "", foods)) as FoodRow | null;
    if (!food && it.name_en) {
      try {
        const usda = await usdaSearch(it.name_en);
        if (usda[0]) {
          const id = await saveFood(db, userId, { ...usda[0], name_he: it.name_he ?? null, verified: false });
          food = await getFood(db, userId, id);
        }
      } catch { /* no network or key: leave unmatched */ }
    }
    const grams = it.grams ?? food?.serving_g ?? 100;
    out.push({
      name: it.name_he || it.name_en || it.text || food?.name_he || food?.name_en || "?",
      foodId: food?.id ?? null, grams, gramsLow: it.gramsLow, gramsHigh: it.gramsHigh, hidden: it.hidden,
      estimated: it.estimated || it.grams === null,
      food: food ? { id: food.id, name_en: food.name_en, name_he: food.name_he, source: food.source, verified: food.verified, kcal_100: food.kcal_100, protein_100: food.protein_100, carbs_100: food.carbs_100, fat_100: food.fat_100, fiber_100: food.fiber_100, sugar_100: food.sugar_100, sodium_mg_100: food.sodium_mg_100, serving_g: food.serving_g } : null,
      nutrients: food ? forGrams(food, grams) : null,
    });
  }
  return out;
}

export type LogMethod = "photo" | "barcode" | "label" | "voice" | "text" | "search" | "saved";

export async function logMeal(db: Db, userId: string, input: { date: string; meal: string; method: LogMethod; items: { foodId: number; grams: number; estimated?: boolean }[] }) {
  const mealId = randomUUID();
  const totals: Nutrients[] = [];
  let i = 0;
  for (const it of input.items) {
    const food = await getFood(db, userId, it.foodId);
    if (!food || !(it.grams > 0 && it.grams < 5000)) continue;
    const n = forGrams(food, it.grams);
    totals.push(n);
    await db.query(
      `insert into nutrition_entries (user_id, source, date, meal, logged_at, name, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, verified, dedup_key, meal_id, food_id, grams, method)
       values ($1,'form',$2,$3,now(),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [userId, input.date, input.meal, food.name_he ?? food.name_en, n.kcal, n.proteinG, n.carbsG, n.fatG, n.fiberG, n.sugarG, n.sodiumMg,
        !it.estimated && input.method !== "photo", `form:${mealId}:${i++}`, mealId, food.id, it.grams, input.method],
    );
    await db.query("update foods set use_count = use_count + 1, last_used_at = now() where id = $1 and user_id = $2", [food.id, userId]);
  }
  await audit(db, userId, "food.log", { mealId, method: input.method, items: totals.length });
  return { mealId, totals: sum(totals), items: totals.length };
}

export async function deleteMeal(db: Db, userId: string, mealId: string) {
  await db.query("delete from nutrition_entries where user_id = $1 and meal_id = $2 and source = 'form'", [userId, mealId]);
}

export async function mealsForDate(db: Db, userId: string, date: string) {
  return db.query<{ meal_id: string; meal: string; name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; grams: number; method: string; verified: boolean; logged_at: string }>(
    "select meal_id, meal, name, kcal, protein_g, carbs_g, fat_g, grams, method, verified, logged_at from nutrition_entries where user_id = $1 and date = $2 and source = 'form' order by logged_at, id",
    [userId, date],
  );
}

export async function saveMealTemplate(db: Db, userId: string, name: string, items: { foodId: number; grams: number; name: string }[], kind: "meal" | "recipe" = "meal", servings = 1) {
  const r = await db.query<{ id: number }>("insert into saved_meals (user_id, name, kind, servings, items) values ($1, $2, $3, $4, $5::text::jsonb) returning id", [userId, name.slice(0, 80), kind, servings, JSON.stringify(items)]);
  return Number(r[0].id);
}

export async function listSavedMeals(db: Db, userId: string) {
  return db.query<{ id: number; name: string; kind: string; servings: number; items: { foodId: number; grams: number; name: string }[] }>(
    "select id, name, kind, servings, items from saved_meals where user_id = $1 order by coalesce(last_used_at, created_at) desc limit 30",
    [userId],
  );
}

export async function recentFoods(db: Db, userId: string, limit = 12) {
  return (await db.query<Record<string, unknown>>(`select ${COLS} from foods where user_id in ('*', $1) and use_count > 0 order by last_used_at desc nulls last limit $2`, [userId, limit])).map(norm);
}
