"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { LanguageSwitcher, localizeMessage, useI18n } from "@/src/lib/i18n";
import { ThemeSwitcher } from "@/src/lib/theme";

type Mode = "login" | "register";

export default function AuthForm() {
  const [mode, setMode] = useState<Mode>("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { locale, t } = useI18n();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/" + mode, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName, email, password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(localizeMessage(result.error, locale));
        return;
      }
      router.replace("/workspace");
      router.refresh();
    } catch {
      setError(t("error.network"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-panel">
        <Link className="auth-brand" href="/" aria-label={t("nav.home")}>
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>Czumio</span>
        </Link>

        <p className="eyebrow">{t("auth.eyebrow")}</p>
        <h1>{mode === "login" ? t("auth.welcome") : t("auth.makeItYours")}</h1>
        <p className="auth-description">
          {mode === "login"
            ? t("auth.loginDescription")
            : t("auth.registerDescription")}
        </p>

        <div className="auth-switch" role="group" aria-label={t("auth.accountAction")}>
          <button
            className="auth-mode-button"
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => { setMode("login"); setError(""); }}
          >
            {t("auth.signIn")}
          </button>
          <button
            className="auth-mode-button"
            type="button"
            aria-pressed={mode === "register"}
            onClick={() => { setMode("register"); setError(""); }}
          >
            {t("auth.createAccount")}
          </button>
        </div>

        <form className="auth-form" onSubmit={submit}>
          {mode === "register" && (
            <label className="auth-field">
              <span>{t("auth.displayName")}</span>
              <input
                className="auth-input"
                autoComplete="name"
                maxLength={60}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder={t("auth.yourName")}
                value={displayName}
              />
            </label>
          )}
          <label className="auth-field">
            <span>{t("auth.email")}</span>
            <input
              className="auth-input"
              autoComplete="email"
              autoCapitalize="none"
              inputMode="email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />
          </label>
          <label className="auth-field">
            <span>{t("auth.password")}</span>
            <input
              className="auth-input"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              maxLength={128}
              minLength={mode === "register" ? 12 : 1}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "register" ? t("auth.passwordHint") : t("auth.yourPassword")}
              required
              type="password"
              value={password}
            />
          </label>

          {error && <p className="auth-message" role="alert">{error}</p>}
          {mode === "register" && (
            <p className="auth-note">
              {t("auth.registerNotice")}
            </p>
          )}

          <button className="pill-button pill-button-light auth-submit" disabled={busy} type="submit">
            {busy ? t("auth.pleaseWait") : mode === "login" ? t("auth.signInTo") : t("auth.createAccount")}
            {!busy && <span aria-hidden="true">→</span>}
          </button>
        </form>

        <footer className="auth-footer">
          <span>{t("auth.platform")}</span>
          <div className="auth-footer-actions"><LanguageSwitcher /><ThemeSwitcher /><Link href="/">{t("auth.backHome")}</Link></div>
        </footer>
      </section>
    </main>
  );
}
