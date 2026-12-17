// Bundles the FORM API (lib/api, via scripts/build-api.mjs) and deploys it as the Supabase Edge Function "api".
//
//   $env:SUPABASE_ACCESS_TOKEN = 'sbp_…'; npm run deploy:function
//
// Reads the server settings from .env.local and stores them as function secrets. verify_jwt is off: the function
// validates Google sign-in sessions (Supabase Auth) and machine tokens itself. Nothing is stored on GitHub.
import { existsSync, readFileSync } from "node:fs";

const env = Object.fromEntries(
  (existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const pat = process.env.SUPABASE_ACCESS_TOKEN;
if (!pat) throw new Error("Set SUPABASE_ACCESS_TOKEN (personal access token, sbp_…)");
for (const k of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "DATABASE_URL", "FORM_OWNER_EMAIL"]) {
  if (!env[k]) throw new Error(`.env.local needs ${k} (see .env.example)`);
}
const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
const ref = new URL(supabaseUrl).hostname.split(".")[0];
const site = env.SITE_URL || "https://urid2502-code.github.io/form/";
const api = `https://api.supabase.com/v1/projects/${ref}`;
const headers = { Authorization: `Bearer ${pat}` };

await import("./build-api.mjs");
const code = readFileSync("supabase/functions/api/index.js", "utf8");

const OPTIONAL = ["DATABASE_SCHEMA", "INGEST_TOKEN", "CRON_SECRET", "FORM_ENCRYPTION_KEY", "GARMIN_PERSONAL_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY",
  "USDA_FDC_API_KEY", "AI_PROVIDER", "FORM_VISION_PROVIDER", "FORM_MODEL_SPECIALIST", "FORM_MODEL_HEAD", "FORM_MODEL_VISION", "FORM_AI_TIMEOUT_MS", "FORM_AI_DAILY_PLAN_CAP"];
const secrets = [
  { name: "DATABASE_URL", value: env.DATABASE_URL },
  { name: "FORM_OWNER_EMAIL", value: env.FORM_OWNER_EMAIL },
  { name: "FORM_SUPABASE_URL", value: supabaseUrl },
  { name: "FORM_SUPABASE_KEY", value: env.SUPABASE_PUBLISHABLE_KEY },
  { name: "ALLOWED_ORIGINS", value: new URL(site).origin },
  { name: "PUBLIC_API_URL", value: `${supabaseUrl}/functions/v1/api` },
  ...OPTIONAL.filter((k) => env[k]).map((k) => ({ name: k, value: env[k] })),
];
const set = await fetch(`${api}/secrets`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(secrets) });
if (!set.ok) throw new Error(`secrets: ${set.status} ${await set.text()}`);
// Settings of the old password login, no longer used.
await fetch(`${api}/secrets`, { method: "DELETE", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(["APP_PASSWORD", "SESSION_SECRET"]) });
console.log(`[deploy] ${secrets.length} secrets set`);

const form = new FormData();
form.append("metadata", JSON.stringify({ entrypoint_path: "index.js", name: "api", verify_jwt: false }));
form.append("file", new Blob([code], { type: "application/javascript" }), "index.js");
const res = await fetch(`${api}/functions/deploy?slug=api`, { method: "POST", headers, body: form });
const text = await res.text();
if (!res.ok) throw new Error(`deploy: ${res.status} ${text}`);
const info = JSON.parse(text);
console.log(`[deploy] ${info.slug} v${info.version} ${info.status} → ${supabaseUrl}/functions/v1/api`);

const check = await fetch(`${supabaseUrl}/functions/v1/api/me`);
console.log(`[deploy] GET /me without sign-in → ${check.status} (expected 401)`);
