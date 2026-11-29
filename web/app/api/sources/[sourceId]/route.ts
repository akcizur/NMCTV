import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import type { MediaSourceSummary } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ sourceId: string }> };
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

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Expected a JSON request." }, { status: 415 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { sourceId } = await context.params;
  if (!validId(sourceId)) return NextResponse.json({ error: "Source not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const assignments: string[] = [];
  const values: unknown[] = [];
  if (body.displayName !== undefined) {
    const name = typeof body.displayName === "string" ? body.displayName.trim() : "";
    if (!name || name.length > 60) {
      return NextResponse.json({ error: "Source name must contain between 1 and 60 characters." }, { status: 400 });
    }
    values.push(name);
    assignments.push("display_name = $" + values.length);
  }
  if (body.enabled !== undefined) {
    if (typeof body.enabled !== "boolean") {
      return NextResponse.json({ error: "Enabled must be a boolean." }, { status: 400 });
    }
    values.push(body.enabled);
    assignments.push("enabled = $" + values.length);
  }
  if (assignments.length === 0) {
    return NextResponse.json({ error: "No supported changes were provided." }, { status: 400 });
  }

  values.push(sourceId, user.id);
  const result = await getDatabasePool().query<SourceRow>(
    "UPDATE media_sources AS source SET " + assignments.join(", ") + ", updated_at = now() " +
    "WHERE source.id = $" + (values.length - 1) + " " +
    "AND EXISTS (SELECT 1 FROM workspace_memberships AS membership " +
    "WHERE membership.workspace_id = source.workspace_id AND membership.user_id = $" + values.length +
    " AND membership.role IN ('owner', 'admin')) " +
    "RETURNING source.id, source.provider_key, source.display_name, source.enabled, source.created_at, " +
    "source.last_sync_status, source.last_synced_at, source.last_sync_error, source.channel_count",
    values,
  );

  if (!result.rows[0]) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  return NextResponse.json({ source: toSummary(result.rows[0]) });
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { sourceId } = await context.params;
  if (!validId(sourceId)) return NextResponse.json({ error: "Source not found." }, { status: 404 });

  const result = await getDatabasePool().query<{ id: string }>(
    "DELETE FROM media_sources AS source " +
    "WHERE source.id = $1 " +
    "AND EXISTS (SELECT 1 FROM workspace_memberships AS membership " +
    "WHERE membership.workspace_id = source.workspace_id AND membership.user_id = $2 " +
    "AND membership.role IN ('owner', 'admin')) " +
    "RETURNING source.id",
    [sourceId, user.id],
  );

  if (!result.rows[0]) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
