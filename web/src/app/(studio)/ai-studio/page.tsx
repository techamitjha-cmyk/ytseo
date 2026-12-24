import { redirect } from "next/navigation";
import AiStudioPanel from "@/components/AiStudioPanel";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AiStudioPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canUserAccessPage(user, "overview") && !canUserAccessPage(user, "analytics")) {
    redirect("/profile");
  }

  return <AiStudioPanel />;
}
