const YT_API_BASE = "https://www.googleapis.com/youtube/v3";

export interface YoutubeChannelStats {
  channelId: string;
  title: string;
  handle: string | null;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  hiddenSubscriberCount: boolean;
}

export interface YoutubeVideoMetric {
  videoId: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  durationSeconds: number;
  views: number;
  likes: number;
  comments: number;
  tags: string[];
  hasCaptions: boolean;
  viewsPerDay: number;
  engagementPct: number;
  seoScore: number;
}

export interface YoutubeChannelSnapshot {
  channel: YoutubeChannelStats;
  videos: YoutubeVideoMetric[];
  summary: {
    avgViews: number;
    avgLikesPer1k: number;
    avgCommentsPer1k: number;
    avgDurationSec: number;
    avgGapDays: number | null;
    missingTagsCount: number;
    avgSeoScore: number;
  };
  blueprint: Array<{
    priority: "HIGH" | "MEDIUM" | "LOW";
    area: string;
    action: string;
    impact: string;
  }>;
}

export interface KeywordOpportunityResult {
  keyword: string;
  regionCode: string;
  demandScore: number; // 0-100
  competitionScore: number; // 0-100
  opportunityScore: number; // 0-100
  verdict: "GOLDEN" | "GOOD" | "COMPETITIVE" | "HARD";
  avgViews: number;
  medianViewsPerDay: number;
  avgDurationSec: number;
  recentUploadPct: number; // % of top 10 uploaded in last 90 days
  commonTags: Array<{ tag: string; count: number }>;
  topVideos: YoutubeVideoMetric[];
}

export interface OfficialRankResult {
  keyword: string;
  videoId: string;
  rank: number | null;
  scanned: number;
  topTitle: string | null;
  topChannel: string | null;
}

export interface OfficialCommentAnalysis {
  totalFetched: number;
  sentiment: { positive: number; requests: number; issues: number; neutral: number };
  requests: Array<{ author: string; text: string; likes: number }>;
  timestamps: Array<{ timestamp: string; author: string; text: string; likes: number }>;
  themes: Array<{ term: string; count: number }>;
  topComments: Array<{ author: string; text: string; likes: number }>;
}

export interface ChannelComparisonResult {
  own: YoutubeChannelSnapshot;
  competitor: YoutubeChannelSnapshot;
  missingTagsFromOwn: Array<{ tag: string; count: number }>;
  summary: string;
}

export function parseIsoDuration(iso?: string | null): number {
  if (!iso || typeof iso !== "string") return 0;
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const s = Number(m[3] || 0);
  return h * 3600 + min * 60 + s;
}

export function extractChannelIdentifier(raw: string): {
  type: "id" | "handle" | "username";
  value: string;
} {
  const clean = raw.trim();
  if (/^UC[A-Za-z0-9_-]{18,}$/.test(clean)) {
    return { type: "id", value: clean };
  }
  if (clean.startsWith("@")) {
    return { type: "handle", value: clean.slice(1).split(/[/?#]/)[0] };
  }
  try {
    const url = new URL(clean.startsWith("http") ? clean : `https://${clean}`);
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0]?.startsWith("@")) {
      return { type: "handle", value: parts[0].slice(1) };
    }
    if (parts[0] === "channel" && parts[1]) {
      return { type: "id", value: parts[1] };
    }
    if (parts[0] === "user" && parts[1]) {
      return { type: "username", value: parts[1] };
    }
    if (parts[0] === "c" && parts[1]) {
      return { type: "handle", value: parts[1] };
    }
  } catch {
    // Fallback to handle lookup
  }
  return { type: "handle", value: clean.replace(/^@/, "").split(/\s+/)[0] };
}

export function extractVideoIdFromInput(raw: string): string | null {
  const clean = raw.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(clean)) return clean;
  try {
    const u = new URL(clean.startsWith("http") ? clean : `https://${clean}`);
    if (u.hostname.includes("youtu.be")) {
      const seg = u.pathname.split("/").filter(Boolean)[0];
      return seg && /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
    }
    const v = u.searchParams.get("v");
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
    const shortsMatch = u.pathname.match(/\/(shorts|live|embed)\/([A-Za-z0-9_-]{11})/);
    if (shortsMatch) return shortsMatch[2];
  } catch {
    // ignore
  }
  return null;
}

function quickVideoSeoScore(v: {
  title: string;
  description: string;
  tags: string[];
  hasCaptions: boolean;
}): number {
  let score = 0;
  const len = v.title.trim().length;
  if (len >= 38 && len <= 95) score += 25;
  else if (len >= 20) score += 14;
  if (v.description.trim().length >= 250) score += 20;
  else if (v.description.trim().length >= 80) score += 10;
  if (/#[\p{L}\p{M}\p{N}_]{2,}/u.test(v.description)) score += 15;
  if (v.tags.length >= 8) score += 25;
  else if (v.tags.length >= 3) score += 14;
  else if (v.tags.length >= 1) score += 6;
  if (v.hasCaptions) score += 15;
  return Math.min(100, score);
}

function ageDaysFromIso(iso?: string | null): number {
  if (!iso) return 180;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 180;
  return Math.max(1, (Date.now() - ts) / (1000 * 60 * 60 * 24));
}

export function scoreKeywordOpportunity(
  keyword: string,
  regionCode: string,
  topVideos: YoutubeVideoMetric[]
): KeywordOpportunityResult {
  const n = topVideos.length;
  if (n === 0) {
    return {
      keyword,
      regionCode,
      demandScore: 0,
      competitionScore: 0,
      opportunityScore: 0,
      verdict: "HARD",
      avgViews: 0,
      medianViewsPerDay: 0,
      avgDurationSec: 0,
      recentUploadPct: 0,
      commonTags: [],
      topVideos: [],
    };
  }

  const avgViews = Math.round(topVideos.reduce((a, v) => a + v.views, 0) / n);
  const vpds = topVideos.map((v) => v.viewsPerDay).sort((a, b) => a - b);
  const medianViewsPerDay = vpds[Math.floor(n / 2)] || 0;
  const avgDurationSec = Math.round(topVideos.reduce((a, v) => a + v.durationSeconds, 0) / n);
  const recentCount = topVideos.filter((v) => ageDaysFromIso(v.publishedAt) <= 90).length;
  const recentUploadPct = Math.round((recentCount / n) * 100);

  // Demand scales with views & daily velocity (log scale handles devotional/music spikes cleanly)
  const demandScore = Math.min(
    100,
    Math.max(10, Math.round(Math.log10(Math.max(10, avgViews)) * 16 + Math.min(20, Math.log10(Math.max(1, medianViewsPerDay)) * 5)))
  );
  // Competition rises when top videos are huge, established & well-tagged; drops when newer uploads rank!
  const avgTags = topVideos.reduce((a, v) => a + v.tags.length, 0) / n;
  const competitionScore = Math.min(
    100,
    Math.max(
      12,
      Math.round(
        Math.min(55, Math.log10(Math.max(10, avgViews)) * 10) +
          Math.min(25, avgTags * 1.4) +
          (100 - recentUploadPct) * 0.2
      )
    )
  );
  const opportunityScore = Math.min(
    100,
    Math.max(5, Math.round(demandScore * 0.58 + (100 - competitionScore) * 0.42))
  );

  const verdict: KeywordOpportunityResult["verdict"] =
    opportunityScore >= 72
      ? "GOLDEN"
      : opportunityScore >= 55
      ? "GOOD"
      : opportunityScore >= 38
      ? "COMPETITIVE"
      : "HARD";

  const tagCounts = new Map<string, number>();
  for (const v of topVideos) {
    const seen = new Set<string>();
    for (const t of v.tags.slice(0, 20)) {
      const k = t.trim().toLowerCase();
      if (k.length < 2 || seen.has(k)) continue;
      seen.add(k);
      tagCounts.set(k, (tagCounts.get(k) ?? 0) + 1);
    }
  }
  const commonTags = Array.from(tagCounts.entries())
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([tag, count]) => ({ tag, count }));

  return {
    keyword,
    regionCode,
    demandScore,
    competitionScore,
    opportunityScore,
    verdict,
    avgViews,
    medianViewsPerDay,
    avgDurationSec,
    recentUploadPct,
    commonTags,
    topVideos,
  };
}

export function buildRankingBlueprint(
  channel: YoutubeChannelStats,
  videos: YoutubeVideoMetric[],
  summary: YoutubeChannelSnapshot["summary"]
): YoutubeChannelSnapshot["blueprint"] {
  const plan: YoutubeChannelSnapshot["blueprint"] = [];

  if (summary.missingTagsCount > 0) {
    plan.push({
      priority: "HIGH",
      area: "Metadata & Tags",
      action: `${summary.missingTagsCount} of your last ${videos.length} videos have 0 tags. Add 10–15 high-relevance keywords (up to 500 chars) in YouTube Studio.`,
      impact: "Helps YouTube classify topic relevance & rank long-tail search queries.",
    });
  }
  const noCaptions = videos.filter((v) => !v.hasCaptions).length;
  if (noCaptions > 0) {
    plan.push({
      priority: "HIGH",
      area: "Captions / Spoken SEO",
      action: `${noCaptions} video(s) lack captions. Upload SRT/transcripts so YouTube indexes your spoken keywords & boosts accessibility.`,
      impact: "Higher search visibility + better retention on muted mobile feeds.",
    });
  }
  if (summary.avgGapDays !== null && summary.avgGapDays > 7) {
    plan.push({
      priority: "HIGH",
      area: "Upload Consistency",
      action: `Your average gap is ${summary.avgGapDays} days. Target at least 2 uploads/week or schedule recurring 24×7 live sessions.`,
      impact: "Consistent channels get favored by Browse & Suggested feeds.",
    });
  }
  const lowDesc = videos.filter((v) => v.description.trim().length < 200).length;
  if (lowDesc > 0) {
    plan.push({
      priority: "MEDIUM",
      area: "Descriptions & Hashtags",
      action: `${lowDesc} video(s) have short descriptions (<200 chars). Add a keyword-rich opening hook, timestamps, and 3–5 hashtags.`,
      impact: "Unlocks Google Key Moments and stronger search snippet CTR.",
    });
  }
  const avgViewsPerSub =
    channel.subscriberCount > 0 ? summary.avgViews / channel.subscriberCount : 0;
  if (avgViewsPerSub > 0 && avgViewsPerSub < 0.08) {
    plan.push({
      priority: "MEDIUM",
      area: "CTR & Thumbnails",
      action: `Average views/video is low vs. subscriber count (${channel.subscriberCount.toLocaleString()} subs). Test brighter high-contrast thumbnails & front-loaded mobile titles (<60 chars).`,
      impact: "Improving CTR from 3% → 6% can double impressions organically.",
    });
  }
  if (summary.avgCommentsPer1k < 2) {
    plan.push({
      priority: "MEDIUM",
      area: "Comment Engagement",
      action: `Comments per 1K views is ${summary.avgCommentsPer1k}. Post a pinned question/devotional CTA on every video and reply to the first 10 comments.`,
      impact: "Early engagement signals push new uploads into Suggested feeds.",
    });
  }
  plan.push({
    priority: "LOW",
    area: "Shorts → Long-Form Funnel",
    action: "Repurpose 1–2 top-replayed moments per video into 9:16 Shorts and link the main video/live stream using YouTube's 'Related Video' field.",
    impact: "Multiplies discovery while growing long-form watch hours.",
  });

  return plan;
}

async function ytGet<T>(
  apiKey: string,
  endpoint: string,
  params: Record<string, string>
): Promise<T> {
  const sp = new URLSearchParams({ ...params, key: apiKey });
  const res = await fetch(`${YT_API_BASE}/${endpoint}?${sp.toString()}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; errors?: Array<{ reason?: string }> };
  };
  if (!res.ok) {
    const msg = data.error?.message || `YouTube API error (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export async function testYoutubeApiKey(apiKey: string): Promise<{ ok: boolean; sampleTitle?: string }> {
  const data = await ytGet<{ items?: Array<{ snippet?: { title?: string } }> }>(
    apiKey,
    "videos",
    { part: "snippet", chart: "mostPopular", regionCode: "IN", maxResults: "1" }
  );
  return { ok: true, sampleTitle: data.items?.[0]?.snippet?.title };
}

interface RawYtVideoItem {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    tags?: string[];
    thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
  };
  contentDetails?: { duration?: string; caption?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
}

function mapVideoItem(v: RawYtVideoItem): YoutubeVideoMetric {
  const views = Number(v.statistics?.viewCount || 0);
  const likes = Number(v.statistics?.likeCount || 0);
  const comments = Number(v.statistics?.commentCount || 0);
  const tags = Array.isArray(v.snippet?.tags) ? v.snippet.tags : [];
  const hasCaptions = v.contentDetails?.caption === "true";
  const publishedAt = v.snippet?.publishedAt || null;
  const ageDays = ageDaysFromIso(publishedAt);
  const title = v.snippet?.title || "Untitled";
  const description = v.snippet?.description || "";
  return {
    videoId: v.id,
    title,
    description,
    thumbnailUrl:
      v.snippet?.thumbnails?.high?.url ||
      v.snippet?.thumbnails?.medium?.url ||
      v.snippet?.thumbnails?.default?.url ||
      null,
    publishedAt,
    durationSeconds: parseIsoDuration(v.contentDetails?.duration),
    views,
    likes,
    comments,
    tags,
    hasCaptions,
    viewsPerDay: Math.round(views / ageDays),
    engagementPct: views > 0 ? Number((((likes + comments) / views) * 100).toFixed(2)) : 0,
    seoScore: quickVideoSeoScore({ title, description, tags, hasCaptions }),
  };
}

export async function fetchChannelSnapshot(
  apiKey: string,
  channelInput: string,
  maxVideos = 25
): Promise<YoutubeChannelSnapshot> {
  const ident = extractChannelIdentifier(channelInput);
  const params: Record<string, string> = {
    part: "snippet,statistics,contentDetails",
    maxResults: "1",
  };
  if (ident.type === "id") params.id = ident.value;
  else if (ident.type === "username") params.forUsername = ident.value;
  else params.forHandle = ident.value;

  const chData = await ytGet<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        publishedAt?: string;
        thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
      };
      statistics?: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
        hiddenSubscriberCount?: boolean;
      };
      contentDetails?: { relatedPlaylists?: { uploads?: string } };
    }>;
  }>(apiKey, "channels", params);

  const item = chData.items?.[0];
  if (!item) {
    throw new Error(`Channel "${channelInput}" not found via YouTube API.`);
  }

  const channel: YoutubeChannelStats = {
    channelId: item.id,
    title: item.snippet?.title || "YouTube Channel",
    handle: item.snippet?.customUrl || null,
    thumbnailUrl:
      item.snippet?.thumbnails?.high?.url ||
      item.snippet?.thumbnails?.medium?.url ||
      item.snippet?.thumbnails?.default?.url ||
      null,
    publishedAt: item.snippet?.publishedAt || null,
    subscriberCount: Number(item.statistics?.subscriberCount || 0),
    viewCount: Number(item.statistics?.viewCount || 0),
    videoCount: Number(item.statistics?.videoCount || 0),
    hiddenSubscriberCount: Boolean(item.statistics?.hiddenSubscriberCount),
  };

  const uploadsId = item.contentDetails?.relatedPlaylists?.uploads;
  let videos: YoutubeVideoMetric[] = [];
  if (uploadsId) {
    const pl = await ytGet<{
      items?: Array<{ contentDetails?: { videoId?: string } }>;
    }>(apiKey, "playlistItems", {
      part: "contentDetails",
      playlistId: uploadsId,
      maxResults: String(Math.min(50, Math.max(5, maxVideos))),
    });
    const ids = (pl.items || [])
      .map((x) => x.contentDetails?.videoId)
      .filter((id): id is string => Boolean(id));
    if (ids.length > 0) {
      const vRes = await ytGet<{ items?: RawYtVideoItem[] }>(apiKey, "videos", {
        part: "snippet,contentDetails,statistics",
        id: ids.join(","),
      });
      videos = (vRes.items || []).map(mapVideoItem);
    }
  }

  const n = videos.length;
  const totalViews = videos.reduce((a, v) => a + v.views, 0);
  const totalLikes = videos.reduce((a, v) => a + v.likes, 0);
  const totalComments = videos.reduce((a, v) => a + v.comments, 0);

  const dates = videos
    .map((v) => (v.publishedAt ? Date.parse(v.publishedAt) : NaN))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => b - a);
  let avgGapDays: number | null = null;
  if (dates.length >= 2) {
    let sum = 0;
    for (let i = 0; i < dates.length - 1; i++) sum += (dates[i] - dates[i + 1]) / 86_400_000;
    avgGapDays = Number((sum / (dates.length - 1)).toFixed(1));
  }

  const summary: YoutubeChannelSnapshot["summary"] = {
    avgViews: n > 0 ? Math.round(totalViews / n) : 0,
    avgLikesPer1k: totalViews > 0 ? Number(((totalLikes / totalViews) * 1000).toFixed(1)) : 0,
    avgCommentsPer1k: totalViews > 0 ? Number(((totalComments / totalViews) * 1000).toFixed(1)) : 0,
    avgDurationSec: n > 0 ? Math.round(videos.reduce((a, v) => a + v.durationSeconds, 0) / n) : 0,
    avgGapDays,
    missingTagsCount: videos.filter((v) => v.tags.length === 0).length,
    avgSeoScore: n > 0 ? Math.round(videos.reduce((a, v) => a + v.seoScore, 0) / n) : 0,
  };

  return {
    channel,
    videos,
    summary,
    blueprint: buildRankingBlueprint(channel, videos, summary),
  };
}

export async function fetchKeywordOpportunity(
  apiKey: string,
  keyword: string,
  regionCode = "IN"
): Promise<KeywordOpportunityResult> {
  const sData = await ytGet<{ items?: Array<{ id?: { videoId?: string } }> }>(
    apiKey,
    "search",
    {
      part: "id",
      type: "video",
      q: keyword,
      regionCode,
      maxResults: "10",
    }
  );
  const ids = (sData.items || [])
    .map((x) => x.id?.videoId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) {
    return scoreKeywordOpportunity(keyword, regionCode, []);
  }
  const vRes = await ytGet<{ items?: RawYtVideoItem[] }>(apiKey, "videos", {
    part: "snippet,contentDetails,statistics",
    id: ids.join(","),
  });
  return scoreKeywordOpportunity(keyword, regionCode, (vRes.items || []).map(mapVideoItem));
}

export async function checkOfficialKeywordRank(
  apiKey: string,
  videoInput: string,
  keyword: string
): Promise<OfficialRankResult> {
  const videoId = extractVideoIdFromInput(videoInput) || videoInput.trim();
  const sData = await ytGet<{
    items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }>;
  }>(apiKey, "search", {
    part: "snippet",
    type: "video",
    q: keyword,
    maxResults: "50",
  });
  const items = sData.items || [];
  const idx = items.findIndex((x) => x.id?.videoId === videoId);
  return {
    keyword,
    videoId,
    rank: idx >= 0 ? idx + 1 : null,
    scanned: items.length,
    topTitle: items[0]?.snippet?.title || null,
    topChannel: items[0]?.snippet?.channelTitle || null,
  };
}

export async function fetchTrendingVideos(
  apiKey: string,
  regionCode = "IN",
  categoryId = "10"
): Promise<YoutubeVideoMetric[]> {
  const vRes = await ytGet<{ items?: RawYtVideoItem[] }>(apiKey, "videos", {
    part: "snippet,contentDetails,statistics",
    chart: "mostPopular",
    regionCode,
    videoCategoryId: categoryId,
    maxResults: "12",
  });
  return (vRes.items || []).map(mapVideoItem);
}

export async function fetchOfficialComments(
  apiKey: string,
  videoInput: string,
  maxResults = 50
): Promise<OfficialCommentAnalysis> {
  const videoId = extractVideoIdFromInput(videoInput) || videoInput.trim();
  const data = await ytGet<{
    items?: Array<{
      snippet?: {
        topLevelComment?: {
          snippet?: {
            authorDisplayName?: string;
            textOriginal?: string;
            likeCount?: number;
          };
        };
      };
    }>;
  }>(apiKey, "commentThreads", {
    part: "snippet",
    videoId,
    order: "relevance",
    maxResults: String(Math.min(100, Math.max(10, maxResults))),
  });

  const reqRe = /\b(please|pls|upload|make|next|part\s*2|chahiye|banao|karo|dalo|request|108|lyrics|live)\b|(कृपया|चाहिए|बनाओ|अगला)/i;
  const posRe = /\b(amazing|awesome|peaceful|beautiful|divine|love|best|great|thanks|jai|har har|om namah)\b|(हर हर|जय|अद्भुत|शांति|धन्यवाद|सुंदर|🙏|❤)/i;
  const issueRe = /\b(noise|ads|sync|blurry|broken|missing|echo|low volume|bad audio|volume.{0,12}low)\b/i;
  const stop = new Set(["the", "and", "for", "that", "this", "with", "you", "your", "from", "have", "are", "but", "not", "all", "can", "like", "love", "very", "hai", "aur", "mein", "bhi", "bahut"]);

  let positive = 0;
  let requestsCount = 0;
  let issues = 0;
  let neutral = 0;
  const requests: OfficialCommentAnalysis["requests"] = [];
  const timestamps: OfficialCommentAnalysis["timestamps"] = [];
  const all: OfficialCommentAnalysis["topComments"] = [];
  const terms = new Map<string, number>();

  for (const item of data.items || []) {
    const s = item.snippet?.topLevelComment?.snippet;
    const text = (s?.textOriginal || "").trim().replace(/\s+/g, " ").slice(0, 360);
    if (text.length < 3) continue;
    const author = s?.authorDisplayName || "Viewer";
    const likes = Number(s?.likeCount || 0);
    all.push({ author, text, likes });

    const isReq = reqRe.test(text);
    const isPos = posRe.test(text);
    const isIss = issueRe.test(text);
    if (isReq) {
      requestsCount++;
      requests.push({ author, text, likes });
    }
    if (isIss) issues++;
    else if (isPos) positive++;
    else if (!isReq) neutral++;

    const ts = text.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/);
    if (ts) timestamps.push({ timestamp: ts[1], author, text, likes });

    const seen = new Set<string>();
    for (const w of text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/)) {
      if (w.length < 3 || stop.has(w) || /^\d+$/.test(w) || seen.has(w)) continue;
      seen.add(w);
      terms.set(w, (terms.get(w) ?? 0) + 1);
    }
  }

  return {
    totalFetched: all.length,
    sentiment: { positive, requests: requestsCount, issues, neutral },
    requests: requests.sort((a, b) => b.likes - a.likes).slice(0, 8),
    timestamps: timestamps.sort((a, b) => b.likes - a.likes).slice(0, 8),
    themes: Array.from(terms.entries())
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([term, count]) => ({ term, count })),
    topComments: [...all].sort((a, b) => b.likes - a.likes).slice(0, 8),
  };
}

export async function compareTwoChannels(
  apiKey: string,
  ownInput: string,
  competitorInput: string
): Promise<ChannelComparisonResult> {
  const [own, competitor] = await Promise.all([
    fetchChannelSnapshot(apiKey, ownInput, 25),
    fetchChannelSnapshot(apiKey, competitorInput, 25),
  ]);

  const ownTagSet = new Set(
    own.videos.flatMap((v) => v.tags.map((t) => t.trim().toLowerCase()))
  );
  const compTags = new Map<string, number>();
  for (const v of competitor.videos) {
    const seen = new Set<string>();
    for (const t of v.tags) {
      const k = t.trim().toLowerCase();
      if (k.length < 2 || ownTagSet.has(k) || seen.has(k)) continue;
      seen.add(k);
      compTags.set(k, (compTags.get(k) ?? 0) + 1);
    }
  }
  const missingTagsFromOwn = Array.from(compTags.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([tag, count]) => ({ tag, count }));

  const gapDesc =
    own.summary.avgGapDays !== null && competitor.summary.avgGapDays !== null
      ? own.summary.avgGapDays <= competitor.summary.avgGapDays
        ? "You upload as frequently or faster than this competitor!"
        : `Competitor uploads faster (every ${competitor.summary.avgGapDays}d vs your ${own.summary.avgGapDays}d).`
      : "Compare avg views, engagement & missing tags below.";

  return {
    own,
    competitor,
    missingTagsFromOwn,
    summary: gapDesc,
  };
}

// ---------- Niche Helpers, Fix Sidesheet, Competitor Discovery & Related Trending ----------

const NICHE_STOP_WORDS = new Set([
  "the", "and", "for", "with", "this", "that", "from", "your", "you", "new",
  "full", "video", "official", "live", "audio", "hd", "4k", "song", "songs",
  "music", "best", "top", "nonstop", "non-stop", "2024", "2025", "2026",
  "powerful", "divine", "sacred", "peaceful", "daily", "morning", "evening",
  "times", "time", "hour", "hours", "min", "mins", "minutes", "watch", "listen",
]);

export function extractNicheKeywords(videos: YoutubeVideoMetric[], maxCount = 10): string[] {
  const counts = new Map<string, { display: string; score: number }>();
  const register = (raw: string, weight: number) => {
    const clean = raw.trim().replace(/\s+/g, " ");
    if (clean.length < 3 || clean.length > 42) return;
    const norm = clean.toLowerCase();
    const words = norm.replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
    if (words.length === 0 || words.length > 5) return;
    if (words.every((w) => NICHE_STOP_WORDS.has(w) || /^\d+$/.test(w))) return;
    const prev = counts.get(norm);
    if (prev) prev.score += weight;
    else counts.set(norm, { display: clean, score: weight });
  };

  for (const v of videos) {
    const weight = 1 + Math.min(3, Math.log10(Math.max(10, v.views)) / 2);
    for (const seg of v.title.split(/[|•·—–]+/)) {
      register(seg, weight * 1.4);
    }
    for (const t of v.tags.slice(0, 12)) {
      register(t, weight);
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCount)
    .map((x) => x.display);
}

export interface VideoFixPackage {
  issues: Array<{ severity: "HIGH" | "MEDIUM" | "LOW"; message: string; fix: string }>;
  optimizedTitle: string;
  altTitles: string[];
  optimizedDescription: string;
  recommendedTags: string[];
  keptTags: string[];
  droppedWeakTags: string[];
  addedTags: string[];
  tagsCharLength: number;
  pinnedComment: string;
  chapters: string;
}

function fmtShortChap(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function cleanHashtagToken(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
}

export function buildVideoFixPackage(
  video: YoutubeVideoMetric,
  channelVideos: YoutubeVideoMetric[] = [],
  channelTitle = ""
): VideoFixPackage {
  const issues: VideoFixPackage["issues"] = [];
  const origTitle = video.title.trim();
  const origDesc = video.description.trim();

  if (origTitle.length < 38) {
    issues.push({
      severity: "HIGH",
      message: `Title is too short (${origTitle.length} chars).`,
      fix: "Expand to 45–90 chars with your main search keyword front-loaded + benefit hook.",
    });
  } else if (origTitle.length > 95) {
    issues.push({
      severity: "MEDIUM",
      message: `Title is near/over limit (${origTitle.length} chars).`,
      fix: "Tighten under 90 chars and keep the main keyword in the first 58 chars for mobile.",
    });
  }
  if (video.tags.length === 0) {
    issues.push({
      severity: "HIGH",
      message: "No tags set on this video.",
      fix: "Paste the recommended tags below (≤500 chars total) in YouTube Studio.",
    });
  } else if (video.tags.length < 8) {
    issues.push({
      severity: "MEDIUM",
      message: `Only ${video.tags.length} tag(s) — missing long-tail keyword coverage.`,
      fix: "Fill closer to 400–500 chars with relevant search variations.",
    });
  }
  if (origDesc.length < 200) {
    issues.push({
      severity: "HIGH",
      message: `Description is very short (${origDesc.length} chars).`,
      fix: "Use the expanded SEO description below with keyword hook, chapters & hashtags.",
    });
  }
  if (!/#[\p{L}\p{M}\p{N}_]{2,}/u.test(origDesc)) {
    issues.push({
      severity: "MEDIUM",
      message: "No #hashtags found in description.",
      fix: "Add 3–5 relevant #hashtags at the end of the description.",
    });
  }
  if (!video.hasCaptions) {
    issues.push({
      severity: "HIGH",
      message: "No captions / SRT detected.",
      fix: "Upload captions or enable auto-captions in YouTube Studio for spoken SEO.",
    });
  }
  if (issues.length === 0) {
    issues.push({
      severity: "LOW",
      message: "Basics look solid! Polish title hook, chapters & pinned comment for higher CTR.",
      fix: "Copy the upgraded title, chapters & pinned comment below.",
    });
  }

  // Extract main topic phrase & borrow strong tags from top-performing videos on the same channel
  const titleSegments = origTitle.split(/[|•·—–]+/).map((s) => s.trim()).filter((s) => s.length >= 3);
  const mainTopic = titleSegments[0] || origTitle.slice(0, 50);
  const nichePool = extractNicheKeywords(channelVideos.length > 0 ? channelVideos : [video], 18);

  const keptTags: string[] = [];
  const droppedWeakTags: string[] = [];
  for (const t of video.tags) {
    const clean = t.trim();
    if (clean.length >= 3 && !/^(video|youtube|new|hd|4k|song|best|top)$/i.test(clean)) {
      keptTags.push(clean);
    } else if (clean) {
      droppedWeakTags.push(clean);
    }
  }

  // Build fresh long-tail variations from main topic + channel winners
  const candidateAdds = [
    mainTopic.toLowerCase(),
    `${mainTopic} full`.toLowerCase(),
    `${mainTopic} lyrics`.toLowerCase(),
    `${mainTopic} 108 times`.toLowerCase(),
    ...titleSegments.slice(1).map((s) => s.toLowerCase()),
    ...nichePool.map((k) => k.toLowerCase()),
  ];
  const finalTags: string[] = [];
  const addedTags: string[] = [];
  const used = new Set<string>();
  let totalChars = 0;

  const tryAdd = (tag: string, isNew: boolean) => {
    const clean = tag.trim().replace(/\s+/g, " ");
    const norm = clean.toLowerCase();
    if (clean.length < 3 || clean.length > 48 || used.has(norm)) return;
    const cost = finalTags.length === 0 ? clean.length : clean.length + 2;
    if (totalChars + cost > 495) return;
    used.add(norm);
    finalTags.push(clean);
    totalChars += cost;
    if (isNew) addedTags.push(clean);
  };

  for (const k of keptTags) tryAdd(k, false);
  for (const c of candidateAdds) tryAdd(c, true);

  // Build optimized title + 2 A/B alternatives
  const secondHook =
    titleSegments[1] ||
    addedTags.find((t) => t.toLowerCase() !== mainTopic.toLowerCase()) ||
    "Full Audio";
  const optimizeTrim = (s: string, max: number) =>
    s.length <= max ? s : s.slice(0, max - 1).trim();
  const optimizedTitle = optimizeTrim(`${mainTopic} | ${secondHook} | Full HD`, 92);
  const altTitles = [
    optimizeTrim(`${mainTopic} | ${secondHook}`, 59),
    optimizeTrim(`Powerful ${mainTopic} | ${channelTitle || "Daily Peace"} | 108 Times`, 92),
  ];

  // Auto chapters based on video duration
  const dur = Math.max(60, video.durationSeconds || 300);
  const marks =
    dur >= 1800
      ? [
          [0, `Opening & ${mainTopic.slice(0, 36)}`],
          [Math.round(dur * 0.15), "Main Chant / Core Session"],
          [Math.round(dur * 0.48), "Deep Repetition"],
          [Math.round(dur * 0.85), "Closing Peace & Blessing"],
        ]
      : [
          [0, `Start — ${mainTopic.slice(0, 36)}`],
          [Math.round(dur * 0.25), "Main Section"],
          [Math.round(dur * 0.65), "Highlight / Climax"],
          [Math.round(dur * 0.88), "Closing & Subscribe"],
        ];
  const chapters = marks.map(([t, label]) => `${fmtShortChap(Number(t))} ${label}`).join("\n");

  const hashtagSet = new Set<string>();
  const hashtags: string[] = [];
  for (const raw of [mainTopic, ...finalTags.slice(0, 5)]) {
    const token = cleanHashtagToken(raw);
    if (token.length >= 3 && !hashtagSet.has(token.toLowerCase())) {
      hashtagSet.add(token.toLowerCase());
      hashtags.push(`#${token}`);
    }
    if (hashtags.length >= 5) break;
  }

  const descBody = [
    optimizedTitle,
    "",
    origDesc.length >= 120
      ? origDesc.slice(0, 3200)
      : `Experience ${mainTopic} in crisp audio quality. Listen daily for peace, focus, and positive energy${channelTitle ? ` on ${channelTitle}` : ""}.`,
    "",
    "⏱️ Chapters:",
    chapters,
    "",
    "🙏 Like, Share & Subscribe for daily uploads and 24×7 live streams!",
    "💬 Comment below your favorite line or what you want next.",
    "",
    hashtags.join(" "),
  ].join("\n").slice(0, 4950);

  const isNative = /[\u0900-\u097F]/.test(`${origTitle} ${origDesc}`);
  const pinnedComment = isNative
    ? `🙏 "${mainTopic}" कैसा लगा? कमेंट में जरूर बताएं और अगला कौन-सा वीडियो चाहिए लिखें! रोज़ाना नए वीडियो के लिए सब्सक्राइब करें। ✨`
    : `🙏 How did "${mainTopic}" make you feel? Comment below where you're listening from or what topic you'd like next! Subscribe for daily uploads & live streams. ✨`;

  return {
    issues,
    optimizedTitle,
    altTitles,
    optimizedDescription: descBody,
    recommendedTags: finalTags,
    keptTags,
    droppedWeakTags,
    addedTags,
    tagsCharLength: totalChars,
    pinnedComment,
    chapters,
  };
}

export interface DiscoveredCompetitor {
  channelId: string;
  title: string;
  handle: string | null;
  thumbnailUrl: string | null;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  matchedKeywords: string[];
}

export async function discoverChannelCompetitors(
  apiKey: string,
  ownChannelId: string,
  nicheKeywords: string[]
): Promise<DiscoveredCompetitor[]> {
  const queries = nicheKeywords.slice(0, 3).filter((k) => k.trim().length >= 3);
  if (queries.length === 0) {
    throw new Error("Load your channel stats first so we can detect your niche keywords.");
  }

  const hits = new Map<string, Set<string>>();
  for (const q of queries) {
    const sData = await ytGet<{ items?: Array<{ snippet?: { channelId?: string } }> }>(
      apiKey,
      "search",
      {
        part: "snippet",
        type: "video",
        q,
        maxResults: "15",
      }
    );
    for (const item of sData.items || []) {
      const cid = item.snippet?.channelId;
      if (!cid || cid === ownChannelId) continue;
      if (!hits.has(cid)) hits.set(cid, new Set());
      hits.get(cid)!.add(q);
    }
  }

  const topIds = Array.from(hits.entries())
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 8)
    .map(([id]) => id);

  if (topIds.length === 0) return [];

  const cData = await ytGet<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
      };
      statistics?: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
    }>;
  }>(apiKey, "channels", {
    part: "snippet,statistics",
    id: topIds.join(","),
  });

  return (cData.items || [])
    .map((c) => ({
      channelId: c.id,
      title: c.snippet?.title || "Competitor Channel",
      handle: c.snippet?.customUrl || null,
      thumbnailUrl: c.snippet?.thumbnails?.medium?.url || c.snippet?.thumbnails?.default?.url || null,
      subscriberCount: Number(c.statistics?.subscriberCount || 0),
      viewCount: Number(c.statistics?.viewCount || 0),
      videoCount: Number(c.statistics?.videoCount || 0),
      matchedKeywords: Array.from(hits.get(c.id) || []),
    }))
    .sort((a, b) => {
      if (b.matchedKeywords.length !== a.matchedKeywords.length) {
        return b.matchedKeywords.length - a.matchedKeywords.length;
      }
      return b.viewCount - a.viewCount;
    })
    .slice(0, 6);
}

export async function fetchChannelRelatedTrending(
  apiKey: string,
  nicheKeywords: string[],
  regionCode = "IN"
): Promise<{ queryUsed: string; videos: YoutubeVideoMetric[] }> {
  const clean = nicheKeywords.slice(0, 3).map((k) => k.trim()).filter((k) => k.length >= 2);
  if (clean.length === 0) {
    throw new Error("Load your channel stats first or enter a niche keyword.");
  }
  const queryUsed = clean[0];
  const publishedAfter = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const sData = await ytGet<{ items?: Array<{ id?: { videoId?: string } }> }>(
    apiKey,
    "search",
    {
      part: "id",
      type: "video",
      q: queryUsed,
      order: "viewCount",
      publishedAfter,
      regionCode,
      maxResults: "15",
    }
  );
  const ids = (sData.items || [])
    .map((x) => x.id?.videoId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) {
    return { queryUsed, videos: [] };
  }
  const vRes = await ytGet<{ items?: RawYtVideoItem[] }>(apiKey, "videos", {
    part: "snippet,contentDetails,statistics",
    id: ids.join(","),
  });
  const videos = (vRes.items || [])
    .map(mapVideoItem)
    .sort((a, b) => b.viewsPerDay - a.viewsPerDay);

  return { queryUsed, videos };
}
