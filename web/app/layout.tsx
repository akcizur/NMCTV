import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { LocaleProvider, type Locale } from "@/src/lib/i18n";
import "./globals.css";

function resolveLocale(cookieValue: string | undefined, acceptLanguage: string | null): Locale {
  if (cookieValue === "cs" || cookieValue === "en") return cookieValue;
  const preferred = acceptLanguage
    ?.split(",")
    .map((item) => item.split(";")[0].trim().toLowerCase())
    .find((item) => item.startsWith("cs") || item.startsWith("en"));
  return preferred?.startsWith("cs") ? "cs" : "en";
}

export async function generateMetadata(): Promise<Metadata> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const locale = resolveLocale(cookieStore.get("nmctv_locale")?.value, requestHeaders.get("accept-language"));
  return {
    title: {
      default: locale === "cs" ? "NMCTV — Vaše média, všude" : "NMCTV — Your media, everywhere",
      template: "%s — NMCTV",
    },
    description: locale === "cs"
      ? "Propojená mediální platforma pro objevování obsahu, osobní knihovny a přehrávání."
      : "A connected media platform for discovery, personal libraries and playback.",
    applicationName: "NMCTV",
  };
}

export const viewport: Viewport = {
  themeColor: "#08090b",
  colorScheme: "dark",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const locale = resolveLocale(cookieStore.get("nmctv_locale")?.value, requestHeaders.get("accept-language"));
  return (
    <html lang={locale}>
      <body><LocaleProvider initialLocale={locale}>{children}</LocaleProvider></body>
    </html>
  );
}
