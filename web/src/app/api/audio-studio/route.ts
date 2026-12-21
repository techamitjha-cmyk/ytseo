import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getAudioStudioCapabilitiesFromWorker,
  postAudioStudioBinaryOnWorker,
} from "@/lib/worker-client";

export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 25 * 1024 * 1024;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "overview")) {
    return NextResponse.json({ error: "Overview access not assigned" }, { status: 403 });
  }

  try {
    const caps = await getAudioStudioCapabilitiesFromWorker();
    return NextResponse.json(caps);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Worker unreachable";
    return NextResponse.json(
      {
        ffmpegAvailable: false,
        ttsAvailable: false,
        hasEnvFalKey: false,
        hasEnvReplicateKey: false,
        error: message,
      },
      { status: 200 }
    );
  }
}

async function readUploadedAudioFile(
  file: FormDataEntryValue | null
): Promise<{ base64: string; ext: string } | null> {
  if (!file || typeof file === "string") return null;
  if (file.size === 0) return null;
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`Audio file "${file.name}" exceeds 25 MB limit.`);
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = path.extname(file.name || "") || ".mp3";
  return { base64: buf.toString("base64"), ext };
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUserAccessPage(user, "overview")) {
    return NextResponse.json({ error: "Overview access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`audio-studio:${user.id}`, 15, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Audio Studio rate limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const form = await req.formData();
    const engine = String(form.get("engine") || "local");

    if (engine === "acestep") {
      const provider = String(form.get("provider") || "fal") === "replicate" ? "replicate" : "fal";
      const apiKey = String(form.get("apiKey") || "").trim();
      const tags = String(form.get("tags") || "").trim();
      const lyrics = String(form.get("lyrics") || "");
      const durationSec = Number(form.get("durationSec") || "90");

      const result = await postAudioStudioBinaryOnWorker("/audio-studio/acestep", {
        provider,
        apiKey: apiKey || undefined,
        tags,
        lyrics,
        durationSec,
      });

      return new NextResponse(result.buffer, {
        status: 200,
        headers: {
          "Content-Type": result.contentType,
          "Content-Disposition": result.contentDisposition,
          ...(result.durationSec ? { "X-Audio-Duration-Sec": result.durationSec } : {}),
        },
      });
    }

    const vocalModeRaw = String(form.get("vocalMode") || "tts");
    const vocalMode =
      vocalModeRaw === "upload" || vocalModeRaw === "none" ? vocalModeRaw : "tts";
    const instrumentalModeRaw = String(form.get("instrumentalMode") || "drone");
    const instrumentalMode =
      instrumentalModeRaw === "upload" || instrumentalModeRaw === "none"
        ? instrumentalModeRaw
        : "drone";

    const vocalUpload =
      vocalMode === "upload" ? await readUploadedAudioFile(form.get("vocalFile")) : null;
    const instUpload =
      instrumentalMode === "upload"
        ? await readUploadedAudioFile(form.get("instrumentalFile"))
        : null;

    const result = await postAudioStudioBinaryOnWorker("/audio-studio/mix", {
      vocalMode,
      lyrics: String(form.get("lyrics") || ""),
      voice: String(form.get("voice") || "hi-IN-MadhurNeural"),
      ratePercent: Number(form.get("ratePercent") || "-15"),
      pitchHz: Number(form.get("pitchHz") || "-6"),
      vocalBase64: vocalUpload?.base64,
      vocalExt: vocalUpload?.ext,
      instrumentalMode,
      instrumentalBase64: instUpload?.base64,
      instrumentalExt: instUpload?.ext,
      instrumentalVolume: Number(form.get("instrumentalVolume") || "0.34"),
      templeReverb: String(form.get("templeReverb") || "true") !== "false",
      droneDurationSec: Number(form.get("droneDurationSec") || "60"),
    });

    return new NextResponse(result.buffer, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": result.contentDisposition,
        ...(result.durationSec ? { "X-Audio-Duration-Sec": result.durationSec } : {}),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audio generation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
