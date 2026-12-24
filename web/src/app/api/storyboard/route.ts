import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  renderStoryboardOnWorker,
  type StoryboardEffect,
  type StoryboardScenePayload,
} from "@/lib/worker-client";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_PANELS = 15;
const MAX_TOTAL_SEC = 210; // 3:30 minutes

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "overview") && !canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Storyboard Studio access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`storyboard:${user.id}`, 8, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Storyboard render limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const form = await req.formData();
    const metaRaw = String(form.get("metadata") || "{}");
    const meta = JSON.parse(metaRaw) as {
      aspectRatio?: "16:9" | "9:16" | "1:1";
      globalPrompt?: string;
      transitionSec?: number;
      includeAmbientAudio?: boolean;
      enableFreeTts?: boolean;
      ttsVoice?: string;
      scenes?: Array<{ storyText?: string; prompt?: string; durationSec?: number; effect?: string }>;
    };

    const sceneMetas = Array.isArray(meta.scenes) ? meta.scenes.slice(0, MAX_PANELS) : [];
    const scenes: StoryboardScenePayload[] = [];

    for (let i = 0; i < sceneMetas.length; i++) {
      const file = form.get(`image_${i}`);
      if (!file || typeof file === "string") continue;
      if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: `Panel ${i + 1} image must be between 1 B and 10 MB.` },
          { status: 400 }
        );
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const rawFx = sceneMetas[i]?.effect;
      const fx: StoryboardEffect =
        rawFx === "rain" ||
        rawFx === "flicker" ||
        rawFx === "golden" ||
        rawFx === "night" ||
        rawFx === "clean"
          ? rawFx
          : "auto";
      scenes.push({
        imageBase64: buf.toString("base64"),
        imageExt: path.extname(file.name || "") || ".png",
        storyText: String(sceneMetas[i]?.storyText || "").slice(0, 260),
        prompt: String(sceneMetas[i]?.prompt || "").slice(0, 200),
        durationSec: Math.max(3, Math.min(45, Number(sceneMetas[i]?.durationSec) || 6)),
        effect: fx,
      });
    }

    const totalSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);
    if (totalSec > MAX_TOTAL_SEC + 1) {
      return NextResponse.json(
        { error: `Total duration (${totalSec}s) exceeds the 3:30 minute (210s) limit.` },
        { status: 400 }
      );
    }

    if (scenes.length === 0) {
      return NextResponse.json(
        { error: "Please upload at least 1 storyboard image." },
        { status: 400 }
      );
    }

    let audioBase64: string | undefined;
    let audioExt: string | undefined;
    const audioFile = form.get("audioFile");
    if (audioFile && typeof audioFile !== "string" && audioFile.size > 0) {
      if (audioFile.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { error: "Audio file must be 25 MB or smaller." },
          { status: 400 }
        );
      }
      audioBase64 = Buffer.from(await audioFile.arrayBuffer()).toString("base64");
      audioExt = path.extname(audioFile.name || "") || ".mp3";
    }

    const rawRatio = meta.aspectRatio;
    const aspectRatio: "16:9" | "9:16" | "1:1" =
      rawRatio === "9:16" || rawRatio === "1:1" ? rawRatio : "16:9";
    const result = await renderStoryboardOnWorker({
      scenes,
      aspectRatio,
      globalPrompt: String(meta.globalPrompt || "").slice(0, 400),
      transitionSec: Math.max(0.2, Math.min(1.2, Number(meta.transitionSec ?? 0.6))),
      includeAmbientAudio: meta.includeAmbientAudio !== false,
      enableFreeTts: Boolean(meta.enableFreeTts),
      ttsVoice: typeof meta.ttsVoice === "string" ? meta.ttsVoice : "hi-IN-MadhurNeural",
      audioBase64,
      audioExt,
    });

    return new NextResponse(result.buffer, {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": result.contentDisposition,
        "X-Storyboard-Voiceover": result.voiceoverApplied ? "1" : "0",
        ...(result.effectsCount ? { "X-Storyboard-Effects": result.effectsCount } : {}),
        ...(result.durationSec ? { "X-Storyboard-Duration-Sec": result.durationSec } : {}),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to render storyboard video." },
      { status: 400 }
    );
  }
}
