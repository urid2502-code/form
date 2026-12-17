import { beforeAll, describe, expect, it } from "vitest";
import { handleRequest, routePath } from "@/lib/api/router";

const BASE = "https://ref.supabase.co/functions/v1/api";
const ORIGIN = "https://athlete.github.io";

function call(path: string, init: RequestInit & { token?: string; demo?: boolean; origin?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.token) headers.set("authorization", `Bearer ${init.token}`);
  if (init.demo) headers.set("x-form-mode", "demo");
  if (init.origin) headers.set("origin", init.origin);
  if (typeof init.body === "string") headers.set("content-type", "application/json");
  return handleRequest(new Request(`https://ref.supabase.co/api${path}`, { ...init, headers }), BASE);
}

async function login() {
  const r = await call("/auth/login", { method: "POST", body: JSON.stringify({ password: "correct horse battery" }) });
  return ((await r.json()) as { token: string }).token;
}

beforeAll(() => {
  process.env.PGLITE_DIR = "memory";
  process.env.APP_PASSWORD = "correct horse battery";
  process.env.SESSION_SECRET = "s".repeat(40);
  process.env.CRON_SECRET = "cron-secret-value";
  process.env.ALLOWED_ORIGINS = ORIGIN;
});

describe("API router (Edge Function)", () => {
  it("maps Supabase function paths to routes", () => {
    expect(routePath("/api/view/today")).toBe("/view/today");
    expect(routePath("/functions/v1/api/food/log/")).toBe("/food/log");
    expect(routePath("/api")).toBe("/");
  });

  it("requires the bearer token from the password login", async () => {
    expect((await call("/view/today")).status).toBe(401);
    expect((await call("/auth/login", { method: "POST", body: JSON.stringify({ password: "nope" }) })).status).toBe(401);
    const token = await login();
    expect((await call("/view/today", { token: token + "x" })).status).toBe(401);
    const r = await call("/view/today", { token });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { isDemo: boolean; view: { result: { plan: { sessions: unknown[] } } } };
    expect(body.isDemo).toBe(false);
    expect(body.view.result.plan.sessions.length).toBeGreaterThan(0);
  });

  it("serves the separate demo account only when the demo header is sent", async () => {
    const token = await login();
    const demo = (await (await call("/view/profile", { token, demo: true })).json()) as { isDemo: boolean; profile: { name: string } };
    const real = (await (await call("/view/profile", { token })).json()) as { isDemo: boolean; profile: { name: string } };
    expect(demo.isDemo).toBe(true);
    expect(real.isDemo).toBe(false);
    expect(real.profile.name).not.toBe(demo.profile.name);
  });

  it("answers CORS only for allowed origins", async () => {
    const pre = await call("/me", { method: "OPTIONS", origin: ORIGIN });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(pre.headers.get("access-control-allow-headers")).toContain("x-form-mode");
    expect((await call("/me", { method: "OPTIONS", origin: "https://evil.example" })).status).toBe(403);
    const token = await login();
    expect((await call("/me", { token, origin: ORIGIN })).headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect((await call("/me", { token, origin: "https://evil.example" })).headers.get("access-control-allow-origin")).toBeNull();
  });

  it("runs the daily job only with CRON_SECRET, and gives the Apple Health URL on this API", async () => {
    expect((await call("/cron/daily", { token: await login() })).status).toBe(401);
    expect((await call("/cron/daily", { token: "cron-secret-value" })).status).toBe(200);
    const devices = (await (await call("/view/devices", { token: await login() })).json()) as { ingestUrl: string };
    expect(devices.ingestUrl).toBe(`${BASE}/ingest/apple-health`);
  });
});
