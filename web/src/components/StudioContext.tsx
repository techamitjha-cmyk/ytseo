"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Menu, Moon, RefreshCw, Sun } from "lucide-react";
import Sidebar from "./Sidebar";
import {
  ACTIVE_STATUSES,
  HealthState,
  SessionUser,
  StreamJob,
  StreamLog,
} from "./types";

interface StudioContextValue {
  user: SessionUser;
  setUser: React.Dispatch<React.SetStateAction<SessionUser>>;
  health: HealthState | null;
  streams: StreamJob[];
  loadingStreams: boolean;
  nowMs: number;
  selectedLogJobId: string | null;
  setSelectedLogJobId: (id: string | null) => void;
  logs: StreamLog[];
  busyIds: Record<string, boolean>;
  actionError: string | null;
  setActionError: (msg: string | null) => void;
  fetchAll: () => Promise<void>;
  fetchLogs: (jobId: string) => Promise<void>;
  handleAction: (id: string, action: "start" | "stop" | "delete") => Promise<void>;
  duplicatePreset: StreamJob | null;
  setDuplicatePreset: (job: StreamJob | null) => void;
  startDuplicate: (job: StreamJob) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error("useStudio must be used inside StudioProvider");
  }
  return ctx;
}

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/overview": {
    title: "Studio Overview",
    subtitle: "Monitor active broadcasts, stream capacity, and recent activity.",
  },
  "/live-stream": {
    title: "Live Stream Studio",
    subtitle: "Paste any YouTube video URL and broadcast it live via RTMP.",
  },
  "/analytics": {
    title: "Channel Analytics & Tag Optimizer",
    subtitle: "Scan any YouTube channel, spot SEO problems, and copy high-ranking tags.",
  },
  "/ai-studio": {
    title: "AI Creator Studio",
    subtitle: "Priority Social-Media Creator, Text, Images, Voice (TTS/STT), Resume, Translator & Slides.",
  },
  "/storyboard": {
    title: "Storyboard to Video Studio",
    subtitle: "AI story builder, character consistency, regional voiceovers & 16:9 / 9:16 / 1:1 Shorts/Reels export.",
  },
  "/tools": {
    title: "PDF, Media & Free Utilities",
    subtitle: "Compress & convert images/video/audio, remove backgrounds, PDF↔Word, formatters, QR & calculators.",
  },
  "/broadcasts": {
    title: "All Broadcasts",
    subtitle: "Search, restart, inspect logs, or clean up saved stream jobs.",
  },
  "/profile": {
    title: "Your Profile",
    subtitle: "Manage your personal details, mobile number, and stream quota.",
  },
  "/admin/users": {
    title: "User Access Panel",
    subtitle: "Create users, assign allowed pages, and manage account access.",
  },
  "/admin/system": {
    title: "System Health",
    subtitle: "Live status of PostgreSQL, Node Worker, yt-dlp, and FFmpeg.",
  },
};

export function StudioProvider({
  initialUser,
  children,
}: {
  initialUser: SessionUser;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser>(initialUser);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  const [health, setHealth] = useState<HealthState | null>(null);
  const [streams, setStreams] = useState<StreamJob[]>([]);
  const [loadingStreams, setLoadingStreams] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedLogJobId, setSelectedLogJobId] = useState<string | null>(null);
  const [logs, setLogs] = useState<StreamLog[]>([]);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [duplicatePreset, setDuplicatePreset] = useState<StreamJob | null>(null);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (next === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    try {
      localStorage.setItem("yt_stream_theme", next);
    } catch {
      // Ignore storage errors
    }
  }

  const fetchAll = useCallback(async () => {
    try {
      const [healthRes, streamsRes] = await Promise.all([
        fetch("/api/health", { cache: "no-store" }),
        fetch("/api/streams", { cache: "no-store" }),
      ]);
      if (healthRes.status === 401 || streamsRes.status === 401) {
        router.replace("/");
        router.refresh();
        return;
      }
      if (healthRes.ok) {
        setHealth((await healthRes.json()) as HealthState);
      }
      if (streamsRes.ok) {
        const data = (await streamsRes.json()) as { streams: StreamJob[] };
        setStreams(data.streams);
      }
    } catch {
      setHealth(null);
    } finally {
      setLoadingStreams(false);
    }
  }, [router]);

  const fetchLogs = useCallback(async (jobId: string) => {
    try {
      const res = await fetch(`/api/streams/${jobId}/logs`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { logs: StreamLog[] };
        setLogs(data.logs);
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const hasActive = streams.some((s) => ACTIVE_STATUSES.has(s.status));
    const intervalMs = hasActive ? 2500 : 8000;
    const timer = setInterval(() => {
      void fetchAll();
      if (selectedLogJobId) {
        void fetchLogs(selectedLogJobId);
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [streams, selectedLogJobId, fetchAll, fetchLogs]);

  const hasLive = streams.some((s) => s.status === "LIVE");

  useEffect(() => {
    if (!hasLive) return;
    setNowMs(Date.now());
    const ticker = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(ticker);
  }, [hasLive]);

  useEffect(() => {
    if (selectedLogJobId) {
      void fetchLogs(selectedLogJobId);
    } else {
      setLogs([]);
    }
  }, [selectedLogJobId, fetchLogs]);

  async function handleAction(id: string, action: "start" | "stop" | "delete") {
    setBusyIds((prev) => ({ ...prev, [id]: true }));
    setActionError(null);
    try {
      const res =
        action === "delete"
          ? await fetch(`/api/streams/${id}`, { method: "DELETE" })
          : await fetch(`/api/streams/${id}/${action}`, { method: "POST" });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(data.error || `Failed to ${action} stream`);
      } else {
        if (action === "delete" && selectedLogJobId === id) {
          setSelectedLogJobId(null);
        }
        if (action === "start") {
          setSelectedLogJobId(id);
        }
      }

      await fetchAll();
      if (selectedLogJobId === id && action !== "delete") {
        await fetchLogs(id);
      }
    } catch {
      setActionError(`Network error while trying to ${action} stream`);
    } finally {
      setBusyIds((prev) => ({ ...prev, [id]: false }));
    }
  }

  function startDuplicate(job: StreamJob) {
    setDuplicatePreset(job);
    if (pathname !== "/live-stream") {
      router.push("/live-stream");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/");
    router.refresh();
  }

  const isAdmin = user.role === "ADMIN";
  const headerMeta = ROUTE_TITLES[pathname] ?? {
    title: "YT Stream Studio",
    subtitle: "Live Broadcast Workspace",
  };

  return (
    <StudioContext.Provider
      value={{
        user,
        setUser,
        health,
        streams,
        loadingStreams,
        nowMs,
        selectedLogJobId,
        setSelectedLogJobId,
        logs,
        busyIds,
        actionError,
        setActionError,
        fetchAll,
        fetchLogs,
        handleAction,
        duplicatePreset,
        setDuplicatePreset,
        startDuplicate,
      }}
    >
      <div className="studio-page relative flex min-h-screen">
        <Sidebar
          user={user}
          onLogout={() => void handleLogout()}
          streams={streams}
          onSelectLogJob={(id) => setSelectedLogJobId(id)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="studio-header sticky top-0 z-30 border-b px-4 py-4 backdrop-blur-xl sm:px-8">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="studio-subcard studio-text inline-flex h-9 w-9 items-center justify-center rounded-lg border lg:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div>
                  <h2 className="studio-text text-xl font-bold tracking-tight">
                    {headerMeta.title}
                  </h2>
                  <p className="studio-muted text-xs">{headerMeta.subtitle}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {isAdmin ? (
                  <>
                    <StatusPill label="Postgres" ok={health?.db ?? false} />
                    <StatusPill label="Worker" ok={health?.worker.reachable ?? false} />
                    <StatusPill label="yt-dlp" ok={health?.worker.tools.ytDlp ?? false} />
                    <StatusPill label="FFmpeg" ok={health?.worker.tools.ffmpeg ?? false} />
                  </>
                ) : (
                  <StatusPill label="Studio Ready" ok={health?.ok ?? false} />
                )}
                {health?.worker.reachable && (
                  <span className="studio-subcard studio-muted rounded-full border px-3 py-1">
                    Slots: {health.worker.activeStreams}/
                    {isAdmin ? health.worker.maxConcurrentStreams : user.maxStreams}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void fetchAll()}
                  className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition hover:opacity-80"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition hover:opacity-80"
                  aria-label="Toggle dark and light mode"
                >
                  {theme === "dark" ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      Light Mode
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-indigo-600" />
                      Dark Mode
                    </>
                  )}
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
        </div>
      </div>
    </StudioContext.Provider>
  );
}

export function StatusPill({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
        ok ? "pill-ok" : "pill-err"
      }`}
    >
      {ok ? (
        <CheckCircle2 className="h-3.5 w-3.5" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5" />
      )}
      {label}
    </span>
  );
}
