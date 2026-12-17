"use client";
import { createContext, useContext, useMemo } from "react";
import { translator, type Locale } from "@/lib/i18n";

const Ctx = createContext<{ locale: Locale; t: ReturnType<typeof translator> }>({ locale: "he", t: translator("he") });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  return useContext(Ctx);
}
