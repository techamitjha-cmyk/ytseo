import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";
const TEMP_MEDIA_DIR = path.resolve(process.env.TEMP_MEDIA_DIR || "./tmp-media");

const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac", ".webm", ".opus"]);

export interface MediaConvertInput {
  mode: "video_compress" | "audio_convert";
  fileBase64: string;
  fileExt: string;
  quality?: "high" | "balanced" | "small";
  resolution?: "original" | "1080p" | "720p" | "480p";
  aspectRatio?: "original" | "16:9" | "9:16" | "1:1";
  audioFormat?: "mp3" | "wav" | "m4a" | "ogg" | "aac" | "flac";
  audioBitrate?: "96k" | "128k" | "192k" | "320k";
}

export interface MediaConvertResult {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  originalBytes: number;
  outputBytes: number;
}

function runFfmpeg(args: string[], timeoutMs = 180_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG_BIN, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
      reject(new Error(`FFmpeg timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    child.stderr?.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else {
        const tail = stderr.trim().split(/\r?\n/).slice(-4).join(" | ");
        reject(new Error(tail || `FFmpeg exited with code ${code}`));
      }
    });
  });
}

function audioMime(fmt: string): string {
  switch (fmt) {
    case "wav": return "audio/wav";
    case "m4a": return "audio/mp4";
    case "ogg": return "audio/ogg";
    case "aac": return "audio/aac";
    case "flac": return "audio/flac";
    default: return "audio/mpeg";
  }
}

export async function convertMediaFile(input: MediaConvertInput): Promise<MediaConvertResult> {
  if (!input.fileBase64 || input.fileBase64.length < 20) {
    throw new Error("Uploaded file is empty.");
  }

  const rawBuf = Buffer.from(input.fileBase64, "base64");
  const originalBytes = rawBuf.length;
  const rawExt = (input.fileExt || "").toLowerCase();

  const jobDir = path.join(TEMP_MEDIA_DIR, `mt-${crypto.randomUUID()}`);
  await fs.mkdir(jobDir, { recursive: true });

  try {
    if (input.mode === "video_compress") {
      const ext = VIDEO_EXTS.has(rawExt) ? rawExt : ".mp4";
      const inPath = path.join(jobDir, `input${ext}`);
      const outPath = path.join(jobDir, "compressed.mp4");
      await fs.writeFile(inPath, rawBuf);

      const crf =
        input.quality === "high" ? "23" : input.quality === "small" ? "32" : "27";
      const targetAspect = input.aspectRatio || "original";
      const targetRes = input.resolution || "720p";

      const args: string[] = ["-y", "-i", inPath];

      if (targetAspect === "16:9" || targetAspect === "9:16" || targetAspect === "1:1") {
        const base = targetRes === "1080p" ? 1080 : targetRes === "480p" ? 480 : 720;
        const w =
          targetAspect === "1:1"
            ? base
            : targetAspect === "9:16"
            ? base
            : Math.round((base * 16) / 9 / 2) * 2;
        const h =
          targetAspect === "1:1"
            ? base
            : targetAspect === "9:16"
            ? Math.round((base * 16) / 9 / 2) * 2
            : base;
        args.push(
          "-filter_complex",
          `[0:v]split=2[bg][fg];[bg]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=20:5,eq=brightness=-0.1[b];[fg]scale=${w}:${h}:force_original_aspect_ratio=decrease[f];[b][f]overlay=(W-w)/2:(H-h)/2,setsar=1[v]`,
          "-map",
          "[v]",
          "-map",
          "0:a?"
        );
      } else if (targetRes === "1080p" || targetRes === "720p" || targetRes === "480p") {
        const h = targetRes === "1080p" ? 1080 : targetRes === "480p" ? 480 : 720;
        args.push("-vf", `scale=-2:'min(${h},ih)',setsar=1`);
      }

      args.push(
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        crf,
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        input.quality === "small" ? "96k" : "128k",
        "-movflags",
        "+faststart",
        outPath
      );

      await runFfmpeg(args, 240_000);
      const buffer = await fs.readFile(outPath);
      const suffix = targetAspect !== "original" ? targetAspect.replace(":", "x") : targetRes;
      return {
        buffer,
        fileName: `compressed-${suffix}.mp4`,
        mimeType: "video/mp4",
        originalBytes,
        outputBytes: buffer.length,
      };
    }

    // Audio conversion
    const ext = AUDIO_EXTS.has(rawExt) ? rawExt : ".mp3";
    const inPath = path.join(jobDir, `input${ext}`);
    const outFmt =
      input.audioFormat === "wav" ||
      input.audioFormat === "m4a" ||
      input.audioFormat === "ogg" ||
      input.audioFormat === "aac" ||
      input.audioFormat === "flac"
        ? input.audioFormat
        : "mp3";
    const bitrate =
      input.audioBitrate === "96k" ||
      input.audioBitrate === "192k" ||
      input.audioBitrate === "320k"
        ? input.audioBitrate
        : "128k";
    const outPath = path.join(jobDir, `converted.${outFmt}`);
    await fs.writeFile(inPath, rawBuf);

    const args: string[] = ["-y", "-i", inPath, "-vn"];
    if (outFmt === "mp3") args.push("-c:a", "libmp3lame", "-b:a", bitrate);
    else if (outFmt === "wav") args.push("-c:a", "pcm_s16le", "-ar", "44100");
    else if (outFmt === "m4a") args.push("-c:a", "aac", "-b:a", bitrate);
    else if (outFmt === "aac") args.push("-c:a", "aac", "-b:a", bitrate);
    else if (outFmt === "ogg") args.push("-c:a", "libvorbis", "-b:a", bitrate);
    else if (outFmt === "flac") args.push("-c:a", "flac");
    args.push(outPath);

    await runFfmpeg(args, 120_000);
    const buffer = await fs.readFile(outPath);
    return {
      buffer,
      fileName: `converted.${outFmt}`,
      mimeType: audioMime(outFmt),
      originalBytes,
      outputBytes: buffer.length,
    };
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
