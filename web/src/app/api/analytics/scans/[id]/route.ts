import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const existing = await prisma.channelAudit.findFirst({
    where: user.role === "ADMIN" ? { id } : { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Channel audit not found" }, { status: 404 });
  }

  await prisma.channelAudit.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
