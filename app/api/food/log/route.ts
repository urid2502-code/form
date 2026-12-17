import { NextResponse } from "next/server";
import { z } from "zod";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { deleteMeal, logMeal, mealsForDate } from "@/lib/food/service";
import { getUser } from "@/lib/store";
import { isDate, today } from "@/lib/dates";

const Body = z.object({
  date: z.string().optional(),
  meal: z.enum(["breakfast", "lunch", "dinner", "snacks"]),
  method: z.enum(["photo", "barcode", "label", "voice", "text", "search", "saved"]),
  items: z.array(z.object({ foodId: z.number().int().positive(), grams: z.number().positive().max(5000), estimated: z.boolean().optional() })).min(1).max(20),
});

export const GET = handler(async (req: Request) => {
  const s = await requireSession();
  const d = await db();
  const user = await getUser(d, s.userId);
  const date = new URL(req.url).searchParams.get("date");
  return NextResponse.json({ meals: await mealsForDate(d, s.userId, isDate(date) ? date : today(user?.timezone)) });
});

/** Saves a confirmed meal. The plan and nutrition targets recalculate on the next view. */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  const user = await getUser(d, s.userId);
  const date = parsed.data.date && isDate(parsed.data.date) ? parsed.data.date : today(user?.timezone);
  return NextResponse.json(await logMeal(d, s.userId, { ...parsed.data, date }));
});

export const DELETE = handler(async (req: Request) => {
  const s = await requireSession();
  const id = new URL(req.url).searchParams.get("mealId") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, "bad_id");
  await deleteMeal(await db(), s.userId, id);
  return NextResponse.json({ ok: true });
});
