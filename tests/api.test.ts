import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { handleRequest, routePath } from "@/lib/api/router";

const BASE = "https://ref.supabase.co/functions/v1/api";
const ORIGIN = "https://athlete.github.io";
const AUTH_URL = "https://ref.supabase.co";

/** A Supabase-style access token: only the claims matter here, Supabase Auth (mocked) validates it. */
function token(email: string, method: "oauth" | "password", nonce = Math.random()) {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "ES256" })}.${b64({ email, amr: [{ method, timestamp: 1 }], n: nonce })}.sig`;
}

/** Supabase Auth: /auth/v1/user answers with the email inside the token, or 401 for "expired". */
function mockSupabaseAuth() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (!url.startsWith(`${AUTH_URL}/auth/v1/user`)) throw new Error(`unexpected fetch ${url}`);
    const auth = new Headers(init?.headers).get("authorization") ?? "";
    const jwt = auth.replace(/^Bearer /, "");
    if (jwt === "expired") return new Response("{}", { status: 401 });
    const claims = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
    return new Response(JSON.stringify({ id: "u1", email: claims.email }), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function call(path: string, init: RequestInit & { token?: string; demo?: boolean; origin?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.token) headers.set("authorization", `Bearer ${init.token}`);
  if (init.demo) headers.set("x-form-mode", "demo");
  if (init.origin) headers.set("origin", init.origin);
  return handleRequest(new Request(`https://ref.supabase.co/api${path}`, { ...init, headers }), BASE);
}

beforeAll(() => {
  process.env.PGLITE_DIR = "memory";
  process.env.FORM_OWNER_EMAIL = "Athlete@Example.com";
  process.env.FORM_SUPABASE_URL = AUTH_URL;
  process.env.FORM_SUPABASE_KEY = "sb_publishable_test";
  process.env.CRON_SECRET = "cron-secret-value";
  process.env.ALLOWED_ORIGINS = ORIGIN;
});

afterEach(() => vi.unstubAllGlobals());

describe("API router (Edge Function)", () => {
  it("maps Supabase function paths to routes", () => {
    expect(routePath("/api/view/today")).toBe("/view/today");
    expect(routePath("/functions/v1/api/food/log/")).toBe("/food/log");
    expect(routePath("/api")).toBe("/");
  });

  it("lets in only the owner's Google account", async () => {
    const fetchMock = mockSupabaseAuth();
    expect((await call("/view/today")).status).toBe(401);
    expect((await call("/me", { token: "expired" })).status).toBe(401);
    expect((await call("/me", { token: token("someone@else.com", "oauth") })).status).toBe(401);
    // The owner's email with an email/password session is not enough: Google (OAuth) only.
    expect((await call("/me", { token: token("athlete@example.com", "password") })).status).toBe(401);
    const owner = token("athlete@example.com", "oauth");
    const r = await call("/view/today", { token: owner });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { isDemo: boolean; view: { result: { plan: { sessions: unknown[] } } } };
    expect(body.isDemo).toBe(false);
    expect(body.view.result.plan.sessions.length).toBeGreaterThan(0);
    expect(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1]?.headers).toMatchObject({ apikey: "sb_publishable_test" });
    // Repeated requests with the same token reuse the answer instead of asking Supabase Auth again.
    const calls = fetchMock.mock.calls.length;
    expect((await call("/me", { token: owner })).status).toBe(200);
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it("serves the separate demo account only when the demo header is sent", async () => {
    mockSupabaseAuth();
    const t = token("athlete@example.com", "oauth");
    const demo = (await (await call("/view/profile", { token: t, demo: true })).json()) as { isDemo: boolean; profile: { name: string } };
    const real = (await (await call("/view/profile", { token: t })).json()) as { isDemo: boolean; profile: { name: string } };
    expect(demo.isDemo).toBe(true);
    expect(real.isDemo).toBe(false);
    expect(real.profile.name).not.toBe(demo.profile.name);
  });

  it("answers CORS only for allowed origins", async () => {
    mockSupabaseAuth();
    const pre = await call("/me", { method: "OPTIONS", origin: ORIGIN });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(pre.headers.get("access-control-allow-headers")).toContain("x-form-mode");
    expect((await call("/me", { method: "OPTIONS", origin: "https://evil.example" })).status).toBe(403);
    const t = token("athlete@example.com", "oauth");
    expect((await call("/me", { token: t, origin: ORIGIN })).headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect((await call("/me", { token: t, origin: "https://evil.example" })).headers.get("access-control-allow-origin")).toBeNull();
  });

  it("keeps check-in answers when 'Adjust today' changes modifiers, and vice versa", async () => {
    mockSupabaseAuth();
    const t = token("athlete@example.com", "oauth");
    const post = (body: unknown) => call("/plan", { method: "POST", token: t, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
    expect((await post({ energy: 2, stress: 4, timeMin: 40 })).status).toBe(200);
    expect((await post({ modifiers: ["tired"] })).status).toBe(200);
    const { checkin } = (await (await call("/checkin", { token: t })).json()) as { checkin: { energy: number; stress: number; timeMin: number; modifiers: string[] } };
    expect(checkin).toMatchObject({ energy: 2, stress: 4, timeMin: 40, modifiers: ["tired"] });
    await post({ modifiers: [], energy: null, stress: null, timeMin: null });
  });

  it("says when coach chat is not configured, instead of answering", async () => {
    mockSupabaseAuth();
    const t = token("athlete@example.com", "oauth");
    const r = await call("/coaches/chat", { method: "POST", token: t, body: JSON.stringify({ coach: "pace", text: "Should I run today?" }), headers: { "content-type": "application/json" } });
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ ok: false, reason: "not_configured" });
    expect((await call("/coaches/chat", { method: "POST", token: t, body: JSON.stringify({ coach: "nobody", text: "hi" }), headers: { "content-type": "application/json" } })).status).toBe(400);
    const hist = (await (await call("/coaches/chat?coach=pace", { token: t })).json()) as { messages: unknown[]; chatAvailable: boolean };
    expect(hist).toMatchObject({ messages: [], chatAvailable: false });
  });

  it("runs the daily job only with CRON_SECRET, and gives the Apple Health URL on this API", async () => {
    mockSupabaseAuth();
    expect((await call("/cron/daily", { token: token("athlete@example.com", "oauth") })).status).toBe(401);
    expect((await call("/cron/daily", { token: "cron-secret-value" })).status).toBe(200);
    const devices = (await (await call("/view/devices", { token: token("athlete@example.com", "oauth") })).json()) as { ingestUrl: string };
    expect(devices.ingestUrl).toBe(`${BASE}/ingest/apple-health`);
  });

  it("connects Apple Health with a one-time token that can be rotated and revoked", async () => {
    mockSupabaseAuth();
    const t = token("athlete@example.com", "oauth");
    const ingest = (tok: string) => call("/ingest/apple-health", { method: "POST", token: tok, body: JSON.stringify({ samples: [{ type: "resting_heart_rate", value: 51, date: "2026-12-01" }] }), headers: { "content-type": "application/json" } });
    expect((await ingest("fah_not-a-real-token-0000000000000000")).status).toBe(401);
    const first = (await (await call("/connect/apple-health", { method: "POST", token: t })).json()) as { token: string; url: string };
    expect(first.url).toBe(`${BASE}/ingest/apple-health`);
    expect((await ingest(first.token)).status).toBe(200);
    const second = (await (await call("/connect/apple-health", { method: "POST", token: t })).json()) as { token: string };
    expect((await ingest(first.token)).status).toBe(401);
    expect((await ingest(second.token)).status).toBe(200);
    expect((await call("/connect/apple-health", { method: "POST", token: t, demo: true })).status).toBe(400);
    await call("/connect/apple-health", { method: "DELETE", token: t });
    expect((await ingest(second.token)).status).toBe(401);
  });

  it("checks a Garmin key with Garmin before saving it, and never returns it", async () => {
    const auth = mockSupabaseAuth();
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const jwt = `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith(AUTH_URL)) return auth(input, init);
      if (url.includes("/personal-api-key/token")) {
        const key = new Headers(init?.headers).get("authorization");
        return key === "ApiKey good-garmin-key-1234567890" ? new Response(jwt) : new Response("no", { status: 401 });
      }
      return new Response(null, { status: 204 });
    }));
    const t = token("athlete@example.com", "oauth");
    const connect = (apiKey: string) => call("/connect/garmin", { method: "POST", token: t, body: JSON.stringify({ apiKey }), headers: { "content-type": "application/json" } });
    const bad = await connect("wrong-garmin-key-1234567890");
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: "garmin_key_rejected" });
    expect(((await (await call("/view/devices", { token: t })).json()) as { garminKey: boolean }).garminKey).toBe(false);
    expect((await connect("good-garmin-key-1234567890")).status).toBe(200);
    const devices = await (await call("/view/devices", { token: t })).text();
    expect(JSON.parse(devices).garminKey).toBe(true);
    expect(devices).not.toContain("good-garmin-key");
    expect((await call("/connect/garmin", { method: "DELETE", token: t })).status).toBe(200);
    expect(((await (await call("/view/devices", { token: t })).json()) as { garminKey: boolean }).garminKey).toBe(false);
  });
});
