import type React from "react";
import type {
  BorderLineStyle,
  CanvasPattern,
  ElementShadowPreset,
  SlideElement,
  TemplateChromeStyle,
} from "../types/workspace";

export function isDarkHex(hex?: string): boolean {
  const clean = (hex || "").replace("#", "").trim();
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b < 135;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || "").replace("#", "").trim();
  if (clean.length !== 6 && clean.length !== 3) {
    return `rgba(128,128,128,${alpha})`;
  }
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(128,128,128,${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function buildSurfaceBackgroundStyle(opts: {
  bg?: string;
  bgEnd?: string;
  angle?: number;
  pattern?: CanvasPattern;
  patternColor?: string;
  scale?: number;
}): React.CSSProperties {
  const bg = opts.bg || "#FFFFFF";
  const angle = opts.angle ?? 135;
  const scale = opts.scale ?? 1;
  const dark = isDarkHex(bg);
  const dotCol =
    opts.patternColor ||
    (dark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.09)");

  const layers: string[] = [];
  const sizes: string[] = [];

  if (opts.pattern === "dots") {
    const step = Math.max(6, Math.round(20 * scale));
    const dotR = Math.max(0.75, +(1.2 * scale).toFixed(2));
    layers.push(`radial-gradient(${dotCol} ${dotR}px, transparent ${dotR}px)`);
    sizes.push(`${step}px ${step}px`);
  } else if (opts.pattern === "grid") {
    const step = Math.max(8, Math.round(24 * scale));
    layers.push(
      `linear-gradient(to right, ${dotCol} 1px, transparent 1px)`,
      `linear-gradient(to bottom, ${dotCol} 1px, transparent 1px)`
    );
    sizes.push(`${step}px ${step}px`, `${step}px ${step}px`);
  } else if (opts.pattern === "lines") {
    const step = Math.max(8, Math.round(26 * scale));
    layers.push(
      `repeating-linear-gradient(to bottom, transparent 0px, transparent ${step - 1}px, ${dotCol} ${step - 1}px, ${dotCol} ${step}px)`
    );
    sizes.push(`100% ${step}px`);
  }

  if (opts.bgEnd && opts.bgEnd.trim()) {
    layers.push(`linear-gradient(${angle}deg, ${bg} 0%, ${opts.bgEnd} 100%)`);
    sizes.push("100% 100%");
  }

  const style: React.CSSProperties = {
    backgroundColor: bg,
  };
  if (layers.length > 0) {
    style.backgroundImage = layers.join(", ");
    style.backgroundSize = sizes.join(", ");
  }
  return style;
}

export function getShadowCss(preset?: ElementShadowPreset, scale = 1): string | undefined {
  if (!preset || preset === "none") return undefined;
  const s = (n: number) => Math.max(1, Math.round(n * scale));
  switch (preset) {
    case "sm":
      return `0 ${s(2)}px ${s(6)}px rgba(15, 23, 42, 0.12)`;
    case "md":
      return `0 ${s(6)}px ${s(18)}px rgba(15, 23, 42, 0.18)`;
    case "lg":
      return `0 ${s(12)}px ${s(30)}px rgba(15, 23, 42, 0.28)`;
    default:
      return undefined;
  }
}

export function getFontWeightNumber(weight?: SlideElement["fontWeight"]): number {
  switch (weight) {
    case "light":
      return 300;
    case "medium":
      return 500;
    case "semibold":
      return 600;
    case "bold":
      return 700;
    case "extrabold":
      return 800;
    case "normal":
    default:
      return 400;
  }
}

export function buildBorderCss(
  color?: string,
  width?: number,
  style?: BorderLineStyle,
  scale = 1
): string | undefined {
  if (!color || !color.trim()) return undefined;
  const w = width ?? 1.5;
  if (w <= 0) return undefined;
  const scaled = Math.max(1, +(w * scale).toFixed(2));
  return `${scaled}px ${style || "solid"} ${color}`;
}

export interface ChromeDecorationRect {
  key: string;
  style: React.CSSProperties;
}

/**
 * Generates pure decorative chrome bars/stripes/frames for both MoonDoc pages and MoonSlide slides.
 * Guaranteed zero text and fully customizable in color, style, and thickness.
 */
export function getChromeDecorationLayers(opts: {
  chromeStyle?: TemplateChromeStyle;
  primaryColor?: string;
  secondaryColor?: string;
  thickness?: number;
  scale?: number;
}): ChromeDecorationRect[] {
  const mode = opts.chromeStyle || "none";
  if (mode === "none") return [];
  const primary = opts.primaryColor || "#1D4E89";
  const secondary = opts.secondaryColor || "#64748B";
  const t = Math.max(2, Math.round((opts.thickness ?? 8) * (opts.scale ?? 1)));
  const subT = Math.max(1, Math.round(t * 0.45));

  switch (mode) {
    case "top-bar":
      return [
        {
          key: "top-primary",
          style: {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: `${t}px`,
            backgroundColor: primary,
            pointerEvents: "none",
          },
        },
        {
          key: "top-secondary",
          style: {
            position: "absolute",
            top: `${t}px`,
            left: 0,
            width: "26%",
            height: `${subT}px`,
            backgroundColor: secondary,
            pointerEvents: "none",
          },
        },
      ];
    case "bottom-bar":
      return [
        {
          key: "bottom-primary",
          style: {
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: `${t}px`,
            backgroundColor: primary,
            pointerEvents: "none",
          },
        },
        {
          key: "bottom-secondary",
          style: {
            position: "absolute",
            bottom: `${t}px`,
            right: 0,
            width: "30%",
            height: `${subT}px`,
            backgroundColor: secondary,
            pointerEvents: "none",
          },
        },
      ];
    case "left-stripe":
      return [
        {
          key: "left-primary",
          style: {
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: `${Math.max(3, Math.round(t * 1.4))}px`,
            backgroundColor: primary,
            pointerEvents: "none",
          },
        },
        {
          key: "left-secondary",
          style: {
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${Math.max(3, Math.round(t * 1.4))}px`,
            width: `${subT}px`,
            backgroundColor: secondary,
            pointerEvents: "none",
          },
        },
      ];
    case "double-bar":
      return [
        {
          key: "double-top",
          style: {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: `${t}px`,
            backgroundColor: primary,
            pointerEvents: "none",
          },
        },
        {
          key: "double-bottom",
          style: {
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: `${Math.max(2, Math.round(t * 0.7))}px`,
            backgroundColor: secondary,
            pointerEvents: "none",
          },
        },
      ];
    case "frame": {
      const inset = Math.max(4, Math.round(12 * (opts.scale ?? 1)));
      const bw = Math.max(1, Math.round(Math.min(4, t * 0.35)));
      return [
        {
          key: "frame-outer",
          style: {
            position: "absolute",
            inset: `${inset}px`,
            border: `${bw}px solid ${hexToRgba(primary, 0.55)}`,
            pointerEvents: "none",
          },
        },
        {
          key: "frame-top-accent",
          style: {
            position: "absolute",
            top: `${inset}px`,
            left: `${inset}px`,
            width: "24%",
            height: `${Math.max(2, Math.round(t * 0.6))}px`,
            backgroundColor: primary,
            pointerEvents: "none",
          },
        },
      ];
    }
    case "corner-accent": {
      const blockW = Math.max(10, Math.round(28 * (opts.scale ?? 1)));
      return [
        {
          key: "corner-top-bar",
          style: {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: `${Math.max(2, Math.round(t * 0.75))}px`,
            backgroundColor: primary,
            pointerEvents: "none",
          },
        },
        {
          key: "corner-right-1",
          style: {
            position: "absolute",
            top: 0,
            right: 0,
            width: `${blockW}px`,
            height: "24%",
            backgroundColor: primary,
            pointerEvents: "none",
          },
        },
        {
          key: "corner-right-2",
          style: {
            position: "absolute",
            top: "24%",
            right: 0,
            width: `${blockW}px`,
            height: "14%",
            backgroundColor: secondary,
            pointerEvents: "none",
          },
        },
      ];
    }
    default:
      return [];
  }
}

export const CHROME_STYLE_OPTIONS: Array<{
  id: TemplateChromeStyle;
  label: string;
}> = [
  { id: "none", label: "None" },
  { id: "top-bar", label: "Top Bar" },
  { id: "left-stripe", label: "Left Stripe" },
  { id: "double-bar", label: "Double Bar" },
  { id: "bottom-bar", label: "Bottom Bar" },
  { id: "frame", label: "Inset Frame" },
  { id: "corner-accent", label: "Corner Block" },
];

export const PATTERN_OPTIONS: Array<{
  id: CanvasPattern;
  label: string;
}> = [
  { id: "none", label: "Plain" },
  { id: "dots", label: "Dots" },
  { id: "grid", label: "Grid" },
  { id: "lines", label: "Ruled" },
];

export const SHADOW_OPTIONS: Array<{
  id: ElementShadowPreset;
  label: string;
}> = [
  { id: "none", label: "None" },
  { id: "sm", label: "Soft" },
  { id: "md", label: "Medium" },
  { id: "lg", label: "Deep" },
];

export const BORDER_STYLE_OPTIONS: Array<{
  id: BorderLineStyle;
  label: string;
}> = [
  { id: "solid", label: "Solid" },
  { id: "dashed", label: "Dashed" },
  { id: "dotted", label: "Dotted" },
  { id: "double", label: "Double" },
];
