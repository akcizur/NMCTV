import { NextResponse } from "next/server";
import { getCurrentUser } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";

export const dynamic = "force-dynamic";

export type ContinueWatchingRow = {
  id: string;
  title: string;
  media_type: "movie" | "episode";
  poster_url: string | null;
  overview: string;
  series_title: string | null;
  season_number: number | null;
  episode_number: string | null;
  position_seconds: number;
  duration_seconds: number | null;
  updated_at: Date | string;
  is_available: boolean;
  total_count: string;
};

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const url = new URL(request.url);
  const limitValue = Number(url.searchParams.get("limit") ?? 30);
  const offsetValue = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number.isInteger(limitValue) ? Math.min(100, Math.max(1, limitValue)) : 30;
  const offset = Number.isInteger(offsetValue) ? Math.min(100_000, Math.max(0, offsetValue)) : 0;
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);

  const result = await getDatabasePool().query<ContinueWatchingRow>(
    "SELECT item.id, item.title, item.media_type, " +
    "COALESCE(item.poster_url, parent.poster_url) AS poster_url, item.overview, " +
    "parent.title AS series_title, item.season_number, item.episode_number::text AS episode_number, " +
    "progress.position_seconds, COALESCE(progress.duration_seconds, item.duration_seconds)::double precision AS duration_seconds, " +
    "progress.updated_at, " +
    "(item.is_available AND source.enabled AND (item.media_type = 'movie' OR " +
    "(parent.id IS NOT NULL AND parent.source_id = source.id AND parent.is_available))) AS is_available, " +
    "count(*) OVER()::text AS total_count " +
    "FROM watch_progress AS progress " +
    "JOIN media_items AS item ON item.id = progress.media_item_id " +
    "JOIN media_sources AS source ON source.id = item.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "AND membership.user_id = $1 " +
    "LEFT JOIN media_items AS parent ON parent.id = item.parent_media_item_id AND parent.media_type = 'series' " +
    "WHERE progress.user_id = $1 AND item.media_type IN ('movie', 'episode') " +
    "AND progress.completed_at IS NULL AND progress.position_seconds > 5 " +
    "AND (COALESCE(progress.duration_seconds, item.duration_seconds) IS NULL OR " +
    "progress.position_seconds < COALESCE(progress.duration_seconds, item.duration_seconds) * 0.9) " +
    "AND ($2 = '' OR item.title ILIKE '%' || $2 || '%' OR COALESCE(parent.title, '') ILIKE '%' || $2 || '%') " +
    "ORDER BY progress.updated_at DESC, item.title ASC LIMIT $3 OFFSET $4",
    [user.id, query, limit, offset],
  );

  const items = result.rows.map((row) => {
    const positionSeconds = Number(row.position_seconds);
    const durationSeconds = row.duration_seconds === null ? null : Number(row.duration_seconds);
    const progressPercent = durationSeconds && durationSeconds > 0
      ? Math.min(89, Math.max(0, Math.round(positionSeconds / durationSeconds * 100)))
      : null;

    return {
      id: row.id,
      title: row.title,
      mediaType: row.media_type,
      posterUrl: row.poster_url,
      overview: row.overview,
      seriesTitle: row.series_title,
      seasonNumber: row.season_number === null ? null : Number(row.season_number),
      episodeNumber: row.episode_number === null ? null : Number(row.episode_number),
      positionSeconds,
      durationSeconds,
      progressPercent,
      updatedAt: new Date(row.updated_at).toISOString(),
      isAvailable: row.is_available,
    };
  });

  return NextResponse.json(
    { items, total: Number(result.rows[0]?.total_count ?? 0), limit, offset },
    { headers: { "Cache-Control": "no-store" } },
  );
}
