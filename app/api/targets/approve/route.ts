import { NextResponse } from "next/server";
import { audit } from "@/lib/db";
import { db, handler, requireSession } from "@/lib/server";
import { approveTargets } from "@/lib/today";

export const POST = handler(async () => {
  const s = await requireSession();
  const d = await db();
  const ok = await approveTargets(d, s.userId);
  if (ok) await audit(d, s.userId, "targets.approve");
  return NextResponse.json({ ok });
});
