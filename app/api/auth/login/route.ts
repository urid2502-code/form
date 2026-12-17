import { NextResponse } from "next/server";
import { REAL_USER, SESSION_COOKIE, signSession, timingSafeEqualStr } from "@/lib/auth-token";
import { handler, HttpError, rateLimit } from "@/lib/server";

export const POST = handler(async (req: Request) => {
  rateLimit("login:" + (req.headers.get("x-forwarded-for") ?? "local"), 10, 15 * 60_000);
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const expected = process.env.APP_PASSWORD;
  if (!expected) throw new HttpError(503, "APP_PASSWORD is not set");
  if (typeof password !== "string" || !timingSafeEqualStr(password, expected)) throw new HttpError(401, "wrong_password");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession(REAL_USER), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return res;
});
