import { redirect } from "next/navigation";
import StoryboardStudioPanel from "@/components/StoryboardStudioPanel";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StoryboardPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (!canUserAccessPage(user, "overview") && !canUserAccessPage(user, "analytics")) {
    redirect("/profile");
  }

  return <StoryboardStudioPanel />;
}
