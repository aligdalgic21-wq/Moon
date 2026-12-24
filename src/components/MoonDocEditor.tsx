import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus2,
  Image as ImageIcon,
  Italic,
  LayoutPanelTop,
  List,
  ListOrdered,
  MessageSquare,
  Minus,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Replace,
  RotateCcw,
  SlidersHorizontal,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  Trash2,
  Underline,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  BorderLineStyle,
  CanvasPattern,
  ElementShadowPreset,
  MoonDocData,
  MoonDocStyle,
} from "../types/workspace";
import {
  applyStyleTemplateToDoc,
  createBlankDocData,
  createDocFromStyleTemplate,
  STYLE_TEMPLATES,
  uid,
} from "../utils/templates";
import {
  BORDER_STYLE_OPTIONS,
  buildBorderCss,
  buildSurfaceBackgroundStyle,
  CHROME_STYLE_OPTIONS,
  getChromeDecorationLayers,
  getShadowCss,
  hexToRgba,
  isDarkHex,
  PATTERN_OPTIONS,
  SHADOW_OPTIONS,
} from "../utils/canvasStyles";
import { exportMoonDocToPdf, triggerFileDownload } from "../utils/pdfExport";
import {
  importDocumentFileToMoonDoc,
  MOON_DOC_IMPORT_ACCEPT,
} from "../utils/docImport";
import { clampFontSize, formatFontStack } from "../utils/fonts";
import { ColorSwatchPicker } from "./ColorSwatchPicker";
import { FontSizeControl } from "./FontSizeControl";
import { FontFamilySelect } from "./FontFamilySelect";
import { useI18n } from "../i18n";
import { useIsMobile } from "../hooks/useMobileLayout";

const DOC_INK_SWATCHES = [
  { name: "Charcoal", value: "#1C1917" },
  { name: "Slate", value: "#475569" },
  { name: "White", value: "#FFFFFF" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Emerald Pine", value: "#15694E" },
  { name: "Warm Amber", value: "#B45309" },
  { name: "Royal Plum", value: "#6D28D9" },
];

const DOC_HIGHLIGHT_SWATCHES = [
  { name: "None", value: "" },
  { name: "Lemon", value: "#FEF08A" },
  { name: "Mint", value: "#BBF7D0" },
  { name: "Sky", value: "#BAE6FD" },
  { name: "Blush", value: "#FECDD3" },
  { name: "Lavender", value: "#E9D5FF" },
  { name: "Amber", value: "#FDE68A" },
];

const DOC_PAGE_BG_SWATCHES = [
  { name: "Pure White", value: "#FFFFFF" },
  { name: "Porcelain", value: "#FAF8F8" },
  { name: "Warm Ivory", value: "#FBF7F0" },
  { name: "Ice Mist", value: "#F8FBFD" },
  { name: "Mint Whisper", value: "#FBFDFC" },
  { name: "Alabaster", value: "#FCFAFE" },
  { name: "Obsidian", value: "#111827" },
  { name: "Charcoal", value: "#1A1817" },
];

const DOC_SURFACE_SWATCHES = [
  { name: "Ice Blue", value: "#EFF5FC" },
  { name: "Blush", value: "#FDF2F2" },
  { name: "Mint", value: "#ECFDF5" },
  { name: "Warm Sand", value: "#F4E9D8" },
  { name: "Lavender", value: "#F3EEFF" },
  { name: "Aqua Mist", value: "#EBF7FA" },
  { name: "Slate Dark", value: "#1E293B" },
  { name: "Carbon", value: "#292524" },
];

const DOC_BORDER_SWATCHES = [
  { name: "None", value: "" },
  { name: "Warm Gray", value: "#E2DADA" },
  { name: "Slate", value: "#CBD5E1" },
  { name: "Navy", value: "#1D4E89" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Emerald", value: "#15694E" },
  { name: "Amber", value: "#B45309" },
  { name: "Dark Slate", value: "#334155" },
];

function rgbStringToHex(val: string): string | null {
  if (!val) return null;
  if (val.startsWith("#")) return val.toUpperCase();
  const m = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i.exec(val);
  if (!m) return null;
  const toHex = (n: string) => Number(n).toString(16).padStart(2, "0").toUpperCase();
  return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`;
}

export function resolveDocStyle(data: MoonDocData): Required<
  Pick<
    MoonDocStyle,
    | "pageBg"
    | "pageBgAngle"
    | "pagePattern"
    | "pageBorderColor"
    | "pageBorderWidth"
    | "pageBorderStyle"
    | "pageRadius"
    | "pageShadow"
    | "chromeStyle"
    | "chromeColor"
    | "chromeSecondaryColor"
    | "chromeThickness"
    | "headingFont"
    | "headingColor"
    | "headingUnderline"
    | "textColor"
    | "mutedColor"
    | "lineHeight"
    | "letterSpacing"
    | "paragraphSpacing"
    | "calloutBg"
    | "calloutBorderColor"
    | "calloutTextColor"
    | "calloutRadius"
    | "tableHeaderBg"
    | "tableHeaderText"
    | "tableBorderColor"
    | "tableZebraBg"
    | "dividerColor"
    | "headerFooterAlign"
  >
> & { pageBgEnd?: string; templateId?: string } {
  const s = data.docStyle || {};
  const accent = s.chromeColor || data.accentColor || "#1D4E89";
  const pageBg = s.pageBg || "#FFFFFF";
  const dark = isDarkHex(pageBg);
  return {
    templateId: s.templateId || data.templateId,
    pageBg,
    pageBgEnd: s.pageBgEnd,
    pageBgAngle: s.pageBgAngle ?? 135,
    pagePattern: s.pagePattern || "none",
    pageBorderColor: s.pageBorderColor ?? (dark ? "#334155" : "#E2DADA"),
    pageBorderWidth: s.pageBorderWidth ?? 1,
    pageBorderStyle: s.pageBorderStyle || "solid",
    pageRadius: s.pageRadius ?? 4,
    pageShadow: s.pageShadow || "md",
    chromeStyle: s.chromeStyle || "top-bar",
    chromeColor: accent,
    chromeSecondaryColor: s.chromeSecondaryColor || "#60A5FA",
    chromeThickness: s.chromeThickness ?? 6,
    headingFont: s.headingFont || data.fontFamily || "Plus Jakarta Sans",
    headingColor: s.headingColor || (dark ? "#FFFFFF" : accent),
    headingUnderline: s.headingUnderline ?? true,
    textColor: s.textColor || (dark ? "#F1F5F9" : "#1C1917"),
    mutedColor: s.mutedColor || (dark ? "#94A3B8" : "#78716C"),
    lineHeight: s.lineHeight ?? 1.65,
    letterSpacing: s.letterSpacing ?? 0,
    paragraphSpacing: s.paragraphSpacing ?? 0.55,
    calloutBg: s.calloutBg || (dark ? "#1E293B" : hexToRgba(accent, 0.08)),
    calloutBorderColor: s.calloutBorderColor || accent,
    calloutTextColor: s.calloutTextColor || (dark ? "#E2E8F0" : "#334155"),
    calloutRadius: s.calloutRadius ?? 6,
    tableHeaderBg: s.tableHeaderBg || (dark ? "#1E293B" : hexToRgba(accent, 0.12)),
    tableHeaderText: s.tableHeaderText || (dark ? accent : accent),
    tableBorderColor: s.tableBorderColor || (dark ? "#334155" : "#D8DEE6"),
    tableZebraBg: s.tableZebraBg || (dark ? "rgba(255,255,255,0.03)" : "rgba(15,23,42,0.02)"),
    dividerColor: s.dividerColor || (dark ? "#334155" : "#E6DEDE"),
    headerFooterAlign: s.headerFooterAlign || "left",
  };
}

export function buildDocCanvasCssVars(data: MoonDocData): React.CSSProperties {
  const st = resolveDocStyle(data);
  return {
    fontFamily: formatFontStack(data.fontFamily || "Inter"),
    fontSize: data.fontSize || "15px",
    "--doc-accent": st.chromeColor,
    "--doc-accent-secondary": st.chromeSecondaryColor,
    "--doc-text": st.textColor,
    "--doc-muted": st.mutedColor,
    "--doc-heading-font": formatFontStack(st.headingFont),
    "--doc-heading-color": st.headingColor,
    "--doc-h2-border": st.headingUnderline
      ? `2px solid ${hexToRgba(st.chromeColor, 0.28)}`
      : "none",
    "--doc-line-height": String(st.lineHeight),
    "--doc-letter-spacing": `${st.letterSpacing}em`,
    "--doc-paragraph-gap": `${st.paragraphSpacing}em`,
    "--doc-callout-bg": st.calloutBg,
    "--doc-callout-border": st.calloutBorderColor,
    "--doc-callout-text": st.calloutTextColor,
    "--doc-callout-radius": `${st.calloutRadius}px`,
    "--doc-table-header-bg": st.tableHeaderBg,
    "--doc-table-header-text": st.tableHeaderText,
    "--doc-table-border": st.tableBorderColor,
    "--doc-table-zebra": st.tableZebraBg,
    "--doc-divider": st.dividerColor,
  } as React.CSSProperties;
}

type DocRibbonTab = "home" | "insert" | "design" | "layout" | "review" | "file";

interface MoonDocEditorProps {
  fileName: string;
  data: MoonDocData;
  authorName?: string;
  onRename: (name: string) => void;
  onChange: (data: MoonDocData, summary?: string) => void;
  onOpenInMoonPdf: (pdfBytes: Uint8Array, suggestedName: string) => void;
  onOpenManual?: () => void;
}

const PAGE_BREAK_MARKER = '<hr data-moon-page-break="true" />';

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeCssValue(raw: string | undefined | null, fallback: string): string {
  const val = String(raw ?? "").trim();
  if (!val || /[<>{};\\]|\/\*|\*\/|expression\s*\(|javascript\s*:/i.test(val)) {
    return fallback;
  }
  return val;
}

function stripUnsafeEditorHtml(html: string): string {
  if (!html) return html;
  if (!html.includes("<") && !html.includes(">")) {
    return html;
  }
  if (typeof DOMParser === "undefined") {
    return html
      .replace(/<(script|style|iframe|object|embed|svg|math|base|meta|link|form|template)\b[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<(script|style|iframe|object|embed|svg|math|base|meta|link|form|template)\b[^>]*\/?>/gi, "")
      .replace(/[\s/]on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, " ");
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.body
    .querySelectorAll("script,style,iframe,object,embed,svg,math,base,meta,link,form,template")
    .forEach((el) => el.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") {
        el.removeAttribute(attr.name);
        continue;
      }
      if (
        name === "href" ||
        name === "src" ||
        name === "xlink:href" ||
        name === "action" ||
        name === "formaction" ||
        name === "poster" ||
        name === "background"
      ) {
        const cleaned = attr.value.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
        if (
          cleaned.startsWith("javascript:") ||
          cleaned.startsWith("vbscript:") ||
          cleaned.startsWith("data:text/html") ||
          cleaned.startsWith("data:image/svg+xml") ||
          cleaned.startsWith("data:application/xhtml") ||
          cleaned.startsWith("data:text/xml")
        ) {
          el.removeAttribute(attr.name);
        }
      }
    }
  });
  return doc.body.innerHTML;
}

function normalizeDocPages(data: MoonDocData): string[] {
  let rawPages: string[];
  if (
    Array.isArray(data.pages) &&
    data.pages.length > 0 &&
    !(data.pages.length === 1 && !data.pages[0] && Boolean(data.html))
  ) {
    rawPages = data.pages;
  } else if (data.html && data.html.includes("data-moon-page-break")) {
    rawPages = data.html.split(/<hr[^>]*data-moon-page-break=["']true["'][^>]*\/?>/i);
  } else {
    rawPages = [data.html || ""];
  }
  return rawPages.map(stripUnsafeEditorHtml);
}

export const MoonDocEditor: React.FC<MoonDocEditorProps> = ({
  fileName,
  data,
  authorName = "Workspace Author",
  onRename,
  onChange,
  onOpenInMoonPdf,
  onOpenManual,
}) => {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const [ribbonTab, setRibbonTab] = useState<DocRibbonTab>("home");
  const [zoom, setZoom] = useState(100);
  const [inspectorOpen, setInspectorOpen] = useState(() => !isMobile);
  const [showComments, setShowComments] = useState(false);

  useEffect(() => {
    if (isMobile) {
      setInspectorOpen(false);
    }
  }, [isMobile]);
  const [newComment, setNewComment] = useState("");
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [activeInkColor, setActiveInkColor] = useState("#1C1917");
  const [activeHighlightColor, setActiveHighlightColor] = useState("");
  const [activeFontSize, setActiveFontSize] = useState<number>(() =>
    clampFontSize(parseInt(data.fontSize, 10) || 15)
  );
  const [activeFontFamily, setActiveFontFamily] = useState<string>(data.fontFamily || "Inter");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [importingDoc, setImportingDoc] = useState(false);
  const [isDragOverDoc, setIsDragOverDoc] = useState(false);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docImportInputRef = useRef<HTMLInputElement | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const importingDocRef = useRef(false);

  const pages = useMemo(() => normalizeDocPages(data), [data]);
  const docStyle = useMemo(() => resolveDocStyle(data), [data]);
  const canvasCssVars = useMemo(() => buildDocCanvasCssVars(data), [data]);
  const safeActivePageIdx = Math.min(activePageIndex, Math.max(0, pages.length - 1));

  const latestRef = useRef({
    data,
    pages,
    safeActivePageIdx,
    docStyle,
    onChange,
    onRename,
  });
  latestRef.current = { data, pages, safeActivePageIdx, docStyle, onChange, onRename };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const getActiveEditor = (): HTMLDivElement | null => {
    return pageRefs.current[safeActivePageIdx] || pageRefs.current[0] || null;
  };

  const flash = (msg: string) => {
    if (!mountedRef.current) return;
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setStatusNotice(msg);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setStatusNotice((cur) => (cur === msg ? null : cur));
    }, 2800);
  };

  // Sync external document/page changes cleanly without clobbering active cursor
  useEffect(() => {
    pages.forEach((pageHtml, idx) => {
      const node = pageRefs.current[idx];
      if (node && node.innerHTML !== pageHtml) {
        node.innerHTML = pageHtml;
      }
    });
  }, [pages]);

  const emitPages = (
    nextPages: string[],
    extraPatch?: Partial<MoonDocData>,
    baseData: MoonDocData = latestRef.current.data
  ) => {
    const safePages = nextPages.length > 0 ? nextPages : [""];
    const combinedHtml = safePages.length === 1 ? safePages[0] : safePages.join(PAGE_BREAK_MARKER);
    const inertDoc = document.implementation.createHTMLDocument("");
    const tmp = inertDoc.createElement("div");
    tmp.innerHTML = safePages.join(" ");
    const plain = (tmp.textContent || "").trim();
    const words = plain ? plain.split(/\s+/).length : 0;
    const nextData: MoonDocData = {
      ...baseData,
      ...extraPatch,
      pages: safePages,
      html: combinedHtml,
    };
    const pgLabel = safePages.length > 1 ? ` · ${safePages.length} pages` : "";
    latestRef.current.onChange(
      nextData,
      `${words} words · ${nextData.pageSize.toUpperCase()}${pgLabel}`
    );
  };

  const emitActivePageHtml = (pageIdx = latestRef.current.safeActivePageIdx) => {
    const node = pageRefs.current[pageIdx];
    if (!node) return;
    const nextPages = latestRef.current.pages.map((p, i) => (i === pageIdx ? node.innerHTML : p));
    emitPages(nextPages);
  };

  const updateDocStyle = (patch: Partial<MoonDocStyle>, topPatch?: Partial<MoonDocData>) => {
    const nextDocStyle: MoonDocStyle = {
      ...(data.docStyle || {}),
      ...patch,
    };
    const nextAccent = patch.chromeColor ?? topPatch?.accentColor ?? data.accentColor;
    onChange({
      ...data,
      ...topPatch,
      accentColor: nextAccent,
      docStyle: nextDocStyle,
    });
  };

  useEffect(() => {
    setActiveFontSize(clampFontSize(parseInt(data.fontSize, 10) || 15));
    setActiveFontFamily(data.fontFamily || "Inter");
  }, [data.fontSize, data.fontFamily]);

  // Sync active ink color, font size, and font family from cursor selection inside any page
  useEffect(() => {
    const syncSelectionFormat = () => {
      const sel = window.getSelection();
      if (!sel || !sel.anchorNode) return;
      const host = pageRefs.current.find((el) => el && el.contains(sel.anchorNode));
      if (!host) return;
      const raw = document.queryCommandValue("foreColor");
      const hex = rgbStringToHex(String(raw || ""));
      if (hex) setActiveInkColor(hex);

      const node =
        sel.anchorNode.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel.anchorNode.parentElement;
      if (node && host.contains(node)) {
        const computed = window.getComputedStyle(node);
        const px = parseFloat(computed.fontSize);
        if (!Number.isNaN(px) && px >= 6 && px <= 100) {
          setActiveFontSize(Math.round(px));
        }
        const primaryFont = computed.fontFamily
          .split(",")[0]
          ?.replace(/^["']|["']$/g, "")
          .trim();
        if (primaryFont) {
          setActiveFontFamily(primaryFont);
        }
      }
    };
    document.addEventListener("selectionchange", syncSelectionFormat);
    return () => document.removeEventListener("selectionchange", syncSelectionFormat);
  }, []);

  const hasExpandedEditorSelection = (): { expanded: boolean; host: HTMLDivElement | null; pageIdx: number } => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.anchorNode || !sel.focusNode) {
      return { expanded: false, host: getActiveEditor(), pageIdx: safeActivePageIdx };
    }
    const idx = pageRefs.current.findIndex(
      (el) => el && el.contains(sel.anchorNode) && el.contains(sel.focusNode)
    );
    if (idx === -1) {
      return { expanded: false, host: getActiveEditor(), pageIdx: safeActivePageIdx };
    }
    return { expanded: true, host: pageRefs.current[idx], pageIdx: idx };
  };

  const applyFontSize = (px: number) => {
    const clamped = clampFontSize(px);
    setActiveFontSize(clamped);
    const { expanded, host, pageIdx } = hasExpandedEditorSelection();
    if (expanded && host) {
      host.focus();
      document.execCommand("fontSize", false, "7");
      const markers = host.querySelectorAll('font[size="7"]');
      markers.forEach((el) => {
        const span = document.createElement("span");
        span.style.fontSize = `${clamped}px`;
        span.style.lineHeight = clamped >= 36 ? "1.2" : "1.5";
        while (el.firstChild) span.appendChild(el.firstChild);
        el.replaceWith(span);
      });
      emitActivePageHtml(pageIdx);
    } else {
      onChange({ ...data, fontSize: `${clamped}px` });
    }
  };

  const applyFontFamily = (fontName: string) => {
    setActiveFontFamily(fontName);
    const { expanded, host, pageIdx } = hasExpandedEditorSelection();
    if (expanded && host) {
      host.focus();
      document.execCommand("fontName", false, formatFontStack(fontName));
      emitActivePageHtml(pageIdx);
    } else {
      onChange({ ...data, fontFamily: fontName });
    }
  };

  const exec = (cmd: string, value?: string) => {
    const host = getActiveEditor();
    host?.focus();
    document.execCommand(cmd, false, value);
    emitActivePageHtml(safeActivePageIdx);
  };

  const applyHighlight = (color: string) => {
    setActiveHighlightColor(color);
    const host = getActiveEditor();
    host?.focus();
    const target = color || "transparent";
    if (!document.execCommand("hiliteColor", false, target)) {
      document.execCommand("backColor", false, target);
    }
    emitActivePageHtml(safeActivePageIdx);
  };

  const insertHtmlAtCursor = (html: string) => {
    const pageIdx = latestRef.current.safeActivePageIdx;
    const host = pageRefs.current[pageIdx] || pageRefs.current[0] || null;
    host?.focus();
    document.execCommand("insertHTML", false, html);
    emitActivePageHtml(pageIdx);
  };

  const handleAddPage = () => {
    const nextPages = [...pages];
    nextPages.splice(safeActivePageIdx + 1, 0, "");
    emitPages(nextPages);
    const nextIdx = safeActivePageIdx + 1;
    setActivePageIndex(nextIdx);
    requestAnimationFrame(() => {
      pageRefs.current[nextIdx]?.focus();
    });
    flash(`Added Page ${nextIdx + 1}`);
  };

  const handleDeletePage = (idx: number) => {
    if (pages.length <= 1) return;
    const nextPages = pages.filter((_, i) => i !== idx);
    emitPages(nextPages);
    setActivePageIndex(Math.max(0, idx - 1));
    flash(`Removed Page ${idx + 1}`);
  };

  const insertTable = (rows: number, cols: number) => {
    const header = `<thead><tr>${Array.from({ length: cols })
      .map((_, i) => `<th>Column ${i + 1}</th>`)
      .join("")}</tr></thead>`;
    const body = `<tbody>${Array.from({ length: rows - 1 })
      .map(
        () =>
          `<tr>${Array.from({ length: cols })
            .map(() => `<td></td>`)
            .join("")}</tr>`
      )
      .join("")}</tbody>`;
    insertHtmlAtCursor(`<table>${header}${body}</table><p></p>`);
    flash(`Inserted ${rows}×${cols} table`);
  };

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (!mountedRef.current) return;
      if (typeof reader.result === "string" && reader.result.startsWith("data:image/")) {
        const st = latestRef.current.docStyle;
        insertHtmlAtCursor(
          `<p><img src="${reader.result}" alt="${escapeHtmlAttr(file.name)}" style="max-width:100%;border-radius:${st.calloutRadius}px;border:1px solid ${st.tableBorderColor};margin:8px 0;" /></p>`
        );
        flash(`Inserted image ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const importSingleDocumentFile = async (file: File) => {
    if (importingDocRef.current) return;
    importingDocRef.current = true;
    setImportingDoc(true);
    try {
      const res = await importDocumentFileToMoonDoc(file);
      if (!mountedRef.current) return;
      const cur = latestRef.current;
      if (pageRefs.current[0]) {
        pageRefs.current[0].innerHTML = res.html;
      }
      cur.onChange(
        { ...cur.data, html: res.html, pages: [res.html] },
        `${res.wordCount} words · ${cur.data.pageSize.toUpperCase()}`
      );
      cur.onRename(res.title);
      setActivePageIndex(0);
      const warnSuffix = res.warnings.length > 0 ? ` (${res.warnings[0]})` : "";
      flash(`Imported ${res.formatLabel}: ${res.title} · ${res.wordCount} words${warnSuffix}`);
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : "Could not import this document file.";
      flash(msg);
    } finally {
      importingDocRef.current = false;
      if (mountedRef.current) {
        setImportingDoc(false);
      }
    }
  };

  const handleImportDocInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await importSingleDocumentFile(file);
  };

  const handleFindReplaceAll = () => {
    if (!findText.trim()) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "gi");
    // Replace only inside text nodes so tag names, attributes and entities are never corrupted.
    const inertDoc = document.implementation.createHTMLDocument("");
    const nextPages = pages.map((pg, idx) => {
      const holder = inertDoc.createElement("div");
      holder.innerHTML = pg;
      const walker = inertDoc.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
      let textNode = walker.nextNode();
      while (textNode) {
        const value = textNode.nodeValue || "";
        const replaced = value.replace(regex, () => replaceText);
        if (replaced !== value) textNode.nodeValue = replaced;
        textNode = walker.nextNode();
      }
      const updated = holder.innerHTML;
      const node = pageRefs.current[idx];
      if (node) node.innerHTML = updated;
      return updated;
    });
    emitPages(nextPages);
    flash(`Replaced occurrences of "${findText}"`);
  };

  const handleApplyStyleTemplate = (templateId: string, resetContent: boolean) => {
    const tpl = STYLE_TEMPLATES.find((item) => item.id === templateId);
    if (!tpl) return;
    if (resetContent) {
      const fresh = createDocFromStyleTemplate(tpl, {
        pageSize: data.pageSize,
        orientation: data.orientation,
        margins: data.margins,
        showPageNumbers: data.showPageNumbers,
      });
      onChange(fresh, `0 words · ${fresh.pageSize.toUpperCase()}`);
      onRename(tpl.name);
      setActivePageIndex(0);
      flash(`Created new "${tpl.name}" document`);
    } else {
      const styled = applyStyleTemplateToDoc(data, tpl);
      onChange(styled);
      flash(`Applied "${tpl.name}" style to all pages`);
    }
  };

  const handleExportPdf = async (openInStudio: boolean) => {
    let bytes: Awaited<ReturnType<typeof exportMoonDocToPdf>>;
    try {
      bytes = await exportMoonDocToPdf(fileName, data);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not export this document to PDF.");
      return;
    }
    const pdfName = `${fileName.replace(/\.(pdf|html|md|doc)$/i, "")}.pdf`;
    if (openInStudio) {
      onOpenInMoonPdf(bytes, pdfName);
    } else {
      triggerFileDownload(bytes as BlobPart, pdfName, "application/pdf");
      flash(`Downloaded ${pdfName}`);
    }
  };

  const handleExportHtml = () => {
    const st = docStyle;
    const pageBg = safeCssValue(st.pageBg, "#ffffff");
    const pageBgEnd = st.pageBgEnd ? safeCssValue(st.pageBgEnd, "") : "";
    const pageBgAngle = Number.isFinite(st.pageBgAngle) ? st.pageBgAngle : 180;
    const bgCss = pageBgEnd
      ? `background:linear-gradient(${pageBgAngle}deg, ${pageBg}, ${pageBgEnd});`
      : `background:${pageBg};`;
    const pagesHtml = pages
      .map(
        (pg, idx) =>
          `<article class="page">${
            data.headerText ? `<header>${escapeHtmlAttr(data.headerText)}</header>` : ""
          }<div class="content">${stripUnsafeEditorHtml(pg)}</div>${
            data.footerText || data.showPageNumbers
              ? `<footer><span>${escapeHtmlAttr(data.footerText)}</span>${
                  data.showPageNumbers ? `<span>Page ${idx + 1} of ${pages.length}</span>` : ""
                }</footer>`
              : ""
          }</article>`
      )
      .join("\n");

    const htmlDoc = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtmlAttr(fileName)}</title><style>
body{margin:0;padding:32px;background:#f3f4f6;font-family:${safeCssValue(formatFontStack(data.fontFamily), "sans-serif")};font-size:${safeCssValue(data.fontSize, "15px")};color:${safeCssValue(st.textColor, "#1f2937")};line-height:${Number.isFinite(st.lineHeight) ? st.lineHeight : 1.65};letter-spacing:${Number.isFinite(st.letterSpacing) ? st.letterSpacing : 0}em;}
.page{max-width:${pageWidthPx}px;margin:0 auto 28px;${bgCss}border:${Number.isFinite(st.pageBorderWidth) ? st.pageBorderWidth : 0}px ${safeCssValue(st.pageBorderStyle, "solid")} ${safeCssValue(st.pageBorderColor || "transparent", "transparent")};border-radius:${Number.isFinite(st.pageRadius) ? st.pageRadius : 0}px;padding:48px 56px;box-shadow:0 8px 24px rgba(15,23,42,.1);}
h1,h2,h3{font-family:${safeCssValue(formatFontStack(st.headingFont), "sans-serif")};color:${safeCssValue(st.headingColor, "#111827")};}
h2{${st.headingUnderline ? `border-bottom:2px solid ${safeCssValue(hexToRgba(st.chromeColor, 0.28), "rgba(0,0,0,0.2)")};padding-bottom:4px;` : ""}}
p{margin:${Number.isFinite(st.paragraphSpacing) ? st.paragraphSpacing : 0.75}em 0;}
blockquote{border-left:3.5px solid ${safeCssValue(st.calloutBorderColor, "#cbd5e1")};background:${safeCssValue(st.calloutBg, "#f8fafc")};color:${safeCssValue(st.calloutTextColor, "#334155")};padding:12px 16px;border-radius:0 ${Number.isFinite(st.calloutRadius) ? st.calloutRadius : 6}px ${Number.isFinite(st.calloutRadius) ? st.calloutRadius : 6}px 0;font-style:italic;}
table{width:100%;border-collapse:collapse;margin:16px 0;}
th,td{border:1px solid ${safeCssValue(st.tableBorderColor, "#cbd5e1")};padding:8px 12px;text-align:left;}
th{background:${safeCssValue(st.tableHeaderBg, "#f8fafc")};color:${safeCssValue(st.tableHeaderText, "#0f172a")};}
hr{border:none;border-top:1.5px solid ${safeCssValue(st.dividerColor, "#e2e8f0")};}
header,footer{color:${safeCssValue(st.mutedColor, "#64748b")};font-size:12px;text-align:${safeCssValue(st.headerFooterAlign, "left")};}
footer{display:flex;justify-content:space-between;margin-top:32px;padding-top:12px;border-top:1px solid ${safeCssValue(st.dividerColor, "#e2e8f0")};}
</style></head><body>${pagesHtml}</body></html>`;
    triggerFileDownload(htmlDoc, `${fileName}.html`, "text/html");
    flash("Exported styled HTML document");
  };

  const handleExportMarkdown = () => {
    const inertDoc = document.implementation.createHTMLDocument("");
    const tmp = inertDoc.createElement("div");
    tmp.innerHTML = pages.join("\n");
    const lines: string[] = [];
    tmp.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const txt = (n.textContent || "").trim();
        if (txt) lines.push(`${txt}\n`);
        return;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      const el = n as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const txt = (el.textContent || "").trim();
      if (!txt) return;
      if (tag === "h1") lines.push(`# ${txt}\n`);
      else if (tag === "h2") lines.push(`## ${txt}\n`);
      else if (tag === "h3") lines.push(`### ${txt}\n`);
      else if (tag === "blockquote") lines.push(`> ${txt}\n`);
      else if (tag === "ul" || tag === "ol") {
        Array.from(el.querySelectorAll("li")).forEach((li, idx) => {
          lines.push(`${tag === "ol" ? `${idx + 1}.` : "-"} ${(li.textContent || "").trim()}`);
        });
        lines.push("");
      } else {
        lines.push(`${txt}\n`);
      }
    });
    triggerFileDownload(lines.join("\n"), `${fileName}.md`, "text/markdown");
    flash("Exported Markdown file");
  };

  const stats = useMemo(() => {
    const inertDoc = document.implementation.createHTMLDocument("");
    const tmp = inertDoc.createElement("div");
    tmp.innerHTML = pages.join(" ");
    const text = (tmp.textContent || "").trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = text.length;
    const readMins = Math.max(1, Math.ceil(words / 220));
    return { words, chars, readMins };
  }, [pages]);

  const pageWidthPx =
    data.orientation === "landscape"
      ? data.pageSize === "a4"
        ? 1020
        : 980
      : data.pageSize === "a4"
      ? 794
      : 816;

  const pagePaddingClass =
    data.margins === "narrow"
      ? "px-10 py-10"
      : data.margins === "wide"
      ? "px-24 py-16"
      : "px-16 py-14";

  const pageSurfaceStyle: React.CSSProperties = {
    ...buildSurfaceBackgroundStyle({
      bg: docStyle.pageBg,
      bgEnd: docStyle.pageBgEnd,
      angle: docStyle.pageBgAngle,
      pattern: docStyle.pagePattern,
      scale: 1,
    }),
    border: buildBorderCss(
      docStyle.pageBorderColor,
      docStyle.pageBorderWidth,
      docStyle.pageBorderStyle,
      1
    ),
    borderRadius: `${docStyle.pageRadius}px`,
    boxShadow: getShadowCss(docStyle.pageShadow, 1),
  };

  const chromeLayers = useMemo(
    () =>
      getChromeDecorationLayers({
        chromeStyle: docStyle.chromeStyle,
        primaryColor: docStyle.chromeColor,
        secondaryColor: docStyle.chromeSecondaryColor,
        thickness: docStyle.chromeThickness,
        scale: 1,
      }),
    [
      docStyle.chromeStyle,
      docStyle.chromeColor,
      docStyle.chromeSecondaryColor,
      docStyle.chromeThickness,
    ]
  );

  return (
    <div className="flex h-full flex-col bg-[#F5F0F0]">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleInsertImage}
        className="hidden"
      />
      <input
        ref={docImportInputRef}
        type="file"
        accept={MOON_DOC_IMPORT_ACCEPT}
        onChange={(e) => void handleImportDocInput(e)}
        className="hidden"
      />

      {/* Ribbon Chrome */}
      <div className="no-print border-b border-[#E6DEDE] bg-white">
        {/* Title + Tab Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2ECEC] px-3 pt-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <input
              value={fileName}
              onChange={(e) => onRename(e.target.value)}
              className="w-32 rounded-lg border border-transparent bg-[#FAF8F8] px-2 py-1 text-xs font-bold text-[#1C1917] outline-none hover:border-[#E6DEDE] focus:border-[#1D4E89] focus:bg-white sm:w-56 sm:px-2.5"
            />
            <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto">
              {(
                [
                  { id: "file", label: t("ribbon.file") },
                  { id: "home", label: t("ribbon.home") },
                  { id: "insert", label: t("ribbon.insert") },
                  { id: "design", label: t("ribbon.design") },
                  { id: "layout", label: t("ribbon.layout") },
                  { id: "review", label: t("ribbon.review") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setRibbonTab(tab.id);
                    if (tab.id === "design" && !isMobile) setInspectorOpen(true);
                  }}
                  className={`shrink-0 whitespace-nowrap border-b-2 px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                    ribbonTab === tab.id
                      ? "border-[#1D4E89] text-[#1D4E89]"
                      : "border-transparent text-[#57534E] hover:text-[#1C1917]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 pb-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              title="Toggle Document Style Inspector"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition sm:gap-1.5 sm:px-2.5 ${
                inspectorOpen
                  ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                  : "border-[#E6DEDE] bg-white text-[#57534E] hover:border-[#1D4E89] hover:text-[#1D4E89]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Style</span>
            </button>
            {!isMobile && (
              <button
                type="button"
                disabled={importingDoc}
                onClick={() => docImportInputRef.current?.click()}
                title="Import DOCX, ODT, PDF, Markdown, HTML, RTF, or TXT document"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#BDD4EE] bg-[#EFF5FC] px-2.5 py-1 text-xs font-semibold text-[#12345B] hover:border-[#1D4E89] hover:bg-[#E1EEFB] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 text-[#1D4E89]" />
                <span className="hidden sm:inline">
                  {importingDoc ? t("suite.importing") : t("common.import")}
                </span>
              </button>
            )}
            {onOpenManual && !isMobile && (
              <button
                type="button"
                onClick={onOpenManual}
                title="Open MoonDoc User Guide"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#57534E] hover:border-[#1D4E89] hover:text-[#1D4E89]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t("suite.guide")}</span>
              </button>
            )}
            {!isMobile && (
              <button
                type="button"
                onClick={() => handleExportPdf(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#292524] hover:border-[#B81D24] hover:text-[#B81D24]"
                title={t("editor.openInPdf")}
              >
                <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" />
                <span className="hidden md:inline">{t("editor.openInPdf")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExportPdf(false)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1D4E89] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#153B68] sm:gap-1.5 sm:px-3"
            >
              <Download className="h-3.5 w-3.5" /> {isMobile ? "PDF" : t("pdf.exportPdf")}
            </button>
          </div>
        </div>

        {/* Active Ribbon Panel */}
        <div
          className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:px-4 ${
            isMobile
              ? "no-scrollbar flex-nowrap overflow-x-auto [&>*]:shrink-0"
              : "flex-wrap"
          }`}
        >
          {ribbonTab === "home" && (
            <>
              <button
                type="button"
                onClick={() => exec("undo")}
                className="rounded p-1.5 text-[#57534E] hover:bg-[#F5F0F0]"
                title="Undo"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("redo")}
                className="rounded p-1.5 text-[#57534E] hover:bg-[#F5F0F0]"
                title="Redo"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              <FontFamilySelect
                value={activeFontFamily}
                onChange={applyFontFamily}
                className="max-w-[156px]"
              />

              <FontSizeControl
                value={activeFontSize}
                onChange={applyFontSize}
                min={6}
                max={100}
              />

              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              <button
                type="button"
                onClick={() => exec("bold")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Bold"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("italic")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Italic"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("underline")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Underline"
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("strikeThrough")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Strikethrough"
              >
                <Strikethrough className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("superscript")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Superscript"
              >
                <Superscript className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("subscript")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Subscript"
              >
                <Subscript className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("removeFormat")}
                className="rounded p-1.5 text-[#57534E] hover:bg-[#F5F0F0]"
                title="Clear Selection Formatting"
              >
                <RemoveFormatting className="h-3.5 w-3.5" />
              </button>

              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              {/* Quick Styles */}
              {[
                { label: "Body", tag: "p" },
                { label: "H1", tag: "h1" },
                { label: "H2", tag: "h2" },
                { label: "H3", tag: "h3" },
              ].map((st) => (
                <button
                  key={st.tag}
                  type="button"
                  onClick={() => exec("formatBlock", st.tag)}
                  className="rounded-md border border-[#EAE2E2] bg-[#FAF8F8] px-2 py-1 text-[11px] font-bold text-[#292524] hover:border-[#1D4E89] hover:bg-[#EFF5FC] hover:text-[#12345B]"
                >
                  {st.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => exec("formatBlock", "blockquote")}
                className="rounded p-1.5 text-[#57534E] hover:bg-[#F5F0F0]"
                title="Quote Callout"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>

              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              <button
                type="button"
                onClick={() => exec("justifyLeft")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Align Left"
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("justifyCenter")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Align Center"
              >
                <AlignCenter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("justifyRight")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Align Right"
              >
                <AlignRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("justifyFull")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Justify"
              >
                <AlignJustify className="h-3.5 w-3.5" />
              </button>

              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              <button
                type="button"
                onClick={() => exec("insertUnorderedList")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Bullet List"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec("insertOrderedList")}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Numbered List"
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </button>

              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              <ColorSwatchPicker
                label="Ink"
                options={DOC_INK_SWATCHES}
                value={activeInkColor}
                onChange={(c) => {
                  setActiveInkColor(c);
                  exec("foreColor", c);
                }}
                size="sm"
                showActiveLabel={false}
              />

              <ColorSwatchPicker
                label="Highlight"
                options={DOC_HIGHLIGHT_SWATCHES}
                value={activeHighlightColor}
                onChange={applyHighlight}
                size="sm"
                showActiveLabel={false}
              />
            </>
          )}

          {ribbonTab === "insert" && (
            <>
              <button
                type="button"
                onClick={handleAddPage}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#BDD4EE] bg-[#EFF5FC] px-2.5 py-1 font-semibold text-[#12345B] hover:border-[#1D4E89]"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-[#1D4E89]" /> Add Page
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={() => insertTable(3, 3)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <Table className="h-3.5 w-3.5 text-[#1D4E89]" /> 3×3 Table
              </button>
              <button
                type="button"
                onClick={() => insertTable(4, 4)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <Table className="h-3.5 w-3.5 text-[#1D4E89]" /> 4×4 Table
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[#1D4E89]" /> Picture
              </button>
              <button
                type="button"
                onClick={() => insertHtmlAtCursor("<hr/><p></p>")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <Minus className="h-3.5 w-3.5 text-[#1D4E89]" /> Divider Line
              </button>
              <button
                type="button"
                onClick={() => insertHtmlAtCursor(`<blockquote><br/></blockquote><p></p>`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <Quote className="h-3.5 w-3.5 text-[#1D4E89]" /> Callout Block
              </button>
              <button
                type="button"
                onClick={() =>
                  insertHtmlAtCursor(`<div class="moon-doc-panel"><br/></div><p></p>`)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <LayoutPanelTop className="h-3.5 w-3.5 text-[#1D4E89]" /> Styled Box
              </button>
              <button
                type="button"
                onClick={() =>
                  insertHtmlAtCursor(
                    `<span>${new Date().toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}</span>`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#1D4E89]" /> Date Stamp
              </button>
            </>
          )}

          {ribbonTab === "design" && (
            <>
              <span className="font-semibold text-[#78716C]">Style Template:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {STYLE_TEMPLATES.map((tpl) => {
                  const active = data.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyStyleTemplate(tpl.id, false)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        active
                          ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                          : "border-[#E6DEDE] bg-white text-[#292524] hover:border-[#1D4E89]"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/15"
                        style={{
                          background: `linear-gradient(135deg, ${tpl.pageBg} 50%, ${tpl.accentColor} 50%)`,
                        }}
                      />
                      {tpl.name}
                    </button>
                  );
                })}
              </div>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <ColorSwatchPicker
                label="Page"
                options={DOC_PAGE_BG_SWATCHES}
                value={docStyle.pageBg}
                onChange={(pageBg) => updateDocStyle({ pageBg })}
                size="sm"
                showActiveLabel={false}
              />
              <ColorSwatchPicker
                label="Accent"
                options={DOC_INK_SWATCHES}
                value={docStyle.chromeColor}
                onChange={(chromeColor) =>
                  updateDocStyle(
                    {
                      chromeColor,
                      calloutBorderColor: chromeColor,
                    },
                    { accentColor: chromeColor }
                  )
                }
                size="sm"
                showActiveLabel={false}
              />
            </>
          )}

          {ribbonTab === "layout" && (
            <>
              <button
                type="button"
                onClick={handleAddPage}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#BDD4EE] bg-[#EFF5FC] px-2.5 py-1 font-semibold text-[#12345B] hover:border-[#1D4E89]"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-[#1D4E89]" /> + Page ({pages.length})
              </button>
              <label className="flex items-center gap-1.5 font-semibold text-[#57534E]">
                Size:
                <select
                  value={data.pageSize}
                  onChange={(e) =>
                    onChange({ ...data, pageSize: e.target.value as "letter" | "a4" })
                  }
                  className="rounded border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-[#1C1917]"
                >
                  <option value="letter">US Letter</option>
                  <option value="a4">A4</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-[#57534E]">
                Orientation:
                <select
                  value={data.orientation}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      orientation: e.target.value as "portrait" | "landscape",
                    })
                  }
                  className="rounded border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-[#1C1917]"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-[#57534E]">
                Margins:
                <select
                  value={data.margins}
                  onChange={(e) =>
                    onChange({
                      ...data,
                      margins: e.target.value as "normal" | "narrow" | "wide",
                    })
                  }
                  className="rounded border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-[#1C1917]"
                >
                  <option value="normal">Normal</option>
                  <option value="narrow">Narrow</option>
                  <option value="wide">Wide</option>
                </select>
              </label>
              <input
                value={data.headerText}
                onChange={(e) => onChange({ ...data, headerText: e.target.value })}
                placeholder="Header text"
                className="w-32 rounded border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-xs outline-none focus:border-[#1D4E89]"
              />
              <input
                value={data.footerText}
                onChange={(e) => onChange({ ...data, footerText: e.target.value })}
                placeholder="Footer text"
                className="w-32 rounded border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-xs outline-none focus:border-[#1D4E89]"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#292524]">
                <input
                  type="checkbox"
                  checked={data.showPageNumbers}
                  onChange={(e) => onChange({ ...data, showPageNumbers: e.target.checked })}
                  className="accent-[#1D4E89]"
                />
                Page Numbers
              </label>
            </>
          )}

          {ribbonTab === "review" && (
            <>
              <button
                type="button"
                onClick={() => setShowComments((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                  showComments
                    ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                    : "border-[#E6DEDE] bg-[#FAF8F8] text-[#292524]"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" /> Comments ({data.comments.length})
              </button>
              <button
                type="button"
                onClick={() => setShowFindReplace((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                  showFindReplace
                    ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                    : "border-[#E6DEDE] bg-[#FAF8F8] text-[#292524]"
                }`}
              >
                <Replace className="h-3.5 w-3.5" /> Find &amp; Replace
              </button>
              <span className="ml-2 text-[#57534E]">
                <strong>{stats.words}</strong> words · <strong>{stats.chars}</strong> characters ·{" "}
                <strong>{pages.length}</strong> {pages.length === 1 ? "page" : "pages"} · ~
                {stats.readMins} min read
              </span>
            </>
          )}

          {ribbonTab === "file" && (
            <>
              <button
                type="button"
                disabled={importingDoc}
                onClick={() => docImportInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-2.5 py-1 font-semibold text-white hover:bg-[#153B68] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {importingDoc ? "Importing..." : "Import Document"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(createBlankDocData());
                  onRename("Untitled Document");
                  setActivePageIndex(0);
                  flash("Started a blank MoonDoc");
                }}
                className="rounded-lg border border-[#BDD4EE] bg-[#EFF5FC] px-2.5 py-1 font-semibold text-[#12345B] hover:border-[#1D4E89]"
              >
                Blank Document
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <select
                defaultValue=""
                aria-label="New document from style template"
                onChange={(e) => {
                  const val = e.target.value;
                  e.target.value = "";
                  if (val) handleApplyStyleTemplate(val, true);
                }}
                className="max-w-[230px] rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 text-[11px] font-semibold text-[#292524] outline-none hover:border-[#1D4E89] focus:border-[#1D4E89]"
              >
                <option value="" disabled>
                  New From Style Template...
                </option>
                {STYLE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.category})
                  </option>
                ))}
              </select>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={handleExportHtml}
                className="rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                Export .HTML
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                Export .MD
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#1D4E89]"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
            </>
          )}
        </div>

        {/* Inline Find & Replace */}
        {showFindReplace && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EAEA] bg-[#EFF5FC] px-4 py-2 text-xs">
            <input
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Find text..."
              className="w-40 rounded border border-[#E6DEDE] bg-white px-2.5 py-1 outline-none focus:border-[#1D4E89]"
            />
            <input
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Replace with..."
              className="w-40 rounded border border-[#E6DEDE] bg-white px-2.5 py-1 outline-none focus:border-[#1D4E89]"
            />
            <button
              type="button"
              onClick={handleFindReplaceAll}
              className="rounded-md bg-[#1D4E89] px-3 py-1 font-semibold text-white hover:bg-[#153B68]"
            >
              Replace All
            </button>
          </div>
        )}
      </div>

      {/* Main Document Desk + Style Inspector + Comments Rail */}
      <div
        className="relative flex min-h-0 flex-1 overflow-hidden"
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes("Files")) {
            e.preventDefault();
            setIsDragOverDoc(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsDragOverDoc(false);
        }}
        onDrop={(e) => {
          const dropped = e.dataTransfer.files?.[0];
          if (!dropped) return;
          e.preventDefault();
          setIsDragOverDoc(false);
          if (dropped.type.startsWith("image/")) {
            const reader = new FileReader();
            reader.onload = () => {
              if (!mountedRef.current) return;
              if (typeof reader.result === "string" && reader.result.startsWith("data:image/")) {
                const st = latestRef.current.docStyle;
                insertHtmlAtCursor(
                  `<p><img src="${reader.result}" alt="${escapeHtmlAttr(dropped.name)}" style="max-width:100%;border-radius:${st.calloutRadius}px;border:1px solid ${st.tableBorderColor};margin:8px 0;" /></p>`
                );
                flash(`Inserted image ${dropped.name}`);
              }
            };
            reader.readAsDataURL(dropped);
          } else {
            void importSingleDocumentFile(dropped);
          }
        }}
      >
        {isDragOverDoc && (
          <div className="pointer-events-none absolute inset-4 z-40 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#1D4E89] bg-[#EFF5FC]/90 text-center backdrop-blur-xs">
            <Upload className="h-8 w-8 text-[#1D4E89]" />
            <div className="mt-2 text-sm font-bold text-[#12345B]">
              Drop document to import into MoonDoc
            </div>
            <div className="mt-0.5 text-xs text-[#475569]">
              Supports .docx, .odt, .pdf, .md, .html, .rtf, .txt (or images to embed)
            </div>
          </div>
        )}

        <div className={`flex-1 overflow-auto ${isMobile ? "p-3" : "p-6 sm:p-10"}`}>
          <div
            className={`mx-auto origin-top transition-transform ${isMobile ? "w-full space-y-4" : "space-y-8"}`}
            style={
              isMobile
                ? undefined
                : {
                    width: pageWidthPx,
                    transform: `scale(${zoom / 100})`,
                    transformOrigin: "top center",
                  }
            }
          >
            {/* Visual Horizontal Ruler */}
            {!isMobile && (
              <div className="no-print mb-2 flex h-5 items-end justify-between rounded-t-md border border-[#E6DEDE] bg-white/80 px-6 text-[9px] font-mono-code text-[#8C8480]">
                {Array.from({ length: 13 }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center">
                    <span>{i}</span>
                    <div className="h-1.5 w-px bg-[#D4C8C8]" />
                  </div>
                ))}
              </div>
            )}

            {/* Every Page Inherits the Exact Same Full Document Style */}
            {pages.map((pageHtml, pageIdx) => {
              const isFocusedPage = pageIdx === safeActivePageIdx;
              return (
                <div key={pageIdx} className="space-y-1.5">
                  {pages.length > 1 && (
                    <div className="no-print flex items-center justify-between px-1 text-[10.5px] font-semibold text-[#78716C]">
                      <span className={isFocusedPage ? "text-[#1D4E89]" : ""}>
                        Page {pageIdx + 1} of {pages.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeletePage(pageIdx)}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[#78716C] hover:bg-white hover:text-[#B81D24]"
                      >
                        <Trash2 className="h-3 w-3" /> Remove Page
                      </button>
                    </div>
                  )}

                  <div
                    onMouseDown={() => setActivePageIndex(pageIdx)}
                    className={`relative flex flex-col justify-between overflow-hidden transition-shadow ${
                      isMobile ? "min-h-[62vh]" : "min-h-[1040px]"
                    } ${
                      isFocusedPage && pages.length > 1 ? "ring-2 ring-[#1D4E89]/35" : ""
                    }`}
                    style={pageSurfaceStyle}
                  >
                    {/* Unified Style Chrome Decoration */}
                    {chromeLayers.map((layer) => (
                      <div key={layer.key} style={layer.style} />
                    ))}

                    <div className="relative z-10 flex-1">
                      {data.headerText && (
                        <div
                          className="border-b px-16 py-3 text-[11px] font-medium"
                          style={{
                            color: docStyle.mutedColor,
                            borderColor: hexToRgba(docStyle.dividerColor, 0.7),
                            textAlign: docStyle.headerFooterAlign,
                          }}
                        >
                          {data.headerText}
                        </div>
                      )}

                      <div
                        ref={(node) => {
                          pageRefs.current[pageIdx] = node;
                          if (node && node.innerHTML !== pageHtml && document.activeElement !== node) {
                            node.innerHTML = pageHtml;
                          }
                        }}
                        contentEditable
                        suppressContentEditableWarning
                        data-placeholder=""
                        onFocus={() => setActivePageIndex(pageIdx)}
                        onInput={() => emitActivePageHtml(pageIdx)}
                        className={`moon-doc-canvas ${
                          isMobile ? "min-h-[54vh] px-5 py-6" : `min-h-[880px] ${pagePaddingClass}`
                        }`}
                        style={canvasCssVars}
                      />
                    </div>

                    {(data.footerText || data.showPageNumbers) && (
                      <div
                        className="relative z-10 flex items-center justify-between border-t px-16 py-3.5 text-[11px]"
                        style={{
                          color: docStyle.mutedColor,
                          borderColor: hexToRgba(docStyle.dividerColor, 0.7),
                        }}
                      >
                        <span
                          className="flex-1"
                          style={{ textAlign: docStyle.headerFooterAlign }}
                        >
                          {data.footerText}
                        </span>
                        {data.showPageNumbers && (
                          <span className="ml-4 shrink-0">
                            Page {pageIdx + 1}
                            {pages.length > 1 ? ` of ${pages.length}` : ""}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Quick Add Styled Page Button */}
            <div className="no-print flex justify-center pb-6">
              <button
                type="button"
                onClick={handleAddPage}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4C8C8] bg-white px-4 py-1.5 text-xs font-semibold text-[#57534E] shadow-2xs transition hover:border-[#1D4E89] hover:text-[#1D4E89]"
              >
                <FilePlus2 className="h-3.5 w-3.5" /> Add Styled Page
              </button>
            </div>
          </div>
        </div>

        {/* Full Document Style Inspector Panel */}
        {inspectorOpen && (
          <>
            {isMobile && (
              <div
                onClick={() => setInspectorOpen(false)}
                className="no-print absolute inset-0 z-30 bg-[#0F172A]/35 backdrop-blur-[1px]"
              />
            )}
            <aside
              className={
                isMobile
                  ? "no-print absolute inset-y-0 right-0 z-40 flex w-[86vw] max-w-[320px] flex-col border-l border-[#E6DEDE] bg-white text-xs shadow-2xl"
                  : "no-print flex w-80 shrink-0 flex-col border-l border-[#E6DEDE] bg-white text-xs"
              }
            >
            <div className="flex items-center justify-between border-b border-[#EFEAEA] bg-[#FAF8F8] px-3.5 py-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#12345B]">
                Document Style Inspector
              </span>
              <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const tpl = STYLE_TEMPLATES.find((item) => item.id === data.templateId);
                  if (tpl) {
                    handleApplyStyleTemplate(tpl.id, false);
                  } else {
                    const blank = createBlankDocData();
                    onChange({
                      ...data,
                      fontFamily: blank.fontFamily,
                      fontSize: blank.fontSize,
                      accentColor: blank.accentColor,
                      docStyle: blank.docStyle,
                    });
                    flash("Reset document style to defaults");
                  }
                }}
                title="Reset style"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#78716C] hover:bg-white hover:text-[#1D4E89]"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  className="rounded p-1 text-[#78716C] hover:bg-white hover:text-[#1C1917]"
                  aria-label="Close style inspector"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
              {/* Unified Style Templates */}
              <section className="space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                  Style Templates (All Pages)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {STYLE_TEMPLATES.map((tpl) => {
                    const active = data.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyStyleTemplate(tpl.id, false)}
                        className={`flex items-center gap-2 rounded-lg border p-1.5 text-left transition ${
                          active
                            ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                            : "border-[#EAE2E2] bg-[#FAF8F8] text-[#292524] hover:border-[#1D4E89]"
                        }`}
                      >
                        <span
                          className="h-5 w-5 shrink-0 rounded-md border border-black/15"
                          style={{
                            background: `linear-gradient(135deg, ${tpl.pageBg} 52%, ${tpl.accentColor} 52%)`,
                          }}
                        />
                        <span className="truncate text-[10.5px] font-bold">{tpl.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Page Canvas, Gradient, Pattern & Border */}
              <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                    Page Canvas &amp; Frame
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateDocStyle({
                        pageBgEnd: docStyle.pageBgEnd ? undefined : docStyle.calloutBg,
                        pageBgAngle: docStyle.pageBgAngle ?? 135,
                      })
                    }
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                      docStyle.pageBgEnd
                        ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                        : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                    }`}
                  >
                    {docStyle.pageBgEnd ? "Gradient On" : "+ Gradient"}
                  </button>
                </div>

                <ColorSwatchPicker
                  label="Page Fill"
                  options={DOC_PAGE_BG_SWATCHES}
                  value={docStyle.pageBg}
                  onChange={(pageBg) => updateDocStyle({ pageBg })}
                  size="sm"
                />

                {docStyle.pageBgEnd && (
                  <div className="space-y-2 rounded-lg border border-[#EFEAEA] bg-[#FAF8F8] p-2">
                    <ColorSwatchPicker
                      label="End"
                      options={DOC_PAGE_BG_SWATCHES}
                      value={docStyle.pageBgEnd}
                      onChange={(pageBgEnd) => updateDocStyle({ pageBgEnd })}
                      size="sm"
                    />
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                        <span>Gradient Angle</span>
                        <span className="font-mono-code">{docStyle.pageBgAngle}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        step={15}
                        value={docStyle.pageBgAngle}
                        onChange={(e) =>
                          updateDocStyle({ pageBgAngle: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#1D4E89]"
                      />
                    </label>
                  </div>
                )}

                <div>
                  <div className="mb-1 text-[10.5px] font-semibold text-[#57534E]">Page Pattern</div>
                  <div className="grid grid-cols-4 gap-1">
                    {PATTERN_OPTIONS.map((pt) => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => updateDocStyle({ pagePattern: pt.id as CanvasPattern })}
                        className={`rounded-md border py-1 text-[10.5px] font-semibold ${
                          docStyle.pagePattern === pt.id
                            ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                            : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                        }`}
                      >
                        {pt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <ColorSwatchPicker
                  label="Border"
                  options={DOC_BORDER_SWATCHES}
                  value={docStyle.pageBorderColor}
                  onChange={(pageBorderColor) =>
                    updateDocStyle({
                      pageBorderColor,
                      pageBorderWidth: pageBorderColor ? Math.max(1, docStyle.pageBorderWidth) : 0,
                    })
                  }
                  size="sm"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                      <span>Border Width</span>
                      <span className="font-mono-code">{docStyle.pageBorderWidth}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      step={1}
                      value={docStyle.pageBorderWidth}
                      onChange={(e) =>
                        updateDocStyle({ pageBorderWidth: parseInt(e.target.value, 10) })
                      }
                      className="w-full accent-[#1D4E89]"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-[#57534E]">Border Style</div>
                    <select
                      value={docStyle.pageBorderStyle}
                      onChange={(e) =>
                        updateDocStyle({ pageBorderStyle: e.target.value as BorderLineStyle })
                      }
                      className="w-full rounded-md border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-[11px] font-semibold text-[#292524]"
                    >
                      {BORDER_STYLE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                      <span>Corners</span>
                      <span className="font-mono-code">{docStyle.pageRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={docStyle.pageRadius}
                      onChange={(e) => updateDocStyle({ pageRadius: parseInt(e.target.value, 10) })}
                      className="w-full accent-[#1D4E89]"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-[#57534E]">Page Shadow</div>
                    <select
                      value={docStyle.pageShadow}
                      onChange={(e) =>
                        updateDocStyle({ pageShadow: e.target.value as ElementShadowPreset })
                      }
                      className="w-full rounded-md border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-[11px] font-semibold text-[#292524]"
                    >
                      {SHADOW_OPTIONS.map((sh) => (
                        <option key={sh.id} value={sh.id}>
                          {sh.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>

              {/* Accent Decoration Chrome */}
              <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                  Page Accent Decoration
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {CHROME_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateDocStyle({ chromeStyle: opt.id })}
                      className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold ${
                        docStyle.chromeStyle === opt.id
                          ? "border-[#1D4E89] bg-[#EFF5FC] text-[#12345B]"
                          : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {docStyle.chromeStyle !== "none" && (
                  <>
                    <ColorSwatchPicker
                      label="Primary"
                      options={DOC_INK_SWATCHES}
                      value={docStyle.chromeColor}
                      onChange={(chromeColor) =>
                        updateDocStyle({ chromeColor }, { accentColor: chromeColor })
                      }
                      size="sm"
                    />
                    <ColorSwatchPicker
                      label="Secondary"
                      options={DOC_INK_SWATCHES}
                      value={docStyle.chromeSecondaryColor}
                      onChange={(chromeSecondaryColor) => updateDocStyle({ chromeSecondaryColor })}
                      size="sm"
                    />
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                        <span>Bar Thickness</span>
                        <span className="font-mono-code">{docStyle.chromeThickness}px</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={20}
                        step={1}
                        value={docStyle.chromeThickness}
                        onChange={(e) =>
                          updateDocStyle({ chromeThickness: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#1D4E89]"
                      />
                    </label>
                  </>
                )}
              </section>

              {/* Typography & Headings */}
              <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                  Typography &amp; Headings
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[10.5px] font-semibold text-[#57534E]">
                    Heading Font
                  </label>
                  <FontFamilySelect
                    value={docStyle.headingFont}
                    onChange={(headingFont) => updateDocStyle({ headingFont })}
                    className="w-full"
                  />
                  <label className="block text-[10.5px] font-semibold text-[#57534E]">
                    Body Font
                  </label>
                  <FontFamilySelect
                    value={data.fontFamily || "Inter"}
                    onChange={(fontFamily) => onChange({ ...data, fontFamily })}
                    className="w-full"
                  />
                </div>

                <ColorSwatchPicker
                  label="Headings"
                  options={DOC_INK_SWATCHES}
                  value={docStyle.headingColor}
                  onChange={(headingColor) => updateDocStyle({ headingColor })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Body Text"
                  options={DOC_INK_SWATCHES}
                  value={docStyle.textColor}
                  onChange={(textColor) => updateDocStyle({ textColor })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Header/Footer"
                  options={DOC_INK_SWATCHES}
                  value={docStyle.mutedColor}
                  onChange={(mutedColor) => updateDocStyle({ mutedColor })}
                  size="sm"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                      <span>Line Height</span>
                      <span className="font-mono-code">{docStyle.lineHeight.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={1.1}
                      max={2.4}
                      step={0.05}
                      value={docStyle.lineHeight}
                      onChange={(e) =>
                        updateDocStyle({ lineHeight: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#1D4E89]"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                      <span>Letter Gap</span>
                      <span className="font-mono-code">{docStyle.letterSpacing.toFixed(2)}em</span>
                    </div>
                    <input
                      type="range"
                      min={-0.04}
                      max={0.2}
                      step={0.01}
                      value={docStyle.letterSpacing}
                      onChange={(e) =>
                        updateDocStyle({ letterSpacing: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#1D4E89]"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                    <span>Paragraph Spacing</span>
                    <span className="font-mono-code">{docStyle.paragraphSpacing.toFixed(2)}em</span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1.6}
                    step={0.05}
                    value={docStyle.paragraphSpacing}
                    onChange={(e) =>
                      updateDocStyle({ paragraphSpacing: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#1D4E89]"
                  />
                </label>

                <div className="flex items-center justify-between pt-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#292524]">
                    <input
                      type="checkbox"
                      checked={docStyle.headingUnderline}
                      onChange={(e) => updateDocStyle({ headingUnderline: e.target.checked })}
                      className="accent-[#1D4E89]"
                    />
                    H2 Section Rule
                  </label>
                  <div className="flex rounded-md border border-[#E6DEDE] bg-[#FAF8F8] p-0.5">
                    {(["left", "center", "right"] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => updateDocStyle({ headerFooterAlign: al })}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                          docStyle.headerFooterAlign === al
                            ? "bg-white text-[#1D4E89] shadow-2xs"
                            : "text-[#78716C]"
                        }`}
                      >
                        {al[0].toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Tables, Callouts & Dividers */}
              <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                  Tables, Callouts &amp; Dividers
                </div>
                <ColorSwatchPicker
                  label="Table Header"
                  options={DOC_SURFACE_SWATCHES}
                  value={docStyle.tableHeaderBg}
                  onChange={(tableHeaderBg) => updateDocStyle({ tableHeaderBg })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Table Text"
                  options={DOC_INK_SWATCHES}
                  value={docStyle.tableHeaderText}
                  onChange={(tableHeaderText) => updateDocStyle({ tableHeaderText })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Table Grid"
                  options={DOC_BORDER_SWATCHES}
                  value={docStyle.tableBorderColor}
                  onChange={(tableBorderColor) => updateDocStyle({ tableBorderColor })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Callout Fill"
                  options={DOC_SURFACE_SWATCHES}
                  value={docStyle.calloutBg}
                  onChange={(calloutBg) => updateDocStyle({ calloutBg })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Callout Bar"
                  options={DOC_INK_SWATCHES}
                  value={docStyle.calloutBorderColor}
                  onChange={(calloutBorderColor) => updateDocStyle({ calloutBorderColor })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Callout Text"
                  options={DOC_INK_SWATCHES}
                  value={docStyle.calloutTextColor}
                  onChange={(calloutTextColor) => updateDocStyle({ calloutTextColor })}
                  size="sm"
                />
                <ColorSwatchPicker
                  label="Divider Line"
                  options={DOC_BORDER_SWATCHES}
                  value={docStyle.dividerColor}
                  onChange={(dividerColor) => updateDocStyle({ dividerColor })}
                  size="sm"
                />
                <label className="block space-y-1">
                  <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                    <span>Box Corner Radius</span>
                    <span className="font-mono-code">{docStyle.calloutRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={docStyle.calloutRadius}
                    onChange={(e) =>
                      updateDocStyle({ calloutRadius: parseInt(e.target.value, 10) })
                    }
                    className="w-full accent-[#1D4E89]"
                  />
                </label>
              </section>
            </div>
          </aside>
          </>
        )}

        {/* Review Comments Drawer */}
        {showComments && (
          <>
            {isMobile && (
              <div
                onClick={() => setShowComments(false)}
                className="no-print absolute inset-0 z-30 bg-[#0F172A]/35 backdrop-blur-[1px]"
              />
            )}
            <aside
              className={
                isMobile
                  ? "no-print absolute inset-y-0 right-0 z-40 flex w-[84vw] max-w-[300px] flex-col border-l border-[#E6DEDE] bg-white shadow-2xl"
                  : "no-print flex w-72 shrink-0 flex-col border-l border-[#E6DEDE] bg-white"
              }
            >
            <div className="flex items-center justify-between border-b border-[#F0EAEA] bg-[#FAF8F8] px-4 py-3 text-xs font-bold text-[#1C1917]">
              <span>Editorial Comments ({data.comments.length})</span>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setShowComments(false)}
                  className="rounded p-0.5 text-[#78716C] hover:bg-white"
                  aria-label="Close comments"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
              {data.comments.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#78716C]">No review comments yet.</p>
              ) : (
                data.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3 text-xs ${
                      c.resolved
                        ? "border-[#EAE2E2] bg-[#FAF8F8] opacity-65"
                        : "border-[#BDD4EE] bg-[#EFF5FC]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#1C1917]">{c.author}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...data,
                              comments: data.comments.map((item) =>
                                item.id === c.id ? { ...item, resolved: !item.resolved } : item
                              ),
                            })
                          }
                          title="Toggle resolved"
                          className="text-[#57534E] hover:text-[#1D4E89]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...data,
                              comments: data.comments.filter((item) => item.id !== c.id),
                            })
                          }
                          title="Delete comment"
                          className="text-[#57534E] hover:text-[#B81D24]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-[#44403C]">{c.text}</p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newComment.trim()) return;
                onChange({
                  ...data,
                  comments: [
                    ...data.comments,
                    {
                      id: uid("cmt"),
                      author: authorName || "Workspace Author",
                      text: newComment.trim(),
                      createdAt: Date.now(),
                    },
                  ],
                });
                setNewComment("");
              }}
              className="border-t border-[#F0EAEA] p-3"
            >
              <textarea
                rows={2}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Add a review comment..."
                className="w-full resize-none rounded-lg border border-[#DDD4D4] bg-[#FAF8F8] p-2 text-xs outline-none focus:border-[#1D4E89] focus:bg-white"
              />
              <button
                type="submit"
                className="mt-2 w-full rounded-lg bg-[#1D4E89] py-1.5 text-xs font-semibold text-white hover:bg-[#153B68]"
              >
                Post Comment
              </button>
            </form>
          </aside>
          </>
        )}
      </div>

      {/* Bottom Status Bar */}
      <div className="no-print flex items-center justify-between border-t border-[#E6DEDE] bg-white px-4 py-1.5 text-xs text-[#57534E]">
        <div className="flex items-center gap-3">
          <span>
            <strong className="text-[#1C1917]">{stats.words}</strong> {t("editor.words")}
          </span>
          <span>·</span>
          <span>
            {stats.chars} {t("editor.chars")}
          </span>
          <span>·</span>
          <span>
            {pages.length} {pages.length === 1 ? "page" : "pages"} · {data.pageSize.toUpperCase()} (
            {data.orientation})
          </span>
          {statusNotice && (
            <span className="rounded-full bg-[#EFF5FC] px-2.5 py-0.5 font-semibold text-[#12345B]">
              {statusNotice}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(70, z - 10))}
            className="rounded p-1 hover:bg-[#F5F0F0]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-semibold text-[#1C1917]">{zoom}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(140, z + 10))}
            className="rounded p-1 hover:bg-[#F5F0F0]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
