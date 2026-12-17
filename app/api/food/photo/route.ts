import { NextResponse } from "next/server";
import { db, handler, HttpError, rateLimit, requireSession } from "@/lib/server";
import { resolveItems } from "@/lib/food/service";
import { recogniseMeal, visionProvider } from "@/lib/food/vision";
import { canUse, recordUsage } from "@/lib/ai-usage";
import { getUser } from "@/lib/store";

export const maxDuration = 60;

/** Meal photo -> foods with gram ranges (AI), then deterministic nutrition from the database. */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  rateLimit("photo:" + s.userId, 20, 60 * 60_000);
  const d = await db();
  const provider = visionProvider();
  const gate = await canUse(d, s.userId, "meal_photo", Boolean(provider));
  if (!gate.allowed || !provider) return NextResponse.json({ error: "ai_" + (gate.allowed ? "not_configured" : gate.reason) }, { status: 409 });
  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File)) throw new HttpError(400, "no_image");
  if (file.size > 6 * 1024 * 1024) throw new HttpError(413, "image_too_large");
  const mime = file.type;
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) throw new HttpError(415, "unsupported_image");
  const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const user = await getUser(d, s.userId);
  // The photo is sent to the AI provider and not stored by FORM.
  const rec = await recogniseMeal(provider, { mime, b64 }, user?.locale === "en" ? "en" : "he", (u) => recordUsage(d, s.userId, "meal_photo", u));
  const items = await resolveItems(d, s.userId, rec.items.map((i) => ({
    name_en: i.name_en, name_he: i.name_he, grams: Math.round(i.grams), gramsLow: Math.round(i.grams_low), gramsHigh: Math.round(i.grams_high), hidden: i.hidden, estimated: true,
  })));
  return NextResponse.json({ items, notes: rec.notes, provider });
});
