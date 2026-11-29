import { NextResponse } from "next/server";
import { getCurrentUser } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import type { MediaChannelSummary } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const url = new URL(request.url);
  const limitValue = Number(url.searchParams.get("limit") ?? 200);
  const offsetValue = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number.isInteger(limitValue) ? Math.min(500, Math.max(1, limitValue)) : 200;
  const offset = Number.isInteger(offsetValue) ? Math.min(100_000, Math.max(0, offsetValue)) : 0;
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);

  const result = await getDatabasePool().query<{
    id: string;
    source_id: string;
    source_name: string;
    title: string;
    group_title: string;
    total_count: string;
  }>(
    "SELECT channel.id, channel.source_id, source.display_name AS source_name, " +
    "channel.title, channel.group_title, count(*) OVER()::text AS total_count " +
    "FROM media_source_channels AS channel " +
    "JOIN media_sources AS source ON source.id = channel.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE membership.user_id = $1 AND source.enabled = true " +
    "AND ($2 = '' OR channel.title ILIKE '%' || $2 || '%' OR channel.group_title ILIKE '%' || $2 || '%' " +
    "OR source.display_name ILIKE '%' || $2 || '%') " +
    "ORDER BY channel.group_title, channel.title, channel.id LIMIT $3 OFFSET $4",
    [user.id, query, limit, offset],
  );

  const channels: MediaChannelSummary[] = result.rows.map((row) => ({
    id: row.id,
    sourceId: row.source_id,
    sourceName: row.source_name,
    title: row.title,
    groupTitle: row.group_title,
  }));

  return NextResponse.json(
    { channels, total: Number(result.rows[0]?.total_count ?? 0), limit, offset },
    { headers: { "Cache-Control": "no-store" } },
  );
}
