import { ChildProcess, spawn } from "node:child_process";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { decryptStreamKey } from "./crypto";
import { appendLog, getStreamJob, StreamJobRow, updateStreamJob } from "./db";
import { createEncodeProgressTracker } from "./encode-progress";
import { assertWorkerTextClean, inspectMediaMetadataBeforeDownload } from "./moderation";
import { allocateLoopbackPort, sendZmqCommand } from "./zmq-client";

interface ActiveStream {
  jobId: string;
  process: ChildProcess | null;
  tempDir: string;
  stopRequested: boolean;
  autoStopReason: string | null;
  autoStopTimer: NodeJS.Timeout | null;
  wakeWaiter?: () => void;
  zmqPort: number | null;
  tickerFilePath: string | null;
}

const activeStreams = new Map<string, ActiveStream>();

const YT_DLP_BIN = process.env.YT_DLP_BIN || "yt-dlp";
const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";
// ffprobe ships next to ffmpeg in every standard build; override if yours lives elsewhere.
const FFPROBE_BIN =
  process.env.FFPROBE_BIN ||
  path.join(path.dirname(FFMPEG_BIN), path.basename(FFMPEG_BIN).replace(/ffmpeg/i, "ffprobe"));

/** Media duration in seconds, or null if ffprobe is missing or can't read it. */
function probeMediaDurationSec(file: string, timeoutMs = 15_000): Promise<number | null> {
  return new Promise((resolve) => {
    let out = "";
    let child: ChildProcess;
    try {
      child = spawn(
        FFPROBE_BIN,
        ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file],
        { stdio: ["ignore", "pipe", "ignore"] }
      );
    } catch {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(null);
    }, timeoutMs);
    child.stdout?.on("data", (d: Buffer) => (out += d.toString("utf8")));
    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on("close", () => {
      clearTimeout(timer);
      const sec = parseFloat(out.trim());
      resolve(Number.isFinite(sec) && sec > 0 ? sec : null);
    });
  });
}
const TEMP_MEDIA_DIR = path.resolve(process.env.TEMP_MEDIA_DIR || "./tmp-media");
const MAX_CONCURRENT_STREAMS = Math.max(1, Number(process.env.MAX_CONCURRENT_STREAMS || "20"));
const MAX_CONCURRENT_PREPARES = Math.max(1, Number(process.env.MAX_CONCURRENT_PREPARES || "2"));
const PREPARE_FFMPEG_THREADS = Math.max(1, Number(process.env.PREPARE_FFMPEG_THREADS || "2"));
const MIN_FREE_DISK_GB = Math.max(0.5, Number(process.env.MIN_FREE_DISK_GB || "2"));
const YT_DLP_COOKIES_FILE = (process.env.YT_DLP_COOKIES_FILE || "").trim();

let activePrepares = 0;
const prepareWaiters: Array<() => void> = [];

async function withPrepareSlot<T>(
  jobId: string,
  state: ActiveStream,
  fn: () => Promise<T>
): Promise<T> {
  while (activePrepares >= MAX_CONCURRENT_PREPARES && !state.stopRequested) {
    await appendLog(
      jobId,
      "info",
      `Queued for media preparation (${activePrepares}/${MAX_CONCURRENT_PREPARES} active)...`
    );
    await new Promise<void>((resolve) => {
      const done = () => {
        const idx = prepareWaiters.indexOf(done);
        if (idx !== -1) prepareWaiters.splice(idx, 1);
        state.wakeWaiter = undefined;
        resolve();
      };
      state.wakeWaiter = done;
      prepareWaiters.push(done);
    });
  }

  if (state.stopRequested) {
    throw new Error("STOP_REQUESTED");
  }

  activePrepares++;
  try {
    return await fn();
  } finally {
    activePrepares = Math.max(0, activePrepares - 1);
    const next = prepareWaiters.shift();
    if (next) next();
  }
}

export function resolveYtDlpCommand(args: string[]): { bin: string; args: string[] } {
  const base = path.basename(YT_DLP_BIN);
  const withCookies =
    YT_DLP_COOKIES_FILE &&
    !args.includes("--cookies") &&
    fsSync.existsSync(YT_DLP_COOKIES_FILE)
      ? ["--cookies", YT_DLP_COOKIES_FILE, ...args]
      : args;
  if (/^python(\d+(\.\d+)*)?(\.exe)?$/i.test(base)) {
    return { bin: YT_DLP_BIN, args: ["-m", "yt_dlp", ...withCookies] };
  }
  return { bin: YT_DLP_BIN, args: withCookies };
}

interface ToolsStatus {
  ytDlp: boolean;
  ffmpeg: boolean;
  checkedAt: number;
}

const TOOLS_CACHE_TTL_MS = 60_000;
let cachedTools: ToolsStatus | null = null;
let inflightToolsCheck: Promise<ToolsStatus> | null = null;

function probeBinaryAsync(bin: string, args: string[], timeoutMs = 4000): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const child = spawn(bin, args, { stdio: "ignore" });
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // ignore
        }
        done(false);
      }, timeoutMs);
      child.on("error", () => done(false));
      child.on("close", (code) => done(code === 0));
    } catch {
      resolve(false);
    }
  });
}

export async function getToolsStatus(
  forceRefresh = false
): Promise<{ ytDlp: boolean; ffmpeg: boolean }> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedTools &&
    cachedTools.ytDlp &&
    cachedTools.ffmpeg &&
    now - cachedTools.checkedAt < TOOLS_CACHE_TTL_MS
  ) {
    return { ytDlp: cachedTools.ytDlp, ffmpeg: cachedTools.ffmpeg };
  }

  if (!inflightToolsCheck) {
    const ytCmd = resolveYtDlpCommand(["--version"]);
    inflightToolsCheck = Promise.all([
      // `python -m yt_dlp` imports the whole package; a cold start (after boot, antivirus
      // scan, busy CPU) regularly takes 4s+, which falsely showed yt-dlp as unavailable.
      probeBinaryAsync(ytCmd.bin, ytCmd.args, 15_000),
      probeBinaryAsync(FFMPEG_BIN, ["-version"]),
    ])
      .then(([ytDlp, ffmpeg]) => {
        const result: ToolsStatus = { ytDlp, ffmpeg, checkedAt: Date.now() };
        cachedTools = result;
        return result;
      })
      .finally(() => {
        inflightToolsCheck = null;
      });
  }

  const res = await inflightToolsCheck;
  return { ytDlp: res.ytDlp, ffmpeg: res.ffmpeg };
}

export function getActiveStreamCount(): number {
  return activeStreams.size;
}

export function isStreamActive(jobId: string): boolean {
  return activeStreams.has(jobId);
}

function getResolutionDimensions(resolution: string): {
  width: number;
  height: number;
} {
  switch (resolution) {
    case "1080p":
      return { width: 1920, height: 1080 };
    case "480p":
      return { width: 854, height: 480 };
    case "720p":
    default:
      return { width: 1280, height: 720 };
  }
}

function getDefaultBitrateKbps(resolution: string, configured: number): number {
  if (configured && configured >= 500 && configured <= 12000) {
    return configured;
  }
  switch (resolution) {
    case "1080p":
      return 4500;
    case "480p":
      return 1500;
    case "720p":
    default:
      return 3000;
  }
}

function redactSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret) {
      out = out.split(secret).join("****");
    }
  }
  return out;
}

function spawnWithLineLogs(
  bin: string,
  args: string[],
  onLine: (line: string, isStderr: boolean) => void
): ChildProcess {
  const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });

  const attachLineReader = (stream: NodeJS.ReadableStream | null, isStderr: boolean) => {
    if (!stream) return;
    let buffer = "";
    stream.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n|\r/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim()) onLine(line, isStderr);
      }
    });
    stream.on("end", () => {
      if (buffer.trim()) onLine(buffer, isStderr);
    });
  };

  attachLineReader(child.stdout, false);
  attachLineReader(child.stderr, true);
  return child;
}

async function downloadSingleVideo(
  jobId: string,
  videoUrl: string,
  index: number,
  total: number,
  resolution: string,
  state: ActiveStream
): Promise<string> {
  const { height } = getResolutionDimensions(resolution);
  const prefix = `source_${index}`;
  const outputTemplate = path.join(state.tempDir, `${prefix}.%(ext)s`);
  const args = [
    "--no-playlist",
    "--newline",
    "--no-warnings",
    ...(FFMPEG_BIN.includes("/") || FFMPEG_BIN.includes("\\")
      ? ["--ffmpeg-location", path.dirname(FFMPEG_BIN)]
      : []),
    "-f",
    `bv*[height<=${height}][vcodec^=avc1][ext=mp4]+ba[ext=m4a]/bv*[height<=${height}][ext=mp4]+ba[ext=m4a]/bv*[height<=${height}]+ba/b`,
    "--merge-output-format",
    "mp4",
    "-o",
    outputTemplate,
    videoUrl,
  ];

  await appendLog(
    jobId,
    "info",
    `[${index + 1}/${total}] Downloading media (max ${height}p): ${videoUrl}`
  );

  let lastProgressLog = 0;

  await new Promise<void>((resolve, reject) => {
    const ytCmd = resolveYtDlpCommand(args);
    const child = spawnWithLineLogs(ytCmd.bin, ytCmd.args, (line, isStderr) => {
      if (state.stopRequested) return;
      if (line.includes("[download]") && line.includes("%")) {
        const now = Date.now();
        if (now - lastProgressLog > 4000) {
          lastProgressLog = now;
          void appendLog(jobId, "info", `[${index + 1}/${total}] ${line}`);
        }
        return;
      }
      if (isStderr) {
        void appendLog(jobId, "warn", line);
      } else if (line.startsWith("[")) {
        void appendLog(jobId, "info", line);
      }
    });

    state.process = child;
    void updateStreamJob(jobId, { worker_pid: child.pid ?? null });

    child.on("error", (err) => {
      reject(new Error(`Failed to run ${YT_DLP_BIN}: ${err.message}`));
    });

    child.on("close", (code) => {
      state.process = null;
      if (state.stopRequested) {
        reject(new Error("STOP_REQUESTED"));
      } else if (code === 0) {
        resolve();
      } else {
        reject(new Error(`yt-dlp exited with code ${code} on video ${index + 1}`));
      }
    });
  });

  const files = await fs.readdir(state.tempDir);
  const mediaFile = files.find((f) => f.startsWith(`${prefix}.`));
  if (!mediaFile) {
    throw new Error(`yt-dlp finished video ${index + 1} but no media file was found`);
  }
  return path.join(state.tempDir, mediaFile);
}

interface TickerConfig {
  textFile: string;
  color: string;
  speed: number;
}

function escapeFfmpegFilterPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

function resolveTickerFontPath(): string | null {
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

function buildNormalizeVf(
  width: number,
  height: number,
  ticker: TickerConfig | null
): string {
  const filters: string[] = [
    `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
    `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`,
    "fps=30",
    "format=yuv420p",
  ];

  if (ticker) {
    const barHeight = Math.max(32, Math.round(height * 0.075));
    const fontSize = Math.max(16, Math.round(height * 0.038));
    const scaledSpeed = Math.max(30, Math.round(ticker.speed * (height / 720)));
    const barHex = /^#[0-9a-fA-F]{6}$/.test(ticker.color) ? ticker.color : "#dc2626";
    const fontPath = resolveTickerFontPath();
    const fontPart = fontPath ? `fontfile='${escapeFfmpegFilterPath(fontPath)}':` : "";
    const textPart = `textfile='${escapeFfmpegFilterPath(ticker.textFile)}'`;

    filters.push(
      `drawbox=x=0:y=ih-${barHeight}:w=iw:h=${barHeight}:color=${barHex}@0.84:t=fill`
    );
    filters.push(
      `drawtext=${fontPart}${textPart}:text_shaping=1:fontcolor=white:fontsize=${fontSize}:x=w-mod(t*${scaledSpeed}\\,w+tw):y=h-${Math.round(
        barHeight / 2
      )}-th/2:shadowcolor=black@0.65:shadowx=1:shadowy=1`
    );
  }

  return filters.join(",");
}

function getTickerSpeedBucket(speed: number): "slow" | "normal" | "fast" {
  if (speed <= 75) return "slow";
  if (speed >= 115) return "fast";
  return "normal";
}

function buildLiveTickerVf(
  height: number,
  zmqPort: number,
  tickerFile: string,
  color: string,
  speed: number,
  enabled: boolean
): string {
  const barHeight = Math.max(32, Math.round(height * 0.075));
  const fontSize = Math.max(16, Math.round(height * 0.038));
  const slowSpeed = Math.max(25, Math.round(60 * (height / 720)));
  const normalSpeed = Math.max(35, Math.round(90 * (height / 720)));
  const fastSpeed = Math.max(50, Math.round(135 * (height / 720)));
  const barHex = /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#dc2626";
  const fontPath = resolveTickerFontPath();
  const fontPart = fontPath ? `fontfile='${escapeFfmpegFilterPath(fontPath)}':` : "";
  const textPart = `textfile='${escapeFfmpegFilterPath(tickerFile)}'`;
  const activeBucket = getTickerSpeedBucket(speed);

  const common = `${fontPart}${textPart}:reload=15:text_shaping=1:fontcolor=white:fontsize=${fontSize}:y=h-${Math.round(
    barHeight / 2
  )}-th/2:shadowcolor=black@0.65:shadowx=1:shadowy=1`;

  return [
    `zmq=bind_address=tcp\\\\://127.0.0.1\\\\:${zmqPort}`,
    `drawbox@bar=x=0:y=ih-${barHeight}:w=iw:h=${barHeight}:color=${barHex}@0.84:t=fill:enable=${
      enabled ? 1 : 0
    }`,
    `drawtext@slow=${common}:x=w-mod(t*${slowSpeed}\\,w+tw):enable=${
      enabled && activeBucket === "slow" ? 1 : 0
    }`,
    `drawtext@normal=${common}:x=w-mod(t*${normalSpeed}\\,w+tw):enable=${
      enabled && activeBucket === "normal" ? 1 : 0
    }`,
    `drawtext@fast=${common}:x=w-mod(t*${fastSpeed}\\,w+tw):enable=${
      enabled && activeBucket === "fast" ? 1 : 0
    }`,
  ].join(",");
}

interface WatermarkConfig {
  filePath: string;
  position: string;
}

function getWatermarkOverlayCoords(position: string): string {
  switch (position) {
    case "top-left":
      return "24:24";
    case "bottom-left":
      return "24:H-h-72";
    case "bottom-right":
      return "W-w-24:H-h-72";
    case "top-right":
    default:
      return "W-w-24:24";
  }
}

async function writeWatermarkFile(
  tempDir: string,
  dataUrl: string | null | undefined,
  position: string | null | undefined
): Promise<WatermarkConfig | null> {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const buf = Buffer.from(match[2], "base64");
  if (buf.length === 0 || buf.length > 512 * 1024) return null;
  const filePath = path.join(tempDir, `watermark.${ext}`);
  await fs.writeFile(filePath, buf);
  return {
    filePath,
    position: position || "top-right",
  };
}

async function normalizeClipForBroadcast(
  jobId: string,
  inputFile: string,
  index: number,
  total: number,
  resolution: string,
  bitrateKbps: number,
  ticker: TickerConfig | null,
  watermark: WatermarkConfig | null,
  state: ActiveStream
): Promise<string> {
  const { width, height } = getResolutionDimensions(resolution);
  const outFile = path.join(state.tempDir, `norm_${index}.ts`);
  const vfChain = buildNormalizeVf(width, height, ticker);
  const args: string[] = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-threads",
    String(PREPARE_FFMPEG_THREADS),
    "-i",
    inputFile,
  ];

  if (watermark) {
    const wmWidth = Math.max(56, Math.round(width * 0.12));
    const coords = getWatermarkOverlayCoords(watermark.position);
    args.push(
      "-i",
      watermark.filePath,
      "-filter_complex",
      `[0:v]${vfChain}[base];[1:v]scale=${wmWidth}:-1,format=rgba,colorchannelmixer=aa=0.85[wm];[base][wm]overlay=${coords}[vout]`,
      "-map",
      "[vout]",
      "-map",
      "0:a?"
    );
  } else {
    args.push("-vf", vfChain);
  }

  args.push(
    "-c:v",
    "libx264",
    "-preset",
    "superfast",
    "-b:v",
    `${bitrateKbps}k`,
    "-maxrate",
    `${bitrateKbps}k`,
    "-bufsize",
    `${bitrateKbps * 2}k`,
    "-g",
    "60",
    "-keyint_min",
    "60",
    "-c:a",
    "aac",
    "-ar",
    "44100",
    "-ac",
    "2",
    "-b:a",
    "128k",
    // Machine-readable progress on stdout; errors still go to stderr.
    "-nostats",
    "-progress",
    "pipe:1",
    "-f",
    "mpegts",
    outFile
  );

  await appendLog(
    jobId,
    "info",
    `[${index + 1}/${total}] Pre-encoding clip once for zero-CPU live stream-copy (${height}p @ ${bitrateKbps}kbps)...`
  );

  const trackProgress = createEncodeProgressTracker({
    durationSec: await probeMediaDurationSec(inputFile),
  });

  await new Promise<void>((resolve, reject) => {
    const child = spawnWithLineLogs(FFMPEG_BIN, args, (line, isStderr) => {
      if (!line.trim()) return;
      if (isStderr) {
        void appendLog(jobId, "warn", line);
        return;
      }
      const progress = trackProgress(line);
      if (progress) {
        void appendLog(jobId, "info", `[${index + 1}/${total}] Pre-encoding: ${progress}`);
      }
    });

    state.process = child;
    void updateStreamJob(jobId, { worker_pid: child.pid ?? null });

    child.on("error", (err) => {
      reject(new Error(`Failed to normalize clip ${index + 1}: ${err.message}`));
    });

    child.on("close", (code) => {
      state.process = null;
      if (state.stopRequested) {
        reject(new Error("STOP_REQUESTED"));
      } else if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg normalization exited with code ${code} on clip ${index + 1}`));
      }
    });
  });

  // Delete raw source file immediately to save disk space
  await fs.unlink(inputFile).catch(() => undefined);
  return outFile;
}

async function prepareBroadcastInput(
  job: StreamJobRow,
  state: ActiveStream
): Promise<{
  inputPath: string;
  isConcat: boolean;
  clipCount: number;
  watermark: WatermarkConfig | null;
}> {
  const rawUrls =
    job.youtube_urls && job.youtube_urls.length > 0
      ? job.youtube_urls
      : [job.youtube_url];
  const urls = rawUrls.slice(0, 3);
  if (rawUrls.length > 3) {
    await appendLog(
      job.id,
      "warn",
      `Queued list contained ${rawUrls.length} URLs; limiting broadcast to the first 3 videos.`
    );
  }

  const cleanTicker = job.ticker_text?.replace(/[\r\n]+/g, " · ").trim() || "";

  assertWorkerTextClean([
    { label: "Stream title", value: job.title },
    { label: "Scrolling ticker text", value: cleanTicker },
  ]);

  let tickerConfig: TickerConfig | null = null;
  if (cleanTicker && !job.ticker_live) {
    const tickerFile = path.join(state.tempDir, "ticker.txt");
    await fs.writeFile(tickerFile, `   ${cleanTicker}   `, "utf8");
    tickerConfig = {
      textFile: tickerFile,
      color: job.ticker_color || "#dc2626",
      speed: job.ticker_speed && job.ticker_speed >= 40 ? job.ticker_speed : 90,
    };
  }

  const watermark = await writeWatermarkFile(
    state.tempDir,
    job.watermark_data,
    job.watermark_pos
  );
  const bakeWatermarkDuringPrep = watermark && !job.ticker_live ? watermark : null;

  return withPrepareSlot(job.id, state, async () => {
    const downloadedFiles: string[] = [];
    for (let i = 0; i < urls.length; i++) {
      if (state.stopRequested) throw new Error("STOP_REQUESTED");
      await appendLog(
        job.id,
        "info",
        `[${i + 1}/${urls.length}] Running safety & age-restriction check...`
      );
      await inspectMediaMetadataBeforeDownload(urls[i], resolveYtDlpCommand, state);
      const file = await downloadSingleVideo(
        job.id,
        urls[i],
        i,
        urls.length,
        job.resolution,
        state
      );
      downloadedFiles.push(file);
    }

    const bitrateKbps = getDefaultBitrateKbps(job.resolution, job.bitrate_kbps);
    const normalizedClips: string[] = [];
    for (let i = 0; i < downloadedFiles.length; i++) {
      if (state.stopRequested) throw new Error("STOP_REQUESTED");
      const norm = await normalizeClipForBroadcast(
        job.id,
        downloadedFiles[i],
        i,
        downloadedFiles.length,
        job.resolution,
        bitrateKbps,
        tickerConfig,
        bakeWatermarkDuringPrep,
        state
      );
      normalizedClips.push(norm);
    }

    if (normalizedClips.length === 1) {
      return {
        inputPath: normalizedClips[0],
        isConcat: false,
        clipCount: 1,
        watermark: job.ticker_live ? watermark : null,
      };
    }

    const playlistPath = path.join(state.tempDir, "playlist.txt");
    const playlistLines = normalizedClips
      .map((filePath) => {
        const escaped = filePath.replace(/\\/g, "/").replace(/'/g, "'\\''");
        return `file '${escaped}'`;
      })
      .join("\n");
    await fs.writeFile(playlistPath, `${playlistLines}\n`, "utf8");

    return {
      inputPath: playlistPath,
      isConcat: true,
      clipCount: normalizedClips.length,
      watermark: job.ticker_live ? watermark : null,
    };
  });
}

function buildResolvedDestinations(job: StreamJobRow): {
  targets: Array<{ platform: string; fullUrl: string; maskedUrl: string }>;
  secrets: string[];
} {
  const destinations = Array.isArray(job.destinations_json)
    ? job.destinations_json
    : [];

  if (destinations.length > 0) {
    const targets: Array<{ platform: string; fullUrl: string; maskedUrl: string }> = [];
    const secrets: string[] = [];
    for (const d of destinations) {
      if (!d?.rtmpUrl || !d?.keyEncrypted) continue;
      const rawKey = decryptStreamKey(d.keyEncrypted);
      const base = d.rtmpUrl.replace(/\/+$/, "");
      secrets.push(rawKey);
      targets.push({
        platform: d.platform || "rtmp",
        fullUrl: `${base}/${rawKey}`,
        maskedUrl: `${base}/****${d.keyLast4 || rawKey.slice(-4)}`,
      });
    }
    if (targets.length > 0) {
      return { targets, secrets };
    }
  }

  const streamKey = decryptStreamKey(job.stream_key_encrypted);
  const baseRtmp = job.rtmp_url.replace(/\/+$/, "");
  return {
    targets: [
      {
        platform: "youtube",
        fullUrl: `${baseRtmp}/${streamKey}`,
        maskedUrl: `${baseRtmp}/****${job.stream_key_last4}`,
      },
    ],
    secrets: [streamKey],
  };
}

async function streamToRtmp(
  job: StreamJobRow,
  state: ActiveStream,
  prepared: {
    inputPath: string;
    isConcat: boolean;
    clipCount: number;
    watermark: WatermarkConfig | null;
  }
): Promise<void> {
  const { targets, secrets } = buildResolvedDestinations(job);
  const { width, height } = getResolutionDimensions(job.resolution);
  const bitrateKbps = getDefaultBitrateKbps(job.resolution, job.bitrate_kbps);
  const bufSizeKbps = bitrateKbps * 2;

  const args: string[] = ["-hide_banner", "-loglevel", "info", "-re"];
  if (job.loop) {
    args.push("-stream_loop", "-1");
  }
  if (prepared.isConcat) {
    args.push("-f", "concat", "-safe", "0");
  }
  args.push("-i", prepared.inputPath);

  if (job.ticker_live) {
    const port = await allocateLoopbackPort();
    const tickerFile = path.join(state.tempDir, "ticker.txt");
    const initialTicker = job.ticker_text?.replace(/[\r\n]+/g, " · ").trim() || "";
    await fs.writeFile(
      tickerFile,
      initialTicker ? `   ${initialTicker}   ` : " ",
      "utf8"
    );
    state.zmqPort = port;
    state.tickerFilePath = tickerFile;

    const vf = buildLiveTickerVf(
      height,
      port,
      tickerFile,
      job.ticker_color || "#dc2626",
      job.ticker_speed && job.ticker_speed >= 40 ? job.ticker_speed : 90,
      Boolean(initialTicker)
    );

    if (prepared.watermark) {
      const wmWidth = Math.max(56, Math.round(width * 0.12));
      const coords = getWatermarkOverlayCoords(prepared.watermark.position);
      args.push(
        "-i",
        prepared.watermark.filePath,
        "-filter_complex",
        `[0:v]null[base];[1:v]scale=${wmWidth}:-1,format=rgba,colorchannelmixer=aa=0.85[wm];[base][wm]overlay=${coords},${vf}[vout]`,
        "-map",
        "[vout]",
        "-map",
        "0:a?"
      );
    } else {
      args.push("-vf", vf);
    }

    args.push(
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-b:v",
      `${bitrateKbps}k`,
      "-maxrate",
      `${bitrateKbps}k`,
      "-bufsize",
      `${bufSizeKbps}k`,
      "-g",
      "60",
      "-keyint_min",
      "60"
    );
  } else {
    args.push("-c:v", "copy");
  }

  args.push("-c:a", "copy", "-bsf:a", "aac_adtstoasc");

  if (targets.length === 1) {
    args.push("-f", "flv", targets[0].fullUrl);
  } else {
    if (!job.ticker_live || !prepared.watermark) {
      args.push("-map", "0:v", "-map", "0:a?");
    }
    args.push("-tag:v", "7", "-tag:a", "10");
    const teeTarget = targets
      .map((t) => `[f=flv:onfail=ignore]${t.fullUrl}`)
      .join("|");
    args.push("-f", "tee", teeTarget);
  }

  const now = new Date();
  let scheduledEndAt: Date | null = null;
  if (job.duration_hours && job.duration_hours > 0) {
    const durationMs = Math.round(job.duration_hours * 3600 * 1000);
    scheduledEndAt = new Date(now.getTime() + durationMs);
    const timerMs = Math.min(durationMs, 2147483647);
    const limitLabel =
      job.duration_hours < 1
        ? `${Math.max(1, Math.round(job.duration_hours * 60))} minute(s)`
        : `${job.duration_hours} hour(s)`;
    state.autoStopTimer = setTimeout(() => {
      state.autoStopReason = `Auto-stopped after reaching ${limitLabel} limit`;
      void appendLog(job.id, "info", state.autoStopReason);
      void stopStreamJob(job.id);
    }, timerMs);
  }

  await updateStreamJob(job.id, {
    status: "LIVE",
    started_at: now,
    ended_at: null,
    scheduled_end_at: scheduledEndAt,
    error_message: null,
  });

  const limitShort =
    job.duration_hours && job.duration_hours > 0
      ? job.duration_hours < 1
        ? `${Math.max(1, Math.round(job.duration_hours * 60))}m`
        : `${job.duration_hours}h`
      : "";
  const durationText = limitShort
    ? `, auto-stop=${limitShort}`
    : !job.loop
    ? `, auto-stop=after ${prepared.clipCount} video${prepared.clipCount > 1 ? "s" : ""} end`
    : "";
  const destListText = targets.map((t) => `${t.platform}:${t.maskedUrl}`).join(", ");
  await appendLog(
    job.id,
    "info",
    `Broadcasting LIVE (${job.ticker_live ? "live-ticker" : "stream-copy"}, ${
      prepared.clipCount
    } video${prepared.clipCount > 1 ? "s" : ""}) to [${destListText}] (${height}p @ ${bitrateKbps}kbps, loop=${
      job.loop
    }${durationText})`
  );

  let lastFrameLog = 0;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt > 1) {
      if (state.stopRequested) return;
      if (scheduledEndAt && Date.now() >= scheduledEndAt.getTime() - 4000) {
        return;
      }
      await appendLog(
        job.id,
        "warn",
        `RTMP connection interrupted; auto-reconnecting in 4s (attempt ${attempt}/${maxAttempts})...`
      );
      await new Promise((r) => setTimeout(r, 4000));
      if (state.stopRequested) return;
    }

    const exitCode = await new Promise<number>((resolve, reject) => {
      const child = spawnWithLineLogs(FFMPEG_BIN, args, (line) => {
        const safeLine = redactSecrets(line, secrets);
        if (safeLine.startsWith("frame=") || safeLine.startsWith("size=")) {
          const nowTick = Date.now();
          if (nowTick - lastFrameLog > 15000) {
            lastFrameLog = nowTick;
            void appendLog(job.id, "info", safeLine);
          }
          return;
        }
        if (/error|failed|invalid|refused|broken pipe/i.test(safeLine)) {
          void appendLog(job.id, "error", safeLine);
        }
      });

      state.process = child;
      void updateStreamJob(job.id, { worker_pid: child.pid ?? null });

      child.on("error", (err) => {
        reject(new Error(`Failed to run ${FFMPEG_BIN}: ${err.message}`));
      });

      child.on("close", (code) => {
        state.process = null;
        resolve(code ?? 1);
      });
    });

    if (state.stopRequested || exitCode === 0) {
      return;
    }
    if (attempt >= maxAttempts) {
      throw new Error(`ffmpeg exited with code ${exitCode} after ${maxAttempts} attempt(s)`);
    }
  }
}

export async function startStreamJob(jobId: string): Promise<{ accepted: boolean; reason?: string }> {
  if (activeStreams.has(jobId)) {
    return { accepted: false, reason: "Stream job is already running" };
  }
  if (activeStreams.size >= MAX_CONCURRENT_STREAMS) {
    return {
      accepted: false,
      reason: `Max concurrent streams limit (${MAX_CONCURRENT_STREAMS}) reached`,
    };
  }
  const tools = await getToolsStatus();
  if (!tools.ytDlp) {
    return { accepted: false, reason: `${YT_DLP_BIN} (yt-dlp) not available on worker host` };
  }
  if (!tools.ffmpeg) {
    return { accepted: false, reason: `${FFMPEG_BIN} binary not found on worker host` };
  }

  const diskStats = getSystemStats();
  if (diskStats.diskFreeGb !== null && diskStats.diskFreeGb < MIN_FREE_DISK_GB) {
    return {
      accepted: false,
      reason: `Insufficient VPS disk space (${diskStats.diskFreeGb} GB free; at least ${MIN_FREE_DISK_GB} GB required)`,
    };
  }

  const job = await getStreamJob(jobId);
  if (!job) {
    return { accepted: false, reason: "Stream job not found" };
  }

  const tempDir = path.join(TEMP_MEDIA_DIR, job.id);
  const state: ActiveStream = {
    jobId: job.id,
    process: null,
    tempDir,
    stopRequested: false,
    autoStopReason: null,
    autoStopTimer: null,
    zmqPort: null,
    tickerFilePath: null,
  };
  activeStreams.set(job.id, state);

  void runJobLifecycle(job, state);
  return { accepted: true };
}

async function runJobLifecycle(job: StreamJobRow, state: ActiveStream): Promise<void> {
  try {
    await fs.mkdir(state.tempDir, { recursive: true });
    await updateStreamJob(job.id, {
      status: "DOWNLOADING",
      error_message: null,
      ended_at: null,
      scheduled_end_at: null,
    });

    const prepared = await prepareBroadcastInput(job, state);
    if (state.stopRequested) {
      await markStopped(job.id, "Stream stopped during download");
      return;
    }

    await streamToRtmp(job, state, prepared);
    await markStopped(
      job.id,
      state.autoStopReason ||
        (state.stopRequested
          ? "Stream stopped by user"
          : `Stream ended automatically after playing all ${prepared.clipCount} queued video${
              prepared.clipCount > 1 ? "s" : ""
            }`)
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown streaming error";
    if (message === "STOP_REQUESTED" || state.stopRequested) {
      await markStopped(job.id, state.autoStopReason || "Stream stopped by user");
    } else {
      await updateStreamJob(job.id, {
        status: "ERROR",
        worker_pid: null,
        scheduled_end_at: null,
        ended_at: new Date(),
        error_message: message,
      });
      await appendLog(job.id, "error", message);
    }
  } finally {
    if (state.autoStopTimer) {
      clearTimeout(state.autoStopTimer);
      state.autoStopTimer = null;
    }
    activeStreams.delete(job.id);
    await fs.rm(state.tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function markStopped(jobId: string, logMessage: string): Promise<void> {
  await updateStreamJob(jobId, {
    status: "STOPPED",
    worker_pid: null,
    scheduled_end_at: null,
    ended_at: new Date(),
  });
  await appendLog(jobId, "info", logMessage);
}

export async function stopStreamJob(jobId: string): Promise<{ stopped: boolean }> {
  const state = activeStreams.get(jobId);
  if (!state) {
    await updateStreamJob(jobId, {
      status: "STOPPED",
      worker_pid: null,
      scheduled_end_at: null,
      ended_at: new Date(),
    });
    return { stopped: false };
  }

  state.stopRequested = true;
  if (state.autoStopTimer) {
    clearTimeout(state.autoStopTimer);
    state.autoStopTimer = null;
  }
  if (state.wakeWaiter) {
    state.wakeWaiter();
  }

  await updateStreamJob(jobId, { status: "STOPPING" });
  await appendLog(
    jobId,
    "info",
    state.autoStopReason || "Stop requested; terminating stream process..."
  );

  if (state.process && !state.process.killed) {
    state.process.kill("SIGTERM");
    setTimeout(() => {
      if (state.process && !state.process.killed) {
        state.process.kill("SIGKILL");
      }
    }, 4000);
  }

  return { stopped: true };
}

export async function stopAllStreams(): Promise<void> {
  const ids = Array.from(activeStreams.keys());
  await Promise.all(ids.map((id) => stopStreamJob(id)));
}

export async function updateLiveTicker(
  jobId: string,
  payload: {
    tickerText: string | null;
    tickerColor?: string;
    tickerSpeed?: number;
  }
): Promise<void> {
  const state = activeStreams.get(jobId);
  if (!state || !state.zmqPort || !state.tickerFilePath) {
    throw new Error("Live ticker control is not active on this broadcast");
  }

  const cleanText = payload.tickerText?.replace(/[\r\n]+/g, " · ").trim() || "";
  if (cleanText) {
    assertWorkerTextClean([{ label: "Scrolling ticker text", value: cleanText }]);
  }

  const port = state.zmqPort;
  if (!cleanText) {
    await fs.writeFile(state.tickerFilePath, " ", "utf8");
    const commands = [
      "drawbox@bar enable 0",
      "drawtext@slow enable 0",
      "drawtext@normal enable 0",
      "drawtext@fast enable 0",
    ];
    for (const cmd of commands) {
      await sendZmqCommand(port, cmd);
    }
    await appendLog(jobId, "info", "Live ticker bar hidden/removed by user.");
    return;
  }

  const color = payload.tickerColor && /^#[0-9a-fA-F]{6}$/.test(payload.tickerColor)
    ? payload.tickerColor
    : "#dc2626";
  const speed = payload.tickerSpeed && payload.tickerSpeed >= 40 ? payload.tickerSpeed : 90;
  const bucket = getTickerSpeedBucket(speed);

  await fs.writeFile(state.tickerFilePath, `   ${cleanText}   `, "utf8");
  const commands = [
    `drawbox@bar c ${color}@0.84`,
    "drawbox@bar enable 1",
    `drawtext@slow enable ${bucket === "slow" ? 1 : 0}`,
    `drawtext@normal enable ${bucket === "normal" ? 1 : 0}`,
    `drawtext@fast enable ${bucket === "fast" ? 1 : 0}`,
  ];
  for (const cmd of commands) {
    await sendZmqCommand(port, cmd);
  }
  await appendLog(jobId, "info", `Live ticker updated (${bucket}, ${color}): ${cleanText}`);
}

export async function cleanupStaleTempDirs(): Promise<number> {
  try {
    await fs.mkdir(TEMP_MEDIA_DIR, { recursive: true });
    const entries = await fs.readdir(TEMP_MEDIA_DIR, { withFileTypes: true });
    const cutoff = Date.now() - 6 * 3600 * 1000;
    let removed = 0;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (activeStreams.has(entry.name)) continue;
      const fullPath = path.join(TEMP_MEDIA_DIR, entry.name);
      const stat = await fs.stat(fullPath).catch(() => null);
      if (stat && stat.mtimeMs < cutoff) {
        await fs.rm(fullPath, { recursive: true, force: true }).catch(() => undefined);
        removed++;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}

export function getSystemStats(): {
  cpuCount: number;
  loadAvg1m: number;
  totalMemMb: number;
  freeMemMb: number;
  diskTotalGb: number | null;
  diskFreeGb: number | null;
} {
  const cpuCount = os.cpus().length || 1;
  const loadAvg1m = Number((os.loadavg()[0] || 0).toFixed(2));
  const totalMemMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeMemMb = Math.round(os.freemem() / (1024 * 1024));
  let diskTotalGb: number | null = null;
  let diskFreeGb: number | null = null;
  try {
    fsSync.mkdirSync(TEMP_MEDIA_DIR, { recursive: true });
    const stat = fsSync.statfsSync(TEMP_MEDIA_DIR);
    const bsize = Number(stat.bsize || 4096);
    diskTotalGb = Number(((Number(stat.blocks || 0) * bsize) / 1e9).toFixed(1));
    diskFreeGb = Number(((Number(stat.bavail || 0) * bsize) / 1e9).toFixed(1));
  } catch {
    // Ignore if statfs is unsupported
  }
  return { cpuCount, loadAvg1m, totalMemMb, freeMemMb, diskTotalGb, diskFreeGb };
}

export async function updateYtDlpTool(): Promise<{ ok: boolean; output: string }> {
  const isPython = /^python(\d+(\.\d+)*)?(\.exe)?$/i.test(path.basename(YT_DLP_BIN));
  const bin = YT_DLP_BIN;
  const args = isPython ? ["-m", "pip", "install", "-U", "yt-dlp"] : ["-U"];

  const res = await new Promise<{ code: number; output: string }>((resolve) => {
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const timer = setTimeout(() => {
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
      resolve({ code: 1, output: "Update timed out after 60s" });
    }, 60000);
    child.stdout?.on("data", (d: Buffer) => {
      out += d.toString("utf8");
    });
    child.stderr?.on("data", (d: Buffer) => {
      out += d.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: 1, output: err.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, output: out.trim() });
    });
  });

  await getToolsStatus(true).catch(() => undefined);
  return { ok: res.code === 0, output: res.output.slice(-800) };
}
