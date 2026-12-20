export interface FontOption {
  name: string;
  category: "Sans-Serif" | "Serif" | "Display" | "Handwriting" | "Monospace";
  fallback: string;
}

/**
 * Exactly 30 curated, distinct typefaces loaded via Google Fonts in index.html.
 */
export const MOON_FONTS: FontOption[] = [
  // Sans-Serif (10)
  { name: "Inter", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Plus Jakarta Sans", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "DM Sans", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Roboto", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Open Sans", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Lato", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Montserrat", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Poppins", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Work Sans", category: "Sans-Serif", fallback: "sans-serif" },
  { name: "Nunito", category: "Sans-Serif", fallback: "sans-serif" },

  // Serif (9)
  { name: "Source Serif 4", category: "Serif", fallback: "serif" },
  { name: "Merriweather", category: "Serif", fallback: "serif" },
  { name: "Playfair Display", category: "Serif", fallback: "serif" },
  { name: "Lora", category: "Serif", fallback: "serif" },
  { name: "Libre Baskerville", category: "Serif", fallback: "serif" },
  { name: "PT Serif", category: "Serif", fallback: "serif" },
  { name: "Crimson Pro", category: "Serif", fallback: "serif" },
  { name: "EB Garamond", category: "Serif", fallback: "serif" },
  { name: "Bitter", category: "Serif", fallback: "serif" },

  // Editorial & Display (5)
  { name: "Space Grotesk", category: "Display", fallback: "sans-serif" },
  { name: "Outfit", category: "Display", fallback: "sans-serif" },
  { name: "Raleway", category: "Display", fallback: "sans-serif" },
  { name: "Oswald", category: "Display", fallback: "sans-serif" },
  { name: "Fraunces", category: "Display", fallback: "serif" },

  // Handwriting & Script (2)
  { name: "Caveat", category: "Handwriting", fallback: "cursive" },
  { name: "Dancing Script", category: "Handwriting", fallback: "cursive" },

  // Monospace (4)
  { name: "JetBrains Mono", category: "Monospace", fallback: "monospace" },
  { name: "Fira Code", category: "Monospace", fallback: "monospace" },
  { name: "IBM Plex Mono", category: "Monospace", fallback: "monospace" },
  { name: "Source Code Pro", category: "Monospace", fallback: "monospace" },
];

export const FONT_CATEGORIES: Array<FontOption["category"]> = [
  "Sans-Serif",
  "Serif",
  "Display",
  "Handwriting",
  "Monospace",
];

export const FONT_SIZE_PRESETS = [
  8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72, 100,
];

export function formatFontStack(fontName: string): string {
  const clean = (fontName || "")
    .replace(/["'\\;<>{}\r\n\0]/g, "")
    .trim() || "Inter";
  const found = MOON_FONTS.find((f) => f.name.toLowerCase() === clean.toLowerCase());
  const fallback = found?.fallback || "sans-serif";
  return `"${clean}", ${fallback}`;
}

export function clampFontSize(n: number): number {
  if (!Number.isFinite(n)) return 15;
  return Math.max(6, Math.min(100, Math.round(n)));
}
