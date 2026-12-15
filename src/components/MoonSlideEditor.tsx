import React, { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CopyPlus,
  Download,
  FileCheck2,
  Image as ImageIcon,
  Minus,
  Play,
  Plus,
  Square,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import type {
  MoonSlideDeckData,
  MoonSlideItem,
  SlideElement,
  SlideLayout,
} from "../types/workspace";
import {
  createBlankSlideDeckData,
  createSlideFromLayout,
  SLIDE_TEMPLATES,
  uid,
} from "../utils/templates";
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

const SLIDE_TEXT_SWATCHES = [
  { name: "Charcoal", value: "#1C1917" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Emerald Pine", value: "#15694E" },
  { name: "Warm Amber", value: "#B45309" },
  { name: "White", value: "#FFFFFF" },
];

const SLIDE_SHAPE_SWATCHES = [
  { name: "Blush", value: "#FDF2F2" },
  { name: "Ice Blue", value: "#EFF5FC" },
  { name: "Mint Sage", value: "#EEF8F4" },
  { name: "Warm Sand", value: "#FEF7EC" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Emerald Pine", value: "#15694E" },
  { name: "Charcoal", value: "#1C1917" },
];

const SLIDE_BG_SWATCHES = [
  { name: "White", value: "#FFFFFF" },
  { name: "Porcelain", value: "#FAF8F8" },
  { name: "Blush", value: "#FDF2F2" },
  { name: "Ice Blue", value: "#EFF5FC" },
  { name: "Mint Sage", value: "#EEF8F4" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Charcoal", value: "#1E1B1A" },
];

type SlideRibbonTab = "file" | "home" | "insert" | "design" | "transitions";

interface MoonSlideEditorProps {
  fileName: string;
  data: MoonSlideDeckData;
  onRename: (name: string) => void;
  onChange: (data: MoonSlideDeckData, summary?: string) => void;
  onOpenInMoonPdf: (pdfBytes: Uint8Array, suggestedName: string) => void;
  onOpenManual?: () => void;
}

const SLIDE_THEMES: Array<{
  id: MoonSlideDeckData["theme"];
  name: string;
  bg: string;
  text: string;
  accent: string;
}> = [
  { id: "crimson-classic", name: "Crimson Classic", bg: "#FFFFFF", text: "#1C1917", accent: "#B81D24" },
  { id: "porcelain-minimal", name: "Porcelain Minimal", bg: "#FAF8F8", text: "#1C1917", accent: "#96161C" },
  { id: "ivory-studio", name: "Blush Editorial", bg: "#FDF6F6", text: "#292524", accent: "#B81D24" },
  { id: "editorial-dark", name: "Charcoal Stage", bg: "#1E1B1A", text: "#FAF8F8", accent: "#C81E2B" },
];

export const MoonSlideEditor: React.FC<MoonSlideEditorProps> = ({
  fileName,
  data,
  onRename,
  onChange,
  onOpenInMoonPdf,
  onOpenManual,
}) => {
  const { t } = useI18n();
  const [ribbonTab, setRibbonTab] = useState<SlideRibbonTab>("home");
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

  const safeIdx = Math.min(activeIndex, Math.max(0, data.slides.length - 1));
  const currentSlide = data.slides[safeIdx] || data.slides[0];
  const selectedEl = currentSlide?.elements.find((e) => e.id === selectedElId) || null;

  const flash = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  const updateDeck = (slides: MoonSlideItem[], theme = data.theme) => {
    onChange(
      { theme, slides },
      `${slides.length} slide${slides.length === 1 ? "" : "s"} · ${theme}`
    );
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

  // Keyboard navigation in Presentation Mode
  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPresenting(false);
      else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        setActiveIndex((i) => Math.min(data.slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presenting, data.slides.length]);

  // Drag / Resize handlers on stage
  const handleStageMouseMove = (e: React.MouseEvent) => {
    if (!dragState || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragState.startMouseX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragState.startMouseY) / rect.height) * 100;

    if (dragState.mode === "move") {
      updateElement(dragState.id, {
        x: Math.max(0, Math.min(95, +(dragState.origX + dxPct).toFixed(1))),
        y: Math.max(0, Math.min(95, +(dragState.origY + dyPct).toFixed(1))),
      });
    } else {
      updateElement(dragState.id, {
        w: Math.max(6, Math.min(98, +(dragState.origW + dxPct).toFixed(1))),
        h: Math.max(4, Math.min(95, +(dragState.origH + dyPct).toFixed(1))),
      });
    }
  };

  const handleAddSlide = (layout: SlideLayout) => {
    const newSlide = createSlideFromLayout(layout);
    const next = [...data.slides];
    next.splice(safeIdx + 1, 0, newSlide);
    updateDeck(next);
    setActiveIndex(safeIdx + 1);
    setSelectedElId(null);
  };

  const handleDuplicateSlide = () => {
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
    updateCurrentSlide((s) => ({ ...s, elements: [...s.elements, el] }));
    setSelectedElId(el.id);
  };

  const insertImageFileOnSlide = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        insertElement({
          id: uid("el"),
          type: "image",
          x: 24,
          y: 22,
          w: 44,
          h: 48,
          imageUrl: reader.result,
        });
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
    setImportingSlide(true);
    try {
      const res = await importPresentationFileToMoonSlide(file);
      onChange(
        res.data,
        `${res.slideCount} slide${res.slideCount === 1 ? "" : "s"} · ${res.formatLabel}`
      );
      onRename(res.title);
      setActiveIndex(0);
      setSelectedElId(null);
      const warnSuffix = res.warnings.length > 0 ? ` (${res.warnings[0]})` : "";
      flash(
        `Imported ${res.formatLabel}: ${res.title} · ${res.slideCount} slide${
          res.slideCount === 1 ? "" : "s"
        }${warnSuffix}`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not import this presentation file.";
      flash(msg);
    } finally {
      setImportingSlide(false);
    }
  };

  const handleImportSlideInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await importSinglePresentationFile(file);
  };

  const applyTheme = (themeId: MoonSlideDeckData["theme"]) => {
    const theme = SLIDE_THEMES.find((t) => t.id === themeId) || SLIDE_THEMES[0];
    const nextSlides = data.slides.map((s) =>
      s.layout === "section"
        ? s
        : {
            ...s,
            background: theme.bg,
            elements: s.elements.map((el) =>
              el.type === "text" && el.color !== "#B81D24"
                ? { ...el, color: theme.text }
                : el
            ),
          }
    );
    updateDeck(nextSlides, themeId);
    flash(`Applied ${theme.name} theme`);
  };

  const handleExportPdf = async (openInStudio: boolean) => {
    const bytes = await exportMoonSlideToPdf(fileName, data);
    const pdfName = `${fileName.replace(/\.pdf$/i, "")}.pdf`;
    if (openInStudio) {
      onOpenInMoonPdf(bytes, pdfName);
    } else {
      triggerFileDownload(bytes as BlobPart, pdfName, "application/pdf");
      flash(`Downloaded ${pdfName}`);
    }
  };

  const renderElementStatic = (el: SlideElement, scaleFactor = 1, showGuides = false) => {
    if (el.type === "shape") {
      if (el.shapeKind === "line") {
        return (
          <div
            className="h-full w-full rounded-full"
            style={{ backgroundColor: el.fill || "#B81D24" }}
          />
        );
      }
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: el.fill || "#FDF2F2",
            border: el.stroke ? `${Math.max(1, 1.5 * scaleFactor)}px solid ${el.stroke}` : undefined,
            borderRadius:
              el.shapeKind === "circle"
                ? "9999px"
                : el.shapeKind === "rounded"
                ? `${12 * scaleFactor}px`
                : "2px",
          }}
        />
      );
    }
    if (el.type === "image" && el.imageUrl) {
      return (
        <img
          src={el.imageUrl}
          alt=""
          className="h-full w-full rounded object-cover pointer-events-none"
        />
      );
    }
    const isEmpty = !(el.content || "").trim();
    if (isEmpty && showGuides) {
      return (
        <div
          className="h-full w-full rounded-[2px] border border-dashed border-[#D4C8C8] px-0.5 leading-tight text-[#A8A29E]"
          style={{ fontSize: `${Math.max(5, (el.fontSize || 18) * scaleFactor)}px` }}
        >
          {el.placeholder || ""}
        </div>
      );
    }
    return (
      <div
        className="h-full w-full whitespace-pre-wrap break-words leading-snug"
        style={{
          fontFamily: el.fontFamily ? formatFontStack(el.fontFamily) : undefined,
          fontSize: `${(el.fontSize || 20) * scaleFactor}px`,
          fontWeight: el.fontWeight === "bold" ? 700 : el.fontWeight === "semibold" ? 600 : 400,
          textAlign: el.align || "left",
          color: el.color || "#1C1917",
        }}
      >
        {el.content}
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
              style={{ backgroundColor: currentSlide.background }}
            >
              {currentSlide.accentBar && (
                <div className="absolute inset-x-0 top-0 h-2 bg-[#B81D24]" />
              )}
              {currentSlide.elements.map((el) => (
                <div
                  key={el.id}
                  className="absolute"
                  style={{
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    width: `${el.w}%`,
                    height: `${el.h}%`,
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
              disabled={safeIdx === data.slides.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(data.slides.length - 1, i + 1))}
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2ECEC] px-4 pt-2">
          <div className="flex items-center gap-3">
            <input
              value={fileName}
              onChange={(e) => onRename(e.target.value)}
              className="w-48 rounded-lg border border-transparent bg-[#FAF8F8] px-2.5 py-1 text-xs font-bold text-[#1C1917] outline-none hover:border-[#E6DEDE] focus:border-[#B81D24] focus:bg-white sm:w-56"
            />
            <div className="flex items-center gap-0.5">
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
                  onClick={() => setRibbonTab(tab.id)}
                  className={`border-b-2 px-3 py-1.5 text-xs font-semibold transition ${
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

          <div className="flex items-center gap-2 pb-1.5">
            <button
              type="button"
              disabled={importingSlide}
              onClick={() => slideImportInputRef.current?.click()}
              title="Import PPTX, ODP, PDF, Markdown, or TXT presentation"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4D5A6] bg-[#FEF7EC] px-2.5 py-1 text-xs font-semibold text-[#78350F] hover:border-[#B45309] hover:bg-[#FDEBC8] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-[#B45309]" />
              <span>{importingSlide ? t("suite.importing") : t("common.import")}</span>
            </button>
            {onOpenManual && (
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
            <button
              type="button"
              onClick={() => handleExportPdf(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#292524] hover:border-[#B81D24]"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" /> {t("editor.openInPdf")}
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#292524] hover:border-[#B45309]"
            >
              <Download className="h-3.5 w-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={() => setPresenting(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B45309] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#92400E]"
            >
              <Play className="h-3.5 w-3.5 fill-white" /> {t("editor.present")}
            </button>
          </div>
        </div>

        {/* Ribbon Controls */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 text-xs">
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
                aria-label="Load slide template"
                onChange={(e) => {
                  const chosen = SLIDE_TEMPLATES.find((t) => t.id === e.target.value);
                  e.target.value = "";
                  if (!chosen) return;
                  onChange(structuredClone(chosen.data));
                  onRename(chosen.name);
                  setActiveIndex(0);
                  setSelectedElId(null);
                  flash(
                    `Loaded "${chosen.name}" (${chosen.data.slides.length} ${
                      chosen.data.slides.length === 1 ? "slide" : "slides"
                    })`
                  );
                }}
                className="max-w-[240px] rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 text-[11px] font-semibold text-[#292524] outline-none hover:border-[#B45309] focus:border-[#B45309]"
              >
                <option value="" disabled>
                  Load Template (1–10 slides)...
                </option>
                {SLIDE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.data.slides.length}{" "}
                    {tpl.data.slides.length === 1 ? "slide" : "slides"})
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
                className="inline-flex items-center gap-1 rounded-lg bg-[#FEF7EC] border border-[#F4D5A6] px-2.5 py-1 font-semibold text-[#78350F] hover:bg-[#FDEBC8]"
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
                <option value="section">Crimson Section Break</option>
                <option value="blank">Blank Canvas</option>
              </select>
              <button
                type="button"
                onClick={handleDuplicateSlide}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <CopyPlus className="h-3.5 w-3.5" /> {t("common.duplicate")}
              </button>

              {selectedEl && (
                <>
                  <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
                  {selectedEl.type === "text" && (
                    <>
                      <FontFamilySelect
                        value={selectedEl.fontFamily || "Inter"}
                        onChange={(fontFamily) => updateElement(selectedEl.id, { fontFamily })}
                        className="max-w-[144px]"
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
                        onClick={() =>
                          updateElement(selectedEl.id, {
                            fontWeight: selectedEl.fontWeight === "bold" ? "normal" : "bold",
                          })
                        }
                        className={`rounded px-2 py-1 font-bold ${
                          selectedEl.fontWeight === "bold"
                            ? "bg-[#B81D24] text-white"
                            : "bg-[#FAF8F8] text-[#1C1917]"
                        }`}
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() => updateElement(selectedEl.id, { align: "left" })}
                        className="rounded p-1 hover:bg-[#F5F0F0]"
                      >
                        <AlignLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateElement(selectedEl.id, { align: "center" })}
                        className="rounded p-1 hover:bg-[#F5F0F0]"
                      >
                        <AlignCenter className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateElement(selectedEl.id, { align: "right" })}
                        className="rounded p-1 hover:bg-[#F5F0F0]"
                      >
                        <AlignRight className="h-3.5 w-3.5" />
                      </button>
                      <ColorSwatchPicker
                        label="Text"
                        options={SLIDE_TEXT_SWATCHES}
                        value={selectedEl.color || "#1C1917"}
                        onChange={(c) => updateElement(selectedEl.id, { color: c })}
                        size="sm"
                      />
                    </>
                  )}
                  {selectedEl.type === "shape" && (
                    <ColorSwatchPicker
                      label="Fill"
                      options={SLIDE_SHAPE_SWATCHES}
                      value={selectedEl.fill || "#FDF2F2"}
                      onChange={(c) => updateElement(selectedEl.id, { fill: c })}
                      size="sm"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      updateCurrentSlide((s) => ({
                        ...s,
                        elements: s.elements.filter((el) => el.id !== selectedEl.id),
                      }));
                      setSelectedElId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F3C6C8] bg-[#FDF2F2] px-2 py-1 font-semibold text-[#B81D24]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Item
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
                    w: 50,
                    h: 18,
                    content: "",
                    fontSize: 22,
                    fontWeight: "semibold",
                    align: "left",
                    color: "#1C1917",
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
                    shapeKind: "rounded",
                    x: 20,
                    y: 25,
                    w: 32,
                    h: 30,
                    fill: "#FDF2F2",
                    stroke: "#F3C6C8",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Square className="h-3.5 w-3.5 text-[#B81D24]" /> Card Shape
              </button>
              <button
                type="button"
                onClick={() =>
                  insertElement({
                    id: uid("el"),
                    type: "shape",
                    shapeKind: "circle",
                    x: 35,
                    y: 28,
                    w: 18,
                    h: 32,
                    fill: "#B81D24",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Circle className="h-3.5 w-3.5 text-[#B81D24]" /> Circle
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
                    w: 30,
                    h: 1,
                    fill: "#B81D24",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Minus className="h-3.5 w-3.5 text-[#B81D24]" /> Accent Line
              </button>
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[#B81D24]" /> Image
              </button>
            </>
          )}

          {ribbonTab === "design" && (
            <>
              <span className="font-semibold text-[#78716C]">Deck Theme:</span>
              {SLIDE_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTheme(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                    data.theme === t.id
                      ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                      : "border-[#E6DEDE] bg-white text-[#292524]"
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: t.bg }}
                  />
                  {t.name}
                </button>
              ))}
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <ColorSwatchPicker
                label="Slide Fill"
                options={SLIDE_BG_SWATCHES}
                value={currentSlide?.background || "#FFFFFF"}
                onChange={(bg) => updateCurrentSlide((s) => ({ ...s, background: bg }))}
                size="sm"
              />
              <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(currentSlide?.accentBar)}
                  onChange={(e) =>
                    updateCurrentSlide((s) => ({ ...s, accentBar: e.target.checked }))
                  }
                  className="accent-[#B81D24]"
                />
                Top Crimson Accent Bar
              </label>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={() => {
                  onChange(createBlankSlideDeckData());
                  onRename("Untitled Presentation");
                  setActiveIndex(0);
                  setSelectedElId(null);
                  flash("Started a blank presentation");
                }}
                className="rounded-lg border border-[#F4D5A6] bg-[#FEF7EC] px-2 py-1 text-[11px] font-semibold text-[#78350F] hover:border-[#B45309]"
              >
                Blank Deck
              </button>
              <select
                defaultValue=""
                aria-label="Load slide template"
                onChange={(e) => {
                  const chosen = SLIDE_TEMPLATES.find((t) => t.id === e.target.value);
                  e.target.value = "";
                  if (!chosen) return;
                  onChange(structuredClone(chosen.data));
                  onRename(chosen.name);
                  setActiveIndex(0);
                  setSelectedElId(null);
                  flash(
                    `Loaded "${chosen.name}" (${chosen.data.slides.length} ${
                      chosen.data.slides.length === 1 ? "slide" : "slides"
                    })`
                  );
                }}
                className="max-w-[230px] rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 text-[11px] font-semibold text-[#292524] outline-none hover:border-[#B45309] focus:border-[#B45309]"
              >
                <option value="" disabled>
                  Load Template (1–10 slides)...
                </option>
                {SLIDE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.data.slides.length}{" "}
                    {tpl.data.slides.length === 1 ? "slide" : "slides"})
                  </option>
                ))}
              </select>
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
                      ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                      : "border-[#E6DEDE] bg-white text-[#292524]"
                  }`}
                >
                  {tr}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Main Studio: Left Filmstrip + Center Stage + Bottom Notes (Supports Drag & Drop Import) */}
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
        {/* Slide Filmstrip */}
        <aside className="flex w-52 shrink-0 flex-col border-r border-[#E6DEDE] bg-white">
          <div className="flex items-center justify-between border-b border-[#F0EAEA] px-3 py-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
              {t("suite.slides")} ({data.slides.length})
            </span>
            <button
              type="button"
              onClick={() => handleAddSlide("title-content")}
              className="rounded-md bg-[#FDF2F2] p-1 text-[#B81D24] hover:bg-[#FAE3E4]"
              title="Add slide"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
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
                      ? "border-[#B81D24] bg-[#FDF2F2]"
                      : "border-[#EAE2E2] bg-[#FAF8F8] hover:border-[#D4C8C8]"
                  }`}
                >
                  <div
                    dir="ltr"
                    className="relative aspect-video w-full overflow-hidden rounded-md border border-[#E2DADA] shadow-2xs"
                    style={{ backgroundColor: slide.background }}
                  >
                    {slide.accentBar && <div className="absolute inset-x-0 top-0 h-1 bg-[#B81D24]" />}
                    {slide.elements.map((el) => (
                      <div
                        key={el.id}
                        className="pointer-events-none absolute overflow-hidden"
                        style={{
                          left: `${el.x}%`,
                          top: `${el.y}%`,
                          width: `${el.w}%`,
                          height: `${el.h}%`,
                        }}
                      >
                        {renderElementStatic(el, 0.2, true)}
                      </div>
                    ))}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    <span className={`font-bold ${active ? "text-[#96161C]" : "text-[#57534E]"}`}>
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

        {/* Center Interactive Stage + Speaker Notes */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            className="flex flex-1 items-center justify-center overflow-auto p-6"
            onMouseMove={handleStageMouseMove}
            onMouseUp={() => setDragState(null)}
            onMouseLeave={() => setDragState(null)}
          >
            {currentSlide && (
              <div
                ref={stageRef}
                dir="ltr"
                onMouseDown={(e) => {
                  if (e.target === stageRef.current) setSelectedElId(null);
                }}
                className="relative aspect-video w-full max-w-[920px] overflow-hidden rounded-lg shadow-xl ring-1 ring-[#DDD4D4]"
                style={{ backgroundColor: currentSlide.background }}
              >
                {currentSlide.accentBar && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-[#B81D24]" />
                )}

                {currentSlide.elements.map((el) => {
                  const selected = el.id === selectedElId;
                  const isEmptyText = el.type === "text" && !(el.content || "").trim();
                  return (
                    <div
                      key={el.id}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setSelectedElId(el.id);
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
                      className={`group absolute rounded-md transition-colors ${
                        selected
                          ? "ring-2 ring-[#B45309] z-20"
                          : isEmptyText
                          ? "border border-dashed border-[#D4C8C8] hover:border-[#B45309] z-10"
                          : "hover:ring-1 hover:ring-[#B45309]/40 z-10"
                      }`}
                      style={{
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        width: `${el.w}%`,
                        height: `${el.h}%`,
                      }}
                    >
                      {el.type === "text" ? (
                        <textarea
                          value={el.content || ""}
                          placeholder={el.placeholder || "Click to add text..."}
                          onMouseDown={(e) => {
                            if (selected) e.stopPropagation();
                          }}
                          onFocus={() => setSelectedElId(el.id)}
                          onChange={(e) => updateElement(el.id, { content: e.target.value })}
                          className="h-full w-full resize-none bg-transparent px-2 py-1 leading-snug outline-none placeholder:text-[#A8A29E]"
                          style={{
                            fontFamily: el.fontFamily ? formatFontStack(el.fontFamily) : undefined,
                            fontSize: `${el.fontSize || 20}px`,
                            fontWeight:
                              el.fontWeight === "bold"
                                ? 700
                                : el.fontWeight === "semibold"
                                ? 600
                                : 400,
                            textAlign: el.align || "left",
                            color: el.color || "#1C1917",
                          }}
                        />
                      ) : (
                        renderElementStatic(el, 1)
                      )}

                      {selected && (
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
                          className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border-2 border-white bg-[#B81D24] shadow"
                          title="Drag to resize"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Speaker Notes Strip */}
          <div className="border-t border-[#E6DEDE] bg-white px-5 py-2.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
              <span>Speaker Notes · Slide {safeIdx + 1}</span>
              {statusNotice && (
                <span className="rounded-full bg-[#FDF2F2] px-2.5 py-0.5 normal-case font-semibold text-[#96161C]">
                  {statusNotice}
                </span>
              )}
            </div>
            <textarea
              rows={2}
              value={currentSlide?.notes || ""}
              onChange={(e) => updateCurrentSlide((s) => ({ ...s, notes: e.target.value }))}
              placeholder="Add presenter talking points for this slide..."
              className="mt-1 w-full resize-none bg-transparent text-xs text-[#292524] outline-none placeholder:text-[#9A918E]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
