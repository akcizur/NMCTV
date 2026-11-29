import { NextResponse } from "next/server";
import { getCurrentUser } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const result = await getDatabasePool().query<{
    source_count: string;
    channel_count: string;
  }>(
    "SELECT count(DISTINCT source.id)::text AS source_count, " +
    "count(channel.id)::text AS channel_count " +
    "FROM media_sources AS source " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "LEFT JOIN media_source_channels AS channel ON channel.source_id = source.id " +
    "WHERE membership.user_id = $1 AND source.enabled = true",
    [user.id],
  );

  return NextResponse.json(
    {
      activeSources: Number(result.rows[0]?.source_count ?? 0),
      channels: Number(result.rows[0]?.channel_count ?? 0),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
