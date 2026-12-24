import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { convertMediaOnWorker } from "@/lib/worker-client";

export const dynamic = "force-dynamic";
export const maxDuration = 240;

const MAX_MEDIA_BYTES = 45 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "overview") && !canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Tools access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`media-tools:${user.id}`, 20, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Media conversion limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string" || file.size === 0) {
      return NextResponse.json({ error: "Upload a media file first." }, { status: 400 });
    }
    if (file.size > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 45 MB upload limit." },
        { status: 400 }
      );
    }

    const mode =
      String(form.get("mode") || "video_compress") === "audio_convert"
        ? "audio_convert"
        : "video_compress";
    const qualityRaw = String(form.get("quality") || "balanced");
    const quality =
      qualityRaw === "high" || qualityRaw === "small" ? qualityRaw : "balanced";
    const resRaw = String(form.get("resolution") || "720p");
    const resolution =
      resRaw === "original" || resRaw === "1080p" || resRaw === "480p" ? resRaw : "720p";
    const aspectRaw = String(form.get("aspectRatio") || "original");
    const aspectRatio =
      aspectRaw === "16:9" || aspectRaw === "9:16" || aspectRaw === "1:1"
        ? aspectRaw
        : "original";
    const fmtRaw = String(form.get("audioFormat") || "mp3");
    const audioFormat =
      fmtRaw === "wav" ||
      fmtRaw === "m4a" ||
      fmtRaw === "ogg" ||
      fmtRaw === "aac" ||
      fmtRaw === "flac"
        ? fmtRaw
        : "mp3";
    const brRaw = String(form.get("audioBitrate") || "128k");
    const audioBitrate =
      brRaw === "96k" || brRaw === "192k" || brRaw === "320k" ? brRaw : "128k";

    const buf = Buffer.from(await file.arrayBuffer());
    const result = await convertMediaOnWorker({
      mode,
      fileBase64: buf.toString("base64"),
      fileExt: path.extname(file.name || "") || (mode === "audio_convert" ? ".mp3" : ".mp4"),
      quality,
      resolution,
      aspectRatio,
      audioFormat,
      audioBitrate,
    });

    return new NextResponse(result.buffer, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": result.contentDisposition,
        ...(result.originalBytes ? { "X-Original-Bytes": result.originalBytes } : {}),
        ...(result.outputBytes ? { "X-Output-Bytes": result.outputBytes } : {}),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Media conversion failed." },
      { status: 400 }
    );
  }
}
