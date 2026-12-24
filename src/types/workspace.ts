export type MoonAppId =
  | "home"
  | "suite"
  | "pdf"
  | "doc"
  | "slide"
  | "sheet"
  | "latex"
  | "settings"
  | "legal";

export type WorkspaceFileKind = "pdf" | "doc" | "slide" | "sheet" | "latex";

export type LibraryFilter =
  | { type: "all" }
  | { type: "favorites" }
  | { type: "recent" }
  | { type: "unfiled" }
  | { type: "divider"; id: string }
  | { type: "subject"; id: string };

export interface WorkspaceDivider {
  id: string;
  name: string;
  collapsed?: boolean;
  order: number;
}

export interface WorkspaceSubject {
  id: string;
  name: string;
  color: string;
  dividerId?: string | null;
  order: number;
}

export interface WorkspaceFile {
  id: string;
  name: string;
  kind: WorkspaceFileKind;
  updatedAt: number;
  createdAt: number;
  pinned?: boolean;
  subjectId?: string | null;
  tags?: string[];
  summary?: string;
  /** Payload serialized per kind */
  data: unknown;
}

export type TemplateChromeStyle =
  | "none"
  | "top-bar"
  | "left-stripe"
  | "double-bar"
  | "bottom-bar"
  | "frame"
  | "corner-accent";

export type CanvasPattern = "none" | "dots" | "grid" | "lines";

export type ElementShadowPreset = "none" | "sm" | "md" | "lg";

export type BorderLineStyle = "solid" | "dashed" | "dotted" | "double";

export interface StyleTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  isDark: boolean;
  pageBg: string;
  pageBgEnd?: string;
  pageBgAngle?: number;
  pagePattern?: CanvasPattern;
  surfaceBg: string;
  borderColor: string;
  accentColor: string;
  secondaryAccent: string;
  textColor: string;
  mutedColor: string;
  headingColor: string;
  headingFont: string;
  bodyFont: string;
  chromeStyle: TemplateChromeStyle;
  chromeThickness: number;
  borderRadius: number;
  sheetHeaderBg: string;
  sheetHeaderText: string;
  sheetZebraBg: string;
  sheetGridColor: string;
  sheetChartPalette: SheetChartPaletteId;
}

export interface MoonDocStyle {
  templateId?: string;
  pageBg?: string;
  pageBgEnd?: string;
  pageBgAngle?: number;
  pagePattern?: CanvasPattern;
  pageBorderColor?: string;
  pageBorderWidth?: number;
  pageBorderStyle?: BorderLineStyle;
  pageRadius?: number;
  pageShadow?: ElementShadowPreset;
  chromeStyle?: TemplateChromeStyle;
  chromeColor?: string;
  chromeSecondaryColor?: string;
  chromeThickness?: number;
  headingFont?: string;
  headingColor?: string;
  headingUnderline?: boolean;
  textColor?: string;
  mutedColor?: string;
  lineHeight?: number;
  letterSpacing?: number;
  paragraphSpacing?: number;
  calloutBg?: string;
  calloutBorderColor?: string;
  calloutTextColor?: string;
  calloutRadius?: number;
  tableHeaderBg?: string;
  tableHeaderText?: string;
  tableBorderColor?: string;
  tableZebraBg?: string;
  dividerColor?: string;
  headerFooterAlign?: "left" | "center" | "right";
}

export interface MoonDocData {
  html: string;
  /** Optional multi-page array; every page inherits docStyle */
  pages?: string[];
  fontFamily: string;
  fontSize: string;
  accentColor?: string;
  themeName?: string;
  templateId?: string;
  docStyle?: MoonDocStyle;
  pageSize: "letter" | "a4";
  orientation: "portrait" | "landscape";
  margins: "normal" | "narrow" | "wide";
  headerText: string;
  footerText: string;
  showPageNumbers: boolean;
  comments: Array<{
    id: string;
    author: string;
    text: string;
    createdAt: number;
    resolved?: boolean;
  }>;
}

export type SlideLayout =
  | "title"
  | "title-content"
  | "two-column"
  | "section"
  | "blank";

export type SlideShapeKind =
  | "rect"
  | "rounded"
  | "circle"
  | "line"
  | "callout"
  | "pill"
  | "triangle"
  | "diamond";

export interface SlideElement {
  id: string;
  type: "text" | "shape" | "image";
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  w: number; // percentage 0..100
  h: number; // percentage 0..100
  content?: string;
  placeholder?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: "light" | "normal" | "medium" | "semibold" | "bold" | "extrabold";
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  align?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
  fill?: string;
  fillEnd?: string;
  fillAngle?: number;
  stroke?: string;
  strokeWidth?: number;
  strokeStyle?: BorderLineStyle;
  borderRadius?: number;
  padding?: number;
  opacity?: number; // 0.1..1
  rotation?: number; // degrees -180..180
  shadow?: ElementShadowPreset;
  shapeKind?: SlideShapeKind;
  imageUrl?: string;
  objectFit?: "cover" | "contain" | "fill";
  /** Prevent dragging/resizing (used for slide template layout elements) */
  locked?: boolean;
  /** Marks elements that belong to a slide template layout */
  isTemplateElement?: boolean;
}

export interface SlideDeckStyle {
  templateId?: string;
  themeName?: string;
  isDark?: boolean;
  background: string;
  backgroundEnd?: string;
  backgroundAngle?: number;
  pattern?: CanvasPattern;
  chromeStyle: TemplateChromeStyle;
  accentColor: string;
  secondaryAccent: string;
  chromeThickness: number;
  borderColor?: string;
  borderWidth?: number;
  surfaceBg: string;
  surfaceBorder: string;
  headingColor: string;
  textColor: string;
  mutedColor: string;
  headingFont: string;
  bodyFont: string;
  borderRadius: number;
}

export interface MoonSlideItem {
  id: string;
  layout: SlideLayout;
  background: string;
  backgroundEnd?: string;
  backgroundAngle?: number;
  pattern?: CanvasPattern;
  accentBar?: boolean;
  chromeStyle?: TemplateChromeStyle;
  accentColor?: string;
  secondaryAccent?: string;
  chromeThickness?: number;
  borderColor?: string;
  borderWidth?: number;
  surfaceBg?: string;
  surfaceBorder?: string;
  headingColor?: string;
  textColor?: string;
  mutedColor?: string;
  headingFont?: string;
  bodyFont?: string;
  borderRadius?: number;
  notes: string;
  transition: "none" | "fade" | "slide";
  elements: SlideElement[];
}

export interface MoonSlideDeckData {
  theme: string;
  templateId?: string;
  deckStyle?: SlideDeckStyle;
  slides: MoonSlideItem[];
}

export interface SheetWorkbookStyle {
  templateId?: string;
  themeName?: string;
  isDark?: boolean;
  canvasBg: string;
  surfaceBg: string;
  headerBg: string;
  headerText: string;
  accentColor: string;
  secondaryAccent: string;
  textColor: string;
  mutedColor: string;
  gridBorderColor: string;
  fontFamily: string;
  showZebraRows?: boolean;
  highlightRow1?: boolean;
  chartPalette?: SheetChartPaletteId;
}

export interface SheetCellFormat {
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  bg?: string;
  color?: string;
  numberFormat?: "general" | "currency" | "percent" | "number";
}

export interface SheetCell {
  raw: string;
  format?: SheetCellFormat;
}

export type SheetChartType =
  | "column"
  | "bar"
  | "line"
  | "area"
  | "pie"
  | "donut"
  | "scatter";

export type SheetChartPaletteId =
  | "editorial"
  | "ocean"
  | "forest"
  | "terracotta"
  | "monochrome";

export interface SheetChart {
  id: string;
  title: string;
  type: SheetChartType;
  labelCol: number; // 0-based column index (0 = A)
  valueCols: number[]; // 0-based numeric column indices
  startRow: number; // 1-based inclusive row
  endRow: number; // 1-based inclusive row
  palette: SheetChartPaletteId;
  showLegend: boolean;
  showLabels: boolean;
  showGrid: boolean;
  excludeTotals: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MoonSheetTab {
  id: string;
  name: string;
  cells: Record<string, SheetCell>; // keyed by "A1", "B2"
  colWidths?: Record<number, number>;
  charts?: SheetChart[];
}

export interface MoonSheetWorkbookData {
  activeTabId: string;
  templateId?: string;
  sheetStyle?: SheetWorkbookStyle;
  tabs: MoonSheetTab[];
}

export type LatexProjectFileKind =
  | "image"
  | "tex"
  | "bib"
  | "style"
  | "code"
  | "data"
  | "pdf"
  | "other";

export interface MoonLatexProjectFile {
  id: string;
  /** Relative project path, e.g. "images/figure1.png", "references.bib", "sections/intro.tex" */
  path: string;
  kind: LatexProjectFileKind;
  mimeType: string;
  size: number;
  updatedAt: number;
  /** UTF-8 text content for text-based files (.tex, .bib, .sty, .cls, .csv, code, .txt, .svg) */
  textContent?: string;
  /** Inline data URL for small images/PDF previews (cleared in localStorage if large, backed by blobKey) */
  dataUrl?: string;
  /** IndexedDB binary key in latexAssetStore for images, PDFs, and binary attachments */
  blobKey?: string;
  /** Natural pixel dimensions for images / PDF page 1 preview */
  width?: number;
  height?: number;
  /** Page count when kind === "pdf" */
  pageCount?: number;
}

export interface MoonLatexData {
  source: string;
  templateId?: string;
  paperSize: "letter" | "a4";
  fontScale: "compact" | "normal" | "large";
  theme: "classic" | "modern" | "academic-serif";
  showLineNumbers?: boolean;
  wordWrap?: boolean;
  /** Attached project files (images, .tex subfiles, .bib, .sty, .csv, code, .pdf, etc.) */
  files?: MoonLatexProjectFile[];
}

export interface PdfStrokePoint {
  x: number; // normalized 0..1 relative to page width
  y: number; // normalized 0..1 relative to page height
  /** Optional stylus pressure 0..1 (from PointerEvent.pressure) */
  p?: number;
}

export type PdfPenStyle = "pen" | "pencil" | "marker" | "fountain" | "calligraphy";

export type PdfSnappedShapeKind =
  | "line"
  | "arrow"
  | "double-arrow"
  | "arc"
  | "elbow"
  | "circle"
  | "ellipse"
  | "square"
  | "rectangle"
  | "rounded-rect"
  | "triangle"
  | "right-triangle"
  | "diamond"
  | "parallelogram"
  | "pentagon"
  | "hexagon"
  | "star"
  | "heart"
  | "check";

export interface PdfAnnotation {
  id: string;
  pageIndex: number; // 0-based
  type: "text" | "highlight" | "redact" | "draw" | "stamp" | "note";
  x: number; // normalized 0..1 relative to page width
  y: number; // normalized 0..1 relative to page height
  w?: number; // normalized 0..1
  h?: number; // normalized 0..1
  text?: string;
  fontSize?: number;
  color: string;
  points?: PdfStrokePoint[]; // normalized 0..1 for draw / stylus ink
  /** Ink stroke base width in px at 100% zoom */
  strokeWidth?: number;
  /** Ink stroke opacity (e.g. 1 for pen, 0.36 for freehand highlighter marker) */
  opacity?: number;
  penStyle?: PdfPenStyle;
  /** Present when a stroke was snapped or created as a crisp geometric shape */
  snappedShape?: PdfSnappedShapeKind;
}

export type PdfPaperTemplateId =
  | "blank"
  | "lined-college"
  | "lined-wide"
  | "lined-narrow"
  | "grid-medium"
  | "grid-fine"
  | "dot-grid"
  | "dot-wide"
  | "isometric"
  | "coordinate-grid"
  | "cornell"
  | "daily-planner"
  | "weekly-planner"
  | "music-sheet"
  | "storyboard";

export type PdfPaperTone = "white" | "cream" | "dark";

export interface PdfPageSpec {
  id: string;
  /** 0-based page index in the underlying source PDF binary, or -1 for an inserted blank/templated page */
  sourcePageIndex: number;
  /** Additional clockwise rotation in degrees (0, 90, 180, 270) */
  rotationDelta: number;
  isBlank?: boolean;
  /** Optional paper template for inserted generated pages */
  paperTemplate?: PdfPaperTemplateId;
  /** Optional paper tone for inserted generated pages */
  paperTone?: PdfPaperTone;
}

export interface MoonPdfData {
  /** Base64 encoded PDF bytes stored locally for small PDFs / JSON backups */
  pdfBase64: string;
  /** IndexedDB binary key for fast, high-capacity local PDF storage (supports 100+ page files) */
  blobKey?: string;
  /** Original binary size in bytes */
  byteLength?: number;
  /** Non-destructive page order/rotation/deletion/blank-page table for instant edits */
  pages?: PdfPageSpec[];
  annotations: PdfAnnotation[];
  watermark?: string;
  /** Default paper template used when inserting new pages into this note */
  paperTemplate?: PdfPaperTemplateId;
  /** Default paper tone used when inserting new pages into this note */
  paperTone?: PdfPaperTone;
}

export interface ScratchpadNote {
  id: string;
  text: string;
  updatedAt: number;
  color: "white" | "blush" | "stone";
}

export type SheetCurrencyCode = "USD" | "EUR" | "GBP" | "JPY";

export type WorkspaceLanguageCode =
  | "en"
  | "es"
  | "fr"
  | "de"
  | "it"
  | "pt"
  | "tr"
  | "ru"
  | "ar"
  | "zh"
  | "ja"
  | "ko"
  | "hi";

export interface WorkspaceSettings {
  language: WorkspaceLanguageCode;
  displayName: string;
  accentColor: string;
  compactHeader: boolean;
  reduceMotion: boolean;
  // MoonDoc defaults
  docPageSize: "letter" | "a4";
  docFontFamily: string;
  docFontSize: string;
  docMargins: "normal" | "narrow" | "wide";
  docShowPageNumbers: boolean;
  // MoonPDF defaults
  pdfInkColor: string;
  pdfDefaultZoom: number;
  pdfDefaultWatermark: string;
  pdfPalmRejection: boolean;
  pdfGestureHoldShape: boolean;
  pdfGestureTouchUndoRedo: boolean;
  pdfGestureQuickRadial: boolean;
  pdfGestureBarrelToggle: boolean;
  pdfCustomColors: string[];
  // MoonSlide defaults
  slideStarterLayout: "title" | "title-content" | "blank";
  // MoonSheet defaults
  sheetCurrency: SheetCurrencyCode;
  // Focus timer defaults (minutes)
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
}
