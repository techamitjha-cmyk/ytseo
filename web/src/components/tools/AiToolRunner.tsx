"use client";

import { useState } from "react";
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  Mic,
  Printer,
  Sparkles,
  Upload,
  Volume2,
} from "lucide-react";
import AiKeyBar, { callAiApi, useAiKeys } from "@/components/AiKeyBar";
import { REGIONAL_VOICES, TARGET_LANGUAGES } from "@/lib/ai-constants";
import type { ToolEntry } from "@/lib/tools-catalog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function AiToolRunner({ tool }: { tool: ToolEntry }) {
  const { keys, updateKeys, clearKeys } = useAiKeys();
  const [input, setInput] = useState("");
  const [language, setLanguage] = useState("English");
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [voiceId, setVoiceId] = useState(REGIONAL_VOICES[0].id);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputText, setOutputText] = useState("");
  const [outputImg, setOutputImg] = useState<string | null>(null);
  const [imgProvider, setImgProvider] = useState<string | null>(null);
  const [outputAudio, setOutputAudio] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOutputText("");
    setOutputImg(null);
    setOutputAudio(null);

    try {
      if (tool.mode === "ai_image") {
        const res = await callAiApi<{
          imageBase64: string;
          mimeType: string;
          provider?: string;
          failoverUsed?: boolean;
        }>(keys, {
          action: "image_generate",
          prompt: `${tool.title}: ${input}`,
          aspectRatio,
        });
        setOutputImg(`data:${res.mimeType};base64,${res.imageBase64}`);
        setImgProvider(
          res.provider === "pollinations-free"
            ? "Free Backup (Pollinations Flux) — OpenAI/Gemini had no image credits"
            : `${(res.provider || "").toUpperCase()}${res.failoverUsed ? " (Auto-Failover)" : ""}`
        );
        return;
      }

      if (tool.mode === "ai_tts") {
        const res = await callAiApi<{ audioBase64: string; mimeType: string }>(keys, {
          action: "tts",
          text: input,
          voiceId,
        });
        setOutputAudio(`data:${res.mimeType};base64,${res.audioBase64}`);
        return;
      }

      if (tool.mode === "ai_stt") {
        if (!audioFile) throw new Error("Upload an audio file first.");
        const buf = await audioFile.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        const res = await callAiApi<{ text: string }>(keys, {
          action: "stt",
          audioBase64: btoa(bin),
          mimeType: audioFile.type || "audio/mpeg",
          fileName: audioFile.name,
        });
        setOutputText(res.text);
        return;
      }

      const systemHint =
        tool.mode === "workflow_note"
          ? `Create a detailed, production-ready prompt, script, and step-by-step workflow for "${tool.title}".`
          : tool.aiSystem || `You are an expert tool performing: ${tool.title}.`;

      const res = await callAiApi<{ text: string }>(keys, {
        action: "text_generate",
        contentType: tool.title,
        language,
        tone: "Clear, expert & actionable",
        length: tool.mode === "ai_agent" ? "Long (detailed multi-step plan)" : "Medium (400-700 words)",
        prompt: `${systemHint}\n\nLanguage: ${language}\nUser Request:\n${input}`,
      });
      setOutputText(res.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run tool.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {tool.mode !== "ai_tts" && <AiKeyBar keys={keys} onChange={updateKeys} onClear={clearKeys} compact />}

      {tool.externalNote && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>External specialty API note:</strong> {tool.externalNote}
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {tool.mode === "ai_agent" ? <Bot className="h-4 w-4 text-violet-500" /> :
             tool.mode === "ai_image" ? <ImageIcon className="h-4 w-4 text-pink-500" /> :
             tool.mode === "ai_tts" ? <Volume2 className="h-4 w-4 text-emerald-500" /> :
             tool.mode === "ai_stt" ? <Mic className="h-4 w-4 text-sky-500" /> :
             <Sparkles className="h-4 w-4 text-red-500" />}
            {tool.title}
          </CardTitle>
          <CardDescription>{tool.desc}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleRun(e)} className="space-y-3">
            {tool.mode === "ai_stt" ? (
              <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-xs font-medium">
                <Upload className="h-4 w-4 text-sky-500" />
                {audioFile ? audioFile.name : "Upload Audio File (MP3, WAV, M4A, WebM)"}
                <input type="file" accept="audio/*" className="hidden" onChange={(e) => setAudioFile(e.target.files?.[0] || null)} />
              </label>
            ) : (
              <textarea
                rows={tool.mode === "ai_tts" ? 5 : 4}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Enter your prompt, topic, or text for ${tool.title}...`}
                className="studio-input w-full rounded-xl border p-3 text-sm"
              />
            )}

            <div className="flex flex-wrap items-center gap-3">
              {tool.mode === "ai_image" && (
                <select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as typeof aspectRatio)} className="studio-input h-9 rounded-lg border px-2.5 text-xs">
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Shorts/Reels</option>
                  <option value="1:1">1:1 Square</option>
                </select>
              )}
              {tool.mode === "ai_tts" && (
                <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className="studio-input h-9 rounded-lg border px-2.5 text-xs">
                  {REGIONAL_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
              )}
              {tool.mode !== "ai_image" && tool.mode !== "ai_tts" && tool.mode !== "ai_stt" && (
                <select value={language} onChange={(e) => setLanguage(e.target.value)} className="studio-input h-9 rounded-lg border px-2.5 text-xs">
                  {TARGET_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                </select>
              )}
              <Button type="submit" disabled={loading || (tool.mode === "ai_stt" ? !audioFile : !input.trim())} className="bg-red-600 text-white hover:bg-red-500">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {tool.mode === "ai_agent" ? "Run AI Agent" : tool.mode === "ai_image" ? "Generate Image" : tool.mode === "ai_tts" ? "Generate Voice" : tool.mode === "ai_stt" ? "Transcribe" : "Generate"}
              </Button>
            </div>
            {error && <div className="pill-err rounded-xl border p-3 text-xs">{error}</div>}
          </form>
        </CardContent>
      </Card>

      {outputImg && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-5">
            {imgProvider && (
              <span className="pill-ok rounded-full border px-3 py-1 text-[11px] font-semibold">
                {imgProvider}
              </span>
            )}
            <img src={outputImg} alt={tool.title} className="max-h-96 rounded-2xl border bg-black object-contain" />
            <a href={outputImg} download={`${tool.slug}.png`} className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white"><Download className="h-3.5 w-3.5" />Download PNG</a>
          </CardContent>
        </Card>
      )}

      {outputAudio && (
        <Card>
          <CardContent className="space-y-3 p-5">
            <audio controls src={outputAudio} className="w-full" />
            <a href={outputAudio} download={`${tool.slug}.mp3`} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"><Download className="h-3.5 w-3.5" />Download Audio</a>
          </CardContent>
        </Card>
      )}

      {outputText && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm">Result</CardTitle>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(outputText); setCopied(true); setTimeout(() => setCopied(false), 1400); }}>
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => {
                  const blob = new Blob([outputText], { type: "text/plain;charset=utf-8" });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement("a"); a.href = u; a.download = `${tool.slug}.txt`; a.click();
                  setTimeout(() => URL.revokeObjectURL(u), 1000);
                }}><Download className="h-3.5 w-3.5" />Save</Button>
                <Button size="sm" variant="outline" onClick={() => {
                  const w = window.open("", "_blank");
                  if (w) { w.document.write(`<pre style="font-family:Segoe UI,sans-serif;white-space:pre-wrap;max-width:780px;margin:28px auto;line-height:1.6">${outputText.replace(/</g, "&lt;")}</pre>`); w.document.close(); w.print(); }
                }}><Printer className="h-3.5 w-3.5" />PDF</Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <pre className="studio-subcard whitespace-pre-wrap rounded-xl border p-4 font-sans text-sm leading-relaxed">{outputText}</pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
