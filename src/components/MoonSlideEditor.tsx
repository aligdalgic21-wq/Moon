import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Bold,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Copy,
  CopyPlus,
  Diamond,
  Download,
  FileCheck2,
  Image as ImageIcon,
  Italic,
  Layers,
  Lock,
  MessageSquare,
  Minus,
  Paintbrush,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Strikethrough,
  Trash2,
  Triangle,
  Type,
  Underline,
  Upload,
  X,
} from "lucide-react";
import type {
  BorderLineStyle,
  CanvasPattern,
  ElementShadowPreset,
  MoonSlideDeckData,
  MoonSlideItem,
  SlideDeckStyle,
  SlideElement,
  SlideLayout,
  SlideShapeKind,
  TemplateChromeStyle,
} from "../types/workspace";
import {
  applyStyleTemplateToDeck,
  createBlankSlideDeckData,
  createSlideDeckFromStyleTemplate,
  createSlideFromLayout,
  DEFAULT_SLIDE_DECK_STYLE,
  isLegacyTemplateSlideElement,
  STYLE_TEMPLATES,
  uid,
} from "../utils/templates";
import {
  BORDER_STYLE_OPTIONS,
  buildBorderCss,
  buildSurfaceBackgroundStyle,
  CHROME_STYLE_OPTIONS,
  getChromeDecorationLayers,
  getFontWeightNumber,
  getShadowCss,
  isDarkHex,
  PATTERN_OPTIONS,
  SHADOW_OPTIONS,
} from "../utils/canvasStyles";
import { exportMoonSlideToPdf, triggerFileDownload } from "../utils/pdfExport";
import {
  importPresentationFileToMoonSlide,
  MOON_SLIDE_IMPORT_ACCEPT,
} from "../utils/slideImport";
import { formatFontStack } from "../utils/fonts";
import { ColorSwatchPicker } from "./ColorSwatchPicker";
import { FontSizeControl } from "./FontSizeControl";
import { FontFamilySelect } from "./FontFamilySelect";
import { useI18n } from "../i18n";
import { useIsMobile } from "../hooks/useMobileLayout";

const SLIDE_TEXT_SWATCHES = [
  { name: "Charcoal", value: "#1C1917" },
  { name: "Slate", value: "#475569" },
  { name: "White", value: "#FFFFFF" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Emerald Pine", value: "#15694E" },
  { name: "Warm Amber", value: "#B45309" },
];

const SLIDE_FILL_SWATCHES = [
  { name: "None", value: "" },
  { name: "White", value: "#FFFFFF" },
  { name: "Blush", value: "#FDF2F2" },
  { name: "Ice Blue", value: "#EFF5FC" },
  { name: "Mint Sage", value: "#ECFDF5" },
  { name: "Warm Sand", value: "#FEF7EC" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Navy", value: "#1D4E89" },
  { name: "Charcoal", value: "#1E293B" },
];

const SLIDE_STROKE_SWATCHES = [
  { name: "None", value: "" },
  { name: "Stone", value: "#D6D3D1" },
  { name: "Slate", value: "#64748B" },
  { name: "Charcoal", value: "#1C1917" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Navy", value: "#1D4E89" },
  { name: "Emerald", value: "#15694E" },
  { name: "Gold", value: "#F59E0B" },
  { name: "White", value: "#FFFFFF" },
];

const SLIDE_BG_SWATCHES = [
  { name: "White", value: "#FFFFFF" },
  { name: "Porcelain", value: "#FAF8F8" },
  { name: "Warm Ivory", value: "#FBF7F0" },
  { name: "Ice Mist", value: "#F8FBFD" },
  { name: "Blush", value: "#FDF2F2" },
  { name: "Navy", value: "#1D4E89" },
  { name: "Obsidian", value: "#111827" },
  { name: "Charcoal", value: "#1A1817" },
];

const SLIDE_ACCENT_SWATCHES = [
  { name: "Navy", value: "#1D4E89" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Emerald", value: "#15694E" },
  { name: "Sky", value: "#38BDF8" },
  { name: "Amber", value: "#B45309" },
  { name: "Plum", value: "#6D28D9" },
  { name: "Gold", value: "#F59E0B" },
  { name: "Teal", value: "#0E7490" },
];

const SHAPE_KIND_OPTIONS: Array<{ id: SlideShapeKind; label: string }> = [
  { id: "rect", label: "Rect" },
  { id: "rounded", label: "Card" },
  { id: "pill", label: "Pill" },
  { id: "circle", label: "Circle" },
  { id: "callout", label: "Callout" },
  { id: "triangle", label: "Triangle" },
  { id: "diamond", label: "Diamond" },
  { id: "line", label: "Line" },
];

type SlideRibbonTab = "file" | "home" | "insert" | "design" | "transitions";
type InspectorTab = "element" | "slide";

interface MoonSlideEditorProps {
  fileName: string;
  data: MoonSlideDeckData;
  onRename: (name: string) => void;
  onChange: (data: MoonSlideDeckData, summary?: string) => void;
  onOpenInMoonPdf: (pdfBytes: Uint8Array, suggestedName: string) => void;
  onOpenManual?: () => void;
}

function getSlideChromeStyle(slide: MoonSlideItem): TemplateChromeStyle {
  if (slide.chromeStyle) return slide.chromeStyle;
  return slide.accentBar ? "top-bar" : "none";
}

function resolveDeckStyle(data: MoonSlideDeckData, slide?: MoonSlideItem): SlideDeckStyle {
  if (data.deckStyle) return data.deckStyle;
  const s = slide || data.slides[0];
  if (!s) return { ...DEFAULT_SLIDE_DECK_STYLE };
  const bg = s.background || "#FFFFFF";
  const dark = isDarkHex(bg);
  return {
    templateId: data.templateId,
    themeName: data.theme || "Custom",
    isDark: dark,
    background: bg,
    backgroundEnd: s.backgroundEnd,
    backgroundAngle: s.backgroundAngle ?? 135,
    pattern: s.pattern ?? "none",
    chromeStyle: getSlideChromeStyle(s),
    accentColor: s.accentColor || "#B81D24",
    secondaryAccent: s.secondaryAccent || "#F43F5E",
    chromeThickness: s.chromeThickness ?? 8,
    borderColor: s.borderColor,
    borderWidth: s.borderWidth ?? 0,
    surfaceBg: s.surfaceBg || (dark ? "#1E293B" : "#FDF2F2"),
    surfaceBorder: s.surfaceBorder || (dark ? "#334155" : "#EED3D4"),
    headingColor: s.headingColor || (dark ? "#FFFFFF" : "#1C1917"),
    textColor: s.textColor || (dark ? "#F1F5F9" : "#292524"),
    mutedColor: s.mutedColor || (dark ? "#94A3B8" : "#78716C"),
    headingFont: s.headingFont || "Plus Jakarta Sans",
    bodyFont: s.bodyFont || "Inter",
    borderRadius: s.borderRadius ?? 8,
  };
}

function renderSlideSurfaceChrome(slide: MoonSlideItem, scale = 1) {
  const chromeStyle = getSlideChromeStyle(slide);
  const layers = getChromeDecorationLayers({
    chromeStyle,
    primaryColor: slide.accentColor || "#B81D24",
    secondaryColor: slide.secondaryAccent || "#F43F5E",
    thickness: slide.chromeThickness ?? 8,
    scale,
  });
  return layers.map((layer) => <div key={layer.key} style={layer.style} />);
}

function getSlideContainerStyle(slide: MoonSlideItem, scale = 1): React.CSSProperties {
  const bgStyle = buildSurfaceBackgroundStyle({
    bg: slide.background || "#FFFFFF",
    bgEnd: slide.backgroundEnd,
    angle: slide.backgroundAngle ?? 135,
    pattern: slide.pattern ?? "none",
    scale,
  });
  const border =
    slide.borderColor && (slide.borderWidth ?? 0) > 0
      ? `${Math.max(1, (slide.borderWidth || 0) * scale)}px solid ${slide.borderColor}`
      : undefined;
  return {
    ...bgStyle,
    outline: border ? undefined : undefined,
    boxShadow: border ? `inset 0 0 0 ${Math.max(1, (slide.borderWidth || 0) * scale)}px ${slide.borderColor}` : undefined,
  };
}

function buildElementFillStyle(el: SlideElement): React.CSSProperties {
  const fill = el.fill;
  if (!fill) return {};
  if (el.fillEnd && el.fillEnd.trim()) {
    return {
      backgroundColor: fill,
      backgroundImage: `linear-gradient(${el.fillAngle ?? 135}deg, ${fill} 0%, ${el.fillEnd} 100%)`,
    };
  }
  return { backgroundColor: fill };
}

function buildElementTextDecoration(el: SlideElement): string | undefined {
  const parts: string[] = [];
  if (el.underline) parts.push("underline");
  if (el.strikethrough) parts.push("line-through");
  return parts.length > 0 ? parts.join(" ") : undefined;
}

function isElementPositionLocked(el: SlideElement, slide?: MoonSlideItem): boolean {
  if (el.locked === true || el.isTemplateElement === true) return true;
  if (el.locked === false) return false;
  if (slide && isLegacyTemplateSlideElement(el, slide.layout)) return true;
  return false;
}

export const MoonSlideEditor: React.FC<MoonSlideEditorProps> = ({
  fileName,
  data,
  onRename,
  onChange,
  onOpenInMoonPdf,
  onOpenManual,
}) => {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const [ribbonTab, setRibbonTab] = useState<SlideRibbonTab>("home");
  const [inspectorOpen, setInspectorOpen] = useState(() => !isMobile);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("slide");
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [presentNotes, setPresentNotes] = useState(false);
  const [laserOn, setLaserOn] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [importingSlide, setImportingSlide] = useState(false);
  const [isDragOverSlide, setIsDragOverSlide] = useState(false);
  const [dragState, setDragState] = useState<{
    id: string;
    mode: "move" | "resize";
    startMouseX: number;
    startMouseY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const slideImportInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const flashTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const importingSlideRef = useRef(false);

  const safeIdx = Math.max(0, Math.min(activeIndex, data.slides.length - 1));
  const currentSlide = data.slides[safeIdx] || data.slides[0];
  const selectedEl = currentSlide?.elements.find((e) => e.id === selectedElId) || null;
  const selectedElLocked = selectedEl ? isElementPositionLocked(selectedEl, currentSlide) : false;

  useEffect(() => {
    if (isMobile) {
      setInspectorOpen(false);
    }
  }, [isMobile]);

  const effectiveDeckStyle = useMemo(
    () => resolveDeckStyle(data, currentSlide),
    [data, currentSlide]
  );

  const latestRef = useRef({
    data,
    safeIdx,
    effectiveDeckStyle,
    onChange,
    onRename,
  });
  latestRef.current = { data, safeIdx, effectiveDeckStyle, onChange, onRename };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // Switch inspector tab naturally when selecting / deselecting elements
  useEffect(() => {
    if (selectedElId) {
      setInspectorTab("element");
    } else {
      setInspectorTab("slide");
    }
  }, [selectedElId]);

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

  const updateDeck = (
    slides: MoonSlideItem[],
    patch?: Partial<Pick<MoonSlideDeckData, "theme" | "templateId" | "deckStyle">>
  ) => {
    const nextTheme = patch?.theme ?? data.theme;
    const nextDeck: MoonSlideDeckData = {
      ...data,
      ...patch,
      theme: nextTheme,
      slides,
    };
    const label = nextDeck.deckStyle?.themeName || nextTheme || "Styled";
    onChange(nextDeck, `${slides.length} slide${slides.length === 1 ? "" : "s"} · ${label}`);
  };

  const updateCurrentSlide = (updater: (slide: MoonSlideItem) => MoonSlideItem) => {
    const next = data.slides.map((s, idx) => (idx === safeIdx ? updater(s) : s));
    updateDeck(next);
  };

  const updateElement = (id: string, patch: Partial<SlideElement>) => {
    updateCurrentSlide((s) => ({
      ...s,
      elements: s.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const reorderElement = (id: string, action: "front" | "forward" | "backward" | "back") => {
    updateCurrentSlide((s) => {
      const idx = s.elements.findIndex((e) => e.id === id);
      if (idx === -1) return s;
      const arr = [...s.elements];
      const [item] = arr.splice(idx, 1);
      if (action === "front") arr.push(item);
      else if (action === "back") arr.unshift(item);
      else if (action === "forward") arr.splice(Math.min(arr.length, idx + 1), 0, item);
      else arr.splice(Math.max(0, idx - 1), 0, item);
      return { ...s, elements: arr };
    });
  };

  const duplicateElement = (el: SlideElement) => {
    const copy: SlideElement = {
      ...structuredClone(el),
      id: uid("el"),
      x: Math.min(92, +(el.x + 3).toFixed(1)),
      y: Math.min(90, +(el.y + 3).toFixed(1)),
      locked: false,
      isTemplateElement: false,
    };
    updateCurrentSlide((s) => ({ ...s, elements: [...s.elements, copy] }));
    setSelectedElId(copy.id);
    flash("Duplicated element");
  };

  const deleteElement = (id: string) => {
    updateCurrentSlide((s) => ({
      ...s,
      elements: s.elements.filter((el) => el.id !== id),
    }));
    if (selectedElId === id) setSelectedElId(null);
  };

  // Keyboard shortcuts: presentation navigation & element delete/duplicate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (presenting) {
        if (e.key === "Escape") setPresenting(false);
        else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
          e.preventDefault();
          setActiveIndex((i) => Math.max(0, Math.min(data.slides.length - 1, i + 1)));
        } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
          e.preventDefault();
          setActiveIndex((i) => Math.max(0, i - 1));
        }
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isEditingInput || !selectedEl) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteElement(selectedEl.id);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateElement(selectedEl);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presenting, data, safeIdx, selectedEl, selectedElId]);

  // Release drag state cleanly if mouseup/touchend happens outside the stage or the window loses focus
  useEffect(() => {
    if (!dragState) return;
    const clearDrag = () => setDragState(null);
    window.addEventListener("mouseup", clearDrag);
    window.addEventListener("touchend", clearDrag);
    window.addEventListener("touchcancel", clearDrag);
    window.addEventListener("blur", clearDrag);
    return () => {
      window.removeEventListener("mouseup", clearDrag);
      window.removeEventListener("touchend", clearDrag);
      window.removeEventListener("touchcancel", clearDrag);
      window.removeEventListener("blur", clearDrag);
    };
  }, [dragState]);

  const applyDragClientPoint = (clientX: number, clientY: number) => {
    if (!dragState || !stageRef.current || !currentSlide) return;
    const targetEl = currentSlide.elements.find((el) => el.id === dragState.id);
    if (!targetEl || isElementPositionLocked(targetEl, currentSlide)) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((clientX - dragState.startMouseX) / rect.width) * 100;
    const dyPct = ((clientY - dragState.startMouseY) / rect.height) * 100;

    if (dragState.mode === "move") {
      updateElement(dragState.id, {
        x: Math.max(0, Math.min(96, +(dragState.origX + dxPct).toFixed(1))),
        y: Math.max(0, Math.min(96, +(dragState.origY + dyPct).toFixed(1))),
      });
    } else {
      updateElement(dragState.id, {
        w: Math.max(4, Math.min(100, +(dragState.origW + dxPct).toFixed(1))),
        h: Math.max(1, Math.min(100, +(dragState.origH + dyPct).toFixed(1))),
      });
    }
  };

  // Drag / Resize handlers on stage
  const handleStageMouseMove = (e: React.MouseEvent) => {
    applyDragClientPoint(e.clientX, e.clientY);
  };

  const handleStageTouchMove = (e: React.TouchEvent) => {
    if (!dragState || e.touches.length !== 1) return;
    const t0 = e.touches[0];
    applyDragClientPoint(t0.clientX, t0.clientY);
  };

  const handleAddSlide = (layout: SlideLayout) => {
    const newSlide = createSlideFromLayout(layout, effectiveDeckStyle);
    const next = [...data.slides];
    next.splice(safeIdx + 1, 0, newSlide);
    updateDeck(next);
    setActiveIndex(safeIdx + 1);
    setSelectedElId(null);
  };

  const handleDuplicateSlide = () => {
    if (!currentSlide) return;
    const clone: MoonSlideItem = {
      ...structuredClone(currentSlide),
      id: uid("slide"),
      elements: currentSlide.elements.map((el) => ({ ...el, id: uid("el") })),
    };
    const next = [...data.slides];
    next.splice(safeIdx + 1, 0, clone);
    updateDeck(next);
    setActiveIndex(safeIdx + 1);
  };

  const handleDeleteSlide = () => {
    if (data.slides.length <= 1) return;
    const next = data.slides.filter((_, idx) => idx !== safeIdx);
    updateDeck(next);
    setActiveIndex(Math.max(0, safeIdx - 1));
    setSelectedElId(null);
  };

  const handleMoveSlide = (dir: -1 | 1) => {
    const target = safeIdx + dir;
    if (target < 0 || target >= data.slides.length) return;
    const next = [...data.slides];
    const [moved] = next.splice(safeIdx, 1);
    next.splice(target, 0, moved);
    updateDeck(next);
    setActiveIndex(target);
  };

  const insertElement = (el: SlideElement) => {
    const unlockedEl: SlideElement = {
      ...el,
      locked: false,
      isTemplateElement: false,
    };
    updateCurrentSlide((s) => ({ ...s, elements: [...s.elements, unlockedEl] }));
    setSelectedElId(unlockedEl.id);
    setInspectorTab("element");
  };

  const insertImageFileOnSlide = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (!mountedRef.current) return;
      if (typeof reader.result === "string" && reader.result.startsWith("data:image/")) {
        const cur = latestRef.current;
        const newEl: SlideElement = {
          id: uid("el"),
          type: "image",
          x: 24,
          y: 22,
          w: 44,
          h: 48,
          imageUrl: reader.result,
          objectFit: "cover",
          borderRadius: cur.effectiveDeckStyle.borderRadius,
          opacity: 1,
          locked: false,
          isTemplateElement: false,
        };
        const nextSlides = cur.data.slides.map((s, idx) =>
          idx === cur.safeIdx ? { ...s, elements: [...s.elements, newEl] } : s
        );
        const label = cur.data.deckStyle?.themeName || cur.data.theme || "Styled";
        cur.onChange(
          { ...cur.data, slides: nextSlides },
          `${nextSlides.length} slide${nextSlides.length === 1 ? "" : "s"} · ${label}`
        );
        setSelectedElId(newEl.id);
        setInspectorTab("element");
        flash(`Inserted image ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSlideImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    insertImageFileOnSlide(file);
    e.target.value = "";
  };

  const importSinglePresentationFile = async (file: File) => {
    if (importingSlideRef.current) return;
    importingSlideRef.current = true;
    setImportingSlide(true);
    try {
      const res = await importPresentationFileToMoonSlide(file);
      if (!mountedRef.current) return;
      const cur = latestRef.current;
      cur.onChange(
        res.data,
        `${res.slideCount} slide${res.slideCount === 1 ? "" : "s"} · ${res.formatLabel}`
      );
      cur.onRename(res.title);
      setActiveIndex(0);
      setSelectedElId(null);
      const warnSuffix = res.warnings.length > 0 ? ` (${res.warnings[0]})` : "";
      flash(
        `Imported ${res.formatLabel}: ${res.title} · ${res.slideCount} slide${
          res.slideCount === 1 ? "" : "s"
        }${warnSuffix}`
      );
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        err instanceof Error ? err.message : "Could not import this presentation file.";
      flash(msg);
    } finally {
      importingSlideRef.current = false;
      if (mountedRef.current) {
        setImportingSlide(false);
      }
    }
  };

  const handleImportSlideInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await importSinglePresentationFile(file);
  };

  const handleApplyStyleTemplate = (templateId: string, resetContent: boolean) => {
    const tpl = STYLE_TEMPLATES.find((item) => item.id === templateId);
    if (!tpl) return;
    if (resetContent) {
      onChange(createSlideDeckFromStyleTemplate(tpl), `1 slide · ${tpl.name}`);
      onRename(tpl.name);
      setActiveIndex(0);
      setSelectedElId(null);
      flash(`Created new "${tpl.name}" deck`);
    } else {
      const styled = applyStyleTemplateToDeck(data, tpl);
      onChange(
        styled,
        `${styled.slides.length} slide${styled.slides.length === 1 ? "" : "s"} · ${tpl.name}`
      );
      flash(`Applied "${tpl.name}" style to all slides`);
    }
  };

  const handleApplyCurrentSlideStyleToAll = () => {
    if (!currentSlide) return;
    const chromeStyle = getSlideChromeStyle(currentSlide);
    const nextDeckStyle: SlideDeckStyle = {
      ...effectiveDeckStyle,
      isDark: isDarkHex(currentSlide.background),
      background: currentSlide.background,
      backgroundEnd: currentSlide.backgroundEnd,
      backgroundAngle: currentSlide.backgroundAngle ?? 135,
      pattern: currentSlide.pattern ?? "none",
      chromeStyle,
      accentColor: currentSlide.accentColor || effectiveDeckStyle.accentColor,
      secondaryAccent: currentSlide.secondaryAccent || effectiveDeckStyle.secondaryAccent,
      chromeThickness: currentSlide.chromeThickness ?? effectiveDeckStyle.chromeThickness,
      borderColor: currentSlide.borderColor,
      borderWidth: currentSlide.borderWidth ?? 0,
      surfaceBg: currentSlide.surfaceBg || effectiveDeckStyle.surfaceBg,
      surfaceBorder: currentSlide.surfaceBorder || effectiveDeckStyle.surfaceBorder,
      headingColor: currentSlide.headingColor || effectiveDeckStyle.headingColor,
      textColor: currentSlide.textColor || effectiveDeckStyle.textColor,
      mutedColor: currentSlide.mutedColor || effectiveDeckStyle.mutedColor,
      headingFont: currentSlide.headingFont || effectiveDeckStyle.headingFont,
      bodyFont: currentSlide.bodyFont || effectiveDeckStyle.bodyFont,
      borderRadius: currentSlide.borderRadius ?? effectiveDeckStyle.borderRadius,
    };

    const nextSlides = data.slides.map((s) => ({
      ...s,
      background: nextDeckStyle.background,
      backgroundEnd: nextDeckStyle.backgroundEnd,
      backgroundAngle: nextDeckStyle.backgroundAngle,
      pattern: nextDeckStyle.pattern,
      accentBar: nextDeckStyle.chromeStyle === "top-bar",
      chromeStyle: nextDeckStyle.chromeStyle,
      accentColor: nextDeckStyle.accentColor,
      secondaryAccent: nextDeckStyle.secondaryAccent,
      chromeThickness: nextDeckStyle.chromeThickness,
      borderColor: nextDeckStyle.borderColor,
      borderWidth: nextDeckStyle.borderWidth,
      surfaceBg: nextDeckStyle.surfaceBg,
      surfaceBorder: nextDeckStyle.surfaceBorder,
      headingColor: nextDeckStyle.headingColor,
      textColor: nextDeckStyle.textColor,
      mutedColor: nextDeckStyle.mutedColor,
      headingFont: nextDeckStyle.headingFont,
      bodyFont: nextDeckStyle.bodyFont,
      borderRadius: nextDeckStyle.borderRadius,
    }));

    updateDeck(nextSlides, { deckStyle: nextDeckStyle });
    flash("Applied slide style to all slides & future slides");
  };

  const handleExportPdf = async (openInStudio: boolean) => {
    let bytes: Awaited<ReturnType<typeof exportMoonSlideToPdf>>;
    try {
      bytes = await exportMoonSlideToPdf(fileName, data);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Could not export this presentation to PDF.");
      return;
    }
    const pdfName = `${fileName.replace(/\.pdf$/i, "")}.pdf`;
    if (openInStudio) {
      onOpenInMoonPdf(bytes, pdfName);
    } else {
      triggerFileDownload(bytes as BlobPart, pdfName, "application/pdf");
      flash(`Downloaded ${pdfName}`);
    }
  };

  const renderShapeVisual = (
    el: SlideElement,
    scaleFactor: number,
    slide: MoonSlideItem | undefined = currentSlide
  ) => {
    const kind = el.shapeKind || "rounded";
    const fill = el.fill || "";
    const stroke = el.stroke;
    const strokeWidth = el.strokeWidth ?? (stroke ? 1.5 : 0);
    const strokeStyle = el.strokeStyle || "solid";
    const shadow = getShadowCss(el.shadow, scaleFactor);
    const hasGradient = Boolean(fill && el.fillEnd && el.fillEnd.trim());
    const gradId = `sg_${el.id}_${Math.round(scaleFactor * 100)}`;

    if (kind === "line") {
      if (strokeStyle === "dashed" || strokeStyle === "dotted") {
        return (
          <div className="flex h-full w-full items-center">
            <div
              className="w-full"
              style={{
                borderTop: `${Math.max(2, (el.strokeWidth || 3) * scaleFactor)}px ${strokeStyle} ${
                  fill || stroke || "#B81D24"
                }`,
                boxShadow: shadow,
              }}
            />
          </div>
        );
      }
      return (
        <div
          className="h-full w-full"
          style={{
            ...buildElementFillStyle({ ...el, fill: fill || "#B81D24" }),
            borderRadius: `${(el.borderRadius ?? 99) * scaleFactor}px`,
            boxShadow: shadow,
          }}
        />
      );
    }

    if (kind === "triangle" || kind === "diamond") {
      const points = kind === "triangle" ? "50,3 97,97 3,97" : "50,3 97,50 50,97 3,50";
      const dash =
        strokeStyle === "dashed" ? "6 4" : strokeStyle === "dotted" ? "2 3" : undefined;
      return (
        <div
          className="relative flex h-full w-full items-center justify-center"
          style={{ filter: shadow ? `drop-shadow(0 ${Math.max(1, 4 * scaleFactor)}px ${Math.max(2, 8 * scaleFactor)}px rgba(15,23,42,0.2))` : undefined }}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
            {hasGradient && (
              <defs>
                <linearGradient id={gradId} gradientTransform={`rotate(${el.fillAngle ?? 135} 0.5 0.5)`}>
                  <stop offset="0%" stopColor={fill} />
                  <stop offset="100%" stopColor={el.fillEnd} />
                </linearGradient>
              </defs>
            )}
            <polygon
              points={points}
              fill={fill ? (hasGradient ? `url(#${gradId})` : fill) : "none"}
              stroke={stroke || "none"}
              strokeWidth={stroke ? Math.max(1, strokeWidth) : 0}
              strokeDasharray={dash}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {el.content && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center leading-tight"
              style={{
                fontFamily: el.fontFamily ? formatFontStack(el.fontFamily) : undefined,
                fontSize: `${(el.fontSize || 16) * scaleFactor}px`,
                fontWeight: getFontWeightNumber(el.fontWeight || "semibold"),
                fontStyle: el.italic ? "italic" : "normal",
                color: el.color || (isDarkHex(fill || slide?.background) ? "#FFFFFF" : "#1C1917"),
              }}
            >
              {el.content}
            </div>
          )}
        </div>
      );
    }

    const radius =
      kind === "circle" || kind === "pill"
        ? "9999px"
        : kind === "rect"
        ? `${(el.borderRadius ?? 2) * scaleFactor}px`
        : `${(el.borderRadius ?? (kind === "callout" ? 14 : 12)) * scaleFactor}px`;

    const border = buildBorderCss(stroke, strokeWidth, strokeStyle, scaleFactor);
    const vJustify =
      el.verticalAlign === "bottom"
        ? "flex-end"
        : el.verticalAlign === "top"
        ? "flex-start"
        : "center";

    return (
      <div
        className="relative flex h-full w-full flex-col overflow-hidden"
        style={{
          ...buildElementFillStyle(el),
          border,
          borderRadius: radius,
          boxShadow: shadow,
          justifyContent: vJustify,
          padding: `${(el.padding ?? 8) * scaleFactor}px`,
        }}
      >
        {kind === "callout" && (
          <div
            className="pointer-events-none absolute left-0 top-0 bottom-0"
            style={{
              width: `${Math.max(2, 5 * scaleFactor)}px`,
              backgroundColor: stroke || slide?.accentColor || "#B81D24",
            }}
          />
        )}
        {el.content && (
          <div
            className="w-full whitespace-pre-wrap break-words"
            style={{
              fontFamily: el.fontFamily ? formatFontStack(el.fontFamily) : undefined,
              fontSize: `${(el.fontSize || 16) * scaleFactor}px`,
              fontWeight: getFontWeightNumber(el.fontWeight || "medium"),
              fontStyle: el.italic ? "italic" : "normal",
              textDecoration: buildElementTextDecoration(el),
              textTransform: el.textTransform || "none",
              textAlign: el.align || "center",
              lineHeight: el.lineHeight ?? 1.35,
              letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
              color: el.color || (isDarkHex(fill || slide?.background) ? "#FFFFFF" : "#1C1917"),
            }}
          >
            {el.content}
          </div>
        )}
      </div>
    );
  };

  const renderElementStatic = (
    el: SlideElement,
    scaleFactor = 1,
    showGuides = false,
    slide: MoonSlideItem | undefined = currentSlide
  ) => {
    if (el.type === "shape") {
      return renderShapeVisual(el, scaleFactor, slide);
    }

    if (el.type === "image" && el.imageUrl) {
      const border = buildBorderCss(
        el.stroke,
        el.strokeWidth ?? (el.stroke ? 2 : 0),
        el.strokeStyle,
        scaleFactor
      );
      return (
        <img
          src={el.imageUrl}
          alt=""
          className="pointer-events-none h-full w-full"
          style={{
            objectFit: el.objectFit || "cover",
            border,
            borderRadius: `${(el.borderRadius ?? 6) * scaleFactor}px`,
            boxShadow: getShadowCss(el.shadow, scaleFactor),
          }}
        />
      );
    }

    const isEmpty = !(el.content || "").trim();
    const hasBoxStyle = Boolean(el.fill || el.stroke || (el.shadow && el.shadow !== "none"));
    const boxStyle: React.CSSProperties = {
      ...buildElementFillStyle(el),
      border: buildBorderCss(
        el.stroke,
        el.strokeWidth ?? (el.stroke ? 1.5 : 0),
        el.strokeStyle,
        scaleFactor
      ),
      borderRadius: `${(el.borderRadius ?? 4) * scaleFactor}px`,
      padding: `${(el.padding ?? (hasBoxStyle ? 10 : 4)) * scaleFactor}px`,
      boxShadow: getShadowCss(el.shadow, scaleFactor),
      justifyContent:
        el.verticalAlign === "middle"
          ? "center"
          : el.verticalAlign === "bottom"
          ? "flex-end"
          : "flex-start",
    };

    if (isEmpty && !hasBoxStyle) {
      if (showGuides) {
        return (
          <div
            className="h-full w-full rounded-[2px] border border-dashed"
            style={{
              borderColor: isDarkHex(slide?.background)
                ? "rgba(255,255,255,0.14)"
                : "rgba(15,23,42,0.12)",
            }}
          />
        );
      }
      return null;
    }

    return (
      <div className="flex h-full w-full flex-col overflow-hidden" style={boxStyle}>
        <div
          className="w-full whitespace-pre-wrap break-words"
          style={{
            fontFamily: el.fontFamily ? formatFontStack(el.fontFamily) : undefined,
            fontSize: `${(el.fontSize || 20) * scaleFactor}px`,
            fontWeight: getFontWeightNumber(el.fontWeight),
            fontStyle: el.italic ? "italic" : "normal",
            textDecoration: buildElementTextDecoration(el),
            textTransform: el.textTransform || "none",
            textAlign: el.align || "left",
            lineHeight: el.lineHeight ?? 1.3,
            letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
            color: el.color || "#1C1917",
          }}
        >
          {el.content}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col bg-[#F5F0F0]">
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadSlideImage}
        className="hidden"
      />
      <input
        ref={slideImportInputRef}
        type="file"
        accept={MOON_SLIDE_IMPORT_ACCEPT}
        onChange={(e) => void handleImportSlideInput(e)}
        className="hidden"
      />

      {/* Fullscreen Live Presentation Mode */}
      {presenting && currentSlide && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#141212] p-6 ${
            laserOn ? "cursor-crosshair" : "cursor-default"
          }`}
        >
          <div className="relative aspect-video w-full max-w-6xl overflow-hidden rounded-xl shadow-2xl">
            <div
              className="relative h-full w-full transition-all duration-300"
              style={getSlideContainerStyle(currentSlide, 1.12)}
            >
              {renderSlideSurfaceChrome(currentSlide, 1.12)}
              {currentSlide.elements.map((el) => (
                <div
                  key={el.id}
                  className="absolute"
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    width: `${el.w}%`,
                    height: `${el.h}%`,
                    opacity: el.opacity ?? 1,
                    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  }}
                >
                  {renderElementStatic(el, 1.12)}
                </div>
              ))}
            </div>
          </div>

          {presentNotes && currentSlide.notes && (
            <div className="mt-4 max-w-3xl rounded-xl border border-white/15 bg-white/10 px-5 py-3 text-xs text-white/90">
              <strong className="text-[#FCA5A5]">Speaker Notes:</strong> {currentSlide.notes}
            </div>
          )}

          <div className="mt-5 flex items-center gap-3 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs text-white">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="rounded-full p-1 hover:bg-white/15 disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono-code font-semibold">
              {safeIdx + 1} / {data.slides.length}
            </span>
            <button
              type="button"
              disabled={safeIdx >= data.slides.length - 1}
              onClick={() =>
                setActiveIndex((i) => Math.max(0, Math.min(data.slides.length - 1, i + 1)))
              }
              className="rounded-full p-1 hover:bg-white/15 disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="h-4 w-px bg-white/20" />
            <button
              type="button"
              onClick={() => setPresentNotes((n) => !n)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                presentNotes ? "bg-[#B81D24] text-white" : "hover:bg-white/15"
              }`}
            >
              Notes
            </button>
            <button
              type="button"
              onClick={() => setLaserOn((l) => !l)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                laserOn ? "bg-[#B81D24] text-white" : "hover:bg-white/15"
              }`}
            >
              Pointer
            </button>
            <button
              type="button"
              onClick={() => setPresenting(false)}
              className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#1C1917]"
            >
              <X className="h-3.5 w-3.5" /> Exit
            </button>
          </div>
        </div>
      )}

      {/* Top Ribbon */}
      <div className="border-b border-[#E6DEDE] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2ECEC] px-3 pt-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <input
              value={fileName}
              onChange={(e) => onRename(e.target.value)}
              className="w-32 rounded-lg border border-transparent bg-[#FAF8F8] px-2 py-1 text-xs font-bold text-[#1C1917] outline-none hover:border-[#E6DEDE] focus:border-[#B45309] focus:bg-white sm:w-52 sm:px-2.5"
            />
            <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto">
              {(
                [
                  { id: "file", label: t("ribbon.file") },
                  { id: "home", label: t("ribbon.home") },
                  { id: "insert", label: t("ribbon.insert") },
                  { id: "design", label: t("ribbon.design") },
                  { id: "transitions", label: t("ribbon.transitions") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setRibbonTab(tab.id);
                    if (tab.id === "design" && !isMobile) {
                      setInspectorOpen(true);
                      setInspectorTab("slide");
                    }
                  }}
                  className={`shrink-0 whitespace-nowrap border-b-2 px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                    ribbonTab === tab.id
                      ? "border-[#B45309] text-[#B45309]"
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
              title="Toggle Full Style Inspector"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition sm:gap-1.5 sm:px-2.5 ${
                inspectorOpen
                  ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                  : "border-[#E6DEDE] bg-white text-[#57534E] hover:border-[#B45309] hover:text-[#B45309]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Style</span>
            </button>
            {!isMobile && (
              <button
                type="button"
                disabled={importingSlide}
                onClick={() => slideImportInputRef.current?.click()}
                title="Import PPTX, ODP, PDF, Markdown, or TXT presentation"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4D5A6] bg-[#FEF7EC] px-2.5 py-1 text-xs font-semibold text-[#78350F] hover:border-[#B45309] hover:bg-[#FDEBC8] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 text-[#B45309]" />
                <span className="hidden sm:inline">{importingSlide ? t("suite.importing") : t("common.import")}</span>
              </button>
            )}
            {onOpenManual && !isMobile && (
              <button
                type="button"
                onClick={onOpenManual}
                title="Open MoonSlide User Guide"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#57534E] hover:border-[#B45309] hover:text-[#B45309]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t("suite.guide")}</span>
              </button>
            )}
            {!isMobile && (
              <button
                type="button"
                onClick={() => handleExportPdf(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#292524] hover:border-[#B81D24]"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" />
                <span className="hidden md:inline">{t("editor.openInPdf")}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExportPdf(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2 py-1 text-xs font-semibold text-[#292524] hover:border-[#B45309] sm:gap-1.5 sm:px-2.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setPresenting(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#B45309] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#92400E] sm:gap-1.5 sm:px-3.5"
            >
              <Play className="h-3.5 w-3.5 fill-white" /> {t("editor.present")}
            </button>
          </div>
        </div>

        {/* Ribbon Controls */}
        <div
          className={`flex items-center gap-2 px-3 py-2 text-xs sm:px-4 ${
            isMobile
              ? "no-scrollbar flex-nowrap overflow-x-auto [&>*]:shrink-0"
              : "flex-wrap"
          }`}
        >
          {ribbonTab === "file" && (
            <>
              <button
                type="button"
                disabled={importingSlide}
                onClick={() => slideImportInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B45309] px-2.5 py-1 font-semibold text-white hover:bg-[#92400E] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {importingSlide ? "Importing..." : "Import Presentation"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(createBlankSlideDeckData());
                  onRename("Untitled Presentation");
                  setActiveIndex(0);
                  setSelectedElId(null);
                  flash("Started a blank presentation");
                }}
                className="rounded-lg border border-[#F4D5A6] bg-[#FEF7EC] px-2.5 py-1 font-semibold text-[#78350F] hover:border-[#B45309]"
              >
                Blank Deck
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <select
                defaultValue=""
                aria-label="New deck from style template"
                onChange={(e) => {
                  const val = e.target.value;
                  e.target.value = "";
                  if (val) handleApplyStyleTemplate(val, true);
                }}
                className="max-w-[240px] rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 text-[11px] font-semibold text-[#292524] outline-none hover:border-[#B45309] focus:border-[#B45309]"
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
                onClick={() => handleExportPdf(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Download className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                type="button"
                onClick={() => handleExportPdf(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" /> Open in MoonPDF
              </button>
            </>
          )}

          {ribbonTab === "home" && (
            <>
              <button
                type="button"
                onClick={() => handleAddSlide("title-content")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F4D5A6] bg-[#FEF7EC] px-2.5 py-1 font-semibold text-[#78350F] hover:bg-[#FDEBC8]"
              >
                <Plus className="h-3.5 w-3.5" /> {t("editor.newSlide")}
              </button>
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    handleAddSlide(e.target.value as SlideLayout);
                    e.target.value = "";
                  }
                }}
                defaultValue=""
                className="rounded-md border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-xs font-medium text-[#292524]"
              >
                <option value="" disabled>
                  + Add Layout...
                </option>
                <option value="title">Title Cover</option>
                <option value="title-content">Title &amp; Content</option>
                <option value="two-column">Two Column Cards</option>
                <option value="section">Section Break</option>
                <option value="blank">Blank Canvas</option>
              </select>
              <button
                type="button"
                onClick={handleDuplicateSlide}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <CopyPlus className="h-3.5 w-3.5" /> {t("common.duplicate")}
              </button>

              {selectedEl && (
                <>
                  <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
                  {selectedEl.type === "text" && (
                    <>
                      <FontFamilySelect
                        value={selectedEl.fontFamily || effectiveDeckStyle.bodyFont}
                        onChange={(fontFamily) => updateElement(selectedEl.id, { fontFamily })}
                        className="max-w-[140px]"
                      />
                      <FontSizeControl
                        value={selectedEl.fontSize || 20}
                        onChange={(fontSize) => updateElement(selectedEl.id, { fontSize })}
                        min={6}
                        max={100}
                        compact
                      />
                      <button
                        type="button"
                        title="Bold"
                        onClick={() =>
                          updateElement(selectedEl.id, {
                            fontWeight:
                              selectedEl.fontWeight === "bold" ||
                              selectedEl.fontWeight === "extrabold"
                                ? "normal"
                                : "bold",
                          })
                        }
                        className={`rounded p-1.5 ${
                          selectedEl.fontWeight === "bold" || selectedEl.fontWeight === "extrabold"
                            ? "bg-[#B45309] text-white"
                            : "bg-[#FAF8F8] text-[#1C1917] hover:bg-[#F2ECEC]"
                        }`}
                      >
                        <Bold className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Italic"
                        onClick={() =>
                          updateElement(selectedEl.id, { italic: !selectedEl.italic })
                        }
                        className={`rounded p-1.5 ${
                          selectedEl.italic
                            ? "bg-[#B45309] text-white"
                            : "bg-[#FAF8F8] text-[#1C1917] hover:bg-[#F2ECEC]"
                        }`}
                      >
                        <Italic className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Underline"
                        onClick={() =>
                          updateElement(selectedEl.id, { underline: !selectedEl.underline })
                        }
                        className={`rounded p-1.5 ${
                          selectedEl.underline
                            ? "bg-[#B45309] text-white"
                            : "bg-[#FAF8F8] text-[#1C1917] hover:bg-[#F2ECEC]"
                        }`}
                      >
                        <Underline className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Strikethrough"
                        onClick={() =>
                          updateElement(selectedEl.id, {
                            strikethrough: !selectedEl.strikethrough,
                          })
                        }
                        className={`rounded p-1.5 ${
                          selectedEl.strikethrough
                            ? "bg-[#B45309] text-white"
                            : "bg-[#FAF8F8] text-[#1C1917] hover:bg-[#F2ECEC]"
                        }`}
                      >
                        <Strikethrough className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Align Left"
                        onClick={() => updateElement(selectedEl.id, { align: "left" })}
                        className={`rounded p-1 ${
                          (selectedEl.align || "left") === "left"
                            ? "bg-[#FEF7EC] text-[#B45309]"
                            : "hover:bg-[#F5F0F0]"
                        }`}
                      >
                        <AlignLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Align Center"
                        onClick={() => updateElement(selectedEl.id, { align: "center" })}
                        className={`rounded p-1 ${
                          selectedEl.align === "center"
                            ? "bg-[#FEF7EC] text-[#B45309]"
                            : "hover:bg-[#F5F0F0]"
                        }`}
                      >
                        <AlignCenter className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Align Right"
                        onClick={() => updateElement(selectedEl.id, { align: "right" })}
                        className={`rounded p-1 ${
                          selectedEl.align === "right"
                            ? "bg-[#FEF7EC] text-[#B45309]"
                            : "hover:bg-[#F5F0F0]"
                        }`}
                      >
                        <AlignRight className="h-3.5 w-3.5" />
                      </button>
                      <ColorSwatchPicker
                        label="Text"
                        options={SLIDE_TEXT_SWATCHES}
                        value={selectedEl.color || effectiveDeckStyle.textColor}
                        onChange={(c) => updateElement(selectedEl.id, { color: c })}
                        size="sm"
                        showActiveLabel={false}
                      />
                      <ColorSwatchPicker
                        label="Box"
                        options={SLIDE_FILL_SWATCHES}
                        value={selectedEl.fill || ""}
                        onChange={(c) => updateElement(selectedEl.id, { fill: c || undefined })}
                        size="sm"
                        showActiveLabel={false}
                      />
                    </>
                  )}

                  {selectedEl.type === "shape" && (
                    <>
                      <ColorSwatchPicker
                        label="Fill"
                        options={SLIDE_FILL_SWATCHES}
                        value={selectedEl.fill || ""}
                        onChange={(c) => updateElement(selectedEl.id, { fill: c || undefined })}
                        size="sm"
                        showActiveLabel={false}
                      />
                      <ColorSwatchPicker
                        label="Border"
                        options={SLIDE_STROKE_SWATCHES}
                        value={selectedEl.stroke || ""}
                        onChange={(c) =>
                          updateElement(selectedEl.id, {
                            stroke: c || undefined,
                            strokeWidth: c ? selectedEl.strokeWidth || 2 : 0,
                          })
                        }
                        size="sm"
                        showActiveLabel={false}
                      />
                    </>
                  )}

                  {selectedEl.type === "image" && (
                    <ColorSwatchPicker
                      label="Frame"
                      options={SLIDE_STROKE_SWATCHES}
                      value={selectedEl.stroke || ""}
                      onChange={(c) =>
                        updateElement(selectedEl.id, {
                          stroke: c || undefined,
                          strokeWidth: c ? selectedEl.strokeWidth || 2 : 0,
                        })
                      }
                      size="sm"
                      showActiveLabel={false}
                    />
                  )}

                  <button
                    type="button"
                    title="Duplicate element (Ctrl+D)"
                    onClick={() => duplicateElement(selectedEl)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2 py-1 font-semibold text-[#292524] hover:border-[#B45309]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete element"
                    onClick={() => deleteElement(selectedEl.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F3C6C8] bg-[#FDF2F2] px-2 py-1 font-semibold text-[#B81D24]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </>
          )}

          {ribbonTab === "insert" && (
            <>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "text",
                    x: 15,
                    y: 30,
                    w: 52,
                    h: 18,
                    content: "",
                    placeholder: "",
                    fontFamily: effectiveDeckStyle.bodyFont,
                    fontSize: 22,
                    fontWeight: "semibold",
                    align: "left",
                    color: effectiveDeckStyle.textColor,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Type className="h-3.5 w-3.5 text-[#B45309]" /> Text Box
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "rect",
                    x: 18,
                    y: 25,
                    w: 28,
                    h: 26,
                    fill: effectiveDeckStyle.surfaceBg,
                    stroke: effectiveDeckStyle.surfaceBorder,
                    strokeWidth: 1.5,
                    borderRadius: 0,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Square className="h-3.5 w-3.5 text-[#B45309]" /> Rectangle
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "rounded",
                    x: 20,
                    y: 25,
                    w: 34,
                    h: 32,
                    fill: effectiveDeckStyle.surfaceBg,
                    stroke: effectiveDeckStyle.surfaceBorder,
                    strokeWidth: 1.5,
                    borderRadius: effectiveDeckStyle.borderRadius,
                    shadow: "sm",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Square className="h-3.5 w-3.5 rounded text-[#B45309]" /> Card
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "callout",
                    x: 18,
                    y: 30,
                    w: 44,
                    h: 22,
                    fill: effectiveDeckStyle.surfaceBg,
                    stroke: effectiveDeckStyle.accentColor,
                    strokeWidth: 1,
                    borderRadius: effectiveDeckStyle.borderRadius,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#B45309]" /> Callout
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "circle",
                    x: 36,
                    y: 28,
                    w: 18,
                    h: 32,
                    fill: effectiveDeckStyle.accentColor,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Circle className="h-3.5 w-3.5 text-[#B45309]" /> Circle
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "triangle",
                    x: 36,
                    y: 26,
                    w: 20,
                    h: 34,
                    fill: effectiveDeckStyle.accentColor,
                    stroke: effectiveDeckStyle.secondaryAccent,
                    strokeWidth: 2,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Triangle className="h-3.5 w-3.5 text-[#B45309]" /> Triangle
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "diamond",
                    x: 36,
                    y: 26,
                    w: 20,
                    h: 34,
                    fill: effectiveDeckStyle.secondaryAccent,
                    stroke: effectiveDeckStyle.accentColor,
                    strokeWidth: 2,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Diamond className="h-3.5 w-3.5 text-[#B45309]" /> Diamond
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "line",
                    x: 10,
                    y: 50,
                    w: 32,
                    h: 1,
                    fill: effectiveDeckStyle.accentColor,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <Minus className="h-3.5 w-3.5 text-[#B45309]" /> Line
              </button>
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B45309]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[#B45309]" /> Image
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
                          ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                          : "border-[#E6DEDE] bg-white text-[#292524] hover:border-[#B45309]"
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
              <button
                type="button"
                onClick={handleApplyCurrentSlideStyleToAll}
                className="inline-flex items-center gap-1 rounded-lg bg-[#B45309] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#92400E]"
              >
                <Paintbrush className="h-3 w-3" /> Apply Slide Style to All
              </button>
            </>
          )}

          {ribbonTab === "transitions" && (
            <>
              <span className="font-semibold text-[#78716C]">Slide Transition:</span>
              {(["none", "fade", "slide"] as const).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  onClick={() => updateCurrentSlide((s) => ({ ...s, transition: tr }))}
                  className={`rounded-lg border px-3 py-1 font-semibold capitalize ${
                    currentSlide?.transition === tr
                      ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                      : "border-[#E6DEDE] bg-white text-[#292524]"
                  }`}
                >
                  {tr}
                </button>
              ))}
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={() => {
                  const tr = currentSlide?.transition || "fade";
                  updateDeck(data.slides.map((s) => ({ ...s, transition: tr })));
                  flash(`Applied "${tr}" transition to all slides`);
                }}
                className="rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold text-[#292524] hover:border-[#B45309]"
              >
                Apply to All Slides
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Studio: Left Filmstrip + Center Stage + Right Style Inspector */}
      <div
        className="relative flex min-h-0 flex-1 overflow-hidden"
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes("Files")) {
            e.preventDefault();
            setIsDragOverSlide(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsDragOverSlide(false);
        }}
        onDrop={(e) => {
          const dropped = e.dataTransfer.files?.[0];
          if (!dropped) return;
          e.preventDefault();
          setIsDragOverSlide(false);
          if (dropped.type.startsWith("image/")) {
            insertImageFileOnSlide(dropped);
          } else {
            void importSinglePresentationFile(dropped);
          }
        }}
      >
        {isDragOverSlide && (
          <div className="pointer-events-none absolute inset-4 z-40 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#B45309] bg-[#FFFBEB]/92 text-center backdrop-blur-xs">
            <Upload className="h-8 w-8 text-[#B45309]" />
            <div className="mt-2 text-sm font-bold text-[#78350F]">
              Drop presentation to import into MoonSlide
            </div>
            <div className="mt-0.5 text-xs text-[#92400E]">
              Supports .pptx, .odp, .pdf, .md, .txt (or images to insert on this slide)
            </div>
          </div>
        )}

        {/* Slide Filmstrip (Desktop Left Rail) */}
        {!isMobile && (
        <aside className="flex w-48 shrink-0 flex-col border-r border-[#E6DEDE] bg-white">
          <div className="flex items-center justify-between border-b border-[#F0EAEA] px-3 py-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
              {t("suite.slides")} ({data.slides.length})
            </span>
            <button
              type="button"
              onClick={() => handleAddSlide("title-content")}
              className="rounded-md bg-[#FEF7EC] p-1 text-[#B45309] hover:bg-[#FDEBC8]"
              title="Add slide"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {data.slides.map((slide, idx) => {
              const active = idx === safeIdx;
              return (
                <div
                  key={slide.id}
                  onClick={() => {
                    setActiveIndex(idx);
                    setSelectedElId(null);
                  }}
                  className={`cursor-pointer rounded-xl border p-2 transition ${
                    active
                      ? "border-[#B45309] bg-[#FEF7EC]"
                      : "border-[#EAE2E2] bg-[#FAF8F8] hover:border-[#D4C8C8]"
                  }`}
                >
                  <div
                    dir="ltr"
                    className="relative aspect-video w-full overflow-hidden rounded-md border border-[#E2DADA] shadow-2xs"
                    style={getSlideContainerStyle(slide, 0.22)}
                  >
                    {renderSlideSurfaceChrome(slide, 0.25)}
                    {slide.elements.map((el) => (
                      <div
                        key={el.id}
                        className="pointer-events-none absolute overflow-hidden"
                        style={{
                          left: `${el.x}%`,
                          top: `${el.y}%`,
                          width: `${el.w}%`,
                          height: `${el.h}%`,
                          opacity: el.opacity ?? 1,
                          transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                        }}
                      >
                        {renderElementStatic(el, 0.2, true, slide)}
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    <span className={`font-bold ${active ? "text-[#92400E]" : "text-[#57534E]"}`}>
                      {idx + 1}. {slide.layout}
                    </span>
                    {active && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveSlide(-1);
                          }}
                          className="rounded p-0.5 hover:bg-white disabled:opacity-30"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === data.slides.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveSlide(1);
                          }}
                          className="rounded p-0.5 hover:bg-white disabled:opacity-30"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={data.slides.length <= 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSlide();
                          }}
                          className="rounded p-0.5 hover:bg-white hover:text-[#B81D24] disabled:opacity-30"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
        )}

        {/* Center Interactive Stage + Speaker Notes */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            className={`flex flex-1 items-center justify-center overflow-auto ${
              isMobile ? "p-3" : "p-6"
            }`}
            onMouseMove={handleStageMouseMove}
            onMouseUp={() => setDragState(null)}
            onMouseLeave={() => setDragState(null)}
            onTouchMove={handleStageTouchMove}
            onTouchEnd={() => setDragState(null)}
            onTouchCancel={() => setDragState(null)}
          >
            {currentSlide && (
              <div
                ref={stageRef}
                dir="ltr"
                onMouseDown={(e) => {
                  if (e.target === stageRef.current) setSelectedElId(null);
                }}
                className="relative aspect-video w-full max-w-[920px] overflow-hidden rounded-lg shadow-xl ring-1 ring-[#DDD4D4]"
                style={getSlideContainerStyle(currentSlide, 1)}
              >
                {renderSlideSurfaceChrome(currentSlide, 1)}

                {currentSlide.elements.map((el) => {
                  const selected = el.id === selectedElId;
                  const locked = isElementPositionLocked(el, currentSlide);
                  const isEmptyText = el.type === "text" && !(el.content || "").trim();
                  const hasTextBoxStyle =
                    el.type === "text" &&
                    Boolean(el.fill || el.stroke || (el.shadow && el.shadow !== "none"));
                  const darkCanvas = isDarkHex(currentSlide.background);

                  return (
                    <div
                      key={el.id}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setSelectedElId(el.id);
                        if (locked) return;
                        setDragState({
                          id: el.id,
                          mode: "move",
                          startMouseX: e.clientX,
                          startMouseY: e.clientY,
                          origX: el.x,
                          origY: el.y,
                          origW: el.w,
                          origH: el.h,
                        });
                      }}
                      onTouchStart={(e) => {
                        if (e.touches.length !== 1) return;
                        e.stopPropagation();
                        setSelectedElId(el.id);
                        if (locked || el.type === "text") return;
                        const t0 = e.touches[0];
                        setDragState({
                          id: el.id,
                          mode: "move",
                          startMouseX: t0.clientX,
                          startMouseY: t0.clientY,
                          origX: el.x,
                          origY: el.y,
                          origW: el.w,
                          origH: el.h,
                        });
                      }}
                      className={`group absolute transition-shadow ${
                        locked ? "cursor-default" : "cursor-move"
                      } ${
                        selected
                          ? "z-20 ring-2 ring-[#B45309]"
                          : isEmptyText && !hasTextBoxStyle
                          ? `z-10 border border-dashed ${
                              darkCanvas
                                ? "border-white/20 hover:border-[#F59E0B]"
                                : "border-[#CBD5E1] hover:border-[#B45309]"
                            }`
                          : "z-10 hover:ring-1 hover:ring-[#B45309]/50"
                      }`}
                      style={{
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        width: `${el.w}%`,
                        height: `${el.h}%`,
                        opacity: el.opacity ?? 1,
                        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                        borderRadius: `${el.borderRadius ?? 6}px`,
                      }}
                    >
                      {el.type === "text" ? (
                        <div
                          onClick={() => textareaRefs.current[el.id]?.focus()}
                          className="flex h-full w-full flex-col overflow-hidden"
                          style={{
                            ...buildElementFillStyle(el),
                            border: buildBorderCss(
                              el.stroke,
                              el.strokeWidth ?? (el.stroke ? 1.5 : 0),
                              el.strokeStyle,
                              1
                            ),
                            borderRadius: `${el.borderRadius ?? 4}px`,
                            padding: `${el.padding ?? (hasTextBoxStyle ? 10 : 4)}px`,
                            boxShadow: getShadowCss(el.shadow, 1),
                            justifyContent:
                              el.verticalAlign === "middle"
                                ? "center"
                                : el.verticalAlign === "bottom"
                                ? "flex-end"
                                : "flex-start",
                          }}
                        >
                          <textarea
                            ref={(node) => {
                              if (node) {
                                textareaRefs.current[el.id] = node;
                              } else {
                                delete textareaRefs.current[el.id];
                              }
                            }}
                            value={el.content || ""}
                            placeholder={el.placeholder || ""}
                            rows={
                              el.verticalAlign === "middle" || el.verticalAlign === "bottom"
                                ? Math.max(1, (el.content || "").split("\n").length)
                                : undefined
                            }
                            onMouseDown={(e) => {
                              if (selected || locked) e.stopPropagation();
                            }}
                            onFocus={() => setSelectedElId(el.id)}
                            onChange={(e) => updateElement(el.id, { content: e.target.value })}
                            className={`w-full resize-none bg-transparent outline-none ${
                              el.verticalAlign === "middle" || el.verticalAlign === "bottom"
                                ? "max-h-full"
                                : "h-full"
                            }`}
                            style={{
                              fontFamily: el.fontFamily ? formatFontStack(el.fontFamily) : undefined,
                              fontSize: `${(el.fontSize || 20) * (isMobile ? 0.6 : 1)}px`,
                              fontWeight: getFontWeightNumber(el.fontWeight),
                              fontStyle: el.italic ? "italic" : "normal",
                              textDecoration: buildElementTextDecoration(el),
                              textTransform: el.textTransform || "none",
                              textAlign: el.align || "left",
                              lineHeight: el.lineHeight ?? 1.3,
                              letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
                              color: el.color || effectiveDeckStyle.textColor,
                            }}
                          />
                        </div>
                      ) : (
                        renderElementStatic(el, isMobile ? 0.6 : 1)
                      )}

                      {selected && !locked && (
                        <div
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            setDragState({
                              id: el.id,
                              mode: "resize",
                              startMouseX: e.clientX,
                              startMouseY: e.clientY,
                              origX: el.x,
                              origY: el.y,
                              origW: el.w,
                              origH: el.h,
                            });
                          }}
                          onTouchStart={(e) => {
                            if (e.touches.length !== 1) return;
                            e.stopPropagation();
                            const t0 = e.touches[0];
                            setDragState({
                              id: el.id,
                              mode: "resize",
                              startMouseX: t0.clientX,
                              startMouseY: t0.clientY,
                              origX: el.x,
                              origY: el.y,
                              origW: el.w,
                              origH: el.h,
                            });
                          }}
                          className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border-2 border-white bg-[#B45309] shadow"
                          title="Drag to resize"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Horizontal Slide Strip for narrow viewports */}
          {isMobile && (
            <div className="border-t border-[#E6DEDE] bg-white px-2.5 py-2">
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
                {data.slides.map((slide, idx) => {
                  const active = idx === safeIdx;
                  return (
                    <div
                      key={slide.id}
                      onClick={() => {
                        setActiveIndex(idx);
                        setSelectedElId(null);
                      }}
                      className={`w-24 shrink-0 cursor-pointer rounded-lg border p-1 transition ${
                        active
                          ? "border-[#B45309] bg-[#FEF7EC]"
                          : "border-[#EAE2E2] bg-[#FAF8F8]"
                      }`}
                    >
                      <div
                        dir="ltr"
                        className="relative aspect-video w-full overflow-hidden rounded border border-[#E2DADA]"
                        style={getSlideContainerStyle(slide, 0.14)}
                      >
                        {renderSlideSurfaceChrome(slide, 0.16)}
                        {slide.elements.map((el) => (
                          <div
                            key={el.id}
                            className="pointer-events-none absolute overflow-hidden"
                            style={{
                              left: `${el.x}%`,
                              top: `${el.y}%`,
                              width: `${el.w}%`,
                              height: `${el.h}%`,
                              opacity: el.opacity ?? 1,
                              transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                            }}
                          >
                            {renderElementStatic(el, 0.12, true, slide)}
                          </div>
                        ))}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px]">
                        <span className={`font-bold ${active ? "text-[#92400E]" : "text-[#57534E]"}`}>
                          {idx + 1}
                        </span>
                        {active && data.slides.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSlide();
                            }}
                            className="rounded p-0.5 text-[#78716C] hover:text-[#B81D24]"
                            aria-label="Delete slide"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleAddSlide("title-content")}
                  className="flex h-[68px] w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-[#D9B88C] bg-[#FEF7EC] text-[10px] font-bold text-[#92400E]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          )}

          {/* Speaker Notes Strip */}
          <div className={`border-t border-[#E6DEDE] bg-white ${isMobile ? "px-3 py-2" : "px-5 py-2.5"}`}>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
              <span>Speaker Notes · Slide {safeIdx + 1}</span>
              {statusNotice && (
                <span className="rounded-full bg-[#FEF7EC] px-2.5 py-0.5 normal-case font-semibold text-[#92400E]">
                  {statusNotice}
                </span>
              )}
            </div>
            <textarea
              rows={isMobile ? 1 : 2}
              value={currentSlide?.notes || ""}
              onChange={(e) => updateCurrentSlide((s) => ({ ...s, notes: e.target.value }))}
              placeholder="Add presenter talking points for this slide..."
              className="mt-1 w-full resize-none bg-transparent text-xs text-[#292524] outline-none placeholder:text-[#9A918E]"
            />
          </div>
        </div>

        {/* Full Style Inspector Right Panel */}
        {inspectorOpen && currentSlide && (
          <>
            {isMobile && (
              <div
                onClick={() => setInspectorOpen(false)}
                className="absolute inset-0 z-30 bg-[#0F172A]/35 backdrop-blur-[1px]"
              />
            )}
            <aside
              className={
                isMobile
                  ? "absolute inset-y-0 right-0 z-40 flex w-[86vw] max-w-[320px] flex-col border-l border-[#E6DEDE] bg-white text-xs shadow-2xl"
                  : "flex w-80 shrink-0 flex-col border-l border-[#E6DEDE] bg-white text-xs"
              }
            >
            {/* Inspector Mode Tabs */}
            <div className="flex items-center gap-1 border-b border-[#EFEAEA] bg-[#FAF8F8] p-1.5">
              <button
                type="button"
                onClick={() => setInspectorTab("element")}
                className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  inspectorTab === "element"
                    ? "bg-white text-[#B45309] shadow-2xs ring-1 ring-[#E6DEDE]"
                    : "text-[#78716C] hover:text-[#1C1917]"
                }`}
              >
                {selectedEl ? `Element (${selectedEl.type})` : "Element"}
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("slide")}
                className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  inspectorTab === "slide"
                    ? "bg-white text-[#B45309] shadow-2xs ring-1 ring-[#E6DEDE]"
                    : "text-[#78716C] hover:text-[#1C1917]"
                }`}
              >
                Slide &amp; Deck
              </button>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  className="rounded-lg p-1.5 text-[#78716C] hover:bg-white hover:text-[#1C1917]"
                  aria-label="Close style inspector"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
              {inspectorTab === "element" ? (
                !selectedEl ? (
                  <div className="rounded-xl border border-dashed border-[#DFD6D6] bg-[#FAF8F8] p-4 text-center text-[11px] text-[#78716C]">
                    Click any text box, shape, line, or image on the slide to customize its typography, fill, gradient, borders, corners, shadows, opacity, rotation, and layers.
                  </div>
                ) : (
                  <>
                    {/* Shape Kind or Image Fit */}
                    {selectedEl.type === "shape" && (
                      <section className="space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                          Shape Geometry
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {SHAPE_KIND_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updateElement(selectedEl.id, { shapeKind: opt.id })}
                              className={`rounded-md border px-1.5 py-1 text-[10.5px] font-semibold transition ${
                                (selectedEl.shapeKind || "rounded") === opt.id
                                  ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                                  : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E] hover:border-[#B45309]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        {selectedEl.shapeKind !== "line" && (
                          <div>
                            <label className="mb-1 block text-[10.5px] font-semibold text-[#57534E]">
                              Shape Label Text (Optional)
                            </label>
                            <input
                              value={selectedEl.content || ""}
                              onChange={(e) =>
                                updateElement(selectedEl.id, { content: e.target.value })
                              }
                              placeholder="Optional text inside shape..."
                              className="w-full rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1.5 text-xs text-[#1C1917] outline-none focus:border-[#B45309] focus:bg-white"
                            />
                          </div>
                        )}
                      </section>
                    )}

                    {selectedEl.type === "image" && (
                      <section className="space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                          Image Fit
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(["cover", "contain", "fill"] as const).map((fit) => (
                            <button
                              key={fit}
                              type="button"
                              onClick={() => updateElement(selectedEl.id, { objectFit: fit })}
                              className={`rounded-md border py-1 text-[11px] font-semibold capitalize ${
                                (selectedEl.objectFit || "cover") === fit
                                  ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                                  : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                              }`}
                            >
                              {fit}
                            </button>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Typography (Text elements & labeled shapes) */}
                    {(selectedEl.type === "text" ||
                      (selectedEl.type === "shape" && selectedEl.shapeKind !== "line")) && (
                      <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3 first:border-t-0 first:pt-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                          Typography
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          <FontFamilySelect
                            value={selectedEl.fontFamily || effectiveDeckStyle.bodyFont}
                            onChange={(fontFamily) => updateElement(selectedEl.id, { fontFamily })}
                            className="w-full"
                          />
                          <div className="flex items-center gap-2">
                            <FontSizeControl
                              value={selectedEl.fontSize || (selectedEl.type === "text" ? 20 : 16)}
                              onChange={(fontSize) => updateElement(selectedEl.id, { fontSize })}
                              min={6}
                              max={100}
                              compact
                            />
                            <select
                              value={selectedEl.fontWeight || "normal"}
                              onChange={(e) =>
                                updateElement(selectedEl.id, {
                                  fontWeight: e.target.value as SlideElement["fontWeight"],
                                })
                              }
                              className="flex-1 rounded-md border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-[11px] font-semibold text-[#292524]"
                            >
                              <option value="light">Light (300)</option>
                              <option value="normal">Regular (400)</option>
                              <option value="medium">Medium (500)</option>
                              <option value="semibold">SemiBold (600)</option>
                              <option value="bold">Bold (700)</option>
                              <option value="extrabold">ExtraBold (800)</option>
                            </select>
                          </div>
                        </div>

                        {/* Format + Case */}
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              {
                                active: Boolean(selectedEl.italic),
                                label: "I",
                                cls: "italic",
                                onClick: () =>
                                  updateElement(selectedEl.id, { italic: !selectedEl.italic }),
                              },
                              {
                                active: Boolean(selectedEl.underline),
                                label: "U",
                                cls: "underline",
                                onClick: () =>
                                  updateElement(selectedEl.id, {
                                    underline: !selectedEl.underline,
                                  }),
                              },
                              {
                                active: Boolean(selectedEl.strikethrough),
                                label: "S",
                                cls: "line-through",
                                onClick: () =>
                                  updateElement(selectedEl.id, {
                                    strikethrough: !selectedEl.strikethrough,
                                  }),
                              },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.label}
                              type="button"
                              onClick={btn.onClick}
                              className={`h-7 w-7 rounded-md border font-bold ${btn.cls} ${
                                btn.active
                                  ? "border-[#B45309] bg-[#B45309] text-white"
                                  : "border-[#E6DEDE] bg-[#FAF8F8] text-[#1C1917]"
                              }`}
                            >
                              {btn.label}
                            </button>
                          ))}
                          <div className="mx-0.5 h-5 w-px bg-[#E6DEDE]" />
                          {(
                            [
                              { id: "none", label: "Aa" },
                              { id: "uppercase", label: "AA" },
                              { id: "lowercase", label: "aa" },
                              { id: "capitalize", label: "Ab" },
                            ] as const
                          ).map((tc) => (
                            <button
                              key={tc.id}
                              type="button"
                              onClick={() => updateElement(selectedEl.id, { textTransform: tc.id })}
                              className={`rounded-md border px-2 py-1 text-[10.5px] font-semibold ${
                                (selectedEl.textTransform || "none") === tc.id
                                  ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                                  : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                              }`}
                            >
                              {tc.label}
                            </button>
                          ))}
                        </div>

                        {/* Horizontal & Vertical Alignment */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] p-0.5">
                            {(["left", "center", "right"] as const).map((al) => (
                              <button
                                key={al}
                                type="button"
                                onClick={() => updateElement(selectedEl.id, { align: al })}
                                className={`flex-1 rounded-md py-1 text-[10.5px] font-semibold capitalize ${
                                  (selectedEl.align || "left") === al
                                    ? "bg-white text-[#B45309] shadow-2xs"
                                    : "text-[#78716C]"
                                }`}
                              >
                                {al}
                              </button>
                            ))}
                          </div>
                          <div className="flex rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] p-0.5">
                            {(["top", "middle", "bottom"] as const).map((va) => (
                              <button
                                key={va}
                                type="button"
                                onClick={() => updateElement(selectedEl.id, { verticalAlign: va })}
                                className={`flex-1 rounded-md py-1 text-[10.5px] font-semibold capitalize ${
                                  (selectedEl.verticalAlign ||
                                    (selectedEl.type === "shape" ? "middle" : "top")) === va
                                    ? "bg-white text-[#B45309] shadow-2xs"
                                    : "text-[#78716C]"
                                }`}
                              >
                                {va === "middle" ? "Mid" : va}
                              </button>
                            ))}
                          </div>
                        </div>

                        <ColorSwatchPicker
                          label="Text Color"
                          options={SLIDE_TEXT_SWATCHES}
                          value={selectedEl.color || effectiveDeckStyle.textColor}
                          onChange={(c) => updateElement(selectedEl.id, { color: c })}
                          size="sm"
                        />

                        {/* Line Height & Letter Spacing */}
                        <div className="grid grid-cols-2 gap-2.5">
                          <label className="space-y-1">
                            <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                              <span>Line Height</span>
                              <span className="font-mono-code">
                                {(selectedEl.lineHeight ?? 1.3).toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.9}
                              max={2.2}
                              step={0.05}
                              value={selectedEl.lineHeight ?? 1.3}
                              onChange={(e) =>
                                updateElement(selectedEl.id, {
                                  lineHeight: parseFloat(e.target.value),
                                })
                              }
                              className="w-full accent-[#B45309]"
                            />
                          </label>
                          <label className="space-y-1">
                            <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                              <span>Spacing</span>
                              <span className="font-mono-code">
                                {(selectedEl.letterSpacing ?? 0).toFixed(2)}em
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-0.04}
                              max={0.24}
                              step={0.01}
                              value={selectedEl.letterSpacing ?? 0}
                              onChange={(e) =>
                                updateElement(selectedEl.id, {
                                  letterSpacing: parseFloat(e.target.value),
                                })
                              }
                              className="w-full accent-[#B45309]"
                            />
                          </label>
                        </div>
                      </section>
                    )}

                    {/* Fill & Gradient (Text Boxes & Shapes) */}
                    {selectedEl.type !== "image" && (
                      <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                            Fill &amp; Background
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateElement(selectedEl.id, {
                                fillEnd: selectedEl.fillEnd
                                  ? undefined
                                  : effectiveDeckStyle.secondaryAccent,
                                fill: selectedEl.fill || effectiveDeckStyle.accentColor,
                                fillAngle: selectedEl.fillAngle ?? 135,
                              })
                            }
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              selectedEl.fillEnd
                                ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                                : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                            }`}
                          >
                            {selectedEl.fillEnd ? "Gradient On" : "+ Gradient"}
                          </button>
                        </div>
                        <ColorSwatchPicker
                          label="Fill"
                          options={SLIDE_FILL_SWATCHES}
                          value={selectedEl.fill || ""}
                          onChange={(c) =>
                            updateElement(selectedEl.id, {
                              fill: c || undefined,
                              fillEnd: c ? selectedEl.fillEnd : undefined,
                            })
                          }
                          size="sm"
                        />
                        {selectedEl.fillEnd && (
                          <div className="space-y-2 rounded-lg border border-[#EFEAEA] bg-[#FAF8F8] p-2">
                            <ColorSwatchPicker
                              label="End"
                              options={SLIDE_ACCENT_SWATCHES}
                              value={selectedEl.fillEnd}
                              onChange={(c) => updateElement(selectedEl.id, { fillEnd: c })}
                              size="sm"
                            />
                            <label className="block space-y-1">
                              <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                                <span>Gradient Angle</span>
                                <span className="font-mono-code">
                                  {selectedEl.fillAngle ?? 135}°
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={360}
                                step={15}
                                value={selectedEl.fillAngle ?? 135}
                                onChange={(e) =>
                                  updateElement(selectedEl.id, {
                                    fillAngle: parseInt(e.target.value, 10),
                                  })
                                }
                                className="w-full accent-[#B45309]"
                              />
                            </label>
                          </div>
                        )}
                      </section>
                    )}

                    {/* Border, Corners & Padding */}
                    <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                        Border, Radius &amp; Padding
                      </div>
                      <ColorSwatchPicker
                        label="Border"
                        options={SLIDE_STROKE_SWATCHES}
                        value={selectedEl.stroke || ""}
                        onChange={(c) =>
                          updateElement(selectedEl.id, {
                            stroke: c || undefined,
                            strokeWidth: c ? selectedEl.strokeWidth || 2 : 0,
                          })
                        }
                        size="sm"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1">
                          <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                            <span>Width</span>
                            <span className="font-mono-code">
                              {selectedEl.strokeWidth ?? (selectedEl.stroke ? 1.5 : 0)}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={12}
                            step={0.5}
                            value={selectedEl.strokeWidth ?? (selectedEl.stroke ? 1.5 : 0)}
                            onChange={(e) => {
                              const w = parseFloat(e.target.value);
                              updateElement(selectedEl.id, {
                                strokeWidth: w,
                                stroke:
                                  w > 0
                                    ? selectedEl.stroke || effectiveDeckStyle.accentColor
                                    : selectedEl.stroke,
                              });
                            }}
                            className="w-full accent-[#B45309]"
                          />
                        </label>
                        <label className="space-y-1">
                          <div className="text-[10.5px] font-semibold text-[#57534E]">Style</div>
                          <select
                            value={selectedEl.strokeStyle || "solid"}
                            onChange={(e) =>
                              updateElement(selectedEl.id, {
                                strokeStyle: e.target.value as BorderLineStyle,
                              })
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
                            <span>Radius</span>
                            <span className="font-mono-code">{selectedEl.borderRadius ?? 6}px</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={64}
                            step={1}
                            value={selectedEl.borderRadius ?? 6}
                            onChange={(e) =>
                              updateElement(selectedEl.id, {
                                borderRadius: parseInt(e.target.value, 10),
                              })
                            }
                            className="w-full accent-[#B45309]"
                          />
                        </label>
                        {selectedEl.type !== "image" && selectedEl.shapeKind !== "line" && (
                          <label className="space-y-1">
                            <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                              <span>Padding</span>
                              <span className="font-mono-code">{selectedEl.padding ?? 8}px</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={32}
                              step={1}
                              value={selectedEl.padding ?? 8}
                              onChange={(e) =>
                                updateElement(selectedEl.id, {
                                  padding: parseInt(e.target.value, 10),
                                })
                              }
                              className="w-full accent-[#B45309]"
                            />
                          </label>
                        )}
                      </div>
                    </section>

                    {/* Effects, Rotation & Layers */}
                    <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                        Effects, Transform &amp; Layer
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1">
                          <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                            <span>Opacity</span>
                            <span className="font-mono-code">
                              {Math.round((selectedEl.opacity ?? 1) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            step={5}
                            value={Math.round((selectedEl.opacity ?? 1) * 100)}
                            onChange={(e) =>
                              updateElement(selectedEl.id, {
                                opacity: parseInt(e.target.value, 10) / 100,
                              })
                            }
                            className="w-full accent-[#B45309]"
                          />
                        </label>
                        <label className="space-y-1">
                          <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#57534E]">
                            <span>Rotate</span>
                            <button
                              type="button"
                              onClick={() => updateElement(selectedEl.id, { rotation: 0 })}
                              className="inline-flex items-center gap-0.5 font-mono-code text-[#B45309] hover:underline"
                              title="Reset rotation"
                            >
                              {selectedEl.rotation ?? 0}°
                              {(selectedEl.rotation ?? 0) !== 0 && <RotateCcw className="h-2.5 w-2.5" />}
                            </button>
                          </div>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={5}
                            value={selectedEl.rotation ?? 0}
                            onChange={(e) =>
                              updateElement(selectedEl.id, {
                                rotation: parseInt(e.target.value, 10),
                              })
                            }
                            className="w-full accent-[#B45309]"
                          />
                        </label>
                      </div>

                      <div>
                        <div className="mb-1 text-[10.5px] font-semibold text-[#57534E]">Shadow</div>
                        <div className="grid grid-cols-4 gap-1">
                          {SHADOW_OPTIONS.map((sh) => (
                            <button
                              key={sh.id}
                              type="button"
                              onClick={() =>
                                updateElement(selectedEl.id, {
                                  shadow: sh.id as ElementShadowPreset,
                                })
                              }
                              className={`rounded-md border py-1 text-[10.5px] font-semibold ${
                                (selectedEl.shadow || "none") === sh.id
                                  ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                                  : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                              }`}
                            >
                              {sh.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Exact Position & Size */}
                      <div className="space-y-1.5">
                        {selectedElLocked && (
                          <div className="inline-flex items-center gap-1 rounded-md bg-[#FAF8F8] px-2 py-1 text-[10px] font-semibold text-[#78716C] ring-1 ring-[#E6DEDE]">
                            <Lock className="h-3 w-3 text-[#B45309]" />
                            Template element position locked
                          </div>
                        )}
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              { key: "x", label: "X%" },
                              { key: "y", label: "Y%" },
                              { key: "w", label: "W%" },
                              { key: "h", label: "H%" },
                            ] as const
                          ).map((dim) => (
                            <label key={dim.key} className="space-y-0.5">
                              <span className="block text-[9.5px] font-bold text-[#78716C]">
                                {dim.label}
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                disabled={selectedElLocked}
                                value={Math.round(selectedEl[dim.key])}
                                onChange={(e) => {
                                  if (selectedElLocked) return;
                                  const num = parseFloat(e.target.value);
                                  if (!Number.isNaN(num)) {
                                    updateElement(selectedEl.id, {
                                      [dim.key]: Math.max(0, Math.min(100, num)),
                                    });
                                  }
                                }}
                                className="w-full rounded-md border border-[#E6DEDE] bg-[#FAF8F8] px-1.5 py-1 font-mono-code text-[11px] text-[#1C1917] outline-none focus:border-[#B45309] disabled:cursor-not-allowed disabled:opacity-55"
                              />
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Layer Order */}
                      <div>
                        <div className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold text-[#57534E]">
                          <Layers className="h-3 w-3" /> Layer Order
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          <button
                            type="button"
                            onClick={() => reorderElement(selectedEl.id, "front")}
                            title="Bring to Front"
                            className="inline-flex items-center justify-center rounded-md border border-[#E6DEDE] bg-[#FAF8F8] py-1 text-[#292524] hover:border-[#B45309]"
                          >
                            <ArrowUpToLine className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => reorderElement(selectedEl.id, "forward")}
                            title="Bring Forward"
                            className="inline-flex items-center justify-center rounded-md border border-[#E6DEDE] bg-[#FAF8F8] py-1 text-[#292524] hover:border-[#B45309]"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => reorderElement(selectedEl.id, "backward")}
                            title="Send Backward"
                            className="inline-flex items-center justify-center rounded-md border border-[#E6DEDE] bg-[#FAF8F8] py-1 text-[#292524] hover:border-[#B45309]"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => reorderElement(selectedEl.id, "back")}
                            title="Send to Back"
                            className="inline-flex items-center justify-center rounded-md border border-[#E6DEDE] bg-[#FAF8F8] py-1 text-[#292524] hover:border-[#B45309]"
                          >
                            <ArrowDownToLine className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => duplicateElement(selectedEl)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] py-1.5 font-semibold text-[#292524] hover:border-[#B45309]"
                        >
                          <Copy className="h-3.5 w-3.5" /> Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteElement(selectedEl.id)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#F3C6C8] bg-[#FDF2F2] py-1.5 font-semibold text-[#B81D24] hover:bg-[#FAE3E4]"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </section>
                  </>
                )
              ) : (
                /* SLIDE & DECK STYLE TAB */
                <>
                  {/* Unified Style Templates */}
                  <section className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                      Style Templates (Applies to All Slides)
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
                                ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                                : "border-[#EAE2E2] bg-[#FAF8F8] text-[#292524] hover:border-[#B45309]"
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

                  {/* Slide Background & Pattern */}
                  <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                        Slide Background
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentSlide((s) => ({
                            ...s,
                            backgroundEnd: s.backgroundEnd
                              ? undefined
                              : s.surfaceBg || "#EFF5FC",
                            backgroundAngle: s.backgroundAngle ?? 135,
                          }))
                        }
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          currentSlide.backgroundEnd
                            ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                            : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                        }`}
                      >
                        {currentSlide.backgroundEnd ? "Gradient On" : "+ Gradient"}
                      </button>
                    </div>
                    <ColorSwatchPicker
                      label="Fill"
                      options={SLIDE_BG_SWATCHES}
                      value={currentSlide.background || "#FFFFFF"}
                      onChange={(bg) => updateCurrentSlide((s) => ({ ...s, background: bg }))}
                      size="sm"
                    />
                    {currentSlide.backgroundEnd && (
                      <div className="space-y-2 rounded-lg border border-[#EFEAEA] bg-[#FAF8F8] p-2">
                        <ColorSwatchPicker
                          label="End"
                          options={SLIDE_BG_SWATCHES}
                          value={currentSlide.backgroundEnd}
                          onChange={(bgEnd) =>
                            updateCurrentSlide((s) => ({ ...s, backgroundEnd: bgEnd }))
                          }
                          size="sm"
                        />
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                            <span>Angle</span>
                            <span className="font-mono-code">
                              {currentSlide.backgroundAngle ?? 135}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={360}
                            step={15}
                            value={currentSlide.backgroundAngle ?? 135}
                            onChange={(e) =>
                              updateCurrentSlide((s) => ({
                                ...s,
                                backgroundAngle: parseInt(e.target.value, 10),
                              }))
                            }
                            className="w-full accent-[#B45309]"
                          />
                        </label>
                      </div>
                    )}

                    <div>
                      <div className="mb-1 text-[10.5px] font-semibold text-[#57534E]">Pattern</div>
                      <div className="grid grid-cols-4 gap-1">
                        {PATTERN_OPTIONS.map((pt) => (
                          <button
                            key={pt.id}
                            type="button"
                            onClick={() =>
                              updateCurrentSlide((s) => ({
                                ...s,
                                pattern: pt.id as CanvasPattern,
                              }))
                            }
                            className={`rounded-md border py-1 text-[10.5px] font-semibold ${
                              (currentSlide.pattern || "none") === pt.id
                                ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                                : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                            }`}
                          >
                            {pt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>

                  {/* Accent Decoration Chrome */}
                  <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                      Slide Accent Decoration
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {CHROME_STYLE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateCurrentSlide((s) => ({
                              ...s,
                              chromeStyle: opt.id,
                              accentBar: opt.id === "top-bar",
                            }))
                          }
                          className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold ${
                            getSlideChromeStyle(currentSlide) === opt.id
                              ? "border-[#B45309] bg-[#FEF7EC] text-[#92400E]"
                              : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {getSlideChromeStyle(currentSlide) !== "none" && (
                      <>
                        <ColorSwatchPicker
                          label="Primary"
                          options={SLIDE_ACCENT_SWATCHES}
                          value={currentSlide.accentColor || effectiveDeckStyle.accentColor}
                          onChange={(c) => updateCurrentSlide((s) => ({ ...s, accentColor: c }))}
                          size="sm"
                        />
                        <ColorSwatchPicker
                          label="Secondary"
                          options={SLIDE_ACCENT_SWATCHES}
                          value={
                            currentSlide.secondaryAccent || effectiveDeckStyle.secondaryAccent
                          }
                          onChange={(c) =>
                            updateCurrentSlide((s) => ({ ...s, secondaryAccent: c }))
                          }
                          size="sm"
                        />
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                            <span>Bar Thickness</span>
                            <span className="font-mono-code">
                              {currentSlide.chromeThickness ?? 8}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={28}
                            step={1}
                            value={currentSlide.chromeThickness ?? 8}
                            onChange={(e) =>
                              updateCurrentSlide((s) => ({
                                ...s,
                                chromeThickness: parseInt(e.target.value, 10),
                              }))
                            }
                            className="w-full accent-[#B45309]"
                          />
                        </label>
                      </>
                    )}
                  </section>

                  {/* Slide Outer Border */}
                  <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                      Slide Frame Border
                    </div>
                    <ColorSwatchPicker
                      label="Border"
                      options={SLIDE_STROKE_SWATCHES}
                      value={currentSlide.borderColor || ""}
                      onChange={(c) =>
                        updateCurrentSlide((s) => ({
                          ...s,
                          borderColor: c || undefined,
                          borderWidth: c ? s.borderWidth || 4 : 0,
                        }))
                      }
                      size="sm"
                    />
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10.5px] font-semibold text-[#57534E]">
                        <span>Border Width</span>
                        <span className="font-mono-code">{currentSlide.borderWidth ?? 0}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={16}
                        step={1}
                        value={currentSlide.borderWidth ?? 0}
                        onChange={(e) => {
                          const w = parseInt(e.target.value, 10);
                          updateCurrentSlide((s) => ({
                            ...s,
                            borderWidth: w,
                            borderColor:
                              w > 0 ? s.borderColor || effectiveDeckStyle.accentColor : s.borderColor,
                          }));
                        }}
                        className="w-full accent-[#B45309]"
                      />
                    </label>
                  </section>

                  {/* Default Slide Typography & Palette */}
                  <section className="space-y-2.5 border-t border-[#F2ECEC] pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                      Slide Palette &amp; Defaults
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[10.5px] font-semibold text-[#57534E]">
                        Heading Font
                      </label>
                      <FontFamilySelect
                        value={currentSlide.headingFont || effectiveDeckStyle.headingFont}
                        onChange={(headingFont) =>
                          updateCurrentSlide((s) => ({ ...s, headingFont }))
                        }
                        className="w-full"
                      />
                      <label className="block text-[10.5px] font-semibold text-[#57534E]">
                        Body Font
                      </label>
                      <FontFamilySelect
                        value={currentSlide.bodyFont || effectiveDeckStyle.bodyFont}
                        onChange={(bodyFont) => updateCurrentSlide((s) => ({ ...s, bodyFont }))}
                        className="w-full"
                      />
                    </div>
                    <ColorSwatchPicker
                      label="Default Text"
                      options={SLIDE_TEXT_SWATCHES}
                      value={currentSlide.textColor || effectiveDeckStyle.textColor}
                      onChange={(textColor) => updateCurrentSlide((s) => ({ ...s, textColor }))}
                      size="sm"
                    />
                    <ColorSwatchPicker
                      label="Card Fill"
                      options={SLIDE_FILL_SWATCHES}
                      value={currentSlide.surfaceBg || effectiveDeckStyle.surfaceBg}
                      onChange={(surfaceBg) => updateCurrentSlide((s) => ({ ...s, surfaceBg }))}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCurrentSlideStyleToAll}
                      className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#B45309] py-2 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#92400E]"
                    >
                      <Paintbrush className="h-3.5 w-3.5" /> Apply Style to All Slides
                    </button>
                  </section>
                </>
              )}
            </div>
          </aside>
          </>
        )}
      </div>
    </div>
  );
};
