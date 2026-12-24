import fs from "node:fs";
import path from "node:path";
import {
  REGIONAL_VOICES,
  SERVICE_ROUTING_TABLE,
  TARGET_LANGUAGES,
  type AiKeys,
  type AiProvider,
  type AiTaskKind,
  type ConcreteProvider,
  type RegionalVoiceOption,
} from "./ai-constants";

export {
  REGIONAL_VOICES,
  SERVICE_ROUTING_TABLE,
  TARGET_LANGUAGES,
  type AiKeys,
  type AiProvider,
  type AiTaskKind,
  type ConcreteProvider,
  type RegionalVoiceOption,
};

// ---------------- Safe Env Loader (checks web process.env, then ../worker/.env) ----------------

let cachedWorkerEnv: { mtimeMs: number; vars: Record<string, string> } | null = null;

function readWorkerDotEnv(): Record<string, string> {
  try {
    const candidates = [
      path.resolve(process.cwd(), "..", "worker", ".env"),
      path.resolve(process.cwd(), "worker", ".env"),
    ];
    const envPath = candidates.find((p) => fs.existsSync(p));
    if (!envPath) return {};
    const stat = fs.statSync(envPath);
    if (cachedWorkerEnv && cachedWorkerEnv.mtimeMs === stat.mtimeMs) {
      return cachedWorkerEnv.vars;
    }
    const content = fs.readFileSync(envPath, "utf8");
    const vars: Record<string, string> = {};
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      vars[key] = val.trim();
    }
    cachedWorkerEnv = { mtimeMs: stat.mtimeMs, vars };
    return vars;
  } catch {
    return {};
  }
}

function getEnvSecret(name: string): string {
  const fromProc = (process.env[name] || "").trim();
  if (fromProc) return fromProc;
  const fromWorker = readWorkerDotEnv();
  return (fromWorker[name] || "").trim();
}

export function getServerKeyStatus(): {
  hasServerGemini: boolean;
  hasServerOpenai: boolean;
  routing: typeof SERVICE_ROUTING_TABLE;
} {
  return {
    hasServerGemini: Boolean(getEnvSecret("GEMINI_API_KEY")),
    hasServerOpenai: Boolean(getEnvSecret("OPENAI_API_KEY")),
    routing: SERVICE_ROUTING_TABLE,
  };
}

export function resolveKeys(keys: AiKeys): {
  geminiKey: string;
  openaiKey: string;
  active: ConcreteProvider | null;
} {
  const geminiKey = (keys.geminiKey || getEnvSecret("GEMINI_API_KEY")).trim();
  const openaiKey = (keys.openaiKey || getEnvSecret("OPENAI_API_KEY")).trim();

  if (keys.provider === "gemini") {
    return { geminiKey, openaiKey, active: geminiKey ? "gemini" : null };
  }
  if (keys.provider === "openai") {
    return { geminiKey, openaiKey, active: openaiKey ? "openai" : null };
  }
  if (geminiKey) return { geminiKey, openaiKey, active: "gemini" };
  if (openaiKey) return { geminiKey, openaiKey, active: "openai" };
  return { geminiKey, openaiKey, active: null };
}

/**
 * Returns ordered provider list for a specific task.
 * - In "auto" mode: uses SERVICE_ROUTING_TABLE[task] (primary → fallback) so each
 *   service uses its best API first, and seamlessly fails over when a limit/error hits.
 * - Even if user manually picked one provider, we STILL keep the other available key
 *   as automatic failover if the primary hits rate limit / quota / error.
 */
export function getProviderOrder(keys: AiKeys, task: AiTaskKind): {
  order: ConcreteProvider[];
  geminiKey: string;
  openaiKey: string;
} {
  const geminiKey = (keys.geminiKey || getEnvSecret("GEMINI_API_KEY")).trim();
  const openaiKey = (keys.openaiKey || getEnvSecret("OPENAI_API_KEY")).trim();
  const has: Record<ConcreteProvider, boolean> = {
    gemini: Boolean(geminiKey),
    openai: Boolean(openaiKey),
  };

  let preferred: ConcreteProvider[];
  if (keys.provider === "gemini") {
    preferred = ["gemini", "openai"];
  } else if (keys.provider === "openai") {
    preferred = ["openai", "gemini"];
  } else {
    const rule = SERVICE_ROUTING_TABLE[task];
    preferred = [rule.primary, rule.fallback];
  }

  return {
    order: preferred.filter((p) => has[p]),
    geminiKey,
    openaiKey,
  };
}

function formatFetchError(err: unknown): string {
  if (!(err instanceof Error)) return "Request failed";
  const cause = (err as { cause?: { code?: string; message?: string; hostname?: string } }).cause;
  if (cause?.code || cause?.message) {
    return `${err.message} (${[cause.code, cause.hostname, cause.message].filter(Boolean).join(" ")})`;
  }
  return err.message;
}

function sanitizeErr(msg: string, geminiKey: string, openaiKey: string): string {
  let clean = msg || "API request failed";
  if (geminiKey && geminiKey.length > 6) clean = clean.replaceAll(geminiKey, "[REDACTED]");
  if (openaiKey && openaiKey.length > 6) clean = clean.replaceAll(openaiKey, "[REDACTED]");
  return clean.slice(0, 320);
}

export function shouldFailoverError(message: string, status?: number): boolean {
  if (status && (status === 429 || status === 402 || status === 408 || status === 401 || status === 403 || status === 404 || status >= 500)) {
    return true;
  }
  return /rate\s*limit|quota|insufficient|resource_exhausted|exceeded|billing|credit|limit|overloaded|unavailable|timeout|timed out|abort|not found|permission|api key|unauthorized/i.test(
    message
  );
}

export function extractJsonFromText<T>(raw: string): T | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const startObj = candidate.indexOf("{");
    const endObj = candidate.lastIndexOf("}");
    if (startObj >= 0 && endObj > startObj) {
      try {
        return JSON.parse(candidate.slice(startObj, endObj + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

// ---------------- 1. Text / Content / Agents (Primary: Gemini → Fallback: OpenAI) ----------------

async function callGeminiText(
  geminiKey: string,
  opts: {
    prompt: string;
    systemPrompt?: string;
    jsonMode?: boolean;
    temperature?: number;
    maxTokens?: number;
  }
): Promise<{ text: string; provider: ConcreteProvider; model: string }> {
  const configured = getEnvSecret("GEMINI_TEXT_MODEL");
  const modelCandidates = configured
    ? [configured]
    : ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"];

  let lastErr: (Error & { status?: number }) | null = null;

  for (const model of modelCandidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`;
    const body: Record<string, unknown> = {
      contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
      generationConfig: {
        temperature: opts.temperature ?? 0.7,
        maxOutputTokens: opts.maxTokens ?? 4096,
        ...(opts.jsonMode ? { responseMimeType: "application/json" } : {}),
      },
    };
    if (opts.systemPrompt) {
      body.systemInstruction = { parts: [{ text: opts.systemPrompt }] };
    }

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    if (!res.ok) {
      const msg = data.error?.message || `Gemini API HTTP ${res.status}`;
      const err = new Error(msg) as Error & { status?: number };
      err.status = res.status;
      lastErr = err;
      // Retry next Gemini model if this one is deprecated/unavailable/404
      if (res.status === 404 || /no longer available|not found|deprecated|model/i.test(msg)) {
        continue;
      }
      throw err;
    }
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";
    if (!text) throw new Error("Gemini returned an empty response.");
    return { text, provider: "gemini", model };
  }

  throw lastErr || new Error("No available Gemini text model responded.");
}

async function callOpenAiText(
  openaiKey: string,
  opts: {
    prompt: string;
    systemPrompt?: string;
    jsonMode?: boolean;
    temperature?: number;
    maxTokens?: number;
  }
): Promise<{ text: string; provider: ConcreteProvider; model: string }> {
  const model = getEnvSecret("OPENAI_TEXT_MODEL") || "gpt-4o-mini";
  const messages: Array<{ role: string; content: string }> = [];
  if (opts.systemPrompt) messages.push({ role: "system", content: opts.systemPrompt });
  messages.push({ role: "user", content: opts.prompt });

  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: opts.temperature ?? 0.7,
    max_tokens: opts.maxTokens ?? 3500,
    ...(opts.jsonMode ? { response_format: { type: "json_object" } } : {}),
  };

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openaiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string } }>;
  };
  if (!res.ok) {
    const err = new Error(data.error?.message || `OpenAI API HTTP ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const text = data.choices?.[0]?.message?.content?.trim() || "";
  if (!text) throw new Error("OpenAI returned an empty response.");
  return { text, provider: "openai", model };
}

export async function generateAiText(
  keys: AiKeys,
  opts: {
    prompt: string;
    systemPrompt?: string;
    jsonMode?: boolean;
    temperature?: number;
    maxTokens?: number;
  }
): Promise<{
  text: string;
  provider: ConcreteProvider;
  model: string;
  failoverUsed?: boolean;
  failoverFrom?: ConcreteProvider;
  failoverReason?: string;
}> {
  const { order, geminiKey, openaiKey } = getProviderOrder(keys, "text");
  if (order.length === 0) {
    throw new Error(
      "No Gemini or OpenAI API key found. Add them in the AI Key bar above or in worker/.env / web/.env."
    );
  }

  let firstErr: string | null = null;
  let firstProvider: ConcreteProvider | null = null;

  for (let i = 0; i < order.length; i++) {
    const p = order[i];
    try {
      const out =
        p === "gemini"
          ? await callGeminiText(geminiKey, opts)
          : await callOpenAiText(openaiKey, opts);
      if (i > 0 && firstProvider && firstErr) {
        return {
          ...out,
          failoverUsed: true,
          failoverFrom: firstProvider,
          failoverReason: firstErr,
        };
      }
      return out;
    } catch (err) {
      const rawMsg = formatFetchError(err);
      const status = (err as { status?: number })?.status;
      const safeMsg = sanitizeErr(rawMsg, geminiKey, openaiKey);
      if (i === 0 && order.length > 1 && shouldFailoverError(safeMsg, status)) {
        firstProvider = p;
        firstErr = safeMsg;
        continue;
      }
      throw new Error(
        firstProvider && firstErr
          ? `Both providers failed. ${firstProvider}: ${firstErr} | ${p}: ${safeMsg}`
          : safeMsg
      );
    }
  }

  throw new Error("All AI providers failed.");
}

// ---------------- 2. Image Generation (Primary: OpenAI → Fallback: Gemini Imagen) ----------------

async function callOpenAiImage(
  openaiKey: string,
  finalPrompt: string,
  ratio: "1:1" | "16:9" | "9:16"
): Promise<{ imageBase64: string; mimeType: string; provider: ConcreteProvider; finalPrompt: string }> {
  const model = getEnvSecret("OPENAI_IMAGE_MODEL") || "gpt-image-1";
  const isGptImage = /^gpt-image/i.test(model);
  const size = isGptImage
    ? ratio === "9:16"
      ? "1024x1536"
      : ratio === "16:9"
      ? "1536x1024"
      : "1024x1024"
    : ratio === "9:16"
    ? "1024x1792"
    : ratio === "16:9"
    ? "1792x1024"
    : "1024x1024";

  const makeRequest = async (includeResponseFormat: boolean) => {
    const body: Record<string, unknown> = {
      model,
      prompt: finalPrompt.slice(0, 3900),
      size,
      n: 1,
      ...(includeResponseFormat ? { response_format: "b64_json" } : {}),
    };
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    return { res, data };
  };

  let { res, data } = await makeRequest(!isGptImage);
  if (!res.ok && /response_format/i.test(data.error?.message || "")) {
    ({ res, data } = await makeRequest(false));
  }

  if (!res.ok) {
    const err = new Error(data.error?.message || `OpenAI image HTTP ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const b64 = data.data?.[0]?.b64_json;
  if (b64) return { imageBase64: b64, mimeType: "image/png", provider: "openai", finalPrompt };
  const imgUrl = data.data?.[0]?.url;
  if (imgUrl) {
    const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(30_000) });
    const buf = Buffer.from(await imgRes.arrayBuffer());
    return {
      imageBase64: buf.toString("base64"),
      mimeType: imgRes.headers.get("content-type") || "image/png",
      provider: "openai",
      finalPrompt,
    };
  }
  throw new Error("OpenAI did not return image data.");
}

async function callGeminiImage(
  geminiKey: string,
  finalPrompt: string,
  ratio: "1:1" | "16:9" | "9:16"
): Promise<{ imageBase64: string; mimeType: string; provider: ConcreteProvider; finalPrompt: string }> {
  const configured = getEnvSecret("GEMINI_IMAGE_MODEL");
  const aspectHint =
    ratio === "9:16" ? "vertical 9:16 portrait" : ratio === "16:9" ? "wide 16:9 landscape" : "1:1 square";

  // 1) Try Gemini native image generation models (:generateContent)
  const contentModels = configured && /^gemini/i.test(configured)
    ? [configured]
    : ["gemini-2.5-flash-image", "gemini-2.5-flash-image-preview", "gemini-2.0-flash-exp-image-generation"];

  let lastErr: (Error & { status?: number }) | null = null;

  for (const model of contentModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: `Generate a high-quality ${aspectHint} image: ${finalPrompt}` }],
          },
        ],
        generationConfig: {
          responseModalities: ["IMAGE", "TEXT"],
        },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: Array<{
        content?: {
          parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
        };
      }>;
    };
    if (!res.ok) {
      const msg = data.error?.message || `Gemini image HTTP ${res.status}`;
      const err = new Error(msg) as Error & { status?: number };
      err.status = res.status;
      lastErr = err;
      if (res.status === 404 || /not found|not supported|no longer available/i.test(msg)) {
        continue;
      }
      break;
    }
    const parts = data.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find((p) => p.inlineData?.data);
    if (imgPart?.inlineData?.data) {
      return {
        imageBase64: imgPart.inlineData.data,
        mimeType: imgPart.inlineData.mimeType || "image/png",
        provider: "gemini",
        finalPrompt,
      };
    }
  }

  // 2) Fallback: Imagen :predict endpoint (imagen-4.0 / configured)
  const predictModels = configured && /^imagen/i.test(configured)
    ? [configured]
    : ["imagen-4.0-generate-001", "imagen-4.0-fast-generate-001"];

  for (const model of predictModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(
      geminiKey
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt: finalPrompt }],
        parameters: { sampleCount: 1, aspectRatio: ratio },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
    };
    if (!res.ok) {
      const msg = data.error?.message || `Gemini Imagen HTTP ${res.status}`;
      const err = new Error(msg) as Error & { status?: number };
      err.status = res.status;
      lastErr = err;
      if (res.status === 404 || /not found|not supported|no longer available/i.test(msg)) {
        continue;
      }
      throw err;
    }
    const pred = data.predictions?.[0];
    if (pred?.bytesBase64Encoded) {
      return {
        imageBase64: pred.bytesBase64Encoded,
        mimeType: pred.mimeType || "image/png",
        provider: "gemini",
        finalPrompt,
      };
    }
  }

  throw lastErr || new Error("No available Gemini image generation model responded.");
}

async function callFreePollinationsImage(
  finalPrompt: string,
  ratio: "1:1" | "16:9" | "9:16"
): Promise<{ imageBase64: string; mimeType: string; provider: "pollinations-free"; finalPrompt: string }> {
  const width = ratio === "9:16" ? 768 : ratio === "16:9" ? 1280 : 1024;
  const height = ratio === "9:16" ? 1280 : ratio === "16:9" ? 720 : 1024;
  const seed = Math.floor(Math.random() * 1_000_000);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
    finalPrompt.slice(0, 900)
  )}?width=${width}&height=${height}&nologo=true&seed=${seed}&model=flux`;

  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(75_000),
  });
  if (!res.ok) {
    throw new Error(`Pollinations free image HTTP ${res.status}`);
  }
  const contentType = res.headers.get("content-type") || "image/jpeg";
  if (!contentType.startsWith("image/")) {
    throw new Error("Pollinations did not return an image.");
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1500) {
    throw new Error("Pollinations returned an empty image.");
  }
  return {
    imageBase64: buf.toString("base64"),
    mimeType: contentType,
    provider: "pollinations-free",
    finalPrompt,
  };
}

export async function generateAiImage(
  keys: AiKeys,
  opts: {
    prompt: string;
    aspectRatio?: "1:1" | "16:9" | "9:16";
    characterBible?: string;
  }
): Promise<{
  imageBase64: string;
  mimeType: string;
  provider: ConcreteProvider | "pollinations-free";
  finalPrompt: string;
  failoverUsed?: boolean;
  failoverFrom?: ConcreteProvider | "paid-apis";
  failoverReason?: string;
}> {
  const { order, geminiKey, openaiKey } = getProviderOrder(keys, "image");
  const ratio = opts.aspectRatio || "16:9";
  const consistencyPrefix = opts.characterBible?.trim()
    ? `Maintain strict character consistency across scenes. Character bible: ${opts.characterBible.trim()}. `
    : "";
  const finalPrompt = `${consistencyPrefix}${opts.prompt.trim()}`;

  const errors: string[] = [];

  for (let i = 0; i < order.length; i++) {
    const p = order[i];
    try {
      const out =
        p === "openai"
          ? await callOpenAiImage(openaiKey, finalPrompt, ratio)
          : await callGeminiImage(geminiKey, finalPrompt, ratio);
      if (i > 0 && errors.length > 0) {
        return {
          ...out,
          failoverUsed: true,
          failoverFrom: order[0],
          failoverReason: errors[0],
        };
      }
      return out;
    } catch (err) {
      const safeMsg = sanitizeErr(formatFetchError(err), geminiKey, openaiKey);
      errors.push(`${p}: ${safeMsg}`);
    }
  }

  // Automatic Free Fallback #3 (works immediately with $0 API credits!)
  try {
    const freeOut = await callFreePollinationsImage(finalPrompt, ratio);
    return {
      ...freeOut,
      failoverUsed: true,
      failoverFrom: "paid-apis",
      failoverReason: errors.join(" | "),
    };
  } catch (freeErr) {
    const freeMsg = formatFetchError(freeErr);
    throw new Error(
      [...errors, `free-backup: ${freeMsg}`].join(" | ")
    );
  }
}

// ---------------- 3. Voice / TTS (Primary: OpenAI TTS-1 → Gemini TTS → Free Google TTS) ----------------

function pcm16ToWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function splitTextChunks(raw: string, maxLen = 175): string[] {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const parts = clean.split(/(?<=[.!?।,])\s+/);
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (!cur) cur = p;
    else if ((cur + " " + p).length <= maxLen) cur += " " + p;
    else {
      out.push(cur);
      cur = p;
    }
  }
  if (cur) out.push(cur);
  return out.flatMap((c) => {
    if (c.length <= maxLen) return [c];
    const sliced: string[] = [];
    for (let i = 0; i < c.length; i += maxLen) sliced.push(c.slice(i, i + maxLen));
    return sliced;
  });
}

export async function generateVoiceoverTts(
  keys: AiKeys,
  opts: { text: string; voiceId?: string; useFreeOnly?: boolean }
): Promise<{
  audioBase64: string;
  mimeType: string;
  ext: string;
  provider: "openai" | "gemini" | "google-free";
  failoverUsed?: boolean;
  failoverFrom?: string;
}> {
  const voice =
    REGIONAL_VOICES.find((v) => v.id === opts.voiceId) || REGIONAL_VOICES[0];
  const clean = opts.text.trim();
  if (!clean) throw new Error("Enter text to generate voiceover audio.");

  if (!opts.useFreeOnly) {
    const { order, geminiKey, openaiKey } = getProviderOrder(keys, "tts");
    let firstProvider: string | undefined;

    for (let i = 0; i < order.length; i++) {
      const p = order[i];
      try {
        if (p === "openai" && openaiKey) {
          const res = await fetch("https://api.openai.com/v1/audio/speech", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({
              model: "tts-1",
              voice: voice.openaiVoice,
              input: clean.slice(0, 4096),
              response_format: "mp3",
            }),
            signal: AbortSignal.timeout(60_000),
          });
          if (res.ok) {
            const buf = Buffer.from(await res.arrayBuffer());
            return {
              audioBase64: buf.toString("base64"),
              mimeType: "audio/mpeg",
              ext: "mp3",
              provider: "openai",
              ...(firstProvider ? { failoverUsed: true, failoverFrom: firstProvider } : {}),
            };
          }
          firstProvider = firstProvider || "openai";
          continue;
        }

        if (p === "gemini" && geminiKey) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: clean.slice(0, 3500) }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: voice.geminiVoice },
                  },
                },
              },
            }),
            signal: AbortSignal.timeout(60_000),
          });
          if (res.ok) {
            const data = (await res.json().catch(() => ({}))) as {
              candidates?: Array<{
                content?: {
                  parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
                };
              }>;
            };
            const inline = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
            if (inline?.data) {
              const rawBuf = Buffer.from(inline.data, "base64");
              const isPcm = /pcm|l16/i.test(inline.mimeType || "");
              const finalBuf = isPcm ? pcm16ToWav(rawBuf, 24000, 1) : rawBuf;
              return {
                audioBase64: finalBuf.toString("base64"),
                mimeType: isPcm ? "audio/wav" : inline.mimeType || "audio/wav",
                ext: "wav",
                provider: "gemini",
                ...(firstProvider ? { failoverUsed: true, failoverFrom: firstProvider } : {}),
              };
            }
          }
          firstProvider = firstProvider || "gemini";
        }
      } catch {
        firstProvider = firstProvider || p;
      }
    }
  }

  // Always-available free fallback (Hindi + English + 8 regional Indian languages)
  const chunks = splitTextChunks(clean, 170).slice(0, 18);
  const buffers: Buffer[] = [];
  for (const ch of chunks) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${voice.langCode}&q=${encodeURIComponent(
      ch
    )}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 250) buffers.push(buf);
    }
  }
  if (buffers.length === 0) {
    throw new Error(
      "Could not generate voiceover from OpenAI, Gemini, or free TTS."
    );
  }
  return {
    audioBase64: Buffer.concat(buffers).toString("base64"),
    mimeType: "audio/mpeg",
    ext: "mp3",
    provider: "google-free",
    ...(!opts.useFreeOnly ? { failoverUsed: true, failoverFrom: "neural-tts" } : {}),
  };
}

// ---------------- 4. Speech-to-Text (Primary: OpenAI Whisper → Fallback: Gemini Audio) ----------------

export async function transcribeAudioWithAi(
  keys: AiKeys,
  opts: { audioBase64: string; mimeType: string; fileName: string; languageHint?: string }
): Promise<{
  text: string;
  provider: ConcreteProvider;
  failoverUsed?: boolean;
  failoverFrom?: ConcreteProvider;
  failoverReason?: string;
}> {
  const { order, geminiKey, openaiKey } = getProviderOrder(keys, "stt");
  if (order.length === 0) {
    throw new Error("No OpenAI or Gemini API key found for audio transcription.");
  }

  const audioBuf = Buffer.from(opts.audioBase64, "base64");
  let firstErr: string | null = null;
  let firstProvider: ConcreteProvider | null = null;

  for (let i = 0; i < order.length; i++) {
    const p = order[i];
    try {
      if (p === "openai") {
        const form = new FormData();
        const blob = new Blob([audioBuf], { type: opts.mimeType || "audio/mpeg" });
        form.append("file", blob, opts.fileName || "audio.mp3");
        form.append("model", "whisper-1");
        if (opts.languageHint && opts.languageHint !== "auto") {
          form.append("language", opts.languageHint);
        }
        const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${openaiKey}` },
          body: form,
          signal: AbortSignal.timeout(90_000),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
          text?: string;
        };
        if (!res.ok) {
          const err = new Error(data.error?.message || `OpenAI Whisper HTTP ${res.status}`) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }
        return {
          text: data.text?.trim() || "",
          provider: "openai",
          ...(i > 0 && firstProvider && firstErr
            ? { failoverUsed: true, failoverFrom: firstProvider, failoverReason: firstErr }
            : {}),
        };
      }

      const model = getEnvSecret("GEMINI_TEXT_MODEL") || "gemini-3.5-flash-lite";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        geminiKey
      )}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Transcribe this audio accurately with proper punctuation.${
                    opts.languageHint && opts.languageHint !== "auto"
                      ? ` Expected language: ${opts.languageHint}.`
                      : " Preserve the original spoken language (Hindi/English/regional)."
                  } Return only the transcript text.`,
                },
                {
                  inlineData: {
                    mimeType: opts.mimeType || "audio/mpeg",
                    data: opts.audioBase64,
                  },
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(90_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      if (!res.ok) {
        const err = new Error(data.error?.message || `Gemini STT HTTP ${res.status}`) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((pt) => pt.text || "")
          .join("")
          .trim() || "";
      if (!text) throw new Error("Gemini returned an empty transcript.");
      return {
        text,
        provider: "gemini",
        ...(i > 0 && firstProvider && firstErr
          ? { failoverUsed: true, failoverFrom: firstProvider, failoverReason: firstErr }
          : {}),
      };
    } catch (err) {
      const safeMsg = sanitizeErr(formatFetchError(err), geminiKey, openaiKey);
      const status = (err as { status?: number })?.status;
      if (i === 0 && order.length > 1 && shouldFailoverError(safeMsg, status)) {
        firstProvider = p;
        firstErr = safeMsg;
        continue;
      }
      throw new Error(
        firstProvider && firstErr
          ? `Both transcription providers failed. ${firstProvider}: ${firstErr} | ${p}: ${safeMsg}`
          : safeMsg
      );
    }
  }
  throw new Error("Audio transcription failed.");
}
