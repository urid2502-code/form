import { NextResponse } from "next/server";
import { db, handler, HttpError, rateLimit, requireSession } from "@/lib/server";
import { parseLabelText } from "@/lib/food/label";
import { readLabel, visionProvider } from "@/lib/food/vision";
import { canUse, recordUsage } from "@/lib/ai-usage";
import { plausible } from "@/lib/food/calc";

export const maxDuration = 60;

/**
 * Nutrition label -> per-100 g values.
 * JSON { ocrText } : free path, text from on-device OCR parsed deterministically.
 * multipart image   : AI reading, only if the athlete enabled it (used when on-device OCR could not read the label).
 */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  rateLimit("label:" + s.userId, 30, 60 * 60_000);
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const { ocrText } = (await req.json()) as { ocrText?: string };
    if (typeof ocrText !== "string" || ocrText.length > 8000) throw new HttpError(400, "bad_text");
    return NextResponse.json({ method: "ocr", ...parseLabelText(ocrText) });
  }
  const d = await db();
  const provider = visionProvider();
  const gate = await canUse(d, s.userId, "label", Boolean(provider));
  if (!gate.allowed || !provider) return NextResponse.json({ error: "ai_" + (gate.allowed ? "not_configured" : gate.reason) }, { status: 409 });
  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File) || file.size > 6 * 1024 * 1024) throw new HttpError(400, "bad_image");
  const r = await readLabel(provider, { mime: file.type, b64: Buffer.from(await file.arrayBuffer()).toString("base64") }, (u) => recordUsage(d, s.userId, "label", u));
  let p = r.per100;
  let basis: "per_100g" | "per_serving_converted" | "unknown" = "per_100g";
  if (r.columns === "per_serving_only" && r.per_serving && r.serving_g) {
    const k = 100 / r.serving_g;
    p = { kcal: (r.per_serving.kcal ?? 0) * k, protein: (r.per_serving.protein ?? 0) * k, carbs: (r.per_serving.carbs ?? 0) * k, fat: (r.per_serving.fat ?? 0) * k, fiber: null, sugar: null, sodium_mg: null };
    basis = "per_serving_converted";
  }
  if (p.kcal === null || p.protein === null || p.carbs === null || p.fat === null) {
    return NextResponse.json({ method: "ai", per100: null, servingG: r.serving_g, basis: "unknown", found: [], warnings: ["missing_core_values"], productName: r.product_name });
  }
  const per100 = { kcal_100: Math.round(p.kcal), protein_100: p.protein, carbs_100: p.carbs, fat_100: p.fat, fiber_100: p.fiber, sugar_100: p.sugar, sodium_mg_100: p.sodium_mg };
  const check = plausible(per100);
  return NextResponse.json({ method: "ai", per100, servingG: r.serving_g, basis, found: [], warnings: check.ok ? [] : [check.reason], productName: r.product_name });
});
