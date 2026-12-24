import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { resolveYtDlpCommand } from "./runner";

const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";
const TEMP_MEDIA_DIR = path.resolve(process.env.TEMP_MEDIA_DIR || "./tmp-media");

export interface ShortClipInput {
  videoUrl: string;
  startSec: number;
  durationSec: number;
  captionText?: string;
  burnSubtitles?: boolean;
}

export interface ShortClipResult {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  durationSec: number;
  subtitlesApplied: boolean;
}

export interface DetectedShortSegment {
  id: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  score: number;
  source: "heatmap" | "smart_structure";
  label: string;
  reason: string;
}

export interface ShortSeoPack {
  title: string;
  description: string;
  hashtags: string[];
  relatedVideoTip: string;
}

export interface DetectShortSegmentsResult {
  videoId: string;
  videoUrl: string;
  videoTitle: string;
  durationSeconds: number;
  hasHeatmap: boolean;
  segments: DetectedShortSegment[];
  seoPack: ShortSeoPack;
}

export interface HeatmapPoint {
  start_time: number;
  end_time: number;
  value: number;
}

function isValidYoutubeUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    return (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtu.be" ||
      host === "music.youtube.com"
    );
  } catch {
    return false;
  }
}

function resolveOverlayFontPath(): string | null {
  const candidates = [
    process.env.TICKER_FONT_PATH,
    "C:\\Windows\\Fonts\\Nirmala.ttc",
    "C:\\Windows\\Fonts\\segoeui.ttf",
    "C:\\Windows\\Fonts\\arial.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fsSync.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function escapeFfmpegFilterPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

function runProcess(
  bin: string,
  args: string[],
  timeoutMs = 180_000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
      reject(new Error(`${path.basename(bin)} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout?.on("data", (d: Buffer) => {
      stdout += d.toString("utf8");
    });
    child.stderr?.on("data", (d: Buffer) => {
      stderr += d.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const tail = stderr.trim().split(/\r?\n/).slice(-4).join(" | ");
        reject(new Error(tail || `${path.basename(bin)} exited with code ${code}`));
      }
    });
  });
}

function formatHms(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function pickBestHeatmapSegments(
  heatmap: HeatmapPoint[],
  videoDurationSec: number,
  targetDurationSec: number,
  count = 3
): DetectedShortSegment[] {
  const dur = Math.max(targetDurationSec, Math.floor(videoDurationSec || 0));
  if (!Array.isArray(heatmap) || heatmap.length < 3 || dur <= 0) return [];

  const valid = heatmap
    .filter(
      (p) =>
        Number.isFinite(p.start_time) &&
        Number.isFinite(p.end_time) &&
        Number.isFinite(p.value) &&
        p.end_time > p.start_time
    )
    .sort((a, b) => a.start_time - b.start_time);

  if (valid.length < 3) return [];

  const clipLen = Math.min(Math.max(10, targetDurationSec), dur);
  const maxStart = Math.max(0, dur - clipLen);
  const step = Math.max(5, Math.round(clipLen / 4));

  const windows: Array<{ startSec: number; avgValue: number; peakValue: number }> = [];
  for (let start = 0; start <= maxStart; start += step) {
    const end = start + clipLen;
    let sum = 0;
    let weight = 0;
    let peak = 0;
    for (const p of valid) {
      const overlap = Math.min(end, p.end_time) - Math.max(start, p.start_time);
      if (overlap > 0) {
        sum += p.value * overlap;
        weight += overlap;
        if (p.value > peak) peak = p.value;
      }
    }
    if (weight > 0) {
      windows.push({
        startSec: start,
        avgValue: sum / weight,
        peakValue: peak,
      });
    }
  }

  windows.sort((a, b) => b.avgValue + b.peakValue * 0.35 - (a.avgValue + a.peakValue * 0.35));

  const maxScoreRef = Math.max(
    0.01,
    ...windows.map((w) => w.avgValue)
  );
  const picked: DetectedShortSegment[] = [];
  const minGap = Math.max(15, Math.round(clipLen * 0.65));

  for (const w of windows) {
    if (picked.length >= count) break;
    const overlaps = picked.some(
      (p) => Math.abs(p.startSec - w.startSec) < minGap
    );
    if (overlaps) continue;
    const pct = Math.min(100, Math.max(40, Math.round((w.avgValue / maxScoreRef) * 100)));
    picked.push({
      id: `hm-${picked.length + 1}`,
      startSec: w.startSec,
      endSec: w.startSec + clipLen,
      durationSec: clipLen,
      score: pct,
      source: "heatmap",
      label: `Highlight #${picked.length + 1} (Most Replayed)`,
      reason: `Audience replay intensity ${pct}% — strong viewer retention peak.`,
    });
  }

  return picked;
}

export function buildFallbackShortSegments(
  videoDurationSec: number,
  targetDurationSec: number
): DetectedShortSegment[] {
  const dur = Math.max(15, Math.floor(videoDurationSec || 180));
  const clipLen = Math.min(Math.max(10, targetDurationSec), dur);
  const maxStart = Math.max(0, dur - clipLen);

  if (maxStart === 0) {
    return [
      {
        id: "smart-1",
        startSec: 0,
        endSec: clipLen,
        durationSec: clipLen,
        score: 85,
        source: "smart_structure",
        label: "Full Clip Segment",
        reason: "Video is already Short-length — ready to reformat to 9:16.",
      },
    ];
  }

  const ratios: Array<{ r: number; score: number; label: string; reason: string }> = [
    {
      r: 0.12,
      score: 88,
      label: "Opening Hook / First Verse",
      reason: "Right after the intro when main chant/topic starts clearly.",
    },
    {
      r: 0.45,
      score: 82,
      label: "Mid-Video Peak / Chorus",
      reason: "Usually captures the most energetic devotional or focal moment.",
    },
    {
      r: 0.72,
      score: 76,
      label: "Closing Climax / Highlight",
      reason: "Strong emotional payoff ideal for teasing the full video.",
    },
  ];

  const used = new Set<number>();
  return ratios.map((item, idx) => {
    let startSec = Math.min(maxStart, Math.max(0, Math.round(dur * item.r)));
    if (used.has(startSec)) {
      startSec = Math.min(maxStart, startSec + Math.round(clipLen * 0.5));
    }
    used.add(startSec);
    return {
      id: `smart-${idx + 1}`,
      startSec,
      endSec: Math.min(dur, startSec + clipLen),
      durationSec: Math.min(clipLen, Math.max(5, dur - startSec)),
      score: item.score,
      source: "smart_structure",
      label: item.label,
      reason: item.reason,
    };
  });
}

export function buildShortMetadata(input: {
  videoTitle: string;
  videoUrl: string;
  tags?: string[];
}): ShortSeoPack {
  const mainTopic =
    input.videoTitle
      .split(/[|•·—–]+/)[0]
      ?.trim()
      .slice(0, 52) || input.videoTitle.trim().slice(0, 52);

  const rawTitle = `${mainTopic} 🙏 #Shorts`;
  const title = rawTitle.length <= 70 ? rawTitle : `${mainTopic.slice(0, 60).trim()} #Shorts`;

  const seen = new Set<string>(["shorts", "youtubeshorts"]);
  const hashtags = ["#Shorts", "#YouTubeShorts"];

  const tagPool = [mainTopic, ...(input.tags || []).slice(0, 5)];
  for (const raw of tagPool) {
    const cleaned = raw
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join("");
    if (cleaned.length >= 3 && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      hashtags.push(`#${cleaned}`);
    }
    if (hashtags.length >= 6) break;
  }

  const description = [
    `${mainTopic} ✨`,
    "",
    `Watch the FULL video / 24/7 Live stream here:`,
    `${input.videoUrl}`,
    "",
    "Subscribe for daily devotionals, mantras & nonstop live streams! 🙏",
    "",
    hashtags.join(" "),
  ].join("\n");

  const relatedVideoTip =
    'In YouTube Studio when uploading this Short, set "Related Video" to the original full video or your active 24/7 Live stream so viewers jump straight in.';

  return { title, description, hashtags, relatedVideoTip };
}

export async function detectBestShortSegments(input: {
  videoUrl: string;
  targetDurationSec?: number;
}): Promise<DetectShortSegmentsResult> {
  const videoUrl = (input.videoUrl || "").trim();
  if (!isValidYoutubeUrl(videoUrl)) {
    throw new Error("Please enter a valid YouTube video URL.");
  }
  const targetDurationSec = Math.max(
    10,
    Math.min(58, Math.floor(Number(input.targetDurationSec) || 30))
  );

  const ytCmd = resolveYtDlpCommand([
    "--dump-single-json",
    "--skip-download",
    "--no-playlist",
    "--no-warnings",
    videoUrl,
  ]);

  const { stdout } = await runProcess(ytCmd.bin, ytCmd.args, 60_000);
  const meta = JSON.parse(stdout) as {
    id?: string;
    title?: string;
    duration?: number;
    tags?: string[];
    webpage_url?: string;
    heatmap?: HeatmapPoint[];
  };

  const durationSeconds = Math.max(0, Math.round(Number(meta.duration) || 0));
  const canonicalUrl = meta.webpage_url || videoUrl;
  const videoTitle = String(meta.title || "YouTube Video").trim();
  const heatmapSegments = Array.isArray(meta.heatmap)
    ? pickBestHeatmapSegments(meta.heatmap, durationSeconds, targetDurationSec, 3)
    : [];
  const hasHeatmap = heatmapSegments.length > 0;
  const segments = hasHeatmap
    ? heatmapSegments
    : buildFallbackShortSegments(durationSeconds, targetDurationSec);

  const seoPack = buildShortMetadata({
    videoTitle,
    videoUrl: canonicalUrl,
    tags: Array.isArray(meta.tags) ? meta.tags.map((t) => String(t)) : [],
  });

  return {
    videoId: String(meta.id || ""),
    videoUrl: canonicalUrl,
    videoTitle,
    durationSeconds,
    hasHeatmap,
    segments,
    seoPack,
  };
}

export async function clipYoutubeShort(input: ShortClipInput): Promise<ShortClipResult> {
  const videoUrl = (input.videoUrl || "").trim();
  if (!isValidYoutubeUrl(videoUrl)) {
    throw new Error("Please enter a valid YouTube video URL.");
  }

  const startSec = Math.max(0, Math.floor(Number(input.startSec) || 0));
  const durationSec = Math.max(5, Math.min(60, Math.floor(Number(input.durationSec) || 30)));
  const endSec = startSec + durationSec;
  const captionText = (input.captionText || "").trim().replace(/\r?\n/g, " ").slice(0, 80);
  const burnSubtitles = Boolean(input.burnSubtitles);
  let subtitlesApplied = false;

  const jobDir = path.join(TEMP_MEDIA_DIR, `short-${crypto.randomUUID()}`);
  await fs.mkdir(jobDir, { recursive: true });

  try {
    const sourceTemplate = path.join(jobDir, "source.%(ext)s");
    const sectionArg = `*${formatHms(startSec)}-${formatHms(endSec)}`;

    const dlArgs = [
      "--no-playlist",
      "--no-warnings",
      ...(FFMPEG_BIN.includes("/") || FFMPEG_BIN.includes("\\")
        ? ["--ffmpeg-location", path.dirname(FFMPEG_BIN)]
        : []),
      "-f",
      "bv*[height<=1080][vcodec^=avc1][ext=mp4]+ba[ext=m4a]/bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b",
      "--merge-output-format",
      "mp4",
      "--download-sections",
      sectionArg,
      "--force-keyframes-at-cuts",
      "-o",
      sourceTemplate,
      videoUrl,
    ];

    const ytCmd = resolveYtDlpCommand(dlArgs);
    await runProcess(ytCmd.bin, ytCmd.args, 180_000);

    const files = await fs.readdir(jobDir);
    const sourceName = files.find((f) => f.startsWith("source.") && !f.endsWith(".part"));
    if (!sourceName) {
      throw new Error("Failed to download video clip section.");
    }
    const sourcePath = path.join(jobDir, sourceName);
    const outputPath = path.join(jobDir, "short-9x16.mp4");

    // Optional: download auto-captions/subtitles, slice to [startSec, endSec], shift to 0-based SRT
    let shiftedSrtPath: string | null = null;
    if (burnSubtitles) {
      try {
        const subTpl = path.join(jobDir, "sub.%(ext)s");
        const subCmd = resolveYtDlpCommand([
          "--skip-download",
          "--no-playlist",
          "--no-warnings",
          "--write-auto-subs",
          "--write-subs",
          "--sub-langs",
          "en,hi,en-orig,hi-orig",
          "--sub-format",
          "vtt",
          "-o",
          subTpl,
          videoUrl,
        ]);
        await runProcess(subCmd.bin, subCmd.args, 45_000).catch(() => undefined);
        const subFiles = await fs.readdir(jobDir);
        const vttName = subFiles.find((f) => f.startsWith("sub.") && f.endsWith(".vtt"));
        if (vttName) {
          const vttRaw = await fs.readFile(path.join(jobDir, vttName), "utf8");
          const { parseVttCues } = await import("./youtube-insights");
          const cues = parseVttCues(vttRaw)
            .filter((c) => c.endSec > startSec && c.startSec < endSec)
            .map((c) => ({
              start: Math.max(0, c.startSec - startSec),
              end: Math.min(durationSec, c.endSec - startSec),
              text: c.text.slice(0, 90),
            }))
            .filter((c) => c.end > c.start + 0.2);

          if (cues.length > 0) {
            const toSrtTime = (sec: number) => {
              const s = Math.max(0, sec);
              const hrs = Math.floor(s / 3600);
              const mins = Math.floor((s % 3600) / 60);
              const rem = Math.floor(s % 60);
              const ms = Math.round((s - Math.floor(s)) * 1000);
              return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")},${String(Math.min(999, ms)).padStart(3, "0")}`;
            };
            const srtBody = cues
              .map(
                (c, i) =>
                  `${i + 1}\n${toSrtTime(c.start)} --> ${toSrtTime(c.end)}\n${c.text}\n`
              )
              .join("\n");
            shiftedSrtPath = path.join(jobDir, "clip.srt");
            await fs.writeFile(shiftedSrtPath, srtBody, "utf8");
          }
        }
      } catch {
        shiftedSrtPath = null;
      }
    }

    // Blurred full-bleed background + crisp centered foreground inside 1080x1920 vertical frame
    const filterParts = [
      "[0:v]split=2[bg][fg]",
      "[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:6,eq=brightness=-0.12[bgout]",
      "[fg]scale=1080:1920:force_original_aspect_ratio=decrease[fgout]",
    ];

    const fontPath = captionText ? resolveOverlayFontPath() : null;
    const postFilters: string[] = [];
    if (captionText && fontPath) {
      const captionFile = path.join(jobDir, "caption.txt");
      await fs.writeFile(captionFile, captionText, "utf8");
      const escapedTextFile = escapeFfmpegFilterPath(captionFile);
      const escapedFont = escapeFfmpegFilterPath(fontPath);
      postFilters.push(
        `drawtext=fontfile='${escapedFont}':textfile='${escapedTextFile}':fontsize=54:fontcolor=white:borderw=4:bordercolor=black@0.85:box=1:boxcolor=black@0.45:boxborderw=22:x=(w-text_w)/2:y=240`
      );
    }
    if (shiftedSrtPath) {
      const escapedSrt = escapeFfmpegFilterPath(shiftedSrtPath);
      postFilters.push(
        `subtitles='${escapedSrt}':force_style='FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Alignment=2,MarginV=48'`
      );
      subtitlesApplied = true;
    }

    if (postFilters.length > 0) {
      filterParts.push(`[bgout][fgout]overlay=(W-w)/2:(H-h)/2,${postFilters.join(",")}[vout]`);
    } else {
      filterParts.push("[bgout][fgout]overlay=(W-w)/2:(H-h)/2[vout]");
    }

    const ffArgs = [
      "-y",
      "-i",
      sourcePath,
      "-t",
      String(durationSec),
      "-filter_complex",
      filterParts.join(";"),
      "-map",
      "[vout]",
      "-map",
      "0:a?",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-r",
      "30",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outputPath,
    ];

    await runProcess(FFMPEG_BIN, ffArgs, 180_000);

    const buffer = await fs.readFile(outputPath);
    if (buffer.length < 1024) {
      throw new Error("Rendered Short file is unexpectedly empty.");
    }

    const safeSlug = `youtube-short-${startSec}s-${durationSec}s.mp4`;
    return {
      buffer,
      fileName: safeSlug,
      mimeType: "video/mp4",
      durationSec,
      subtitlesApplied,
    };
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
