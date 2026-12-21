import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { assertTextClean } from "@/lib/moderation";
import { prisma } from "@/lib/prisma";
import { stopWorkerStream } from "@/lib/worker-client";

const updateStreamSchema = z.object({
  title: z.string().trim().min(1, "Title cannot be empty").max(150).optional(),
  loop: z.boolean().optional(),
  durationHours: z.number().min(0.05).max(168).nullable().optional(),
  scheduledStartAt: z.string().trim().nullable().optional(),
  tickerText: z
    .string()
    .trim()
    .max(300, "Scrolling ticker text must be 300 characters or fewer")
    .nullable()
    .optional(),
  tickerColor: z
    .enum(["#dc2626", "#111827", "#b45309", "#1d4ed8"])
    .optional(),
  tickerSpeed: z.number().int().min(40).max(200).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const hasPaidStreaming = canUserAccessPage(user, "live-stream");

    const { id } = await context.params;
    const existing = await prisma.streamJob.findFirst({
      where: user.role === "ADMIN" ? { id } : { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Stream job not found" }, { status: 404 });
    }

    if (["PREPARING", "DOWNLOADING", "LIVE", "STOPPING"].includes(existing.status)) {
      return NextResponse.json(
        {
          error:
            "Stop the active broadcast first before editing its settings (use Live Ticker Control to change text while live).",
        },
        { status: 409 }
      );
    }

    const body = await req.json();
    const parsed = updateStreamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const nextTitle = parsed.data.title ?? existing.title;
    const nextTicker =
      parsed.data.tickerText === undefined
        ? existing.tickerText
        : parsed.data.tickerText?.trim() || null;

    assertTextClean([
      { label: "Stream title", value: nextTitle },
      { label: "Scrolling ticker text", value: nextTicker },
    ]);

    let nextScheduledStart: Date | null | undefined = undefined;
    let nextStatus = existing.status;

    if (parsed.data.scheduledStartAt !== undefined) {
      if (parsed.data.scheduledStartAt === null || parsed.data.scheduledStartAt === "") {
        nextScheduledStart = null;
        if (existing.status === "SCHEDULED") {
          nextStatus = "IDLE";
        }
      } else {
        const dt = new Date(parsed.data.scheduledStartAt);
        if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now() + 15000) {
          return NextResponse.json(
            { error: "Scheduled start time must be in the future." },
            { status: 400 }
          );
        }
        nextScheduledStart = dt;
        nextStatus = "SCHEDULED";
      }
    }

    const freeCapHours = Number((4 / 60).toFixed(4));
    const nextDurationHours =
      parsed.data.durationHours === undefined
        ? existing.durationHours
        : hasPaidStreaming
        ? parsed.data.durationHours
        : freeCapHours;

    const updated = await prisma.streamJob.update({
      where: { id },
      data: {
        title: nextTitle,
        ...(parsed.data.loop !== undefined ? { loop: parsed.data.loop } : {}),
        ...(parsed.data.durationHours !== undefined
          ? { durationHours: nextDurationHours }
          : {}),
        ...(nextScheduledStart !== undefined
          ? { scheduledStartAt: nextScheduledStart, status: nextStatus }
          : {}),
        ...(parsed.data.tickerText !== undefined ? { tickerText: nextTicker } : {}),
        ...(parsed.data.tickerColor !== undefined
          ? { tickerColor: parsed.data.tickerColor }
          : {}),
        ...(parsed.data.tickerSpeed !== undefined
          ? { tickerSpeed: parsed.data.tickerSpeed }
          : {}),
      },
      select: {
        id: true,
        title: true,
        loop: true,
        durationHours: true,
        scheduledStartAt: true,
        tickerText: true,
        tickerColor: true,
        tickerSpeed: true,
        status: true,
      },
    });

    return NextResponse.json({ ok: true, stream: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update broadcast";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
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

  if (
    !canUserAccessPage(user, "live-stream") &&
    (existing.startedAt !== null || existing.status === "STOPPED")
  ) {
    return NextResponse.json(
      {
        error:
          "Free Plan trial stream record cannot be deleted after running. Upgrade to Gold or Diamond via UPI or PayPal for unlimited broadcasts.",
      },
      { status: 403 }
    );
  }

  if (["PREPARING", "DOWNLOADING", "LIVE", "STOPPING"].includes(existing.status)) {
    await stopWorkerStream(id).catch(() => undefined);
  }

  await prisma.streamJob.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
