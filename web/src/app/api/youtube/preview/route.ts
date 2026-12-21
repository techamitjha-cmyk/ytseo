import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { fetchYoutubePreview } from "@/lib/youtube";

const previewSchema = z.object({
  url: z.string().trim().min(1, "Please provide a YouTube URL"),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please provide a valid URL" }, { status: 400 });
    }

    const preview = await fetchYoutubePreview(parsed.data.url);
    return NextResponse.json(preview);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to parse YouTube URL";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
