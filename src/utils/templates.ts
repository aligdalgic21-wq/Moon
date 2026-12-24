import type {
  MoonDocData,
  MoonDocStyle,
  MoonSheetWorkbookData,
  MoonSlideDeckData,
  MoonSlideItem,
  SheetWorkbookStyle,
  SlideDeckStyle,
  SlideElement,
  SlideLayout,
  StyleTemplate,
} from "../types/workspace";

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/* ==========================================================================
   UNIFIED ZERO-TEXT STYLE TEMPLATES
   Every template defines ONE cohesive visual style applied across ALL
   MoonDoc pages, ALL MoonSlide slides, and ALL MoonSheet tabs — with NO text.
   ========================================================================== */

export const STYLE_TEMPLATES: StyleTemplate[] = [
  {
    id: "tpl-classic-editorial",
    name: "Classic Editorial",
    category: "Business",
    description: "Crisp white paper, Oxford navy top accent bar, and clean modern typography.",
    isDark: false,
    pageBg: "#FFFFFF",
    surfaceBg: "#EFF5FC",
    borderColor: "#CBD9EC",
    accentColor: "#1D4E89",
    secondaryAccent: "#60A5FA",
    textColor: "#0F172A",
    mutedColor: "#64748B",
    headingColor: "#12345B",
    headingFont: "Plus Jakarta Sans",
    bodyFont: "Inter",
    chromeStyle: "top-bar",
    chromeThickness: 8,
    borderRadius: 6,
    sheetHeaderBg: "#1D4E89",
    sheetHeaderText: "#FFFFFF",
    sheetZebraBg: "#F4F8FD",
    sheetGridColor: "#DCE6F2",
    sheetChartPalette: "ocean",
  },
  {
    id: "tpl-crimson-studio",
    name: "Crimson Studio",
    category: "Editorial",
    description: "Warm porcelain canvas with signature crimson left stripe and crisp charcoal ink.",
    isDark: false,
    pageBg: "#FAF8F8",
    surfaceBg: "#FDF2F2",
    borderColor: "#EED3D4",
    accentColor: "#B81D24",
    secondaryAccent: "#F43F5E",
    textColor: "#1C1917",
    mutedColor: "#78716C",
    headingColor: "#8F141A",
    headingFont: "Plus Jakarta Sans",
    bodyFont: "Inter",
    chromeStyle: "left-stripe",
    chromeThickness: 8,
    borderRadius: 8,
    sheetHeaderBg: "#B81D24",
    sheetHeaderText: "#FFFFFF",
    sheetZebraBg: "#FDF5F5",
    sheetGridColor: "#EADADA",
    sheetChartPalette: "editorial",
  },
  {
    id: "tpl-emerald-ledger",
    name: "Emerald Ledger",
    category: "Finance",
    description: "Balanced mint-whisper canvas, forest emerald double bars, and crisp grid harmony.",
    isDark: false,
    pageBg: "#FBFDFC",
    surfaceBg: "#ECFDF5",
    borderColor: "#B7E4D1",
    accentColor: "#15694E",
    secondaryAccent: "#10B981",
    textColor: "#112A22",
    mutedColor: "#547268",
    headingColor: "#0D4A36",
    headingFont: "DM Sans",
    bodyFont: "Inter",
    chromeStyle: "double-bar",
    chromeThickness: 7,
    borderRadius: 8,
    sheetHeaderBg: "#15694E",
    sheetHeaderText: "#FFFFFF",
    sheetZebraBg: "#F1FAF6",
    sheetGridColor: "#D1E9DF",
    sheetChartPalette: "forest",
  },
  {
    id: "tpl-midnight-obsidian",
    name: "Midnight Obsidian",
    category: "Dark",
    description: "Deep slate gradient backdrop, luminous sky-blue accent bar, and crisp light ink.",
    isDark: true,
    pageBg: "#111827",
    pageBgEnd: "#1E293B",
    pageBgAngle: 145,
    surfaceBg: "#1E293B",
    borderColor: "#334155",
    accentColor: "#38BDF8",
    secondaryAccent: "#818CF8",
    textColor: "#F1F5F9",
    mutedColor: "#94A3B8",
    headingColor: "#FFFFFF",
    headingFont: "Space Grotesk",
    bodyFont: "Inter",
    chromeStyle: "top-bar",
    chromeThickness: 8,
    borderRadius: 10,
    sheetHeaderBg: "#0F172A",
    sheetHeaderText: "#38BDF8",
    sheetZebraBg: "#192335",
    sheetGridColor: "#2C3B52",
    sheetChartPalette: "ocean",
  },
  {
    id: "tpl-warm-ivory",
    name: "Warm Ivory Serif",
    category: "Classic",
    description: "Parchment ivory tone, framed terracotta border, and refined editorial serif typography.",
    isDark: false,
    pageBg: "#FBF7F0",
    surfaceBg: "#F4E9D8",
    borderColor: "#DFCAAE",
    accentColor: "#B45309",
    secondaryAccent: "#D97706",
    textColor: "#29201A",
    mutedColor: "#7C6755",
    headingColor: "#78350F",
    headingFont: "Playfair Display",
    bodyFont: "Source Serif 4",
    chromeStyle: "frame",
    chromeThickness: 7,
    borderRadius: 4,
    sheetHeaderBg: "#92400E",
    sheetHeaderText: "#FFFBEB",
    sheetZebraBg: "#F7EFE2",
    sheetGridColor: "#E5D5BE",
    sheetChartPalette: "terracotta",
  },
  {
    id: "tpl-royal-plum",
    name: "Royal Plum",
    category: "Creative",
    description: "Soft alabaster lilac surface with bold violet corner block and geometric display headings.",
    isDark: false,
    pageBg: "#FCFAFE",
    surfaceBg: "#F3EEFF",
    borderColor: "#DDD0FA",
    accentColor: "#6D28D9",
    secondaryAccent: "#A855F7",
    textColor: "#1E1B2E",
    mutedColor: "#6B6285",
    headingColor: "#4C1D95",
    headingFont: "Outfit",
    bodyFont: "DM Sans",
    chromeStyle: "corner-accent",
    chromeThickness: 8,
    borderRadius: 12,
    sheetHeaderBg: "#6D28D9",
    sheetHeaderText: "#FFFFFF",
    sheetZebraBg: "#F7F3FF",
    sheetGridColor: "#E4DAFA",
    sheetChartPalette: "editorial",
  },
  {
    id: "tpl-charcoal-noir",
    name: "Charcoal Noir",
    category: "Dark",
    description: "Matte obsidian charcoal stage paired with warm amber gold stripe and bold sans typography.",
    isDark: true,
    pageBg: "#1A1817",
    pageBgEnd: "#262220",
    pageBgAngle: 135,
    surfaceBg: "#292524",
    borderColor: "#44403C",
    accentColor: "#F59E0B",
    secondaryAccent: "#FB923C",
    textColor: "#FAFAF9",
    mutedColor: "#A8A29E",
    headingColor: "#FEF3C7",
    headingFont: "Montserrat",
    bodyFont: "Work Sans",
    chromeStyle: "left-stripe",
    chromeThickness: 9,
    borderRadius: 8,
    sheetHeaderBg: "#292524",
    sheetHeaderText: "#FBBF24",
    sheetZebraBg: "#221F1D",
    sheetGridColor: "#3D3835",
    sheetChartPalette: "terracotta",
  },
  {
    id: "tpl-oceanic-minimal",
    name: "Oceanic Minimal",
    category: "Minimal",
    description: "Airy cool mist backdrop, serene ocean teal bottom bar, and effortless clean contrast.",
    isDark: false,
    pageBg: "#F8FBFD",
    surfaceBg: "#EBF7FA",
    borderColor: "#C5E3EC",
    accentColor: "#0E7490",
    secondaryAccent: "#06B6D4",
    textColor: "#0F2933",
    mutedColor: "#527480",
    headingColor: "#155E75",
    headingFont: "Plus Jakarta Sans",
    bodyFont: "Lato",
    chromeStyle: "bottom-bar",
    chromeThickness: 8,
    borderRadius: 10,
    sheetHeaderBg: "#0E7490",
    sheetHeaderText: "#FFFFFF",
    sheetZebraBg: "#EFF8FB",
    sheetGridColor: "#CFE6EE",
    sheetChartPalette: "ocean",
  },
];

export function getStyleTemplateById(id?: string): StyleTemplate | undefined {
  if (!id) return undefined;
  return STYLE_TEMPLATES.find((t) => t.id === id);
}

/* ---------------- STYLE CONVERTERS ---------------- */

export function styleTemplateToDocStyle(tpl: StyleTemplate): MoonDocStyle {
  return {
    templateId: tpl.id,
    pageBg: tpl.pageBg,
    pageBgEnd: tpl.pageBgEnd,
    pageBgAngle: tpl.pageBgAngle ?? 135,
    pagePattern: tpl.pagePattern ?? "none",
    pageBorderColor: tpl.borderColor,
    pageBorderWidth: 1,
    pageBorderStyle: "solid",
    pageRadius: Math.min(14, tpl.borderRadius),
    pageShadow: "md",
    chromeStyle: tpl.chromeStyle,
    chromeColor: tpl.accentColor,
    chromeSecondaryColor: tpl.secondaryAccent,
    chromeThickness: tpl.chromeThickness,
    headingFont: tpl.headingFont,
    headingColor: tpl.headingColor,
    headingUnderline: true,
    textColor: tpl.textColor,
    mutedColor: tpl.mutedColor,
    lineHeight: 1.65,
    letterSpacing: 0,
    paragraphSpacing: 0.55,
    calloutBg: tpl.surfaceBg,
    calloutBorderColor: tpl.accentColor,
    calloutTextColor: tpl.textColor,
    calloutRadius: Math.max(4, tpl.borderRadius),
    tableHeaderBg: tpl.isDark ? tpl.surfaceBg : tpl.surfaceBg,
    tableHeaderText: tpl.isDark ? tpl.accentColor : tpl.headingColor,
    tableBorderColor: tpl.borderColor,
    tableZebraBg: tpl.sheetZebraBg,
    dividerColor: tpl.borderColor,
    headerFooterAlign: "left",
  };
}

export function styleTemplateToSlideDeckStyle(tpl: StyleTemplate): SlideDeckStyle {
  return {
    templateId: tpl.id,
    themeName: tpl.name,
    isDark: tpl.isDark,
    background: tpl.pageBg,
    backgroundEnd: tpl.pageBgEnd,
    backgroundAngle: tpl.pageBgAngle ?? 135,
    pattern: tpl.pagePattern ?? "none",
    chromeStyle: tpl.chromeStyle,
    accentColor: tpl.accentColor,
    secondaryAccent: tpl.secondaryAccent,
    chromeThickness: tpl.chromeThickness,
    borderColor: tpl.isDark ? tpl.borderColor : undefined,
    borderWidth: tpl.isDark ? 1 : 0,
    surfaceBg: tpl.surfaceBg,
    surfaceBorder: tpl.borderColor,
    headingColor: tpl.headingColor,
    textColor: tpl.textColor,
    mutedColor: tpl.mutedColor,
    headingFont: tpl.headingFont,
    bodyFont: tpl.bodyFont,
    borderRadius: tpl.borderRadius,
  };
}

export function styleTemplateToSheetStyle(tpl: StyleTemplate): SheetWorkbookStyle {
  return {
    templateId: tpl.id,
    themeName: tpl.name,
    isDark: tpl.isDark,
    canvasBg: tpl.pageBg,
    surfaceBg: tpl.sheetZebraBg,
    headerBg: tpl.sheetHeaderBg,
    headerText: tpl.sheetHeaderText,
    accentColor: tpl.accentColor,
    secondaryAccent: tpl.secondaryAccent,
    textColor: tpl.textColor,
    mutedColor: tpl.mutedColor,
    gridBorderColor: tpl.sheetGridColor,
    fontFamily: tpl.bodyFont,
    showZebraRows: true,
    highlightRow1: true,
    chartPalette: tpl.sheetChartPalette,
  };
}

/* ---------------- ZERO-TEXT DOCUMENT / DECK / SHEET FACTORIES ---------------- */

export function createBlankDocData(): MoonDocData {
  return {
    html: "",
    fontFamily: "Inter",
    fontSize: "15px",
    accentColor: "#1D4E89",
    pageSize: "letter",
    orientation: "portrait",
    margins: "normal",
    headerText: "",
    footerText: "",
    showPageNumbers: false,
    comments: [],
    docStyle: {
      pageBg: "#FFFFFF",
      pagePattern: "none",
      pageBorderColor: "#E2DADA",
      pageBorderWidth: 1,
      pageBorderStyle: "solid",
      pageRadius: 4,
      pageShadow: "md",
      chromeStyle: "top-bar",
      chromeColor: "#1D4E89",
      chromeSecondaryColor: "#60A5FA",
      chromeThickness: 6,
      headingFont: "Plus Jakarta Sans",
      headingColor: "#1C1917",
      headingUnderline: true,
      textColor: "#1C1917",
      mutedColor: "#78716C",
      lineHeight: 1.65,
      letterSpacing: 0,
      paragraphSpacing: 0.55,
      calloutBg: "#EFF5FC",
      calloutBorderColor: "#1D4E89",
      calloutTextColor: "#334155",
      calloutRadius: 6,
      tableHeaderBg: "#EFF5FC",
      tableHeaderText: "#1D4E89",
      tableBorderColor: "#D8DEE6",
      tableZebraBg: "#FAFBFD",
      dividerColor: "#E6DEDE",
      headerFooterAlign: "left",
    },
  };
}

export function createDocFromStyleTemplate(
  tpl: StyleTemplate,
  overrides?: Partial<Pick<MoonDocData, "pageSize" | "orientation" | "margins" | "showPageNumbers">>
): MoonDocData {
  return {
    html: "",
    pages: [""],
    fontFamily: tpl.bodyFont,
    fontSize: "15px",
    accentColor: tpl.accentColor,
    themeName: tpl.name,
    templateId: tpl.id,
    docStyle: styleTemplateToDocStyle(tpl),
    pageSize: overrides?.pageSize ?? "letter",
    orientation: overrides?.orientation ?? "portrait",
    margins: overrides?.margins ?? "normal",
    headerText: "",
    footerText: "",
    showPageNumbers: overrides?.showPageNumbers ?? false,
    comments: [],
  };
}

export function applyStyleTemplateToDoc(doc: MoonDocData, tpl: StyleTemplate): MoonDocData {
  return {
    ...doc,
    fontFamily: tpl.bodyFont,
    accentColor: tpl.accentColor,
    themeName: tpl.name,
    templateId: tpl.id,
    docStyle: styleTemplateToDocStyle(tpl),
  };
}

export const DEFAULT_SLIDE_DECK_STYLE: SlideDeckStyle = {
  themeName: "Default",
  isDark: false,
  background: "#FFFFFF",
  pattern: "none",
  chromeStyle: "top-bar",
  accentColor: "#B81D24",
  secondaryAccent: "#F43F5E",
  chromeThickness: 8,
  borderWidth: 0,
  surfaceBg: "#FDF2F2",
  surfaceBorder: "#EED3D4",
  headingColor: "#1C1917",
  textColor: "#292524",
  mutedColor: "#78716C",
  headingFont: "Plus Jakarta Sans",
  bodyFont: "Inter",
  borderRadius: 8,
};

const TEMPLATE_SLOT_SIGNATURES: Record<
  Exclude<SlideLayout, "blank">,
  Array<{
    type: SlideElement["type"];
    shapeKind?: SlideElement["shapeKind"];
    x: number;
    y: number;
    w: number;
    h: number;
  }>
> = {
  title: [
    { type: "text", x: 8, y: 25, w: 84, h: 20 },
    { type: "shape", shapeKind: "line", x: 8, y: 48, w: 18, h: 1.1 },
    { type: "text", x: 8, y: 53, w: 76, h: 18 },
  ],
  "two-column": [
    { type: "text", x: 7, y: 8, w: 86, h: 14 },
    { type: "shape", shapeKind: "rounded", x: 7, y: 26, w: 41, h: 62 },
    { type: "text", x: 10, y: 30, w: 35, h: 54 },
    { type: "shape", shapeKind: "rounded", x: 52, y: 26, w: 41, h: 62 },
    { type: "text", x: 55, y: 30, w: 35, h: 54 },
  ],
  section: [
    { type: "text", x: 10, y: 32, w: 80, h: 19 },
    { type: "shape", shapeKind: "line", x: 10, y: 53, w: 16, h: 1 },
    { type: "text", x: 10, y: 58, w: 72, h: 16 },
  ],
  "title-content": [
    { type: "text", x: 7, y: 9, w: 86, h: 14 },
    { type: "shape", shapeKind: "line", x: 7, y: 24, w: 86, h: 0.45 },
    { type: "text", x: 7, y: 28, w: 86, h: 58 },
  ],
};

export function isLegacyTemplateSlideElement(
  el: SlideElement,
  layout: SlideLayout
): boolean {
  if (layout === "blank") return false;
  const slots = TEMPLATE_SLOT_SIGNATURES[layout];
  if (!slots) return false;
  const tol = 0.2;
  return slots.some(
    (slot) =>
      slot.type === el.type &&
      (slot.shapeKind === undefined || slot.shapeKind === el.shapeKind) &&
      Math.abs(slot.x - el.x) <= tol &&
      Math.abs(slot.y - el.y) <= tol &&
      Math.abs(slot.w - el.w) <= tol &&
      Math.abs(slot.h - el.h) <= tol
  );
}

/**
 * Creates a slide from any layout using the deck's unified style — with ZERO text.
 */
export function createSlideFromLayout(
  layout: SlideLayout,
  deckStyle?: SlideDeckStyle
): MoonSlideItem {
  const s = deckStyle || DEFAULT_SLIDE_DECK_STYLE;
  const id = uid("slide");
  const baseSlide: Omit<MoonSlideItem, "layout" | "elements" | "transition"> = {
    id,
    background: s.background,
    backgroundEnd: s.backgroundEnd,
    backgroundAngle: s.backgroundAngle ?? 135,
    pattern: s.pattern ?? "none",
    accentBar: s.chromeStyle === "top-bar",
    chromeStyle: s.chromeStyle,
    accentColor: s.accentColor,
    secondaryAccent: s.secondaryAccent,
    chromeThickness: s.chromeThickness,
    borderColor: s.borderColor,
    borderWidth: s.borderWidth ?? 0,
    surfaceBg: s.surfaceBg,
    surfaceBorder: s.surfaceBorder,
    headingColor: s.headingColor,
    textColor: s.textColor,
    mutedColor: s.mutedColor,
    headingFont: s.headingFont,
    bodyFont: s.bodyFont,
    borderRadius: s.borderRadius,
    notes: "",
  };

  switch (layout) {
    case "title":
      return {
        ...baseSlide,
        layout,
        transition: "fade",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 8,
            y: 25,
            w: 84,
            h: 20,
            content: "",
            placeholder: "",
            fontFamily: s.headingFont,
            fontSize: 44,
            fontWeight: "bold",
            align: "left",
            color: s.headingColor,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "line",
            x: 8,
            y: 48,
            w: 18,
            h: 1.1,
            fill: s.accentColor,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "text",
            x: 8,
            y: 53,
            w: 76,
            h: 18,
            content: "",
            placeholder: "",
            fontFamily: s.bodyFont,
            fontSize: 20,
            fontWeight: "normal",
            align: "left",
            color: s.mutedColor,
            locked: true,
            isTemplateElement: true,
          },
        ],
      };
    case "two-column":
      return {
        ...baseSlide,
        layout,
        transition: "fade",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 7,
            y: 8,
            w: 86,
            h: 14,
            content: "",
            placeholder: "",
            fontFamily: s.headingFont,
            fontSize: 32,
            fontWeight: "bold",
            align: "left",
            color: s.headingColor,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "rounded",
            x: 7,
            y: 26,
            w: 41,
            h: 62,
            fill: s.surfaceBg,
            stroke: s.surfaceBorder,
            strokeWidth: 1.5,
            borderRadius: s.borderRadius,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "text",
            x: 10,
            y: 30,
            w: 35,
            h: 54,
            content: "",
            placeholder: "",
            fontFamily: s.bodyFont,
            fontSize: 18,
            fontWeight: "normal",
            align: "left",
            color: s.textColor,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "rounded",
            x: 52,
            y: 26,
            w: 41,
            h: 62,
            fill: s.isDark ? s.surfaceBg : "#FFFFFF",
            stroke: s.surfaceBorder,
            strokeWidth: 1.5,
            borderRadius: s.borderRadius,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "text",
            x: 55,
            y: 30,
            w: 35,
            h: 54,
            content: "",
            placeholder: "",
            fontFamily: s.bodyFont,
            fontSize: 18,
            fontWeight: "normal",
            align: "left",
            color: s.textColor,
            locked: true,
            isTemplateElement: true,
          },
        ],
      };
    case "section": {
      const sectionBg = s.isDark ? s.surfaceBg : s.accentColor;
      const sectionTitleColor = "#FFFFFF";
      const sectionSubColor = s.isDark ? s.mutedColor : "rgba(255,255,255,0.84)";
      return {
        ...baseSlide,
        layout,
        background: sectionBg,
        backgroundEnd: undefined,
        accentBar: false,
        chromeStyle: "left-stripe",
        accentColor: s.secondaryAccent,
        secondaryAccent: s.accentColor,
        transition: "slide",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 10,
            y: 32,
            w: 80,
            h: 19,
            content: "",
            placeholder: "",
            fontFamily: s.headingFont,
            fontSize: 42,
            fontWeight: "bold",
            align: "left",
            color: sectionTitleColor,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "line",
            x: 10,
            y: 53,
            w: 16,
            h: 1,
            fill: s.isDark ? s.accentColor : "#FFFFFF",
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "text",
            x: 10,
            y: 58,
            w: 72,
            h: 16,
            content: "",
            placeholder: "",
            fontFamily: s.bodyFont,
            fontSize: 20,
            fontWeight: "normal",
            align: "left",
            color: sectionSubColor,
            locked: true,
            isTemplateElement: true,
          },
        ],
      };
    }
    case "blank":
      return {
        ...baseSlide,
        layout,
        transition: "none",
        elements: [],
      };
    case "title-content":
    default:
      return {
        ...baseSlide,
        layout: "title-content",
        transition: "fade",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 7,
            y: 9,
            w: 86,
            h: 14,
            content: "",
            placeholder: "",
            fontFamily: s.headingFont,
            fontSize: 32,
            fontWeight: "bold",
            align: "left",
            color: s.headingColor,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "line",
            x: 7,
            y: 24,
            w: 86,
            h: 0.45,
            fill: s.surfaceBorder,
            locked: true,
            isTemplateElement: true,
          },
          {
            id: uid("el"),
            type: "text",
            x: 7,
            y: 28,
            w: 86,
            h: 58,
            content: "",
            placeholder: "",
            fontFamily: s.bodyFont,
            fontSize: 20,
            fontWeight: "normal",
            align: "left",
            color: s.textColor,
            locked: true,
            isTemplateElement: true,
          },
        ],
      };
  }
}

export function createBlankSlideDeckData(starterLayout: SlideLayout = "title"): MoonSlideDeckData {
  return {
    theme: "default",
    deckStyle: { ...DEFAULT_SLIDE_DECK_STYLE },
    slides: [createSlideFromLayout(starterLayout, DEFAULT_SLIDE_DECK_STYLE)],
  };
}

export function createSlideDeckFromStyleTemplate(
  tpl: StyleTemplate,
  starterLayout: SlideLayout = "title"
): MoonSlideDeckData {
  const deckStyle = styleTemplateToSlideDeckStyle(tpl);
  return {
    theme: tpl.id,
    templateId: tpl.id,
    deckStyle,
    slides: [createSlideFromLayout(starterLayout, deckStyle)],
  };
}

export function applyStyleTemplateToDeck(
  deck: MoonSlideDeckData,
  tpl: StyleTemplate
): MoonSlideDeckData {
  const ds = styleTemplateToSlideDeckStyle(tpl);
  const nextSlides = deck.slides.map((slide) => {
    const isSection = slide.layout === "section";
    const bg = isSection ? (ds.isDark ? ds.surfaceBg : ds.accentColor) : ds.background;
    return {
      ...slide,
      background: bg,
      backgroundEnd: isSection ? undefined : ds.backgroundEnd,
      backgroundAngle: ds.backgroundAngle,
      pattern: ds.pattern,
      accentBar: !isSection && ds.chromeStyle === "top-bar",
      chromeStyle: isSection ? ("left-stripe" as const) : ds.chromeStyle,
      accentColor: isSection ? ds.secondaryAccent : ds.accentColor,
      secondaryAccent: isSection ? ds.accentColor : ds.secondaryAccent,
      chromeThickness: ds.chromeThickness,
      borderColor: ds.borderColor,
      borderWidth: ds.borderWidth,
      surfaceBg: ds.surfaceBg,
      surfaceBorder: ds.surfaceBorder,
      headingColor: ds.headingColor,
      textColor: ds.textColor,
      mutedColor: ds.mutedColor,
      headingFont: ds.headingFont,
      bodyFont: ds.bodyFont,
      borderRadius: ds.borderRadius,
      elements: slide.elements.map((el) => {
        if (el.type === "text") {
          const isHeading = (el.fontSize || 18) >= 26 || el.fontWeight === "bold" || el.fontWeight === "extrabold";
          return {
            ...el,
            fontFamily: isHeading ? ds.headingFont : ds.bodyFont,
            color: isSection
              ? "#FFFFFF"
              : isHeading
              ? ds.headingColor
              : ds.textColor,
          };
        }
        if (el.type === "shape") {
          if (el.shapeKind === "line") {
            return {
              ...el,
              fill: isSection ? "#FFFFFF" : ds.accentColor,
            };
          }
          return {
            ...el,
            fill: ds.surfaceBg,
            stroke: ds.surfaceBorder,
            borderRadius: el.shapeKind === "circle" ? el.borderRadius : ds.borderRadius,
          };
        }
        return el;
      }),
    };
  });

  return {
    ...deck,
    theme: tpl.id,
    templateId: tpl.id,
    deckStyle: ds,
    slides: nextSlides,
  };
}

export function createBlankSheetData(): MoonSheetWorkbookData {
  return {
    activeTabId: "tab-1",
    tabs: [{ id: "tab-1", name: "Sheet 1", cells: {} }],
  };
}

export function createSheetFromStyleTemplate(tpl: StyleTemplate): MoonSheetWorkbookData {
  return {
    activeTabId: "tab-1",
    templateId: tpl.id,
    sheetStyle: styleTemplateToSheetStyle(tpl),
    tabs: [{ id: "tab-1", name: "Sheet 1", cells: {} }],
  };
}

export function applyStyleTemplateToSheet(
  sheet: MoonSheetWorkbookData,
  tpl: StyleTemplate
): MoonSheetWorkbookData {
  return {
    ...sheet,
    templateId: tpl.id,
    sheetStyle: styleTemplateToSheetStyle(tpl),
  };
}

/* ---------------- DERIVED ZERO-TEXT TEMPLATE LISTS FOR EACH TOOL ---------------- */

export interface DocTemplate {
  id: string;
  name: string;
  category: string;
  themeLabel: string;
  description: string;
  style: StyleTemplate;
  data: MoonDocData;
}

export interface SlideTemplate {
  id: string;
  name: string;
  category: string;
  themeLabel: string;
  description: string;
  style: StyleTemplate;
  data: MoonSlideDeckData;
}

export interface SheetTemplate {
  id: string;
  name: string;
  category: string;
  themeLabel: string;
  description: string;
  style: StyleTemplate;
  data: MoonSheetWorkbookData;
}

export const DOC_TEMPLATES: DocTemplate[] = STYLE_TEMPLATES.map((tpl) => ({
  id: tpl.id,
  name: tpl.name,
  category: tpl.category,
  themeLabel: tpl.category,
  description: tpl.description,
  style: tpl,
  data: createDocFromStyleTemplate(tpl),
}));

export const SLIDE_TEMPLATES: SlideTemplate[] = STYLE_TEMPLATES.map((tpl) => ({
  id: tpl.id,
  name: tpl.name,
  category: tpl.category,
  themeLabel: tpl.category,
  description: tpl.description,
  style: tpl,
  data: createSlideDeckFromStyleTemplate(tpl),
}));

export const SHEET_TEMPLATES: SheetTemplate[] = STYLE_TEMPLATES.map((tpl) => ({
  id: tpl.id,
  name: tpl.name,
  category: tpl.category,
  themeLabel: tpl.category,
  description: tpl.description,
  style: tpl,
  data: createSheetFromStyleTemplate(tpl),
}));
