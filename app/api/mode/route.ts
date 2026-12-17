import { NextResponse } from "next/server";
import { MODE_COOKIE } from "@/lib/auth-token";
import { handler, requireSession } from "@/lib/server";

/** Switch between the real account and the clearly labelled demo account. */
export const POST = handler(async (req: Request) => {
  await requireSession();
  const { mode } = (await req.json()) as { mode?: string };
  const res = NextResponse.json({ ok: true });
  if (mode === "demo") res.cookies.set(MODE_COOKIE, "demo", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  else res.cookies.delete(MODE_COOKIE);
  return res;
});
