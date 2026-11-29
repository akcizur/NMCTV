import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import {
  buildXtreamSeriesInfoUrl,
  parseXtreamSeriesEpisodes,
  type ParsedSeriesEpisode,
} from "@/src/lib/playlist";
import {
  decryptMediaSourceSecrets,
  encryptMediaSourceValue,
  MissingSourceEncryptionKeyError,
} from "@/src/lib/source-secrets";
import { fetchProviderText, ProviderFetchError } from "@/src/lib/provider-fetch";
import type { MediaEpisodeSummary, MediaSeriesSeasonSummary } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RouteContext = { params: Promise<{ mediaItemId: string }> };
type SeriesRow = {
  id: string;
  source_id: string;
  external_id: string;
  title: string;
  provider_key: string;
  source_enabled: boolean;
  is_available: boolean;
  episodes_sync_status: "pending" | "success" | "failed";
  episodes_last_synced_at: Date | string | null;
  secret_ciphertext?: string;
};

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function findSeries(mediaItemId: string, userId: string) {
  return getDatabasePool().query<SeriesRow>(
    "SELECT item.id, item.source_id, item.external_id, item.title, item.is_available, " +
    "item.episodes_sync_status, item.episodes_last_synced_at, source.provider_key, " +
    "source.enabled AS source_enabled " +
    "FROM media_items AS item " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE item.id = $1 AND item.media_type = 'series' AND membership.user_id = $2 LIMIT 1",
    [mediaItemId, userId],
  );
}

function groupEpisodes(
  rows: Array<{
    id: string;
    title: string;
    season_number: number | null;
    episode_number: string | null;
    season_name: string | null;
    duration_seconds: number | null;
    overview: string;
    poster_url: string | null;
    rating: string | null;
    is_available: boolean;
  }>,
  seriesAvailable: boolean,
): MediaSeriesSeasonSummary[] {
  const groups = new Map<number, MediaSeriesSeasonSummary>();
  for (const row of rows) {
    const seasonNumber = row.season_number ?? 0;
    let group = groups.get(seasonNumber);
    if (!group) {
      group = {
        seasonNumber,
        name: row.season_name || (seasonNumber === 0 ? "Specials" : "Season " + seasonNumber),
        episodes: [],
      };
      groups.set(seasonNumber, group);
    }
    const episode: MediaEpisodeSummary = {
      id: row.id,
      title: row.title,
      seasonNumber,
      episodeNumber: Number(row.episode_number ?? 0),
      seasonName: group.name,
      durationSeconds: row.duration_seconds,
      overview: row.overview,
      posterUrl: row.poster_url,
      rating: row.rating === null ? null : Number(row.rating),
      isAvailable: row.is_available && seriesAvailable,
    };
    group.episodes.push(episode);
  }
  return [...groups.values()].sort((a, b) => a.seasonNumber - b.seasonNumber);
}

async function storeEpisodes(
  series: SeriesRow,
  actorUserId: string,
  episodes: ParsedSeriesEpisode[],
): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      ["series-episodes:" + series.id],
    );
    await client.query(
      "UPDATE media_items SET is_available = false, updated_at = now() " +
      "WHERE parent_media_item_id = $1 AND media_type = 'episode'",
      [series.id],
    );

    const batchSize = 100;
    for (let offset = 0; offset < episodes.length; offset += batchSize) {
      const batch = episodes.slice(offset, offset + batchSize);
      const values: unknown[] = [];
      const tuples = batch.map((episode) => {
        values.push(
          series.source_id,
          "xtream",
          episode.externalId,
          "episode",
          episode.title,
          JSON.stringify({}),
          episode.posterUrl,
          episode.overview,
          episode.rating,
          series.id,
          episode.seasonNumber,
          episode.episodeNumber,
          episode.seasonName,
          episode.durationSeconds,
        );
        const start = values.length - 14;
        return "(" + Array.from({ length: 14 }, (_, index) => "$" + (start + index + 1)).join(", ") + ", true, now())";
      });
      const upserted = await client.query<{ id: string; external_id: string }>(
        "INSERT INTO media_items " +
        "(source_id, provider_key, external_id, media_type, title, metadata, poster_url, overview, rating, " +
        "parent_media_item_id, season_number, episode_number, season_name, duration_seconds, is_available, last_seen_at) " +
        "VALUES " + tuples.join(", ") +
        " ON CONFLICT (source_id, provider_key, external_id, media_type) DO UPDATE SET " +
        "title = EXCLUDED.title, metadata = EXCLUDED.metadata, poster_url = EXCLUDED.poster_url, " +
        "overview = EXCLUDED.overview, rating = EXCLUDED.rating, parent_media_item_id = EXCLUDED.parent_media_item_id, " +
        "season_number = EXCLUDED.season_number, episode_number = EXCLUDED.episode_number, " +
        "season_name = EXCLUDED.season_name, duration_seconds = EXCLUDED.duration_seconds, " +
        "is_available = true, last_seen_at = now(), updated_at = now() RETURNING id, external_id",
        values,
      );

      const episodeById = new Map(batch.map((episode) => [episode.externalId, episode] as const));
      const secretValues: unknown[] = [];
      const secretTuples: string[] = [];
      for (const row of upserted.rows) {
        const episode = episodeById.get(row.external_id);
        if (!episode) continue;
        secretValues.push(row.id, encryptMediaSourceValue({ url: episode.streamUrl }));
        const start = secretValues.length - 2;
        secretTuples.push("($" + (start + 1) + ", $" + (start + 2) + ")");
      }
      if (secretTuples.length > 0) {
        await client.query(
          "INSERT INTO media_item_secrets (media_item_id, ciphertext) VALUES " +
          secretTuples.join(", ") +
          " ON CONFLICT (media_item_id) DO UPDATE SET ciphertext = EXCLUDED.ciphertext, updated_at = now()",
          secretValues,
        );
      }
    }

    await client.query(
      "DELETE FROM media_item_secrets AS secret USING media_items AS item " +
      "WHERE secret.media_item_id = item.id AND item.parent_media_item_id = $1 " +
      "AND item.media_type = 'episode' AND item.is_available = false",
      [series.id],
    );
    await client.query(
      "UPDATE media_items SET episodes_sync_status = 'success', episodes_last_synced_at = now(), " +
      "episodes_sync_error = NULL, updated_at = now() WHERE id = $1",
      [series.id],
    );
    await client.query(
      "INSERT INTO audit_events (workspace_id, actor_user_id, event_key, subject_type, subject_id, metadata) " +
      "VALUES ((SELECT workspace_id FROM media_sources WHERE id = $1), $2, " +
      "'media_series.episodes_synced', 'media_item', $3, $4::jsonb)",
      [series.source_id, actorUserId, series.id, JSON.stringify({ episodes: episodes.length })],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { mediaItemId } = await context.params;
  if (!validId(mediaItemId)) return NextResponse.json({ error: "Series not found." }, { status: 404 });

  const seriesResult = await findSeries(mediaItemId, user.id);
  const series = seriesResult.rows[0];
  if (!series) return NextResponse.json({ error: "Series not found." }, { status: 404 });

  const result = await getDatabasePool().query<{
    id: string;
    title: string;
    season_number: number | null;
    episode_number: string | null;
    season_name: string | null;
    duration_seconds: number | null;
    overview: string;
    poster_url: string | null;
    rating: string | null;
    is_available: boolean;
  }>(
    "SELECT id, title, season_number, episode_number::text AS episode_number, season_name, " +
    "duration_seconds, overview, poster_url, rating::text AS rating, is_available " +
    "FROM media_items WHERE parent_media_item_id = $1 AND media_type = 'episode' " +
    "ORDER BY season_number NULLS FIRST, episode_number NULLS FIRST, title",
    [series.id],
  );
  const seriesAvailable = series.is_available && series.source_enabled;
  const seasons = groupEpisodes(result.rows, seriesAvailable);
  return NextResponse.json({
    series: { id: series.id, title: series.title, isAvailable: seriesAvailable },
    seasons,
    total: result.rows.length,
    syncStatus: series.episodes_sync_status,
    lastSyncedAt: series.episodes_last_synced_at,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { mediaItemId } = await context.params;
  if (!validId(mediaItemId)) return NextResponse.json({ error: "Series not found." }, { status: 404 });

  const sourceResult = await getDatabasePool().query<SeriesRow>(
    "SELECT item.id, item.source_id, item.external_id, item.title, item.is_available, " +
    "item.episodes_sync_status, item.episodes_last_synced_at, source.provider_key, " +
    "source.enabled AS source_enabled, secret.ciphertext AS secret_ciphertext " +
    "FROM media_items AS item " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN media_source_secrets AS secret ON secret.media_source_id = source.id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE item.id = $1 AND item.media_type = 'series' AND membership.user_id = $2 LIMIT 1",
    [mediaItemId, user.id],
  );
  const series = sourceResult.rows[0];
  if (!series) return NextResponse.json({ error: "Series not found." }, { status: 404 });
  if (series.provider_key !== "xtream") {
    return NextResponse.json({ error: "Episode import currently supports Xtream sources only." }, { status: 409 });
  }
  if (!series.source_enabled || !series.is_available) {
    return NextResponse.json({ error: "Enable the source before importing episodes." }, { status: 409 });
  }

  const started = await getDatabasePool().query<{ id: string }>(
    "UPDATE media_items SET episodes_last_sync_started_at = now(), episodes_sync_status = 'pending', " +
    "episodes_sync_error = NULL, updated_at = now() WHERE id = $1 AND media_type = 'series' " +
    "AND (episodes_last_sync_started_at IS NULL OR episodes_last_sync_started_at < now() - interval '60 seconds') " +
    "RETURNING id",
    [series.id],
  );
  if (!started.rows[0]) {
    return NextResponse.json(
      { error: "Series episodes were checked recently. Wait 60 seconds before trying again." },
      { status: 429 },
    );
  }

  try {
    encryptMediaSourceValue({ validation: true });
    const secrets = decryptMediaSourceSecrets<{ serverUrl: string; username: string; password: string }>(
      series.secret_ciphertext!,
    );
    if (
      typeof secrets.serverUrl !== "string" ||
      typeof secrets.username !== "string" ||
      typeof secrets.password !== "string"
    ) {
      throw new Error("The saved Xtream credentials are invalid.");
    }

    const providerUrl = buildXtreamSeriesInfoUrl(
      secrets.serverUrl,
      secrets.username,
      secrets.password,
      series.external_id,
    );
    const providerResponse = await fetchProviderText(providerUrl, { maxBytes: 32 * 1024 * 1024 });
    const episodes = parseXtreamSeriesEpisodes(providerResponse.text, secrets);
    await storeEpisodes(series, user.id, episodes);
    return NextResponse.json(
      { imported: { episodes: episodes.length }, message: "Series episodes synchronised." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof ProviderFetchError
      ? error.message
      : error instanceof MissingSourceEncryptionKeyError
        ? "Source encryption is not configured on this server."
        : error instanceof Error
          ? error.message
          : "Series episodes could not be synchronised.";
    await getDatabasePool().query(
      "UPDATE media_items SET episodes_sync_status = 'failed', episodes_sync_error = $2, updated_at = now() " +
      "WHERE id = $1",
      [series.id, message.slice(0, 400)],
    ).catch(() => undefined);

    if (error instanceof MissingSourceEncryptionKeyError) {
      return NextResponse.json({ error: message }, { status: 503 });
    }
    return NextResponse.json({ error: message }, { status: error instanceof ProviderFetchError ? 422 : 502 });
  }
}
