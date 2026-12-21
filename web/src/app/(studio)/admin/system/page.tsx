import { redirect } from "next/navigation";
import SystemHealthView from "@/components/views/SystemHealthView";
import { getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminSystemPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") {
    redirect(getDefaultPathForUser(user));
  }
  return <SystemHealthView />;
}
