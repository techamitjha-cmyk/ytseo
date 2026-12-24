"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Flame,
  Loader2,
  Scissors,
  Sparkles,
  Type,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  DetectedShortSegment,
  DetectShortSegmentsResult,
} from "@/lib/worker-client";

function parseTimeToSeconds(raw: string): number {
  const clean = raw.trim();
  if (!clean) return 0;
  if (/^\d+$/.test(clean)) return Number(clean);
  const parts = clean.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function formatMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export default function ShortsClipperPanel({
  initialUrl = "",
  recentVideos = [],
}: {
  initialUrl?: string;
  recentVideos?: Array<{ title: string; videoUrl: string }>;
}) {
  const [videoUrl, setVideoUrl] = useState(initialUrl);
  const [startTime, setStartTime] = useState("0:30");
  const [durationSec, setDurationSec] = useState(30);
  const [captionText, setCaptionText] = useState("");
  const [burnSubtitles, setBurnSubtitles] = useState(true);

  const [detecting, setDetecting] = useState(false);
  const [detection, setDetection] = useState<DetectShortSegmentsResult | null>(null);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);

  const [rendering, setRendering] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputName, setOutputName] = useState("youtube-short.mp4");
  const [outputSubsApplied, setOutputSubsApplied] = useState<boolean | null>(null);
  const [batchOutputs, setBatchOutputs] = useState<
    Array<{ id: string; label: string; url: string; fileName: string; durationSec: number; subsApplied: boolean }>
  >([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  const batchUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (initialUrl) setVideoUrl(initialUrl);
  }, [initialUrl]);

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      for (const u of batchUrlsRef.current) URL.revokeObjectURL(u);
    };
  }, []);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Ignore
    }
  }

  async function handleDetectHighlights() {
    setError(null);
    if (!videoUrl.trim()) {
      setError("Paste a YouTube video URL first.");
      return;
    }
    setDetecting(true);
    try {
      const res = await fetch("/api/shorts/detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoUrl: videoUrl.trim(),
          targetDurationSec: durationSec,
        }),
      });
      const data = (await res.json()) as DetectShortSegmentsResult & { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to detect best Short segments.");
        return;
      }
      setDetection(data);
      if (data.segments[0]) {
        applySegment(data.segments[0]);
      }
      if (!captionText.trim() && data.videoTitle) {
        const shortHook = data.videoTitle.split(/[|•·—–]+/)[0]?.trim().slice(0, 42) || "";
        setCaptionText(shortHook);
      }
    } catch {
      setError("Network error while analyzing video highlights.");
    } finally {
      setDetecting(false);
    }
  }

  function applySegment(seg: DetectedShortSegment) {
    setSelectedSegId(seg.id);
    setStartTime(formatMmSs(seg.startSec));
    setDurationSec(Math.min(58, Math.max(15, seg.durationSec)));
  }

  async function handleRender(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const startSec = parseTimeToSeconds(startTime);
    if (!videoUrl.trim()) {
      setError("Paste a YouTube video URL.");
      return;
    }
    setRendering(true);
    try {
      const res = await fetch("/api/shorts/clip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoUrl: videoUrl.trim(),
          startSec,
          durationSec,
          captionText: captionText.trim() || undefined,
          burnSubtitles,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "Failed to render Short clip.");
        return;
      }

      const blob = await res.blob();
      const disp = res.headers.get("content-disposition") || "";
      const match = disp.match(/filename="?([^"]+)"?/i);
      const fname = match?.[1] || `youtube-short-${startSec}s-${durationSec}s.mp4`;
      const subsApplied = res.headers.get("x-short-subtitles") === "1";

      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const objectUrl = URL.createObjectURL(blob);
      urlRef.current = objectUrl;
      setOutputUrl(objectUrl);
      setOutputName(fname);
      setOutputSubsApplied(subsApplied);
    } catch {
      setError("Network error while rendering vertical Short.");
    } finally {
      setRendering(false);
    }
  }

  async function handleBatchRenderAll() {
    if (!detection || detection.segments.length === 0) return;
    setError(null);
    setRendering(true);
    for (const u of batchUrlsRef.current) URL.revokeObjectURL(u);
    batchUrlsRef.current = [];
    setBatchOutputs([]);

    const created: Array<{
      id: string;
      label: string;
      url: string;
      fileName: string;
      durationSec: number;
      subsApplied: boolean;
    }> = [];

    try {
      for (let i = 0; i < detection.segments.length; i++) {
        const seg = detection.segments[i];
        setBatchProgress(`Rendering clip ${i + 1} of ${detection.segments.length} (${seg.label})…`);
        const res = await fetch("/api/shorts/clip", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoUrl: detection.videoUrl,
            startSec: seg.startSec,
            durationSec: seg.durationSec,
            captionText: captionText.trim() || undefined,
            burnSubtitles,
          }),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || `Clip ${i + 1} failed.`);
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        batchUrlsRef.current.push(objectUrl);
        created.push({
          id: seg.id,
          label: seg.label,
          url: objectUrl,
          fileName: `short-${i + 1}-${seg.startSec}s-${seg.durationSec}s.mp4`,
          durationSec: seg.durationSec,
          subsApplied: res.headers.get("x-short-subtitles") === "1",
        });
        setBatchOutputs([...created]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch rendering failed.");
    } finally {
      setBatchProgress(null);
      setRendering(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2">
            <Scissors className="h-5 w-5 text-red-500" />
            Shorts Repurposing Helper (Auto-Detect + 9:16 FFmpeg)
          </CardTitle>
          <CardDescription>
            Automatically find the best <strong>Most Replayed</strong> or peak 15–58s segment from a
            long video, burn an optional Hindi/English hook caption, export a{" "}
            <strong>1080×1920 vertical MP4</strong>, and get ready-to-post Short title, hashtags &amp;
            description pointing back to your main video or live stream.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={(e) => void handleRender(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-9">
                <Label htmlFor="short-video-url">YouTube Video URL</Label>
                <Input
                  id="short-video-url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  required
                />
              </div>
              <div className="flex items-end md:col-span-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={detecting || rendering}
                  onClick={() => void handleDetectHighlights()}
                  className="w-full"
                >
                  {detecting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Detecting…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 text-amber-500" />
                      Auto-Detect Best Clips
                    </>
                  )}
                </Button>
              </div>
            </div>

            {recentVideos.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="studio-subtle text-[11px]">Pick from audit:</span>
                {recentVideos.slice(0, 4).map((v) => (
                  <button
                    key={v.videoUrl}
                    type="button"
                    onClick={() => setVideoUrl(v.videoUrl)}
                    className="studio-subcard studio-muted max-w-[220px] truncate rounded-full border px-2.5 py-0.5 text-[11px] transition hover:border-red-500/40 hover:text-red-500"
                  >
                    {v.title}
                  </button>
                ))}
              </div>
            )}

            {/* Auto-detected highlight segments */}
            {detection && detection.segments.length > 0 && (
              <div className="studio-subcard space-y-2.5 rounded-2xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="studio-text flex items-center gap-1.5 text-xs font-semibold">
                    <Flame className="h-4 w-4 text-amber-500" />
                    {detection.hasHeatmap
                      ? "Top Most-Replayed Peaks Found (YouTube Audience Heatmap)"
                      : "Smart Suggested Highlight Windows"}
                  </h4>
                  <div className="flex items-center gap-2">
                    <span className="studio-subtle text-[11px]">
                      Duration: {formatMmSs(detection.durationSeconds)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={rendering}
                      onClick={() => void handleBatchRenderAll()}
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      Batch Render All {detection.segments.length}
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {detection.segments.map((seg) => {
                    const active = selectedSegId === seg.id;
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => applySegment(seg)}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-red-500 bg-red-500/10"
                            : "studio-card hover:border-red-500/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="studio-text text-xs font-semibold">{seg.label}</span>
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            {seg.score}%
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] font-semibold text-red-500">
                          {formatMmSs(seg.startSec)} → {formatMmSs(seg.endSec)} ({seg.durationSec}s)
                        </p>
                        <p className="studio-muted mt-1 text-[11px]">{seg.reason}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="short-start">Start Time (MM:SS)</Label>
                <Input
                  id="short-start"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  placeholder="0:30"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="short-duration">Duration</Label>
                <select
                  id="short-duration"
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="studio-input h-10 w-full rounded-xl border px-3 text-sm focus:border-red-500 focus:outline-none"
                >
                  <option value={15}>15 seconds</option>
                  <option value={30}>30 seconds</option>
                  <option value={45}>45 seconds</option>
                  <option value={58}>58 seconds</option>
                </select>
              </div>
              <div className="space-y-1.5 sm:col-span-4">
                <Label htmlFor="short-caption" className="flex items-center gap-1">
                  <Type className="h-3.5 w-3.5" />
                  Top Hook Caption (Optional)
                </Label>
                <Input
                  id="short-caption"
                  value={captionText}
                  onChange={(e) => setCaptionText(e.target.value)}
                  maxLength={80}
                  placeholder="e.g. हर हर महादेव 🙏"
                />
              </div>
              <div className="flex items-end sm:col-span-2">
                <Button type="submit" disabled={rendering} className="w-full">
                  {rendering ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Rendering…
                    </>
                  ) : (
                    <>
                      <Scissors className="h-4 w-4" />
                      Create Short
                    </>
                  )}
                </Button>
              </div>
            </div>

            <label className="studio-muted flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={burnSubtitles}
                onChange={(e) => setBurnSubtitles(e.target.checked)}
                className="h-3.5 w-3.5 accent-red-600"
              />
              <span>
                Auto-burn synced YouTube subtitles/captions onto the 9:16 Short (when available)
              </span>
            </label>

            {rendering && (
              <p className="studio-muted flex items-center gap-2 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
                {batchProgress ||
                  "Downloading clip segment and rendering 1080×1920 vertical MP4 via FFmpeg (~20–60s)…"}
              </p>
            )}

            {error && (
              <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </form>

          {outputUrl && (
            <div className="studio-subcard flex flex-col items-center gap-4 rounded-2xl border p-5 sm:flex-row sm:items-start">
              <video
                src={outputUrl}
                controls
                className="aspect-[9/16] w-48 rounded-xl border bg-black object-cover shadow-lg"
              />
              <div className="space-y-3 text-center sm:text-left">
                <div>
                  <h4 className="studio-text text-sm font-semibold">
                    Vertical Short Ready ({durationSec}s · 1080×1920)
                    {outputSubsApplied === true && (
                      <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-500">
                        Subtitles burned
                      </span>
                    )}
                    {outputSubsApplied === false && burnSubtitles && (
                      <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-500">
                        No captions found
                      </span>
                    )}
                  </h4>
                  <p className="studio-muted mt-0.5 text-xs">
                    Upload this as a YouTube Short and link your main video or live stream using
                    YouTube&apos;s &quot;Related Video&quot; field to funnel Shorts discovery into
                    long-form watch time.
                  </p>
                </div>
                <a
                  href={outputUrl}
                  download={outputName}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Short MP4
                </a>
              </div>
            </div>
          )}
          {batchOutputs.length > 0 && (
            <div className="space-y-3">
              <h4 className="studio-text text-sm font-semibold">
                Batch Rendered Shorts ({batchOutputs.length})
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {batchOutputs.map((clip) => (
                  <div
                    key={clip.id}
                    className="studio-subcard flex flex-col items-center gap-2.5 rounded-2xl border p-3.5"
                  >
                    <video
                      src={clip.url}
                      controls
                      className="aspect-[9/16] w-full max-w-[180px] rounded-xl border bg-black object-cover"
                    />
                    <div className="text-center">
                      <p className="studio-text text-xs font-semibold">{clip.label}</p>
                      <p className="studio-subtle text-[10px]">
                        {clip.durationSec}s · {clip.subsApplied ? "Subtitles burned" : "Clean 9:16"}
                      </p>
                    </div>
                    <a
                      href={clip.url}
                      download={clip.fileName}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ready-to-Post Short SEO Pack */}
      {detection && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-red-500" />
              Ready-to-Post Short SEO Pack (Links Back to Full Video)
            </CardTitle>
            <CardDescription>{detection.seoPack.relatedVideoTip}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <SeoCopyRow
              label="Short Title"
              value={detection.seoPack.title}
              copied={copiedKey === "short-title"}
              onCopy={() => void copyText("short-title", detection.seoPack.title)}
            />
            <SeoCopyRow
              label="Short Description + Backlink & #Hashtags"
              value={detection.seoPack.description}
              copied={copiedKey === "short-desc"}
              onCopy={() => void copyText("short-desc", detection.seoPack.description)}
            />
            <SeoCopyRow
              label="Hashtags"
              value={detection.seoPack.hashtags.join(" ")}
              copied={copiedKey === "short-tags"}
              onCopy={() =>
                void copyText("short-tags", detection.seoPack.hashtags.join(" "))
              }
            />
            {batchOutputs.length > 0 && (
            <div className="space-y-3">
              <h4 className="studio-text text-sm font-semibold">
                Batch Rendered Shorts ({batchOutputs.length})
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {batchOutputs.map((clip) => (
                  <div
                    key={clip.id}
                    className="studio-subcard flex flex-col items-center gap-2.5 rounded-2xl border p-3.5"
                  >
                    <video
                      src={clip.url}
                      controls
                      className="aspect-[9/16] w-full max-w-[180px] rounded-xl border bg-black object-cover"
                    />
                    <div className="text-center">
                      <p className="studio-text text-xs font-semibold">{clip.label}</p>
                      <p className="studio-subtle text-[10px]">
                        {clip.durationSec}s · {clip.subsApplied ? "Subtitles burned" : "Clean 9:16"}
                      </p>
                    </div>
                    <a
                      href={clip.url}
                      download={clip.fileName}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
        </Card>
      )}
    </div>
  );
}

function SeoCopyRow({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="studio-subcard rounded-xl border p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="studio-muted text-[10px] font-semibold uppercase tracking-wider">
          {label}
        </span>
        <button
          type="button"
          onClick={onCopy}
          className="studio-input inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="studio-text whitespace-pre-wrap font-sans text-xs leading-relaxed">
        {value}
      </pre>
    </div>
  );
}
