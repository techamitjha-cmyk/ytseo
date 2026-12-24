"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Grid3X3, Moon, Radio, Sun } from "lucide-react";
import DynamicIcon from "./DynamicIcon";
import AiToolRunner from "./tools/AiToolRunner";
import DevAndWebTools from "./tools/DevAndWebTools";
import FinanceCalculators from "./tools/FinanceCalculators";
import { ImageExtras, PdfExtras } from "./tools/ImageAndPdfExtras";
import LifeAndProductivityTools from "./tools/LifeAndProductivityTools";
import {
  getToolHref,
  type ToolCategory,
  type ToolEntry,
} from "@/lib/tools-catalog";

export default function ToolWorkspaceClient({
  tool,
  category,
  related,
  loggedIn,
  dashboardHref,
}: {
  tool: ToolEntry;
  category?: ToolCategory;
  related: ToolEntry[];
  loggedIn: boolean;
  dashboardHref: string;
}) {
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try { localStorage.setItem("yt_stream_theme", next); } catch { /* ignore */ }
  }

  return (
    <div className="studio-page flex min-h-screen flex-col">
      <header className="studio-header sticky top-0 z-40 border-b backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <Link href="/hub" className="studio-subcard studio-text inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium hover:border-red-500/50">
              <ArrowLeft className="h-3.5 w-3.5" />
              All Tools
            </Link>
            <Link href="/" className="hidden items-center gap-2 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-red-500 to-rose-700 text-white">
                <Radio className="h-4 w-4" />
              </span>
              <span className="studio-text text-sm font-bold">YT Stream Studio</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggleTheme} className="studio-subcard studio-text inline-flex h-8 w-8 items-center justify-center rounded-full border">
              {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-indigo-600" />}
            </button>
            <Link href={dashboardHref} className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500">
              {loggedIn ? "Dashboard" : "Sign In"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-8">
        {/* Title Banner */}
        <div className="studio-card flex flex-wrap items-center justify-between gap-4 rounded-3xl border p-6">
          <div className="flex items-center gap-4">
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${category?.accent || "from-red-500 to-orange-500"} text-white shadow-lg`}>
              <DynamicIcon name={tool.icon} className="h-7 w-7" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {category && (
                  <Link href={`/hub?cat=${category.id}`} className="studio-subtle text-xs font-semibold hover:text-red-500">
                    #{category.number} {category.title}
                  </Link>
                )}
                <span className="pill-ok rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase">
                  {tool.badge}
                </span>
              </div>
              <h1 className="studio-text mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                {tool.title}
              </h1>
              <p className="studio-muted mt-0.5 text-sm">{tool.desc}</p>
            </div>
          </div>

          <Link href="/hub" className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold hover:border-red-500/50">
            <Grid3X3 className="h-3.5 w-3.5 text-red-500" />
            Browse 20 Categories
          </Link>
        </div>

        {/* Active Tool Engine */}
        <div>
          {tool.mode === "calc" && <FinanceCalculators subType={tool.subType} title={tool.title} />}
          {(tool.mode === "dev" || tool.mode === "net") && <DevAndWebTools subType={tool.subType} title={tool.title} />}
          {tool.mode === "life" && <LifeAndProductivityTools subType={tool.subType} title={tool.title} />}
          {tool.mode === "image_extra" && <ImageExtras subType={tool.subType} title={tool.title} />}
          {tool.mode === "pdf_extra" && <PdfExtras subType={tool.subType} title={tool.title} />}
          {(tool.mode === "ai_text" || tool.mode === "ai_image" || tool.mode === "ai_tts" || tool.mode === "ai_stt" || tool.mode === "ai_agent" || tool.mode === "workflow_note") && (
            <AiToolRunner tool={tool} />
          )}
        </div>

        {/* Related Tools */}
        {related.length > 0 && (
          <section className="space-y-3 pt-4">
            <h2 className="studio-text text-sm font-bold uppercase tracking-wider">
              More in {category?.title || "This Category"}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={getToolHref(r)}
                  className="studio-card flex items-center justify-between gap-3 rounded-2xl border p-4 transition hover:border-red-500/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${category?.iconBg || "bg-red-500/15 text-red-500"}`}>
                      <DynamicIcon name={r.icon} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="studio-text truncate text-xs font-bold">{r.title}</p>
                      <p className="studio-subtle truncate text-[10px]">{r.badge}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-red-500" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
