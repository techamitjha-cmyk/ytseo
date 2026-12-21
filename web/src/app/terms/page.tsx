import Link from "next/link";

export const metadata = {
  title: "Terms of Service — YT Stream Studio",
};

export default function TermsPage() {
  return (
    <main className="studio-page min-h-screen px-4 py-10 sm:px-8">
      <div className="studio-card mx-auto max-w-3xl space-y-6 rounded-2xl border p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-500/20 pb-4">
          <h1 className="studio-text text-2xl font-bold">Terms of Service</h1>
          <Link href="/" className="text-xs font-semibold text-red-500 hover:underline">
            ← Back to Home
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">1. Authorized Content Only</h2>
          <p className="studio-muted">
            You are solely responsible for all video URLs, stream keys, logos, and ticker
            text you broadcast through YT Stream Studio. Only stream content that you own or
            have explicit legal permission to broadcast on YouTube, Facebook, or Twitch.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">2. Prohibited Content</h2>
          <p className="studio-muted">
            Adult or sexually explicit media, extreme violence, hate speech, illegal
            activity, and age-restricted (18+) videos are strictly prohibited. Automated
            moderation blocks violating jobs, and accounts violating this policy may be
            suspended immediately.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">3. Plans, Trial &amp; Fair Usage</h2>
          <p className="studio-muted">
            Each Free account includes 1 trial broadcast (single video, up to 4 minutes,
            720p max) plus Channel Analytics &amp; Tag Optimization. Paid Gold and Diamond
            plans remain active for their selected billing cycle subject to VPS fair-usage
            concurrency limits.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">4. Third-Party Platforms</h2>
          <p className="studio-muted">
            YT Stream Studio connects to external RTMP endpoints and public metadata
            sources (YouTube, Facebook, Twitch). We are not liable for downtime, extractor
            changes, or policy actions taken by external streaming platforms.
          </p>
        </section>

        <div className="flex flex-wrap gap-4 border-t border-zinc-500/20 pt-4 text-xs">
          <Link href="/privacy" className="studio-muted hover:underline">
            Privacy Policy
          </Link>
          <Link href="/refund" className="studio-muted hover:underline">
            Refund Policy
          </Link>
          <Link href="/login" className="font-medium text-red-500 hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
