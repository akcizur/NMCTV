import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import {
  decryptMediaSourceSecrets,
  encryptMediaSourceValue,
  MissingSourceEncryptionKeyError,
} from "@/src/lib/source-secrets";
import { fetchProviderText, ProviderFetchError } from "@/src/lib/provider-fetch";
import {
  buildXtreamApiUrl,
  parseM3UPlaylistDocument,
  parseXtreamLiveStreams,
  type ParsedChannel,
} from "@/src/lib/playlist";
import type { MediaSourceSummary, MediaSyncStatus } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RouteContext = { params: Promise<{ sourceId: string }> };
type SourceRow = {
  id: string;
  workspace_id: string;
  provider_key: "m3u" | "xtream";
  display_name: string;
  enabled: boolean;
  secret_ciphertext: string;
};
type SourceStatusRow = {
  id: string;
  provider_key: "m3u" | "xtream";
  display_name: string;
  enabled: boolean;
  created_at: Date;
  last_sync_status: MediaSyncStatus;
  last_synced_at: Date | null;
  last_sync_error: string | null;
  channel_count: number;
};

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function toSummary(row: SourceStatusRow): MediaSourceSummary {
  return {
    id: row.id,
    providerKey: row.provider_key,
    displayName: row.display_name,
    enabled: row.enabled,
    createdAt: new Date(row.created_at).toISOString(),
    syncStatus: row.last_sync_status,
    lastSyncedAt: row.last_synced_at ? new Date(row.last_synced_at).toISOString() : null,
    lastSyncError: row.last_sync_error,
    channelCount: Number(row.channel_count),
  };
}

async function importChannels(sourceId: string, actorUserId: string, channels: ParsedChannel[]) {
  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [sourceId]);
    await client.query("DELETE FROM media_source_channels WHERE source_id = $1", [sourceId]);
    await client.query("DELETE FROM media_source_programmes WHERE source_id = $1", [sourceId]);

    const batchSize = 100;
    for (let offset = 0; offset < channels.length; offset += batchSize) {
      const batch = channels.slice(offset, offset + batchSize);
      const values: unknown[] = [];
      const tuples = batch.map((channel) => {
        values.push(
          sourceId,
          channel.externalId,
          channel.title,
          channel.groupTitle,
          channel.tvgId,
          encryptMediaSourceValue({ url: channel.streamUrl }),
        );
        const start = values.length - 6;
        return "(" + [1, 2, 3, 4, 5, 6].map((step) => "$" + (start + step)).join(", ") + ")";
      });

      await client.query(
        "INSERT INTO media_source_channels " +
        "(source_id, external_id, title, group_title, tvg_id, stream_url_ciphertext) VALUES " +
        tuples.join(", "),
        values,
      );
    }

    const updated = await client.query<SourceStatusRow>(
      "UPDATE media_sources SET last_sync_status = 'success', last_synced_at = now(), " +
      "last_sync_error = NULL, channel_count = $2, epg_last_sync_status = 'pending', " +
      "epg_last_synced_at = NULL, epg_last_sync_error = NULL, programme_count = 0, updated_at = now() " +
      "WHERE id = $1 " +
      "RETURNING id, provider_key, display_name, enabled, created_at, last_sync_status, " +
      "last_synced_at, last_sync_error, channel_count",
      [sourceId, channels.length],
    );
    await client.query(
      "INSERT INTO audit_events (workspace_id, actor_user_id, event_key, subject_type, subject_id, metadata) " +
      "VALUES ((SELECT workspace_id FROM media_sources WHERE id = $1), $2, " +
      "'media_source.synced', 'media_source', $1, $3::jsonb)",
      [sourceId, actorUserId, JSON.stringify({ channelCount: channels.length })],
    );
    await client.query("COMMIT");
    return updated.rows[0];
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
    "SELECT source.id, source.workspace_id, source.provider_key, source.display_name, " +
    "source.enabled, secret.ciphertext AS secret_ciphertext " +
    "FROM media_sources AS source " +
    "JOIN media_source_secrets AS secret ON secret.media_source_id = source.id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE source.id = $1 AND membership.user_id = $2 " +
    "AND membership.role IN ('owner', 'admin') LIMIT 1",
    [sourceId, user.id],
  );
  const source = sourceResult.rows[0];
  if (!source) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  if (!source.enabled) {
    return NextResponse.json({ error: "Enable this source before synchronising it." }, { status: 409 });
  }

  const started = await getDatabasePool().query<{ id: string }>(
    "UPDATE media_sources SET last_sync_started_at = now(), last_sync_status = 'pending', " +
    "last_sync_error = NULL, updated_at = now() " +
    "WHERE id = $1 AND enabled = true " +
    "AND (last_sync_started_at IS NULL OR last_sync_started_at < now() - interval '60 seconds') " +
    "RETURNING id",
    [source.id],
  );
  if (!started.rows[0]) {
    return NextResponse.json(
      { error: "This source was synchronised recently. Wait 60 seconds before trying again." },
      { status: 429 },
    );
  }

  try {
    let secrets: { url: string } | { serverUrl: string; username: string; password: string };
    try {
      secrets = decryptMediaSourceSecrets(source.secret_ciphertext);
    } catch (error) {
      if (error instanceof MissingSourceEncryptionKeyError) throw error;
      throw new Error("The saved provider credentials could not be decrypted.");
    }

    let channels: ParsedChannel[];
    if (source.provider_key === "m3u") {
      const playlistSecrets = secrets as { url: string };
      const response = await fetchProviderText(playlistSecrets.url, { maxBytes: 16 * 1024 * 1024 });
      channels = parseM3UPlaylistDocument(response.text).channels;
    } else {
      const xtreamSecrets = secrets as { serverUrl: string; username: string; password: string };
      const apiUrl = buildXtreamApiUrl(
        xtreamSecrets.serverUrl,
        xtreamSecrets.username,
        xtreamSecrets.password,
        "get_live_streams",
      );
      const response = await fetchProviderText(apiUrl, { maxBytes: 20 * 1024 * 1024 });
      channels = parseXtreamLiveStreams(response.text, xtreamSecrets);
    }

    if (channels.length > 5_000) {
      throw new Error("The provider exceeds the 5,000 channel import limit.");
    }

    const updated = await importChannels(source.id, user.id, channels);
    return NextResponse.json(
      {
        source: toSummary(updated),
        imported: channels.length,
        message: "Channel list synchronised.",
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
          : "The source could not be synchronised.";

    await getDatabasePool().query(
      "UPDATE media_sources SET last_sync_status = 'failed', last_sync_error = $2, updated_at = now() " +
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
