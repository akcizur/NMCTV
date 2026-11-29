import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import {
  decryptMediaSourceSecrets,
  encryptMediaSourceValue,
  MissingSourceEncryptionKeyError,
} from "@/src/lib/source-secrets";
import { buildXtreamApiUrl, parseXtreamCatalogue, parseXtreamCategories } from "@/src/lib/playlist";
import { fetchProviderText, ProviderFetchError } from "@/src/lib/provider-fetch";
import type { ParsedCatalogueItem } from "@/src/lib/playlist";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RouteContext = { params: Promise<{ sourceId: string }> };
type SourceRow = {
  id: string;
  workspace_id: string;
  provider_key: string;
  enabled: boolean;
  secret_ciphertext: string;
};

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function storeCatalogue(
  sourceId: string,
  actorUserId: string,
  movies: ParsedCatalogueItem[],
  series: ParsedCatalogueItem[],
): Promise<void> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      ["catalogue:" + sourceId],
    );

    await client.query(
      "UPDATE media_items SET is_available = false, updated_at = now() " +
      "WHERE source_id = $1 AND media_type IN ('movie', 'series')",
      [sourceId],
    );

    const allItems = [...movies, ...series];
    const batchSize = 100;
    for (let offset = 0; offset < allItems.length; offset += batchSize) {
      const batch = allItems.slice(offset, offset + batchSize);
      const values: unknown[] = [];
      const tuples = batch.map((item) => {
        values.push(
          sourceId,
          "xtream",
          item.externalId,
          item.mediaType,
          item.title,
          JSON.stringify({}),
          item.categoryName,
          item.posterUrl,
          item.overview,
          item.releaseYear,
          item.rating,
        );
        const start = values.length - 11;
        return "(" + Array.from({ length: 11 }, (_, index) => "$" + (start + index + 1)).join(", ") + ", true, now())";
      });

      const inserted = await client.query<{
        id: string;
        external_id: string;
        media_type: "movie" | "series";
      }>(
        "INSERT INTO media_items " +
        "(source_id, provider_key, external_id, media_type, title, metadata, category_name, " +
        "poster_url, overview, release_year, rating, is_available, last_seen_at) VALUES " +
        tuples.join(", ") +
        " ON CONFLICT (source_id, provider_key, external_id, media_type) DO UPDATE SET " +
        "title = EXCLUDED.title, metadata = EXCLUDED.metadata, category_name = EXCLUDED.category_name, " +
        "poster_url = EXCLUDED.poster_url, overview = EXCLUDED.overview, release_year = EXCLUDED.release_year, " +
        "rating = EXCLUDED.rating, is_available = true, last_seen_at = now(), updated_at = now() " +
        "RETURNING id, external_id, media_type",
        values,
      );

      const itemByKey = new Map(
        batch.map((item) => [item.mediaType + ":" + item.externalId, item] as const),
      );
      const secretValues: unknown[] = [];
      const secretTuples: string[] = [];
      for (const row of inserted.rows) {
        if (row.media_type !== "movie") continue;
        const item = itemByKey.get(row.media_type + ":" + row.external_id);
        if (!item?.streamUrl) continue;
        secretValues.push(row.id, encryptMediaSourceValue({ url: item.streamUrl }));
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
      "UPDATE media_items AS episode SET is_available = false, updated_at = now() " +
      "FROM media_items AS series WHERE episode.parent_media_item_id = series.id " +
      "AND episode.media_type = 'episode' AND series.source_id = $1 " +
      "AND series.media_type = 'series' AND series.is_available = false",
      [sourceId],
    );
    await client.query(
      "DELETE FROM media_item_secrets AS secret USING media_items AS item " +
      "WHERE secret.media_item_id = item.id AND item.source_id = $1 " +
      "AND item.media_type = 'movie' AND item.is_available = false",
      [sourceId],
    );
    await client.query(
      "DELETE FROM media_item_secrets AS secret USING media_items AS item " +
      "WHERE secret.media_item_id = item.id AND item.source_id = $1 " +
      "AND item.media_type = 'episode' AND item.is_available = false",
      [sourceId],
    );

    await client.query(
      "UPDATE media_sources SET catalogue_sync_status = 'success', catalogue_last_synced_at = now(), " +
      "catalogue_sync_error = NULL, movie_count = $2, series_count = $3, updated_at = now() " +
      "WHERE id = $1",
      [sourceId, movies.length, series.length],
    );
    await client.query(
      "INSERT INTO audit_events (workspace_id, actor_user_id, event_key, subject_type, subject_id, metadata) " +
      "VALUES ((SELECT workspace_id FROM media_sources WHERE id = $1), $2, " +
      "'media_source.catalogue_synced', 'media_source', $1, $3::jsonb)",
      [sourceId, actorUserId, JSON.stringify({ movies: movies.length, series: series.length })],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function POST(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { sourceId } = await context.params;
  if (!validId(sourceId)) return NextResponse.json({ error: "Source not found." }, { status: 404 });

  const sourceResult = await getDatabasePool().query<SourceRow>(
    "SELECT source.id, source.workspace_id, source.provider_key, source.enabled, " +
    "secret.ciphertext AS secret_ciphertext " +
    "FROM media_sources AS source " +
    "JOIN media_source_secrets AS secret ON secret.media_source_id = source.id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE source.id = $1 AND membership.user_id = $2 " +
    "AND membership.role IN ('owner', 'admin') LIMIT 1",
    [sourceId, user.id],
  );
  const source = sourceResult.rows[0];
  if (!source) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  if (source.provider_key !== "xtream") {
    return NextResponse.json({ error: "Catalogue import currently supports Xtream sources only." }, { status: 409 });
  }
  if (!source.enabled) {
    return NextResponse.json({ error: "Enable this source before importing its catalogue." }, { status: 409 });
  }

  const started = await getDatabasePool().query<{ id: string }>(
    "UPDATE media_sources SET catalogue_last_sync_started_at = now(), catalogue_sync_status = 'pending', " +
    "catalogue_sync_error = NULL, updated_at = now() WHERE id = $1 AND enabled = true " +
    "AND (catalogue_last_sync_started_at IS NULL OR catalogue_last_sync_started_at < now() - interval '60 seconds') " +
    "RETURNING id",
    [source.id],
  );
  if (!started.rows[0]) {
    return NextResponse.json(
      { error: "The catalogue was imported recently. Wait 60 seconds before trying again." },
      { status: 429 },
    );
  }

  try {
    // Validate the encryption key before spending time on provider requests.
    encryptMediaSourceValue({ validation: true });

    let secrets: { serverUrl: string; username: string; password: string };
    try {
      secrets = decryptMediaSourceSecrets<{ serverUrl: string; username: string; password: string }>(source.secret_ciphertext);
      if (typeof secrets.serverUrl !== "string" || typeof secrets.username !== "string" || typeof secrets.password !== "string") {
        throw new Error("The saved Xtream credentials are invalid.");
      }
    } catch (error) {
      if (error instanceof MissingSourceEncryptionKeyError) throw error;
      throw new Error("The saved provider credentials could not be decrypted.");
    }

    const requestAction = async (action: string, maxBytes: number) => {
      const url = buildXtreamApiUrl(secrets.serverUrl, secrets.username, secrets.password, action);
      return fetchProviderText(url, { maxBytes });
    };

    const [movieResponse, seriesResponse, movieCategoryResponse, seriesCategoryResponse] = await Promise.all([
      requestAction("get_vod_streams", 24 * 1024 * 1024),
      requestAction("get_series", 24 * 1024 * 1024),
      requestAction("get_vod_categories", 2 * 1024 * 1024).catch(() => null),
      requestAction("get_series_categories", 2 * 1024 * 1024).catch(() => null),
    ]);

    const readCategories = (response: typeof movieCategoryResponse) => {
      if (!response) return new Map<string, string>();
      try {
        return parseXtreamCategories(response.text);
      } catch {
        return new Map<string, string>();
      }
    };
    const movieCategories = readCategories(movieCategoryResponse);
    const seriesCategories = readCategories(seriesCategoryResponse);
    const movies = parseXtreamCatalogue(movieResponse.text, secrets, "movie", movieCategories);
    const series = parseXtreamCatalogue(seriesResponse.text, secrets, "series", seriesCategories);

    if (movies.length === 0 && series.length === 0) {
      throw new Error("The Xtream provider returned no movies or series to import.");
    }

    await storeCatalogue(source.id, user.id, movies, series);
    return NextResponse.json(
      {
        imported: { movies: movies.length, series: series.length, total: movies.length + series.length },
        message: "Catalogue synchronised.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof ProviderFetchError
      ? error.message
      : error instanceof MissingSourceEncryptionKeyError
        ? "Source encryption is not configured on this server."
        : error instanceof Error
          ? error.message
          : "The catalogue could not be synchronised.";

    await getDatabasePool().query(
      "UPDATE media_sources SET catalogue_sync_status = 'failed', catalogue_sync_error = $2, updated_at = now() " +
      "WHERE id = $1",
      [source.id, message.slice(0, 400)],
    ).catch(() => undefined);

    if (error instanceof MissingSourceEncryptionKeyError) {
      return NextResponse.json({ error: message }, { status: 503 });
    }
    const status = error instanceof ProviderFetchError ? 422 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
