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
  MoonLatexData,
  MoonLatexProjectFile,
  MoonSlideDeckData,
  PdfAnnotation,
  PdfPageSpec,
} from "../types/workspace";
import {
  bytesToDataUrl,
  dataUrlToBytes,
  loadLatexAssetBytes,
  loadLatexAssetRecord,
  svgTextToSafeDataUrl,
} from "../services/latexAssetStore";
import {
  extractGraphicsPaths,
  formatBibEntryLatex,
  getFileExtension,
  normalizeProjectPath,
  parseBibTeX,
  parseCsvTable,
  parseIncludeGraphicsOptions,
  resolveProjectFile,
  type BibEntry,
} from "./latexProjectFiles";
import { hasValidPdfHeader } from "./pdfjsConfig";
import {
  parseBeamerConfig,
  parseBeamerFrameHeader,
  readBeamerOverlay,
} from "./latexBeamer";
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
  "\u2026": "...", "\u00A0": " ", "\u2016": "||",
};

const EXTRA_WINANSI_CODES = new Set([0x2020, 0x2021, 0x2022]); // † ‡ •

function sanitizePdfText(raw: string): string {
  let out = "";
  for (const ch of raw || "") {
    if (ch === "\n") {
      out += "\n";
    } else if (CHAR_FALLBACKS[ch]) {
      out += CHAR_FALLBACKS[ch];
    } else {
      const code = ch.charCodeAt(0);
      // Keep printable ASCII, standard WinAnsi Latin-1 (ä, ö, ü, ç, é, ß, §, ¶), and † ‡ •
      if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || EXTRA_WINANSI_CODES.has(code)) {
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

function parseColorToPdf(input: string): { color: ReturnType<typeof rgb>; alpha: number } {
  const trimmed = (input || "").trim();
  if (/^(transparent|none)$/i.test(trimmed)) {
    return { color: rgb(0, 0, 0), alpha: 0 };
  }
  const rgbaMatch =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(trimmed);
  if (rgbaMatch) {
    const r = Math.max(0, Math.min(255, parseFloat(rgbaMatch[1]))) / 255;
    const g = Math.max(0, Math.min(255, parseFloat(rgbaMatch[2]))) / 255;
    const b = Math.max(0, Math.min(255, parseFloat(rgbaMatch[3]))) / 255;
    const a =
      rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, parseFloat(rgbaMatch[4]))) : 1;
    return { color: rgb(r, g, b), alpha: a };
  }
  const clean = trimmed.replace("#", "");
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
  return {
    color: rgb(
      Number.isNaN(r) ? 0.1 : r,
      Number.isNaN(g) ? 0.1 : g,
      Number.isNaN(b) ? 0.1 : b
    ),
    alpha: 1,
  };
}

function hexToRgb(hex: string) {
  return parseColorToPdf(hex).color;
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

function drawChromeOnPdfPage(
  pg: PDFPage,
  w: number,
  h: number,
  chromeStyle: string | undefined,
  primaryHex: string,
  secondaryHex: string,
  thickness = 6
) {
  const mode = chromeStyle || "none";
  if (mode === "none") return;
  const primary = hexToRgb(primaryHex);
  const secondary = hexToRgb(secondaryHex);
  const t = Math.max(2, thickness);
  const subT = Math.max(1.5, t * 0.45);

  if (mode === "top-bar") {
    pg.drawRectangle({ x: 0, y: h - t, width: w, height: t, color: primary });
    pg.drawRectangle({ x: 0, y: h - t - subT, width: w * 0.26, height: subT, color: secondary });
  } else if (mode === "bottom-bar") {
    pg.drawRectangle({ x: 0, y: 0, width: w, height: t, color: primary });
    pg.drawRectangle({ x: w * 0.7, y: t, width: w * 0.3, height: subT, color: secondary });
  } else if (mode === "left-stripe") {
    const lw = Math.max(4, t * 1.4);
    pg.drawRectangle({ x: 0, y: 0, width: lw, height: h, color: primary });
    pg.drawRectangle({ x: lw, y: 0, width: subT, height: h, color: secondary });
  } else if (mode === "double-bar") {
    pg.drawRectangle({ x: 0, y: h - t, width: w, height: t, color: primary });
    pg.drawRectangle({ x: 0, y: 0, width: w, height: Math.max(2, t * 0.7), color: secondary });
  } else if (mode === "frame") {
    const inset = 12;
    pg.drawRectangle({
      x: inset,
      y: inset,
      width: w - inset * 2,
      height: h - inset * 2,
      borderColor: primary,
      borderWidth: 1.5,
      opacity: 0,
      borderOpacity: 0.6,
    });
    pg.drawRectangle({
      x: inset,
      y: h - inset - Math.max(3, t * 0.6),
      width: (w - inset * 2) * 0.24,
      height: Math.max(3, t * 0.6),
      color: primary,
    });
  } else if (mode === "corner-accent") {
    const bw = 24;
    pg.drawRectangle({ x: 0, y: h - Math.max(2, t * 0.75), width: w, height: Math.max(2, t * 0.75), color: primary });
    pg.drawRectangle({ x: w - bw, y: h * 0.76, width: bw, height: h * 0.24, color: primary });
    pg.drawRectangle({ x: w - bw, y: h * 0.62, width: bw, height: h * 0.14, color: secondary });
  }
}

/**
 * Convert a MoonDoc document directly into a clean paginated PDF binary honoring full docStyle & multi-page layout.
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

  const st = docData.docStyle || {};
  const pageBgHex = st.pageBg || "#FFFFFF";
  const accentHex = st.chromeColor || docData.accentColor || "#1D4E89";
  const secondaryHex = st.chromeSecondaryColor || "#60A5FA";
  const headingHex = st.headingColor || accentHex;
  const textHex = st.textColor || "#1C1917";
  const mutedHex = st.mutedColor || "#78716C";
  const calloutBorderHex = st.calloutBorderColor || accentHex;

  const pageBgRgb = hexToRgb(pageBgHex);
  const headingRgb = hexToRgb(headingHex);
  const inkRgb = hexToRgb(textHex);
  const mutedRgb = hexToRgb(mutedHex);
  const calloutRgb = hexToRgb(calloutBorderHex);
  const baseBodySize = Math.max(8, Math.min(20, (parseInt(docData.fontSize, 10) || 15) * 0.74));
  const lineHeightMul = st.lineHeight ?? 1.5;

  const rawPages =
    Array.isArray(docData.pages) && docData.pages.length > 0
      ? docData.pages
      : docData.html && docData.html.includes("data-moon-page-break")
      ? docData.html.split(/<hr[^>]*data-moon-page-break=["']true["'][^>]*\/?>/i)
      : [docData.html || ""];

  const parser = new DOMParser();

  let pageNum = 0;
  let currentPage: PDFPage | null = null;
  let y = pageH - margin;

  const startNewPdfPage = (): PDFPage => {
    const pg = pdfDoc.addPage([pageW, pageH]);
    currentPage = pg;
    pageNum++;
    if (pageBgHex.toUpperCase() !== "#FFFFFF") {
      pg.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: pageBgRgb });
    }
    if (st.pageBorderColor && (st.pageBorderWidth ?? 0) > 0) {
      pg.drawRectangle({
        x: 2,
        y: 2,
        width: pageW - 4,
        height: pageH - 4,
        borderColor: hexToRgb(st.pageBorderColor),
        borderWidth: Math.min(6, st.pageBorderWidth || 1),
        opacity: 0,
      });
    }
    drawChromeOnPdfPage(
      pg,
      pageW,
      pageH,
      st.chromeStyle ?? "top-bar",
      accentHex,
      secondaryHex,
      st.chromeThickness ?? 6
    );
    if (docData.headerText) {
      const hdr = sanitizePdfText(docData.headerText);
      const hdrW = fontRegular.widthOfTextAtSize(hdr, 8.5);
      const hx =
        st.headerFooterAlign === "center"
          ? (pageW - hdrW) / 2
          : st.headerFooterAlign === "right"
          ? pageW - margin - hdrW
          : margin;
      pg.drawText(hdr, {
        x: Math.max(margin, hx),
        y: pageH - 26,
        size: 8.5,
        font: fontRegular,
        color: mutedRgb,
      });
    }
    const footerStr = [
      docData.footerText ? sanitizePdfText(docData.footerText) : "",
      docData.showPageNumbers ? `Page ${pageNum}` : "",
    ]
      .filter(Boolean)
      .join("   ·   ");
    if (footerStr) {
      pg.drawText(footerStr, {
        x: margin,
        y: 26,
        size: 8.5,
        font: fontRegular,
        color: mutedRgb,
      });
    }
    y = pageH - margin;
    return pg;
  };

  const ensureSpace = (needed: number): PDFPage => {
    if (!currentPage || y - needed < margin) {
      return startNewPdfPage();
    }
    return currentPage;
  };

  for (const pageHtml of rawPages) {
    startNewPdfPage();
    const htmlDoc = parser.parseFromString(pageHtml || "", "text/html");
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

    for (const blk of blocks) {
      const cleanText = sanitizePdfText(blk.text);
      const size =
        blk.kind === "h1"
          ? baseBodySize * 1.85
          : blk.kind === "h2"
          ? baseBodySize * 1.35
          : blk.kind === "h3"
          ? baseBodySize * 1.12
          : baseBodySize;
      const font =
        blk.kind === "h1" || blk.kind === "h2" || blk.kind === "h3" ? fontBold : fontRegular;
      const color =
        blk.kind === "h1" || blk.kind === "h2" || blk.kind === "h3" ? headingRgb : inkRgb;
      const lineHeight = size * Math.max(1.2, Math.min(2.1, lineHeightMul));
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
        const activePg = ensureSpace(lineHeight);
        if (blk.kind === "quote") {
          activePg.drawLine({
            start: { x: margin + 2, y: y + 2 },
            end: { x: margin + 2, y: y - lineHeight + 4 },
            thickness: 2.5,
            color: calloutRgb,
          });
        }
        activePg.drawText(ln, { x: margin + indent, y: y - size, size, font, color });
        y -= lineHeight;
      }
      y -= blk.kind === "p" || blk.kind === "li" ? 5 : 8;
    }
  }

  return pdfDoc.save();
}

/**
 * Convert a MoonSlide deck into a clean 16:9 widescreen PDF binary honoring full slide & element styles.
 */
export async function exportMoonSlideToPdf(
  title: string,
  deck: MoonSlideDeckData
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
  const fontBoldOblique = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);

  const slideW = 960;
  const slideH = 540;

  for (const slide of deck.slides) {
    const page = pdfDoc.addPage([slideW, slideH]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: slideW,
      height: slideH,
      color: hexToRgb(slide.background || "#FFFFFF"),
    });

    const chromeMode = slide.chromeStyle ?? (slide.accentBar ? "top-bar" : "none");
    drawChromeOnPdfPage(
      page,
      slideW,
      slideH,
      chromeMode,
      slide.accentColor || "#B81D24",
      slide.secondaryAccent || "#F43F5E",
      slide.chromeThickness ?? 8
    );

    if (slide.borderColor && (slide.borderWidth ?? 0) > 0) {
      const bw = Math.min(14, slide.borderWidth || 2);
      page.drawRectangle({
        x: bw / 2,
        y: bw / 2,
        width: slideW - bw,
        height: slideH - bw,
        borderColor: hexToRgb(slide.borderColor),
        borderWidth: bw,
        opacity: 0,
      });
    }

    for (const el of slide.elements) {
      const x = (el.x / 100) * slideW;
      const w = (el.w / 100) * slideW;
      const h = (el.h / 100) * slideH;
      const yTop = slideH - (el.y / 100) * slideH;
      const opacity = el.opacity ?? 1;

      if (el.type === "image" && el.imageUrl && el.imageUrl.startsWith("data:image/")) {
        try {
          const decoded = dataUrlToBytes(el.imageUrl);
          if (decoded && decoded.bytes.byteLength > 0) {
            let embedded = null;
            if (isPngBytes(decoded.bytes)) {
              embedded = await pdfDoc.embedPng(decoded.bytes);
            } else if (isJpegBytes(decoded.bytes)) {
              embedded = await pdfDoc.embedJpg(decoded.bytes);
            } else {
              const pngBytes = await rasterizeDataUrlToPngBytes(el.imageUrl);
              if (pngBytes && isPngBytes(pngBytes)) {
                embedded = await pdfDoc.embedPng(pngBytes);
              }
            }
            if (embedded) {
              page.drawImage(embedded, { x, y: yTop - h, width: w, height: h, opacity });
              if (el.stroke && (el.strokeWidth ?? 1.5) > 0) {
                page.drawRectangle({
                  x,
                  y: yTop - h,
                  width: w,
                  height: h,
                  borderColor: hexToRgb(el.stroke),
                  borderWidth: el.strokeWidth ?? 1.5,
                  opacity: 0,
                  borderOpacity: opacity,
                });
              }
            }
          }
        } catch {
          // ignore unsupported image format on PDF export
        }
        continue;
      }

      if (el.type === "shape") {
        const parsedFill = el.fill ? parseColorToPdf(el.fill) : undefined;
        const parsedStroke = el.stroke ? parseColorToPdf(el.stroke) : undefined;
        const fillCol = parsedFill?.color;
        const fillAlpha = (parsedFill?.alpha ?? 1) * opacity;
        const strokeCol = parsedStroke?.color;
        const strokeAlpha = (parsedStroke?.alpha ?? 1) * opacity;
        const sw = strokeCol ? el.strokeWidth ?? 1.5 : 0;

        if (el.shapeKind === "line") {
          page.drawRectangle({
            x,
            y: yTop - Math.max(3, h),
            width: w,
            height: Math.max(3, h),
            color: fillCol ?? hexToRgb(slide.accentColor || "#B81D24"),
            opacity: fillAlpha,
          });
        } else if (el.shapeKind === "circle") {
          page.drawEllipse({
            x: x + w / 2,
            y: yTop - h / 2,
            xScale: w / 2,
            yScale: h / 2,
            color: fillCol,
            borderColor: strokeCol,
            borderWidth: sw,
            opacity: fillCol ? fillAlpha : 0,
            borderOpacity: strokeCol ? strokeAlpha : 0,
          });
        } else {
          page.drawRectangle({
            x,
            y: yTop - h,
            width: w,
            height: h,
            color: fillCol,
            borderColor: strokeCol,
            borderWidth: sw,
            opacity: fillCol ? fillAlpha : 0,
            borderOpacity: strokeCol ? strokeAlpha : 0,
          });
        }
      }

      if (el.type === "text") {
        const parsedFill = el.fill ? parseColorToPdf(el.fill) : undefined;
        const parsedStroke = el.stroke ? parseColorToPdf(el.stroke) : undefined;
        const fillCol = parsedFill?.color;
        const strokeCol = parsedStroke?.color;
        const sw = strokeCol ? el.strokeWidth ?? 1.5 : 0;
        if (fillCol || strokeCol) {
          page.drawRectangle({
            x,
            y: yTop - h,
            width: w,
            height: h,
            color: fillCol,
            borderColor: strokeCol,
            borderWidth: sw,
            opacity: fillCol ? (parsedFill?.alpha ?? 1) * opacity : 0,
            borderOpacity: strokeCol ? (parsedStroke?.alpha ?? 1) * opacity : 0,
          });
        }
      }

      if ((el.type === "text" || el.type === "shape") && el.content && el.content.trim()) {
        const pad = el.padding ?? (el.fill || el.stroke ? 8 : 2);
        const fontSize = (el.fontSize || (el.type === "shape" ? 16 : 20)) * 0.85;
        const isBold =
          el.fontWeight === "bold" ||
          el.fontWeight === "extrabold" ||
          el.fontWeight === "semibold";
        const font = isBold
          ? el.italic
            ? fontBoldOblique
            : fontBold
          : el.italic
          ? fontOblique
          : fontRegular;
        const col = hexToRgb(el.color || slide.textColor || "#1C1917");
        const rawText =
          el.textTransform === "uppercase"
            ? el.content.toUpperCase()
            : el.textTransform === "lowercase"
            ? el.content.toLowerCase()
            : el.content;
        const rawLines = sanitizePdfText(rawText).split("\n");
        const availW = Math.max(20, w - pad * 2);
        const lineStep = fontSize * (el.lineHeight ?? 1.35);

        const wrapped: string[] = [];
        for (const para of rawLines) {
          const words = para.split(" ");
          let line = "";
          for (const word of words) {
            const test = line ? `${line} ${word}` : word;
            if (font.widthOfTextAtSize(test, fontSize) > availW && line) {
              wrapped.push(line);
              line = word;
            } else {
              line = test;
            }
          }
          wrapped.push(line);
        }

        const totalH = wrapped.length * lineStep;
        let curY = yTop - pad - fontSize;
        if (el.verticalAlign === "middle" || (el.type === "shape" && !el.verticalAlign)) {
          curY = yTop - (h - totalH) / 2 - fontSize * 0.85;
        } else if (el.verticalAlign === "bottom") {
          curY = yTop - h + pad + totalH - fontSize;
        }

        const align = el.align || (el.type === "shape" ? "center" : "left");
        for (const ln of wrapped) {
          if (ln) {
            const lw = font.widthOfTextAtSize(ln, fontSize);
            const lx =
              align === "center"
                ? x + (w - lw) / 2
                : align === "right"
                ? x + w - pad - lw
                : x + pad;
            page.drawText(ln, { x: lx, y: curY, size: fontSize, font, color: col, opacity });
          }
          curY -= lineStep;
        }
      }
    }
  }

  return pdfDoc.save();
}

function isPngBytes(b: Uint8Array): boolean {
  return b.byteLength >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
}

function isJpegBytes(b: Uint8Array): boolean {
  return b.byteLength >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

async function rasterizeDataUrlToPngBytes(dataUrl: string): Promise<Uint8Array | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const natW = Math.max(1, img.naturalWidth || 800);
        const natH = Math.max(1, img.naturalHeight || 600);
        const scale = Math.min(1, 2400 / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const parsed = dataUrlToBytes(canvas.toDataURL("image/png"));
        resolve(parsed?.bytes ?? null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function resolveProjectFileRawBytes(
  file: MoonLatexProjectFile
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  if (file.blobKey) {
    const rec = await loadLatexAssetBytes(file.blobKey);
    if (rec && rec.bytes.byteLength > 0) return rec;
  }
  if (file.dataUrl) {
    const parsed = dataUrlToBytes(file.dataUrl);
    if (parsed && parsed.bytes.byteLength > 0) return parsed;
  }
  if (getFileExtension(file.path) === "svg" && file.textContent) {
    return {
      bytes: new TextEncoder().encode(file.textContent),
      mimeType: "image/svg+xml",
    };
  }
  return null;
}

export async function exportMoonLatexToPdf(
  title: string,
  latexData: MoonLatexData
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const isA4 = latexData.paperSize === "a4";
  const pageW = isA4 ? 595 : 612;
  const pageH = isA4 ? 842 : 792;
  const margin = 64;
  const maxW = pageW - margin * 2;
  const ink = rgb(0.08, 0.09, 0.12);
  const accent = rgb(0.05, 0.46, 0.43);
  const muted = rgb(0.4, 0.44, 0.5);
  const projectFiles = latexData.files ?? [];

  let pageNum = 0;
  let page: PDFPage = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;

  const initPage = (pg: PDFPage) => {
    pageNum++;
    pg.drawText(`${pageNum}`, {
      x: pageW / 2 - 4,
      y: 28,
      size: 9.5,
      font: fontRegular,
      color: muted,
    });
  };
  initPage(page);

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageW, pageH]);
      initPage(page);
      y = pageH - margin;
    }
  };

  const src = latexData.source || "";
  const readBalancedBracesPdf = (
    input: string,
    openPos: number
  ): { value: string; nextPos: number } | null => {
    if (input[openPos] !== "{") return null;
    let depth = 1;
    let i = openPos + 1;
    while (i < input.length && depth > 0) {
      if (input[i] === "\\") {
        i += 2;
        continue;
      }
      if (input[i] === "{") depth++;
      else if (input[i] === "}") depth--;
      i++;
    }
    if (depth !== 0) return null;
    return { value: input.slice(openPos + 1, i - 1), nextPos: i };
  };

  const stripLatexCommentsPdf = (input: string): string => {
    let verbatimEnv: string | null = null;
    return input
      .split(/\r?\n/)
      .map((line) => {
        if (verbatimEnv) {
          const endRx = new RegExp(`\\\\end\\{${verbatimEnv.replace("*", "\\*")}\\}`);
          if (endRx.test(line)) verbatimEnv = null;
          return line;
        }
        let uncommented = line;
        for (let i = 0; i < line.length; i++) {
          if (line[i] === "%") {
            let bs = 0;
            for (let k = i - 1; k >= 0 && line[k] === "\\"; k--) bs++;
            if (bs % 2 === 0) {
              uncommented = line.slice(0, i);
              break;
            }
          }
        }
        const vb = /\\begin\{(verbatim\*?|lstlisting|minted)\}/.exec(uncommented);
        if (vb) {
          const env = vb[1];
          const endRx = new RegExp(`\\\\end\\{${env.replace("*", "\\*")}\\}`);
          if (!endRx.test(uncommented.slice(vb.index + vb[0].length))) {
            verbatimEnv = env;
          }
        }
        return uncommented;
      })
      .join("\n");
  };

  const expandPdfInputs = (
    input: string,
    stack = new Set<string>(),
    depth = 0
  ): string => {
    if (projectFiles.length === 0 || depth > 8) return input;
    let out = "";
    let i = 0;
    while (i < input.length) {
      if (input.startsWith("\\begin{", i)) {
        const vb = /^\\begin\{(verbatim\*?|lstlisting|minted)\}/.exec(input.slice(i));
        if (vb) {
          const endTag = `\\end{${vb[1]}}`;
          const endIdx = input.indexOf(endTag, i + vb[0].length);
          if (endIdx >= 0) {
            out += input.slice(i, endIdx + endTag.length);
            i = endIdx + endTag.length;
            continue;
          }
        }
      }
      if (input[i] === "\\") {
        let bs = 0;
        for (let k = i - 1; k >= 0 && input[k] === "\\"; k--) bs++;
        if (bs % 2 === 0) {
          const m = /^\\(input|include|subfile)(?![a-zA-Z])\s*\{([^}]+)\}/.exec(input.slice(i));
          if (m) {
            const cmd = m[1];
            const target = resolveProjectFile(m[2].trim(), projectFiles, {
              defaultExts: [".tex", ".latex", ".ltx"],
            });
            if (target && target.textContent !== undefined) {
              const key = normalizeProjectPath(target.path).toLowerCase();
              if (!stack.has(key)) {
                const nextStack = new Set(stack);
                nextStack.add(key);
                let subClean = stripLatexCommentsPdf(target.textContent);
                if (cmd === "subfile") {
                  const bIdx = subClean.indexOf("\\begin{document}");
                  const eIdx = subClean.lastIndexOf("\\end{document}");
                  if (bIdx >= 0) {
                    subClean = subClean.slice(
                      bIdx + "\\begin{document}".length,
                      eIdx > bIdx ? eIdx : undefined
                    );
                  }
                }
                const expanded = expandPdfInputs(subClean, nextStack, depth + 1);
                out += cmd === "include" ? `\n\\clearpage\n${expanded}\n\\clearpage\n` : `\n${expanded}\n`;
              }
              i += m[0].length;
              continue;
            }
          }
        }
      }
      out += input[i++];
    }
    return out;
  };

  const cleanSrc = expandPdfInputs(stripLatexCommentsPdf(src));
  const graphicsPaths = extractGraphicsPaths(cleanSrc);

  const beginDocIdxCheck = cleanSrc.indexOf("\\begin{document}");
  const endDocIdxCheck = cleanSrc.lastIndexOf("\\end{document}");
  const preambleCheck = beginDocIdxCheck >= 0 ? cleanSrc.slice(0, beginDocIdxCheck) : cleanSrc;
  const beamerCfg = parseBeamerConfig(preambleCheck, cleanSrc);

  // Collect BibTeX entries from attached .bib files
  const allBibEntries: BibEntry[] = [];
  const bibKeyNums = new Map<string, number>();
  let bibSeq = 0;
  for (const pf of projectFiles) {
    if (pf.kind !== "bib" || !pf.textContent) continue;
    for (const entry of parseBibTeX(pf.textContent)) {
      if (!bibKeyNums.has(entry.key)) {
        bibSeq++;
        bibKeyNums.set(entry.key, bibSeq);
        allBibEntries.push(entry);
      }
    }
  }
  const PDF_THANKS_SYMBOLS = ["*", "†", "‡", "§", "¶", "||", "**", "††", "‡‡"];
  const getThanksMark = (n: number) =>
    n >= 1 && n <= PDF_THANKS_SYMBOLS.length ? PDF_THANKS_SYMBOLS[n - 1] : String(n);

  let thanksCount = 0;
  let footnoteCount = 0;
  const pageFootnotes: Array<{ mark: string; text: string }> = [];

  const stripInlineLatex = (s: string) =>
    sanitizePdfText(
      s
        .replace(/\\%/g, "%")
        .replace(/\\&/g, "&")
        .replace(/\\_/g, "_")
        .replace(/\\#/g, "#")
        .replace(/\\\$/g, "$")
        .replace(/\\(?:only|uncover|visible|onslide|action)\*?\s*(?:<[^>]*>)?\s*\{([^}]*)\}/g, "$1")
        .replace(/\\alt\s*(?:<[^>]*>)?\s*\{([^}]*)\}\s*\{[^}]*\}/g, "$1")
        .replace(/\\temporal\s*(?:<[^>]*>)?\s*\{[^}]*\}\s*\{([^}]*)\}\s*\{[^}]*\}/g, "$1")
        .replace(/\\note(?:\[[^\]]*\])?(?:<[^>]*>)?\{[^}]*\}/g, "")
        .replace(/\\pause(?:\[[^\]]*\])?/g, "")
        .replace(/\\inst\{([^}]*)\}/g, "[$1]")
        .replace(/\\(?:alert|structure)(?:<[^>]*>)?\{([^}]*)\}/g, "$1")
        .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, "$1")
        .replace(/\\url\{([^}]*)\}/g, "$1")
        .replace(/\\textbf(?:<[^>]*>)?\{([^}]*)\}/g, "$1")
        .replace(/\\textit(?:<[^>]*>)?\{([^}]*)\}/g, "$1")
        .replace(/\\emph(?:<[^>]*>)?\{([^}]*)\}/g, "$1")
        .replace(/\\texttt(?:<[^>]*>)?\{([^}]*)\}/g, "$1")
        .replace(/\\underline(?:<[^>]*>)?\{([^}]*)\}/g, "$1")
        .replace(/\\textcolor(?:<[^>]*>)?\{[^}]*\}\{([^}]*)\}/g, "$1")
        .replace(/\\(?:cite[pt]?|parencite|textcite|autocite)(?:\[[^\]]*\])?\{([^}]*)\}/g, (_, keys: string) => {
          const resolved = keys
            .split(",")
            .map((k) => String(bibKeyNums.get(k.trim()) ?? k.trim()))
            .join(", ");
          return `[${resolved}]`;
        })
        .replace(/\\ref\{([^}]*)\}/g, "[$1]")
        .replace(/\\eqref\{([^}]*)\}/g, "($1)")
        .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1)/($2)")
        .replace(/\\sqrt\{([^}]*)\}/g, "sqrt($1)")
        .replace(/\\(alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|infty|pm|times|cdot|leq|geq|neq|approx|sum|int|to|implies)/g, "$1")
        .replace(/\\\\(?:\[[^\]]*\])?/g, " ")
        .replace(/\\[a-zA-Z]+\*?(?:<[^>]*>)?(?:\[[^\]]*\])?/g, " ")
        .replace(/[{}]/g, "")
        .replace(/\s+/g, " ")
        .trim()
    );

  // Dedicated landscape Beamer presentation PDF export
  if (beamerCfg.isBeamer) {
    const beamerDoc = await PDFDocument.create();
    beamerDoc.setTitle(title);
    const useSerif = beamerCfg.fontTheme.includes("serif") && !beamerCfg.fontTheme.includes("structure");
    const bRegular = await beamerDoc.embedFont(
      useSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica
    );
    const bBold = await beamerDoc.embedFont(
      useSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
    );
    const bItalic = await beamerDoc.embedFont(
      useSerif ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique
    );
    const bMono = await beamerDoc.embedFont(StandardFonts.Courier);

    const slideW = beamerCfg.aspectRatio.pdfWidthPt;
    const slideH = beamerCfg.aspectRatio.pdfHeightPt;
    const padX = 40;
    const contentMaxW = slideW - padX * 2;
    const pal = beamerCfg.palette;

    const hexToRgbPdf = (hex: string, fallback: ReturnType<typeof rgb>): ReturnType<typeof rgb> => {
      const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
      if (!m) return fallback;
      const n = Number.parseInt(m[1], 16);
      return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    };

    const colPrimary = hexToRgbPdf(pal.primary, rgb(0.15, 0.26, 0.55));
    const colAccent = hexToRgbPdf(pal.accent, colPrimary);
    const colCanvas = hexToRgbPdf(pal.canvasBg, rgb(1, 1, 1));
    const colText = hexToRgbPdf(pal.textColor, rgb(0.08, 0.09, 0.12));
    const colMuted = hexToRgbPdf(pal.mutedColor, rgb(0.35, 0.4, 0.48));
    const colFtBg = pal.frameTitleBg === "transparent" ? null : hexToRgbPdf(pal.frameTitleBg, colPrimary);
    const colFtFg = hexToRgbPdf(pal.frameTitleFg, colFtBg ? rgb(1, 1, 1) : colPrimary);
    const colAlert = hexToRgbPdf(pal.alertColor, rgb(0.72, 0.11, 0.11));
    const colExample = hexToRgbPdf(pal.exampleColor, rgb(0.08, 0.5, 0.24));
    const colFootBg = pal.footlineBg === "transparent" ? null : hexToRgbPdf(pal.footlineBg, colPrimary);
    const colFootFg = hexToRgbPdf(pal.footlineFg, colFootBg ? rgb(1, 1, 1) : colMuted);

    const extractMetaPdf = (cmd: string): { value: string; short: string } => {
      const rx = new RegExp(`\\\\${cmd}(?![a-zA-Z])`, "g");
      let m: RegExpExecArray | null;
      let lastVal = "";
      let lastShort = "";
      while ((m = rx.exec(cleanSrc)) !== null) {
        const before = cleanSrc.slice(Math.max(0, m.index - 40), m.index);
        if (/\\(?:re|provide)?(?:new)?command\*?\s*\{?\s*$/.test(before)) continue;
        let cur = m.index + m[0].length;
        while (cur < cleanSrc.length && /\s/.test(cleanSrc[cur])) cur++;
        let sh = "";
        if (cleanSrc[cur] === "[") {
          const cb = cleanSrc.indexOf("]", cur);
          if (cb > cur) {
            sh = cleanSrc.slice(cur + 1, cb).trim();
            cur = cb + 1;
            while (cur < cleanSrc.length && /\s/.test(cleanSrc[cur])) cur++;
          }
        }
        const grp = readBalancedBracesPdf(cleanSrc, cur);
        if (grp) {
          lastVal = grp.value.trim();
          lastShort = sh || lastVal;
          rx.lastIndex = grp.nextPos;
        }
      }
      return { value: lastVal, short: lastShort };
    };

    const bTitle = extractMetaPdf("title");
    const bSub = extractMetaPdf("subtitle");
    const bAuthor = extractMetaPdf("author");
    const bInst = extractMetaPdf("institute");
    const bDate = extractMetaPdf("date");
    const resolvedBDate = bDate.value
      ? bDate.value.replace(/\\today\b/g, new Date().toLocaleDateString())
      : new Date().toLocaleDateString();

    const bBody =
      beginDocIdxCheck >= 0
        ? cleanSrc.slice(
            beginDocIdxCheck + "\\begin{document}".length,
            endDocIdxCheck > beginDocIdxCheck ? endDocIdxCheck : undefined
          )
        : cleanSrc;

    interface PdfBeamerSlide {
      rawInner: string;
      sectionTitle: string;
      sectionIdx: number;
    }
    const slides: PdfBeamerSlide[] = [];
    const beamerSecList: Array<{ index: number; title: string }> = [];
    let curSecIdx = 0;
    let curSecTitle = "";

    let scan = 0;
    while (scan < bBody.length) {
      if (bBody.startsWith("\\begin{frame}", scan)) {
        const startInner = scan + "\\begin{frame}".length;
        let depth = 1;
        let p = startInner;
        while (p < bBody.length && depth > 0) {
          if (bBody.startsWith("\\begin{frame}", p)) {
            depth++;
            p += "\\begin{frame}".length;
            continue;
          }
          if (bBody.startsWith("\\end{frame}", p)) {
            depth--;
            if (depth === 0) break;
            p += "\\end{frame}".length;
            continue;
          }
          p++;
        }
        slides.push({
          rawInner: bBody.slice(startInner, p),
          sectionTitle: curSecTitle,
          sectionIdx: curSecIdx,
        });
        scan = p < bBody.length ? p + "\\end{frame}".length : bBody.length;
        continue;
      }
      if (bBody[scan] === "\\") {
        const secM = /^\\section\*?(?:\s*\[[^\]]*\])?\s*\{/.exec(bBody.slice(scan));
        if (secM) {
          const grp = readBalancedBracesPdf(bBody, scan + secM[0].length - 1);
          if (grp) {
            curSecIdx++;
            curSecTitle = stripInlineLatex(grp.value);
            beamerSecList.push({ index: curSecIdx, title: curSecTitle });
            scan = grp.nextPos;
            continue;
          }
        }
        const frM = /^\\frame(?![a-zA-Z])/.exec(bBody.slice(scan));
        if (frM) {
          let cur = scan + frM[0].length;
          let synth = "";
          for (let k = 0; k < 2; k++) {
            while (cur < bBody.length && (bBody[cur] === " " || bBody[cur] === "\t")) cur++;
            const ov = readBeamerOverlay(bBody, cur);
            if (ov) {
              synth += `<${ov.spec}>`;
              cur = ov.nextPos;
            } else if (bBody[cur] === "[") {
              const cb = bBody.indexOf("]", cur);
              if (cb > cur) {
                synth += bBody.slice(cur, cb + 1);
                cur = cb + 1;
              }
            }
          }
          while (cur < bBody.length && /\s/.test(bBody[cur])) cur++;
          const grp = readBalancedBracesPdf(bBody, cur);
          if (grp) {
            slides.push({
              rawInner: `${synth}\n${grp.value}`,
              sectionTitle: curSecTitle,
              sectionIdx: curSecIdx,
            });
            scan = grp.nextPos;
            continue;
          }
        }
      }
      scan++;
    }

    if (slides.length === 0) {
      slides.push({ rawInner: "\\titlepage", sectionTitle: "", sectionIdx: 0 });
    }

    const totalSlides = slides.length;
    const wrapLines = (text: string, size: number, font: PDFFont, widthLimit: number): string[] => {
      if (!text) return [];
      const words = text.split(/\s+/);
      let cur = "";
      const outL: string[] = [];
      for (const w of words) {
        const cand = cur ? `${cur} ${w}` : w;
        if (font.widthOfTextAtSize(cand, size) > widthLimit && cur) {
          outL.push(cur);
          cur = w;
        } else {
          cur = cand;
        }
      }
      if (cur) outL.push(cur);
      return outL;
    };

    for (let sIdx = 0; sIdx < slides.length; sIdx++) {
      const sl = slides[sIdx];
      const hdr = parseBeamerFrameHeader(sl.rawInner, beamerCfg.defaultVAlign);
      const pg = beamerDoc.addPage([slideW, slideH]);
      pg.drawRectangle({ x: 0, y: 0, width: slideW, height: slideH, color: colCanvas });

      let sy = slideH - 28;
      const footH = !hdr.isPlain && beamerCfg.showFootline ? 24 : 14;
      const minY = footH + 14;

      if (hdr.title || hdr.subtitle) {
        const barH = hdr.subtitle ? 58 : 44;
        if (colFtBg) {
          pg.drawRectangle({ x: 0, y: slideH - barH, width: slideW, height: barH, color: colFtBg });
        } else {
          pg.drawLine({
            start: { x: padX, y: slideH - barH },
            end: { x: slideW - padX, y: slideH - barH },
            thickness: 1,
            color: colPrimary,
            opacity: 0.3,
          });
        }
        if (hdr.title) {
          pg.drawText(stripInlineLatex(hdr.title).slice(0, 90), {
            x: padX,
            y: slideH - 28,
            size: 17,
            font: bBold,
            color: colFtFg,
          });
        }
        if (hdr.subtitle) {
          pg.drawText(stripInlineLatex(hdr.subtitle).slice(0, 110), {
            x: padX,
            y: slideH - 46,
            size: 10.5,
            font: bRegular,
            color: colFtFg,
            opacity: 0.85,
          });
        }
        if (beamerCfg.showProgressBar && !hdr.isPlain) {
          const pct = Math.max(0.05, (sIdx + 1) / totalSlides);
          pg.drawRectangle({
            x: 0,
            y: slideH - barH - 2.5,
            width: slideW * pct,
            height: 2.5,
            color: colAccent,
          });
        }
        sy = slideH - barH - 20;
      }

      const drawSlideText = (
        text: string,
        size: number,
        font: PDFFont,
        color: ReturnType<typeof rgb>,
        indent = 0
      ) => {
        const wrapped = wrapLines(text, size, font, contentMaxW - indent);
        const lh = size * 1.45;
        for (const ln of wrapped) {
          if (sy - lh < minY) return;
          pg.drawText(ln, { x: padX + indent, y: sy - size, size, font, color });
          sy -= lh;
        }
      };

      const bodyLines = hdr.body.split(/\r?\n/);
      let inSlideMath = false;
      let inSlideCode = false;
      let activeBlockColor: ReturnType<typeof rgb> | null = null;

      for (const rawLine of bodyLines) {
        const t = rawLine.trim();
        if (!t) {
          sy -= 5;
          continue;
        }
        if (/^\\(titlepage|maketitle)\b/.test(t)) {
          const cardH = bSub.value ? 86 : 64;
          const cardY = slideH * 0.56;
          if (pal.titleCardBg !== "transparent") {
            pg.drawRectangle({
              x: padX,
              y: cardY,
              width: contentMaxW,
              height: cardH,
              color: hexToRgbPdf(pal.titleCardBg, colPrimary),
            });
          } else {
            pg.drawLine({
              start: { x: padX, y: cardY },
              end: { x: slideW - padX, y: cardY },
              thickness: 2,
              color: colAccent,
            });
          }
          const cardFg = hexToRgbPdf(pal.titleCardFg, pal.titleCardBg === "transparent" ? colPrimary : rgb(1, 1, 1));
          const tLines = wrapLines(stripInlineLatex(bTitle.value || title), 19, bBold, contentMaxW - 28);
          let ty = cardY + cardH - 26;
          for (const tl of tLines.slice(0, 2)) {
            const tw = bBold.widthOfTextAtSize(tl, 19);
            const tx = pal.layoutStyle === "metropolis" ? padX : Math.max(padX + 12, (slideW - tw) / 2);
            pg.drawText(tl, { x: tx, y: ty, size: 19, font: bBold, color: cardFg });
            ty -= 23;
          }
          if (bSub.value) {
            const subStr = stripInlineLatex(bSub.value);
            const sw = bRegular.widthOfTextAtSize(subStr, 11.5);
            const sx = pal.layoutStyle === "metropolis" ? padX : Math.max(padX + 12, (slideW - sw) / 2);
            pg.drawText(subStr.slice(0, 95), { x: sx, y: cardY + 14, size: 11.5, font: bRegular, color: cardFg });
          }
          let metaY = cardY - 26;
          if (bAuthor.value) {
            const aStr = stripInlineLatex(bAuthor.value.replace(/\\and(?![a-zA-Z])/g, "  ·  "));
            const aw = bBold.widthOfTextAtSize(aStr, 12);
            const ax = pal.layoutStyle === "metropolis" ? padX : Math.max(padX, (slideW - aw) / 2);
            pg.drawText(aStr.slice(0, 100), { x: ax, y: metaY, size: 12, font: bBold, color: colText });
            metaY -= 20;
          }
          if (bInst.value) {
            const iStr = stripInlineLatex(bInst.value.replace(/\\and(?![a-zA-Z])/g, "  ·  "));
            const iw = bRegular.widthOfTextAtSize(iStr, 10.5);
            const ix = pal.layoutStyle === "metropolis" ? padX : Math.max(padX, (slideW - iw) / 2);
            pg.drawText(iStr.slice(0, 105), { x: ix, y: metaY, size: 10.5, font: bRegular, color: colMuted });
            metaY -= 18;
          }
          if (resolvedBDate) {
            const dStr = stripInlineLatex(resolvedBDate);
            const dw = bItalic.widthOfTextAtSize(dStr, 10);
            const dx = pal.layoutStyle === "metropolis" ? padX : Math.max(padX, (slideW - dw) / 2);
            pg.drawText(dStr.slice(0, 80), { x: dx, y: metaY, size: 10, font: bItalic, color: colMuted });
          }
          continue;
        }
        if (/^\\sectionpage\b/.test(t)) {
          const secLbl = sl.sectionIdx > 0 ? `SECTION ${sl.sectionIdx}` : "SECTION";
          const secName = sl.sectionTitle || stripInlineLatex(bTitle.value);
          pg.drawText(secLbl, {
            x: Math.max(padX, (slideW - bBold.widthOfTextAtSize(secLbl, 10)) / 2),
            y: slideH * 0.56,
            size: 10,
            font: bBold,
            color: colAccent,
          });
          pg.drawText(secName.slice(0, 80), {
            x: Math.max(padX, (slideW - bBold.widthOfTextAtSize(secName.slice(0, 80), 20)) / 2),
            y: slideH * 0.56 - 28,
            size: 20,
            font: bBold,
            color: colText,
          });
          continue;
        }
        if (/^\\tableofcontents\b/.test(t)) {
          for (const sec of beamerSecList) {
            drawSlideText(`${sec.index}.  ${sec.title}`, 12.5, bBold, colPrimary, 12);
            sy -= 4;
          }
          continue;
        }
        if (/^\\begin\{(verbatim\*?|lstlisting|minted)\}/.test(t)) {
          inSlideCode = true;
          continue;
        }
        if (/^\\end\{(verbatim\*?|lstlisting|minted)\}/.test(t)) {
          inSlideCode = false;
          sy -= 4;
          continue;
        }
        if (inSlideCode) {
          drawSlideText(sanitizePdfText(rawLine) || " ", 9.5, bMono, colText, 12);
          continue;
        }
        if (/^\\begin\{(equation|align|gather)\*?\}/.test(t) || t === "\\[" || (t === "$$" && !inSlideMath)) {
          inSlideMath = true;
          continue;
        }
        if (/^\\end\{(equation|align|gather)\*?\}/.test(t) || t === "\\]" || t === "$$") {
          inSlideMath = false;
          sy -= 4;
          continue;
        }
        if (inSlideMath) {
          drawSlideText(stripInlineLatex(t), 11, bMono, colPrimary, 18);
          continue;
        }
        const blkStart = /^\\begin\{(block|alertblock|exampleblock)\}(?:<[^>]*>)?\s*\{([^}]*)\}/.exec(t);
        if (blkStart) {
          activeBlockColor =
            blkStart[1] === "alertblock"
              ? colAlert
              : blkStart[1] === "exampleblock"
              ? colExample
              : colPrimary;
          sy -= 4;
          if (blkStart[2].trim()) {
            drawSlideText(stripInlineLatex(blkStart[2]), 11.5, bBold, activeBlockColor, 10);
          }
          continue;
        }
        if (/^\\end\{(block|alertblock|exampleblock)\}/.test(t)) {
          activeBlockColor = null;
          sy -= 6;
          continue;
        }
        if (/^\\(begin|end)\{/.test(t) || /^\\(pause|centering|vfill|hfill|column\b)/.test(t)) {
          continue;
        }
        const imgSlideM = /\\includegraphics\*?(?:<[^>]*>)?(?:\[([^\]]*)\])?\s*\{([^}]+)\}/.exec(t);
        if (imgSlideM) {
          const imgFile = resolveProjectFile(imgSlideM[2].trim(), projectFiles, {
            searchDirs: graphicsPaths,
            defaultExts: [".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".pdf", ".bmp", ".avif"],
          });
          if (imgFile) {
            const rawRec = await resolveProjectFileRawBytes(imgFile);
            if (rawRec) {
              try {
                let emb = null;
                if (isPngBytes(rawRec.bytes)) emb = await beamerDoc.embedPng(rawRec.bytes);
                else if (isJpegBytes(rawRec.bytes)) emb = await beamerDoc.embedJpg(rawRec.bytes);
                else {
                  const dUrl =
                    getFileExtension(imgFile.path) === "svg" && imgFile.textContent
                      ? svgTextToSafeDataUrl(imgFile.textContent)
                      : bytesToDataUrl(rawRec.bytes, rawRec.mimeType);
                  const pngB = await rasterizeDataUrlToPngBytes(dUrl);
                  if (pngB && isPngBytes(pngB)) emb = await beamerDoc.embedPng(pngB);
                }
                if (emb) {
                  const imgOpts = parseIncludeGraphicsOptions(imgSlideM[1] || "");
                  const availH = Math.max(48, sy - minY - 8);
                  let dw = imgOpts.widthFraction ? contentMaxW * imgOpts.widthFraction : contentMaxW * 0.65;
                  let dh = (dw / Math.max(1, emb.width)) * Math.max(1, emb.height);
                  if (dh > availH) {
                    const s = availH / dh;
                    dw *= s;
                    dh *= s;
                  }
                  pg.drawImage(emb, { x: (slideW - dw) / 2, y: sy - dh, width: dw, height: dh });
                  sy -= dh + 8;
                  continue;
                }
              } catch {
                // fallback to label
              }
            }
          }
          drawSlideText(`[Image: ${sanitizePdfText(imgSlideM[2].trim())}]`, 10, bItalic, colMuted, 10);
          continue;
        }
        if (/^\\item(?![a-zA-Z])/.test(t)) {
          const rest = t.replace(/^\\item(?:\s*<[^>]*>)?(?:\s*\[[^\]]*\])?(?:\s*<[^>]*>)?\s*/, "");
          const cleanItem = stripInlineLatex(rest);
          if (cleanItem) {
            drawSlideText(`•  ${cleanItem}`, 11.5, bRegular, colText, activeBlockColor ? 20 : 12);
          }
          continue;
        }
        const cleanLine = stripInlineLatex(t);
        if (cleanLine) {
          drawSlideText(cleanLine, 11.5, bRegular, colText, activeBlockColor ? 10 : 0);
        }
      }

      if (!hdr.isPlain && beamerCfg.showFootline) {
        if (colFootBg) {
          pg.drawRectangle({ x: 0, y: 0, width: slideW, height: 22, color: colFootBg });
        }
        const fLeft = stripInlineLatex(bAuthor.short.replace(/\\and(?![a-zA-Z])/g, ", ")).slice(0, 42);
        const fMid = stripInlineLatex(bTitle.short).slice(0, 48);
        const fRight = hdr.noFrameNumbering ? "" : `${sIdx + 1} / ${totalSlides}`;
        if (!beamerCfg.minimalFootline && fLeft) {
          pg.drawText(fLeft, { x: 18, y: 7, size: 8.5, font: bRegular, color: colFootFg });
        }
        if (fMid) {
          const mw = bRegular.widthOfTextAtSize(fMid, 8.5);
          const mx = beamerCfg.minimalFootline ? 20 : Math.max(18, (slideW - mw) / 2);
          pg.drawText(fMid, { x: mx, y: 7, size: 8.5, font: bRegular, color: colFootFg });
        }
        if (fRight) {
          const rw = bBold.widthOfTextAtSize(fRight, 8.5);
          pg.drawText(fRight, { x: slideW - rw - 18, y: 7, size: 8.5, font: bBold, color: colFootFg });
        }
      }
    }

    return beamerDoc.save();
  }

  const extractNotes = (raw: string, inTitleBlock: boolean): string => {
    let out = "";
    let i = 0;
    while (i < raw.length) {
      if (raw[i] === "\\") {
        const cm = /^\\(thanks|footnote|footnotemark|footnotetext)(?![a-zA-Z])/.exec(raw.slice(i));
        if (cm) {
          const cmd = cm[1];
          let cursor = i + cm[0].length;
          while (cursor < raw.length && /\s/.test(raw[cursor])) cursor++;
          let optNum: number | null = null;
          if (cmd !== "thanks" && raw[cursor] === "[") {
            const cb = raw.indexOf("]", cursor);
            if (cb > cursor) {
              const parsed = parseInt(raw.slice(cursor + 1, cb).trim(), 10);
              if (Number.isFinite(parsed) && parsed > 0) optNum = parsed;
              cursor = cb + 1;
              while (cursor < raw.length && /\s/.test(raw[cursor])) cursor++;
            }
          }
          if (cmd === "footnotemark") {
            if (inTitleBlock) {
              const idx = optNum ?? ++thanksCount;
              out += getThanksMark(idx);
            } else {
              const idx = optNum ?? ++footnoteCount;
              out += `[${idx}]`;
            }
            i = cursor;
            continue;
          }
          const grp = readBalancedBracesPdf(raw, cursor);
          if (grp) {
            const noteText = stripInlineLatex(grp.value);
            if (cmd === "thanks") {
              thanksCount++;
              const mark = getThanksMark(thanksCount);
              if (noteText) pageFootnotes.push({ mark, text: noteText });
              out += mark;
            } else if (cmd === "footnote") {
              const num = optNum ?? ++footnoteCount;
              if (noteText) pageFootnotes.push({ mark: `${num}.`, text: noteText });
              out += `[${num}]`;
            } else if (cmd === "footnotetext") {
              const num = optNum ?? (footnoteCount > 0 ? footnoteCount : ++footnoteCount);
              if (noteText) pageFootnotes.push({ mark: `${num}.`, text: noteText });
            }
            i = grp.nextPos;
            continue;
          }
        }
      }
      out += raw[i];
      i++;
    }
    return out;
  };

  const extractAllMetaPdf = (cmd: string): string[] => {
    const out: string[] = [];
    const rx = new RegExp(`\\\\${cmd}(?![a-zA-Z])\\s*(?:\\[[^\\]]*\\])?\\s*\\{`, "g");
    let m: RegExpExecArray | null;
    while ((m = rx.exec(cleanSrc)) !== null) {
      const before = cleanSrc.slice(Math.max(0, m.index - 40), m.index);
      if (/\\(?:re|provide)?(?:new)?command\*?\s*\{?\s*$/.test(before)) continue;
      const grp = readBalancedBracesPdf(cleanSrc, m.index + m[0].length - 1);
      if (grp) {
        out.push(grp.value.trim());
        rx.lastIndex = grp.nextPos;
      }
    }
    return out;
  };

  const drawCenteredWrapped = (
    text: string,
    size: number,
    font: PDFFont,
    color: ReturnType<typeof rgb>,
    lineSpacing = 1.35
  ) => {
    if (!text) return;
    const words = text.split(/\s+/);
    let cur = "";
    const outLines: string[] = [];
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(cand, size) > maxW && cur) {
        outLines.push(cur);
        cur = w;
      } else {
        cur = cand;
      }
    }
    if (cur) outLines.push(cur);
    const lh = size * lineSpacing;
    for (const ln of outLines) {
      ensureSpace(lh);
      const lw = font.widthOfTextAtSize(ln, size);
      page.drawText(ln, {
        x: Math.max(margin, (pageW - lw) / 2),
        y: y - size,
        size,
        font,
        color,
      });
      y -= lh;
    }
  };

  const titles = extractAllMetaPdf("title");
  const titleVal = titles.length > 0 ? titles[titles.length - 1] : "";
  const authorVal = extractAllMetaPdf("author").filter(Boolean).join(" \\and ");
  const dates = extractAllMetaPdf("date");
  const dateVal = dates.length > 0 ? dates[dates.length - 1] : null;

  if (titleVal) {
    const tStr = stripInlineLatex(extractNotes(titleVal, true));
    drawCenteredWrapped(tStr, 20, fontBold, ink, 1.3);
    y -= 6;
    if (authorVal) {
      const aStr = stripInlineLatex(
        extractNotes(authorVal, true).replace(/\\and(?![a-zA-Z])/g, "  ·  ")
      );
      drawCenteredWrapped(aStr, 11.5, fontRegular, muted, 1.4);
      y -= 4;
    }
    const resolvedDate =
      dateVal === null
        ? new Date().toLocaleDateString()
        : dateVal.replace(/\\today\b/g, new Date().toLocaleDateString());
    if (resolvedDate.trim()) {
      const dStr = stripInlineLatex(extractNotes(resolvedDate, true));
      drawCenteredWrapped(dStr, 10, fontItalic, muted, 1.4);
      y -= 6;
    }
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageW - margin, y },
      thickness: 0.75,
      color: accent,
      opacity: 0.45,
    });
    y -= 18;
  }

  const beginDocIdx = cleanSrc.indexOf("\\begin{document}");
  const endDocIdx = cleanSrc.lastIndexOf("\\end{document}");
  const preamble = beginDocIdx >= 0 ? cleanSrc.slice(0, beginDocIdx) : "";
  const body =
    beginDocIdx >= 0
      ? cleanSrc.slice(
          beginDocIdx + "\\begin{document}".length,
          endDocIdx > beginDocIdx ? endDocIdx : undefined
        )
      : cleanSrc;
  const lines = body.split(/\r?\n/);

  let secNum = 0;
  let subSecNum = 0;
  let subSubSecNum = 0;
  let figNum = 0;
  let tblNum = 0;
  let activeFloatKind: "figure" | "table" | null = null;
  let inMathBlock = false;
  let inCodeBlock = false;

  const drawEmbeddedProjectGraphic = async (rawOpt: string, rawPath: string) => {
    const file = resolveProjectFile(rawPath.trim(), projectFiles, {
      searchDirs: graphicsPaths,
      defaultExts: [".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".pdf", ".bmp", ".avif"],
    });
    if (!file) {
      drawCenteredWrapped(`[Missing figure: ${sanitizePdfText(rawPath.trim())}]`, 9.5, fontItalic, muted);
      y -= 4;
      return;
    }

    const opts = parseIncludeGraphicsOptions(rawOpt);
    const maxAvailH = Math.max(120, pageH - margin * 2 - 44);
    const resolved = await resolveProjectFileRawBytes(file);
    if (!resolved) {
      drawCenteredWrapped(`[Graphic asset: ${sanitizePdfText(file.path)}]`, 9.5, fontItalic, muted);
      y -= 4;
      return;
    }

    const computeDrawBox = (natW: number, natH: number) => {
      const safeNatW = Math.max(1, natW);
      const safeNatH = Math.max(1, natH);
      let drawW = opts.widthPt
        ? Math.min(maxW, opts.widthPt)
        : opts.widthFraction
        ? maxW * opts.widthFraction
        : opts.scale
        ? Math.min(maxW, safeNatW * opts.scale * 0.75)
        : Math.min(maxW * 0.85, safeNatW * 0.75);
      let drawH = opts.heightPt
        ? Math.min(maxAvailH, opts.heightPt)
        : (drawW / safeNatW) * safeNatH;
      if (opts.heightPt && !opts.widthPt && !opts.widthFraction) {
        drawW = (drawH / safeNatH) * safeNatW;
      }
      if (drawW > maxW) {
        const s = maxW / drawW;
        drawW *= s;
        drawH *= s;
      }
      if (drawH > maxAvailH) {
        const s = maxAvailH / drawH;
        drawW *= s;
        drawH *= s;
      }
      return { drawW: Math.max(24, drawW), drawH: Math.max(24, drawH) };
    };

    try {
      // Embed vector PDF page directly if the attached file is a PDF
      if (file.kind === "pdf" && hasValidPdfHeader(resolved.bytes)) {
        try {
          const srcPdfDoc = await PDFDocument.load(resolved.bytes, {
            ignoreEncryption: true,
            updateMetadata: false,
          });
          const srcPageCount = srcPdfDoc.getPageCount();
          if (srcPageCount > 0) {
            const pageIdx = Math.max(0, Math.min(srcPageCount - 1, (opts.page ?? 1) - 1));
            const [embeddedPdfPage] = await pdfDoc.embedPdf(srcPdfDoc, [pageIdx]);
            if (embeddedPdfPage) {
              const { drawW, drawH } = computeDrawBox(
                embeddedPdfPage.width,
                embeddedPdfPage.height
              );
              ensureSpace(drawH + 12);
              const x = margin + (maxW - drawW) / 2;
              page.drawPage(embeddedPdfPage, { x, y: y - drawH, width: drawW, height: drawH });
              y -= drawH + 10;
              return;
            }
          }
        } catch {
          // Fall back to rendered PNG preview if PDF vector embedding fails (e.g. encrypted PDF)
          const previewUrl =
            (file.blobKey ? (await loadLatexAssetRecord(file.blobKey))?.previewDataUrl : undefined) ||
            (file.dataUrl && file.dataUrl.startsWith("data:image/") ? file.dataUrl : undefined);
          if (previewUrl) {
            const decodedPreview = dataUrlToBytes(previewUrl);
            if (decodedPreview && isPngBytes(decodedPreview.bytes)) {
              const embeddedPreview = await pdfDoc.embedPng(decodedPreview.bytes);
              const { drawW, drawH } = computeDrawBox(
                embeddedPreview.width,
                embeddedPreview.height
              );
              ensureSpace(drawH + 12);
              const x = margin + (maxW - drawW) / 2;
              page.drawImage(embeddedPreview, { x, y: y - drawH, width: drawW, height: drawH });
              y -= drawH + 10;
              return;
            }
          }
        }
      }

      // Embed raster image (PNG / JPEG directly, or convert WebP/GIF/SVG/BMP/AVIF via canvas)
      let embeddedImg = null;
      if (isPngBytes(resolved.bytes)) {
        embeddedImg = await pdfDoc.embedPng(resolved.bytes);
      } else if (isJpegBytes(resolved.bytes)) {
        embeddedImg = await pdfDoc.embedJpg(resolved.bytes);
      } else {
        const dataUrl =
          getFileExtension(file.path) === "svg" && file.textContent
            ? svgTextToSafeDataUrl(file.textContent)
            : bytesToDataUrl(resolved.bytes, resolved.mimeType);
        const pngBytes = await rasterizeDataUrlToPngBytes(dataUrl);
        if (pngBytes && isPngBytes(pngBytes)) {
          embeddedImg = await pdfDoc.embedPng(pngBytes);
        }
      }

      if (embeddedImg) {
        const { drawW, drawH } = computeDrawBox(embeddedImg.width, embeddedImg.height);
        ensureSpace(drawH + 12);
        const x = margin + (maxW - drawW) / 2;
        page.drawImage(embeddedImg, { x, y: y - drawH, width: drawW, height: drawH });
        y -= drawH + 10;
        return;
      }
    } catch {
      // fall through to clean placeholder label
    }

    drawCenteredWrapped(`[Figure: ${sanitizePdfText(file.path)}]`, 9.5, fontItalic, muted);
    y -= 4;
  };

  const applyPdfCounterLine = (line: string): boolean => {
    const setM = /^\\(setcounter|addtocounter)\s*\{([^}]+)\}\s*\{([^}]+)\}/.exec(line);
    if (setM) {
      const op = setM[1];
      const name = setM[2].trim().toLowerCase();
      const val = parseInt(setM[3].trim(), 10);
      if (!Number.isNaN(val)) {
        if (name === "section") secNum = op === "setcounter" ? val : secNum + val;
        else if (name === "subsection") subSecNum = op === "setcounter" ? val : subSecNum + val;
        else if (name === "subsubsection") subSubSecNum = op === "setcounter" ? val : subSubSecNum + val;
        else if (name === "page") pageNum = op === "setcounter" ? val : pageNum + val;
      }
      return true;
    }
    const stepM = /^\\(ref)?stepcounter\s*\{([^}]+)\}/.exec(line);
    if (stepM) {
      const name = stepM[2].trim().toLowerCase();
      if (name === "section") {
        secNum++;
        subSecNum = 0;
        subSubSecNum = 0;
      } else if (name === "subsection") {
        subSecNum++;
        subSubSecNum = 0;
      } else if (name === "subsubsection") {
        subSubSecNum++;
      }
      return true;
    }
    if (/^\\newcounter\s*\{[^}]+\}/.test(line)) {
      return true;
    }
    return false;
  };

  // Apply any \setcounter / \addtocounter / \stepcounter directives from the preamble
  if (preamble) {
    for (const pl of preamble.split(/\r?\n/)) {
      applyPdfCounterLine(pl.trim());
    }
  }

  const flushPdfFootnotes = () => {
    if (pageFootnotes.length === 0) return;
    const notes = pageFootnotes.splice(0, pageFootnotes.length);
    ensureSpace(22);
    y -= 8;
    page.drawLine({
      start: { x: margin, y },
      end: { x: margin + maxW * 0.35, y },
      thickness: 0.6,
      color: muted,
      opacity: 0.6,
    });
    y -= 8;
    for (const fn of notes) {
      drawWrapped(`${fn.mark} ${fn.text}`, 8.8, fontRegular, muted, 6);
    }
  };

  const startExplicitNewPage = () => {
    flushPdfFootnotes();
    page = pdfDoc.addPage([pageW, pageH]);
    initPage(page);
    y = pageH - margin;
  };

  const extractHeadingArg = (
    line: string,
    cmd: "section" | "subsection" | "subsubsection"
  ): { starred: boolean; title: string } | null => {
    const m = new RegExp(`^\\\\${cmd}(\\*?)\\s*(?:\\[[^\\]]*\\])?\\s*\\{`).exec(line);
    if (!m) return null;
    const grp = readBalancedBracesPdf(line, m[0].length - 1);
    if (!grp) return null;
    return { starred: m[1] === "*", title: grp.value };
  };

  const drawWrapped = (text: string, size: number, font: PDFFont, color: ReturnType<typeof rgb>, indent = 0) => {
    if (!text) return;
    const words = text.split(/\s+/);
    let cur = "";
    const outLines: string[] = [];
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(cand, size) > maxW - indent && cur) {
        outLines.push(cur);
        cur = w;
      } else {
        cur = cand;
      }
    }
    if (cur) outLines.push(cur);
    const lh = size * 1.48;
    for (const ln of outLines) {
      ensureSpace(lh);
      page.drawText(ln, { x: margin + indent, y: y - size, size, font, color });
      y -= lh;
    }
  };

  let activeVerbatimEnv: string | null = null;
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (activeVerbatimEnv) {
      const endVerbRx = new RegExp(`^\\\\end\\{${activeVerbatimEnv.replace("*", "\\*")}\\}`);
      if (endVerbRx.test(trimmed)) {
        activeVerbatimEnv = null;
        inCodeBlock = false;
        y -= 6;
        continue;
      }
      drawWrapped(sanitizePdfText(raw) || " ", 9.2, fontMono, ink, 12);
      continue;
    }
    const startVerbM = /^\\begin\{(verbatim\*?|lstlisting|minted)\}/.exec(trimmed);
    if (startVerbM) {
      activeVerbatimEnv = startVerbM[1];
      inCodeBlock = true;
      continue;
    }
    if (inCodeBlock) {
      drawWrapped(sanitizePdfText(raw) || " ", 9.2, fontMono, ink, 12);
      continue;
    }
    if (/^\\begin\{(equation|align|gather)\*?\}/.test(trimmed) || trimmed === "\\[" || (trimmed === "$$" && !inMathBlock)) {
      inMathBlock = true;
      continue;
    }
    if (/^\\end\{(equation|align|gather)\*?\}/.test(trimmed) || trimmed === "\\]" || trimmed === "$$") {
      inMathBlock = false;
      y -= 6;
      continue;
    }
    if (inMathBlock) {
      drawWrapped(stripInlineLatex(trimmed), 10.5, fontMono, accent, 20);
      continue;
    }
    if (!trimmed) {
      y -= 6;
      continue;
    }
    if (/^\\(maketitle|tableofcontents|documentclass|usepackage|RequirePackage|title|author|date|pagestyle|thispagestyle|geometry|setlength|graphicspath|addbibresource|bibliographystyle)\b/.test(trimmed)) {
      continue;
    }
    const lineNoCenter = trimmed.replace(/^\\centering\s*/, "");
    if (!lineNoCenter) {
      continue;
    }
    if (applyPdfCounterLine(lineNoCenter)) {
      continue;
    }
    if (/^\\(newpage|clearpage|cleardoublepage|pagebreak)(?:\[[^\]]*\])?\b/.test(lineNoCenter)) {
      startExplicitNewPage();
      continue;
    }
    if (/^\\begin\{(figure|table)\*?\}/.test(lineNoCenter)) {
      activeFloatKind = lineNoCenter.includes("figure") ? "figure" : "table";
      continue;
    }
    if (/^\\end\{(figure|table)\*?\}/.test(lineNoCenter)) {
      activeFloatKind = null;
      y -= 6;
      continue;
    }
    const imgRx = /\\includegraphics\*?(?:\[([^\]]*)\])?\s*\{([^}]+)\}/g;
    const imgMatches = Array.from(lineNoCenter.matchAll(imgRx));
    if (imgMatches.length > 0) {
      let strippedLine = lineNoCenter;
      for (const m of imgMatches) {
        await drawEmbeddedProjectGraphic(m[1] || "", m[2]);
        strippedLine = strippedLine.replace(m[0], " ");
      }
      const restAfterImg = stripInlineLatex(extractNotes(strippedLine.trim(), false));
      if (restAfterImg) drawWrapped(restAfterImg, 10.5, fontRegular, ink);
      continue;
    }
    const incPdfMatch = /\\includepdf(?:\[([^\]]*)\])?\s*\{([^}]+)\}/.exec(lineNoCenter);
    if (incPdfMatch) {
      await drawEmbeddedProjectGraphic(incPdfMatch[1] || "width=0.95\\textwidth", incPdfMatch[2]);
      continue;
    }
    const lstInputMatch = /^\\(?:lstinputlisting|verbatiminput\*?)(?:\[([^\]]*)\])?\s*\{([^}]+)\}/.exec(lineNoCenter);
    if (lstInputMatch) {
      const codeFile = resolveProjectFile(lstInputMatch[2].trim(), projectFiles);
      if (codeFile && codeFile.textContent !== undefined) {
        drawWrapped(sanitizePdfText(codeFile.path), 9.5, fontBold, accent, 8);
        for (const cl of codeFile.textContent.split(/\r?\n/).slice(0, 120)) {
          drawWrapped(sanitizePdfText(cl) || " ", 8.8, fontMono, ink, 12);
        }
        y -= 6;
      }
      continue;
    }
    const csvMatch = /^\\(?:csvautotabular|pgfplotstabletypeset)(?:\[[^\]]*\])?\s*\{([^}]+)\}/.exec(lineNoCenter);
    if (csvMatch) {
      const csvFile = resolveProjectFile(csvMatch[1].trim(), projectFiles, {
        defaultExts: [".csv", ".tsv"],
      });
      if (csvFile && csvFile.textContent) {
        const rows = parseCsvTable(csvFile.textContent, getFileExtension(csvFile.path) === "tsv");
        rows.forEach((row, rIdx) => {
          drawWrapped(
            sanitizePdfText(row.join("  |  ")),
            9.5,
            rIdx === 0 && rows.length > 1 ? fontBold : fontRegular,
            ink,
            8
          );
        });
        y -= 6;
      }
      continue;
    }
    const bibCmdMatch = /^\\(?:bibliography\s*\{([^}]+)\}|printbibliography(?:\[[^\]]*\])?)/.exec(lineNoCenter);
    if (bibCmdMatch) {
      let entriesToDraw = allBibEntries;
      if (bibCmdMatch[1]) {
        const picked: BibEntry[] = [];
        for (const name of bibCmdMatch[1].split(",")) {
          const bf = resolveProjectFile(name.trim(), projectFiles, { defaultExts: [".bib"] });
          if (bf?.textContent) picked.push(...parseBibTeX(bf.textContent));
        }
        if (picked.length > 0) entriesToDraw = picked;
      }
      if (entriesToDraw.length > 0) {
        y -= 8;
        drawWrapped("References", 14, fontBold, ink);
        y -= 4;
        entriesToDraw.forEach((entry, idx) => {
          const num = bibKeyNums.get(entry.key) ?? idx + 1;
          const txt = stripInlineLatex(formatBibEntryLatex(entry));
          drawWrapped(`[${num}] ${txt}`, 9.8, fontRegular, ink, 10);
        });
      }
      continue;
    }
    const capMatch = /^\\caption(?:\[[^\]]*\])?\s*\{/.exec(lineNoCenter);
    if (capMatch) {
      const grp = readBalancedBracesPdf(lineNoCenter, capMatch[0].length - 1);
      if (grp) {
        const prefix =
          activeFloatKind === "table"
            ? `Table ${++tblNum}: `
            : `Figure ${++figNum}: `;
        const capTxt = stripInlineLatex(extractNotes(grp.value, false));
        drawCenteredWrapped(`${prefix}${capTxt}`, 9.5, fontItalic, muted, 1.35);
        y -= 4;
      }
      continue;
    }

    const secH = extractHeadingArg(trimmed, "section");
    if (secH) {
      y -= 8;
      if (!secH.starred) {
        secNum++;
        subSecNum = 0;
        subSubSecNum = 0;
      }
      const label = secH.starred
        ? stripInlineLatex(extractNotes(secH.title, false))
        : `${secNum}. ${stripInlineLatex(extractNotes(secH.title, false))}`;
      drawWrapped(label, 14, fontBold, ink);
      y -= 4;
      continue;
    }
    const subH = extractHeadingArg(trimmed, "subsection");
    if (subH) {
      y -= 5;
      if (!subH.starred) {
        subSecNum++;
        subSubSecNum = 0;
      }
      const label = subH.starred
        ? stripInlineLatex(extractNotes(subH.title, false))
        : `${secNum}.${subSecNum} ${stripInlineLatex(extractNotes(subH.title, false))}`;
      drawWrapped(label, 12, fontBold, ink);
      y -= 3;
      continue;
    }
    const subSubH = extractHeadingArg(trimmed, "subsubsection");
    if (subSubH) {
      y -= 4;
      if (!subSubH.starred) subSubSecNum++;
      const label = subSubH.starred
        ? stripInlineLatex(extractNotes(subSubH.title, false))
        : `${secNum}.${subSecNum}.${subSubSecNum} ${stripInlineLatex(extractNotes(subSubH.title, false))}`;
      drawWrapped(label, 11, fontBold, ink);
      y -= 2;
      continue;
    }
    if (trimmed.startsWith("\\item")) {
      const rest = stripInlineLatex(
        extractNotes(trimmed.replace(/^\\item\s*(\[[^\]]*\])?\s*/, ""), false)
      );
      drawWrapped(`• ${rest}`, 10.5, fontRegular, ink, 14);
      continue;
    }
    if (/^\\(begin|end)\{/.test(trimmed)) continue;

    const clean = stripInlineLatex(extractNotes(trimmed, false));
    if (clean) {
      drawWrapped(clean, 10.5, fontRegular, ink);
    }
  }

  flushPdfFootnotes();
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
