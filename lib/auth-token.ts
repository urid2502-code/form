/**
 * Sign-in: Google through Supabase Auth (the same project as the database).
 * The web app sends the Supabase access token as "Authorization: Bearer <token>". The API asks Supabase Auth who it
 * belongs to, and lets in only FORM_OWNER_EMAIL, signed in with Google (OAuth), never with an email password.
 * Single-user MVP: that person is the athlete account "me". user_id is carried through every table, so more athletes
 * can be added later by mapping more Supabase users.
 */
export const REAL_USER = "me";

/** Local development without FORM_OWNER_EMAIL needs no login. Production always does. */
export function authDisabled(): boolean {
  return !process.env.FORM_OWNER_EMAIL && process.env.NODE_ENV !== "production";
}

function authConfig() {
  const url = (process.env.FORM_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.FORM_SUPABASE_KEY ?? process.env.SUPABASE_ANON_KEY ?? "";
  return url && key ? { url, key } : null;
}

/** Claims of an already-validated JWT (Supabase Auth validated it); used only to read how the session signed in. */
function claims(token: string): { amr?: { method?: string }[] } {
  try {
    const part = token.split(".")[1] ?? "";
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
  } catch {
    return {};
  }
}

const cache = new Map<string, { userId: string | null; until: number }>();

/** The FORM account for a Supabase access token, or null. Answers are cached for a minute per token. */
export async function userForToken(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const now = Date.now();
  const hit = cache.get(token);
  if (hit && hit.until > now) return hit.userId;
  const owner = process.env.FORM_OWNER_EMAIL?.trim().toLowerCase();
  const cfg = authConfig();
  if (!owner || !cfg) return null;
  const res = await fetch(`${cfg.url}/auth/v1/user`, { headers: { apikey: cfg.key, authorization: `Bearer ${token}` } });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) cache.set(token, { userId: null, until: now + 60_000 });
    return null;
  }
  const user = (await res.json()) as { email?: string };
  const viaOAuth = (claims(token).amr ?? []).some((m) => m.method === "oauth");
  const userId = viaOAuth && user.email?.toLowerCase() === owner ? REAL_USER : null;
  if (cache.size > 200) cache.clear();
  cache.set(token, { userId, until: now + 60_000 });
  return userId;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
