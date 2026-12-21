import Link from "next/link";

export const metadata = {
  title: "Privacy Policy — YT Stream Studio",
};

export default function PrivacyPage() {
  return (
    <main className="studio-page min-h-screen px-4 py-10 sm:px-8">
      <div className="studio-card mx-auto max-w-3xl space-y-6 rounded-2xl border p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-500/20 pb-4">
          <h1 className="studio-text text-2xl font-bold">Privacy Policy</h1>
          <Link href="/" className="text-xs font-semibold text-red-500 hover:underline">
            ← Back to Home
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">1. Information We Collect</h2>
          <p className="studio-muted">
            When you register or sign in, we collect your name, email address, optional
            mobile number, broadcast job settings, channel audit history, and manual payment
            transaction references (UTR / PayPal ID) submitted for plan activation.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">2. Stream Key Protection</h2>
          <p className="studio-muted">
            All RTMP stream keys (YouTube, Facebook, Twitch) are encrypted at rest using
            AES-256-GCM before storage in PostgreSQL, masked in UI lists (showing only the
            last 4 characters), and redacted from FFmpeg console logs.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">3. Authentication &amp; Cookies</h2>
          <p className="studio-muted">
            We use passwordless 6-digit email OTP verification and an HTTP-only signed
            session cookie strictly for authentication and account security.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="studio-text font-semibold">4. Temporary Media Storage</h2>
          <p className="studio-muted">
            Video files downloaded for streaming are stored only temporarily in isolated
            job folders during active preparation/broadcasting and deleted automatically
            when the broadcast finishes or stops.
          </p>
        </section>

        <div className="flex flex-wrap gap-4 border-t border-zinc-500/20 pt-4 text-xs">
          <Link href="/terms" className="studio-muted hover:underline">
            Terms of Service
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
