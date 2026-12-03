"use client";

import Link from "next/link";
import { LanguageSwitcher, useI18n } from "@/src/lib/i18n";
import { ThemeSwitcher } from "@/src/lib/theme";

const capabilities = [
  ["01", "landing.feature1Title", "landing.feature1Description"],
  ["02", "landing.feature2Title", "landing.feature2Description"],
  ["03", "landing.feature3Title", "landing.feature3Description"],
] as const;

export default function HomePage() {
  const { t } = useI18n();

  return (
    <main className="marketing">
      <header className="topbar">
        <Link className="wordmark" href="/" aria-label={t("nav.home")}>
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>Czumio</span>
        </Link>
        <nav className="topnav" aria-label={t("nav.mainNavigation")}>
          <a href="#platform">{t("nav.platform")}</a>
          <a href="#principles">{t("nav.principles")}</a>
          <a href="https://github.com/akcizur/NMCTV">{t("nav.source")}</a>
        </nav>
        <div className="topbar-actions">
          <LanguageSwitcher />
          <ThemeSwitcher />
          <Link className="pill-button pill-button-light" href="/workspace">
            {t("nav.openWorkspace")} <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow"><span className="status-dot" /> {t("landing.eyebrow")}</p>
        <h1>{t("landing.heroFirst")}<br /><span>{t("landing.heroSecond")}</span></h1>
        <p className="hero-copy">{t("landing.heroCopy")}</p>
        <div className="hero-actions">
          <Link className="pill-button pill-button-light" href="/workspace">
            {t("nav.enterWorkspace")} <span aria-hidden="true">→</span>
          </Link>
          <a className="pill-button pill-button-quiet" href="#platform">{t("nav.explore")}</a>
        </div>
        <div className="hero-meta">
          <span>{t("landing.webFirst")}</span>
          <span>{t("landing.responsive")}</span>
          <span>{t("landing.multiplatform")}</span>
        </div>
      </section>

      <section className="platform-section" id="platform">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("landing.experience")}</p>
            <h2>{t("landing.platformTitle").split("<br>")[0]}<br />{t("landing.platformTitle").split("<br>")[1]}</h2>
          </div>
          <p className="section-note">{t("landing.sectionNote")}</p>
        </div>
        <div className="feature-list">
          {capabilities.map(([number, titleKey, descriptionKey]) => (
            <article className="feature-row" key={number}>
              <span className="feature-number">{number}</span>
              <h3>{t(titleKey)}</h3>
              <p>{t(descriptionKey)}</p>
              <span className="feature-arrow" aria-hidden="true">↗</span>
            </article>
          ))}
        </div>
      </section>

      <section className="principles-section" id="principles">
        <p className="eyebrow">{t("landing.productPrinciple")}</p>
        <h2>{t("landing.principleTitle")}<br /><span>{t("landing.principleSecond")}</span></h2>
        <p>{t("landing.principleCopy")}</p>
      </section>

      <footer className="footer">
        <span>© {new Date().getFullYear()} Czumio</span>
        <span>{t("landing.openSource")}</span>
        <a href="https://github.com/akcizur/NMCTV">GitHub ↗</a>
      </footer>
    </main>
  );
}
