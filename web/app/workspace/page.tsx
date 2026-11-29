import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth";
import { getDatabasePool } from "@/src/lib/db";
import type { MediaSourceSummary } from "@/src/lib/media-sources";
import WorkspaceClient from "./workspace-client";

export const dynamic = "force-dynamic";

type SourceRow = {
  id: string;
  provider_key: "m3u" | "xtream";
  display_name: string;
  enabled: boolean;
  created_at: Date;
};

export default async function WorkspacePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const result = await getDatabasePool().query<SourceRow>(
    "SELECT DISTINCT source.id, source.provider_key, source.display_name, source.enabled, source.created_at " +
    "FROM media_sources AS source " +
    "JOIN workspace_memberships AS membership ON membership.workspace_id = source.workspace_id " +
    "WHERE membership.user_id = $1 " +
    "ORDER BY source.created_at DESC",
    [user.id],
  );
  const sources: MediaSourceSummary[] = result.rows.map((source) => ({
    id: source.id,
    providerKey: source.provider_key,
    displayName: source.display_name,
    enabled: source.enabled,
    createdAt: new Date(source.created_at).toISOString(),
  }));

  return <WorkspaceClient user={user} initialSources={sources} />;
}
