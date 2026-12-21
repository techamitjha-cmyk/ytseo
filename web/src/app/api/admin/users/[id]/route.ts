import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ASSIGNABLE_PAGES, getSessionUser, isAdminEmail } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { stopWorkerStream } from "@/lib/worker-client";

const updateUserSchema = z.object({
  isActive: z.boolean().optional(),
  maxStreams: z.number().int().min(1).max(20).optional(),
  role: z.enum(["ADMIN", "USER"]).optional(),
  allowedPages: z
    .array(z.enum(ASSIGNABLE_PAGES))
    .min(1, "User must have at least one allowed page")
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getSessionUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload" },
      { status: 400 }
    );
  }

  if (isAdminEmail(target.email)) {
    if (parsed.data.isActive === false || parsed.data.role === "USER") {
      return NextResponse.json(
        { error: "Primary admin account cannot be suspended or demoted." },
        { status: 400 }
      );
    }
  }

  if (parsed.data.isActive === false) {
    const activeJobs = await prisma.streamJob.findMany({
      where: {
        userId: target.id,
        status: { in: ["PREPARING", "DOWNLOADING", "LIVE"] },
      },
      select: { id: true },
    });
    await Promise.all(
      activeJobs.map((job) => stopWorkerStream(job.id).catch(() => undefined))
    );
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      ...(parsed.data.maxStreams !== undefined ? { maxStreams: parsed.data.maxStreams } : {}),
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.allowedPages !== undefined
        ? { allowedPages: parsed.data.allowedPages }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      role: true,
      isActive: true,
      maxStreams: true,
      allowedPages: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    user: {
      ...updated,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getSessionUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (target.id === admin.id || isAdminEmail(target.email)) {
    return NextResponse.json(
      { error: "Cannot delete the primary admin account." },
      { status: 400 }
    );
  }

  const activeJobs = await prisma.streamJob.findMany({
    where: {
      userId: target.id,
      status: { in: ["PREPARING", "DOWNLOADING", "LIVE"] },
    },
    select: { id: true },
  });
  await Promise.all(
    activeJobs.map((job) => stopWorkerStream(job.id).catch(() => undefined))
  );

  await prisma.streamJob.deleteMany({ where: { userId: target.id } });
  await prisma.user.delete({ where: { id: target.id } });

  return NextResponse.json({ ok: true });
}
