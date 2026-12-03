"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { LanguageSwitcher, localizeMessage, useI18n } from "@/src/lib/i18n";
import { ThemeSwitcher } from "@/src/lib/theme";
import MediaPlayer, { type PlaybackSelection } from "../components/media-player";
import type {
  MediaCatalogueItem,
  MediaCatalogueType,
  MediaChannelSummary,
  MediaContinueWatchingItem,
  MediaGuideProgramme,
  MediaSeriesSeasonSummary,
  MediaProviderKey,
  MediaSourceSummary,
} from "@/src/lib/media-sources";

const sections = ["Overview", "Discover", "Sources", "My library", "Continue watching", "Live TV", "Settings"] as const;
type Section = (typeof sections)[number];

const areas = [
  { name: "Movies", nameKey: "workspace.movies", detailKey: "workspace.moviesDetail" },
  { name: "Series", nameKey: "workspace.series", detailKey: "workspace.seriesDetail" },
  { name: "Live TV", nameKey: "workspace.liveTv", detailKey: "workspace.liveTvDetail" },
];

const sectionKeys: Record<Section, string> = {
  Overview: "workspace.overview",
  Discover: "workspace.discover",
  Sources: "workspace.sources",
  "My library": "workspace.library",
  "Continue watching": "workspace.continueWatching",
  "Live TV": "workspace.liveTv",
  Settings: "workspace.settings",
};

function formatProgressTime(value: number): string {
  const seconds = Math.max(0, Math.floor(value));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? String(hours) + ":" + String(minutes).padStart(2, "0") + ":" + String(remainder).padStart(2, "0")
    : String(minutes) + ":" + String(remainder).padStart(2, "0");
}

function providerName(providerKey: MediaProviderKey, t: (key: string) => string) {
  return providerKey === "m3u" ? t("sources.m3u") : t("sources.xtream");
}

function syncLabel(source: MediaSourceSummary, t: (key: string) => string) {
  if (source.syncStatus === "failed") return t("sources.lastSyncFailed");
  if (source.syncStatus === "success") return t("sources.channelCount").replace("{count}", String(source.channelCount));
  return t("sources.notSynced");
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
  const [catalogueItems, setCatalogueItems] = useState<MediaCatalogueItem[]>([]);
  const [catalogueTotal, setCatalogueTotal] = useState(0);
  const [catalogueType, setCatalogueType] = useState<MediaCatalogueType>("movie");
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueLoadingMore, setCatalogueLoadingMore] = useState(false);
  const [catalogueError, setCatalogueError] = useState("");
  const [catalogueRefresh, setCatalogueRefresh] = useState(0);
  const [catalogueSyncSourceId, setCatalogueSyncSourceId] = useState<string | null>(null);
  const [libraryItems, setLibraryItems] = useState<MediaCatalogueItem[]>([]);
  const [libraryTotal, setLibraryTotal] = useState(0);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryLoadingMore, setLibraryLoadingMore] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [libraryBusyId, setLibraryBusyId] = useState<string | null>(null);
  const [continueItems, setContinueItems] = useState<MediaContinueWatchingItem[]>([]);
  const [continueTotal, setContinueTotal] = useState(0);
  const [continueLoading, setContinueLoading] = useState(false);
  const [continueError, setContinueError] = useState("");
  const [continueRefresh, setContinueRefresh] = useState(0);
  const [continueBusyId, setContinueBusyId] = useState<string | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<MediaCatalogueItem | null>(null);
  const [playbackTarget, setPlaybackTarget] = useState<PlaybackSelection | null>(null);
  const [seriesSeasons, setSeriesSeasons] = useState<MediaSeriesSeasonSummary[]>([]);
  const [seriesEpisodeTotal, setSeriesEpisodeTotal] = useState(0);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesSyncing, setSeriesSyncing] = useState(false);
  const [seriesError, setSeriesError] = useState("");
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [channelsLoadingMore, setChannelsLoadingMore] = useState(false);
  const [channelTotal, setChannelTotal] = useState(0);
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
  const searchInputRef = useRef<HTMLInputElement>(null);
  const channelRequestVersion = useRef(0);
  const catalogueRequestVersion = useRef(0);
  const libraryRequestVersion = useRef(0);
  const seriesRequestVersion = useRef(0);
  const { locale, t } = useI18n();
  const dateLocale = locale === "cs" ? "cs-CZ" : "en-GB";
  const sectionName = t(sectionKeys[section]);

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      const target = event.target;
      const isEditing = target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if (event.key === "/" && !isEditing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (event.key === "Escape" && document.activeElement === searchInputRef.current) {
        setQuery("");
        searchInputRef.current?.blur();
      }
    }

    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, []);
  useEffect(() => {
    if (section !== "Live TV") return;

    const controller = new AbortController();
    const requestVersion = ++channelRequestVersion.current;
    setChannelsLoading(true);
    setChannelError("");
    setChannels([]);
    setChannelTotal(0);

    async function loadChannels() {
      const parameters = new URLSearchParams({ limit: "500", offset: "0" });
      if (query.trim()) parameters.set("q", query.trim());

      try {
        const response = await fetch("/api/channels?" + parameters.toString(), {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = await response.json() as {
          channels?: MediaChannelSummary[];
          total?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || t("error.channelLoad"));
        if (controller.signal.aborted || requestVersion !== channelRequestVersion.current) return;
        setChannels(result.channels ?? []);
        setChannelTotal(result.total ?? (result.channels ?? []).length);
      } catch (error) {
        if (controller.signal.aborted || requestVersion !== channelRequestVersion.current) return;
        setChannelError(localizeMessage(error instanceof Error ? error.message : t("error.channelLoad"), locale));
      } finally {
        if (!controller.signal.aborted && requestVersion === channelRequestVersion.current) {
          setChannelsLoading(false);
        }
      }
    }

    const debounce = window.setTimeout(() => void loadChannels(), query.trim() ? 250 : 0);
    return () => {
      window.clearTimeout(debounce);
      controller.abort();
      channelRequestVersion.current += 1;
    };
  }, [section, query, locale, t]);

  useEffect(() => {
    if (section !== "Live TV") return;

    const controller = new AbortController();
    setGuideLoading(true);
    async function loadGuide() {
      try {
        const response = await fetch("/api/guide", { signal: controller.signal, cache: "no-store" });
        if (response.ok) {
          const result = await response.json() as { programmes?: MediaGuideProgramme[] };
          if (!controller.signal.aborted) setGuideProgrammes(result.programmes ?? []);
        } else if (!controller.signal.aborted) {
          setGuideProgrammes([]);
        }
      } catch {
        if (!controller.signal.aborted) setGuideProgrammes([]);
      } finally {
        if (!controller.signal.aborted) setGuideLoading(false);
      }
    }

    void loadGuide();
    return () => controller.abort();
  }, [section]);

  useEffect(() => {
    if (section !== "Discover") return;

    const controller = new AbortController();
    const requestVersion = ++catalogueRequestVersion.current;
    setCatalogueLoading(true);
    setCatalogueError("");
    setCatalogueItems([]);
    setCatalogueTotal(0);

    async function loadCatalogue() {
      const parameters = new URLSearchParams({
        type: catalogueType,
        limit: "60",
        offset: "0",
      });
      if (query.trim()) parameters.set("q", query.trim());

      try {
        const response = await fetch("/api/catalogue?" + parameters.toString(), {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = await response.json() as {
          items?: MediaCatalogueItem[];
          total?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || t("error.generic"));
        if (controller.signal.aborted || requestVersion !== catalogueRequestVersion.current) return;
        setCatalogueItems(result.items ?? []);
        setCatalogueTotal(result.total ?? (result.items ?? []).length);
      } catch (error) {
        if (controller.signal.aborted || requestVersion !== catalogueRequestVersion.current) return;
        setCatalogueError(localizeMessage(error instanceof Error ? error.message : t("error.generic"), locale));
      } finally {
        if (!controller.signal.aborted && requestVersion === catalogueRequestVersion.current) {
          setCatalogueLoading(false);
        }
      }
    }

    const debounce = window.setTimeout(() => void loadCatalogue(), query.trim() ? 250 : 0);
    return () => {
      window.clearTimeout(debounce);
      controller.abort();
      catalogueRequestVersion.current += 1;
    };
  }, [section, catalogueType, query, catalogueRefresh, locale, t]);

  useEffect(() => {
    if (section !== "My library") return;

    const controller = new AbortController();
    const requestVersion = ++libraryRequestVersion.current;
    setLibraryLoading(true);
    setLibraryError("");
    setLibraryItems([]);
    setLibraryTotal(0);

    async function loadLibrary() {
      const parameters = new URLSearchParams({ limit: "60", offset: "0" });
      if (query.trim()) parameters.set("q", query.trim());

      try {
        const response = await fetch("/api/library?" + parameters.toString(), {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = await response.json() as {
          items?: MediaCatalogueItem[];
          total?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || t("error.generic"));
        if (controller.signal.aborted || requestVersion !== libraryRequestVersion.current) return;
        setLibraryItems(result.items ?? []);
        setLibraryTotal(result.total ?? (result.items ?? []).length);
      } catch (error) {
        if (controller.signal.aborted || requestVersion !== libraryRequestVersion.current) return;
        setLibraryError(localizeMessage(error instanceof Error ? error.message : t("error.generic"), locale));
      } finally {
        if (!controller.signal.aborted && requestVersion === libraryRequestVersion.current) {
          setLibraryLoading(false);
        }
      }
    }

    const debounce = window.setTimeout(() => void loadLibrary(), query.trim() ? 250 : 0);
    return () => {
      window.clearTimeout(debounce);
      controller.abort();
      libraryRequestVersion.current += 1;
    };
  }, [section, query, locale, t]);

  useEffect(() => {
    if (section !== "Continue watching") return;

    const controller = new AbortController();
    setContinueLoading(true);
    setContinueError("");

    async function loadContinueWatching() {
      const parameters = new URLSearchParams({ limit: "60", offset: "0" });
      if (query.trim()) parameters.set("q", query.trim());

      try {
        const response = await fetch("/api/watch-progress?" + parameters.toString(), {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = await response.json() as {
          items?: MediaContinueWatchingItem[];
          total?: number;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || t("watchProgress.error"));
        if (controller.signal.aborted) return;
        setContinueItems(result.items ?? []);
        setContinueTotal(result.total ?? (result.items ?? []).length);
      } catch (error) {
        if (controller.signal.aborted) return;
        setContinueError(localizeMessage(
          error instanceof Error ? error.message : t("watchProgress.error"),
          locale,
        ));
      } finally {
        if (!controller.signal.aborted) setContinueLoading(false);
      }
    }

    const debounce = window.setTimeout(() => void loadContinueWatching(), query.trim() ? 250 : 0);
    return () => {
      window.clearTimeout(debounce);
      controller.abort();
    };
  }, [section, query, continueRefresh, locale, t]);

  async function removeWatchProgress(item: MediaContinueWatchingItem) {
    setContinueBusyId(item.id);
    try {
      const response = await fetch("/api/watch-progress/" + encodeURIComponent(item.id), {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(t("watchProgress.error"));
      setContinueItems((current) => current.filter((entry) => entry.id !== item.id));
      setContinueTotal((current) => Math.max(0, current - 1));
    } catch (error) {
      setContinueError(localizeMessage(
        error instanceof Error ? error.message : t("watchProgress.error"),
        locale,
      ));
    } finally {
      setContinueBusyId(null);
    }
  }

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
        setSourceError(localizeMessage(result.error || t("error.sourceSave"), locale));
        return;
      }

      setSources((current) => [result.source!, ...current]);
      setDisplayName("");
      setPlaylistUrl("");
      setServerUrl("");
      setUsername("");
      setPassword("");
      setSourceNotice(t("sources.savedNotice"));
    } catch {
      setSourceError(t("error.network"));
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
        setSourceError(localizeMessage(result.error || t("error.sourceUpdate"), locale));
        return;
      }
      setSources((current) => current.map((item) => item.id === source.id ? result.source! : item));
    } catch {
      setSourceError(t("error.networkShort"));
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
        setSourceError(localizeMessage(result.error || t("error.sourceSync"), locale));
        setSources((current) => current.map((item) =>
          item.id === source.id
            ? { ...item, syncStatus: "failed" as const, lastSyncError: localizeMessage(result.error || t("error.syncFailed"), locale) }
            : item,
        ));
        return;
      }

      setSources((current) => current.map((item) =>
        item.id === source.id ? result.source! : item,
      ));
      setSourceNotice(t("sources.syncSuccess").replace("{count}", String(result.imported ?? 0)).replace("{name}", source.displayName));
      setGuideProgrammes((current) => current.filter((programme) => programme.sourceId !== source.id));
      if (section === "Live TV") {
        const parameters = new URLSearchParams({ limit: "500", offset: "0" });
        if (query.trim()) parameters.set("q", query.trim());
        const channelResponse = await fetch("/api/channels?" + parameters.toString(), { cache: "no-store" });
        const channelResult = await channelResponse.json() as {
          channels?: MediaChannelSummary[];
          total?: number;
        };
        if (channelResponse.ok) {
          setChannels(channelResult.channels ?? []);
          setChannelTotal(channelResult.total ?? (channelResult.channels ?? []).length);
        }
      }
    } catch {
      setSourceError(t("error.provider"));
    } finally {
      setSyncingSourceId(null);
    }
  }

  async function loadMoreChannels() {
    if (channelsLoadingMore || channelsLoading || channels.length >= channelTotal) return;

    const requestVersion = channelRequestVersion.current;
    const parameters = new URLSearchParams({ limit: "500", offset: String(channels.length) });
    if (query.trim()) parameters.set("q", query.trim());

    setChannelsLoadingMore(true);
    try {
      const response = await fetch("/api/channels?" + parameters.toString(), { cache: "no-store" });
      const result = await response.json() as {
        channels?: MediaChannelSummary[];
        total?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || t("error.channelLoad"));
      if (requestVersion !== channelRequestVersion.current) return;
      const nextChannels = result.channels ?? [];
      setChannels((current) => [...current, ...nextChannels]);
      setChannelTotal(result.total ?? channelTotal);
    } catch (error) {
      if (requestVersion === channelRequestVersion.current) {
        setChannelError(localizeMessage(error instanceof Error ? error.message : t("error.channelLoad"), locale));
      }
    } finally {
      setChannelsLoadingMore(false);
    }
  }

  async function syncCatalogueSource(source: MediaSourceSummary) {
    setSourceError("");
    setSourceNotice("");
    setCatalogueSyncSourceId(source.id);
    try {
      const response = await fetch("/api/sources/" + source.id + "/catalogue/sync", {
        method: "POST",
      });
      const result = await response.json() as {
        imported?: { movies: number; series: number; total: number };
        error?: string;
      };
      if (!response.ok || !result.imported) {
        setSourceError(localizeMessage(result.error || t("error.generic"), locale));
        return;
      }

      setSourceNotice(
        t("catalogue.imported")
          .replace("{movies}", String(result.imported.movies))
          .replace("{series}", String(result.imported.series)),
      );
      setCatalogueRefresh((current) => current + 1);
    } catch {
      setSourceError(t("error.network"));
    } finally {
      setCatalogueSyncSourceId(null);
    }
  }

  async function loadMoreCatalogue() {
    if (catalogueLoading || catalogueLoadingMore || catalogueItems.length >= catalogueTotal) return;

    const requestVersion = catalogueRequestVersion.current;
    const parameters = new URLSearchParams({
      type: catalogueType,
      limit: "60",
      offset: String(catalogueItems.length),
    });
    if (query.trim()) parameters.set("q", query.trim());

    setCatalogueLoadingMore(true);
    try {
      const response = await fetch("/api/catalogue?" + parameters.toString(), { cache: "no-store" });
      const result = await response.json() as {
        items?: MediaCatalogueItem[];
        total?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || t("error.generic"));
      if (requestVersion !== catalogueRequestVersion.current) return;
      setCatalogueItems((current) => [...current, ...(result.items ?? [])]);
      setCatalogueTotal(result.total ?? catalogueTotal);
    } catch (error) {
      if (requestVersion === catalogueRequestVersion.current) {
        setCatalogueError(localizeMessage(error instanceof Error ? error.message : t("error.generic"), locale));
      }
    } finally {
      setCatalogueLoadingMore(false);
    }
  }

  async function loadMoreLibrary() {
    if (libraryLoading || libraryLoadingMore || libraryItems.length >= libraryTotal) return;

    const requestVersion = libraryRequestVersion.current;
    const parameters = new URLSearchParams({
      limit: "60",
      offset: String(libraryItems.length),
    });
    if (query.trim()) parameters.set("q", query.trim());

    setLibraryLoadingMore(true);
    try {
      const response = await fetch("/api/library?" + parameters.toString(), { cache: "no-store" });
      const result = await response.json() as {
        items?: MediaCatalogueItem[];
        total?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || t("error.generic"));
      if (requestVersion !== libraryRequestVersion.current) return;
      setLibraryItems((current) => [...current, ...(result.items ?? [])]);
      setLibraryTotal(result.total ?? libraryTotal);
    } catch (error) {
      if (requestVersion === libraryRequestVersion.current) {
        setLibraryError(localizeMessage(error instanceof Error ? error.message : t("error.generic"), locale));
      }
    } finally {
      setLibraryLoadingMore(false);
    }
  }

  async function addToLibrary(item: MediaCatalogueItem) {
    setLibraryBusyId(item.id);
    setCatalogueError("");
    try {
      const response = await fetch("/api/library", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mediaItemId: item.id }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || t("error.generic"));
      setCatalogueItems((current) => current.map((entry) =>
        entry.id === item.id ? { ...entry, inLibrary: true } : entry,
      ));
    } catch (error) {
      setCatalogueError(localizeMessage(error instanceof Error ? error.message : t("error.generic"), locale));
    } finally {
      setLibraryBusyId(null);
    }
  }

  async function removeFromLibrary(item: MediaCatalogueItem, fromLibrary: boolean) {
    setLibraryBusyId(item.id);
    setLibraryError("");
    setCatalogueError("");
    try {
      const response = await fetch("/api/library?mediaItemId=" + encodeURIComponent(item.id), {
        method: "DELETE",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || t("error.generic"));
      setCatalogueItems((current) => current.map((entry) =>
        entry.id === item.id ? { ...entry, inLibrary: false } : entry,
      ));
      if (fromLibrary) {
        setLibraryItems((current) => current.filter((entry) => entry.id !== item.id));
        setLibraryTotal((current) => Math.max(0, current - 1));
      }
    } catch (error) {
      const message = localizeMessage(error instanceof Error ? error.message : t("error.generic"), locale);
      if (fromLibrary) setLibraryError(message);
      else setCatalogueError(message);
    } finally {
      setLibraryBusyId(null);
    }
  }


  async function loadSeriesEpisodes(item: MediaCatalogueItem, forceSync = false) {
    const requestVersion = ++seriesRequestVersion.current;
    const endpoint = "/api/catalogue/" + encodeURIComponent(item.id) + "/episodes";
    setSeriesLoading(true);
    setSeriesError("");
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      let result = await response.json() as {
        seasons?: MediaSeriesSeasonSummary[];
        total?: number;
        syncStatus?: "pending" | "success" | "failed";
        error?: string;
      };
      if (requestVersion !== seriesRequestVersion.current) return;
      if (!response.ok) throw new Error(result.error || t("series.loadingError"));

      const shouldImport = forceSync ||
        (item.isAvailable && result.syncStatus !== "success");
      if (shouldImport) {
        setSeriesSyncing(true);
        const syncResponse = await fetch(endpoint, { method: "POST" });
        const syncResult = await syncResponse.json() as { error?: string };
        if (requestVersion !== seriesRequestVersion.current) return;
        if (!syncResponse.ok) throw new Error(syncResult.error || t("series.loadingError"));

        const refreshed = await fetch(endpoint, { cache: "no-store" });
        result = await refreshed.json() as typeof result;
        if (requestVersion !== seriesRequestVersion.current) return;
        if (!refreshed.ok) throw new Error(result.error || t("series.loadingError"));
      }

      setSeriesSeasons(result.seasons ?? []);
      setSeriesEpisodeTotal(result.total ?? 0);
    } catch (error) {
      if (requestVersion === seriesRequestVersion.current) {
        setSeriesError(localizeMessage(
          error instanceof Error ? error.message : t("series.loadingError"),
          locale,
        ));
      }
    } finally {
      if (requestVersion === seriesRequestVersion.current) {
        setSeriesSyncing(false);
        setSeriesLoading(false);
      }
    }
  }

  function closeSeries() {
    seriesRequestVersion.current += 1;
    setSelectedSeries(null);
    setSeriesLoading(false);
    setSeriesSyncing(false);
  }

  function openSeries(item: MediaCatalogueItem) {
    setSelectedSeries(item);
    setSeriesSeasons([]);
    setSeriesEpisodeTotal(0);
    void loadSeriesEpisodes(item);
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
        setSourceError(localizeMessage(result.error || t("error.epgSync"), locale));
        return;
      }
      setSourceNotice(t("sources.epgSuccess").replace("{count}", String(result.imported ?? 0)).replace("{name}", source.displayName));
      if (section === "Live TV") {
        const guideResponse = await fetch("/api/guide", { cache: "no-store" });
        if (guideResponse.ok) {
          const guideResult = await guideResponse.json() as { programmes?: MediaGuideProgramme[] };
          setGuideProgrammes(guideResult.programmes ?? []);
        }
      }
    } catch {
      setSourceError(t("error.epgProvider"));
    } finally {
      setSyncingEpgSourceId(null);
    }
  }

  async function removeSource(source: MediaSourceSummary) {
    if (!window.confirm(t("sources.removeConfirm").replace("{name}", source.displayName))) return;
    setSourceError("");
    setSourceNotice("");
    try {
      const response = await fetch("/api/sources/" + source.id, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setSourceError(localizeMessage(result.error || t("error.sourceRemove"), locale));
        return;
      }
      setSources((current) => current.filter((item) => item.id !== source.id));
      setChannels((current) => current.filter((channel) => channel.sourceId !== source.id));
      setSourceNotice(t("sources.removed"));
    } catch {
      setSourceError(t("error.networkShort"));
    }
  }

  const filteredAreas = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase(locale === "cs" ? "cs-CZ" : "en-US");
    if (!normalized) return areas;
    return areas.filter((area) =>
      `${t(area.nameKey)} ${t(area.detailKey)}`.toLocaleLowerCase(locale === "cs" ? "cs-CZ" : "en-US").includes(normalized),
    );
  }, [query, locale, t]);

  const filteredChannels = channels;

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
        <Link className="wordmark" href="/" aria-label={t("nav.home")}>
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>Czumio</span>
        </Link>
        <p className="sidebar-label">{t("workspace.yourSpace")}</p>
        <nav className="workspace-nav" aria-label={t("workspace.sections")}>
          {sections.map((item) => (
            <button
              className={section === item ? "nav-pill nav-pill-active" : "nav-pill"}
              key={item}
              onClick={() => setSection(item)}
              type="button"
              aria-current={section === item ? "page" : undefined}
            >
              <span className="nav-indicator" aria-hidden="true" />
              {t(sectionKeys[item])}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="connection-indicator">
            <i aria-hidden="true" />{t("workspace.activeSources").replace("{count}", String(enabledSources))}
          </span>
          <span className="connection-indicator">
            <i aria-hidden="true" />{t("workspace.importedChannels").replace("{count}", String(totalImportedChannels))}
          </span>
          <Link className="sidebar-back" href="/">← {locale === "cs" ? "Zpět na Czumio" : "Back to Czumio"}</Link>
        </div>
      </aside>

      <section className="workspace-main">
        <header className="workspace-header">
          <div>
            <p className="eyebrow">{t("workspace.personalSpace")}</p>
            <h1>{sectionName}</h1>
          </div>
          <div className="workspace-tools">
            <label className="search-field" aria-label={section === "Live TV" ? t("workspace.filterChannels") : section === "Discover" || section === "My library" || section === "Continue watching" ? t("catalogue.search") : t("workspace.filterAreas")}>
              <span aria-hidden="true">⌕</span>
              <input
                aria-label={section === "Live TV" ? t("workspace.filterChannels") : section === "Discover" || section === "My library" || section === "Continue watching" ? t("catalogue.search") : t("workspace.filterAreas")}
                ref={searchInputRef}
                aria-keyshortcuts="/"
                onChange={(event) => setQuery(event.target.value)}
                placeholder={section === "Live TV" ? t("workspace.filterChannels") : section === "Discover" || section === "My library" || section === "Continue watching" ? t("catalogue.search") : t("workspace.filterSpace")}
                value={query}
              />
              <kbd>/</kbd>
            </label>
            <div className="workspace-account">
              <LanguageSwitcher />
              <ThemeSwitcher />
              <span title={user.email}>{user.displayName || user.email}</span>
              <button className="pill-button pill-button-quiet logout-button" onClick={signOut} type="button">
                {t("workspace.signOut")}
              </button>
            </div>
          </div>
        </header>

        {section === "Overview" ? (
          <>
            <section className="workspace-intro">
              <div>
                <p className="eyebrow">{t("workspace.welcome")}</p>
                <h2>{t("workspace.allMedia")}<br /><span>{t("workspace.onePlace")}</span></h2>
                <p className="workspace-copy">
                  {t("workspace.intro")}
                </p>
              </div>
              <div className="version-stamp">
                <span>Czumio</span><strong>1.0.0</strong><small>{t("workspace.platform")}</small>
              </div>
            </section>

            <div className="section-bar">
              <div><p className="eyebrow">{t("workspace.mediaAreas")}</p><h3>{t("workspace.exploreSpace")}</h3></div>
              <span className="muted-count">{t("workspace.channelsImported").replace("{count}", String(totalImportedChannels))}</span>
            </div>

            <div className="destination-list">
              {filteredAreas.map((area, index) => {
                const configured = area.name === "Live TV" && totalImportedChannels > 0;
                const areaStatus = area.name === "Live TV"
                  ? (configured ? t("workspace.contentImported") : t("workspace.noContent"))
                  : t("workspace.readyToImport");
                return (
                  <button
                    className="destination-row"
                    key={area.name}
                    onClick={() => setSection(area.name === "Live TV" ? "Live TV" : "Discover")}
                    type="button"
                  >
                    <span className="destination-index">{String(index + 1).padStart(2, "0")}</span>
                    <span className="destination-copy">
                      <strong>{t(area.nameKey)}</strong><small>{t(area.detailKey)}</small>
                    </span>
                    <span className="destination-state">{areaStatus}</span>
                    <span className="feature-arrow" aria-hidden="true">↗</span>
                  </button>
                );
              })}
              {filteredAreas.length === 0 && (
                <p className="empty-note">{t("workspace.noMatches")}</p>
              )}
            </div>
          </>
        ) : section === "Discover" ? (
          <section className="catalogue-browser">
            <div className="source-heading">
              <div>
                <p className="eyebrow">{t("empty.foundation")}</p>
                <h2>{catalogueType === "movie" ? t("catalogue.movies") : t("catalogue.series")}</h2>
              </div>
              <span className="muted-count">{t("catalogue.shown").replace("{shown}", String(catalogueItems.length)).replace("{total}", String(catalogueTotal))}</span>
            </div>
            <div className="media-type-switch" role="group" aria-label={t("workspace.mediaAreas")}>
              <button
                className={catalogueType === "movie" ? "source-provider-button source-provider-active" : "source-provider-button"}
                type="button"
                aria-pressed={catalogueType === "movie"}
                onClick={() => setCatalogueType("movie")}
              >
                {t("catalogue.movies")}
              </button>
              <button
                className={catalogueType === "series" ? "source-provider-button source-provider-active" : "source-provider-button"}
                type="button"
                aria-pressed={catalogueType === "series"}
                onClick={() => setCatalogueType("series")}
              >
                {t("catalogue.series")}
              </button>
            </div>
            <p className="source-description catalogue-hint">{t("catalogue.importHint")}</p>
            {catalogueError && <p className="auth-message" role="alert">{catalogueError}</p>}

            {selectedSeries ? (
              <section className="series-detail" aria-live="polite">
                <div className="series-detail-heading">
                  <div>
                    <p className="eyebrow">{t("catalogue.seriesLabel")}</p>
                    <h3>{selectedSeries.title}</h3>
                    <p>{[selectedSeries.categoryName, selectedSeries.releaseYear, selectedSeries.sourceName].filter(Boolean).join(" · ")}</p>
                  </div>
                  <span className="muted-count">
                    {t("series.episodeCount").replace("{count}", String(seriesEpisodeTotal))}
                  </span>
                </div>
                <div className="series-detail-toolbar">
                  <button
                    className="pill-button pill-button-quiet source-action"
                    type="button"
                    onClick={closeSeries}
                  >
                    {t("series.backToSeries")}
                  </button>
                  <button
                    className="pill-button pill-button-light source-action"
                    type="button"
                    disabled={seriesLoading || !selectedSeries.isAvailable}
                    onClick={() => void loadSeriesEpisodes(selectedSeries, true)}
                  >
                    {seriesLoading || seriesSyncing ? t("series.loadingEpisodes") : t("series.refreshEpisodes")}
                  </button>
                </div>
                {seriesError && <p className="auth-message" role="alert">{seriesError}</p>}
                {seriesLoading && (
                  <p className="source-empty">{seriesSyncing ? t("series.loadingEpisodes") : t("catalogue.loading")}</p>
                )}
                {!seriesLoading && seriesSeasons.length === 0 && (
                  <div className="catalogue-empty series-empty">
                    <h3>{t("series.emptyEpisodes")}</h3>
                  </div>
                )}
                {!seriesLoading && seriesSeasons.map((season) => (
                  <section className="series-season" key={season.seasonNumber}>
                    <div className="series-season-heading">
                      <h4>
                        {/^[Ss]eason \d+$/.test(season.name)
                          ? t("series.season").replace("{number}", String(season.seasonNumber))
                          : season.name === "Specials" ? t("series.specials") : season.name}
                      </h4>
                      <span>{t("series.episodeCount").replace("{count}", String(season.episodes.length))}</span>
                    </div>
                    <div className="series-episode-list">
                      {season.episodes.map((episode) => (
                        <article className="series-episode-row" key={episode.id}>
                          <span className="series-episode-number">
                            S{String(episode.seasonNumber).padStart(2, "0")} · E{String(episode.episodeNumber).padStart(2, "0")}
                          </span>
                          <div className="series-episode-copy">
                            <strong>{episode.title}</strong>
                            <small>
                              {[
                                episode.durationSeconds === null ? null : String(Math.floor(episode.durationSeconds / 60)) + " min",
                                episode.rating === null ? null : "★ " + episode.rating,
                              ].filter(Boolean).join(" · ")}
                            </small>
                            {episode.overview && <p>{episode.overview}</p>}
                          </div>
                          {episode.isAvailable ? (
                            <button
                              className="pill-button pill-button-light source-action"
                              type="button"
                              onClick={() => setPlaybackTarget({ kind: "media", id: episode.id, title: episode.title })}
                            >
                              {t("player.play")}
                            </button>
                          ) : (
                            <span className="destination-state">{t("catalogue.unavailable")}</span>
                          )}
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </section>
            ) : catalogueLoading ? (

              <p className="source-empty">{t("catalogue.loading")}</p>
            ) : catalogueItems.length === 0 ? (
              <div className="catalogue-empty">
                <p className="eyebrow">{catalogueType === "movie" ? t("catalogue.movieLabel") : t("catalogue.seriesLabel")}</p>
                <h3>{query.trim() ? t("catalogue.noResults") : t("catalogue.empty")}</h3>
                <button className="pill-button pill-button-light source-open-button" onClick={() => setSection("Sources")} type="button">
                  {t("sources.manage")}
                </button>
              </div>
            ) : (
              <div className="media-list">
                {catalogueItems.map((item) => (
                  <article className="media-row" key={item.id}>
                    <div className="media-poster" aria-hidden="true">
                      <span>{item.title.slice(0, 1).toLocaleUpperCase(locale === "cs" ? "cs-CZ" : "en-US")}</span>
                      {item.posterUrl && (
                        <img src={item.posterUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
                      )}
                    </div>
                    <div className="media-row-copy">
                      <div className="media-row-title">
                        <strong>{item.title}</strong>
                        <span>{item.mediaType === "movie" ? t("catalogue.movieLabel") : t("catalogue.seriesLabel")}</span>
                      </div>
                      <small>{[item.categoryName, item.releaseYear, item.rating === null ? null : "★ " + item.rating, item.sourceName].filter(Boolean).join(" · ")}</small>
                      {item.overview && <p>{item.overview}</p>}
                    </div>
                    <div className="media-row-actions">
                      {item.mediaType === "movie" && item.isAvailable && (
                        <button
                          className="pill-button pill-button-light source-action"
                          onClick={() => setPlaybackTarget({ kind: "media", id: item.id, title: item.title })}
                          type="button"
                        >
                          {t("player.play")}
                        </button>
                      )}
                      {item.mediaType === "series" && (
                        <button
                          className="pill-button pill-button-quiet source-action"
                          onClick={() => openSeries(item)}
                          type="button"
                        >
                          {t("series.episodes")}
                        </button>
                      )}
                      {item.inLibrary ? (
                        <button className="pill-button pill-button-quiet source-action" disabled={libraryBusyId === item.id} onClick={() => void removeFromLibrary(item, false)} type="button">
                          {t("catalogue.remove")}
                        </button>
                      ) : (
                        <button className="pill-button pill-button-light source-action" disabled={libraryBusyId === item.id} onClick={() => void addToLibrary(item)} type="button">
                          {t("catalogue.add")}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
            {!catalogueLoading && catalogueItems.length < catalogueTotal && (
              <div className="channel-load-more">
                <button className="pill-button pill-button-quiet source-action" disabled={catalogueLoadingMore} onClick={() => void loadMoreCatalogue()} type="button">
                  {catalogueLoadingMore ? t("catalogue.loading") : t("catalogue.loadMore")}
                </button>
              </div>
            )}
          </section>
        ) : section === "My library" ? (
          <section className="catalogue-browser">
            <div className="source-heading">
              <div>
                <p className="eyebrow">{t("workspace.library")}</p>
                <h2>{t("workspace.library")}</h2>
              </div>
              <span className="muted-count">{t("catalogue.shown").replace("{shown}", String(libraryItems.length)).replace("{total}", String(libraryTotal))}</span>
            </div>
            {libraryError && <p className="auth-message" role="alert">{libraryError}</p>}
            {libraryLoading ? (
              <p className="source-empty">{t("library.loading")}</p>
            ) : libraryItems.length === 0 ? (
              <div className="catalogue-empty">
                <h3>{t("library.emptyTitle")}</h3>
                <p>{t("library.emptyCopy")}</p>
                <button className="pill-button pill-button-light source-open-button" onClick={() => setSection("Discover")} type="button">
                  {t("workspace.discover")}
                </button>
              </div>
            ) : (
              <div className="media-list">
                {libraryItems.map((item) => (
                  <article className="media-row" key={item.id}>
                    <div className="media-poster" aria-hidden="true">
                      <span>{item.title.slice(0, 1).toLocaleUpperCase(locale === "cs" ? "cs-CZ" : "en-US")}</span>
                      {item.posterUrl && <img src={item.posterUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
                    </div>
                    <div className="media-row-copy">
                      <div className="media-row-title">
                        <strong>{item.title}</strong>
                        <span>{item.mediaType === "movie" ? t("catalogue.movieLabel") : t("catalogue.seriesLabel")}</span>
                      </div>
                      <small>{[item.categoryName, item.releaseYear, item.rating === null ? null : "★ " + item.rating, item.sourceName].filter(Boolean).join(" · ")}</small>
                      {!item.isAvailable && <small className="source-error-detail">{t("catalogue.unavailable")}</small>}
                      {item.overview && <p>{item.overview}</p>}
                    </div>
                    <div className="media-row-actions">
                      {item.mediaType === "movie" && item.isAvailable && (
                        <button
                          className="pill-button pill-button-light source-action"
                          onClick={() => setPlaybackTarget({ kind: "media", id: item.id, title: item.title })}
                          type="button"
                        >
                          {t("player.play")}
                        </button>
                      )}
                      {item.mediaType === "series" && item.isAvailable && (
                        <button className="pill-button pill-button-quiet source-action" onClick={() => openSeries(item)} type="button">
                          {t("series.episodes")}
                        </button>
                      )}
                      <button className="pill-button pill-button-quiet source-action" disabled={libraryBusyId === item.id} onClick={() => void removeFromLibrary(item, true)} type="button">
                        {t("catalogue.remove")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            {!libraryLoading && libraryItems.length < libraryTotal && (
              <div className="channel-load-more">
                <button className="pill-button pill-button-quiet source-action" disabled={libraryLoadingMore} onClick={() => void loadMoreLibrary()} type="button">
                  {libraryLoadingMore ? t("library.loading") : t("catalogue.loadMore")}
                </button>
              </div>
            )}
          </section>
        ) : section === "Continue watching" ? (
          <section className="continue-browser">
            <div className="source-heading">
              <div>
                <p className="eyebrow">{t("workspace.continueWatching")}</p>
                <h2>{t("watchProgress.heading")}</h2>
              </div>
              <span className="muted-count">
                {t("catalogue.shown").replace("{shown}", String(continueItems.length)).replace("{total}", String(continueTotal))}
              </span>
            </div>
            {continueError && <p className="auth-message" role="alert">{continueError}</p>}
            {continueLoading ? (
              <p className="source-empty">{t("watchProgress.loading")}</p>
            ) : continueItems.length === 0 ? (
              <div className="catalogue-empty">
                <h3>{t("watchProgress.emptyTitle")}</h3>
                <p>{t("watchProgress.emptyCopy")}</p>
                <button className="pill-button pill-button-light source-open-button" onClick={() => setSection("Discover")} type="button">
                  {t("workspace.discover")}
                </button>
              </div>
            ) : (
              <div className="continue-list">
                {continueItems.map((item) => (
                  <article className="continue-row" key={item.id}>
                    <div className="continue-poster" aria-hidden="true">
                      <span>{item.title.slice(0, 1).toLocaleUpperCase(locale === "cs" ? "cs-CZ" : "en-US")}</span>
                      {item.posterUrl && <img src={item.posterUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
                    </div>
                    <div className="continue-copy">
                      <div className="continue-title-line">
                        <strong>{item.mediaType === "episode" ? item.seriesTitle || item.title : item.title}</strong>
                        <small>{item.progressPercent === null ? "" : item.progressPercent + "%"}</small>
                      </div>
                      {item.mediaType === "episode" && (
                        <span className="continue-episode-title">
                          {t("watchProgress.episodeMeta")
                            .replace("{season}", String(item.seasonNumber ?? 0).padStart(2, "0"))
                            .replace("{episode}", String(item.episodeNumber ?? 0).padStart(2, "0"))}
                          {" · "}{item.title}
                        </span>
                      )}
                      {item.mediaType === "movie" && <span className="continue-episode-title">{t("catalogue.movieLabel")}</span>}
                      <div
                        className="continue-progress-track"
                        role="progressbar"
                        aria-label={t("watchProgress.progress")}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={item.progressPercent ?? 0}
                      >
                        <span style={{ width: (item.progressPercent ?? 0) + "%" }} />
                      </div>
                      <small className="continue-time">
                        {formatProgressTime(item.positionSeconds)}
                        {item.durationSeconds === null ? "" : " / " + formatProgressTime(item.durationSeconds)}
                      </small>
                      {item.overview && <p>{item.overview}</p>}
                      {!item.isAvailable && <small className="source-error-detail">{t("catalogue.unavailable")}</small>}
                    </div>
                    <div className="continue-actions">
                      {item.isAvailable ? (
                        <button
                          className="pill-button pill-button-light source-action"
                          type="button"
                          onClick={() => setPlaybackTarget({ kind: "media", id: item.id, title: item.title })}
                        >
                          {t("watchProgress.continue")}
                        </button>
                      ) : (
                        <span className="destination-state">{t("catalogue.unavailable")}</span>
                      )}
                      <button
                        className="pill-button pill-button-quiet source-action"
                        type="button"
                        disabled={continueBusyId === item.id}
                        onClick={() => void removeWatchProgress(item)}
                      >
                        {t("watchProgress.remove")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : section === "Sources" ? (
          <section className="source-manager">
            <div className="source-heading">
              <div>
                <p className="eyebrow">{t("sources.privateConnections")}</p>
                <h2>{t("sources.yourSources")}</h2>
              </div>
              <span className="muted-count">{t("sources.saved").replace("{count}", String(sources.length))}</span>
            </div>

            <p className="source-description">
              {t("sources.description")}
            </p>

            <form className="source-form" onSubmit={saveSource}>
              <div className="source-provider-switch" role="group" aria-label={t("sources.type")}>
                <button
                  className={providerKey === "m3u" ? "source-provider-button source-provider-active" : "source-provider-button"}
                  type="button"
                  aria-pressed={providerKey === "m3u"}
                  onClick={() => { setProviderKey("m3u"); setSourceError(""); }}
                >
                  {t("sources.m3u")}
                </button>
                <button
                  className={providerKey === "xtream" ? "source-provider-button source-provider-active" : "source-provider-button"}
                  type="button"
                  aria-pressed={providerKey === "xtream"}
                  onClick={() => { setProviderKey("xtream"); setSourceError(""); }}
                >
                  {t("sources.xtream")}
                </button>
              </div>

              <label className="source-field">
                <span>{t("sources.name")}</span>
                <input
                  className="auth-input"
                  autoComplete="off"
                  maxLength={60}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder={t("sources.namePlaceholder")}
                  required
                  value={displayName}
                />
              </label>

              {providerKey === "m3u" ? (
                <label className="source-field">
                  <span>{t("sources.playlistUrl")}</span>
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
                    <span>{t("sources.serverUrl")}</span>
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
                      <span>{t("sources.username")}</span>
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
                      <span>{t("sources.password")}</span>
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
                  {t("sources.help")}
                </p>
                <button className="pill-button pill-button-light source-submit" disabled={sourceBusy} type="submit">
                  {sourceBusy ? t("sources.saving") : t("sources.save")}
                </button>
              </div>
            </form>

            <div className="source-list">
              <div className="source-list-heading">
                <p className="eyebrow">{t("sources.savedHeading")}</p>
                <span>{sources.length}</span>
              </div>
              {sources.length === 0 ? (
                <p className="source-empty">{t("sources.none")}</p>
              ) : sources.map((source) => (
                <div className="source-row" key={source.id}>
                  <span className="source-type-mark" aria-hidden="true">{source.providerKey === "m3u" ? "M3U" : "XT"}</span>
                  <div className="source-row-copy">
                    <strong>{source.displayName}</strong>
                    <small>
                      {providerName(source.providerKey, t)} · {source.enabled ? t("sources.enabled") : t("sources.paused")} · {syncLabel(source, t)}
                    </small>
                    {source.lastSyncedAt && (
                      <small>{t("sources.lastSynced").replace("{date}", new Date(source.lastSyncedAt).toLocaleString(dateLocale))}</small>
                    )}
                    {source.lastSyncError && <small className="source-error-detail">{localizeMessage(source.lastSyncError, locale)}</small>}
                  </div>
                  <div className="source-row-actions">
                    <button
                      className="pill-button pill-button-light source-action"
                      disabled={!source.enabled || syncingSourceId === source.id}
                      onClick={() => void syncSource(source)}
                      type="button"
                    >
                      {syncingSourceId === source.id ? t("sources.syncing") : t("sources.sync")}
                    </button>
                    <button
                      className="pill-button pill-button-quiet source-action"
                      disabled={!source.enabled || syncingEpgSourceId === source.id}
                      onClick={() => void syncEpgSource(source)}
                      type="button"
                    >
                      {syncingEpgSourceId === source.id ? t("sources.syncingEpg") : t("sources.syncEpg")}
                    </button>
                    {source.providerKey === "xtream" && (
                      <button
                        className="pill-button pill-button-quiet source-action"
                        disabled={!source.enabled || catalogueSyncSourceId === source.id}
                        onClick={() => void syncCatalogueSource(source)}
                        type="button"
                      >
                        {catalogueSyncSourceId === source.id ? t("catalogue.importing") : t("catalogue.import")}
                      </button>
                    )}
                    <button
                      className="pill-button pill-button-quiet source-action"
                      disabled={syncingSourceId === source.id}
                      onClick={() => void toggleSource(source)}
                      type="button"
                    >
                      {source.enabled ? t("sources.pause") : t("sources.enable")}
                    </button>
                    <button
                      className="pill-button pill-button-quiet source-action"
                      disabled={syncingSourceId === source.id}
                      onClick={() => void removeSource(source)}
                      type="button"
                    >
                      {t("sources.remove")}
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
                <p className="eyebrow">{t("live.imported")}</p>
                <h2>{t("workspace.liveTv")}</h2>
              </div>
              <span className="muted-count">{t("live.shownTotal").replace("{shown}", String(filteredChannels.length)).replace("{total}", String(channelTotal))}</span>
            </div>

            <div className="channel-toolbar">
              <p className="source-description">
                {t("live.description")}
              </p>
              <button
                className="pill-button pill-button-quiet source-action"
                onClick={() => setSection("Sources")}
                type="button"
              >
                {t("sources.manage")}
              </button>
            </div>

            {channelError && <p className="auth-message" role="alert">{channelError}</p>}
            {channelsLoading ? (
              <p className="source-empty">{t("live.loading")}</p>
            ) : filteredChannels.length === 0 ? (
              <div className="channel-empty">
                <p className="eyebrow">{t("live.emptyEyebrow")}</p>
                <h3>{t("live.emptyTitle")}</h3>
                <p>{t("live.emptyCopy")}</p>
                <button className="pill-button pill-button-light source-open-button" onClick={() => setSection("Sources")} type="button">
                  {t("live.addOrSync")}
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
                        <small>{t("live.now")} · {guide.current.title}</small>
                      )}
                      {!guide?.current && guide?.next && (
                        <small>{t("live.next")} · {new Date(guide.next.startsAt).toLocaleTimeString(dateLocale, { hour: "2-digit", minute: "2-digit" })} · {guide.next.title}</small>
                      )}
                      {!guide?.current && !guide?.next && !guideLoading && (
                        <small>{t("live.unavailable")}</small>
                      )}
                    </div>
                    <span className="channel-state">{guide?.current ? t("live.onAir") : t("live.importedState")}</span>
                    <button
                      className="pill-button pill-button-quiet source-action channel-play"
                      type="button"
                      onClick={() => setPlaybackTarget({ kind: "channel", id: channel.id, title: channel.title })}
                    >
                      {t("player.play")}
                    </button>
                  </div>
                  );
                })}
              </div>
            )}
            {!channelsLoading && channels.length < channelTotal && (
              <div className="channel-load-more">
                <button
                  className="pill-button pill-button-quiet source-action"
                  disabled={channelsLoadingMore}
                  onClick={() => void loadMoreChannels()}
                  type="button"
                >
                  {channelsLoadingMore ? t("live.loading") : t("live.loadMore")}
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="settings-view">
            <header className="settings-heading">
              <p className="eyebrow">{t("settings.eyebrow")}</p>
              <h2>{t("settings.title")}</h2>
              <p>{t("settings.description")}</p>
            </header>
            <div className="settings-list">
              <div className="settings-row">
                <div className="settings-copy">
                  <h3>{t("language.label")}</h3>
                  <p>{t("settings.languageDescription")}</p>
                </div>
                <LanguageSwitcher />
              </div>
              <div className="settings-row">
                <div className="settings-copy">
                  <h3>{t("appearance.label")}</h3>
                  <p>{t("settings.themeDescription")}</p>
                </div>
                <ThemeSwitcher />
              </div>
            </div>
          </section>
        )}

        <footer className="workspace-footer">
          <span>Czumio · {t("workspace.platform")}</span>
          <span>{t("footer.sources").replace("{count}", String(enabledSources))} · {t("footer.channels").replace("{count}", String(totalImportedChannels))}</span>
        </footer>
      </section>
      {playbackTarget && (
        <MediaPlayer
          key={playbackTarget.kind + ":" + playbackTarget.id}
          resource={playbackTarget}
          onClose={() => {
            setPlaybackTarget(null);
            setContinueRefresh((value) => value + 1);
          }}
        />
      )}
    </main>
  );
}
