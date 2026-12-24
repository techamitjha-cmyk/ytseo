"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  Copy,
  Flame,
  Lightbulb,
  ListMusic,
  Loader2,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { VideoAuditRow } from "@/components/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildContentIdeas,
  buildSmartPlaylists,
  computeCadenceAndEngagement,
  computeOutlierVideos,
} from "@/lib/channel-strategy";

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatTotalDur(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

export default function StrategyLabPanel({
  videos,
}: {
  videos: VideoAuditRow[];
}) {
  const [autocompleteSuggestions, setAutocompleteSuggestions] = useState<string[]>([]);
  const [loadingIdeas, setLoadingIdeas] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const outliers = useMemo(() => computeOutlierVideos(videos), [videos]);
  const cadence = useMemo(() => computeCadenceAndEngagement(videos), [videos]);
  const playlists = useMemo(() => buildSmartPlaylists(videos), [videos]);
  const ideas = useMemo(
    () => buildContentIdeas({ videos, autocompleteSuggestions }),
    [videos, autocompleteSuggestions]
  );

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Ignore
    }
  }

  async function refreshAutocompleteIdeas() {
    setLoadingIdeas(true);
    try {
      const seeds = outliers.items
        .slice(0, 4)
        .map((x) => x.video.title.split(/[|•·—–]+/)[0]?.trim() || "")
        .filter((s) => s.length >= 3);
      if (seeds.length === 0) return;
      const res = await fetch("/api/analytics/content-ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seeds }),
      });
      if (res.ok) {
        const data = (await res.json()) as { suggestions?: string[] };
        if (Array.isArray(data.suggestions)) {
          setAutocompleteSuggestions(data.suggestions);
        }
      }
    } finally {
      setLoadingIdeas(false);
    }
  }

  if (videos.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="studio-muted text-sm">
            Scan a channel in the <strong>Channel Audit</strong> tab first to unlock Outlier
            detection, Content Ideas, Smart Playlists, and Cadence &amp; Engagement analysis.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* #8 Upload Cadence & Engagement Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4 text-sky-500" />
              Upload Cadence &amp; Engagement
            </CardTitle>
            <CardDescription>{cadence.consistencyLabel}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="studio-subcard rounded-xl border p-3">
                <p className="studio-subtle text-[10px] uppercase">Avg Gap</p>
                <p className="studio-text mt-1 text-lg font-bold">
                  {cadence.avgGapDays === null ? "—" : `${cadence.avgGapDays}d`}
                </p>
              </div>
              <div className="studio-subcard rounded-xl border p-3">
                <p className="studio-subtle text-[10px] uppercase">Likes / 1K</p>
                <p className="studio-text mt-1 text-lg font-bold">{cadence.avgLikesPer1k}</p>
              </div>
              <div className="studio-subcard rounded-xl border p-3">
                <p className="studio-subtle text-[10px] uppercase">Cmts / 1K</p>
                <p className="studio-text mt-1 text-lg font-bold">{cadence.avgCommentsPer1k}</p>
              </div>
            </div>

            {cadence.bestDays.length > 0 && (
              <div>
                <p className="studio-muted mb-1.5 text-[11px] font-semibold uppercase tracking-wider">
                  Best Performing Upload Days
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {cadence.bestDays.slice(0, 4).map((d, i) => (
                    <span
                      key={d.day}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        i === 0
                          ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "studio-subcard studio-muted"
                      }`}
                    >
                      {d.day}: {formatCompact(d.avgViews)} avg ({d.count})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-emerald-500" />
              Best-Performing Video Lengths
            </CardTitle>
            <CardDescription>
              See which durations average the highest views on your channel.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(() => {
              const maxAvg = Math.max(1, ...cadence.durationBuckets.map((b) => b.avgViews));
              return cadence.durationBuckets.map((b) => (
                <div key={b.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="studio-text font-medium">{b.label}</span>
                    <span className="studio-muted font-mono text-[11px]">
                      {b.count} video{b.count === 1 ? "" : "s"} · {formatCompact(b.avgViews)} avg views
                    </span>
                  </div>
                  <div className="studio-subcard h-2.5 overflow-hidden rounded-full border">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${b.count === 0 ? 0 : Math.max(6, Math.round((b.avgViews / maxAvg) * 100))}%` }}
                    />
                  </div>
                </div>
              ));
            })()}
          </CardContent>
        </Card>
      </div>

      {/* #1 Outlier & Breakout Video Finder */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Flame className="h-4 w-4 text-amber-500" />
            Outlier &amp; Breakout Video Finder
          </CardTitle>
          <CardDescription>
            Median views: <strong>{formatCompact(outliers.medianViews)}</strong> · Avg views/day:{" "}
            <strong>{formatCompact(outliers.avgViewsPerDay)}</strong> · Avg engagement:{" "}
            <strong>{outliers.avgEngagementPct}%</strong> ·{" "}
            <strong>{outliers.breakouts.length}</strong> breakout winner(s) found (2.5×+ median).
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[660px] text-left text-xs">
            <thead>
              <tr className="studio-border studio-muted border-b text-[11px] uppercase tracking-wider">
                <th className="py-2 pr-3">Tier</th>
                <th className="py-2 pr-3">Video</th>
                <th className="py-2 pr-3 text-right">Views</th>
                <th className="py-2 pr-3 text-right">vs Median</th>
                <th className="py-2 pr-3 text-right">Views/Day</th>
                <th className="py-2 text-right">Engagement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/80">
              {outliers.items.slice(0, 12).map((o) => (
                <tr key={o.video.id} className="hover:bg-zinc-500/5">
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        o.tier === "MEGA"
                          ? "bg-red-500/15 text-red-500"
                          : o.tier === "OUTLIER"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : o.tier === "STRONG"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "studio-subcard studio-subtle border"
                      }`}
                    >
                      {o.tier}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <a
                      href={o.video.videoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="studio-text inline-flex items-center gap-1 font-medium hover:text-red-500"
                    >
                      <span className="line-clamp-1">{o.video.title}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0" />
                    </a>
                  </td>
                  <td className="studio-text py-2.5 pr-3 text-right font-mono">
                    {formatCompact(o.video.views)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-bold text-amber-500">
                    {o.multiplierVsMedian}×
                  </td>
                  <td className="studio-muted py-2.5 pr-3 text-right font-mono">
                    {formatCompact(o.viewsPerDay)}
                  </td>
                  <td className="py-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">
                    {o.engagementRatePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* #4 Content Ideas & Topic Cluster Generator */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lightbulb className="h-4 w-4 text-amber-500" />
                Next 10 Content Ideas (Long / 24×7 Live / Short)
              </CardTitle>
              <CardDescription>
                Built from your winning outlier topics
                {autocompleteSuggestions.length > 0
                  ? ` + ${autocompleteSuggestions.length} live YouTube Autocomplete suggestions.`
                  : ". Click to enrich with live YouTube Autocomplete demand."}
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loadingIdeas}
              onClick={() => void refreshAutocompleteIdeas()}
            >
              {loadingIdeas ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Fetching…
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  Pull YouTube Autocomplete
                </>
              )}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {ideas.map((idea, idx) => (
              <div
                key={`${idea.title}-${idx}`}
                className="studio-subcard flex flex-col justify-between rounded-xl border p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        idea.format === "24×7 Live"
                          ? "bg-red-500/15 text-red-500"
                          : idea.format === "YouTube Short"
                          ? "bg-sky-500/15 text-sky-500"
                          : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {idea.format} · {idea.idealDuration}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(`idea-${idx}`, idea.title)}
                      className="studio-input inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px]"
                    >
                      {copiedKey === `idea-${idx}` ? (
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
                  <p className="studio-text mt-2 text-xs font-semibold">{idea.title}</p>
                </div>
                <p className="studio-muted mt-1.5 text-[11px]">{idea.reason}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* #6 Smart Playlist Builder & Session-Watch Mapper */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ListMusic className="h-4 w-4 text-red-500" />
            Smart Playlist Builder ({playlists.length} Topic Clusters)
          </CardTitle>
          <CardDescription>
            Group your videos into bingeable playlists ordered by highest-performing hook first to
            boost session watch time.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {playlists.map((pl) => (
            <div key={pl.id} className="studio-subcard space-y-2 rounded-xl border p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="studio-text text-xs font-bold">{pl.playlistTitle}</h4>
                  <p className="studio-subtle text-[11px]">
                    {pl.videos.length} video{pl.videos.length === 1 ? "" : "s"} ·{" "}
                    {formatTotalDur(pl.totalDurationSec)} total runtime
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      `pl-${pl.id}`,
                      `${pl.playlistTitle}\n\n${pl.description}\n\nRecommended Order:\n${pl.videos
                        .map((v, i) => `${i + 1}. ${v.title} (${v.videoUrl})`)
                        .join("\n")}`
                    )
                  }
                  className="studio-input inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10px]"
                >
                  {copiedKey === `pl-${pl.id}` ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy Plan
                    </>
                  )}
                </button>
              </div>
              <p className="studio-muted text-[11px]">{pl.description}</p>
              <ol className="space-y-1 text-[11px]">
                {pl.videos.slice(0, 5).map((v, i) => (
                  <li key={v.id} className="studio-text flex items-center gap-2">
                    <span className="studio-subtle font-mono">{i + 1}.</span>
                    <span className="truncate flex-1">{v.title}</span>
                    <span className="studio-subtle shrink-0 font-mono">
                      {formatCompact(v.views)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
