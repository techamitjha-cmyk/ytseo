import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import {
  analyzeCompetitorKeyword,
  generateTagsForVideo,
  scanYoutubeChannel,
} from "./analytics";
import { renderStoryboardVideo } from "./storyboard-studio";
import { convertMediaFile } from "./media-tools";
import { clipYoutubeShort, detectBestShortSegments } from "./shorts-clipper";
import {
  analyzeVideoTranscript,
  checkKeywordRanks,
  fetchContentIdeaSuggestions,
  mineYoutubeComments,
} from "./youtube-insights";
import {
  generateWithAceStepCloud,
  getAudioStudioCapabilities,
  mixDevotionalAudio,
} from "./audio-studio";
import {
  appendLog,
  claimDueScheduledJobs,
  pool,
  resetStaleJobsOnStartup,
  verifyUserEligibleForScheduledStart,
} from "./db";
import {
  cleanupStaleTempDirs,
  getActiveStreamCount,
  getSystemStats,
  getToolsStatus,
  startStreamJob,
  stopAllStreams,
  stopStreamJob,
  updateLiveTicker,
  updateYtDlpTool,
} from "./runner";

const app = express();
const defaultJson = express.json();
const largeAudioJson = express.json({ limit: "80mb" });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (
    req.path === "/audio-studio/mix" ||
    req.path === "/storyboard/render" ||
    req.path === "/media/convert"
  ) {
    largeAudioJson(req, res, next);
    return;
  }
  defaultJson(req, res, next);
});

const PORT = Number(process.env.PORT || "4000");
const WORKER_SECRET = process.env.WORKER_SECRET || "";

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!WORKER_SECRET) {
    res.status(500).json({ error: "WORKER_SECRET is not configured on worker" });
    return;
  }
  const provided = req.header("x-worker-secret");
  if (provided !== WORKER_SECRET) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

app.get("/health", async (_req: Request, res: Response) => {
  const [dbOk, tools] = await Promise.all([
    pool
      .query("SELECT 1")
      .then(() => true)
      .catch(() => false),
    getToolsStatus(),
  ]);

  res.json({
    ok: dbOk,
    db: dbOk,
    activeStreams: getActiveStreamCount(),
    maxConcurrentStreams: Number(process.env.MAX_CONCURRENT_STREAMS || "20"),
    tools,
    system: getSystemStats(),
  });
});

app.post("/admin/update-ytdlp", requireAuth, async (_req: Request, res: Response) => {
  const result = await updateYtDlpTool();
  if (!result.ok) {
    res.status(500).json({ ok: false, error: result.output || "Failed to update yt-dlp" });
    return;
  }
  res.json({ ok: true, output: result.output });
});

app.post("/streams/:id/start", requireAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const result = await startStreamJob(id);
  if (!result.accepted) {
    res.status(400).json({ error: result.reason || "Unable to start stream" });
    return;
  }
  res.status(202).json({ ok: true, id, status: "DOWNLOADING" });
});

app.post("/streams/:id/stop", requireAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const result = await stopStreamJob(id);
  res.json({ ok: true, id, activeStopped: result.stopped });
});

app.post("/streams/:id/ticker", requireAuth, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const tickerText =
      req.body?.tickerText === null || req.body?.tickerText === undefined
        ? null
        : String(req.body.tickerText);
    const tickerColor = req.body?.tickerColor ? String(req.body.tickerColor) : undefined;
    const tickerSpeed = req.body?.tickerSpeed ? Number(req.body.tickerSpeed) : undefined;
    await updateLiveTicker(id, { tickerText, tickerColor, tickerSpeed });
    res.json({ ok: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update live ticker";
    res.status(400).json({ error: message });
  }
});

app.post("/analytics/scan", requireAuth, async (req: Request, res: Response) => {
  try {
    const channelUrl = String(req.body?.channelUrl || "");
    const rawLimit = req.body?.limit;
    const limit = rawLimit === undefined || rawLimit === null ? 12 : Number(rawLimit);
    const rawMode = String(req.body?.mode || "auto");
    const mode =
      rawMode === "video" || rawMode === "channel" ? rawMode : "auto";
    const result = await scanYoutubeChannel(channelUrl, limit, mode);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Channel scan failed";
    res.status(400).json({ error: message });
  }
});

app.post("/analytics/suggest-tags", requireAuth, async (req: Request, res: Response) => {
  try {
    const youtubeVideoId = String(req.body?.youtubeVideoId || "");
    const title = String(req.body?.title || "");
    const description = String(req.body?.description || "");
    const oldTags = Array.isArray(req.body?.oldTags)
      ? req.body.oldTags.map((t: unknown) => String(t))
      : [];
    const checkLiveRank = req.body?.checkLiveRank !== false;

    if (!youtubeVideoId || !title) {
      res.status(400).json({ error: "youtubeVideoId and title are required" });
      return;
    }

    const result = await generateTagsForVideo({
      youtubeVideoId,
      title,
      description,
      oldTags,
      checkLiveRank,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate tags";
    res.status(400).json({ error: message });
  }
});

app.post("/analytics/competitors", requireAuth, async (req: Request, res: Response) => {
  try {
    const keyword = String(req.body?.keyword || "");
    const limit = req.body?.limit !== undefined ? Number(req.body.limit) : 10;
    const ownTexts = Array.isArray(req.body?.ownTexts)
      ? req.body.ownTexts.map((t: unknown) => String(t)).slice(0, 200)
      : [];
    const result = await analyzeCompetitorKeyword(keyword, limit, ownTexts);
    res.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Competitor keyword analysis failed";
    res.status(400).json({ error: message });
  }
});

app.post("/shorts/detect", requireAuth, async (req: Request, res: Response) => {
  try {
    const videoUrl = String(req.body?.videoUrl || "");
    const targetDurationSec =
      req.body?.targetDurationSec !== undefined
        ? Number(req.body.targetDurationSec)
        : 30;
    const result = await detectBestShortSegments({ videoUrl, targetDurationSec });
    res.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to detect Short highlights";
    res.status(400).json({ error: message });
  }
});

app.post("/analytics/comments", requireAuth, async (req: Request, res: Response) => {
  try {
    const videoUrl = String(req.body?.videoUrl || "");
    const maxComments =
      req.body?.maxComments !== undefined ? Number(req.body.maxComments) : 60;
    const result = await mineYoutubeComments({ videoUrl, maxComments });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to mine comments";
    res.status(400).json({ error: message });
  }
});

app.post("/analytics/check-ranks", requireAuth, async (req: Request, res: Response) => {
  try {
    const videoId = String(req.body?.videoId || "");
    const keywords = Array.isArray(req.body?.keywords)
      ? req.body.keywords.map((k: unknown) => String(k))
      : [];
    const results = await checkKeywordRanks({ videoId, keywords });
    res.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to check keyword ranks";
    res.status(400).json({ error: message });
  }
});

app.post("/analytics/transcript", requireAuth, async (req: Request, res: Response) => {
  try {
    const videoUrl = String(req.body?.videoUrl || "");
    const targetKeyword =
      typeof req.body?.targetKeyword === "string" ? req.body.targetKeyword : "";
    const result = await analyzeVideoTranscript({ videoUrl, targetKeyword });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to analyze transcript";
    res.status(400).json({ error: message });
  }
});

app.post("/analytics/content-ideas", requireAuth, async (req: Request, res: Response) => {
  try {
    const seeds = Array.isArray(req.body?.seeds)
      ? req.body.seeds.map((s: unknown) => String(s))
      : [];
    const suggestions = await fetchContentIdeaSuggestions(seeds);
    res.json({ suggestions });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch content idea suggestions";
    res.status(400).json({ error: message });
  }
});

app.post("/shorts/clip", requireAuth, async (req: Request, res: Response) => {
  try {
    const videoUrl = String(req.body?.videoUrl || "");
    const startSec = Number(req.body?.startSec ?? 0);
    const durationSec = Number(req.body?.durationSec ?? 30);
    const captionText =
      typeof req.body?.captionText === "string" ? req.body.captionText : undefined;
    const burnSubtitles = Boolean(req.body?.burnSubtitles);
    const result = await clipYoutubeShort({
      videoUrl,
      startSec,
      durationSec,
      captionText,
      burnSubtitles,
    });

    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${result.fileName}"`);
    res.setHeader("X-Short-Duration-Sec", String(result.durationSec));
    res.setHeader("X-Short-Subtitles", result.subtitlesApplied ? "1" : "0");
    res.send(result.buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to clip vertical Short";
    res.status(400).json({ error: message });
  }
});

app.get("/audio-studio/capabilities", requireAuth, async (_req: Request, res: Response) => {
  try {
    const caps = await getAudioStudioCapabilities();
    res.json(caps);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to check audio studio capabilities";
    res.status(500).json({ error: message });
  }
});

app.post("/audio-studio/mix", requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await mixDevotionalAudio({
      vocalMode:
        req.body?.vocalMode === "upload" || req.body?.vocalMode === "none"
          ? req.body.vocalMode
          : "tts",
      lyrics: typeof req.body?.lyrics === "string" ? req.body.lyrics : "",
      voice: typeof req.body?.voice === "string" ? req.body.voice : undefined,
      ratePercent:
        req.body?.ratePercent !== undefined ? Number(req.body.ratePercent) : undefined,
      pitchHz: req.body?.pitchHz !== undefined ? Number(req.body.pitchHz) : undefined,
      vocalBase64: typeof req.body?.vocalBase64 === "string" ? req.body.vocalBase64 : undefined,
      vocalExt: typeof req.body?.vocalExt === "string" ? req.body.vocalExt : undefined,
      instrumentalMode:
        req.body?.instrumentalMode === "upload" || req.body?.instrumentalMode === "none"
          ? req.body.instrumentalMode
          : "drone",
      instrumentalBase64:
        typeof req.body?.instrumentalBase64 === "string" ? req.body.instrumentalBase64 : undefined,
      instrumentalExt:
        typeof req.body?.instrumentalExt === "string" ? req.body.instrumentalExt : undefined,
      instrumentalVolume:
        req.body?.instrumentalVolume !== undefined
          ? Number(req.body.instrumentalVolume)
          : undefined,
      templeReverb: req.body?.templeReverb !== false,
      droneDurationSec:
        req.body?.droneDurationSec !== undefined ? Number(req.body.droneDurationSec) : undefined,
    });

    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${result.fileName}"`);
    res.setHeader("X-Audio-Duration-Sec", String(result.durationSec));
    res.send(result.buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Audio mix failed";
    res.status(400).json({ error: message });
  }
});

app.post("/audio-studio/acestep", requireAuth, async (req: Request, res: Response) => {
  try {
    const provider = req.body?.provider === "replicate" ? "replicate" : "fal";
    const result = await generateWithAceStepCloud({
      provider,
      apiKey: typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
      tags: String(req.body?.tags || ""),
      lyrics: String(req.body?.lyrics || ""),
      durationSec:
        req.body?.durationSec !== undefined ? Number(req.body.durationSec) : undefined,
    });

    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${result.fileName}"`);
    res.setHeader("X-Audio-Duration-Sec", String(result.durationSec));
    res.send(result.buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "ACE-Step cloud generation failed";
    res.status(400).json({ error: message });
  }
});

app.post("/storyboard/render", requireAuth, async (req: Request, res: Response) => {
  try {
    const rawAspect = String(req.body?.aspectRatio || "16:9");
    const aspectRatio =
      rawAspect === "9:16" || rawAspect === "1:1" ? rawAspect : "16:9";
    const result = await renderStoryboardVideo({
      scenes: Array.isArray(req.body?.scenes) ? req.body.scenes : [],
      aspectRatio,
      globalPrompt:
        typeof req.body?.globalPrompt === "string" ? req.body.globalPrompt : "",
      transitionSec:
        req.body?.transitionSec !== undefined ? Number(req.body.transitionSec) : 0.6,
      includeAmbientAudio: req.body?.includeAmbientAudio !== false,
      enableFreeTts: Boolean(req.body?.enableFreeTts),
      ttsVoice:
        typeof req.body?.ttsVoice === "string" ? req.body.ttsVoice : "hi-IN-MadhurNeural",
      audioBase64:
        typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : undefined,
      audioExt: typeof req.body?.audioExt === "string" ? req.body.audioExt : undefined,
    });
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${result.fileName}"`);
    res.setHeader("X-Storyboard-Duration-Sec", String(result.durationSec));
    res.setHeader("X-Storyboard-Voiceover", result.voiceoverApplied ? "1" : "0");
    res.setHeader("X-Storyboard-Effects", String(result.effectsCount));
    res.send(result.buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to render storyboard video";
    res.status(400).json({ error: message });
  }
});

app.post("/media/convert", requireAuth, async (req: Request, res: Response) => {
  try {
    const mode =
      req.body?.mode === "audio_convert" ? "audio_convert" : "video_compress";
    const result = await convertMediaFile({
      mode,
      fileBase64: String(req.body?.fileBase64 || ""),
      fileExt: String(req.body?.fileExt || ""),
      quality:
        req.body?.quality === "high" || req.body?.quality === "small"
          ? req.body.quality
          : "balanced",
      resolution:
        req.body?.resolution === "original" ||
        req.body?.resolution === "1080p" ||
        req.body?.resolution === "480p"
          ? req.body.resolution
          : "720p",
      aspectRatio:
        req.body?.aspectRatio === "16:9" ||
        req.body?.aspectRatio === "9:16" ||
        req.body?.aspectRatio === "1:1"
          ? req.body.aspectRatio
          : "original",
      audioFormat:
        req.body?.audioFormat === "wav" ||
        req.body?.audioFormat === "m4a" ||
        req.body?.audioFormat === "ogg" ||
        req.body?.audioFormat === "aac" ||
        req.body?.audioFormat === "flac"
          ? req.body.audioFormat
          : "mp3",
      audioBitrate:
        req.body?.audioBitrate === "96k" ||
        req.body?.audioBitrate === "192k" ||
        req.body?.audioBitrate === "320k"
          ? req.body.audioBitrate
          : "128k",
    });

    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${result.fileName}"`);
    res.setHeader("X-Original-Bytes", String(result.originalBytes));
    res.setHeader("X-Output-Bytes", String(result.outputBytes));
    res.send(result.buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Media conversion failed";
    res.status(400).json({ error: message });
  }
});

async function bootstrap() {
  const resetCount = await resetStaleJobsOnStartup().catch((err) => {
    console.warn("Could not reset stale jobs on startup:", err.message);
    return 0;
  });
  if (resetCount > 0) {
    console.log(`Reset ${resetCount} stale stream job(s) from previous run.`);
  }

  await cleanupStaleTempDirs().catch(() => 0);
  await getToolsStatus(true).catch(() => undefined);

  const server = app.listen(PORT, () => {
    console.log(`Streaming worker listening on port ${PORT}`);
  });

  const scheduleTimer = setInterval(() => {
    void (async () => {
      try {
        const dueIds = await claimDueScheduledJobs();
        for (const id of dueIds) {
          const eligible = await verifyUserEligibleForScheduledStart(id);
          if (!eligible.ok) {
            const reason = eligible.reason || "Scheduled start rejected";
            await pool
              .query(
                `UPDATE stream_jobs SET status = 'ERROR', error_message = $1, updated_at = NOW() WHERE id = $2`,
                [reason, id]
              )
              .catch(() => undefined);
            await appendLog(id, "error", reason);
            continue;
          }
          const started = await startStreamJob(id);
          if (!started.accepted) {
            const reason = started.reason || "Failed to start scheduled stream";
            await pool
              .query(
                `UPDATE stream_jobs SET status = 'ERROR', error_message = $1, updated_at = NOW() WHERE id = $2`,
                [reason, id]
              )
              .catch(() => undefined);
            await appendLog(id, "error", reason);
          }
        }
      } catch (err) {
        console.warn("Scheduler tick error:", err instanceof Error ? err.message : err);
      }
    })();
  }, 15000);

  const cleanupTimer = setInterval(() => {
    void cleanupStaleTempDirs();
  }, 6 * 3600 * 1000);

  const shutdown = async () => {
    console.log("Shutting down streaming worker...");
    clearInterval(scheduleTimer);
    clearInterval(cleanupTimer);
    await stopAllStreams();
    await pool.end();
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

void bootstrap();
