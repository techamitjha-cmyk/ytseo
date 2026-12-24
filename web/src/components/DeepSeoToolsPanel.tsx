"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  FileText,
  Loader2,
  MessageSquare,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { VideoAuditRow } from "@/components/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loadRankHistory,
  saveRankEntry,
  type StoredRankRecord,
} from "@/lib/channel-strategy";
import type {
  CommentMineResult,
  KeywordRankCheckItem,
  TranscriptSeoResult,
} from "@/lib/worker-client";

export default function DeepSeoToolsPanel({
  videos,
  onSendToClipper,
}: {
  videos: VideoAuditRow[];
  onSendToClipper?: (videoUrl: string) => void;
}) {
  // #2 Comment Miner
  const [commentUrl, setCommentUrl] = useState(videos[0]?.videoUrl || "");
  const [mining, setMining] = useState(false);
  const [commentErr, setCommentErr] = useState<string | null>(null);
  const [commentData, setCommentData] = useState<CommentMineResult | null>(null);

  // #3 Live Keyword Rank Tracker
  const [rankVideoId, setRankVideoId] = useState(videos[0]?.youtubeVideoId || "");
  const [rankKeywordsInput, setRankKeywordsInput] = useState("");
  const [checkingRanks, setCheckingRanks] = useState(false);
  const [rankErr, setRankErr] = useState<string | null>(null);
  const [rankHistory, setRankHistory] = useState<Record<string, StoredRankRecord>>({});

  // #5 Transcript & Spoken-Keyword Checker
  const [transcriptUrl, setTranscriptUrl] = useState(videos[0]?.videoUrl || "");
  const [transcriptKw, setTranscriptKw] = useState("");
  const [checkingTranscript, setCheckingTranscript] = useState(false);
  const [transcriptErr, setTranscriptErr] = useState<string | null>(null);
  const [transcriptData, setTranscriptData] = useState<TranscriptSeoResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setRankHistory(loadRankHistory());
  }, []);

  useEffect(() => {
    if (!commentUrl && videos[0]?.videoUrl) setCommentUrl(videos[0].videoUrl);
    if (!rankVideoId && videos[0]?.youtubeVideoId) setRankVideoId(videos[0].youtubeVideoId);
    if (!transcriptUrl && videos[0]?.videoUrl) setTranscriptUrl(videos[0].videoUrl);
  }, [videos, commentUrl, rankVideoId, transcriptUrl]);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // Ignore
    }
  }

  async function handleMineComments(e: React.FormEvent) {
    e.preventDefault();
    setCommentErr(null);
    setMining(true);
    try {
      const res = await fetch("/api/analytics/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: commentUrl.trim(), maxComments: 60 }),
      });
      const data = (await res.json()) as CommentMineResult & { error?: string };
      if (!res.ok) {
        setCommentErr(data.error || "Failed to mine comments.");
        return;
      }
      setCommentData(data);
    } catch {
      setCommentErr("Network error while mining comments.");
    } finally {
      setMining(false);
    }
  }

  async function handleCheckRanks(e: React.FormEvent) {
    e.preventDefault();
    setRankErr(null);
    const keywords = rankKeywordsInput
      .split(",")
      .map((k) => k.trim())
      .filter((k) => k.length >= 2)
      .slice(0, 6);
    if (!rankVideoId.trim() || keywords.length === 0) {
      setRankErr("Pick a video and enter 1–6 comma-separated keywords.");
      return;
    }
    setCheckingRanks(true);
    try {
      const res = await fetch("/api/analytics/check-ranks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId: rankVideoId.trim(), keywords }),
      });
      const data = (await res.json()) as {
        results?: KeywordRankCheckItem[];
        error?: string;
      };
      if (!res.ok || !data.results) {
        setRankErr(data.error || "Failed to check keyword ranks.");
        return;
      }
      let next = rankHistory;
      for (const r of data.results) {
        next = saveRankEntry(
          rankVideoId.trim(),
          r.keyword,
          r.rank,
          r.checkedAt,
          r.topCompetingTitle,
          r.topCompetingChannel
        );
      }
      setRankHistory({ ...next });
    } catch {
      setRankErr("Network error while checking search ranks.");
    } finally {
      setCheckingRanks(false);
    }
  }

  async function handleCheckTranscript(e: React.FormEvent) {
    e.preventDefault();
    setTranscriptErr(null);
    setCheckingTranscript(true);
    try {
      const res = await fetch("/api/analytics/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoUrl: transcriptUrl.trim(),
          targetKeyword: transcriptKw.trim() || undefined,
        }),
      });
      const data = (await res.json()) as TranscriptSeoResult & { error?: string };
      if (!res.ok) {
        setTranscriptErr(data.error || "Failed to analyze video transcript.");
        return;
      }
      setTranscriptData(data);
    } catch {
      setTranscriptErr("Network error while checking transcript.");
    } finally {
      setCheckingTranscript(false);
    }
  }

  const trackedList = Object.values(rankHistory).sort((a, b) => {
    const aTime = Date.parse(a.history[a.history.length - 1]?.checkedAt || "");
    const bTime = Date.parse(b.history[b.history.length - 1]?.checkedAt || "");
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });

  return (
    <div className="space-y-6">
      {/* #2 Comment Miner */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-red-500" />
            Comment Miner (Audience Requests, Sentiment &amp; Viral Timestamps)
          </CardTitle>
          <CardDescription>
            Paste any video URL (yours or a competitor&apos;s) to uncover what viewers request next,
            common praise/issues, and timestamps viewers love (great Shorts clips!).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(e) => void handleMineComments(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="space-y-1.5 md:col-span-9">
              <Label htmlFor="comment-url">YouTube Video URL</Label>
              <Input
                id="comment-url"
                value={commentUrl}
                onChange={(e) => setCommentUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                required
              />
            </div>
            <div className="flex items-end md:col-span-3">
              <Button type="submit" disabled={mining} className="w-full">
                {mining ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Mining…
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-4 w-4" />
                    Mine Top Comments
                  </>
                )}
              </Button>
            </div>
          </form>

          {commentErr && (
            <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{commentErr}</span>
            </div>
          )}

          {commentData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <MiniStat label="Analyzed" value={String(commentData.totalAnalyzed)} />
                <MiniStat label="Positive" value={String(commentData.sentiment.positive)} tone="ok" />
                <MiniStat label="Requests" value={String(commentData.sentiment.requests)} tone="warn" />
                <MiniStat label="Issues" value={String(commentData.sentiment.issues)} tone="err" />
              </div>

              {commentData.topThemes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {commentData.topThemes.map((t) => (
                    <span
                      key={t.term}
                      className="studio-subcard studio-muted rounded-full border px-2.5 py-0.5 text-[11px]"
                    >
                      {t.term} ({t.count})
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="studio-subcard space-y-2 rounded-xl border p-3.5">
                  <h4 className="studio-text text-xs font-bold">
                    Viewer Requests ({commentData.viewerRequests.length})
                  </h4>
                  {commentData.viewerRequests.length === 0 ? (
                    <p className="studio-subtle text-[11px]">No explicit requests detected in top comments.</p>
                  ) : (
                    commentData.viewerRequests.map((c, i) => (
                      <div key={i} className="studio-card rounded-lg border p-2 text-[11px]">
                        <p className="studio-text">{c.text}</p>
                        <p className="studio-subtle mt-1">
                          {c.author} · {c.likes} likes
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <div className="studio-subcard space-y-2 rounded-xl border p-3.5">
                  <h4 className="studio-text flex items-center gap-1.5 text-xs font-bold">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    Timestamp Mentions ({commentData.timestampMentions.length})
                  </h4>
                  {commentData.timestampMentions.length === 0 ? (
                    <p className="studio-subtle text-[11px]">No viewer timestamp mentions found.</p>
                  ) : (
                    commentData.timestampMentions.map((t, i) => (
                      <div key={i} className="studio-card rounded-lg border p-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-red-500">{t.timestamp}</span>
                          {onSendToClipper && (
                            <button
                              type="button"
                              onClick={() => onSendToClipper(commentData.videoUrl)}
                              className="text-[10px] font-semibold text-sky-500 hover:underline"
                            >
                              Clip Short →
                            </button>
                          )}
                        </div>
                        <p className="studio-text mt-0.5">{t.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* #3 Live Keyword Rank Tracker (#1–#50) */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4 text-sky-500" />
            Live Keyword Rank Tracker (#1–#50)
          </CardTitle>
          <CardDescription>
            Track your video&apos;s real YouTube Search position across days and spot climbs or drops.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(e) => void handleCheckRanks(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="space-y-1.5 md:col-span-4">
              <Label htmlFor="rank-video">Video</Label>
              {videos.length > 0 ? (
                <select
                  id="rank-video"
                  value={rankVideoId}
                  onChange={(e) => setRankVideoId(e.target.value)}
                  className="studio-input h-10 w-full rounded-xl border px-3 text-xs focus:border-red-500 focus:outline-none"
                >
                  {videos.map((v) => (
                    <option key={v.youtubeVideoId} value={v.youtubeVideoId}>
                      {v.title.slice(0, 50)} ({v.youtubeVideoId})
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id="rank-video"
                  value={rankVideoId}
                  onChange={(e) => setRankVideoId(e.target.value)}
                  placeholder="YouTube Video ID (e.g. _N6Dqab09gg)"
                />
              )}
            </div>
            <div className="space-y-1.5 md:col-span-5">
              <Label htmlFor="rank-keywords">Target Keywords (comma-separated, max 6)</Label>
              <Input
                id="rank-keywords"
                value={rankKeywordsInput}
                onChange={(e) => setRankKeywordsInput(e.target.value)}
                placeholder="shiva stotram, powerful shiva mantra"
                required
              />
            </div>
            <div className="flex items-end md:col-span-3">
              <Button type="submit" disabled={checkingRanks} className="w-full">
                {checkingRanks ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking…
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    Check Live Rank
                  </>
                )}
              </Button>
            </div>
          </form>

          {rankErr && (
            <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{rankErr}</span>
            </div>
          )}

          {trackedList.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="studio-border studio-muted border-b text-[11px] uppercase tracking-wider">
                    <th className="py-2 pr-3">Keyword</th>
                    <th className="py-2 pr-3">Video ID</th>
                    <th className="py-2 pr-3 text-right">Current Rank</th>
                    <th className="py-2 pr-3 text-right">Change</th>
                    <th className="py-2">Top #1 Competitor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/80">
                  {trackedList.map((rec) => {
                    const latest = rec.history[rec.history.length - 1];
                    const prev = rec.history.length >= 2 ? rec.history[rec.history.length - 2] : null;
                    const delta =
                      latest?.rank && prev?.rank ? prev.rank - latest.rank : null;
                    return (
                      <tr key={`${rec.videoId}-${rec.keyword}`}>
                        <td className="studio-text py-2 pr-3 font-medium">{rec.keyword}</td>
                        <td className="studio-subtle py-2 pr-3 font-mono">{rec.videoId}</td>
                        <td className="py-2 pr-3 text-right font-mono font-bold">
                          {latest?.rank ? (
                            <span
                              className={
                                latest.rank <= 10 ? "text-emerald-500" : "text-amber-500"
                              }
                            >
                              #{latest.rank}
                            </span>
                          ) : (
                            <span className="studio-subtle">&gt;50</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {delta === null ? (
                            <span className="studio-subtle">—</span>
                          ) : delta > 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-500">
                              <TrendingUp className="h-3 w-3" />+{delta}
                            </span>
                          ) : delta < 0 ? (
                            <span className="inline-flex items-center gap-0.5 text-rose-500">
                              <TrendingDown className="h-3 w-3" />{delta}
                            </span>
                          ) : (
                            <span className="studio-subtle">0</span>
                          )}
                        </td>
                        <td className="studio-muted truncate py-2 max-w-[260px]">
                          {rec.topCompetingTitle || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* #5 Spoken-Keyword & Transcript SEO Checker */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-4 w-4 text-emerald-500" />
            Spoken-Keyword &amp; Transcript SEO Checker
          </CardTitle>
          <CardDescription>
            Checks whether your target keyword is actually spoken in the first 30 seconds (YouTube
            indexes speech!) and extracts accurate transcript-based chapters &amp; summary.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(e) => void handleCheckTranscript(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="space-y-1.5 md:col-span-6">
              <Label htmlFor="tx-url">YouTube Video URL</Label>
              <Input
                id="tx-url"
                value={transcriptUrl}
                onChange={(e) => setTranscriptUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                required
              />
            </div>
            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="tx-kw">Target Keyword</Label>
              <Input
                id="tx-kw"
                value={transcriptKw}
                onChange={(e) => setTranscriptKw(e.target.value)}
                placeholder="e.g. Shiva Stotram"
              />
            </div>
            <div className="flex items-end md:col-span-3">
              <Button type="submit" disabled={checkingTranscript} className="w-full">
                {checkingTranscript ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking…
                  </>
                ) : (
                  <>
                    <FileText className="h-4 w-4" />
                    Analyze Speech SEO
                  </>
                )}
              </Button>
            </div>
          </form>

          {transcriptErr && (
            <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{transcriptErr}</span>
            </div>
          )}

          {transcriptData && (
            <div className="space-y-3">
              <div
                className={`rounded-xl border p-3 text-xs font-medium ${
                  transcriptData.hasCaptions && (transcriptData.spokenInFirst30s || !transcriptData.targetKeyword)
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                }`}
              >
                {transcriptData.recommendation}
              </div>

              {transcriptData.hasCaptions && (
                <>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <MiniStat
                      label="First Speech"
                      value={`${transcriptData.firstSpeechSec ?? 0}s`}
                    />
                    <MiniStat
                      label="Keyword in 30s"
                      value={transcriptData.spokenInFirst30s ? "YES" : "NO"}
                      tone={transcriptData.spokenInFirst30s ? "ok" : "warn"}
                    />
                    <MiniStat
                      label="Keyword Mentions"
                      value={String(transcriptData.keywordMentionCount)}
                    />
                    <MiniStat label="Total Words" value={String(transcriptData.totalWords)} />
                  </div>

                  {transcriptData.transcriptChapters.length > 0 && (
                    <div className="studio-subcard rounded-xl border p-3">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="studio-muted text-[10px] font-semibold uppercase tracking-wider">
                          Transcript-Based Chapters
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText("tx-ch", transcriptData.transcriptChapters.join("\n"))
                          }
                          className="studio-input inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px]"
                        >
                          {copiedKey === "tx-ch" ? (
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
                      <pre className="studio-text whitespace-pre-wrap font-sans text-xs">
                        {transcriptData.transcriptChapters.join("\n")}
                      </pre>
                    </div>
                  )}

                  {transcriptData.summarySnippet && (
                    <div className="studio-subcard rounded-xl border p-3 text-xs">
                      <span className="studio-muted text-[10px] font-semibold uppercase tracking-wider">
                        Opening Spoken Summary (first 30s–60s)
                      </span>
                      <p className="studio-text mt-1">{transcriptData.summarySnippet}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MiniStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn" | "err";
}) {
  const color =
    tone === "ok"
      ? "text-emerald-500"
      : tone === "warn"
      ? "text-amber-500"
      : tone === "err"
      ? "text-rose-500"
      : "studio-text";
  return (
    <div className="studio-subcard rounded-xl border p-3">
      <p className="studio-subtle text-[10px] uppercase">{label}</p>
      <p className={`mt-1 text-lg font-bold ${color}`}>{value}</p>
    </div>
  );
}
