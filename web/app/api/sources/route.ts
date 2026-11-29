import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import {
  MissingSourceEncryptionKeyError,
  encryptMediaSourceSecrets,
} from "@/src/lib/source-secrets";
import { validateMediaSourceInput, type MediaSourceSummary } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";

type SourceRow = {
  id: string;
  provider_key: "m3u" | "xtream";
  display_name: string;
  enabled: boolean;
  created_at: Date;
  last_sync_status: "pending" | "success" | "failed";
  last_synced_at: Date | null;
  last_sync_error: string | null;
  channel_count: number;
};

function toSummary(row: SourceRow): MediaSourceSummary {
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

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const result = await getDatabasePool().query<SourceRow>(
    "SELECT DISTINCT source.id, source.provider_key, source.display_name, source.enabled, source.created_at, " +
    "source.last_sync_status, source.last_synced_at, source.last_sync_error, source.channel_count " +
    "FROM media_sources AS source " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE membership.user_id = $1 " +
    "ORDER BY source.created_at DESC",
    [user.id],
  );

  return NextResponse.json(
    { sources: result.rows.map(toSummary) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Expected a JSON request." }, { status: 415 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  let input;
  let ciphertext: string;
  try {
    input = validateMediaSourceInput(body);
    ciphertext = encryptMediaSourceSecrets(input.secrets);
  } catch (error) {
    if (error instanceof MissingSourceEncryptionKeyError) {
      return NextResponse.json({ error: "Source encryption is not configured on this server." }, { status: 503 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid source configuration." },
      { status: 400 },
    );
  }

  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    const workspace = await client.query<{ id: string }>(
      "SELECT workspace.id " +
      "FROM workspaces AS workspace " +
      "JOIN workspace_memberships AS membership ON membership.workspace_id = workspace.id " +
      "WHERE membership.user_id = $1 " +
      "ORDER BY (workspace.owner_user_id = $1) DESC, workspace.created_at ASC " +
      "LIMIT 1",
      [user.id],
    );
    if (!workspace.rows[0]) {
      return NextResponse.json({ error: "No workspace is available for this account." }, { status: 409 });
    }

    await client.query("BEGIN");
    const inserted = await client.query<SourceRow>(
      "INSERT INTO media_sources (workspace_id, created_by, provider_key, display_name, config) " +
      "VALUES ($1, $2, $3, $4, $5::jsonb) " +
      "RETURNING id, provider_key, display_name, enabled, created_at, last_sync_status, " +
      "last_synced_at, last_sync_error, channel_count",
      [
        workspace.rows[0].id,
        user.id,
        input.providerKey,
        input.displayName,
        JSON.stringify(input.config),
      ],
    );
    await client.query(
      "INSERT INTO media_source_secrets (media_source_id, ciphertext) VALUES ($1, $2)",
      [inserted.rows[0].id, ciphertext],
    );
    await client.query(
      "INSERT INTO audit_events (workspace_id, actor_user_id, event_key, subject_type, subject_id, metadata) " +
      "VALUES ($1, $2, 'media_source.created', 'media_source', $3, $4::jsonb)",
      [workspace.rows[0].id, user.id, inserted.rows[0].id, JSON.stringify({ providerKey: input.providerKey })],
    );
    await client.query("COMMIT");

    return NextResponse.json({ source: toSummary(inserted.rows[0]) }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("NMCTV media source creation failed", error);
    return NextResponse.json({ error: "The media source could not be saved." }, { status: 503 });
  } finally {
    client.release();
  }
}
