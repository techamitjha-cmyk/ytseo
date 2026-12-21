import { spawn } from "node:child_process";
import { resolveYtDlpCommand } from "./runner";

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

export interface ScannedVideoResult {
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
  oldTagScores: TagScoreItem[];
  oldAvgScore: number;
  issues: VideoIssueItem[];
  seoScore: number;
}

export interface ScannedChannelResult {
  channelUrl: string;
  channelName: string;
  channelHandle: string | null;
  channelAvatar: string | null;
  videos: ScannedVideoResult[];
}

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of",
  "with", "by", "from", "is", "are", "was", "were", "be", "been", "being",
  "this", "that", "these", "those", "it", "its", "as", "so", "up", "if", "no",
  "how", "what", "why", "when", "where", "who", "your", "you", "my", "our",
  "we", "me", "i", "us", "he", "she", "they", "them", "their", "there",
  "do", "does", "did", "will", "can", "could", "would", "should", "have",
  "has", "had", "all", "new", "full", "video", "youtube", "official", "hd",
  "4k", "2024", "2025", "2026", "experience", "immerse", "yourself", "watch",
  "listen", "subscribe", "share", "like", "comment", "channel", "welcome",
  "follow", "click", "below", "here", "more", "most", "very", "into", "about",
  "just", "also", "only", "some", "such", "than", "then", "vibrations",
  "atmosphere", "featuring", "presents", "dedicated", "offering", "beautiful",
  "original", "complete", "insights", "updates",
  // Common Hindi/Sanskrit stopwords/postpositions
  "की", "के", "का", "को", "में", "से", "है", "हैं", "और", "इस", "एक", "पर",
  "भी", "लिए", "करें", "तक", "साथ", "द्वारा",
]);

// Words that are valid inside a phrase (e.g., "powerful shiva mantra", "108 times")
// but are too generic to establish topic relevance on their own.
const GENERIC_MODIFIER_WORDS = new Set([
  "powerful", "divine", "sacred", "spiritual", "peaceful", "soulful",
  "blessed", "holy", "pure", "true", "real", "best", "top", "ultimate",
  "amazing", "special", "latest", "super", "mega", "great", "good", "fast",
  "slow", "times", "time", "minutes", "minute", "hours", "hour", "daily",
  "morning", "evening", "night", "day", "days", "live", "audio", "song",
  "songs", "music", "chant", "chanting", "version", "part", "episode", "ep",
  "vol", "bar", "बार", "दिव्य", "सम्पूर्ण", "पावन", "पवित्र",
]);

function isNumericToken(word: string): boolean {
  return /^\d+$/.test(word);
}

function isSubstantiveTopicWord(word: string): boolean {
  return word.length >= 2 && !STOP_WORDS.has(word) && !GENERIC_MODIFIER_WORDS.has(word) && !isNumericToken(word);
}

function wordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4) {
    const diff = Math.abs(a.length - b.length);
    if (diff <= 2 && (a.startsWith(b) || b.startsWith(a))) {
      return true;
    }
  }
  return false;
}

function hasMatchingWord(word: string, pool: Set<string>): boolean {
  if (pool.has(word)) return true;
  for (const candidate of pool) {
    if (wordsMatch(word, candidate)) return true;
  }
  return false;
}

function runYtDlpJson<T>(args: string[], timeoutMs = 45000): Promise<T> {
  return new Promise((resolve, reject) => {
    const cmd = resolveYtDlpCommand(args);
    const child = spawn(cmd.bin, cmd.args, { stdio: ["ignore", "pipe", "pipe"] });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("yt-dlp scan timed out"));
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as T);
      } catch {
        reject(new Error("Failed to parse yt-dlp metadata output"));
      }
    });
  });
}

export function normalizeChannelVideosUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Channel URL or @handle is required");
  }
  if (trimmed.startsWith("@")) {
    return `https://www.youtube.com/${trimmed}/videos`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("Please enter a valid YouTube channel URL or @handle");
  }

  const host = parsed.hostname.toLowerCase();
  if (!host.includes("youtube.com") && !host.includes("youtu.be")) {
    throw new Error("URL must be a YouTube channel link");
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (
    cleanPath.endsWith("/videos") ||
    cleanPath.endsWith("/shorts") ||
    cleanPath.endsWith("/streams")
  ) {
    return `${parsed.origin}${cleanPath}`;
  }
  return `${parsed.origin}${cleanPath}/videos`;
}

function cleanSearchText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    // Preserve Unicode letters, combining marks (e.g. Devanagari matras), and numbers
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractKeywords(text: string): string[] {
  return cleanSearchText(text)
    .split(/\s+/)
    .filter((w) => {
      if (STOP_WORDS.has(w)) return false;
      if (isNumericToken(w)) return w.length >= 2;
      // Keep 2+ char tokens for non-ASCII scripts or valid short terms like "om", "ai"
      return w.length >= 2;
    });
}

export function buildSeedQueries(
  title: string,
  description: string,
  oldTags: string[] = []
): string[] {
  const segments = title
    .split(/[|•·—–\/]+|\s+-\s+/)
    .map((seg) => cleanSearchText(seg))
    .filter((seg) => seg.length >= 3);

  const seeds = new Set<string>();
  const allTitleSubstantive = new Set<string>();

  for (const seg of segments) {
    const segWords = extractKeywords(seg);
    const segSubstantive = segWords.filter(isSubstantiveTopicWord);
    for (const w of segSubstantive) {
      allTitleSubstantive.add(w);
    }

    // Skip segments that contain only numbers or generic modifiers (e.g., "Listen 108 Times")
    if (segSubstantive.length === 0) continue;

    if (segWords.length >= 2) {
      seeds.add(segWords.slice(0, 3).join(" "));
    }
    if (segSubstantive.length >= 2) {
      seeds.add(segSubstantive.slice(0, 3).join(" "));
    }
    if (segWords.length >= 4) {
      seeds.add(segWords.slice(0, 4).join(" "));
    } else if (segWords.length === 1 && segSubstantive.length === 1) {
      seeds.add(segWords[0]);
    }
  }

  // Also include concise, title-relevant old tags as seed queries to expand variations
  for (const rawTag of oldTags) {
    const cleanTag = cleanSearchText(rawTag);
    const tagWords = extractKeywords(cleanTag);
    const tagSubstantive = tagWords.filter(isSubstantiveTopicWord);
    if (tagWords.length < 2 || tagWords.length > 4 || tagSubstantive.length === 0) continue;
    const matchesTitle =
      allTitleSubstantive.size === 0 ||
      tagSubstantive.some((w) => hasMatchingWord(w, allTitleSubstantive));
    if (matchesTitle) {
      seeds.add(cleanTag);
    }
    if (seeds.size >= 7) break;
  }

  // Only fall back to description substantive keywords when title/tags gave very few seeds
  if (seeds.size < 2) {
    const descSubstantive = extractKeywords(description.slice(0, 400)).filter(
      isSubstantiveTopicWord
    );
    if (descSubstantive.length >= 2) {
      seeds.add(descSubstantive.slice(0, 2).join(" "));
    }
    if (descSubstantive.length >= 3) {
      seeds.add(descSubstantive.slice(0, 3).join(" "));
    }
  }

  return Array.from(seeds)
    .filter((s) => s.length >= 3 && !isNumericToken(s))
    .slice(0, 7);
}

async function fetchYoutubeAutocomplete(query: string): Promise<string[]> {
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return [];
    const text = await res.text();
    // Response is JSONP: window.google.ac.h(["query",[["suggestion",0,...],...]])
    const jsonStart = text.indexOf("[");
    const jsonEnd = text.lastIndexOf("]");
    if (jsonStart === -1 || jsonEnd === -1) return [];
    const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1)) as [
      string,
      Array<[string, ...unknown[]]>,
    ];
    if (!Array.isArray(parsed[1])) return [];
    return parsed[1]
      .map((item) => (Array.isArray(item) ? String(item[0] ?? "").trim() : ""))
      .filter((s) => s.length >= 3 && s.length <= 60);
  } catch {
    return [];
  }
}

async function checkYoutubeSearchRank(
  tag: string,
  targetVideoId: string
): Promise<number | null> {
  try {
    const data = await runYtDlpJson<{ entries?: Array<{ id?: string }> }>(
      [
        "--flat-playlist",
        "--dump-single-json",
        "--no-warnings",
        `ytsearch15:${tag}`,
      ],
      15000
    );
    const entries = data.entries ?? [];
    const idx = entries.findIndex((e) => e.id === targetVideoId);
    return idx >= 0 ? idx + 1 : null;
  } catch {
    return null;
  }
}

interface RelevanceContext {
  titleWords: Set<string>;
  descWords: Set<string>;
  titleSubstantive: Set<string>;
  topicSubstantive: Set<string>;
  collapsedTitle: string;
}

export function buildRelevanceContext(
  title: string,
  description: string,
  oldTags: string[] = []
): RelevanceContext {
  const titleKw = extractKeywords(title);
  const descKw = extractKeywords(description.slice(0, 600));
  const titleWords = new Set(titleKw);
  const descWords = new Set(descKw);

  let titleSubstantive = new Set(titleKw.filter(isSubstantiveTopicWord));
  if (titleSubstantive.size === 0) {
    titleSubstantive = new Set(titleKw.filter((w) => !isNumericToken(w)));
  }

  const topicSubstantive = new Set<string>(titleSubstantive);
  for (const w of descKw) {
    if (isSubstantiveTopicWord(w)) {
      topicSubstantive.add(w);
    }
  }
  // Include substantive words from oldTags that align with title or description
  for (const tag of oldTags) {
    const kws = extractKeywords(tag).filter(isSubstantiveTopicWord);
    const aligns = kws.some(
      (w) => hasMatchingWord(w, titleSubstantive) || hasMatchingWord(w, descWords)
    );
    if (aligns) {
      for (const w of kws) topicSubstantive.add(w);
    }
  }

  const collapsedTitle = cleanSearchText(title).replace(/\s+/g, "");
  return { titleWords, descWords, titleSubstantive, topicSubstantive, collapsedTitle };
}

export function isTagRelevantToVideo(tag: string, ctx: RelevanceContext): boolean {
  const clean = cleanSearchText(tag);
  if (!clean || isNumericToken(clean)) return false;

  const tagWords = extractKeywords(clean);
  if (tagWords.length === 0) return false;

  const tagSubstantive = tagWords.filter(isSubstantiveTopicWord);
  if (tagSubstantive.length === 0) return false;

  let titleSubMatches = 0;
  let topicSubMatches = 0;
  for (const w of tagSubstantive) {
    const inTitle =
      hasMatchingWord(w, ctx.titleSubstantive) ||
      (w.length >= 6 && ctx.collapsedTitle.includes(w));
    if (inTitle) titleSubMatches++;
    if (inTitle || hasMatchingWord(w, ctx.topicSubstantive)) {
      topicSubMatches++;
    }
  }

  if (topicSubMatches === 0) return false;

  if (ctx.titleSubstantive.size > 0 && titleSubMatches === 0 && topicSubMatches < 2) {
    return false;
  }

  if (tagSubstantive.length >= 3 && topicSubMatches / tagSubstantive.length < 0.34) {
    return false;
  }

  return true;
}

export function scoreTag(
  tag: string,
  ctx: RelevanceContext,
  autocompleteRankMap: Map<string, number>,
  searchRank: number | null = null
): TagScoreItem {
  const lower = tag.trim().toLowerCase();
  const clean = cleanSearchText(lower);
  const tagWords = extractKeywords(clean);
  const wordCount = clean.split(/\s+/).filter(Boolean).length;

  let score = 22;

  // 1. Real YouTube Autocomplete search demand
  const autoPos = autocompleteRankMap.get(clean) ?? autocompleteRankMap.get(lower) ?? null;
  if (autoPos !== null) {
    score += Math.max(18, 42 - (autoPos - 1) * 3);
  } else if (wordCount >= 2 || clean.length >= 5) {
    // Partial phrase match against autocomplete suggestions
    let partialBoost = 0;
    for (const phrase of autocompleteRankMap.keys()) {
      if (
        (phrase.includes(clean) || clean.includes(phrase)) &&
        Math.min(phrase.length, clean.length) >= 5
      ) {
        partialBoost = 16;
        break;
      }
    }
    score += partialBoost;
  }

  // 2. Title + Description relevance (with transliteration/stem matching)
  let overlapTitle = 0;
  let overlapDesc = 0;
  for (const w of tagWords) {
    const inTitle =
      hasMatchingWord(w, ctx.titleWords) ||
      (w.length >= 6 && ctx.collapsedTitle.includes(w));
    if (inTitle) overlapTitle++;
    if (hasMatchingWord(w, ctx.descWords)) overlapDesc++;
  }
  if (tagWords.length > 0) {
    score += Math.round((overlapTitle / tagWords.length) * 22);
    score += Math.round((overlapDesc / tagWords.length) * 10);
  }

  // 3. Long-tail length bonus (2-4 words outperform 1-word generic tags)
  if (wordCount >= 2 && wordCount <= 4) {
    score += 12;
  } else if (wordCount === 1) {
    score -= 10;
  } else if (wordCount > 6) {
    score -= 6;
  }

  // 4. Live search position boost if checked
  if (searchRank !== null) {
    score += Math.max(5, 21 - searchRank);
  }

  const clamped = Math.max(10, Math.min(99, score));
  const demand: "High" | "Medium" | "Low" =
    clamped >= 70 ? "High" : clamped >= 45 ? "Medium" : "Low";

  return {
    tag: tag.trim(),
    score: clamped,
    demand,
    autocompletePos: autoPos,
    searchRank,
  };
}

export function auditVideo(input: {
  title: string;
  description: string;
  tags: string[];
  hasCaptions: boolean;
  oldAvgScore: number;
}): { issues: VideoIssueItem[]; seoScore: number } {
  const issues: VideoIssueItem[] = [];
  let penalty = 0;

  const titleLen = input.title.trim().length;
  if (titleLen < 30) {
    issues.push({
      severity: "high",
      area: "title",
      message: `Title is short (${titleLen} chars). Aim for 45–65 characters with a clear keyword hook.`,
      fixHint: "Expand title with primary searchable keywords.",
    });
    penalty += 15;
  } else if (titleLen > 75) {
    issues.push({
      severity: "medium",
      area: "title",
      message: `Title is ${titleLen} chars and may get cut off in YouTube search results.`,
      fixHint: "Trim title under 70 characters while keeping key terms first.",
    });
    penalty += 8;
  }

  const desc = input.description.trim();
  const hasHashtag = /#[\p{L}\p{M}\p{N}_]{2,}/u.test(desc);
  if (desc.length === 0) {
    issues.push({
      severity: "high",
      area: "description",
      message: "Description is completely empty.",
      fixHint: "Write a keyword-rich summary (up to 5,000 chars) with 3–8 relevant #hashtags.",
    });
    penalty += 22;
  } else if (desc.length > MAX_YOUTUBE_DESCRIPTION_CHARS) {
    issues.push({
      severity: "high",
      area: "description",
      message: `Description exceeds YouTube's 5,000-character limit (${desc.length}/5000 chars).`,
      fixHint: "Trim extra text so YouTube does not reject or cut off your description and hashtags.",
    });
    penalty += 18;
  } else if (desc.length < 150) {
    issues.push({
      severity: "high",
      area: "description",
      message: `Description is very short (${desc.length} chars).`,
      fixHint: "Add a keyword-rich summary, links, and 3–8 #hashtags (max 5,000 chars).",
    });
    penalty += 14;
  } else if (!hasHashtag) {
    issues.push({
      severity: "low",
      area: "description",
      message: "No #hashtags found in the description.",
      fixHint: "Add 3–8 relevant #hashtags at the end of your description.",
    });
    penalty += 5;
  }

  const tagChars = input.tags.join(", ").length;
  if (input.tags.length === 0) {
    issues.push({
      severity: "high",
      area: "tags",
      message: "No video tags set (0/500 characters used).",
      fixHint: "Click Generate High-Ranking Tags below and paste them into YouTube Studio.",
    });
    penalty += 25;
  } else if (input.tags.length < 6 || tagChars < 120) {
    issues.push({
      severity: "medium",
      area: "tags",
      message: `Only ${input.tags.length} tag(s) (${tagChars}/500 chars). You are leaving search traffic unused.`,
      fixHint: "Generate long-tail tags to fill closer to 400–500 characters.",
    });
    penalty += 14;
  } else if (input.oldAvgScore < 55) {
    issues.push({
      severity: "medium",
      area: "tags",
      message: `Existing tags have low search demand score (${input.oldAvgScore}/100).`,
      fixHint: "Replace weak 1-word tags with higher-ranking YouTube search phrases.",
    });
    penalty += 10;
  }

  if (!input.hasCaptions) {
    issues.push({
      severity: "low",
      area: "captions",
      message: "No captions/subtitles detected.",
      fixHint: "Enable subtitles in YouTube Studio to improve retention and indexing.",
    });
    penalty += 5;
  }

  return {
    issues,
    seoScore: Math.max(15, Math.min(100, 100 - penalty)),
  };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  workerFn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function next() {
    while (index < items.length) {
      const current = index++;
      results[current] = await workerFn(items[current]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => next())
  );
  return results;
}

export function extractYoutubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim().startsWith("http") ? rawUrl.trim() : `https://${rawUrl.trim()}`);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes("youtube.com") && !host.includes("youtu.be")) {
      return null;
    }
    if (host.includes("youtu.be")) {
      const id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const vParam = parsed.searchParams.get("v");
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
      return vParam;
    }
    const segs = parsed.pathname.split("/").filter(Boolean);
    if (
      segs.length >= 2 &&
      ["shorts", "live", "embed", "v"].includes(segs[0]) &&
      /^[a-zA-Z0-9_-]{11}$/.test(segs[1])
    ) {
      return segs[1];
    }
    return null;
  } catch {
    return null;
  }
}

const NON_PUBLIC_AVAILABILITY = new Set([
  "private",
  "unlisted",
  "needs_auth",
  "subscriber_only",
  "premium_only",
]);

const UNAVAILABLE_PLACEHOLDER_TITLES = new Set([
  "[private video]",
  "[deleted video]",
  "[unavailable video]",
]);

export function isPublicYoutubeVideoMetadata(meta: {
  availability?: string | null;
  title?: string | null;
  live_status?: string | null;
}): { allowed: boolean; reason?: string } {
  const availability = (meta.availability ?? "").trim().toLowerCase();
  if (availability && NON_PUBLIC_AVAILABILITY.has(availability)) {
    return {
      allowed: false,
      reason: `Video is ${availability} (only public videos are scanned)`,
    };
  }
  const cleanTitle = (meta.title ?? "").trim().toLowerCase();
  if (UNAVAILABLE_PLACEHOLDER_TITLES.has(cleanTitle)) {
    return {
      allowed: false,
      reason: "Video is private or deleted (only public videos are scanned)",
    };
  }
  if ((meta.live_status ?? "").trim().toLowerCase() === "is_upcoming") {
    return {
      allowed: false,
      reason: "Scheduled upcoming video is not published yet",
    };
  }
  return { allowed: true };
}

class NonPublicVideoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonPublicVideoError";
  }
}

async function fetchAndAuditVideo(
  videoId: string,
  fallback?: { title?: string; thumbnail?: string; duration?: number; viewCount?: number }
): Promise<{
  video: ScannedVideoResult;
  channelName?: string;
  channelHandle?: string | null;
}> {
  const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const ytdlpArgs = [
    "--dump-single-json",
    "--skip-download",
    "--no-warnings",
    "--ignore-no-formats-error",
    "--extractor-args",
    "youtube:skip=hls,dash,translated_subs;player_skip=js",
    videoUrl,
  ];

  type VideoMeta = {
    id?: string;
    title?: string;
    description?: string;
    thumbnail?: string;
    duration?: number;
    upload_date?: string;
    view_count?: number;
    like_count?: number;
    comment_count?: number;
    tags?: string[];
    channel?: string;
    uploader?: string;
    uploader_id?: string;
    availability?: string | null;
    live_status?: string | null;
    subtitles?: Record<string, unknown>;
    automatic_captions?: Record<string, unknown>;
  };

  let meta: VideoMeta;
  try {
    meta = await runYtDlpJson<VideoMeta>(ytdlpArgs, 45000);
  } catch (firstErr) {
    // Retry once on transient network/timeout errors before falling back
    await new Promise((resolve) => setTimeout(resolve, 400));
    meta = await runYtDlpJson<VideoMeta>(ytdlpArgs, 45000).catch(() => {
      throw firstErr;
    });
  }

  const visibility = isPublicYoutubeVideoMetadata({
    availability: meta.availability,
    title: meta.title || fallback?.title,
    live_status: meta.live_status,
  });
  if (!visibility.allowed) {
    throw new NonPublicVideoError(
      visibility.reason || "Only public YouTube videos can be scanned"
    );
  }

  const title = meta.title || fallback?.title || `Video ${videoId}`;
  const description = meta.description || "";
  const oldTags = Array.isArray(meta.tags)
    ? meta.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  const hasCaptions =
    Boolean(meta.subtitles && Object.keys(meta.subtitles).length > 0) ||
    Boolean(
      meta.automatic_captions && Object.keys(meta.automatic_captions).length > 0
    );

  const seeds = buildSeedQueries(title, description, oldTags);
  const autoLists = await Promise.all(seeds.slice(0, 3).map(fetchYoutubeAutocomplete));
  const autoMap = new Map<string, number>();
  for (const list of autoLists) {
    list.forEach((phrase, idx) => {
      const key = cleanSearchText(phrase);
      if (key && !autoMap.has(key)) autoMap.set(key, idx + 1);
    });
  }

  const relevanceCtx = buildRelevanceContext(title, description, oldTags);
  const oldTagScores = oldTags.map((t) =>
    scoreTag(t, relevanceCtx, autoMap)
  );
  const oldAvgScore =
    oldTagScores.length > 0
      ? Math.round(
          oldTagScores.reduce((sum, item) => sum + item.score, 0) /
            oldTagScores.length
        )
      : 0;

  const audit = auditVideo({
    title,
    description,
    tags: oldTags,
    hasCaptions,
    oldAvgScore,
  });

  return {
    channelName: meta.channel || meta.uploader,
    channelHandle: meta.uploader_id ?? null,
    video: {
      youtubeVideoId: videoId,
      videoUrl,
      title,
      description,
      thumbnailUrl:
        meta.thumbnail ||
        fallback?.thumbnail ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      durationSeconds: Number(meta.duration || fallback?.duration || 0),
      publishedAt: meta.upload_date ?? null,
      views: Number(meta.view_count || fallback?.viewCount || 0),
      likes: Number(meta.like_count || 0),
      comments: Number(meta.comment_count || 0),
      oldTags,
      oldTagScores,
      oldAvgScore,
      issues: audit.issues,
      seoScore: audit.seoScore,
    },
  };
}

export async function scanYoutubeChannel(
  rawUrl: string,
  limit = 12,
  mode: "auto" | "channel" | "video" = "auto"
): Promise<ScannedChannelResult> {
  const detectedVideoId = extractYoutubeVideoId(rawUrl);

  if (mode === "video" || (mode === "auto" && detectedVideoId)) {
    if (!detectedVideoId) {
      throw new Error("Please enter a valid YouTube video URL (watch?v=..., youtu.be/..., or /shorts/...)");
    }
    const single = await fetchAndAuditVideo(detectedVideoId);
    return {
      channelUrl: single.video.videoUrl,
      channelName: single.channelName
        ? `${single.channelName} (Single Video)`
        : single.video.title,
      channelHandle: single.channelHandle ?? null,
      channelAvatar: single.video.thumbnailUrl,
      videos: [single.video],
    };
  }

  const channelUrl = normalizeChannelVideosUrl(rawUrl);
  const scanAll = limit <= 0;
  const safeLimit = scanAll ? 0 : Math.max(1, Math.min(200, limit));

  const flatArgs = [
    "--flat-playlist",
    ...(scanAll ? [] : ["--playlist-end", String(safeLimit)]),
    "--dump-single-json",
    "--no-warnings",
    channelUrl,
  ];

  const playlist = await runYtDlpJson<{
    channel?: string;
    uploader?: string;
    uploader_id?: string;
    availability?: string | null;
    thumbnails?: Array<{ url?: string }>;
    entries?: Array<{
      id?: string;
      url?: string;
      title?: string;
      duration?: number;
      view_count?: number;
      thumbnail?: string;
      availability?: string | null;
      live_status?: string | null;
    }>;
  }>(flatArgs, 90000);

  const playlistAvailability = (playlist.availability ?? "").trim().toLowerCase();
  if (playlistAvailability && NON_PUBLIC_AVAILABILITY.has(playlistAvailability)) {
    throw new Error(
      `This channel/playlist is ${playlistAvailability}. Only public videos can be scanned.`
    );
  }

  const allEntries = (playlist.entries ?? []).filter(
    (e) => Boolean(e.id) && isPublicYoutubeVideoMetadata(e).allowed
  );
  const entries = scanAll ? allEntries.slice(0, 150) : allEntries;
  if (entries.length === 0) {
    throw new Error(
      "No public videos found on this YouTube channel URL (unlisted and private videos are excluded)."
    );
  }

  const maybeVideos = await mapWithConcurrency(entries, 3, async (entry) => {
    const videoId = String(entry.id);
    try {
      const result = await fetchAndAuditVideo(videoId, {
        title: entry.title,
        thumbnail: entry.thumbnail,
        duration: entry.duration,
        viewCount: entry.view_count,
      });
      return result.video;
    } catch (err) {
      if (err instanceof NonPublicVideoError) {
        return null;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const lowerMsg = msg.toLowerCase();
      if (
        lowerMsg.includes("private video") ||
        lowerMsg.includes("video unavailable") ||
        lowerMsg.includes("members-only") ||
        lowerMsg.includes("join this channel") ||
        lowerMsg.includes("sign in")
      ) {
        return null;
      }
      console.warn(`[analytics] Video scan fallback for ${videoId}: ${msg}`);
      const title = entry.title || `Video ${videoId}`;
      const audit = auditVideo({
        title,
        description: "",
        tags: [],
        hasCaptions: false,
        oldAvgScore: 0,
      });
      return {
        youtubeVideoId: videoId,
        videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
        title,
        description: "",
        thumbnailUrl:
          entry.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        durationSeconds: Number(entry.duration || 0),
        publishedAt: null,
        views: Number(entry.view_count || 0),
        likes: 0,
        comments: 0,
        oldTags: [],
        oldTagScores: [],
        oldAvgScore: 0,
        issues: audit.issues,
        seoScore: audit.seoScore,
      } satisfies ScannedVideoResult;
    }
  });

  const videos = maybeVideos.filter((v): v is ScannedVideoResult => v !== null);
  if (videos.length === 0) {
    throw new Error(
      "No public videos could be scanned (unlisted and private videos are excluded)."
    );
  }

  const avatar =
    playlist.thumbnails && playlist.thumbnails.length > 0
      ? playlist.thumbnails[playlist.thumbnails.length - 1]?.url ?? null
      : null;

  return {
    channelUrl,
    channelName: playlist.channel || playlist.uploader || "YouTube Channel",
    channelHandle: playlist.uploader_id ?? null,
    channelAvatar: avatar,
    videos,
  };
}

const MAX_TAG_BUDGET_CHARS = 500;
const MAX_KEPT_RESERVED_CHARS = 220;
const HIGH_SCORE_KEEP_THRESHOLD = 70;
export const MAX_YOUTUBE_TITLE_CHARS = 100;
export const MAX_YOUTUBE_DESCRIPTION_CHARS = 5000;
const MAX_YOUTUBE_HASHTAGS = 12;

const LOWERCASE_TITLE_WORDS = new Set([
  "a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with",
]);

function formatTitlePhrase(phrase: string): string {
  const words = phrase.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  return words
    .map((word, idx) => {
      if (!/^[a-z]/i.test(word)) return word;
      const lower = word.toLowerCase();
      if (idx > 0 && LOWERCASE_TITLE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function trimAtWordBoundary(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace >= Math.floor(maxLen * 0.5)) {
    return slice.slice(0, lastSpace).trim();
  }
  return slice.trim();
}

function joinTitleSegmentsWithinLimit(segments: string[], maxLen: number): string {
  const chosen: string[] = [];
  const seenWords = new Set<string>();

  for (const raw of segments) {
    const seg = raw.trim().replace(/\s+/g, " ");
    if (!seg) continue;
    const norm = cleanSearchText(seg);
    if (!norm) continue;

    // Skip if exact or near-duplicate of an already added segment
    const isDup = chosen.some((existing) => {
      const existingNorm = cleanSearchText(existing);
      return (
        existingNorm === norm ||
        (existingNorm.length >= 6 && existingNorm.includes(norm)) ||
        (norm.length >= 6 && norm.includes(existingNorm))
      );
    });
    if (isDup) continue;

    // Also skip if all substantive words are already covered by earlier segments
    const segSub = extractKeywords(norm).filter(isSubstantiveTopicWord);
    if (
      chosen.length > 0 &&
      segSub.length > 0 &&
      segSub.every((w) => seenWords.has(w))
    ) {
      continue;
    }

    const candidate = [...chosen, seg].join(" | ");
    if (candidate.length > maxLen) {
      if (chosen.length === 0) {
        return trimAtWordBoundary(seg, maxLen);
      }
      continue;
    }

    chosen.push(seg);
    for (const w of segSub) seenWords.add(w);
  }

  return chosen.join(" | ");
}

export function buildSuggestedTitles(
  origTitle: string,
  chosenTags: TagScoreItem[]
): string[] {
  const cleanOrig = origTitle.trim().replace(/\s+/g, " ");
  const origSegments = cleanOrig
    .split(/[|•·—–]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const sortedTags = [...chosenTags]
    .sort((a, b) => {
      const aRank = a.searchRank ?? 999;
      const bRank = b.searchRank ?? 999;
      if (b.score !== a.score) return b.score - a.score;
      return aRank - bRank;
    })
    .map((item) => formatTitlePhrase(item.tag));

  // Deduplicate tags by substantive words so each selected keyword brings fresh search phrasing
  const distinctTags: string[] = [];
  for (const t of sortedTags) {
    const tNorm = cleanSearchText(t);
    if (!tNorm) continue;
    const isNearDup = distinctTags.some((d) => cleanSearchText(d) === tNorm);
    if (!isNearDup) distinctTags.push(t);
  }

  const nonAsciiSegments = origSegments.filter((s) => /[^\x00-\x7F]/.test(s));
  const asciiSegments = origSegments.filter((s) => !/[^\x00-\x7F]/.test(s));
  const asciiTags = distinctTags.filter((t) => !/[^\x00-\x7F]/.test(t));
  const nonAsciiTags = distinctTags.filter((t) => /[^\x00-\x7F]/.test(t));

  const topAscii1 = asciiTags[0] || asciiSegments[0] || distinctTags[0] || origSegments[0] || cleanOrig;
  const topAscii2 =
    asciiTags.find((t) => cleanSearchText(t) !== cleanSearchText(topAscii1)) ||
    asciiSegments[1] ||
    "";
  const topAscii3 =
    asciiTags.find(
      (t) =>
        cleanSearchText(t) !== cleanSearchText(topAscii1) &&
        cleanSearchText(t) !== cleanSearchText(topAscii2)
    ) || "";
  const topNative1 = nonAsciiSegments[0] || nonAsciiTags[0] || origSegments[0] || "";

  const candidates: string[] = [];
  const pushUniqueTitle = (raw: string, maxLen = MAX_YOUTUBE_TITLE_CHARS) => {
    const trimmed = trimAtWordBoundary(raw.replace(/\|+\s*$/, "").trim(), maxLen);
    if (!trimmed || trimmed.length < 4) return;
    const norm = cleanSearchText(trimmed);
    if (!norm) return;
    if (!candidates.some((t) => cleanSearchText(t) === norm)) {
      candidates.push(trimmed);
    }
  };

  // Option 1: Top high-search ASCII/primary keyword front-loaded + native/secondary hooks (<= 95 chars)
  pushUniqueTitle(
    joinTitleSegmentsWithinLimit(
      [topAscii1, topNative1, topAscii2, topAscii3, ...origSegments],
      95
    ),
    95
  );

  // Option 2: Native/original hook first + distinct long-tail search variations (<= 95 chars)
  pushUniqueTitle(
    joinTitleSegmentsWithinLimit(
      [topNative1 || origSegments[0] || topAscii1, topAscii2 || topAscii1, topAscii3, ...distinctTags.slice(2, 8)],
      95
    ),
    95
  );

  // Option 3: Short & punchy no-truncation YouTube search title (<= 70 chars)
  pushUniqueTitle(
    joinTitleSegmentsWithinLimit(
      [topAscii1, topAscii2 || topNative1, topAscii3],
      70
    ),
    70
  );

  // Fallback options if any collapsed into duplicates so we always return at least 3 distinct strong titles
  if (candidates.length < 3) {
    for (let i = 0; i < distinctTags.length && candidates.length < 3; i++) {
      pushUniqueTitle(
        joinTitleSegmentsWithinLimit(
          [distinctTags[i], topNative1 || origSegments[0] || "", ...distinctTags.slice(0, 6)],
          95
        ),
        95
      );
    }
  }
  if (candidates.length < 3 && origSegments.length > 0) {
    pushUniqueTitle(
      joinTitleSegmentsWithinLimit([topAscii1, ...origSegments.slice().reverse()], 95),
      95
    );
  }
  if (candidates.length < 3) {
    pushUniqueTitle(`${trimAtWordBoundary(topAscii1, 82)} | Full Video`, 95);
  }
  if (candidates.length < 3) {
    pushUniqueTitle(`${trimAtWordBoundary(origSegments[0] || cleanOrig, 78)} | HD Audio`, 95);
  }

  return candidates.slice(0, 3);
}

export function buildOptimizedDescription(input: {
  title: string;
  description: string;
  suggestedTitle: string;
  chosenTags: TagScoreItem[];
}): string {
  const rawDesc = input.description.replace(/\r\n/g, "\n").trim();

  // Collect existing hashtags before stripping trailing hashtag-only lines
  const existingHashtags = rawDesc.match(/#[\p{L}\p{M}\p{N}_]{2,}/gu) ?? [];
  const descLines = rawDesc.split("\n");
  while (
    descLines.length > 0 &&
    /^(?:\s*#[\p{L}\p{M}\p{N}_]+\s*)+$/u.test(descLines[descLines.length - 1])
  ) {
    descLines.pop();
  }
  const cleanedBody = descLines.join("\n").trim();

  const sortedTags = [...input.chosenTags].sort((a, b) => b.score - a.score);
  const topKeywords = sortedTags.slice(0, 5).map((c) => c.tag);

  // Build deduplicated hashtag list (5-12 relevant CamelCase hashtags, <= 15 per YouTube guidelines)
  const hashtagMap = new Map<string, string>();
  for (const item of sortedTags) {
    const slug = formatTitlePhrase(item.tag).replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
    if (slug.length >= 2) {
      const tag = `#${slug}`;
      const key = tag.toLowerCase();
      if (!hashtagMap.has(key)) hashtagMap.set(key, tag);
    }
    if (hashtagMap.size >= 8) break;
  }
  for (const existing of existingHashtags) {
    const key = existing.toLowerCase();
    if (!hashtagMap.has(key)) hashtagMap.set(key, existing);
    if (hashtagMap.size >= MAX_YOUTUBE_HASHTAGS) break;
  }
  const hashtagLine = Array.from(hashtagMap.values()).join(" ");

  const cleanOrigTitle = input.title.trim().replace(/\s+/g, " ");
  const headerLine = input.suggestedTitle || cleanOrigTitle;
  const introKeywordLine =
    topKeywords.length > 0
      ? `Watch & explore: ${topKeywords.slice(0, 3).map(formatTitlePhrase).join(" • ")}.`
      : "";

  const first220Lower = cleanedBody.slice(0, 220).toLowerCase();
  const needsHeader =
    !cleanedBody || !first220Lower.includes(cleanSearchText(headerLine).slice(0, 18));

  const introParts: string[] = [];
  if (needsHeader && headerLine) {
    introParts.push(headerLine);
  }
  if (introKeywordLine && !first220Lower.includes(topKeywords[0]?.toLowerCase() ?? "")) {
    introParts.push(introKeywordLine);
  }
  const introBlock = introParts.join("\n");

  const bodyBlock =
    cleanedBody.length >= 80
      ? cleanedBody
      : `${cleanOrigTitle} — Enjoy this complete presentation.${
          topKeywords.length > 0
            ? ` Featured topics include ${topKeywords.map(formatTitlePhrase).join(", ")}.`
            : ""
        }`;

  const bodyLower = bodyBlock.toLowerCase();
  const uncoveredTopics = topKeywords
    .filter((kw) => !bodyLower.includes(kw.toLowerCase()))
    .slice(0, 5);
  const topicsBlock =
    uncoveredTopics.length > 0
      ? `🔎 Key Topics Covered:\n${uncoveredTopics
          .map((kw) => `• ${formatTitlePhrase(kw)}`)
          .join("\n")}`
      : "";

  const hasSubscribeCta = /subscribe/i.test(bodyBlock);
  const ctaBlock = hasSubscribeCta
    ? ""
    : "🔔 Like, Share & Subscribe for more updates!";

  const assemble = (body: string): string =>
    [introBlock, body, topicsBlock, ctaBlock, hashtagLine]
      .filter((s) => s.trim().length > 0)
      .join("\n\n");

  let result = assemble(bodyBlock);

  // Enforce YouTube's strict 5,000-character limit while preserving intro, CTA, and hashtags
  if (result.length > MAX_YOUTUBE_DESCRIPTION_CHARS) {
    const overhead = assemble("").length + 8;
    const allowedBodyChars = Math.max(200, MAX_YOUTUBE_DESCRIPTION_CHARS - overhead);
    const trimmedBody =
      bodyBlock.length > allowedBodyChars
        ? `${trimAtWordBoundary(bodyBlock, allowedBodyChars - 3)}...`
        : bodyBlock;
    result = assemble(trimmedBody);
  }

  if (result.length > MAX_YOUTUBE_DESCRIPTION_CHARS) {
    result = trimAtWordBoundary(result, MAX_YOUTUBE_DESCRIPTION_CHARS);
  }

  return result;
}

export function joinedTagsCharLength(tags: string[]): number {
  if (tags.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < tags.length; i++) {
    total += tags[i].length;
  }
  return total + (tags.length - 1) * 2;
}

export function selectCombinedTagsWithBudget(
  scoredCandidates: TagScoreItem[],
  oldTagScores: TagScoreItem[],
  maxChars = MAX_TAG_BUDGET_CHARS
): {
  chosen: TagScoreItem[];
  totalChars: number;
} {
  // Keep earlier tags that are high-scoring (>= 70) or already ranking in YouTube Search
  const seenOld = new Set<string>();
  const highOldCandidates = oldTagScores
    .filter((item) => {
      const clean = item.tag.trim();
      const key = clean.toLowerCase();
      if (clean.length < 2 || clean.length > 60 || seenOld.has(key)) return false;
      seenOld.add(key);
      return item.score >= HIGH_SCORE_KEEP_THRESHOLD || item.searchRank !== null;
    })
    .sort((a, b) => {
      const aRanked = a.searchRank !== null ? 1 : 0;
      const bRanked = b.searchRank !== null ? 1 : 0;
      if (aRanked !== bRanked) return bRanked - aRanked;
      if (b.score !== a.score) return b.score - a.score;
      return (a.searchRank ?? 999) - (b.searchRank ?? 999);
    });

  const sortedCandidates = [...scoredCandidates]
    .filter((item) => item.score >= HIGH_SCORE_KEEP_THRESHOLD || item.searchRank !== null)
    .sort((a, b) => b.score - a.score);

  // Reserve part of the 500-char budget for high-scoring earlier tags so new tags do not crowd them out
  const initialKeptCap =
    sortedCandidates.length > 0 ? Math.min(maxChars, MAX_KEPT_RESERVED_CHARS) : maxChars;
  const keptOld: TagScoreItem[] = [];
  const keptKeySet = new Set<string>();

  for (const item of highOldCandidates) {
    const clean = item.tag.trim();
    const key = clean.toLowerCase();
    const nextTags = [...keptOld.map((k) => k.tag), clean];
    if (joinedTagsCharLength(nextTags) > initialKeptCap) continue;
    keptKeySet.add(key);
    keptOld.push({ ...item, tag: clean, source: "kept" });
  }

  // Fill remaining 500-char budget with top new high-ranking candidates (>= 70 or live search ranked)
  const newPicked: TagScoreItem[] = [];
  const newKeySet = new Set<string>();

  for (const item of sortedCandidates) {
    const clean = item.tag.trim();
    const key = clean.toLowerCase();
    if (keptKeySet.has(key) || newKeySet.has(key)) continue;
    const nextTags = [...newPicked.map((n) => n.tag), clean, ...keptOld.map((k) => k.tag)];
    if (joinedTagsCharLength(nextTags) > maxChars) continue;
    newKeySet.add(key);
    newPicked.push({ ...item, tag: clean, source: "new" });
  }

  // Top up any leftover space under 500 chars with remaining high-scoring earlier tags
  for (const item of highOldCandidates) {
    const clean = item.tag.trim();
    const key = clean.toLowerCase();
    if (keptKeySet.has(key) || newKeySet.has(key)) continue;
    const nextTags = [...newPicked.map((n) => n.tag), ...keptOld.map((k) => k.tag), clean];
    if (joinedTagsCharLength(nextTags) > maxChars) continue;
    keptKeySet.add(key);
    keptOld.push({ ...item, tag: clean, source: "kept" });
  }

  const chosen = [...newPicked, ...keptOld];
  return {
    chosen,
    totalChars: joinedTagsCharLength(chosen.map((c) => c.tag)),
  };
}

export async function generateTagsForVideo(input: {
  youtubeVideoId: string;
  title: string;
  description: string;
  oldTags: string[];
  checkLiveRank?: boolean;
}): Promise<{
  oldTagScores: TagScoreItem[];
  oldAvgScore: number;
  generatedTags: string[];
  newTagScores: TagScoreItem[];
  newAvgScore: number;
  totalChars: number;
  suggestedTitle: string;
  suggestedTitles: string[];
  suggestedDescription: string;
}> {
  const seeds = buildSeedQueries(input.title, input.description, input.oldTags);
  const autoResults = await Promise.all(seeds.map(fetchYoutubeAutocomplete));

  const autoMap = new Map<string, number>();
  const candidateSet = new Set<string>();

  for (const list of autoResults) {
    list.forEach((phrase, idx) => {
      const clean = cleanSearchText(phrase);
      if (!clean) return;
      if (!autoMap.has(clean)) {
        autoMap.set(clean, idx + 1);
      }
      candidateSet.add(clean);
    });
  }

  for (const seed of seeds) {
    candidateSet.add(cleanSearchText(seed));
  }

  const relevanceCtx = buildRelevanceContext(
    input.title,
    input.description,
    input.oldTags
  );

  // Score only relevant candidate tags and existing old tags using the exact same autocomplete map
  const scoredCandidates = Array.from(candidateSet)
    .filter(
      (t) =>
        t.length >= 3 &&
        t.length <= 48 &&
        isTagRelevantToVideo(t, relevanceCtx)
    )
    .map((t) => scoreTag(t, relevanceCtx, autoMap))
    .sort((a, b) => b.score - a.score);

  const oldTagScoresBase = input.oldTags.map((t) =>
    scoreTag(t, relevanceCtx, autoMap)
  );

  // Check real YouTube search Top-15 ranking for top 3 old tags & top 3 new candidates BEFORE merging
  if (input.checkLiveRank !== false) {
    const topNew = scoredCandidates.slice(0, 3);
    const topOld = [...oldTagScoresBase]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const rankCache = new Map<string, Promise<number | null>>();
    const getLiveRank = (tag: string) => {
      const key = tag.trim().toLowerCase();
      let pending = rankCache.get(key);
      if (!pending) {
        pending = checkYoutubeSearchRank(tag, input.youtubeVideoId);
        rankCache.set(key, pending);
      }
      return pending;
    };

    const applyRankBoost = async (item: TagScoreItem) => {
      const rank = await getLiveRank(item.tag);
      item.searchRank = rank;
      if (rank !== null) {
        item.score = Math.min(99, item.score + Math.max(4, 16 - rank));
        item.demand = item.score >= 70 ? "High" : item.score >= 45 ? "Medium" : "Low";
      }
    };

    await Promise.all([
      ...topNew.map(applyRankBoost),
      ...topOld.map(applyRankBoost),
    ]);
  }

  // Filter out off-topic kept old tags unless they live-rank in YouTube Search for this video
  const relevantOldForBudget = oldTagScoresBase.filter(
    (item) => item.searchRank !== null || isTagRelevantToVideo(item.tag, relevanceCtx)
  );

  // Merge top high-ranking new tags + high-scoring / live-ranking earlier tags strictly within YouTube's 500-char limit
  const { chosen, totalChars } = selectCombinedTagsWithBudget(
    scoredCandidates,
    relevantOldForBudget,
    MAX_TAG_BUDGET_CHARS
  );

  const oldAvgScore =
    oldTagScoresBase.length > 0
      ? Math.round(
          oldTagScoresBase.reduce((acc, t) => acc + t.score, 0) /
            oldTagScoresBase.length
        )
      : 0;

  const newAvgScore =
    chosen.length > 0
      ? Math.round(chosen.reduce((acc, t) => acc + t.score, 0) / chosen.length)
      : 0;

  const generatedTags = chosen.map((c) => c.tag);
  const suggestedTitles = buildSuggestedTitles(input.title, chosen);
  const suggestedTitle = suggestedTitles[0] || input.title.trim();
  const suggestedDescription = buildOptimizedDescription({
    title: input.title,
    description: input.description,
    suggestedTitle,
    chosenTags: chosen,
  });

  return {
    oldTagScores: oldTagScoresBase,
    oldAvgScore,
    generatedTags,
    newTagScores: chosen,
    newAvgScore,
    totalChars,
    suggestedTitle,
    suggestedTitles,
    suggestedDescription,
  };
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

function parseYtdlpDate(raw?: string | null): string | null {
  if (!raw || !/^\d{8}$/.test(raw)) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
}

function computeViewsPerDay(views: number, publishedAt: string | null): number {
  if (!views || views <= 0) return 0;
  if (!publishedAt) return Math.round(views / 365);
  const ts = Date.parse(publishedAt);
  if (!Number.isFinite(ts)) return Math.round(views / 365);
  const ageDays = Math.max(1, (Date.now() - ts) / (1000 * 60 * 60 * 24));
  return Math.round(views / ageDays);
}

export function computeCompetitorInsights(
  keyword: string,
  videos: CompetitorVideoItem[],
  ownTexts: string[] = []
): CompetitorAnalysisResult {
  const count = videos.length;
  const avgViews =
    count > 0 ? Math.round(videos.reduce((acc, v) => acc + v.views, 0) / count) : 0;
  const avgDurationSec =
    count > 0
      ? Math.round(videos.reduce((acc, v) => acc + v.durationSeconds, 0) / count)
      : 0;
  const avgTitleLength =
    count > 0
      ? Math.round(videos.reduce((acc, v) => acc + v.title.length, 0) / count)
      : 0;

  const sortedVpd = videos.map((v) => v.viewsPerDay).sort((a, b) => a - b);
  const medianViewsPerDay =
    count > 0
      ? count % 2 === 1
        ? sortedVpd[Math.floor(count / 2)]
        : Math.round((sortedVpd[count / 2 - 1] + sortedVpd[count / 2]) / 2)
      : 0;

  const patternDefs: Array<{ label: string; test: (t: string) => boolean }> = [
    { label: "Pipe-separated (|)", test: (t) => t.includes("|") },
    { label: "Includes numbers (e.g. 108, 24/7)", test: (t) => /\d/.test(t) },
    { label: "Bilingual (Hindi/Sanskrit + English)", test: (t) => /[^\x00-\x7F]/.test(t) && /[a-zA-Z]{2,}/.test(t) },
    { label: "Mentions LIVE / Nonstop", test: (t) => /\b(live|nonstop|non-stop|24\/7)\b/i.test(t) },
    { label: "Short mobile-ready (≤ 60 chars)", test: (t) => t.length <= 60 },
    { label: "Long keyword-packed (> 80 chars)", test: (t) => t.length > 80 },
  ];

  const patterns = patternDefs.map((p) => {
    const matched = videos.filter((v) => p.test(v.title)).length;
    return {
      label: p.label,
      count: matched,
      pct: count > 0 ? Math.round((matched / count) * 100) : 0,
    };
  });

  // Build own-channel phrase/word pool for gap detection
  const ownCorpus = cleanSearchText(ownTexts.join(" "));
  const ownWords = new Set(
    ownCorpus.split(" ").filter((w) => isSubstantiveTopicWord(w))
  );

  // Extract 1-word tags, 2-3 word title phrases, and substantive tokens across competitors
  const stats = new Map<string, { display: string; videoIds: Set<string>; viewsSum: number }>();
  const register = (raw: string, video: CompetitorVideoItem) => {
    const norm = cleanSearchText(raw);
    if (!norm || norm.length < 3 || norm.length > 48) return;
    const words = norm.split(" ").filter(Boolean);
    if (words.length === 1 && !isSubstantiveTopicWord(words[0])) return;
    if (words.length > 4) return;
    if (!words.some((w) => isSubstantiveTopicWord(w))) return;

    const existing = stats.get(norm);
    if (!existing) {
      stats.set(norm, {
        display: raw.trim().replace(/\s+/g, " "),
        videoIds: new Set([video.youtubeVideoId]),
        viewsSum: video.views,
      });
    } else if (!existing.videoIds.has(video.youtubeVideoId)) {
      existing.videoIds.add(video.youtubeVideoId);
      existing.viewsSum += video.views;
    }
  };

  for (const v of videos) {
    for (const tag of v.tags.slice(0, 25)) {
      register(tag, v);
    }
    const segs = v.title
      .split(/[|•·—–\-]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3 && s.length <= 42);
    for (const seg of segs) {
      register(seg, v);
    }
    const titleWords = cleanSearchText(v.title)
      .split(" ")
      .filter((w) => isSubstantiveTopicWord(w));
    for (let i = 0; i < titleWords.length; i++) {
      register(titleWords[i], v);
      if (i + 1 < titleWords.length) {
        register(`${titleWords[i]} ${titleWords[i + 1]}`, v);
      }
    }
  }

  const queryNorm = cleanSearchText(keyword);
  const scored: CompetitorKeywordItem[] = Array.from(stats.entries())
    .map(([norm, item]) => {
      const c = item.videoIds.size;
      const tokens = norm.split(" ").filter((w) => isSubstantiveTopicWord(w));
      const inOwnChannel =
        ownCorpus.length > 0 &&
        (ownCorpus.includes(norm) ||
          (tokens.length > 0 && tokens.every((t) => hasMatchingWord(t, ownWords))));
      return {
        keyword: item.display,
        count: c,
        avgViews: Math.round(item.viewsSum / c),
        inOwnChannel,
        _norm: norm,
      };
    })
    .filter((item) => item.count >= 2 && item._norm !== queryNorm)
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.avgViews - a.avgViews;
    })
    .slice(0, 24)
    .map(({ _norm: _ignored, ...rest }) => rest);

  const keywordGaps = scored.filter((item) => !item.inOwnChannel).slice(0, 14);

  return {
    keyword: keyword.trim(),
    videos,
    summary: {
      avgViews,
      avgDurationSec,
      avgTitleLength,
      medianViewsPerDay,
      patterns,
    },
    topKeywords: scored,
    keywordGaps,
  };
}

interface RawYtDlpSearchEntry {
  id?: string;
  webpage_url?: string;
  url?: string;
  title?: string;
  channel?: string;
  uploader?: string;
  view_count?: number;
  like_count?: number;
  duration?: number;
  upload_date?: string;
  tags?: string[];
}

export async function analyzeCompetitorKeyword(
  rawKeyword: string,
  limit = 10,
  ownTexts: string[] = []
): Promise<CompetitorAnalysisResult> {
  const keyword = rawKeyword.trim().slice(0, 120);
  if (keyword.length < 2) {
    throw new Error("Enter a keyword or topic (at least 2 characters).");
  }
  const safeLimit = Math.max(5, Math.min(15, Math.round(limit)));

  const raw = await runYtDlpJson<{ entries?: RawYtDlpSearchEntry[] }>(
    [
      "--dump-single-json",
      "--skip-download",
      "--no-warnings",
      "--no-playlist",
      "--ignore-errors",
      `ytsearch${safeLimit}:${keyword}`,
    ],
    90_000
  );

  const entries = Array.isArray(raw.entries) ? raw.entries : [];
  const videos: CompetitorVideoItem[] = entries
    .filter((e) => e && e.id && e.title)
    .slice(0, safeLimit)
    .map((e) => {
      const views = Number(e.view_count) || 0;
      const publishedAt = parseYtdlpDate(e.upload_date);
      const id = String(e.id);
      return {
        youtubeVideoId: id,
        videoUrl: e.webpage_url || `https://www.youtube.com/watch?v=${id}`,
        title: String(e.title || "").trim(),
        channelName: String(e.channel || e.uploader || "Unknown channel").trim(),
        views,
        likes: Number(e.like_count) || 0,
        durationSeconds: Math.round(Number(e.duration) || 0),
        publishedAt,
        viewsPerDay: computeViewsPerDay(views, publishedAt),
        tags: Array.isArray(e.tags) ? e.tags.map((t) => String(t)) : [],
      };
    });

  if (videos.length === 0) {
    throw new Error("No YouTube results found for that keyword.");
  }

  return computeCompetitorInsights(keyword, videos, ownTexts);
}
