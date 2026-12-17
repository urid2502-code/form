import { NextResponse, type NextRequest } from "next/server";
import { authDisabled, SESSION_COOKIE, verifySession } from "@/lib/auth-token";

// Machine endpoints authenticate with their own bearer tokens; everything else needs a session.
const PUBLIC = [/^\/login/, /^\/api\/auth\//, /^\/api\/ingest\//, /^\/api\/cron\//, /^\/_next\//, /^\/favicon/, /^\/icon/, /^\/manifest/];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname)) || authDisabled()) return NextResponse.next();
  const user = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (user) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
