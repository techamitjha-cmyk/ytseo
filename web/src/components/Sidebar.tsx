"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Film,
  Grid3X3,
  LayoutDashboard,
  ListVideo,
  LogOut,
  Radio,
  Server,
  Shield,
  Sparkles,
  UserCheck,
  UserCircle2,
  Wrench,
  X,
} from "lucide-react";
import { ACTIVE_STATUSES, AssignablePage, SessionUser, StreamJob } from "./types";

interface SidebarProps {
  user: SessionUser;
  onLogout: () => void;
  streams: StreamJob[];
  onSelectLogJob: (jobId: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const USER_NAV_ITEMS: {
  id: AssignablePage;
  href: string;
  label: string;
  description: string;
  icon: typeof Radio;
}[] = [
  {
    id: "overview",
    href: "/overview",
    label: "Overview",
    description: "Stats & active summary",
    icon: LayoutDashboard,
  },
  {
    id: "live-stream",
    href: "/live-stream",
    label: "Live Stream",
    description: "Go live from YouTube URL",
    icon: Radio,
  },
  {
    id: "analytics",
    href: "/analytics",
    label: "Channel Analytics",
    description: "Audit videos & rank tags",
    icon: BarChart3,
  },
  {
    id: "broadcasts",
    href: "/broadcasts",
    label: "All Broadcasts",
    description: "Saved & past streams",
    icon: ListVideo,
  },
  {
    id: "profile",
    href: "/profile",
    label: "Profile",
    description: "Account & mobile settings",
    icon: UserCircle2,
  },
];

const ADMIN_NAV_ITEMS: {
  id: string;
  href: string;
  label: string;
  description: string;
  icon: typeof Shield;
}[] = [
  {
    id: "users",
    href: "/admin/users",
    label: "User Access",
    description: "Create users & page access",
    icon: UserCheck,
  },
  {
    id: "system",
    href: "/admin/system",
    label: "System Health",
    description: "Worker, FFmpeg & DB",
    icon: Server,
  },
];

export default function Sidebar({
  user,
  onLogout,
  streams,
  onSelectLogJob,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const activeStreams = streams.filter((s) => ACTIVE_STATUSES.has(s.status));
  const liveCount = streams.filter((s) => s.status === "LIVE").length;
  const isAdmin = user.role === "ADMIN";

  const canUseCreatorSuite =
    isAdmin ||
    user.allowedPages.includes("overview") ||
    user.allowedPages.includes("analytics");

  const visibleUserItems = isAdmin
    ? USER_NAV_ITEMS
    : USER_NAV_ITEMS.filter((item) => user.allowedPages.includes(item.id));

  const creatorSuiteItems = canUseCreatorSuite
    ? [
        {
          id: "ai-studio",
          href: "/ai-studio",
          label: "AI Studio",
          description: "Social, text, image, voice, slides",
          icon: Sparkles,
        },
        {
          id: "storyboard",
          href: "/storyboard",
          label: "Storyboard Video",
          description: "16:9 / 9:16 / 1:1 · Shorts & Reels",
          icon: Film,
        },
        {
          id: "tools",
          href: "/tools",
          label: "PDF, Media & Tools",
          description: "Convert, BG remove, QR, code",
          icon: Wrench,
        },
        {
          id: "hub",
          href: "/hub",
          label: "All 20 Categories",
          description: "400+ AI, calc & dev tools",
          icon: Grid3X3,
        },
      ]
    : [];

  const renderNavLink = (item: {
    id: string;
    href: string;
    label: string;
    description: string;
    icon: typeof Radio;
  }) => {
    const Icon = item.icon;
    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link
        key={item.id}
        href={item.href}
        onClick={onCloseMobile}
        className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition ${
          isActive ? "studio-nav-active" : "studio-nav-idle"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              isActive
                ? "bg-red-500/15 text-red-500"
                : "studio-subcard studio-muted border"
            }`}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <div className="text-sm font-medium">{item.label}</div>
            <div className="studio-subtle text-[11px]">{item.description}</div>
          </div>
        </div>

        {item.id === "live-stream" && liveCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-500 ring-1 ring-red-500/30">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
            {liveCount}
          </span>
        )}
        {item.id === "ai-studio" && (
          <span className="rounded-full bg-gradient-to-r from-red-600 to-orange-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
            HOT
          </span>
        )}
        {item.id === "broadcasts" && streams.length > 0 && (
          <span className="studio-subcard studio-muted rounded-full border px-2 py-0.5 text-[11px]">
            {streams.length}
          </span>
        )}
      </Link>
    );
  };

  const content = (
    <div className="studio-sidebar flex h-full flex-col border-r transition-colors">
      {/* Brand Header */}
      <div className="studio-border flex items-center justify-between border-b px-5 py-5">
        <Link href={visibleUserItems[0]?.href || "/live-stream"} className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-700 text-white shadow-lg shadow-red-600/25">
            <Radio className="h-5 w-5" />
          </div>
          <div>
            <h1 className="studio-text text-base font-bold tracking-tight">
              YT Stream Studio
            </h1>
            <p className="studio-muted text-[11px]">AI, Media &amp; YouTube Suite</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          className="studio-nav-idle rounded-lg p-1.5 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation List */}
      <div className="flex-1 overflow-y-auto px-3 py-5">
        <p className="studio-subtle mb-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider">
          YouTube Studio
        </p>
        <nav className="space-y-1.5">{visibleUserItems.map(renderNavLink)}</nav>

        {creatorSuiteItems.length > 0 && (
          <div className="mt-6">
            <p className="studio-subtle mb-2.5 flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider">
              <Sparkles className="h-3 w-3 text-red-500" />
              AI &amp; Tools Suite
            </p>
            <nav className="space-y-1.5">{creatorSuiteItems.map(renderNavLink)}</nav>
          </div>
        )}

        {isAdmin && (
          <div className="mt-7">
            <p className="studio-subtle mb-2.5 flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider">
              <Shield className="h-3 w-3 text-red-500" />
              Admin Access
            </p>
            <nav className="space-y-1.5">{ADMIN_NAV_ITEMS.map(renderNavLink)}</nav>
          </div>
        )}

        {/* Active Live Quick List */}
        {(isAdmin || user.allowedPages.includes("live-stream")) && (
          <div className="mt-7">
            <div className="mb-2.5 flex items-center justify-between px-3">
              <p className="studio-subtle text-[11px] font-semibold uppercase tracking-wider">
                Active Channels
              </p>
              <span className="studio-subtle text-[11px]">{activeStreams.length}</span>
            </div>

            {activeStreams.length === 0 ? (
              <div className="studio-subcard studio-subtle mx-1 rounded-xl border border-dashed px-3 py-3 text-xs">
                No active broadcasts right now.
              </div>
            ) : (
              <div className="space-y-1.5">
                {activeStreams.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => {
                      onSelectLogJob(job.id);
                      router.push("/live-stream");
                      onCloseMobile();
                    }}
                    className="studio-subcard flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition hover:border-red-500/40"
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        job.status === "LIVE"
                          ? "animate-pulse bg-red-500"
                          : "bg-amber-400"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="studio-text truncate text-xs font-medium">
                        {job.title}
                      </p>
                      <p className="studio-subtle text-[10px]">
                        {job.status} · {job.resolution}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* User & Sign Out Footer */}
      <div className="studio-border border-t px-4 py-3.5">
        <div className="studio-subcard flex items-center justify-between gap-2 rounded-xl border px-3 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="studio-text truncate text-xs font-semibold">{user.name}</p>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  isAdmin
                    ? "bg-red-500/15 text-red-500"
                    : "bg-zinc-500/15 text-zinc-500"
                }`}
              >
                {user.role}
              </span>
            </div>
            <p className="studio-subtle truncate text-[11px]">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="studio-muted inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition hover:bg-rose-500/10 hover:text-rose-500"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
            Exit
          </button>
        </div>
        <p className="studio-subtle mt-2.5 px-1 text-[11px]">
          <span className="studio-text font-medium">Next.js Studio</span> · FFmpeg RTMP Worker
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-72 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">{content}</aside>
        </div>
      )}
    </>
  );
}
