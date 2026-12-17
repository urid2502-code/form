import { NextResponse } from "next/server";
import { db, handler, HttpError, requireSession } from "@/lib/server";
import { setLocale } from "@/lib/store";

export const POST = handler(async (req: Request) => {
  const s = await requireSession();
  const { locale } = (await req.json()) as { locale?: string };
  if (locale !== "he" && locale !== "en") throw new HttpError(400, "bad_locale");
  await setLocale(await db(), s.userId, locale);
  return NextResponse.json({ ok: true });
});
