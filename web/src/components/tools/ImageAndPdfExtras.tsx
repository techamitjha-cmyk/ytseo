"use client";

import { useState } from "react";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { Download, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function dl(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function ImageExtras({ subType = "transform", title }: { subType?: string; title: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [rotate, setRotate] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [border, setBorder] = useState(0);
  const [radius, setRadius] = useState(0);
  const [wm, setWm] = useState("");
  const [topText, setTopText] = useState("WHEN THE STREAM");
  const [botText, setBotText] = useState("GOES 24/7 LIVE");
  const [b64, setB64] = useState("");
  const [colors, setColors] = useState<string[]>([]);
  const [meta, setMeta] = useState("");
  const [outUrl, setOutUrl] = useState<string | null>(null);

  async function onPick(f: File | null) {
    if (!f) return;
    setFile(f);
    setOutUrl(null);
    const objUrl = URL.createObjectURL(f);
    setUrl(objUrl);

    if (subType === "base64") {
      const reader = new FileReader();
      reader.onload = () => setB64(String(reader.result || ""));
      reader.readAsDataURL(f);
    }
    const img = new Image();
    img.onload = () => {
      setMeta(`Name: ${f.name}\nType: ${f.type}\nSize: ${(f.size / 1024).toFixed(1)} KB\nDimensions: ${img.naturalWidth} × ${img.naturalHeight} px\nModified: ${new Date(f.lastModified).toLocaleString()}`);
      if (subType === "palette") {
        const c = document.createElement("canvas");
        c.width = 40; c.height = 40;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 40, 40);
        const d = ctx.getImageData(0, 0, 40, 40).data;
        const buckets = new Map<string, number>();
        for (let i = 0; i < d.length; i += 4) {
          const hex = `#${[d[i], d[i + 1], d[i + 2]].map((v) => (Math.round(v / 32) * 32).toString(16).padStart(2, "0")).join("")}`;
          buckets.set(hex, (buckets.get(hex) || 0) + 1);
        }
        setColors(Array.from(buckets.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8).map((e) => e[0]));
      }
    };
    img.src = objUrl;
  }

  async function renderOutput(sizeOverride?: number) {
    if (!url) return;
    const img = new Image();
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(); img.src = url; });
    const w = sizeOverride || img.naturalWidth;
    const h = sizeOverride || img.naturalHeight;
    const c = document.createElement("canvas");
    const rad = (rotate * Math.PI) / 180;
    const swap = rotate % 180 !== 0;
    c.width = (swap ? h : w) + border * 2;
    c.height = (swap ? w : h) + border * 2;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    if (border > 0) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.save();
    if (radius > 0) {
      ctx.beginPath();
      ctx.roundRect(border, border, c.width - border * 2, c.height - border * 2, radius);
      ctx.clip();
    }
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(rad);
    ctx.scale(flipH ? -1 : 1, 1);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();

    if (subType === "meme") {
      const fs = Math.max(24, Math.round(c.width / 12));
      ctx.font = `900 ${fs}px Impact, Arial Black, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = Math.max(3, fs / 12);
      if (topText) { ctx.strokeText(topText.toUpperCase(), c.width / 2, fs + 16); ctx.fillText(topText.toUpperCase(), c.width / 2, fs + 16); }
      if (botText) { ctx.strokeText(botText.toUpperCase(), c.width / 2, c.height - 20); ctx.fillText(botText.toUpperCase(), c.width / 2, c.height - 20); }
    } else if (wm.trim()) {
      const fs = Math.max(18, Math.round(c.width / 24));
      ctx.font = `700 ${fs}px sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.textAlign = "right";
      ctx.fillText(wm, c.width - 20, c.height - 20);
    }

    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (blob) setOutUrl(URL.createObjectURL(blob));
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Runs privately inside your browser.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-amber-500/50">
          <Upload className="h-4 w-4 text-amber-500" />
          {file ? file.name : "Upload Image (PNG, JPG, WebP)"}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => void onPick(e.target.files?.[0] || null)} />
        </label>

        {subType === "meta" && meta && <pre className="studio-subcard rounded-xl border p-3 font-mono text-xs">{meta}</pre>}

        {subType === "base64" && (
          <div className="space-y-2">
            <textarea rows={5} value={b64} onChange={(e) => setB64(e.target.value)} placeholder="Data URL / Base64..." className="studio-input w-full rounded-xl border p-3 font-mono text-[11px]" />
            {b64.startsWith("data:image") && <img src={b64} alt="Preview" className="max-h-48 rounded-xl border" />}
          </div>
        )}

        {subType === "palette" && colors.length > 0 && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {colors.map((c) => (
              <div key={c} className="space-y-1 text-center">
                <div className="h-12 rounded-lg border" style={{ background: c }} />
                <span className="font-mono text-[10px]">{c}</span>
              </div>
            ))}
          </div>
        )}

        {subType === "favicon" && url && (
          <div className="flex flex-wrap gap-2">
            {[16, 32, 64, 180, 512].map((s) => (
              <Button key={s} size="sm" variant="outline" onClick={() => void renderOutput(s)}>{s}×{s} PNG</Button>
            ))}
          </div>
        )}

        {(subType === "transform" || subType === "meme") && url && (
          <div className="space-y-3">
            {subType === "meme" ? (
              <div className="grid grid-cols-2 gap-2">
                <Input value={topText} onChange={(e) => setTopText(e.target.value)} placeholder="Top meme text" />
                <Input value={botText} onChange={(e) => setBotText(e.target.value)} placeholder="Bottom meme text" />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div><Label className="text-[11px]">Rotate</Label><select value={rotate} onChange={(e) => setRotate(Number(e.target.value))} className="studio-input h-9 w-full rounded-lg border px-2"><option value={0}>0°</option><option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option></select></div>
                <div><Label className="text-[11px]">Border (px)</Label><Input type="number" value={border} onChange={(e) => setBorder(Number(e.target.value))} className="h-9" /></div>
                <div><Label className="text-[11px]">Radius (px)</Label><Input type="number" value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="h-9" /></div>
                <div><Label className="text-[11px]">Watermark</Label><Input value={wm} onChange={(e) => setWm(e.target.value)} placeholder="Text" className="h-9" /></div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {subType !== "meme" && <Button size="sm" variant="outline" onClick={() => setFlipH((v) => !v)}>Flip Horizontal: {flipH ? "ON" : "OFF"}</Button>}
              <Button size="sm" onClick={() => void renderOutput()} className="bg-amber-600 text-white">Apply &amp; Preview</Button>
            </div>
          </div>
        )}

        {outUrl && (
          <div className="space-y-2">
            <img src={outUrl} alt="Output" className="max-h-64 rounded-xl border" />
            <a href={outUrl} download="edited-image.png" className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"><Download className="h-3.5 w-3.5" />Download PNG</a>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PdfExtras({ subType = "pdf_rotate", title }: { subType?: string; title: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [watermark, setWatermark] = useState("CONFIDENTIAL");
  const [angle, setAngle] = useState(90);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function run() {
    if (!files.length) return;
    setBusy(true); setMsg("");
    try {
      if (subType === "image_to_pdf") {
        const pdf = await PDFDocument.create();
        for (const f of files) {
          const buf = await f.arrayBuffer();
          const img = f.type.includes("png") ? await pdf.embedPng(buf) : await pdf.embedJpg(buf);
          const page = pdf.addPage([img.width, img.height]);
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        }
        const bytes = await pdf.save();
        dl(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), "images.pdf");
        setMsg(`Created PDF from ${files.length} image(s).`);
      } else {
        const pdf = await PDFDocument.load(await files[0].arrayBuffer());
        const font = await pdf.embedFont(StandardFonts.HelveticaBold);
        const pages = pdf.getPages();
        pages.forEach((p, idx) => {
          const { width, height } = p.getSize();
          if (subType === "pdf_rotate") p.setRotation(degrees((p.getRotation().angle + angle) % 360));
          else if (subType === "pdf_watermark") {
            p.drawText(watermark || "WATERMARK", { x: width * 0.2, y: height * 0.5, size: 42, font, color: rgb(0.75, 0.1, 0.1), opacity: 0.25, rotate: degrees(35) });
          } else if (subType === "pdf_numbers") {
            p.drawText(`${idx + 1} / ${pages.length}`, { x: width / 2 - 18, y: 20, size: 11, font, color: rgb(0.2, 0.2, 0.2) });
          }
        });
        const bytes = await pdf.save();
        dl(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), `${subType}.pdf`);
        setMsg(`Updated ${pages.length} page(s) successfully!`);
      }
    } catch (e) { setMsg(e instanceof Error ? e.message : "Failed."); }
    finally { setBusy(false); }
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Runs privately in your browser using pdf-lib.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-rose-500/50">
          <Upload className="h-4 w-4 text-rose-500" />
          {files.length ? `${files.length} file(s) selected` : subType === "image_to_pdf" ? "Select JPG/PNG images" : "Select PDF file"}
          <input type="file" accept={subType === "image_to_pdf" ? "image/png,image/jpeg" : "application/pdf"} multiple={subType === "image_to_pdf"} className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
        </label>
        {subType === "pdf_rotate" && <select value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="studio-input h-9 rounded-lg border px-3 text-xs"><option value={90}>Rotate 90° CW</option><option value={180}>Rotate 180°</option><option value={270}>Rotate 270°</option></select>}
        {subType === "pdf_watermark" && <Input value={watermark} onChange={(e) => setWatermark(e.target.value)} placeholder="Watermark text" />}
        <Button onClick={() => void run()} disabled={busy || !files.length} className="bg-rose-600 text-white hover:bg-rose-500">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Process &amp; Download PDF
        </Button>
        {msg && <p className="pill-ok rounded-lg border p-2.5 text-xs">{msg}</p>}
      </CardContent>
    </Card>
  );
}
