import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { LocaleProvider, type Locale } from "@/src/lib/i18n";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("nmctv_locale")?.value;
  const requestHeaders = await headers();
  const locale: Locale =
    localeCookie === "cs" || localeCookie === "en"
      ? localeCookie
      : requestHeaders.get("accept-language")?.toLowerCase().startsWith("cs")
        ? "cs"
        : "en";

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
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("nmctv_locale")?.value;
  const requestHeaders = await headers();
  const locale: Locale =
    localeCookie === "cs" || localeCookie === "en"
      ? localeCookie
      : requestHeaders.get("accept-language")?.toLowerCase().startsWith("cs")
        ? "cs"
        : "en";

  return (
    <html lang={locale}>
      <body>
        <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
