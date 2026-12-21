import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { suggestVideoTagsOnWorker } from "@/lib/worker-client";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`taggen:${user.id}`, 20, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Tag generation limit reached. Try again in ${rate.retryAfterSec}s.`,
        },
        { status: 429 }
      );
    }
  }

  const { id } = await context.params;
  const video = await prisma.videoAudit.findFirst({
    where:
      user.role === "ADMIN"
        ? { id }
        : { id, channelAudit: { userId: user.id } },
  });

  if (!video) {
    return NextResponse.json({ error: "Video audit not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const checkLiveRank = (body as { checkLiveRank?: boolean }).checkLiveRank !== false;

  try {
    const result = await suggestVideoTagsOnWorker({
      youtubeVideoId: video.youtubeVideoId,
      title: video.title,
      description: video.description,
      oldTags: video.oldTags,
      checkLiveRank,
    });

    const suggestedTitles =
      Array.isArray(result.suggestedTitles) && result.suggestedTitles.length > 0
        ? result.suggestedTitles
        : result.suggestedTitle
        ? [result.suggestedTitle]
        : [];

    const updated = await prisma.videoAudit.update({
      where: { id: video.id },
      data: {
        oldTagScores: result.oldTagScores as object,
        oldAvgScore: result.oldAvgScore,
        generatedTags: result.generatedTags,
        newTagScores: result.newTagScores as object,
        newAvgScore: result.newAvgScore,
        suggestedTitle: suggestedTitles[0] ?? result.suggestedTitle ?? null,
        suggestedTitles,
        suggestedDescription: result.suggestedDescription ?? null,
      },
    });

    return NextResponse.json({ video: updated, totalChars: result.totalChars });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate tags";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
