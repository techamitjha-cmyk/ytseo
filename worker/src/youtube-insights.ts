import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { resolveYtDlpCommand } from "./runner";

const TEMP_MEDIA_DIR = path.resolve(process.env.TEMP_MEDIA_DIR || "./tmp-media");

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

function runProcess(
  bin: string,
  args: string[],
  timeoutMs = 90_000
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

// ---------- #2 Comment Miner ----------

export interface RawCommentItem {
  text?: string;
  author?: string;
  like_count?: number;
}

export interface CommentInsightItem {
  author: string;
  text: string;
  likes: number;
}

export interface CommentTimestampMention {
  timestamp: string;
  seconds: number;
  author: string;
  text: string;
  likes: number;
}

export interface CommentMineResult {
  videoTitle: string;
  videoUrl: string;
  totalAnalyzed: number;
  sentiment: {
    positive: number;
    requests: number;
    issues: number;
    neutral: number;
  };
  viewerRequests: CommentInsightItem[];
  timestampMentions: CommentTimestampMention[];
  topThemes: Array<{ term: string; count: number }>;
  topComments: CommentInsightItem[];
}

const REQUEST_PATTERNS = [
  /\b(please|pls|plz|upload|make|bring|add|request|next|part\s*2|chahiye|banao|karo|dalo|daalo|more like|cover|lyrics|108|live stream|full version)\b/i,
  /(कृपया|चाहिए|बनाओ|बनाएं|अपलोड|लाओ|अगला|पार्ट)/,
];

const POSITIVE_PATTERNS = [
  /\b(amazing|awesome|peaceful|beautiful|divine|blessed|love|great|best|superb|goosebumps|calm|healing|thanks|thank you|wonderful|jai|har har|om namah|radhe)\b/i,
  /(हर हर|जय|नमः|अद्भुत|शांति|धन्यवाद|बहुत अच्छा|सुंदर|दिव्य|ॐ|🙏|❤️|❤|😍|🔥)/,
];

const ISSUE_PATTERNS = [
  /\b(loud|quiet|low volume|noise|ads|too many ads|audio issue|bad audio|sync|blurry|cut off|wrong|broken|missing|slow|fast|echo)\b/i,
  /\b(audio|sound|volume)\s+(is\s+)?(a\s+bit\s+|too\s+|very\s+|so\s+)?(low|quiet|loud|bad|poor|weak|soft)\b/i,
  /(आवाज़|आवाज|शोर|गलत|विज्ञापन)/,
];

const COMMENT_STOP = new Set([
  "the", "and", "for", "that", "this", "with", "you", "your", "from", "have",
  "has", "was", "were", "are", "but", "not", "all", "can", "will", "just",
  "like", "love", "very", "much", "more", "what", "when", "who", "how", "one",
  "out", "about", "into", "been", "they", "them", "our", "here", "there",
  "please", "video", "song", "bro", "sir", "ji", "hai", "aur", "mein", "bhi",
  "bahut", "acha", "accha", "bohot", "ki", "ka", "ke", "ko", "se", "me", "to",
]);

function parseTimestampToSec(ts: string): number {
  const parts = ts.split(":").map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function analyzeCommentsData(
  rawComments: RawCommentItem[],
  videoTitle: string,
  videoUrl: string
): CommentMineResult {
  const cleaned: CommentInsightItem[] = rawComments
    .filter((c) => c && typeof c.text === "string" && c.text.trim().length >= 3)
    .map((c) => ({
      author: String(c.author || "Viewer").trim(),
      text: String(c.text || "").trim().replace(/\s+/g, " ").slice(0, 400),
      likes: Number(c.like_count) || 0,
    }));

  let positive = 0;
  let requests = 0;
  let issues = 0;
  let neutral = 0;

  const viewerRequests: CommentInsightItem[] = [];
  const timestampMentions: CommentTimestampMention[] = [];
  const termCounts = new Map<string, number>();

  for (const c of cleaned) {
    const isReq = REQUEST_PATTERNS.some((re) => re.test(c.text));
    const isPos = POSITIVE_PATTERNS.some((re) => re.test(c.text));
    const isIssue = ISSUE_PATTERNS.some((re) => re.test(c.text));

    if (isReq) {
      requests++;
      viewerRequests.push(c);
    }
    if (isIssue) {
      issues++;
    } else if (isPos) {
      positive++;
    } else if (!isReq) {
      neutral++;
    }

    const tsMatch = c.text.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/);
    if (tsMatch) {
      timestampMentions.push({
        timestamp: tsMatch[1],
        seconds: parseTimestampToSec(tsMatch[1]),
        author: c.author,
        text: c.text,
        likes: c.likes,
      });
    }

    const words = c.text
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !COMMENT_STOP.has(w) && !/^\d+$/.test(w));
    const seenInComment = new Set<string>();
    for (const w of words) {
      if (seenInComment.has(w)) continue;
      seenInComment.add(w);
      termCounts.set(w, (termCounts.get(w) ?? 0) + 1);
    }
  }

  viewerRequests.sort((a, b) => b.likes - a.likes);
  timestampMentions.sort((a, b) => b.likes - a.likes);
  const topComments = [...cleaned].sort((a, b) => b.likes - a.likes).slice(0, 10);
  const topThemes = Array.from(termCounts.entries())
    .filter(([, cnt]) => cnt >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([term, count]) => ({ term, count }));

  return {
    videoTitle,
    videoUrl,
    totalAnalyzed: cleaned.length,
    sentiment: { positive, requests, issues, neutral },
    viewerRequests: viewerRequests.slice(0, 10),
    timestampMentions: timestampMentions.slice(0, 10),
    topThemes,
    topComments,
  };
}

export async function mineYoutubeComments(input: {
  videoUrl: string;
  maxComments?: number;
}): Promise<CommentMineResult> {
  const videoUrl = (input.videoUrl || "").trim();
  if (!isValidYoutubeUrl(videoUrl)) {
    throw new Error("Please enter a valid YouTube video URL.");
  }
  const maxComments = Math.max(15, Math.min(100, Math.round(Number(input.maxComments) || 60)));

  const ytCmd = resolveYtDlpCommand([
    "--dump-single-json",
    "--skip-download",
    "--no-playlist",
    "--no-warnings",
    "--write-comments",
    "--extractor-args",
    `youtube:comment_sort=top;max_comments=${maxComments},all,0,0`,
    videoUrl,
  ]);

  const { stdout } = await runProcess(ytCmd.bin, ytCmd.args, 90_000);
  const meta = JSON.parse(stdout) as {
    title?: string;
    webpage_url?: string;
    comments?: RawCommentItem[];
  };

  return analyzeCommentsData(
    Array.isArray(meta.comments) ? meta.comments : [],
    String(meta.title || "YouTube Video"),
    String(meta.webpage_url || videoUrl)
  );
}

// ---------- #3 Live Keyword Rank Tracker ----------

export interface KeywordRankCheckItem {
  keyword: string;
  rank: number | null; // 1..50 or null if not found
  scannedResults: number;
  topCompetingTitle: string | null;
  topCompetingChannel: string | null;
  checkedAt: string;
}

export async function checkKeywordRanks(input: {
  videoId: string;
  keywords: string[];
}): Promise<KeywordRankCheckItem[]> {
  const videoId = (input.videoId || "").trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
    throw new Error("Invalid YouTube video ID.");
  }
  const keywords = input.keywords
    .map((k) => k.trim())
    .filter((k) => k.length >= 2 && k.length <= 100)
    .slice(0, 6);

  if (keywords.length === 0) {
    throw new Error("Provide at least one target keyword to check.");
  }

  const results: KeywordRankCheckItem[] = [];
  for (const keyword of keywords) {
    try {
      const ytCmd = resolveYtDlpCommand([
        "--flat-playlist",
        "--dump-single-json",
        "--no-warnings",
        `ytsearch50:${keyword}`,
      ]);
      const { stdout } = await runProcess(ytCmd.bin, ytCmd.args, 45_000);
      const parsed = JSON.parse(stdout) as {
        entries?: Array<{ id?: string; title?: string; channel?: string; uploader?: string }>;
      };
      const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
      const foundIdx = entries.findIndex((e) => e && e.id === videoId);
      const top = entries[0];
      results.push({
        keyword,
        rank: foundIdx >= 0 ? foundIdx + 1 : null,
        scannedResults: entries.length,
        topCompetingTitle: top?.title ? String(top.title) : null,
        topCompetingChannel: top?.channel || top?.uploader ? String(top.channel || top.uploader) : null,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      results.push({
        keyword,
        rank: null,
        scannedResults: 0,
        topCompetingTitle: null,
        topCompetingChannel: null,
        checkedAt: new Date().toISOString(),
      });
    }
  }

  return results;
}

// ---------- #5 Spoken-Keyword & Transcript SEO Checker ----------

export interface VttCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface TranscriptSeoResult {
  hasCaptions: boolean;
  videoTitle: string;
  targetKeyword: string;
  spokenInFirst30s: boolean;
  first30sSample: string;
  firstSpeechSec: number | null;
  keywordMentionCount: number;
  totalWords: number;
  transcriptChapters: string[];
  summarySnippet: string;
  recommendation: string;
}

function parseVttTime(raw: string): number {
  const clean = raw.trim().replace(",", ".");
  const parts = clean.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export function parseVttCues(vtt: string): VttCue[] {
  const blocks = vtt.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const cues: VttCue[] = [];
  let lastText = "";

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeIdx === -1) continue;
    const match = lines[timeIdx].match(/([\d:.]+)\s*-->\s*([\d:.]+)/);
    if (!match) continue;
    const startSec = parseVttTime(match[1]);
    const endSec = parseVttTime(match[2]);
    const rawText = lines
      .slice(timeIdx + 1)
      .join(" ")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\[[^\]]+\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!rawText || rawText === lastText) continue;
    lastText = rawText;
    cues.push({ startSec, endSec, text: rawText });
  }

  return cues;
}

function fmtShortTs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export function evaluateTranscriptSeo(
  cues: VttCue[],
  targetKeyword: string,
  videoTitle: string
): TranscriptSeoResult {
  const kw = targetKeyword.trim();
  if (cues.length === 0) {
    return {
      hasCaptions: false,
      videoTitle,
      targetKeyword: kw,
      spokenInFirst30s: false,
      first30sSample: "",
      firstSpeechSec: null,
      keywordMentionCount: 0,
      totalWords: 0,
      transcriptChapters: [],
      summarySnippet: "",
      recommendation:
        "No captions/auto-subtitles found on this video. Upload an accurate SRT transcript in YouTube Studio — captions help YouTube index your spoken keywords and boost watch time.",
    };
  }

  const firstSpeechSec = Math.round(cues[0].startSec);
  const first30sSample = cues
    .filter((c) => c.startSec <= 30)
    .map((c) => c.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);

  const fullText = cues.map((c) => c.text).join(" ").replace(/\s+/g, " ").trim();
  const totalWords = fullText.split(/\s+/).filter(Boolean).length;

  const kwLower = kw.toLowerCase();
  const kwTokens = kwLower.split(/\s+/).filter((w) => w.length >= 3);

  const spokenInFirst30s = kwLower
    ? first30sSample.toLowerCase().includes(kwLower) ||
      (kwTokens.length > 0 && kwTokens.every((t) => first30sSample.toLowerCase().includes(t)))
    : false;

  let keywordMentionCount = 0;
  if (kwLower) {
    const escaped = kwLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const exactMatches = fullText.toLowerCase().match(new RegExp(escaped, "g"));
    keywordMentionCount = exactMatches ? exactMatches.length : 0;
    if (keywordMentionCount === 0 && kwTokens.length > 0) {
      const firstToken = kwTokens[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      keywordMentionCount = (fullText.toLowerCase().match(new RegExp(firstToken, "g")) || []).length;
    }
  }

  const totalDur = Math.max(30, cues[cues.length - 1].endSec);
  const chapterCount = totalDur >= 900 ? 5 : totalDur >= 240 ? 4 : 3;
  const transcriptChapters: string[] = [];
  for (let i = 0; i < chapterCount; i++) {
    const targetT = i === 0 ? 0 : Math.round((totalDur * i) / chapterCount);
    const cue = cues.find((c) => c.startSec >= targetT) || cues[cues.length - 1];
    const label = cue.text.split(/\s+/).slice(0, 6).join(" ").replace(/[.,!?;:]+$/, "");
    transcriptChapters.push(`${fmtShortTs(targetT)} ${label || `Section ${i + 1}`}`);
  }

  const summarySnippet = fullText.split(/(?<=[.!?।])\s+/).slice(0, 3).join(" ").slice(0, 420);

  let recommendation: string;
  if (firstSpeechSec > 15) {
    recommendation = `Long intro detected (first speech at ${firstSpeechSec}s). Hook viewers within 3–5 seconds and say "${kw || "your main topic"}" early to improve retention & search indexing.`;
  } else if (kw && !spokenInFirst30s) {
    recommendation = `Captions are live, but "${kw}" was NOT clearly spoken in the first 30 seconds. Mention your exact target keyword early in future videos & Shorts!`;
  } else {
    recommendation = `Strong spoken SEO! Captions are available, speech starts early (${firstSpeechSec}s), and your transcript supports rich chapter indexing.`;
  }

  return {
    hasCaptions: true,
    videoTitle,
    targetKeyword: kw,
    spokenInFirst30s,
    first30sSample,
    firstSpeechSec,
    keywordMentionCount,
    totalWords,
    transcriptChapters,
    summarySnippet,
    recommendation,
  };
}

export async function analyzeVideoTranscript(input: {
  videoUrl: string;
  targetKeyword?: string;
}): Promise<TranscriptSeoResult> {
  const videoUrl = (input.videoUrl || "").trim();
  if (!isValidYoutubeUrl(videoUrl)) {
    throw new Error("Please enter a valid YouTube video URL.");
  }
  const jobDir = path.join(TEMP_MEDIA_DIR, `subs-${crypto.randomUUID()}`);
  await fs.mkdir(jobDir, { recursive: true });

  try {
    const outTpl = path.join(jobDir, "video.%(ext)s");
    const ytCmd = resolveYtDlpCommand([
      "--skip-download",
      "--no-playlist",
      "--no-warnings",
      "--write-auto-subs",
      "--write-subs",
      "--sub-langs",
      "en,hi,en-orig,hi-orig",
      "--sub-format",
      "vtt",
      "--write-info-json",
      "-o",
      outTpl,
      videoUrl,
    ]);
    await runProcess(ytCmd.bin, ytCmd.args, 60_000).catch(() => ({ stdout: "", stderr: "" }));

    const files = await fs.readdir(jobDir);
    let videoTitle = "YouTube Video";
    const infoFile = files.find((f) => f.endsWith(".info.json"));
    if (infoFile) {
      const infoRaw = await fs.readFile(path.join(jobDir, infoFile), "utf8").catch(() => "{}");
      const info = JSON.parse(infoRaw) as { title?: string };
      if (info.title) videoTitle = info.title;
    }

    const vttFile = files.find((f) => f.endsWith(".vtt"));
    if (!vttFile) {
      return evaluateTranscriptSeo([], input.targetKeyword || "", videoTitle);
    }

    const vttText = await fs.readFile(path.join(jobDir, vttFile), "utf8");
    const cues = parseVttCues(vttText);
    return evaluateTranscriptSeo(cues, input.targetKeyword || "", videoTitle);
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// ---------- #4 Content Ideas Autocomplete Helper ----------

export async function fetchContentIdeaSuggestions(
  seeds: string[]
): Promise<string[]> {
  const cleanSeeds = seeds
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 60)
    .slice(0, 5);

  const out: string[] = [];
  const seen = new Set<string>();

  for (const seed of cleanSeeds) {
    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(
        seed
      )}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const data = (await res.json()) as [string, string[]?];
      const list = Array.isArray(data?.[1]) ? data[1] : [];
      for (const item of list.slice(0, 6)) {
        const s = String(item || "").trim();
        const key = s.toLowerCase();
        if (s.length >= 3 && !seen.has(key)) {
          seen.add(key);
          out.push(s);
        }
      }
    } catch {
      // Offline / transient — skip gracefully
    }
  }

  return out.slice(0, 20);
}
