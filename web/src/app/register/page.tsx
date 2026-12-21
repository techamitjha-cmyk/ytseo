import { redirect } from "next/navigation";
import AuthScreen from "@/components/AuthScreen";
import { getDefaultPathForUser, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;

  const user = await getSessionUser();
  if (user) {
    redirect(safeNext || getDefaultPathForUser(user));
  }
  return <AuthScreen initialMode="register" nextPath={safeNext} />;
}
