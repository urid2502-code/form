import { NextResponse } from "next/server";
import { z } from "zod";
import { db, handler, HttpError, rateLimit, requireSession } from "@/lib/server";
import { MODIFIERS } from "@/lib/types";
import { getUser, saveCheckin } from "@/lib/store";
import { today } from "@/lib/dates";
import { getToday } from "@/lib/today";

const Body = z.object({
  modifiers: z.array(z.enum(MODIFIERS)).max(6).default([]),
  energy: z.number().int().min(1).max(5).nullable().optional(),
  soreness: z.number().int().min(1).max(5).nullable().optional(),
  painOrIllness: z.boolean().default(false),
  force: z.boolean().default(false),
});

/** Saves today's check-in / modifiers and recalculates the plan immediately. */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  rateLimit("plan:" + s.userId, 30, 60_000);
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "bad_request");
  const d = await db();
  const user = await getUser(d, s.userId);
  const date = today(user?.timezone);
  const b = parsed.data;
  // Contradictory choices: the last one wins.
  const mods = b.modifiers.filter((m, i, arr) => !(m === "only_run" && arr.includes("only_lift") && arr.indexOf("only_lift") > i) && !(m === "only_lift" && arr.includes("only_run") && arr.indexOf("only_run") > i));
  await saveCheckin(d, s.userId, date, { modifiers: mods, energy: b.energy ?? null, soreness: b.soreness ?? null, painOrIllness: b.painOrIllness });
  const view = await getToday(d, s.userId, { force: b.force });
  return NextResponse.json({ ok: true, engine: view.result.engine, engineNote: view.result.engineNote });
});
