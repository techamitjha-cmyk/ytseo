import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { analyzeTranscriptOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const schema = z.object({
  videoUrl: z.string().trim().min(5, "Valid YouTube video URL is required").max(400),
  targetKeyword: z.string().trim().max(100).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }
  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`transcript:${user.id}`, 10, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Transcript check limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }
    const result = await analyzeTranscriptOnWorker(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Transcript check failed" },
      { status: 400 }
    );
  }
}
