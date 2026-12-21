"use client";

import { useState } from "react";
import { Cpu, HardDrive, Loader2, RefreshCw, Server } from "lucide-react";
import { StatusPill, useStudio } from "@/components/StudioContext";

export default function SystemHealthView() {
  const { health, fetchAll } = useStudio();
  const [updatingYtDlp, setUpdatingYtDlp] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const sys = health?.worker.system;
  const usedMemMb = sys ? Math.max(0, sys.totalMemMb - sys.freeMemMb) : 0;
  const memPct =
    sys && sys.totalMemMb > 0 ? Math.round((usedMemMb / sys.totalMemMb) * 100) : 0;

  async function handleUpdateYtDlp() {
    setUpdatingYtDlp(true);
    setUpdateMsg(null);
    try {
      const res = await fetch("/api/admin/ytdlp", { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; output?: string; error?: string };
      if (!res.ok || !data.ok) {
        setUpdateMsg(data.error || "Update failed");
      } else {
        setUpdateMsg("yt-dlp updated and verified successfully.");
        await fetchAll();
      }
    } catch {
      setUpdateMsg("Network error updating yt-dlp.");
    } finally {
      setUpdatingYtDlp(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <HealthDetailCard
          title="PostgreSQL Database"
          ok={health?.db ?? false}
          description="Stores encrypted stream jobs, statuses, and worker console logs."
          detail={health?.db ? "Connected and responding to queries." : "Database unreachable."}
        />
        <HealthDetailCard
          title="Node.js Streaming Worker"
          ok={health?.worker.reachable ?? false}
          description="Manages yt-dlp downloads and long-running FFmpeg RTMP child processes."
          detail={
            health?.worker.reachable
              ? `Active streams: ${health.worker.activeStreams} / ${health.worker.maxConcurrentStreams}`
              : "Worker HTTP service on port 4000 is unreachable."
          }
        />
        <div className="studio-card rounded-2xl border p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="studio-subcard studio-text flex h-9 w-9 items-center justify-center rounded-xl border">
                <Server className="h-4 w-4" />
              </span>
              <h3 className="studio-text text-base font-semibold">yt-dlp Media Extractor</h3>
            </div>
            <StatusPill
              label={health?.worker.tools.ytDlp ? "Healthy" : "Issue"}
              ok={health?.worker.tools.ytDlp ?? false}
            />
          </div>
          <p className="studio-muted mt-3 text-sm">
            Resolves and downloads YouTube video &amp; audio before RTMP broadcast.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="studio-subcard studio-text flex-1 rounded-lg border px-3 py-2 text-xs">
              {health?.worker.tools.ytDlp
                ? "Binary installed and ready."
                : "yt-dlp binary not found or misconfigured in worker/.env."}
            </p>
            <button
              type="button"
              disabled={updatingYtDlp}
              onClick={() => void handleUpdateYtDlp()}
              className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition hover:border-red-500/50 disabled:opacity-50"
            >
              {updatingYtDlp ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Update yt-dlp
            </button>
          </div>
          {updateMsg && (
            <p className="studio-muted mt-2 text-xs font-medium">{updateMsg}</p>
          )}
        </div>

        <HealthDetailCard
          title="FFmpeg Encoder"
          ok={health?.worker.tools.ffmpeg ?? false}
          description="Transcodes H.264/AAC at native frame rate and pushes RTMP stream."
          detail={
            health?.worker.tools.ffmpeg
              ? "Binary installed and ready."
              : "FFmpeg binary not found or misconfigured in worker/.env."
          }
        />
      </div>

      {/* VPS System Resources */}
      {sys && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="studio-card rounded-2xl border p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider studio-muted">
              <Cpu className="h-4 w-4 text-red-500" />
              CPU Cores &amp; Load
            </div>
            <p className="studio-text mt-2 text-2xl font-bold">
              {sys.cpuCount} vCPU
            </p>
            <p className="studio-subtle mt-1 text-xs">
              1m Load Avg: {sys.loadAvg1m}
            </p>
          </div>

          <div className="studio-card rounded-2xl border p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider studio-muted">
              <Server className="h-4 w-4 text-emerald-500" />
              Memory (RAM)
            </div>
            <p className="studio-text mt-2 text-2xl font-bold">
              {(usedMemMb / 1024).toFixed(1)} / {(sys.totalMemMb / 1024).toFixed(1)} GB
            </p>
            <p className="studio-subtle mt-1 text-xs">{memPct}% in use</p>
          </div>

          <div className="studio-card rounded-2xl border p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider studio-muted">
              <HardDrive className="h-4 w-4 text-sky-500" />
              Disk Space
            </div>
            <p className="studio-text mt-2 text-2xl font-bold">
              {sys.diskFreeGb !== null ? `${sys.diskFreeGb} GB free` : "N/A"}
            </p>
            <p className="studio-subtle mt-1 text-xs">
              {sys.diskTotalGb !== null ? `of ${sys.diskTotalGb} GB total` : "Statfs unavailable"}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function HealthDetailCard({
  title,
  ok,
  description,
  detail,
}: {
  title: string;
  ok: boolean;
  description: string;
  detail: string;
}) {
  return (
    <div className="studio-card rounded-2xl border p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="studio-subcard studio-text flex h-9 w-9 items-center justify-center rounded-xl border">
            <Server className="h-4 w-4" />
          </span>
          <h3 className="studio-text text-base font-semibold">{title}</h3>
        </div>
        <StatusPill label={ok ? "Healthy" : "Issue"} ok={ok} />
      </div>
      <p className="studio-muted mt-3 text-sm">{description}</p>
      <p className="studio-subcard studio-text mt-3 rounded-lg border px-3 py-2 text-xs">
        {detail}
      </p>
    </div>
  );
}
