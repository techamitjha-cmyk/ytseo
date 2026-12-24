import { NextRequest, NextResponse } from "next/server";
import { Document, Packer, Paragraph, TextRun } from "docx";
import mammoth from "mammoth";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { canUserAccessPage, getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 15 * 1024 * 1024;

function sanitizePdfLine(text: string): string {
  // Standard PDF WinAnsi font supports basic ASCII/Latin-1 cleanly
  return text.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapText(text: string, maxChars = 88): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const clean = sanitizePdfLine(para).trim();
    if (!clean) {
      out.push("");
      continue;
    }
    const words = clean.split(/\s+/);
    let line = "";
    for (const w of words) {
      if (!line) line = w;
      else if ((line + " " + w).length <= maxChars) line += " " + w;
      else {
        out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function extractReadableTextFromPdfBuffer(buf: Buffer): string {
  // Lightweight pure-JS text-stream extraction for uncompressed/Flate PDF literals
  const raw = buf.toString("latin1");
  const chunks: string[] = [];
  const tjMatches = raw.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g);
  for (const m of tjMatches) {
    const decoded = m[1]
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\");
    if (decoded.trim()) chunks.push(decoded);
  }
  const tjArrMatches = raw.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
  for (const m of tjArrMatches) {
    const inner = m[1];
    const parts: string[] = [];
    for (const s of inner.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
      parts.push(
        s[1]
          .replace(/\\\(/g, "(")
          .replace(/\\\)/g, ")")
          .replace(/\\\\/g, "\\")
      );
    }
    if (parts.length > 0) chunks.push(parts.join(""));
  }

  return chunks
    .join(" ")
    .replace(/\s{2,}/g, "\n")
    .trim();
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUserAccessPage(user, "overview") && !canUserAccessPage(user, "analytics")) {
    return NextResponse.json({ error: "Document tools access not assigned" }, { status: 403 });
  }

  try {
    const form = await req.formData();
    const mode = String(form.get("mode") || "");
    const file = form.get("file");
    if (!file || typeof file === "string" || file.size === 0) {
      return NextResponse.json({ error: "Upload a document first." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File must be 15 MB or smaller." }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());

    if (mode === "word_to_pdf") {
      const result = await mammoth.extractRawText({ buffer: buf });
      const rawText = (result.value || "").trim();
      if (!rawText) {
        return NextResponse.json(
          { error: "No readable text found in this .docx file." },
          { status: 400 }
        );
      }
      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const pageW = 595.28;
      const pageH = 841.89;
      const margin = 48;
      const fontSize = 11;
      const lineHeight = 16;
      const lines = wrapText(rawText, 88);

      let page = pdfDoc.addPage([pageW, pageH]);
      let y = pageH - margin;
      for (const line of lines) {
        if (y < margin + lineHeight) {
          page = pdfDoc.addPage([pageW, pageH]);
          y = pageH - margin;
        }
        if (line) {
          page.drawText(line, {
            x: margin,
            y,
            size: fontSize,
            font,
            color: rgb(0.08, 0.08, 0.1),
          });
        }
        y -= lineHeight;
      }

      const outBytes = await pdfDoc.save();
      return new NextResponse(Buffer.from(outBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="converted.pdf"',
        },
      });
    }

    if (mode === "pdf_to_word") {
      const srcDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const pageCount = srcDoc.getPageCount();
      const extracted = extractReadableTextFromPdfBuffer(buf);

      const paragraphs = extracted
        ? extracted.split(/\n+/).map(
            (line) =>
              new Paragraph({
                children: [new TextRun({ text: line.trim(), size: 22 })],
                spacing: { after: 120 },
              })
          )
        : [
            new Paragraph({
              children: [
                new TextRun({
                  text: `This PDF has ${pageCount} page(s), but uses compressed/vector or scanned-image text streams that require OCR or LibreOffice for full extraction.`,
                  italics: true,
                  size: 22,
                }),
              ],
            }),
          ];

      const doc = new Document({
        sections: [{ properties: {}, children: paragraphs }],
      });
      const docxBuf = await Packer.toBuffer(doc);
      return new NextResponse(new Uint8Array(docxBuf), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": 'attachment; filename="converted.docx"',
        },
      });
    }

    return NextResponse.json({ error: "Unsupported conversion mode." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Document conversion failed." },
      { status: 400 }
    );
  }
}
