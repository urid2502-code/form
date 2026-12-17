import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/heebo";
import "./globals.css";
import { I18nProvider } from "@/components/I18n";
import TabBar from "@/components/TabBar";
import { db, session } from "@/lib/server";
import { getUser } from "@/lib/store";
import type { Locale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "FORM",
  description: "Your personal coaching team",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "FORM", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0c0e" },
  ],
};

export const dynamic = "force-dynamic";

async function resolveLocale(): Promise<Locale> {
  try {
    const s = await session();
    if (!s) return "he";
    const u = await getUser(await db(), s.userId);
    return u?.locale === "en" ? "en" : "he";
  } catch {
    return "he";
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await resolveLocale();
  return (
    <html lang={locale} dir={locale === "he" ? "rtl" : "ltr"}>
      <body>
        <I18nProvider locale={locale}>
          {children}
          <TabBar />
        </I18nProvider>
      </body>
    </html>
  );
}
