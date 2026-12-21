import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";
const FFPROBE_BIN =
  process.env.FFPROBE_BIN ||
  path.join(path.dirname(FFMPEG_BIN), path.basename(FFMPEG_BIN).replace(/ffmpeg/i, "ffprobe"));
const TEMP_MEDIA_DIR = path.resolve(process.env.TEMP_MEDIA_DIR || "./tmp-media");
const MAX_UPLOAD_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_VOICES = new Set([
  "hi-IN-MadhurNeural",
  "hi-IN-SwaraNeural",
  "en-IN-PrabhatNeural",
  "en-IN-NeerjaNeural",
]);

const ALLOWED_AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac"]);

function resolvePythonBin(): string {
  if (process.env.PYTHON_BIN?.trim()) return process.env.PYTHON_BIN.trim();
  const ytdlp = (process.env.YT_DLP_BIN || "").trim();
  if (ytdlp && /^python(\d+(\.\d+)*)?(\.exe)?$/i.test(path.basename(ytdlp))) {
    return ytdlp;
  }
  return "python";
}

function runCommand(
  bin: string,
  args: string[],
  timeoutMs = 120_000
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
      if (code !== 0) {
        reject(new Error(stderr.trim() || stdout.trim() || `${path.basename(bin)} exited with code ${code}`));
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

async function probeDurationSec(filePath: string): Promise<number> {
  try {
    const { stdout } = await runCommand(
      FFPROBE_BIN,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", filePath],
      15_000
    );
    const val = parseFloat(stdout.trim());
    return Number.isFinite(val) && val > 0 ? val : 30;
  } catch {
    return 30;
  }
}

export interface ParsedLyricsResult {
  spokenText: string;
  formattedForAceStep: string;
}

/**
 * Separates lyric text from bracketed production notes (e.g. [Deep Tanpura Drone...])
 * so TTS reads only the actual verses/chants while ACE-Step gets clean section tags.
 */
export function parseLyricsForStudio(rawScript: string): ParsedLyricsResult {
  const lines = rawScript.replace(/\r\n/g, "\n").split("\n");
  const spokenLines: string[] = [];
  const aceLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (spokenLines.length > 0 && spokenLines[spokenLines.length - 1] !== "") {
        spokenLines.push("");
      }
      if (aceLines.length > 0 && aceLines[aceLines.length - 1] !== "") {
        aceLines.push("");
      }
      continue;
    }

    // Skip markdown titles like "# वेदसार शिव स्तोत्रम् – महादेव दिव्य स्तुति"
    if (/^#{1,6}\s+/.test(line)) {
      continue;
    }

    // Handle bracketed section / instrumental notes like [Verse 1 – ...] or [Deep Tanpura...]
    const bracketMatch = line.match(/^\[([^\]]+)\]$/);
    if (bracketMatch) {
      const inner = bracketMatch[1].toLowerCase();
      if (/\bintro\b/.test(inner)) {
        aceLines.push("[intro]");
      } else if (/\boutro\b/.test(inner)) {
        aceLines.push("[outro]");
      } else if (/\bchorus\b|\brefrain\b/.test(inner)) {
        aceLines.push("[chorus]");
      } else if (/\bbridge\b/.test(inner)) {
        aceLines.push("[bridge]");
      } else if (/\bverse\b/.test(inner)) {
        aceLines.push("[verse]");
      } else if (/\binstrumental\b|\binst\b|\bflute\b|\btanpura\b|\bdamru\b|\bfade\b/.test(inner)) {
        aceLines.push("[inst]");
      }
      continue;
    }

    // Remove inline bracketed notes if any
    const cleanText = line.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
    if (cleanText) {
      spokenLines.push(cleanText);
      aceLines.push(cleanText);
    }
  }

  return {
    spokenText: spokenLines.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    formattedForAceStep: aceLines.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

export async function getAudioStudioCapabilities(): Promise<{
  ffmpegAvailable: boolean;
  ttsAvailable: boolean;
  hasEnvFalKey: boolean;
  hasEnvReplicateKey: boolean;
}> {
  const [ffmpegOk, ttsOk] = await Promise.all([
    runCommand(FFMPEG_BIN, ["-version"], 4000)
      .then(() => true)
      .catch(() => false),
    runCommand(resolvePythonBin(), ["-c", "import edge_tts"], 4000)
      .then(() => true)
      .catch(() => false),
  ]);

  return {
    ffmpegAvailable: ffmpegOk,
    ttsAvailable: ttsOk,
    hasEnvFalKey: Boolean((process.env.FAL_KEY || "").trim()),
    hasEnvReplicateKey: Boolean((process.env.REPLICATE_API_TOKEN || "").trim()),
  };
}

function sanitizeAudioExt(ext?: string): string {
  const clean = (ext || ".mp3").trim().toLowerCase();
  const normalized = clean.startsWith(".") ? clean : `.${clean}`;
  return ALLOWED_AUDIO_EXTS.has(normalized) ? normalized : ".mp3";
}

function clampPercentRate(raw?: number): string {
  const val = Number.isFinite(raw) ? Math.max(-40, Math.min(25, Math.round(raw!))) : -15;
  return `${val >= 0 ? "+" : ""}${val}%`;
}

function clampHzPitch(raw?: number): string {
  const val = Number.isFinite(raw) ? Math.max(-20, Math.min(15, Math.round(raw!))) : -6;
  return `${val >= 0 ? "+" : ""}${val}Hz`;
}

export interface LocalMixInput {
  vocalMode: "tts" | "upload" | "none";
  lyrics?: string;
  voice?: string;
  ratePercent?: number;
  pitchHz?: number;
  vocalBase64?: string;
  vocalExt?: string;
  instrumentalMode: "drone" | "upload" | "none";
  instrumentalBase64?: string;
  instrumentalExt?: string;
  instrumentalVolume?: number;
  templeReverb?: boolean;
  droneDurationSec?: number;
}

export async function mixDevotionalAudio(
  input: LocalMixInput
): Promise<{ buffer: Buffer; mimeType: string; fileName: string; durationSec: number }> {
  if (input.vocalMode === "none" && input.instrumentalMode === "none") {
    throw new Error("Select at least a vocal source or an instrumental track.");
  }

  const workDir = path.join(TEMP_MEDIA_DIR, `audio-studio-${crypto.randomUUID()}`);
  await fs.mkdir(workDir, { recursive: true });

  try {
    let vocalPath: string | null = null;

    if (input.vocalMode === "tts") {
      const { spokenText } = parseLyricsForStudio(input.lyrics || "");
      if (!spokenText) {
        throw new Error("Please enter lyrics or Sanskrit slokas for vocal synthesis.");
      }
      if (spokenText.length > 12_000) {
        throw new Error("Lyrics are too long (max 12,000 characters for one audio mix).");
      }

      const voice = ALLOWED_VOICES.has(input.voice || "")
        ? input.voice!
        : "hi-IN-MadhurNeural";
      const rate = clampPercentRate(input.ratePercent);
      const pitch = clampHzPitch(input.pitchHz);

      const textFile = path.join(workDir, "lyrics.txt");
      const rawTtsPath = path.join(workDir, "vocal-tts.mp3");
      await fs.writeFile(textFile, spokenText, "utf8");

      const pyScript = [
        "import asyncio, sys, edge_tts, pathlib",
        "text = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')",
        "comm = edge_tts.Communicate(text, sys.argv[2], rate=sys.argv[3], pitch=sys.argv[4])",
        "asyncio.run(comm.save(sys.argv[5]))",
      ].join("; ");

      await runCommand(
        resolvePythonBin(),
        ["-c", pyScript, textFile, voice, rate, pitch, rawTtsPath],
        180_000
      );
      vocalPath = rawTtsPath;
    } else if (input.vocalMode === "upload") {
      if (!input.vocalBase64) {
        throw new Error("Please upload a vocal audio file.");
      }
      const vocalBuf = Buffer.from(input.vocalBase64, "base64");
      if (vocalBuf.length === 0 || vocalBuf.length > MAX_UPLOAD_AUDIO_BYTES) {
        throw new Error("Uploaded vocal file must be between 1 byte and 25 MB.");
      }
      vocalPath = path.join(workDir, `vocal-upload${sanitizeAudioExt(input.vocalExt)}`);
      await fs.writeFile(vocalPath, vocalBuf);
    }

    const vocalDuration = vocalPath ? await probeDurationSec(vocalPath) : 0;
    const targetDuration =
      vocalDuration > 0
        ? Number((vocalDuration + 4).toFixed(2))
        : Math.max(15, Math.min(300, Number(input.droneDurationSec || 60)));

    let instPath: string | null = null;
    if (input.instrumentalMode === "upload") {
      if (!input.instrumentalBase64) {
        throw new Error("Please upload an instrumental audio file.");
      }
      const instBuf = Buffer.from(input.instrumentalBase64, "base64");
      if (instBuf.length === 0 || instBuf.length > MAX_UPLOAD_AUDIO_BYTES) {
        throw new Error("Uploaded instrumental file must be between 1 byte and 25 MB.");
      }
      instPath = path.join(workDir, `inst-upload${sanitizeAudioExt(input.instrumentalExt)}`);
      await fs.writeFile(instPath, instBuf);
    } else if (input.instrumentalMode === "drone") {
      const dronePath = path.join(workDir, "tanpura-drone.wav");
      // Warm Sa-Pa-Sa harmonic drone (A2=110Hz, E3=164.81Hz, A3=220Hz, A1=55Hz)
      const fadeOutStart = Math.max(1, targetDuration - 3);
      const expr =
        "0.34*sin(2*PI*110*t)+0.24*sin(2*PI*164.81*t)+0.20*sin(2*PI*220*t)+0.16*sin(2*PI*55*t)";
      await runCommand(
        FFMPEG_BIN,
        [
          "-y",
          "-f",
          "lavfi",
          "-i",
          `aevalsrc=${expr}:s=44100:d=${targetDuration}`,
          "-af",
          `lowpass=f=850,aecho=0.8:0.85:90:0.35,afade=t=in:st=0:d=2.5,afade=t=out:st=${fadeOutStart}:d=3`,
          dronePath,
        ],
        60_000
      );
      instPath = dronePath;
    }

    const outPath = path.join(workDir, "devotional-mix.mp3");
    const instVol = Math.max(
      0.05,
      Math.min(1.0, Number.isFinite(input.instrumentalVolume) ? input.instrumentalVolume! : 0.34)
    );
    const useReverb = input.templeReverb !== false;

    const vocalFilter = useReverb
      ? "adelay=1500|1500,aecho=0.8:0.88:55|110:0.32|0.18,lowpass=f=8500,volume=1.15"
      : "adelay=1500|1500,volume=1.1";

    if (vocalPath && instPath) {
      const fadeOutStart = Math.max(1, targetDuration - 2.5);
      const filterComplex = [
        `[0:a]aformat=sample_rates=44100:channel_layouts=stereo,${vocalFilter}[v]`,
        `[1:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${instVol.toFixed(2)},afade=t=in:st=0:d=2,afade=t=out:st=${fadeOutStart}:d=2.5[b]`,
        `[v][b]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[out]`,
      ].join(";");

      await runCommand(
        FFMPEG_BIN,
        [
          "-y",
          "-i",
          vocalPath,
          "-stream_loop",
          "-1",
          "-i",
          instPath,
          "-t",
          String(targetDuration),
          "-filter_complex",
          filterComplex,
          "-map",
          "[out]",
          "-c:a",
          "libmp3lame",
          "-b:a",
          "192k",
          outPath,
        ],
        180_000
      );
    } else if (vocalPath) {
      await runCommand(
        FFMPEG_BIN,
        [
          "-y",
          "-i",
          vocalPath,
          "-af",
          `${vocalFilter},alimiter=limit=0.95`,
          "-c:a",
          "libmp3lame",
          "-b:a",
          "192k",
          outPath,
        ],
        120_000
      );
    } else if (instPath) {
      const fadeOutStart = Math.max(1, targetDuration - 2.5);
      await runCommand(
        FFMPEG_BIN,
        [
          "-y",
          "-stream_loop",
          "-1",
          "-i",
          instPath,
          "-t",
          String(targetDuration),
          "-af",
          `afade=t=in:st=0:d=2,afade=t=out:st=${fadeOutStart}:d=2.5,alimiter=limit=0.95`,
          "-c:a",
          "libmp3lame",
          "-b:a",
          "192k",
          outPath,
        ],
        120_000
      );
    }

    const buffer = await fs.readFile(outPath);
    const finalDuration = await probeDurationSec(outPath);
    return {
      buffer,
      mimeType: "audio/mpeg",
      fileName: `devotional-mix-${Date.now()}.mp3`,
      durationSec: Math.round(finalDuration),
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export interface AceStepCloudInput {
  provider: "fal" | "replicate";
  apiKey?: string;
  tags: string;
  lyrics: string;
  durationSec?: number;
}

export async function generateWithAceStepCloud(
  input: AceStepCloudInput
): Promise<{ buffer: Buffer; mimeType: string; fileName: string; durationSec: number }> {
  const tags = input.tags.trim();
  if (!tags) {
    throw new Error("Style tags are required for ACE-Step generation.");
  }

  const { formattedForAceStep } = parseLyricsForStudio(input.lyrics || "");
  const lyricsPayload = formattedForAceStep || "[inst]";
  const duration = Math.max(15, Math.min(240, Math.round(input.durationSec || 90)));

  let audioUrl = "";

  if (input.provider === "fal") {
    const key = (input.apiKey || process.env.FAL_KEY || "").trim();
    if (!key) {
      throw new Error("fal.ai API key is required (enter it in the studio or set FAL_KEY in worker/.env).");
    }

    const submitRes = await fetch("https://queue.fal.run/fal-ai/ace-step", {
      method: "POST",
      headers: {
        Authorization: `Key ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tags,
        lyrics: lyricsPayload,
        duration,
        seed: -1,
      }),
      signal: AbortSignal.timeout(30_000),
    });

    const submitJson = (await submitRes.json().catch(() => ({}))) as {
      status_url?: string;
      response_url?: string;
      audio?: { url?: string };
      detail?: string;
      error?: string;
    };
    if (!submitRes.ok) {
      throw new Error(submitJson.detail || submitJson.error || `fal.ai returned ${submitRes.status}`);
    }

    if (submitJson.audio?.url) {
      audioUrl = submitJson.audio.url;
    } else if (submitJson.status_url && submitJson.response_url) {
      const deadline = Date.now() + 210_000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 3000));
        const statusRes = await fetch(submitJson.status_url, {
          headers: { Authorization: `Key ${key}` },
          signal: AbortSignal.timeout(15_000),
        });
        const statusJson = (await statusRes.json().catch(() => ({}))) as {
          status?: string;
          error?: string;
        };
        if (statusJson.status === "COMPLETED") {
          const resultRes = await fetch(submitJson.response_url, {
            headers: { Authorization: `Key ${key}` },
            signal: AbortSignal.timeout(20_000),
          });
          const resultJson = (await resultRes.json().catch(() => ({}))) as {
            audio?: { url?: string };
            detail?: string;
          };
          if (!resultRes.ok || !resultJson.audio?.url) {
            throw new Error(resultJson.detail || "fal.ai completed without an audio URL");
          }
          audioUrl = resultJson.audio.url;
          break;
        }
        if (statusJson.status === "FAILED") {
          throw new Error(statusJson.error || "fal.ai ACE-Step generation failed");
        }
      }
      if (!audioUrl) {
        throw new Error("fal.ai ACE-Step generation timed out");
      }
    } else {
      throw new Error("Unexpected response from fal.ai ACE-Step queue");
    }
  } else {
    const token = (input.apiKey || process.env.REPLICATE_API_TOKEN || "").trim();
    if (!token) {
      throw new Error(
        "Replicate API token is required (enter it in the studio or set REPLICATE_API_TOKEN in worker/.env)."
      );
    }

    const createRes = await fetch(
      "https://api.replicate.com/v1/models/lucataco/ace-step/predictions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Prefer: "wait=60",
        },
        body: JSON.stringify({
          input: {
            tags,
            lyrics: lyricsPayload,
            duration,
            seed: -1,
          },
        }),
        signal: AbortSignal.timeout(70_000),
      }
    );

    let pred = (await createRes.json().catch(() => ({}))) as {
      status?: string;
      output?: string | string[];
      error?: string;
      detail?: string;
      urls?: { get?: string };
    };
    if (!createRes.ok) {
      throw new Error(pred.detail || pred.error || `Replicate returned ${createRes.status}`);
    }

    const deadline = Date.now() + 210_000;
    while (
      (pred.status === "starting" || pred.status === "processing") &&
      pred.urls?.get &&
      Date.now() < deadline
    ) {
      await new Promise((r) => setTimeout(r, 3000));
      const pollRes = await fetch(pred.urls.get, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      });
      pred = (await pollRes.json().catch(() => ({}))) as typeof pred;
    }

    if (pred.status === "failed" || pred.status === "canceled") {
      throw new Error(pred.error || `Replicate prediction ${pred.status}`);
    }
    if (pred.status !== "succeeded") {
      throw new Error("Replicate ACE-Step generation timed out");
    }

    audioUrl = Array.isArray(pred.output) ? String(pred.output[0] || "") : String(pred.output || "");
    if (!audioUrl) {
      throw new Error("Replicate succeeded without returning an audio URL");
    }
  }

  const audioRes = await fetch(audioUrl, { signal: AbortSignal.timeout(60_000) });
  if (!audioRes.ok) {
    throw new Error(`Failed to download generated audio (${audioRes.status})`);
  }

  const contentType = audioRes.headers.get("content-type") || "audio/wav";
  const rawBuffer = Buffer.from(await audioRes.arrayBuffer());
  const isMp3 = contentType.includes("mpeg") || audioUrl.toLowerCase().endsWith(".mp3");

  return {
    buffer: rawBuffer,
    mimeType: isMp3 ? "audio/mpeg" : "audio/wav",
    fileName: `acestep-music-${Date.now()}.${isMp3 ? "mp3" : "wav"}`,
    durationSec: duration,
  };
}
