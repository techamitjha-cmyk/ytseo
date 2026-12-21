import Link from "next/link";

export const metadata = {
  title: "Refund & Cancellation Policy — YT Stream Studio",
};

export default function RefundPage() {
  return (
    <main className="studio-page min-h-screen px-4 py-10 sm:px-8">
      <div className="studio-card mx-auto max-w-3xl space-y-6 rounded-2xl border p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-500/20 pb-4">
          <h1 className="studio-text text-2xl font-bold">
            Refund &amp; Cancellation Policy
          </h1>
          <Link href="/" className="text-xs font-semibold text-red-500 hover:underline">
            ← Back to Home
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">1. Free Trial Before Upgrading</h2>
          <p className="studio-muted">
            Every new account receives a Free Plan with Channel Analytics and 1 free 4-minute
            live test stream so you can verify RTMP streaming quality and compatibility
            before purchasing Gold or Diamond.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">2. Subscription Payments</h2>
          <p className="studio-muted">
            Gold and Diamond subscriptions are one-time pre-paid cycles (Monthly,
            Quarterly, Half-Yearly, or Yearly) via UPI or PayPal — there are no automatic
            surprise renewals. You may choose not to renew at the end of your cycle.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">3. Duplicate or Failed Activations</h2>
          <p className="studio-muted">
            If you accidentally paid twice or your verified payment could not be activated
            due to a technical fault on our side within 48 hours of payment, contact our
            support administrator with your UTR / PayPal Transaction ID for a full refund or
            manual credit extension.
          </p>
        </section>

        <div className="flex flex-wrap gap-4 border-t border-zinc-500/20 pt-4 text-xs">
          <Link href="/terms" className="studio-muted hover:underline">
            Terms of Service
          </Link>
          <Link href="/privacy" className="studio-muted hover:underline">
            Privacy Policy
          </Link>
          <Link href="/login" className="font-medium text-red-500 hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
