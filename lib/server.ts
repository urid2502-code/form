import "server-only";
import { getDb, type Db } from "@/lib/db";
import { authDisabled, REAL_USER, verifySession } from "@/lib/auth-token";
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
    })().catch((e) => {
      g.__formInit = undefined;
      throw e;
    });
  }
  await g.__formInit;
  return d;
}

export interface Session {
  userId: string;
  isDemo: boolean;
}

/** Header the web app sends while demo mode is on. Demo is a separate account, never the real one. */
export const MODE_HEADER = "x-form-mode";

export function bearer(req: Request): string | undefined {
  const auth = req.headers.get("authorization") ?? "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : undefined;
}

/** The current athlete: the real account, or the separate demo account when demo mode is on. */
export async function session(req: Request): Promise<Session | null> {
  const ok = authDisabled() || (await verifySession(bearer(req))) === REAL_USER;
  if (!ok) return null;
  const isDemo = req.headers.get(MODE_HEADER) === "demo";
  if (isDemo) await seedDemo(await db());
  return { userId: isDemo ? DEMO_USER : REAL_USER, isDemo };
}

export async function requireSession(req: Request): Promise<Session> {
  const s = await session(req);
  if (!s) throw new HttpError(401, "unauthorized");
  return s;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(data: unknown, init: number | ResponseInit = 200): Response {
  const opts: ResponseInit = typeof init === "number" ? { status: init } : init;
  const headers = new Headers(opts.headers);
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(data), { ...opts, headers });
}

/** Consistent JSON errors, no stack traces or health data in responses or logs. */
export async function guarded(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error("[form] request failed:", e instanceof Error ? e.name + ": " + e.message.slice(0, 200) : "unknown");
    return json({ error: "server_error" }, 500);
  }
}

/** Tiny in-memory rate limit per key (per server instance). */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return; }
  if (++b.n > max) throw new HttpError(429, "rate_limited");
}
