import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ mediaItemId: string }> };

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function parseProgressBody(body: unknown):
  | { positionSeconds: number; durationSeconds: number | null }
  | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const value = body as Record<string, unknown>;
  if (
    typeof value.positionSeconds !== "number" ||
    !Number.isFinite(value.positionSeconds) ||
    value.positionSeconds < 0 ||
    value.positionSeconds > 86_400
  ) return null;

  let durationSeconds: number | null = null;
  if (value.durationSeconds !== undefined && value.durationSeconds !== null) {
    if (
      typeof value.durationSeconds !== "number" ||
      !Number.isFinite(value.durationSeconds) ||
      value.durationSeconds < 0 ||
      value.durationSeconds > 86_400
    ) return null;
    durationSeconds = value.durationSeconds > 0 ? value.durationSeconds : null;
  }

  return {
    positionSeconds: durationSeconds === null
      ? value.positionSeconds
      : Math.min(value.positionSeconds, durationSeconds),
    durationSeconds,
  };
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { mediaItemId } = await context.params;
  if (!validId(mediaItemId)) return NextResponse.json({ error: "Media item not found." }, { status: 404 });

  const result = await getDatabasePool().query<{
    id: string;
    media_type: "movie" | "episode";
    duration_seconds: number | null;
    position_seconds: number | null;
    progress_duration_seconds: number | null;
    completed_at: Date | string | null;
    updated_at: Date | string | null;
  }>(
    "SELECT item.id, item.media_type, item.duration_seconds, progress.position_seconds, " +
    "COALESCE(progress.duration_seconds, item.duration_seconds)::double precision AS progress_duration_seconds, " +
    "progress.completed_at, progress.updated_at " +
    "FROM media_items AS item " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "AND membership.user_id = $2 " +
    "LEFT JOIN media_items AS parent ON parent.id = item.parent_media_item_id AND parent.media_type = 'series' " +
    "LEFT JOIN watch_progress AS progress ON progress.media_item_id = item.id AND progress.user_id = $2 " +
    "WHERE item.id = $1 AND item.media_type IN ('movie', 'episode') " +
    "AND item.is_available = true AND source.enabled = true " +
    "AND (item.media_type = 'movie' OR " +
    "(parent.id IS NOT NULL AND parent.source_id = source.id AND parent.is_available = true)) LIMIT 1",
    [mediaItemId, user.id],
  );
  const row = result.rows[0];
  if (!row) return NextResponse.json({ error: "Media item not found." }, { status: 404 });

  const progress = row.position_seconds === null
    ? null
    : {
      positionSeconds: Number(row.position_seconds),
      durationSeconds: row.progress_duration_seconds === null ? null : Number(row.progress_duration_seconds),
      completedAt: row.completed_at === null ? null : new Date(row.completed_at).toISOString(),
      updatedAt: row.updated_at === null ? null : new Date(row.updated_at).toISOString(),
    };

  return NextResponse.json(
    { mediaItemId: row.id, mediaType: row.media_type, durationSeconds: row.duration_seconds, progress },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Expected a JSON request." }, { status: 415 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { mediaItemId } = await context.params;
  if (!validId(mediaItemId)) return NextResponse.json({ error: "Media item not found." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid progress payload." }, { status: 400 });
  }
  const progress = parseProgressBody(body);
  if (!progress) {
    return NextResponse.json({ error: "Progress values are invalid." }, { status: 400 });
  }

  const result = await getDatabasePool().query<{
    position_seconds: number;
    duration_seconds: number | null;
    completed_at: Date | string | null;
    updated_at: Date | string;
  }>(
    "INSERT INTO watch_progress (user_id, media_item_id, position_seconds, duration_seconds, completed_at, updated_at) " +
    "SELECT $2::uuid, item.id, $3::double precision, $4::double precision, " +
    "CASE WHEN $4::double precision > 0 AND $3::double precision >= $4::double precision * 0.9 " +
    "THEN now() ELSE NULL END, now() " +
    "FROM media_items AS item " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "AND membership.user_id = $2 " +
    "LEFT JOIN media_items AS parent ON parent.id = item.parent_media_item_id AND parent.media_type = 'series' " +
    "WHERE item.id = $1 AND item.media_type IN ('movie', 'episode') " +
    "AND item.is_available = true AND source.enabled = true " +
    "AND (item.media_type = 'movie' OR " +
    "(parent.id IS NOT NULL AND parent.source_id = source.id AND parent.is_available = true)) " +
    "ON CONFLICT (user_id, media_item_id) DO UPDATE SET " +
    "position_seconds = EXCLUDED.position_seconds, " +
    "duration_seconds = COALESCE(EXCLUDED.duration_seconds, watch_progress.duration_seconds), " +
    "completed_at = EXCLUDED.completed_at, updated_at = now() " +
    "RETURNING position_seconds, duration_seconds, completed_at, updated_at",
    [mediaItemId, user.id, progress.positionSeconds, progress.durationSeconds],
  );
  const row = result.rows[0];
  if (!row) return NextResponse.json({ error: "Media item not found." }, { status: 404 });

  return NextResponse.json({
    positionSeconds: Number(row.position_seconds),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    completedAt: row.completed_at === null ? null : new Date(row.completed_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { mediaItemId } = await context.params;
  if (!validId(mediaItemId)) return NextResponse.json({ error: "Media item not found." }, { status: 404 });

  await getDatabasePool().query(
    "DELETE FROM watch_progress AS progress USING media_items AS item, media_sources AS source, workspace_memberships AS membership " +
    "WHERE progress.media_item_id = item.id AND item.source_id = source.id " +
    "AND membership.workspace_id = source.workspace_id AND membership.user_id = $2 " +
    "AND progress.media_item_id = $1 AND progress.user_id = $2",
    [mediaItemId, user.id],
  );
  return NextResponse.json({ ok: true });
}
