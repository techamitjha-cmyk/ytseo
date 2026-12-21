import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { detectShortSegmentsOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const detectSchema = z.object({
  videoUrl: z.string().trim().min(5, "Valid YouTube video URL is required").max(400),
  targetDurationSec: z.number().int().min(10).max(58).default(30),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "analytics") && !canUserAccessPage(user, "overview")) {
    return NextResponse.json({ error: "Shorts helper access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`shorts-detect:${user.id}`, 12, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Highlight detection limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const body = await req.json();
    const parsed = detectSchema.safeParse({
      videoUrl: body?.videoUrl,
      targetDurationSec: Number(body?.targetDurationSec ?? 30),
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid video URL" },
        { status: 400 }
      );
    }

    const result = await detectShortSegmentsOnWorker(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to detect best segments";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
