import { NextResponse } from "next/server";
import { getCurrentUser } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import type { MediaCatalogueItem, MediaCatalogueType } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const url = new URL(request.url);
  const typeValue = url.searchParams.get("type") ?? "movie";
  if (typeValue !== "movie" && typeValue !== "series") {
    return NextResponse.json({ error: "Choose movies or series." }, { status: 400 });
  }
  const mediaType: MediaCatalogueType = typeValue;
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
    in_library: boolean;
    total_count: string;
  }>(
    "SELECT item.id, item.source_id, source.display_name AS source_name, item.media_type, " +
    "item.title, item.category_name, item.poster_url, item.overview, item.release_year, " +
    "item.rating::text AS rating, item.is_available, (entry.id IS NOT NULL) AS in_library, " +
    "count(*) OVER()::text AS total_count " +
    "FROM media_items AS item " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "LEFT JOIN library_entries AS entry ON entry.media_item_id = item.id " +
    "AND entry.workspace_id = source.workspace_id AND entry.user_id = $1 AND entry.list_key = 'watchlist' " +
    "WHERE membership.user_id = $1 AND source.enabled = true AND item.is_available = true " +
    "AND item.media_type = $2 " +
    "AND ($3 = '' OR item.title ILIKE '%' || $3 || '%' " +
    "OR COALESCE(item.category_name, '') ILIKE '%' || $3 || '%' " +
    "OR item.overview ILIKE '%' || $3 || '%' " +
    "OR source.display_name ILIKE '%' || $3 || '%') " +
    "ORDER BY item.title, item.id LIMIT $4 OFFSET $5",
    [user.id, mediaType, query, limit, offset],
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
    inLibrary: row.in_library,
    isAvailable: row.is_available,
  }));

  return NextResponse.json(
    { items, total: Number(result.rows[0]?.total_count ?? 0), limit, offset, type: mediaType },
    { headers: { "Cache-Control": "no-store" } },
  );
}
