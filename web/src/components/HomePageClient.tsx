"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Calculator,
  CheckCircle2,
  Clapperboard,
  Code2,
  Copy,
  FileText,
  Film,
  Flame,
  Image as ImageIcon,
  Languages,
  LogIn,
  Megaphone,
  Mic,
  Moon,
  Presentation,
  QrCode,
  Radio,
  Repeat,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  Video,
  Volume2,
  Wand2,
  Wrench,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import DynamicIcon from "./DynamicIcon";
import { ALL_TOOLS, TOOL_CATEGORIES, getToolHref } from "@/lib/tools-catalog";
import PlansSection from "./PlansSection";
import type { SessionUser } from "./types";

interface HomePageClientProps {
  user: SessionUser | null;
  dashboardHref: string;
}

type CategoryId = "all" | "youtube" | "ai" | "story" | "media" | "utilities";

interface FeatureItem {
  id: string;
  title: string;
  desc: string;
  category: Exclude<CategoryId, "all">;
  href: string;
  badge: "FREE" | "AI KEY" | "POPULAR" | "LIVE" | "PRO";
  icon: LucideIcon;
  highlight?: boolean;
}

const CATEGORIES: { id: CategoryId; label: string; icon: LucideIcon }[] = [
  { id: "all", label: "All Tools", icon: Sparkles },
  { id: "youtube", label: "YouTube Studio", icon: Youtube },
  { id: "ai", label: "AI & Social", icon: Bot },
  { id: "story", label: "Story & Video", icon: Clapperboard },
  { id: "media", label: "PDF & Media", icon: FileText },
  { id: "utilities", label: "Free Utilities", icon: Wrench },
];

const ALL_FEATURES: FeatureItem[] = [
  // AI & Social (Social-Media Creator prioritized first!)
  {
    id: "social-creator",
    title: "AI Social-Media Content Creator",
    desc: "Generate viral YouTube titles/tags, Instagram Reels scripts, carousels, X threads, LinkedIn posts & WhatsApp updates in one click.",
    category: "ai",
    href: "/ai-studio?tab=social",
    badge: "POPULAR",
    icon: Megaphone,
    highlight: true,
  },
  {
    id: "ai-text",
    title: "AI Text & Content Generator",
    desc: "Blogs, YouTube scripts, ad copy, emails, hooks & SEO articles tailored to your tone, length, and language.",
    category: "ai",
    href: "/ai-studio?tab=text",
    badge: "AI KEY",
    icon: Sparkles,
  },
  {
    id: "ai-image",
    title: "AI Image Generator",
    desc: "Generate crisp 16:9, 9:16, or 1:1 artwork and thumbnails with scene-by-scene character consistency locks.",
    category: "ai",
    href: "/ai-studio?tab=image",
    badge: "AI KEY",
    icon: ImageIcon,
  },
  {
    id: "ai-voice",
    title: "AI Voice Generator & TTS",
    desc: "Natural voiceovers in Hindi, English & 8+ Indian regional languages with OpenAI, Gemini, or free TTS fallback.",
    category: "ai",
    href: "/ai-studio?tab=voice",
    badge: "FREE",
    icon: Volume2,
  },
  {
    id: "ai-stt",
    title: "Speech-to-Text Transcriber",
    desc: "Convert voice recordings, podcasts & video audio into accurate Hindi, English, or regional transcripts.",
    category: "ai",
    href: "/ai-studio?tab=voice",
    badge: "AI KEY",
    icon: Mic,
  },
  {
    id: "ai-translate",
    title: "AI Translation Studio",
    desc: "Natural translations across Hindi, English, Hinglish, Marathi, Tamil, Telugu, Bengali, Gujarati & global languages.",
    category: "ai",
    href: "/ai-studio?tab=translate",
    badge: "AI KEY",
    icon: Languages,
  },
  {
    id: "ai-summarizer",
    title: "AI Document Summarizer",
    desc: "Turn long scripts, notes, or uploaded documents into TL;DR takeaways, bullet points & action items.",
    category: "ai",
    href: "/ai-studio?tab=translate",
    badge: "AI KEY",
    icon: FileText,
  },
  {
    id: "ai-resume",
    title: "Resume & Cover-Letter Generator",
    desc: "ATS-friendly resumes and role-tailored cover letters ready to copy or print directly to PDF.",
    category: "ai",
    href: "/ai-studio?tab=resume",
    badge: "AI KEY",
    icon: FileText,
  },
  {
    id: "ai-presentation",
    title: "AI Presentation Generator",
    desc: "Turn any topic into a structured multi-slide deck with speaker notes, visual cues & HTML/PDF export.",
    category: "ai",
    href: "/ai-studio?tab=slides",
    badge: "AI KEY",
    icon: Presentation,
  },

  // Story & Video Studio
  {
    id: "text-to-story",
    title: "Text-to-Story & Storyboard Generator",
    desc: "Convert any topic into an emotional Hindi/English story, Character Consistency Bible & numbered scene breakdown.",
    category: "story",
    href: "/storyboard",
    badge: "AI KEY",
    icon: Clapperboard,
  },
  {
    id: "scene-images",
    title: "Scene-by-Scene Images & Character Lock",
    desc: "Lock character appearance, clothing & style across every storyboard panel for cohesive storytelling.",
    category: "story",
    href: "/storyboard",
    badge: "AI KEY",
    icon: Wand2,
  },
  {
    id: "storyboard-anim",
    title: "Image-to-Video Animation & FX",
    desc: "Camera motion (zoom/pan), crossfades, falling rain, diya warm flicker, golden embers & night bokeh.",
    category: "story",
    href: "/storyboard",
    badge: "FREE",
    icon: Film,
  },
  {
    id: "regional-vo",
    title: "Hindi, English & Regional Voiceovers + Music",
    desc: "Auto-narrated voiceover synced per scene with ambient background music and automatic Devanagari subtitles.",
    category: "story",
    href: "/storyboard",
    badge: "FREE",
    icon: Volume2,
  },
  {
    id: "multi-format",
    title: "9:16, 16:9 & 1:1 Shorts / Reels Export",
    desc: "One-click presets for YouTube Video (16:9), YouTube Shorts (9:16), Instagram Reels (9:16) & Square Posts (1:1).",
    category: "story",
    href: "/storyboard",
    badge: "FREE",
    icon: Video,
  },

  // YouTube Studio (All existing features preserved!)
  {
    id: "yt-live",
    title: "24/7 YouTube Live Streaming",
    desc: "Push any YouTube URL to YouTube Live or Facebook/Twitch RTMP at 480p–1080p with loop playback & encrypted keys.",
    category: "youtube",
    href: "/live-stream",
    badge: "LIVE",
    icon: Radio,
  },
  {
    id: "yt-analytics",
    title: "Channel Analytics & Tag Ranker",
    desc: "Scan entire channels, inspect SEO scores, bulk-optimize Top 5 videos, and copy high-ranking tags in 1 click.",
    category: "youtube",
    href: "/analytics",
    badge: "FREE",
    icon: BarChart3,
  },
  {
    id: "yt-api-pro",
    title: "YouTube API Pro & Competitor Gap",
    desc: "Live API metrics, clickable SEO Fix Sidesheet, competitor matrix, rising trends, comment mining & rank tracker.",
    category: "youtube",
    href: "/analytics",
    badge: "PRO",
    icon: Search,
  },
  {
    id: "yt-shorts",
    title: "Auto Shorts Clipper (Heatmap + Subs)",
    desc: "Detect peak 15–58s moments from long videos, burn Hindi/English captions & export vertical Shorts ready to post.",
    category: "youtube",
    href: "/analytics",
    badge: "FREE",
    icon: Scissors,
  },

  // PDF & Media Tools
  {
    id: "bg-remover",
    title: "Image Background Remover",
    desc: "Free browser cutout tool with smart edge-flood & chroma-key transparency slider—export clean PNGs instantly.",
    category: "media",
    href: "/tools?tab=media",
    badge: "FREE",
    icon: Scissors,
  },
  {
    id: "img-tools",
    title: "Image Compress, Resize & Convert",
    desc: "Shrink file sizes, convert PNG/JPG/WebP, and resize to exact YouTube Thumbnail, Reels, or Instagram dimensions.",
    category: "media",
    href: "/tools?tab=media",
    badge: "FREE",
    icon: ImageIcon,
  },
  {
    id: "video-audio-tools",
    title: "Video Compression & Audio Converter",
    desc: "Compress videos (16:9 / 9:16 / 1:1) and convert audio across MP3, WAV, M4A, OGG, AAC & FLAC via local FFmpeg.",
    category: "media",
    href: "/tools?tab=media",
    badge: "FREE",
    icon: Video,
  },
  {
    id: "pdf-merge-split",
    title: "Merge & Split PDF",
    desc: "Combine multiple PDFs in order or extract custom page ranges right in your browser—zero uploads required.",
    category: "media",
    href: "/tools?tab=pdf",
    badge: "FREE",
    icon: FileText,
  },
  {
    id: "pdf-word",
    title: "PDF to Word & Word to PDF",
    desc: "Convert text-based PDFs into editable .docx files and turn .docx documents into clean downloadable PDFs.",
    category: "media",
    href: "/tools?tab=pdf",
    badge: "FREE",
    icon: FileText,
  },

  // Everyday Free Utilities
  {
    id: "json-code",
    title: "JSON & HTML/CSS/JS Formatters",
    desc: "Validate, prettify, or minify JSON, HTML, CSS, and JavaScript with instant syntax error feedback.",
    category: "utilities",
    href: "/tools?tab=code",
    badge: "FREE",
    icon: Code2,
  },
  {
    id: "qr-gen",
    title: "QR Code Generator",
    desc: "Create custom-colored QR codes for links, UPI, Wi-Fi, or text and download crisp PNG or SVG files.",
    category: "utilities",
    href: "/tools?tab=code",
    badge: "FREE",
    icon: QrCode,
  },
  {
    id: "word-counter",
    title: "Word Counter & Reading Time",
    desc: "Live word, character, sentence, paragraph, speaking-time, and reading-time analyzer for scripts and posts.",
    category: "utilities",
    href: "/tools?tab=calc",
    badge: "FREE",
    icon: FileText,
  },
  {
    id: "calculators",
    title: "Unit & File Size Calculators",
    desc: "Convert length, weight, temp, speed, storage units, video bitrate GB/hour, and upload time estimates.",
    category: "utilities",
    href: "/tools?tab=calc",
    badge: "FREE",
    icon: Calculator,
  },
  {
    id: "password-check",
    title: "Password-Strength Checker",
    desc: "Check entropy, crack-time estimate & security checklist—or generate strong random passwords locally.",
    category: "utilities",
    href: "/tools?tab=calc",
    badge: "FREE",
    icon: ShieldCheck,
  },
];

function badgeStyle(badge: FeatureItem["badge"]): string {
  switch (badge) {
    case "POPULAR":
      return "bg-gradient-to-r from-red-600 to-orange-500 text-white border-transparent";
    case "LIVE":
      return "bg-red-500/15 text-red-500 border-red-500/35";
    case "PRO":
      return "bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/35";
    case "AI KEY":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35";
    default:
      return "pill-ok";
  }
}

export default function HomePageClient({
  user,
  dashboardHref,
}: HomePageClientProps) {
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [activeCategory, setActiveCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");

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

  const filteredFeatures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_FEATURES.filter((item) => {
      const catOk = activeCategory === "all" || item.category === activeCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, query]);

  return (
    <div className="studio-page flex min-h-screen flex-col">
      {/* Header */}
      <header className="studio-header sticky top-0 z-40 border-b backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-700 text-white shadow-lg shadow-red-600/25">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <span className="studio-text block text-base font-bold tracking-tight">
                YT Stream Studio
              </span>
              <span className="studio-subtle hidden text-[11px] sm:block">
                All-in-One AI, Media &amp; YouTube Suite
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-5 text-sm font-medium lg:flex">
            <Link href="/hub" className="studio-muted transition hover:text-red-500">
              20 Categories ({ALL_TOOLS.length})
            </Link>
            <a href="#youtube-suite" className="studio-muted transition hover:text-red-500">
              YouTube
            </a>
            <Link href="/ai-studio?tab=social" className="studio-muted transition hover:text-red-500">
              AI Social
            </Link>
            <Link href="/storyboard" className="studio-muted transition hover:text-red-500">
              Story Video
            </Link>
            <Link href="/tools" className="studio-muted transition hover:text-red-500">
              PDF &amp; Utils
            </Link>
            <a href="#plans" className="studio-muted transition hover:text-red-500">
              Plans
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition hover:opacity-85"
              aria-label="Toggle dark and light mode"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-600" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            {user ? (
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/20 transition hover:from-red-500 hover:to-rose-500 sm:text-sm"
              >
                Open Studio
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition hover:opacity-85 sm:text-sm"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Login
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/20 transition hover:from-red-500 hover:to-rose-500 sm:text-sm"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden px-4 pb-12 pt-12 sm:px-8 sm:pt-16">
        <div className="pointer-events-none absolute left-1/2 top-0 h-96 w-[56rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-red-600/12 via-orange-500/10 to-violet-600/12 blur-3xl" />
        <div className="relative mx-auto max-w-5xl text-center">
          <div className="studio-subcard studio-muted mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5 text-red-500" />
            Creator OS · YouTube Live, AI Studio, Story Video &amp; 34+ Tools
          </div>

          <h1 className="studio-text text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Stream Live, Create with AI{" "}
            <span className="bg-gradient-to-r from-red-500 via-orange-500 to-rose-500 bg-clip-text text-transparent">
              &amp; Grow Everywhere.
            </span>
          </h1>

          <p className="studio-muted mx-auto mt-5 max-w-3xl text-base leading-relaxed sm:text-lg">
            Your complete workspace for 24/7 YouTube streaming, channel SEO ranking,
            viral AI social-media packs, story-to-video creation in Hindi/English/regional
            languages, PDF &amp; media converters, and everyday free creator utilities.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href={user ? "/ai-studio?tab=social" : "/register"}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-red-600/25 transition hover:opacity-95 sm:w-auto"
            >
              <Flame className="h-4 w-4" />
              {user ? "Open AI Social Creator" : "Start Free Account"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/live-stream"
              className="studio-card studio-text inline-flex w-full items-center justify-center gap-2 rounded-xl border px-7 py-3.5 text-sm font-semibold transition hover:border-red-500/50 sm:w-auto"
            >
              <Youtube className="h-4 w-4 text-red-500" />
              YouTube Live Studio
            </Link>
            <Link
              href="/tools"
              className="studio-subcard studio-text inline-flex w-full items-center justify-center gap-2 rounded-xl border px-6 py-3.5 text-sm font-semibold transition hover:border-emerald-500/50 sm:w-auto"
            >
              <Wrench className="h-4 w-4 text-emerald-500" />
              Free PDF &amp; Tools
            </Link>
          </div>

          {/* Quick Trust / Capability Metrics */}
          <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricChip value={`${ALL_TOOLS.length}+`} label="Tools Across 20 Categories" />
            <MetricChip value="24/7" label="RTMP Live Streaming" />
            <MetricChip value="15" label="Specialist AI Agents" />
            <MetricChip value="Gemini + GPT" label="Bring Your Own Key" />
          </div>
        </div>
      </section>

      {/* 20-Category Visual Icon Hub */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-red-500">
              Explore Everything
            </p>
            <h2 className="studio-text mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              20 Tool Categories — One Unified Studio
            </h2>
          </div>
          <Link
            href="/hub"
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/20 hover:bg-red-500"
          >
            Open Full {ALL_TOOLS.length}-Tool Directory
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {TOOL_CATEGORIES.map((cat) => {
            const count = ALL_TOOLS.filter((t) => t.categoryId === cat.id).length;
            return (
              <Link
                key={cat.id}
                href={`/hub?cat=${cat.id}`}
                className="studio-card group flex flex-col justify-between gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-red-500/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${cat.accent} text-white shadow-md`}
                  >
                    <DynamicIcon name={cat.icon} className="h-5 w-5" />
                  </span>
                  <span className="studio-subcard studio-muted rounded-full border px-2 py-0.5 text-[10px] font-bold">
                    {count}
                  </span>
                </div>
                <div>
                  <h3 className="studio-text text-xs font-bold group-hover:text-red-500 sm:text-sm">
                    {cat.shortTitle}
                  </h3>
                  <p className="studio-subtle mt-0.5 line-clamp-2 text-[11px] leading-snug">
                    {cat.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Instant Global Search Preview when searching */}
        <div className="studio-card mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Sparkles className="h-4 w-4 text-red-500" />
            <span className="studio-text">Popular Direct Launches:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {ALL_TOOLS.filter((t) => t.featured)
              .slice(0, 8)
              .map((t) => (
                <Link
                  key={t.slug}
                  href={getToolHref(t)}
                  className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium hover:border-red-500/50"
                >
                  <DynamicIcon name={t.icon} className="h-3 w-3 text-red-500" />
                  {t.title}
                </Link>
              ))}
          </div>
        </div>
      </section>

      {/* Priority Spotlight: AI Social-Media Content Creator */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-red-500/35 bg-gradient-to-br from-red-600/12 via-orange-500/8 to-transparent p-6 shadow-xl sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-red-600 to-orange-500 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                  <Flame className="h-3.5 w-3.5" />
                  Most Important · Featured
                </span>
                <span className="studio-subcard studio-muted rounded-full border px-2.5 py-1 text-[11px] font-semibold">
                  Gemini &amp; ChatGPT Powered
                </span>
              </div>
              <h2 className="studio-text text-2xl font-extrabold tracking-tight sm:text-3xl">
                AI Social-Media Content Creator
              </h2>
              <p className="studio-muted mt-2 text-sm leading-relaxed">
                Enter one topic, video idea, or product and instantly generate your entire
                multi-platform launch pack: viral opening hooks, YouTube SEO title + description + tags + pinned comment,
                Instagram Reels script + carousel slides + hashtags, X/Twitter thread, LinkedIn post, and WhatsApp message.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-medium">
                {["YouTube SEO Pack", "Instagram Reels", "X Thread", "LinkedIn Post", "Hindi / Hinglish / English", "5 Viral Hooks"].map(
                  (chip) => (
                    <span
                      key={chip}
                      className="studio-card studio-text rounded-full border px-3 py-1"
                    >
                      {chip}
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col">
              <Link
                href="/ai-studio?tab=social"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-red-600/25 transition hover:opacity-95"
              >
                <Megaphone className="h-4 w-4" />
                Launch Social Creator
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/storyboard"
                className="studio-card studio-text inline-flex items-center justify-center gap-2 rounded-xl border px-6 py-3 text-sm font-semibold transition hover:border-red-500/50"
              >
                <Film className="h-4 w-4 text-red-500" />
                Create Story Video (9:16 / 16:9 / 1:1)
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Complete Filterable Toolkit Directory */}
      <section id="toolkit" className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-8">
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-red-500">
              Complete Creator Toolkit
            </p>
            <h2 className="studio-text mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
              Every tool you need, organized in one place
            </h2>
            <p className="studio-muted mt-1 text-sm">
              Filter by category or search any tool. <span className="font-semibold text-emerald-500">FREE</span> tools work immediately with zero API key.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="studio-subtle pointer-events-none absolute left-3 top-2.5 h-4 w-4" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools (PDF, QR, Reels, TTS...)"
              className="studio-input h-10 w-full rounded-xl border pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div className="mb-6 flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? "border-red-500 bg-red-600 text-white shadow-md shadow-red-600/20"
                    : "studio-subcard studio-text hover:border-red-500/50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Feature Grid */}
        {filteredFeatures.length === 0 ? (
          <div className="studio-card studio-muted rounded-2xl border p-10 text-center text-sm">
            No tools matched &ldquo;{query}&rdquo;. Try clearing your search.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredFeatures.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`studio-card group flex flex-col justify-between rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:border-red-500/50 ${
                    item.highlight ? "ring-1 ring-red-500/40" : ""
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                          item.highlight
                            ? "bg-gradient-to-br from-red-600 to-orange-500 text-white"
                            : "bg-red-500/12 text-red-500"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeStyle(
                          item.badge
                        )}`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <h3 className="studio-text mt-4 text-base font-bold group-hover:text-red-500">
                      {item.title}
                    </h3>
                    <p className="studio-muted mt-1.5 text-xs leading-relaxed">
                      {item.desc}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-red-500">
                    Open tool
                    <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Dedicated YouTube Pillar (Preserves all original YouTube services) */}
      <section id="youtube-suite" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8">
        <div className="mb-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-red-500">
            Core YouTube Engine
          </p>
          <h2 className="studio-text mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Everything you need to run and rank your YouTube channel
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Service 1: Live Streaming */}
          <div className="studio-card flex flex-col justify-between rounded-3xl border p-7 sm:p-8">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
                  <Youtube className="h-6 w-6" />
                </span>
                <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                  4m Free Trial · Paid Plans
                </span>
              </div>
              <h3 className="studio-text mt-5 text-2xl font-bold">
                YouTube Live Streaming Studio
              </h3>
              <p className="studio-muted mt-2.5 text-sm leading-relaxed">
                Paste any YouTube video URL and broadcast it live to YouTube Live or
                Twitch/Facebook. Supports 480p, 720p, and 1080p quality with continuous 24/7 loop
                playback, live tickers, scheduling, and encrypted stream keys.
              </p>

              <ul className="mt-6 space-y-3 text-sm">
                <li className="studio-text flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Paste 1–3 video URLs with instant title &amp; thumbnail preview
                </li>
                <li className="studio-text flex items-center gap-2.5">
                  <Repeat className="h-4 w-4 shrink-0 text-red-500" />
                  24/7 Loop mode with real-time live uptime &amp; worker logs
                </li>
                <li className="studio-text flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                  AES-256-GCM encrypted RTMP stream keys
                </li>
              </ul>
            </div>

            <div className="mt-8 border-t border-zinc-200 pt-6 dark:border-zinc-800">
              <Link
                href="/live-stream"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-500"
              >
                {user ? "Open Live Stream Studio" : "Start Streaming"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Service 2: Analytics & Tag Ranker */}
          <div className="studio-card flex flex-col justify-between rounded-3xl border p-7 sm:p-8">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
                  <BarChart3 className="h-6 w-6" />
                </span>
                <span className="pill-ok rounded-full border px-3 py-1 text-[11px] font-semibold">
                  Free Service + API Pro
                </span>
              </div>
              <h3 className="studio-text mt-5 text-2xl font-bold">
                YouTube Channel Analytics &amp; Tag Ranker
              </h3>
              <p className="studio-muted mt-2.5 text-sm leading-relaxed">
                Paste your YouTube channel URL to scan videos, audit SEO scores, run
                Competitor Gap analysis, clip auto-detected Shorts with subtitles, mine
                viewer comments, and unlock YouTube Data API v3 Pro insights.
              </p>

              <ul className="mt-6 space-y-3 text-sm">
                <li className="studio-text flex items-center gap-2.5">
                  <Search className="h-4 w-4 shrink-0 text-red-500" />
                  Channel audit, competitor gap, rank tracker &amp; thumbnail scoring
                </li>
                <li className="studio-text flex items-center gap-2.5">
                  <Scissors className="h-4 w-4 shrink-0 text-emerald-500" />
                  Auto Shorts Clipper with burnt-in Hindi/English subtitles
                </li>
                <li className="studio-text flex items-center gap-2.5">
                  <Copy className="h-4 w-4 shrink-0 text-red-500" />
                  1-Click SEO Fix Sidesheet &amp; copyable high-ranking tags
                </li>
              </ul>
            </div>

            <div className="mt-8 border-t border-zinc-200 pt-6 dark:border-zinc-800">
              <Link
                href="/analytics"
                className="studio-subcard studio-text inline-flex w-full items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-semibold transition hover:border-red-500/50"
              >
                {user ? "Open Channel Analytics" : "Try Channel Analytics"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Plans Section */}
      <PlansSection user={user} />

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8">
        <div className="studio-card rounded-3xl border p-8">
          <h2 className="studio-text text-center text-xl font-bold sm:text-2xl">
            How It Works
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-4">
            <StepBox
              step="01"
              title="Login with Email OTP"
              desc="Sign in or register in seconds using your email and a 6-digit verification code."
            />
            <StepBox
              step="02"
              title="Use Free Tools Immediately"
              desc="Open PDF, Image, Video, Audio, QR, Code & Calculator tools with zero API keys."
            />
            <StepBox
              step="03"
              title="Connect Gemini or OpenAI"
              desc="Optionally paste your own API key (stored only in your browser) to unlock all AI creators."
            />
            <StepBox
              step="04"
              title="Publish & Go Live 24/7"
              desc="Export Shorts/Reels/Square videos, copy viral social packs, or launch continuous RTMP streams."
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="studio-border mt-auto border-t px-4 py-6 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-xs sm:flex-row">
          <p className="studio-subtle">
            YT Stream Studio — All-in-One AI Creator, Media &amp; YouTube Suite.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#toolkit" className="studio-muted hover:underline">
              All Tools
            </a>
            <a href="#youtube-suite" className="studio-muted hover:underline">
              YouTube
            </a>
            <Link href="/ai-studio" className="studio-muted hover:underline">
              AI Studio
            </Link>
            <Link href="/tools" className="studio-muted hover:underline">
              PDF &amp; Utils
            </Link>
            <a href="#plans" className="studio-muted hover:underline">
              Plans
            </a>
            <Link href="/terms" className="studio-muted hover:underline">
              Terms
            </Link>
            <Link href="/privacy" className="studio-muted hover:underline">
              Privacy
            </Link>
            <Link href="/refund" className="studio-muted hover:underline">
              Refund Policy
            </Link>
            <Link href="/login" className="studio-muted hover:underline">
              Login
            </Link>
            <Link href="/register" className="studio-muted hover:underline">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function MetricChip({ value, label }: { value: string; label: string }) {
  return (
    <div className="studio-card rounded-2xl border px-4 py-3 text-center">
      <p className="studio-text text-lg font-extrabold tracking-tight sm:text-xl">
        {value}
      </p>
      <p className="studio-subtle text-[11px] font-medium">{label}</p>
    </div>
  );
}

function StepBox({
  step,
  title,
  desc,
}: {
  step: string;
  title: string;
  desc: string;
}) {
  return (
    <div className="studio-subcard rounded-2xl border p-5">
      <span className="font-mono text-xs font-bold text-red-500">STEP {step}</span>
      <h3 className="studio-text mt-2 text-base font-semibold">{title}</h3>
      <p className="studio-muted mt-1 text-xs leading-relaxed">{desc}</p>
    </div>
  );
}
