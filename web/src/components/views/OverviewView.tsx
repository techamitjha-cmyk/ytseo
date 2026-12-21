"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, BarChart3, Sparkles } from "lucide-react";
import AudioStudioPanel from "@/components/AudioStudioPanel";
import { BroadcastJobList } from "@/components/BroadcastPanels";
import ChannelSeoOverviewPanel from "@/components/ChannelSeoOverviewPanel";
import { useStudio } from "@/components/StudioContext";

export default function OverviewView() {
  const { user, health, streams } = useStudio();
  const isAdmin = user.role === "ADMIN";

  const stats = useMemo(() => {
    const live = streams.filter((s) => s.status === "LIVE").length;
    const preparing = streams.filter(
      (s) => s.status === "PREPARING" || s.status === "DOWNLOADING"
    ).length;
    const looped = streams.filter((s) => s.loop).length;
    const errors = streams.filter((s) => s.status === "ERROR").length;
    return { total: streams.length, live, preparing, looped, errors };
  }, [streams]);

  const canGoLive = isAdmin || user.allowedPages.includes("live-stream");
  const canAnalytics = isAdmin || user.allowedPages.includes("analytics");
  const canViewAll = isAdmin || user.allowedPages.includes("broadcasts");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Live Now"
          value={String(stats.live)}
          hint={
            stats.preparing > 0
              ? `${stats.preparing} preparing/downloading`
              : "Broadcasting RTMP"
          }
        />
        <StatCard
          label="Saved Streams"
          value={String(stats.total)}
          hint={isAdmin ? "All accounts combined" : "Your saved broadcasts"}
        />
        <StatCard
          label="24/7 Loop Enabled"
          value={String(stats.looped)}
          hint="Continuous loop jobs"
        />
        <StatCard
          label="Stream Slots"
          value={
            health?.worker.reachable
              ? `${health.worker.activeStreams}/${
                  isAdmin ? health.worker.maxConcurrentStreams : user.maxStreams
                }`
              : "Offline"
          }
          hint={
            !health?.worker.reachable
              ? "Worker offline"
              : stats.errors > 0
              ? `${stats.errors} job(s) with error`
              : "Worker ready"
          }
        />
      </div>

      {canGoLive ? (
        <div className="studio-card flex flex-col justify-between gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-medium text-red-500">
              <Sparkles className="h-3 w-3" />
              Ready to Broadcast
            </div>
            <h3 className="studio-text mt-2 text-lg font-semibold">
              Start a new YouTube Live stream in seconds
            </h3>
            <p className="studio-muted mt-1 text-sm">
              Paste your YouTube video URL and stream key in the Live Stream studio.
            </p>
          </div>
          <Link
            href="/live-stream"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-red-600/20 transition hover:bg-red-500"
          >
            Open Live Stream
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        canAnalytics && (
          <div className="studio-card flex flex-col justify-between gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center">
            <div>
              <div className="pill-ok inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium">
                <BarChart3 className="h-3 w-3" />
                Free Plan Active
              </div>
              <h3 className="studio-text mt-2 text-lg font-semibold">
                Scan your YouTube channel &amp; generate high-ranking tags
              </h3>
              <p className="studio-muted mt-1 text-sm">
                Audit your video titles, descriptions, and tags in Channel Analytics, or test{" "}
                <strong>1 live stream (1 video, 4 mins free)</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/analytics"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-red-600/20 transition hover:bg-red-500"
              >
                Open Channel Analytics
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/live-stream"
                className="studio-subcard studio-text inline-flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition hover:border-red-500/50"
              >
                Try 4-Min Free Stream
              </Link>
            </div>
          </div>
        )
      )}

      {canGoLive && (
        <div className="studio-card rounded-2xl border p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="studio-text text-base font-semibold">Recent Broadcasts</h3>
            {canViewAll && (
              <Link
                href="/broadcasts"
                className="text-xs font-medium text-red-500 hover:text-red-400"
              >
                View all →
              </Link>
            )}
          </div>
          <BroadcastJobList items={streams.slice(0, 5)} />
        </div>
      )}

      <ChannelSeoOverviewPanel />

      <AudioStudioPanel />
    </div>
  );
}

function StatCard({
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
      <p className="studio-text mt-2 text-3xl font-bold tracking-tight">{value}</p>
      <p className="studio-subtle mt-1 text-xs">{hint}</p>
    </div>
  );
}
