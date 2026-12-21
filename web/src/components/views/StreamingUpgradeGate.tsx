"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BarChart3, CheckCircle2, Crown, Lock, Radio } from "lucide-react";
import CheckoutModal from "@/components/CheckoutModal";
import { useStudio } from "@/components/StudioContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function StreamingUpgradeGate({
  compact = false,
  trialCompleted = false,
}: {
  compact?: boolean;
  trialCompleted?: boolean;
} = {}) {
  const { user } = useStudio();
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  return (
    <div className={compact ? "" : "mx-auto max-w-2xl py-6"}>
      <Card>
        <CardHeader>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
              <Radio className="h-5 w-5" />
            </span>
            <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600 dark:text-amber-300">
              {trialCompleted ? "Free Trial Used" : "Paid Plan Required"}
            </span>
          </div>
          <CardTitle className="text-xl">
            {trialCompleted
              ? "Your 4-Minute Free Stream Trial Has Ended"
              : "Live Streaming Requires a Subscription"}
          </CardTitle>
          <CardDescription>
            {trialCompleted ? (
              <>
                Account <strong className="studio-text">{user.email}</strong> has completed
                the 1-video (4-minute) Free Plan trial stream. Upgrade via{" "}
                <strong>UPI</strong> or <strong>PayPal</strong> to Gold or Diamond for
                unlimited live broadcasts.
              </>
            ) : (
              <>
                Your account (<strong className="studio-text">{user.email}</strong>) is
                currently on the <strong>Free Plan</strong>.
              </>
            )}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="studio-subcard space-y-2.5 rounded-2xl border p-4 text-sm">
            <p className="studio-text font-semibold">Included when you subscribe:</p>
            <ul className="space-y-2 text-xs">
              <li className="studio-muted flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                24/7 YouTube Live RTMP broadcasting from any video URL
              </li>
              <li className="studio-muted flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                Up to 1080p Full HD transcoding with live FFmpeg console logs
              </li>
              <li className="studio-muted flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                Full access to both Free Channel Analytics and Live Streaming
              </li>
            </ul>
          </div>

          <div className="studio-subcard flex items-start gap-2.5 rounded-xl border p-3.5 text-xs">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            <p className="studio-muted leading-relaxed">
              Ask the studio administrator to enable the <strong>Streaming Plan</strong>{" "}
              for <strong>{user.email}</strong> in the User Access panel to unlock
              broadcasting immediately.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:from-red-500 hover:to-rose-500"
            >
              <Crown className="h-4 w-4" />
              Upgrade via UPI / PayPal
            </button>
            <Link
              href="/analytics"
              className="studio-subcard studio-text inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-85"
            >
              <BarChart3 className="h-4 w-4" />
              Free Analytics
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/#plans"
              className="studio-subcard studio-text inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition hover:opacity-85"
            >
              Compare Plans
            </Link>
          </div>
        </CardContent>
      </Card>

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        initialTier="DIAMOND"
        user={user}
      />
    </div>
  );
}
