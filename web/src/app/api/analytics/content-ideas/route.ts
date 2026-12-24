import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { fetchContentIdeaSuggestionsOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const schema = z.object({
  seeds: z.array(z.string().trim().min(2).max(60)).min(1).max(5),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Analytics access not assigned" }, { status: 403 });
  }
  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`ideas:${user.id}`, 12, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Content ideas limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid seeds" },
        { status: 400 }
      );
    }
    const data = await fetchContentIdeaSuggestionsOnWorker(parsed.data.seeds);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch suggestions" },
      { status: 400 }
    );
  }
}
