"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Flame,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  MessageSquare,
  Printer,
  Scissors,
  Search,
  Sparkles,
  Tag,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import CompetitorGapPanel from "@/components/CompetitorGapPanel";
import DeepSeoToolsPanel from "@/components/DeepSeoToolsPanel";
import ShortsClipperPanel from "@/components/ShortsClipperPanel";
import StrategyLabPanel from "@/components/StrategyLabPanel";
import ThumbnailAuditModal from "@/components/ThumbnailAuditModal";
import VideoGrowthTools from "@/components/VideoGrowthTools";
import YoutubeApiProPanel from "@/components/YoutubeApiProPanel";
import type {
  ChannelAuditRow,
  TagScoreItem,
  VideoAuditRow,
  VideoIssueItem,
} from "@/components/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const PAGE_SIZE = 25;

export default function AnalyticsView() {
  const [analyticsTab, setAnalyticsTab] = useState<
    "audit" | "strategy" | "competitors" | "deep" | "clipper" | "api"
  >("audit");
  const [bulkStatus, setBulkStatus] = useState<string | null>(null);
  const [clipperUrl, setClipperUrl] = useState("");
  const [ytApiKeyInput, setYtApiKeyInput] = useState("");
  const [savedYtApiKey, setSavedYtApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingApiKey, setTestingApiKey] = useState(false);
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("yt_stream_youtube_api_key") || "";
      if (stored) {
        setSavedYtApiKey(stored);
        setYtApiKeyInput(stored);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  async function handleConnectApiKey(e: React.FormEvent) {
    e.preventDefault();
    const key = ytApiKeyInput.trim();
    if (key.length < 20) {
      setApiKeyError("Enter a valid YouTube Data API v3 key (starts with AIza...).");
      return;
    }
    setApiKeyError(null);
    setTestingApiKey(true);
    try {
      const res = await fetch("/api/analytics/youtube-api", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-youtube-api-key": key,
        },
        body: JSON.stringify({ action: "test" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setApiKeyError(data.error || "API key validation failed.");
        return;
      }
      setSavedYtApiKey(key);
      try {
        window.localStorage.setItem("yt_stream_youtube_api_key", key);
      } catch {
        // Ignore storage error
      }
      setAnalyticsTab("api");
    } catch {
      setApiKeyError("Network error while verifying YouTube API key.");
    } finally {
      setTestingApiKey(false);
    }
  }

  function handleClearApiKey() {
    setSavedYtApiKey("");
    setYtApiKeyInput("");
    setApiKeyError(null);
    try {
      window.localStorage.removeItem("yt_stream_youtube_api_key");
    } catch {
      // Ignore
    }
    if (analyticsTab === "api") setAnalyticsTab("audit");
  }
  const [scanMode, setScanMode] = useState<"channel" | "video">("channel");
  const [channelUrl, setChannelUrl] = useState("");
  const [limit, setLimit] = useState(12);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [audits, setAudits] = useState<ChannelAuditRow[]>([]);
  const [loadingAudits, setLoadingAudits] = useState(true);
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);

  const [generatingVideoIds, setGeneratingVideoIds] = useState<Record<string, boolean>>({});
  const [copiedVideoId, setCopiedVideoId] = useState<string | null>(null);
  const [copiedSeoKey, setCopiedSeoKey] = useState<string | null>(null);
  const [thumbPreviewVideo, setThumbPreviewVideo] = useState<VideoAuditRow | null>(null);
  const [expandedDescIds, setExpandedDescIds] = useState<Record<string, boolean>>({});
  const [videoSearch, setVideoSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  function exportAuditCsv(audit: ChannelAuditRow) {
    const esc = (val: unknown) => {
      const s = String(val ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = [
      "Video ID",
      "Title",
      "URL",
      "Views",
      "Likes",
      "Comments",
      "SEO Score",
      "Old Avg Tag Score",
      "New Avg Tag Score",
      "Issues",
      "Old Tags",
      "Recommended Tags",
      "Suggested Titles",
    ].join(",");
    const rows = audit.videos.map((v) => {
      const issuesList = Array.isArray(v.issues)
        ? v.issues.map((i) => i.message).join(" | ")
        : "";
      const titlesList =
        Array.isArray(v.suggestedTitles) && v.suggestedTitles.length > 0
          ? v.suggestedTitles.join(" || ")
          : v.suggestedTitle || "";
      return [
        esc(v.youtubeVideoId),
        esc(v.title),
        esc(v.videoUrl),
        esc(v.views),
        esc(v.likes),
        esc(v.comments),
        esc(v.seoScore),
        esc(v.oldAvgScore),
        esc(v.newAvgScore),
        esc(issuesList),
        esc(v.oldTags.join(", ")),
        esc(v.generatedTags.join(", ")),
        esc(titlesList),
      ].join(",");
    });
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `yt-audit-${audit.channelHandle || audit.id.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopySeoText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSeoKey(key);
      setTimeout(() => setCopiedSeoKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore
    }
  }

  const fetchAudits = useCallback(async () => {
    try {
      const res = await fetch("/api/analytics/scans", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { audits: ChannelAuditRow[] };
        setAudits(data.audits);
        setActiveAuditId((prev) => {
          if (prev && data.audits.some((a) => a.id === prev)) return prev;
          return data.audits[0]?.id ?? null;
        });
      }
    } finally {
      setLoadingAudits(false);
    }
  }, []);

  useEffect(() => {
    void fetchAudits();
  }, [fetchAudits]);

  async function handleScanChannel(e: React.FormEvent) {
    e.preventDefault();
    setScanError(null);
    setScanning(true);
    try {
      const res = await fetch("/api/analytics/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelUrl: channelUrl.trim(),
          limit: scanMode === "video" ? 1 : limit,
          mode: scanMode === "video" ? "video" : "auto",
        }),
      });
      const data = (await res.json()) as { audit?: ChannelAuditRow; error?: string };
      if (!res.ok || !data.audit) {
        setScanError(data.error || "Failed to scan channel");
        return;
      }
      setAudits((prev) => [data.audit!, ...prev]);
      setActiveAuditId(data.audit.id);
      setChannelUrl("");
    } catch {
      setScanError("Network error while scanning YouTube channel.");
    } finally {
      setScanning(false);
    }
  }

  async function handleDeleteAudit(id: string) {
    await fetch(`/api/analytics/scans/${id}`, { method: "DELETE" });
    setAudits((prev) => {
      const next = prev.filter((a) => a.id !== id);
      if (activeAuditId === id) {
        setActiveAuditId(next[0]?.id ?? null);
      }
      return next;
    });
  }

  async function handleGenerateTags(videoId: string) {
    setGeneratingVideoIds((prev) => ({ ...prev, [videoId]: true }));
    setScanError(null);
    try {
      const res = await fetch(`/api/analytics/videos/${videoId}/tags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkLiveRank: true }),
      });
      const data = (await res.json()) as { video?: VideoAuditRow; error?: string };
      if (!res.ok || !data.video) {
        setScanError(data.error || "Failed to generate tags");
        return;
      }

      setAudits((prev) =>
        prev.map((audit) => ({
          ...audit,
          videos: audit.videos.map((v) => (v.id === videoId ? data.video! : v)),
        }))
      );
    } catch {
      setScanError("Network error while generating high-ranking tags.");
    } finally {
      setGeneratingVideoIds((prev) => ({ ...prev, [videoId]: false }));
    }
  }

  async function handleCopyTags(video: VideoAuditRow) {
    if (!video.generatedTags || video.generatedTags.length === 0) return;
    const text = video.generatedTags.join(", ");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedVideoId(video.id);
      setTimeout(() => setCopiedVideoId((curr) => (curr === video.id ? null : curr)), 2000);
    } catch {
      setScanError("Could not copy tags to clipboard.");
    }
  }

  async function handleBulkOptimizeTop5() {
    if (!activeAudit || bulkStatus) return;
    const candidates = [...activeAudit.videos]
      .filter((v) => v.generatedTags.length === 0)
      .sort((a, b) => a.seoScore - b.seoScore)
      .slice(0, 5);
    if (candidates.length === 0) {
      setScanError("All videos in this scan already have generated tags!");
      return;
    }
    setScanError(null);
    for (let i = 0; i < candidates.length; i++) {
      setBulkStatus(`Optimizing ${i + 1}/${candidates.length}: ${candidates[i].title.slice(0, 32)}…`);
      await handleGenerateTags(candidates[i].id);
    }
    setBulkStatus(null);
  }

  function printActionPlan(audit: ChannelAuditRow) {
    const win = window.open("", "_blank", "width=960,height=720");
    if (!win) return;
    const rows = audit.videos
      .slice(0, 40)
      .map((v) => {
        const issues = Array.isArray(v.issues) ? v.issues.map((i) => i.message).join("; ") : "";
        return `<tr>
          <td><strong>${v.title.replace(/</g, "&lt;")}</strong><br/><small>${v.videoUrl}</small></td>
          <td>${v.seoScore}/100</td>
          <td>${v.views.toLocaleString()}</td>
          <td>${(v.suggestedTitle || "—").replace(/</g, "&lt;")}</td>
          <td>${(v.generatedTags.join(", ") || issues || "—").replace(/</g, "&lt;")}</td>
        </tr>`;
      })
      .join("");
    win.document.write(`<html><head><title>YouTube Action Plan — ${audit.channelName || "Channel"}</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}th{background:#f4f4f5}</style>
      </head><body><h1>YouTube SEO Action Plan: ${audit.channelName || audit.channelHandle || "Channel"}</h1>
      <p>Generated ${new Date().toLocaleString()} · ${audit.videos.length} video(s)</p>
      <table><thead><tr><th>Video</th><th>SEO</th><th>Views</th><th>Suggested Title</th><th>Tags / Top Issues</th></tr></thead>
      <tbody>${rows}</tbody></table></body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  const activeAudit = useMemo(
    () => audits.find((a) => a.id === activeAuditId) ?? null,
    [audits, activeAuditId]
  );

  const filteredVideos = useMemo(() => {
    if (!activeAudit) return [];
    const q = videoSearch.trim().toLowerCase();
    if (!q) return activeAudit.videos;
    return activeAudit.videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.youtubeVideoId.toLowerCase().includes(q)
    );
  }, [activeAudit, videoSearch]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeAuditId, videoSearch]);

  const visibleVideos = useMemo(
    () => filteredVideos.slice(0, visibleCount),
    [filteredVideos, visibleCount]
  );

  const hasMoreVideos = visibleCount < filteredVideos.length;

  useEffect(() => {
    if (!hasMoreVideos) return;
    const node = loadMoreRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(filteredVideos.length, prev + PAGE_SIZE));
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreVideos, filteredVideos.length]);

  const auditStats = useMemo(() => {
    if (!activeAudit || activeAudit.videos.length === 0) {
      return { avgSeo: 0, missingTags: 0, avgOldTagScore: 0, totalIssues: 0 };
    }
    const vids = activeAudit.videos;
    const avgSeo = Math.round(
      vids.reduce((acc, v) => acc + v.seoScore, 0) / vids.length
    );
    const missingTags = vids.filter((v) => v.oldTags.length === 0).length;
    const withOld = vids.filter((v) => v.oldTags.length > 0);
    const avgOldTagScore =
      withOld.length > 0
        ? Math.round(
            withOld.reduce((acc, v) => acc + v.oldAvgScore, 0) / withOld.length
          )
        : 0;
    const totalIssues = vids.reduce(
      (acc, v) => acc + (Array.isArray(v.issues) ? v.issues.length : 0),
      0
    );
    return { avgSeo, missingTags, avgOldTagScore, totalIssues };
  }, [activeAudit]);

  const suggestedCompetitorKeywords = useMemo(() => {
    if (!activeAudit) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (raw: string) => {
      const clean = raw.trim();
      if (clean.length < 3 || clean.length > 48) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };
    for (const v of activeAudit.videos.slice(0, 10)) {
      for (const t of v.generatedTags.slice(0, 2)) add(t);
      const firstSeg = v.title.split(/[|•·—–]/)[0]?.trim() || "";
      if (firstSeg) add(firstSeg);
    }
    return out.slice(0, 8);
  }, [activeAudit]);

  const clipperRecentVideos = useMemo(
    () =>
      (activeAudit?.videos ?? []).slice(0, 6).map((v) => ({
        title: v.title,
        videoUrl: v.videoUrl,
      })),
    [activeAudit]
  );

  return (
    <div className="space-y-6">
      {/* YouTube Data API v3 Unlock Bar */}
      <div className="studio-card rounded-2xl border p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                savedYtApiKey
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "bg-red-500/15 text-red-500"
              }`}
            >
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="studio-text text-xs font-bold">
                  YouTube Data API v3 Key (Optional — Unlocks Pro Ranking Suite)
                </p>
                {savedYtApiKey && (
                  <span className="pill-ok rounded-full border px-2 py-0.5 text-[10px] font-bold">
                    Connected
                  </span>
                )}
              </div>
              <p className="studio-subtle mt-0.5 text-[11px]">
                {savedYtApiKey
                  ? "All API sections unlocked: Live Channel Stats, Ranking Blueprint, Keyword Opportunity, Competitor Matrix, Trending Waves & Fast Rank/Comments."
                  : "Paste your free Google Cloud YouTube Data API v3 key (stored only in your browser) to unlock fast official analytics, Keyword Opportunity, Trending Finder & Channel Matrix."}
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleConnectApiKey(e)}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative">
              <input
                type={showApiKey ? "text" : "password"}
                value={ytApiKeyInput}
                onChange={(e) => setYtApiKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="studio-input h-9 w-56 rounded-xl border pl-3 pr-8 font-mono text-xs focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                className="studio-subtle absolute right-2 top-2"
                aria-label="Toggle API key visibility"
              >
                {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button type="submit" size="sm" disabled={testingApiKey}>
              {testingApiKey ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking…
                </>
              ) : savedYtApiKey ? (
                "Update Key"
              ) : (
                "Unlock API Pro"
              )}
            </Button>
            {savedYtApiKey && (
              <Button type="button" size="sm" variant="outline" onClick={handleClearApiKey}>
                Remove
              </Button>
            )}
          </form>
        </div>
        {apiKeyError && (
          <p className="mt-2 text-xs font-medium text-rose-500">{apiKeyError}</p>
        )}
      </div>

      {/* Top Workspace Tabs */}
      <div className="studio-card inline-flex flex-wrap gap-1.5 rounded-2xl border p-1.5">
        <button
          type="button"
          onClick={() => setAnalyticsTab("audit")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            analyticsTab === "audit" ? "bg-red-600 text-white shadow-sm" : "studio-muted hover:opacity-80"
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Channel Audit
        </button>
        <button
          type="button"
          onClick={() => setAnalyticsTab("strategy")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            analyticsTab === "strategy" ? "bg-red-600 text-white shadow-sm" : "studio-muted hover:opacity-80"
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          Strategy Lab
        </button>
        <button
          type="button"
          onClick={() => setAnalyticsTab("competitors")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            analyticsTab === "competitors" ? "bg-red-600 text-white shadow-sm" : "studio-muted hover:opacity-80"
          }`}
        >
          <Target className="h-3.5 w-3.5" />
          Competitor Gap
        </button>
        <button
          type="button"
          onClick={() => setAnalyticsTab("deep")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            analyticsTab === "deep" ? "bg-red-600 text-white shadow-sm" : "studio-muted hover:opacity-80"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Deep SEO Tools
        </button>
        <button
          type="button"
          onClick={() => setAnalyticsTab("clipper")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            analyticsTab === "clipper" ? "bg-red-600 text-white shadow-sm" : "studio-muted hover:opacity-80"
          }`}
        >
          <Scissors className="h-3.5 w-3.5" />
          Shorts Studio
        </button>
        {savedYtApiKey && (
          <button
            type="button"
            onClick={() => setAnalyticsTab("api")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              analyticsTab === "api"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            YouTube API Pro
          </button>
        )}
      </div>

      {analyticsTab === "api" && savedYtApiKey && (
        <YoutubeApiProPanel
          apiKey={savedYtApiKey}
          defaultChannelHint={activeAudit?.channelHandle || activeAudit?.channelUrl || ""}
        />
      )}

      {analyticsTab === "strategy" && (
        <StrategyLabPanel videos={activeAudit?.videos ?? []} />
      )}

      {analyticsTab === "competitors" && (
        <CompetitorGapPanel suggestedKeywords={suggestedCompetitorKeywords} />
      )}

      {analyticsTab === "deep" && (
        <DeepSeoToolsPanel
          videos={activeAudit?.videos ?? []}
          onSendToClipper={(url) => {
            setClipperUrl(url);
            setAnalyticsTab("clipper");
          }}
        />
      )}

      {analyticsTab === "clipper" && (
        <ShortsClipperPanel
          initialUrl={clipperUrl}
          recentVideos={clipperRecentVideos}
        />
      )}

      {analyticsTab === "audit" && (
        <>
      {/* Channel / Single Video Scan Form */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-red-500" />
                Scan YouTube Channel or Video (No API Key Required)
              </CardTitle>
              <CardDescription className="mt-1">
                Paste a YouTube channel URL or a single video URL to inspect
                thumbnail, title, description, tags, SEO issues, and high-ranking tags.
              </CardDescription>
            </div>

            <div className="studio-subcard studio-border inline-grid shrink-0 grid-cols-2 rounded-xl border p-1">
              <button
                type="button"
                onClick={() => setScanMode("channel")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  scanMode === "channel" ? "studio-nav-active" : "studio-muted"
                }`}
              >
                Channel Scan
              </button>
              <button
                type="button"
                onClick={() => setScanMode("video")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  scanMode === "video" ? "studio-nav-active" : "studio-muted"
                }`}
              >
                Single Video
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleScanChannel(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div
                className={`space-y-1.5 ${
                  scanMode === "channel" ? "md:col-span-8" : "md:col-span-10"
                }`}
              >
                <Label htmlFor="channel-url">
                  {scanMode === "video"
                    ? "YouTube Video URL"
                    : "YouTube Channel URL or @handle"}
                </Label>
                <Input
                  id="channel-url"
                  type="text"
                  required
                  value={channelUrl}
                  onChange={(e) => setChannelUrl(e.target.value)}
                  placeholder={
                    scanMode === "video"
                      ? "https://www.youtube.com/watch?v=..."
                      : "https://www.youtube.com/@yourchannel"
                  }
                />
              </div>

              {scanMode === "channel" && (
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="scan-limit">Videos to Scan</Label>
                  <select
                    id="scan-limit"
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                    className="studio-input h-10 w-full rounded-xl border px-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value={8}>Latest 8</option>
                    <option value={12}>Latest 12</option>
                    <option value={20}>Latest 20</option>
                    <option value={50}>Latest 50</option>
                    <option value={0}>All Videos</option>
                  </select>
                </div>
              )}

              <div className="flex items-end md:col-span-2">
                <Button type="submit" disabled={scanning} className="w-full">
                  {scanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Scanning...
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      {scanMode === "video" ? "Scan Video" : "Scan Channel"}
                    </>
                  )}
                </Button>
              </div>
            </div>

            {scanning && (
              <p className="studio-muted flex items-center gap-2 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
                {scanMode === "video"
                  ? "Extracting title, description, existing tags, and SEO metrics for this video..."
                  : limit === 0 || limit >= 50
                  ? "Scanning all channel videos (titles, descriptions, existing tags, and SEO scores)... This may take a minute on larger channels."
                  : "Extracting titles, descriptions, existing tags, and SEO metrics from your channel videos..."}
              </p>
            )}

            {scanError && (
              <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{scanError}</span>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Saved Scans Switcher */}
      {audits.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="studio-subtle text-xs font-medium">Recent Scans:</span>
          {audits.map((a) => {
            const isActive = a.id === activeAuditId;
            return (
              <div
                key={a.id}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition ${
                  isActive ? "studio-nav-active" : "studio-subcard studio-muted"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveAuditId(a.id)}
                  className="font-medium"
                >
                  {a.channelName || a.channelUrl} ({a.videoCount})
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteAudit(a.id)}
                  className="studio-subtle hover:text-rose-500"
                  aria-label="Delete scan"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {loadingAudits ? (
        <div className="studio-muted flex items-center justify-center py-12 text-sm">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading channel scans...
        </div>
      ) : !activeAudit ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="studio-muted text-sm">
              No channel scanned yet. Paste your YouTube channel URL above to audit your
              videos and generate high-ranking tags.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Channel Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricBox
              label="Channel Scanned"
              value={activeAudit.channelName || "Channel"}
              hint={`${activeAudit.videos.length} videos analyzed`}
            />
            <MetricBox
              label="Average SEO Score"
              value={`${auditStats.avgSeo}/100`}
              hint={`${auditStats.totalIssues} total issue(s) found`}
            />
            <MetricBox
              label="Missing Tags"
              value={String(auditStats.missingTags)}
              hint="Videos with 0 tags"
            />
            <MetricBox
              label="Old Tag Avg Score"
              value={
                auditStats.avgOldTagScore > 0
                  ? `${auditStats.avgOldTagScore}/100`
                  : "N/A"
              }
              hint="Generate tags below to improve"
            />
          </div>

          {/* Search Videos + Bulk Optimize + Exports */}
          <div className="studio-card flex flex-col gap-3 rounded-2xl border p-4 lg:flex-row lg:items-center">
            <div className="flex flex-1 items-center gap-3">
              <Search className="studio-subtle h-4 w-4 shrink-0" />
              <input
                type="text"
                value={videoSearch}
                onChange={(e) => setVideoSearch(e.target.value)}
                placeholder="Filter scanned videos by title or video ID..."
                className="studio-input w-full rounded-xl border px-3 py-1.5 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={Boolean(bulkStatus)}
                onClick={() => void handleBulkOptimizeTop5()}
              >
                {bulkStatus ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Optimizing…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Bulk Optimize Top 5
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => printActionPlan(activeAudit)}
              >
                <Printer className="h-3.5 w-3.5" />
                Action Plan PDF
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => exportAuditCsv(activeAudit)}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </Button>
            </div>
          </div>

          {bulkStatus && (
            <div className="studio-subcard flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
              <span className="studio-text">{bulkStatus}</span>
            </div>
          )}

          {/* Video Audit Rows */}
          <div className="space-y-6">
            {visibleVideos.map((video) => {
              const issues: VideoIssueItem[] = Array.isArray(video.issues)
                ? video.issues
                : [];
              const oldScores: TagScoreItem[] = Array.isArray(video.oldTagScores)
                ? video.oldTagScores
                : [];
              const newScores: TagScoreItem[] = Array.isArray(video.newTagScores)
                ? video.newTagScores
                : [];
              const suggestedNewTags = newScores.filter(
                (item) => item.source !== "kept"
              );
              const keptHighOldTags = newScores.filter(
                (item) => item.source === "kept"
              );
              const isGenerating = Boolean(generatingVideoIds[video.id]);
              const isCopied = copiedVideoId === video.id;
              const isDescExpanded = Boolean(expandedDescIds[video.id]);
              const generatedText = video.generatedTags.join(", ");
              const scoreDelta =
                video.generatedTags.length > 0
                  ? video.newAvgScore - video.oldAvgScore
                  : 0;

              return (
                <Card key={video.id} className="overflow-hidden">
                  <CardContent className="space-y-5 p-6">
                    {/* Top Video Info */}
                    <div className="flex flex-col gap-4 md:flex-row">
                      <div className="relative shrink-0">
                        {video.thumbnailUrl && (
                          <button
                            type="button"
                            onClick={() => setThumbPreviewVideo(video)}
                            className="group relative block overflow-hidden rounded-xl"
                            title="Preview & download HD thumbnail"
                          >
                            <img
                              src={video.thumbnailUrl}
                              alt={video.title}
                              className="h-32 w-full rounded-xl object-cover transition group-hover:scale-[1.02] md:w-56"
                            />
                            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-90">
                              <ImageIcon className="h-3 w-3" />
                              HD Preview
                            </span>
                          </button>
                        )}
                        <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] text-white">
                          {formatDuration(video.durationSeconds)}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="studio-text text-base font-bold leading-snug">
                              {video.title}
                            </h3>
                            <a
                              href={video.videoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="studio-subtle mt-0.5 inline-flex items-center gap-1 text-xs hover:text-red-500"
                            >
                              {video.videoUrl}
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          </div>

                          <span
                            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${
                              video.seoScore >= 80
                                ? "pill-ok"
                                : video.seoScore >= 55
                                ? "border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                                : "pill-err"
                            }`}
                          >
                            SEO Score: {video.seoScore}/100
                          </span>
                        </div>

                        <div className="studio-muted flex flex-wrap items-center gap-4 text-xs">
                          <span className="inline-flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5" />
                            {formatNumber(video.views)} views
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Heart className="h-3.5 w-3.5" />
                            {formatNumber(video.likes)} likes
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="h-3.5 w-3.5" />
                            {formatNumber(video.comments)} comments
                          </span>
                          {video.publishedAt && (
                            <span>Uploaded: {video.publishedAt}</span>
                          )}
                        </div>

                        {/* Expandable Description */}
                        <div className="studio-subcard rounded-xl border p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="studio-subtle text-[11px] font-semibold uppercase tracking-wider">
                              Description ({video.description.length} chars)
                            </span>
                            {video.description.length > 140 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDescIds((prev) => ({
                                    ...prev,
                                    [video.id]: !prev[video.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-red-500 hover:underline"
                              >
                                {isDescExpanded ? (
                                  <>
                                    Show less <ChevronUp className="h-3 w-3" />
                                  </>
                                ) : (
                                  <>
                                    Show full <ChevronDown className="h-3 w-3" />
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          <p
                            className={`studio-muted mt-1 whitespace-pre-line text-xs leading-relaxed ${
                              isDescExpanded ? "" : "line-clamp-2"
                            }`}
                          >
                            {video.description || "(No description added on this video)"}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Detected SEO Problems */}
                    <div className="space-y-2">
                      <p className="studio-subtle text-[11px] font-semibold uppercase tracking-wider">
                        Detected Problems ({issues.length})
                      </p>
                      {issues.length === 0 ? (
                        <div className="pill-ok rounded-xl border px-3 py-2 text-xs font-medium">
                          No major SEO issues detected on this video.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                          {issues.map((issue, idx) => (
                            <div
                              key={idx}
                              className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                                issue.severity === "high"
                                  ? "pill-err"
                                  : issue.severity === "medium"
                                  ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                  : "studio-subcard studio-muted"
                              }`}
                            >
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                              <div>
                                <p className="font-semibold capitalize">
                                  {issue.area}: {issue.message}
                                </p>
                                <p className="mt-0.5 opacity-85">{issue.fixHint}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Old Tags vs Generate New High-Ranking Tags */}
                    <div className="studio-border grid grid-cols-1 gap-5 border-t pt-5 lg:grid-cols-2">
                      {/* Left: Existing Old Tags */}
                      <div className="studio-subcard space-y-3 rounded-xl border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="studio-text flex items-center gap-1.5 text-xs font-semibold">
                            <Tag className="h-3.5 w-3.5 text-zinc-400" />
                            Old Tags ({video.oldTags.length})
                          </span>
                          <span className="studio-muted rounded-full border border-zinc-500/25 px-2.5 py-0.5 text-[11px] font-semibold">
                            Old Avg Score: {video.oldAvgScore}/100
                          </span>
                        </div>

                        {oldScores.length === 0 ? (
                          <p className="studio-subtle text-xs">
                            This video currently has no tags on YouTube.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {oldScores.map((item, i) => (
                              <span
                                key={`${item.tag}-${i}`}
                                className="studio-input inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                              >
                                <span>{item.tag}</span>
                                <span
                                  className={`rounded px-1 py-0.5 font-mono text-[10px] font-bold ${
                                    item.score >= 70
                                      ? "bg-emerald-500/15 text-emerald-500"
                                      : item.score >= 45
                                      ? "bg-amber-500/15 text-amber-500"
                                      : "bg-rose-500/15 text-rose-500"
                                  }`}
                                >
                                  {item.score}
                                </span>
                                {item.searchRank !== null && (
                                  <span className="rounded bg-blue-500/15 px-1 py-0.5 font-mono text-[10px] font-bold text-blue-500">
                                    #{item.searchRank}
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Right: Generate & Copy High-Ranking Tags */}
                      <div className="studio-subcard space-y-3 rounded-xl border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="studio-text flex items-center gap-1.5 text-xs font-semibold">
                            <TrendingUp className="h-3.5 w-3.5 text-red-500" />
                            Suggested High-Ranking Tags
                          </span>

                          <div className="flex items-center gap-2">
                            {video.generatedTags.length > 0 && (
                              <span className="pill-ok rounded-full border px-2.5 py-0.5 text-[11px] font-semibold">
                                New Avg: {video.newAvgScore}/100
                                {scoreDelta > 0 ? ` (+${scoreDelta})` : ""}
                              </span>
                            )}

                            <Button
                              type="button"
                              size="sm"
                              disabled={isGenerating}
                              onClick={() => void handleGenerateTags(video.id)}
                            >
                              {isGenerating ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Ranking...
                                </>
                              ) : (
                                <>
                                  <Sparkles className="h-3.5 w-3.5" />
                                  {video.generatedTags.length > 0
                                    ? "Regenerate"
                                    : "Generate High-Ranking Tags"}
                                </>
                              )}
                            </Button>
                          </div>
                        </div>

                        {video.generatedTags.length === 0 ? (
                          <p className="studio-subtle text-xs">
                            Click <strong>Generate High-Ranking Tags</strong> to discover
                            real YouTube Search phrases and compare their ranking against
                            your old tags.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {suggestedNewTags.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {suggestedNewTags.map((item, i) => (
                                  <span
                                    key={`${item.tag}-${i}`}
                                    className="studio-input inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 px-2.5 py-1 text-xs"
                                  >
                                    <span>{item.tag}</span>
                                    <span className="rounded bg-emerald-500/15 px-1 py-0.5 font-mono text-[10px] font-bold text-emerald-500">
                                      {item.score}
                                    </span>
                                    {item.searchRank !== null && (
                                      <span className="rounded bg-blue-500/15 px-1 py-0.5 font-mono text-[10px] font-bold text-blue-500">
                                        Rank #{item.searchRank}
                                      </span>
                                    )}
                                  </span>
                                ))}
                              </div>
                            )}

                            {keptHighOldTags.length > 0 && (
                              <div className="space-y-1.5 border-t border-zinc-500/15 pt-2.5">
                                <p className="studio-subtle text-[11px] font-semibold">
                                  High-Scoring Earlier Tags Kept ({keptHighOldTags.length})
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {keptHighOldTags.map((item, i) => (
                                    <span
                                      key={`kept-${item.tag}-${i}`}
                                      className="studio-input inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 px-2.5 py-1 text-xs"
                                    >
                                      <span className="rounded bg-sky-500/15 px-1 py-0.5 text-[10px] font-bold text-sky-500">
                                        Kept
                                      </span>
                                      <span>{item.tag}</span>
                                      <span className="rounded bg-emerald-500/15 px-1 py-0.5 font-mono text-[10px] font-bold text-emerald-500">
                                        {item.score}
                                      </span>
                                      {item.searchRank !== null && (
                                        <span className="rounded bg-blue-500/15 px-1 py-0.5 font-mono text-[10px] font-bold text-blue-500">
                                          Rank #{item.searchRank}
                                        </span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="studio-input rounded-xl border p-2.5 text-xs">
                              <div className="mb-1 flex items-center justify-between text-[11px]">
                                <span className="studio-subtle font-medium">
                                  Ready to paste in YouTube Studio
                                </span>
                                <span className="studio-muted font-mono">
                                  {generatedText.length} / 500 chars
                                </span>
                              </div>
                              <p className="studio-text select-all break-words font-mono text-[11px]">
                                {generatedText}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void handleCopyTags(video)}
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    Copied All Tags!
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    Copy All Tags
                                  </>
                                )}
                              </Button>

                              <a
                                href={`https://studio.youtube.com/video/${video.youtubeVideoId}/edit`}
                                target="_blank"
                                rel="noreferrer"
                                className="studio-subcard studio-text inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition hover:border-red-500/40"
                              >
                                Open in YouTube Studio
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            </div>

                            {(() => {
                              const titleOptions =
                                Array.isArray(video.suggestedTitles) &&
                                video.suggestedTitles.length > 0
                                  ? video.suggestedTitles
                                  : video.suggestedTitle
                                  ? [video.suggestedTitle]
                                  : [];
                              const descText = video.suggestedDescription || "";
                              const descWords = descText
                                ? descText.trim().split(/\s+/).filter(Boolean).length
                                : 0;
                              const titleBadges = ["Best SEO", "High Reach", "Short & Punchy"];

                              if (titleOptions.length === 0 && !descText) return null;

                              return (
                                <div className="studio-subcard space-y-3 rounded-xl border p-3">
                                  {titleOptions.length > 0 && (
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="studio-muted text-[11px] font-semibold uppercase tracking-wider">
                                          High-Ranking Title Suggestions ({titleOptions.length})
                                        </span>
                                        <span className="studio-subtle font-mono text-[10px]">
                                          YouTube max 100 chars
                                        </span>
                                      </div>

                                      <div className="space-y-1.5">
                                        {titleOptions.map((titleOpt, idx) => {
                                          const copyKey = `title-${video.id}-${idx}`;
                                          return (
                                            <div
                                              key={copyKey}
                                              className="studio-input flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2"
                                            >
                                              <div className="min-w-0 flex-1 space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-red-500">
                                                    #{idx + 1} {titleBadges[idx] || "Option"}
                                                  </span>
                                                  <span className="studio-subtle font-mono text-[10px]">
                                                    {titleOpt.length}/100 chars
                                                  </span>
                                                </div>
                                                <p className="studio-text text-xs font-medium leading-snug">
                                                  {titleOpt}
                                                </p>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  void handleCopySeoText(copyKey, titleOpt)
                                                }
                                                className="studio-subcard studio-text inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium hover:border-red-500/40"
                                              >
                                                {copiedSeoKey === copyKey ? (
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
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {descText && (
                                    <div className="studio-border border-t pt-2.5">
                                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                                        <span className="studio-muted text-[11px] font-semibold uppercase tracking-wider">
                                          Optimized Description (with Hashtags)
                                        </span>
                                        <div className="flex items-center gap-2">
                                          <span
                                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                              descText.length <= 5000
                                                ? "bg-emerald-500/15 text-emerald-500"
                                                : "bg-rose-500/15 text-rose-500"
                                            }`}
                                          >
                                            {descText.length.toLocaleString()} / 5,000 chars ·{" "}
                                            {descWords} words
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleCopySeoText(`desc-${video.id}`, descText)
                                            }
                                            className="studio-input inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]"
                                          >
                                            {copiedSeoKey === `desc-${video.id}` ? (
                                              <>
                                                <Check className="h-3 w-3 text-emerald-500" />
                                                Copied
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="h-3 w-3" />
                                                Copy Description
                                              </>
                                            )}
                                          </button>
                                        </div>
                                      </div>
                                      <pre className="studio-muted max-h-64 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed">
                                        {descText}
                                      </pre>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        )}

                        <VideoGrowthTools
                          video={video}
                          onSendToClipper={(url) => {
                            setClipperUrl(url);
                            setAnalyticsTab("clipper");
                          }}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Scroll Pagination / End of List Footer */}
          {filteredVideos.length === 0 ? (
            <div className="studio-border studio-subtle rounded-xl border border-dashed py-10 text-center text-sm">
              No videos match your search filter.
            </div>
          ) : hasMoreVideos ? (
            <div
              ref={loadMoreRef}
              className="studio-card flex flex-col items-center justify-center gap-3 rounded-2xl border p-6 text-center"
            >
              <p className="studio-muted text-xs">
                Showing <strong className="studio-text">{visibleVideos.length}</strong> of{" "}
                <strong className="studio-text">{filteredVideos.length}</strong> videos
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(filteredVideos.length, prev + PAGE_SIZE)
                  )
                }
              >
                Load Next 25 Videos
              </Button>
            </div>
          ) : (
            <div className="studio-border studio-subtle rounded-2xl border border-dashed px-4 py-5 text-center text-xs font-medium">
              No more videos — showing all {filteredVideos.length} video
              {filteredVideos.length === 1 ? "" : "s"} in this scan.
            </div>
          )}
        </>
      )}
        </>
      )}
      {/* HD Thumbnail Audit & Competitor Comparison Modal */}
      {thumbPreviewVideo && (
        <ThumbnailAuditModal
          video={thumbPreviewVideo}
          onClose={() => setThumbPreviewVideo(null)}
        />
      )}
    </div>
  );
}

function MetricBox({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="studio-card rounded-2xl border p-5">
      <p className="studio-muted text-xs font-medium uppercase tracking-wider">
        {label}
      </p>
      <p className="studio-text mt-2 truncate text-2xl font-bold tracking-tight">
        {value}
      </p>
      <p className="studio-subtle mt-1 text-xs">{hint}</p>
    </div>
  );
}
