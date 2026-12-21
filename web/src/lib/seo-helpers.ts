export interface TitleCtrCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface TitleCtrAnalysis {
  score: number;
  length: number;
  mobilePreview: string;
  truncatedOnMobile: boolean;
  checks: TitleCtrCheck[];
}

const POWER_HOOK_WORDS = [
  "powerful",
  "divine",
  "sacred",
  "peaceful",
  "nonstop",
  "non-stop",
  "complete",
  "full",
  "live",
  "daily",
  "morning",
  "evening",
  "fast",
  "lyrics",
  "mantra",
  "stotram",
  "chalisa",
  "aarti",
  "bhajan",
  "dhun",
  "meditation",
  "healing",
  "secret",
  "best",
  "top",
  "guide",
  "tutorial",
  "दिव्य",
  "सम्पूर्ण",
  "पावन",
  "मंत्र",
  "स्तोत्रम्",
  "चालीसा",
  "आरती",
  "भजन",
  "महादेव",
  "शिव",
];

function countVisualSymbols(text: string): number {
  const matches = text.match(/[\p{Extended_Pictographic}]/gu);
  return matches ? matches.length : 0;
}

function truncateClean(text: string, maxChars: number): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function analyzeTitleCtr(title: string, primaryKeyword?: string): TitleCtrAnalysis {
  const clean = title.trim().replace(/\s+/g, " ");
  const len = clean.length;
  const lower = clean.toLowerCase();
  const truncatedOnMobile = len > 60;
  const mobilePreview = truncateClean(clean, 60);

  const checks: TitleCtrCheck[] = [];
  let score = 0;

  // 1. Optimal length (25 pts)
  const goodLen = len >= 38 && len <= 75;
  const okLen = len >= 20 && len <= 100;
  if (goodLen) {
    score += 25;
    checks.push({
      label: "Ideal length",
      passed: true,
      detail: `${len} chars (sweet spot: 38–75)`,
    });
  } else if (okLen) {
    score += 14;
    checks.push({
      label: "Acceptable length",
      passed: false,
      detail:
        len > 75
          ? `${len} chars — mobile cuts around char 60`
          : `${len} chars — could include a stronger keyword hook`,
    });
  } else {
    score += 4;
    checks.push({
      label: "Length outside range",
      passed: false,
      detail: len > 100 ? `${len}/100 chars (exceeds YouTube limit)` : `${len} chars (too short)`,
    });
  }

  // 2. Front-loaded keyword / hook in first 60 chars (20 pts)
  const first60 = lower.slice(0, 60);
  const kwClean = (primaryKeyword || "").trim().toLowerCase();
  const kwWords = kwClean
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const frontLoaded =
    kwWords.length > 0
      ? kwWords.some((w) => first60.includes(w))
      : clean.split(/[|•·—–]/)[0]?.trim().length >= 8 &&
        clean.split(/[|•·—–]/)[0]?.trim().length <= 58;
  if (frontLoaded) {
    score += 20;
    checks.push({
      label: "Front-loaded hook",
      passed: true,
      detail: kwClean
        ? `Main topic appears before mobile cutoff`
        : "Opening phrase fits cleanly on mobile",
    });
  } else {
    score += 7;
    checks.push({
      label: "Front-load main keyword",
      passed: false,
      detail: "Move your main search phrase into the first 50–55 chars",
    });
  }

  // 3. Power / intent words (20 pts)
  const matchedHooks = POWER_HOOK_WORDS.filter((w) => lower.includes(w));
  if (matchedHooks.length >= 2) {
    score += 20;
    checks.push({
      label: "Strong intent & hook words",
      passed: true,
      detail: `Uses ${matchedHooks.slice(0, 3).join(", ")}`,
    });
  } else if (matchedHooks.length === 1) {
    score += 12;
    checks.push({
      label: "Moderate hook",
      passed: true,
      detail: `Uses "${matchedHooks[0]}" — add 1 benefit/format word (e.g. Full, 108, Lyrics)`,
    });
  } else {
    score += 4;
    checks.push({
      label: "Weak click hook",
      passed: false,
      detail: "Add an intent word like Powerful, Full, Lyrics, Nonstop, or Live",
    });
  }

  // 4. Numbers / specificity (15 pts)
  const hasNumber = /\d/.test(clean);
  if (hasNumber) {
    score += 15;
    checks.push({
      label: "Includes specificity/number",
      passed: true,
      detail: "Numbers boost scan-speed & CTR (e.g. 108, 24/7, 10 Min)",
    });
  } else {
    score += 6;
    checks.push({
      label: "Optional number hook",
      passed: false,
      detail: "Adding count/duration (e.g. 108 Times, 1 Hour, 2026) can lift CTR",
    });
  }

  // 5. Bilingual reach or clean structure (10 pts)
  const hasNonAscii = /[^\x00-\x7F]/.test(clean);
  const hasLatin = /[a-zA-Z]{3,}/.test(clean);
  const pipeCount = (clean.match(/\|/g) || []).length;
  if (hasNonAscii && hasLatin) {
    score += 10;
    checks.push({
      label: "Bilingual search reach",
      passed: true,
      detail: "Captures both native-script & English searches",
    });
  } else if (pipeCount <= 2) {
    score += 7;
    checks.push({
      label: "Clean readable structure",
      passed: true,
      detail: "Good separator balance",
    });
  } else {
    score += 3;
    checks.push({
      label: "Too many separators",
      passed: false,
      detail: `${pipeCount} pipe symbols — keep to 1–2 for cleaner readability`,
    });
  }

  // 6. Emoji & ALL-CAPS discipline (10 pts)
  const emojiCount = countVisualSymbols(clean);
  const asciiLetters = clean.replace(/[^a-zA-Z]/g, "");
  const upperLetters = clean.replace(/[^A-Z]/g, "");
  const capsRatio = asciiLetters.length >= 10 ? upperLetters.length / asciiLetters.length : 0;
  if (emojiCount <= 2 && capsRatio < 0.7 && pipeCount <= 3) {
    score += 10;
    checks.push({
      label: "Clean formatting",
      passed: true,
      detail: emojiCount === 0 ? "No emoji clutter" : `${emojiCount} tasteful emoji(s)`,
    });
  } else {
    score += 2;
    checks.push({
      label: "Reduce clutter",
      passed: false,
      detail:
        capsRatio >= 0.7
          ? "Avoid all-caps — lowers trust on feed"
          : `${emojiCount} emojis / ${pipeCount} pipes looks spammy`,
    });
  }

  return {
    score: Math.min(100, Math.max(0, score)),
    length: len,
    mobilePreview,
    truncatedOnMobile,
    checks,
  };
}

function fmtTimestamp(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export interface VideoGrowthKit {
  chapters: string;
  pinnedComment: string;
  endScreenScript: string;
  playlistSuggestion: string;
}

export function buildVideoGrowthKit(input: {
  title: string;
  description: string;
  durationSeconds: number;
  tags: string[];
}): VideoGrowthKit {
  const mainTopic =
    input.title
      .split(/[|•·—–]+/)[0]
      ?.trim()
      .slice(0, 60) || input.title.trim().slice(0, 60);
  const isNative = /[\u0900-\u097F]/.test(`${input.title} ${input.description}`);
  const dur = Math.max(60, Math.round(input.durationSeconds || 300));

  // YouTube requires >= 3 chapters starting at 0:00, each at least 10 seconds apart
  const chapterMarks =
    dur >= 1800
      ? [
          { t: 0, label: `Opening Invocation & ${mainTopic}` },
          { t: Math.round(dur * 0.12), label: "Main Chant / Core Session" },
          { t: Math.round(dur * 0.38), label: "Deep Meditative Repetition" },
          { t: Math.round(dur * 0.68), label: "Peak Devotional Flow" },
          { t: Math.round(dur * 0.9), label: "Closing Blessing & Peace" },
        ]
      : dur >= 300
      ? [
          { t: 0, label: `Intro — ${mainTopic}` },
          { t: Math.round(dur * 0.15), label: "Main Verse / Theme" },
          { t: Math.round(dur * 0.55), label: "Core Repetition / Highlight" },
          { t: Math.round(dur * 0.85), label: "Closing & Subscribe" },
        ]
      : [
          { t: 0, label: `Start — ${mainTopic}` },
          { t: Math.round(dur * 0.35), label: "Main Highlight" },
          { t: Math.round(dur * 0.78), label: "Closing & Next Video" },
        ];

  const chapters = chapterMarks.map((c) => `${fmtTimestamp(c.t)} ${c.label}`).join("\n");

  const pinnedComment = isNative
    ? `🙏 "${mainTopic}" सुनकर आपको कैसा लगा? कमेंट में अपने इष्ट देव या "हर हर महादेव / जय श्री राम" जरूर लिखें! अगर यह वीडियो पसंद आया तो लाइक करें और रोज़ाना नए वीडियो व लाइव के लिए सब्सक्राइब करें। ✨`
    : `🙏 Thank you for watching "${mainTopic}"! Comment below what time you're listening from or share your favorite line — and subscribe for daily uploads and live streams. ✨`;

  const topTags = input.tags.slice(0, 3);
  const nextTopic = topTags[1] || topTags[0] || mainTopic;
  const endScreenScript = `Last 20 seconds CTA: "If you enjoyed ${mainTopic}, click the video on the left for more ${nextTopic}, and tap the playlist on the right to keep playing nonstop without ads interrupting your flow."`;

  const playlistSuggestion =
    topTags.length >= 2
      ? `Group this into a bingeable series playlist named "${topTags[0]} — Full Collection" alongside related videos targeting "${topTags[1]}".`
      : `Add this video to a topic-specific playlist built around "${mainTopic}" and place it in the top 3 spots to boost session watch time.`;

  return {
    chapters,
    pinnedComment,
    endScreenScript,
    playlistSuggestion,
  };
}

export interface LiveSeoPreset {
  title: string;
  description: string;
  tickerText: string;
  hashtags: string[];
}

export function buildLiveSeoPreset(input: {
  title: string;
  tags: string[];
}): LiveSeoPreset {
  const cleanFirst =
    input.title
      .split(/[|•·—–]+/)[0]
      ?.replace(/^(live\s*[|:—–-]*\s*)/i, "")
      .trim() || input.title.trim();
  const secondary = input.tags.find(
    (t) => t.toLowerCase() !== cleanFirst.toLowerCase() && t.length <= 36
  );
  const titleParts = [`🔴 LIVE: ${cleanFirst}`];
  if (secondary) titleParts.push(secondary);
  titleParts.push("24/7 Nonstop");
  const rawTitle = titleParts.join(" | ");
  const title = rawTitle.length <= 98 ? rawTitle : truncateClean(rawTitle, 98);

  const hashtagSource = [cleanFirst, ...input.tags.slice(0, 5)];
  const seen = new Set<string>();
  const hashtags: string[] = [];
  for (const raw of hashtagSource) {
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
  }
  if (!seen.has("live")) hashtags.push("#Live");
  if (!seen.has("24x7")) hashtags.push("#24x7");

  const description = [
    `${title}`,
    "",
    `Welcome to our 24/7 nonstop live stream featuring ${cleanFirst}. Stay tuned, relax, and share this live stream with friends and family.`,
    "",
    "• Like & Subscribe for daily live streams",
    "• Turn on the bell icon so you never miss a session",
    "• Leave your prayer or message in Live Chat!",
    "",
    hashtags.slice(0, 6).join(" "),
  ].join("\n");

  const tickerText = `🔴 LIVE NOW: ${cleanFirst} • Like, Share & Subscribe for Daily Nonstop Live Streams • Join us in Live Chat!`;

  return {
    title,
    description,
    tickerText: tickerText.slice(0, 280),
    hashtags: hashtags.slice(0, 6),
  };
}

// Before/After Optimization Tracker (persisted in localStorage, no DB migration needed)
export const OPTIMIZATION_CHECKLIST_ITEMS = [
  { id: "title", label: "Title updated" },
  { id: "description", label: "Description & #hashtags" },
  { id: "tags", label: "Tags applied" },
  { id: "captions", label: "Captions / SRT" },
  { id: "chapters", label: "Chapters added" },
  { id: "playlist", label: "Added to playlist" },
  { id: "pinned", label: "Pinned comment posted" },
] as const;

export type OptimizationItemId = (typeof OPTIMIZATION_CHECKLIST_ITEMS)[number]["id"];

export interface VideoOptimizationState {
  checked: Partial<Record<OptimizationItemId, boolean>>;
  baselineSeoScore?: number;
  baselineViews?: number;
  baselineSavedAt?: string;
}

const OPT_STORAGE_KEY = "yt_stream_optimization_tracker_v1";

export function loadAllOptimizationStates(): Record<string, VideoOptimizationState> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OPT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VideoOptimizationState>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveVideoOptimizationState(
  youtubeVideoId: string,
  state: VideoOptimizationState
): void {
  if (typeof window === "undefined") return;
  try {
    const all = loadAllOptimizationStates();
    all[youtubeVideoId] = state;
    window.localStorage.setItem(OPT_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

export const LIVE_SEO_PRESET_STORAGE_KEY = "yt_stream_live_seo_preset_v1";

export interface PendingLiveSeoPreset {
  youtubeUrl: string;
  title: string;
  tickerText: string;
  loop: boolean;
}

export interface AbTitleVariant {
  style: string;
  title: string;
  ctr: TitleCtrAnalysis;
}

export function generateAbTitleVariants(
  baseTitle: string,
  primaryKeyword?: string,
  tags: string[] = []
): AbTitleVariant[] {
  const clean = baseTitle.trim().replace(/\s+/g, " ");
  const segments = clean
    .split(/[|•·—–]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const mainHook = segments[0] || clean;
  const kw = (primaryKeyword || tags[0] || mainHook).trim();
  const secondary =
    tags.find((t) => t.toLowerCase() !== kw.toLowerCase() && t.length <= 28) ||
    segments[1] ||
    "Full Audio";

  const make = (style: string, raw: string): AbTitleVariant => {
    const title = raw.length <= 98 ? raw : truncateClean(raw, 98);
    return { style, title, ctr: analyzeTitleCtr(title, kw) };
  };

  const variants: AbTitleVariant[] = [
    make("Mobile-First (≤60)", truncateClean(`${mainHook} | ${kw}`, 59)),
    make("High-Hook / Benefit", `Powerful ${mainHook} | ${secondary} | Full HD`),
    make("Repetition / Specificity", `${mainHook} 108 Times | ${secondary} | Daily Chant`),
    make("Bilingual / Search-First", `${kw} | ${mainHook} | Lyrics & Peace`),
  ];

  // Deduplicate by normalized text
  const seen = new Set<string>();
  return variants.filter((v) => {
    const key = v.title.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface ThumbnailAuditMetrics {
  score: number;
  brightness: number; // 0-255 avg luminance
  contrast: number; // 0-100 normalized std-dev
  saturation: number; // 0-100 avg saturation
  edgeDensity: number; // 0-100 visual crispness/detail
  checks: Array<{
    label: string;
    passed: boolean;
    value: string;
    tip: string;
  }>;
}

export function analyzeThumbnailMetricsFromPixels(
  data: Uint8ClampedArray | number[],
  width: number,
  height: number
): ThumbnailAuditMetrics {
  const pixelCount = width * height;
  if (pixelCount <= 0 || data.length < pixelCount * 4) {
    return {
      score: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      edgeDensity: 0,
      checks: [],
    };
  }

  // Sample every Nth pixel for fast calculation on HD thumbnails
  const step = Math.max(1, Math.floor(pixelCount / 18000));
  let lumSum = 0;
  let lumSqSum = 0;
  let satSum = 0;
  let sampled = 0;

  for (let i = 0; i < pixelCount; i += step) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumSum += lum;
    lumSqSum += lum * lum;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    satSum += sat;
    sampled++;
  }

  const avgLum = lumSum / Math.max(1, sampled);
  const variance = Math.max(0, lumSqSum / Math.max(1, sampled) - avgLum * avgLum);
  const stdDev = Math.sqrt(variance);
  const contrastNorm = Math.min(100, Math.round((stdDev / 78) * 100));
  const satNorm = Math.min(100, Math.round((satSum / Math.max(1, sampled)) * 100));

  // Measure horizontal edge transitions (helps detect crisp text / focal subjects)
  let edgeHits = 0;
  let edgeTotal = 0;
  const rowStep = Math.max(1, Math.floor(height / 80));
  const colStep = Math.max(1, Math.floor(width / 120));
  for (let y = 0; y < height; y += rowStep) {
    for (let x = 0; x + colStep < width; x += colStep) {
      const i1 = (y * width + x) * 4;
      const i2 = (y * width + x + colStep) * 4;
      const l1 = 0.2126 * data[i1] + 0.7152 * data[i1 + 1] + 0.0722 * data[i1 + 2];
      const l2 = 0.2126 * data[i2] + 0.7152 * data[i2 + 1] + 0.0722 * data[i2 + 2];
      if (Math.abs(l1 - l2) > 28) edgeHits++;
      edgeTotal++;
    }
  }
  const edgeDensity = Math.min(100, Math.round((edgeHits / Math.max(1, edgeTotal)) * 100));

  const brightnessOk = avgLum >= 75 && avgLum <= 195;
  const contrastOk = contrastNorm >= 55;
  const satOk = satNorm >= 30 && satNorm <= 88;
  const edgeOk = edgeDensity >= 18 && edgeDensity <= 62;

  let score = 0;
  score += brightnessOk ? 25 : avgLum >= 50 && avgLum <= 220 ? 15 : 6;
  score += contrastOk ? 30 : contrastNorm >= 38 ? 18 : 8;
  score += satOk ? 25 : satNorm >= 18 ? 14 : 6;
  score += edgeOk ? 20 : edgeDensity >= 10 && edgeDensity <= 75 ? 12 : 6;

  return {
    score: Math.min(100, Math.max(0, score)),
    brightness: Math.round(avgLum),
    contrast: contrastNorm,
    saturation: satNorm,
    edgeDensity,
    checks: [
      {
        label: "Brightness",
        passed: brightnessOk,
        value: `${Math.round((avgLum / 255) * 100)}%`,
        tip: brightnessOk
          ? "Well-lit for mobile & dark-mode feeds."
          : avgLum < 75
          ? "Too dark — lift subject/background brightness."
          : "Very bright — add darker backdrop behind text.",
      },
      {
        label: "Contrast",
        passed: contrastOk,
        value: `${contrastNorm}/100`,
        tip: contrastOk
          ? "Strong pop that catches eyes in search results."
          : "Low contrast — use bold white/yellow text on dark stroke.",
      },
      {
        label: "Color Vibrancy",
        passed: satOk,
        value: `${satNorm}%`,
        tip: satOk
          ? "Vibrant colors stand out nicely next to competitors."
          : satNorm < 30
          ? "Looks muted — warm gold/orange/red accents improve CTR."
          : "Heavily saturated — keep skin/deity tones natural.",
      },
      {
        label: "Clutter vs. Focus",
        passed: edgeOk,
        value: `${edgeDensity}% detail`,
        tip: edgeOk
          ? "Good balance of crisp focal subject & clean space."
          : edgeDensity > 62
          ? "Busy at 168×94 mobile size — simplify background & text."
          : "Very sparse — add one bold focal point or 2–4 word hook.",
      },
    ],
  };
}
