/** Deterministic nutrition arithmetic. AI only ever proposes foods and grams; numbers come from here. */

export interface Per100 {
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100?: number | null;
  sugar_100?: number | null;
  sodium_mg_100?: number | null;
}

export interface Nutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function forGrams(f: Per100, grams: number): Nutrients {
  const k = Math.max(0, grams) / 100;
  const opt = (v: number | null | undefined) => (v === null || v === undefined ? null : r1(v * k));
  return {
    kcal: Math.round(f.kcal_100 * k),
    proteinG: r1(f.protein_100 * k),
    carbsG: r1(f.carbs_100 * k),
    fatG: r1(f.fat_100 * k),
    fiberG: opt(f.fiber_100),
    sugarG: opt(f.sugar_100),
    sodiumMg: f.sodium_mg_100 === null || f.sodium_mg_100 === undefined ? null : Math.round(f.sodium_mg_100 * k),
  };
}

export function sum(xs: Nutrients[]): Nutrients {
  const add = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
  return xs.reduce<Nutrients>(
    (acc, n) => ({
      kcal: acc.kcal + n.kcal,
      proteinG: r1(acc.proteinG + n.proteinG),
      carbsG: r1(acc.carbsG + n.carbsG),
      fatG: r1(acc.fatG + n.fatG),
      fiberG: add(acc.fiberG, n.fiberG),
      sugarG: add(acc.sugarG, n.sugarG),
      sodiumMg: add(acc.sodiumMg, n.sodiumMg),
    }),
    { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: null, sugarG: null, sodiumMg: null },
  );
}

/** Energy from macros (Atwater). Used to sanity-check labels and database rows. */
export function atwater(p: number, c: number, f: number, fiber = 0): number {
  return 4 * p + 4 * Math.max(0, c - fiber) + 2 * fiber + 9 * f;
}

export function plausible(f: Per100): { ok: boolean; reason?: string } {
  const { kcal_100: k, protein_100: p, carbs_100: c, fat_100: fat } = f;
  if ([k, p, c, fat].some((v) => !Number.isFinite(v) || v < 0)) return { ok: false, reason: "negative_or_missing" };
  if (p + c + fat > 101) return { ok: false, reason: "macros_exceed_100g" };
  if (k > 900) return { ok: false, reason: "kcal_too_high" };
  const est = atwater(p, c, fat, f.fiber_100 ?? 0);
  if (k > 20 && Math.abs(est - k) / k > 0.25 && Math.abs(est - k) > 25) return { ok: false, reason: "kcal_macro_mismatch" };
  return { ok: true };
}
