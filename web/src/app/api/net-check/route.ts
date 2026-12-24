import dns from "node:dns/promises";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    /^169\.254\./.test(h) ||
    h === "::1"
  );
}

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("mode") || "dns";
  const rawTarget = (req.nextUrl.searchParams.get("target") || "").trim();
  if (!rawTarget) {
    return NextResponse.json({ error: "Enter a domain or URL." }, { status: 400 });
  }

  let hostname = rawTarget;
  let fullUrl = rawTarget.startsWith("http") ? rawTarget : `https://${rawTarget}`;
  try {
    const u = new URL(fullUrl);
    if (!/^https?:$/i.test(u.protocol)) throw new Error("Only http/https allowed.");
    hostname = u.hostname;
    fullUrl = u.toString();
  } catch {
    return NextResponse.json({ error: "Invalid domain or URL." }, { status: 400 });
  }

  if (isPrivateHost(hostname)) {
    return NextResponse.json({ error: "Private or local hosts are blocked." }, { status: 400 });
  }

  try {
    if (mode === "dns") {
      const [a, aaaa, mx, txt] = await Promise.allSettled([
        dns.resolve4(hostname),
        dns.resolve6(hostname),
        dns.resolveMx(hostname),
        dns.resolveTxt(hostname),
      ]);
      return NextResponse.json({
        hostname,
        A: a.status === "fulfilled" ? a.value : [],
        AAAA: aaaa.status === "fulfilled" ? aaaa.value : [],
        MX: mx.status === "fulfilled" ? mx.value : [],
        TXT: txt.status === "fulfilled" ? txt.value.slice(0, 6) : [],
      });
    }

    if (mode === "robots") {
      const robotsUrl = `${new URL(fullUrl).origin}/robots.txt`;
      const res = await fetch(robotsUrl, { signal: AbortSignal.timeout(8000) });
      const text = await res.text();
      return NextResponse.json({
        url: robotsUrl,
        status: res.status,
        content: text.slice(0, 4000),
      });
    }

    // headers or uptime
    const start = Date.now();
    const res = await fetch(fullUrl, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    const latencyMs = Date.now() - start;
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => { headers[k] = v; });
    return NextResponse.json({
      url: fullUrl,
      ok: res.ok,
      status: res.status,
      latencyMs,
      https: fullUrl.startsWith("https://"),
      headers,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lookup failed." },
      { status: 400 }
    );
  }
}
