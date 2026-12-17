import { NextResponse } from "next/server";
import { db, handler, requireSession } from "@/lib/server";
import { listSavedMeals, recentFoods, searchFoods } from "@/lib/food/service";

export const GET = handler(async (req: Request) => {
  const s = await requireSession();
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 60) ?? "";
  const d = await db();
  if (!q.trim()) {
    return NextResponse.json({ local: await recentFoods(d, s.userId), usda: [], saved: await listSavedMeals(d, s.userId) });
  }
  return NextResponse.json({ ...(await searchFoods(d, s.userId, q)), saved: [] });
});
