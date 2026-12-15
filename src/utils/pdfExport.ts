import {
  LineCapStyle,
  PDFDocument,
  PDFName,
  PDFNumber,
  StandardFonts,
  concatTransformationMatrix,
  degrees,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import type {
  MoonDocData,
  MoonSlideDeckData,
  PdfAnnotation,
  PdfPageSpec,
} from "../types/workspace";
import {
  computePressureWidth,
  getDefaultPenOpacity,
  normalizePenStyle,
  smoothStrokePoints,
} from "./stylusInk";
import { drawPaperTemplateOnPdfPage, getPaperDimensions } from "./pdfPaperTemplates";

const CHAR_FALLBACKS: Record<string, string> = {
  "\u011F": "g", "\u011E": "G", // ğ Ğ
  "\u015F": "s", "\u015E": "S", // ş Ş
  "\u0131": "i", "\u0130": "I", // ı İ
  "\u2018": "'", "\u2019": "'", // ‘ ’
  "\u201C": '"', "\u201D": '"', // “ ”
  "\u2013": "-", "\u2014": "-", // – —
  "\u2026": "...", "\u00A0": " ",
};

function sanitizePdfText(raw: string): string {
  let out = "";
  for (const ch of raw || "") {
    if (ch === "\n") {
      out += "\n";
    } else if (CHAR_FALLBACKS[ch]) {
      out += CHAR_FALLBACKS[ch];
    } else {
      const code = ch.charCodeAt(0);
      // Keep printable ASCII & standard WinAnsi Latin-1 characters (ä, ö, ü, ç, é, ß, etc.)
      if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
        out += ch;
      } else {
        out += " ";
      }
    }
  }
  return out;
}

/**
 * Compute the exact visible page box matching PDF.js (`CropBox ∩ MediaBox`),
 * handling non-zero box origins (vx, vy) and inverted coordinates cleanly.
 */
function getVisiblePageBox(page: PDFPage): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const mb = page.getMediaBox();
  const cb = page.getCropBox();

  const mX1 = Math.min(mb.x, mb.x + mb.width);
  const mX2 = Math.max(mb.x, mb.x + mb.width);
  const mY1 = Math.min(mb.y, mb.y + mb.height);
  const mY2 = Math.max(mb.y, mb.y + mb.height);

  const cX1 = Math.min(cb.x, cb.x + cb.width);
  const cX2 = Math.max(cb.x, cb.x + cb.width);
  const cY1 = Math.min(cb.y, cb.y + cb.height);
  const cY2 = Math.max(cb.y, cb.y + cb.height);

  const x1 = Math.max(mX1, cX1);
  const y1 = Math.max(mY1, cY1);
  const x2 = Math.min(mX2, cX2);
  const y2 = Math.min(mY2, cY2);

  if (x2 > x1 && y2 > y1) {
    return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
  }
  return { x: mX1, y: mY1, width: Math.max(1, mX2 - mX1), height: Math.max(1, mY2 - mY1) };
}

/**
 * Compute the exact PDF CTM mapping upright screen-aligned coordinates
 * `(u ∈ [0..visualW], v ∈ [0..visualH])` (bottom-left origin, +y up) into the
 * page's unrotated PDF user space for any CropBox origin and any `/Rotate` (0/90/180/270).
 */
function getVisualPageTransform(page: PDFPage): {
  visualW: number;
  visualH: number;
  ctm: [number, number, number, number, number, number];
  userUnit: number;
} {
  const { x: vx, y: vy, width: vw, height: vh } = getVisiblePageBox(page);
  const rawRot = page.getRotation().angle || 0;
  const rot = (((Math.round(rawRot / 90) * 90) % 360) + 360) % 360;

  const userUnitObj = page.node.lookupMaybe(PDFName.of("UserUnit"), PDFNumber);
  const userUnit = userUnitObj ? Math.max(0.01, userUnitObj.asNumber()) : 1;

  if (rot === 90) {
    return {
      visualW: vh,
      visualH: vw,
      ctm: [0, 1, -1, 0, vx + vw, vy],
      userUnit,
    };
  }
  if (rot === 180) {
    return {
      visualW: vw,
      visualH: vh,
      ctm: [-1, 0, 0, -1, vx + vw, vy + vh],
      userUnit,
    };
  }
  if (rot === 270) {
    return {
      visualW: vh,
      visualH: vw,
      ctm: [0, -1, 1, 0, vx, vy + vh],
      userUnit,
    };
  }
  return {
    visualW: vw,
    visualH: vh,
    ctm: [1, 0, 0, 1, vx, vy],
    userUnit,
  };
}

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0");
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(
    Number.isNaN(r) ? 0.1 : r,
    Number.isNaN(g) ? 0.1 : g,
    Number.isNaN(b) ? 0.1 : b
  );
}

/**
 * Apply non-destructive page operations (deletions, reordering, duplications, rotations, blank pages)
 * only when exporting/splitting so in-editor page operations remain instantaneous.
 */
async function materializePdfDocument(
  sourceBytes: Uint8Array,
  pageSpecs?: PdfPageSpec[]
): Promise<PDFDocument> {
  const srcDoc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  if (!pageSpecs || pageSpecs.length === 0) {
    return srcDoc;
  }

  const srcCount = srcDoc.getPageCount();
  const isIdentity =
    pageSpecs.length === srcCount &&
    pageSpecs.every(
      (spec, idx) =>
        !spec.isBlank && spec.sourcePageIndex === idx && (spec.rotationDelta % 360) === 0
    );

  if (isIdentity) {
    return srcDoc;
  }

  const out = await PDFDocument.create();
  const validSourceIndices: number[] = [];
  for (const spec of pageSpecs) {
    if (!spec.isBlank && spec.sourcePageIndex >= 0 && spec.sourcePageIndex < srcCount) {
      validSourceIndices.push(spec.sourcePageIndex);
    }
  }

  const copiedPages =
    validSourceIndices.length > 0 ? await out.copyPages(srcDoc, validSourceIndices) : [];
  let cursor = 0;
  let tplFontBold: PDFFont | null = null;
  let tplFontRegular: PDFFont | null = null;

  for (const spec of pageSpecs) {
    if (spec.isBlank || spec.sourcePageIndex < 0 || spec.sourcePageIndex >= srcCount) {
      const tplId = spec.paperTemplate ?? "blank";
      const tone = spec.paperTone ?? "white";
      const dims = getPaperDimensions(tplId);
      const blank = out.addPage(dims);
      if (tplId !== "blank" || tone !== "white") {
        if (!tplFontBold) tplFontBold = await out.embedFont(StandardFonts.HelveticaBold);
        if (!tplFontRegular) tplFontRegular = await out.embedFont(StandardFonts.Helvetica);
        drawPaperTemplateOnPdfPage(blank, tplFontBold, tplFontRegular, tplId, tone);
      }
      if (spec.rotationDelta % 360 !== 0) {
        const normRot = (((spec.rotationDelta % 360) + 360) % 360);
        blank.setRotation(degrees(normRot));
      }
    } else {
      const page = copiedPages[cursor++];
      if (page) {
        out.addPage(page);
        if (spec.rotationDelta % 360 !== 0) {
          const cur = page.getRotation().angle;
          const nextRot = ((((cur + spec.rotationDelta) % 360) + 360) % 360);
          page.setRotation(degrees(nextRot));
        }
      }
    }
  }

  return out;
}

/**
 * Flatten page edits, annotations, and optional diagonal watermark directly into a PDF binary.
 */
export async function exportAnnotatedPdf(
  sourceBytes: Uint8Array,
  annotations: PdfAnnotation[],
  watermark?: string,
  pageSpecs?: PdfPageSpec[]
): Promise<Uint8Array> {
  const pdfDoc = await materializePdfDocument(sourceBytes, pageSpecs);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pages = pdfDoc.getPages();

  pages.forEach((page, pageIdx) => {
    const pageAnns = annotations.filter((a) => a.pageIndex === pageIdx);
    const hasWatermark = Boolean(watermark && watermark.trim());
    if (!hasWatermark && pageAnns.length === 0) return;

    const { visualW, visualH, ctm, userUnit } = getVisualPageTransform(page);
    const invUnit = 1 / userUnit;

    // Isolate all markups inside the exact upright visual coordinate space (handles CropBox & /Rotate 0/90/180/270)
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...ctm));

    try {
      if (hasWatermark && watermark) {
        page.drawText(sanitizePdfText(watermark.trim().toUpperCase()), {
          x: visualW * 0.16,
          y: visualH * 0.42,
          size: Math.min(54 * invUnit, visualW * 0.085),
          font: fontBold,
          color: rgb(0.72, 0.11, 0.14),
          opacity: 0.16,
          rotate: degrees(34),
        });
      }

      for (const ann of pageAnns) {
        const col = hexToRgb(ann.color || "#B81D24");
        const px = ann.x * visualW;
        const pyTop = visualH - ann.y * visualH;

        if (ann.type === "text" || ann.type === "note") {
          const size = (ann.fontSize || 14) * invUnit;
          const text = sanitizePdfText(ann.text || "");
          const lines = text.split("\n");
          if (ann.type === "note") {
            const boxW = Math.max(120 * invUnit, Math.min(visualW * 0.6, (ann.w ?? 0.34) * visualW));
            const lineStep = size * 1.3;
            const boxH = Math.max(36 * invUnit, lines.length * lineStep + 14 * invUnit);
            page.drawRectangle({
              x: px,
              y: pyTop - boxH,
              width: boxW,
              height: boxH,
              color: rgb(0.996, 0.96, 0.96),
              borderColor: col,
              borderWidth: 1 * invUnit,
            });
            lines.forEach((ln, i) => {
              if (!ln) return;
              page.drawText(ln, {
                x: px + 8 * invUnit,
                y: pyTop - 8 * invUnit - size * 0.9 - i * lineStep,
                size: Math.max(4, size - 1 * invUnit),
                font: fontRegular,
                color: rgb(0.11, 0.1, 0.09),
              });
            });
          } else {
            const lineStep = size * 1.35;
            lines.forEach((ln, i) => {
              if (!ln) return;
              page.drawText(ln, {
                x: px + 4 * invUnit,
                y: pyTop - 2 * invUnit - size * 0.92 - i * lineStep,
                size,
                font: fontBold,
                color: col,
              });
            });
          }
        } else if (ann.type === "highlight") {
          const bw = (ann.w ?? 0.25) * visualW;
          const bh = (ann.h ?? 0.04) * visualH;
          page.drawRectangle({
            x: px,
            y: pyTop - bh,
            width: bw,
            height: bh,
            color: col,
            opacity: 0.32,
          });
        } else if (ann.type === "redact") {
          const bw = (ann.w ?? 0.25) * visualW;
          const bh = (ann.h ?? 0.04) * visualH;
          page.drawRectangle({
            x: px,
            y: pyTop - bh,
            width: bw,
            height: bh,
            color: rgb(0.08, 0.08, 0.08),
            opacity: 1,
          });
        } else if (ann.type === "stamp") {
          const label = sanitizePdfText((ann.text || "APPROVED").toUpperCase());
          const bw = Math.max(115, label.length * 10 + 26) * invUnit;
          const bh = 32 * invUnit;
          page.drawRectangle({
            x: px,
            y: pyTop - bh,
            width: bw,
            height: bh,
            borderColor: col,
            borderWidth: 2 * invUnit,
            color: rgb(1, 0.97, 0.97),
            opacity: 0.9,
          });
          page.drawText(label, {
            x: px + 12 * invUnit,
            y: pyTop - 21 * invUnit,
            size: 13 * invUnit,
            font: fontBold,
            color: col,
          });
        } else if (ann.type === "draw" && ann.points && ann.points.length > 0) {
          const baseThickness = (ann.strokeWidth ?? 2.6) * invUnit;
          const normStyle = normalizePenStyle(ann.penStyle);
          const opacity = ann.opacity ?? getDefaultPenOpacity(normStyle);
          const lineCap =
            normStyle === "marker" ? LineCapStyle.Projecting : LineCapStyle.Round;
          const drawPts =
            ann.snappedShape || ann.points.length < 3
              ? ann.points
              : smoothStrokePoints(ann.points, 1);

          if (drawPts.length === 1) {
            const p0 = drawPts[0];
            const r = computePressureWidth(baseThickness, p0.p, normStyle) / 2;
            page.drawCircle({
              x: p0.x * visualW,
              y: visualH - p0.y * visualH,
              size: Math.max(0.6 * invUnit, r),
              color: col,
              opacity,
            });
          } else {
            const nibAngle = -Math.PI / 4;
            for (let i = 1; i < drawPts.length; i++) {
              const p0 = drawPts[i - 1];
              const p1 = drawPts[i];
              const x0 = p0.x * visualW;
              const y0 = visualH - p0.y * visualH;
              const x1 = p1.x * visualW;
              const y1 = visualH - p1.y * visualH;
              if (Math.hypot(x1 - x0, y1 - y0) < 0.05) continue;

              const avgP = ((p0.p ?? 0.5) + (p1.p ?? 0.5)) / 2;
              let thickness = computePressureWidth(baseThickness, avgP, normStyle);
              if (normStyle === "fountain" && !ann.snappedShape) {
                const segAngle = Math.atan2(y1 - y0, x1 - x0);
                const nibFactor = 0.48 + 0.68 * Math.abs(Math.sin(segAngle - nibAngle));
                thickness = Math.max(0.6 * invUnit, thickness * nibFactor);
              }
              page.drawLine({
                start: { x: x0, y: y0 },
                end: { x: x1, y: y1 },
                thickness,
                color: col,
                opacity,
                lineCap,
              });
            }
          }
        }
      }
    } finally {
      page.pushOperators(popGraphicsState());
    }
  });

  return pdfDoc.save();
}

export async function mergePdfFiles(filesBytes: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const bytes of filesBytes) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export async function extractPdfPages(
  sourceBytes: Uint8Array,
  zeroBasedIndices: number[],
  pageSpecs?: PdfPageSpec[]
): Promise<Uint8Array> {
  if (pageSpecs && pageSpecs.length > 0) {
    const selectedSpecs = zeroBasedIndices
      .map((i) => pageSpecs[i])
      .filter((s): s is PdfPageSpec => Boolean(s));
    const out = await materializePdfDocument(sourceBytes, selectedSpecs);
    return out.save();
  }
  const src = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const out = await PDFDocument.create();
  const valid = zeroBasedIndices.filter((i) => i >= 0 && i < src.getPageCount());
  const copied = await out.copyPages(src, valid);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function imagesToPdf(
  images: Array<{ bytes: Uint8Array; mime: string }>
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  for (const item of images) {
    const embedded = item.mime.includes("png")
      ? await pdfDoc.embedPng(item.bytes)
      : await pdfDoc.embedJpg(item.bytes);
    const dims = embedded.scaleToFit(540, 720);
    const page = pdfDoc.addPage([612, 792]);
    page.drawImage(embedded, {
      x: (612 - dims.width) / 2,
      y: (792 - dims.height) / 2,
      width: dims.width,
      height: dims.height,
    });
  }
  return pdfDoc.save();
}

/**
 * Convert a MoonDoc document directly into a clean paginated PDF binary.
 */
export async function exportMoonDocToPdf(title: string, docData: MoonDocData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const isA4 = docData.pageSize === "a4";
  const baseW = isA4 ? 595 : 612;
  const baseH = isA4 ? 842 : 792;
  const pageW = docData.orientation === "landscape" ? baseH : baseW;
  const pageH = docData.orientation === "landscape" ? baseW : baseH;
  const margin = docData.margins === "narrow" ? 42 : docData.margins === "wide" ? 76 : 56;
  const maxTextW = pageW - margin * 2;

  const crimson = rgb(0.722, 0.114, 0.141);
  const ink = rgb(0.11, 0.1, 0.09);
  const muted = rgb(0.45, 0.42, 0.4);

  // Extract structured blocks from HTML safely via DOMParser
  const parser = new DOMParser();
  const htmlDoc = parser.parseFromString(docData.html || "", "text/html");
  const blocks: Array<{ kind: "h1" | "h2" | "h3" | "p" | "li" | "quote"; text: string }> = [];

  function walk(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || "").trim();
      if (txt) blocks.push({ kind: "p", text: txt });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "h1" || tag === "h2" || tag === "h3") {
      const txt = (el.textContent || "").trim();
      if (txt) blocks.push({ kind: tag, text: txt });
    } else if (tag === "li") {
      const txt = (el.textContent || "").trim();
      if (txt) blocks.push({ kind: "li", text: "• " + txt });
    } else if (tag === "blockquote") {
      const txt = (el.textContent || "").trim();
      if (txt) blocks.push({ kind: "quote", text: txt });
    } else if (tag === "p" || tag === "div") {
      const hasBlockChildren = Array.from(el.children).some((c) =>
        ["p", "div", "h1", "h2", "h3", "ul", "ol", "table", "blockquote"].includes(
          c.tagName.toLowerCase()
        )
      );
      if (hasBlockChildren) {
        Array.from(el.childNodes).forEach(walk);
      } else {
        const txt = (el.textContent || "").trim();
        if (txt) blocks.push({ kind: "p", text: txt });
      }
    } else if (tag === "tr") {
      const rowText = Array.from(el.children)
        .map((c) => (c.textContent || "").trim())
        .join("  |  ");
      if (rowText) blocks.push({ kind: "p", text: rowText });
    } else {
      Array.from(el.childNodes).forEach(walk);
    }
  }
  Array.from(htmlDoc.body.childNodes).forEach(walk);

  let page = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;
  let pageNum = 1;

  const drawChrome = (pg: typeof page, num: number) => {
    pg.drawRectangle({ x: 0, y: pageH - 6, width: pageW, height: 6, color: crimson });
    if (docData.headerText) {
      pg.drawText(docData.headerText.replace(/[^\x20-\x7E]/g, " "), {
        x: margin,
        y: pageH - 26,
        size: 8.5,
        font: fontRegular,
        color: muted,
      });
    }
    const footerStr = [
      docData.footerText?.replace(/[^\x20-\x7E]/g, " "),
      docData.showPageNumbers ? `Page ${num}` : "",
    ]
      .filter(Boolean)
      .join("   ·   ");
    if (footerStr) {
      pg.drawText(footerStr, {
        x: margin,
        y: 26,
        size: 8.5,
        font: fontRegular,
        color: muted,
      });
    }
  };

  drawChrome(page, pageNum);

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageW, pageH]);
      pageNum++;
      drawChrome(page, pageNum);
      y = pageH - margin;
    }
  };

  for (const blk of blocks) {
    const cleanText = blk.text.replace(/[^\x20-\x7E]/g, " ");
    const size =
      blk.kind === "h1" ? 20 : blk.kind === "h2" ? 14.5 : blk.kind === "h3" ? 12 : 10.5;
    const font =
      blk.kind === "h1" || blk.kind === "h2" || blk.kind === "h3" ? fontBold : fontRegular;
    const color = blk.kind === "h3" ? crimson : ink;
    const lineHeight = size * 1.48;
    const indent = blk.kind === "li" || blk.kind === "quote" ? 14 : 0;

    if (blk.kind === "h1" || blk.kind === "h2") y -= 8;

    const words = cleanText.split(/\s+/);
    let line = "";
    const wrapped: string[] = [];
    for (const w of words) {
      const candidate = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, size) > maxTextW - indent && line) {
        wrapped.push(line);
        line = w;
      } else {
        line = candidate;
      }
    }
    if (line) wrapped.push(line);

    for (const ln of wrapped) {
      ensureSpace(lineHeight);
      if (blk.kind === "quote") {
        page.drawLine({
          start: { x: margin + 2, y: y + 2 },
          end: { x: margin + 2, y: y - lineHeight + 4 },
          thickness: 2,
          color: crimson,
        });
      }
      page.drawText(ln, { x: margin + indent, y: y - size, size, font, color });
      y -= lineHeight;
    }
    y -= blk.kind === "p" || blk.kind === "li" ? 5 : 8;
  }

  return pdfDoc.save();
}

/**
 * Convert a MoonSlide deck into a clean 16:9 widescreen PDF binary.
 */
export async function exportMoonSlideToPdf(
  title: string,
  deck: MoonSlideDeckData
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const slideW = 960;
  const slideH = 540;
  const crimson = rgb(0.722, 0.114, 0.141);

  for (const slide of deck.slides) {
    const page = pdfDoc.addPage([slideW, slideH]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: slideW,
      height: slideH,
      color: hexToRgb(slide.background || "#FFFFFF"),
    });

    if (slide.accentBar) {
      page.drawRectangle({
        x: 0,
        y: slideH - 8,
        width: slideW,
        height: 8,
        color: crimson,
      });
    }

    for (const el of slide.elements) {
      const x = (el.x / 100) * slideW;
      const w = (el.w / 100) * slideW;
      const h = (el.h / 100) * slideH;
      const yTop = slideH - (el.y / 100) * slideH;

      if (el.type === "shape") {
        const fillCol = el.fill ? hexToRgb(el.fill) : undefined;
        const strokeCol = el.stroke ? hexToRgb(el.stroke) : undefined;
        if (el.shapeKind === "line") {
          page.drawRectangle({
            x,
            y: yTop - Math.max(3, h),
            width: w,
            height: Math.max(3, h),
            color: fillCol ?? crimson,
          });
        } else {
          page.drawRectangle({
            x,
            y: yTop - h,
            width: w,
            height: h,
            color: fillCol,
            borderColor: strokeCol,
            borderWidth: strokeCol ? 1.2 : 0,
          });
        }
      } else if (el.type === "text" && el.content) {
        const fontSize = (el.fontSize || 20) * 0.85;
        const font = el.fontWeight === "bold" || el.fontWeight === "semibold" ? fontBold : fontRegular;
        const col = hexToRgb(el.color || "#1C1917");
        const rawLines = el.content.replace(/[^\x20-\x7E\n]/g, " ").split("\n");
        let curY = yTop - fontSize - 4;
        for (const para of rawLines) {
          const words = para.split(" ");
          let line = "";
          for (const word of words) {
            const test = line ? `${line} ${word}` : word;
            if (font.widthOfTextAtSize(test, fontSize) > w && line) {
              page.drawText(line, { x, y: curY, size: fontSize, font, color: col });
              curY -= fontSize * 1.38;
              line = word;
            } else {
              line = test;
            }
          }
          if (line) {
            page.drawText(line, { x, y: curY, size: fontSize, font, color: col });
          }
          curY -= fontSize * 1.42;
        }
      }
    }
  }

  return pdfDoc.save();
}

export function triggerFileDownload(
  content: BlobPart,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
