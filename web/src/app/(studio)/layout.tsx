import { redirect } from "next/navigation";
import { StudioProvider } from "@/components/StudioContext";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StudioLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  return <StudioProvider initialUser={user}>{children}</StudioProvider>;
}
