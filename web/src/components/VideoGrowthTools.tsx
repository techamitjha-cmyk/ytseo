"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ListChecks,
  Radio,
  Scissors,
  Smartphone,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { VideoAuditRow } from "@/components/types";
import {
  analyzeTitleCtr,
  buildLiveSeoPreset,
  buildVideoGrowthKit,
  generateAbTitleVariants,
  LIVE_SEO_PRESET_STORAGE_KEY,
  loadAllOptimizationStates,
  OPTIMIZATION_CHECKLIST_ITEMS,
  saveVideoOptimizationState,
  type OptimizationItemId,
  type VideoOptimizationState,
} from "@/lib/seo-helpers";

function formatCompact(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${abs}`;
}

export default function VideoGrowthTools({
  video,
  onSendToClipper,
}: {
  video: VideoAuditRow;
  onSendToClipper?: (videoUrl: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"ctr" | "kit" | "tracker" | "live">("ctr");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [optState, setOptState] = useState<VideoOptimizationState>({ checked: {} });

  const effectiveTags =
    video.generatedTags.length > 0 ? video.generatedTags : video.oldTags;
  const effectiveTitle = video.suggestedTitle || video.title;

  useEffect(() => {
    const all = loadAllOptimizationStates();
    if (all[video.youtubeVideoId]) {
      setOptState(all[video.youtubeVideoId]);
    }
  }, [video.youtubeVideoId]);

  const origCtr = useMemo(
    () => analyzeTitleCtr(video.title, effectiveTags[0]),
    [video.title, effectiveTags]
  );
  const suggestedCtr = useMemo(
    () =>
      video.suggestedTitle && video.suggestedTitle !== video.title
        ? analyzeTitleCtr(video.suggestedTitle, effectiveTags[0])
        : null,
    [video.suggestedTitle, video.title, effectiveTags]
  );
  const abVariants = useMemo(
    () => generateAbTitleVariants(effectiveTitle, effectiveTags[0], effectiveTags),
    [effectiveTitle, effectiveTags]
  );
  const growthKit = useMemo(
    () =>
      buildVideoGrowthKit({
        title: effectiveTitle,
        description: video.description,
        durationSeconds: video.durationSeconds,
        tags: effectiveTags,
      }),
    [effectiveTitle, video.description, video.durationSeconds, effectiveTags]
  );
  const livePreset = useMemo(
    () => buildLiveSeoPreset({ title: effectiveTitle, tags: effectiveTags }),
    [effectiveTitle, effectiveTags]
  );

  const completedCount = OPTIMIZATION_CHECKLIST_ITEMS.filter(
    (item) => optState.checked[item.id]
  ).length;

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Ignore clipboard failure
    }
  }

  function toggleItem(id: OptimizationItemId) {
    setOptState((prev) => {
      const nextChecked = { ...prev.checked, [id]: !prev.checked[id] };
      const hasAny = Object.values(nextChecked).some(Boolean);
      const next: VideoOptimizationState = {
        checked: nextChecked,
        baselineSeoScore:
          prev.baselineSeoScore ?? (hasAny ? video.seoScore : undefined),
        baselineViews: prev.baselineViews ?? (hasAny ? video.views : undefined),
        baselineSavedAt:
          prev.baselineSavedAt ?? (hasAny ? new Date().toISOString() : undefined),
      };
      saveVideoOptimizationState(video.youtubeVideoId, next);
      return next;
    });
  }

  function resetBaseline() {
    const next: VideoOptimizationState = {
      ...optState,
      baselineSeoScore: video.seoScore,
      baselineViews: video.views,
      baselineSavedAt: new Date().toISOString(),
    };
    saveVideoOptimizationState(video.youtubeVideoId, next);
    setOptState(next);
  }

  function applyLivePreset() {
    try {
      window.localStorage.setItem(
        LIVE_SEO_PRESET_STORAGE_KEY,
        JSON.stringify({
          youtubeUrl: video.videoUrl,
          title: livePreset.title,
          tickerText: livePreset.tickerText,
          loop: true,
        })
      );
    } catch {
      // Ignore storage errors
    }
    router.push("/live-stream");
  }

  return (
    <div className="studio-border border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="studio-subcard studio-text inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:border-red-500/40"
        >
          <Sparkles className="h-3.5 w-3.5 text-red-500" />
          Growth Kit &amp; CTR Analyzer
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
              origCtr.score >= 75
                ? "bg-emerald-500/15 text-emerald-500"
                : origCtr.score >= 50
                ? "bg-amber-500/15 text-amber-500"
                : "bg-rose-500/15 text-rose-500"
            }`}
          >
            CTR {origCtr.score}
          </span>
          {completedCount > 0 && (
            <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-500">
              {completedCount}/{OPTIMIZATION_CHECKLIST_ITEMS.length} done
            </span>
          )}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {onSendToClipper && (
          <button
            type="button"
            onClick={() => onSendToClipper(video.videoUrl)}
            className="studio-subcard studio-muted inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition hover:border-red-500/40 hover:text-red-500"
          >
            <Scissors className="h-3 w-3" />
            Clip 9:16 Short
          </button>
        )}
      </div>

      {open && (
        <div className="studio-subcard mt-3 space-y-3 rounded-xl border p-3.5">
          {/* Sub-tabs */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ctr", label: "Title CTR & Mobile" },
                { id: "kit", label: "Chapters & Pinned" },
                { id: "tracker", label: `Tracker (${completedCount}/${OPTIMIZATION_CHECKLIST_ITEMS.length})` },
                { id: "live", label: "Live SEO Preset" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  activeTab === tab.id
                    ? "bg-red-600 text-white"
                    : "studio-input studio-muted border hover:opacity-90"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab 1: Title CTR & Mobile Preview */}
          {activeTab === "ctr" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="studio-card rounded-xl border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="studio-muted inline-flex items-center gap-1 text-[11px] font-semibold">
                      <Smartphone className="h-3.5 w-3.5" />
                      Current Title (Mobile ~60 chars)
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        origCtr.score >= 75
                          ? "bg-emerald-500/15 text-emerald-500"
                          : origCtr.score >= 50
                          ? "bg-amber-500/15 text-amber-500"
                          : "bg-rose-500/15 text-rose-500"
                      }`}
                    >
                      {origCtr.score}/100
                    </span>
                  </div>
                  <p className="studio-text mt-1.5 text-xs font-medium leading-snug">
                    {origCtr.mobilePreview}
                  </p>
                  <p className="studio-subtle mt-1 text-[10px]">
                    {origCtr.length} chars{" "}
                    {origCtr.truncatedOnMobile ? "· Truncates on mobile" : "· Fits fully on mobile"}
                  </p>
                </div>

                {suggestedCtr && video.suggestedTitle && (
                  <div className="studio-card rounded-xl border border-emerald-500/30 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Suggested Title Preview
                      </span>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                        {suggestedCtr.score}/100
                      </span>
                    </div>
                    <p className="studio-text mt-1.5 text-xs font-medium leading-snug">
                      {suggestedCtr.mobilePreview}
                    </p>
                    <p className="studio-subtle mt-1 text-[10px]">
                      {suggestedCtr.length} chars{" "}
                      {suggestedCtr.truncatedOnMobile ? "· Truncates on mobile" : "· Fits fully on mobile"}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {origCtr.checks.map((c) => (
                  <div
                    key={c.label}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      c.passed
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    <span className="font-semibold">
                      {c.passed ? "✓" : "!"} {c.label}:
                    </span>{" "}
                    {c.detail}
                  </div>
                ))}
              </div>

              {/* A/B Title Variants */}
              <div className="studio-border border-t pt-2.5">
                <p className="studio-muted mb-2 text-[11px] font-semibold uppercase tracking-wider">
                  A/B Test Title Variants (Scored)
                </p>
                <div className="space-y-1.5">
                  {abVariants.map((variant, i) => (
                    <div
                      key={`${variant.style}-${i}`}
                      className="studio-card flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-[11px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="studio-subtle font-semibold uppercase">
                            {variant.style}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              variant.ctr.score >= 75
                                ? "bg-emerald-500/15 text-emerald-500"
                                : variant.ctr.score >= 50
                                ? "bg-amber-500/15 text-amber-500"
                                : "bg-rose-500/15 text-rose-500"
                            }`}
                          >
                            CTR {variant.ctr.score}
                          </span>
                          <span className="studio-subtle font-mono text-[10px]">
                            {variant.title.length} chars
                          </span>
                        </div>
                        <p className="studio-text mt-0.5 font-medium">{variant.title}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyText(`ab-${i}`, variant.title)}
                        className="studio-input inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10px]"
                      >
                        {copiedKey === `ab-${i}` ? (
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
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Chapters, Pinned Comment, End-Screen & Playlist */}
          {activeTab === "kit" && (
            <div className="space-y-2.5">
              <CopyBlock
                title="Auto-Chapters / Timestamps (paste in Description)"
                value={growthKit.chapters}
                copied={copiedKey === "chapters"}
                onCopy={() => void copyText("chapters", growthKit.chapters)}
              />
              <CopyBlock
                title="Pinned Comment (boosts comments & session engagement)"
                value={growthKit.pinnedComment}
                copied={copiedKey === "pinned"}
                onCopy={() => void copyText("pinned", growthKit.pinnedComment)}
              />
              <CopyBlock
                title="End-Screen Script"
                value={growthKit.endScreenScript}
                copied={copiedKey === "end"}
                onCopy={() => void copyText("end", growthKit.endScreenScript)}
              />
              <div className="studio-card rounded-xl border p-2.5 text-[11px]">
                <span className="studio-text font-semibold">Playlist Pairing Tip: </span>
                <span className="studio-muted">{growthKit.playlistSuggestion}</span>
              </div>
            </div>
          )}

          {/* Tab 3: Before/After Optimization Tracker */}
          {activeTab === "tracker" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="studio-muted flex items-center gap-1.5 text-[11px]">
                  <ListChecks className="h-3.5 w-3.5 text-sky-500" />
                  Check off changes you apply in YouTube Studio. Baseline saves automatically.
                </p>
                <button
                  type="button"
                  onClick={resetBaseline}
                  className="studio-input rounded-md border px-2 py-1 text-[10px] font-medium hover:border-red-500/40"
                >
                  Save Current as Baseline
                </button>
              </div>

              {optState.baselineSavedAt && (
                <div className="studio-card flex flex-wrap items-center gap-4 rounded-xl border px-3 py-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-500">
                    <TrendingUp className="h-3.5 w-3.5" />
                    Before vs Now
                  </span>
                  <span className="studio-muted">
                    SEO: <strong className="studio-text">{optState.baselineSeoScore ?? video.seoScore}</strong>{" "}
                    → <strong className="studio-text">{video.seoScore}</strong>{" "}
                    ({video.seoScore - (optState.baselineSeoScore ?? video.seoScore) >= 0 ? "+" : ""}
                    {video.seoScore - (optState.baselineSeoScore ?? video.seoScore)})
                  </span>
                  <span className="studio-muted">
                    Views: <strong className="studio-text">{formatCompact(optState.baselineViews ?? video.views)}</strong>{" "}
                    → <strong className="studio-text">{formatCompact(video.views)}</strong>{" "}
                    ({video.views - (optState.baselineViews ?? video.views) >= 0 ? "+" : ""}
                    {formatCompact(video.views - (optState.baselineViews ?? video.views))})
                  </span>
                  <span className="studio-subtle">
                    Since {new Date(optState.baselineSavedAt).toLocaleDateString()}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {OPTIMIZATION_CHECKLIST_ITEMS.map((item) => {
                  const checked = Boolean(optState.checked[item.id]);
                  return (
                    <label
                      key={item.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                        checked
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "studio-card studio-muted hover:border-red-500/30"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(item.id)}
                        className="h-3.5 w-3.5 accent-emerald-600"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab 4: Live SEO Preset Builder */}
          {activeTab === "live" && (
            <div className="space-y-2.5">
              <CopyBlock
                title="Live Stream Title"
                value={livePreset.title}
                copied={copiedKey === "live-title"}
                onCopy={() => void copyText("live-title", livePreset.title)}
              />
              <CopyBlock
                title="Live Scrolling Ticker Text"
                value={livePreset.tickerText}
                copied={copiedKey === "live-ticker"}
                onCopy={() => void copyText("live-ticker", livePreset.tickerText)}
              />
              <CopyBlock
                title="Live Description (with #hashtags)"
                value={livePreset.description}
                copied={copiedKey === "live-desc"}
                onCopy={() => void copyText("live-desc", livePreset.description)}
              />
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={applyLivePreset}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
                >
                  <Radio className="h-3.5 w-3.5" />
                  Use in Live Stream Studio
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CopyBlock({
  title,
  value,
  copied,
  onCopy,
}: {
  title: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="studio-card rounded-xl border p-2.5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="studio-muted text-[10px] font-semibold uppercase tracking-wider">
          {title}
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
      <pre className="studio-text max-h-36 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed">
        {value}
      </pre>
    </div>
  );
}
