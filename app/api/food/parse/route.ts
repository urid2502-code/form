import { NextResponse } from "next/server";
import { db, handler, HttpError, rateLimit, requireSession } from "@/lib/server";
import { allFoodsLite, resolveItems } from "@/lib/food/service";
import { parseMealText } from "@/lib/food/parse-text";
import { parseMealWithAi, visionProvider } from "@/lib/food/vision";
import { canUse, recordUsage } from "@/lib/ai-usage";

/** Typed or spoken meal -> items. Free rules parser first; AI only if enabled and something was not understood. */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  rateLimit("parse:" + s.userId, 40, 60_000);
  const { text } = (await req.json()) as { text?: string };
  if (typeof text !== "string" || !text.trim() || text.length > 600) throw new HttpError(400, "bad_text");
  const d = await db();
  const foods = await allFoodsLite(d, s.userId);
  const parsed = parseMealText(text, foods);
  let usedAi = false;
  let items = parsed.map((p) => ({ text: p.text, foodId: p.foodId, grams: p.grams, estimated: p.estimated }));
  if (parsed.some((p) => p.foodId === null)) {
    const provider = visionProvider();
    const gate = await canUse(d, s.userId, "text_parse", Boolean(provider));
    if (gate.allowed && provider) {
      try {
        const ai = await parseMealWithAi(provider, text, (u) => recordUsage(d, s.userId, "text_parse", u));
        items = ai.items.map((i) => ({ text: i.name_he || i.name_en, foodId: null, grams: i.grams, estimated: !i.grams_from_user, name_en: i.name_en, name_he: i.name_he }));
        usedAi = true;
      } catch { /* keep the rules result */ }
    }
  }
  const resolved = await resolveItems(d, s.userId, items);
  return NextResponse.json({ items: resolved, usedAi });
});
