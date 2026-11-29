"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

const sections = ["Overview", "Discover", "My library", "Live TV", "Settings"] as const;
type Section = (typeof sections)[number];

const areas = [
  { name: "Movies", detail: "Films, collections and watchlists" },
  { name: "Series", detail: "Seasons, episodes and progress" },
  { name: "Live TV", detail: "Channels and programme guide" },
];

export default function WorkspaceClient({ user }: { user: { email: string; displayName: string | null } }) {
  const [section, setSection] = useState<Section>("Overview");
  const [query, setQuery] = useState("");
  const router = useRouter();

  async function signOut() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (response.ok) {
        router.replace("/login");
        router.refresh();
      }
    } catch {
      // Keep the current screen visible when the session endpoint is unavailable.
    }
  }

  const filteredAreas = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return areas;
    return areas.filter((area) =>
      `${area.name} ${area.detail}`.toLocaleLowerCase().includes(normalized),
    );
  }, [query]);

  return (
    <main className="workspace">
      <aside className="workspace-sidebar">
        <Link className="wordmark" href="/" aria-label="NMCTV home">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>NMCTV</span>
        </Link>
        <p className="sidebar-label">YOUR SPACE</p>
        <nav className="workspace-nav" aria-label="Workspace sections">
          {sections.map((item) => (
            <button
              className={section === item ? "nav-pill nav-pill-active" : "nav-pill"}
              key={item}
              onClick={() => setSection(item)}
              type="button"
              aria-current={section === item ? "page" : undefined}
            >
              <span className="nav-indicator" aria-hidden="true" />
              {item}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="connection-indicator"><i aria-hidden="true" />Foundation preview</span>
          <Link className="sidebar-back" href="/">← Back to NMCTV</Link>
        </div>
      </aside>

      <section className="workspace-main">
        <header className="workspace-header">
          <div>
            <p className="eyebrow">PERSONAL MEDIA SPACE</p>
            <h1>{section}</h1>
          </div>
          <div className="workspace-tools">
            <label className="search-field">
              <span aria-hidden="true">⌕</span>
              <input
                aria-label="Filter media areas"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter your space"
                value={query}
              />
              <kbd>/</kbd>
            </label>
            <div className="workspace-account">
              <span title={user.email}>{user.displayName || user.email}</span>
              <button className="pill-button pill-button-quiet logout-button" onClick={signOut} type="button">
                Sign out
              </button>
            </div>
          </div>
        </header>

        {section === "Overview" || section === "Discover" ? (
          <>
            <section className="workspace-intro">
              <div>
                <p className="eyebrow">WELCOME TO YOUR WORKSPACE</p>
                <h2>All your media.<br /><span>One place.</span></h2>
                <p className="workspace-copy">
                  This is the NMCTV web foundation. Connect a media source to
                  begin building your personal space. No demo library or
                  fictitious account data is shown.
                </p>
              </div>
              <div className="version-stamp">
                <span>NMCTV</span><strong>1.0.0</strong><small>WEB FOUNDATION</small>
              </div>
            </section>

            <div className="section-bar">
              <div><p className="eyebrow">MEDIA AREAS</p><h3>Explore your space</h3></div>
              <span className="muted-count">{filteredAreas.length} areas</span>
            </div>

            <div className="destination-list">
              {filteredAreas.map((area, index) => (
                <button
                  className="destination-row"
                  key={area.name}
                  onClick={() => setSection(area.name === "Live TV" ? "Live TV" : "My library")}
                  type="button"
                >
                  <span className="destination-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="destination-copy">
                    <strong>{area.name}</strong><small>{area.detail}</small>
                  </span>
                  <span className="destination-state">Source not connected</span>
                  <span className="feature-arrow" aria-hidden="true">↗</span>
                </button>
              ))}
              {filteredAreas.length === 0 && (
                <p className="empty-note">No media areas match that filter.</p>
              )}
            </div>
          </>
        ) : (
          <section className="empty-workspace">
            <p className="eyebrow">NMCTV FOUNDATION</p>
            <h2>
              {section === "My library"
                ? "Your library starts here."
                : section === "Live TV"
                  ? "Live TV is not connected yet."
                  : "Your preferences belong here."}
            </h2>
            <p>
              {section === "Settings"
                ? "Account, subscription and playback preferences will be managed here when the online service layer is connected."
                : "This area is prepared for the NMCTV service API. No demo media or fictitious account data is displayed."}
            </p>
            <span className="status-line"><i aria-hidden="true" />Service integration pending</span>
          </section>
        )}

        <footer className="workspace-footer">
          <span>NMCTV · WEB PLATFORM</span>
          <span>Connected services: <strong>Not configured</strong></span>
        </footer>
      </section>
    </main>
  );
}
