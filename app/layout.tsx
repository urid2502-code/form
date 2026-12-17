import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/heebo";
import "./globals.css";
import AppShell from "@/components/AppShell";

const icon = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icon.svg`;

export const metadata: Metadata = {
  title: "FORM",
  description: "Your personal coaching team",
  icons: { icon, apple: icon },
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
