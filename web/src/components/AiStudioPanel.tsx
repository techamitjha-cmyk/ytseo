"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Flame,
  Image as ImageIcon,
  Languages,
  Loader2,
  Megaphone,
  Mic,
  Presentation,
  Printer,
  Sparkles,
  Upload,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import AiKeyBar, { callAiApi, useAiKeys } from "./AiKeyBar";
import { REGIONAL_VOICES, TARGET_LANGUAGES } from "@/lib/ai-constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TabId = "social" | "text" | "image" | "voice" | "translate" | "resume" | "slides";

const TABS: { id: TabId; label: string; icon: LucideIcon; hot?: boolean }[] = [
  { id: "social", label: "Social-Media Creator", icon: Megaphone, hot: true },
  { id: "text", label: "Text & Content", icon: Sparkles },
  { id: "image", label: "AI Images", icon: ImageIcon },
  { id: "voice", label: "Voice (TTS & STT)", icon: Volume2 },
  { id: "translate", label: "Translate & Summary", icon: Languages },
  { id: "resume", label: "Resume & Cover", icon: FileText },
  { id: "slides", label: "Presentations", icon: Presentation },
];

interface SocialPack {
  hooks?: string[];
  youtube?: {
    title?: string;
    altTitles?: string[];
    description?: string;
    tags?: string[];
    pinnedComment?: string;
  };
  instagram?: {
    reelsScript?: string;
    caption?: string;
    carouselSlides?: string[];
    hashtags?: string[];
  };
  twitterThread?: string[];
  linkedinPost?: string;
  whatsappStatus?: string;
  bestPostTimes?: string;
}

interface SlideDeck {
  deckTitle?: string;
  subtitle?: string;
  slides?: Array<{
    slideNumber?: number;
    title?: string;
    bullets?: string[];
    speakerNotes?: string;
    visualIdea?: string;
  }>;
}

function downloadTextFile(name: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
      className="studio-subcard studio-text inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:border-red-500/50"
    >
      {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPrintableHtmlDeck(deck: SlideDeck): string {
  const slides = deck.slides || [];
  const sections = slides
    .map(
      (s, i) => `
      <section class="slide">
        <div class="meta">Slide ${i + 1} / ${slides.length}</div>
        <h2>${escapeHtml(s.title || "")}</h2>
        <ul>${(s.bullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>
        ${s.visualIdea ? `<div class="visual"><strong>Visual idea:</strong> ${escapeHtml(s.visualIdea)}</div>` : ""}
        ${s.speakerNotes ? `<div class="notes"><strong>Speaker notes:</strong> ${escapeHtml(s.speakerNotes)}</div>` : ""}
      </section>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(deck.deckTitle || "Presentation Deck")}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; margin: 0; background: #0f172a; color: #f8fafc; }
  .cover, .slide { min-height: 92vh; padding: 56px; box-sizing: border-box; border-bottom: 2px solid #1e293b; display: flex; flex-direction: column; justify-content: center; page-break-after: always; }
  .cover { background: linear-gradient(135deg, #1e1b4b, #0f172a 60%, #450a0a); }
  h1 { font-size: 48px; margin: 0 0 12px; }
  h2 { font-size: 34px; margin: 8px 0 24px; color: #f87171; }
  p.sub { font-size: 20px; color: #cbd5e1; max-width: 720px; }
  .meta { font-size: 13px; text-transform: uppercase; letter-spacing: 0.12em; color: #94a3b8; }
  ul { font-size: 22px; line-height: 1.65; max-width: 900px; }
  .visual, .notes { margin-top: 22px; padding: 14px 18px; border-radius: 12px; background: rgba(255,255,255,0.06); font-size: 14px; color: #e2e8f0; max-width: 900px; }
  @media print { body { background: #fff; color: #111; } .cover, .slide { background: #fff !important; min-height: 100vh; } h2 { color: #b91c1c; } p.sub, .notes, .visual { color: #334155; background: #f1f5f9; } }
</style>
</head>
<body>
  <section class="cover">
    <div class="meta">YT Stream Studio · AI Presentation</div>
    <h1>${escapeHtml(deck.deckTitle || "Presentation")}</h1>
    <p class="sub">${escapeHtml(deck.subtitle || "")}</p>
  </section>
  ${sections}
</body>
</html>`;
}

export default function AiStudioPanel() {
  const searchParams = useSearchParams();
  const { keys, updateKeys, clearKeys } = useAiKeys();
  const [activeTab, setActiveTab] = useState<TabId>("social");

  useEffect(() => {
    const raw = searchParams.get("tab");
    if (
      raw === "social" ||
      raw === "text" ||
      raw === "image" ||
      raw === "voice" ||
      raw === "translate" ||
      raw === "resume" ||
      raw === "slides"
    ) {
      setActiveTab(raw);
    }
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <AiKeyBar keys={keys} onChange={updateKeys} onClear={clearKeys} />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "border-red-500 bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md shadow-red-600/20"
                  : "studio-subcard studio-text hover:border-red-500/40"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {tab.hot && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                    active ? "bg-white/25 text-white" : "bg-red-500/15 text-red-500"
                  }`}
                >
                  <Flame className="h-2.5 w-2.5" />
                  Priority
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "social" && <SocialCreatorTab keys={keys} />}
      {activeTab === "text" && <TextGeneratorTab keys={keys} />}
      {activeTab === "image" && <ImageGeneratorTab keys={keys} />}
      {activeTab === "voice" && <VoiceAndSttTab keys={keys} />}
      {activeTab === "translate" && <TranslateAndSummarizeTab keys={keys} />}
      {activeTab === "resume" && <ResumeTab keys={keys} />}
      {activeTab === "slides" && <SlidesTab keys={keys} />}
    </div>
  );
}

/* ---------------- 1. SOCIAL MEDIA CREATOR (PRIORITY) ---------------- */

function SocialCreatorTab({ keys }: { keys: ReturnType<typeof useAiKeys>["keys"] }) {
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState("Indian & global creators");
  const [tone, setTone] = useState("Viral, punchy & trustworthy");
  const [language, setLanguage] = useState("Hinglish");
  const [goal, setGoal] = useState("Maximize clicks, watch time & shares");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pack, setPack] = useState<SocialPack | null>(null);
  const [rawText, setRawText] = useState<string | null>(null);
  const [meta, setMeta] = useState<string | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    setPack(null);
    setRawText(null);
    try {
      const res = await callAiApi<{
        pack?: SocialPack;
        rawText?: string;
        provider?: string;
        model?: string;
      }>(keys, {
        action: "social_media_creator",
        topic,
        audience,
        tone,
        language,
        goal,
      });
      setMeta(`${res.provider === "gemini" ? "Gemini" : "OpenAI"} · ${res.model || ""}`);
      if (res.pack) setPack(res.pack);
      else if (res.rawText) setRawText(res.rawText);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate social pack.");
    } finally {
      setLoading(false);
    }
  }

  const fullExport = pack ? JSON.stringify(pack, null, 2) : rawText || "";

  return (
    <div className="space-y-5">
      <Card className="border-red-500/35">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Megaphone className="h-5 w-5 text-red-500" />
                AI Social-Media Content Creator
                <span className="rounded-full bg-gradient-to-r from-red-600 to-orange-500 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  Featured
                </span>
              </CardTitle>
              <CardDescription>
                One idea → complete launch kit for YouTube, Instagram Reels &amp; Carousels, X Thread, LinkedIn &amp; WhatsApp.
              </CardDescription>
            </div>
            {meta && (
              <span className="pill-ok rounded-full border px-2.5 py-1 text-[10px] font-semibold">
                {meta}
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleGenerate(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Topic, Video Idea, Product, or Link Context</Label>
              <textarea
                rows={3}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., 5 Morning Habits That Doubled My Productivity — or — Launching a 24/7 Hanuman Chalisa Live Stream"
                className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Language</Label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="studio-input h-9 w-full rounded-lg border px-2.5 text-xs"
                >
                  {TARGET_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tone</Label>
                <Input
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Audience</Label>
                <Input
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Goal</Label>
                <Input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {error && (
              <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                disabled={loading || !topic.trim()}
                className="bg-gradient-to-r from-red-600 to-orange-500 text-white hover:opacity-95"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Multi-Platform Pack…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Complete Social Pack
                  </>
                )}
              </Button>
              {fullExport && (
                <>
                  <CopyButton text={fullExport} label="Copy All JSON" />
                  <button
                    type="button"
                    onClick={() => downloadTextFile("social-media-pack.json", fullExport, "application/json")}
                    className="studio-subcard studio-text inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-medium hover:border-red-500/50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {pack && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {pack.hooks && pack.hooks.length > 0 && (
            <ResultCard title="5 Scroll-Stopping Hooks" copyText={pack.hooks.join("\n")}>
              <ul className="space-y-1.5 text-xs">
                {pack.hooks.map((h, i) => (
                  <li key={i} className="studio-subcard rounded-lg border px-3 py-2">
                    <span className="mr-2 font-bold text-red-500">#{i + 1}</span>
                    {h}
                  </li>
                ))}
              </ul>
            </ResultCard>
          )}

          {pack.youtube && (
            <ResultCard
              title="YouTube SEO Pack"
              copyText={[
                `Title: ${pack.youtube.title || ""}`,
                `Description:\n${pack.youtube.description || ""}`,
                `Tags: ${(pack.youtube.tags || []).join(", ")}`,
                `Pinned Comment: ${pack.youtube.pinnedComment || ""}`,
              ].join("\n\n")}
            >
              <div className="space-y-2 text-xs">
                <div>
                  <span className="studio-subtle font-semibold uppercase">Title</span>
                  <p className="studio-text mt-0.5 font-semibold">{pack.youtube.title}</p>
                </div>
                {pack.youtube.altTitles && pack.youtube.altTitles.length > 0 && (
                  <div>
                    <span className="studio-subtle font-semibold uppercase">A/B Titles</span>
                    <ul className="studio-muted mt-0.5 list-disc pl-4">
                      {pack.youtube.altTitles.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <span className="studio-subtle font-semibold uppercase">Description</span>
                  <p className="studio-muted mt-0.5 whitespace-pre-wrap">{pack.youtube.description}</p>
                </div>
                <div>
                  <span className="studio-subtle font-semibold uppercase">Tags</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(pack.youtube.tags || []).map((t, i) => (
                      <span key={i} className="studio-subcard rounded-md border px-2 py-0.5 text-[10px]">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                {pack.youtube.pinnedComment && (
                  <div className="studio-subcard rounded-lg border p-2.5">
                    <span className="font-semibold text-emerald-500">Pinned Comment: </span>
                    {pack.youtube.pinnedComment}
                  </div>
                )}
              </div>
            </ResultCard>
          )}

          {pack.instagram && (
            <ResultCard
              title="Instagram Reels & Carousel"
              copyText={[
                `Reels Script:\n${pack.instagram.reelsScript || ""}`,
                `Caption:\n${pack.instagram.caption || ""}`,
                `Hashtags:\n${(pack.instagram.hashtags || []).join(" ")}`,
              ].join("\n\n")}
            >
              <div className="space-y-2 text-xs">
                <div>
                  <span className="studio-subtle font-semibold uppercase">Reels Script (30–45s)</span>
                  <p className="studio-muted mt-0.5 whitespace-pre-wrap">{pack.instagram.reelsScript}</p>
                </div>
                <div>
                  <span className="studio-subtle font-semibold uppercase">Caption</span>
                  <p className="studio-text mt-0.5 whitespace-pre-wrap">{pack.instagram.caption}</p>
                </div>
                {pack.instagram.carouselSlides && pack.instagram.carouselSlides.length > 0 && (
                  <div>
                    <span className="studio-subtle font-semibold uppercase">Carousel Slides</span>
                    <ol className="studio-muted mt-0.5 list-decimal space-y-1 pl-4">
                      {pack.instagram.carouselSlides.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}
                <p className="text-[11px] font-medium text-sky-500">
                  {(pack.instagram.hashtags || []).join(" ")}
                </p>
              </div>
            </ResultCard>
          )}

          {pack.twitterThread && pack.twitterThread.length > 0 && (
            <ResultCard
              title="X / Twitter Thread"
              copyText={pack.twitterThread.map((t, i) => `${i + 1}/ ${t}`).join("\n\n")}
            >
              <div className="space-y-2 text-xs">
                {pack.twitterThread.map((t, i) => (
                  <div key={i} className="studio-subcard rounded-lg border px-3 py-2">
                    <span className="mr-1.5 font-bold text-red-500">{i + 1}/</span>
                    {t}
                  </div>
                ))}
              </div>
            </ResultCard>
          )}

          {pack.linkedinPost && (
            <ResultCard title="LinkedIn Post" copyText={pack.linkedinPost}>
              <p className="studio-text whitespace-pre-wrap text-xs leading-relaxed">
                {pack.linkedinPost}
              </p>
            </ResultCard>
          )}

          {(pack.whatsappStatus || pack.bestPostTimes) && (
            <ResultCard
              title="WhatsApp / Telegram & Posting Tip"
              copyText={`${pack.whatsappStatus || ""}\n\n${pack.bestPostTimes || ""}`}
            >
              <div className="space-y-3 text-xs">
                {pack.whatsappStatus && (
                  <div className="studio-subcard rounded-lg border p-3 whitespace-pre-wrap">
                    {pack.whatsappStatus}
                  </div>
                )}
                {pack.bestPostTimes && (
                  <p className="studio-muted">
                    <strong className="studio-text">Schedule tip:</strong> {pack.bestPostTimes}
                  </p>
                )}
              </div>
            </ResultCard>
          )}
        </div>
      )}

      {rawText && (
        <ResultCard title="Generated Content" copyText={rawText}>
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">{rawText}</pre>
        </ResultCard>
      )}
    </div>
  );
}

/* ---------------- 2. AI TEXT & CONTENT GENERATOR ---------------- */

function TextGeneratorTab({ keys }: { keys: ReturnType<typeof useAiKeys>["keys"] }) {
  const [contentType, setContentType] = useState("YouTube Script / Blog Post");
  const [tone, setTone] = useState("Clear & Persuasive");
  const [language, setLanguage] = useState("English");
  const [length, setLength] = useState("Medium (400-600 words)");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await callAiApi<{ text: string }>(keys, {
        action: "text_generate",
        contentType,
        tone,
        language,
        length,
        prompt,
      });
      setOutput(res.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">AI Text &amp; Content Generator</CardTitle>
        <CardDescription>
          Write blogs, video scripts, ad copy, emails, captions, and SEO articles in any language.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={(e) => void run(e)} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select value={contentType} onChange={(e) => setContentType(e.target.value)} className="studio-input h-9 rounded-lg border px-2.5 text-xs">
              {["YouTube Script / Blog Post", "Ad Copy / Landing Page", "Email Newsletter", "Product Description", "Educational Guide", "Speech / Voiceover Script"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <Input value={tone} onChange={(e) => setTone(e.target.value)} placeholder="Tone" className="h-9 text-xs" />
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="studio-input h-9 rounded-lg border px-2.5 text-xs">
              {TARGET_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
            </select>
            <select value={length} onChange={(e) => setLength(e.target.value)} className="studio-input h-9 rounded-lg border px-2.5 text-xs">
              <option>Short (150-250 words)</option>
              <option>Medium (400-600 words)</option>
              <option>Long (900-1200 words)</option>
            </select>
          </div>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe what you want written..."
            className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
          />
          {error && <div className="pill-err rounded-xl border p-3 text-xs">{error}</div>}
          <Button type="submit" disabled={loading || !prompt.trim()} className="bg-red-600 text-white hover:bg-red-500">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate Content
          </Button>
        </form>

        {output && (
          <ResultCard title="Generated Text" copyText={output} downloadName="ai-content.txt">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{output}</pre>
          </ResultCard>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------- 3. AI IMAGE GENERATOR & CHARACTER CONSISTENCY ---------------- */

function ImageGeneratorTab({ keys }: { keys: ReturnType<typeof useAiKeys>["keys"] }) {
  const [characterBible, setCharacterBible] = useState("");
  const [promptsText, setPromptsText] = useState("");
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Array<{ url: string; prompt: string; provider: string }>>([]);

  async function generateImages(e: React.FormEvent) {
    e.preventDefault();
    const lines = promptsText
      .split(/\n{2,}|\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 6);
    if (lines.length === 0) return;

    setLoading(true);
    setError(null);
    const out: Array<{ url: string; prompt: string; provider: string }> = [];
    try {
      for (const prompt of lines) {
        const res = await callAiApi<{
          imageBase64: string;
          mimeType: string;
          provider: string;
        }>(keys, {
          action: "image_generate",
          prompt,
          aspectRatio,
          characterBible,
        });
        out.push({
          url: `data:${res.mimeType};base64,${res.imageBase64}`,
          prompt,
          provider: res.provider,
        });
        setResults([...out]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image generation failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">AI Image Generator (Scene-by-Scene &amp; Character Consistency)</CardTitle>
        <CardDescription>
          Lock a Character Bible description so every generated scene keeps consistent face, clothes, and style. Enter 1 prompt for a single image, or up to 6 lines for a storyboard sequence.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={(e) => void generateImages(e)} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <Label className="mb-1 block text-xs">Character Consistency Bible (Optional)</Label>
              <Input
                value={characterBible}
                onChange={(e) => setCharacterBible(e.target.value)}
                placeholder="e.g., Mohan, 12-year-old Indian boy, curly black hair, cream cotton kurta, red gamcha scarf, warm 3D Pixar style"
                className="text-xs"
              />
            </div>
            <div>
              <Label className="mb-1 block text-xs">Format</Label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as "16:9" | "9:16" | "1:1")}
                className="studio-input h-9 w-full rounded-lg border px-2.5 text-xs"
              >
                <option value="16:9">16:9 YouTube / Thumbnail</option>
                <option value="9:16">9:16 Shorts / Reels</option>
                <option value="1:1">1:1 Instagram Square</option>
              </select>
            </div>
          </div>

          <div>
            <Label className="mb-1 block text-xs">Scene Prompt(s) — 1 per line (max 6 per batch)</Label>
            <textarea
              rows={4}
              value={promptsText}
              onChange={(e) => setPromptsText(e.target.value)}
              placeholder={"Scene 1: sitting under a banyan tree at sunrise reading a book\nScene 2: walking home in heavy rain with a worn backpack\nScene 3: talking to an old sage beside a glowing clay diya"}
              className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
            />
          </div>

          {error && <div className="pill-err rounded-xl border p-3 text-xs">{error}</div>}

          <Button type="submit" disabled={loading || !promptsText.trim()} className="bg-red-600 text-white hover:bg-red-500">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
            Generate Image(s)
          </Button>
        </form>

        {results.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((r, i) => (
              <div key={i} className="studio-subcard overflow-hidden rounded-2xl border">
                <img src={r.url} alt={`Generated ${i + 1}`} className="aspect-video w-full bg-black object-contain" />
                <div className="space-y-2 p-3">
                  <p className="studio-muted line-clamp-2 text-[11px]">{r.prompt}</p>
                  <div className="flex items-center justify-between">
                    <span className="studio-subtle text-[10px] uppercase">{r.provider}</span>
                    <a
                      href={r.url}
                      download={`ai-scene-${i + 1}.png`}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------- 4. VOICE (TTS) & SPEECH-TO-TEXT (STT) ---------------- */

function VoiceAndSttTab({ keys }: { keys: ReturnType<typeof useAiKeys>["keys"] }) {
  const [ttsText, setTtsText] = useState("");
  const [voiceId, setVoiceId] = useState(REGIONAL_VOICES[0].id);
  const [useFreeOnly, setUseFreeOnly] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioExt, setAudioExt] = useState("mp3");
  const [ttsMeta, setTtsMeta] = useState<string | null>(null);
  const [ttsErr, setTtsErr] = useState<string | null>(null);

  const [sttFile, setSttFile] = useState<File | null>(null);
  const [sttLang, setSttLang] = useState("auto");
  const [sttLoading, setSttLoading] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [sttErr, setSttErr] = useState<string | null>(null);

  async function runTts(e: React.FormEvent) {
    e.preventDefault();
    setTtsLoading(true);
    setTtsErr(null);
    try {
      const res = await callAiApi<{
        audioBase64: string;
        mimeType: string;
        ext: string;
        provider: string;
      }>(keys, { action: "tts", text: ttsText, voiceId, useFreeOnly });
      setAudioUrl(`data:${res.mimeType};base64,${res.audioBase64}`);
      setAudioExt(res.ext || "mp3");
      setTtsMeta(res.provider === "google-free" ? "Free Google TTS" : `${res.provider.toUpperCase()} Neural TTS`);
    } catch (err) {
      setTtsErr(err instanceof Error ? err.message : "Voice generation failed.");
    } finally {
      setTtsLoading(false);
    }
  }

  async function runStt(e: React.FormEvent) {
    e.preventDefault();
    if (!sttFile) return;
    setSttLoading(true);
    setSttErr(null);
    try {
      const buf = await sttFile.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const res = await callAiApi<{ text: string }>(keys, {
        action: "stt",
        audioBase64: btoa(bin),
        mimeType: sttFile.type || "audio/mpeg",
        fileName: sttFile.name,
        languageHint: sttLang,
      });
      setTranscript(res.text);
    } catch (err) {
      setSttErr(err instanceof Error ? err.message : "Transcription failed.");
    } finally {
      setSttLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Volume2 className="h-4 w-4 text-emerald-500" />
            AI Voice Generator &amp; Text-to-Speech
          </CardTitle>
          <CardDescription>
            Hindi, English &amp; 8+ Indian regional languages. Automatically falls back to free TTS if no API key is entered.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void runTts(e)} className="space-y-3">
            <select
              value={voiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="studio-input h-9 w-full rounded-lg border px-2.5 text-xs"
            >
              {REGIONAL_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            <textarea
              rows={5}
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              placeholder="Paste Hindi, English, Marathi, Tamil, Bengali, Telugu, Gujarati, Punjabi or other script here..."
              className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
            />
            <label className="studio-muted flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={useFreeOnly}
                onChange={(e) => setUseFreeOnly(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              Force Free TTS (zero API cost)
            </label>
            {ttsErr && <div className="pill-err rounded-xl border p-3 text-xs">{ttsErr}</div>}
            <Button type="submit" disabled={ttsLoading || !ttsText.trim()} className="bg-emerald-600 text-white hover:bg-emerald-500">
              {ttsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
              Generate Voiceover
            </Button>
          </form>

          {audioUrl && (
            <div className="studio-subcard mt-4 space-y-2 rounded-xl border p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-500">{ttsMeta}</span>
                <a
                  href={audioUrl}
                  download={`voiceover.${audioExt}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  <Download className="h-3 w-3" />
                  Download
                </a>
              </div>
              <audio controls src={audioUrl} className="w-full" />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mic className="h-4 w-4 text-sky-500" />
            Speech-to-Text Transcriber
          </CardTitle>
          <CardDescription>
            Upload MP3, WAV, M4A, WebM, or OGG (max ~12 MB) to transcribe using OpenAI Whisper or Gemini.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void runStt(e)} className="space-y-3">
            <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-xs font-medium hover:border-red-500/50">
              <Upload className="h-4 w-4 text-red-500" />
              {sttFile ? `${sttFile.name} (${(sttFile.size / 1024 / 1024).toFixed(2)} MB)` : "Select Audio File to Transcribe"}
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => setSttFile(e.target.files?.[0] || null)}
              />
            </label>
            <select
              value={sttLang}
              onChange={(e) => setSttLang(e.target.value)}
              className="studio-input h-9 w-full rounded-lg border px-2.5 text-xs"
            >
              <option value="auto">Auto-detect language</option>
              <option value="hi">Hindi (hi)</option>
              <option value="en">English (en)</option>
              <option value="mr">Marathi (mr)</option>
              <option value="bn">Bengali (bn)</option>
              <option value="ta">Tamil (ta)</option>
              <option value="te">Telugu (te)</option>
              <option value="gu">Gujarati (gu)</option>
            </select>
            {sttErr && <div className="pill-err rounded-xl border p-3 text-xs">{sttErr}</div>}
            <Button type="submit" disabled={sttLoading || !sttFile} className="bg-sky-600 text-white hover:bg-sky-500">
              {sttLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
              Transcribe Audio
            </Button>
          </form>

          {transcript && (
            <div className="mt-4">
              <ResultCard title="Transcript" copyText={transcript} downloadName="transcript.txt">
                <p className="whitespace-pre-wrap text-xs leading-relaxed">{transcript}</p>
              </ResultCard>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- 5. TRANSLATE & DOCUMENT SUMMARIZER ---------------- */

function TranslateAndSummarizeTab({ keys }: { keys: ReturnType<typeof useAiKeys>["keys"] }) {
  const [srcText, setSrcText] = useState("");
  const [targetLang, setTargetLang] = useState("Hindi");
  const [translated, setTranslated] = useState("");
  const [tLoading, setTLoading] = useState(false);
  const [tErr, setTErr] = useState<string | null>(null);

  const [docText, setDocText] = useState("");
  const [sumMode, setSumMode] = useState("TL;DR + Key Bullets + Action Items");
  const [summary, setSummary] = useState("");
  const [sLoading, setSLoading] = useState(false);
  const [sErr, setSErr] = useState<string | null>(null);

  async function runTranslate() {
    setTLoading(true);
    setTErr(null);
    try {
      const res = await callAiApi<{ text: string }>(keys, {
        action: "translate",
        text: srcText,
        targetLanguage: targetLang,
      });
      setTranslated(res.text);
    } catch (err) {
      setTErr(err instanceof Error ? err.message : "Translation failed.");
    } finally {
      setTLoading(false);
    }
  }

  async function runSummarize() {
    setSLoading(true);
    setSErr(null);
    try {
      const res = await callAiApi<{ text: string }>(keys, {
        action: "summarize",
        text: docText,
        mode: sumMode,
      });
      setSummary(res.text);
    } catch (err) {
      setSErr(err instanceof Error ? err.message : "Summarization failed.");
    } finally {
      setSLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">AI Translation</CardTitle>
          <CardDescription>Fluent translation across Hindi, Hinglish, regional Indian &amp; global languages.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} className="studio-input h-9 w-full rounded-lg border px-2.5 text-xs">
            {TARGET_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
          </select>
          <textarea
            rows={5}
            value={srcText}
            onChange={(e) => setSrcText(e.target.value)}
            placeholder="Paste text to translate..."
            className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
          />
          {tErr && <div className="pill-err rounded-xl border p-3 text-xs">{tErr}</div>}
          <Button onClick={() => void runTranslate()} disabled={tLoading || !srcText.trim()} className="bg-red-600 text-white hover:bg-red-500">
            {tLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
            Translate
          </Button>
          {translated && (
            <ResultCard title={`Translated (${targetLang})`} copyText={translated} downloadName="translation.txt">
              <p className="whitespace-pre-wrap text-sm">{translated}</p>
            </ResultCard>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">AI Document Summarizer</CardTitle>
          <CardDescription>Paste notes or load a .txt / .md / .csv / .srt / .json file for an instant digest.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select value={sumMode} onChange={(e) => setSumMode(e.target.value)} className="studio-input h-9 flex-1 rounded-lg border px-2.5 text-xs">
              <option>TL;DR + Key Bullets + Action Items</option>
              <option>Executive Summary (1 paragraph)</option>
              <option>Study Notes &amp; Q&amp;A</option>
              <option>Hindi + English Bilingual Summary</option>
            </select>
            <label className="studio-subcard studio-text inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:border-red-500/50">
              <Upload className="h-3.5 w-3.5" />
              Load File
              <input
                type="file"
                accept=".txt,.md,.csv,.json,.srt,.log"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setDocText(await f.text());
                }}
              />
            </label>
          </div>
          <textarea
            rows={5}
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
            placeholder="Paste article, transcript, meeting notes, or document content..."
            className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
          />
          {sErr && <div className="pill-err rounded-xl border p-3 text-xs">{sErr}</div>}
          <Button onClick={() => void runSummarize()} disabled={sLoading || docText.trim().length < 20} className="bg-red-600 text-white hover:bg-red-500">
            {sLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            Summarize Document
          </Button>
          {summary && (
            <ResultCard title="Summary" copyText={summary} downloadName="summary.txt">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">{summary}</pre>
            </ResultCard>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- 6. RESUME & COVER LETTER ---------------- */

function ResumeTab({ keys }: { keys: ReturnType<typeof useAiKeys>["keys"] }) {
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("");
  const [skills, setSkills] = useState("");
  const [experience, setExperience] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [docType, setDocType] = useState<"both" | "resume" | "cover">("both");
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await callAiApi<{ text: string }>(keys, {
        action: "resume_cover_letter",
        fullName,
        role,
        skills,
        experience,
        jobDescription,
        docType,
      });
      setOutput(res.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate resume.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Resume &amp; Cover-Letter Generator</CardTitle>
        <CardDescription>ATS-friendly resume + tailored cover letter without fabricated details.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={(e) => void run(e)} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" />
            <Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Target Job Title *" />
            <select value={docType} onChange={(e) => setDocType(e.target.value as "both" | "resume" | "cover")} className="studio-input h-10 rounded-lg border px-2.5 text-xs">
              <option value="both">Both Resume &amp; Cover Letter</option>
              <option value="resume">Resume Only</option>
              <option value="cover">Cover Letter Only</option>
            </select>
          </div>
          <Input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Key Skills (comma separated)" />
          <textarea
            rows={4}
            value={experience}
            onChange={(e) => setExperience(e.target.value)}
            placeholder="Your experience, projects, achievements, and education..."
            className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
          />
          <textarea
            rows={3}
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Optional: Paste target job description for tailoring..."
            className="studio-input w-full rounded-xl border px-3 py-2 text-sm"
          />
          {error && <div className="pill-err rounded-xl border p-3 text-xs">{error}</div>}
          <Button type="submit" disabled={loading || !role.trim()} className="bg-red-600 text-white hover:bg-red-500">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            Generate Resume / Cover Letter
          </Button>
        </form>

        {output && (
          <ResultCard
            title="Generated Document"
            copyText={output}
            downloadName="resume-cover-letter.txt"
            extraAction={
              <button
                type="button"
                onClick={() => {
                  const w = window.open("", "_blank");
                  if (w) {
                    w.document.write(`<pre style="font-family:Segoe UI,sans-serif;white-space:pre-wrap;max-width:800px;margin:32px auto;line-height:1.6;">${escapeHtml(output)}</pre>`);
                    w.document.close();
                    w.print();
                  }
                }}
                className="studio-subcard studio-text inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
              >
                <Printer className="h-3 w-3" />
                Print PDF
              </button>
            }
          >
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">{output}</pre>
          </ResultCard>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------- 7. AI PRESENTATION GENERATOR ---------------- */

function SlidesTab({ keys }: { keys: ReturnType<typeof useAiKeys>["keys"] }) {
  const [topic, setTopic] = useState("");
  const [audience, setAudience] = useState("General / Team");
  const [slideCount, setSlideCount] = useState(7);
  const [language, setLanguage] = useState("English");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deck, setDeck] = useState<SlideDeck | null>(null);
  const [idx, setIdx] = useState(0);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setDeck(null);
    setIdx(0);
    try {
      const res = await callAiApi<{ deck?: SlideDeck }>(keys, {
        action: "presentation",
        topic,
        audience,
        slideCount,
        language,
      });
      if (res.deck) setDeck(res.deck);
      else setError("AI returned an unexpected format. Try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate deck.");
    } finally {
      setLoading(false);
    }
  }

  const slides = deck?.slides || [];
  const current = slides[idx];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">AI Presentation Generator</CardTitle>
        <CardDescription>Generate structured slides with speaker notes, preview interactively, and export as HTML / Print-to-PDF.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={(e) => void run(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Presentation topic (e.g., How to Grow on YouTube in 2026)" />
          </div>
          <div className="md:col-span-3">
            <Input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Audience" />
          </div>
          <div className="md:col-span-2">
            <select value={slideCount} onChange={(e) => setSlideCount(Number(e.target.value))} className="studio-input h-10 w-full rounded-lg border px-2 text-xs">
              {[5, 6, 7, 8, 10, 12].map((n) => <option key={n} value={n}>{n} slides</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="studio-input h-10 w-full rounded-lg border px-2 text-xs">
              {TARGET_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
          <div className="md:col-span-12">
            {error && <div className="pill-err mb-3 rounded-xl border p-3 text-xs">{error}</div>}
            <Button type="submit" disabled={loading || !topic.trim()} className="bg-red-600 text-white hover:bg-red-500">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Presentation className="h-4 w-4" />}
              Generate Slide Deck
            </Button>
          </div>
        </form>

        {deck && current && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="studio-text text-lg font-bold">{deck.deckTitle}</h3>
                <p className="studio-muted text-xs">{deck.subtitle}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadTextFile("presentation-deck.html", buildPrintableHtmlDeck(deck), "text/html;charset=utf-8")}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download HTML Deck
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const w = window.open("", "_blank");
                    if (w) {
                      w.document.write(buildPrintableHtmlDeck(deck));
                      w.document.close();
                      setTimeout(() => w.print(), 300);
                    }
                  }}
                  className="studio-subcard studio-text inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
              </div>
            </div>

            <div className="studio-subcard rounded-2xl border p-6 sm:p-8">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-mono font-bold text-red-500">
                  SLIDE {idx + 1} / {slides.length}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => setIdx((i) => Math.max(0, i - 1))}
                    className="studio-card rounded-lg border p-1.5 disabled:opacity-30"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx >= slides.length - 1}
                    onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
                    className="studio-card rounded-lg border p-1.5 disabled:opacity-30"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <h4 className="studio-text text-xl font-bold sm:text-2xl">{current.title}</h4>
              <ul className="studio-text mt-4 list-disc space-y-2 pl-5 text-sm">
                {(current.bullets || []).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
              {current.visualIdea && (
                <p className="studio-muted mt-5 rounded-xl border border-dashed px-3 py-2 text-xs">
                  <strong className="studio-text">Visual Idea:</strong> {current.visualIdea}
                </p>
              )}
              {current.speakerNotes && (
                <p className="studio-muted mt-2 text-xs italic">
                  <strong className="studio-text not-italic">Speaker Notes:</strong> {current.speakerNotes}
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ResultCard({
  title,
  copyText,
  downloadName,
  extraAction,
  children,
}: {
  title: string;
  copyText: string;
  downloadName?: string;
  extraAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="studio-card rounded-2xl border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="studio-text text-sm font-bold">{title}</h4>
        <div className="flex flex-wrap items-center gap-1.5">
          {extraAction}
          {downloadName && (
            <button
              type="button"
              onClick={() => downloadTextFile(downloadName, copyText)}
              className="studio-subcard studio-text inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
            >
              <Download className="h-3 w-3" />
              Save
            </button>
          )}
          <CopyButton text={copyText} />
        </div>
      </div>
      {children}
    </div>
  );
}
