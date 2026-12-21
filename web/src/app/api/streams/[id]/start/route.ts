import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { assertTextClean, inspectYoutubeWatchSafety } from "@/lib/moderation";
import { prisma } from "@/lib/prisma";
import { startWorkerStream } from "@/lib/worker-client";
import { extractYoutubeVideoId } from "@/lib/youtube";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  if (!hasPaidStreaming) {
    if (existing.startedAt !== null || existing.status === "STOPPED") {
      return NextResponse.json(
        {
          error:
            "Your Free Plan trial stream (1 video, 4 minutes) has already been used. Upgrade to Gold or Diamond via UPI or PayPal.",
        },
        { status: 403 }
      );
    }
    const freeCapHours = Number((4 / 60).toFixed(4));
    if (!existing.durationHours || existing.durationHours > freeCapHours) {
      await prisma.streamJob.update({
        where: { id },
        data: { durationHours: freeCapHours },
      });
    }
  }

  if (user.role !== "ADMIN") {
    const activeCount = await prisma.streamJob.count({
      where: {
        userId: user.id,
        status: { in: ["PREPARING", "DOWNLOADING", "LIVE"] },
      },
    });
    if (activeCount >= user.maxStreams) {
      return NextResponse.json(
        {
          error: `Active stream limit reached (max ${user.maxStreams} concurrent stream(s) for your account).`,
        },
        { status: 403 }
      );
    }
  }

  if (["PREPARING", "DOWNLOADING", "LIVE"].includes(existing.status)) {
    return NextResponse.json({ error: "Stream is already active" }, { status: 409 });
  }

  await prisma.streamJob.update({
    where: { id },
    data: {
      status: "PREPARING",
      errorMessage: null,
      endedAt: null,
      scheduledStartAt: null,
    },
  });

  try {
    assertTextClean([
      { label: "Stream title", value: existing.title },
      { label: "Scrolling ticker text", value: existing.tickerText },
    ]);
    const urlsToCheck =
      existing.youtubeUrls && existing.youtubeUrls.length > 0
        ? existing.youtubeUrls
        : [existing.youtubeUrl];
    await Promise.all(
      urlsToCheck.map((url) => {
        const videoId = extractYoutubeVideoId(url);
        return videoId ? inspectYoutubeWatchSafety(videoId) : Promise.resolve();
      })
    );

    await startWorkerStream(id);
    return NextResponse.json({ ok: true, status: "DOWNLOADING" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to contact streaming worker";
    await prisma.streamJob.update({
      where: { id },
      data: { status: "ERROR", errorMessage: message },
    });
    const statusCode =
      err instanceof Error && err.name === "OffensiveContentError" ? 403 : 502;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}
