"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Globe, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function CopyBtn({ text }: { text: string }) {
  const [c, setC] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setC(true);
        setTimeout(() => setC(false), 1400);
      }}
    >
      {c ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
      {c ? "Copied" : "Copy"}
    </Button>
  );
}

export default function DevAndWebTools({
  subType = "encode",
  title,
}: {
  subType?: string;
  title: string;
}) {
  switch (subType) {
    case "json_csv":
      return <JsonCsvTool title={title} />;
    case "sql_xml":
      return <SqlXmlTool title={title} />;
    case "regex":
      return <RegexTool title={title} />;
    case "encode":
      return <EncodeTool title={title} />;
    case "jwt":
      return <JwtTool title={title} />;
    case "uuid_hash":
      return <UuidHashTool title={title} />;
    case "checksum":
      return <FileChecksumTool title={title} />;
    case "markdown":
      return <MarkdownTool title={title} />;
    case "html_preview":
      return <HtmlPreviewTool title={title} />;
    case "css_ui":
      return <CssGradientShadowTool title={title} />;
    case "ui_builder":
      return <TailwindUiBuilder title={title} />;
    case "seo_tags":
      return <SeoTagsTool title={title} />;
    case "utm":
      return <UtmBuilderTool title={title} />;
    case "serp":
      return <SerpPreviewTool title={title} />;
    case "cron":
      return <CronBuilderTool title={title} />;
    case "diff":
      return <DiffCheckerTool title={title} />;
    case "snippets":
      return <SnippetManagerTool title={title} />;
    case "color":
      return <ColorConverterTool title={title} />;
    case "timestamp":
      return <TimestampTool title={title} />;
    case "email_check":
      return <EmailValidatorTool title={title} />;
    case "dns":
    case "headers":
    case "uptime":
    case "robots":
      return <NetCheckTool mode={subType} title={title} />;
    default:
      return <EncodeTool title={title} />;
  }
}

function JsonCsvTool({ title }: { title: string }) {
  const [input, setInput] = useState('[{"name":"Mohan","views":12000},{"name":"Amit","views":45000}]');
  const [output, setOutput] = useState("");
  function jsonToCsv() {
    try {
      const arr = JSON.parse(input) as Array<Record<string, unknown>>;
      if (!Array.isArray(arr) || !arr.length) return;
      const keys = Object.keys(arr[0]);
      const rows = [keys.join(","), ...arr.map((r) => keys.map((k) => JSON.stringify(r[k] ?? "")).join(","))];
      setOutput(rows.join("\n"));
    } catch { setOutput("Invalid JSON array."); }
  }
  function csvToJson() {
    const lines = input.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return setOutput("Need header + 1 data row.");
    const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
    const objs = lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => { obj[h] = cols[i] ?? ""; });
      return obj;
    });
    setOutput(JSON.stringify(objs, null, 2));
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <textarea rows={6} value={input} onChange={(e) => setInput(e.target.value)} className="studio-input w-full rounded-xl border p-3 font-mono text-xs" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={jsonToCsv} className="bg-sky-600 text-white hover:bg-sky-500">JSON → CSV</Button>
          <Button size="sm" variant="outline" onClick={csvToJson}>CSV → JSON</Button>
          {output && <CopyBtn text={output} />}
        </div>
        {output && <textarea rows={6} readOnly value={output} className="studio-subcard w-full rounded-xl border p-3 font-mono text-xs" />}
      </CardContent>
    </Card>
  );
}

function SqlXmlTool({ title }: { title: string }) {
  const [input, setInput] = useState("SELECT id, name, views FROM videos WHERE views > 1000 ORDER BY views DESC LIMIT 10;");
  function formatSql() {
    setInput(input.replace(/\s+/g, " ").replace(/\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|JOIN|LEFT JOIN|INNER JOIN|VALUES|SET|AND|OR)\b/gi, "\n$1").trim());
  }
  function formatXml() {
    let indent = 0;
    setInput(input.replace(/>\s+</g, "><").replace(/(<[^>]+>)/g, "\n$1\n").split("\n").map((l) => l.trim()).filter(Boolean).map((tok) => {
      if (tok.startsWith("</")) indent = Math.max(0, indent - 1);
      const out = `${"  ".repeat(indent)}${tok}`;
      if (tok.startsWith("<") && !tok.startsWith("</") && !tok.endsWith("/>") && !tok.startsWith("<?")) indent++;
      return out;
    }).join("\n"));
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <textarea rows={8} value={input} onChange={(e) => setInput(e.target.value)} className="studio-input w-full rounded-xl border p-3 font-mono text-xs" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={formatSql} className="bg-sky-600 text-white">Format SQL</Button>
          <Button size="sm" variant="outline" onClick={formatXml}>Format XML</Button>
          <CopyBtn text={input} />
        </div>
      </CardContent>
    </Card>
  );
}

function RegexTool({ title }: { title: string }) {
  const [pattern, setPattern] = useState("[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}");
  const [flags, setFlags] = useState("gi");
  const [sample, setSample] = useState("Contact us at hello@ytstudio.com or support@example.org");
  let matches: string[] = [];
  let err = "";
  try {
    const re = new RegExp(pattern, flags);
    matches = Array.from(sample.matchAll(re)).map((m) => m[0]);
  } catch (e) { err = e instanceof Error ? e.message : "Invalid regex"; }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <div className="sm:col-span-3"><Label className="text-xs">Pattern</Label><Input value={pattern} onChange={(e) => setPattern(e.target.value)} className="font-mono text-xs" /></div>
          <div><Label className="text-xs">Flags</Label><Input value={flags} onChange={(e) => setFlags(e.target.value)} className="font-mono text-xs" /></div>
        </div>
        <textarea rows={4} value={sample} onChange={(e) => setSample(e.target.value)} className="studio-input w-full rounded-xl border p-3 font-mono text-xs" />
        {err ? <div className="pill-err rounded-lg border p-2 text-xs">{err}</div> : (
          <div className="studio-subcard rounded-xl border p-3 text-xs">
            <p className="font-semibold text-emerald-500">{matches.length} Match(es):</p>
            <div className="mt-1 flex flex-wrap gap-1.5">{matches.map((m, i) => <span key={i} className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono">{m}</span>)}</div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EncodeTool({ title }: { title: string }) {
  const [input, setInput] = useState("Hello YT Stream Studio!");
  const [output, setOutput] = useState("");
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="studio-input w-full rounded-xl border p-3 font-mono text-xs" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setOutput(btoa(unescape(encodeURIComponent(input))))}>Base64 Encode</Button>
          <Button size="sm" variant="outline" onClick={() => { try { setOutput(decodeURIComponent(escape(atob(input.trim())))); } catch { setOutput("Invalid Base64"); } }}>Base64 Decode</Button>
          <Button size="sm" variant="outline" onClick={() => setOutput(encodeURIComponent(input))}>URL Encode</Button>
          <Button size="sm" variant="outline" onClick={() => { try { setOutput(decodeURIComponent(input)); } catch { setOutput("Invalid URL encoding"); } }}>URL Decode</Button>
          {output && <CopyBtn text={output} />}
        </div>
        {output && <textarea rows={4} readOnly value={output} className="studio-subcard w-full rounded-xl border p-3 font-mono text-xs" />}
      </CardContent>
    </Card>
  );
}

function JwtTool({ title }: { title: string }) {
  const [token, setToken] = useState("");
  let decoded = "";
  if (token.trim()) {
    try {
      const parts = token.trim().split(".");
      if (parts.length < 2) throw new Error("JWT needs at least header.payload");
      const dec = (s: string) => JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")));
      decoded = JSON.stringify({ header: dec(parts[0]), payload: dec(parts[1]) }, null, 2);
    } catch (e) { decoded = e instanceof Error ? e.message : "Invalid JWT"; }
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Decoded locally in your browser — tokens never leave your device.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <textarea rows={3} value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste eyJhbGciOi..." className="studio-input w-full rounded-xl border p-3 font-mono text-xs" />
        {decoded && <pre className="studio-subcard overflow-auto rounded-xl border p-3 font-mono text-xs">{decoded}</pre>}
      </CardContent>
    </Card>
  );
}

function UuidHashTool({ title }: { title: string }) {
  const [uuids, setUuids] = useState<string[]>([]);
  const [text, setText] = useState("hello world");
  const [hash, setHash] = useState("");
  const [algo, setAlgo] = useState<"SHA-256" | "SHA-512" | "SHA-1">("SHA-256");
  async function compute() {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest(algo, data);
    setHash(Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join(""));
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Button size="sm" onClick={() => setUuids(Array.from({ length: 5 }, () => crypto.randomUUID()))}>Generate 5 UUID v4</Button>
          {uuids.length > 0 && <pre className="studio-subcard rounded-xl border p-3 font-mono text-xs">{uuids.join("\n")}</pre>}
        </div>
        <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <div className="flex gap-2">
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Text to hash" />
            <select value={algo} onChange={(e) => setAlgo(e.target.value as typeof algo)} className="studio-input rounded-lg border px-2 text-xs">
              <option>SHA-256</option><option>SHA-512</option><option>SHA-1</option>
            </select>
            <Button size="sm" onClick={() => void compute()}>Hash</Button>
          </div>
          {hash && <div className="studio-subcard flex items-center justify-between gap-2 rounded-xl border p-3 font-mono text-[11px] break-all"><span>{hash}</span><CopyBtn text={hash} /></div>}
        </div>
      </CardContent>
    </Card>
  );
}

function FileChecksumTool({ title }: { title: string }) {
  const [hash, setHash] = useState("");
  const [name, setName] = useState("");
  async function handleFile(f: File | null) {
    if (!f) return;
    setName(f.name);
    const buf = await f.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    setHash(Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join(""));
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Computes SHA-256 checksum privately in your browser.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <Input type="file" onChange={(e) => void handleFile(e.target.files?.[0] || null)} />
        {hash && <div className="studio-subcard space-y-1 rounded-xl border p-3 text-xs"><p className="font-semibold">{name}</p><p className="break-all font-mono text-[11px]">{hash}</p><CopyBtn text={hash} /></div>}
      </CardContent>
    </Card>
  );
}

function MarkdownTool({ title }: { title: string }) {
  const [md, setMd] = useState("# Welcome\n\nWrite **bold**, *italic*, or `code` here.\n\n- Item 1\n- Item 2");
  const html = md
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/^### (.*)$/gm, "<h3 class='font-bold text-base mt-3'>$1</h3>")
    .replace(/^## (.*)$/gm, "<h2 class='font-bold text-lg mt-3'>$1</h2>")
    .replace(/^# (.*)$/gm, "<h1 class='font-extrabold text-xl mt-2'>$1</h1>")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/`(.*?)`/g, "<code class='bg-zinc-500/20 px-1 rounded'>$1</code>")
    .replace(/^- (.*)$/gm, "• $1")
    .replace(/\n/g, "<br/>");
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <textarea rows={10} value={md} onChange={(e) => setMd(e.target.value)} className="studio-input rounded-xl border p-3 font-mono text-xs" />
        <div className="studio-subcard rounded-xl border p-4 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
      </CardContent>
    </Card>
  );
}

function HtmlPreviewTool({ title }: { title: string }) {
  const [html, setHtml] = useState('<div style="font-family:sans-serif;padding:24px;background:#fef2f2;border-radius:12px;"><h2>Live HTML Preview</h2><p>Edit the code to see instant output.</p></div>');
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <textarea rows={10} value={html} onChange={(e) => setHtml(e.target.value)} className="studio-input rounded-xl border p-3 font-mono text-xs" />
        <iframe title="Preview" sandbox="" srcDoc={html} className="h-64 w-full rounded-xl border bg-white" />
      </CardContent>
    </Card>
  );
}

function CssGradientShadowTool({ title }: { title: string }) {
  const [c1, setC1] = useState("#dc2626");
  const [c2, setC2] = useState("#f97316");
  const [angle, setAngle] = useState(135);
  const [blur, setBlur] = useState(24);
  const grad = `linear-gradient(${angle}deg, ${c1}, ${c2})`;
  const shadow = `0 12px ${blur}px rgba(0,0,0,0.28)`;
  const css = `background: ${grad};\nbox-shadow: ${shadow};`;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="h-36 w-full rounded-2xl border" style={{ background: grad, boxShadow: shadow }} />
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-1.5">Color 1 <input type="color" value={c1} onChange={(e) => setC1(e.target.value)} /></label>
          <label className="flex items-center gap-1.5">Color 2 <input type="color" value={c2} onChange={(e) => setC2(e.target.value)} /></label>
          <label className="flex items-center gap-2">Angle {angle}° <input type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} /></label>
          <label className="flex items-center gap-2">Shadow {blur}px <input type="range" min={0} max={60} value={blur} onChange={(e) => setBlur(Number(e.target.value))} /></label>
        </div>
        <div className="studio-subcard flex items-center justify-between rounded-xl border p-3 font-mono text-xs">
          <pre>{css}</pre>
          <CopyBtn text={css} />
        </div>
      </CardContent>
    </Card>
  );
}

function TailwindUiBuilder({ title }: { title: string }) {
  const [label, setLabel] = useState("Start Free Trial");
  const [color, setColor] = useState("bg-red-600 hover:bg-red-500 text-white");
  const [rounded, setRounded] = useState("rounded-xl");
  const snippet = `<button className="inline-flex items-center gap-2 ${rounded} ${color} px-5 py-2.5 text-sm font-semibold shadow-md transition">\n  ${label}\n</button>`;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Button label" />
          <select value={color} onChange={(e) => setColor(e.target.value)} className="studio-input h-10 rounded-lg border px-2 text-xs">
            <option value="bg-red-600 hover:bg-red-500 text-white">Red Primary</option>
            <option value="bg-emerald-600 hover:bg-emerald-500 text-white">Emerald Success</option>
            <option value="bg-indigo-600 hover:bg-indigo-500 text-white">Indigo Modern</option>
            <option value="bg-zinc-900 hover:bg-zinc-800 text-white">Dark Minimal</option>
          </select>
          <select value={rounded} onChange={(e) => setRounded(e.target.value)} className="studio-input h-10 rounded-lg border px-2 text-xs">
            <option value="rounded-md">Rounded MD</option><option value="rounded-xl">Rounded XL</option><option value="rounded-full">Pill Full</option>
          </select>
        </div>
        <div className="studio-subcard flex justify-center rounded-xl border p-6">
          <button type="button" className={`inline-flex items-center gap-2 ${rounded} ${color} px-5 py-2.5 text-sm font-semibold shadow-md transition`}>{label}</button>
        </div>
        <div className="studio-subcard flex items-start justify-between gap-2 rounded-xl border p-3 font-mono text-xs">
          <pre className="overflow-auto">{snippet}</pre>
          <CopyBtn text={snippet} />
        </div>
      </CardContent>
    </Card>
  );
}

function SeoTagsTool({ title }: { title: string }) {
  const [siteTitle, setSiteTitle] = useState("YT Stream Studio");
  const [desc, setDesc] = useState("All-in-one AI Creator, Media & YouTube Studio.");
  const [url, setUrl] = useState("https://example.com");
  const out = `<title>${siteTitle}</title>\n<meta name="description" content="${desc}" />\n<meta property="og:title" content="${siteTitle}" />\n<meta property="og:description" content="${desc}" />\n<meta property="og:url" content="${url}" />\n\n# robots.txt\nUser-agent: *\nAllow: /\nSitemap: ${url}/sitemap.xml`;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Input value={siteTitle} onChange={(e) => setSiteTitle(e.target.value)} placeholder="Title" />
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL" />
          <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" />
        </div>
        <div className="studio-subcard rounded-xl border p-3 font-mono text-xs"><pre className="overflow-auto">{out}</pre></div>
        <CopyBtn text={out} />
      </CardContent>
    </Card>
  );
}

function UtmBuilderTool({ title }: { title: string }) {
  const [base, setBase] = useState("https://example.com/video");
  const [source, setSource] = useState("youtube");
  const [medium, setMedium] = useState("description");
  const [campaign, setCampaign] = useState("launch2026");
  let out = base;
  try {
    const u = new URL(base);
    if (source) u.searchParams.set("utm_source", source);
    if (medium) u.searchParams.set("utm_medium", medium);
    if (campaign) u.searchParams.set("utm_campaign", campaign);
    out = u.toString();
  } catch { /* keep raw */ }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Input value={base} onChange={(e) => setBase(e.target.value)} placeholder="Target URL" />
          <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="utm_source" />
          <Input value={medium} onChange={(e) => setMedium(e.target.value)} placeholder="utm_medium" />
          <Input value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="utm_campaign" />
        </div>
        <div className="studio-subcard flex items-center justify-between gap-2 rounded-xl border p-3 font-mono text-xs break-all"><span>{out}</span><CopyBtn text={out} /></div>
      </CardContent>
    </Card>
  );
}

function SerpPreviewTool({ title }: { title: string }) {
  const [t, setT] = useState("How to Grow on YouTube Fast (2026 Guide)");
  const [u, setU] = useState("https://example.com/grow-youtube");
  const [d, setD] = useState("Learn step-by-step YouTube SEO, titles, thumbnails, and Shorts strategies to double views.");
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Input value={t} onChange={(e) => setT(e.target.value)} placeholder={`Title (${t.length}/60 chars)`} />
        <Input value={u} onChange={(e) => setU(e.target.value)} placeholder="URL" />
        <textarea rows={2} value={d} onChange={(e) => setD(e.target.value)} className="studio-input w-full rounded-xl border p-2.5 text-xs" placeholder={`Description (${d.length}/160 chars)`} />
        <div className="rounded-xl border bg-white p-4 text-left text-zinc-900">
          <p className="truncate text-xs text-zinc-600">{u}</p>
          <p className="text-lg font-medium text-blue-700">{t.slice(0, 62)}</p>
          <p className="text-sm text-zinc-700">{d.slice(0, 160)}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function CronBuilderTool({ title }: { title: string }) {
  const [min, setMin] = useState("0");
  const [hr, setHr] = useState("9");
  const [dom, setDom] = useState("*");
  const [mon, setMon] = useState("*");
  const [dow, setDow] = useState("1-5");
  const expr = `${min} ${hr} ${dom} ${mon} ${dow}`;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-5 gap-2">
          <div><Label className="text-[11px]">Min</Label><Input value={min} onChange={(e) => setMin(e.target.value)} /></div>
          <div><Label className="text-[11px]">Hour</Label><Input value={hr} onChange={(e) => setHr(e.target.value)} /></div>
          <div><Label className="text-[11px]">Day</Label><Input value={dom} onChange={(e) => setDom(e.target.value)} /></div>
          <div><Label className="text-[11px]">Month</Label><Input value={mon} onChange={(e) => setMon(e.target.value)} /></div>
          <div><Label className="text-[11px]">Weekday</Label><Input value={dow} onChange={(e) => setDow(e.target.value)} /></div>
        </div>
        <div className="studio-subcard flex items-center justify-between rounded-xl border p-3 font-mono text-lg font-bold"><span>{expr}</span><CopyBtn text={expr} /></div>
      </CardContent>
    </Card>
  );
}

function DiffCheckerTool({ title }: { title: string }) {
  const [a, setA] = useState("Line 1\nOld title here\nLine 3");
  const [b, setB] = useState("Line 1\nNew title here\nLine 3\nLine 4");
  const la = a.split("\n");
  const lb = b.split("\n");
  const max = Math.max(la.length, lb.length);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <textarea rows={5} value={a} onChange={(e) => setA(e.target.value)} className="studio-input rounded-xl border p-2.5 font-mono text-xs" />
          <textarea rows={5} value={b} onChange={(e) => setB(e.target.value)} className="studio-input rounded-xl border p-2.5 font-mono text-xs" />
        </div>
        <div className="studio-subcard space-y-1 rounded-xl border p-3 font-mono text-xs">
          {Array.from({ length: max }).map((_, i) =>
            la[i] === lb[i] ? (
              <div key={i} className="studio-muted">{i + 1}: {la[i]}</div>
            ) : (
              <div key={i} className="space-y-0.5">
                {la[i] !== undefined && <div className="rounded bg-rose-500/15 px-2 text-rose-500">- {la[i]}</div>}
                {lb[i] !== undefined && <div className="rounded bg-emerald-500/15 px-2 text-emerald-500">+ {lb[i]}</div>}
              </div>
            )
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function SnippetManagerTool({ title }: { title: string }) {
  const [snips, setSnips] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  useEffect(() => {
    try { setSnips(JSON.parse(localStorage.getItem("yt_code_snippets") || "[]")); } catch { /* ignore */ }
  }, []);
  function save(next: typeof snips) {
    setSnips(next);
    localStorage.setItem("yt_code_snippets", JSON.stringify(next));
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Saved privately in your browser localStorage.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Snippet name" />
        <textarea rows={3} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste snippet..." className="studio-input w-full rounded-xl border p-2.5 font-mono text-xs" />
        <Button size="sm" onClick={() => { if (!name.trim() || !code.trim()) return; save([{ id: String(Date.now()), name, code }, ...snips]); setName(""); setCode(""); }}>Save Snippet</Button>
        <div className="space-y-2">{snips.map((s) => (
          <div key={s.id} className="studio-subcard rounded-xl border p-3 text-xs">
            <div className="mb-1 flex items-center justify-between"><strong className="studio-text">{s.name}</strong><div className="flex gap-1"><CopyBtn text={s.code} /><Button size="sm" variant="ghost" onClick={() => save(snips.filter((x) => x.id !== s.id))}>Delete</Button></div></div>
            <pre className="overflow-auto font-mono text-[11px]">{s.code}</pre>
          </div>
        ))}</div>
      </CardContent>
    </Card>
  );
}

function ColorConverterTool({ title }: { title: string }) {
  const [hex, setHex] = useState("#dc2626");
  const r = parseInt(hex.slice(1, 3), 16) || 0;
  const g = parseInt(hex.slice(3, 5), 16) || 0;
  const b = parseInt(hex.slice(5, 7), 16) || 0;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="flex flex-wrap items-center gap-4">
        <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} className="h-16 w-24 rounded-xl border" />
        <div className="space-y-1 font-mono text-xs">
          <p><strong>HEX:</strong> {hex.toUpperCase()}</p>
          <p><strong>RGB:</strong> rgb({r}, {g}, {b})</p>
        </div>
        <CopyBtn text={hex} />
      </CardContent>
    </Card>
  );
}

function TimestampTool({ title }: { title: string }) {
  const [ts, setTs] = useState(() => String(Math.floor(Date.now() / 1000)));
  const dateStr = (() => {
    const n = Number(ts);
    if (!Number.isFinite(n)) return "Invalid";
    const d = new Date(n > 1e12 ? n : n * 1000);
    return `${d.toISOString()} | Local: ${d.toLocaleString()}`;
  })();
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input value={ts} onChange={(e) => setTs(e.target.value)} className="font-mono" />
          <Button variant="outline" onClick={() => setTs(String(Math.floor(Date.now() / 1000)))}>Now</Button>
        </div>
        <div className="studio-subcard rounded-xl border p-3 font-mono text-xs">{dateStr}</div>
      </CardContent>
    </Card>
  );
}

function EmailValidatorTool({ title }: { title: string }) {
  const [email, setEmail] = useState("");
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
        {email && <div className={`rounded-lg border p-2.5 text-xs font-semibold ${ok ? "pill-ok" : "pill-err"}`}>{ok ? "Valid email format" : "Invalid email format"}</div>}
      </CardContent>
    </Card>
  );
}

function NetCheckTool({ mode, title }: { mode: string; title: string }) {
  const [target, setTarget] = useState("example.com");
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<string>("");
  async function run() {
    setLoading(true);
    setRes("");
    try {
      const r = await fetch(`/api/net-check?mode=${encodeURIComponent(mode)}&target=${encodeURIComponent(target)}`);
      const d = await r.json();
      setRes(JSON.stringify(d, null, 2));
    } catch { setRes("Network check failed."); }
    finally { setLoading(false); }
  }
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Globe className="h-4 w-4 text-emerald-500" />{title}</CardTitle><CardDescription>Safe server-side lookup (blocks private/local IPs).</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="example.com" />
          <Button onClick={() => void run()} disabled={loading} className="bg-emerald-600 text-white">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check"}</Button>
        </div>
        {res && <pre className="studio-subcard max-h-80 overflow-auto rounded-xl border p-3 font-mono text-xs">{res}</pre>}
      </CardContent>
    </Card>
  );
}
