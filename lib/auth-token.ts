/**
 * Signed session token using Web Crypto (works in Node, Deno and the browser-facing API).
 * Single-user MVP: one password (APP_PASSWORD) unlocks the athlete account "me".
 * The web app keeps the token and sends it as "Authorization: Bearer <token>".
 * user_id is carried through every table, so real multi-user auth (e.g. Supabase Auth) can replace this later.
 */
export const REAL_USER = "me";

/**
 * Session signing key: SESSION_SECRET if set, otherwise derived from the database connection string
 * (which is itself a secret that only the server holds), so a deployment works with fewer variables.
 */
function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  const db = process.env.DATABASE_URL;
  if (db && db.length >= 32) return `form-session:${db}`;
  if (process.env.NODE_ENV === "production") throw new Error("Set SESSION_SECRET (32+ characters) or DATABASE_URL in production");
  return "dev-only-session-secret-not-for-production-use";
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signSession(userId: string, days = 30): Promise<string> {
  const exp = Date.now() + days * 86400000;
  const body = `${userId}.${exp}`;
  return `${body}.${await hmac(body)}`;
}

export async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  if (Number(exp) < Date.now()) return null;
  const expected = await hmac(`${userId}.${exp}`);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0 ? userId : null;
}

/** Local development without APP_PASSWORD needs no login. Production always does. */
export function authDisabled(): boolean {
  return !process.env.APP_PASSWORD && process.env.NODE_ENV !== "production";
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
