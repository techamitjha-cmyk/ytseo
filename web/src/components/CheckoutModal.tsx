"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  Wallet,
  X,
} from "lucide-react";
import {
  BILLING_CYCLE_OPTIONS,
  type BillingCycleId,
  PAID_PLAN_CONFIG,
} from "@/lib/plans";
import type { SessionUser } from "./types";

interface PaymentGatewayPayload {
  gateway: {
    upiId: string;
    upiName: string;
    paypalMeUrl: string;
    upiUri: string;
    upiQrDataUrl: string;
  };
  pricing: {
    monthlyInr: number;
    totalInr: number;
    months: number;
    discountPct: number;
  };
}

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  initialTier?: "GOLD" | "DIAMOND";
  initialCycle?: BillingCycleId;
  user: SessionUser | null;
  onSubmitted?: () => void;
}

export default function CheckoutModal({
  open,
  onClose,
  initialTier = "DIAMOND",
  initialCycle = "monthly",
  user,
  onSubmitted,
}: CheckoutModalProps) {
  const [tier, setTier] = useState<"GOLD" | "DIAMOND">(initialTier);
  const [cycle, setCycle] = useState<BillingCycleId>(initialCycle);
  const [method, setMethod] = useState<"UPI" | "PAYPAL">("UPI");
  const [payload, setPayload] = useState<PaymentGatewayPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [txnRef, setTxnRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTier(initialTier);
    setCycle(initialCycle);
    setErrMsg(null);
    setOkMsg(null);
    setTxnRef("");
  }, [open, initialTier, initialCycle]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch(`/api/payments?tier=${tier}&cycle=${cycle}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data: PaymentGatewayPayload) => {
        if (active) setPayload(data);
      })
      .catch(() => {
        if (active) setErrMsg("Could not load payment QR details");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, tier, cycle]);

  if (!open) return null;

  async function handleCopyUpi() {
    if (!payload?.gateway.upiId) return;
    try {
      await navigator.clipboard.writeText(payload.gateway.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);
    setOkMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planTier: tier,
          billingCycle: cycle,
          paymentMethod: method,
          transactionRef: txnRef.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrMsg(data.error || "Failed to submit payment proof");
        return;
      }
      setOkMsg(
        "Payment submitted! Admin will verify your reference ID and activate your plan shortly."
      );
      setTxnRef("");
      onSubmitted?.();
    } catch {
      setErrMsg("Network error submitting payment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="studio-card relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="studio-subcard studio-muted absolute right-4 top-4 rounded-full border p-1.5 hover:opacity-80"
          aria-label="Close checkout"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/15 text-red-500">
            <Wallet className="h-5 w-5" />
          </span>
          <div>
            <h3 className="studio-text text-lg font-bold">Upgrade Plan (UPI / PayPal)</h3>
            <p className="studio-muted text-xs">
              Select plan, pay via UPI or PayPal, and enter your reference ID.
            </p>
          </div>
        </div>

        {/* Tier & Billing Cycle */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {(["GOLD", "DIAMOND"] as const).map((t) => {
            const cfg = PAID_PLAN_CONFIG[t];
            const selected = tier === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTier(t)}
                className={`rounded-xl border p-3 text-left transition ${
                  selected ? "studio-nav-active" : "studio-subcard studio-muted"
                }`}
              >
                <div className="text-xs font-bold">{cfg.name}</div>
                <div className="studio-subtle text-[11px]">
                  {cfg.maxStreams} stream(s) · {cfg.maxResolution} · {cfg.maxDestinations} dest
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BILLING_CYCLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCycle(opt.id)}
              className={`rounded-xl border px-2.5 py-2 text-center text-[11px] font-semibold transition ${
                cycle === opt.id ? "studio-nav-active" : "studio-subcard studio-muted"
              }`}
            >
              <div>{opt.label}</div>
              {opt.badge && <div className="text-[9px] text-emerald-500">{opt.badge}</div>}
            </button>
          ))}
        </div>

        {/* Payment Method Selector */}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setMethod("UPI")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
              method === "UPI" ? "studio-nav-active" : "studio-subcard studio-muted"
            }`}
          >
            <QrCode className="h-4 w-4" />
            UPI QR / App
          </button>
          <button
            type="button"
            onClick={() => setMethod("PAYPAL")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
              method === "PAYPAL" ? "studio-nav-active" : "studio-subcard studio-muted"
            }`}
          >
            <ExternalLink className="h-4 w-4" />
            PayPal
          </button>
        </div>

        {/* Amount + Payment Details */}
        <div className="studio-subcard mt-4 rounded-2xl border p-4">
          {loading || !payload ? (
            <div className="studio-muted flex items-center justify-center py-8 text-xs">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Preparing payment details...
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <div className="studio-text text-2xl font-extrabold">
                ₹{payload.pricing.totalInr.toLocaleString("en-IN")}
                <span className="studio-subtle ml-1.5 text-xs font-medium">
                  ({payload.pricing.months} month{payload.pricing.months > 1 ? "s" : ""})
                </span>
              </div>

              {method === "UPI" ? (
                <>
                  {payload.gateway.upiQrDataUrl && (
                    <img
                      src={payload.gateway.upiQrDataUrl}
                      alt="UPI Payment QR"
                      className="mx-auto h-44 w-44 rounded-xl border bg-white p-2"
                    />
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="studio-muted font-mono">{payload.gateway.upiId}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyUpi()}
                      className="studio-input inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px]"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy UPI ID
                        </>
                      )}
                    </button>
                    <a
                      href={payload.gateway.upiUri}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                    >
                      Open UPI App
                    </a>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5 py-2">
                  <p className="studio-muted text-xs">
                    Complete payment via PayPal and paste your PayPal Transaction ID below.
                  </p>
                  <a
                    href={payload.gateway.paypalMeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-sky-500"
                  >
                    Pay ₹{payload.pricing.totalInr.toLocaleString("en-IN")} via PayPal
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Submission Form */}
        {!user ? (
          <div className="mt-4 flex flex-col gap-2 text-center">
            <p className="studio-muted text-xs">
              Please register or sign in so we can link the payment to your account.
            </p>
            <div className="flex gap-2">
              <Link
                href="/register"
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Create Account
              </Link>
              <Link
                href="/login"
                className="studio-subcard studio-text flex-1 rounded-xl border py-2.5 text-xs font-semibold"
              >
                Sign In
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitPayment(e)} className="mt-4 space-y-3">
            <div>
              <label className="studio-muted mb-1 block text-xs font-medium">
                {method === "UPI" ? "UPI UTR / Reference Number" : "PayPal Transaction ID"}
              </label>
              <input
                type="text"
                required
                minLength={4}
                value={txnRef}
                onChange={(e) => setTxnRef(e.target.value)}
                placeholder={method === "UPI" ? "e.g. 433812345678" : "e.g. 8AB12345CD678901E"}
                className="studio-input w-full rounded-xl border px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
              />
            </div>

            {errMsg && (
              <div className="pill-err flex items-start gap-2 rounded-xl border p-2.5 text-xs">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errMsg}</span>
              </div>
            )}

            {okMsg && (
              <div className="pill-ok flex items-start gap-2 rounded-xl border p-2.5 text-xs">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{okMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 py-2.5 text-sm font-semibold text-white transition hover:from-red-500 hover:to-rose-500 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Submit Payment Reference
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
