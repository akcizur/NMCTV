export type MediaProviderKey = "m3u" | "xtream";
export type MediaSyncStatus = "pending" | "success" | "failed";

export type MediaSourceSummary = {
  id: string;
  providerKey: MediaProviderKey;
  displayName: string;
  enabled: boolean;
  createdAt: string;
  syncStatus: MediaSyncStatus;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  channelCount: number;
};

export type MediaChannelSummary = {
  id: string;
  sourceId: string;
  sourceName: string;
  title: string;
  groupTitle: string;
};

export type MediaGuideProgramme = {
  channelId: string;
  sourceId: string;
  channelTitle: string;
  groupTitle: string;
  sourceName: string;
  title: string;
  description: string;
  category: string | null;
  startsAt: string;
  endsAt: string;
};

export type MediaSourceSecrets =
  | { url: string }
  | { serverUrl: string; username: string; password: string };

export type ValidatedMediaSourceInput = {
  providerKey: MediaProviderKey;
  displayName: string;
  config: Record<string, string>;
  secrets: MediaSourceSecrets;
};

function requireHttpUrl(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length > 2048) {
    throw new Error(label + " must be a URL shorter than 2048 characters.");
  }

  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid " + label.toLowerCase() + ".");
  }

  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error(label + " must use HTTP or HTTPS.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("Do not put credentials inside the URL.");
  }

  return parsed.toString();
}

export function validateMediaSourceInput(body: Record<string, unknown>): ValidatedMediaSourceInput {
  const providerKey = body.providerKey;
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";

  if (!displayName || displayName.length > 60) {
    throw new Error("Source name must contain between 1 and 60 characters.");
  }

  if (providerKey === "m3u") {
    const url = requireHttpUrl(body.url, "Playlist URL");
    return {
      providerKey,
      displayName,
      config: { playlistType: "m3u" },
      secrets: { url },
    };
  }

  if (providerKey === "xtream") {
    const serverUrl = requireHttpUrl(body.serverUrl, "Server URL");
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username || username.length > 200) {
      throw new Error("Xtream username must contain between 1 and 200 characters.");
    }
    if (!password || password.length > 512) {
      throw new Error("Xtream password must contain between 1 and 512 characters.");
    }

    return {
      providerKey,
      displayName,
      config: {},
      secrets: { serverUrl, username, password },
    };
  }

  throw new Error("Choose a supported source type: M3U or Xtream.");
}

export type MediaCatalogueType = "movie" | "series";

export type MediaCatalogueItem = {
  id: string;
  sourceId: string;
  sourceName: string;
  mediaType: MediaCatalogueType;
  title: string;
  categoryName: string | null;
  posterUrl: string | null;
  overview: string;
  releaseYear: number | null;
  rating: number | null;
  inLibrary: boolean;
  isAvailable: boolean;
};


export type MediaEpisodeSummary = {
  id: string;
  title: string;
  seasonNumber: number;
  episodeNumber: number;
  seasonName: string;
  durationSeconds: number | null;
  overview: string;
  posterUrl: string | null;
  rating: number | null;
  isAvailable: boolean;
};

export type MediaSeriesSeasonSummary = {
  seasonNumber: number;
  name: string;
  episodes: MediaEpisodeSummary[];
};


export type MediaContinueWatchingItem = {
  id: string;
  title: string;
  mediaType: "movie" | "episode";
  posterUrl: string | null;
  overview: string;
  seriesTitle: string | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
  positionSeconds: number;
  durationSeconds: number | null;
  progressPercent: number | null;
  updatedAt: string;
  isAvailable: boolean;
};
