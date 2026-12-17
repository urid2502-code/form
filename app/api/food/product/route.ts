import { NextResponse } from "next/server";
import { z } from "zod";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { getFood, saveFood } from "@/lib/food/service";
import { plausible } from "@/lib/food/calc";

const Body = z.object({
  name: z.string().min(1).max(120),
  brand: z.string().max(80).nullable().optional(),
  barcode: z.string().regex(/^\d{6,14}$/).nullable().optional(),
  kcal_100: z.number().min(0).max(900),
  protein_100: z.number().min(0).max(100),
  carbs_100: z.number().min(0).max(100),
  fat_100: z.number().min(0).max(100),
  fiber_100: z.number().min(0).max(100).nullable().optional(),
  sugar_100: z.number().min(0).max(100).nullable().optional(),
  sodium_mg_100: z.number().min(0).max(40000).nullable().optional(),
  serving_g: z.number().min(1).max(2000).nullable().optional(),
  source: z.enum(["label", "user", "openfoodfacts"]).default("label"),
});

/** Saves a product the athlete confirmed (from a label or typed in) to their personal food database. */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const b = parsed.data;
  const check = plausible(b);
  if (!check.ok) throw new HttpError(422, "implausible_values:" + check.reason);
  const he = /[\u0590-\u05FF]/.test(b.name);
  const d = await db();
  const id = await saveFood(d, s.userId, {
    name_en: he ? null : b.name, name_he: he ? b.name : null, brand: b.brand ?? null, barcode: b.barcode ?? null,
    kcal_100: b.kcal_100, protein_100: b.protein_100, carbs_100: b.carbs_100, fat_100: b.fat_100,
    fiber_100: b.fiber_100 ?? null, sugar_100: b.sugar_100 ?? null, sodium_mg_100: b.sodium_mg_100 ?? null,
    serving_g: b.serving_g ?? null, serving_label: b.serving_g ? `${b.serving_g} g` : null, source: b.source, verified: true,
  });
  return NextResponse.json({ food: await getFood(d, s.userId, id) });
});
