import "server-only";
import { Buffer } from "node:buffer";
import type { Db } from "@/lib/db";
import { kvGet, kvSet } from "@/lib/store";
import { REAL_USER, timingSafeEqualStr } from "@/lib/auth-token";

/**
 * Connections the athlete sets up from the Integrations screen, so nothing needs a server redeploy:
 *  - Garmin: the Personal API key, stored encrypted (AES-256-GCM). The key never goes back to the browser.
 *  - Apple Health: an ingest token for the iPhone automation. Only its SHA-256 hash is stored; it is shown once.
 * The env vars GARMIN_PERSONAL_API_KEY and INGEST_TOKEN still work and take precedence.
 */

const GARMIN_KEY = "garmin_api_key";
const INGEST_KEY = "ingest_token";

function secretMaterial(): string {
  const s = process.env.FORM_ENCRYPTION_KEY ?? process.env.CRON_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV !== "production") return "form-local-development-only";
  throw new Error("FORM_ENCRYPTION_KEY (or CRON_SECRET) must be set to store connection secrets");
}

async function aesKey(): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("form:connections:" + secretMaterial()));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encrypt(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), new TextEncoder().encode(plain)));
  return `v1.${Buffer.from(iv).toString("base64url")}.${Buffer.from(ct).toString("base64url")}`;
}

export async function decrypt(box: string): Promise<string | null> {
  const [v, iv, ct] = box.split(".");
  if (v !== "v1" || !iv || !ct) return null;
  try {
    const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: Buffer.from(iv, "base64url") }, await aesKey(), Buffer.from(ct, "base64url"));
    return new TextDecoder().decode(out);
  } catch {
    return null; // encryption key rotated: the athlete reconnects
  }
}

async function sha256(s: string): Promise<string> {
  return Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");
}

// ---------- Garmin ----------

export async function garminApiKey(db: Db, userId: string): Promise<string | null> {
  const env = process.env.GARMIN_PERSONAL_API_KEY?.trim();
  if (env && userId === REAL_USER) return env;
  const stored = await kvGet<{ box: string }>(db, userId, GARMIN_KEY);
  return stored ? decrypt(stored.box) : null;
}

export async function saveGarminApiKey(db: Db, userId: string, apiKey: string) {
  await kvSet(db, userId, GARMIN_KEY, { box: await encrypt(apiKey), savedAt: new Date().toISOString() });
  await db.query("delete from kv where user_id = $1 and key = 'garmin_token'", [userId]);
}

export async function removeGarminApiKey(db: Db, userId: string) {
  await db.query("delete from kv where user_id = $1 and key in ($2, 'garmin_token')", [userId, GARMIN_KEY]);
}

// ---------- Apple Health ----------

export async function createIngestToken(db: Db, userId: string): Promise<string> {
  const token = "fah_" + Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  await kvSet(db, userId, INGEST_KEY, { hash: await sha256(token), createdAt: new Date().toISOString() });
  return token;
}

export async function revokeIngestToken(db: Db, userId: string) {
  await db.query("delete from kv where user_id = $1 and key = $2", [userId, INGEST_KEY]);
}

export async function ingestTokenInfo(db: Db, userId: string): Promise<{ env: boolean; createdAt: string | null }> {
  const stored = await kvGet<{ createdAt: string }>(db, userId, INGEST_KEY);
  return { env: Boolean(process.env.INGEST_TOKEN) && userId === REAL_USER, createdAt: stored?.createdAt ?? null };
}

/** The account an Apple Health upload belongs to, or null. Only the real athlete can receive uploads. */
export async function userForIngestToken(db: Db, given: string): Promise<string | null> {
  if (!given) return null;
  const env = process.env.INGEST_TOKEN;
  if (env && env.length >= 24 && timingSafeEqualStr(given, env)) return REAL_USER;
  const stored = await kvGet<{ hash: string }>(db, REAL_USER, INGEST_KEY);
  if (stored && timingSafeEqualStr(await sha256(given), stored.hash)) return REAL_USER;
  return null;
}
