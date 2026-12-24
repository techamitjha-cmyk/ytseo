import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";
const FFPROBE_BIN =
  process.env.FFPROBE_BIN ||
  path.join(path.dirname(FFMPEG_BIN), path.basename(FFMPEG_BIN).replace(/ffmpeg/i, "ffprobe"));
const TEMP_MEDIA_DIR = path.resolve(process.env.TEMP_MEDIA_DIR || "./tmp-media");

export type MotionKind =
  | "zoom_in"
  | "zoom_out"
  | "pan_left"
  | "pan_right"
  | "tilt_up"
  | "tilt_down";

export type SceneEffect = "auto" | "rain" | "flicker" | "golden" | "night" | "clean";

export interface StoryboardSceneInput {
  imageBase64: string;
  imageExt?: string;
  storyText?: string;
  prompt?: string;
  durationSec?: number;
  effect?: SceneEffect;
}

export interface StoryboardRenderInput {
  scenes: StoryboardSceneInput[];
  aspectRatio?: "16:9" | "9:16" | "1:1";
  globalPrompt?: string;
  transitionSec?: number;
  includeAmbientAudio?: boolean;
  enableFreeTts?: boolean;
  ttsVoice?: string;
  audioBase64?: string;
  audioExt?: string;
}

export interface StoryboardRenderResult {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  durationSec: number;
  voiceoverApplied: boolean;
  effectsCount: number;
}

const ALLOWED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const ALLOWED_AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac"]);
const AUTO_ROTATE: MotionKind[] = ["zoom_in", "pan_right", "zoom_out", "pan_left", "tilt_up"];
export const MAX_STORYBOARD_DURATION_SEC = 210; // 3:30 minutes max
export const MAX_STORYBOARD_PANELS = 15;

export function parseStoryboardMotion(prompt: string, index = 0): MotionKind {
  const p = (prompt || "").toLowerCase();
  if (/zoom\s*out|pull\s*back|reveal|wide/.test(p)) return "zoom_out";
  if (/pan\s*left|move\s*left|walk\s*left|slide\s*left/.test(p)) return "pan_left";
  if (/pan\s*right|move\s*right|walk\s*right|slide\s*right|walk/.test(p)) return "pan_right";
  if (/tilt\s*up|look\s*up|rise|sky|ascend/.test(p)) return "tilt_up";
  if (/tilt\s*down|look\s*down|descend/.test(p)) return "tilt_down";
  if (/zoom\s*in|push\s*in|close\s*up|focus|dramatic/.test(p)) return "zoom_in";
  return AUTO_ROTATE[index % AUTO_ROTATE.length];
}

export function detectSceneEffect(
  prompt: string,
  storyText: string,
  requested: SceneEffect = "auto"
): Exclude<SceneEffect, "auto"> {
  if (requested && requested !== "auto") return requested;
  const hay = `${prompt || ""} ${storyText || ""}`.toLowerCase();
  if (/rain|storm|barish|barsaat|thunder|बारिश|बरसात|तूफान|बूंद/.test(hay)) return "rain";
  if (/diya|deepak|lamp|lantern|flame|fire|candle|glow|दीपक|दीया|लैंप|रोशनी|आग|लौ/.test(hay)) {
    return "flicker";
  }
  if (/night|moon|star|raat|dark|रात|चाँद|तारे|अंधेरा/.test(hay)) return "night";
  if (/sun|sunrise|morning|dream|success|win|trophy|gold|सपना|जीत|सुबह|सफल|सूरज|खुश/.test(hay)) {
    return "golden";
  }
  return "clean";
}

function hash01(x: number): number {
  let h = x | 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function escapeFilterPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

function toSrtTimestamp(sec: number): string {
  const s = Math.max(0, sec);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")},${String(Math.min(999, ms)).padStart(3, "0")}`;
}

function runProcess(bin: string, args: string[], timeoutMs = 180_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
      reject(new Error(`${path.basename(bin)} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    child.stdout?.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
    child.stderr?.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else {
        const tail = stderr.trim().split(/\r?\n/).slice(-4).join(" | ");
        reject(new Error(tail || `${path.basename(bin)} exited with code ${code}`));
      }
    });
  });
}

async function probeDurationSec(filePath: string): Promise<number | null> {
  try {
    const out = await runProcess(
      FFPROBE_BIN,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", filePath],
      10_000
    );
    const val = parseFloat(out.trim());
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

// ---------- Free Procedural Atmospheric Overlay Loop (Rain / Golden Embers / Night Bokeh) ----------

async function buildAtmosphereOverlayLoop(
  effect: Exclude<SceneEffect, "auto" | "clean">,
  outMp4: string,
  isVertical: boolean,
  fps = 24
): Promise<boolean> {
  const W = isVertical ? 360 : 640;
  const H = isVertical ? 640 : 360;
  const frames = fps; // 1-second seamless loop!

  return new Promise((resolve) => {
    const ff = spawn(
      FFMPEG_BIN,
      [
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        `${W}x${H}`,
        "-r",
        String(fps),
        "-i",
        "pipe:0",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        outMp4,
      ],
      { stdio: ["pipe", "ignore", "ignore"] }
    );

    ff.on("error", () => resolve(false));
    ff.stdin?.on("error", () => { /* ignore EPIPE */ });
    ff.on("close", (code) => resolve(code === 0));

    const buf = Buffer.alloc(W * H * 3);
    for (let f = 0; f < frames; f++) {
      buf.fill(0);
      const t = f / frames;

      if (effect === "rain") {
        // Crisp slanted falling rain streaks!
        for (let i = 0; i < 165; i++) {
          const bx = hash01(i * 31 + 1) * W;
          const spd = 1.0 + Math.floor(hash01(i * 19 + 5) * 2); // Integer speed => seamless loop!
          const by = (((hash01(i * 57 + 3) + t * spd) % 1) * (H + 44)) - 22;
          const len = 18 + hash01(i * 73 + 7) * 26;
          const bright = 135 + Math.floor(hash01(i * 11 + 9) * 105);
          for (let k = 0; k < len; k++) {
            const px = Math.floor(bx - k * 0.22 + W) % W;
            const py = Math.floor(by + k);
            if (py < 0 || py >= H) continue;
            const fade = k / len;
            const idx = (py * W + px) * 3;
            buf[idx] = Math.min(255, buf[idx] + Math.floor(bright * 0.72 * fade));
            buf[idx + 1] = Math.min(255, buf[idx + 1] + Math.floor(bright * 0.86 * fade));
            buf[idx + 2] = Math.min(255, buf[idx + 2] + Math.floor(bright * fade));
          }
        }
      } else {
        // Soft glowing rising embers (flicker/golden) or twinkling night bokeh (night)
        const count = effect === "night" ? 48 : 38;
        const colR = effect === "night" ? 185 : 255;
        const colG = effect === "night" ? 215 : effect === "flicker" ? 185 : 215;
        const colB = effect === "night" ? 255 : 95;
        for (let i = 0; i < count; i++) {
          const drift = effect === "night" ? 6 : 14;
          const x = ((hash01(i * 41 + 2) * W + Math.sin(t * Math.PI * 2 + i) * drift) % W + W) % W;
          const spd = effect === "night" ? 0 : 1;
          const y = (((hash01(i * 67 + 4) - t * spd) % 1) + 1) % 1 * H;
          const r = (effect === "night" ? 2.2 : 3.2) + hash01(i * 29 + 8) * (effect === "night" ? 4.5 : 5.5);
          const pulse = 0.45 + 0.55 * Math.sin(t * Math.PI * 2 + i * 1.7);
          const ir = Math.ceil(r);
          for (let dy = -ir; dy <= ir; dy++) {
            const py = Math.floor(y) + dy;
            if (py < 0 || py >= H) continue;
            for (let dx = -ir; dx <= ir; dx++) {
              const px = Math.floor(x) + dx;
              if (px < 0 || px >= W) continue;
              const d = Math.sqrt(dx * dx + dy * dy);
              if (d >= r) continue;
              const a = Math.pow(1 - d / r, 2) * pulse;
              const idx = (py * W + px) * 3;
              buf[idx] = Math.min(255, buf[idx] + Math.floor(colR * a));
              buf[idx + 1] = Math.min(255, buf[idx + 1] + Math.floor(colG * a));
              buf[idx + 2] = Math.min(255, buf[idx + 2] + Math.floor(colB * a));
            }
          }
        }
      }
      ff.stdin?.write(buf);
    }
    ff.stdin?.end();
  });
}

// ---------- Free Hindi & English Voiceover TTS (edge-tts -> Google TTS fallback) ----------

function splitTextForTts(raw: string, maxLen = 175): string[] {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const sentences = clean.split(/(?<=[.!?।,])\s+/);
  const chunks: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (!cur) cur = s;
    else if ((cur + " " + s).length <= maxLen) cur += " " + s;
    else {
      chunks.push(cur);
      cur = s;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.flatMap((c) => {
    if (c.length <= maxLen) return [c];
    const parts: string[] = [];
    for (let i = 0; i < c.length; i += maxLen) parts.push(c.slice(i, i + maxLen));
    return parts;
  });
}

async function generateSceneTtsMp3(
  text: string,
  voice: string,
  outMp3: string,
  jobDir: string,
  idx: number
): Promise<boolean> {
  const clean = text.trim();
  if (clean.length < 2) return false;
  const voicePrefix = voice.split("-")[0]?.toLowerCase() || "";
  const supportedLangs = new Set(["hi", "en", "mr", "bn", "ta", "te", "gu", "pa", "kn", "ml", "ur"]);
  const isHindiScript = /[\u0900-\u097F]/.test(clean);
  const langCode = supportedLangs.has(voicePrefix)
    ? voicePrefix
    : isHindiScript
    ? "hi"
    : "en";

  // Priority 1: Free edge-tts neural voice (if installed on PATH)
  try {
    await runProcess("edge-tts", ["--voice", voice, "--text", clean, "--write-media", outMp3], 25_000);
    if (fsSync.existsSync(outMp3) && fsSync.statSync(outMp3).size > 500) {
      return true;
    }
  } catch {
    // Fallback to free Google Translate TTS
  }

  // Priority 2: Free Google Translate TTS (no API key, supports crisp Hindi & English!)
  try {
    const chunks = splitTextForTts(clean, 170);
    const partFiles: string[] = [];
    for (let c = 0; c < chunks.length; c++) {
      const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${langCode}&q=${encodeURIComponent(
        chunks[c]
      )}`;
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 300) continue;
      const partPath = path.join(jobDir, `tts_${idx}_${c}.mp3`);
      await fs.writeFile(partPath, buf);
      partFiles.push(partPath);
    }
    if (partFiles.length === 1) {
      await fs.copyFile(partFiles[0], outMp3);
      return true;
    }
    if (partFiles.length > 1) {
      const listPath = path.join(jobDir, `tts_${idx}.txt`);
      await fs.writeFile(
        listPath,
        partFiles.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
        "utf8"
      );
      await runProcess(
        FFMPEG_BIN,
        ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", outMp3],
        20_000
      );
      return fsSync.existsSync(outMp3) && fsSync.statSync(outMp3).size > 500;
    }
  } catch {
    // Offline fallback: skip TTS gracefully
  }

  return false;
}

function buildZoomPanExpr(motion: MotionKind, frames: number): { z: string; x: string; y: string } {
  const safeF = Math.max(2, frames);
  switch (motion) {
    case "zoom_out":
      return {
        z: `if(eq(on,0),1.18,max(1.0,1.18-0.18*(on/${safeF})))`,
        x: "iw/2-(iw/zoom/2)",
        y: "ih/2-(ih/zoom/2)",
      };
    case "pan_left":
      return {
        z: "1.14",
        x: `(iw-iw/zoom)*(1-on/${safeF})`,
        y: "ih/2-(ih/zoom/2)",
      };
    case "pan_right":
      return {
        z: "1.14",
        x: `(iw-iw/zoom)*(on/${safeF})`,
        y: "ih/2-(ih/zoom/2)",
      };
    case "tilt_up":
      return {
        z: "1.14",
        x: "iw/2-(iw/zoom/2)",
        y: `(ih-ih/zoom)*(1-on/${safeF})`,
      };
    case "tilt_down":
      return {
        z: "1.14",
        x: "iw/2-(iw/zoom/2)",
        y: `(ih-ih/zoom)*(on/${safeF})`,
      };
    default:
      return {
        z: `min(1.18,1.0+0.18*(on/${safeF}))`,
        x: "iw/2-(iw/zoom/2)",
        y: "ih/2-(ih/zoom/2)",
      };
  }
}

export async function renderStoryboardVideo(
  input: StoryboardRenderInput
): Promise<StoryboardRenderResult> {
  const rawScenes = Array.isArray(input.scenes)
    ? input.scenes.slice(0, MAX_STORYBOARD_PANELS)
    : [];
  if (rawScenes.length === 0) {
    throw new Error("Upload at least 1 storyboard image to create your video.");
  }

  const rawRatio = input.aspectRatio || "16:9";
  const isVertical = rawRatio === "9:16";
  const isSquare = rawRatio === "1:1";
  const width = isSquare ? 720 : isVertical ? 720 : 1280;
  const height = isSquare ? 720 : isVertical ? 1280 : 720;
  const fps = 24;
  const globalPrompt = (input.globalPrompt || "").trim();
  const transitionSec = rawScenes.length > 1
    ? Math.max(0.2, Math.min(1.2, Number(input.transitionSec) || 0.6))
    : 0;
  const ttsVoice = (input.ttsVoice || "hi-IN-MadhurNeural").trim();
  const useFreeTts = Boolean(input.enableFreeTts) && !input.audioBase64;

  const jobDir = path.join(TEMP_MEDIA_DIR, `sb-${crypto.randomUUID()}`);
  await fs.mkdir(jobDir, { recursive: true });

  try {
    // Pre-build reusable 1-second atmospheric overlay loops lazily (cache per effect)
    const overlayCache = new Map<string, string>();
    const getOverlayLoop = async (effect: Exclude<SceneEffect, "auto" | "clean">): Promise<string | null> => {
      if (overlayCache.has(effect)) return overlayCache.get(effect)!;
      const outPath = path.join(jobDir, `fx_loop_${effect}.mp4`);
      const ok = await buildAtmosphereOverlayLoop(effect, outPath, isVertical, fps);
      if (ok) {
        overlayCache.set(effect, outPath);
        return outPath;
      }
      return null;
    };

    const clipPaths: string[] = [];
    const sceneTtsFiles: Array<{ file: string | null; dur: number }> = [];
    const sceneTimings: Array<{ start: number; end: number; text: string }> = [];
    let cursor = 0;
    let effectsCount = 0;
    let voiceoverApplied = false;

    for (let i = 0; i < rawScenes.length; i++) {
      const sc = rawScenes[i];
      if (!sc || typeof sc.imageBase64 !== "string" || sc.imageBase64.length < 20) {
        throw new Error(`Storyboard panel ${i + 1} is missing image data.`);
      }
      const rawExt = (sc.imageExt || ".png").toLowerCase();
      const ext = ALLOWED_IMAGE_EXTS.has(rawExt) ? rawExt : ".png";
      const imgPath = path.join(jobDir, `panel_${i}${ext}`);
      await fs.writeFile(imgPath, Buffer.from(sc.imageBase64, "base64"));

      const text = (sc.storyText || "").trim();
      let dur = Math.max(3, Math.min(45, Number(sc.durationSec) || 6));

      // Optional Free Hindi/English Spoken Narration TTS per scene!
      let sceneTtsPath: string | null = null;
      if (useFreeTts && text.length >= 2) {
        const candidateMp3 = path.join(jobDir, `scene_tts_${i}.mp3`);
        const ok = await generateSceneTtsMp3(text, ttsVoice, candidateMp3, jobDir, i);
        if (ok) {
          const spokenDur = await probeDurationSec(candidateMp3);
          if (spokenDur) {
            dur = Math.min(45, Math.max(dur, Math.ceil((spokenDur + 0.65) * 10) / 10));
          }
          sceneTtsPath = candidateMp3;
          voiceoverApplied = true;
        }
      }

      const frames = Math.round(dur * fps);
      const motion = parseStoryboardMotion(`${sc.prompt || ""} ${globalPrompt}`, i);
      const zp = buildZoomPanExpr(motion, frames);
      const effect = detectSceneEffect(`${sc.prompt || ""} ${globalPrompt}`, text, sc.effect || "auto");
      if (effect !== "clean") effectsCount++;

      // Step 1: Aspect-safe framing with blurred backdrop
      const framedPath = path.join(jobDir, `framed_${i}.png`);
      await runProcess(
        FFMPEG_BIN,
        [
          "-y",
          "-i",
          imgPath,
          "-filter_complex",
          `[0:v]split=2[bg][fg];[bg]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},boxblur=24:6,eq=brightness=-0.10[bgout];[fg]scale=${width}:${height}:force_original_aspect_ratio=decrease[fgout];[bgout][fgout]overlay=(W-w)/2:(H-h)/2,setsar=1[vout]`,
          "-map",
          "[vout]",
          "-frames:v",
          "1",
          framedPath,
        ],
        60_000
      );

      // Step 2: Camera motion + atmospheric animated overlay (rain / diya flicker / golden embers / night bokeh!)
      const clipPath = path.join(jobDir, `clip_${i}.mp4`);
      const scaleUpW = isSquare ? 1080 : isVertical ? 1080 : 1920;
      const scaleUpH = isSquare ? 1080 : isVertical ? 1920 : 1080;

      const grade =
        effect === "rain"
          ? ",eq=brightness=-0.04:contrast=1.08:saturation=0.84,colorbalance=rs=-0.04:bs=0.08,vignette=PI/3.8"
          : effect === "flicker"
          ? ",eq=brightness='0.045*sin(2*PI*t*3.1)+0.025*sin(2*PI*t*7.3)':saturation=1.14,colorbalance=rs=0.08:gs=0.03:bs=-0.05,vignette=PI/4.2"
          : effect === "golden"
          ? ",eq=brightness='0.025*sin(2*PI*t*0.8)':contrast=1.05:saturation=1.12,colorbalance=rs=0.06:gs=0.03:bs=-0.04,vignette=PI/4.8"
          : effect === "night"
          ? ",eq=brightness=-0.05:contrast=1.10:saturation=0.95,colorbalance=rs=-0.03:bs=0.09,vignette=PI/3.6"
          : ",eq=contrast=1.04:saturation=1.04,vignette=PI/5.2";

      const overlayLoop = effect !== "clean" ? await getOverlayLoop(effect) : null;
      if (overlayLoop) {
        const opacity = effect === "rain" ? "0.68" : effect === "flicker" ? "0.78" : "0.62";
        await runProcess(
          FFMPEG_BIN,
          [
            "-y",
            "-i",
            framedPath,
            "-stream_loop",
            "-1",
            "-i",
            overlayLoop,
            "-filter_complex",
            `[0:v]scale=${scaleUpW}:${scaleUpH},zoompan=z='${zp.z}':x='${zp.x}':y='${zp.y}':d=${frames}:s=${width}x${height}:fps=${fps}${grade},format=gbrp[base];[1:v]scale=${width}:${height},format=gbrp[ov];[base][ov]blend=all_mode=screen:all_opacity=${opacity},setsar=1,settb=AVTB,format=yuv420p[vout]`,
            "-map",
            "[vout]",
            "-frames:v",
            String(frames),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            "-r",
            String(fps),
            clipPath,
          ],
          180_000
        );
      } else {
        await runProcess(
          FFMPEG_BIN,
          [
            "-y",
            "-i",
            framedPath,
            "-vf",
            `scale=${scaleUpW}:${scaleUpH},zoompan=z='${zp.z}':x='${zp.x}':y='${zp.y}':d=${frames}:s=${width}x${height}:fps=${fps}${grade},setsar=1,settb=AVTB,format=yuv420p`,
            "-frames:v",
            String(frames),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            "-r",
            String(fps),
            clipPath,
          ],
          180_000
        );
      }

      clipPaths.push(clipPath);
      sceneTtsFiles.push({ file: sceneTtsPath, dur });
      const start = i === 0 ? 0 : Math.max(0, cursor - transitionSec);
      const end = start + dur;
      sceneTimings.push({ start, end, text });
      cursor = end;
    }

    const totalDuration = Math.min(MAX_STORYBOARD_DURATION_SEC + 60, Math.max(3, Math.round(cursor * 10) / 10));

    // Step 3: Crossfade video panels
    const mergedVideoPath = path.join(jobDir, "merged.mp4");
    if (clipPaths.length === 1) {
      await fs.copyFile(clipPaths[0], mergedVideoPath);
    } else {
      const inputs: string[] = [];
      for (const cp of clipPaths) inputs.push("-i", cp);
      const filterParts: string[] = [];
      let prevLabel = "[0:v]";
      let offset = Math.max(0.5, sceneTimings[0].end - sceneTimings[0].start - transitionSec);
      for (let i = 1; i < clipPaths.length; i++) {
        const outLabel = i === clipPaths.length - 1 ? "[vout]" : `[vx${i}]`;
        filterParts.push(
          `${prevLabel}[${i}:v]xfade=transition=fade:duration=${transitionSec}:offset=${offset.toFixed(2)}${outLabel}`
        );
        prevLabel = outLabel;
        offset = Math.max(0.5, offset + (sceneTimings[i].end - sceneTimings[i].start) - transitionSec);
      }
      await runProcess(
        FFMPEG_BIN,
        [
          ...inputs,
          "-y",
          "-filter_complex",
          filterParts.join(";"),
          "-map",
          "[vout]",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-pix_fmt",
          "yuv420p",
          mergedVideoPath,
        ],
        240_000
      );
    }

    // Step 4: Build synced narration track (if free TTS succeeded for any scene!)
    let narrationTrackPath: string | null = null;
    if (voiceoverApplied) {
      const paddedParts: string[] = [];
      for (let i = 0; i < sceneTtsFiles.length; i++) {
        const targetDur = Math.max(1, sceneTimings[i].end - sceneTimings[i].start - (i === sceneTtsFiles.length - 1 ? 0 : transitionSec));
        const partOut = path.join(jobDir, `aud_part_${i}.m4a`);
        const src = sceneTtsFiles[i].file;
        if (src) {
          await runProcess(
            FFMPEG_BIN,
            [
              "-y",
              "-i",
              src,
              "-af",
              `apad=whole_dur=${targetDur.toFixed(2)}`,
              "-t",
              targetDur.toFixed(2),
              "-ar",
              "44100",
              "-ac",
              "2",
              "-c:a",
              "aac",
              "-b:a",
              "128k",
              partOut,
            ],
            30_000
          );
        } else {
          await runProcess(
            FFMPEG_BIN,
            [
              "-y",
              "-f",
              "lavfi",
              "-t",
              targetDur.toFixed(2),
              "-i",
              "anullsrc=r=44100:cl=stereo",
              "-c:a",
              "aac",
              "-b:a",
              "128k",
              partOut,
            ],
            20_000
          );
        }
        paddedParts.push(partOut);
      }
      const listFile = path.join(jobDir, "narration_list.txt");
      await fs.writeFile(
        listFile,
        paddedParts.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
        "utf8"
      );
      narrationTrackPath = path.join(jobDir, "narration.m4a");
      await runProcess(
        FFMPEG_BIN,
        ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", narrationTrackPath],
        30_000
      );
    }

    // Step 5: UTF-8 Hindi/English SRT Subtitles + Final Audio Mix
    const srtEntries = sceneTimings
      .filter((t) => t.text.length > 0)
      .map(
        (t, idx) =>
          `${idx + 1}\n${toSrtTimestamp(t.start + 0.15)} --> ${toSrtTimestamp(Math.max(t.start + 0.8, t.end - 0.15))}\n${t.text.slice(0, 220)}\n`
      );
    let srtPath: string | null = null;
    if (srtEntries.length > 0) {
      srtPath = path.join(jobDir, "story.srt");
      await fs.writeFile(srtPath, srtEntries.join("\n"), "utf8");
    }

    let uploadedAudioPath: string | null = null;
    if (input.audioBase64 && input.audioBase64.length > 40) {
      const aExtRaw = (input.audioExt || ".mp3").toLowerCase();
      const aExt = ALLOWED_AUDIO_EXTS.has(aExtRaw) ? aExtRaw : ".mp3";
      uploadedAudioPath = path.join(jobDir, `audio${aExt}`);
      await fs.writeFile(uploadedAudioPath, Buffer.from(input.audioBase64, "base64"));
    }

    const finalPath = path.join(jobDir, "final-storyboard.mp4");
    const finalArgs: string[] = ["-y", "-i", mergedVideoPath];
    const subFont = process.platform === "win32" ? "Nirmala UI" : "Noto Sans Devanagari";
    const subFilter =
      srtPath && fsSync.existsSync(srtPath)
        ? `subtitles='${escapeFilterPath(srtPath)}':force_style='FontName=${subFont},FontSize=${isVertical ? 18 : 22},PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H99000000,BorderStyle=3,Outline=2,Alignment=2,MarginV=${isVertical ? 48 : 32},WrapStyle=1'`
        : null;

    const droneExpr = "0.07*sin(2*PI*130.81*t)+0.045*sin(2*PI*196*t)+0.03*sin(2*PI*261.63*t)";
    const includeDrone = input.includeAmbientAudio !== false;

    if (uploadedAudioPath) {
      finalArgs.push("-i", uploadedAudioPath);
      if (subFilter) finalArgs.push("-vf", subFilter);
      finalArgs.push("-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "128k", "-shortest");
    } else if (narrationTrackPath && includeDrone) {
      // Mix spoken Hindi/English voiceover (loud & clear) + soft ambient background drone!
      finalArgs.push(
        "-i",
        narrationTrackPath,
        "-f",
        "lavfi",
        "-t",
        String(totalDuration),
        "-i",
        `aevalsrc='${droneExpr}':s=44100:c=stereo,afade=t=in:st=0:d=1.5,afade=t=out:st=${Math.max(0, totalDuration - 1.5)}:d=1.5`
      );
      const fc = [
        ...(subFilter ? [`[0:v]${subFilter}[vout]`] : []),
        "[1:a]volume=1.15[vox];[2:a]volume=0.22[bg];[vox][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]",
      ].join(";");
      finalArgs.push("-filter_complex", fc, "-map", subFilter ? "[vout]" : "0:v", "-map", "[aout]", "-c:a", "aac", "-b:a", "128k", "-shortest");
    } else if (narrationTrackPath) {
      finalArgs.push("-i", narrationTrackPath);
      if (subFilter) finalArgs.push("-vf", subFilter);
      finalArgs.push("-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "128k", "-shortest");
    } else if (includeDrone) {
      finalArgs.push(
        "-f",
        "lavfi",
        "-t",
        String(totalDuration),
        "-i",
        `aevalsrc='${droneExpr}':s=44100:c=stereo,afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(0, totalDuration - 1.2)}:d=1.2`
      );
      if (subFilter) finalArgs.push("-vf", subFilter);
      finalArgs.push("-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "128k", "-shortest");
    } else if (subFilter) {
      finalArgs.push("-vf", subFilter);
    }

    finalArgs.push(
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "22",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      finalPath
    );

    await runProcess(FFMPEG_BIN, finalArgs, 240_000);

    const buffer = await fs.readFile(finalPath);
    const ratioTag = isSquare ? "1x1" : isVertical ? "9x16" : "16x9";
    return {
      buffer,
      fileName: `storyboard-video-${ratioTag}-${Math.round(totalDuration)}s.mp4`,
      mimeType: "video/mp4",
      durationSec: totalDuration,
      voiceoverApplied,
      effectsCount,
    };
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
