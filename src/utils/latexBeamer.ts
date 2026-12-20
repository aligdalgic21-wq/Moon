/**
 * Native Beamer presentation support for MoonLaTeX.
 * Parses \documentclass[...]{beamer}, themes (\usetheme, \usecolortheme, \usefonttheme),
 * \setbeamercolor / \setbeamertemplate overrides, frame headers, overlay specs (<...>),
 * column widths, and shared styling tokens for live preview, HTML export, and PDF export.
 */

import { resolveLatexColor } from "./latexPackageRuntime";

export interface BeamerAspectRatio {
  code: string;
  label: string;
  widthPx: number;
  heightPx: number;
  pdfWidthPt: number;
  pdfHeightPt: number;
}

export type BeamerLayoutStyle = "banner" | "headline" | "metropolis" | "clean";

export interface BeamerThemePalette {
  primary: string;
  primaryDark: string;
  secondary: string;
  accent: string;
  canvasBg: string;
  textColor: string;
  mutedColor: string;
  frameTitleBg: string;
  frameTitleFg: string;
  frameSubtitleFg: string;
  titleCardBg: string;
  titleCardFg: string;
  alertColor: string;
  alertBg: string;
  exampleColor: string;
  exampleBg: string;
  blockBg: string;
  footlineBg: string;
  footlineFg: string;
  layoutStyle: BeamerLayoutStyle;
  roundedBlocks: boolean;
  darkCanvas: boolean;
}

export interface BeamerConfig {
  isBeamer: boolean;
  documentClass: string;
  classOptions: string[];
  theme: string;
  colorTheme: string;
  fontTheme: string;
  aspectRatio: BeamerAspectRatio;
  defaultVAlign: "top" | "center" | "bottom";
  showFootline: boolean;
  minimalFootline: boolean;
  showHeadline: boolean;
  showProgressBar: boolean;
  fontFamily: string;
  palette: BeamerThemePalette;
}

export interface BeamerThemeSpec {
  name: string;
  detail: string;
}

export const BEAMER_THEMES: BeamerThemeSpec[] = [
  { name: "Madrid", detail: "Rounded banner & 3-part footline" },
  { name: "metropolis", detail: "Modern dark header & orange accent" },
  { name: "Berlin", detail: "Top section bar & classic academic style" },
  { name: "Warsaw", detail: "Split headline & shadowed blocks" },
  { name: "Boadilla", detail: "Compact banner & infolines footer" },
  { name: "CambridgeUS", detail: "Crimson & gray MIT/Cambridge look" },
  { name: "AnnArbor", detail: "Navy & maize academic presentation" },
  { name: "Frankfurt", detail: "Clean section strip with frame dots" },
  { name: "Copenhagen", detail: "Two-column split header & footer" },
  { name: "Darmstadt", detail: "Minimalist section header" },
  { name: "Dresden", detail: "Mini-frame navigation headline" },
  { name: "Singapore", detail: "Soft gradient headline & clean body" },
  { name: "Pittsburgh", detail: "Minimalist right-aligned title" },
  { name: "Rochester", detail: "Solid header bar without navigation" },
  { name: "default", detail: "Standard clean Beamer slides" },
  { name: "moloch", detail: "Modern Metropolis fork" },
  { name: "Ilmenau", detail: "Section headline & infolines" },
  { name: "Szeged", detail: "Horizontal rule section bars" },
  { name: "Montpellier", detail: "Section tree header" },
  { name: "PaloAlto", detail: "Sidebar navigation layout" },
  { name: "Berkeley", detail: "Classic left-accent academic theme" },
  { name: "EastLansing", detail: "Green & white banner theme" },
];

export const BEAMER_COLOR_THEMES: BeamerThemeSpec[] = [
  { name: "default", detail: "Classic Beamer academic blue" },
  { name: "beaver", detail: "Crimson titles on soft gray headers" },
  { name: "spruce", detail: "Deep forest green academic palette" },
  { name: "crane", detail: "Warm amber & golden orange" },
  { name: "whale", detail: "Deep dark navy headers" },
  { name: "dolphin", detail: "Soft indigo & cool blue accents" },
  { name: "orchid", detail: "Classic blue blocks & structure" },
  { name: "wolverine", detail: "Navy & gold university palette" },
  { name: "beetle", detail: "Cool slate gray & royal blue" },
  { name: "seahorse", detail: "Light periwinkle & slate headers" },
  { name: "dove", detail: "Minimalist monochrome grayscale" },
  { name: "seagull", detail: "Neutral silver & charcoal" },
  { name: "albatross", detail: "Dark midnight navy slides" },
  { name: "rose", detail: "Soft tinted block backgrounds" },
  { name: "lily", detail: "Light neutral structure accents" },
  { name: "fly", detail: "Dark charcoal background" },
];

const ASPECT_RATIOS: Record<string, BeamerAspectRatio> = {
  "43": { code: "43", label: "4:3", widthPx: 768, heightPx: 576, pdfWidthPt: 640, pdfHeightPt: 480 },
  "169": { code: "169", label: "16:9", widthPx: 848, heightPx: 477, pdfWidthPt: 720, pdfHeightPt: 405 },
  "1610": { code: "1610", label: "16:10", widthPx: 832, heightPx: 520, pdfWidthPt: 720, pdfHeightPt: 450 },
  "149": { code: "149", label: "14:9", widthPx: 812, heightPx: 522, pdfWidthPt: 700, pdfHeightPt: 450 },
  "141": { code: "141", label: "1.41:1", widthPx: 812, heightPx: 576, pdfWidthPt: 680, pdfHeightPt: 482 },
  "54": { code: "54", label: "5:4", widthPx: 760, heightPx: 608, pdfWidthPt: 650, pdfHeightPt: 520 },
  "32": { code: "32", label: "3:2", widthPx: 810, heightPx: 540, pdfWidthPt: 720, pdfHeightPt: 480 },
};

const HEADLINE_THEMES = new Set([
  "berlin",
  "warsaw",
  "copenhagen",
  "darmstadt",
  "frankfurt",
  "ilmenau",
  "szeged",
  "singapore",
  "dresden",
  "malmoe",
  "luebeck",
  "juanlespins",
  "antibes",
  "montpellier",
]);

const BANNER_THEMES = new Set([
  "madrid",
  "boadilla",
  "annarbor",
  "cambridgeus",
  "rochester",
  "eastlansing",
]);

function readBalancedBracesLocal(
  src: string,
  openPos: number
): { value: string; nextPos: number } | null {
  if (src[openPos] !== "{") return null;
  let depth = 1;
  let i = openPos + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "{") depth++;
    else if (src[i] === "}") depth--;
    i++;
  }
  if (depth !== 0) return null;
  return { value: src.slice(openPos + 1, i - 1), nextPos: i };
}

function readBracketLocal(
  src: string,
  openPos: number
): { value: string; nextPos: number } | null {
  if (src[openPos] !== "[") return null;
  let depth = 1;
  let i = openPos + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "[") depth++;
    else if (src[i] === "]") depth--;
    i++;
  }
  if (depth !== 0) return null;
  return { value: src.slice(openPos + 1, i - 1), nextPos: i };
}

export function parseDocumentClass(source: string): {
  documentClass: string;
  options: string[];
} {
  const m = /\\documentclass(?:\s*\[([^\]]*)\])?\s*\{([^}]+)\}/.exec(source);
  if (!m) {
    return { documentClass: "", options: [] };
  }
  const options = (m[1] || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const documentClass = m[2].trim().toLowerCase();
  return { documentClass, options };
}

function defaultBeamerPalette(): BeamerThemePalette {
  return {
    primary: "#26428B",
    primaryDark: "#192D63",
    secondary: "#3B5998",
    accent: "#26428B",
    canvasBg: "#FFFFFF",
    textColor: "#111827",
    mutedColor: "#475569",
    frameTitleBg: "#26428B",
    frameTitleFg: "#FFFFFF",
    frameSubtitleFg: "#DBEAFE",
    titleCardBg: "#26428B",
    titleCardFg: "#FFFFFF",
    alertColor: "#B91C1C",
    alertBg: "#FEF2F2",
    exampleColor: "#15803D",
    exampleBg: "#F0FDF4",
    blockBg: "#EFF4FC",
    footlineBg: "#1E3A78",
    footlineFg: "#FFFFFF",
    layoutStyle: "clean",
    roundedBlocks: true,
    darkCanvas: false,
  };
}

function applyStructuralTheme(theme: string, p: BeamerThemePalette): void {
  if (theme === "metropolis" || theme === "moloch") {
    p.layoutStyle = "metropolis";
    p.primary = "#23373B";
    p.primaryDark = "#172629";
    p.secondary = "#375157";
    p.accent = "#EB811B";
    p.canvasBg = "#FAFAFA";
    p.textColor = "#1F2937";
    p.mutedColor = "#52606D";
    p.frameTitleBg = "#23373B";
    p.frameTitleFg = "#FFFFFF";
    p.frameSubtitleFg = "#CBD5E1";
    p.titleCardBg = "transparent";
    p.titleCardFg = "#23373B";
    p.alertColor = "#D96B07";
    p.alertBg = "#FFF7ED";
    p.exampleColor = "#147A5A";
    p.exampleBg = "#ECFDF5";
    p.blockBg = "#F1F5F6";
    p.footlineBg = "transparent";
    p.footlineFg = "#64748B";
    p.roundedBlocks = false;
    return;
  }

  if (theme === "cambridgeus") {
    p.layoutStyle = "banner";
    p.primary = "#8B1A1A";
    p.primaryDark = "#631212";
    p.secondary = "#A62626";
    p.accent = "#8B1A1A";
    p.frameTitleBg = "#EFEFEF";
    p.frameTitleFg = "#8B1A1A";
    p.frameSubtitleFg = "#57534E";
    p.titleCardBg = "#8B1A1A";
    p.titleCardFg = "#FFFFFF";
    p.blockBg = "#F8F4F4";
    p.footlineBg = "#8B1A1A";
    p.footlineFg = "#FFFFFF";
    return;
  }

  if (theme === "annarbor") {
    p.layoutStyle = "banner";
    p.primary = "#00274C";
    p.primaryDark = "#001A33";
    p.secondary = "#1B4B7A";
    p.accent = "#FFCB05";
    p.frameTitleBg = "#FFCB05";
    p.frameTitleFg = "#00274C";
    p.frameSubtitleFg = "#1E3A5F";
    p.titleCardBg = "#00274C";
    p.titleCardFg = "#FFCB05";
    p.blockBg = "#F1F5FA";
    p.footlineBg = "#00274C";
    p.footlineFg = "#FFFFFF";
    return;
  }

  if (theme === "eastlansing") {
    p.layoutStyle = "banner";
    p.primary = "#18453B";
    p.primaryDark = "#0E2D26";
    p.secondary = "#256657";
    p.accent = "#18453B";
    p.frameTitleBg = "#18453B";
    p.frameTitleFg = "#FFFFFF";
    p.frameSubtitleFg = "#D1FAE5";
    p.titleCardBg = "#18453B";
    p.titleCardFg = "#FFFFFF";
    p.blockBg = "#EFF8F5";
    p.footlineBg = "#18453B";
    p.footlineFg = "#FFFFFF";
    return;
  }

  if (HEADLINE_THEMES.has(theme)) {
    p.layoutStyle = "headline";
    return;
  }

  if (BANNER_THEMES.has(theme)) {
    p.layoutStyle = "banner";
    return;
  }

  // Clean light default / Pittsburgh / Berkeley / etc.
  p.layoutStyle = "clean";
  p.frameTitleBg = "transparent";
  p.frameTitleFg = p.primary;
  p.frameSubtitleFg = "#64748B";
  p.footlineBg = "transparent";
  p.footlineFg = "#64748B";
}

function applyColorTheme(colorTheme: string, p: BeamerThemePalette): void {
  const ct = colorTheme.toLowerCase();
  if (!ct || ct === "default") return;

  if (ct === "beaver") {
    p.primary = "#A61C1C";
    p.primaryDark = "#7F1D1D";
    p.secondary = "#52525B";
    p.accent = "#A61C1C";
    p.frameTitleBg = "#F1F5F9";
    p.frameTitleFg = "#A61C1C";
    p.frameSubtitleFg = "#475569";
    p.titleCardBg = "#F1F5F9";
    p.titleCardFg = "#A61C1C";
    p.blockBg = "#F8FAFC";
    p.footlineBg = "#7F1D1D";
    p.footlineFg = "#FFFFFF";
  } else if (ct === "spruce") {
    p.primary = "#14532D";
    p.primaryDark = "#0C3B20";
    p.secondary = "#166534";
    p.accent = "#15803D";
    p.frameTitleBg = p.layoutStyle === "clean" ? "transparent" : "#14532D";
    p.frameTitleFg = p.layoutStyle === "clean" ? "#14532D" : "#FFFFFF";
    p.frameSubtitleFg = p.layoutStyle === "clean" ? "#475569" : "#DCFCE7";
    p.titleCardBg = "#14532D";
    p.titleCardFg = "#FFFFFF";
    p.blockBg = "#F0FDF4";
    p.footlineBg = p.layoutStyle === "clean" ? "transparent" : "#14532D";
    p.footlineFg = p.layoutStyle === "clean" ? "#475569" : "#FFFFFF";
  } else if (ct === "crane") {
    p.primary = "#B45309";
    p.primaryDark = "#92400E";
    p.secondary = "#F59E0B";
    p.accent = "#D97706";
    p.frameTitleBg = "#FDE68A";
    p.frameTitleFg = "#1C1917";
    p.frameSubtitleFg = "#78350F";
    p.titleCardBg = "#F59E0B";
    p.titleCardFg = "#1C1917";
    p.blockBg = "#FFFBEB";
    p.footlineBg = "#D97706";
    p.footlineFg = "#FFFFFF";
  } else if (ct === "wolverine") {
    p.primary = "#1E3A8A";
    p.primaryDark = "#172554";
    p.secondary = "#EAB308";
    p.accent = "#CA8A04";
    p.frameTitleBg = "#FEF08A";
    p.frameTitleFg = "#1E3A8A";
    p.frameSubtitleFg = "#334155";
    p.titleCardBg = "#EAB308";
    p.titleCardFg = "#1E3A8A";
    p.blockBg = "#EFF6FF";
    p.footlineBg = "#1E3A8A";
    p.footlineFg = "#FFFFFF";
  } else if (ct === "whale" || ct === "dolphin" || ct === "orchid") {
    p.primary = ct === "dolphin" ? "#312E81" : "#1E3A8A";
    p.primaryDark = "#172554";
    p.secondary = "#3730A3";
    p.accent = p.primary;
    p.frameTitleBg = p.layoutStyle === "clean" ? "transparent" : p.primary;
    p.frameTitleFg = p.layoutStyle === "clean" ? p.primary : "#FFFFFF";
    p.frameSubtitleFg = p.layoutStyle === "clean" ? "#64748B" : "#DBEAFE";
    p.titleCardBg = p.primary;
    p.titleCardFg = "#FFFFFF";
    p.blockBg = "#EEF2FF";
    p.footlineBg = p.layoutStyle === "clean" ? "transparent" : p.primaryDark;
    p.footlineFg = p.layoutStyle === "clean" ? "#475569" : "#FFFFFF";
  } else if (ct === "seahorse") {
    p.primary = "#3B5998";
    p.primaryDark = "#2B4275";
    p.secondary = "#64748B";
    p.accent = "#3B5998";
    p.frameTitleBg = "#E2E8F5";
    p.frameTitleFg = "#1E3A8A";
    p.frameSubtitleFg = "#475569";
    p.titleCardBg = "#E2E8F5";
    p.titleCardFg = "#1E3A8A";
    p.blockBg = "#F1F5FB";
    p.footlineBg = "#3B5998";
    p.footlineFg = "#FFFFFF";
  } else if (ct === "beetle") {
    p.primary = "#1E3A8A";
    p.primaryDark = "#0F172A";
    p.secondary = "#475569";
    p.canvasBg = "#F1F5F9";
    p.frameTitleBg = "#334155";
    p.frameTitleFg = "#FFFFFF";
    p.titleCardBg = "#1E293B";
    p.titleCardFg = "#FFFFFF";
    p.blockBg = "#E2E8F0";
    p.footlineBg = "#1E293B";
    p.footlineFg = "#FFFFFF";
  } else if (ct === "dove" || ct === "seagull") {
    p.primary = "#1F2937";
    p.primaryDark = "#111827";
    p.secondary = "#4B5563";
    p.accent = "#374151";
    p.frameTitleBg = ct === "seagull" ? "#E5E7EB" : "transparent";
    p.frameTitleFg = "#111827";
    p.frameSubtitleFg = "#4B5563";
    p.titleCardBg = ct === "seagull" ? "#F3F4F6" : "transparent";
    p.titleCardFg = "#111827";
    p.blockBg = "#F3F4F6";
    p.footlineBg = ct === "seagull" ? "#E5E7EB" : "transparent";
    p.footlineFg = "#374151";
  } else if (ct === "albatross" || ct === "fly") {
    p.darkCanvas = true;
    p.canvasBg = ct === "albatross" ? "#0F1E46" : "#1F2937";
    p.textColor = "#F8FAFC";
    p.mutedColor = "#CBD5E1";
    p.primary = ct === "albatross" ? "#60A5FA" : "#94A3B8";
    p.primaryDark = ct === "albatross" ? "#0A1533" : "#111827";
    p.secondary = "#334155";
    p.accent = "#FBBF24";
    p.frameTitleBg = ct === "albatross" ? "#0A1533" : "#111827";
    p.frameTitleFg = "#F8FAFC";
    p.frameSubtitleFg = "#93C5FD";
    p.titleCardBg = ct === "albatross" ? "#1E3A8A" : "#374151";
    p.titleCardFg = "#FFFFFF";
    p.alertColor = "#FCA5A5";
    p.alertBg = "rgba(185, 28, 28, 0.25)";
    p.exampleColor = "#86EFAC";
    p.exampleBg = "rgba(21, 128, 61, 0.25)";
    p.blockBg = "rgba(255, 255, 255, 0.08)";
    p.footlineBg = ct === "albatross" ? "#0A1533" : "#111827";
    p.footlineFg = "#CBD5E1";
  } else if (ct === "rose" || ct === "lily") {
    p.blockBg = ct === "rose" ? "#EEF2FA" : "#F8FAFC";
  }
}

export function parseBeamerConfig(
  preamble: string,
  fullSource: string,
  customColors?: Map<string, string>
): BeamerConfig {
  const { documentClass, options } = parseDocumentClass(preamble || fullSource);
  const isBeamer =
    documentClass === "beamer" ||
    (!documentClass &&
      /\\(?:begin\{frame\}|usetheme\b|usecolortheme\b|frametitle\b|titlepage\b)/.test(fullSource));

  let aspectRatio = ASPECT_RATIOS["43"];
  let defaultVAlign: "top" | "center" | "bottom" = "center";

  for (const rawOpt of options) {
    const lower = rawOpt.toLowerCase();
    const arM = /^aspectratio\s*=\s*(\d+)$/.exec(lower);
    if (arM && ASPECT_RATIOS[arM[1]]) {
      aspectRatio = ASPECT_RATIOS[arM[1]];
    } else if (lower === "t") {
      defaultVAlign = "top";
    } else if (lower === "b") {
      defaultVAlign = "bottom";
    } else if (lower === "c") {
      defaultVAlign = "center";
    }
  }

  let theme = "default";
  let colorTheme = "default";
  let fontTheme = "default";
  let showProgressBar = false;

  const themeM = /\\usetheme(?:\s*\[([^\]]*)\])?\s*\{([^}]+)\}/.exec(fullSource);
  if (themeM) {
    theme = themeM[2].trim().toLowerCase();
    if (themeM[1] && /progressbar/i.test(themeM[1])) {
      showProgressBar = true;
    }
  }
  const colorM = /\\usecolortheme(?:\s*\[[^\]]*\])?\s*\{([^}]+)\}/.exec(fullSource);
  if (colorM) {
    colorTheme = colorM[1].trim().toLowerCase();
  }
  const fontM = /\\usefonttheme(?:\s*\[[^\]]*\])?\s*\{([^}]+)\}/.exec(fullSource);
  if (fontM) {
    fontTheme = fontM[1].trim().toLowerCase();
  }

  const palette = defaultBeamerPalette();
  applyStructuralTheme(theme, palette);
  applyColorTheme(colorTheme, palette);

  if (theme === "metropolis" || theme === "moloch") {
    showProgressBar = true;
  }

  let showFootline = true;
  let minimalFootline =
    palette.layoutStyle === "clean" || palette.layoutStyle === "metropolis";
  let showHeadline = palette.layoutStyle === "headline";

  // Parse \setbeamertemplate directives
  const tplRx = /\\setbeamertemplate\s*\{([^}]+)\}\s*(?:\[([^\]]*)\])?\s*(?:\{([^}]*)\})?/g;
  let tm: RegExpExecArray | null;
  while ((tm = tplRx.exec(fullSource)) !== null) {
    const elem = tm[1].trim().toLowerCase();
    const opt = (tm[2] || "").trim().toLowerCase();
    const val = tm[3];
    if (elem === "footline") {
      if (val !== undefined && val.trim() === "" && !opt) {
        showFootline = false;
      } else if (opt.includes("frame number") || opt.includes("page number")) {
        showFootline = true;
        minimalFootline = true;
      }
    } else if (elem === "headline") {
      if (val !== undefined && val.trim() === "" && !opt) {
        showHeadline = false;
      }
    } else if (elem === "blocks") {
      if (opt.includes("rounded")) palette.roundedBlocks = true;
      else if (opt.includes("default")) palette.roundedBlocks = false;
    }
  }

  // Parse \setbeamercolor*{element}{fg=..., bg=...}
  const colRx = /\\setbeamercolor\*?\s*\{([^}]+)\}\s*\{([^}]+)\}/g;
  let cm: RegExpExecArray | null;
  while ((cm = colRx.exec(fullSource)) !== null) {
    const elem = cm[1].trim().toLowerCase();
    const spec = cm[2];
    const fgM = /\bfg\s*=\s*([^,}]+)/i.exec(spec);
    const bgM = /\bbg\s*=\s*([^,}]+)/i.exec(spec);
    const fg = fgM ? resolveLatexColor(fgM[1].trim(), customColors) : null;
    const bg = bgM ? resolveLatexColor(bgM[1].trim(), customColors) : null;

    if (elem === "structure" || elem === "palette primary") {
      const col = bg || fg;
      if (col) {
        palette.primary = col;
        palette.accent = col;
        if (palette.layoutStyle !== "clean") {
          palette.frameTitleBg = col;
          palette.titleCardBg = col;
          palette.footlineBg = col;
        } else {
          palette.frameTitleFg = col;
        }
      }
      if (fg && bg) {
        palette.frameTitleFg = fg;
        palette.titleCardFg = fg;
        palette.footlineFg = fg;
      }
    } else if (elem === "palette secondary" && (bg || fg)) {
      palette.secondary = (bg || fg)!;
    } else if (elem === "palette tertiary" && (bg || fg)) {
      palette.primaryDark = (bg || fg)!;
    } else if (elem === "frametitle") {
      if (fg) palette.frameTitleFg = fg;
      if (bg) palette.frameTitleBg = bg;
    } else if (elem === "framesubtitle") {
      if (fg) palette.frameSubtitleFg = fg;
    } else if (elem === "title") {
      if (fg) palette.titleCardFg = fg;
      if (bg) palette.titleCardBg = bg;
    } else if (elem === "alerted text") {
      if (fg) palette.alertColor = fg;
      if (bg) palette.alertBg = bg;
    } else if (elem === "example text") {
      if (fg) palette.exampleColor = fg;
      if (bg) palette.exampleBg = bg;
    } else if (elem === "background canvas" && bg) {
      palette.canvasBg = bg;
    } else if (elem === "normal text") {
      if (fg) palette.textColor = fg;
      if (bg) palette.canvasBg = bg;
    } else if (elem === "block body" && bg) {
      palette.blockBg = bg;
    } else if (elem === "footline") {
      if (fg) palette.footlineFg = fg;
      if (bg) palette.footlineBg = bg;
    }
  }

  const fontFamily =
    fontTheme.includes("serif") && !fontTheme.includes("structure")
      ? '"Source Serif 4", Georgia, "Times New Roman", serif'
      : '"Inter", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';

  return {
    isBeamer,
    documentClass,
    classOptions: options,
    theme,
    colorTheme,
    fontTheme,
    aspectRatio,
    defaultVAlign,
    showFootline,
    minimalFootline,
    showHeadline,
    showProgressBar,
    fontFamily,
    palette,
  };
}

/* ==================== OVERLAY & FRAME HEADER PARSING ==================== */

const BEAMER_OVERLAY_RX = /^<([0-9+.,:\-@|()a-zA-Z\s]{1,48})>/;

export function readBeamerOverlay(
  src: string,
  pos: number
): { spec: string; nextPos: number } | null {
  if (src[pos] !== "<") return null;
  const m = BEAMER_OVERLAY_RX.exec(src.slice(pos));
  if (!m) return null;
  return { spec: m[1].trim(), nextPos: pos + m[0].length };
}

export function isOverlayHiddenInHandout(spec: string): boolean {
  const s = spec.trim().toLowerCase();
  return s === "0" || s === "handout:0" || s === "all:0";
}

export interface ParsedBeamerFrameHeader {
  title: string;
  subtitle: string;
  isPlain: boolean;
  noFrameNumbering: boolean;
  vAlign: "top" | "center" | "bottom";
  label?: string;
  body: string;
}

const LEADING_SWITCH_RX =
  /^\\(?:centering|raggedright|raggedleft|tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge|bfseries|itshape|scshape|ttfamily|sffamily|rmfamily|bf|it|color|vspace|vskip|vfill|hfill|setlength|renewcommand|newcommand|def)\b/;

export function parseBeamerFrameHeader(
  inner: string,
  defaultVAlign: "top" | "center" | "bottom"
): ParsedBeamerFrameHeader {
  let cursor = 0;
  const len = inner.length;
  const skipHSpaces = () => {
    while (cursor < len && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
  };
  const skipAllSpaces = () => {
    while (cursor < len && /\s/.test(inner[cursor])) cursor++;
  };

  let isPlain = false;
  let noFrameNumbering = false;
  let vAlign = defaultVAlign;
  let label: string | undefined;

  const parseOptionsStr = (optStr: string) => {
    for (const part of optStr.split(",")) {
      const tok = part.trim();
      const lower = tok.toLowerCase();
      if (!lower || lower.startsWith("<")) continue;
      if (lower === "plain") isPlain = true;
      else if (lower === "noframenumbering") noFrameNumbering = true;
      else if (lower === "t") vAlign = "top";
      else if (lower === "c") vAlign = "center";
      else if (lower === "b") vAlign = "bottom";
      else if (lower.startsWith("label=")) {
        label = tok.slice(tok.indexOf("=") + 1).trim().replace(/^\{|\}$/g, "");
      }
    }
  };

  // Consume leading <overlay> and up to two [...] option groups in any order
  for (let pass = 0; pass < 3; pass++) {
    skipHSpaces();
    const ov = readBeamerOverlay(inner, cursor);
    if (ov) {
      cursor = ov.nextPos;
      continue;
    }
    if (inner[cursor] === "[") {
      const br = readBracketLocal(inner, cursor);
      if (br) {
        parseOptionsStr(br.value);
        cursor = br.nextPos;
        continue;
      }
    }
    break;
  }

  let title = "";
  let subtitle = "";

  // Check for {Frame Title}{Frame Subtitle} arguments right after \begin{frame}[opts]
  const beforeTitlePos = cursor;
  let sawNewline = false;
  while (cursor < len && /\s/.test(inner[cursor])) {
    if (inner[cursor] === "\n") sawNewline = true;
    cursor++;
  }
  if (inner[cursor] === "{") {
    const tGrp = readBalancedBracesLocal(inner, cursor);
    if (tGrp) {
      const candidate = tGrp.value.trim();
      const looksLikeGroupedBody =
        sawNewline &&
        (LEADING_SWITCH_RX.test(candidate) ||
          candidate.includes("\\begin{") ||
          candidate.includes("\n"));
      if (!looksLikeGroupedBody) {
        title = candidate;
        cursor = tGrp.nextPos;
        skipHSpaces();
        if (inner[cursor] === "{") {
          const sGrp = readBalancedBracesLocal(inner, cursor);
          if (sGrp) {
            subtitle = sGrp.value.trim();
            cursor = sGrp.nextPos;
          }
        }
      } else {
        cursor = beforeTitlePos;
      }
    }
  } else {
    cursor = beforeTitlePos;
  }

  let body = inner.slice(cursor);

  // Also extract \frametitle<overlay>[short]{Title} and \framesubtitle<overlay>{Subtitle} anywhere at top-level of frame
  const extractFrameCmd = (
    src: string,
    cmdName: "frametitle" | "framesubtitle"
  ): { found: string | null; rest: string } => {
    let i = 0;
    let found: string | null = null;
    let out = "";
    let envDepth = 0;
    while (i < src.length) {
      if (src[i] === "\\") {
        const bM = /^\\begin\{([^}]+)\}/.exec(src.slice(i));
        if (bM) {
          envDepth++;
          out += bM[0];
          i += bM[0].length;
          continue;
        }
        const eM = /^\\end\{([^}]+)\}/.exec(src.slice(i));
        if (eM) {
          envDepth = Math.max(0, envDepth - 1);
          out += eM[0];
          i += eM[0].length;
          continue;
        }
        if (envDepth === 0) {
          const cm = new RegExp(`^\\\\${cmdName}\\*?(?![a-zA-Z])`).exec(src.slice(i));
          if (cm) {
            let cur = i + cm[0].length;
            while (cur < src.length && (src[cur] === " " || src[cur] === "\t")) cur++;
            const ov = readBeamerOverlay(src, cur);
            if (ov) {
              cur = ov.nextPos;
              while (cur < src.length && (src[cur] === " " || src[cur] === "\t")) cur++;
            }
            if (src[cur] === "[") {
              const br = readBracketLocal(src, cur);
              if (br) {
                cur = br.nextPos;
                while (cur < src.length && (src[cur] === " " || src[cur] === "\t")) cur++;
              }
            }
            const ov2 = readBeamerOverlay(src, cur);
            if (ov2) {
              cur = ov2.nextPos;
              while (cur < src.length && (src[cur] === " " || src[cur] === "\t")) cur++;
            }
            while (cur < src.length && /\s/.test(src[cur])) cur++;
            const grp = readBalancedBracesLocal(src, cur);
            if (grp) {
              found = grp.value.trim();
              i = grp.nextPos;
              continue;
            }
          }
        }
      }
      out += src[i++];
    }
    return { found, rest: out };
  };

  const ft = extractFrameCmd(body, "frametitle");
  if (ft.found !== null) {
    title = ft.found;
    body = ft.rest;
  }
  const fs = extractFrameCmd(body, "framesubtitle");
  if (fs.found !== null) {
    subtitle = fs.found;
    body = fs.rest;
  }

  skipAllSpaces();
  return {
    title,
    subtitle,
    isPlain,
    noFrameNumbering,
    vAlign,
    label,
    body: body.trim(),
  };
}

export function parseBeamerColumnWidth(rawWidth: string): {
  fraction?: number;
  cssWidth?: string;
} {
  const s = rawWidth.trim();
  if (!s) return {};

  // e.g. 0.48\textwidth, .5\linewidth, \textwidth, 0.5\paperwidth, 0.45\columnwidth
  const relM = /^(\d*\.?\d+)?\s*\\(textwidth|linewidth|columnwidth|paperwidth)\b/.exec(s);
  if (relM) {
    const frac = relM[1] ? Number.parseFloat(relM[1]) : 1;
    if (Number.isFinite(frac) && frac > 0) {
      const clamped = Math.max(0.1, Math.min(1, frac));
      return { fraction: clamped, cssWidth: `${Math.round(clamped * 1000) / 10}%` };
    }
  }

  // Absolute units relative to typical 12.8cm Beamer slide width
  const absM = /^(\d+(?:\.\d+)?)\s*(cm|mm|in|pt|em|px|%)$/i.exec(s);
  if (absM) {
    const val = Number.parseFloat(absM[1]);
    const unit = absM[2].toLowerCase();
    if (Number.isFinite(val) && val > 0) {
      if (unit === "%") {
        const clamped = Math.max(0.1, Math.min(1, val / 100));
        return { fraction: clamped, cssWidth: `${Math.round(clamped * 1000) / 10}%` };
      }
      const cmVal =
        unit === "cm"
          ? val
          : unit === "mm"
          ? val / 10
          : unit === "in"
          ? val * 2.54
          : unit === "pt"
          ? val / 28.45
          : unit === "em"
          ? val * 0.42
          : val / 60;
      const frac = Math.max(0.12, Math.min(1, cmVal / 12.2));
      return { fraction: frac, cssWidth: `${Math.round(frac * 1000) / 10}%` };
    }
  }

  return {};
}

export function buildBeamerCssVars(palette: BeamerThemePalette): Record<string, string> {
  return {
    "--beamer-primary": palette.primary,
    "--beamer-primary-dark": palette.primaryDark,
    "--beamer-secondary": palette.secondary,
    "--beamer-accent": palette.accent,
    "--beamer-canvas-bg": palette.canvasBg,
    "--beamer-text": palette.textColor,
    "--beamer-muted": palette.mutedColor,
    "--beamer-ft-bg": palette.frameTitleBg,
    "--beamer-ft-fg": palette.frameTitleFg,
    "--beamer-fsub-fg": palette.frameSubtitleFg,
    "--beamer-title-bg": palette.titleCardBg,
    "--beamer-title-fg": palette.titleCardFg,
    "--beamer-alert": palette.alertColor,
    "--beamer-alert-bg": palette.alertBg,
    "--beamer-example": palette.exampleColor,
    "--beamer-example-bg": palette.exampleBg,
    "--beamer-block-bg": palette.blockBg,
    "--beamer-foot-bg": palette.footlineBg,
    "--beamer-foot-fg": palette.footlineFg,
    "--beamer-radius": palette.roundedBlocks ? "7px" : "3px",
  };
}

export const BEAMER_EXPORT_CSS = `
.latex-beamer-slide{display:flex;flex-direction:column;height:100%;min-height:100%;background:var(--beamer-canvas-bg,#fff);color:var(--beamer-text,#111827);overflow:hidden;box-sizing:border-box;position:relative;}
.latex-beamer-headline{display:flex;flex-wrap:wrap;align-items:center;gap:0.25rem 1.15rem;padding:0.42rem 1.5rem;background:var(--beamer-primary-dark,#192d63);color:rgba(255,255,255,0.62);font-size:0.72em;font-weight:600;letter-spacing:0.01em;}
.latex-beamer-headline-sec.active{color:#fff;}
.latex-beamer-headline-dot{display:inline-block;width:5px;height:5px;border-radius:999px;background:currentColor;margin-right:0.35rem;vertical-align:middle;opacity:0.8;}
.latex-beamer-header{padding:0.75rem 1.65rem 0.65rem;background:var(--beamer-ft-bg,#26428b);color:var(--beamer-ft-fg,#fff);}
.latex-beamer-slide.beamer-style-clean .latex-beamer-header{padding:1.15rem 1.85rem 0.4rem;border-bottom:1.5px solid color-mix(in srgb,var(--beamer-primary,#26428b) 18%,transparent);}
.latex-beamer-slide.beamer-style-metropolis .latex-beamer-header{padding:0.75rem 1.8rem 0.68rem;}
.latex-beamer-frametitle{font-size:1.38em;font-weight:700;line-height:1.22;margin:0;color:var(--beamer-ft-fg,#fff);}
.latex-beamer-framesubtitle{font-size:0.86em;font-weight:500;margin-top:0.16rem;color:var(--beamer-fsub-fg,#dbeafe);opacity:0.92;}
.latex-beamer-progress{height:3px;width:100%;background:rgba(148,163,184,0.22);}
.latex-beamer-progress-bar{height:100%;background:var(--beamer-accent,#eb811b);}
.latex-beamer-body{flex:1;display:flex;flex-direction:column;padding:1.15rem 1.8rem 1rem;min-height:0;overflow:hidden;}
.latex-beamer-body.valign-top{justify-content:flex-start;}
.latex-beamer-body.valign-center{justify-content:center;}
.latex-beamer-body.valign-bottom{justify-content:flex-end;}
.latex-beamer-body p{text-align:left;margin:0.42em 0;}
.latex-beamer-body .latex-itemize,.latex-beamer-body .latex-enumerate{margin:0.42em 0;padding-left:1.45rem;}
.latex-beamer-body .latex-itemize li::marker,.latex-beamer-body .latex-enumerate li::marker{color:var(--beamer-primary,#26428b);font-weight:700;}
.latex-beamer-body li{margin:0.28em 0;}
.latex-beamer-body li>p:first-child{margin-top:0;}
.latex-beamer-body li>p:last-child{margin-bottom:0;}
.latex-beamer-titlepage{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:0.85rem;padding:0.75rem 1rem;flex:1;}
.latex-beamer-slide.beamer-style-metropolis .latex-beamer-titlepage{align-items:flex-start;text-align:left;padding:1.25rem 1rem;}
.latex-beamer-titlecard{width:100%;max-width:92%;padding:1.15rem 1.55rem;border-radius:var(--beamer-radius,7px);background:var(--beamer-title-bg,#26428b);color:var(--beamer-title-fg,#fff);box-shadow:0 6px 18px rgba(15,23,42,0.12);}
.latex-beamer-slide.beamer-style-metropolis .latex-beamer-titlecard{max-width:100%;padding:0 0 0.75rem;background:transparent;box-shadow:none;border-bottom:2.5px solid var(--beamer-accent,#eb811b);border-radius:0;}
.latex-beamer-slide.beamer-style-clean .latex-beamer-titlecard{box-shadow:0 4px 14px rgba(15,23,42,0.1);}
.latex-beamer-tp-title{font-size:1.72em;font-weight:700;line-height:1.2;margin:0;}
.latex-beamer-tp-subtitle{font-size:1.02em;font-weight:500;margin-top:0.35rem;opacity:0.9;}
.latex-beamer-tp-author{font-size:1.05em;font-weight:600;color:var(--beamer-text,#111827);}
.latex-beamer-tp-institute{font-size:0.88em;color:var(--beamer-muted,#475569);}
.latex-beamer-tp-date{font-size:0.86em;color:var(--beamer-muted,#475569);}
.latex-beamer-tp-graphic{margin-top:0.35rem;display:flex;justify-content:center;}
.latex-beamer-sectionpage{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;flex:1;padding:1.5rem;}
.latex-beamer-sectionpage-num{font-size:0.82em;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:var(--beamer-accent,#26428b);margin-bottom:0.4rem;}
.latex-beamer-sectionpage-title{font-size:1.75em;font-weight:700;color:var(--beamer-text,#0f172a);padding-bottom:0.55rem;border-bottom:2.5px solid var(--beamer-accent,#26428b);}
.latex-beamer-block{margin:0.65rem 0;border-radius:var(--beamer-radius,7px);overflow:hidden;border:1px solid color-mix(in srgb,var(--beamer-primary,#26428b) 22%,transparent);background:var(--beamer-block-bg,#eff4fc);box-shadow:0 2px 6px rgba(15,23,42,0.05);}
.latex-beamer-block-head{padding:0.34rem 0.85rem;font-weight:700;font-size:0.94em;background:var(--beamer-primary,#26428b);color:#fff;}
.latex-beamer-block-body{padding:0.55rem 0.85rem;font-size:0.95em;}
.latex-beamer-block-body p{margin:0.25em 0;}
.latex-beamer-block-alert{border-color:color-mix(in srgb,var(--beamer-alert,#b91c1c) 30%,transparent);background:var(--beamer-alert-bg,#fef2f2);}
.latex-beamer-block-alert .latex-beamer-block-head{background:var(--beamer-alert,#b91c1c);color:#fff;}
.latex-beamer-block-example{border-color:color-mix(in srgb,var(--beamer-example,#15803d) 30%,transparent);background:var(--beamer-example-bg,#f0fdf4);}
.latex-beamer-block-example .latex-beamer-block-head{background:var(--beamer-example,#15803d);color:#fff;}
.latex-beamer-columns{display:flex;gap:1.15rem;width:100%;margin:0.45rem 0;}
.latex-beamer-columns.align-top{align-items:flex-start;}
.latex-beamer-columns.align-center{align-items:center;}
.latex-beamer-columns.align-bottom{align-items:flex-end;}
.latex-beamer-col{min-width:0;box-sizing:border-box;}
.latex-beamer-alert{color:var(--beamer-alert,#b91c1c);font-weight:600;}
.latex-beamer-structure{color:var(--beamer-primary,#26428b);font-weight:600;}
.latex-beamer-inst{font-size:0.72em;font-weight:700;margin-left:1px;color:var(--beamer-accent,#26428b);}
.latex-beamer-btn{display:inline-flex;align-items:center;gap:0.25rem;padding:0.12rem 0.55rem;border-radius:4px;background:var(--beamer-primary,#26428b);color:#fff;font-size:0.8em;font-weight:600;vertical-align:middle;}
.latex-beamer-toc{display:flex;flex-direction:column;gap:0.48rem;padding:0.35rem 0.2rem;}
.latex-beamer-toc-item{display:flex;align-items:center;gap:0.65rem;font-size:1.02em;font-weight:600;color:var(--beamer-text,#0f172a);}
.latex-beamer-toc-item.dimmed{opacity:0.32;}
.latex-beamer-toc-badge{display:inline-flex;align-items:center;justify-content:center;width:1.45rem;height:1.45rem;border-radius:999px;background:var(--beamer-primary,#26428b);color:#fff;font-size:0.78em;font-weight:700;flex-shrink:0;}
.latex-beamer-toc-sub{padding-left:2.2rem;font-size:0.9em;font-weight:500;color:var(--beamer-muted,#475569);}
.latex-beamer-toc-sub.dimmed{opacity:0.3;}
.latex-beamer-colorbox{margin:0.5rem 0;padding:0.55rem 0.85rem;border-radius:var(--beamer-radius,7px);background:var(--beamer-block-bg,#eff4fc);}
.latex-beamer-footline{display:grid;grid-template-columns:1fr 1.3fr auto;align-items:center;gap:0.75rem;padding:0.32rem 1.25rem;background:var(--beamer-foot-bg,#1e3a78);color:var(--beamer-foot-fg,#fff);font-size:0.7em;font-weight:500;flex-shrink:0;}
.latex-beamer-footline.minimal{grid-template-columns:1fr auto;background:transparent;color:var(--beamer-muted,#64748b);padding:0.4rem 1.5rem 0.5rem;}
.latex-beamer-foot-center{text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.latex-beamer-foot-left{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.latex-beamer-foot-right{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;}
.latex-beamer-logo{position:absolute;right:1rem;bottom:2.1rem;max-height:36px;opacity:0.9;pointer-events:none;}
`;
