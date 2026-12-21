import { redirect } from "next/navigation";
import ProfileView from "@/components/views/ProfileView";
import { canUserAccessPage, getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canUserAccessPage(user, "profile")) {
    redirect(getDefaultPathForUser(user));
  }
  return <ProfileView />;
}
