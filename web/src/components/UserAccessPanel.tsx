"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import {
  AdminUserRow,
  ASSIGNABLE_PAGE_META,
  AssignablePage,
} from "./types";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

interface UserAccessPanelProps {
  currentAdminEmail: string;
  onRefreshStreams: () => Promise<void>;
}

export default function UserAccessPanel({
  currentAdminEmail,
  onRefreshStreams,
}: UserAccessPanelProps) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED" | "ADMIN">("ALL");

  // Create User form state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newMobile, setNewMobile] = useState("");
  const [newMaxStreams, setNewMaxStreams] = useState(3);
  const [newAllowedPages, setNewAllowedPages] = useState<AssignablePage[]>([
    "overview",
    "analytics",
    "profile",
  ]);
  const [creating, setCreating] = useState(false);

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
      user: { id: string; name: string; email: string };
    }>
  >([]);
  const [totalRevenueInr, setTotalRevenueInr] = useState(0);
  const [pendingPayments, setPendingPayments] = useState(0);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const fetchPayments = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/payments", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.payments)) {
        setPayments(data.payments);
        setTotalRevenueInr(Number(data.totalRevenueInr || 0));
        setPendingPayments(Number(data.pendingCount || 0));
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = (await res.json()) as { users?: AdminUserRow[]; error?: string };
      if (!res.ok || !data.users) {
        setError(data.error || "Failed to load users");
        return;
      }
      setUsers(data.users);
    } catch {
      setError("Network error while loading users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
    void fetchPayments();
  }, [fetchUsers, fetchPayments]);

  async function handleReviewPayment(id: string, action: "APPROVE" | "REJECT") {
    setReviewingId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to review payment");
        return;
      }
      setSuccessMsg(
        action === "APPROVE"
          ? "Payment approved and user subscription activated."
          : "Payment rejected."
      );
      await Promise.all([fetchPayments(), fetchUsers()]);
    } catch {
      setError("Network error while reviewing payment");
    } finally {
      setReviewingId(null);
    }
  }

  function toggleNewPage(pageId: AssignablePage) {
    setNewAllowedPages((prev) => {
      if (prev.includes(pageId)) {
        if (prev.length === 1) return prev; // Keep at least 1 page
        return prev.filter((p) => p !== pageId);
      }
      return [...prev, pageId];
    });
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          mobile: newMobile.trim() || undefined,
          maxStreams: newMaxStreams,
          allowedPages: newAllowedPages,
        }),
      });
      const data = (await res.json()) as { user?: AdminUserRow; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || "Failed to create user");
        return;
      }

      setSuccessMsg(
        `Created user ${data.user.email} with access to ${data.user.allowedPages.length} page(s). They can now log in via 6-digit email OTP.`
      );
      setNewName("");
      setNewEmail("");
      setNewMobile("");
      setNewMaxStreams(3);
      setNewAllowedPages(["overview", "analytics", "profile"]);
      await fetchUsers();
    } catch {
      setError("Network error while creating user.");
    } finally {
      setCreating(false);
    }
  }

  async function updateUser(
    id: string,
    payload: { isActive?: boolean; maxStreams?: number; allowedPages?: string[] }
  ) {
    setBusyId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to update user");
        return;
      }
      await fetchUsers();
      await onRefreshStreams();
    } catch {
      setError("Network error while updating user.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleExistingUserPage(u: AdminUserRow, pageId: AssignablePage) {
    const current = u.allowedPages ?? [];
    const next = current.includes(pageId)
      ? current.filter((p) => p !== pageId)
      : [...current, pageId];

    if (next.length === 0) {
      setError("A user must have at least one allowed page.");
      return;
    }
    await updateUser(u.id, { allowedPages: next });
  }

  async function deleteUser(u: AdminUserRow) {
    setBusyId(u.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to delete user");
        return;
      }
      await fetchUsers();
      await onRefreshStreams();
    } catch {
      setError("Network error while deleting user.");
    } finally {
      setBusyId(null);
    }
  }

  const summary = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.isActive).length;
    const suspended = total - active;
    const live = users.reduce((acc, u) => acc + u.activeStreams, 0);
    return { total, active, suspended, live };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === "ACTIVE" && !u.isActive) return false;
      if (filter === "SUSPENDED" && u.isActive) return false;
      if (filter === "ADMIN" && u.role !== "ADMIN") return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.mobile || "").toLowerCase().includes(q)
      );
    });
  }, [users, search, filter]);

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryTile label="Total Users" value={summary.total} hint="Registered accounts" />
        <SummaryTile label="Active Access" value={summary.active} hint="Allowed to stream" />
        <SummaryTile label="Suspended" value={summary.suspended} hint="Access blocked" />
        <SummaryTile label="Active Streams" value={summary.live} hint="Across all users" />
        <SummaryTile
          label="Revenue (INR)"
          value={`₹${totalRevenueInr.toLocaleString("en-IN")}`}
          hint={`${pendingPayments} pending payment(s)`}
        />
      </div>

      {/* UPI / PayPal Payment Approvals */}
      {payments.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span>Subscription Payments (UPI &amp; PayPal)</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void fetchPayments()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            </CardTitle>
            <CardDescription>
              Verify UTR / PayPal transaction IDs to auto-activate user plans.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {payments.slice(0, 15).map((p) => (
              <div
                key={p.id}
                className="studio-subcard flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="studio-text font-semibold">{p.user.name}</span>
                    <span className="studio-subtle">({p.user.email})</span>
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
                  <p className="studio-muted mt-1">
                    <strong>{p.planTier}</strong> ({p.billingCycle}) ·{" "}
                    <strong>₹{p.amountInr.toLocaleString("en-IN")}</strong> via{" "}
                    <strong>{p.paymentMethod}</strong> · Ref:{" "}
                    <code className="studio-text">{p.transactionRef}</code>
                  </p>
                </div>

                {p.status === "PENDING" && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={reviewingId === p.id}
                      onClick={() => void handleReviewPayment(p.id, "APPROVE")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Approve &amp; Activate
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === p.id}
                      onClick={() => void handleReviewPayment(p.id, "REJECT")}
                      className="studio-input rounded-lg border px-3 py-1.5 text-xs font-medium text-rose-500 hover:border-rose-500/40 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Create User + Assign Pages Card */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-5 w-5 text-red-500" />
            Create User & Assign Pages
          </CardTitle>
          <CardDescription>
            Add a new user account and choose which studio pages they are allowed to see.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-user-name">Full Name</Label>
                <Input
                  id="new-user-name"
                  type="text"
                  required
                  minLength={2}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Rahul Sharma"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-user-email">Email Address</Label>
                <Input
                  id="new-user-email"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="user@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-user-mobile">Mobile Number (Optional)</Label>
                <Input
                  id="new-user-mobile"
                  type="tel"
                  value={newMobile}
                  onChange={(e) => setNewMobile(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-user-limit">Max Streams</Label>
                <select
                  id="new-user-limit"
                  value={newMaxStreams}
                  onChange={(e) => setNewMaxStreams(Number(e.target.value))}
                  className="studio-input h-10 w-full rounded-xl border px-3 text-sm focus:border-red-500 focus:outline-none"
                >
                  {[1, 2, 3, 5, 10, 20].map((n) => (
                    <option key={n} value={n}>
                      {n} concurrent stream(s)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Allowed Pages</Label>
              <div className="flex flex-wrap gap-2">
                {ASSIGNABLE_PAGE_META.map((page) => {
                  const checked = newAllowedPages.includes(page.id);
                  return (
                    <label
                      key={page.id}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                        checked ? "studio-nav-active" : "studio-subcard studio-muted"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleNewPage(page.id)}
                        className="h-3.5 w-3.5 accent-red-600"
                      />
                      {page.label}
                    </label>
                  );
                })}
              </div>
            </div>

            {successMsg && (
              <div className="pill-ok flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <Button type="submit" disabled={creating}>
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating User...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Create User
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Search & Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="studio-subtle absolute left-3 top-2.5 h-4 w-4" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by name, email, or mobile..."
              className="studio-input w-full rounded-xl border py-2 pl-9 pr-3.5 text-sm focus:border-red-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "ACTIVE", "SUSPENDED", "ADMIN"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  filter === tab
                    ? "bg-red-600 text-white"
                    : "studio-subcard studio-muted border"
                }`}
              >
                {tab === "ALL"
                  ? "All"
                  : tab === "ACTIVE"
                  ? "Active"
                  : tab === "SUSPENDED"
                  ? "Suspended"
                  : "Admin"}
              </button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchUsers()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Users List with Page Permissions */}
      <Card>
        <CardContent className="p-6">
          {loading ? (
            <div className="studio-muted flex items-center justify-center py-12 text-sm">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading registered users...
            </div>
          ) : filtered.length === 0 ? (
            <div className="studio-border studio-subtle rounded-xl border border-dashed py-12 text-center text-sm">
              No users match this filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((u) => {
                const isPrimaryAdmin =
                  u.email.toLowerCase() === currentAdminEmail.toLowerCase();
                const isBusy = busyId === u.id;
                return (
                  <div
                    key={u.id}
                    className="studio-subcard space-y-3 rounded-xl border p-4"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="studio-text text-sm font-semibold">{u.name}</h4>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              u.role === "ADMIN"
                                ? "bg-red-500/15 text-red-500"
                                : "bg-zinc-500/15 text-zinc-500"
                            }`}
                          >
                            {u.role === "ADMIN" && <ShieldCheck className="h-3 w-3" />}
                            {u.role}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              u.isActive ? "pill-ok" : "pill-err"
                            }`}
                          >
                            {u.isActive ? "Active" : "Suspended"}
                          </span>
                        </div>

                        <div className="studio-muted flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5" />
                            {u.email}
                          </span>
                          {u.mobile && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5" />
                              {u.mobile}
                            </span>
                          )}
                          <span>
                            Streams: <strong className="studio-text">{u.activeStreams}</strong> active ·{" "}
                            {u.totalStreams} total
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="studio-muted flex items-center gap-2 text-xs">
                          <span>Max Streams</span>
                          <select
                            disabled={isBusy || u.role === "ADMIN"}
                            value={u.maxStreams}
                            onChange={(e) =>
                              void updateUser(u.id, { maxStreams: Number(e.target.value) })
                            }
                            className="studio-input rounded-lg border px-2 py-1 text-xs focus:border-red-500 focus:outline-none disabled:opacity-50"
                          >
                            {[1, 2, 3, 5, 10, 20].map((n) => (
                              <option key={n} value={n}>
                                {u.role === "ADMIN" ? "Unlimited" : n}
                              </option>
                            ))}
                          </select>
                        </label>

                        {!isPrimaryAdmin && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant={u.isActive ? "secondary" : "default"}
                              disabled={isBusy}
                              onClick={() =>
                                void updateUser(u.id, { isActive: !u.isActive })
                              }
                            >
                              {u.isActive ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 text-rose-500" />
                                  Suspend
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5" />
                                  Activate
                                </>
                              )}
                            </Button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void deleteUser(u)}
                              className="studio-input rounded-lg border p-1.5 transition hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-50"
                              aria-label={`Delete user ${u.email}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Per-User Plan & Allowed Pages Assignment */}
                    {!isPrimaryAdmin && (
                      <div className="studio-border flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="studio-subtle mr-1 text-[11px] font-semibold uppercase tracking-wider">
                            Visible Pages:
                          </span>
                          {ASSIGNABLE_PAGE_META.map((page) => {
                            const enabled = u.allowedPages?.includes(page.id) ?? false;
                            return (
                              <label
                                key={page.id}
                                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                                  enabled ? "studio-nav-active" : "studio-input studio-muted"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={isBusy}
                                  checked={enabled}
                                  onChange={() => void toggleExistingUserPage(u, page.id)}
                                  className="h-3.5 w-3.5 accent-red-600"
                                />
                                {page.label}
                              </label>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              u.allowedPages?.includes("live-stream")
                                ? "secondary"
                                : "outline"
                            }
                            disabled={isBusy}
                            onClick={() =>
                              void updateUser(u.id, {
                                allowedPages: ["overview", "analytics", "profile"],
                              })
                            }
                          >
                            Free (Analytics)
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              u.allowedPages?.includes("live-stream")
                                ? "default"
                                : "outline"
                            }
                            disabled={isBusy}
                            onClick={() =>
                              void updateUser(u.id, {
                                allowedPages: [
                                  "overview",
                                  "live-stream",
                                  "analytics",
                                  "profile",
                                ],
                              })
                            }
                          >
                            Streaming + Analytics
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint: string;
}) {
  return (
    <div className="studio-card rounded-2xl border p-5">
      <p className="studio-muted text-xs font-medium uppercase tracking-wider">
        {label}
      </p>
      <p className="studio-text mt-2 text-3xl font-bold tracking-tight">{value}</p>
      <p className="studio-subtle mt-1 text-xs">{hint}</p>
    </div>
  );
}
