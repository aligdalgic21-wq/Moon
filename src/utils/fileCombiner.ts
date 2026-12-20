import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type {
  MoonDocData,
  MoonLatexData,
  MoonPdfData,
  MoonSheetWorkbookData,
  MoonSlideDeckData,
  WorkspaceFile,
} from "../types/workspace";
import {
  exportAnnotatedPdf,
  exportMoonDocToPdf,
  exportMoonLatexToPdf,
  exportMoonSlideToPdf,
} from "./pdfExport";
import { loadPdfBinary } from "../services/pdfBlobStore";
import { base64ToUint8 } from "./samplePdf";
import { cellKey, evaluateCell, formatCellValue, parseCellRef, type EvalResult } from "./sheetEngine";
import { SimpleZipArchive } from "./zipReader";

export type CombineItemKind =
  | "pdf"
  | "image"
  | "docx"
  | "xlsx"
  | "pptx"
  | "csv"
  | "html"
  | "text"
  | "moondoc"
  | "moonslide"
  | "moonsheet"
  | "moonlatex"
  | "moonpdf";

export interface CombineQueueItem {
  id: string;
  name: string;
  kind: CombineItemKind;
  sizeBytes: number;
  /** Local uploaded file bytes */
  bytes?: Uint8Array;
  mime?: string;
  /** Or a saved Moon Workspace file */
  workspaceFile?: WorkspaceFile;
  /** Or direct current PDF bytes (with optional annotations/pages) */
  currentPdf?: {
    bytes: Uint8Array;
    data?: Partial<MoonPdfData>;
  };
}

export type CombinePageSize = "auto" | "letter" | "a4";

export function detectCombineKind(name: string, mime = ""): CombineItemKind {
  const lower = name.toLowerCase();
  const m = mime.toLowerCase();
  if (lower.endsWith(".pdf") || m === "application/pdf") return "pdf";
  if (
    /\.(png|jpe?g|webp|gif|bmp|svg)$/.test(lower) ||
    m.startsWith("image/")
  ) {
    return "image";
  }
  if (lower.endsWith(".docx") || m.includes("wordprocessingml")) return "docx";
  if (lower.endsWith(".xlsx") || m.includes("spreadsheetml")) return "xlsx";
  if (lower.endsWith(".pptx") || m.includes("presentationml")) return "pptx";
  if (lower.endsWith(".csv") || m === "text/csv") return "csv";
  if (lower.endsWith(".html") || lower.endsWith(".htm") || m === "text/html") return "html";
  return "text";
}

export function combineKindLabel(kind: CombineItemKind): string {
  switch (kind) {
    case "pdf":
      return "PDF";
    case "image":
      return "Image";
    case "docx":
      return "Document (.docx)";
    case "xlsx":
      return "Spreadsheet (.xlsx)";
    case "pptx":
      return "Presentation (.pptx)";
    case "csv":
      return "CSV Table";
    case "html":
      return "HTML";
    case "text":
      return "Text / Markdown";
    case "moondoc":
      return "MoonDoc";
    case "moonslide":
      return "MoonSlide";
    case "moonsheet":
      return "MoonSheet";
    case "moonlatex":
      return "MoonLaTeX";
    case "moonpdf":
      return "MoonPDF";
  }
}

function sanitizePdfText(str: string): string {
  return str
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2022/g, "*")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pageDimsFor(size: CombinePageSize, landscape = false): [number, number] {
  const base: [number, number] = size === "a4" ? [595, 842] : [612, 792];
  return landscape ? [base[1], base[0]] : base;
}

/** Decode XML entities cleanly without requiring a browser DOM (works in Node tests too) */
function decodeXmlEntities(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos|#x[0-9a-fA-F]+|#\d+);/g, (match, ent: string) => {
    switch (ent) {
      case "amp":
        return "&";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "quot":
        return '"';
      case "apos":
        return "'";
      default: {
        const cp = ent.startsWith("#x")
          ? parseInt(ent.slice(2), 16)
          : parseInt(ent.slice(1), 10);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
          ? String.fromCodePoint(cp)
          : match;
      }
    }
  });
}

/** Render plain / structured paragraphs into crisp paginated PDF bytes */
async function renderParagraphsToPdf(
  title: string,
  blocks: Array<{ kind: "h1" | "h2" | "p" | "li"; text: string }>,
  pageSize: CombinePageSize
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const [pageW, pageH] = pageDimsFor(pageSize, false);
  const margin = 52;
  const maxW = pageW - margin * 2;
  const crimson = rgb(0.722, 0.114, 0.141);
  const ink = rgb(0.11, 0.1, 0.09);
  const muted = rgb(0.45, 0.42, 0.4);

  let page = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;
  let pageNum = 1;

  const drawHeader = (pg: typeof page, num: number) => {
    pg.drawRectangle({ x: 0, y: pageH - 5, width: pageW, height: 5, color: crimson });
    pg.drawText(sanitizePdfText(title).slice(0, 72), {
      x: margin,
      y: pageH - 24,
      size: 8.5,
      font: fontRegular,
      color: muted,
    });
    pg.drawText(`Page ${num}`, {
      x: pageW - margin - 34,
      y: 22,
      size: 8.5,
      font: fontRegular,
      color: muted,
    });
  };
  drawHeader(page, pageNum);

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageW, pageH]);
      pageNum++;
      drawHeader(page, pageNum);
      y = pageH - margin;
    }
  };

  const safeBlocks = blocks.length > 0 ? blocks : [{ kind: "p" as const, text: "(Empty document)" }];

  for (const blk of safeBlocks) {
    const clean = sanitizePdfText(blk.text);
    if (!clean) {
      y -= 8;
      continue;
    }
    const size = blk.kind === "h1" ? 18 : blk.kind === "h2" ? 13.5 : 10.5;
    const font = blk.kind === "h1" || blk.kind === "h2" ? fontBold : fontRegular;
    const color = blk.kind === "h2" ? crimson : ink;
    const indent = blk.kind === "li" ? 14 : 0;
    const lineH = size * 1.45;
    if (blk.kind === "h1" || blk.kind === "h2") y -= 6;

    const words = clean.split(/\s+/);
    let line = "";
    const wrapped: string[] = [];
    for (const w of words) {
      const candidate = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, size) > maxW - indent && line) {
        wrapped.push(line);
        line = w;
      } else {
        line = candidate;
      }
    }
    if (line) wrapped.push(line);

    for (const ln of wrapped) {
      ensureSpace(lineH);
      page.drawText(ln, { x: margin + indent, y: y - size, size, font, color });
      y -= lineH;
    }
    y -= blk.kind === "p" || blk.kind === "li" ? 4 : 7;
  }

  return pdfDoc.save();
}

/** Render a 2D table (from CSV, XLSX, or MoonSheet) cleanly into paginated landscape/portrait PDF pages */
async function renderTablesToPdf(
  title: string,
  tables: Array<{ sheetName: string; rows: string[][] }>,
  pageSize: CombinePageSize
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const crimson = rgb(0.722, 0.114, 0.141);
  const ink = rgb(0.11, 0.1, 0.09);
  const muted = rgb(0.45, 0.42, 0.4);
  const headerBg = rgb(0.95, 0.97, 0.96);
  const zebraBg = rgb(0.985, 0.98, 0.98);
  const borderCol = rgb(0.86, 0.84, 0.84);

  const nonEmptyTables = tables.filter((t) => t.rows.length > 0);
  if (nonEmptyTables.length === 0) {
    return renderParagraphsToPdf(title, [{ kind: "p", text: "(Empty table)" }], pageSize);
  }

  for (const tbl of nonEmptyTables) {
    let maxRowCols = 1;
    for (const r of tbl.rows) {
      if (r.length > maxRowCols) maxRowCols = r.length;
    }
    const colCount = Math.min(10, maxRowCols);
    const landscape = colCount >= 5;
    const [pageW, pageH] = pageDimsFor(pageSize, landscape);
    const margin = 40;
    const tableW = pageW - margin * 2;
    const colW = tableW / colCount;
    const rowH = 20;

    let page = pdfDoc.addPage([pageW, pageH]);
    let y = pageH - margin;

    const drawSheetHeader = () => {
      page.drawRectangle({ x: 0, y: pageH - 5, width: pageW, height: 5, color: crimson });
      page.drawText(sanitizePdfText(`${title} — ${tbl.sheetName}`).slice(0, 88), {
        x: margin,
        y: pageH - 26,
        size: 11,
        font: fontBold,
        color: ink,
      });
      y = pageH - 46;
    };
    drawSheetHeader();

    tbl.rows.forEach((row, rIdx) => {
      if (y - rowH < margin) {
        page = pdfDoc.addPage([pageW, pageH]);
        drawSheetHeader();
      }
      const isHeader = rIdx === 0;
      if (isHeader || rIdx % 2 === 1) {
        page.drawRectangle({
          x: margin,
          y: y - rowH,
          width: tableW,
          height: rowH,
          color: isHeader ? headerBg : zebraBg,
        });
      }

      for (let c = 0; c < colCount; c++) {
        const x = margin + c * colW;
        page.drawRectangle({
          x,
          y: y - rowH,
          width: colW,
          height: rowH,
          borderColor: borderCol,
          borderWidth: 0.5,
        });
        const rawVal = sanitizePdfText(row[c] || "");
        if (rawVal) {
          const font = isHeader ? fontBold : fontRegular;
          const size = isHeader ? 8.5 : 8;
          let fitted = rawVal;
          while (fitted.length > 1 && font.widthOfTextAtSize(fitted, size) > colW - 8) {
            fitted = fitted.slice(0, -1);
          }
          if (fitted !== rawVal && fitted.length > 2) {
            fitted = fitted.slice(0, -1) + ".";
          }
          page.drawText(fitted, {
            x: x + 4,
            y: y - 13.5,
            size,
            font,
            color: isHeader ? rgb(0.08, 0.25, 0.2) : ink,
          });
        }
      }
      y -= rowH;
    });

    page.drawText(`${tbl.rows.length} rows`, {
      x: margin,
      y: 18,
      size: 7.5,
      font: fontRegular,
      color: muted,
    });
  }

  return pdfDoc.save();
}

/** Parse RFC-4180 CSV into rows */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQuotes = false;
  const clean = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cur.trim());
      cur = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cur.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function guessImageMime(name: string, mime: string): string {
  if (mime && mime.trim()) return mime;
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (/\.jpe?g$/.test(lower)) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".bmp")) return "image/bmp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/png";
}

async function rasterizeImageBlobToPng(blob: Blob, preferImgElement: boolean): Promise<Uint8Array> {
  if (typeof document === "undefined") {
    throw new Error("Image conversion requires a browser canvas.");
  }
  const canvas = document.createElement("canvas");
  try {
    if (!preferImgElement && typeof createImageBitmap !== "undefined") {
      try {
        const bitmap = await createImageBitmap(blob);
        try {
          canvas.width = Math.max(1, bitmap.width);
          canvas.height = Math.max(1, bitmap.height);
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas unavailable for image conversion.");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(bitmap, 0, 0);
        } finally {
          bitmap.close();
        }
        const outBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png")
        );
        if (!outBlob) throw new Error("Unable to encode image to PNG.");
        return new Uint8Array(await outBlob.arrayBuffer());
      } catch {
        // Fall through to HTMLImageElement loader (handles SVG and formats createImageBitmap rejects)
      }
    }

    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not decode image."));
        el.src = url;
      });
      const w = img.naturalWidth || img.width || 800;
      const h = img.naturalHeight || img.height || 600;
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable for image conversion.");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const outBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (!outBlob) throw new Error("Unable to encode image to PNG.");
      return new Uint8Array(await outBlob.arrayBuffer());
    } finally {
      URL.revokeObjectURL(url);
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Convert an image of any browser-supported format (PNG, JPEG, WebP, GIF, BMP, SVG) into a PDF page */
async function imageBytesToPdf(
  bytes: Uint8Array,
  mime: string,
  name: string,
  pageSize: CombinePageSize
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const lower = name.toLowerCase();
  const effectiveMime = guessImageMime(name, mime);
  const m = effectiveMime.toLowerCase();

  let pngOrJpgBytes = bytes;
  let isPng = m.includes("png") || lower.endsWith(".png");
  let isJpg = m.includes("jpeg") || m.includes("jpg") || /\.jpe?g$/.test(lower);
  const isSvg = m.includes("svg") || lower.endsWith(".svg");

  // Convert WebP / GIF / BMP / SVG cleanly to PNG via offscreen canvas in the browser
  if (!isPng && !isJpg) {
    if (typeof document === "undefined") {
      throw new Error(`Image format ${name} requires a browser canvas to convert.`);
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: effectiveMime });
    pngOrJpgBytes = await rasterizeImageBlobToPng(blob, isSvg);
    isPng = true;
  }

  let embedded;
  try {
    embedded = isPng
      ? await pdfDoc.embedPng(pngOrJpgBytes)
      : await pdfDoc.embedJpg(pngOrJpgBytes);
  } catch (err) {
    if (typeof document === "undefined") throw err;
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const fallbackBlob = new Blob([copy], { type: effectiveMime });
    pngOrJpgBytes = await rasterizeImageBlobToPng(fallbackBlob, isSvg);
    embedded = await pdfDoc.embedPng(pngOrJpgBytes);
  }

  const imgW = embedded.width;
  const imgH = embedded.height;

  if (pageSize === "auto") {
    // Preserve aspect ratio at comfortable ~72pt scale capped to readable bounds
    const maxDim = 842;
    const scale = Math.min(1, maxDim / Math.max(imgW, imgH, 1));
    const drawW = Math.max(1, Math.round(imgW * scale));
    const drawH = Math.max(1, Math.round(imgH * scale));
    const pw = Math.max(200, drawW);
    const ph = Math.max(200, drawH);
    const page = pdfDoc.addPage([pw, ph]);
    page.drawImage(embedded, {
      x: (pw - drawW) / 2,
      y: (ph - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  } else {
    const landscape = imgW > imgH * 1.15;
    const [pw, ph] = pageDimsFor(pageSize, landscape);
    const margin = 32;
    const fitted = embedded.scaleToFit(pw - margin * 2, ph - margin * 2);
    const page = pdfDoc.addPage([pw, ph]);
    page.drawImage(embedded, {
      x: (pw - fitted.width) / 2,
      y: (ph - fitted.height) / 2,
      width: fitted.width,
      height: fitted.height,
    });
  }

  return pdfDoc.save();
}

/** Parse .docx OOXML archive into structured PDF pages */
async function docxBytesToPdf(
  bytes: Uint8Array,
  name: string,
  pageSize: CombinePageSize
): Promise<Uint8Array> {
  const zip = new SimpleZipArchive(bytes);
  const xml = await zip.readText("word/document.xml");
  if (!xml) {
    throw new Error(`Could not find document body inside ${name}`);
  }

  const blocks: Array<{ kind: "h1" | "h2" | "p" | "li"; text: string }> = [];
  const paraRegex = /<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g;
  let pm: RegExpExecArray | null;

  while ((pm = paraRegex.exec(xml)) !== null) {
    const para = pm[1];
    if (para === undefined) continue;
    const textParts: string[] = [];
    const runRegex = /<w:t\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:t>)/g;
    let m: RegExpExecArray | null;
    while ((m = runRegex.exec(para)) !== null) {
      if (m[1] !== undefined) textParts.push(decodeXmlEntities(m[1]));
    }
    const text = textParts.join("").trim();
    if (!text) continue;

    const styleMatch = /<w:pStyle\s+w:val="([^"]+)"/.exec(para);
    const style = (styleMatch?.[1] || "").toLowerCase();
    const isList = /<w:numPr\b/.test(para);

    if (style.includes("title") || style === "heading1" || style === "1") {
      blocks.push({ kind: "h1", text });
    } else if (style.includes("heading") || style === "subtitle") {
      blocks.push({ kind: "h2", text });
    } else if (isList) {
      blocks.push({ kind: "li", text: `* ${text}` });
    } else {
      blocks.push({ kind: "p", text });
    }
  }

  return renderParagraphsToPdf(name.replace(/\.docx$/i, ""), blocks, pageSize);
}

/** Parse .xlsx OOXML archive into paginated spreadsheet table PDF */
async function xlsxBytesToPdf(
  bytes: Uint8Array,
  name: string,
  pageSize: CombinePageSize
): Promise<Uint8Array> {
  const zip = new SimpleZipArchive(bytes);
  const sharedStrings: string[] = [];
  const ssXml = await zip.readText("xl/sharedStrings.xml");
  if (ssXml) {
    const siRegex = /<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g;
    let sm: RegExpExecArray | null;
    while ((sm = siRegex.exec(ssXml)) !== null) {
      const si = sm[1];
      if (si === undefined) {
        sharedStrings.push("");
        continue;
      }
      const parts: string[] = [];
      const tRegex = /<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g;
      let m: RegExpExecArray | null;
      while ((m = tRegex.exec(si)) !== null) {
        if (m[1] !== undefined) parts.push(decodeXmlEntities(m[1]));
      }
      sharedStrings.push(parts.join(""));
    }
  }

  // Discover worksheet XML entries sorted numerically
  const sheetPaths = zip
    .listFiles()
    .filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(f))
    .sort((a, b) => {
      const na = parseInt(/sheet(\d+)/i.exec(a)?.[1] || "0", 10);
      const nb = parseInt(/sheet(\d+)/i.exec(b)?.[1] || "0", 10);
      return na - nb;
    });

  const tables: Array<{ sheetName: string; rows: string[][] }> = [];

  for (let sIdx = 0; sIdx < sheetPaths.length; sIdx++) {
    const sheetXml = await zip.readText(sheetPaths[sIdx]);
    if (!sheetXml) continue;

    const rowMap = new Map<number, Map<number, string>>();
    let maxRow = -1;
    let maxCol = -1;

    // Self-closing empty cells (`<c r="A1" s="1"/>`) must not swallow the following cell
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm: RegExpExecArray | null;
    while ((cm = cellRegex.exec(sheetXml)) !== null) {
      const attrs = cm[1];
      const inner = cm[2] ?? "";
      const refMatch = /\br="([A-Z]+\d+)"/i.exec(attrs);
      if (!refMatch) continue;
      const parsed = parseCellRef(refMatch[1]);
      if (!parsed) continue;

      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const cellType = typeMatch?.[1] || "";
      let val = "";

      if (cellType === "s") {
        const vMatch = /<v\b[^>]*?(?:\/>|>([\s\S]*?)<\/v>)/.exec(inner);
        const idx = parseInt(vMatch?.[1] || "-1", 10);
        val = idx >= 0 ? sharedStrings[idx] || "" : "";
      } else if (cellType === "inlineStr") {
        const parts: string[] = [];
        const tRegex = /<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g;
        let tm: RegExpExecArray | null;
        while ((tm = tRegex.exec(inner)) !== null) {
          if (tm[1] !== undefined) parts.push(decodeXmlEntities(tm[1]));
        }
        val = parts.join("");
      } else {
        const vMatch = /<v\b[^>]*?(?:\/>|>([\s\S]*?)<\/v>)/.exec(inner);
        val = vMatch?.[1] !== undefined ? decodeXmlEntities(vMatch[1]) : "";
      }

      if (val.trim()) {
        if (!rowMap.has(parsed.row)) rowMap.set(parsed.row, new Map());
        rowMap.get(parsed.row)!.set(parsed.col, val);
        if (parsed.row > maxRow) maxRow = parsed.row;
        if (parsed.col > maxCol) maxCol = parsed.col;
      }
    }

    if (maxRow >= 0 && maxCol >= 0) {
      const rows: string[][] = [];
      const rowLimit = Math.min(maxRow, 200);
      const colLimit = Math.min(maxCol, 9);
      for (let r = 0; r <= rowLimit; r++) {
        const cols = rowMap.get(r);
        if (!cols) continue;
        const arr: string[] = [];
        for (let c = 0; c <= colLimit; c++) {
          arr.push(cols.get(c) || "");
        }
        rows.push(arr);
      }
      tables.push({ sheetName: `Sheet ${sIdx + 1}`, rows });
    }
  }

  return renderTablesToPdf(name.replace(/\.xlsx$/i, ""), tables, pageSize);
}

/** Parse .pptx OOXML archive into crisp 16:9 widescreen PDF slides */
async function pptxBytesToPdf(bytes: Uint8Array, name: string): Promise<Uint8Array> {
  const zip = new SimpleZipArchive(bytes);
  const slidePaths = zip
    .listFiles()
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))
    .sort((a, b) => {
      const na = parseInt(/slide(\d+)/i.exec(a)?.[1] || "0", 10);
      const nb = parseInt(/slide(\d+)/i.exec(b)?.[1] || "0", 10);
      return na - nb;
    });

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(name.replace(/\.pptx$/i, ""));
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const slideW = 960;
  const slideH = 540;
  const crimson = rgb(0.722, 0.114, 0.141);
  const ink = rgb(0.11, 0.1, 0.09);
  const muted = rgb(0.45, 0.42, 0.4);

  for (let i = 0; i < slidePaths.length; i++) {
    const xml = await zip.readText(slidePaths[i]);
    if (!xml) continue;
    const paras: string[] = [];
    const pRegex = /<a:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/a:p>)/g;
    let pm: RegExpExecArray | null;
    while ((pm = pRegex.exec(xml)) !== null) {
      if (pm[1] === undefined) continue;
      const parts: string[] = [];
      const tRegex = /<a:t\b[^>]*?(?:\/>|>([\s\S]*?)<\/a:t>)/g;
      let tm: RegExpExecArray | null;
      while ((tm = tRegex.exec(pm[1])) !== null) {
        if (tm[1] !== undefined) parts.push(decodeXmlEntities(tm[1]));
      }
      const line = sanitizePdfText(parts.join(""));
      if (line) paras.push(line);
    }

    const page = pdfDoc.addPage([slideW, slideH]);
    page.drawRectangle({ x: 0, y: 0, width: slideW, height: slideH, color: rgb(1, 1, 1) });
    page.drawRectangle({ x: 0, y: slideH - 8, width: slideW, height: 8, color: crimson });

    const heading = paras[0] || `Slide ${i + 1}`;
    const body = paras.slice(1);

    page.drawText(heading.slice(0, 70), {
      x: 56,
      y: slideH - 84,
      size: 28,
      font: fontBold,
      color: ink,
    });
    page.drawRectangle({ x: 56, y: slideH - 102, width: 96, height: 3, color: crimson });

    let y = slideH - 140;
    const maxW = slideW - 112;
    for (const para of body) {
      const words = para.split(/\s+/);
      let line = "";
      for (const w of words) {
        const cand = line ? `${line} ${w}` : w;
        if (fontRegular.widthOfTextAtSize(cand, 15.5) > maxW && line) {
          if (y > 48) {
            page.drawText(line, { x: 56, y, size: 15.5, font: fontRegular, color: ink });
            y -= 24;
          }
          line = w;
        } else {
          line = cand;
        }
      }
      if (line && y > 48) {
        page.drawText(line, { x: 56, y, size: 15.5, font: fontRegular, color: ink });
        y -= 30;
      }
    }

    page.drawText(`${sanitizePdfText(name.replace(/\.pptx$/i, ""))}  ·  Slide ${i + 1} of ${slidePaths.length}`, {
      x: 56,
      y: 22,
      size: 9.5,
      font: fontRegular,
      color: muted,
    });
  }

  if (pdfDoc.getPageCount() === 0) {
    pdfDoc.addPage([slideW, slideH]);
  }
  return pdfDoc.save();
}

/** Export a MoonSheet workbook (evaluating all formulas!) to PDF bytes */
export async function exportMoonSheetToPdf(
  title: string,
  workbook: MoonSheetWorkbookData,
  pageSize: CombinePageSize = "letter"
): Promise<Uint8Array> {
  const tables: Array<{ sheetName: string; rows: string[][] }> = [];

  for (const tab of workbook.tabs) {
    const cache = new Map<string, EvalResult>();
    let maxRow = -1;
    let maxCol = -1;
    for (const k of Object.keys(tab.cells)) {
      const ref = parseCellRef(k);
      if (!ref) continue;
      if (tab.cells[k]?.raw?.trim()) {
        if (ref.row > maxRow) maxRow = ref.row;
        if (ref.col > maxCol) maxCol = ref.col;
      }
    }
    if (maxRow < 0 || maxCol < 0) continue;

    const rows: string[][] = [];
    for (let r = 0; r <= Math.min(maxRow, 150); r++) {
      const rowArr: string[] = [];
      let hasVal = false;
      for (let c = 0; c <= Math.min(maxCol, 9); c++) {
        const k = cellKey(c, r);
        const cell = tab.cells[k];
        const evaluated = evaluateCell(k, tab, new Set(), cache);
        const formatted = formatCellValue(evaluated, cell?.format);
        if (formatted) hasVal = true;
        rowArr.push(formatted);
      }
      if (hasVal) rows.push(rowArr);
    }
    tables.push({ sheetName: tab.name, rows });
  }

  return renderTablesToPdf(title, tables, pageSize);
}

/** Convert plain text or markdown bytes into structured paginated PDF */
async function plainTextToPdf(
  bytes: Uint8Array,
  name: string,
  pageSize: CombinePageSize
): Promise<Uint8Array> {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: Array<{ kind: "h1" | "h2" | "p" | "li"; text: string }> = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      blocks.push({ kind: "p", text: "" });
    } else if (trimmed.startsWith("# ")) {
      blocks.push({ kind: "h1", text: trimmed.slice(2) });
    } else if (trimmed.startsWith("## ") || trimmed.startsWith("### ")) {
      blocks.push({ kind: "h2", text: trimmed.replace(/^#+\s+/, "") });
    } else if (/^[-*•]\s+/.test(trimmed)) {
      blocks.push({ kind: "li", text: `* ${trimmed.replace(/^[-*•]\s+/, "")}` });
    } else {
      blocks.push({ kind: "p", text: trimmed });
    }
  }

  return renderParagraphsToPdf(name, blocks, pageSize);
}

/** Convert a single CombineQueueItem into a PDF binary */
async function convertQueueItemToPdfBytes(
  item: CombineQueueItem,
  pageSize: CombinePageSize
): Promise<Uint8Array> {
  if (item.currentPdf) {
    const d = item.currentPdf.data;
    return exportAnnotatedPdf(
      item.currentPdf.bytes,
      d?.annotations || [],
      d?.watermark,
      d?.pages
    );
  }

  if (item.workspaceFile) {
    const wf = item.workspaceFile;
    if (wf.kind === "doc") {
      return exportMoonDocToPdf(wf.name, wf.data as MoonDocData);
    }
    if (wf.kind === "slide") {
      return exportMoonSlideToPdf(wf.name, wf.data as MoonSlideDeckData);
    }
    if (wf.kind === "sheet") {
      return exportMoonSheetToPdf(wf.name, wf.data as MoonSheetWorkbookData, pageSize);
    }
    if (wf.kind === "latex") {
      return exportMoonLatexToPdf(wf.name, wf.data as MoonLatexData);
    }
    if (wf.kind === "pdf") {
      const pdfData = wf.data as MoonPdfData;
      const key = pdfData.blobKey || wf.id;
      let fromDb = await loadPdfBinary(key);
      if ((!fromDb || fromDb.byteLength === 0) && key !== wf.id) {
        fromDb = await loadPdfBinary(wf.id);
      }
      const rawBytes =
        fromDb && fromDb.byteLength > 0
          ? fromDb
          : pdfData.pdfBase64
          ? base64ToUint8(pdfData.pdfBase64)
          : null;
      if (!rawBytes) {
        throw new Error(`No binary data stored for ${wf.name}`);
      }
      return exportAnnotatedPdf(rawBytes, pdfData.annotations || [], pdfData.watermark, pdfData.pages);
    }
  }

  const bytes = item.bytes;
  if (!bytes || bytes.byteLength === 0) {
    throw new Error(`${item.name} is empty.`);
  }

  switch (item.kind) {
    case "pdf":
      return bytes;
    case "image":
      return imageBytesToPdf(bytes, item.mime || "", item.name, pageSize);
    case "docx":
      return docxBytesToPdf(bytes, item.name, pageSize);
    case "xlsx":
      return xlsxBytesToPdf(bytes, item.name, pageSize);
    case "pptx":
      return pptxBytesToPdf(bytes, item.name);
    case "csv": {
      const txt = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      const rows = parseCsvRows(txt);
      return renderTablesToPdf(item.name.replace(/\.csv$/i, ""), [{ sheetName: "CSV Data", rows }], pageSize);
    }
    case "html": {
      const html = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      return exportMoonDocToPdf(item.name.replace(/\.html?$/i, ""), {
        html,
        fontFamily: "Inter",
        fontSize: "15px",
        pageSize: pageSize === "a4" ? "a4" : "letter",
        orientation: "portrait",
        margins: "normal",
        headerText: item.name,
        footerText: "",
        showPageNumbers: true,
        comments: [],
      });
    }
    case "text":
    default:
      return plainTextToPdf(bytes, item.name, pageSize);
  }
}

/**
 * Combine an ordered list of mixed files (PDFs, images, .docx, .xlsx, .pptx, CSV, HTML, TXT/MD,
 * and saved Moon Workspace files) into one unified PDF binary.
 */
export async function combineFilesIntoSinglePdf(
  items: CombineQueueItem[],
  pageSize: CombinePageSize = "auto",
  onProgress?: (currentIndex: number, total: number, fileName: string) => void
): Promise<{ bytes: Uint8Array; totalPages: number; warnings: string[] }> {
  const merged = await PDFDocument.create();
  const warnings: string[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    onProgress?.(i, items.length, item.name);
    try {
      const itemPdfBytes = await convertQueueItemToPdfBytes(item, pageSize);
      const srcDoc = await PDFDocument.load(itemPdfBytes, {
        ignoreEncryption: true,
        updateMetadata: false,
      });
      const copied = await merged.copyPages(srcDoc, srcDoc.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "conversion failed";
      warnings.push(`Skipped "${item.name}": ${msg}`);
    }
  }

  if (merged.getPageCount() === 0) {
    throw new Error(
      warnings[0] || "Could not convert any of the selected files into PDF pages."
    );
  }

  const outBytes = await merged.save();
  return {
    bytes: outBytes,
    totalPages: merged.getPageCount(),
    warnings,
  };
}
