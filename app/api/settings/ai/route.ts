import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "@/lib/db";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { getAiSettings, monthSpend, saveAiSettings } from "@/lib/ai-usage";
import { aiConfig } from "@/lib/agents/provider";
import { visionProvider } from "@/lib/food/vision";

const Body = z.object({
  coaching: z.boolean(), mealPhoto: z.boolean(), labelAi: z.boolean(), textParse: z.boolean(),
  monthlyLimitUsd: z.number().min(0).max(200),
});

export const GET = handler(async () => {
  const s = await requireSession();
  const d = await db();
  return NextResponse.json({
    settings: await getAiSettings(d, s.userId),
    spentThisMonthUsd: Math.round((await monthSpend(d, s.userId)) * 100) / 100,
    configured: { coaching: Boolean(aiConfig()), vision: visionProvider(), usda: Boolean(process.env.USDA_FDC_API_KEY) },
  });
});

export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  await saveAiSettings(d, s.userId, parsed.data);
  await audit(d, s.userId, "settings.ai", parsed.data);
  return NextResponse.json({ ok: true });
});
