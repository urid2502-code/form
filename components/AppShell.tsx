"use client";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { I18nProvider } from "@/components/I18n";
import TabBar from "@/components/TabBar";
import { api, cacheLocale, cachedLocale } from "@/lib/client";
import { flushWorkouts } from "@/lib/workout-queue";
import type { Locale } from "@/lib/i18n";

export interface Me { isDemo: boolean; locale: Locale; name: string | null; alerts: number }
const MeCtx = createContext<Me | null>(null);
export const useMe = () => useContext(MeCtx);

/** Client shell of the static app: resolves the athlete (language, name, alerts) from the API and sets lang/dir. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [locale, setLocale] = useState<Locale>("he");
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    const cached = cachedLocale();
    if (cached) setLocale(cached);
    if (/\/login\/?$/.test(path)) return;
    const load = async () => {
      try {
        const r = await api("/me");
        if (!r.ok) return;
        const m = (await r.json()) as Me;
        cacheLocale(m.locale);
        setLocale(m.locale);
        setMe(m);
      } catch { /* offline: keep the cached language */ }
    };
    void load();
    window.addEventListener("form:refresh", load);
    return () => window.removeEventListener("form:refresh", load);
  }, [path]);

  // Workouts finished offline are sent as soon as the app is open and online.
  useEffect(() => {
    const send = () => { void flushWorkouts().then((n) => { if (n) window.dispatchEvent(new Event("form:refresh")); }); };
    if (navigator.onLine) send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "he" ? "rtl" : "ltr";
  }, [locale]);

  return (
    <I18nProvider locale={locale}>
      <MeCtx.Provider value={me}>
        {children}
        <TabBar />
      </MeCtx.Provider>
    </I18nProvider>
  );
}
