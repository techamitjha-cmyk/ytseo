export class OffensiveContentError extends Error {
  readonly category: string;

  constructor(category: string, detail?: string) {
    super(
      detail
        ? `Blocked offensive content (${category}): ${detail}`
        : `Blocked offensive content (${category}): This video or title is not allowed to stream.`
    );
    this.name = "OffensiveContentError";
    this.category = category;
  }
}

interface ModerationRule {
  category: string;
  terms: string[];
}

const MODERATION_RULES: ModerationRule[] = [
  {
    category: "Adult / Explicit Content",
    terms: [
      "porn",
      "porno",
      "pornography",
      "pornhub",
      "xvideos",
      "xnxx",
      "xhamster",
      "redtube",
      "youporn",
      "brazzers",
      "onlyfans",
      "nsfw",
      "xxx",
      "hentai",
      "erotica",
      "nude",
      "nudity",
      "naked",
      "striptease",
      "camgirl",
      "camshow",
      "blowjob",
      "handjob",
      "masturbation",
      "masturbate",
      "orgasm",
      "dildo",
      "fetish",
      "bdsm",
      "incest",
      "bestiality",
      "sex video",
      "hot sex",
      "desi sex",
      "bhabhi sex",
      "chudai",
      "choot",
      "lund",
      "lauda",
      "randi",
      "pornographic",
      "18+ hot",
      "erotic video",
    ],
  },
  {
    category: "Extreme Violence / Gore / Self-Harm",
    terms: [
      "gore",
      "beheading",
      "decapitation",
      "liveleak",
      "self-harm",
      "self harm",
      "commit suicide",
      "suicide method",
      "kill yourself",
      "kys",
      "bomb making",
      "how to make a bomb",
      "mass shooting",
      "school shooting",
      "child abuse",
      "child exploitation",
      "csam",
      "animal cruelty",
      "snuff film",
      "torture video",
    ],
  },
  {
    category: "Hate Speech / Severe Abuse",
    terms: [
      "nigger",
      "nigga",
      "faggot",
      "kike",
      "chink",
      "spic",
      "wetback",
      "paki",
      "raghead",
      "white supremacy",
      "neo-nazi",
      "kill all jews",
      "kill all muslims",
      "kill all hindus",
      "kill all christians",
      "madarchod",
      "bhenchod",
      "behenchod",
      "bhosdike",
      "bhosdiwala",
      "chutiya",
      "chutiye",
      "gandu",
      "gaandu",
      "harami",
      "kamina",
      "bsdk",
      "mc bc",
      "motherfucker",
      "cocksucker",
      "son of a bitch",
      "slut",
      "whore",
      "rape video",
      "gangrape",
    ],
  },
  {
    category: "Illegal Drugs / Fraud",
    terms: [
      "cocaine",
      "heroin",
      "methamphetamine",
      "crystal meth",
      "fentanyl",
      "carding tutorial",
      "credit card dump",
      "cvv dump",
      "bank log",
      "ransomware",
      "keylogger download",
      "stealer malware",
    ],
  },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getCustomBlockedTerms(): string[] {
  const raw = process.env.BLOCKED_KEYWORDS || "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

function compileTermRegex(term: string): RegExp {
  const escaped = escapeRegex(term.trim()).replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu");
}

export interface ModerationMatch {
  category: string;
  matchedTerm: string;
}

export function findOffensiveMatch(text: string): ModerationMatch | null {
  const normalized = text.replace(/[_|./\\-]+/g, " ").trim();
  if (!normalized) return null;

  for (const rule of MODERATION_RULES) {
    for (const term of rule.terms) {
      const regex = compileTermRegex(term);
      if (regex.test(text) || regex.test(normalized)) {
        return { category: rule.category, matchedTerm: term };
      }
    }
  }

  for (const customTerm of getCustomBlockedTerms()) {
    const regex = compileTermRegex(customTerm);
    if (regex.test(text) || regex.test(normalized)) {
      return { category: "Blocked Keyword Policy", matchedTerm: customTerm };
    }
  }

  return null;
}

export function assertTextClean(
  fields: Array<{ label: string; value?: string | null }>
): void {
  for (const field of fields) {
    if (!field.value) continue;
    const match = findOffensiveMatch(field.value);
    if (match) {
      throw new OffensiveContentError(
        match.category,
        `${field.label} contains prohibited content`
      );
    }
  }
}

function extractBalancedJsonSnippet(html: string, anchor: string): string {
  const idx = html.indexOf(anchor);
  if (idx === -1) return "";
  return html.slice(idx, idx + 12000);
}

export async function inspectYoutubeWatchSafety(
  videoId: string,
  oembedTitle?: string | null
): Promise<void> {
  if (oembedTitle) {
    assertTextClean([{ label: "Video title", value: oembedTitle }]);
  }

  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`;
  let html = "";
  try {
    const res = await fetch(watchUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return;
    html = await res.text();
  } catch {
    // Worker will perform full yt-dlp metadata verification prior to streaming
    return;
  }

  if (!html) return;

  if (/"isFamilySafe"\s*:\s*false/i.test(html)) {
    throw new OffensiveContentError(
      "Mature / Not Family-Safe",
      "Video is flagged as not family-safe on YouTube"
    );
  }

  const playabilitySnippet = extractBalancedJsonSnippet(html, '"playabilityStatus"');
  if (
    /"status"\s*:\s*"LOGIN_REQUIRED"/i.test(playabilitySnippet) &&
    /(confirm your age|age-restricted|inappropriate for some users)/i.test(
      playabilitySnippet
    )
  ) {
    throw new OffensiveContentError(
      "Age-Restricted (18+)",
      "Age-restricted YouTube videos cannot be live streamed"
    );
  }

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const metaDescMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const metaKeywordsMatch = html.match(/<meta\s+name="keywords"\s+content="([^"]*)"/i);
  const videoDetailsSnippet = extractBalancedJsonSnippet(html, '"videoDetails"');
  const shortDescMatch = videoDetailsSnippet.match(/"shortDescription"\s*:\s*"([^"]{0,3000})"/);

  assertTextClean([
    { label: "Video title", value: titleMatch?.[1]?.replace(/\s*-\s*YouTube\s*$/i, "") },
    { label: "Video description", value: metaDescMatch?.[1] || shortDescMatch?.[1] },
    { label: "Video tags", value: metaKeywordsMatch?.[1] },
  ]);
}
