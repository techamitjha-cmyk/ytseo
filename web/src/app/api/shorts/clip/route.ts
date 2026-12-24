import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { clipShortOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const clipSchema = z.object({
  videoUrl: z.string().trim().min(5, "Valid YouTube video URL is required").max(400),
  startSec: z.number().min(0).max(43200),
  durationSec: z.number().min(5).max(60),
  captionText: z.string().trim().max(80).optional(),
  burnSubtitles: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "analytics") && !canUserAccessPage(user, "overview")) {
    return NextResponse.json({ error: "Shorts clipper access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`shorts:${user.id}`, 6, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Shorts clipper rate limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const body = await req.json();
    const parsed = clipSchema.safeParse({
      videoUrl: body?.videoUrl,
      startSec: Number(body?.startSec ?? 0),
      durationSec: Number(body?.durationSec ?? 30),
      captionText: typeof body?.captionText === "string" ? body.captionText : undefined,
      burnSubtitles: Boolean(body?.burnSubtitles),
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid clip parameters" },
        { status: 400 }
      );
    }

    const result = await clipShortOnWorker(parsed.data);
    return new NextResponse(result.buffer, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": result.contentDisposition,
        "X-Short-Subtitles": result.subtitlesApplied ? "1" : "0",
        ...(result.durationSec ? { "X-Short-Duration-Sec": result.durationSec } : {}),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create vertical Short";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
