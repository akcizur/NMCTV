import Link from "next/link";

const capabilities = [
  ["01", "One media space", "A single place for discovery, personal libraries and playback across your devices."],
  ["02", "Designed for the web", "A responsive product surface that works naturally on desktop, tablet and mobile."],
  ["03", "Built to connect", "A service foundation for accounts, media sources, synchronized progress and plans."],
];

export default function HomePage() {
  return (
    <main className="marketing">
      <header className="topbar">
        <Link className="wordmark" href="/" aria-label="NMCTV home">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>NMCTV</span>
        </Link>
        <nav className="topnav" aria-label="Main navigation">
          <a href="#platform">Platform</a>
          <a href="#principles">Principles</a>
          <a href="https://github.com/akcizur/NMCTV">Source</a>
        </nav>
        <Link className="pill-button pill-button-light" href="/workspace">
          Open workspace <span aria-hidden="true">↗</span>
        </Link>
      </header>

      <section className="hero">
        <p className="eyebrow"><span className="status-dot" /> WEB-FIRST MEDIA PLATFORM</p>
        <h1>Your media.<br /><span>Everywhere.</span></h1>
        <p className="hero-copy">
          NMCTV is being built as one connected media platform: discovery,
          personal libraries and playback, with a web experience at its centre
          and native clients alongside it.
        </p>
        <div className="hero-actions">
          <Link className="pill-button pill-button-light" href="/workspace">
            Enter workspace <span aria-hidden="true">→</span>
          </Link>
          <a className="pill-button pill-button-quiet" href="#platform">Explore the platform</a>
        </div>
        <div className="hero-meta">
          <span>WEB FIRST</span><span>RESPONSIVE</span><span>MULTIPLATFORM</span>
        </div>
      </section>

      <section className="platform-section" id="platform">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE EXPERIENCE</p>
            <h2>One platform.<br />A connected media life.</h2>
          </div>
          <p className="section-note">
            The online product leads. Native clients remain connected surfaces,
            built on the retained Kotlin Multiplatform foundation.
          </p>
        </div>
        <div className="feature-list">
          {capabilities.map(([number, title, description]) => (
            <article className="feature-row" key={number}>
              <span className="feature-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="feature-arrow" aria-hidden="true">↗</span>
            </article>
          ))}
        </div>
      </section>

      <section className="principles-section" id="principles">
        <p className="eyebrow">PRODUCT PRINCIPLE</p>
        <h2>Web is the product.<br /><span>Clients are connected surfaces.</span></h2>
        <p>
          Accounts, entitlements, library state and service APIs belong to the
          online platform. The Kotlin Multiplatform codebase remains the native
          application layer; it is not misrepresented as a browser build.
        </p>
      </section>

      <footer className="footer">
        <span>© {new Date().getFullYear()} NMCTV</span>
        <span>Open source foundation · GPL-3.0</span>
        <a href="https://github.com/akcizur/NMCTV">GitHub ↗</a>
      </footer>
    </main>
  );
}
