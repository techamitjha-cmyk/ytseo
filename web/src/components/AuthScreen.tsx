"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  Phone,
  Radio,
  Repeat,
  ShieldCheck,
  Sun,
  Youtube,
} from "lucide-react";
import type { SessionUser } from "./types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { OtpInput } from "./ui/otp-input";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";

interface AuthScreenProps {
  initialMode?: "login" | "register";
  nextPath?: string;
  onAuthenticated?: (user: SessionUser) => void;
}

const STUDIO_HIGHLIGHTS = [
  {
    icon: Youtube,
    title: "Instant Video Setup",
    desc: "Paste your YouTube link to load the title and thumbnail automatically.",
  },
  {
    icon: Repeat,
    title: "24/7 Loop Playback",
    desc: "Stream once or loop your broadcast continuously with zero hassle.",
  },
  {
    icon: Lock,
    title: "Private & Secure Access",
    desc: "Your stream keys stay encrypted and protected inside your workspace.",
  },
];

export default function AuthScreen({
  initialMode = "login",
  nextPath,
  onAuthenticated,
}: AuthScreenProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [otp, setOtp] = useState("");

  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [switchHint, setSwitchHint] = useState<"login" | "register" | null>(null);

  const lastVerifiedCodeRef = useRef<string | null>(null);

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

  function handleModeChange(nextMode: string) {
    const m = nextMode === "register" ? "register" : "login";
    setMode(m);
    setStep("email");
    setOtp("");
    setError(null);
    setInfoMessage(null);
    setDevOtp(null);
    setSwitchHint(null);
    lastVerifiedCodeRef.current = null;
  }

  async function handleRequestOtp(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSwitchHint(null);
    setLoading(true);
    lastVerifiedCodeRef.current = null;

    try {
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          mode,
          name: mode === "register" ? name.trim() : undefined,
          mobile: mode === "register" ? mobile.trim() : undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        devOtp?: string;
        needsRegister?: boolean;
        alreadyRegistered?: boolean;
      };

      if (!res.ok) {
        setError(data.error || "Could not send 6-digit code");
        if (data.needsRegister) setSwitchHint("register");
        if (data.alreadyRegistered) setSwitchHint("login");
        return;
      }

      setInfoMessage(
        data.message || `We sent a 6-digit verification code to ${email.trim()}.`
      );
      setDevOtp(data.devOtp ?? null);
      setOtp("");
      setStep("otp");
    } catch {
      setError("Network error while requesting verification code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(codeToVerify: string) {
    if (verifying) return;
    if (codeToVerify.length !== 6) return;
    if (lastVerifiedCodeRef.current === codeToVerify) return;

    lastVerifiedCodeRef.current = codeToVerify;
    setError(null);
    setVerifying(true);

    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: codeToVerify,
          mode,
          name: mode === "register" ? name.trim() : undefined,
          mobile: mode === "register" ? mobile.trim() : undefined,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        user?: SessionUser;
      };

      if (!res.ok || !data.user) {
        setError(data.error || "Invalid or expired 6-digit code.");
        lastVerifiedCodeRef.current = null;
        return;
      }

      if (onAuthenticated) {
        onAuthenticated(data.user);
      } else {
        const safeNext =
          nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
            ? nextPath
            : null;
        const fallbackPage =
          data.user.role === "ADMIN"
            ? "/live-stream"
            : data.user.allowedPages?.includes("analytics")
            ? "/analytics"
            : data.user.allowedPages?.includes("live-stream")
            ? "/live-stream"
            : `/${data.user.allowedPages?.[0] || "profile"}`;
        router.push(safeNext || fallbackPage);
        router.refresh();
      }
    } catch {
      setError("Network error while verifying code.");
      lastVerifiedCodeRef.current = null;
    } finally {
      setVerifying(false);
    }
  }

  async function handleCopyDevOtp() {
    if (!devOtp) return;
    try {
      await navigator.clipboard.writeText(devOtp);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="studio-page grid min-h-screen w-full lg:grid-cols-2">
      {/* Left Half: shadcn Split Showcase Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-zinc-800 bg-zinc-950 p-10 text-zinc-100 lg:flex xl:p-14">
        {/* Ambient studio gradient */}
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-red-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-rose-600/15 blur-3xl" />

        {/* Brand */}
        <Link href="/" className="relative z-10 flex w-fit items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-red-500 to-rose-700 text-white shadow-lg shadow-red-600/30">
            <Radio className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-white">
              YT Stream Studio
            </span>
            <span className="block text-xs text-zinc-400">
              Live Streaming &amp; Channel Analytics
            </span>
          </div>
        </Link>

        {/* Center Hero Copy & Highlights */}
        <div className="relative z-10 mx-auto my-auto w-full max-w-md space-y-8 py-12">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
              Live Broadcast Studio
            </span>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
              Go live on YouTube in seconds.
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              Turn any of your YouTube videos into a live stream. Simple setup,
              smooth 24/7 playback, and real-time broadcast control.
            </p>
          </div>

          <div className="space-y-3.5">
            {STUDIO_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 backdrop-blur-sm"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Footer Quote */}
        <div className="relative z-10 border-t border-zinc-800/80 pt-5 text-xs text-zinc-400">
          Built for creators and 24/7 live YouTube channels.
        </div>
      </aside>

      {/* Right Half: Auth Form Panel */}
      <section className="flex min-h-screen flex-col">
        {/* Top Bar (Back to Home + Theme toggle) */}
        <header className="flex items-center justify-between px-6 py-5 sm:px-10">
          <Link
            href="/"
            className="studio-muted inline-flex items-center gap-2 text-xs font-medium transition hover:text-red-500"
          >
            ← Back to Home
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition hover:opacity-85"
            aria-label="Toggle dark and light mode"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                Light Mode
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-indigo-600" />
                Dark Mode
              </>
            )}
          </button>
        </header>

        {/* Centered Form Container */}
        <div className="flex flex-1 items-center justify-center px-6 pb-12 pt-4 sm:px-10">
          <div className="w-full max-w-sm space-y-6">
            <div className="space-y-2 text-center lg:text-left">
              <div className="studio-subcard studio-muted inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium">
                <ShieldCheck className="h-3.5 w-3.5 text-red-500" />
                6-Digit Email Verification
              </div>
              <h1 className="studio-text text-2xl font-bold tracking-tight">
                {mode === "login"
                  ? "Sign in to your studio"
                  : "Create your studio account"}
              </h1>
              <p className="studio-muted text-sm">
                {step === "email"
                  ? mode === "login"
                    ? "Enter your email to receive a 6-digit sign-in code."
                    : "Enter your name, mobile number, and email to get a 6-digit verification code."
                  : `Paste the 6-digit code for ${email} to log in automatically.`}
              </p>
            </div>

            <Tabs value={mode} onValueChange={handleModeChange}>
              <TabsList>
                <TabsTrigger value="login">Login</TabsTrigger>
                <TabsTrigger value="register">Register</TabsTrigger>
              </TabsList>
            </Tabs>

            {step === "email" ? (
              <form onSubmit={(e) => void handleRequestOtp(e)} className="space-y-4">
                {mode === "register" && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="auth-name">Full Name</Label>
                      <Input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="auth-mobile">Mobile Number</Label>
                      <div className="relative">
                        <Phone className="studio-subtle pointer-events-none absolute left-3 top-3 h-4 w-4" />
                        <Input
                          id="auth-mobile"
                          type="tel"
                          required
                          value={mobile}
                          onChange={(e) => setMobile(e.target.value)}
                          placeholder="+91 98765 43210"
                          className="pl-9"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="auth-email">Email Address</Label>
                  <div className="relative">
                    <Mail className="studio-subtle pointer-events-none absolute left-3 top-3 h-4 w-4" />
                    <Input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="pl-9"
                    />
                  </div>
                </div>

                {error && (
                  <div className="pill-err space-y-2 rounded-xl border p-3 text-xs">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                    {switchHint && (
                      <button
                        type="button"
                        onClick={() => handleModeChange(switchHint)}
                        className="font-semibold underline"
                      >
                        {switchHint === "register"
                          ? "Switch to Register with this email →"
                          : "Switch to Login with this email →"}
                      </button>
                    )}
                  </div>
                )}

                <Button type="submit" disabled={loading} className="w-full" size="lg">
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending 6-Digit Code...
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      {mode === "login"
                        ? "Send 6-Digit Code"
                        : "Register & Send Code"}
                    </>
                  )}
                </Button>
              </form>
            ) : (
              <div className="space-y-4">
                {infoMessage && (
                  <div
                    className="pill-ok flex items-start gap-2 rounded-xl border p-3 text-xs font-medium"
                    style={{
                      color: theme === "dark" ? "#86efac" : "#166534",
                      backgroundColor:
                        theme === "dark" ? "rgba(16, 185, 129, 0.12)" : "#f0fdf4",
                      borderColor:
                        theme === "dark" ? "rgba(16, 185, 129, 0.32)" : "#bbf7d0",
                    }}
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{infoMessage}</span>
                  </div>
                )}

                {devOtp && (
                  <div className="studio-card flex items-center justify-between gap-3 rounded-xl border p-3.5">
                    <div className="min-w-0">
                      <p className="studio-subtle text-[11px] font-medium uppercase tracking-wider">
                        Local Test Code (Pre-Launch)
                      </p>
                      <p className="studio-text mt-0.5 font-mono text-lg font-bold tracking-[0.25em]">
                        {devOtp}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyDevOtp()}
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                )}

                <div className="space-y-2">
                  <Label>Enter or Paste 6-Digit Code</Label>
                  <OtpInput
                    value={otp}
                    onChange={setOtp}
                    onComplete={(code) => void handleVerifyOtp(code)}
                    disabled={verifying}
                  />
                  <p className="studio-subtle text-[11px]">
                    Pasting all 6 digits signs you in automatically.
                  </p>
                </div>

                {error && (
                  <div className="pill-err flex items-start gap-2 rounded-xl border p-3 text-xs font-medium">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <Button
                  type="button"
                  disabled={verifying || otp.length !== 6}
                  onClick={() => void handleVerifyOtp(otp)}
                  className="w-full"
                  size="lg"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Signing you in...
                    </>
                  ) : (
                    "Verify & Sign In"
                  )}
                </Button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    disabled={loading || verifying}
                    onClick={() => {
                      setStep("email");
                      setOtp("");
                      setError(null);
                    }}
                    className="studio-muted hover:underline"
                  >
                    ← Change email
                  </button>
                  <button
                    type="button"
                    disabled={loading || verifying}
                    onClick={() => void handleRequestOtp()}
                    className="font-medium text-red-500 hover:underline"
                  >
                    Resend 6-digit code
                  </button>
                </div>
              </div>
            )}

            <div className="border-t border-zinc-500/15 pt-4 text-center text-[11px]">
              <span className="studio-subtle">
                By continuing, you agree to our{" "}
                <Link href="/terms" className="underline hover:text-red-500">
                  Terms
                </Link>
                ,{" "}
                <Link href="/privacy" className="underline hover:text-red-500">
                  Privacy Policy
                </Link>
                {" & "}
                <Link href="/refund" className="underline hover:text-red-500">
                  Refund Policy
                </Link>
                .
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
