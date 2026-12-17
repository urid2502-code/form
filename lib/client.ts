"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/lib/i18n";

/**
 * Browser side of the FORM API. The web app is static (GitHub Pages); all data comes from the API
 * (Supabase Edge Function in production, `npm run api` locally). Sign-in is Google through Supabase Auth;
 * its access token is sent as a bearer token. Without NEXT_PUBLIC_SUPABASE_URL (local dev) there is no sign-in.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787").replace(/\/+$/, "");
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

const MODE_KEY = "form_mode";
const LOCALE_KEY = "form_locale";
const REFRESH_EVENT = "form:refresh";

const store = () => (typeof window === "undefined" ? null : window.localStorage);

let client: SupabaseClient | null = null;
/** Supabase Auth client, or null when sign-in is not configured (local development). */
export function auth(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_KEY || typeof window === "undefined") return null;
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}

export async function getToken(): Promise<string | null> {
  const a = auth();
  if (!a) return null;
  const { data } = await a.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function signInWithGoogle() {
  await auth()?.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}${BASE_PATH}/` } });
}

export async function signOut() {
  await auth()?.auth.signOut().catch(() => undefined);
}

/** Demo mode shows the separate synthetic "demo" account. It never touches the real one. */
export const isDemoMode = () => store()?.getItem(MODE_KEY) === "demo";
export function setDemoMode(on: boolean) {
  if (on) store()?.setItem(MODE_KEY, "demo");
  else store()?.removeItem(MODE_KEY);
}

export const cachedLocale = (): Locale | null => {
  const l = store()?.getItem(LOCALE_KEY);
  return l === "he" || l === "en" ? l : null;
};
export const cacheLocale = (l: Locale) => store()?.setItem(LOCALE_KEY, l);

/** App path including the GitHub Pages base path, for window.location and plain links. */
export const appPath = (p: string) => `${BASE_PATH}${p}`;

export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = await getToken();
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (isDemoMode()) headers.set("x-form-mode", "demo");
  const res = await fetch(API_URL + path, { ...init, headers });
  if (res.status === 401 && typeof window !== "undefined" && !/\/login\/?$/.test(window.location.pathname)) {
    // Signed in to Google but not the athlete this FORM belongs to: sign out and say so.
    if (token) await signOut();
    window.location.assign(appPath(token ? "/login/?denied=1" : "/login/"));
  }
  return res;
}

export const postJson = (path: string, body?: unknown) =>
  api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });

/** Tells every mounted view to reload its data (replaces router.refresh() of the server-rendered app). */
export function refresh() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await api(path);
      if (!r.ok) { setError(String(r.status)); return; }
      setData((await r.json()) as T);
      setError(null);
    } catch {
      setError("network");
    }
  }, [path]);
  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener(REFRESH_EVENT, on);
    return () => window.removeEventListener(REFRESH_EVENT, on);
  }, [load]);
  return { data, error, reload: load };
}

/** Saves a response as a file (used for the data export, which needs the auth header). */
export async function download(path: string) {
  const r = await api(path);
  if (!r.ok) return false;
  const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "form-export.json";
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
