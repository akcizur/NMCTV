import { createHash } from "node:crypto";
type XtreamSecrets = { serverUrl: string; username: string; password: string };

export type ParsedChannel = {
  externalId: string;
  title: string;
  groupTitle: string;
  tvgId: string | null;
  streamUrl: string;
};

export const MAX_IMPORTED_CHANNELS = 5_000;

function cleanText(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return cleaned ? cleaned.slice(0, maxLength) : fallback;
}

function streamUrl(value: string): string | null {
  if (value.length > 4_096) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function stableId(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function findExtinfComma(line: string): number {
  let quote: "\"" | "'" | null = null;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === "\"" || character === "'") {
      quote = character;
    } else if (character === ",") {
      return index;
    }
  }
  return -1;
}

function parseExtinf(line: string) {
  const comma = findExtinfComma(line);
  const titlePart = comma >= 0 ? line.slice(comma + 1).trim() : "";
  const attributesPart = comma >= 0 ? line.slice(0, comma) : line;
  const attributes: Record<string, string> = {};
  const matcher = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s,]+))/g;
  for (const match of attributesPart.matchAll(matcher)) {
    attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }

  return {
    title: cleanText(titlePart || attributes["tvg-name"], "Untitled channel", 300),
    groupTitle: cleanText(attributes["group-title"], "Uncategorised", 160),
    tvgId: cleanText(attributes["tvg-id"], "", 200) || null,
    identity: cleanText(attributes["tvg-id"] || attributes["tvg-name"] || titlePart, "channel", 300),
  };
}

export type ParsedM3UPlaylist = {
  channels: ParsedChannel[];
  epgUrl: string | null;
};

function parseM3UEpgUrl(header: string): string | null {
  const matcher = /(?:^|\s)(?:url-tvg|x-tvg-url|tvg-url)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s,]+))/i;
  const match = header.match(matcher);
  const candidate = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
  if (!candidate || candidate.length > 2_048) return null;
  try {
    const url = new URL(candidate);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function parseM3UPlaylistDocument(text: string): ParsedM3UPlaylist {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const channels: ParsedChannel[] = [];
  const identities = new Map<string, number>();
  let pending: ReturnType<typeof parseExtinf> | null = null;
  let epgUrl: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("#EXTM3U")) {
      epgUrl ??= parseM3UEpgUrl(line);
      continue;
    }
    if (line.startsWith("#EXTINF:")) {
      pending = parseExtinf(line);
      continue;
    }
    if (line.startsWith("#") || !pending) continue;

    const url = streamUrl(line);
    if (url) {
      const identityKey = pending.identity + "\u0000" + pending.groupTitle;
      const duplicate = identities.get(identityKey) ?? 0;
      identities.set(identityKey, duplicate + 1);
      const externalId = stableId(identityKey + "\u0000" + duplicate);
      channels.push({
        externalId,
        title: pending.title,
        groupTitle: pending.groupTitle,
        tvgId: pending.tvgId,
        streamUrl: url,
      });
      if (channels.length > MAX_IMPORTED_CHANNELS) {
        throw new Error("The playlist exceeds the " + MAX_IMPORTED_CHANNELS + " channel limit.");
      }
    }
    pending = null;
  }

  if (channels.length === 0) {
    throw new Error("No supported HTTP or HTTPS channels were found in this playlist.");
  }

  return { channels, epgUrl };
}

export function parseM3UPlaylist(text: string): ParsedChannel[] {
  return parseM3UPlaylistDocument(text).channels;
}

export function buildXtreamApiUrl(
  serverUrl: string,
  username: string,
  password: string,
  action: string,
): string {
  const base = new URL(serverUrl);
  const path = base.pathname.replace(/\/+$/, "");
  base.pathname = path + "/player_api.php";
  base.search = "";
  base.searchParams.set("username", username);
  base.searchParams.set("password", password);
  base.searchParams.set("action", action);
  return base.toString();
}

export function buildXtreamXmltvUrl(
  serverUrl: string,
  username: string,
  password: string,
): string {
  const base = new URL(serverUrl);
  const path = base.pathname.replace(/\/+$/, "");
  base.pathname = path + "/xmltv.php";
  base.search = "";
  base.searchParams.set("username", username);
  base.searchParams.set("password", password);
  return base.toString();
}

export function parseXtreamLiveStreams(
  text: string,
  secrets: XtreamSecrets,
): ParsedChannel[] {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("The Xtream provider returned invalid JSON.");
  }
  if (!Array.isArray(payload)) {
    throw new Error("The Xtream provider did not return a live channel list.");
  }
  if (payload.length > MAX_IMPORTED_CHANNELS) {
    throw new Error("The Xtream provider exceeds the " + MAX_IMPORTED_CHANNELS + " channel limit.");
  }

  const seen = new Set<string>();
  const channels: ParsedChannel[] = [];
  const base = new URL(secrets.serverUrl);

  for (const item of payload) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const streamId = row.stream_id;
    if (
      (typeof streamId !== "string" && typeof streamId !== "number") ||
      !String(streamId).trim() ||
      typeof row.name !== "string"
    ) continue;

    const externalId = String(streamId).slice(0, 160);
    if (seen.has(externalId)) continue;
    seen.add(externalId);

    const extension = typeof row.container_extension === "string" &&
      /^[a-z0-9]{1,8}$/i.test(row.container_extension)
      ? row.container_extension.toLowerCase()
      : "ts";
    const stream = new URL(base.toString());
    const prefix = base.pathname.replace(/\/+$/, "");
    stream.pathname = prefix + "/live/" +
      encodeURIComponent(secrets.username) + "/" +
      encodeURIComponent(secrets.password) + "/" +
      encodeURIComponent(externalId) + "." + extension;
    stream.search = "";

    channels.push({
      externalId,
      title: cleanText(row.name, "Untitled channel", 300),
      groupTitle: cleanText(
        row.category_name ?? row.category_id,
        "Live TV",
        160,
      ),
      tvgId: cleanText(row.epg_channel_id, "", 200) || null,
      streamUrl: stream.toString(),
    });
  }

  if (channels.length === 0) {
    throw new Error("No live channels were returned by the Xtream provider.");
  }
  return channels;
}


export type CatalogueMediaType = "movie" | "series";

export type ParsedCatalogueItem = {
  externalId: string;
  mediaType: CatalogueMediaType;
  title: string;
  categoryName: string | null;
  posterUrl: string | null;
  overview: string;
  releaseYear: number | null;
  rating: number | null;
  streamUrl: string | null;
};

export const MAX_IMPORTED_CATALOGUE_ITEMS = 5_000;

function safePosterUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2_048) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function catalogueYear(value: unknown): number | null {
  const match = String(value ?? "").match(/(?:^|\D)((?:18|19|20|21)\d{2})(?:\D|$)/);
  if (!match) return null;
  const year = Number(match[1]);
  return year >= 1888 && year <= 2150 ? year : null;
}

function catalogueRating(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const rating = Number(value);
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) return null;
  return Math.round(rating * 100) / 100;
}

function createXtreamMovieUrl(
  secrets: XtreamSecrets,
  externalId: string,
  extension: string,
): string {
  const url = new URL(secrets.serverUrl);
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path + "/movie/" +
    encodeURIComponent(secrets.username) + "/" +
    encodeURIComponent(secrets.password) + "/" +
    encodeURIComponent(externalId) + "." + extension;
  url.search = "";
  url.hash = "";
  return url.toString();
}

function parseXtreamCategories(text: string): Map<string, string> {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("The Xtream provider returned invalid category JSON.");
  }
  if (!Array.isArray(payload) || payload.length > 2_000) {
    throw new Error("The Xtream provider returned an invalid category list.");
  }

  const categories = new Map<string, string>();
  for (const item of payload) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = row.category_id;
    const name = cleanText(row.category_name, "", 160);
    if ((typeof id === "string" || typeof id === "number") && String(id).length <= 80 && name) {
      categories.set(String(id), name);
    }
  }
  return categories;
}

export function parseXtreamCatalogue(
  text: string,
  secrets: XtreamSecrets,
  mediaType: CatalogueMediaType,
  categories: ReadonlyMap<string, string> = new Map(),
): ParsedCatalogueItem[] {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("The Xtream provider returned invalid catalogue JSON.");
  }
  if (!Array.isArray(payload)) {
    throw new Error("The Xtream provider did not return a catalogue list.");
  }
  if (payload.length > MAX_IMPORTED_CATALOGUE_ITEMS) {
    throw new Error("The Xtream provider exceeds the " + MAX_IMPORTED_CATALOGUE_ITEMS + " catalogue item limit.");
  }

  const seen = new Set<string>();
  const items: ParsedCatalogueItem[] = [];
  for (const item of payload) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const rawId = mediaType === "movie"
      ? row.stream_id ?? row.id
      : row.series_id ?? row.id;
    if (
      (typeof rawId !== "string" && typeof rawId !== "number") ||
      !/^\d{1,20}$/.test(String(rawId)) ||
      typeof row.name !== "string"
    ) continue;

    const externalId = String(rawId);
    if (seen.has(externalId)) continue;
    seen.add(externalId);

    const rawCategoryId = row.category_id;
    const categoryId = typeof rawCategoryId === "string" || typeof rawCategoryId === "number"
      ? String(rawCategoryId)
      : "";
    const categoryName = categories.get(categoryId) ??
      cleanText(row.category_name, "", 160) ||
      (categoryId ? "Category " + categoryId : null);

    const extension = typeof row.container_extension === "string" &&
      /^[a-z0-9]{1,8}$/i.test(row.container_extension)
      ? row.container_extension.toLowerCase()
      : "mp4";

    items.push({
      externalId,
      mediaType,
      title: cleanText(row.name, "Untitled", 300),
      categoryName: categoryName || null,
      posterUrl: safePosterUrl(mediaType === "movie"
        ? row.stream_icon ?? row.cover
        : row.cover ?? row.stream_icon),
      overview: cleanText(row.plot ?? row.overview, "", 4_000),
      releaseYear: catalogueYear(row.year ?? row.releaseDate ?? row.release_date),
      rating: catalogueRating(row.rating ?? row.rating_imdb),
      streamUrl: mediaType === "movie"
        ? createXtreamMovieUrl(secrets, externalId, extension)
        : null,
    });
  }

  return items;
}

export { parseXtreamCategories };
