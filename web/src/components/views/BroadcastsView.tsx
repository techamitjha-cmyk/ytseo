"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { BroadcastJobList, WorkerLogsPanel } from "@/components/BroadcastPanels";
import { useStudio } from "@/components/StudioContext";
import type { StreamStatus } from "@/components/types";

export default function BroadcastsView() {
  const { streams } = useStudio();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | StreamStatus>("ALL");

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return streams.filter((job) => {
      if (statusFilter !== "ALL" && job.status !== statusFilter) return false;
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.youtubeUrl.toLowerCase().includes(q) ||
        job.youtubeVideoId.toLowerCase().includes(q)
      );
    });
  }, [streams, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="studio-card flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="studio-subtle absolute left-3 top-2.5 h-4 w-4" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, YouTube URL, or video ID..."
            className="studio-input w-full rounded-xl border py-2 pl-9 pr-3.5 text-sm focus:border-red-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "ALL", label: "All" },
              { key: "LIVE", label: "Live" },
              { key: "DOWNLOADING", label: "Downloading" },
              { key: "SCHEDULED", label: "Scheduled" },
              { key: "STOPPED", label: "Stopped" },
              { key: "ERROR", label: "Error" },
              { key: "IDLE", label: "Idle" },
            ] as const
          ).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                statusFilter === key
                  ? "bg-red-600 text-white"
                  : "studio-subcard studio-muted border"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="studio-card rounded-2xl border p-6">
        <BroadcastJobList items={filtered} />
      </div>

      <WorkerLogsPanel />
    </div>
  );
}
