import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { stopWorkerStream } from "@/lib/worker-client";

export async function POST(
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
  });
  if (!existing) {
    return NextResponse.json({ error: "Stream job not found" }, { status: 404 });
  }

  try {
    await stopWorkerStream(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to stop worker stream";
    await prisma.streamJob.update({
      where: { id },
      data: { status: "STOPPED", workerPid: null, endedAt: new Date() },
    });
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
