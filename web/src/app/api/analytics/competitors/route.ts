import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { analyzeCompetitorsOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const competitorSchema = z.object({
  keyword: z.string().trim().min(2, "Enter a keyword or topic (at least 2 chars)").max(120),
  limit: z.number().int().min(5).max(15).default(10),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`competitors:${user.id}`, 8, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Competitor scan limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const body = await req.json();
    const parsed = competitorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid keyword" },
        { status: 400 }
      );
    }

    // Gather own channel titles + tags from the user's latest completed audit for gap comparison
    const latestAudit = await prisma.channelAudit.findFirst({
      where: {
        status: "COMPLETED",
        ...(user.role === "ADMIN" ? {} : { userId: user.id }),
      },
      orderBy: { createdAt: "desc" },
      include: {
        videos: {
          select: { title: true, oldTags: true, generatedTags: true },
          take: 120,
        },
      },
    });

    const ownTexts: string[] = [];
    if (latestAudit) {
      for (const v of latestAudit.videos) {
        ownTexts.push(v.title);
        if (v.oldTags.length > 0) ownTexts.push(v.oldTags.join(" "));
        if (v.generatedTags.length > 0) ownTexts.push(v.generatedTags.join(" "));
      }
    }

    const result = await analyzeCompetitorsOnWorker({
      keyword: parsed.data.keyword,
      limit: parsed.data.limit,
      ownTexts: ownTexts.slice(0, 200),
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Competitor analysis failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
