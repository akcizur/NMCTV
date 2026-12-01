import { NextResponse } from "next/server";
import { getCurrentUser } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import type { MediaGuideProgramme } from "@/src/lib/media-sources";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const url = new URL(request.url);
  const fromValue = url.searchParams.get("from");
  const toValue = url.searchParams.get("to");
  const channelId = (url.searchParams.get("channelId") ?? "").trim();
  const from = fromValue ? new Date(fromValue) : new Date();
  const to = toValue ? new Date(toValue) : new Date(from.getTime() + 24 * 60 * 60 * 1000);

  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    to <= from ||
    to.getTime() - from.getTime() > 48 * 60 * 60 * 1000
  ) {
    return NextResponse.json({ error: "Choose a valid guide window of up to 48 hours." }, { status: 400 });
  }

  const result = await getDatabasePool().query<{
    channel_id: string;
    source_id: string;
    channel_title: string;
    group_title: string;
    source_name: string;
    title: string;
    description: string;
    category: string | null;
    starts_at: Date;
    ends_at: Date;
  }>(
    "SELECT channel.id AS channel_id, channel.source_id, channel.title AS channel_title, " +
    "channel.group_title, source.display_name AS source_name, programme.title, " +
    "programme.description, programme.category, programme.starts_at, programme.ends_at " +
    "FROM media_source_programmes AS programme " +
    "JOIN media_source_channels AS channel ON channel.source_id = programme.source_id " +
    "AND channel.tvg_id = programme.epg_channel_id " +
    "JOIN media_sources AS source ON source.id = channel.source_id " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE membership.user_id = $1 AND source.enabled = true " +
    "AND programme.starts_at < $3 AND programme.ends_at > $2 " +
    "AND ($4 = '' OR channel.id::text = $4) " +
    "ORDER BY channel.group_title, channel.title, programme.starts_at LIMIT 5000",
    [user.id, from.toISOString(), to.toISOString(), channelId],
  );

  const programmes: MediaGuideProgramme[] = result.rows.map((row) => ({
    channelId: row.channel_id,
    sourceId: row.source_id,
    channelTitle: row.channel_title,
    groupTitle: row.group_title,
    sourceName: row.source_name,
    title: row.title,
    description: row.description,
    category: row.category,
    startsAt: new Date(row.starts_at).toISOString(),
    endsAt: new Date(row.ends_at).toISOString(),
  }));

  return NextResponse.json(
    { programmes, from: from.toISOString(), to: to.toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
