"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { I18nProvider } from "@/components/I18n";
import TabBar from "@/components/TabBar";
import { api, cacheLocale, cachedLocale } from "@/lib/client";
import type { Locale } from "@/lib/i18n";

/** Client shell of the static app: resolves the athlete's language from the API and sets lang/dir. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [locale, setLocale] = useState<Locale>("he");

  useEffect(() => {
    const cached = cachedLocale();
    if (cached) setLocale(cached);
    if (/\/login\/?$/.test(path)) return;
    const load = async () => {
      try {
        const r = await api("/me");
        if (!r.ok) return;
        const me = (await r.json()) as { locale: Locale };
        cacheLocale(me.locale);
        setLocale(me.locale);
      } catch { /* offline: keep the cached language */ }
    };
    void load();
    window.addEventListener("form:refresh", load);
    return () => window.removeEventListener("form:refresh", load);
  }, [path]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "he" ? "rtl" : "ltr";
  }, [locale]);

  return (
    <I18nProvider locale={locale}>
      {children}
      <TabBar />
    </I18nProvider>
  );
}
