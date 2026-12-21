export type StreamStatus =
  | "IDLE"
  | "SCHEDULED"
  | "PREPARING"
  | "DOWNLOADING"
  | "LIVE"
  | "STOPPING"
  | "STOPPED"
  | "ERROR";

export type UserRole = "ADMIN" | "USER";

export type AssignablePage =
  | "overview"
  | "live-stream"
  | "analytics"
  | "broadcasts"
  | "profile";

export const ASSIGNABLE_PAGE_META: {
  id: AssignablePage;
  href: string;
  label: string;
}[] = [
  { id: "overview", href: "/overview", label: "Overview" },
  { id: "live-stream", href: "/live-stream", label: "Live Stream" },
  { id: "analytics", href: "/analytics", label: "Channel Analytics" },
  { id: "broadcasts", href: "/broadcasts", label: "All Broadcasts" },
  { id: "profile", href: "/profile", label: "Profile" },
];

export interface TagScoreItem {
  tag: string;
  score: number;
  demand: "High" | "Medium" | "Low";
  autocompletePos: number | null;
  searchRank: number | null;
  source?: "new" | "kept";
}

export interface VideoIssueItem {
  severity: "high" | "medium" | "low";
  area: "title" | "description" | "tags" | "captions";
  message: string;
  fixHint: string;
}

export interface VideoAuditRow {
  id: string;
  channelAuditId: string;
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
  oldTagScores: TagScoreItem[] | null;
  oldAvgScore: number;
  issues: VideoIssueItem[] | null;
  seoScore: number;
  generatedTags: string[];
  newTagScores: TagScoreItem[] | null;
  newAvgScore: number;
  suggestedTitle?: string | null;
  suggestedTitles?: string[];
  suggestedDescription?: string | null;
}

export interface ChannelAuditRow {
  id: string;
  userId: string;
  channelUrl: string;
  channelName: string | null;
  channelHandle: string | null;
  channelAvatar: string | null;
  videoCount: number;
  status: "SCANNING" | "COMPLETED" | "ERROR";
  errorMessage: string | null;
  createdAt: string;
  videos: VideoAuditRow[];
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  mobile?: string | null;
  role: UserRole;
  isActive: boolean;
  maxStreams: number;
  allowedPages: string[];
  planTier?: string;
  planBillingCycle?: string | null;
  planExpiresAt?: string | null;
  createdAt?: string;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  mobile?: string | null;
  role: UserRole;
  isActive: boolean;
  maxStreams: number;
  allowedPages: string[];
  createdAt: string;
  totalStreams: number;
  activeStreams: number;
}

export interface StreamJob {
  id: string;
  userId?: string | null;
  title: string;
  youtubeUrl: string;
  youtubeUrls?: string[];
  youtubeVideoId: string;
  thumbnailUrl: string | null;
  rtmpUrl: string;
  streamKeyLast4: string;
  destinations?: Array<{
    platform: string;
    rtmpUrl: string;
    keyLast4: string;
  }>;
  loop: boolean;
  resolution: "480p" | "720p" | "1080p";
  bitrateKbps: number;
  durationHours?: number | null;
  scheduledStartAt?: string | null;
  scheduledEndAt?: string | null;
  watermarkPos?: string | null;
  tickerText?: string | null;
  tickerColor?: string;
  tickerSpeed?: number;
  tickerLive?: boolean;
  status: StreamStatus;
  workerPid: number | null;
  errorMessage: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface StreamLog {
  id: number;
  level: string;
  message: string;
  createdAt: string;
}

export interface HealthState {
  ok: boolean;
  db: boolean;
  worker: {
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
  };
}

export interface YoutubePreview {
  videoId: string;
  canonicalUrl: string;
  title: string;
  authorName: string | null;
  thumbnailUrl: string;
  count?: number;
  urls?: string[];
  fromPlaylist?: boolean;
  playlistTitle?: string | null;
}

export const ACTIVE_STATUSES = new Set<StreamStatus>([
  "PREPARING",
  "DOWNLOADING",
  "LIVE",
  "STOPPING",
]);

export function statusBadgeStyle(status: StreamStatus): string {
  switch (status) {
    case "LIVE":
      return "bg-red-500/15 text-red-600 border-red-500/30 dark:text-red-400 dark:border-red-500/40";
    case "SCHEDULED":
      return "bg-sky-500/15 text-sky-600 border-sky-500/30 dark:text-sky-300 dark:border-sky-500/40";
    case "DOWNLOADING":
    case "PREPARING":
      return "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300 dark:border-amber-500/40";
    case "STOPPING":
      return "bg-orange-500/15 text-orange-700 border-orange-500/30 dark:text-orange-300 dark:border-orange-500/40";
    case "ERROR":
      return "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300 dark:border-rose-500/40";
    default:
      return "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700";
  }
}

export function formatClockHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(
    2,
    "0"
  )}`;
}

export function formatHumanDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, "0")}s`;
  }
  return `${secs}s`;
}

export const FREE_TRIAL_DURATION_MINUTES = 4;
export const FREE_TRIAL_DURATION_HOURS = Number((4 / 60).toFixed(4));

export function formatDurationShortLabel(hours: number): string {
  if (hours < 1) {
    return `${Math.max(1, Math.round(hours * 60))}m`;
  }
  return `${Number(hours.toFixed(2))}h`;
}

export function formatUptime(startedAt: string | null, nowMs: number): string {
  if (!startedAt) return "";
  const elapsedSec = Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000));
  return formatHumanDuration(elapsedSec);
}

export function formatRemaining(scheduledEndAt: string | null | undefined, nowMs: number): string {
  if (!scheduledEndAt) return "";
  const remainingSec = Math.max(0, Math.floor((new Date(scheduledEndAt).getTime() - nowMs) / 1000));
  return `${formatClockHms(remainingSec)} left`;
}

export interface LiveCountdownInfo {
  remainingHms: string;
  targetHms: string;
  elapsedText: string;
  endsAtLabel: string;
  progressPct: number;
}

export function getLiveCountdown(job: StreamJob, nowMs: number): LiveCountdownInfo | null {
  if (job.status !== "LIVE" || !job.durationHours || job.durationHours <= 0) {
    return null;
  }

  const totalDurationMs = Math.round(job.durationHours * 3600 * 1000);
  const endMs = job.scheduledEndAt
    ? new Date(job.scheduledEndAt).getTime()
    : job.startedAt
    ? new Date(job.startedAt).getTime() + totalDurationMs
    : null;

  if (!endMs || !Number.isFinite(endMs)) return null;

  const remainingMs = Math.max(0, endMs - nowMs);
  const elapsedMs = Math.max(0, totalDurationMs - remainingMs);
  const progressPct = Math.min(100, Math.max(0, Math.round((elapsedMs / totalDurationMs) * 100)));

  return {
    remainingHms: formatClockHms(Math.ceil(remainingMs / 1000)),
    targetHms: formatClockHms(Math.round(job.durationHours * 3600)),
    elapsedText: formatHumanDuration(Math.floor(elapsedMs / 1000)),
    endsAtLabel: new Date(endMs).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    progressPct,
  };
}

export function formatPlayedDuration(
  startedAt: string | null | undefined,
  endedAt: string | null | undefined
): string {
  if (!startedAt || !endedAt) return "";
  const diffSec = Math.max(
    0,
    Math.floor((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000)
  );
  return formatHumanDuration(diffSec);
}
