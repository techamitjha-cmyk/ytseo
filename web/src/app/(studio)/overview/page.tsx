import { redirect } from "next/navigation";
import OverviewView from "@/components/views/OverviewView";
import { canUserAccessPage, getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canUserAccessPage(user, "overview")) {
    redirect(getDefaultPathForUser(user));
  }
  return <OverviewView />;
}
