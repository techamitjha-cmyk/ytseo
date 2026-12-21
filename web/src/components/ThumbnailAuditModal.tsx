"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Search, Smartphone, Sparkles, X } from "lucide-react";
import type { VideoAuditRow } from "@/components/types";
import {
  analyzeThumbnailMetricsFromPixels,
  type ThumbnailAuditMetrics,
} from "@/lib/seo-helpers";
import type { CompetitorVideoItem } from "@/lib/worker-client";

export default function ThumbnailAuditModal({
  video,
  onClose,
}: {
  video: VideoAuditRow;
  onClose: () => void;
}) {
  const proxyUrl = `/api/youtube/thumbnail?videoId=${encodeURIComponent(video.youtubeVideoId)}`;
  const [metrics, setMetrics] = useState<ThumbnailAuditMetrics | null>(null);
  const [analyzing, setAnalyzing] = useState(true);
  const [thumbText, setThumbText] = useState("");

  const defaultKeyword = useMemo(() => {
    return (
      video.generatedTags[0] ||
      video.oldTags[0] ||
      video.title.split(/[|•·—–]+/)[0]?.trim() ||
      ""
    );
  }, [video]);

  const [compareKeyword, setCompareKeyword] = useState(defaultKeyword);
  const [comparing, setComparing] = useState(false);
  const [competitors, setCompetitors] = useState<CompetitorVideoItem[]>([]);
  const [compareError, setCompareError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setAnalyzing(true);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      try {
        const w = Math.min(320, img.naturalWidth || 320);
        const h = Math.max(1, Math.round(((img.naturalHeight || 180) / (img.naturalWidth || 320)) * w));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          setMetrics(analyzeThumbnailMetricsFromPixels(imageData.data, w, h));
        }
      } catch {
        setMetrics(null);
      } finally {
        setAnalyzing(false);
      }
    };
    img.onerror = () => {
      if (!cancelled) setAnalyzing(false);
    };
    img.src = proxyUrl;
    return () => {
      cancelled = true;
    };
  }, [proxyUrl]);

  const repetitionWarning = useMemo(() => {
    const cleanThumb = thumbText.trim().toLowerCase();
    if (!cleanThumb) return null;
    const titleLower = video.title.toLowerCase();
    const thumbWords = cleanThumb.split(/\s+/).filter((w) => w.length >= 3);
    if (thumbWords.length === 0) return null;
    const matched = thumbWords.filter((w) => titleLower.includes(w));
    const ratio = matched.length / thumbWords.length;
    if (ratio >= 0.7) {
      return {
        repeated: true,
        text: `High overlap (${Math.round(ratio * 100)}% of your thumbnail words repeat the title). Use a complementary 2–4 word hook instead!`,
      };
    }
    return {
      repeated: false,
      text: `Good separation (${Math.round(ratio * 100)}% overlap with title) — thumbnail & title work together for higher CTR.`,
    };
  }, [thumbText, video.title]);

  async function handleCompareTop5() {
    const kw = compareKeyword.trim();
    if (kw.length < 2) return;
    setComparing(true);
    setCompareError(null);
    try {
      const res = await fetch("/api/analytics/competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: kw, limit: 5 }),
      });
      const data = (await res.json()) as { videos?: CompetitorVideoItem[]; error?: string };
      if (!res.ok) {
        setCompareError(data.error || "Failed to load competitor thumbnails.");
        return;
      }
      setCompetitors((data.videos || []).slice(0, 5));
    } catch {
      setCompareError("Network error while fetching competitor thumbnails.");
    } finally {
      setComparing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="studio-card relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="studio-subcard studio-muted absolute right-4 top-4 rounded-full border p-1.5 hover:opacity-80"
          aria-label="Close thumbnail audit"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-8">
          <h3 className="studio-text flex items-center gap-2 text-lg font-bold">
            <Sparkles className="h-5 w-5 text-red-500" />
            Thumbnail Audit &amp; Competitor Comparison
          </h3>
          <p className="studio-muted mt-0.5 truncate text-xs">{video.title}</p>
        </div>

        {/* Previews: HD + Mobile 168x94 */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-8">
            <div className="overflow-hidden rounded-2xl border bg-black">
              <img
                src={proxyUrl}
                alt={video.title}
                className="aspect-video w-full object-cover"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="studio-subtle">1280×720 HD YouTube Feed Preview</span>
              <a
                href={`https://i.ytimg.com/vi/${video.youtubeVideoId}/maxresdefault.jpg`}
                download={`thumb-${video.youtubeVideoId}.jpg`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                <Download className="h-3.5 w-3.5" />
                Download HD
              </a>
            </div>
          </div>

          <div className="studio-subcard flex flex-col justify-between space-y-3 rounded-2xl border p-4 lg:col-span-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="studio-muted inline-flex items-center gap-1 text-xs font-semibold">
                  <Smartphone className="h-3.5 w-3.5" />
                  Mobile Size (168×94)
                </span>
                {metrics && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      metrics.score >= 75
                        ? "bg-emerald-500/15 text-emerald-500"
                        : metrics.score >= 50
                        ? "bg-amber-500/15 text-amber-500"
                        : "bg-rose-500/15 text-rose-500"
                    }`}
                  >
                    {metrics.score}/100
                  </span>
                )}
              </div>
              <div className="mt-2 inline-block overflow-hidden rounded-lg border bg-black">
                <img
                  src={proxyUrl}
                  alt="Mobile thumbnail preview"
                  style={{ width: 168, height: 94 }}
                  className="block object-cover"
                />
              </div>
              <p className="studio-subtle mt-1.5 text-[11px]">
                Can you still read the text &amp; spot the subject at this tiny phone size?
              </p>
            </div>

            {analyzing ? (
              <p className="studio-muted flex items-center gap-1.5 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
                Measuring brightness &amp; contrast…
              </p>
            ) : metrics ? (
              <div className="space-y-1.5">
                {metrics.checks.map((c) => (
                  <div
                    key={c.label}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      c.passed
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>
                        {c.passed ? "✓" : "!"} {c.label}
                      </span>
                      <span className="font-mono text-[10px]">{c.value}</span>
                    </div>
                    <p className="mt-0.5 opacity-90">{c.tip}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="studio-subtle text-[11px]">Could not compute pixel metrics.</p>
            )}
          </div>
        </div>

        {/* Title-Repetition Check */}
        <div className="studio-subcard mt-4 space-y-2 rounded-2xl border p-4">
          <label className="studio-text block text-xs font-semibold">
            Thumbnail Text vs. Title Repetition Check
          </label>
          <input
            type="text"
            value={thumbText}
            onChange={(e) => setThumbText(e.target.value)}
            placeholder="Type the words written on your thumbnail (optional)…"
            className="studio-input h-9 w-full rounded-xl border px-3 text-xs focus:border-red-500 focus:outline-none"
          />
          {repetitionWarning && (
            <p
              className={`text-[11px] font-medium ${
                repetitionWarning.repeated
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {repetitionWarning.repeated ? "⚠ " : "✓ "}
              {repetitionWarning.text}
            </p>
          )}
        </div>

        {/* Side-by-Side Comparison against Top 5 Ranking Thumbnails */}
        <div className="studio-subcard mt-4 space-y-3 rounded-2xl border p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="studio-text text-xs font-semibold">
                Side-by-Side vs. Top 5 Ranking Thumbnails
              </h4>
              <p className="studio-subtle text-[11px]">
                See how your thumbnail stands out next to competitors for the same search keyword.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={compareKeyword}
                onChange={(e) => setCompareKeyword(e.target.value)}
                placeholder="Target keyword…"
                className="studio-input h-9 w-48 rounded-xl border px-3 text-xs focus:border-red-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={comparing}
                onClick={() => void handleCompareTop5()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {comparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Compare
              </button>
            </div>
          </div>

          {compareError && (
            <p className="text-xs font-medium text-rose-500">{compareError}</p>
          )}

          {competitors.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {/* Your Thumbnail */}
              <div className="overflow-hidden rounded-xl border-2 border-red-500 p-1.5">
                <img
                  src={proxyUrl}
                  alt="Your thumbnail"
                  className="aspect-video w-full rounded-lg object-cover"
                />
                <p className="mt-1 truncate text-[10px] font-bold text-red-500">
                  YOUR VIDEO
                </p>
                <p className="studio-text line-clamp-1 text-[11px] font-medium">
                  {video.title}
                </p>
              </div>
              {competitors.map((c, idx) => (
                <div key={c.youtubeVideoId} className="studio-card overflow-hidden rounded-xl border p-1.5">
                  <img
                    src={`https://i.ytimg.com/vi/${c.youtubeVideoId}/hqdefault.jpg`}
                    alt={c.title}
                    className="aspect-video w-full rounded-lg object-cover"
                  />
                  <p className="studio-subtle mt-1 text-[10px] font-semibold">
                    #{idx + 1} · {c.channelName}
                  </p>
                  <p className="studio-text line-clamp-1 text-[11px]">{c.title}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
