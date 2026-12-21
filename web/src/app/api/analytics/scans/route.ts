import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { scanChannelOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const scanSchema = z.object({
  channelUrl: z.string().trim().min(2, "YouTube URL or @handle is required").max(300),
  limit: z.number().int().min(0).max(200).default(12),
  mode: z.enum(["auto", "channel", "video"]).default("auto"),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`scan:${user.id}`, 10, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Analytics scan limit reached. Try again in ${rate.retryAfterSec}s.`,
        },
        { status: 429 }
      );
    }
  }

  const audits = await prisma.channelAudit.findMany({
    where: user.role === "ADMIN" ? undefined : { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10,
    include: {
      user: { select: { id: true, name: true, email: true } },
      videos: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return NextResponse.json({ audits });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`scan:${user.id}`, 10, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Analytics scan limit reached. Try again in ${rate.retryAfterSec}s.`,
        },
        { status: 429 }
      );
    }
  }

  const body = await req.json();
  const parsed = scanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid channel URL" },
      { status: 400 }
    );
  }

  const audit = await prisma.channelAudit.create({
    data: {
      userId: user.id,
      channelUrl: parsed.data.channelUrl,
      status: "SCANNING",
    },
  });

  try {
    const scan = await scanChannelOnWorker(
      parsed.data.channelUrl,
      parsed.data.limit,
      parsed.data.mode
    );

    const updated = await prisma.channelAudit.update({
      where: { id: audit.id },
      data: {
        channelUrl: scan.channelUrl,
        channelName: scan.channelName,
        channelHandle: scan.channelHandle,
        channelAvatar: scan.channelAvatar,
        videoCount: scan.videos.length,
        status: "COMPLETED",
        videos: {
          create: scan.videos.map((v) => ({
            youtubeVideoId: v.youtubeVideoId,
            videoUrl: v.videoUrl,
            title: v.title,
            description: v.description,
            thumbnailUrl: v.thumbnailUrl,
            durationSeconds: v.durationSeconds,
            publishedAt: v.publishedAt,
            views: v.views,
            likes: v.likes,
            comments: v.comments,
            oldTags: v.oldTags,
            oldTagScores: v.oldTagScores as object,
            oldAvgScore: v.oldAvgScore,
            issues: v.issues as object,
            seoScore: v.seoScore,
          })),
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        videos: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json({ audit: updated }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to scan channel";
    await prisma.channelAudit.update({
      where: { id: audit.id },
      data: {
        status: "ERROR",
        errorMessage: message,
      },
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
