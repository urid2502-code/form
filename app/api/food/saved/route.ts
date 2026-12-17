import { NextResponse } from "next/server";
import { z } from "zod";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { listSavedMeals, saveMealTemplate } from "@/lib/food/service";

const Body = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(["meal", "recipe"]).default("meal"),
  servings: z.number().min(1).max(20).default(1),
  items: z.array(z.object({ foodId: z.number().int().positive(), grams: z.number().positive().max(5000), name: z.string().max(80) })).min(1).max(30),
});

export const GET = handler(async () => {
  const s = await requireSession();
  return NextResponse.json({ saved: await listSavedMeals(await db(), s.userId) });
});

export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const b = parsed.data;
  const id = await saveMealTemplate(await db(), s.userId, b.name, b.items, b.kind, b.servings);
  return NextResponse.json({ id });
});
