import { PDFDocument, type PDFFont, type PDFPage, StandardFonts, rgb } from "pdf-lib";
import type { PdfPaperTemplateId, PdfPaperTone } from "../types/workspace";

export type PdfTemplateCategory = "Basic" | "Grid & Dots" | "Math & Tech" | "Planners & Studio";

export interface PdfPaperTemplateMeta {
  id: PdfPaperTemplateId;
  name: string;
  shortName: string;
  category: PdfTemplateCategory;
  description: string;
  landscape?: boolean;
}

export const PDF_PAPER_TEMPLATES: PdfPaperTemplateMeta[] = [
  // Basic
  {
    id: "blank",
    name: "Blank Paper",
    shortName: "Blank",
    category: "Basic",
    description: "Clean open sheet for freehand notes & sketches",
  },
  {
    id: "lined-college",
    name: "College Ruled",
    shortName: "College Ruled",
    category: "Basic",
    description: "Classic medium ruled lines with vertical margin",
  },
  {
    id: "lined-wide",
    name: "Wide Ruled",
    shortName: "Wide Ruled",
    category: "Basic",
    description: "Generous line spacing for comfortable tablet writing",
  },
  {
    id: "lined-narrow",
    name: "Narrow Ruled",
    shortName: "Narrow Ruled",
    category: "Basic",
    description: "Compact lines for dense lecture notes & outlines",
  },

  // Grid & Dots
  {
    id: "grid-medium",
    name: "Grid Paper (5 mm)",
    shortName: "Grid 5mm",
    category: "Grid & Dots",
    description: "Balanced square grid with major 5-cell guides",
  },
  {
    id: "grid-fine",
    name: "Fine Graph Paper",
    shortName: "Fine Graph",
    category: "Grid & Dots",
    description: "Precision small-cell engineering & graphing grid",
  },
  {
    id: "dot-grid",
    name: "Dot Paper",
    shortName: "Dot Grid",
    category: "Grid & Dots",
    description: "Minimal precision dot matrix for bullet notes & diagrams",
  },
  {
    id: "dot-wide",
    name: "Wide Dot Paper",
    shortName: "Wide Dots",
    category: "Grid & Dots",
    description: "Airy wide-spaced dots for clean layouts & sketching",
  },

  // Math & Tech
  {
    id: "coordinate-grid",
    name: "Coordinate Axes",
    shortName: "XY Graph",
    category: "Math & Tech",
    description: "4-quadrant XY math axes with centered grid & ticks",
  },
  {
    id: "isometric",
    name: "Isometric Grid",
    shortName: "Isometric",
    category: "Math & Tech",
    description: "30°/60° triangular grid for 3D sketching & geometry",
  },
  {
    id: "cornell",
    name: "Cornell Notes",
    shortName: "Cornell",
    category: "Math & Tech",
    description: "Header, cue column, lined notes area, and summary box",
  },

  // Planners & Studio
  {
    id: "daily-planner",
    name: "Daily Planner",
    shortName: "Daily Plan",
    category: "Planners & Studio",
    description: "Hourly schedule (7 AM–9 PM), top priorities & tasks",
  },
  {
    id: "weekly-planner",
    name: "Weekly Planner",
    shortName: "Weekly Plan",
    category: "Planners & Studio",
    description: "7-day Monday–Sunday overview with weekly goals box",
    landscape: true,
  },
  {
    id: "music-sheet",
    name: "Music Staff Paper",
    shortName: "Music Staff",
    category: "Planners & Studio",
    description: "10 clean 5-line musical staves for composition & theory",
  },
  {
    id: "storyboard",
    name: "Storyboard (6-Panel)",
    shortName: "Storyboard",
    category: "Planners & Studio",
    description: "Six 16:9 widescreen frames with script caption lines",
  },
];

export interface PaperTonePalette {
  id: PdfPaperTone;
  label: string;
  bgHex: string;
  lineHex: string;
  subtleHex: string;
  majorHex: string;
  marginHex: string;
  dotHex: string;
  textHex: string;
  mutedHex: string;
}

export const PDF_PAPER_TONES: Record<PdfPaperTone, PaperTonePalette> = {
  white: {
    id: "white",
    label: "White",
    bgHex: "#FFFFFF",
    lineHex: "#CBD5E1",
    subtleHex: "#E2E8F0",
    majorHex: "#94A3B8",
    marginHex: "#F0A3A8",
    dotHex: "#94A3B8",
    textHex: "#0F172A",
    mutedHex: "#64748B",
  },
  cream: {
    id: "cream",
    label: "Warm Cream",
    bgHex: "#FAF6EE",
    lineHex: "#D6CBB8",
    subtleHex: "#E7DEC9",
    majorHex: "#AFA088",
    marginHex: "#DF9284",
    dotHex: "#A89B86",
    textHex: "#292524",
    mutedHex: "#78716C",
  },
  dark: {
    id: "dark",
    label: "Midnight",
    bgHex: "#181B22",
    lineHex: "#2F3645",
    subtleHex: "#252B38",
    majorHex: "#4B556B",
    marginHex: "#8C434B",
    dotHex: "#556078",
    textHex: "#E2E8F0",
    mutedHex: "#94A3B8",
  },
};

export function getPaperTemplateMeta(id?: PdfPaperTemplateId): PdfPaperTemplateMeta {
  return PDF_PAPER_TEMPLATES.find((t) => t.id === id) ?? PDF_PAPER_TEMPLATES[0];
}

export function getPaperDimensions(id?: PdfPaperTemplateId): [number, number] {
  const meta = getPaperTemplateMeta(id);
  return meta.landscape ? [792, 612] : [612, 792];
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Shared drawing surface abstraction (top-left origin in PDF points) so BOTH pdf-lib vector PDFs
 * and instant HTML5 canvas previews render 100% identical geometry!
 */
interface PaperDrawSurface {
  width: number;
  height: number;
  fillRect: (x: number, y: number, w: number, h: number, hex: string, opacity?: number) => void;
  strokeRect: (x: number, y: number, w: number, h: number, hex: string, lineWidth: number) => void;
  line: (x1: number, y1: number, x2: number, y2: number, hex: string, lineWidth: number) => void;
  dot: (cx: number, cy: number, r: number, hex: string) => void;
  text: (
    str: string,
    x: number,
    yTop: number,
    size: number,
    hex: string,
    bold?: boolean
  ) => void;
}

function drawTemplateGeometry(
  s: PaperDrawSurface,
  templateId: PdfPaperTemplateId,
  tone: PdfPaperTone
) {
  const pal = PDF_PAPER_TONES[tone] ?? PDF_PAPER_TONES.white;
  const W = s.width;
  const H = s.height;

  // Paper base fill
  s.fillRect(0, 0, W, H, pal.bgHex);

  if (templateId === "blank") return;

  // ---- LINED PAPER (College / Wide / Narrow) ----
  if (
    templateId === "lined-college" ||
    templateId === "lined-wide" ||
    templateId === "lined-narrow"
  ) {
    const spacing =
      templateId === "lined-wide" ? 26 : templateId === "lined-narrow" ? 16 : 20.5;
    const topMargin = 72;
    const bottomMargin = 42;
    const marginX = 72;

    for (let y = topMargin; y <= H - bottomMargin; y += spacing) {
      s.line(0, y, W, y, pal.lineHex, 0.7);
    }
    // Subtle header double rule
    s.line(0, topMargin - 3, W, topMargin - 3, pal.subtleHex, 0.5);
    // Classic vertical margin rule
    s.line(marginX, 0, marginX, H, pal.marginHex, 0.9);
    return;
  }

  // ---- SQUARE GRID / FINE GRAPH ----
  if (templateId === "grid-medium" || templateId === "grid-fine") {
    const step = templateId === "grid-fine" ? 12 : 18;
    const pad = 24;
    const cols = Math.floor((W - pad * 2) / step);
    const rows = Math.floor((H - pad * 2) / step);
    const left = (W - cols * step) / 2;
    const top = (H - rows * step) / 2;
    const right = left + cols * step;
    const bottom = top + rows * step;

    for (let c = 0; c <= cols; c++) {
      const x = left + c * step;
      const major = c % 5 === 0;
      s.line(x, top, x, bottom, major ? pal.majorHex : pal.subtleHex, major ? 0.75 : 0.45);
    }
    for (let r = 0; r <= rows; r++) {
      const y = top + r * step;
      const major = r % 5 === 0;
      s.line(left, y, right, y, major ? pal.majorHex : pal.subtleHex, major ? 0.75 : 0.45);
    }
    return;
  }

  // ---- DOT PAPER (Standard / Wide) ----
  if (templateId === "dot-grid" || templateId === "dot-wide") {
    const step = templateId === "dot-wide" ? 24 : 16;
    const pad = 28;
    const cols = Math.floor((W - pad * 2) / step);
    const rows = Math.floor((H - pad * 2) / step);
    const left = (W - cols * step) / 2;
    const top = (H - rows * step) / 2;
    const radius = templateId === "dot-wide" ? 1.15 : 0.95;

    for (let r = 0; r <= rows; r++) {
      const y = top + r * step;
      for (let c = 0; c <= cols; c++) {
        s.dot(left + c * step, y, radius, pal.dotHex);
      }
    }
    return;
  }

  // ---- COORDINATE AXES (4-Quadrant XY Math Graph) ----
  if (templateId === "coordinate-grid") {
    const step = 18;
    const pad = 30;
    let cols = Math.floor((W - pad * 2) / step);
    let rows = Math.floor((H - pad * 2) / step);
    if (cols % 2 !== 0) cols -= 1;
    if (rows % 2 !== 0) rows -= 1;
    const left = (W - cols * step) / 2;
    const top = (H - rows * step) / 2;
    const right = left + cols * step;
    const bottom = top + rows * step;
    const midX = left + (cols / 2) * step;
    const midY = top + (rows / 2) * step;

    for (let c = 0; c <= cols; c++) {
      const x = left + c * step;
      const major = Math.abs(c - cols / 2) % 5 === 0;
      s.line(x, top, x, bottom, major ? pal.lineHex : pal.subtleHex, major ? 0.7 : 0.45);
    }
    for (let r = 0; r <= rows; r++) {
      const y = top + r * step;
      const major = Math.abs(r - rows / 2) % 5 === 0;
      s.line(left, y, right, y, major ? pal.lineHex : pal.subtleHex, major ? 0.7 : 0.45);
    }

    // Bold center X & Y axes
    s.line(left - 6, midY, right + 6, midY, pal.textHex, 1.35);
    s.line(midX, top - 6, midX, bottom + 6, pal.textHex, 1.35);

    // Axis arrows
    s.line(right + 6, midY, right, midY - 4, pal.textHex, 1.2);
    s.line(right + 6, midY, right, midY + 4, pal.textHex, 1.2);
    s.line(midX, top - 6, midX - 4, top, pal.textHex, 1.2);
    s.line(midX, top - 6, midX + 4, top, pal.textHex, 1.2);

    // Small tick marks at every 5 units
    for (let c = 0; c <= cols; c += 5) {
      if (c === cols / 2) continue;
      const x = left + c * step;
      s.line(x, midY - 3.5, x, midY + 3.5, pal.textHex, 0.9);
    }
    for (let r = 0; r <= rows; r += 5) {
      if (r === rows / 2) continue;
      const y = top + r * step;
      s.line(midX - 3.5, y, midX + 3.5, y, pal.textHex, 0.9);
    }

    s.text("x", right + 9, midY - 12, 10, pal.mutedHex, true);
    s.text("y", midX + 8, top - 8, 10, pal.mutedHex, true);
    return;
  }

  // ---- ISOMETRIC 30° / 60° TRIANGULAR GRID ----
  if (templateId === "isometric") {
    const pad = 24;
    const left = pad;
    const right = W - pad;
    const top = pad;
    const bottom = H - pad;
    const spacing = 22;
    const dx = spacing * Math.cos(Math.PI / 6); // ~19.05
    const tan30 = Math.tan(Math.PI / 6); // ~0.57735

    // Vertical lines
    for (let x = left; x <= right + 0.5; x += dx) {
      s.line(x, top, x, bottom, pal.subtleHex, 0.55);
    }

    // Helper to clip line y = m*x + b to box [left..right, top..bottom]
    const drawClipped = (m: number, b: number) => {
      const pts: Array<[number, number]> = [];
      const yL = m * left + b;
      if (yL >= top - 0.1 && yL <= bottom + 0.1) pts.push([left, yL]);
      const yR = m * right + b;
      if (yR >= top - 0.1 && yR <= bottom + 0.1) pts.push([right, yR]);
      const xT = (top - b) / m;
      if (xT > left + 0.1 && xT < right - 0.1) pts.push([xT, top]);
      const xB = (bottom - b) / m;
      if (xB > left + 0.1 && xB < right - 0.1) pts.push([xB, bottom]);
      if (pts.length >= 2) {
        s.line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pal.subtleHex, 0.55);
      }
    };

    const maxSpan = H + W;
    for (let offset = -maxSpan; offset <= maxSpan; offset += spacing) {
      drawClipped(tan30, top + offset - tan30 * left);
      drawClipped(-tan30, top + offset + tan30 * left);
    }

    s.strokeRect(left, top, right - left, bottom - top, pal.lineHex, 0.75);
    return;
  }

  // ---- CORNELL NOTES ----
  if (templateId === "cornell") {
    const pad = 36;
    const headerBottom = 94;
    const summaryTop = H - 148;
    const cueRight = 188;

    // Header band
    s.text("TOPIC / TITLE", pad, 38, 8, pal.mutedHex, true);
    s.text("DATE", W - 150, 38, 8, pal.mutedHex, true);
    s.line(pad, headerBottom, W - pad, headerBottom, pal.majorHex, 1.1);
    s.line(W - 158, 36, W - 158, headerBottom - 8, pal.subtleHex, 0.7);

    // Column labels
    s.text("CUES & QUESTIONS", pad, headerBottom + 10, 7.5, pal.mutedHex, true);
    s.text("NOTES", cueRight + 14, headerBottom + 10, 7.5, pal.mutedHex, true);

    // Cue vertical divider
    s.line(cueRight, headerBottom, cueRight, summaryTop, pal.majorHex, 1.0);

    // Ruled lines inside Notes area
    for (let y = headerBottom + 36; y <= summaryTop - 12; y += 21) {
      s.line(cueRight + 12, y, W - pad, y, pal.subtleHex, 0.65);
    }

    // Summary box at bottom
    s.line(pad, summaryTop, W - pad, summaryTop, pal.majorHex, 1.1);
    s.text("SUMMARY", pad, summaryTop + 10, 7.5, pal.mutedHex, true);
    for (let y = summaryTop + 36; y <= H - 34; y += 21) {
      s.line(pad, y, W - pad, y, pal.subtleHex, 0.65);
    }
    return;
  }

  // ---- DAILY PLANNER ----
  if (templateId === "daily-planner") {
    const pad = 36;
    const headerBottom = 86;
    const splitX = 330;

    s.text("DAILY PLANNER", pad, 34, 15, pal.textHex, true);
    s.text("DATE:", W - 180, 40, 8.5, pal.mutedHex, true);
    s.line(W - 145, 52, W - pad, 52, pal.lineHex, 0.75);
    s.line(pad, headerBottom, W - pad, headerBottom, pal.majorHex, 1.1);

    // Left column: Hourly schedule 7:00 AM - 9:00 PM
    s.text("SCHEDULE", pad, headerBottom + 12, 8.5, pal.mutedHex, true);
    const hours = [
      "07:00", "08:00", "09:00", "10:00", "11:00", "12:00",
      "13:00", "14:00", "15:00", "16:00", "17:00", "18:00",
      "19:00", "20:00", "21:00",
    ];
    let hy = headerBottom + 34;
    const rowH = 42;
    for (const hr of hours) {
      s.text(hr, pad, hy + 2, 8, pal.mutedHex, true);
      s.line(pad + 38, hy + 10, splitX - 18, hy + 10, pal.lineHex, 0.65);
      s.line(pad + 38, hy + 10 + rowH / 2, splitX - 18, hy + 10 + rowH / 2, pal.subtleHex, 0.45);
      hy += rowH;
    }

    // Vertical column divider
    s.line(splitX, headerBottom + 10, splitX, H - pad, pal.subtleHex, 0.8);

    // Right column: Top Priorities + To-Do Checklist + Notes
    const rx = splitX + 16;
    const rw = W - pad - rx;

    s.text("TOP PRIORITIES", rx, headerBottom + 12, 8.5, pal.mutedHex, true);
    for (let i = 0; i < 3; i++) {
      const y = headerBottom + 34 + i * 32;
      s.strokeRect(rx, y, rw, 24, pal.lineHex, 0.75);
      s.text(`${i + 1}`, rx + 8, y + 7, 8.5, pal.mutedHex, true);
    }

    const todoTop = headerBottom + 146;
    s.text("TASKS & CHECKLIST", rx, todoTop, 8.5, pal.mutedHex, true);
    for (let i = 0; i < 10; i++) {
      const y = todoTop + 22 + i * 24;
      s.strokeRect(rx, y, 10, 10, pal.majorHex, 0.8);
      s.line(rx + 18, y + 10, W - pad, y + 10, pal.subtleHex, 0.65);
    }

    const notesTop = todoTop + 280;
    s.text("NOTES & REFLECTIONS", rx, notesTop, 8.5, pal.mutedHex, true);
    s.strokeRect(rx, notesTop + 16, rw, H - pad - (notesTop + 16), pal.lineHex, 0.8);
    for (let y = notesTop + 40; y <= H - pad - 12; y += 22) {
      s.line(rx + 10, y, W - pad - 10, y, pal.subtleHex, 0.55);
    }
    return;
  }

  // ---- WEEKLY PLANNER (Landscape 792x612) ----
  if (templateId === "weekly-planner") {
    const pad = 32;
    const headerBottom = 78;
    s.text("WEEKLY PLANNER", pad, 30, 16, pal.textHex, true);
    s.text("WEEK OF:", W - 210, 36, 8.5, pal.mutedHex, true);
    s.line(W - 158, 48, W - pad, 48, pal.lineHex, 0.75);
    s.line(pad, headerBottom, W - pad, headerBottom, pal.majorHex, 1.1);

    const days = [
      "MONDAY",
      "TUESDAY",
      "WEDNESDAY",
      "THURSDAY",
      "FRIDAY",
      "SATURDAY",
      "SUNDAY",
      "WEEKLY GOALS & NOTES",
    ];
    const cols = 4;
    const rows = 2;
    const gap = 12;
    const gridTop = headerBottom + 14;
    const cellW = (W - pad * 2 - gap * (cols - 1)) / cols;
    const cellH = (H - pad - gridTop - gap * (rows - 1)) / rows;

    for (let i = 0; i < 8; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cellW + gap);
      const y = gridTop + row * (cellH + gap);
      s.strokeRect(x, y, cellW, cellH, pal.lineHex, 0.85);
      s.fillRect(x + 0.5, y + 0.5, cellW - 1, 22, pal.subtleHex, 0.45);
      s.line(x, y + 22, x + cellW, y + 22, pal.lineHex, 0.7);
      s.text(days[i], x + 8, y + 7, 7.5, pal.textHex, true);
      for (let ly = y + 44; ly <= y + cellH - 12; ly += 22) {
        s.line(x + 8, ly, x + cellW - 8, ly, pal.subtleHex, 0.55);
      }
    }
    return;
  }

  // ---- MUSIC STAFF SHEET (10 Five-Line Staves) ----
  if (templateId === "music-sheet") {
    const padX = 44;
    const staffCount = 10;
    const lineGap = 6.2;
    const staffHeight = lineGap * 4;
    const topStart = 76;
    const staffStep = (H - topStart - 46) / staffCount;

    s.text("TITLE", padX, 34, 8, pal.mutedHex, true);
    s.line(padX + 34, 45, W * 0.62, 45, pal.lineHex, 0.65);
    s.text("COMPOSER", W * 0.66, 34, 8, pal.mutedHex, true);
    s.line(W * 0.66 + 56, 45, W - padX, 45, pal.lineHex, 0.65);

    for (let st = 0; st < staffCount; st++) {
      const y0 = topStart + st * staffStep;
      for (let l = 0; l < 5; l++) {
        const y = y0 + l * lineGap;
        s.line(padX, y, W - padX, y, pal.majorHex, 0.65);
      }
      // Left & right barlines
      s.line(padX, y0, padX, y0 + staffHeight, pal.majorHex, 0.9);
      s.line(W - padX, y0, W - padX, y0 + staffHeight, pal.majorHex, 0.9);
    }
    return;
  }

  // ---- STORYBOARD (6-Panel 16:9 Frames) ----
  if (templateId === "storyboard") {
    const padX = 42;
    const topStart = 84;
    s.text("STORYBOARD", padX, 34, 15, pal.textHex, true);
    s.text("SCENE / PROJECT:", W - 245, 40, 8, pal.mutedHex, true);
    s.line(W - 156, 51, W - padX, 51, pal.lineHex, 0.75);
    s.line(padX, 66, W - padX, 66, pal.majorHex, 1.0);

    const cols = 2;
    const rows = 3;
    const gapX = 24;
    const gapY = 24;
    const panelW = (W - padX * 2 - gapX) / cols;
    const frameH = Math.round((panelW * 9) / 16); // True 16:9 frame
    const captionH = 62;
    const blockH = frameH + captionH;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const num = r * cols + c + 1;
        const x = padX + c * (panelW + gapX);
        const y = topStart + r * (blockH + gapY);
        s.strokeRect(x, y, panelW, frameH, pal.majorHex, 1.0);
        s.text(`SHOT 0${num}`, x + 6, y + 6, 7.5, pal.mutedHex, true);
        // 3 caption lines beneath frame
        for (let l = 0; l < 3; l++) {
          const ly = y + frameH + 18 + l * 17;
          s.line(x, ly, x + panelW, ly, pal.lineHex, 0.6);
        }
      }
    }
  }
}

/**
 * Draw any paper template directly onto a pdf-lib PDFPage in native crisp vector graphics.
 */
export function drawPaperTemplateOnPdfPage(
  page: PDFPage,
  fontBold: PDFFont,
  fontRegular: PDFFont,
  templateId: PdfPaperTemplateId = "blank",
  tone: PdfPaperTone = "white"
): void {
  const { width, height } = page.getSize();
  const toRgb = (hex: string) => {
    const [r, g, b] = hexToRgbTuple(hex);
    return rgb(r, g, b);
  };

  const surface: PaperDrawSurface = {
    width,
    height,
    fillRect: (x, y, w, h, hex, opacity = 1) => {
      page.drawRectangle({
        x,
        y: height - y - h,
        width: w,
        height: h,
        color: toRgb(hex),
        opacity,
      });
    },
    strokeRect: (x, y, w, h, hex, lineWidth) => {
      page.drawRectangle({
        x,
        y: height - y - h,
        width: w,
        height: h,
        borderColor: toRgb(hex),
        borderWidth: lineWidth,
      });
    },
    line: (x1, y1, x2, y2, hex, lineWidth) => {
      page.drawLine({
        start: { x: x1, y: height - y1 },
        end: { x: x2, y: height - y2 },
        thickness: lineWidth,
        color: toRgb(hex),
      });
    },
    dot: (cx, cy, r, hex) => {
      page.drawCircle({
        x: cx,
        y: height - cy,
        size: r,
        color: toRgb(hex),
      });
    },
    text: (str, x, yTop, size, hex, bold) => {
      page.drawText(str, {
        x,
        y: height - yTop - size * 0.85,
        size,
        font: bold ? fontBold : fontRegular,
        color: toRgb(hex),
      });
    },
  };

  drawTemplateGeometry(surface, templateId, tone);
}

/**
 * Generate a complete native vector PDF binary for any paper template & paper tone.
 */
export async function generatePaperTemplatePdf(
  templateId: PdfPaperTemplateId = "blank",
  tone: PdfPaperTone = "white",
  pageCount = 1
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const meta = getPaperTemplateMeta(templateId);
  pdfDoc.setTitle(meta.name);
  pdfDoc.setAuthor("Moon Workspace");

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const dims = getPaperDimensions(templateId);

  for (let i = 0; i < Math.max(1, pageCount); i++) {
    const page = pdfDoc.addPage(dims);
    drawPaperTemplateOnPdfPage(page, fontBold, fontRegular, templateId, tone);
  }

  return pdfDoc.save();
}

/**
 * Instant 0ms HTML5 Canvas renderer for inserted templated pages (used inside MoonPdfEditor
 * when adding new pages with '+' without recreating the underlying PDF binary!).
 */
export function renderPaperTemplateToCanvas(
  ctx: CanvasRenderingContext2D,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  templateId: PdfPaperTemplateId = "blank",
  tone: PdfPaperTone = "white",
  rotationDelta = 0
): void {
  const [natW, natH] = getPaperDimensions(templateId);
  const rot = (((rotationDelta % 360) + 360) % 360);
  const swapped = rot % 180 !== 0;
  const effW = swapped ? natH : natW;
  const effH = swapped ? natW : natH;
  const scaleX = cssWidth / effW;
  const scaleY = cssHeight / effH;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(cssWidth / 2, cssHeight / 2);
  ctx.scale(scaleX, scaleY);
  if (rot !== 0) {
    ctx.rotate((rot * Math.PI) / 180);
  }
  ctx.translate(-natW / 2, -natH / 2);

  const surface: PaperDrawSurface = {
    width: natW,
    height: natH,
    fillRect: (x, y, w, h, hex, opacity = 1) => {
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.fillStyle = hex;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    },
    strokeRect: (x, y, w, h, hex, lineWidth) => {
      ctx.strokeStyle = hex;
      ctx.lineWidth = lineWidth;
      ctx.strokeRect(x, y, w, h);
    },
    line: (x1, y1, x2, y2, hex, lineWidth) => {
      ctx.beginPath();
      ctx.strokeStyle = hex;
      ctx.lineWidth = lineWidth;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    },
    dot: (cx, cy, r, hex) => {
      ctx.beginPath();
      ctx.fillStyle = hex;
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    },
    text: (str, x, yTop, size, hex, bold) => {
      ctx.fillStyle = hex;
      ctx.font = `${bold ? "700" : "400"} ${size}px -apple-system, BlinkMacSystemFont, "Inter", Helvetica, sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillText(str, x, yTop);
    },
  };

  drawTemplateGeometry(surface, templateId, tone);
  ctx.restore();
}
