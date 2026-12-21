import { ChildProcess, spawn } from "node:child_process";

export class OffensiveContentError extends Error {
  readonly category: string;

  constructor(category: string, detail?: string) {
    super(
      detail
        ? `Blocked offensive content (${category}): ${detail}`
        : `Blocked offensive content (${category}): This video is not allowed to stream.`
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

export function findOffensiveMatch(text: string): { category: string; matchedTerm: string } | null {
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

export function assertWorkerTextClean(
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

interface YtDlpMetadataPayload {
  title?: string;
  description?: string;
  tags?: string[];
  categories?: string[];
  age_limit?: number;
}

export async function inspectMediaMetadataBeforeDownload(
  videoUrl: string,
  resolveCmd: (args: string[]) => { bin: string; args: string[] },
  stateRef: { process: ChildProcess | null; stopRequested: boolean }
): Promise<void> {
  const cmd = resolveCmd(["--no-playlist", "--no-warnings", "--dump-single-json", videoUrl]);

  const rawJson = await new Promise<string | null>((resolve, reject) => {
    const child = spawn(cmd.bin, cmd.args, { stdio: ["ignore", "pipe", "pipe"] });
    stateRef.process = child;

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
      resolve(null);
    }, 15000);

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", () => {
      clearTimeout(timer);
      stateRef.process = null;
      resolve(null);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      stateRef.process = null;
      if (stateRef.stopRequested) {
        reject(new Error("STOP_REQUESTED"));
        return;
      }
      if (
        /(confirm your age|age-restricted|inappropriate for some users|this video may be inappropriate)/i.test(
          stderr
        )
      ) {
        reject(
          new OffensiveContentError(
            "Age-Restricted (18+)",
            "YouTube age-restricted videos cannot be live streamed"
          )
        );
        return;
      }
      if (code === 0 && stdout.trim()) {
        resolve(stdout);
      } else {
        resolve(null);
      }
    });
  });

  if (!rawJson) return;

  let meta: YtDlpMetadataPayload;
  try {
    meta = JSON.parse(rawJson) as YtDlpMetadataPayload;
  } catch {
    return;
  }

  if (Number(meta.age_limit ?? 0) >= 18) {
    throw new OffensiveContentError(
      "Age-Restricted (18+)",
      "Videos marked 18+ are blocked automatically"
    );
  }

  assertWorkerTextClean([
    { label: "Video title", value: meta.title },
    { label: "Video description", value: meta.description },
    { label: "Video tags", value: Array.isArray(meta.tags) ? meta.tags.join(", ") : undefined },
    {
      label: "Video categories",
      value: Array.isArray(meta.categories) ? meta.categories.join(", ") : undefined,
    },
  ]);
}
