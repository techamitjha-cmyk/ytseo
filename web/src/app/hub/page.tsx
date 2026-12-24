import ToolHubClient from "@/components/ToolHubClient";
import { getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HubPage() {
  const user = await getSessionUser();
  const dashboardHref = user ? getDefaultPathForUser(user) : "/login";
  return <ToolHubClient loggedIn={Boolean(user)} dashboardHref={dashboardHref} />;
}
