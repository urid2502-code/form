import { NextResponse } from "next/server";
import { REAL_USER, timingSafeEqualStr } from "@/lib/auth-token";
import { db, handler, HttpError, rateLimit } from "@/lib/server";
import { ingestAppleHealth } from "@/lib/sync";

export const maxDuration = 60;

/**
 * Receives Apple Health data from the athlete's iPhone (Health Auto Export app or an iOS Shortcut).
 * Auth: "Authorization: Bearer <INGEST_TOKEN>". Writes only to the real account, never to demo.
 */
export const POST = handler(async (req: Request) => {
  const token = process.env.INGEST_TOKEN;
  if (!token || token.length < 24) throw new HttpError(503, "INGEST_TOKEN is not set");
  const auth = req.headers.get("authorization") ?? "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7).trim() : req.headers.get("x-form-token") ?? "";
  if (!timingSafeEqualStr(given, token)) throw new HttpError(401, "unauthorized");
  rateLimit("ingest", 60, 60 * 60_000);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 15 * 1024 * 1024) throw new HttpError(413, "payload_too_large");
  const body = await req.json().catch(() => null);
  if (!body) throw new HttpError(400, "invalid_json");
  const out = await ingestAppleHealth(await db(), REAL_USER, body);
  return NextResponse.json(out, { status: out.status === "error" ? 422 : 200 });
});
