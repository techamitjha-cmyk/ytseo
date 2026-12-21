import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ALLOWED_VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/;

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const videoId = (req.nextUrl.searchParams.get("videoId") || "").trim();
  if (!ALLOWED_VIDEO_ID.test(videoId)) {
    return NextResponse.json({ error: "Invalid videoId" }, { status: 400 });
  }

  const candidates = [
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  ];

  for (const url of candidates) {
    try {
      const upstream = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (upstream.ok) {
        const contentType = upstream.headers.get("content-type") || "image/jpeg";
        const buf = await upstream.arrayBuffer();
        if (buf.byteLength > 2000) {
          return new NextResponse(buf, {
            status: 200,
            headers: {
              "Content-Type": contentType,
              "Cache-Control": "private, max-age=300",
            },
          });
        }
      }
    } catch {
      // Try next fallback quality
    }
  }

  return NextResponse.json({ error: "Thumbnail unavailable" }, { status: 404 });
}
