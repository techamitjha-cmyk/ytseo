"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import {
  AlertCircle,
  Calculator,
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  QrCode,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Upload,
  Video,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import PdfToolsPanel from "./PdfToolsPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ToolTab = "media" | "pdf" | "code" | "calc";

const TABS: { id: ToolTab; label: string; icon: LucideIcon }[] = [
  { id: "media", label: "Image, Video & Audio", icon: ImageIcon },
  { id: "pdf", label: "PDF & Word Tools", icon: FileText },
  { id: "code", label: "JSON, Code & QR", icon: Code2 },
  { id: "calc", label: "Text, Units & Security", icon: Calculator },
];

function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export default function UtilitiesSuitePanel() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<ToolTab>("media");

  useEffect(() => {
    const raw = searchParams.get("tab");
    if (raw === "media" || raw === "pdf" || raw === "code" || raw === "calc") {
      setTab(raw);
    }
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <div className="studio-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <Wrench className="h-4 w-4" />
          </span>
          <div>
            <p className="studio-text text-sm font-bold">
              Free Media, PDF &amp; Creator Utilities
            </p>
            <p className="studio-subtle text-[11px]">
              100% free — no Gemini or OpenAI API key required. Browser tools run privately on your device.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "border-emerald-500 bg-emerald-600 text-white shadow-sm"
                    : "studio-subcard studio-text hover:border-emerald-500/50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === "media" && <MediaToolsTab />}
      {tab === "pdf" && <PdfToolsPanel />}
      {tab === "code" && <CodeAndQrTab />}
      {tab === "calc" && <CalculatorsTab />}
    </div>
  );
}

/* ==================== 1. IMAGE, VIDEO & AUDIO TOOLS ==================== */

function MediaToolsTab() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ImageProcessorCard />
        <BackgroundRemoverCard />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <VideoCompressorCard />
        <AudioConverterCard />
      </div>
    </div>
  );
}

function ImageProcessorCard() {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [origW, setOrigW] = useState(0);
  const [origH, setOrigH] = useState(0);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [lockAspect, setLockAspect] = useState(true);
  const [format, setFormat] = useState<"image/webp" | "image/jpeg" | "image/png">("image/webp");
  const [quality, setQuality] = useState(80);
  const [outUrl, setOutUrl] = useState<string | null>(null);
  const [outBytes, setOutBytes] = useState(0);

  function loadImage(f: File | null) {
    if (!f) return;
    setFile(f);
    setOutUrl(null);
    const url = URL.createObjectURL(f);
    setSrcUrl(url);
    const img = new Image();
    img.onload = () => {
      setOrigW(img.naturalWidth);
      setOrigH(img.naturalHeight);
      setWidth(img.naturalWidth);
      setHeight(img.naturalHeight);
    };
    img.src = url;
  }

  function handleWChange(w: number) {
    setWidth(w);
    if (lockAspect && origW > 0 && origH > 0) {
      setHeight(Math.max(1, Math.round((w * origH) / origW)));
    }
  }

  function handleHChange(h: number) {
    setHeight(h);
    if (lockAspect && origW > 0 && origH > 0) {
      setWidth(Math.max(1, Math.round((h * origW) / origH)));
    }
  }

  function applyPreset(w: number, h: number) {
    setLockAspect(false);
    setWidth(w);
    setHeight(h);
  }

  async function processImage() {
    if (!srcUrl || width <= 0 || height <= 0) return;
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej();
      img.src = srcUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (format === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, format, quality / 100)
    );
    if (!blob) return;
    setOutBytes(blob.size);
    setOutUrl(URL.createObjectURL(blob));
  }

  const ext = format === "image/png" ? "png" : format === "image/jpeg" ? "jpg" : "webp";
  const savedPct =
    file && outBytes > 0 ? Math.round((1 - outBytes / file.size) * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ImageIcon className="h-4 w-4 text-emerald-500" />
          Image Compress, Resize &amp; Convert
        </CardTitle>
        <CardDescription>
          Runs privately in your browser. Convert PNG / JPG / WebP, compress quality &amp; resize for social presets.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-emerald-500/50">
          <Upload className="h-4 w-4 text-emerald-500" />
          {file ? `${file.name} (${fmtBytes(file.size)} · ${origW}×${origH})` : "Choose Image (PNG, JPG, WebP)"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => loadImage(e.target.files?.[0] || null)}
          />
        </label>

        {file && (
          <>
            <div className="flex flex-wrap gap-1.5 text-[10px]">
              {[
                { label: "YT Thumb 1280×720", w: 1280, h: 720 },
                { label: "Reels/Shorts 1080×1920", w: 1080, h: 1920 },
                { label: "IG Square 1080×1080", w: 1080, h: 1080 },
                { label: "Original", w: origW, h: origH },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.w, p.h)}
                  className="studio-subcard rounded-md border px-2 py-1 font-medium hover:border-emerald-500/50"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-[11px]">Width (px)</Label>
                <Input
                  type="number"
                  value={width}
                  onChange={(e) => handleWChange(Number(e.target.value))}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-[11px]">Height (px)</Label>
                <Input
                  type="number"
                  value={height}
                  onChange={(e) => handleHChange(Number(e.target.value))}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-[11px]">Format</Label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as typeof format)}
                  className="studio-input h-8 w-full rounded-lg border px-2 text-xs"
                >
                  <option value="image/webp">WebP (smallest)</option>
                  <option value="image/jpeg">JPG</option>
                  <option value="image/png">PNG (lossless)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="studio-muted flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={lockAspect}
                  onChange={(e) => setLockAspect(e.target.checked)}
                />
                Lock aspect ratio
              </label>
              {format !== "image/png" && (
                <label className="flex items-center gap-2">
                  <span className="studio-muted">Quality: {quality}%</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                  />
                </label>
              )}
            </div>

            <Button onClick={() => void processImage()} className="bg-emerald-600 text-white hover:bg-emerald-500">
              Process Image
            </Button>

            {outUrl && (
              <div className="studio-subcard flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
                <div className="flex items-center gap-3">
                  <img src={outUrl} alt="Processed" className="h-14 w-14 rounded-lg border object-cover" />
                  <div className="text-xs">
                    <p className="studio-text font-semibold">
                      {fmtBytes(outBytes)}{" "}
                      <span className={savedPct >= 0 ? "text-emerald-500" : "text-amber-500"}>
                        ({savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`})
                      </span>
                    </p>
                    <p className="studio-subtle">
                      {width}×{height} · {ext.toUpperCase()}
                    </p>
                  </div>
                </div>
                <a
                  href={outUrl}
                  download={`processed-${width}x${height}.${ext}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function BackgroundRemoverCard() {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [tolerance, setTolerance] = useState(38);
  const [mode, setMode] = useState<"edge_auto" | "pick_color">("edge_auto");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [outUrl, setOutUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function removeBg() {
    if (!srcUrl) return;
    setBusy(true);
    try {
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej();
        img.src = srcUrl;
      });
      const canvas = document.createElement("canvas");
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const d = imageData.data;

      // Determine target background color (auto = average 4 corners, else chosen hex)
      let tr = 255, tg = 255, tb = 255;
      if (mode === "edge_auto") {
        const corners = [0, w - 1, (h - 1) * w, h * w - 1];
        tr = Math.round(corners.reduce((s, p) => s + d[p * 4], 0) / 4);
        tg = Math.round(corners.reduce((s, p) => s + d[p * 4 + 1], 0) / 4);
        tb = Math.round(corners.reduce((s, p) => s + d[p * 4 + 2], 0) / 4);
      } else {
        tr = parseInt(bgColor.slice(1, 3), 16);
        tg = parseInt(bgColor.slice(3, 5), 16);
        tb = parseInt(bgColor.slice(5, 7), 16);
      }

      const distSqLimit = tolerance * tolerance * 3;
      if (mode === "edge_auto") {
        // Flood-fill from outer borders so interior matching colors stay intact!
        const visited = new Uint8Array(w * h);
        const queue: number[] = [];
        for (let x = 0; x < w; x++) {
          queue.push(x, (h - 1) * w + x);
        }
        for (let y = 0; y < h; y++) {
          queue.push(y * w, y * w + (w - 1));
        }
        while (queue.length > 0) {
          const p = queue.pop()!;
          if (visited[p]) continue;
          visited[p] = 1;
          const idx = p * 4;
          const dr = d[idx] - tr;
          const dg = d[idx + 1] - tg;
          const db = d[idx + 2] - tb;
          const distSq = dr * dr + dg * dg + db * db;
          if (distSq <= distSqLimit) {
            d[idx + 3] = 0;
            const x = p % w;
            const y = (p - x) / w;
            if (x > 0) queue.push(p - 1);
            if (x < w - 1) queue.push(p + 1);
            if (y > 0) queue.push(p - w);
            if (y < h - 1) queue.push(p + w);
          } else if (distSq <= distSqLimit * 1.45) {
            // Soft feather edge
            d[idx + 3] = Math.round(d[idx + 3] * 0.45);
          }
        }
      } else {
        // Global chroma-key color removal
        for (let p = 0; p < w * h; p++) {
          const idx = p * 4;
          const dr = d[idx] - tr;
          const dg = d[idx + 1] - tg;
          const db = d[idx + 2] - tb;
          const distSq = dr * dr + dg * dg + db * db;
          if (distSq <= distSqLimit) d[idx + 3] = 0;
          else if (distSq <= distSqLimit * 1.35) d[idx + 3] = Math.round(d[idx + 3] * 0.4);
        }
      }

      ctx.putImageData(imageData, 0, 0);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (blob) setOutUrl(URL.createObjectURL(blob));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Scissors className="h-4 w-4 text-rose-500" />
          Image Background Remover (Free Browser Cutout)
        </CardTitle>
        <CardDescription>
          Best for solid, studio, green-screen, white, or clean backgrounds. Zero uploads, instant transparent PNG.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-rose-500/50">
          <Upload className="h-4 w-4 text-rose-500" />
          {file ? file.name : "Choose Image to Remove Background"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setFile(f);
                setSrcUrl(URL.createObjectURL(f));
                setOutUrl(null);
              }
            }}
          />
        </label>

        {file && (
          <>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as "edge_auto" | "pick_color")}
                className="studio-input h-8 rounded-lg border px-2 text-xs"
              >
                <option value="edge_auto">Smart Edge Auto (Corners)</option>
                <option value="pick_color">Chroma / Custom Color</option>
              </select>
              {mode === "pick_color" && (
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-8 w-10 rounded border"
                />
              )}
              <label className="flex items-center gap-2">
                <span className="studio-muted">Tolerance: {tolerance}</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                />
              </label>
            </div>
            <Button onClick={() => void removeBg()} disabled={busy} className="bg-rose-600 text-white hover:bg-rose-500">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}
              Remove Background
            </Button>
          </>
        )}

        {outUrl && (
          <div className="space-y-2">
            <div
              className="flex justify-center overflow-hidden rounded-xl border p-3"
              style={{
                backgroundImage:
                  "linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)",
                backgroundSize: "16px 16px",
                backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
              }}
            >
              <img src={outUrl} alt="Cutout" className="max-h-48 object-contain" />
            </div>
            <a
              href={outUrl}
              download="no-background.png"
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Download Transparent PNG
            </a>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function VideoCompressorCard() {
  const [file, setFile] = useState<File | null>(null);
  const [quality, setQuality] = useState<"high" | "balanced" | "small">("balanced");
  const [resolution, setResolution] = useState<"original" | "1080p" | "720p" | "480p">("720p");
  const [aspectRatio, setAspectRatio] = useState<"original" | "16:9" | "9:16" | "1:1">("original");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outUrl, setOutUrl] = useState<string | null>(null);
  const [stats, setStats] = useState<{ before: number; after: number; name: string } | null>(null);

  async function run() {
    if (!file) return;
    setLoading(true);
    setError(null);
    setOutUrl(null);
    try {
      const form = new FormData();
      form.append("mode", "video_compress");
      form.append("file", file);
      form.append("quality", quality);
      form.append("resolution", resolution);
      form.append("aspectRatio", aspectRatio);
      const res = await fetch("/api/media-tools", { method: "POST", body: form });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error || "Video compression failed.");
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/i);
      setStats({
        before: Number(res.headers.get("x-original-bytes") || file.size),
        after: Number(res.headers.get("x-output-bytes") || blob.size),
        name: match?.[1] || "compressed.mp4",
      });
      setOutUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to compress video.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Video className="h-4 w-4 text-red-500" />
          Video Compressor &amp; Shorts / Reels Formatter
        </CardTitle>
        <CardDescription>
          Powered by local FFmpeg worker (max 45 MB). Shrink size and reframe to 16:9, 9:16 (Shorts/Reels), or 1:1.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-red-500/50">
          <Upload className="h-4 w-4 text-red-500" />
          {file ? `${file.name} (${fmtBytes(file.size)})` : "Choose Video (MP4, MOV, WebM, MKV)"}
          <input type="file" accept="video/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <select value={quality} onChange={(e) => setQuality(e.target.value as typeof quality)} className="studio-input h-8 rounded-lg border px-2 text-xs">
            <option value="high">High Quality (CRF 23)</option>
            <option value="balanced">Balanced (CRF 27)</option>
            <option value="small">Smallest File (CRF 32)</option>
          </select>
          <select value={resolution} onChange={(e) => setResolution(e.target.value as typeof resolution)} className="studio-input h-8 rounded-lg border px-2 text-xs">
            <option value="original">Original Size</option>
            <option value="1080p">1080p</option>
            <option value="720p">720p</option>
            <option value="480p">480p</option>
          </select>
          <select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as typeof aspectRatio)} className="studio-input h-8 rounded-lg border px-2 text-xs">
            <option value="original">Keep Aspect</option>
            <option value="9:16">9:16 Shorts/Reels</option>
            <option value="16:9">16:9 YouTube</option>
            <option value="1:1">1:1 Square</option>
          </select>
        </div>
        {error && <div className="pill-err flex items-start gap-2 rounded-lg border p-2.5 text-xs"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
        <Button onClick={() => void run()} disabled={loading || !file} className="bg-red-600 text-white hover:bg-red-500">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
          Compress Video
        </Button>
        {outUrl && stats && (
          <div className="studio-subcard space-y-2 rounded-xl border p-3">
            <p className="text-xs font-semibold">
              {fmtBytes(stats.before)} → <span className="text-emerald-500">{fmtBytes(stats.after)}</span>{" "}
              ({Math.round((1 - stats.after / Math.max(1, stats.before)) * 100)}% saved)
            </p>
            <video src={outUrl} controls className="max-h-44 w-full rounded-lg bg-black" />
            <a href={outUrl} download={stats.name} className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white">
              <Download className="h-3.5 w-3.5" />
              Download {stats.name}
            </a>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AudioConverterCard() {
  const [file, setFile] = useState<File | null>(null);
  const [audioFormat, setAudioFormat] = useState<"mp3" | "wav" | "m4a" | "ogg" | "aac" | "flac">("mp3");
  const [audioBitrate, setAudioBitrate] = useState<"96k" | "128k" | "192k" | "320k">("192k");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outUrl, setOutUrl] = useState<string | null>(null);
  const [outName, setOutName] = useState("converted.mp3");

  async function run() {
    if (!file) return;
    setLoading(true);
    setError(null);
    setOutUrl(null);
    try {
      const form = new FormData();
      form.append("mode", "audio_convert");
      form.append("file", file);
      form.append("audioFormat", audioFormat);
      form.append("audioBitrate", audioBitrate);
      const res = await fetch("/api/media-tools", { method: "POST", body: form });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error || "Audio conversion failed.");
      }
      const blob = await res.blob();
      setOutName(`converted.${audioFormat}`);
      setOutUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to convert audio.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Audio Format Converter</CardTitle>
        <CardDescription>
          Convert audio or extract audio from video into MP3, WAV, M4A, OGG, AAC, or FLAC via local FFmpeg.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-sky-500/50">
          <Upload className="h-4 w-4 text-sky-500" />
          {file ? `${file.name} (${fmtBytes(file.size)})` : "Choose Audio or Video File"}
          <input type="file" accept="audio/*,video/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <select value={audioFormat} onChange={(e) => setAudioFormat(e.target.value as typeof audioFormat)} className="studio-input h-8 rounded-lg border px-2 text-xs">
            <option value="mp3">MP3</option>
            <option value="wav">WAV (lossless)</option>
            <option value="m4a">M4A (AAC)</option>
            <option value="ogg">OGG Vorbis</option>
            <option value="aac">AAC</option>
            <option value="flac">FLAC (lossless)</option>
          </select>
          <select value={audioBitrate} onChange={(e) => setAudioBitrate(e.target.value as typeof audioBitrate)} className="studio-input h-8 rounded-lg border px-2 text-xs">
            <option value="96k">96 kbps (voice)</option>
            <option value="128k">128 kbps</option>
            <option value="192k">192 kbps (high)</option>
            <option value="320k">320 kbps (studio)</option>
          </select>
        </div>
        {error && <div className="pill-err rounded-lg border p-2.5 text-xs">{error}</div>}
        <Button onClick={() => void run()} disabled={loading || !file} className="bg-sky-600 text-white hover:bg-sky-500">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Convert Audio
        </Button>
        {outUrl && (
          <div className="studio-subcard space-y-2 rounded-xl border p-3">
            <audio src={outUrl} controls className="w-full" />
            <a href={outUrl} download={outName} className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white">
              <Download className="h-3.5 w-3.5" />
              Download {outName}
            </a>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ==================== 2. JSON, HTML/CSS/JS & QR CODE ==================== */

function formatSimpleHtml(src: string): string {
  const tokens = src.replace(/>\s+</g, "><").replace(/(<[^>]+>)/g, "\n$1\n").split("\n").map((l) => l.trim()).filter(Boolean);
  let indent = 0;
  const voidTags = /^<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr|!DOCTYPE)/i;
  return tokens
    .map((tok) => {
      if (tok.startsWith("</")) indent = Math.max(0, indent - 1);
      const line = `${"  ".repeat(indent)}${tok}`;
      if (tok.startsWith("<") && !tok.startsWith("</") && !tok.endsWith("/>") && !voidTags.test(tok) && !tok.startsWith("<!--")) {
        indent++;
      }
      return line;
    })
    .join("\n");
}

function formatSimpleCssJs(src: string): string {
  let indent = 0;
  const expanded = src
    .replace(/\{/g, " {\n")
    .replace(/\}/g, "\n}\n")
    .replace(/;/g, ";\n");
  return expanded
    .split("\n")
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.startsWith("}")) indent = Math.max(0, indent - 1);
      const out = `${"  ".repeat(indent)}${line}`;
      if (line.endsWith("{")) indent++;
      return out;
    })
    .join("\n");
}

function CodeAndQrTab() {
  const [jsonIn, setJsonIn] = useState('{"channel":"YT Stream Studio","tools":34,"free":true}');
  const [jsonErr, setJsonErr] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const [codeLang, setCodeLang] = useState<"html" | "css" | "js">("html");
  const [codeIn, setCodeIn] = useState('<div class="card"><h1>Hello</h1><p>World</p></div>');

  const [qrText, setQrText] = useState("https://youtube.com");
  const [qrSize, setQrSize] = useState(320);
  const [qrFg, setQrFg] = useState("#09090b");
  const [qrBg, setQrBg] = useState("#ffffff");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const val = qrText.trim();
    if (!val) {
      setQrDataUrl(null);
      setQrSvg(null);
      return;
    }
    void (async () => {
      try {
        const [png, svg] = await Promise.all([
          QRCode.toDataURL(val, { width: qrSize, margin: 2, color: { dark: qrFg, light: qrBg } }),
          QRCode.toString(val, { type: "svg", width: qrSize, margin: 2, color: { dark: qrFg, light: qrBg } }),
        ]);
        if (active) {
          setQrDataUrl(png);
          setQrSvg(svg);
        }
      } catch {
        // Ignore invalid input
      }
    })();
    return () => {
      active = false;
    };
  }, [qrText, qrSize, qrFg, qrBg]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">JSON Formatter &amp; Validator</CardTitle>
            <CardDescription>Format, minify, or validate JSON instantly in your browser.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <textarea
              rows={8}
              value={jsonIn}
              onChange={(e) => {
                setJsonIn(e.target.value);
                setJsonErr(null);
              }}
              className="studio-input w-full rounded-xl border p-3 font-mono text-xs"
            />
            {jsonErr && <div className="pill-err rounded-lg border p-2 text-xs">{jsonErr}</div>}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="bg-emerald-600 text-white hover:bg-emerald-500"
                onClick={() => {
                  try {
                    setJsonIn(JSON.stringify(JSON.parse(jsonIn), null, 2));
                    setJsonErr(null);
                  } catch (e) {
                    setJsonErr(e instanceof Error ? e.message : "Invalid JSON");
                  }
                }}
              >
                Format (Pretty)
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  try {
                    setJsonIn(JSON.stringify(JSON.parse(jsonIn)));
                    setJsonErr(null);
                  } catch (e) {
                    setJsonErr(e instanceof Error ? e.message : "Invalid JSON");
                  }
                }}
              >
                Minify
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(jsonIn);
                  setCopiedJson(true);
                  setTimeout(() => setCopiedJson(false), 1500);
                }}
              >
                {copiedJson ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedJson ? "Copied" : "Copy"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">HTML / CSS / JS Formatter</CardTitle>
            <CardDescription>Beautify or minify web code snippets cleanly.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              {(["html", "css", "js"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setCodeLang(l)}
                  className={`rounded-lg border px-3 py-1 text-xs font-bold uppercase ${
                    codeLang === l ? "border-emerald-500 bg-emerald-600 text-white" : "studio-subcard"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <textarea
              rows={7}
              value={codeIn}
              onChange={(e) => setCodeIn(e.target.value)}
              className="studio-input w-full rounded-xl border p-3 font-mono text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="bg-emerald-600 text-white hover:bg-emerald-500"
                onClick={() =>
                  setCodeIn(codeLang === "html" ? formatSimpleHtml(codeIn) : formatSimpleCssJs(codeIn))
                }
              >
                Beautify
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCodeIn(codeIn.replace(/\s+/g, " ").replace(/>\s+</g, "><").trim())}
              >
                Minify
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void navigator.clipboard.writeText(codeIn)}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCode className="h-4 w-4 text-emerald-500" />
            QR Code Generator
          </CardTitle>
          <CardDescription>Generate custom QR codes for YouTube links, UPI payments, websites, or text.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className="space-y-3 md:col-span-7">
            <Input value={qrText} onChange={(e) => setQrText(e.target.value)} placeholder="URL, UPI ID, or text..." />
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2">
                Size: {qrSize}px
                <input type="range" min={180} max={640} value={qrSize} onChange={(e) => setQrSize(Number(e.target.value))} />
              </label>
              <label className="flex items-center gap-1.5">
                Foreground <input type="color" value={qrFg} onChange={(e) => setQrFg(e.target.value)} />
              </label>
              <label className="flex items-center gap-1.5">
                Background <input type="color" value={qrBg} onChange={(e) => setQrBg(e.target.value)} />
              </label>
            </div>
            {qrDataUrl && (
              <div className="flex flex-wrap gap-2">
                <a href={qrDataUrl} download="qrcode.png" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white">
                  <Download className="h-3.5 w-3.5" />
                  Download PNG
                </a>
                {qrSvg && (
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([qrSvg], { type: "image/svg+xml" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "qrcode.svg";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="studio-subcard studio-text inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download SVG
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center justify-center md:col-span-5">
            {qrDataUrl && (
              <img src={qrDataUrl} alt="QR Code" className="h-48 w-48 rounded-2xl border bg-white p-2 shadow-sm" />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ==================== 3. WORD COUNTER, UNITS, FILE SIZE & PASSWORD ==================== */

const UNIT_GROUPS: Record<string, Record<string, number>> = {
  Length: { Meter: 1, Kilometer: 1000, Centimeter: 0.01, Millimeter: 0.001, Mile: 1609.344, Yard: 0.9144, Foot: 0.3048, Inch: 0.0254 },
  Weight: { Kilogram: 1, Gram: 0.001, Milligram: 1e-6, Pound: 0.453592, Ounce: 0.0283495, MetricTon: 1000 },
  Data: { Byte: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4, Kbps: 125, Mbps: 125_000 },
  Speed: { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704 },
};

function CalculatorsTab() {
  // Word Counter
  const [wcText, setWcText] = useState("");
  const words = wcText.trim() ? wcText.trim().split(/\s+/).length : 0;
  const chars = wcText.length;
  const charsNoSpace = wcText.replace(/\s/g, "").length;
  const sentences = wcText.trim() ? wcText.split(/[.!?।]+/).filter((s) => s.trim().length > 0).length : 0;
  const readMin = Math.max(words > 0 ? 1 : 0, Math.ceil(words / 200));
  const speakMin = (words / 135).toFixed(1);

  // Unit Converter
  const [uGroup, setUGroup] = useState<string>("Length");
  const uKeys = Object.keys(UNIT_GROUPS[uGroup]);
  const [uFrom, setUFrom] = useState(uKeys[0]);
  const [uTo, setUTo] = useState(uKeys[1] || uKeys[0]);
  const [uVal, setUVal] = useState("1");
  const convertedVal = (() => {
    const num = Number(uVal);
    if (!Number.isFinite(num)) return "—";
    const factors = UNIT_GROUPS[uGroup];
    const fromF = factors[uFrom] ?? 1;
    const toF = factors[uTo] ?? 1;
    const out = (num * fromF) / toF;
    return out >= 1000 || out < 0.001 ? out.toPrecision(6) : out.toFixed(4).replace(/\.?0+$/, "");
  })();

  // File Size / Stream Bitrate Calculator
  const [bitrateMbps, setBitrateMbps] = useState("4.5");
  const [durationMin, setDurationMin] = useState("60");
  const [uploadMbps, setUploadMbps] = useState("25");
  const totalBytesEst = (Number(bitrateMbps) || 0) * 125_000 * (Number(durationMin) || 0) * 60;
  const uploadSecEst =
    (Number(uploadMbps) || 0) > 0 ? totalBytesEst / ((Number(uploadMbps) || 1) * 125_000) : 0;

  // Password Strength Checker
  const [pw, setPw] = useState("");
  const pwScore = (() => {
    if (!pw) return { score: 0, label: "Enter password", entropy: 0, color: "bg-zinc-400" };
    let pool = 0;
    if (/[a-z]/.test(pw)) pool += 26;
    if (/[A-Z]/.test(pw)) pool += 26;
    if (/[0-9]/.test(pw)) pool += 10;
    if (/[^a-zA-Z0-9]/.test(pw)) pool += 32;
    const entropy = Math.round(pw.length * Math.log2(Math.max(1, pool)));
    if (entropy < 35) return { score: 25, label: "Weak", entropy, color: "bg-rose-500" };
    if (entropy < 55) return { score: 50, label: "Fair", entropy, color: "bg-amber-500" };
    if (entropy < 80) return { score: 75, label: "Strong", entropy, color: "bg-sky-500" };
    return { score: 100, label: "Very Strong", entropy, color: "bg-emerald-500" };
  })();

  function generateStrongPw() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-";
    const arr = new Uint32Array(18);
    crypto.getRandomValues(arr);
    setPw(Array.from(arr, (n) => chars[n % chars.length]).join(""));
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Word Counter */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Word Counter &amp; Script Timer</CardTitle>
          <CardDescription>Live words, characters, sentences, reading &amp; video speaking time.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <textarea
            rows={5}
            value={wcText}
            onChange={(e) => setWcText(e.target.value)}
            placeholder="Paste your script, blog post, or caption here..."
            className="studio-input w-full rounded-xl border p-3 text-xs"
          />
          <div className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-5">
            <MiniStat label="Words" value={String(words)} />
            <MiniStat label="Chars" value={String(chars)} />
            <MiniStat label="No Spaces" value={String(charsNoSpace)} />
            <MiniStat label="Sentences" value={String(sentences)} />
            <MiniStat label="Speak (min)" value={speakMin} />
          </div>
          <p className="studio-subtle text-[11px]">Estimated reading time: ~{readMin} min</p>
        </CardContent>
      </Card>

      {/* Password Strength Checker */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            Password-Strength Checker
          </CardTitle>
          <CardDescription>Checked locally in your browser — never sent anywhere.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Type or generate a password..." />
            <Button type="button" variant="outline" onClick={generateStrongPw} title="Generate strong password">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div className={`h-full transition-all ${pwScore.color}`} style={{ width: `${pwScore.score}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>{pwScore.label}</span>
            <span className="studio-muted">{pwScore.entropy} bits entropy</span>
          </div>
          <ul className="grid grid-cols-2 gap-1.5 text-[11px]">
            <CheckItem ok={pw.length >= 12} text="12+ characters" />
            <CheckItem ok={/[A-Z]/.test(pw) && /[a-z]/.test(pw)} text="Upper & lowercase" />
            <CheckItem ok={/[0-9]/.test(pw)} text="Includes numbers" />
            <CheckItem ok={/[^a-zA-Z0-9]/.test(pw)} text="Special symbol" />
          </ul>
        </CardContent>
      </Card>

      {/* Unit Converter */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Unit Converter</CardTitle>
          <CardDescription>Length, Weight, Data Storage &amp; Speed conversions.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(UNIT_GROUPS).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setUGroup(g);
                  const ks = Object.keys(UNIT_GROUPS[g]);
                  setUFrom(ks[0]);
                  setUTo(ks[1] || ks[0]);
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  uGroup === g ? "border-emerald-500 bg-emerald-600 text-white" : "studio-subcard"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input type="number" value={uVal} onChange={(e) => setUVal(e.target.value)} />
            <select value={uFrom} onChange={(e) => setUFrom(e.target.value)} className="studio-input h-10 rounded-lg border px-2 text-xs">
              {uKeys.map((k) => <option key={k}>{k}</option>)}
            </select>
            <select value={uTo} onChange={(e) => setUTo(e.target.value)} className="studio-input h-10 rounded-lg border px-2 text-xs">
              {uKeys.map((k) => <option key={k}>{k}</option>)}
            </select>
          </div>
          <div className="studio-subcard rounded-xl border p-3 text-center">
            <p className="studio-subtle text-[11px]">Result</p>
            <p className="studio-text text-xl font-extrabold">
              {convertedVal} <span className="text-sm font-medium text-emerald-500">{uTo}</span>
            </p>
          </div>
        </CardContent>
      </Card>

      {/* File Size Calculator */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">File Size &amp; Stream Data Calculator</CardTitle>
          <CardDescription>Estimate video file size, hourly streaming bandwidth &amp; upload time.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label className="text-[11px]">Bitrate (Mbps)</Label>
              <Input type="number" step="0.5" value={bitrateMbps} onChange={(e) => setBitrateMbps(e.target.value)} className="h-9 text-xs" />
            </div>
            <div>
              <Label className="text-[11px]">Duration (min)</Label>
              <Input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} className="h-9 text-xs" />
            </div>
            <div>
              <Label className="text-[11px]">Upload (Mbps)</Label>
              <Input type="number" value={uploadMbps} onChange={(e) => setUploadMbps(e.target.value)} className="h-9 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="studio-subcard rounded-xl border p-3">
              <p className="studio-subtle text-[11px]">Estimated File Size</p>
              <p className="studio-text text-lg font-extrabold">{fmtBytes(totalBytesEst)}</p>
            </div>
            <div className="studio-subcard rounded-xl border p-3">
              <p className="studio-subtle text-[11px]">Upload Time</p>
              <p className="studio-text text-lg font-extrabold">
                {uploadSecEst < 60
                  ? `${Math.round(uploadSecEst)}s`
                  : `${(uploadSecEst / 60).toFixed(1)} min`}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="studio-subcard rounded-lg border p-2">
      <p className="studio-text text-sm font-bold">{value}</p>
      <p className="studio-subtle text-[10px]">{label}</p>
    </div>
  );
}

function CheckItem({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className={`flex items-center gap-1.5 ${ok ? "text-emerald-500" : "studio-subtle"}`}>
      <Check className="h-3.5 w-3.5" />
      {text}
    </li>
  );
}
