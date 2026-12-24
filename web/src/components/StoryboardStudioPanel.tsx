"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  Grid3X3,
  ImagePlus,
  Loader2,
  Music,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import AiKeyBar, { callAiApi, useAiKeys } from "./AiKeyBar";
import { REGIONAL_VOICES } from "@/lib/ai-constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PanelItem {
  id: string;
  file: File;
  previewUrl: string;
  storyText: string;
  prompt: string;
  durationSec: number;
  effect: "auto" | "rain" | "flicker" | "golden" | "night" | "clean";
}

export default function StoryboardStudioPanel() {
  const { keys: aiKeys, updateKeys: updateAiKeys, clearKeys: clearAiKeys } = useAiKeys();
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [aiLanguage, setAiLanguage] = useState("Hindi");
  const [aiSceneCount, setAiSceneCount] = useState(6);
  const [aiVisualStyle, setAiVisualStyle] = useState(
    "Warm cinematic 3D Pixar-inspired storybook illustration, expressive lighting"
  );
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [characterBible, setCharacterBible] = useState("");
  const [aiScenes, setAiScenes] = useState<
    Array<{
      sceneNumber?: number;
      narration?: string;
      imagePrompt?: string;
      motionPrompt?: string;
      effect?: PanelItem["effect"];
      durationSec?: number;
      generatedUrl?: string;
    }>
  >([]);

  const [panels, setPanels] = useState<PanelItem[]>([]);
  const [fullStory, setFullStory] = useState("");
  const [globalPrompt, setGlobalPrompt] = useState(
    "cinematic slow zoom in, smooth transitions"
  );
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [exportPreset, setExportPreset] = useState<
    "yt_long" | "yt_shorts" | "ig_reels" | "ig_square"
  >("yt_long");
  const [transitionSec, setTransitionSec] = useState(0.6);
  const [includeAmbientAudio, setIncludeAmbientAudio] = useState(true);
  const [enableFreeTts, setEnableFreeTts] = useState(true);
  const [ttsVoice, setTtsVoice] = useState("hi-IN-MadhurNeural");
  const [audioFile, setAudioFile] = useState<File | null>(null);

  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputName, setOutputName] = useState("storyboard-video.mp4");
  const [outputDur, setOutputDur] = useState<string | null>(null);
  const [outputVoiceover, setOutputVoiceover] = useState(false);
  const [outputEffects, setOutputEffects] = useState<string | null>(null);
  const outputRef = useRef<string | null>(null);
  const panelUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      if (outputRef.current) URL.revokeObjectURL(outputRef.current);
      for (const u of panelUrlsRef.current) URL.revokeObjectURL(u);
    };
  }, []);

  function handleAddImages(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    const added: PanelItem[] = [];
    for (const file of Array.from(files)) {
      if (panels.length + added.length >= 15) break;
      if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) continue;
      const previewUrl = URL.createObjectURL(file);
      panelUrlsRef.current.push(previewUrl);
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
        storyText: "",
        prompt: "",
        durationSec: 6,
        effect: "auto",
      });
    }
    if (added.length === 0) {
      setError("Please select PNG, JPG, or WebP storyboard images (max 12 panels).");
      return;
    }
    setPanels((prev) => [...prev, ...added]);
  }

  function splitStoryList(list: PanelItem[], rawStory: string): PanelItem[] {
    const raw = rawStory.trim();
    if (!raw || list.length === 0) return list;
    const chunks = raw
      .split(/\n{2,}|\n|(?<=[.!?।])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (chunks.length === 0) return list;

    return list.map((p, idx) => {
      if (chunks.length <= list.length) {
        return { ...p, storyText: chunks[idx] || "" };
      }
      const start = Math.floor((idx * chunks.length) / list.length);
      const end = Math.floor(((idx + 1) * chunks.length) / list.length);
      return { ...p, storyText: chunks.slice(start, end).join(" ") };
    });
  }

  function splitStoryAcrossPanels() {
    if (panels.length === 0) {
      setError("Upload your storyboard images first before splitting the story.");
      return;
    }
    if (!fullStory.trim()) {
      setError("Paste your story text first.");
      return;
    }
    setPanels((prev) => splitStoryList(prev, fullStory));
    setError(null);
  }

  async function splitGridPanel(idx: number, cols: number, rows: number) {
    const target = panels[idx];
    if (!target) return;
    setError(null);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not read image for splitting."));
        img.src = target.previewUrl;
      });
      const cellW = img.naturalWidth / cols;
      const cellH = img.naturalHeight / rows;
      // Trim 1.2% margin inside each grid cell to remove white divider borders cleanly
      const padX = cellW * 0.012;
      const padY = cellH * 0.012;
      const srcW = Math.max(10, Math.round(cellW - padX * 2));
      const srcH = Math.max(10, Math.round(cellH - padY * 2));

      const sliced: PanelItem[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const canvas = document.createElement("canvas");
          canvas.width = srcW;
          canvas.height = srcH;
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          ctx.drawImage(
            img,
            Math.round(c * cellW + padX),
            Math.round(r * cellH + padY),
            srcW,
            srcH,
            0,
            0,
            srcW,
            srcH
          );
          const blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, "image/jpeg", 0.92)
          );
          if (!blob) continue;
          const file = new File([blob], `scene-${r * cols + c + 1}.jpg`, {
            type: "image/jpeg",
          });
          const previewUrl = URL.createObjectURL(file);
          panelUrlsRef.current.push(previewUrl);
          sliced.push({
            id: `${Date.now()}-${r}-${c}-${Math.random().toString(36).slice(2, 6)}`,
            file,
            previewUrl,
            storyText: "",
            prompt: "",
            durationSec: 6,
            effect: "auto",
          });
        }
      }

      if (sliced.length === 0) {
        setError("Failed to split grid image.");
        return;
      }

      setPanels((prev) => {
        const replaced = [...prev];
        URL.revokeObjectURL(prev[idx].previewUrl);
        replaced.splice(idx, 1, ...sliced);
        const capped = replaced.slice(0, 15);
        return fullStory.trim() ? splitStoryList(capped, fullStory) : capped;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not split storyboard grid.");
    }
  }

  function movePanel(idx: number, dir: -1 | 1) {
    setPanels((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  function removePanel(idx: number) {
    setPanels((prev) => {
      const item = prev[idx];
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  }

  function updatePanel(idx: number, patch: Partial<PanelItem>) {
    setPanels((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  }

  function applyExportPreset(
    preset: "yt_long" | "yt_shorts" | "ig_reels" | "ig_square"
  ) {
    setExportPreset(preset);
    if (preset === "yt_long") setAspectRatio("16:9");
    else if (preset === "ig_square") setAspectRatio("1:1");
    else setAspectRatio("9:16");
  }

  async function handleGenerateStory() {
    if (!aiTopic.trim()) return;
    setAiBusy("story");
    setAiError(null);
    try {
      const res = await callAiApi<{ text: string }>(aiKeys, {
        action: "text_to_story",
        topic: aiTopic,
        language: aiLanguage,
        targetDurationSec: aiSceneCount * 8,
      });
      setFullStory(res.text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to generate story.");
    } finally {
      setAiBusy(null);
    }
  }

  async function handleGenerateStoryboard() {
    const src = fullStory.trim() || aiTopic.trim();
    if (!src) return;
    setAiBusy("board");
    setAiError(null);
    try {
      const res = await callAiApi<{
        storyboard?: {
          characterBible?: string;
          scenes?: typeof aiScenes;
        };
      }>(aiKeys, {
        action: "storyboard_generate",
        story: src,
        sceneCount: aiSceneCount,
        language: aiLanguage,
        visualStyle: aiVisualStyle,
      });
      if (!res.storyboard?.scenes?.length) {
        throw new Error("AI did not return scenes. Try again.");
      }
      setCharacterBible(res.storyboard.characterBible || "");
      setAiScenes(res.storyboard.scenes);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to generate storyboard.");
    } finally {
      setAiBusy(null);
    }
  }

  async function generateImageForScene(sIdx: number) {
    const sc = aiScenes[sIdx];
    if (!sc?.imagePrompt) return;
    setAiBusy(`img-${sIdx}`);
    setAiError(null);
    try {
      const res = await callAiApi<{ imageBase64: string; mimeType: string }>(aiKeys, {
        action: "image_generate",
        prompt: sc.imagePrompt,
        aspectRatio,
        characterBible,
      });
      const dataUrl = `data:${res.mimeType};base64,${res.imageBase64}`;
      setAiScenes((prev) =>
        prev.map((item, i) => (i === sIdx ? { ...item, generatedUrl: dataUrl } : item))
      );

      // Convert base64 to File and add to storyboard panels directly!
      const byteStr = atob(res.imageBase64);
      const arr = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) arr[i] = byteStr.charCodeAt(i);
      const blob = new Blob([arr], { type: res.mimeType || "image/png" });
      const file = new File([blob], `ai-scene-${sIdx + 1}.png`, {
        type: res.mimeType || "image/png",
      });
      const previewUrl = URL.createObjectURL(file);
      panelUrlsRef.current.push(previewUrl);
      const fx =
        sc.effect === "rain" ||
        sc.effect === "flicker" ||
        sc.effect === "golden" ||
        sc.effect === "night" ||
        sc.effect === "clean"
          ? sc.effect
          : "auto";
      setPanels((prev) => {
        if (prev.length >= 15) return prev;
        return [
          ...prev,
          {
            id: `ai-${Date.now()}-${sIdx}`,
            file,
            previewUrl,
            storyText: sc.narration || "",
            prompt: sc.motionPrompt || "",
            durationSec: Math.max(4, Math.min(30, Number(sc.durationSec) || 6)),
            effect: fx,
          },
        ];
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Scene image failed.");
    } finally {
      setAiBusy(null);
    }
  }

  async function handleRender(e: React.FormEvent) {
    e.preventDefault();
    if (panels.length === 0) {
      setError("Upload at least 1 storyboard image to create your video.");
      return;
    }
    if (totalSec > 210) {
      setError(
        `Total video length (${formatMmSs(totalSec)}) exceeds the 3:30 (210s) limit. Shorten panel durations or remove a panel.`
      );
      return;
    }
    setError(null);
    // Auto-distribute fullStory across panels if user pasted a script without clicking Split!
    const allEmpty = panels.every((p) => !p.storyText.trim());
    const finalPanels =
      allEmpty && fullStory.trim() ? splitStoryList(panels, fullStory) : panels;
    if (finalPanels !== panels) {
      setPanels(finalPanels);
    }
    setRendering(true);
    try {
      const form = new FormData();
      form.append(
        "metadata",
        JSON.stringify({
          aspectRatio,
          globalPrompt: globalPrompt.trim(),
          transitionSec,
          includeAmbientAudio,
          enableFreeTts,
          ttsVoice,
          scenes: finalPanels.map((p) => ({
            storyText: p.storyText,
            prompt: p.prompt,
            durationSec: p.durationSec,
            effect: p.effect,
          })),
        })
      );
      finalPanels.forEach((p, idx) => {
        form.append(`image_${idx}`, p.file);
      });
      if (audioFile) {
        form.append("audioFile", audioFile);
      }

      const res = await fetch("/api/storyboard", {
        method: "POST",
        body: form,
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "Failed to render storyboard video.");
        return;
      }

      const blob = await res.blob();
      const disp = res.headers.get("content-disposition") || "";
      const match = disp.match(/filename="?([^"]+)"?/i);
      const fname = match?.[1] || `storyboard-video-${aspectRatio.replace(":", "x")}.mp4`;
      const dur = res.headers.get("x-storyboard-duration-sec");
      const vox = res.headers.get("x-storyboard-voiceover") === "1";
      const fx = res.headers.get("x-storyboard-effects");

      if (outputRef.current) URL.revokeObjectURL(outputRef.current);
      const objUrl = URL.createObjectURL(blob);
      outputRef.current = objUrl;
      setOutputUrl(objUrl);
      setOutputName(fname);
      setOutputDur(dur);
      setOutputVoiceover(vox);
      setOutputEffects(fx);
    } catch {
      setError("Network error while rendering storyboard video.");
    } finally {
      setRendering(false);
    }
  }

  const formatMmSs = (sec: number) => {
    const s = Math.max(0, Math.round(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const totalSec = panels.reduce((a, p) => a + (Number(p.durationSec) || 6), 0);
  const overLimit = totalSec > 210;

  return (
    <div className="space-y-6">
      {/* Optional AI Story-to-Storyboard Assistant */}
      <div className="studio-card rounded-2xl border p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500">
              <Wand2 className="h-4 w-4" />
            </span>
            <div>
              <p className="studio-text text-sm font-bold">
                AI Text-to-Story, Storyboard &amp; Character Consistency Builder
              </p>
              <p className="studio-subtle text-[11px]">
                Optional — uses your Gemini or OpenAI key to write stories, lock character descriptions &amp; create scene-by-scene images.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAiOpen((v) => !v)}
          >
            {aiOpen ? "Hide AI Assistant" : "Open AI Story Builder"}
          </Button>
        </div>

        {aiOpen && (
          <div className="mt-4 space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <AiKeyBar keys={aiKeys} onChange={updateAiKeys} onClear={clearAiKeys} compact />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <Input
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Story topic (e.g., A poor boy who never gave up)"
                  className="h-9 text-xs"
                />
              </div>
              <div className="md:col-span-2">
                <select
                  value={aiLanguage}
                  onChange={(e) => setAiLanguage(e.target.value)}
                  className="studio-input h-9 w-full rounded-lg border px-2 text-xs"
                >
                  {["Hindi", "English", "Hinglish", "Marathi", "Bengali", "Tamil", "Telugu", "Gujarati", "Punjabi", "Kannada", "Malayalam", "Urdu"].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <select
                  value={aiSceneCount}
                  onChange={(e) => setAiSceneCount(Number(e.target.value))}
                  className="studio-input h-9 w-full rounded-lg border px-2 text-xs"
                >
                  {[4, 5, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>{n} scenes</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2 md:col-span-3">
                <Button
                  type="button"
                  size="sm"
                  disabled={aiBusy !== null || !aiTopic.trim()}
                  onClick={() => void handleGenerateStory()}
                  className="flex-1 bg-violet-600 text-xs text-white hover:bg-violet-500"
                >
                  {aiBusy === "story" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "1. Story"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={aiBusy !== null || (!aiTopic.trim() && !fullStory.trim())}
                  onClick={() => void handleGenerateStoryboard()}
                  className="flex-1 bg-red-600 text-xs text-white hover:bg-red-500"
                >
                  {aiBusy === "board" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "2. Scenes"}
                </Button>
              </div>
            </div>
            <Input
              value={aiVisualStyle}
              onChange={(e) => setAiVisualStyle(e.target.value)}
              placeholder="Visual art style for consistent scenes"
              className="h-8 text-xs"
            />
            {aiError && <div className="pill-err rounded-lg border p-2.5 text-xs">{aiError}</div>}

            {characterBible && (
              <div className="studio-subcard space-y-1 rounded-xl border p-3">
                <Label className="text-[11px] font-bold text-violet-500">
                  Locked Character Consistency Bible (auto-prepended to every scene image)
                </Label>
                <textarea
                  rows={2}
                  value={characterBible}
                  onChange={(e) => setCharacterBible(e.target.value)}
                  className="studio-input w-full rounded-lg border p-2 text-xs"
                />
              </div>
            )}

            {aiScenes.length > 0 && (
              <div className="space-y-2">
                {aiScenes.map((sc, sIdx) => (
                  <div
                    key={sIdx}
                    className="studio-subcard flex flex-col justify-between gap-2 rounded-xl border p-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="studio-text font-semibold">
                        Scene {sc.sceneNumber || sIdx + 1}: {sc.narration}
                      </p>
                      <p className="studio-subtle mt-0.5 line-clamp-2 text-[11px]">
                        Prompt: {sc.imagePrompt}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={sc.generatedUrl ? "outline" : "default"}
                      disabled={aiBusy !== null}
                      onClick={() => void generateImageForScene(sIdx)}
                      className="shrink-0 text-xs"
                    >
                      {aiBusy === `img-${sIdx}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : sc.generatedUrl ? (
                        "Added (Regenerate)"
                      ) : (
                        "Generate & Add Panel"
                      )}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2">
            <Film className="h-5 w-5 text-red-500" />
            Storyboard Image + Story + Prompt → Video
          </CardTitle>
          <CardDescription>
            Upload your own storyboard artwork (1–12 images), paste your story (Hindi or English),
            and describe the camera motion in the prompt field (e.g.{" "}
            <em>zoom in, zoom out, pan left, pan right, tilt up</em>). We animate your exact images
            with smooth Ken Burns motion, crossfade transitions, subtitles, and audio into a downloadable MP4.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleRender(e)} className="space-y-5">
            {/* 1. Upload Storyboard Images */}
            <div className="space-y-2">
              <Label>1. Storyboard Images (PNG / JPG / WebP · Max 15 Panels · Max 3:30 min)</Label>
              <label className="studio-subcard studio-border flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition hover:border-red-500/60">
                <ImagePlus className="h-7 w-7 text-red-500" />
                <span className="studio-text text-sm font-semibold">
                  Click to upload storyboard images ({panels.length}/15)
                </span>
                <span className="studio-subtle text-xs">
                  Select multiple panels in order — you can also reorder them below
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => handleAddImages(e.target.files)}
                />
              </label>
            </div>

            {/* 2. Full Story Text + Auto Split */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="sb-story">2. Full Story Script (Hindi / English)</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={splitStoryAcrossPanels}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  Split Story Across Panels
                </Button>
              </div>
              <textarea
                id="sb-story"
                rows={4}
                value={fullStory}
                onChange={(e) => setFullStory(e.target.value)}
                placeholder="Paste your story narration/subtitles here (Hindi or English), then click 'Split Story Across Panels' — or type directly inside each panel below…"
                className="studio-input w-full rounded-xl border p-3 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>

            {/* 3. Global Animation Prompt & Video Settings */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-6">
                <Label htmlFor="sb-prompt">3. Animation / Motion Prompt</Label>
                <Input
                  id="sb-prompt"
                  value={globalPrompt}
                  onChange={(e) => setGlobalPrompt(e.target.value)}
                  placeholder="e.g. slow zoom in, cinematic pan right, tilt up"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="sb-ratio">Export Preset</Label>
                <select
                  id="sb-ratio"
                  value={exportPreset}
                  onChange={(e) =>
                    applyExportPreset(
                      e.target.value as "yt_long" | "yt_shorts" | "ig_reels" | "ig_square"
                    )
                  }
                  className="studio-input h-10 w-full rounded-xl border px-2 text-xs"
                >
                  <option value="yt_long">YouTube Video (16:9)</option>
                  <option value="yt_shorts">YouTube Shorts (9:16)</option>
                  <option value="ig_reels">Instagram Reels (9:16)</option>
                  <option value="ig_square">Square Post (1:1)</option>
                </select>
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="sb-fade">Crossfade</Label>
                <select
                  id="sb-fade"
                  value={transitionSec}
                  onChange={(e) => setTransitionSec(Number(e.target.value))}
                  className="studio-input h-10 w-full rounded-xl border px-3 text-sm"
                >
                  <option value={0.4}>0.4s Quick</option>
                  <option value={0.6}>0.6s Smooth</option>
                  <option value={1.0}>1.0s Slow</option>
                </select>
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label className="flex items-center gap-1">
                  <Music className="h-3.5 w-3.5" />
                  Audio
                </Label>
                <label className="studio-input flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium hover:border-red-500/40">
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {audioFile ? audioFile.name : "Voice/Music"}
                  </span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>

            {!audioFile && (
              <div className="studio-subcard flex flex-wrap items-center gap-4 rounded-xl border px-3.5 py-2.5 text-xs">
                <label className="studio-text flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={enableFreeTts}
                    onChange={(e) => setEnableFreeTts(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  Free spoken voiceover (Hindi, English &amp; regional)
                </label>
                {enableFreeTts && (
                  <select
                    value={ttsVoice}
                    onChange={(e) => setTtsVoice(e.target.value)}
                    className="studio-input h-8 rounded-lg border px-2 text-xs"
                  >
                    {REGIONAL_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                )}
                <label className="studio-muted flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeAmbientAudio}
                    onChange={(e) => setIncludeAmbientAudio(e.target.checked)}
                    className="h-3.5 w-3.5 accent-red-600"
                  />
                  Soft ambient background music
                </label>
              </div>
            )}

            {/* Per-Panel Preview & Controls */}
            {panels.length > 0 && (
              <div className="space-y-3">
                <p className={`text-xs font-semibold uppercase tracking-wider ${overLimit ? "text-rose-500" : "studio-muted"}`}>
                  Storyboard Panels ({panels.length} · {formatMmSs(totalSec)} / 3:30 max
                  {overLimit ? " — too long!" : ""})
                </p>
                {panels.map((p, idx) => (
                  <div
                    key={p.id}
                    className="studio-subcard grid grid-cols-1 gap-3 rounded-2xl border p-3 sm:grid-cols-12"
                  >
                    <div className="relative overflow-hidden rounded-xl border bg-black sm:col-span-3">
                      <img
                        src={p.previewUrl}
                        alt={`Panel ${idx + 1}`}
                        className="aspect-video w-full object-cover"
                      />
                      <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="space-y-2 sm:col-span-9">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <Input
                            value={p.prompt}
                            onChange={(e) => updatePanel(idx, { prompt: e.target.value })}
                            placeholder="Motion prompt (zoom in, pan right, rain…)"
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <select
                            value={p.effect}
                            onChange={(e) =>
                              updatePanel(idx, {
                                effect: e.target.value as PanelItem["effect"],
                              })
                            }
                            className="studio-input h-8 w-full rounded-lg border px-2 text-[11px]"
                          >
                            <option value="auto">FX: Auto-Detect</option>
                            <option value="rain">FX: Falling Rain</option>
                            <option value="flicker">FX: Diya Warm Flicker</option>
                            <option value="golden">FX: Golden Embers</option>
                            <option value="night">FX: Night Bokeh</option>
                            <option value="clean">FX: Clean Cinema</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <select
                            value={p.durationSec}
                            onChange={(e) =>
                              updatePanel(idx, { durationSec: Number(e.target.value) })
                            }
                            className="studio-input h-8 w-full rounded-lg border px-2 text-xs"
                          >
                            <option value={4}>4s</option>
                            <option value={6}>6s</option>
                            <option value={8}>8s</option>
                            <option value={10}>10s</option>
                            <option value={15}>15s</option>
                            <option value={20}>20s</option>
                            <option value={30}>30s</option>
                            <option value={45}>45s</option>
                          </select>
                        </div>
                        <div className="flex items-center justify-end gap-1 sm:col-span-3">
                          <button
                            type="button"
                            onClick={() => movePanel(idx, -1)}
                            disabled={idx === 0}
                            className="studio-input rounded-md border p-1 disabled:opacity-30"
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePanel(idx, 1)}
                            disabled={idx === panels.length - 1}
                            className="studio-input rounded-md border p-1 disabled:opacity-30"
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePanel(idx)}
                            className="studio-input rounded-md border p-1 text-rose-500 hover:bg-rose-500/10"
                            title="Remove panel"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <Input
                        value={p.storyText}
                        onChange={(e) => updatePanel(idx, { storyText: e.target.value })}
                        placeholder="Subtitle / narration text shown on this panel…"
                        className="h-9 text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="studio-subtle inline-flex items-center gap-1 text-[10px]">
                          <Grid3X3 className="h-3 w-3" />
                          Grid collage? Split:
                        </span>
                        {(
                          [
                            { label: "3×2 (6 scenes)", cols: 3, rows: 2 },
                            { label: "2×2 (4 scenes)", cols: 2, rows: 2 },
                            { label: "2×3 (6 scenes)", cols: 2, rows: 3 },
                            { label: "3×1 (3)", cols: 3, rows: 1 },
                            { label: "1×3 (3)", cols: 1, rows: 3 },
                          ] as const
                        ).map((g) => (
                          <button
                            key={g.label}
                            type="button"
                            onClick={() => void splitGridPanel(idx, g.cols, g.rows)}
                            className="studio-input rounded-md border px-2 py-0.5 text-[10px] font-medium hover:border-red-500/50 hover:text-red-500"
                          >
                            {g.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="studio-subtle text-[11px]">
                Tip: Local FFmpeg animates your uploaded images with camera motion, fades, subtitles &amp; audio.
                (AI character lip-sync/video generation from a single image requires an external AI video API.)
              </p>
              <Button
                type="submit"
                disabled={rendering || panels.length === 0 || overLimit}
                className="bg-red-600 text-white hover:bg-red-500"
              >
                {rendering ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Video…
                  </>
                ) : (
                  <>
                    <Film className="h-4 w-4" />
                    Generate Animated Video
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {outputUrl && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <Download className="h-4 w-4 text-emerald-500" />
              Your Storyboard Video Is Ready{outputDur ? ` (${outputDur}s)` : ""}
              {outputVoiceover && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-500">
                  Voiceover Added
                </span>
              )}
              {outputEffects && Number(outputEffects) > 0 && (
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-500">
                  {outputEffects} FX Scene{Number(outputEffects) === 1 ? "" : "s"}
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-5 md:flex-row md:items-start">
            <video
              src={outputUrl}
              controls
              className={`rounded-2xl border bg-black shadow-xl ${
                aspectRatio === "9:16"
                  ? "aspect-[9/16] w-56 object-cover"
                  : aspectRatio === "1:1"
                  ? "aspect-square w-72 object-cover"
                  : "aspect-video w-full max-w-xl object-cover"
              }`}
            />
            <div className="space-y-3">
              <a
                href={outputUrl}
                download={outputName}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-red-600/20 hover:bg-red-500"
              >
                <Download className="h-4 w-4" />
                Download MP4 ({exportPreset === "ig_reels" ? "Instagram Reels" : exportPreset === "yt_shorts" ? "YouTube Shorts" : aspectRatio})
              </a>
              <p className="studio-muted text-xs">
                Ready to upload to YouTube or queue inside <strong>Live Stream</strong>.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
