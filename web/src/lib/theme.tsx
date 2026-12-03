"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type ReactNode,
} from "react";
import { useI18n } from "./i18n";

export type Theme = "light" | "dark";

function applyThemeToDocument(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const themeColor = theme === "light" ? "#f4f5f7" : "#08090b";
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", themeColor);
}

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: Theme;
  children: ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  const setTheme = useCallback((nextTheme: Theme) => {
    setThemeState(nextTheme);
    if (typeof document !== "undefined") {
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = "nmctv_theme=" + nextTheme + "; Path=/; Max-Age=31536000; SameSite=Lax" + secure;
      applyThemeToDocument(nextTheme);
    }
  }, []);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider.");
  return context;
}

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();
  return (
    <div className="theme-switch" role="group" aria-label={t("appearance.label")}>
      <button
        className={theme === "light" ? "theme-button theme-button-active" : "theme-button"}
        type="button"
        aria-label={t("appearance.light")}
        aria-pressed={theme === "light"}
        title={t("appearance.light")}
        onClick={() => setTheme("light")}
      >
        <span aria-hidden="true">☼</span><span>{t("appearance.light")}</span>
      </button>
      <button
        className={theme === "dark" ? "theme-button theme-button-active" : "theme-button"}
        type="button"
        aria-label={t("appearance.dark")}
        aria-pressed={theme === "dark"}
        title={t("appearance.dark")}
        onClick={() => setTheme("dark")}
      >
        <span aria-hidden="true">◐</span><span>{t("appearance.dark")}</span>
      </button>
    </div>
  );
}
