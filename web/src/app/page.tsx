import HomePageClient from "@/components/HomePageClient";
import { getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  const dashboardHref = user ? getDefaultPathForUser(user) : "/login";
  return <HomePageClient user={user} dashboardHref={dashboardHref} />;
}
