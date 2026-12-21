"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Copy,
  LogIn,
  Moon,
  Radio,
  Repeat,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  Youtube,
} from "lucide-react";
import PlansSection from "./PlansSection";
import type { SessionUser } from "./types";

interface HomePageClientProps {
  user: SessionUser | null;
  dashboardHref: string;
}

export default function HomePageClient({
  user,
  dashboardHref,
}: HomePageClientProps) {
  const [theme, setTheme] = useState<"light" | "dark">("dark");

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

  return (
    <div className="studio-page flex min-h-screen flex-col">
      {/* Header with Login & Register */}
      <header className="studio-header sticky top-0 z-40 border-b backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-700 text-white shadow-lg shadow-red-600/25">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <span className="studio-text block text-base font-bold tracking-tight">
                YT Stream Studio
              </span>
              <span className="studio-subtle hidden text-[11px] sm:block">
                Live Streaming & Channel Analytics
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
            <a href="#services" className="studio-muted transition hover:text-red-500">
              Services
            </a>
            <a href="#plans" className="studio-muted transition hover:text-red-500">
              Plans
            </a>
            <a href="#how-it-works" className="studio-muted transition hover:text-red-500">
              How It Works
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
                Open Dashboard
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
      <section className="relative overflow-hidden px-4 pb-16 pt-14 sm:px-8 sm:pt-20">
        <div className="pointer-events-none absolute left-1/2 top-0 h-80 w-[42rem] -translate-x-1/2 rounded-full bg-red-600/10 blur-3xl" />
        <div className="relative mx-auto max-w-4xl text-center">
          <div className="studio-subcard studio-muted mb-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5 text-red-500" />
            Two Creator Tools in One Studio
          </div>
          <h1 className="studio-text text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Stream Live 24/7 &amp; Rank Higher on YouTube.
          </h1>
          <p className="studio-muted mx-auto mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">
            Turn any of your YouTube videos into a continuous live broadcast, or scan
            your entire YouTube channel to spot SEO problems and generate high-ranking
            tags—all from one dashboard.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {user ? (
              <Link
                href={dashboardHref}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-red-600/25 transition hover:from-red-500 hover:to-rose-500 sm:w-auto"
              >
                Go to Your Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-red-600/25 transition hover:from-red-500 hover:to-rose-500 sm:w-auto"
                >
                  Create Free Account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="studio-card studio-text inline-flex w-full items-center justify-center gap-2 rounded-xl border px-7 py-3.5 text-sm font-semibold transition hover:opacity-85 sm:w-auto"
                >
                  <LogIn className="h-4 w-4" />
                  Sign In with Email
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Two Services Showcase */}
      <section id="services" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8">
        <div className="mb-10 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-red-500">
            Our Services
          </p>
          <h2 className="studio-text mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Everything you need to run and grow your channel
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Service 1 */}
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
                Twitch. Supports 480p, 720p, and 1080p quality with continuous 24/7 loop
                playback and encrypted stream keys.
              </p>

              <ul className="mt-6 space-y-3 text-sm">
                <li className="studio-text flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Paste video URL with instant title &amp; thumbnail preview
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

          {/* Service 2 */}
          <div className="studio-card flex flex-col justify-between rounded-3xl border p-7 sm:p-8">
            <div>
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
                  <BarChart3 className="h-6 w-6" />
                </span>
                <span className="pill-ok rounded-full border px-3 py-1 text-[11px] font-semibold">
                  Free Service
                </span>
              </div>
              <h3 className="studio-text mt-5 text-2xl font-bold">
                YouTube Channel Analytics &amp; Tag Ranker
              </h3>
              <p className="studio-muted mt-2.5 text-sm leading-relaxed">
                Paste your YouTube channel URL to scan all videos, inspect thumbnails,
                titles, descriptions, and current tags, spot SEO gaps, and generate
                high-ranking tags with old vs. new rank scores.
              </p>

              <ul className="mt-6 space-y-3 text-sm">
                <li className="studio-text flex items-center gap-2.5">
                  <Search className="h-4 w-4 shrink-0 text-red-500" />
                  Scan channel videos &amp; detect title, description, and tag issues
                </li>
                <li className="studio-text flex items-center gap-2.5">
                  <BarChart3 className="h-4 w-4 shrink-0 text-emerald-500" />
                  Compare old tag rankings vs. new high-ranking tag scores
                </li>
                <li className="studio-text flex items-center gap-2.5">
                  <Copy className="h-4 w-4 shrink-0 text-red-500" />
                  1-Click Copy All Tags ready to paste into YouTube Studio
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
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            <StepBox
              step="01"
              title="Login with Email OTP"
              desc="Register or sign in with your email and a quick 6-digit verification code."
            />
            <StepBox
              step="02"
              title="Choose Your Service"
              desc="Launch a 24/7 RTMP broadcast or paste your channel URL for a full video audit."
            />
            <StepBox
              step="03"
              title="Go Live or Copy Winning Tags"
              desc="Monitor your live broadcast or copy high-ranking tags directly into YouTube Studio."
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="studio-border mt-auto border-t px-4 py-6 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-xs sm:flex-row">
          <p className="studio-subtle">
            YT Stream Studio — Built for YouTube creators and 24/7 live channels.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#services" className="studio-muted hover:underline">
              Services
            </a>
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
