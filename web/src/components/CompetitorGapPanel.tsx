"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  Loader2,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CompetitorAnalysisResult } from "@/lib/worker-client";

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return "0:00";
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${mins}:${String(s).padStart(2, "0")}`;
}

export default function CompetitorGapPanel({
  suggestedKeywords = [],
}: {
  suggestedKeywords?: string[];
}) {
  const [keyword, setKeyword] = useState("");
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompetitorAnalysisResult | null>(null);
  const [copiedGaps, setCopiedGaps] = useState(false);

  async function runSearch(query: string) {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError("Enter a keyword or topic (at least 2 characters).");
      return;
    }
    setKeyword(trimmed);
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/analytics/competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: trimmed, limit }),
      });
      const data = (await res.json()) as CompetitorAnalysisResult & { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to analyze competitors.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while analyzing YouTube competitors.");
    } finally {
      setLoading(false);
    }
  }

  async function copyGapList() {
    if (!result || result.keywordGaps.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        result.keywordGaps.map((g) => g.keyword).join(", ")
      );
      setCopiedGaps(true);
      setTimeout(() => setCopiedGaps(false), 1800);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-red-500" />
            Competitor &amp; Keyword Gap Finder
          </CardTitle>
          <CardDescription>
            Inspect the top ranking YouTube videos for any keyword, spot winning title patterns,
            and find keywords competitors use that are missing from your channel.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(keyword);
            }}
            className="grid grid-cols-1 gap-3 md:grid-cols-12"
          >
            <div className="space-y-1.5 md:col-span-8">
              <Label htmlFor="competitor-keyword">Target Keyword / Topic</Label>
              <Input
                id="competitor-keyword"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="e.g. Shiva Stotram, Hanuman Chalisa 108, Morning Bhajan"
                required
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="competitor-limit">Top Videos</Label>
              <select
                id="competitor-limit"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="studio-input h-10 w-full rounded-xl border px-3 text-sm focus:border-red-500 focus:outline-none"
              >
                <option value={5}>Top 5</option>
                <option value={10}>Top 10</option>
                <option value={15}>Top 15</option>
              </select>
            </div>
            <div className="flex items-end md:col-span-2">
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    Analyze
                  </>
                )}
              </Button>
            </div>
          </form>

          {suggestedKeywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="studio-subtle text-[11px]">Quick pick from your audit:</span>
              {suggestedKeywords.slice(0, 6).map((kw) => (
                <button
                  key={kw}
                  type="button"
                  disabled={loading}
                  onClick={() => void runSearch(kw)}
                  className="studio-subcard studio-muted rounded-full border px-2.5 py-0.5 text-[11px] transition hover:border-red-500/40 hover:text-red-500 disabled:opacity-50"
                >
                  {kw}
                </button>
              ))}
            </div>
          )}

          {loading && (
            <p className="studio-muted flex items-center gap-2 text-xs">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
              Fetching top ranking videos, tags, and view velocity from YouTube Search…
            </p>
          )}

          {error && (
            <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-5">
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="studio-card rounded-2xl border p-4">
              <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">
                Avg Views
              </p>
              <p className="studio-text mt-1 text-2xl font-bold">
                {formatCompact(result.summary.avgViews)}
              </p>
              <p className="studio-subtle text-[11px]">
                Across top {result.videos.length} results
              </p>
            </div>
            <div className="studio-card rounded-2xl border p-4">
              <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">
                Median Views / Day
              </p>
              <p className="studio-text mt-1 text-2xl font-bold">
                {formatCompact(result.summary.medianViewsPerDay)}
              </p>
              <p className="studio-subtle text-[11px]">Velocity benchmark</p>
            </div>
            <div className="studio-card rounded-2xl border p-4">
              <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">
                Avg Duration
              </p>
              <p className="studio-text mt-1 text-2xl font-bold">
                {formatDuration(result.summary.avgDurationSec)}
              </p>
              <p className="studio-subtle text-[11px]">Winning video length</p>
            </div>
            <div className="studio-card rounded-2xl border p-4">
              <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">
                Avg Title Length
              </p>
              <p className="studio-text mt-1 text-2xl font-bold">
                {result.summary.avgTitleLength} chars
              </p>
              <p className="studio-subtle text-[11px]">Target similar range</p>
            </div>
          </div>

          {/* Keyword Gaps + Title Patterns */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    Missing Keyword Gaps ({result.keywordGaps.length})
                  </CardTitle>
                  {result.keywordGaps.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void copyGapList()}
                      className="studio-subcard studio-text inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px]"
                    >
                      {copiedGaps ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy All
                        </>
                      )}
                    </button>
                  )}
                </div>
                <CardDescription>
                  Keywords appearing in multiple top-ranking videos that aren&apos;t in your latest channel audit.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {result.keywordGaps.length === 0 ? (
                  <p className="studio-muted text-xs">
                    Great coverage — no major keyword gaps found against your latest scan!
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {result.keywordGaps.map((g) => (
                      <span
                        key={g.keyword}
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300"
                      >
                        {g.keyword}
                        <span className="opacity-70">
                          ({g.count}x · {formatCompact(g.avgViews)})
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {result.topKeywords.length > 0 && (
                  <div className="studio-border mt-4 border-t pt-3">
                    <p className="studio-subtle mb-2 text-[11px] font-semibold uppercase tracking-wider">
                      All Top Competitor Keywords
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {result.topKeywords.map((kw) => (
                        <span
                          key={`all-${kw.keyword}`}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                            kw.inOwnChannel
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "studio-subcard studio-muted"
                          }`}
                        >
                          {kw.inOwnChannel ? "✓ " : ""}
                          {kw.keyword} ({kw.count})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Winning Title Patterns</CardTitle>
                <CardDescription>
                  How top ranking videos structure their titles for &quot;{result.keyword}&quot;.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {result.summary.patterns.map((p) => (
                  <div key={p.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="studio-text">{p.label}</span>
                      <span className="studio-muted font-mono text-[11px]">
                        {p.count}/{result.videos.length} ({p.pct}%)
                      </span>
                    </div>
                    <div className="studio-subcard h-2 overflow-hidden rounded-full border">
                      <div
                        className="h-full rounded-full bg-red-500 transition-all"
                        style={{ width: `${p.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Top Ranking Videos Table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Top {result.videos.length} Ranking Videos for &quot;{result.keyword}&quot;
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead>
                  <tr className="studio-border studio-muted border-b text-[11px] uppercase tracking-wider">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Video &amp; Channel</th>
                    <th className="py-2 pr-3 text-right">Views</th>
                    <th className="py-2 pr-3 text-right">Views/Day</th>
                    <th className="py-2 pr-3 text-right">Length</th>
                    <th className="py-2 text-right">Title Chars</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/80">
                  {result.videos.map((v, idx) => (
                    <tr key={v.youtubeVideoId} className="hover:bg-zinc-500/5">
                      <td className="studio-subtle py-2.5 pr-3 font-mono">{idx + 1}</td>
                      <td className="py-2.5 pr-3">
                        <a
                          href={v.videoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="studio-text inline-flex items-center gap-1 font-medium hover:text-red-500"
                        >
                          <span className="line-clamp-1">{v.title}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0" />
                        </a>
                        <div className="studio-subtle mt-0.5 text-[11px]">{v.channelName}</div>
                      </td>
                      <td className="studio-text py-2.5 pr-3 text-right font-mono">
                        {formatCompact(v.views)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-emerald-600 dark:text-emerald-400">
                        {formatCompact(v.viewsPerDay)}
                      </td>
                      <td className="studio-muted py-2.5 pr-3 text-right font-mono">
                        {formatDuration(v.durationSeconds)}
                      </td>
                      <td className="studio-muted py-2.5 text-right font-mono">
                        {v.title.length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
