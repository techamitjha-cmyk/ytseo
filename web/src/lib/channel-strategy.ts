import type { VideoAuditRow } from "@/components/types";

// ---------- #1 Outlier & Breakout Video Finder ----------

export interface OutlierVideoItem {
  video: VideoAuditRow;
  viewsPerDay: number;
  engagementRatePct: number;
  multiplierVsMedian: number;
  tier: "MEGA" | "OUTLIER" | "STRONG" | "NORMAL";
}

export interface OutlierAnalysis {
  medianViews: number;
  avgViews: number;
  avgViewsPerDay: number;
  avgEngagementPct: number;
  items: OutlierVideoItem[];
  breakouts: OutlierVideoItem[];
}

function getAgeDays(publishedAt: string | null): number {
  if (!publishedAt) return 180;
  const ts = Date.parse(publishedAt);
  if (!Number.isFinite(ts)) return 180;
  return Math.max(1, (Date.now() - ts) / (1000 * 60 * 60 * 24));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function computeOutlierVideos(videos: VideoAuditRow[]): OutlierAnalysis {
  if (videos.length === 0) {
    return {
      medianViews: 0,
      avgViews: 0,
      avgViewsPerDay: 0,
      avgEngagementPct: 0,
      items: [],
      breakouts: [],
    };
  }

  const viewsList = videos.map((v) => v.views || 0);
  const medianViews = Math.max(1, Math.round(median(viewsList)));
  const avgViews = Math.round(viewsList.reduce((a, b) => a + b, 0) / videos.length);

  const items: OutlierVideoItem[] = videos.map((video) => {
    const ageDays = getAgeDays(video.publishedAt);
    const viewsPerDay = Math.round((video.views || 0) / ageDays);
    const engagementRatePct =
      video.views > 0
        ? Number((((video.likes || 0) + (video.comments || 0)) / video.views * 100).toFixed(2))
        : 0;
    const multiplierVsMedian = Number(((video.views || 0) / medianViews).toFixed(2));
    const tier: OutlierVideoItem["tier"] =
      multiplierVsMedian >= 5
        ? "MEGA"
        : multiplierVsMedian >= 2.5
        ? "OUTLIER"
        : multiplierVsMedian >= 1.5
        ? "STRONG"
        : "NORMAL";
    return { video, viewsPerDay, engagementRatePct, multiplierVsMedian, tier };
  });

  items.sort((a, b) => b.multiplierVsMedian - a.multiplierVsMedian);
  const avgViewsPerDay = Math.round(
    items.reduce((a, x) => a + x.viewsPerDay, 0) / items.length
  );
  const avgEngagementPct = Number(
    (items.reduce((a, x) => a + x.engagementRatePct, 0) / items.length).toFixed(2)
  );
  const breakouts = items.filter((x) => x.tier === "MEGA" || x.tier === "OUTLIER");

  return {
    medianViews,
    avgViews,
    avgViewsPerDay,
    avgEngagementPct,
    items,
    breakouts,
  };
}

// ---------- #4 Content Ideas & Topic Cluster Generator ----------

export interface ContentIdeaItem {
  title: string;
  keyword: string;
  format: "Long Video" | "24×7 Live" | "YouTube Short";
  idealDuration: string;
  reason: string;
}

export function buildContentIdeas(input: {
  videos: VideoAuditRow[];
  autocompleteSuggestions: string[];
}): ContentIdeaItem[] {
  const existingTitles = input.videos.map((v) => v.title.toLowerCase());
  const topOutliers = computeOutlierVideos(input.videos).items.slice(0, 3);
  const primaryTopics: string[] = [];
  const seen = new Set<string>();

  for (const s of input.autocompleteSuggestions) {
    const clean = s.trim();
    if (clean.length >= 4 && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      primaryTopics.push(clean);
    }
  }
  for (const o of topOutliers) {
    const seg = o.video.title.split(/[|•·—–]+/)[0]?.trim() || "";
    if (seg.length >= 4 && !seen.has(seg.toLowerCase())) {
      seen.add(seg.toLowerCase());
      primaryTopics.push(seg);
    }
  }
  if (primaryTopics.length === 0) {
    primaryTopics.push("Morning Devotional Mantra", "Peaceful Meditation Music", "Evening Aarti");
  }

  const ideas: ContentIdeaItem[] = [];
  const templates: Array<{
    format: ContentIdeaItem["format"];
    duration: string;
    buildTitle: (kw: string) => string;
    reason: string;
  }> = [
    {
      format: "Long Video",
      duration: "20–45 min",
      buildTitle: (kw) => `Powerful ${kw} 108 Times | Deep Peace & Positive Energy`,
      reason: "High watch-time repetition format ranks strongly in search & suggested.",
    },
    {
      format: "24×7 Live",
      duration: "Continuous loop",
      buildTitle: (kw) => `🔴 LIVE: ${kw} | 24/7 Nonstop Peaceful Stream`,
      reason: "Captures recurring daily listeners & keeps your channel active in the live feed.",
    },
    {
      format: "YouTube Short",
      duration: "30–50 sec",
      buildTitle: (kw) => `${kw} ✨ Most Peaceful 30s Hook #Shorts`,
      reason: "Drives fresh mobile discovery and funnels viewers via Related Video link.",
    },
    {
      format: "Long Video",
      duration: "10–15 min",
      buildTitle: (kw) => `${kw} with Lyrics & Meaning | Daily Morning Chant`,
      reason: "Lyrics + meaning intent improves retention & earns repeat bookmarks.",
    },
  ];

  for (let i = 0; i < 10; i++) {
    const kw = primaryTopics[i % primaryTopics.length];
    const tpl = templates[i % templates.length];
    const title = tpl.buildTitle(kw).slice(0, 96);
    const alreadyCovered = existingTitles.some((t) => t.includes(kw.toLowerCase()));
    ideas.push({
      title,
      keyword: kw,
      format: tpl.format,
      idealDuration: tpl.duration,
      reason: alreadyCovered
        ? `${tpl.reason} (Fresh format spin on a proven topic.)`
        : `${tpl.reason} (Untapped search demand!)`,
    });
  }

  return ideas;
}

// ---------- #6 Smart Playlist Builder & Session-Watch Mapper ----------

export interface SmartPlaylistPlan {
  id: string;
  playlistTitle: string;
  description: string;
  totalDurationSec: number;
  videos: VideoAuditRow[];
}

const CLUSTER_RULES: Array<{ key: string; label: string; patterns: RegExp[] }> = [
  { key: "shiva", label: "Shiva Mantras, Stotrams & Mahadev Chants", patterns: [/shiva|shiv|mahadev|rudra|bholenath|शिव|महादेव|रुद्र|महामृत्युंजय/i] },
  { key: "hanuman", label: "Hanuman Chalisa & Bajrangbali Bhakti", patterns: [/hanuman|bajrang|chalisa|हनुमान|चालीसा|बजरंग/i] },
  { key: "devi", label: "Devi, Durga, Lakshmi & Saraswati Prayers", patterns: [/durga|kali|lakshmi|saraswati|devi|mata|दुर्गा|काली|लक्ष्मी|सरस्वती|देवी|माता/i] },
  { key: "krishna", label: "Krishna, Vishnu & Radhe Govind Bhajans", patterns: [/krishna|radhe|vishnu|narayan|ram|rama|श्री राम|कृष्ण|राधे|विष्णु/i] },
  { key: "ganesh", label: "Ganesh Vandana & Auspicious Aarti", patterns: [/ganesh|ganpati|vinayak|aarti|arti|गणेश|गणपति|आरती/i] },
  { key: "meditation", label: "Deep Meditation, 108 Times & Peace Chants", patterns: [/108|meditat|peace|sleep|healing|calm|morning|evening|ध्यान|शांति|मंत्र/i] },
];

export function buildSmartPlaylists(videos: VideoAuditRow[]): SmartPlaylistPlan[] {
  const buckets = new Map<string, { label: string; vids: VideoAuditRow[] }>();

  for (const v of videos) {
    const haystack = `${v.title} ${v.oldTags.join(" ")} ${v.generatedTags.join(" ")}`;
    const matched = CLUSTER_RULES.find((r) => r.patterns.some((re) => re.test(haystack)));
    const key = matched ? matched.key : "collection";
    const label = matched ? matched.label : "Featured Channel Highlights — Play All";
    const existing = buckets.get(key);
    if (existing) {
      existing.vids.push(v);
    } else {
      buckets.set(key, { label, vids: [v] });
    }
  }

  return Array.from(buckets.entries())
    .map(([id, b]) => {
      // Order highest-view hook first to maximize playlist click-through & session watch time
      const ordered = [...b.vids].sort((a, b2) => (b2.views || 0) - (a.views || 0));
      const totalDurationSec = ordered.reduce((acc, v) => acc + (v.durationSeconds || 0), 0);
      return {
        id,
        playlistTitle: b.label,
        description: `Curated nonstop playlist of ${ordered.length} video(s) featuring ${b.label}. Play in order for uninterrupted listening and daily peace.`,
        totalDurationSec,
        videos: ordered,
      };
    })
    .filter((p) => p.videos.length > 0)
    .sort((a, b) => b.videos.length - a.videos.length);
}

// ---------- #8 Upload Cadence & Engagement Breakdown ----------

export interface CadenceEngagementStats {
  avgLikesPer1k: number;
  avgCommentsPer1k: number;
  avgGapDays: number | null;
  consistencyLabel: string;
  durationBuckets: Array<{ label: string; count: number; avgViews: number }>;
  bestDays: Array<{ day: string; count: number; avgViews: number }>;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function computeCadenceAndEngagement(videos: VideoAuditRow[]): CadenceEngagementStats {
  const totalViews = videos.reduce((a, v) => a + (v.views || 0), 0);
  const totalLikes = videos.reduce((a, v) => a + (v.likes || 0), 0);
  const totalComments = videos.reduce((a, v) => a + (v.comments || 0), 0);

  const avgLikesPer1k = totalViews > 0 ? Number(((totalLikes / totalViews) * 1000).toFixed(1)) : 0;
  const avgCommentsPer1k = totalViews > 0 ? Number(((totalComments / totalViews) * 1000).toFixed(1)) : 0;

  // Upload gaps from publishedAt dates
  const dates = videos
    .map((v) => (v.publishedAt ? Date.parse(v.publishedAt) : NaN))
    .filter((ts) => Number.isFinite(ts))
    .sort((a, b) => b - a);

  let avgGapDays: number | null = null;
  if (dates.length >= 2) {
    let gapSum = 0;
    for (let i = 0; i < dates.length - 1; i++) {
      gapSum += (dates[i] - dates[i + 1]) / (1000 * 60 * 60 * 24);
    }
    avgGapDays = Number((gapSum / (dates.length - 1)).toFixed(1));
  }

  const consistencyLabel =
    avgGapDays === null
      ? "Need more dates"
      : avgGapDays <= 3
      ? "Excellent (High cadence)"
      : avgGapDays <= 7
      ? "Strong (Weekly+)"
      : avgGapDays <= 14
      ? "Moderate (Bi-weekly)"
      : "Irregular (Upload more often)";

  const bucketDefs: Array<{ label: string; min: number; max: number }> = [
    { label: "Shorts (< 2m)", min: 0, max: 119 },
    { label: "Standard (2–10m)", min: 120, max: 599 },
    { label: "Medium (10–30m)", min: 600, max: 1799 },
    { label: "Long (30m+)", min: 1800, max: Infinity },
  ];
  const durationBuckets = bucketDefs.map((b) => {
    const matched = videos.filter(
      (v) => v.durationSeconds >= b.min && v.durationSeconds <= b.max
    );
    const avgViews =
      matched.length > 0
        ? Math.round(matched.reduce((a, v) => a + (v.views || 0), 0) / matched.length)
        : 0;
    return { label: b.label, count: matched.length, avgViews };
  });

  const dayAgg = WEEKDAYS.map((day) => ({ day, count: 0, viewsSum: 0 }));
  for (const v of videos) {
    if (!v.publishedAt) continue;
    const d = new Date(v.publishedAt);
    if (Number.isNaN(d.getTime())) continue;
    const idx = d.getDay();
    dayAgg[idx].count += 1;
    dayAgg[idx].viewsSum += v.views || 0;
  }
  const bestDays = dayAgg
    .filter((d) => d.count > 0)
    .map((d) => ({
      day: d.day,
      count: d.count,
      avgViews: Math.round(d.viewsSum / d.count),
    }))
    .sort((a, b) => b.avgViews - a.avgViews);

  return {
    avgLikesPer1k,
    avgCommentsPer1k,
    avgGapDays,
    consistencyLabel,
    durationBuckets,
    bestDays,
  };
}

// ---------- #3 Rank Tracker localStorage Helpers ----------

export interface StoredRankRecord {
  videoId: string;
  keyword: string;
  history: Array<{ rank: number | null; checkedAt: string }>;
  topCompetingTitle?: string | null;
  topCompetingChannel?: string | null;
}

const RANK_STORAGE_KEY = "yt_stream_rank_tracker_v1";

export function loadRankHistory(): Record<string, StoredRankRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(RANK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredRankRecord>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveRankEntry(
  videoId: string,
  keyword: string,
  rank: number | null,
  checkedAt: string,
  topCompetingTitle?: string | null,
  topCompetingChannel?: string | null
): Record<string, StoredRankRecord> {
  const all = loadRankHistory();
  const key = `${videoId}::${keyword.trim().toLowerCase()}`;
  const prev = all[key];
  const nextHistory = [
    ...(prev?.history ?? []),
    { rank, checkedAt },
  ].slice(-20);
  all[key] = {
    videoId,
    keyword: keyword.trim(),
    history: nextHistory,
    topCompetingTitle,
    topCompetingChannel,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RANK_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // Ignore storage errors
    }
  }
  return all;
}
