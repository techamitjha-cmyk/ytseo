import { NextRequest, NextResponse } from "next/server";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";
import {
  extractJsonFromText,
  generateAiImage,
  generateAiText,
  generateVoiceoverTts,
  getServerKeyStatus,
  transcribeAudioWithAi,
  type AiKeys,
  type AiProvider,
} from "@/lib/ai-provider";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET() {
  // Safe boolean-only status — never returns raw API key values
  return NextResponse.json(getServerKeyStatus());
}

function readKeysFromReq(req: NextRequest, bodyProvider?: unknown): AiKeys {
  const rawProvider = String(
    bodyProvider || req.headers.get("x-ai-provider") || "auto"
  ).toLowerCase();
  const provider: AiProvider =
    rawProvider === "gemini" || rawProvider === "openai" ? rawProvider : "auto";
  return {
    provider,
    geminiKey: req.headers.get("x-gemini-api-key") || undefined,
    openaiKey: req.headers.get("x-openai-api-key") || undefined,
  };
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "overview") && !canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "AI Studio access not assigned" }, { status: 403 });
  }

  if (user.role !== "ADMIN") {
    const rate = checkRateLimit(`ai:${user.id}`, 45, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `AI request limit reached. Try again in ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const keys = readKeysFromReq(req, body.provider);

    if (action === "test_connection") {
      const out = await generateAiText(keys, {
        prompt: 'Reply with exactly: {"ok":true,"status":"connected"}',
        jsonMode: true,
        maxTokens: 60,
        temperature: 0,
      });
      return NextResponse.json({
        ok: true,
        provider: out.provider,
        model: out.model,
        failoverUsed: Boolean(out.failoverUsed),
        failoverFrom: out.failoverFrom,
        message: out.failoverUsed
          ? `${out.failoverFrom} hit limit/error → auto-switched to ${out.provider === "gemini" ? "Google Gemini" : "OpenAI"} (${out.model})`
          : `Connected to ${out.provider === "gemini" ? "Google Gemini" : "OpenAI"} (${out.model})`,
      });
    }

    if (action === "social_media_creator") {
      const topic = String(body.topic || "").trim();
      if (!topic) {
        return NextResponse.json({ error: "Enter a topic, product, or video idea." }, { status: 400 });
      }
      const audience = String(body.audience || "Creators & general audience").trim();
      const tone = String(body.tone || "Engaging & Viral").trim();
      const language = String(body.language || "Hinglish").trim();
      const goal = String(body.goal || "Maximize reach, watch time & saves").trim();
      const platforms = Array.isArray(body.platforms)
        ? body.platforms.map(String).join(", ")
        : "YouTube, Instagram Reels, X/Twitter, LinkedIn, WhatsApp/Telegram";

      const res = await generateAiText(keys, {
        jsonMode: true,
        temperature: 0.8,
        systemPrompt:
          "You are a senior social-media strategist and viral short-form copywriter. Output strictly valid JSON with no markdown fences.",
        prompt: `Create a high-converting multi-platform social media content pack.
Topic: ${topic}
Audience: ${audience}
Tone: ${tone}
Language: ${language}
Goal: ${goal}
Target Platforms: ${platforms}

Return JSON with this exact schema:
{
  "hooks": ["5 scroll-stopping opening hooks"],
  "youtube": {
    "title": "SEO + CTR title under 68 chars",
    "altTitles": ["3 A/B title variants"],
    "description": "Engaging YouTube description with keywords and CTA",
    "tags": ["12 high-ranking tags"],
    "pinnedComment": "Engagement-driving pinned comment"
  },
  "instagram": {
    "reelsScript": "30-45s Reels script with [0-3s Hook], [Body], [CTA]",
    "caption": "High-retention Instagram caption",
    "carouselSlides": ["5 concise carousel slide headlines + 1-line body"],
    "hashtags": ["15 targeted hashtags starting with #"]
  },
  "twitterThread": ["5-tweet punchy thread"],
  "linkedinPost": "Structured LinkedIn post with hook, story/value, CTA",
  "whatsappStatus": "Short shareable WhatsApp/Telegram broadcast message",
  "bestPostTimes": "Best posting schedule & quick growth tip"
}`,
      });
      const parsed = extractJsonFromText<Record<string, unknown>>(res.text);
      if (!parsed) {
        return NextResponse.json({
          provider: res.provider,
          model: res.model,
          rawText: res.text,
        });
      }
      return NextResponse.json({ provider: res.provider, model: res.model, pack: parsed });
    }

    if (action === "text_generate") {
      const prompt = String(body.prompt || "").trim();
      if (!prompt) {
        return NextResponse.json({ error: "Enter a prompt to generate content." }, { status: 400 });
      }
      const contentType = String(body.contentType || "General Article").trim();
      const tone = String(body.tone || "Clear & Persuasive").trim();
      const language = String(body.language || "English").trim();
      const length = String(body.length || "Medium (400-600 words)").trim();

      const res = await generateAiText(keys, {
        temperature: 0.75,
        systemPrompt: `You are an expert ${contentType} writer. Write in ${language} with a ${tone} tone. Target length: ${length}. Use clean formatting with clear headings where helpful.`,
        prompt,
      });
      return NextResponse.json(res);
    }

    if (action === "translate") {
      const text = String(body.text || "").trim();
      const targetLanguage = String(body.targetLanguage || "Hindi").trim();
      const style = String(body.style || "Natural & fluent").trim();
      if (!text) return NextResponse.json({ error: "Enter text to translate." }, { status: 400 });

      const res = await generateAiText(keys, {
        temperature: 0.3,
        systemPrompt: `You are a professional human translator. Translate naturally into ${targetLanguage} (${style} tone). Preserve formatting and line breaks. Output only the translation.`,
        prompt: text.slice(0, 12000),
      });
      return NextResponse.json(res);
    }

    if (action === "summarize") {
      const text = String(body.text || "").trim();
      const mode = String(body.mode || "Bullets & Key Takeaways").trim();
      const language = String(body.language || "Same as input").trim();
      if (text.length < 20) {
        return NextResponse.json(
          { error: "Paste at least a sentence or upload a document to summarize." },
          { status: 400 }
        );
      }
      const res = await generateAiText(keys, {
        temperature: 0.35,
        systemPrompt: `Summarize documents accurately in ${language}. Style: ${mode}. Highlight: 1) TL;DR (2 lines), 2) Key Points, 3) Action Items / Deadlines (if any).`,
        prompt: text.slice(0, 24000),
      });
      return NextResponse.json(res);
    }

    if (action === "resume_cover_letter") {
      const fullName = String(body.fullName || "").trim();
      const role = String(body.role || "").trim();
      const experience = String(body.experience || "").trim();
      const skills = String(body.skills || "").trim();
      const jobDescription = String(body.jobDescription || "").trim();
      const docType = String(body.docType || "both");
      if (!role || (!experience && !skills)) {
        return NextResponse.json(
          { error: "Enter target job role plus your experience or skills." },
          { status: 400 }
        );
      }
      const res = await generateAiText(keys, {
        temperature: 0.55,
        systemPrompt:
          "You are an ATS resume specialist and career coach. Write crisp, quantified, modern resumes and tailored cover letters without fabricated employers or fake degrees. Clearly label sections.",
        prompt: `Create: ${docType === "resume" ? "Resume only" : docType === "cover" ? "Cover Letter only" : "Both an ATS-friendly Resume and a tailored Cover Letter"}.
Candidate Name: ${fullName || "[Your Name]"}
Target Role: ${role}
Skills: ${skills}
Experience / Projects / Education: ${experience}
Target Job Description (if provided): ${jobDescription || "Not provided"}`,
      });
      return NextResponse.json(res);
    }

    if (action === "presentation") {
      const topic = String(body.topic || "").trim();
      const slideCount = Math.max(4, Math.min(12, Number(body.slideCount || 7)));
      const audience = String(body.audience || "General").trim();
      const language = String(body.language || "English").trim();
      if (!topic) return NextResponse.json({ error: "Enter a presentation topic." }, { status: 400 });

      const res = await generateAiText(keys, {
        jsonMode: true,
        temperature: 0.65,
        systemPrompt:
          "You are a presentation designer. Return strictly valid JSON with no markdown fences.",
        prompt: `Build a ${slideCount}-slide presentation deck on "${topic}" for "${audience}" in ${language}.
Return JSON:
{
  "deckTitle": "Main title",
  "subtitle": "Subtitle",
  "slides": [
    {
      "slideNumber": 1,
      "title": "Concise slide heading",
      "bullets": ["3 to 5 crisp bullets"],
      "speakerNotes": "2 sentences presenter should say",
      "visualIdea": "Suggested graphic/image/chart"
    }
  ]
}`,
      });
      const parsed = extractJsonFromText<Record<string, unknown>>(res.text);
      if (!parsed) {
        return NextResponse.json({ provider: res.provider, model: res.model, rawText: res.text });
      }
      return NextResponse.json({ provider: res.provider, model: res.model, deck: parsed });
    }

    if (action === "text_to_story") {
      const topic = String(body.topic || "").trim();
      const language = String(body.language || "Hindi").trim();
      const style = String(body.style || "Inspirational Moral Story").trim();
      const targetSec = Math.max(20, Math.min(210, Number(body.targetDurationSec || 90)));
      if (!topic) return NextResponse.json({ error: "Enter a story topic or idea." }, { status: 400 });

      const approxWords = Math.round((targetSec / 60) * 135);
      const res = await generateAiText(keys, {
        temperature: 0.85,
        systemPrompt: `You are an acclaimed storyteller crafting emotional, visual short stories in ${language}. Write vivid scenes suitable for video narration (~${approxWords} words for ~${targetSec}s). Include a gripping opening and memorable ending.`,
        prompt: `Style: ${style}\nTopic / Prompt: ${topic}\nWrite the complete story script divided into short paragraphs (one scene per paragraph).`,
      });
      return NextResponse.json(res);
    }

    if (action === "storyboard_generate") {
      const storyOrTopic = String(body.story || body.topic || "").trim();
      const sceneCount = Math.max(3, Math.min(12, Number(body.sceneCount || 6)));
      const language = String(body.language || "Hindi").trim();
      const visualStyle = String(
        body.visualStyle || "Warm cinematic 3D Pixar-inspired storybook illustration, expressive lighting"
      ).trim();
      if (!storyOrTopic) {
        return NextResponse.json({ error: "Enter a story or topic first." }, { status: 400 });
      }

      const res = await generateAiText(keys, {
        jsonMode: true,
        temperature: 0.7,
        systemPrompt:
          "You are a film storyboard director. Output strictly valid JSON with consistent character appearance across EVERY scene prompt.",
        prompt: `Break this story/topic into exactly ${sceneCount} cinematic storyboard scenes.
Visual Style: ${visualStyle}
Narration Language: ${language}
Story / Topic:
${storyOrTopic.slice(0, 8000)}

Return JSON:
{
  "title": "Short title",
  "characterBible": "Detailed fixed description of main character(s): age, face, hair, clothing colors, props so every generated image looks consistent",
  "scenes": [
    {
      "sceneNumber": 1,
      "narration": "Short narration line in ${language}",
      "imagePrompt": "Complete English image-generation prompt repeating character visual details, setting, lighting, composition (${visualStyle})",
      "motionPrompt": "camera direction e.g. slow zoom in / pan right / tilt up",
      "effect": "auto | rain | flicker | golden | night | clean",
      "durationSec": 6
    }
  ]
}`,
      });
      const parsed = extractJsonFromText<Record<string, unknown>>(res.text);
      if (!parsed) {
        return NextResponse.json({ provider: res.provider, model: res.model, rawText: res.text });
      }
      return NextResponse.json({ provider: res.provider, model: res.model, storyboard: parsed });
    }

    if (action === "image_generate") {
      const prompt = String(body.prompt || "").trim();
      if (!prompt) return NextResponse.json({ error: "Enter an image prompt." }, { status: 400 });
      const rawRatio = String(body.aspectRatio || "16:9");
      const aspectRatio =
        rawRatio === "9:16" || rawRatio === "1:1" ? rawRatio : "16:9";
      const result = await generateAiImage(keys, {
        prompt,
        aspectRatio,
        characterBible:
          typeof body.characterBible === "string" ? body.characterBible : undefined,
      });
      return NextResponse.json(result);
    }

    if (action === "tts") {
      const text = String(body.text || "").trim();
      const result = await generateVoiceoverTts(keys, {
        text,
        voiceId: typeof body.voiceId === "string" ? body.voiceId : undefined,
        useFreeOnly: Boolean(body.useFreeOnly),
      });
      return NextResponse.json(result);
    }

    if (action === "stt") {
      const audioBase64 = String(body.audioBase64 || "");
      if (audioBase64.length < 40) {
        return NextResponse.json({ error: "Upload or record an audio clip first." }, { status: 400 });
      }
      const result = await transcribeAudioWithAi(keys, {
        audioBase64,
        mimeType: String(body.mimeType || "audio/mpeg"),
        fileName: String(body.fileName || "audio.mp3"),
        languageHint: typeof body.languageHint === "string" ? body.languageHint : undefined,
      });
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: `Unknown AI action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI request failed." },
      { status: 400 }
    );
  }
}
