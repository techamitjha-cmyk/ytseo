"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CalendarClock,
  Clock,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ListOrdered,
  Loader2,
  Radio,
  Repeat,
  Type,
  Youtube,
} from "lucide-react";
import { BroadcastJobList, WorkerLogsPanel } from "@/components/BroadcastPanels";
import { useStudio } from "@/components/StudioContext";
import StreamingUpgradeGate from "@/components/views/StreamingUpgradeGate";
import {
  FREE_TRIAL_DURATION_HOURS,
  type YoutubePreview,
} from "@/components/types";
import {
  LIVE_SEO_PRESET_STORAGE_KEY,
  type PendingLiveSeoPreset,
} from "@/lib/seo-helpers";

const QUALITY_OPTIONS: {
  value: "480p" | "720p" | "1080p";
  label: string;
  bitrate: string;
}[] = [
  { value: "480p", label: "480p SD", bitrate: "1500 kbps" },
  { value: "720p", label: "720p HD", bitrate: "3000 kbps" },
  { value: "1080p", label: "1080p FHD", bitrate: "4500 kbps" },
];

const TICKER_COLOR_OPTIONS: {
  value: "#dc2626" | "#111827" | "#b45309" | "#1d4ed8";
  label: string;
}[] = [
  { value: "#dc2626", label: "Red" },
  { value: "#111827", label: "Dark" },
  { value: "#b45309", label: "Gold" },
  { value: "#1d4ed8", label: "Blue" },
];

const TICKER_SPEED_OPTIONS: { value: number; label: string }[] = [
  { value: 60, label: "Slow" },
  { value: 90, label: "Normal" },
  { value: 135, label: "Fast" },
];

export default function LiveStreamView({
  freeTrialMode = false,
  freeTrialUsed = false,
}: {
  freeTrialMode?: boolean;
  freeTrialUsed?: boolean;
} = {}) {
  const {
    streams,
    setSelectedLogJobId,
    fetchAll,
    actionError,
    setActionError,
    duplicatePreset,
    setDuplicatePreset,
  } = useStudio();

  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [preview, setPreview] = useState<YoutubePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [title, setTitle] = useState("");
  const [ytRtmpUrl, setYtRtmpUrl] = useState("rtmp://a.rtmp.youtube.com/live2");
  const [ytKey, setYtKey] = useState("");
  const [fbRtmpUrl, setFbRtmpUrl] = useState(
    "rtmps://live-api-s.facebook.com:443/rtmp/"
  );
  const [fbKey, setFbKey] = useState("");
  const [twRtmpUrl, setTwRtmpUrl] = useState("rtmp://live.twitch.tv/app");
  const [twKey, setTwKey] = useState("");
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [resolution, setResolution] = useState<"480p" | "720p" | "1080p">("720p");
  const [loop, setLoop] = useState(true);
  const [durationPreset, setDurationPreset] = useState<string>("unlimited");
  const [customHours, setCustomHours] = useState<string>("2");
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [watermarkData, setWatermarkData] = useState<string | null>(null);
  const [watermarkPos, setWatermarkPos] = useState<
    "top-left" | "top-right" | "bottom-left" | "bottom-right"
  >("top-right");
  const [tickerText, setTickerText] = useState("");
  const [tickerColor, setTickerColor] = useState<
    "#dc2626" | "#111827" | "#b45309" | "#1d4ed8"
  >("#dc2626");
  const [tickerSpeed, setTickerSpeed] = useState<number>(90);
  const [tickerLive, setTickerLive] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [clonedFromTitle, setClonedFromTitle] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LIVE_SEO_PRESET_STORAGE_KEY);
      if (!raw) return;
      window.localStorage.removeItem(LIVE_SEO_PRESET_STORAGE_KEY);
      const preset = JSON.parse(raw) as PendingLiveSeoPreset;
      if (preset.youtubeUrl) setYoutubeUrl(preset.youtubeUrl);
      if (preset.title) setTitle(preset.title);
      if (preset.tickerText) setTickerText(preset.tickerText);
      if (typeof preset.loop === "boolean") setLoop(preset.loop);
      setClonedFromTitle(preset.title || "Live SEO Preset");
    } catch {
      // Ignore invalid preset payload
    }
  }, []);

  useEffect(() => {
    if (!duplicatePreset) return;
    const urls =
      duplicatePreset.youtubeUrls && duplicatePreset.youtubeUrls.length > 0
        ? duplicatePreset.youtubeUrls.join("\n")
        : duplicatePreset.youtubeUrl;
    setYoutubeUrl(urls);
    setTitle(duplicatePreset.title);
    setResolution(duplicatePreset.resolution);
    setLoop(duplicatePreset.loop);
    if (!duplicatePreset.durationHours) {
      setDurationPreset("unlimited");
    } else {
      setDurationPreset("custom");
      setCustomHours(String(duplicatePreset.durationHours));
    }
    setTickerText(duplicatePreset.tickerText || "");
    if (
      duplicatePreset.tickerColor === "#dc2626" ||
      duplicatePreset.tickerColor === "#111827" ||
      duplicatePreset.tickerColor === "#b45309" ||
      duplicatePreset.tickerColor === "#1d4ed8"
    ) {
      setTickerColor(duplicatePreset.tickerColor);
    }
    if (duplicatePreset.tickerSpeed) {
      setTickerSpeed(duplicatePreset.tickerSpeed);
    }
    setTickerLive(Boolean(duplicatePreset.tickerLive));
    if (
      duplicatePreset.watermarkPos === "top-left" ||
      duplicatePreset.watermarkPos === "top-right" ||
      duplicatePreset.watermarkPos === "bottom-left" ||
      duplicatePreset.watermarkPos === "bottom-right"
    ) {
      setWatermarkPos(duplicatePreset.watermarkPos);
    }
    if (duplicatePreset.destinations && duplicatePreset.destinations.length > 0) {
      const yt = duplicatePreset.destinations.find((d) => d.platform === "youtube");
      const fb = duplicatePreset.destinations.find((d) => d.platform === "facebook");
      const tw = duplicatePreset.destinations.find((d) => d.platform === "twitch");
      if (yt?.rtmpUrl) setYtRtmpUrl(yt.rtmpUrl);
      if (fb?.rtmpUrl) setFbRtmpUrl(fb.rtmpUrl);
      if (tw?.rtmpUrl) setTwRtmpUrl(tw.rtmpUrl);
    }
    setClonedFromTitle(duplicatePreset.title);
    setDuplicatePreset(null);
  }, [duplicatePreset, setDuplicatePreset]);

  useEffect(() => {
    const trimmed = youtubeUrl.trim();
    if (!trimmed) {
      setPreview(null);
      setPreviewError(null);
      return;
    }

    const timeout = setTimeout(async () => {
      setLoadingPreview(true);
      setPreviewError(null);
      try {
        const res = await fetch("/api/youtube/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: trimmed }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPreview(null);
          setPreviewError(data.error || "Invalid YouTube URL");
        } else {
          setPreview(data as YoutubePreview);
        }
      } catch {
        setPreviewError("Could not validate YouTube URL");
      } finally {
        setLoadingPreview(false);
      }
    }, 450);

    return () => clearTimeout(timeout);
  }, [youtubeUrl]);

  function resolveDurationHours(): number | null {
    if (freeTrialMode) return FREE_TRIAL_DURATION_HOURS;
    if (!loop) return null;
    if (durationPreset === "unlimited") return null;
    if (durationPreset === "custom") {
      const n = Number(customHours);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    const n = Number(durationPreset);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function handleWatermarkFile(file: File | null) {
    if (!file) {
      setWatermarkData(null);
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setFormError("Watermark logo must be a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 450 * 1024) {
      setFormError("Watermark image must be 450 KB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setWatermarkData(reader.result);
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleCreate(autoStart: boolean) {
    setFormError(null);
    setActionError(null);

    const destinations = [
      { platform: "youtube" as const, rtmpUrl: ytRtmpUrl.trim(), streamKey: ytKey.trim() },
      { platform: "facebook" as const, rtmpUrl: fbRtmpUrl.trim(), streamKey: fbKey.trim() },
      { platform: "twitch" as const, rtmpUrl: twRtmpUrl.trim(), streamKey: twKey.trim() },
    ];
    const activeDestCount = destinations.filter((d) => d.streamKey.length > 0).length;
    if (activeDestCount === 0) {
      setFormError("Enter at least one Stream Key (YouTube, Facebook, or Twitch).");
      return;
    }

    if (scheduleEnabled) {
      if (!scheduleAt) {
        setFormError("Pick a future date & time or disable scheduling.");
        return;
      }
      const ts = new Date(scheduleAt).getTime();
      if (!Number.isFinite(ts) || ts <= Date.now() + 15000) {
        setFormError("Scheduled start time must be at least 1 minute in the future.");
        return;
      }
    }

    if (freeTrialMode) {
      if (preview && (preview.fromPlaylist || (preview.count ?? 1) > 1)) {
        setFormError(
          "Free Plan supports 1 single video URL only (4 minutes max). Upgrade to Gold or Diamond for playlists."
        );
        return;
      }
      if (resolution === "1080p") {
        setFormError("Free Plan supports up to 720p HD. Choose 480p or 720p.");
        return;
      }
    }

    if (!freeTrialMode && loop && durationPreset === "custom") {
      const parsedHours = Number(customHours);
      if (!Number.isFinite(parsedHours) || parsedHours < 0.1 || parsedHours > 168) {
        setFormError("Custom stream duration must be between 0.1 and 168 hours.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/streams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          youtubeUrl: youtubeUrl.trim(),
          title: title.trim() || undefined,
          destinations,
          resolution,
          loop,
          durationHours: resolveDurationHours(),
          scheduledStartAt:
            scheduleEnabled && scheduleAt ? new Date(scheduleAt).toISOString() : undefined,
          watermarkData: watermarkData || undefined,
          watermarkPos,
          tickerText: tickerText.trim() || undefined,
          tickerColor,
          tickerSpeed,
          tickerLive,
          autoStart: scheduleEnabled ? false : autoStart,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to create stream");
        return;
      }

      if (data.stream?.id) {
        setSelectedLogJobId(data.stream.id);
      }
      setYoutubeUrl("");
      setTitle("");
      setYtKey("");
      setFbKey("");
      setTwKey("");
      setScheduleEnabled(false);
      setScheduleAt("");
      setWatermarkData(null);
      setTickerText("");
      setTickerLive(false);
      setPreview(null);
      await fetchAll();
    } catch {
      setFormError("Network error while creating stream");
    } finally {
      setSubmitting(false);
    }
  }

  const liveCount = streams.filter((s) => s.status === "LIVE").length;
  const combinedError = formError || actionError;
  const videoCount = preview?.count ?? 1;
  const hasActiveTrial = streams.some((s) =>
    ["PREPARING", "DOWNLOADING", "LIVE", "STOPPING"].includes(s.status)
  );
  const trialExhausted =
    freeTrialMode &&
    !hasActiveTrial &&
    (freeTrialUsed ||
      streams.some((s) => s.startedAt !== null || s.status === "STOPPED"));

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
      {/* Left: Create Stream Studio Card or Upgrade Gate */}
      <section className="xl:col-span-5">
        {trialExhausted ? (
          <StreamingUpgradeGate compact trialCompleted />
        ) : (
        <div className="studio-card rounded-2xl border p-6">
          <div className="mb-5 flex items-center justify-between">
            <h3 className="studio-text flex items-center gap-2.5 text-lg font-semibold">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/15 text-red-500">
                <Youtube className="h-4 w-4" />
              </span>
              {freeTrialMode ? "Free 4-Min Live Broadcast" : "New Live Broadcast"}
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                freeTrialMode ? "pill-ok" : "studio-subcard studio-muted"
              }`}
            >
              {freeTrialMode ? "1 Video · 4m Free" : "RTMP Push"}
            </span>
          </div>

          {freeTrialMode && (
            <div className="mb-4 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
              Free Plan includes <strong>1 trial stream</strong> (1 single video, up to{" "}
              <strong>4 minutes</strong>, 720p max). Upgrade via <strong>UPI</strong> or{" "}
              <strong>PayPal</strong> for longer multi-video streams.
            </div>
          )}

          {clonedFromTitle && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-700 dark:text-sky-300">
              <span>
                Loaded settings from <strong>{clonedFromTitle}</strong>. Enter your Stream Key(s) below and launch!
              </span>
              <button
                type="button"
                onClick={() => setClonedFromTitle(null)}
                className="shrink-0 font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="studio-muted text-xs font-medium uppercase tracking-wider">
                  YouTube Video URL(s) — Max 3
                </label>
                {preview && (preview.fromPlaylist || videoCount > 1) && (
                  <span className="pill-ok inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold">
                    <ListOrdered className="h-3 w-3" />
                    {preview.fromPlaylist
                      ? `Playlist: first ${videoCount} video${videoCount > 1 ? "s" : ""}`
                      : `${videoCount} / 3 videos queued`}
                  </span>
                )}
              </div>
              <textarea
                rows={3}
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder={
                  "Paste 1 to 3 comma-separated video URLs, or 1 playlist URL (first 3 videos):\nhttps://www.youtube.com/watch?v=..., https://www.youtube.com/watch?v=..."
                }
                className="studio-input w-full rounded-xl border px-3.5 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500/40"
              />
              <p className="studio-subtle mt-1 text-[11px]">
                {freeTrialMode
                  ? "Free Plan supports 1 single YouTube video URL (no playlist or comma-separated links)."
                  : "Maximum 3 comma-separated video URLs. Playlist links automatically queue only the first 3 videos."}
              </p>
              {loadingPreview && (
                <p className="studio-muted mt-1.5 flex items-center gap-1.5 text-xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Validating link(s)...
                </p>
              )}
              {previewError && (
                <p className="mt-1.5 text-xs text-rose-500">{previewError}</p>
              )}
            </div>

            {preview && (
              <div className="studio-subcard flex gap-3 rounded-xl border p-3">
                <img
                  src={preview.thumbnailUrl}
                  alt={preview.title}
                  className="h-16 w-28 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="studio-text line-clamp-2 text-sm font-medium">
                    {preview.fromPlaylist && preview.playlistTitle
                      ? `${preview.playlistTitle} (First ${videoCount} video${
                          videoCount > 1 ? "s" : ""
                        })`
                      : videoCount > 1
                      ? `${preview.title} (+${videoCount - 1} more queued)`
                      : preview.title}
                  </p>
                  {preview.authorName && (
                    <p className="studio-muted mt-0.5 truncate text-xs">
                      {preview.authorName}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="studio-muted mb-1.5 block text-xs font-medium uppercase tracking-wider">
                Stream Title (Optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={preview?.title || "Auto-filled from YouTube"}
                className="studio-input w-full rounded-xl border px-3.5 py-2 text-sm transition focus:border-red-500 focus:outline-none"
              />
            </div>

            {/* 3 Separate RTMP Destinations (Leave Stream Key blank to skip platform) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="studio-muted text-xs font-medium uppercase tracking-wider">
                  Streaming Destinations (Leave Key Blank to Skip)
                </label>
                <span className="studio-subtle text-[10px]">
                  {[ytKey, fbKey, twKey].filter((k) => k.trim().length > 0).length} active
                </span>
              </div>

              {[
                {
                  id: "yt",
                  label: "YouTube Live",
                  url: ytRtmpUrl,
                  setUrl: setYtRtmpUrl,
                  keyVal: ytKey,
                  setKey: setYtKey,
                  placeholder: "YouTube stream key (leave blank to skip)",
                },
                {
                  id: "fb",
                  label: "Facebook Live",
                  url: fbRtmpUrl,
                  setUrl: setFbRtmpUrl,
                  keyVal: fbKey,
                  setKey: setFbKey,
                  placeholder: "Facebook persistent stream key (leave blank to skip)",
                },
                {
                  id: "tw",
                  label: "Twitch / Custom RTMP",
                  url: twRtmpUrl,
                  setUrl: setTwRtmpUrl,
                  keyVal: twKey,
                  setKey: setTwKey,
                  placeholder: "Twitch or custom stream key (leave blank to skip)",
                },
              ].map((dest) => {
                const isOn = dest.keyVal.trim().length >= 4;
                const keyVisible = Boolean(showKeys[dest.id]);
                return (
                  <div
                    key={dest.id}
                    className={`studio-subcard space-y-2 rounded-xl border p-3 transition ${
                      isOn ? "border-emerald-500/40" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="studio-text text-xs font-semibold">{dest.label}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          isOn ? "pill-ok" : "studio-border studio-subtle"
                        }`}
                      >
                        {isOn ? "Enabled" : "Off (Blank)"}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={dest.url}
                      onChange={(e) => dest.setUrl(e.target.value)}
                      placeholder="rtmp:// or rtmps://"
                      className="studio-input w-full rounded-lg border px-3 py-1.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                    <div className="relative">
                      <input
                        type={keyVisible ? "text" : "password"}
                        value={dest.keyVal}
                        onChange={(e) => dest.setKey(e.target.value)}
                        placeholder={dest.placeholder}
                        className="studio-input w-full rounded-lg border py-1.5 pl-3 pr-9 text-xs focus:border-red-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowKeys((prev) => ({ ...prev, [dest.id]: !prev[dest.id] }))
                        }
                        className="studio-subtle absolute right-2.5 top-2 hover:opacity-80"
                        aria-label={`Toggle ${dest.label} key`}
                      >
                        {keyVisible ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
              <p className="studio-subtle text-[11px]">
                All entered stream keys are encrypted with AES-256-GCM. Fill 2–3 keys to
                simulcast together (Diamond Plan).
              </p>
            </div>

            <div>
              <label className="studio-muted mb-1.5 block text-xs font-medium uppercase tracking-wider">
                Output Quality
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {QUALITY_OPTIONS.map((opt) => {
                  const selected = resolution === opt.value;
                  const lockedOnFree = freeTrialMode && opt.value === "1080p";
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={lockedOnFree}
                      onClick={() => setResolution(opt.value)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${
                        lockedOnFree
                          ? "studio-subcard studio-subtle cursor-not-allowed opacity-50"
                          : selected
                          ? "studio-nav-active"
                          : "studio-subcard studio-muted"
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="studio-subtle text-[10px]">
                        {lockedOnFree ? "Paid Plan" : opt.bitrate}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="studio-subcard studio-text flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm">
              <span className="flex items-center gap-2.5">
                <Repeat className="studio-muted h-4 w-4 shrink-0" />
                <span>
                  <span className="block text-xs font-medium">Loop Broadcast</span>
                  <span className="studio-subtle block text-[11px]">
                    {freeTrialMode
                      ? "Loops video if shorter than 4 mins; always stops at 04:00."
                      : loop
                      ? "Repeats queued videos until Stream Duration ends or you click Stop."
                      : "Loop off — plays queued video(s) once and ends automatically when done."}
                  </span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={loop}
                onChange={(e) => setLoop(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-red-600"
              />
            </label>

            {freeTrialMode ? (
              <div className="studio-subcard studio-muted flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs">
                <Clock className="h-4 w-4 shrink-0 text-amber-500" />
                <span>
                  Free Trial Limit: Broadcast auto-stops after{" "}
                  <strong className="studio-text">4 minutes</strong> (00:04:00).
                </span>
              </div>
            ) : loop ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="studio-muted mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider">
                    <Clock className="h-3.5 w-3.5" />
                    Stream Duration (Loop Time)
                  </label>
                  <select
                    value={durationPreset}
                    onChange={(e) => setDurationPreset(e.target.value)}
                    className="studio-input h-10 w-full rounded-xl border px-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="unlimited">Unlimited (Until Stop)</option>
                    <option value="0.5">30 Minutes (0.5h)</option>
                    <option value="1">1 Hour</option>
                    <option value="2">2 Hours</option>
                    <option value="4">4 Hours</option>
                    <option value="6">6 Hours</option>
                    <option value="8">8 Hours</option>
                    <option value="12">12 Hours</option>
                    <option value="24">24 Hours</option>
                    <option value="custom">Custom Hours...</option>
                  </select>
                </div>

                {durationPreset === "custom" && (
                  <div>
                    <label className="studio-muted mb-1.5 block text-xs font-medium uppercase tracking-wider">
                      Hours (0.1 – 168)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      max="168"
                      value={customHours}
                      onChange={(e) => setCustomHours(e.target.value)}
                      placeholder="e.g. 3"
                      className="studio-input h-10 w-full rounded-xl border px-3 text-sm focus:border-red-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="studio-subcard studio-muted flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs">
                <Clock className="h-4 w-4 shrink-0 text-amber-500" />
                <span>
                  Auto-End Active: Stream will automatically stop after all queued video(s) finish once.
                </span>
              </div>
            )}

            {/* Scrolling Bottom Ticker */}
            <div className="studio-subcard space-y-3 rounded-xl border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="studio-muted flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider">
                  <Type className="h-3.5 w-3.5 text-red-500" />
                  Bottom Scrolling Ticker (Optional)
                </label>
                <span className="studio-subtle text-[10px]">
                  {tickerText.length}/300
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={300}
                  value={tickerText}
                  onChange={(e) => setTickerText(e.target.value)}
                  placeholder="e.g. Subscribe & Join Daily Live at 7 AM • जय माँ दुर्गा"
                  className="studio-input min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                />
                {tickerText.trim() && (
                  <button
                    type="button"
                    onClick={() => setTickerText("")}
                    className="studio-input shrink-0 rounded-xl border px-3 py-2 text-xs font-medium text-rose-500 transition hover:border-rose-500/40"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="studio-subtle text-[11px]">Bar:</span>
                  {TICKER_COLOR_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTickerColor(opt.value)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                        tickerColor === opt.value
                          ? "studio-text border-red-500 font-semibold"
                          : "studio-border studio-muted"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/30"
                        style={{ backgroundColor: opt.value }}
                      />
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="studio-subtle text-[11px]">Speed:</span>
                  {TICKER_SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTickerSpeed(opt.value)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                        tickerSpeed === opt.value
                          ? "studio-nav-active"
                          : "studio-border studio-muted"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {tickerText.trim() ? (
                <div
                  className="overflow-hidden rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: tickerColor }}
                >
                  <p className="truncate">{tickerText.trim()}</p>
                </div>
              ) : (
                <p className="studio-subtle text-[11px]">
                  Leave blank to start without a ticker (if Live Control is checked, you can
                  still show/edit/remove it later on the LIVE card).
                </p>
              )}

              <label className="studio-border flex cursor-pointer items-center justify-between gap-2.5 border-t pt-2.5 text-xs">
                <span>
                  <span className="studio-text block font-medium">
                    Live Control While On Air (Slow / Fast / Edit / Remove)
                  </span>
                  <span className="studio-subtle block text-[10px]">
                    {tickerLive
                      ? "On: Slow / Normal / Fast, Edit Text & Remove Bar buttons will show on the LIVE job card (uses live CPU)."
                      : "Off: Zero live CPU when pre-baked (recommended for max concurrent streams)."}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={tickerLive}
                  onChange={(e) => setTickerLive(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-red-600"
                />
              </label>
            </div>

            {/* Channel Logo / Watermark (Optional) */}
            <div className="studio-subcard space-y-2.5 rounded-xl border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="studio-muted flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider">
                  <ImageIcon className="h-3.5 w-3.5 text-red-500" />
                  Channel Logo Watermark (Optional)
                </label>
                {watermarkData && (
                  <button
                    type="button"
                    onClick={() => setWatermarkData(null)}
                    className="text-[11px] font-medium text-rose-500 hover:underline"
                  >
                    Remove Logo
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleWatermarkFile(e.target.files?.[0] ?? null)}
                  className="studio-muted text-xs file:mr-2.5 file:rounded-lg file:border file:border-zinc-300 file:bg-transparent file:px-2.5 file:py-1 file:text-xs file:font-medium dark:file:border-zinc-700"
                />
                {watermarkData && (
                  <img
                    src={watermarkData}
                    alt="Watermark preview"
                    className="h-8 w-auto rounded border bg-black/20 p-0.5"
                  />
                )}
              </div>

              {watermarkData && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="studio-subtle text-[11px]">Corner:</span>
                  {(
                    [
                      { id: "top-right", label: "Top Right" },
                      { id: "top-left", label: "Top Left" },
                      { id: "bottom-right", label: "Bottom Right" },
                      { id: "bottom-left", label: "Bottom Left" },
                    ] as const
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => setWatermarkPos(pos.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                        watermarkPos === pos.id
                          ? "studio-nav-active"
                          : "studio-border studio-muted"
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Schedule Start Time (Optional) */}
            <div className="studio-subcard space-y-2.5 rounded-xl border p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-sky-500" />
                  <span>
                    <span className="studio-text block font-medium">
                      Schedule Start Date &amp; Time
                    </span>
                    <span className="studio-subtle block text-[10px]">
                      Automatically starts streaming at your chosen date &amp; time.
                    </span>
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={scheduleEnabled}
                  onChange={(e) => setScheduleEnabled(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-red-600"
                />
              </label>

              {scheduleEnabled && (
                <input
                  type="datetime-local"
                  value={scheduleAt}
                  onChange={(e) => setScheduleAt(e.target.value)}
                  className="studio-input w-full rounded-xl border px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                />
              )}
            </div>

            {combinedError && (
              <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{combinedError}</span>
              </div>
            )}

            <div className="flex flex-col gap-3 pt-1 sm:flex-row">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCreate(true)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-red-600/20 transition hover:from-red-500 hover:to-rose-500 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : scheduleEnabled ? (
                  <CalendarClock className="h-4 w-4" />
                ) : (
                  <Radio className="h-4 w-4" />
                )}
                {scheduleEnabled ? "Schedule Broadcast" : "Create & Go Live"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCreate(false)}
                className="studio-subcard studio-text rounded-xl border px-4 py-2.5 text-sm font-medium transition hover:opacity-80 disabled:opacity-50"
              >
                Save Draft
              </button>
            </div>
          </div>
        </div>
        )}
      </section>

      {/* Right: Streams Queue & Live Logs */}
      <section className="space-y-6 xl:col-span-7">
        <div className="studio-card rounded-2xl border p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="studio-text flex items-center gap-2 text-lg font-semibold">
              <Activity className="h-5 w-5 text-red-500" />
              Broadcast Jobs ({streams.length})
            </h3>
            {liveCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-500">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                {liveCount} On Air
              </span>
            )}
          </div>
          <BroadcastJobList items={streams} />
        </div>

        <WorkerLogsPanel />
      </section>
    </div>
  );
}
