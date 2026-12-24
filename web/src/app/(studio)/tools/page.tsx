import { redirect } from "next/navigation";
import UtilitiesSuitePanel from "@/components/UtilitiesSuitePanel";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ToolsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canUserAccessPage(user, "overview") && !canUserAccessPage(user, "analytics")) {
    redirect("/profile");
  }

  return <UtilitiesSuitePanel />;
}
