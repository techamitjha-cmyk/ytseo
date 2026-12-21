"use client";

import { useEffect, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  EyeOff,
  ListOrdered,
  Loader2,
  Pencil,
  Play,
  Square,
  Terminal,
  Timer,
  Trash2,
  Type,
} from "lucide-react";
import { useStudio } from "./StudioContext";
import {
  ACTIVE_STATUSES,
  formatClockHms,
  formatDurationShortLabel,
  formatPlayedDuration,
  formatUptime,
  getLiveCountdown,
  statusBadgeStyle,
  StreamJob,
} from "./types";

export function BroadcastJobList({
  items,
  totalCount,
}: {
  items: StreamJob[];
  totalCount?: number;
}) {
  const {
    user,
    loadingStreams,
    streams,
    nowMs,
    busyIds,
    selectedLogJobId,
    setSelectedLogJobId,
    handleAction,
    startDuplicate,
  } = useStudio();
  const [editingJobId, setEditingJobId] = useState<string | null>(null);

  const isAdmin = user.role === "ADMIN";
  const allTotal = totalCount ?? streams.length;

  if (loadingStreams) {
    return (
      <div className="studio-muted flex items-center justify-center py-12 text-sm">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading streams...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="studio-border studio-subtle rounded-xl border border-dashed px-4 py-12 text-center text-sm">
        {allTotal === 0
          ? "No broadcast jobs yet. Paste a YouTube URL to start streaming."
          : "No broadcasts match your search or status filter."}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((job) => {
        const isActive = ACTIVE_STATUSES.has(job.status);
        const isPreparing = job.status === "PREPARING" || job.status === "DOWNLOADING";
        const isBusy = Boolean(busyIds[job.id]);
        const isSelected = selectedLogJobId === job.id;
        const uptime = job.status === "LIVE" ? formatUptime(job.startedAt, nowMs) : "";
        const countdown = getLiveCountdown(job, nowMs);
        const playedDuration = !isActive ? formatPlayedDuration(job.startedAt, job.endedAt) : "";
        const playlistCount =
          job.youtubeUrls && job.youtubeUrls.length > 0 ? job.youtubeUrls.length : 1;
        const startClock = job.startedAt
          ? new Date(job.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "";
        const endClock = job.endedAt
          ? new Date(job.endedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "";

        return (
          <div
            key={job.id}
            className={`rounded-xl border p-4 transition ${
              isSelected ? "studio-nav-active" : "studio-subcard"
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {job.thumbnailUrl && (
                  <img
                    src={job.thumbnailUrl}
                    alt={job.title}
                    className="h-14 w-24 shrink-0 rounded-lg object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeStyle(
                        job.status
                      )}`}
                    >
                      {job.status === "LIVE" && (
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                      )}
                      {job.status}
                    </span>
                    <span className="studio-muted text-xs">
                      {job.resolution} · Key ****{job.streamKeyLast4}
                      {job.loop
                        ? job.durationHours
                          ? ` · Loop · Auto-stop ${formatDurationShortLabel(job.durationHours)}`
                          : " · Loop"
                        : job.durationHours
                        ? ` · Play Once · Auto-stop ${formatDurationShortLabel(job.durationHours)}`
                        : " · Play Once"}
                    </span>
                    {job.destinations && job.destinations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {job.destinations.map((d, i) => (
                          <span
                            key={`${d.platform}-${i}`}
                            className="studio-subcard studio-text rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize"
                          >
                            {d.platform} (****{d.keyLast4})
                          </span>
                        ))}
                      </div>
                    )}
                    {playlistCount > 1 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-500">
                        <ListOrdered className="h-3 w-3" />
                        {playlistCount} videos
                      </span>
                    )}
                    {job.tickerLive ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-500"
                        title="Live ticker control enabled"
                      >
                        <Type className="h-3 w-3" />
                        Live Ticker
                      </span>
                    ) : (
                      job.tickerText && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
                          style={{ backgroundColor: job.tickerColor || "#dc2626" }}
                          title={job.tickerText}
                        >
                          <Type className="h-3 w-3" />
                          Ticker
                        </span>
                      )
                    )}
                    {uptime && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500">
                        <Clock className="h-3 w-3" />
                        Live {uptime}
                      </span>
                    )}
                  </div>
                  <h4 className="studio-text mt-1 truncate text-sm font-semibold">
                    {job.title}
                  </h4>
                  <a
                    href={job.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="studio-muted block truncate text-xs hover:underline"
                  >
                    {job.youtubeUrl}
                  </a>
                  {isAdmin && job.user && (
                    <p className="studio-subtle mt-0.5 truncate text-[11px]">
                      Owner: {job.user.name} ({job.user.email})
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {isActive ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAction(job.id, "stop")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-500 transition hover:bg-rose-500/25 disabled:opacity-50"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleAction(job.id, "start")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Go Live
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedLogJobId(isSelected ? null : job.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    isSelected
                      ? "border-red-500/40 bg-red-500/10 text-red-500"
                      : "studio-input"
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" />
                  Logs
                </button>

                {!isActive && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingJobId((curr) => (curr === job.id ? null : job.id))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                      editingJobId === job.id
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                        : "studio-input"
                    }`}
                    title="Edit broadcast title, schedule, duration or ticker"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => startDuplicate(job)}
                  className="studio-input inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition hover:border-sky-500/40 hover:text-sky-500"
                  title="Reuse settings in Live Stream Studio"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Reuse
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAction(job.id, "delete")}
                  className="studio-input rounded-lg border p-1.5 transition hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-50"
                  aria-label="Delete stream job"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {job.status === "SCHEDULED" && job.scheduledStartAt && (
              <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-600 dark:text-sky-300">
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Scheduled to start automatically at{" "}
                  <strong>{new Date(job.scheduledStartAt).toLocaleString()}</strong>
                </span>
              </div>
            )}

            {countdown && (
              <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-500">
                    <Timer className="h-3.5 w-3.5" />
                    <span>Time Left:</span>
                    <span className="font-mono tabular-nums tracking-tight">
                      {countdown.remainingHms}
                    </span>
                  </span>
                  <span className="studio-muted text-[11px]">
                    Selected {countdown.targetHms} · Ends at {countdown.endsAtLabel} (
                    {countdown.progressPct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-500/20">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all duration-500"
                    style={{ width: `${countdown.progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {isPreparing && job.durationHours && job.durationHours > 0 && (
              <div className="studio-muted mt-3 flex items-center gap-1.5 rounded-lg border border-zinc-500/20 bg-zinc-500/5 px-3 py-1.5 text-[11px]">
                <Timer className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  Selected Duration:{" "}
                  <strong className="studio-text font-mono">
                    {formatClockHms(Math.round(job.durationHours * 3600))}
                  </strong>{" "}
                  (countdown begins once stream goes LIVE)
                </span>
              </div>
            )}

            {!isActive && (job.status === "STOPPED" || job.status === "ERROR") && (
              <>
                {playedDuration ? (
                  <div className="studio-muted mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-500">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Played Duration: {playedDuration}
                    </span>
                    <span className="text-[11px]">
                      {startClock && endClock ? `${startClock} → ${endClock} · ` : ""}
                      {playlistCount} video{playlistCount > 1 ? "s" : ""}
                    </span>
                  </div>
                ) : (
                  endClock && (
                    <div className="studio-subtle mt-2.5 flex items-center gap-1.5 text-[11px]">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>Ended at {endClock} (stopped before going LIVE)</span>
                    </div>
                  )
                )}
              </>
            )}

            {job.status === "LIVE" && job.tickerLive && (
              <LiveTickerControlBar job={job} />
            )}

            {!isActive && editingJobId === job.id && (
              <BroadcastQuickEditBar
                job={job}
                onClose={() => setEditingJobId(null)}
              />
            )}

            {job.errorMessage && (
              <p className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-500">
                {job.errorMessage}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function BroadcastQuickEditBar({
  job,
  onClose,
}: {
  job: StreamJob;
  onClose: () => void;
}) {
  const { fetchAll } = useStudio();
  const [title, setTitle] = useState(job.title);
  const [loop, setLoop] = useState(job.loop);
  const [durationHours, setDurationHours] = useState(
    job.durationHours ? String(job.durationHours) : ""
  );
  const [scheduleVal, setScheduleVal] = useState(() =>
    toLocalDatetimeInput(job.scheduledStartAt)
  );
  const [tickerText, setTickerText] = useState(job.tickerText || "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setErr(null);
    try {
      const parsedHours = durationHours.trim() ? Number(durationHours.trim()) : null;
      if (
        parsedHours !== null &&
        (!Number.isFinite(parsedHours) || parsedHours < 0.05 || parsedHours > 168)
      ) {
        setErr("Duration hours must be between 0.05 and 168 (or leave blank for unlimited).");
        setSaving(false);
        return;
      }

      const res = await fetch(`/api/streams/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          loop,
          durationHours: parsedHours,
          scheduledStartAt: scheduleVal ? new Date(scheduleVal).toISOString() : null,
          tickerText: tickerText.trim() || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErr(data.error || "Failed to update broadcast");
        return;
      }
      await fetchAll();
      onClose();
    } catch {
      setErr("Network error while updating broadcast.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="studio-input mt-3 space-y-2.5 rounded-xl border border-amber-500/30 p-3">
      <div className="flex items-center justify-between">
        <span className="studio-text text-xs font-semibold">Edit Saved Broadcast</span>
        <button
          type="button"
          onClick={onClose}
          className="studio-subtle text-[11px] hover:underline"
        >
          Close
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label className="studio-subtle mb-1 block text-[11px]">Broadcast Title</label>
          <input
            type="text"
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-red-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="studio-subtle mb-1 block text-[11px]">
            Schedule Start (leave blank for manual)
          </label>
          <input
            type="datetime-local"
            value={scheduleVal}
            onChange={(e) => setScheduleVal(e.target.value)}
            className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-red-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="studio-subtle mb-1 block text-[11px]">
            Duration Hours (blank = unlimited)
          </label>
          <input
            type="number"
            step="0.25"
            min="0.05"
            max="168"
            value={durationHours}
            onChange={(e) => setDurationHours(e.target.value)}
            placeholder="Unlimited"
            className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-red-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="studio-subtle mb-1 block text-[11px]">Bottom Ticker Text</label>
          <input
            type="text"
            maxLength={300}
            value={tickerText}
            onChange={(e) => setTickerText(e.target.value)}
            placeholder="Optional scrolling ticker..."
            className="studio-input w-full rounded-lg border px-2.5 py-1.5 text-xs focus:border-red-500 focus:outline-none"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <label className="studio-muted inline-flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={loop}
            onChange={(e) => setLoop(e.target.checked)}
            className="h-3.5 w-3.5 accent-red-600"
          />
          Loop continuously
        </label>
        <div className="flex items-center gap-2">
          {err && <span className="text-[11px] text-rose-500">{err}</span>}
          <button
            type="button"
            disabled={saving || !title.trim()}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3 w-3 animate-spin" />}
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

const LIVE_TICKER_COLORS: { value: string; label: string }[] = [
  { value: "#dc2626", label: "Red" },
  { value: "#111827", label: "Dark" },
  { value: "#b45309", label: "Gold" },
  { value: "#1d4ed8", label: "Blue" },
];

const LIVE_TICKER_SPEEDS: { value: number; label: string }[] = [
  { value: 60, label: "Slow" },
  { value: 90, label: "Normal" },
  { value: 135, label: "Fast" },
];

function LiveTickerControlBar({ job }: { job: StreamJob }) {
  const { fetchAll } = useStudio();
  const [text, setText] = useState(job.tickerText || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    setText(job.tickerText || "");
  }, [job.tickerText]);

  async function applyTicker(payload: {
    tickerText: string | null;
    tickerColor?: string;
    tickerSpeed?: number;
  }) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/streams/${job.id}/ticker`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ text: data.error || "Failed to update live ticker", isError: true });
        return;
      }
      setMsg({ text: payload.tickerText ? "Updated live!" : "Ticker removed!" });
      await fetchAll();
    } catch {
      setMsg({ text: "Network error updating ticker", isError: true });
    } finally {
      setBusy(false);
    }
  }

  const currentSpeed = job.tickerSpeed ?? 90;
  const currentColor = job.tickerColor || "#dc2626";
  const hasVisibleTicker = Boolean(job.tickerText);

  return (
    <div className="mt-3 space-y-2.5 rounded-xl border border-red-500/20 bg-red-500/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="studio-text flex items-center gap-1.5 text-xs font-semibold">
          <Type className="h-3.5 w-3.5 text-red-500" />
          Live Ticker Control
        </span>
        {msg && (
          <span
            className={`text-[11px] font-medium ${
              msg.isError ? "text-rose-500" : "text-emerald-500"
            }`}
          >
            {msg.text}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Enter scrolling message..."
          className="studio-input min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs focus:border-red-500 focus:outline-none"
        />
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() =>
            void applyTicker({
              tickerText: text.trim(),
              tickerColor: currentColor,
              tickerSpeed: currentSpeed,
            })
          }
          className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          {hasVisibleTicker ? "Update" : "Show"}
        </button>
        {hasVisibleTicker && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setText("");
              void applyTicker({ tickerText: null });
            }}
            className="studio-input inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium text-rose-500 transition hover:border-rose-500/40 disabled:opacity-50"
          >
            <EyeOff className="h-3 w-3" />
            Remove
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1">
          <span className="studio-subtle mr-0.5">Speed:</span>
          {LIVE_TICKER_SPEEDS.map((opt) => {
            const active =
              opt.value === 60
                ? currentSpeed <= 75
                : opt.value === 135
                ? currentSpeed >= 115
                : currentSpeed > 75 && currentSpeed < 115;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={busy || !hasVisibleTicker}
                onClick={() =>
                  void applyTicker({
                    tickerText: job.tickerText || text.trim() || null,
                    tickerColor: currentColor,
                    tickerSpeed: opt.value,
                  })
                }
                className={`rounded-md border px-2 py-0.5 font-medium transition disabled:opacity-40 ${
                  active ? "studio-nav-active" : "studio-border studio-muted"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <span className="studio-subtle mr-0.5">Bar:</span>
          {LIVE_TICKER_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              disabled={busy || !hasVisibleTicker}
              onClick={() =>
                void applyTicker({
                  tickerText: job.tickerText || text.trim() || null,
                  tickerColor: c.value,
                  tickerSpeed: currentSpeed,
                })
              }
              title={c.label}
              className={`h-5 w-5 rounded-full border transition disabled:opacity-40 ${
                currentColor === c.value ? "ring-2 ring-red-500 ring-offset-1" : "opacity-80"
              }`}
              style={{ backgroundColor: c.value }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function WorkerLogsPanel() {
  const { streams, selectedLogJobId, setSelectedLogJobId, logs, fetchLogs } =
    useStudio();

  if (!selectedLogJobId) return null;
  const selectedJob = streams.find((s) => s.id === selectedLogJobId);

  return (
    <div className="studio-card rounded-2xl border p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="studio-text flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
          <Terminal className="h-4 w-4 shrink-0 text-red-500" />
          <span className="shrink-0">Worker Logs</span>
          {selectedJob && (
            <span className="studio-muted truncate font-normal">
              — {selectedJob.title}
            </span>
          )}
        </h3>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => void fetchLogs(selectedLogJobId)}
            className="studio-muted text-xs hover:underline"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setSelectedLogJobId(null)}
            className="studio-subtle text-xs hover:underline"
          >
            Close
          </button>
        </div>
      </div>
      <div className="max-h-72 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs">
        {logs.length === 0 ? (
          <p className="text-zinc-500">No logs recorded yet for this job.</p>
        ) : (
          logs.map((entry) => (
            <div key={entry.id} className="mb-1 flex gap-2 leading-relaxed">
              <span className="shrink-0 text-zinc-500">
                {new Date(entry.createdAt).toLocaleTimeString()}
              </span>
              <span
                className={`min-w-0 break-words ${
                  entry.level === "error"
                    ? "text-rose-400"
                    : entry.level === "warn"
                    ? "text-amber-300"
                    : "text-zinc-200"
                }`}
              >
                {entry.message}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
