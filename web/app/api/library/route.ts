import { NextResponse } from "next/server";
import { getCurrentUser, isSameOriginRequest } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import type { MediaCatalogueItem, MediaCatalogueType } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";

function validId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const url = new URL(request.url);
  const limitValue = Number(url.searchParams.get("limit") ?? 60);
  const offsetValue = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number.isInteger(limitValue) ? Math.min(100, Math.max(1, limitValue)) : 60;
  const offset = Number.isInteger(offsetValue) ? Math.min(100_000, Math.max(0, offsetValue)) : 0;
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);

  const result = await getDatabasePool().query<{
    id: string;
    source_id: string;
    source_name: string;
    media_type: MediaCatalogueType;
    title: string;
    category_name: string | null;
    poster_url: string | null;
    overview: string;
    release_year: number | null;
    rating: string | null;
    is_available: boolean;
    total_count: string;
  }>(
    "SELECT item.id, item.source_id, source.display_name AS source_name, item.media_type, " +
    "item.title, item.category_name, item.poster_url, item.overview, item.release_year, " +
    "item.rating::text AS rating, (item.is_available AND source.enabled) AS is_available, count(*) OVER()::text AS total_count " +
    "FROM library_entries AS entry " +
    "JOIN media_items AS item ON item.id = entry.media_item_id " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = entry.workspace_id " +
    "AND membership.user_id = $1 " +
    "WHERE entry.user_id = $1 AND entry.list_key = 'watchlist' " +
    "AND ($2 = '' OR item.title ILIKE '%' || $2 || '%' " +
    "OR COALESCE(item.category_name, '') ILIKE '%' || $2 || '%' " +
    "OR item.overview ILIKE '%' || $2 || '%') " +
    "ORDER BY entry.added_at DESC, item.title LIMIT $3 OFFSET $4",
    [user.id, query, limit, offset],
  );

  const items: MediaCatalogueItem[] = result.rows.map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.source_name,
    mediaType: row.media_type,
    title: row.title,
    categoryName: row.category_name,
    posterUrl: row.poster_url,
    overview: row.overview,
    releaseYear: row.release_year === null ? null : Number(row.release_year),
    rating: row.rating === null ? null : Number(row.rating),
    inLibrary: true,
    isAvailable: row.is_available,
  }));

  return NextResponse.json(
    { items, total: Number(result.rows[0]?.total_count ?? 0), limit, offset },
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

  const mediaItemId = typeof body.mediaItemId === "string" ? body.mediaItemId : "";
  if (!validId(mediaItemId)) {
    return NextResponse.json({ error: "Catalogue item not found." }, { status: 404 });
  }

  const item = await getDatabasePool().query<{
    id: string;
    workspace_id: string;
  }>(
    "SELECT item.id, source.workspace_id FROM media_items AS item " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE item.id = $1 AND item.is_available = true AND source.enabled = true " +
    "AND membership.user_id = $2 LIMIT 1",
    [mediaItemId, user.id],
  );
  if (!item.rows[0]) {
    return NextResponse.json({ error: "Catalogue item not found." }, { status: 404 });
  }

  await getDatabasePool().query(
    "INSERT INTO library_entries (workspace_id, user_id, media_item_id, list_key) " +
    "VALUES ($1, $2, $3, 'watchlist') ON CONFLICT DO NOTHING",
    [item.rows[0].workspace_id, user.id, item.rows[0].id],
  );

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const mediaItemId = new URL(request.url).searchParams.get("mediaItemId") ?? "";
  if (!validId(mediaItemId)) {
    return NextResponse.json({ error: "Catalogue item not found." }, { status: 404 });
  }

  await getDatabasePool().query(
    "DELETE FROM library_entries AS entry USING workspace_memberships AS membership " +
    "WHERE entry.media_item_id = $1 AND entry.user_id = $2 AND entry.list_key = 'watchlist' " +
    "AND membership.workspace_id = entry.workspace_id AND membership.user_id = $2",
    [mediaItemId, user.id],
  );

  return NextResponse.json({ ok: true });
}
