import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import { decryptMediaSourceSecrets, MissingSourceEncryptionKeyError } from "@/src/lib/source-secrets";
import { fetchProviderText, ProviderFetchError } from "@/src/lib/provider-fetch";
import { buildXtreamXmltvUrl, parseM3UPlaylistDocument } from "@/src/lib/playlist";
import { parseXmltv, type ParsedProgramme } from "@/src/lib/xmltv";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RouteContext = { params: Promise<{ sourceId: string }> };
type SourceRow = {
  id: string;
  workspace_id: string;
  provider_key: "m3u" | "xtream";
  enabled: boolean;
  secret_ciphertext: string;
};

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function storeProgrammes(
  sourceId: string,
  actorUserId: string,
  programmes: ParsedProgramme[],
): Promise<number> {
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", ["epg:" + sourceId]);

    const channelResult = await client.query<{ tvg_id: string }>(
      "SELECT DISTINCT tvg_id FROM media_source_channels " +
      "WHERE source_id = $1 AND tvg_id IS NOT NULL AND tvg_id <> ''",
      [sourceId],
    );
    const channelIds = new Set(channelResult.rows.map((row) => row.tvg_id));
    if (channelIds.size === 0) {
      throw new Error("No imported channels have a tvg-id/EPG channel ID. Synchronise the playlist with EPG identifiers first.");
    }

    const matched = programmes.filter((programme) => channelIds.has(programme.channelId));
    if (matched.length === 0) {
      throw new Error("The XMLTV feed does not match any imported channel EPG identifiers.");
    }

    await client.query("DELETE FROM media_source_programmes WHERE source_id = $1", [sourceId]);

    const batchSize = 250;
    for (let offset = 0; offset < matched.length; offset += batchSize) {
      const batch = matched.slice(offset, offset + batchSize);
      const values: unknown[] = [];
      const tuples = batch.map((programme) => {
        values.push(
          sourceId,
          programme.channelId,
          programme.title,
          programme.description,
          programme.category,
          programme.startsAt,
          programme.endsAt,
        );
        const start = values.length - 6;
        return "(" + [1, 2, 3, 4, 5, 6, 7].map((step) => "$" + (start + step)).join(", ") + ")";
      });
      await client.query(
        "INSERT INTO media_source_programmes " +
        "(source_id, epg_channel_id, title, description, category, starts_at, ends_at) VALUES " +
        tuples.join(", ") + " ON CONFLICT DO NOTHING",
        values,
      );
    }

    const countResult = await client.query<{ count: string }>(
      "SELECT count(*)::text AS count FROM media_source_programmes WHERE source_id = $1",
      [sourceId],
    );
    const imported = Number(countResult.rows[0]?.count ?? 0);

    await client.query(
      "UPDATE media_sources SET epg_last_sync_status = 'success', epg_last_synced_at = now(), " +
      "epg_last_sync_error = NULL, programme_count = $2, updated_at = now() WHERE id = $1",
      [sourceId, imported],
    );
    await client.query(
      "INSERT INTO audit_events (workspace_id, actor_user_id, event_key, subject_type, subject_id, metadata) " +
      "VALUES ((SELECT workspace_id FROM media_sources WHERE id = $1), $2, " +
      "'media_source.epg_synced', 'media_source', $1, $3::jsonb)",
      [sourceId, actorUserId, JSON.stringify({ programmeCount: imported })],
    );
    await client.query("COMMIT");
    return imported;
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
    "secret.ciphertext AS secret_ciphertext FROM media_sources AS source " +
    "JOIN media_source_secrets AS secret ON secret.media_source_id = source.id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE source.id = $1 AND membership.user_id = $2 " +
    "AND membership.role IN ('owner', 'admin') LIMIT 1",
    [sourceId, user.id],
  );
  const source = sourceResult.rows[0];
  if (!source) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  if (!source.enabled) {
    return NextResponse.json({ error: "Enable this source before synchronising its EPG." }, { status: 409 });
  }

  const started = await getDatabasePool().query<{ id: string }>(
    "UPDATE media_sources SET epg_last_sync_started_at = now(), epg_last_sync_status = 'pending', " +
    "epg_last_sync_error = NULL, updated_at = now() WHERE id = $1 AND enabled = true " +
    "AND (epg_last_sync_started_at IS NULL OR epg_last_sync_started_at < now() - interval '60 seconds') " +
    "RETURNING id",
    [source.id],
  );
  if (!started.rows[0]) {
    return NextResponse.json(
      { error: "This source's EPG was synchronised recently. Wait 60 seconds before trying again." },
      { status: 429 },
    );
  }

  try {
    const secrets = decryptMediaSourceSecrets<
      { url: string } | { serverUrl: string; username: string; password: string }
    >(source.secret_ciphertext);

    let epgUrl: string;
    if (source.provider_key === "m3u") {
      const playlistSecrets = secrets as { url: string };
      const playlist = await fetchProviderText(playlistSecrets.url, { maxBytes: 16 * 1024 * 1024 });
      const metadata = parseM3UPlaylistDocument(playlist.text);
      if (!metadata.epgUrl) {
        throw new Error("The M3U playlist does not declare url-tvg or x-tvg-url. Configure an XMLTV URL in the provider playlist.");
      }
      epgUrl = metadata.epgUrl;
    } else {
      const xtreamSecrets = secrets as { serverUrl: string; username: string; password: string };
      epgUrl = buildXtreamXmltvUrl(
        xtreamSecrets.serverUrl,
        xtreamSecrets.username,
        xtreamSecrets.password,
      );
    }

    const response = await fetchProviderText(epgUrl, { maxBytes: 32 * 1024 * 1024 });
    const programmes = parseXmltv(response.text);
    const imported = await storeProgrammes(source.id, user.id, programmes);
    return NextResponse.json(
      { imported, message: "EPG synchronised." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof ProviderFetchError
      ? error.message
      : error instanceof MissingSourceEncryptionKeyError
        ? "Source encryption is not configured on this server."
        : error instanceof Error
          ? error.message
          : "The EPG could not be synchronised.";

    await getDatabasePool().query(
      "UPDATE media_sources SET epg_last_sync_status = 'failed', epg_last_sync_error = $2, updated_at = now() " +
      "WHERE id = $1",
      [source.id, message.slice(0, 400)],
    ).catch(() => undefined);

    if (error instanceof MissingSourceEncryptionKeyError) {
      return NextResponse.json({ error: message }, { status: 503 });
    }
    return NextResponse.json(
      { error: message },
      { status: error instanceof ProviderFetchError ? 422 : 502 },
    );
  }
}
