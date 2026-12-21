"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useStudio } from "@/components/StudioContext";
import type { ChannelAuditRow, VideoAuditRow } from "@/components/types";

function formatCompact(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${abs}`;
}

function channelKey(audit: ChannelAuditRow): string {
  return (audit.channelHandle || audit.channelUrl || "").trim().toLowerCase();
}

function daysSinceLatestUpload(videos: VideoAuditRow[]): number | null {
  let latestTs = 0;
  for (const v of videos) {
    if (!v.publishedAt) continue;
    const ts = Date.parse(v.publishedAt);
    if (Number.isFinite(ts) && ts > latestTs) {
      latestTs = ts;
    }
  }
  if (!latestTs) return null;
  return Math.max(0, Math.floor((Date.now() - latestTs) / (1000 * 60 * 60 * 24)));
}

function summarizeAudit(audit: ChannelAuditRow) {
  const vids = audit.videos || [];
  const count = vids.length;
  const avgSeo =
    count > 0 ? Math.round(vids.reduce((a, v) => a + v.seoScore, 0) / count) : 0;
  const withOld = vids.filter((v) => v.oldTags.length > 0);
  const avgOldTag =
    withOld.length > 0
      ? Math.round(withOld.reduce((a, v) => a + v.oldAvgScore, 0) / withOld.length)
      : 0;
  const withNew = vids.filter((v) => v.newAvgScore > 0);
  const avgNewTag =
    withNew.length > 0
      ? Math.round(withNew.reduce((a, v) => a + v.newAvgScore, 0) / withNew.length)
      : 0;
  const totalViews = vids.reduce((a, v) => a + (v.views || 0), 0);
  const totalLikes = vids.reduce((a, v) => a + (v.likes || 0), 0);
  const totalComments = vids.reduce((a, v) => a + (v.comments || 0), 0);
  const missingTags = vids.filter((v) => v.oldTags.length === 0).length;
  const totalIssues = vids.reduce(
    (a, v) => a + (Array.isArray(v.issues) ? v.issues.length : 0),
    0
  );
  return {
    count,
    avgSeo,
    avgOldTag,
    avgNewTag,
    totalViews,
    totalLikes,
    totalComments,
    missingTags,
    totalIssues,
    daysSinceUpload: daysSinceLatestUpload(vids),
  };
}

function DeltaPill({ value, suffix = "" }: { value: number; suffix?: string }) {
  if (value === 0) {
    return (
      <span className="studio-subcard studio-subtle rounded-full border px-2 py-0.5 text-[10px] font-medium">
        0{suffix} vs prev
      </span>
    );
  }
  const positive = value > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
        positive
          ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
          : "border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-400"
      }`}
    >
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {positive ? "+" : ""}
      {formatCompact(value)}
      {suffix}
    </span>
  );
}

export default function ChannelSeoOverviewPanel() {
  const { user, streams } = useStudio();
  const canAnalytics = user.role === "ADMIN" || user.allowedPages.includes("analytics");
  const [audits, setAudits] = useState<ChannelAuditRow[]>([]);
  const [loading, setLoading] = useState(canAnalytics);

  useEffect(() => {
    if (!canAnalytics) {
      setLoading(false);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/analytics/scans", { cache: "no-store" });
        if (res.ok && active) {
          const data = (await res.json()) as { audits?: ChannelAuditRow[] };
          setAudits(Array.isArray(data.audits) ? data.audits : []);
        }
      } catch {
        // Ignore transient network errors on overview summary
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [canAnalytics]);

  const scheduledCount = useMemo(
    () => streams.filter((s) => s.status === "SCHEDULED").length,
    [streams]
  );

  const data = useMemo(() => {
    const completed = audits.filter((a) => a.status === "COMPLETED" && a.videos.length > 0);
    if (completed.length === 0) return null;

    const latest = completed[0];
    const latestKey = channelKey(latest);
    const previous = completed
      .slice(1)
      .find((a) => channelKey(a) === latestKey);

    const latestStats = summarizeAudit(latest);
    const prevStats = previous ? summarizeAudit(previous) : null;

    // Top 3 Quick Wins: prioritize videos with low SEO, missing tags, and high issue counts
    const quickWins = [...latest.videos]
      .sort((a, b) => {
        const aIssues = Array.isArray(a.issues) ? a.issues.length : 0;
        const bIssues = Array.isArray(b.issues) ? b.issues.length : 0;
        const aWeight = (100 - a.seoScore) + aIssues * 8 + (a.oldTags.length === 0 ? 15 : 0);
        const bWeight = (100 - b.seoScore) + bIssues * 8 + (b.oldTags.length === 0 ? 15 : 0);
        if (bWeight !== aWeight) return bWeight - aWeight;
        return (b.views || 0) - (a.views || 0);
      })
      .slice(0, 3);

    return { latest, previous, latestStats, prevStats, quickWins };
  }, [audits]);

  if (!canAnalytics) return null;

  if (loading) {
    return (
      <div className="studio-card rounded-2xl border p-6">
        <div className="studio-muted text-sm">Loading Channel SEO health…</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="studio-card flex flex-col justify-between gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
            <BarChart3 className="h-3 w-3" />
            Channel SEO Health
          </div>
          <h3 className="studio-text mt-2 text-base font-semibold">
            No channel audit yet — scan your channel to unlock quick wins
          </h3>
          <p className="studio-muted mt-1 text-xs">
            See your average SEO score, missing tags, top 3 fixes, and scan-over-scan growth right here.
          </p>
        </div>
        <Link
          href="/analytics"
          className="studio-subcard studio-text inline-flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition hover:border-red-500/50"
        >
          Run First Audit
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  const { latest, previous, latestStats, prevStats, quickWins } = data;
  const seoDelta = prevStats ? latestStats.avgSeo - prevStats.avgSeo : null;
  const viewsDelta = prevStats ? latestStats.totalViews - prevStats.totalViews : null;
  const likesDelta = prevStats ? latestStats.totalLikes - prevStats.totalLikes : null;
  const commentsDelta = prevStats ? latestStats.totalComments - prevStats.totalComments : null;

  return (
    <div className="studio-card space-y-5 rounded-2xl border p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-500">
            <BarChart3 className="h-3 w-3" />
            Channel SEO Health
          </div>
          <h3 className="studio-text mt-1.5 text-lg font-semibold">
            {latest.channelName || latest.channelHandle || "Audited Channel"}
          </h3>
          <p className="studio-subtle text-xs">
            Latest scan: {new Date(latest.createdAt).toLocaleDateString()} · {latestStats.count}{" "}
            video{latestStats.count === 1 ? "" : "s"} audited
            {previous
              ? ` · Compared with ${new Date(previous.createdAt).toLocaleDateString()}`
              : ""}
          </p>
        </div>
        <Link
          href="/analytics"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
        >
          Open Analytics &amp; Tools
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="studio-subcard rounded-xl border p-4">
          <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">
            Avg SEO Score
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span
              className={`text-2xl font-bold ${
                latestStats.avgSeo >= 75
                  ? "text-emerald-500"
                  : latestStats.avgSeo >= 50
                  ? "text-amber-500"
                  : "text-rose-500"
              }`}
            >
              {latestStats.avgSeo}/100
            </span>
            {seoDelta !== null && <DeltaPill value={seoDelta} suffix=" pts" />}
          </div>
          <p className="studio-subtle mt-1 text-[11px]">
            {latestStats.totalIssues} issue{latestStats.totalIssues === 1 ? "" : "s"} ·{" "}
            {latestStats.missingTags} missing tags
          </p>
        </div>

        <div className="studio-subcard rounded-xl border p-4">
          <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">
            Tag Score Uplift
          </p>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="studio-text text-2xl font-bold">
              {latestStats.avgOldTag}
            </span>
            {latestStats.avgNewTag > 0 && (
              <>
                <span className="studio-subtle text-sm">→</span>
                <span className="text-2xl font-bold text-emerald-500">
                  {latestStats.avgNewTag}
                </span>
              </>
            )}
          </div>
          <p className="studio-subtle mt-1 text-[11px]">
            {latestStats.avgNewTag > 0
              ? `+${Math.max(0, latestStats.avgNewTag - latestStats.avgOldTag)} avg score potential`
              : "Generate tags in Analytics to see uplift"}
          </p>
        </div>

        <div className="studio-subcard rounded-xl border p-4">
          <p className="studio-muted text-[11px] font-medium uppercase tracking-wider">
            Total Views (Scanned)
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="studio-text text-2xl font-bold">
              {formatCompact(latestStats.totalViews)}
            </span>
            {viewsDelta !== null && <DeltaPill value={viewsDelta} />}
          </div>
          <p className="studio-subtle mt-1 text-[11px]">
            {formatCompact(latestStats.totalLikes)} likes ·{" "}
            {formatCompact(latestStats.totalComments)} comments
          </p>
        </div>

        <div className="studio-subcard rounded-xl border p-4">
          <p className="studio-muted flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider">
            <CalendarClock className="h-3.5 w-3.5 text-sky-500" />
            Consistency
          </p>
          <div className="mt-1.5">
            <span className="studio-text text-2xl font-bold">
              {latestStats.daysSinceUpload === null
                ? "—"
                : latestStats.daysSinceUpload === 0
                ? "Today"
                : `${latestStats.daysSinceUpload}d ago`}
            </span>
          </div>
          <p className="studio-subtle mt-1 text-[11px]">
            Last upload · {scheduledCount} scheduled live
          </p>
        </div>
      </div>

      {/* Scan-over-scan Growth Comparison Strip */}
      {prevStats && previous && (
        <div className="studio-subcard flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 text-xs">
          <span className="studio-text font-semibold">Growth vs previous scan:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="studio-muted">SEO</span>
            <DeltaPill value={seoDelta ?? 0} suffix=" pts" />
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="studio-muted">Views</span>
            <DeltaPill value={viewsDelta ?? 0} />
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="studio-muted">Likes</span>
            <DeltaPill value={likesDelta ?? 0} />
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="studio-muted">Comments</span>
            <DeltaPill value={commentsDelta ?? 0} />
          </span>
        </div>
      )}

      {/* Top 3 Quick Wins */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h4 className="studio-text flex items-center gap-1.5 text-sm font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Top 3 Quick Wins to Fix First
          </h4>
          <Link
            href="/analytics"
            className="text-xs font-medium text-red-500 hover:text-red-400"
          >
            Fix in Analytics →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {quickWins.map((v) => {
            const issues = Array.isArray(v.issues) ? v.issues : [];
            const topIssue = issues[0]?.message || (v.oldTags.length === 0 ? "Missing tags" : "Optimize metadata");
            return (
              <Link
                key={v.id}
                href="/analytics"
                className="studio-subcard group flex flex-col justify-between rounded-xl border p-3.5 transition hover:border-red-500/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        v.seoScore >= 75
                          ? "bg-emerald-500/15 text-emerald-500"
                          : v.seoScore >= 50
                          ? "bg-amber-500/15 text-amber-500"
                          : "bg-rose-500/15 text-rose-500"
                      }`}
                    >
                      SEO {v.seoScore}/100
                    </span>
                    <span className="studio-subtle text-[10px]">
                      {formatCompact(v.views)} views
                    </span>
                  </div>
                  <p className="studio-text mt-2 line-clamp-2 text-xs font-semibold group-hover:text-red-500">
                    {v.title}
                  </p>
                </div>
                <p className="studio-muted mt-2 line-clamp-1 text-[11px]">
                  Fix: {topIssue}
                </p>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
