import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb, type Db } from "@/lib/db";
import { authDisabled, MODE_COOKIE, REAL_USER, SESSION_COOKIE, verifySession } from "@/lib/auth-token";
import { ensureUser } from "@/lib/store";
import { DEMO_USER, seedDemo } from "@/lib/demo";
import { seedReferenceFoods } from "@/lib/food/service";

const g = globalThis as unknown as { __formInit?: Promise<void> };

export async function db(): Promise<Db> {
  const d = await getDb();
  if (!g.__formInit) {
    g.__formInit = (async () => {
      await ensureUser(d, REAL_USER);
      await seedReferenceFoods(d);
    })();
  }
  await g.__formInit;
  return d;
}

export interface Session {
  userId: string;
  isDemo: boolean;
}

/** The current athlete: the real account, or the separate demo account when demo mode is on. */
export async function session(): Promise<Session | null> {
  const jar = await cookies();
  const ok = authDisabled() || (await verifySession(jar.get(SESSION_COOKIE)?.value)) === REAL_USER;
  if (!ok) return null;
  const isDemo = jar.get(MODE_COOKIE)?.value === "demo";
  if (isDemo) await seedDemo(await db());
  return { userId: isDemo ? DEMO_USER : REAL_USER, isDemo };
}

export async function requireSession(): Promise<Session> {
  const s = await session();
  if (!s) throw new HttpError(401, "unauthorized");
  return s;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Wraps a route handler: consistent JSON errors, no stack traces or health data in responses or logs. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error("[form] request failed:", e instanceof Error ? e.name + ": " + e.message.slice(0, 200) : "unknown");
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  };
}

/** Tiny in-memory rate limit per key (per server instance). */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return; }
  if (++b.n > max) throw new HttpError(429, "rate_limited");
}
