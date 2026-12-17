import { NextResponse } from "next/server";
import { db, handler, HttpError, rateLimit, requireSession } from "@/lib/server";
import { syncGarmin } from "@/lib/sync";

export const maxDuration = 60;

export const POST = handler(async () => {
  const s = await requireSession();
  if (s.isDemo) throw new HttpError(400, "demo_mode");
  rateLimit("garmin:" + s.userId, 6, 10 * 60_000);
  const out = await syncGarmin(await db(), s.userId);
  return NextResponse.json(out, { status: out.status === "error" ? 502 : 200 });
});
