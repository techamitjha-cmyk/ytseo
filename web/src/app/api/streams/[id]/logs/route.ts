import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.streamJob.findFirst({
    where: user.role === "ADMIN" ? { id } : { id, userId: user.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Stream job not found" }, { status: 404 });
  }

  const logs = await prisma.streamLog.findMany({
    where: { streamJobId: id },
    orderBy: { id: "desc" },
    take: 100,
  });

  return NextResponse.json({ logs: logs.reverse() });
}
