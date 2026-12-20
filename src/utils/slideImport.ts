import type {
  MoonSlideDeckData,
  MoonSlideItem,
  SlideElement,
  SlideLayout,
} from "../types/workspace";
import { uid } from "./templates";
import { SimpleZipArchive } from "./zipReader";
import {
  bytesToBase64,
  childElements,
  findAllDeep,
  findChild,
  findChildren,
  findFirstDeep,
  getAttr,
  getNodeText,
  inferSafeImageMime,
  isOle2BinaryMagic,
  isPdfMagic,
  isZipMagic,
  parseXml,
  relsPathForPart,
  resolveZipRelativePath,
  type XmlNode,
} from "./xmlLite";

export const MOON_SLIDE_IMPORT_ACCEPT =
  ".pptx,.odp,.pdf,.md,.markdown,.txt,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.presentation,application/pdf,text/markdown,text/plain";

export interface ImportedMoonSlideResult {
  title: string;
  data: MoonSlideDeckData;
  formatLabel: string;
  slideCount: number;
  warnings: string[];
}

const MAX_IMPORT_SLIDES = 60;
const MAX_PDF_SLIDES = 40;
const MAX_DECK_IMAGE_BYTES = 2_400_000;
const STAGE_REF_WIDTH_PX = 920;

interface ImageBudget {
  usedBytes: number;
  maxBytes: number;
  warned: boolean;
}

/* ==================== COLOR & CONTRAST HELPERS ==================== */

const PRESET_COLOR_HEX: Record<string, string> = {
  black: "#000000",
  white: "#FFFFFF",
  red: "#DC2626",
  darkred: "#991B1B",
  blue: "#2563EB",
  darkblue: "#1E3A8A",
  navy: "#1E3A8A",
  green: "#16A34A",
  darkgreen: "#166534",
  yellow: "#EAB308",
  gold: "#D97706",
  orange: "#EA580C",
  purple: "#7C3AED",
  gray: "#6B7280",
  grey: "#6B7280",
  darkgray: "#374151",
  darkgrey: "#374151",
  lightgray: "#D1D5DB",
  lightgrey: "#D1D5DB",
  silver: "#CBD5E1",
  teal: "#0D9488",
  cyan: "#0891B2",
  magenta: "#C026D3",
  brown: "#92400E",
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function normalizeHex(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned
      .split("")
      .map((c) => c + c)
      .join("")
      .toUpperCase()}`;
  }
  return null;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const c = hex.replace("#", "");
  return [
    parseInt(c.slice(0, 2), 16) || 0,
    parseInt(c.slice(2, 4), 16) || 0,
    parseInt(c.slice(4, 6), 16) || 0,
  ];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const toH = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0").toUpperCase();
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgbTuple(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isDarkHex(hex: string): boolean {
  return relativeLuminance(hex) < 0.42;
}

function applyColorModifiers(baseHex: string, colorNode: XmlNode): string | null {
  const alphaNode = findChild(colorNode, "alpha");
  if (alphaNode) {
    const alphaVal = parseInt(getAttr(alphaNode, "val") || "100000", 10);
    if (Number.isFinite(alphaVal) && alphaVal < 8000) {
      return null; // virtually transparent
    }
  }

  let [r, g, b] = hexToRgbTuple(baseHex);

  const tintNode = findChild(colorNode, "tint");
  if (tintNode) {
    const raw = parseInt(getAttr(tintNode, "val") ?? "", 10);
    const pct = clamp((Number.isFinite(raw) ? raw : 100000) / 100000, 0, 1);
    r = r * pct + 255 * (1 - pct);
    g = g * pct + 255 * (1 - pct);
    b = b * pct + 255 * (1 - pct);
  }

  const shadeNode = findChild(colorNode, "shade");
  if (shadeNode) {
    const raw = parseInt(getAttr(shadeNode, "val") ?? "", 10);
    const pct = clamp((Number.isFinite(raw) ? raw : 100000) / 100000, 0, 1);
    r *= pct;
    g *= pct;
    b *= pct;
  }

  const lumModNode = findChild(colorNode, "lummod");
  const lumOffNode = findChild(colorNode, "lumoff");
  if (lumModNode || lumOffNode) {
    const rawMod = lumModNode ? parseInt(getAttr(lumModNode, "val") ?? "", 10) : NaN;
    const mod = lumModNode ? (Number.isFinite(rawMod) ? rawMod : 100000) / 100000 : 1;
    const rawOff = lumOffNode ? parseInt(getAttr(lumOffNode, "val") ?? "", 10) : NaN;
    const off = lumOffNode ? (Number.isFinite(rawOff) ? rawOff : 0) / 100000 : 0;
    // Approximate HSL luminance transform cleanly via RGB scaling + white offset
    r = clamp(r * mod + 255 * off, 0, 255);
    g = clamp(g * mod + 255 * off, 0, 255);
    b = clamp(b * mod + 255 * off, 0, 255);
  }

  return rgbTupleToHex(r, g, b);
}

/* ==================== IMAGE ENCODING & BUDGETING ==================== */

async function encodeImageWithBudget(
  imgBytes: Uint8Array,
  mime: string,
  budget: ImageBudget,
  warnings: string[]
): Promise<string | null> {
  let finalBytes = imgBytes;
  let finalMime = mime;

  // In browser, compact oversized slide photos (>120 KB) so decks persist smoothly in localStorage
  if (
    typeof document !== "undefined" &&
    typeof createImageBitmap !== "undefined" &&
    imgBytes.byteLength > 120_000 &&
    mime !== "image/gif"
  ) {
    try {
      const safeBuf = new Uint8Array(imgBytes.byteLength);
      safeBuf.set(imgBytes);
      const blob = new Blob([safeBuf], { type: mime });
      const bitmap = await createImageBitmap(blob);
      try {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height, 1));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const outMime =
            mime === "image/png" && imgBytes.byteLength < 350_000 ? "image/png" : "image/jpeg";
          if (outMime === "image/jpeg") {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(bitmap, 0, 0, w, h);
          const outBlob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, outMime, outMime === "image/jpeg" ? 0.8 : undefined)
          );
          if (outBlob && outBlob.size < imgBytes.byteLength) {
            finalBytes = new Uint8Array(await outBlob.arrayBuffer());
            finalMime = outMime;
          }
        }
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall back to original image bytes if canvas decode fails
    }
  }

  if (budget.usedBytes + finalBytes.byteLength > budget.maxBytes) {
    if (!budget.warned) {
      budget.warned = true;
      warnings.push("Skipped extra oversized images to keep presentation fast in browser storage.");
    }
    return null;
  }

  budget.usedBytes += finalBytes.byteLength;
  return `data:${finalMime};base64,${bytesToBase64(finalBytes)}`;
}

/* ==================== PPTX (.pptx) IMPORTER ==================== */

interface PptxTheme {
  colors: Record<string, string>;
  majorFont: string;
  minorFont: string;
}

interface PlaceholderBox {
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize?: number;
  bold?: boolean;
  align?: "left" | "center" | "right";
  color?: string;
}

interface CoordTransform {
  offX: number;
  offY: number;
  scaleX: number;
  scaleY: number;
}

interface RelEntry {
  id: string;
  type: string;
  target: string;
}

const DEFAULT_PPTX_COLORS: Record<string, string> = {
  dk1: "#1C1917",
  lt1: "#FFFFFF",
  dk2: "#334155",
  lt2: "#F1F5F9",
  accent1: "#2563EB",
  accent2: "#D97706",
  accent3: "#059669",
  accent4: "#7C3AED",
  accent5: "#0891B2",
  accent6: "#B81D24",
  hlink: "#1D4ED8",
  folhlink: "#6D28D9",
  tx1: "#1C1917",
  bg1: "#FFFFFF",
  tx2: "#334155",
  bg2: "#F1F5F9",
};

function parseRelsXml(xmlText: string | null): Map<string, RelEntry> {
  const map = new Map<string, RelEntry>();
  if (!xmlText) return map;
  const root = parseXml(xmlText);
  for (const rel of findAllDeep(root, "relationship")) {
    const id = getAttr(rel, "id");
    const target = getAttr(rel, "target");
    const type = getAttr(rel, "type") || "";
    if (id && target) {
      map.set(id, { id, type, target });
    }
  }
  return map;
}

function resolveColorFromContainer(
  container: XmlNode | undefined,
  theme: PptxTheme,
  clrMap?: Record<string, string>
): string | null {
  if (!container) return null;

  // Direct color children (<a:srgbClr>, <a:schemeClr>, <a:sysClr>, <a:prstClr>)
  const srgb = findChild(container, "srgbclr");
  if (srgb) {
    const base = normalizeHex(getAttr(srgb, "val"));
    return base ? applyColorModifiers(base, srgb) : null;
  }

  const scheme = findChild(container, "schemeclr");
  if (scheme) {
    const rawKey = (getAttr(scheme, "val") || "").toLowerCase();
    const mappedKey = clrMap?.[rawKey] || rawKey;
    const base = theme.colors[mappedKey] || theme.colors[rawKey] || DEFAULT_PPTX_COLORS[mappedKey];
    return base ? applyColorModifiers(base, scheme) : null;
  }

  const sys = findChild(container, "sysclr");
  if (sys) {
    const base =
      normalizeHex(getAttr(sys, "lastclr")) ||
      (getAttr(sys, "val")?.toLowerCase().includes("windowtext") ? "#1C1917" : "#FFFFFF");
    return applyColorModifiers(base, sys);
  }

  const prst = findChild(container, "prstclr");
  if (prst) {
    const name = (getAttr(prst, "val") || "").toLowerCase();
    const base = PRESET_COLOR_HEX[name];
    return base ? applyColorModifiers(base, prst) : null;
  }

  return null;
}

function resolveFillColor(
  propsNode: XmlNode | undefined,
  theme: PptxTheme,
  clrMap?: Record<string, string>
): string | null {
  if (!propsNode) return null;
  if (findChild(propsNode, "nofill")) return null;

  const solid = findChild(propsNode, "solidfill");
  if (solid) {
    return resolveColorFromContainer(solid, theme, clrMap);
  }

  const grad = findChild(propsNode, "gradfill");
  if (grad) {
    const gsList = findChild(grad, "gslst");
    const firstStop = findChild(gsList, "gs");
    if (firstStop) {
      return resolveColorFromContainer(firstStop, theme, clrMap);
    }
  }

  return null;
}

async function parsePptxTheme(zip: SimpleZipArchive, themePath: string): Promise<PptxTheme> {
  const colors: Record<string, string> = { ...DEFAULT_PPTX_COLORS };
  let majorFont = "Inter";
  let minorFont = "Inter";

  const xmlText = await zip.readText(themePath);
  if (!xmlText) return { colors, majorFont, minorFont };

  const root = parseXml(xmlText);
  const clrScheme = findFirstDeep(root, "clrscheme");
  if (clrScheme) {
    for (const ch of childElements(clrScheme)) {
      const key = ch.local.toLowerCase();
      const srgb = findChild(ch, "srgbclr");
      const sys = findChild(ch, "sysclr");
      const hex =
        normalizeHex(getAttr(srgb, "val")) ||
        normalizeHex(getAttr(sys, "lastclr"));
      if (hex) {
        colors[key] = hex;
      }
    }
    colors.tx1 = colors.dk1;
    colors.bg1 = colors.lt1;
    colors.tx2 = colors.dk2;
    colors.bg2 = colors.lt2;
  }

  const fontScheme = findFirstDeep(root, "fontscheme");
  if (fontScheme) {
    const maj = findChild(fontScheme, "majorfont");
    const min = findChild(fontScheme, "minorfont");
    const majLatin = getAttr(findChild(maj, "latin"), "typeface");
    const minLatin = getAttr(findChild(min, "latin"), "typeface");
    if (majLatin && !majLatin.startsWith("+")) majorFont = majLatin;
    if (minLatin && !minLatin.startsWith("+")) minorFont = minLatin;
  }

  return { colors, majorFont, minorFont };
}

function parseXfrmBox(
  xfrm: XmlNode | undefined,
  transform: CoordTransform
): { x: number; y: number; w: number; h: number } | null {
  if (!xfrm) return null;
  const off = findChild(xfrm, "off");
  const ext = findChild(xfrm, "ext");
  if (!off || !ext) return null;
  const rawX = parseFloat(getAttr(off, "x") || "");
  const rawY = parseFloat(getAttr(off, "y") || "");
  const rawW = parseFloat(getAttr(ext, "cx") || "");
  const rawH = parseFloat(getAttr(ext, "cy") || "");
  if (
    !Number.isFinite(rawX) ||
    !Number.isFinite(rawY) ||
    !Number.isFinite(rawW) ||
    !Number.isFinite(rawH)
  ) {
    return null;
  }
  const x = transform.offX + rawX * transform.scaleX;
  const y = transform.offY + rawY * transform.scaleY;
  const w = rawW * transform.scaleX;
  const h = rawH * transform.scaleY;
  if (w <= 0.1 && h <= 0.1) return null;
  return {
    x: round1(clamp(x, 0, 96)),
    y: round1(clamp(y, 0, 96)),
    w: round1(clamp(w, 1, 100 - clamp(x, 0, 96))),
    h: round1(clamp(h, 0.5, 100 - clamp(y, 0, 96))),
  };
}

function extractPlaceholdersFromXml(
  root: XmlNode,
  rootTransform: CoordTransform,
  slideWidthPt: number,
  theme: PptxTheme,
  clrMap?: Record<string, string>
): Map<string, PlaceholderBox> {
  const map = new Map<string, PlaceholderBox>();
  const spTree = findFirstDeep(root, "sptree");
  if (!spTree) return map;

  for (const sp of findChildren(spTree, "sp")) {
    const nvSpPr = findChild(sp, "nvsppr");
    const nvPr = findChild(nvSpPr, "nvpr");
    const ph = findChild(nvPr, "ph");
    if (!ph) continue;

    const phType = (getAttr(ph, "type") || "").toLowerCase();
    const phIdx = getAttr(ph, "idx") || "";
    const spPr = findChild(sp, "sppr");
    const box = parseXfrmBox(findChild(spPr, "xfrm"), rootTransform);
    if (!box) continue;

    // Extract default text style hints if present in layout/master placeholder
    const txBody = findChild(sp, "txbody");
    const lstStyle = findChild(txBody, "lststyle");
    const lvl1pPr = findChild(lstStyle, "lvl1ppr");
    const defRPr = findChild(lvl1pPr, "defrpr");
    const szRaw = parseInt(getAttr(defRPr, "sz") || "", 10);
    const fontSize =
      Number.isFinite(szRaw) && szRaw > 0
        ? clamp(Math.round((szRaw / 100) * (STAGE_REF_WIDTH_PX / slideWidthPt)), 10, 72)
        : undefined;
    const bold = getAttr(defRPr, "b") === "1" ? true : undefined;
    const algn = (getAttr(lvl1pPr, "algn") || "").toLowerCase();
    const align: "left" | "center" | "right" | undefined =
      algn === "ctr" ? "center" : algn === "r" ? "right" : algn === "l" ? "left" : undefined;
    const color = resolveFillColor(defRPr, theme, clrMap) || undefined;

    const entry: PlaceholderBox = { ...box, fontSize, bold, align, color };
    if (phType && phIdx) map.set(`${phType}:${phIdx}`, entry);
    if (phType && !map.has(`type:${phType}`)) map.set(`type:${phType}`, entry);
    if (phIdx && !map.has(`idx:${phIdx}`)) map.set(`idx:${phIdx}`, entry);
  }
  return map;
}

function fallbackPlaceholderBox(phType: string, fallbackIndex: number): PlaceholderBox {
  switch (phType) {
    case "ctrtitle":
      return { x: 8, y: 24, w: 84, h: 24, fontSize: 42, bold: true, align: "center" };
    case "subtitle":
      return { x: 12, y: 52, w: 76, h: 16, fontSize: 22, align: "center" };
    case "title":
      return { x: 6, y: 6, w: 88, h: 14, fontSize: 32, bold: true, align: "left" };
    case "body":
    case "obj":
      return { x: 6, y: 24, w: 88, h: 64, fontSize: 18, align: "left" };
    default: {
      const y = clamp(12 + fallbackIndex * 18, 8, 74);
      return { x: 7, y, w: 86, h: 18, fontSize: 18, align: "left" };
    }
  }
}

function resolveSlideBackground(
  root: XmlNode,
  theme: PptxTheme,
  clrMap?: Record<string, string>
): string | null {
  const cSld = findFirstDeep(root, "csld");
  const bg = findChild(cSld, "bg");
  if (!bg) return null;

  const bgPr = findChild(bg, "bgpr");
  const fromBgPr = resolveFillColor(bgPr, theme, clrMap);
  if (fromBgPr) return fromBgPr;

  const bgRef = findChild(bg, "bgref");
  if (bgRef) {
    return resolveColorFromContainer(bgRef, theme, clrMap);
  }
  return null;
}

function mapPptxShapeKind(prst: string | undefined): "rect" | "rounded" | "circle" | "line" {
  const p = (prst || "").toLowerCase();
  if (p === "ellipse" || p === "oval" || p === "donut" || p === "pie" || p === "chord") {
    return "circle";
  }
  if (
    p.includes("roundrect") ||
    p.includes("snip") ||
    p.includes("callout") ||
    p === "flowChartAlternateProcess".toLowerCase()
  ) {
    return "rounded";
  }
  if (p === "line" || p.includes("connector") || p === "straightconnector1") {
    return "line";
  }
  return "rect";
}

function resolvePptxFontFamily(typeface: string | undefined, theme: PptxTheme): string | undefined {
  if (!typeface) return undefined;
  const trimmed = typeface.trim();
  if (!trimmed) return undefined;
  if (trimmed === "+mj-lt" || trimmed === "+mj-ea" || trimmed === "+mj-cs") return theme.majorFont;
  if (trimmed === "+mn-lt" || trimmed === "+mn-ea" || trimmed === "+mn-cs") return theme.minorFont;
  return trimmed;
}

function extractPptxTextBlock(
  txBody: XmlNode,
  theme: PptxTheme,
  clrMap: Record<string, string> | undefined,
  slideWidthPt: number,
  phType: string,
  phStyle: PlaceholderBox | undefined,
  fontRefColor: string | null,
  surfaceBg: string
): {
  content: string;
  fontFamily?: string;
  fontSize: number;
  fontWeight: "normal" | "semibold" | "bold";
  align: "left" | "center" | "right";
  color: string;
} | null {
  const paragraphs = findChildren(txBody, "p");
  if (paragraphs.length === 0) return null;

  const lines: string[] = [];
  let firstAlign: "left" | "center" | "right" | undefined;
  let sizeWeightedSum = 0;
  let sizeWeight = 0;
  let boldChars = 0;
  let totalChars = 0;
  let detectedColor: string | null = null;
  let detectedFont: string | undefined;
  let autoNumCounter = 0;

  const isTitlePh = phType === "title" || phType === "ctrtitle";
  const isBodyPh = phType === "body" || phType === "obj";

  for (const p of paragraphs) {
    const pPr = findChild(p, "ppr");
    const algn = (getAttr(pPr, "algn") || "").toLowerCase();
    if (!firstAlign && algn) {
      if (algn === "ctr") firstAlign = "center";
      else if (algn === "r") firstAlign = "right";
      else if (algn === "l" || algn === "just") firstAlign = "left";
    }

    const lvl = parseInt(getAttr(pPr, "lvl") || "0", 10) || 0;
    const hasBuNone = Boolean(findChild(pPr, "bunone"));
    const buCharNode = findChild(pPr, "buchar");
    const buAutoNumNode = findChild(pPr, "buautonum");

    const defRPr = findChild(pPr, "defrpr");
    let lineText = "";

    for (const ch of childElements(p)) {
      if (ch.local === "r" || ch.local === "fld") {
        const rPr = findChild(ch, "rpr");
        const tNode = findChild(ch, "t");
        const text = getNodeText(tNode);
        if (!text) continue;
        lineText += text;

        const charLen = text.trim().length;
        if (charLen > 0) {
          totalChars += charLen;
          const szStr = getAttr(rPr, "sz") || getAttr(defRPr, "sz");
          const szVal = szStr ? parseInt(szStr, 10) : NaN;
          if (Number.isFinite(szVal) && szVal > 0) {
            sizeWeightedSum += (szVal / 100) * charLen;
            sizeWeight += charLen;
          }
          const bAttr = getAttr(rPr, "b") ?? getAttr(defRPr, "b");
          if (bAttr === "1" || bAttr === "true") {
            boldChars += charLen;
          }
          if (!detectedColor) {
            detectedColor =
              resolveFillColor(rPr, theme, clrMap) ||
              resolveFillColor(defRPr, theme, clrMap);
          }
          if (!detectedFont) {
            const latin = findChild(rPr, "latin") || findChild(defRPr, "latin");
            detectedFont = resolvePptxFontFamily(getAttr(latin, "typeface"), theme);
          }
        }
      } else if (ch.local === "br") {
        lineText += "\n";
      } else if (ch.local === "tab") {
        lineText += "  ";
      }
    }

    const trimmedLine = lineText.replace(/\u000b/g, "\n").trim();
    if (!trimmedLine) {
      if (lines.length > 0 && lines[lines.length - 1] !== "") {
        lines.push("");
      }
      continue;
    }

    const indent = lvl > 0 ? "  ".repeat(Math.min(3, lvl)) : "";
    if (!hasBuNone && buAutoNumNode) {
      autoNumCounter++;
      lines.push(`${indent}${autoNumCounter}. ${trimmedLine}`);
    } else if (!hasBuNone && buCharNode) {
      const ch = getAttr(buCharNode, "char") || "•";
      const safeBullet = ch === "•" || ch === "-" || ch === "–" || ch === "▪" || ch === "▸" ? ch : "•";
      lines.push(`${indent}${safeBullet} ${trimmedLine}`);
      autoNumCounter = 0;
    } else if (!hasBuNone && (lvl > 0 || (isBodyPh && paragraphs.length > 1))) {
      lines.push(`${indent}• ${trimmedLine}`);
      autoNumCounter = 0;
    } else {
      lines.push(`${indent}${trimmedLine}`);
      autoNumCounter = 0;
    }
  }

  // Trim trailing empty lines
  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  const content = lines.join("\n").trim();
  if (!content) return null;

  const avgPt = sizeWeight > 0 ? sizeWeightedSum / sizeWeight : 0;
  let fontSize: number;
  if (avgPt > 0) {
    fontSize = clamp(Math.round(avgPt * (STAGE_REF_WIDTH_PX / slideWidthPt)), 10, 72);
  } else if (phStyle?.fontSize) {
    fontSize = phStyle.fontSize;
  } else if (isTitlePh) {
    fontSize = phType === "ctrtitle" ? 40 : 30;
  } else if (phType === "subtitle") {
    fontSize = 20;
  } else {
    fontSize = 17;
  }

  const isMostlyBold = totalChars > 0 && boldChars / totalChars >= 0.5;
  const fontWeight: "normal" | "semibold" | "bold" =
    isMostlyBold || phStyle?.bold || isTitlePh ? "bold" : "normal";

  const align: "left" | "center" | "right" =
    firstAlign || phStyle?.align || (phType === "ctrtitle" || phType === "subtitle" ? "center" : "left");

  let color = detectedColor || phStyle?.color || fontRefColor || (isDarkHex(surfaceBg) ? "#FAF8F8" : "#1C1917");
  // Prevent invisible text on matching background (e.g. inherited dark text on dark slide fill)
  const bgDark = isDarkHex(surfaceBg);
  const txtDark = isDarkHex(color);
  if (bgDark && txtDark && Math.abs(relativeLuminance(surfaceBg) - relativeLuminance(color)) < 0.14) {
    color = "#FAF8F8";
  } else if (!bgDark && !txtDark && Math.abs(relativeLuminance(surfaceBg) - relativeLuminance(color)) < 0.14) {
    color = "#1C1917";
  }

  return {
    content,
    fontFamily: detectedFont || (isTitlePh ? theme.majorFont : theme.minorFont),
    fontSize,
    fontWeight,
    align,
    color,
  };
}

function classifySlideLayout(slideIndex: number, background: string, elements: SlideElement[]): SlideLayout {
  const texts = elements.filter((e) => e.type === "text" && (e.content || "").trim().length > 0);
  if (texts.length === 0) return "blank";
  if (slideIndex === 0 && texts.length <= 3) return "title";
  if (isDarkHex(background) && texts.length <= 2) return "section";

  // Check if there are two side-by-side body boxes
  const bodyBoxes = texts.filter((t) => t.y >= 20 && t.w <= 52);
  const hasLeft = bodyBoxes.some((t) => t.x < 30);
  const hasRight = bodyBoxes.some((t) => t.x >= 44);
  if (hasLeft && hasRight) return "two-column";

  return "title-content";
}

function detectPptxTransition(slideRoot: XmlNode): "none" | "fade" | "slide" {
  const tr = findFirstDeep(slideRoot, "transition");
  if (!tr) return "none";
  if (findChild(tr, "fade") || findChild(tr, "dissolve")) return "fade";
  if (
    findChild(tr, "push") ||
    findChild(tr, "wipe") ||
    findChild(tr, "cover") ||
    findChild(tr, "pull") ||
    findChild(tr, "split")
  ) {
    return "slide";
  }
  return "none";
}

async function extractPptxNotes(zip: SimpleZipArchive, notesPath: string): Promise<string> {
  const notesXmlText = await zip.readText(notesPath);
  if (!notesXmlText) return "";
  const root = parseXml(notesXmlText);
  const spTree = findFirstDeep(root, "sptree");
  if (!spTree) return "";

  const parts: string[] = [];
  for (const sp of findAllDeep(spTree, "sp")) {
    const ph = findFirstDeep(sp, "ph");
    const phType = (getAttr(ph, "type") || "").toLowerCase();
    // Skip slide number / header / footer / slide image placeholders in notes
    if (phType === "sldnum" || phType === "sldimg" || phType === "hdr" || phType === "ftr" || phType === "dt") {
      continue;
    }
    const txBody = findChild(sp, "txbody");
    if (!txBody) continue;
    for (const p of findChildren(txBody, "p")) {
      const text = findAllDeep(p, "t")
        .map((t) => getNodeText(t))
        .join("")
        .trim();
      if (text) parts.push(text);
    }
  }
  return parts.join("\n").trim();
}

async function importPptxBytes(
  bytes: Uint8Array,
  warnings: string[]
): Promise<MoonSlideDeckData> {
  const zip = new SimpleZipArchive(bytes);
  const presXmlText = await zip.readText("ppt/presentation.xml");
  const presRels = parseRelsXml(await zip.readText("ppt/_rels/presentation.xml.rels"));

  // 1) Slide dimensions (default 16:9 widescreen: 12192000 x 6858000 EMUs)
  let slideCx = 12192000;
  let slideCy = 6858000;
  const slidePaths: string[] = [];

  if (presXmlText) {
    const presRoot = parseXml(presXmlText);
    const sldSz = findFirstDeep(presRoot, "sldsz");
    if (sldSz) {
      const cx = parseInt(getAttr(sldSz, "cx") || "", 10);
      const cy = parseInt(getAttr(sldSz, "cy") || "", 10);
      if (Number.isFinite(cx) && cx > 0 && Number.isFinite(cy) && cy > 0) {
        slideCx = cx;
        slideCy = cy;
      }
    }

    const sldIdLst = findFirstDeep(presRoot, "sldidlst");
    if (sldIdLst) {
      for (const sldId of findChildren(sldIdLst, "sldid")) {
        const rId = getAttr(sldId, "r:id", "id");
        if (!rId) continue;
        const rel = presRels.get(rId);
        if (rel) {
          slidePaths.push(resolveZipRelativePath("ppt/presentation.xml", rel.target));
        }
      }
    }
  }

  // Fallback to numeric sort of ppt/slides/slide*.xml if sldIdLst didn't resolve slides
  if (slidePaths.length === 0) {
    const discovered = zip
      .listFiles()
      .filter((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))
      .sort((a, b) => {
        const na = parseInt(/slide(\d+)/i.exec(a)?.[1] || "0", 10);
        const nb = parseInt(/slide(\d+)/i.exec(b)?.[1] || "0", 10);
        return na - nb;
      });
    slidePaths.push(...discovered);
  }

  if (slidePaths.length === 0) {
    throw new Error("No slides were found inside this .pptx presentation.");
  }

  if (slidePaths.length > MAX_IMPORT_SLIDES) {
    warnings.push(`Imported first ${MAX_IMPORT_SLIDES} of ${slidePaths.length} slides for smooth editing.`);
    slidePaths.length = MAX_IMPORT_SLIDES;
  }

  const slideWidthPt = Math.max(360, slideCx / 12700);
  const rootTransform: CoordTransform = {
    offX: 0,
    offY: 0,
    scaleX: 100 / slideCx,
    scaleY: 100 / slideCy,
  };

  // 2) Load default theme
  let defaultThemePath = "ppt/theme/theme1.xml";
  for (const rel of presRels.values()) {
    if (rel.type.toLowerCase().includes("/theme")) {
      defaultThemePath = resolveZipRelativePath("ppt/presentation.xml", rel.target);
      break;
    }
  }
  const themeCache = new Map<string, PptxTheme>();
  const getTheme = async (path: string): Promise<PptxTheme> => {
    const key = path.toLowerCase();
    if (!themeCache.has(key)) {
      themeCache.set(key, await parsePptxTheme(zip, path));
    }
    return themeCache.get(key)!;
  };
  const defaultTheme = await getTheme(defaultThemePath);

  // 3) Cache slide masters & slide layouts (background, clrMap, placeholder boxes)
  interface MasterInfo {
    background: string | null;
    clrMap: Record<string, string>;
    placeholders: Map<string, PlaceholderBox>;
    theme: PptxTheme;
  }
  interface LayoutInfo {
    background: string | null;
    placeholders: Map<string, PlaceholderBox>;
    master: MasterInfo | null;
  }

  const masterCache = new Map<string, MasterInfo>();
  const layoutCache = new Map<string, LayoutInfo>();

  const loadMaster = async (masterPath: string): Promise<MasterInfo> => {
    const key = masterPath.toLowerCase();
    if (masterCache.has(key)) return masterCache.get(key)!;

    const mRels = parseRelsXml(await zip.readText(relsPathForPart(masterPath)));
    let mTheme = defaultTheme;
    for (const rel of mRels.values()) {
      if (rel.type.toLowerCase().includes("/theme")) {
        mTheme = await getTheme(resolveZipRelativePath(masterPath, rel.target));
        break;
      }
    }

    const clrMap: Record<string, string> = {};
    let background: string | null = null;
    let placeholders = new Map<string, PlaceholderBox>();

    const mXmlText = await zip.readText(masterPath);
    if (mXmlText) {
      const mRoot = parseXml(mXmlText);
      const clrMapNode = findFirstDeep(mRoot, "clrmap");
      if (clrMapNode) {
        for (const [k, v] of Object.entries(clrMapNode.attrs)) {
          clrMap[k.toLowerCase()] = v.toLowerCase();
        }
      }
      background = resolveSlideBackground(mRoot, mTheme, clrMap);
      placeholders = extractPlaceholdersFromXml(mRoot, rootTransform, slideWidthPt, mTheme, clrMap);
    }

    const info: MasterInfo = { background, clrMap, placeholders, theme: mTheme };
    masterCache.set(key, info);
    return info;
  };

  const loadLayout = async (layoutPath: string): Promise<LayoutInfo> => {
    const key = layoutPath.toLowerCase();
    if (layoutCache.has(key)) return layoutCache.get(key)!;

    const lRels = parseRelsXml(await zip.readText(relsPathForPart(layoutPath)));
    let master: MasterInfo | null = null;
    for (const rel of lRels.values()) {
      if (rel.type.toLowerCase().includes("slidemaster")) {
        master = await loadMaster(resolveZipRelativePath(layoutPath, rel.target));
        break;
      }
    }

    const activeTheme = master?.theme || defaultTheme;
    const activeClrMap = master?.clrMap;
    let background: string | null = null;
    let placeholders = new Map<string, PlaceholderBox>();

    const lXmlText = await zip.readText(layoutPath);
    if (lXmlText) {
      const lRoot = parseXml(lXmlText);
      background = resolveSlideBackground(lRoot, activeTheme, activeClrMap);
      placeholders = extractPlaceholdersFromXml(
        lRoot,
        rootTransform,
        slideWidthPt,
        activeTheme,
        activeClrMap
      );
    }

    const info: LayoutInfo = { background, placeholders, master };
    layoutCache.set(key, info);
    return info;
  };

  // 4) Parse every slide
  const imageBudget: ImageBudget = { usedBytes: 0, maxBytes: MAX_DECK_IMAGE_BYTES, warned: false };
  const mediaDataUrlCache = new Map<string, string | null>();
  const slides: MoonSlideItem[] = [];

  for (let sIdx = 0; sIdx < slidePaths.length; sIdx++) {
    const slidePath = slidePaths[sIdx];
    const slideXmlText = await zip.readText(slidePath);
    if (!slideXmlText) continue;

    const slideRoot = parseXml(slideXmlText);
    const slideRels = parseRelsXml(await zip.readText(relsPathForPart(slidePath)));

    const layoutRel = Array.from(slideRels.values()).find((r) =>
      r.type.toLowerCase().includes("slidelayout")
    );
    const notesRel = Array.from(slideRels.values()).find((r) =>
      r.type.toLowerCase().includes("notesslide")
    );
    const layoutInfo: LayoutInfo | null = layoutRel
      ? await loadLayout(resolveZipRelativePath(slidePath, layoutRel.target))
      : null;
    const notesPath: string | null = notesRel
      ? resolveZipRelativePath(slidePath, notesRel.target)
      : null;

    const theme = layoutInfo?.master?.theme || defaultTheme;
    const clrMap = layoutInfo?.master?.clrMap;
    const background =
      resolveSlideBackground(slideRoot, theme, clrMap) ||
      layoutInfo?.background ||
      layoutInfo?.master?.background ||
      "#FFFFFF";

    const lookupPh = (phType: string, phIdx: string): PlaceholderBox | undefined => {
      const sources: Array<Map<string, PlaceholderBox> | undefined> = [
        layoutInfo?.placeholders,
        layoutInfo?.master?.placeholders,
      ];
      for (const src of sources) {
        if (!src) continue;
        if (phType && phIdx && src.has(`${phType}:${phIdx}`)) return src.get(`${phType}:${phIdx}`);
        if (phIdx && src.has(`idx:${phIdx}`)) return src.get(`idx:${phIdx}`);
        if (phType && src.has(`type:${phType}`)) return src.get(`type:${phType}`);
      }
      return undefined;
    };

    const resolveSlideMediaUrl = async (rId: string): Promise<string | null> => {
      const rel = slideRels.get(rId);
      if (!rel) return null;
      const mediaPath = resolveZipRelativePath(slidePath, rel.target);
      const cacheKey = mediaPath.toLowerCase();
      if (mediaDataUrlCache.has(cacheKey)) return mediaDataUrlCache.get(cacheKey)!;

      const mime = inferSafeImageMime(mediaPath);
      if (!mime) {
        mediaDataUrlCache.set(cacheKey, null);
        return null;
      }
      const mediaBytes = await zip.readBytes(mediaPath);
      if (!mediaBytes) {
        mediaDataUrlCache.set(cacheKey, null);
        return null;
      }
      const dataUrl = await encodeImageWithBudget(mediaBytes, mime, imageBudget, warnings);
      mediaDataUrlCache.set(cacheKey, dataUrl);
      return dataUrl;
    };

    const elements: SlideElement[] = [];
    let fallbackTextIdx = 0;

    const walkShapeContainer = async (container: XmlNode, transform: CoordTransform) => {
      for (const ch of childElements(container)) {
        if (elements.length >= 48) break;

        // Grouped shapes: compose child transform
        if (ch.local === "grpsp") {
          const grpSpPr = findChild(ch, "grpsppr");
          const xfrm = findChild(grpSpPr, "xfrm");
          let nextTransform = transform;
          if (xfrm) {
            const off = findChild(xfrm, "off");
            const ext = findChild(xfrm, "ext");
            const chOff = findChild(xfrm, "choff");
            const chExt = findChild(xfrm, "chext");
            const gx = parseFloat(getAttr(off, "x") || "0");
            const gy = parseFloat(getAttr(off, "y") || "0");
            const gw = parseFloat(getAttr(ext, "cx") || "0");
            const gh = parseFloat(getAttr(ext, "cy") || "0");
            const cx0 = parseFloat(getAttr(chOff, "x") || "0");
            const cy0 = parseFloat(getAttr(chOff, "y") || "0");
            const cw = parseFloat(getAttr(chExt, "cx") || "0");
            const chh = parseFloat(getAttr(chExt, "cy") || "0");
            if (
              Number.isFinite(gx) &&
              Number.isFinite(gy) &&
              Number.isFinite(cx0) &&
              Number.isFinite(cy0) &&
              gw > 0 &&
              gh > 0 &&
              cw > 0 &&
              chh > 0
            ) {
              const sx = (gw / cw) * transform.scaleX;
              const sy = (gh / chh) * transform.scaleY;
              nextTransform = {
                offX: transform.offX + gx * transform.scaleX - cx0 * sx,
                offY: transform.offY + gy * transform.scaleY - cy0 * sy,
                scaleX: sx,
                scaleY: sy,
              };
            }
          }
          await walkShapeContainer(ch, nextTransform);
          continue;
        }

        // Standard shape / text box (<p:sp>)
        if (ch.local === "sp") {
          const nvSpPr = findChild(ch, "nvsppr");
          const nvPr = findChild(nvSpPr, "nvpr");
          const ph = findChild(nvPr, "ph");
          const phType = (getAttr(ph, "type") || "").toLowerCase();
          const phIdx = getAttr(ph, "idx") || "";
          const phStyle = ph ? lookupPh(phType, phIdx) : undefined;

          const spPr = findChild(ch, "sppr");
          const styleNode = findChild(ch, "style");
          const txBody = findChild(ch, "txbody");

          // Skip empty footer/slide-number/date metadata placeholders
          const rawPlainText = txBody ? getNodeText(txBody).trim() : "";
          if ((phType === "sldnum" || phType === "ftr" || phType === "dt") && !rawPlainText) {
            continue;
          }

          const explicitBox = parseXfrmBox(findChild(spPr, "xfrm"), transform);
          const box =
            explicitBox ||
            phStyle ||
            (rawPlainText ? fallbackPlaceholderBox(phType, fallbackTextIdx++) : null);
          if (!box) continue;

          // Resolve shape fill & stroke
          let fill = resolveFillColor(spPr, theme, clrMap);
          if (!fill && !findChild(spPr, "nofill") && styleNode) {
            const fillRef = findChild(styleNode, "fillref");
            const idx = getAttr(fillRef, "idx");
            if (fillRef && idx && idx !== "0") {
              fill = resolveColorFromContainer(fillRef, theme, clrMap);
            }
          }
          const lnNode = findChild(spPr, "ln");
          let stroke = lnNode ? resolveFillColor(lnNode, theme, clrMap) : null;
          if (!stroke && !findChild(lnNode, "nofill") && styleNode) {
            const lnRef = findChild(styleNode, "lnref");
            const idx = getAttr(lnRef, "idx");
            if (lnRef && idx && idx !== "0") {
              stroke = resolveColorFromContainer(lnRef, theme, clrMap);
            }
          }

          const prstGeom = findChild(spPr, "prstgeom");
          const shapeKind = mapPptxShapeKind(getAttr(prstGeom, "prst"));

          // Emit shape element if it has visible fill or stroke
          if (fill || stroke) {
            elements.push({
              id: uid("el"),
              type: "shape",
              shapeKind,
              x: box.x,
              y: box.y,
              w: box.w,
              h: shapeKind === "line" ? Math.max(0.5, box.h) : Math.max(1.5, box.h),
              fill: shapeKind === "line" ? stroke || fill || "#B81D24" : fill || undefined,
              stroke: shapeKind === "line" ? undefined : stroke || undefined,
            });
          }

          // Emit text element if shape contains non-empty text
          if (txBody && rawPlainText) {
            const fontRef = findChild(styleNode, "fontref");
            const fontRefColor = fontRef ? resolveColorFromContainer(fontRef, theme, clrMap) : null;
            const surfaceBg = fill || background;
            const textBlock = extractPptxTextBlock(
              txBody,
              theme,
              clrMap,
              slideWidthPt,
              phType,
              phStyle,
              fontRefColor,
              surfaceBg
            );
            if (textBlock) {
              const padX = fill ? Math.min(1.5, box.w * 0.08) : 0;
              const padY = fill ? Math.min(1.5, box.h * 0.1) : 0;
              elements.push({
                id: uid("el"),
                type: "text",
                x: round1(clamp(box.x + padX, 0, 95)),
                y: round1(clamp(box.y + padY, 0, 95)),
                w: round1(clamp(box.w - padX * 2, 6, 98)),
                h: round1(clamp(box.h - padY * 2, 5, 95)),
                content: textBlock.content,
                fontFamily: textBlock.fontFamily,
                fontSize: textBlock.fontSize,
                fontWeight: textBlock.fontWeight,
                align: textBlock.align,
                color: textBlock.color,
              });
            }
          }
          continue;
        }

        // Connector / Line (<p:cxnSp>)
        if (ch.local === "cxnsp") {
          const spPr = findChild(ch, "sppr");
          const box = parseXfrmBox(findChild(spPr, "xfrm"), transform);
          if (!box) continue;
          const lnNode = findChild(spPr, "ln");
          const stroke = resolveFillColor(lnNode, theme, clrMap) || "#94A3B8";
          elements.push({
            id: uid("el"),
            type: "shape",
            shapeKind: "line",
            x: box.x,
            y: box.y,
            w: Math.max(2, box.w),
            h: Math.max(0.5, Math.min(2, box.h || 0.6)),
            fill: stroke,
          });
          continue;
        }

        // Picture (<p:pic>)
        if (ch.local === "pic") {
          const spPr = findChild(ch, "sppr");
          const box = parseXfrmBox(findChild(spPr, "xfrm"), transform);
          const blip = findFirstDeep(ch, "blip");
          const rId = getAttr(blip, "r:embed", "r:link");
          if (box && rId) {
            const dataUrl = await resolveSlideMediaUrl(rId);
            if (dataUrl) {
              elements.push({
                id: uid("el"),
                type: "image",
                x: box.x,
                y: box.y,
                w: Math.max(4, box.w),
                h: Math.max(4, box.h),
                imageUrl: dataUrl,
              });
            }
          }
          continue;
        }

        // Graphic frame: Tables (<a:tbl>)
        if (ch.local === "graphicframe") {
          const box = parseXfrmBox(findChild(ch, "xfrm"), transform);
          const tbl = findFirstDeep(ch, "tbl");
          if (!box || !tbl) continue;

          const rows = findChildren(tbl, "tr").map((tr) =>
            findChildren(tr, "tc").map((tc) =>
              findAllDeep(tc, "p")
                .map((p) =>
                  findAllDeep(p, "t")
                    .map((t) => getNodeText(t))
                    .join("")
                    .trim()
                )
                .filter(Boolean)
                .join(" ")
            )
          );
          const nonEmptyRows = rows.filter((r) => r.some((c) => c.length > 0));
          if (nonEmptyRows.length === 0) continue;

          const maxCols = Math.max(1, ...nonEmptyRows.map((r) => r.length));
          const cardFill = isDarkHex(background) ? "#292524" : "#FAF8F8";
          const cardStroke = isDarkHex(background) ? "#44403C" : "#E6DEDE";
          const txtColor = isDarkHex(background) ? "#FAF8F8" : "#1C1917";

          // Card backdrop for table
          elements.push({
            id: uid("el"),
            type: "shape",
            shapeKind: "rounded",
            x: box.x,
            y: box.y,
            w: box.w,
            h: Math.max(12, box.h),
            fill: cardFill,
            stroke: cardStroke,
          });

          if (nonEmptyRows.length <= 7 && maxCols <= 5 && elements.length + nonEmptyRows.length * maxCols <= 46) {
            const rowH = box.h / nonEmptyRows.length;
            const colW = box.w / maxCols;
            // Header strip
            elements.push({
              id: uid("el"),
              type: "shape",
              shapeKind: "rect",
              x: box.x,
              y: box.y,
              w: box.w,
              h: round1(Math.max(4, rowH)),
              fill: theme.colors.accent1 || "#1D4E89",
            });
            for (let r = 0; r < nonEmptyRows.length; r++) {
              for (let c = 0; c < maxCols; c++) {
                const cellVal = nonEmptyRows[r][c] || "";
                if (!cellVal) continue;
                elements.push({
                  id: uid("el"),
                  type: "text",
                  x: round1(box.x + c * colW + 0.8),
                  y: round1(box.y + r * rowH + 0.6),
                  w: round1(Math.max(4, colW - 1.6)),
                  h: round1(Math.max(4, rowH - 1)),
                  content: cellVal,
                  fontSize: r === 0 ? 13 : 12,
                  fontWeight: r === 0 ? "bold" : "normal",
                  align: "left",
                  color: r === 0 ? "#FFFFFF" : txtColor,
                });
              }
            }
          } else {
            const tableText = nonEmptyRows
              .slice(0, 14)
              .map((r) => r.join("  |  "))
              .join("\n");
            elements.push({
              id: uid("el"),
              type: "text",
              x: round1(box.x + 1.5),
              y: round1(box.y + 1.5),
              w: round1(Math.max(8, box.w - 3)),
              h: round1(Math.max(8, box.h - 3)),
              content: tableText,
              fontSize: 13,
              fontWeight: "normal",
              align: "left",
              color: txtColor,
            });
          }
        }
      }
    };

    const spTree = findFirstDeep(slideRoot, "sptree");
    if (spTree) {
      await walkShapeContainer(spTree, rootTransform);
    }

    const notes = notesPath ? await extractPptxNotes(zip, notesPath) : "";
    const transition = detectPptxTransition(slideRoot);
    const layout = classifySlideLayout(sIdx, background, elements);

    slides.push({
      id: uid("slide"),
      layout,
      background,
      accentBar: false,
      notes,
      transition,
      elements,
    });
  }

  if (slides.length === 0) {
    throw new Error("Could not read any slides from this .pptx file.");
  }

  const darkCount = slides.filter((s) => isDarkHex(s.background)).length;
  const deckTheme: MoonSlideDeckData["theme"] =
    darkCount > slides.length / 2 ? "editorial-dark" : "crimson-classic";

  return {
    theme: deckTheme,
    slides,
  };
}

/* ==================== ODP (.odp) OPENDOCUMENT PRESENTATION IMPORTER ==================== */

function parseOdfLengthToCm(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = /^(-?\d+(?:\.\d+)?)\s*(cm|mm|in|pt|px)?$/i.exec(raw.trim());
  if (!m) return null;
  const val = parseFloat(m[1]);
  const unit = (m[2] || "cm").toLowerCase();
  if (!Number.isFinite(val)) return null;
  if (unit === "cm") return val;
  if (unit === "mm") return val / 10;
  if (unit === "in") return val * 2.54;
  if (unit === "pt") return (val * 2.54) / 72;
  if (unit === "px") return (val * 2.54) / 96;
  return val;
}

interface OdpStyleInfo {
  fill?: string;
  stroke?: string;
  color?: string;
  bold?: boolean;
  fontSizePt?: number;
  fontFamily?: string;
  align?: "left" | "center" | "right";
}

function collectOdpStyles(root: XmlNode, map: Map<string, OdpStyleInfo>) {
  for (const st of findAllDeep(root, "style")) {
    const name = getAttr(st, "style:name", "name");
    if (!name) continue;
    const info: OdpStyleInfo = { ...(map.get(name) || {}) };

    const gp = findChild(st, "graphic-properties");
    if (gp) {
      const drawFill = getAttr(gp, "draw:fill");
      if (drawFill === "solid") {
        const fc = normalizeHex(getAttr(gp, "draw:fill-color"));
        if (fc) info.fill = fc;
      }
      const drawStroke = getAttr(gp, "draw:stroke");
      if (drawStroke && drawStroke !== "none") {
        const sc = normalizeHex(getAttr(gp, "svg:stroke-color"));
        if (sc) info.stroke = sc;
      }
    }

    const tp = findChild(st, "text-properties");
    if (tp) {
      const col = normalizeHex(getAttr(tp, "fo:color"));
      if (col) info.color = col;
      if (getAttr(tp, "fo:font-weight") === "bold") info.bold = true;
      const fsRaw = getAttr(tp, "fo:font-size");
      const fsMatch = /^(\d+(?:\.\d+)?)pt$/i.exec(fsRaw || "");
      if (fsMatch) info.fontSizePt = parseFloat(fsMatch[1]);
      const ff = getAttr(tp, "fo:font-family", "style:font-name");
      if (ff) info.fontFamily = ff.replace(/^['"]|['"]$/g, "").split(",")[0].trim();
    }

    const pp = findChild(st, "paragraph-properties");
    if (pp) {
      const align = (getAttr(pp, "fo:text-align") || "").toLowerCase();
      if (align === "center") info.align = "center";
      else if (align === "right" || align === "end") info.align = "right";
      else if (align === "left" || align === "start") info.align = "left";
    }

    map.set(name, info);
  }
}

async function importOdpBytes(
  bytes: Uint8Array,
  warnings: string[]
): Promise<MoonSlideDeckData> {
  const zip = new SimpleZipArchive(bytes);
  const contentText = await zip.readText("content.xml");
  if (!contentText) {
    throw new Error("Could not find content.xml inside this .odp presentation.");
  }

  const contentRoot = parseXml(contentText);
  const stylesText = await zip.readText("styles.xml");
  const stylesRoot = stylesText ? parseXml(stylesText) : undefined;

  // Determine slide page dimensions (default 16:9 28cm x 15.75cm)
  let pageWcm = 28;
  let pageHcm = 15.75;
  const pageLayoutProps =
    findFirstDeep(stylesRoot, "page-layout-properties") ||
    findFirstDeep(contentRoot, "page-layout-properties");
  if (pageLayoutProps) {
    const w = parseOdfLengthToCm(getAttr(pageLayoutProps, "fo:page-width"));
    const h = parseOdfLengthToCm(getAttr(pageLayoutProps, "fo:page-height"));
    if (w && w > 2 && h && h > 2) {
      pageWcm = w;
      pageHcm = h;
    }
  }

  const styleMap = new Map<string, OdpStyleInfo>();
  if (stylesRoot) collectOdpStyles(stylesRoot, styleMap);
  collectOdpStyles(contentRoot, styleMap);

  const presBody = findFirstDeep(contentRoot, "presentation");
  const pages = findChildren(presBody, "page");
  if (pages.length === 0) {
    throw new Error("No slides found inside this .odp presentation.");
  }

  const pageCount = Math.min(pages.length, MAX_IMPORT_SLIDES);
  if (pages.length > MAX_IMPORT_SLIDES) {
    warnings.push(`Imported first ${MAX_IMPORT_SLIDES} of ${pages.length} slides for smooth editing.`);
  }

  const imageBudget: ImageBudget = { usedBytes: 0, maxBytes: MAX_DECK_IMAGE_BYTES, warned: false };
  const slides: MoonSlideItem[] = [];
  const slideWidthPt = Math.max(360, (pageWcm / 2.54) * 72);

  const boxOf = (node: XmlNode): { x: number; y: number; w: number; h: number } | null => {
    const xCm = parseOdfLengthToCm(getAttr(node, "svg:x"));
    const yCm = parseOdfLengthToCm(getAttr(node, "svg:y"));
    const wCm = parseOdfLengthToCm(getAttr(node, "svg:width"));
    const hCm = parseOdfLengthToCm(getAttr(node, "svg:height"));
    if (xCm === null || yCm === null || wCm === null || hCm === null) return null;
    const x = round1(clamp((xCm / pageWcm) * 100, 0, 95));
    const y = round1(clamp((yCm / pageHcm) * 100, 0, 95));
    const w = round1(clamp((wCm / pageWcm) * 100, 2, 100 - x));
    const h = round1(clamp((hCm / pageHcm) * 100, 1, 100 - y));
    return { x, y, w, h };
  };

  const extractOdpText = (container: XmlNode): { text: string; style?: OdpStyleInfo } => {
    const lines: string[] = [];
    let firstStyle: OdpStyleInfo | undefined;

    const visit = (node: XmlNode, inList: boolean) => {
      for (const ch of childElements(node)) {
        if (ch.local === "list") {
          visit(ch, true);
        } else if (ch.local === "list-item") {
          visit(ch, true);
        } else if (ch.local === "p" || ch.local === "h") {
          const txt = getNodeText(ch).replace(/\s+/g, " ").trim();
          if (!txt) continue;
          if (!firstStyle) {
            const pSt = styleMap.get(getAttr(ch, "text:style-name") || "");
            const firstSpan = findFirstDeep(ch, "span");
            const sSt = styleMap.get(getAttr(firstSpan, "text:style-name") || "");
            firstStyle = { ...pSt, ...sSt };
          }
          lines.push(inList ? `• ${txt}` : txt);
        }
      }
    };
    visit(container, false);
    return { text: lines.join("\n").trim(), style: firstStyle };
  };

  for (let i = 0; i < pageCount; i++) {
    const pg = pages[i];
    const dpStyle = styleMap.get(getAttr(pg, "draw:style-name") || "");
    const background = dpStyle?.fill || "#FFFFFF";
    const elements: SlideElement[] = [];
    let notes = "";

    for (const ch of childElements(pg)) {
      if (ch.local === "notes") {
        const noteParts: string[] = [];
        for (const fr of findAllDeep(ch, "text-box")) {
          const { text } = extractOdpText(fr);
          if (text) noteParts.push(text);
        }
        notes = noteParts.join("\n").trim();
        continue;
      }

      if (ch.local === "frame") {
        const box = boxOf(ch);
        if (!box) continue;
        const presClass = (getAttr(ch, "presentation:class") || "").toLowerCase();
        const frameSt = styleMap.get(getAttr(ch, "draw:style-name") || "");

        // Embedded image inside frame
        const imgNode = findChild(ch, "image");
        if (imgNode) {
          const href = getAttr(imgNode, "xlink:href");
          if (href) {
            const mime = inferSafeImageMime(href);
            const imgBytes = mime ? await zip.readBytes(href) : null;
            if (mime && imgBytes) {
              const url = await encodeImageWithBudget(imgBytes, mime, imageBudget, warnings);
              if (url) {
                elements.push({
                  id: uid("el"),
                  type: "image",
                  ...box,
                  imageUrl: url,
                });
              }
            }
          }
          continue;
        }

        // Text box inside frame
        const textBox = findChild(ch, "text-box");
        if (textBox) {
          const { text, style } = extractOdpText(textBox);
          if (!text) continue;
          const isTitle = presClass === "title";
          const isSubtitle = presClass === "subtitle";
          const merged = { ...frameSt, ...style };
          const fontSize = merged.fontSizePt
            ? clamp(Math.round(merged.fontSizePt * (STAGE_REF_WIDTH_PX / slideWidthPt)), 10, 72)
            : isTitle
            ? 34
            : isSubtitle
            ? 20
            : 18;
          elements.push({
            id: uid("el"),
            type: "text",
            ...box,
            content: text,
            fontFamily: merged.fontFamily,
            fontSize,
            fontWeight: merged.bold || isTitle ? "bold" : "normal",
            align: merged.align || (isTitle && i === 0 ? "center" : "left"),
            color: merged.color || (isDarkHex(background) ? "#FAF8F8" : "#1C1917"),
          });
        }
        continue;
      }

      if (
        ch.local === "rect" ||
        ch.local === "ellipse" ||
        ch.local === "circle" ||
        ch.local === "custom-shape" ||
        ch.local === "line"
      ) {
        const st = styleMap.get(getAttr(ch, "draw:style-name") || "");
        let box = boxOf(ch);
        if (!box && ch.local === "line") {
          const x1 = parseOdfLengthToCm(getAttr(ch, "svg:x1"));
          const y1 = parseOdfLengthToCm(getAttr(ch, "svg:y1"));
          const x2 = parseOdfLengthToCm(getAttr(ch, "svg:x2"));
          const y2 = parseOdfLengthToCm(getAttr(ch, "svg:y2"));
          if (x1 !== null && y1 !== null && x2 !== null && y2 !== null) {
            box = {
              x: round1(clamp((Math.min(x1, x2) / pageWcm) * 100, 0, 95)),
              y: round1(clamp((Math.min(y1, y2) / pageHcm) * 100, 0, 95)),
              w: round1(clamp((Math.abs(x2 - x1) / pageWcm) * 100, 2, 98)),
              h: round1(clamp(Math.max(0.6, (Math.abs(y2 - y1) / pageHcm) * 100), 0.6, 95)),
            };
          }
        }
        if (!box) continue;

        const shapeKind: "rect" | "rounded" | "circle" | "line" =
          ch.local === "circle" || ch.local === "ellipse"
            ? "circle"
            : ch.local === "line"
            ? "line"
            : ch.local === "custom-shape"
            ? "rounded"
            : "rect";

        if (st?.fill || st?.stroke || shapeKind === "line") {
          elements.push({
            id: uid("el"),
            type: "shape",
            shapeKind,
            ...box,
            fill: shapeKind === "line" ? st?.stroke || "#B81D24" : st?.fill || undefined,
            stroke: shapeKind === "line" ? undefined : st?.stroke,
          });
        }

        const { text, style } = extractOdpText(ch);
        if (text) {
          const surfaceBg = st?.fill || background;
          elements.push({
            id: uid("el"),
            type: "text",
            x: round1(clamp(box.x + 1, 0, 95)),
            y: round1(clamp(box.y + 1, 0, 95)),
            w: round1(clamp(box.w - 2, 6, 98)),
            h: round1(clamp(box.h - 2, 5, 95)),
            content: text,
            fontSize: style?.fontSizePt
              ? clamp(Math.round(style.fontSizePt * (STAGE_REF_WIDTH_PX / slideWidthPt)), 10, 64)
              : 16,
            fontWeight: style?.bold ? "bold" : "normal",
            align: style?.align || "center",
            color: style?.color || (isDarkHex(surfaceBg) ? "#FAF8F8" : "#1C1917"),
          });
        }
      }
    }

    slides.push({
      id: uid("slide"),
      layout: classifySlideLayout(i, background, elements),
      background,
      accentBar: false,
      notes,
      transition: "none",
      elements,
    });
  }

  const darkCount = slides.filter((s) => isDarkHex(s.background)).length;
  return {
    theme: darkCount > slides.length / 2 ? "editorial-dark" : "crimson-classic",
    slides,
  };
}

/* ==================== PDF (.pdf) -> MOONSIDE DECK IMPORTER ==================== */

async function importPdfToMoonSlideDeck(
  bytes: Uint8Array,
  warnings: string[]
): Promise<MoonSlideDeckData> {
  const { buildPdfDocumentOptions, getPdfJs } = await import("./pdfjsConfig");
  const pdfjsLib = await getPdfJs();
  const task = pdfjsLib.getDocument(
    buildPdfDocumentOptions(bytes) as Parameters<typeof pdfjsLib.getDocument>[0]
  );
  const slides: MoonSlideItem[] = [];
  try {
  const doc = await task.promise;

  const pageCount = Math.min(doc.numPages, MAX_PDF_SLIDES);
  if (doc.numPages > MAX_PDF_SLIDES) {
    warnings.push(`Imported first ${MAX_PDF_SLIDES} of ${doc.numPages} PDF pages as slides.`);
  }

  const imageBudget: ImageBudget = { usedBytes: 0, maxBytes: MAX_DECK_IMAGE_BYTES, warned: false };

  for (let p = 1; p <= pageCount; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const pageW = Math.max(1, viewport.width);
    const pageH = Math.max(1, viewport.height);
    const content = await page.getTextContent();

    interface PdfLine {
      yTop: number;
      minX: number;
      maxX: number;
      height: number;
      bold: boolean;
      parts: Array<{ x: number; str: string }>;
    }

    const lines: PdfLine[] = [];
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const tr = item.transform;
      const x = tr[4];
      const yPdf = tr[5];
      const h = Math.abs(tr[3]) || Math.abs(item.height) || 12;
      const yTop = pageH - yPdf - h;
      const w = Math.max(8, item.width || item.str.length * h * 0.5);
      const fontName = ("fontName" in item ? String(item.fontName || "") : "").toLowerCase();
      const isBold = fontName.includes("bold") || fontName.includes("black") || fontName.includes("heavy");

      const existing = lines.find(
        (l) =>
          Math.abs(l.yTop - yTop) <= Math.max(4, h * 0.45) &&
          // Don't merge distant columns into one line
          x - l.maxX < pageW * 0.16 &&
          l.minX - (x + w) < pageW * 0.16
      );
      if (existing) {
        existing.parts.push({ x, str: item.str });
        existing.minX = Math.min(existing.minX, x);
        existing.maxX = Math.max(existing.maxX, x + w);
        existing.height = Math.max(existing.height, h);
        existing.bold = existing.bold || isBold;
      } else {
        lines.push({
          yTop,
          minX: x,
          maxX: x + w,
          height: h,
          bold: isBold,
          parts: [{ x, str: item.str }],
        });
      }
    }

    // Group adjacent vertical lines with matching font size & column alignment into clean text boxes
    lines.sort((a, b) => a.yTop - b.yTop || a.minX - b.minX);
    interface PdfBlock {
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      maxHeight: number;
      bold: boolean;
      texts: string[];
    }
    const blocks: PdfBlock[] = [];
    for (const line of lines) {
      line.parts.sort((a, b) => a.x - b.x);
      const text = line.parts
        .map((pt) => pt.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;

      const prev = blocks.find(
        (b) =>
          Math.abs(b.minX - line.minX) <= pageW * 0.08 &&
          line.yTop - b.maxY >= -4 &&
          line.yTop - b.maxY <= Math.max(16, b.maxHeight * 1.45) &&
          Math.abs(b.maxHeight - line.height) <= Math.max(4, b.maxHeight * 0.3)
      );

      if (prev) {
        prev.texts.push(text);
        prev.minX = Math.min(prev.minX, line.minX);
        prev.maxX = Math.max(prev.maxX, line.maxX);
        prev.maxY = Math.max(prev.maxY, line.yTop + line.height);
        prev.bold = prev.bold && line.bold;
      } else {
        blocks.push({
          minX: line.minX,
          maxX: line.maxX,
          minY: line.yTop,
          maxY: line.yTop + line.height,
          maxHeight: line.height,
          bold: line.bold,
          texts: [text],
        });
      }
    }

    const totalTextLen = blocks.reduce((acc, b) => acc + b.texts.join(" ").length, 0);
    const elements: SlideElement[] = [];

    // If the PDF slide has minimal/no selectable text (e.g. visual slide deck or scan), render page snapshot
    if (totalTextLen < 12 && typeof document !== "undefined") {
      try {
        const renderScale = Math.min(1.5, 960 / pageW);
        const rv = page.getViewport({ scale: renderScale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(rv.width));
        canvas.height = Math.max(1, Math.round(rv.height));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: rv, canvas }).promise;
          const blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, "image/jpeg", 0.78)
          );
          if (blob) {
            const imgBytes = new Uint8Array(await blob.arrayBuffer());
            const url = await encodeImageWithBudget(imgBytes, "image/jpeg", imageBudget, warnings);
            if (url) {
              elements.push({
                id: uid("el"),
                type: "image",
                x: 0,
                y: 0,
                w: 100,
                h: 100,
                imageUrl: url,
              });
            }
          }
        }
      } catch {
        // Fall through to text blocks if canvas render fails
      }
    }

    if (elements.length === 0) {
      const heights = blocks.map((b) => b.maxHeight).sort((a, b) => a - b);
      const medianH = heights.length > 0 ? heights[Math.floor(heights.length * 0.5)] : 14;

      for (const blk of blocks.slice(0, 24)) {
        const x = round1(clamp((blk.minX / pageW) * 100, 2, 92));
        const y = round1(clamp((blk.minY / pageH) * 100, 2, 90));
        const rawW = ((blk.maxX - blk.minX) / pageW) * 100 + 4;
        const rawH = ((blk.maxY - blk.minY) / pageH) * 100 + 4;
        const w = round1(clamp(rawW, 14, 98 - x));
        const h = round1(clamp(rawH, 7, 98 - y));
        const fontSize = clamp(Math.round(blk.maxHeight * (STAGE_REF_WIDTH_PX / pageW)), 11, 56);
        const isHeading = blk.maxHeight >= medianH * 1.25 || blk.bold;
        const centered = Math.abs(x + w / 2 - 50) < 9 && w < 78;

        elements.push({
          id: uid("el"),
          type: "text",
          x,
          y,
          w,
          h,
          content: blk.texts.join("\n"),
          fontSize,
          fontWeight: isHeading ? "bold" : "normal",
          align: centered ? "center" : "left",
          color: "#1C1917",
        });
      }
    }

    slides.push({
      id: uid("slide"),
      layout: classifySlideLayout(p - 1, "#FFFFFF", elements),
      background: "#FFFFFF",
      accentBar: elements.every((e) => e.type !== "image"),
      notes: "",
      transition: "none",
      elements,
    });

    try {
      page.cleanup();
    } catch {
      // ignore
    }
  }
  } finally {
    await task.destroy().catch(() => {});
  }

  if (slides.length === 0) {
    throw new Error("Could not extract any slides from this PDF file.");
  }

  return {
    theme: "crimson-classic",
    slides,
  };
}

/* ==================== MARKDOWN (.md) & PLAIN TEXT (.txt) DECK IMPORTER ==================== */

export function markdownToMoonSlideDeck(md: string): MoonSlideDeckData {
  // Strip optional YAML frontmatter (Marp / Pandoc decks)
  const cleaned = md.replace(/\r\n/g, "\n").replace(/^---\n[\s\S]*?\n---\n+/, "").trim();
  if (!cleaned) {
    return {
      theme: "crimson-classic",
      slides: [
        {
          id: uid("slide"),
          layout: "title",
          background: "#FFFFFF",
          accentBar: true,
          notes: "",
          transition: "none",
          elements: [],
        },
      ],
    };
  }

  // Split by explicit slide separators (--- or ***) first; otherwise split on top-level headings
  let chunks: string[];
  if (/^\s*(?:---+|\*\*\*+)\s*$/m.test(cleaned)) {
    chunks = cleaned
      .split(/^\s*(?:---+|\*\*\*+)\s*$/m)
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (/^#{1,2}\s+/m.test(cleaned)) {
    chunks = cleaned
      .split(/(?=^#{1,2}\s+)/m)
      .map((s) => s.trim())
      .filter(Boolean);
  } else {
    chunks = cleaned
      .split(/\n{3,}/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (chunks.length === 0) {
    return {
      theme: "crimson-classic",
      slides: [
        {
          id: uid("slide"),
          layout: "title",
          background: "#FFFFFF",
          accentBar: true,
          notes: "",
          transition: "none",
          elements: [],
        },
      ],
    };
  }

  const slides: MoonSlideItem[] = chunks.slice(0, MAX_IMPORT_SLIDES).map((chunk, idx) => {
    let notes = "";
    const noteMatch = /<!--\s*notes?\s*:\s*([\s\S]*?)-->/i.exec(chunk);
    let bodyChunk = chunk;
    if (noteMatch) {
      notes = noteMatch[1].trim();
      bodyChunk = chunk.replace(noteMatch[0], "").trim();
    }

    const lines = bodyChunk.split("\n");
    let title = "";
    let subtitle = "";
    const bodyLines: string[] = [];

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^Note:\s+/i.test(trimmed)) {
        notes = [notes, trimmed.replace(/^Note:\s+/i, "")].filter(Boolean).join("\n");
        continue;
      }
      const h1 = /^#\s+(.+)$/.exec(trimmed);
      const h2 = /^#{2,6}\s+(.+)$/.exec(trimmed);
      if (h1 && !title) {
        title = h1[1].replace(/\*\*|__/g, "").trim();
      } else if (h2 && !title) {
        title = h2[1].replace(/\*\*|__/g, "").trim();
      } else if (h2 && idx === 0 && !subtitle && bodyLines.length === 0) {
        subtitle = h2[1].replace(/\*\*|__/g, "").trim();
      } else {
        const cleanBullet = trimmed
          .replace(/^[-*+]\s+/, "• ")
          .replace(/\*\*([^*]+)\*\*/g, "$1")
          .replace(/\*([^*]+)\*/g, "$1")
          .replace(/`([^`]+)`/g, "$1");
        bodyLines.push(cleanBullet);
      }
    }

    if (!title && bodyLines.length > 0) {
      title = bodyLines.shift()!.replace(/^•\s+/, "");
    }

    const elements: SlideElement[] = [];
    const isCover = idx === 0 && bodyLines.length <= 2;

    if (isCover) {
      elements.push({
        id: uid("el"),
        type: "text",
        x: 8,
        y: 26,
        w: 84,
        h: 22,
        content: title || "Imported Presentation",
        fontSize: 40,
        fontWeight: "bold",
        align: "center",
        color: "#1C1917",
      });
      const subText = [subtitle, ...bodyLines].filter(Boolean).join("\n");
      if (subText) {
        elements.push({
          id: uid("el"),
          type: "text",
          x: 14,
          y: 52,
          w: 72,
          h: 20,
          content: subText,
          fontSize: 20,
          fontWeight: "normal",
          align: "center",
          color: "#57534E",
        });
      }
    } else {
      if (title) {
        elements.push({
          id: uid("el"),
          type: "text",
          x: 6,
          y: 8,
          w: 88,
          h: 14,
          content: title,
          fontSize: 30,
          fontWeight: "bold",
          align: "left",
          color: "#1C1917",
        });
      }
      const combinedBody = [subtitle, ...bodyLines].filter(Boolean).join("\n");
      if (combinedBody) {
        elements.push({
          id: uid("el"),
          type: "text",
          x: 6,
          y: title ? 26 : 12,
          w: 88,
          h: title ? 64 : 76,
          content: combinedBody,
          fontSize: 18,
          fontWeight: "normal",
          align: "left",
          color: "#292524",
        });
      }
    }

    return {
      id: uid("slide"),
      layout: isCover ? "title" : "title-content",
      background: "#FFFFFF",
      accentBar: true,
      notes,
      transition: "fade",
      elements,
    };
  });

  return {
    theme: "crimson-classic",
    slides,
  };
}

export function plainTextToMoonSlideDeck(text: string): MoonSlideDeckData {
  return markdownToMoonSlideDeck(text);
}

/* ==================== UNIFIED ENTRY POINT ==================== */

function stripSlideExtension(fileName: string): string {
  const stripped = fileName
    .replace(/\.(pptx|odp|pdf|md|markdown|txt|ppt|key)$/i, "")
    .trim();
  return stripped || "Imported Presentation";
}

export async function importPresentationFileToMoonSlide(file: {
  name: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
}): Promise<ImportedMoonSlideResult> {
  const rawBuf = await file.arrayBuffer();
  const bytes = new Uint8Array(rawBuf);
  if (bytes.byteLength === 0) {
    throw new Error("The selected presentation file is empty.");
  }

  const lower = file.name.toLowerCase();
  const warnings: string[] = [];

  if (lower.endsWith(".ppt") || isOle2BinaryMagic(bytes)) {
    throw new Error(
      "Legacy binary .ppt files cannot be read directly. Save or export as .pptx, .odp, or .pdf and import again."
    );
  }

  if (lower.endsWith(".key")) {
    throw new Error(
      "Apple Keynote (.key) files should be exported as .pptx or .pdf from Keynote before importing."
    );
  }

  let data: MoonSlideDeckData;
  let formatLabel = "Presentation";

  if (lower.endsWith(".pptx")) {
    data = await importPptxBytes(bytes, warnings);
    formatLabel = "PPTX";
  } else if (lower.endsWith(".odp")) {
    data = await importOdpBytes(bytes, warnings);
    formatLabel = "ODP";
  } else if (isZipMagic(bytes)) {
    const zip = new SimpleZipArchive(bytes);
    if (zip.has("content.xml") && !zip.has("ppt/presentation.xml")) {
      data = await importOdpBytes(bytes, warnings);
      formatLabel = "ODP";
    } else if (zip.has("ppt/presentation.xml") || zip.listFiles().some((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))) {
      data = await importPptxBytes(bytes, warnings);
      formatLabel = "PPTX";
    } else {
      throw new Error(
        "This archive does not appear to be a .pptx or .odp presentation."
      );
    }
  } else if (lower.endsWith(".pdf") || isPdfMagic(bytes)) {
    data = await importPdfToMoonSlideDeck(bytes, warnings);
    formatLabel = "PDF";
  } else {
    const text = new TextDecoder("utf-8").decode(bytes);
    if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
      data = markdownToMoonSlideDeck(text);
      formatLabel = "Markdown";
    } else {
      data = plainTextToMoonSlideDeck(text);
      formatLabel = "Outline";
    }
  }

  return {
    title: stripSlideExtension(file.name),
    data,
    formatLabel,
    slideCount: data.slides.length,
    warnings,
  };
}
