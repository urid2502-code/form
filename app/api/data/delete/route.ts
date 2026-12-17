import { NextResponse } from "next/server";
import { audit } from "@/lib/db";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { deleteAllData, ensureUser } from "@/lib/store";

/** Permanently deletes all of the athlete's data. The client must send the confirmation phrase. */
export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const { confirm } = (await req.json()) as { confirm?: string };
  if (confirm !== "DELETE") throw new HttpError(400, "confirmation_required");
  const d = await db();
  await deleteAllData(d, s.userId);
  await ensureUser(d, s.userId, s.isDemo);
  await audit(d, s.userId, "data.delete_all");
  return NextResponse.json({ ok: true });
});
