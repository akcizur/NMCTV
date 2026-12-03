import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { LocaleProvider, type Locale } from "@/src/lib/i18n";
import { ThemeProvider, type Theme } from "@/src/lib/theme";
import "./globals.css";

function resolveTheme(cookieValue: string | undefined): Theme {
  return cookieValue === "light" ? "light" : "dark";
}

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
      default: locale === "cs" ? "Czumio — Vaše média, všude" : "Czumio — Your media, everywhere",
      template: "%s — Czumio",
    },
    description: locale === "cs"
      ? "Propojená mediální platforma pro objevování obsahu, osobní knihovny a přehrávání."
      : "A connected media platform for discovery, personal libraries and playback.",
    applicationName: "Czumio",
  };
}

export async function generateViewport(): Promise<Viewport> {
  const cookieStore = await cookies();
  const theme = resolveTheme(cookieStore.get("nmctv_theme")?.value);
  return {
    themeColor: theme === "light" ? "#f4f5f7" : "#08090b",
    colorScheme: "light dark",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const locale = resolveLocale(cookieStore.get("nmctv_locale")?.value, requestHeaders.get("accept-language"));
  const theme = resolveTheme(cookieStore.get("nmctv_theme")?.value);
  return (
    <html lang={locale} data-theme={theme}>
      <body>
        <LocaleProvider initialLocale={locale}>
          <ThemeProvider initialTheme={theme}>{children}</ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
