import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { mineCommentsOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const schema = z.object({
  videoUrl: z.string().trim().min(5, "Valid YouTube video URL is required").max(400),
  maxComments: z.number().int().min(15).max(100).default(60),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }
  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`comments:${user.id}`, 8, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Comment miner limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }
  try {
    const body = await req.json();
    const parsed = schema.safeParse({
      videoUrl: body?.videoUrl,
      maxComments: Number(body?.maxComments ?? 60),
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }
    const result = await mineCommentsOnWorker(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Comment mining failed" },
      { status: 400 }
    );
  }
}
