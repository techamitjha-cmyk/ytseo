"use client";

import { useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  AlertCircle,
  Download,
  FileText,
  Layers,
  Loader2,
  Scissors,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function parsePageRange(input: string, maxPages: number): number[] {
  const result = new Set<number>();
  const parts = input.split(",").map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const a = Math.max(1, Math.min(maxPages, Number(range[1])));
      const b = Math.max(1, Math.min(maxPages, Number(range[2])));
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) result.add(i - 1);
    } else if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n >= 1 && n <= maxPages) result.add(n - 1);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function PdfToolsPanel() {
  // Merge PDF
  const [mergeFiles, setMergeFiles] = useState<File[]>([]);
  const [mergeBusy, setMergeBusy] = useState(false);
  const [mergeMsg, setMergeMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Split PDF
  const [splitFile, setSplitFile] = useState<File | null>(null);
  const [splitPages, setSplitPages] = useState<number>(0);
  const [splitRange, setSplitRange] = useState("1-2");
  const [splitBusy, setSplitBusy] = useState(false);
  const [splitMsg, setSplitMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Word -> PDF & PDF -> Word
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docBusy, setDocBusy] = useState(false);
  const [docMsg, setDocMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [pdfToWordFile, setPdfToWordFile] = useState<File | null>(null);
  const [pdfToWordBusy, setPdfToWordBusy] = useState(false);
  const [pdfToWordMsg, setPdfToWordMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleMerge() {
    if (mergeFiles.length < 2) return;
    setMergeBusy(true);
    setMergeMsg(null);
    try {
      const merged = await PDFDocument.create();
      for (const f of mergeFiles) {
        const bytes = await f.arrayBuffer();
        const doc = await PDFDocument.load(bytes);
        const pages = await merged.copyPages(doc, doc.getPageIndices());
        for (const p of pages) merged.addPage(p);
      }
      const out = await merged.save();
      triggerDownload(new Blob([new Uint8Array(out)], { type: "application/pdf" }), "merged.pdf");
      setMergeMsg({
        ok: true,
        text: `Merged ${mergeFiles.length} PDFs (${merged.getPageCount()} pages total).`,
      });
    } catch (err) {
      setMergeMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to merge PDFs.",
      });
    } finally {
      setMergeBusy(false);
    }
  }

  async function handleLoadSplitFile(f: File | null) {
    setSplitFile(f);
    setSplitMsg(null);
    if (!f) {
      setSplitPages(0);
      return;
    }
    try {
      const doc = await PDFDocument.load(await f.arrayBuffer());
      const count = doc.getPageCount();
      setSplitPages(count);
      setSplitRange(count >= 2 ? `1-${Math.min(2, count)}` : "1");
    } catch {
      setSplitMsg({ ok: false, text: "Could not read PDF file." });
    }
  }

  async function handleSplit() {
    if (!splitFile || splitPages <= 0) return;
    setSplitBusy(true);
    setSplitMsg(null);
    try {
      const indices = parsePageRange(splitRange, splitPages);
      if (indices.length === 0) {
        throw new Error(`Enter valid page numbers between 1 and ${splitPages} (e.g., 1-3, 5).`);
      }
      const src = await PDFDocument.load(await splitFile.arrayBuffer());
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(src, indices);
      for (const p of copied) outDoc.addPage(p);
      const bytes = await outDoc.save();
      triggerDownload(
        new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
        `split-${splitRange.replace(/[^0-9,-]/g, "")}.pdf`
      );
      setSplitMsg({ ok: true, text: `Extracted ${indices.length} page(s) successfully.` });
    } catch (err) {
      setSplitMsg({ ok: false, text: err instanceof Error ? err.message : "Split failed." });
    } finally {
      setSplitBusy(false);
    }
  }

  async function handleWordToPdf() {
    if (!docFile) return;
    setDocBusy(true);
    setDocMsg(null);
    try {
      const form = new FormData();
      form.append("mode", "word_to_pdf");
      form.append("file", docFile);
      const res = await fetch("/api/pdf-tools", { method: "POST", body: form });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error || "Conversion failed.");
      }
      const blob = await res.blob();
      triggerDownload(blob, `${docFile.name.replace(/\.docx?$/i, "")}.pdf`);
      setDocMsg({ ok: true, text: "Word document converted to PDF!" });
    } catch (err) {
      setDocMsg({ ok: false, text: err instanceof Error ? err.message : "Failed to convert." });
    } finally {
      setDocBusy(false);
    }
  }

  async function handlePdfToWord() {
    if (!pdfToWordFile) return;
    setPdfToWordBusy(true);
    setPdfToWordMsg(null);
    try {
      const form = new FormData();
      form.append("mode", "pdf_to_word");
      form.append("file", pdfToWordFile);
      const res = await fetch("/api/pdf-tools", { method: "POST", body: form });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error || "Conversion failed.");
      }
      const blob = await res.blob();
      triggerDownload(blob, `${pdfToWordFile.name.replace(/\.pdf$/i, "")}.docx`);
      setPdfToWordMsg({ ok: true, text: "PDF text converted to editable Word (.docx)!" });
    } catch (err) {
      setPdfToWordMsg({ ok: false, text: err instanceof Error ? err.message : "Failed to convert." });
    } finally {
      setPdfToWordBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Merge PDF */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-emerald-500" />
              Merge PDFs (Private In-Browser)
            </CardTitle>
            <CardDescription>Combine 2 or more PDF files in order without uploading them to a server.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-emerald-500/50">
              <Upload className="h-4 w-4 text-emerald-500" />
              {mergeFiles.length > 0 ? `${mergeFiles.length} PDF(s) selected` : "Select 2+ PDF Files"}
              <input
                type="file"
                accept="application/pdf"
                multiple
                className="hidden"
                onChange={(e) => setMergeFiles(Array.from(e.target.files || []))}
              />
            </label>
            {mergeFiles.length > 0 && (
              <ul className="studio-muted space-y-1 text-xs">
                {mergeFiles.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    {i + 1}. {f.name}
                  </li>
                ))}
              </ul>
            )}
            {mergeMsg && (
              <div className={`rounded-lg border p-2.5 text-xs ${mergeMsg.ok ? "pill-ok" : "pill-err"}`}>
                {mergeMsg.text}
              </div>
            )}
            <Button onClick={() => void handleMerge()} disabled={mergeBusy || mergeFiles.length < 2} className="bg-emerald-600 text-white hover:bg-emerald-500">
              {mergeBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Merge &amp; Download PDF
            </Button>
          </CardContent>
        </Card>

        {/* Split PDF */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Scissors className="h-4 w-4 text-sky-500" />
              Split / Extract PDF Pages (Private In-Browser)
            </CardTitle>
            <CardDescription>Pick exact page numbers or ranges (e.g., 1-3, 5) to export a new PDF.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-sky-500/50">
              <Upload className="h-4 w-4 text-sky-500" />
              {splitFile ? `${splitFile.name} (${splitPages} pages)` : "Select PDF to Split"}
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => void handleLoadSplitFile(e.target.files?.[0] || null)}
              />
            </label>
            {splitPages > 0 && (
              <Input
                value={splitRange}
                onChange={(e) => setSplitRange(e.target.value)}
                placeholder={`e.g., 1-${Math.min(3, splitPages)}, ${splitPages}`}
                className="text-xs"
              />
            )}
            {splitMsg && (
              <div className={`rounded-lg border p-2.5 text-xs ${splitMsg.ok ? "pill-ok" : "pill-err"}`}>
                {splitMsg.text}
              </div>
            )}
            <Button onClick={() => void handleSplit()} disabled={splitBusy || !splitFile || splitPages <= 0} className="bg-sky-600 text-white hover:bg-sky-500">
              {splitBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}
              Extract Pages &amp; Download
            </Button>
          </CardContent>
        </Card>

        {/* Word -> PDF */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-violet-500" />
              Word (.docx) to PDF
            </CardTitle>
            <CardDescription>
              Converts clean text &amp; paragraphs from .docx files into a downloadable PDF (complex tables/images simplified without LibreOffice).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-violet-500/50">
              <Upload className="h-4 w-4 text-violet-500" />
              {docFile ? docFile.name : "Select Word File (.docx)"}
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              />
            </label>
            {docMsg && (
              <div className={`rounded-lg border p-2.5 text-xs ${docMsg.ok ? "pill-ok" : "pill-err"}`}>
                {docMsg.text}
              </div>
            )}
            <Button onClick={() => void handleWordToPdf()} disabled={docBusy || !docFile} className="bg-violet-600 text-white hover:bg-violet-500">
              {docBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Convert Word to PDF
            </Button>
          </CardContent>
        </Card>

        {/* PDF -> Word */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-amber-500" />
              PDF to Word (.docx)
            </CardTitle>
            <CardDescription>
              Extracts readable text from text-based PDFs into an editable Word document (.docx). Scanned image PDFs require OCR.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="studio-subcard flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-xs font-medium hover:border-amber-500/50">
              <Upload className="h-4 w-4 text-amber-500" />
              {pdfToWordFile ? pdfToWordFile.name : "Select PDF File"}
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => setPdfToWordFile(e.target.files?.[0] || null)}
              />
            </label>
            {pdfToWordMsg && (
              <div className={`rounded-lg border p-2.5 text-xs ${pdfToWordMsg.ok ? "pill-ok" : "pill-err"}`}>
                {pdfToWordMsg.text}
              </div>
            )}
            <Button onClick={() => void handlePdfToWord()} disabled={pdfToWordBusy || !pdfToWordFile} className="bg-amber-600 text-white hover:bg-amber-500">
              {pdfToWordBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Convert PDF to Word
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="studio-subcard studio-muted flex items-start gap-2 rounded-xl border p-3 text-[11px]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <span>
          <strong>Format fidelity note:</strong> Merge &amp; Split PDF preserve exact pages and graphics natively.
          Word↔PDF conversion is pure JavaScript (zero LibreOffice server required), so it excels for clean text/documents,
          while heavily styled layouts or scanned/Devanagari PDFs may lose exact visual spacing.
        </span>
      </div>
    </div>
  );
}
