import { NextResponse } from "next/server";
import { REAL_USER, timingSafeEqualStr } from "@/lib/auth-token";
import { db, handler, HttpError } from "@/lib/server";
import { syncGarmin } from "@/lib/sync";
import { getToday } from "@/lib/today";

export const maxDuration = 300;

/**
 * Morning job (Vercel Cron, see vercel.json): pull Garmin, then build the day's plan so it is ready on open.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>".
 */
export const GET = handler(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new HttpError(503, "CRON_SECRET is not set");
  if (!timingSafeEqualStr(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) throw new HttpError(401, "unauthorized");
  const d = await db();
  const garmin = await syncGarmin(d, REAL_USER);
  const view = await getToday(d, REAL_USER);
  return NextResponse.json({ garmin: { status: garmin.status, records: garmin.records }, plan: { engine: view.result.engine, note: view.result.engineNote } });
});
