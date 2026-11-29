import "server-only";

import { getDatabasePool } from "@/src/lib/db";
import { decryptMediaSourceValue, encryptMediaSourceValue } from "@/src/lib/source-secrets";

const RESOURCE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const PLAYBACK_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export type PlaybackResourceKind = "media" | "channel";

export type PlaybackTokenPayload = {
  userId: string;
  resourceKind: PlaybackResourceKind;
  resourceId: string;
  url: string;
  expiresAt: number;
};

export type AuthorizedPlaybackResource = {
  id: string;
  title: string;
  ciphertext: string;
  mediaType: "movie" | "episode" | "channel";
  durationSeconds: number | null;
};

export function isResourceId(value: unknown): value is string {
  return typeof value === "string" && RESOURCE_ID_PATTERN.test(value);
}

export function createPlaybackToken(payload: PlaybackTokenPayload): string {
  const validated = validatePlaybackTokenPayload(payload);
  return encryptMediaSourceValue(validated);
}

export function readPlaybackToken(token: string): PlaybackTokenPayload {
  if (!token || token.length > 12_000) {
    throw new Error("The playback token is invalid.");
  }

  const payload = decryptMediaSourceValue<unknown>(token);
  return validatePlaybackTokenPayload(payload);
}

function validatePlaybackTokenPayload(value: unknown): PlaybackTokenPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The playback token is invalid.");
  }

  const payload = value as Record<string, unknown>;
  if (
    typeof payload.userId !== "string" ||
    !isResourceId(payload.userId) ||
    (payload.resourceKind !== "media" && payload.resourceKind !== "channel") ||
    !isResourceId(payload.resourceId) ||
    typeof payload.url !== "string" ||
    payload.url.length < 8 ||
    payload.url.length > 4096 ||
    typeof payload.expiresAt !== "number" ||
    !Number.isSafeInteger(payload.expiresAt)
  ) {
    throw new Error("The playback token is invalid.");
  }

  let url: URL;
  try {
    url = new URL(payload.url);
  } catch {
    throw new Error("The playback token is invalid.");
  }
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new Error("The playback token is invalid.");
  }

  return {
    userId: payload.userId,
    resourceKind: payload.resourceKind,
    resourceId: payload.resourceId,
    url: url.toString(),
    expiresAt: payload.expiresAt,
  };
}

export async function findAuthorizedPlaybackResource(
  kind: PlaybackResourceKind,
  resourceId: string,
  userId: string,
): Promise<AuthorizedPlaybackResource | null> {
  if (!isResourceId(resourceId) || !isResourceId(userId)) return null;

  if (kind === "channel") {
    const result = await getDatabasePool().query<{
      id: string;
      title: string;
      ciphertext: string;
    }>(
      "SELECT channel.id, channel.title, channel.stream_url_ciphertext AS ciphertext " +
      "FROM media_source_channels AS channel " +
      "JOIN media_sources AS source ON source.id = channel.source_id " +
      "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
      "WHERE channel.id = $1 AND membership.user_id = $2 AND source.enabled = true LIMIT 1",
      [resourceId, userId],
    );
    const row = result.rows[0];
    return row
      ? { ...row, mediaType: "channel", durationSeconds: null }
      : null;
  }

  const result = await getDatabasePool().query<{
    id: string;
    title: string;
    media_type: "movie" | "episode";
    duration_seconds: number | null;
    ciphertext: string;
  }>(
    "SELECT item.id, item.title, item.media_type, item.duration_seconds, secret.ciphertext " +
    "FROM media_items AS item " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "JOIN media_item_secrets AS secret ON secret.media_item_id = item.id " +
    "LEFT JOIN media_items AS parent ON parent.id = item.parent_media_item_id " +
    "WHERE item.id = $1 AND item.media_type IN ('movie', 'episode') " +
    "AND item.is_available = true AND source.enabled = true AND membership.user_id = $2 " +
    "AND (item.media_type = 'movie' OR (" +
    "parent.id IS NOT NULL AND parent.media_type = 'series' AND parent.source_id = item.source_id " +
    "AND parent.is_available = true)) LIMIT 1",
    [resourceId, userId],
  );
  const row = result.rows[0];
  return row
    ? {
      id: row.id,
      title: row.title,
      ciphertext: row.ciphertext,
      mediaType: row.media_type,
      durationSeconds: row.duration_seconds,
    }
    : null;
}

export function getPlaybackProxyUrl(token: string): string {
  return "/api/playback/stream?token=" + encodeURIComponent(token);
}

export function isHlsStreamUrl(value: string): boolean {
  try {
    return /\.(?:m3u8?|m3u)$/i.test(new URL(value).pathname);
  } catch {
    return false;
  }
}
