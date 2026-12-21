"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Loader2,
  Mail,
  Phone,
  Shield,
  User as UserIcon,
} from "lucide-react";
import CheckoutModal from "./CheckoutModal";
import type { SessionUser, StreamJob } from "./types";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

interface ProfilePanelProps {
  user: SessionUser;
  streams: StreamJob[];
  onUserUpdated: (updated: SessionUser) => void;
}

export default function ProfilePanel({
  user,
  streams,
  onUserUpdated,
}: ProfilePanelProps) {
  const [name, setName] = useState(user.name);
  const [mobile, setMobile] = useState(user.mobile ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [payments, setPayments] = useState<
    Array<{
      id: string;
      planTier: string;
      billingCycle: string;
      amountInr: number;
      paymentMethod: string;
      transactionRef: string;
      status: string;
      createdAt: string;
    }>
  >([]);

  async function loadPayments() {
    try {
      const res = await fetch("/api/payments", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.payments)) {
        setPayments(data.payments);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadPayments();
  }, []);

  const myStreams = streams.filter((s) => s.userId === user.id || user.role !== "ADMIN");
  const myLive = myStreams.filter((s) => s.status === "LIVE").length;
  const myLooped = myStreams.filter((s) => s.loop).length;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; user?: SessionUser };
      if (!res.ok || !data.user) {
        setError(data.error || "Failed to update profile");
        return;
      }
      onUserUpdated(data.user);
      setSavedMsg("Profile updated successfully.");
    } catch {
      setError("Network error while updating profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserIcon className="h-5 w-5 text-red-500" />
              Account Profile
            </CardTitle>
            <CardDescription>
              Manage your personal studio details and contact number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full Name</Label>
                <Input
                  id="profile-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-email">Email Address (Login ID)</Label>
                <div className="relative">
                  <Mail className="studio-subtle pointer-events-none absolute left-3 top-3 h-4 w-4" />
                  <Input
                    id="profile-email"
                    type="email"
                    value={user.email}
                    disabled
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-mobile">Mobile Number</Label>
                <div className="relative">
                  <Phone className="studio-subtle pointer-events-none absolute left-3 top-3 h-4 w-4" />
                  <Input
                    id="profile-mobile"
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="pl-9"
                  />
                </div>
              </div>

              {error && (
                <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {savedMsg && (
                <div className="pill-ok flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{savedMsg}</span>
                </div>
              )}

              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Profile"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6 lg:col-span-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-red-500" />
              Access & Quota
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="studio-subcard flex items-center justify-between rounded-xl border px-3.5 py-2.5">
              <span className="studio-muted text-xs">Account Role</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  user.role === "ADMIN"
                    ? "bg-red-500/15 text-red-500"
                    : "bg-zinc-500/15 text-zinc-500"
                }`}
              >
                {user.role}
              </span>
            </div>
            <div className="studio-subcard flex items-center justify-between rounded-xl border px-3.5 py-2.5">
              <span className="studio-muted text-xs">Concurrent Stream Limit</span>
              <span className="studio-text font-semibold">
                {user.role === "ADMIN" ? "Unlimited (Admin)" : `${user.maxStreams} streams`}
              </span>
            </div>
            <div className="studio-subcard flex items-center justify-between rounded-xl border px-3.5 py-2.5">
              <span className="studio-muted text-xs">Your Saved Broadcasts</span>
              <span className="studio-text font-semibold">{myStreams.length}</span>
            </div>
            <div className="studio-subcard flex items-center justify-between rounded-xl border px-3.5 py-2.5">
              <span className="studio-muted text-xs">Your Live Broadcasts</span>
              <span className="studio-text font-semibold">{myLive}</span>
            </div>
            <div className="studio-subcard flex items-center justify-between rounded-xl border px-3.5 py-2.5">
              <span className="studio-muted text-xs">24/7 Loop Jobs</span>
              <span className="studio-text font-semibold">{myLooped}</span>
            </div>
            {user.createdAt && (
              <div className="studio-subcard flex items-center justify-between rounded-xl border px-3.5 py-2.5">
                <span className="studio-muted text-xs">Member Since</span>
                <span className="studio-text text-xs font-medium">
                  {new Date(user.createdAt).toLocaleDateString()}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-amber-500" />
                Subscription &amp; Billing
              </span>
              <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-500">
                {user.role === "ADMIN" ? "ADMIN" : user.planTier || "FREE"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {user.planExpiresAt && (
              <div className="studio-subcard flex items-center justify-between rounded-xl border px-3 py-2">
                <span className="studio-muted">Plan Expires</span>
                <span className="studio-text font-semibold">
                  {new Date(user.planExpiresAt).toLocaleDateString()}
                </span>
              </div>
            )}
            <Button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="w-full"
            >
              Upgrade / Renew via UPI or PayPal
            </Button>

            {payments.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="studio-muted text-[11px] font-semibold uppercase tracking-wider">
                  Payment History
                </p>
                {payments.slice(0, 5).map((p) => (
                  <div
                    key={p.id}
                    className="studio-subcard flex items-center justify-between rounded-xl border px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="studio-text font-medium">
                        {p.planTier} ({p.billingCycle}) · ₹{p.amountInr}
                      </p>
                      <p className="studio-subtle truncate text-[10px]">
                        {p.paymentMethod} · Ref: {p.transactionRef}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        p.status === "APPROVED"
                          ? "pill-ok"
                          : p.status === "REJECTED"
                          ? "pill-err"
                          : "border-amber-500/35 bg-amber-500/10 text-amber-500"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        initialTier="DIAMOND"
        user={user}
        onSubmitted={() => void loadPayments()}
      />
    </div>
  );
}
