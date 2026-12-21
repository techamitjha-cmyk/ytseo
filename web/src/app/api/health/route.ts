import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getWorkerHealth } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let dbOk = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const worker = await getWorkerHealth();

  if (user.role !== "ADMIN") {
    const userActive = await prisma.streamJob.count({
      where: {
        userId: user.id,
        status: { in: ["PREPARING", "DOWNLOADING", "LIVE"] },
      },
    });
    return NextResponse.json({
      ok: dbOk && worker.reachable && worker.ok,
      db: dbOk,
      worker: {
        reachable: worker.reachable,
        ok: worker.ok,
        db: worker.db,
        activeStreams: userActive,
        maxConcurrentStreams: user.maxStreams,
        tools: worker.tools,
      },
    });
  }

  return NextResponse.json({
    ok: dbOk && worker.reachable && worker.ok,
    db: dbOk,
    worker,
  });
}
