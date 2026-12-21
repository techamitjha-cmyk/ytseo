"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  Crown,
  Infinity as InfinityIcon,
  Lock,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  BILLING_CYCLE_OPTIONS,
  type BillingCycleId,
  computePlanTotalInr,
} from "@/lib/plans";
import CheckoutModal from "./CheckoutModal";
import type { SessionUser } from "./types";

interface PlanSpec {
  label: string;
  value: string;
}

interface PlanTier {
  id: string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  badge?: string;
  popular?: boolean;
  isFree?: boolean;
  specs: PlanSpec[];
  features: string[];
}

const PLAN_TIERS: PlanTier[] = [
  {
    id: "free",
    name: "Free Plan",
    tagline: "Free Channel Analytics + 1 Free 4-Min Live Stream",
    monthlyPriceInr: 0,
    badge: "Forever Free",
    isFree: true,
    specs: [
      { label: "Channel Analytics", value: "Free Forever" },
      { label: "Free Live Stream", value: "1 Video · 4 Mins Max" },
      { label: "Video Resolution", value: "Up to 720p HD" },
      { label: "Playlist / Loop", value: "1 Video Trial Only" },
    ],
    features: [
      "Full YouTube channel & single-video scanner",
      "Old vs. New tag ranking comparison + 1-click Copy",
      "1 Free Live Stream (1 video for 4 minutes)",
      "No API key or credit card required",
    ],
  },
  {
    id: "gold",
    name: "Gold",
    tagline: "Starter 24/7 loop streaming for 1 channel",
    monthlyPriceInr: 299,
    specs: [
      { label: "Channel Analytics", value: "Free Included" },
      { label: "Concurrent Streams", value: "1 Active Stream" },
      { label: "Video Resolution", value: "Up to 720p HD" },
      { label: "Playlist Queue", value: "Up to 3 Videos / Playlist" },
    ],
    features: [
      "Free Channel Analytics & Tag Ranker included",
      "Continuous 24/7 loop or Play-Once auto-end",
      "Timed Auto-Stop duration (0.5h – 24h+)",
      "YouTube Live & Twitch RTMP streaming",
    ],
  },
  {
    id: "diamond",
    name: "Diamond",
    tagline: "Full HD 1080p multi-streaming for creators",
    monthlyPriceInr: 799,
    badge: "Most Popular",
    popular: true,
    specs: [
      { label: "Channel Analytics", value: "Free Included" },
      { label: "Concurrent Streams", value: "3 Concurrent Streams" },
      { label: "Video Resolution", value: "Up to 1080p Full HD" },
      { label: "Playlist Queue", value: "Up to 3 Videos / Playlist" },
    ],
    features: [
      "Free Channel Analytics & Tag Ranker included",
      "Run up to 3 simultaneous 1080p broadcasts",
      "Seamless multi-video playlist loop",
      "Custom hour timer (0.1h – 168h) & live progress",
      "Post-stream played duration reporting",
    ],
  },
];

function computeMonthlyEquivalent(baseMonthlyInr: number, discountPct: number): number {
  if (baseMonthlyInr <= 0 || discountPct <= 0) return baseMonthlyInr;
  return Math.round(baseMonthlyInr * (1 - discountPct / 100));
}

export default function PlansSection({ user }: { user: SessionUser | null }) {
  const [cycle, setCycle] = useState<BillingCycleId>("monthly");
  const [checkoutTier, setCheckoutTier] = useState<"GOLD" | "DIAMOND" | null>(null);
  const activeOption =
    BILLING_CYCLE_OPTIONS.find((opt) => opt.id === cycle) ?? BILLING_CYCLE_OPTIONS[0];
  const hasStreamingAccess =
    Boolean(user) &&
    (user?.role === "ADMIN" || user?.allowedPages.includes("live-stream"));

  return (
    <section id="plans" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-8">
      <div className="mb-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-red-500">
          Subscription Plans
        </p>
        <h2 className="studio-text mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          Simple, Transparent Plans for Every Creator
        </h2>
        <p className="studio-muted mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed">
          Use Channel Analytics forever free and test Live Streaming with 1 video for 4
          minutes. Upgrade to Gold or Diamond for unlimited multi-video loop streaming.
        </p>

        {/* Billing Cycle Toggle */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <div className="studio-subcard inline-flex flex-wrap items-center justify-center gap-1 rounded-2xl border p-1.5">
            {BILLING_CYCLE_OPTIONS.map((opt) => {
              const selected = cycle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCycle(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    selected
                      ? "bg-red-600 text-white shadow-sm"
                      : "studio-muted hover:opacity-85"
                  }`}
                >
                  <span>{opt.label}</span>
                  {opt.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        selected
                          ? "bg-white/20 text-white"
                          : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      }`}
                    >
                      {opt.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pricing Cards Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {PLAN_TIERS.map((plan) => {
          const paidSummary =
            plan.id === "gold"
              ? computePlanTotalInr("GOLD", cycle)
              : plan.id === "diamond"
              ? computePlanTotalInr("DIAMOND", cycle)
              : null;
          const perMonthInr = paidSummary
            ? paidSummary.monthlyInr
            : computeMonthlyEquivalent(plan.monthlyPriceInr, activeOption.discountPct);
          const totalCycleInr = paidSummary
            ? paidSummary.totalInr
            : perMonthInr * activeOption.months;

          let ctaHref = "/register";
          let ctaLabel = `Choose ${plan.name}`;
          if (plan.isFree) {
            ctaHref = user ? "/live-stream" : "/register";
            ctaLabel = user ? "Try Free 4-Min Stream" : "Start Free";
          } else if (hasStreamingAccess) {
            ctaHref = "/live-stream";
            ctaLabel = "Open Live Studio";
          } else if (user) {
            ctaHref = "/live-stream";
            ctaLabel = `Upgrade to ${plan.name}`;
          }

          return (
            <div
              key={plan.id}
              className={`studio-card relative flex flex-col justify-between rounded-3xl border p-6 transition ${
                plan.popular
                  ? "border-red-500/60 ring-2 ring-red-500/20"
                  : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/15 text-red-500">
                    {plan.isFree ? (
                      <Sparkles className="h-5 w-5" />
                    ) : plan.id === "gold" ? (
                      <Zap className="h-5 w-5" />
                    ) : (
                      <Crown className="h-5 w-5" />
                    )}
                  </span>

                  {plan.badge && (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        plan.isFree
                          ? "pill-ok"
                          : plan.popular
                          ? "border-red-500/40 bg-red-500/15 text-red-500"
                          : "border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  )}
                </div>

                <h3 className="studio-text mt-4 text-xl font-bold">{plan.name}</h3>
                <p className="studio-muted mt-1 min-h-[36px] text-xs leading-relaxed">
                  {plan.tagline}
                </p>

                {/* Price */}
                <div className="mt-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                  <div className="flex items-baseline gap-1.5">
                    <span className="studio-text text-3xl font-extrabold tracking-tight">
                      ₹{perMonthInr.toLocaleString("en-IN")}
                    </span>
                    <span className="studio-subtle text-xs font-medium">
                      {plan.isFree ? "/ forever" : "/ month"}
                    </span>
                    {!plan.isFree && activeOption.discountPct > 0 && (
                      <span className="studio-subtle ml-1 text-xs line-through">
                        ₹{plan.monthlyPriceInr}
                      </span>
                    )}
                  </div>
                  <p className="studio-subtle mt-1 text-[11px]">
                    {plan.isFree
                      ? "No payment required"
                      : activeOption.months === 1
                      ? "Billed monthly"
                      : `₹${totalCycleInr.toLocaleString("en-IN")} billed every ${activeOption.months} months`}
                  </p>
                </div>

                {/* Spec Comparison Rows */}
                <dl className="mt-4 space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
                  {plan.specs.map((spec) => (
                    <div key={spec.label} className="flex items-center justify-between gap-2">
                      <dt className="studio-subtle">{spec.label}</dt>
                      <dd className="studio-text text-right font-semibold">{spec.value}</dd>
                    </div>
                  ))}
                </dl>

                {/* Included Features */}
                <ul className="mt-4 space-y-2.5 text-xs">
                  {plan.features.map((feat) => (
                    <li key={feat} className="studio-text flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 space-y-3 pt-2">
                <div className="studio-subcard flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]">
                  <span className="studio-subtle font-medium">Payment</span>
                  {plan.isFree ? (
                    <span className="studio-muted font-medium">Free (UPI / PayPal for upgrades)</span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-600 dark:text-emerald-300">
                        UPI
                      </span>
                      <span className="rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-600 dark:text-sky-300">
                        PayPal
                      </span>
                    </div>
                  )}
                </div>

                {plan.isFree || hasStreamingAccess ? (
                  <Link
                    href={ctaHref}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition sm:text-sm ${
                      plan.popular
                        ? "bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-lg shadow-red-600/20 hover:from-red-500 hover:to-rose-500"
                        : plan.isFree
                        ? "studio-subcard studio-text border hover:border-emerald-500/50"
                        : "studio-subcard studio-text border hover:border-red-500/50"
                    }`}
                  >
                    {ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setCheckoutTier(plan.id === "gold" ? "GOLD" : "DIAMOND")
                    }
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition sm:text-sm ${
                      plan.popular
                        ? "bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-lg shadow-red-600/20 hover:from-red-500 hover:to-rose-500"
                        : "studio-subcard studio-text border hover:border-red-500/50"
                    }`}
                  >
                    {user && <Lock className="h-3.5 w-3.5" />}
                    {ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <CheckoutModal
        open={checkoutTier !== null}
        onClose={() => setCheckoutTier(null)}
        initialTier={checkoutTier ?? "DIAMOND"}
        initialCycle={cycle}
        user={user}
      />

      <p className="studio-subtle mt-6 flex flex-wrap items-center justify-center gap-2 text-center text-xs">
        <InfinityIcon className="h-3.5 w-3.5 text-red-500" />
        <span>
          Channel Analytics is free for all plans. Paid plans include 24/7 loop streaming
          (up to 3 videos per broadcast) and accept UPI &amp; PayPal only.
        </span>
      </p>
    </section>
  );
}
