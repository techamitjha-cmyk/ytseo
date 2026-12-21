import { redirect } from "next/navigation";
import AnalyticsView from "@/components/views/AnalyticsView";
import { canUserAccessPage, getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/analytics");
  if (!canUserAccessPage(user, "analytics")) {
    redirect(getDefaultPathForUser(user));
  }
  return <AnalyticsView />;
}
