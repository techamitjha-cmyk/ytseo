import { notFound } from "next/navigation";
import ToolWorkspaceClient from "@/components/ToolWorkspaceClient";
import { getDefaultPathForUser, getSessionUser } from "@/lib/auth";
import {
  getCategoryById,
  getRelatedTools,
  getToolBySlug,
} from "@/lib/tools-catalog";

export const dynamic = "force-dynamic";

export default async function ToolDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getToolBySlug(slug);
  if (!tool) notFound();

  const category = getCategoryById(tool.categoryId);
  const related = getRelatedTools(tool, 6);
  const user = await getSessionUser();
  const dashboardHref = user ? getDefaultPathForUser(user) : "/login";

  return (
    <ToolWorkspaceClient
      tool={tool}
      category={category}
      related={related}
      loggedIn={Boolean(user)}
      dashboardHref={dashboardHref}
    />
  );
}
