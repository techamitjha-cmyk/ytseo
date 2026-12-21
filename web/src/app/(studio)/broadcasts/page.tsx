import { redirect } from "next/navigation";
import BroadcastsView from "@/components/views/BroadcastsView";
import { canUserAccessPage, getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function BroadcastsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canUserAccessPage(user, "broadcasts")) {
    redirect(getDefaultPathForUser(user));
  }
  return <BroadcastsView />;
}
