"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

type Mode = "login" | "register";

export default function AuthForm() {
  const [mode, setMode] = useState<Mode>("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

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
        setError(result.error || "Something went wrong. Try again.");
        return;
      }
      router.replace("/workspace");
      router.refresh();
    } catch {
      setError("The service could not be reached. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-panel">
        <Link className="auth-brand" href="/" aria-label="NMCTV home">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>NMCTV</span>
        </Link>

        <p className="eyebrow">YOUR PERSONAL MEDIA SPACE</p>
        <h1>{mode === "login" ? "Welcome back." : "Make it yours."}</h1>
        <p className="auth-description">
          {mode === "login"
            ? "Sign in to continue to your NMCTV workspace."
            : "Create your account and start building your connected media space."}
        </p>

        <div className="auth-switch" role="group" aria-label="Account action">
          <button
            className="auth-mode-button"
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => { setMode("login"); setError(""); }}
          >
            Sign in
          </button>
          <button
            className="auth-mode-button"
            type="button"
            aria-pressed={mode === "register"}
            onClick={() => { setMode("register"); setError(""); }}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={submit}>
          {mode === "register" && (
            <label className="auth-field">
              <span>DISPLAY NAME</span>
              <input
                className="auth-input"
                autoComplete="name"
                maxLength={60}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Your name"
                value={displayName}
              />
            </label>
          )}
          <label className="auth-field">
            <span>EMAIL ADDRESS</span>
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
            <span>PASSWORD</span>
            <input
              className="auth-input"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              maxLength={128}
              minLength={mode === "register" ? 12 : 1}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "register" ? "At least 12 characters" : "Your password"}
              required
              type="password"
              value={password}
            />
          </label>

          {error && <p className="auth-message" role="alert">{error}</p>}
          {mode === "register" && (
            <p className="auth-note">
              Email verification and password recovery are not active yet. Use a unique password.
            </p>
          )}

          <button className="pill-button pill-button-light auth-submit" disabled={busy} type="submit">
            {busy ? "Please wait…" : mode === "login" ? "Sign in to NMCTV" : "Create account"}
            {!busy && <span aria-hidden="true">→</span>}
          </button>
        </form>

        <footer className="auth-footer">
          <span>NMCTV · WEB PLATFORM</span>
          <Link href="/">Back to home</Link>
        </footer>
      </section>
    </main>
  );
}
