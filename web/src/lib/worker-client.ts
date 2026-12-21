const WORKER_URL = (process.env.WORKER_URL || "http://localhost:4000").replace(/\/+$/, "");
const WORKER_SECRET = process.env.WORKER_SECRET || "";

export interface WorkerHealth {
  reachable: boolean;
  ok: boolean;
  db: boolean;
  activeStreams: number;
  maxConcurrentStreams: number;
  tools: {
    ytDlp: boolean;
    ffmpeg: boolean;
  };
  system?: {
    cpuCount: number;
    loadAvg1m: number;
    totalMemMb: number;
    freeMemMb: number;
    diskTotalGb: number | null;
    diskFreeGb: number | null;
  };
}

export interface WorkerScannedVideo {
  youtubeVideoId: string;
  videoUrl: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  durationSeconds: number;
  publishedAt: string | null;
  views: number;
  likes: number;
  comments: number;
  oldTags: string[];
  oldTagScores: unknown;
  oldAvgScore: number;
  issues: unknown;
  seoScore: number;
}

export interface WorkerScanResponse {
  channelUrl: string;
  channelName: string;
  channelHandle: string | null;
  channelAvatar: string | null;
  videos: WorkerScannedVideo[];
}

export interface WorkerTagSuggestResponse {
  oldTagScores: unknown;
  oldAvgScore: number;
  generatedTags: string[];
  newTagScores: unknown;
  newAvgScore: number;
  totalChars: number;
  suggestedTitle?: string;
  suggestedTitles?: string[];
  suggestedDescription?: string;
}

async function workerFetch<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 8000
): Promise<T> {
  const res = await fetch(`${WORKER_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-worker-secret": WORKER_SECRET,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Worker returned ${res.status}`);
  }
  return data as T;
}

export async function getWorkerHealth(): Promise<WorkerHealth> {
  try {
    const data = await workerFetch<Omit<WorkerHealth, "reachable">>("/health");
    return { reachable: true, ...data };
  } catch {
    return {
      reachable: false,
      ok: false,
      db: false,
      activeStreams: 0,
      maxConcurrentStreams: 0,
      tools: { ytDlp: false, ffmpeg: false },
    };
  }
}

export async function startWorkerStream(id: string): Promise<void> {
  await workerFetch(`/streams/${encodeURIComponent(id)}/start`, { method: "POST" }, 15000);
}

export async function stopWorkerStream(id: string): Promise<void> {
  await workerFetch(`/streams/${encodeURIComponent(id)}/stop`, { method: "POST" });
}

export async function updateLiveTickerOnWorker(
  id: string,
  payload: {
    tickerText: string | null;
    tickerColor: string;
    tickerSpeed: number;
  }
): Promise<void> {
  await workerFetch(`/streams/${encodeURIComponent(id)}/ticker`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function scanChannelOnWorker(
  channelUrl: string,
  limit = 12,
  mode: "auto" | "channel" | "video" = "auto"
): Promise<WorkerScanResponse> {
  return workerFetch<WorkerScanResponse>(
    "/analytics/scan",
    {
      method: "POST",
      body: JSON.stringify({ channelUrl, limit, mode }),
    },
    300000
  );
}

export async function suggestVideoTagsOnWorker(payload: {
  youtubeVideoId: string;
  title: string;
  description: string;
  oldTags: string[];
  checkLiveRank?: boolean;
}): Promise<WorkerTagSuggestResponse> {
  return workerFetch<WorkerTagSuggestResponse>(
    "/analytics/suggest-tags",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    45000
  );
}

export interface AudioStudioCapabilities {
  ffmpegAvailable: boolean;
  ttsAvailable: boolean;
  hasEnvFalKey: boolean;
  hasEnvReplicateKey: boolean;
}

export async function getAudioStudioCapabilitiesFromWorker(): Promise<AudioStudioCapabilities> {
  return workerFetch<AudioStudioCapabilities>("/audio-studio/capabilities", undefined, 8000);
}

export async function postAudioStudioBinaryOnWorker(
  endpoint: "/audio-studio/mix" | "/audio-studio/acestep",
  payload: unknown,
  timeoutMs = 240_000
): Promise<{
  buffer: ArrayBuffer;
  contentType: string;
  contentDisposition: string;
  durationSec: string | null;
}> {
  const res = await fetch(`${WORKER_URL}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-worker-secret": WORKER_SECRET,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error || `Worker returned ${res.status}`);
  }

  return {
    buffer: await res.arrayBuffer(),
    contentType: res.headers.get("content-type") || "audio/mpeg",
    contentDisposition:
      res.headers.get("content-disposition") || 'attachment; filename="audio-output.mp3"',
    durationSec: res.headers.get("x-audio-duration-sec"),
  };
}

export async function updateYtDlpOnWorker(): Promise<{ ok: boolean; output: string }> {
  return workerFetch<{ ok: boolean; output: string }>(
    "/admin/update-ytdlp",
    { method: "POST" },
    65000
  );
}

export interface CompetitorVideoItem {
  youtubeVideoId: string;
  videoUrl: string;
  title: string;
  channelName: string;
  views: number;
  likes: number;
  durationSeconds: number;
  publishedAt: string | null;
  viewsPerDay: number;
  tags: string[];
}

export interface CompetitorKeywordItem {
  keyword: string;
  count: number;
  avgViews: number;
  inOwnChannel: boolean;
}

export interface CompetitorAnalysisResult {
  keyword: string;
  videos: CompetitorVideoItem[];
  summary: {
    avgViews: number;
    avgDurationSec: number;
    avgTitleLength: number;
    medianViewsPerDay: number;
    patterns: Array<{ label: string; count: number; pct: number }>;
  };
  topKeywords: CompetitorKeywordItem[];
  keywordGaps: CompetitorKeywordItem[];
}

export async function analyzeCompetitorsOnWorker(payload: {
  keyword: string;
  limit?: number;
  ownTexts?: string[];
}): Promise<CompetitorAnalysisResult> {
  return workerFetch<CompetitorAnalysisResult>(
    "/analytics/competitors",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    110_000
  );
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

export async function detectShortSegmentsOnWorker(payload: {
  videoUrl: string;
  targetDurationSec?: number;
}): Promise<DetectShortSegmentsResult> {
  return workerFetch<DetectShortSegmentsResult>(
    "/shorts/detect",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    75_000
  );
}

export async function clipShortOnWorker(payload: {
  videoUrl: string;
  startSec: number;
  durationSec: number;
  captionText?: string;
}): Promise<{
  buffer: ArrayBuffer;
  contentType: string;
  contentDisposition: string;
  durationSec: string | null;
}> {
  const res = await fetch(`${WORKER_URL}/shorts/clip`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-worker-secret": WORKER_SECRET,
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(300_000),
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error || `Worker returned ${res.status}`);
  }

  return {
    buffer: await res.arrayBuffer(),
    contentType: res.headers.get("content-type") || "video/mp4",
    contentDisposition:
      res.headers.get("content-disposition") || 'attachment; filename="youtube-short.mp4"',
    durationSec: res.headers.get("x-short-duration-sec"),
  };
}
