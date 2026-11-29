"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type {
  MediaChannelSummary,
  MediaGuideProgramme,
  MediaProviderKey,
  MediaSourceSummary,
} from "@/src/lib/media-sources";

const sections = ["Overview", "Discover", "Sources", "My library", "Live TV", "Settings"] as const;
type Section = (typeof sections)[number];

const areas = [
  { name: "Movies", detail: "Films, collections and watchlists" },
  { name: "Series", detail: "Seasons, episodes and progress" },
  { name: "Live TV", detail: "Channels and programme guide" },
];

function providerName(providerKey: MediaProviderKey) {
  return providerKey === "m3u" ? "M3U playlist" : "Xtream API";
}

function syncLabel(source: MediaSourceSummary) {
  if (source.syncStatus === "failed") return "Last sync failed";
  if (source.syncStatus === "success") return source.channelCount + " channels imported";
  return "Not synchronised";
}

export default function WorkspaceClient({
  user,
  initialSources,
}: {
  user: { email: string; displayName: string | null };
  initialSources: MediaSourceSummary[];
}) {
  const [section, setSection] = useState<Section>("Overview");
  const [query, setQuery] = useState("");
  const [sources, setSources] = useState(initialSources);
  const [channels, setChannels] = useState<MediaChannelSummary[]>([]);
  const [guideProgrammes, setGuideProgrammes] = useState<MediaGuideProgramme[]>([]);
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [guideLoading, setGuideLoading] = useState(false);
  const [channelError, setChannelError] = useState("");
  const [providerKey, setProviderKey] = useState<MediaProviderKey>("m3u");
  const [displayName, setDisplayName] = useState("");
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [sourceError, setSourceError] = useState("");
  const [sourceNotice, setSourceNotice] = useState("");
  const [sourceBusy, setSourceBusy] = useState(false);
  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null);
  const [syncingEpgSourceId, setSyncingEpgSourceId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (section !== "Live TV") return;

    const controller = new AbortController();
    async function loadChannels() {
      setChannelsLoading(true);
      setGuideLoading(true);
      setChannelError("");
      try {
        const [channelResponse, guideResponse] = await Promise.all([
          fetch("/api/channels?limit=500", {
            signal: controller.signal,
            cache: "no-store",
          }),
          fetch("/api/guide", {
            signal: controller.signal,
            cache: "no-store",
          }),
        ]);
        const channelResult = await channelResponse.json() as { channels?: MediaChannelSummary[]; error?: string };
        if (!channelResponse.ok) throw new Error(channelResult.error || "Channels could not be loaded.");
        setChannels(channelResult.channels ?? []);

        if (guideResponse.ok) {
          const guideResult = await guideResponse.json() as { programmes?: MediaGuideProgramme[] };
          setGuideProgrammes(guideResult.programmes ?? []);
        } else {
          setGuideProgrammes([]);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setChannelError(error instanceof Error ? error.message : "Channels could not be loaded.");
      } finally {
        if (!controller.signal.aborted) {
          setChannelsLoading(false);
          setGuideLoading(false);
        }
      }
    }

    void loadChannels();
    return () => controller.abort();
  }, [section]);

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

  async function saveSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSourceError("");
    setSourceNotice("");
    setSourceBusy(true);

    const payload = providerKey === "m3u"
      ? { providerKey, displayName, url: playlistUrl }
      : { providerKey, displayName, serverUrl, username, password };

    try {
      const response = await fetch("/api/sources", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { source?: MediaSourceSummary; error?: string };
      if (!response.ok || !result.source) {
        setSourceError(result.error || "The source could not be saved.");
        return;
      }

      setSources((current) => [result.source!, ...current]);
      setDisplayName("");
      setPlaylistUrl("");
      setServerUrl("");
      setUsername("");
      setPassword("");
      setSourceNotice("Source saved. Run synchronisation to import its channels.");
    } catch {
      setSourceError("The service could not be reached. Check the connection and try again.");
    } finally {
      setSourceBusy(false);
    }
  }

  async function toggleSource(source: MediaSourceSummary) {
    setSourceError("");
    setSourceNotice("");
    try {
      const response = await fetch("/api/sources/" + source.id, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !source.enabled }),
      });
      const result = await response.json() as { source?: MediaSourceSummary; error?: string };
      if (!response.ok || !result.source) {
        setSourceError(result.error || "The source could not be updated.");
        return;
      }
      setSources((current) => current.map((item) => item.id === source.id ? result.source! : item));
    } catch {
      setSourceError("The service could not be reached. Try again.");
    }
  }

  async function syncSource(source: MediaSourceSummary) {
    setSourceError("");
    setSourceNotice("");
    setSyncingSourceId(source.id);
    try {
      const response = await fetch("/api/sources/" + source.id + "/sync", {
        method: "POST",
      });
      const result = await response.json() as {
        source?: MediaSourceSummary;
        imported?: number;
        error?: string;
      };
      if (!response.ok || !result.source) {
        setSourceError(result.error || "The source could not be synchronised.");
        setSources((current) => current.map((item) =>
          item.id === source.id
            ? { ...item, syncStatus: "failed" as const, lastSyncError: result.error || "Sync failed." }
            : item,
        ));
        return;
      }

      setSources((current) => current.map((item) =>
        item.id === source.id ? result.source! : item,
      ));
      setSourceNotice((result.imported ?? 0) + " channels imported from " + source.displayName + ". Synchronise EPG again to refresh programme data.");
      setGuideProgrammes((current) => current.filter((programme) => programme.sourceId !== source.id));
      if (section === "Live TV") {
        const channelResponse = await fetch("/api/channels?limit=500", { cache: "no-store" });
        const channelResult = await channelResponse.json() as { channels?: MediaChannelSummary[] };
        if (channelResponse.ok) setChannels(channelResult.channels ?? []);
      }
    } catch {
      setSourceError("The provider could not be reached. Check the URL and provider credentials.");
    } finally {
      setSyncingSourceId(null);
    }
  }

  async function syncEpgSource(source: MediaSourceSummary) {
    setSourceError("");
    setSourceNotice("");
    setSyncingEpgSourceId(source.id);
    try {
      const response = await fetch("/api/sources/" + source.id + "/epg/sync", {
        method: "POST",
      });
      const result = await response.json() as { imported?: number; error?: string };
      if (!response.ok) {
        setSourceError(result.error || "The EPG could not be synchronised.");
        return;
      }
      setSourceNotice((result.imported ?? 0) + " programme records imported from " + source.displayName + ".");
      if (section === "Live TV") {
        const guideResponse = await fetch("/api/guide", { cache: "no-store" });
        if (guideResponse.ok) {
          const guideResult = await guideResponse.json() as { programmes?: MediaGuideProgramme[] };
          setGuideProgrammes(guideResult.programmes ?? []);
        }
      }
    } catch {
      setSourceError("The provider EPG could not be reached. Check the source configuration.");
    } finally {
      setSyncingEpgSourceId(null);
    }
  }

  async function removeSource(source: MediaSourceSummary) {
    if (!window.confirm("Remove “" + source.displayName + "” and its saved credentials?")) return;
    setSourceError("");
    setSourceNotice("");
    try {
      const response = await fetch("/api/sources/" + source.id, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setSourceError(result.error || "The source could not be removed.");
        return;
      }
      setSources((current) => current.filter((item) => item.id !== source.id));
      setChannels((current) => current.filter((channel) => channel.sourceId !== source.id));
      setSourceNotice("Source, imported channels and encrypted credentials were removed.");
    } catch {
      setSourceError("The service could not be reached. Try again.");
    }
  }

  const filteredAreas = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return areas;
    return areas.filter((area) =>
      `${area.name} ${area.detail}`.toLocaleLowerCase().includes(normalized),
    );
  }, [query]);

  const filteredChannels = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return channels;
    return channels.filter((channel) =>
      `${channel.title} ${channel.groupTitle} ${channel.sourceName}`.toLocaleLowerCase().includes(normalized),
    );
  }, [channels, query]);

  const guideByChannel = useMemo(() => {
    const now = Date.now();
    const result = new Map<string, { current: MediaGuideProgramme | null; next: MediaGuideProgramme | null }>();
    for (const programme of guideProgrammes) {
      const value = result.get(programme.channelId) ?? { current: null, next: null };
      const start = Date.parse(programme.startsAt);
      const end = Date.parse(programme.endsAt);
      if (start <= now && end > now) {
        if (!value.current || start > Date.parse(value.current.startsAt)) value.current = programme;
      } else if (start > now) {
        if (!value.next || start < Date.parse(value.next.startsAt)) value.next = programme;
      }
      result.set(programme.channelId, value);
    }
    return result;
  }, [guideProgrammes]);

  const enabledSources = sources.filter((source) => source.enabled).length;
  const totalImportedChannels = sources.reduce(
    (total, source) => total + (source.enabled ? source.channelCount : 0),
    0,
  );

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
          <span className="connection-indicator">
            <i aria-hidden="true" />{enabledSources} active sources
          </span>
          <span className="connection-indicator">
            <i aria-hidden="true" />{totalImportedChannels} imported channels
          </span>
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
                aria-label={section === "Live TV" ? "Filter channels" : "Filter media areas"}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={section === "Live TV" ? "Filter channels" : "Filter your space"}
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
                  Connect your M3U or Xtream source and import its channel list.
                  Your provider credentials and stream addresses stay encrypted at rest.
                </p>
              </div>
              <div className="version-stamp">
                <span>NMCTV</span><strong>1.0.0</strong><small>WEB PLATFORM</small>
              </div>
            </section>

            <div className="section-bar">
              <div><p className="eyebrow">MEDIA AREAS</p><h3>Explore your space</h3></div>
              <span className="muted-count">{totalImportedChannels} channels imported</span>
            </div>

            <div className="destination-list">
              {filteredAreas.map((area, index) => {
                const configured = area.name === "Live TV"
                  ? totalImportedChannels > 0
                  : sources.some((source) => source.enabled && source.providerKey === "xtream");
                return (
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
                    <span className="destination-state">{configured ? "Content imported" : "No content imported"}</span>
                    <span className="feature-arrow" aria-hidden="true">↗</span>
                  </button>
                );
              })}
              {filteredAreas.length === 0 && (
                <p className="empty-note">No media areas match that filter.</p>
              )}
            </div>
          </>
        ) : section === "Sources" ? (
          <section className="source-manager">
            <div className="source-heading">
              <div>
                <p className="eyebrow">PRIVATE CONNECTIONS</p>
                <h2>Your sources</h2>
              </div>
              <span className="muted-count">{sources.length} saved</span>
            </div>

            <p className="source-description">
              Add an M3U playlist or Xtream account. NMCTV validates public provider
              addresses before connecting. Credentials and imported stream URLs are encrypted.
            </p>

            <form className="source-form" onSubmit={saveSource}>
              <div className="source-provider-switch" role="group" aria-label="Source type">
                <button
                  className={providerKey === "m3u" ? "source-provider-button source-provider-active" : "source-provider-button"}
                  type="button"
                  aria-pressed={providerKey === "m3u"}
                  onClick={() => { setProviderKey("m3u"); setSourceError(""); }}
                >
                  M3U playlist
                </button>
                <button
                  className={providerKey === "xtream" ? "source-provider-button source-provider-active" : "source-provider-button"}
                  type="button"
                  aria-pressed={providerKey === "xtream"}
                  onClick={() => { setProviderKey("xtream"); setSourceError(""); }}
                >
                  Xtream API
                </button>
              </div>

              <label className="source-field">
                <span>SOURCE NAME</span>
                <input
                  className="auth-input"
                  autoComplete="off"
                  maxLength={60}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="e.g. Home TV"
                  required
                  value={displayName}
                />
              </label>

              {providerKey === "m3u" ? (
                <label className="source-field">
                  <span>PLAYLIST URL</span>
                  <input
                    className="auth-input"
                    autoComplete="url"
                    maxLength={2048}
                    onChange={(event) => setPlaylistUrl(event.target.value)}
                    placeholder="https://provider.example/playlist.m3u"
                    required
                    type="url"
                    value={playlistUrl}
                  />
                </label>
              ) : (
                <>
                  <label className="source-field">
                    <span>SERVER URL</span>
                    <input
                      className="auth-input"
                      autoComplete="url"
                      maxLength={2048}
                      onChange={(event) => setServerUrl(event.target.value)}
                      placeholder="https://provider.example:8080"
                      required
                      type="url"
                      value={serverUrl}
                    />
                  </label>
                  <div className="source-credentials">
                    <label className="source-field">
                      <span>USERNAME</span>
                      <input
                        className="auth-input"
                        autoComplete="username"
                        maxLength={200}
                        onChange={(event) => setUsername(event.target.value)}
                        required
                        value={username}
                      />
                    </label>
                    <label className="source-field">
                      <span>PASSWORD</span>
                      <input
                        className="auth-input"
                        autoComplete="new-password"
                        maxLength={512}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                        type="password"
                        value={password}
                      />
                    </label>
                  </div>
                </>
              )}

              {sourceError && <p className="auth-message" role="alert">{sourceError}</p>}
              {sourceNotice && <p className="auth-note" role="status">{sourceNotice}</p>}

              <div className="source-form-footer">
                <p className="auth-note">
                  Sync imports up to 5,000 channel records. EPG, live playback and on-demand catalogues are separate modules.
                </p>
                <button className="pill-button pill-button-light source-submit" disabled={sourceBusy} type="submit">
                  {sourceBusy ? "Saving…" : "Save source"}
                </button>
              </div>
            </form>

            <div className="source-list">
              <div className="source-list-heading">
                <p className="eyebrow">SAVED SOURCES</p>
                <span>{sources.length}</span>
              </div>
              {sources.length === 0 ? (
                <p className="source-empty">No sources yet. Add your first private media connection above.</p>
              ) : sources.map((source) => (
                <div className="source-row" key={source.id}>
                  <span className="source-type-mark" aria-hidden="true">{source.providerKey === "m3u" ? "M3U" : "XT"}</span>
                  <div className="source-row-copy">
                    <strong>{source.displayName}</strong>
                    <small>
                      {providerName(source.providerKey)} · {source.enabled ? "Enabled" : "Paused"} · {syncLabel(source)}
                    </small>
                    {source.lastSyncedAt && (
                      <small>Last synced {new Date(source.lastSyncedAt).toLocaleString()}</small>
                    )}
                    {source.lastSyncError && <small className="source-error-detail">{source.lastSyncError}</small>}
                  </div>
                  <div className="source-row-actions">
                    <button
                      className="pill-button pill-button-light source-action"
                      disabled={!source.enabled || syncingSourceId === source.id}
                      onClick={() => void syncSource(source)}
                      type="button"
                    >
                      {syncingSourceId === source.id ? "Syncing…" : "Sync"}
                    </button>
                    <button
                      className="pill-button pill-button-quiet source-action"
                      disabled={!source.enabled || syncingEpgSourceId === source.id}
                      onClick={() => void syncEpgSource(source)}
                      type="button"
                    >
                      {syncingEpgSourceId === source.id ? "EPG…" : "Sync EPG"}
                    </button>
                    <button
                      className="pill-button pill-button-quiet source-action"
                      disabled={syncingSourceId === source.id}
                      onClick={() => void toggleSource(source)}
                      type="button"
                    >
                      {source.enabled ? "Pause" : "Enable"}
                    </button>
                    <button
                      className="pill-button pill-button-quiet source-action"
                      disabled={syncingSourceId === source.id}
                      onClick={() => void removeSource(source)}
                      type="button"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : section === "Live TV" ? (
          <section className="channel-manager">
            <div className="source-heading">
              <div>
                <p className="eyebrow">IMPORTED CHANNELS</p>
                <h2>Live TV</h2>
              </div>
              <span className="muted-count">{filteredChannels.length} shown · {totalImportedChannels} total</span>
            </div>

            <div className="channel-toolbar">
              <p className="source-description">
                Channel metadata is imported from your enabled sources. Stream URLs remain encrypted and are not exposed in this list.
              </p>
              <button
                className="pill-button pill-button-quiet source-action"
                onClick={() => setSection("Sources")}
                type="button"
              >
                Manage sources
              </button>
            </div>

            {channelError && <p className="auth-message" role="alert">{channelError}</p>}
            {channelsLoading ? (
              <p className="source-empty">Loading your channel list…</p>
            ) : filteredChannels.length === 0 ? (
              <div className="channel-empty">
                <p className="eyebrow">NOTHING IMPORTED YET</p>
                <h3>Bring your channels together.</h3>
                <p>Add a source and synchronise it to import the channel list into your private workspace.</p>
                <button className="pill-button pill-button-light source-open-button" onClick={() => setSection("Sources")} type="button">
                  Add or sync a source
                </button>
              </div>
            ) : (
              <div className="channel-list">
                {filteredChannels.map((channel, index) => {
                  const guide = guideByChannel.get(channel.id);
                  return (
                  <div className="channel-row" key={channel.id}>
                    <span className="channel-number">{String(index + 1).padStart(3, "0")}</span>
                    <div className="channel-row-copy">
                      <strong>{channel.title}</strong>
                      <small>{channel.groupTitle} · {channel.sourceName}</small>
                      {guide?.current && (
                        <small>NOW · {guide.current.title}</small>
                      )}
                      {!guide?.current && guide?.next && (
                        <small>NEXT · {new Date(guide.next.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {guide.next.title}</small>
                      )}
                      {!guide?.current && !guide?.next && !guideLoading && (
                        <small>Programme data not available</small>
                      )}
                    </div>
                    <span className="channel-state">{guide?.current ? "On air" : "Imported"}</span>
                  </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="empty-workspace">
            <p className="eyebrow">NMCTV FOUNDATION</p>
            <h2>
              {section === "My library"
                ? "Your library starts here."
                : "Your preferences belong here."}
            </h2>
            <p>
              {section === "Settings"
                ? "Account, subscription and playback preferences will be managed here when the online service layer is connected."
                : "This area is prepared for the NMCTV media catalogue API. No demo media or fictitious account data is displayed."}
            </p>
            <span className="status-line"><i aria-hidden="true" />Service integration pending</span>
          </section>
        )}

        <footer className="workspace-footer">
          <span>NMCTV · WEB PLATFORM</span>
          <span>Sources: <strong>{enabledSources} active</strong> · Channels: <strong>{totalImportedChannels} imported</strong></span>
        </footer>
      </section>
    </main>
  );
}
