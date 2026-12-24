"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Home,
  Moon,
  Radio,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";
import DynamicIcon from "./DynamicIcon";
import {
  ALL_TOOLS,
  TOOL_CATEGORIES,
  getToolHref,
  type ToolBadge,
} from "@/lib/tools-catalog";

function badgeClass(b: ToolBadge): string {
  switch (b) {
    case "FREE": return "pill-ok";
    case "LIVE": return "border-red-500/35 bg-red-500/15 text-red-500";
    case "PRO": return "border-violet-500/35 bg-violet-500/15 text-violet-600 dark:text-violet-300";
    case "AGENT": return "border-fuchsia-500/35 bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300";
    case "WORKFLOW": return "border-sky-500/35 bg-sky-500/15 text-sky-600 dark:text-sky-300";
    default: return "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
}

export default function ToolHubClient({
  loggedIn,
  dashboardHref,
}: {
  loggedIn: boolean;
  dashboardHref: string;
}) {
  const params = useSearchParams();
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [catId, setCatId] = useState<string>("all");
  const [badge, setBadge] = useState<string>("ALL");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    const c = params.get("cat");
    if (c && TOOL_CATEGORIES.some((x) => x.id === c)) setCatId(c);
  }, [params]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try { localStorage.setItem("yt_stream_theme", next); } catch { /* ignore */ }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_TOOLS.filter((t) => {
      if (catId !== "all" && t.categoryId !== catId) return false;
      if (badge !== "ALL" && t.badge !== badge) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q) ||
        t.categoryId.toLowerCase().includes(q)
      );
    });
  }, [catId, badge, query]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const t of ALL_TOOLS) m[t.categoryId] = (m[t.categoryId] || 0) + 1;
    return m;
  }, []);

  return (
    <div className="studio-page flex min-h-screen flex-col">
      {/* Header */}
      <header className="studio-header sticky top-0 z-40 border-b backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-700 text-white">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <span className="studio-text block text-sm font-bold">YT Stream Studio</span>
              <span className="studio-subtle block text-[10px]">All 20 Categories · {ALL_TOOLS.length} Tools</span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link href="/" className="studio-subcard studio-text inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium hover:border-red-500/50">
              <Home className="h-3.5 w-3.5" />
              Home
            </Link>
            <button type="button" onClick={toggleTheme} className="studio-subcard studio-text inline-flex h-8 w-8 items-center justify-center rounded-full border">
              {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-indigo-600" />}
            </button>
            <Link href={dashboardHref} className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500">
              {loggedIn ? "Dashboard" : "Sign In"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-8 sm:px-8">
        {/* Hero */}
        <section className="studio-card relative overflow-hidden rounded-3xl border p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-red-500/15 blur-3xl" />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="studio-subcard studio-muted inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-red-500" />
                20 Categories · {ALL_TOOLS.length}+ Real Interactive Tools &amp; AI Agents
              </span>
              <h1 className="studio-text mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Mega Creator, AI &amp; Utility Directory
              </h1>
              <p className="studio-muted mt-2 text-sm">
                Pick any category icon below or search instantly. <strong className="text-emerald-500">FREE</strong> tools run locally with zero API key; <strong className="text-amber-500">AI KEY</strong> &amp; <strong className="text-fuchsia-500">AGENT</strong> tools use your Gemini or OpenAI key.
              </p>
            </div>
            <div className="relative w-full lg:w-96">
              <Search className="studio-subtle pointer-events-none absolute left-3.5 top-3 h-4 w-4" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search all ${ALL_TOOLS.length} tools (EMI, JWT, Invoice, SEO...)`}
                className="studio-input h-11 w-full rounded-xl border pl-10 pr-4 text-sm shadow-sm"
              />
            </div>
          </div>
        </section>

        {/* 20 Visual Category Icon Tiles */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="studio-text text-sm font-bold uppercase tracking-wider">Browse 20 Categories</h2>
            <button
              type="button"
              onClick={() => { setCatId("all"); setBadge("ALL"); setQuery(""); }}
              className="text-xs font-semibold text-red-500 hover:underline"
            >
              Show All ({ALL_TOOLS.length})
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
            {TOOL_CATEGORIES.map((c) => {
              const active = catId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatId(active ? "all" : c.id)}
                  className={`studio-card group flex items-start gap-3 rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 hover:border-red-500/50 ${
                    active ? "ring-2 ring-red-500" : ""
                  }`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${c.accent} text-white shadow-sm`}>
                    <DynamicIcon name={c.icon} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="studio-text truncate text-xs font-bold">{c.shortTitle}</p>
                    <p className="studio-subtle text-[10px]">{counts[c.id] || 0} tools</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Badge Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {["ALL", "FREE", "AI KEY", "AGENT", "LIVE", "PRO", "WORKFLOW"].map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBadge(b)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  badge === b
                    ? "border-red-500 bg-red-600 text-white"
                    : "studio-subcard studio-text hover:border-red-500/40"
                }`}
              >
                {b}
              </button>
            ))}
          </div>
          <p className="studio-muted text-xs font-medium">
            Showing <strong>{filtered.length}</strong> tool{filtered.length === 1 ? "" : "s"}
          </p>
        </div>

        {/* Tools Grid */}
        {filtered.length === 0 ? (
          <div className="studio-card studio-muted rounded-2xl border p-12 text-center text-sm">
            No tools matched your filters. Try clearing your search or selecting ALL.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((tool) => {
              const cat = TOOL_CATEGORIES.find((c) => c.id === tool.categoryId);
              return (
                <Link
                  key={tool.slug}
                  href={getToolHref(tool)}
                  className="studio-card group flex flex-col justify-between rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-red-500/50"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${cat?.iconBg || "bg-red-500/15 text-red-500"}`}>
                        <DynamicIcon name={tool.icon} className="h-4 w-4" />
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${badgeClass(tool.badge)}`}>
                        {tool.badge}
                      </span>
                    </div>
                    <h3 className="studio-text mt-3 text-sm font-bold group-hover:text-red-500">
                      {tool.title}
                    </h3>
                    <p className="studio-muted mt-1 line-clamp-2 text-[11px] leading-relaxed">
                      {tool.desc}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px]">
                    <span className="studio-subtle truncate">{cat?.shortTitle}</span>
                    <span className="inline-flex items-center gap-0.5 font-semibold text-red-500">
                      Open <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
