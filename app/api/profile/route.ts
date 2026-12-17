import { NextResponse } from "next/server";
import { audit } from "@/lib/db";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { ProfileSchema } from "@/lib/types";
import { getProfile, saveProfile } from "@/lib/store";

export const GET = handler(async () => {
  const s = await requireSession();
  return NextResponse.json(await getProfile(await db(), s.userId));
});

export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const parsed = ProfileSchema.safeParse(await req.json());
  if (!parsed.success) throw new HttpError(400, "invalid_profile: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  const d = await db();
  await saveProfile(d, s.userId, parsed.data);
  await audit(d, s.userId, "profile.update");
  return NextResponse.json({ ok: true });
});
