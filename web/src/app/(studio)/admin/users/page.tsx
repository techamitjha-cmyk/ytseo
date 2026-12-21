import { redirect } from "next/navigation";
import AdminUsersView from "@/components/views/AdminUsersView";
import { getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") {
    redirect(getDefaultPathForUser(user));
  }
  return <AdminUsersView />;
}
