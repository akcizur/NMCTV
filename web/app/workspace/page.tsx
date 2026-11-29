import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth";
import WorkspaceClient from "./workspace-client";

export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <WorkspaceClient user={user} />;
}
