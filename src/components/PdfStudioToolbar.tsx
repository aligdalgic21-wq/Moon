import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Highlighter,
  MessageSquarePlus,
  MoreHorizontal,
  MousePointer2,
  Redo2,
  Settings2,
  Shapes,
  Sparkles,
  Square,
  Stamp,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  buildPressureRibbonPath,
  buildSmoothStrokePath,
  getEffectiveStrokeWidth,
  type PenStyle,
  type SnappedShapeKind,
} from "../utils/stylusInk";
import {
  ColorGridPicker,
  DEFAULT_MARKER_QUICK_COLORS,
  DEFAULT_QUICK_INK_COLORS,
  isLightHex,
} from "./ColorGridPicker";
import { FontSizeControl } from "./FontSizeControl";
import { useI18n } from "../i18n";

export type PdfTool =
  | "select"
  | "text"
  | "shape"
  | "highlight"
  | "redact"
  | "draw"
  | "eraser"
  | "stamp"
  | "note";

export type ActivePenInstrument = "pen" | "pencil" | "marker" | "fountain";
export type EraserMode = "stroke" | "partial";

export interface PdfGestureConfig {
  palmRejection: boolean;
  holdShape: boolean;
  touchUndoRedo: boolean;
  quickRadial: boolean;
  barrelToggle: boolean;
}

export interface InstrumentPrefs {
  color: string;
  strokeWidth: number;
  opacity: number;
}

interface PdfStudioToolbarProps {
  tool: PdfTool;
  penStyle: ActivePenInstrument;
  activeShapeKind: SnappedShapeKind;
  instrumentPrefs: Record<ActivePenInstrument, InstrumentPrefs>;
  textColor: string;
  fontSize: number;
  eraserMode: EraserMode;
  eraserSize: number;
  stampText: string;
  stampOptions: string[];
  canUndo: boolean;
  canRedo: boolean;
  hasPageMarkups: boolean;
  customColors: string[];
  gestureConfig: PdfGestureConfig;
  onSelectInstrument: (style: ActivePenInstrument) => void;
  onSelectShapeKind: (kind: SnappedShapeKind) => void;
  onUpdateInstrumentPref: (
    style: ActivePenInstrument,
    patch: Partial<InstrumentPrefs>
  ) => void;
  onSelectTool: (tool: PdfTool) => void;
  onChangeTextColor: (hex: string) => void;
  onChangeFontSize: (size: number) => void;
  onChangeEraserMode: (mode: EraserMode) => void;
  onChangeEraserSize: (size: number) => void;
  onChangeStampText: (text: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
  onAddCustomColor: (hex: string) => void;
  onRemoveCustomColor: (hex: string) => void;
  onChangeGestureConfig: (patch: Partial<PdfGestureConfig>) => void;
}

type PopoverKind =
  | null
  | "pen"
  | "pencil"
  | "marker"
  | "fountain"
  | "eraser"
  | "text"
  | "shape"
  | "more"
  | "settings";

const SHAPE_GALLERY: Array<{ id: SnappedShapeKind; label: string; svgPath: string }> = [
  { id: "line", label: "Line", svgPath: "M4 18 L20 6" },
  { id: "arrow", label: "Arrow", svgPath: "M4 18 L19 6 M13 6 L19 6 L19 12" },
  { id: "double-arrow", label: "2-Way", svgPath: "M4 12 L20 12 M8 8 L4 12 L8 16 M16 8 L20 12 L16 16" },
  { id: "rectangle", label: "Rect", svgPath: "M4 7 H20 V17 H4 Z" },
  { id: "rounded-rect", label: "Rounded", svgPath: "M7 6 H17 Q20 6 20 9 V15 Q20 18 17 18 H7 Q4 18 4 15 V9 Q4 6 7 6 Z" },
  { id: "square", label: "Square", svgPath: "M6 6 H18 V18 H6 Z" },
  { id: "circle", label: "Circle", svgPath: "M12 4 A8 8 0 1 0 12 20 A8 8 0 1 0 12 4 Z" },
  { id: "ellipse", label: "Oval", svgPath: "M12 6 A9 6 0 1 0 12 18 A9 6 0 1 0 12 6 Z" },
  { id: "triangle", label: "Triangle", svgPath: "M12 4 L20 19 H4 Z" },
  { id: "right-triangle", label: "Right Tri", svgPath: "M5 5 V19 H19 Z" },
  { id: "diamond", label: "Diamond", svgPath: "M12 3 L20 12 L12 21 L4 12 Z" },
  { id: "parallelogram", label: "Parallelo", svgPath: "M8 6 H20 L16 18 H4 Z" },
  { id: "pentagon", label: "Pentagon", svgPath: "M12 3 L20 9 L17 19 H7 L4 9 Z" },
  { id: "hexagon", label: "Hexagon", svgPath: "M7 4 H17 L21 12 L17 20 H7 L3 12 Z" },
  { id: "star", label: "Star", svgPath: "M12 3 L14.7 8.8 L21 9.5 L16.2 13.8 L17.5 20 L12 16.8 L6.5 20 L7.8 13.8 L3 9.5 L9.3 8.8 Z" },
  { id: "heart", label: "Heart", svgPath: "M12 19 C12 19 4 14 4 8.5 C4 6 6 4.5 8.2 4.5 C9.8 4.5 11.2 5.4 12 6.8 C12.8 5.4 14.2 4.5 15.8 4.5 C18 4.5 20 6 20 8.5 C20 14 12 19 12 19 Z" },
  { id: "elbow", label: "L-Angle", svgPath: "M5 6 H17 V18" },
  { id: "check", label: "Check", svgPath: "M4 13 L9.5 18.5 L20 6" },
];

const STROKE_PRESETS = [1.5, 2.6, 4, 6, 9, 13];

/* -------- Studio Instrument Vector Icons -------- */

const NormalPenIcon: React.FC<{ inkColor: string; active: boolean }> = ({ inkColor, active }) => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
    {/* Pen barrel */}
    <path
      d="M7.5 21L9 10.5L12 4.5L15 10.5L16.5 21"
      stroke={active ? "#1C1917" : "#44403C"}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={active ? "#FFFFFF" : "#FAF8F8"}
    />
    {/* Colored ink tip */}
    <path d="M10.4 7.8L12 4.3L13.6 7.8Z" fill={inkColor} />
    {/* Grip color band */}
    <rect x="8.6" y="13.5" width="6.8" height="3.2" rx="1" fill={inkColor} />
  </svg>
);

const ColorPencilIcon: React.FC<{ inkColor: string; active: boolean }> = ({ inkColor, active }) => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
    {/* Wood sharpened cone */}
    <path
      d="M8.5 10.2L12 3.5L15.5 10.2Z"
      fill="#F3DEC0"
      stroke={active ? "#1C1917" : "#57534E"}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* Colored pencil lead tip */}
    <path d="M10.7 6L12 3.5L13.3 6Z" fill={inkColor} />
    {/* Hexagonal colored pencil body */}
    <path
      d="M8.5 10.2H15.5V21H8.5V10.2Z"
      fill={inkColor}
      fillOpacity="0.88"
      stroke={active ? "#1C1917" : "#44403C"}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {/* Fluted wood facet lines */}
    <line x1="10.8" y1="10.2" x2="10.8" y2="21" stroke="white" strokeOpacity="0.45" strokeWidth="1" />
    <line x1="13.2" y1="10.2" x2="13.2" y2="21" stroke="black" strokeOpacity="0.18" strokeWidth="1" />
  </svg>
);

const MarkerIcon: React.FC<{ inkColor: string; active: boolean }> = ({ inkColor, active }) => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
    {/* Chisel highlighter felt tip */}
    <path
      d="M9.5 8.5L10.2 4.8L14.5 3.6L14.5 8.5Z"
      fill={inkColor}
      stroke={active ? "#1C1917" : "#57534E"}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    {/* Broad marker collar */}
    <path
      d="M7.5 11.5L9.2 8.5H14.8L16.5 11.5V21H7.5V11.5Z"
      fill={active ? "#FFFFFF" : "#FAF8F8"}
      stroke={active ? "#1C1917" : "#44403C"}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {/* Translucent color strip on barrel */}
    <rect x="8.8" y="13" width="6.4" height="5.2" rx="1" fill={inkColor} fillOpacity="0.72" />
  </svg>
);

const FountainPenIcon: React.FC<{ inkColor: string; active: boolean }> = ({ inkColor, active }) => (
  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
    {/* Calligraphic split metal nib */}
    <path
      d="M12 3.2L15.6 9.8L14.3 13.4H9.7L8.4 9.8L12 3.2Z"
      fill={active ? "#FFFFFF" : "#F5F2F0"}
      stroke={active ? "#1C1917" : "#44403C"}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {/* Nib slit & breather hole */}
    <line x1="12" y1="3.6" x2="12" y2="9.2" stroke={inkColor} strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="12" cy="9.7" r="1.2" fill={inkColor} />
    {/* Fountain body */}
    <path
      d="M9 13.4H15L15.8 21H8.2L9 13.4Z"
      fill={inkColor}
      stroke={active ? "#1C1917" : "#44403C"}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    {/* Gold collar band */}
    <line x1="9" y1="15.2" x2="15" y2="15.2" stroke="#F59E0B" strokeWidth="1.6" />
  </svg>
);

const EraserIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none">
    <path
      d="M7.2 14.4L14.6 7C15.5 6.1 17 6.1 17.9 7L20.1 9.2C21 10.1 21 11.6 20.1 12.5L13.6 19H8.6L7.2 17.6C6.3 16.7 6.3 15.3 7.2 14.4Z"
      fill="#F9A8D4"
      fillOpacity={active ? "0.95" : "0.72"}
      stroke={active ? "#1C1917" : "#44403C"}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="M11.6 10L16.7 15.1L13.6 19H8.6L7.2 17.6C6.3 16.7 6.3 15.3 7.2 14.4L11.6 10Z"
      fill="#FFFFFF"
      stroke={active ? "#1C1917" : "#44403C"}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <line x1="4.5" y1="19.2" x2="19.5" y2="19.2" stroke={active ? "#1C1917" : "#78716C"} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

const TextToolIcon: React.FC<{ color: string; active: boolean }> = ({ color, active }) => (
  <div className="relative flex h-[22px] w-[22px] items-center justify-center">
    <span
      className="font-serif text-[19px] font-bold leading-none"
      style={{ color: active ? "#1C1917" : "#44403C" }}
    >
      T
    </span>
    <span
      className="absolute bottom-0.5 h-[3px] w-4 rounded-full"
      style={{ backgroundColor: color }}
    />
  </div>
);

/* Live preview wave inside instrument popover */
const PREVIEW_WAVE_PTS = [
  { x: 0.08, y: 0.62, p: 0.28 },
  { x: 0.18, y: 0.34, p: 0.56 },
  { x: 0.31, y: 0.28, p: 0.78 },
  { x: 0.44, y: 0.68, p: 0.92 },
  { x: 0.58, y: 0.72, p: 0.68 },
  { x: 0.72, y: 0.32, p: 0.48 },
  { x: 0.84, y: 0.44, p: 0.65 },
  { x: 0.93, y: 0.54, p: 0.3 },
];

const StrokePreviewBanner: React.FC<{
  style: ActivePenInstrument;
  pref: InstrumentPrefs;
}> = ({ style, pref }) => {
  const w = 264;
  const h = 44;
  const effW = getEffectiveStrokeWidth(pref.strokeWidth, style);
  const pathD =
    style === "fountain" || style === "pencil"
      ? buildPressureRibbonPath(PREVIEW_WAVE_PTS, w, h, effW, style as PenStyle)
      : buildSmoothStrokePath(PREVIEW_WAVE_PTS, w, h);

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#EAE2E2] bg-[#FCFBF9]">
      {/* Subtle ruled notebook guide lines */}
      <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-[#EFE9E4]" />
      <svg
        viewBox={`0 0 ${w} ${h}`}
        shapeRendering="geometricPrecision"
        className="block h-11 w-full"
      >
        <defs>
          <filter id="moon-preview-pencil" x="-6%" y="-6%" width="112%" height="112%">
            <feTurbulence type="fractalNoise" baseFrequency="1.7" numOctaves="3" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.7" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        {style === "fountain" ? (
          <path d={pathD} fill={pref.color} opacity={pref.opacity} />
        ) : style === "pencil" ? (
          <path
            d={pathD}
            fill={pref.color}
            opacity={pref.opacity}
            filter="url(#moon-preview-pencil)"
          />
        ) : (
          <path
            d={pathD}
            fill="none"
            stroke={pref.color}
            strokeWidth={effW}
            strokeOpacity={pref.opacity}
            strokeLinecap={style === "marker" ? "square" : "round"}
            strokeLinejoin="round"
            style={style === "marker" ? { mixBlendMode: "multiply" } : undefined}
          />
        )}
      </svg>
    </div>
  );
};

export const PdfStudioToolbar: React.FC<PdfStudioToolbarProps> = ({
  tool,
  penStyle,
  activeShapeKind,
  instrumentPrefs,
  textColor,
  fontSize,
  eraserMode,
  eraserSize,
  stampText,
  stampOptions,
  canUndo,
  canRedo,
  hasPageMarkups,
  customColors,
  gestureConfig,
  onSelectInstrument,
  onSelectShapeKind,
  onUpdateInstrumentPref,
  onSelectTool,
  onChangeTextColor,
  onChangeFontSize,
  onChangeEraserMode,
  onChangeEraserSize,
  onChangeStampText,
  onUndo,
  onRedo,
  onClearPage,
  onAddCustomColor,
  onRemoveCustomColor,
  onChangeGestureConfig,
}) => {
  const { t } = useI18n();
  const [openPopover, setOpenPopover] = useState<PopoverKind>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const blurFocusedButton = () => {
    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement && activeEl.tagName === "BUTTON") {
      activeEl.blur();
    }
  };

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleOutsidePenMove = (e: PointerEvent) => {
      if (
        e.pointerType === "pen" &&
        ((e.buttons & 1) !== 0 || (e.buttons & 32) !== 0 || e.pressure > 0.001) &&
        rootRef.current &&
        !rootRef.current.contains(e.target as Node)
      ) {
        setOpenPopover(null);
      }
    };
    window.addEventListener("pointerdown", handleOutside);
    window.addEventListener("pointermove", handleOutsidePenMove);
    return () => {
      window.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("pointermove", handleOutsidePenMove);
    };
  }, [openPopover]);

  const instruments: Array<{
    id: ActivePenInstrument;
    label: string;
    subtitle: string;
  }> = [
    { id: "pen", label: t("toolbar.pen"), subtitle: t("toolbar.penSub") },
    { id: "pencil", label: t("toolbar.pencil"), subtitle: t("toolbar.pencilSub") },
    { id: "marker", label: t("toolbar.marker"), subtitle: t("toolbar.markerSub") },
    { id: "fountain", label: t("toolbar.fountain"), subtitle: t("toolbar.fountainSub") },
  ];

  const handleInstrumentClick = (id: ActivePenInstrument) => {
    blurFocusedButton();
    const isAlreadyActive = tool === "draw" && penStyle === id;
    if (isAlreadyActive) {
      setOpenPopover((cur) => (cur === id ? null : id));
    } else {
      onSelectInstrument(id);
      setOpenPopover(null);
    }
  };

  const activeColorDot =
    tool === "draw"
      ? instrumentPrefs[penStyle].color
      : tool === "text" || tool === "highlight" || tool === "note" || tool === "stamp"
      ? textColor
      : instrumentPrefs[penStyle].color;

  const openActiveColorPopover = () => {
    if (tool === "draw") {
      setOpenPopover((cur) => (cur === penStyle ? null : penStyle));
    } else if (tool === "shape") {
      setOpenPopover((cur) => (cur === "shape" ? null : "shape"));
    } else if (tool === "text") {
      setOpenPopover((cur) => (cur === "text" ? null : "text"));
    } else {
      setOpenPopover((cur) => (cur === "text" ? null : "text"));
    }
  };

  const isMoreToolActive =
    tool === "highlight" || tool === "note" || tool === "redact" || tool === "stamp";

  return (
    <div
      ref={rootRef}
      data-studio-toolbar="true"
      className="relative z-30 flex w-full shrink-0 items-center justify-center border-b border-[#E6DEDE] bg-[#FAF8F8] px-3 py-1"
    >
      {/* Docked Moon Studio Ink & Markup Ribbon */}
      <div className="no-scrollbar flex w-full flex-nowrap items-center justify-start gap-0.5 overflow-x-auto touch-manipulation sm:w-auto sm:flex-wrap sm:justify-center sm:overflow-visible [&>*]:shrink-0">
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 pr-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title={`${t("toolbar.undo")} (Ctrl+Z)`}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#44403C] transition hover:bg-[#F5F0F0] hover:text-[#1C1917] disabled:opacity-30"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title={`${t("toolbar.redo")} (Ctrl+Shift+Z)`}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#44403C] transition hover:bg-[#F5F0F0] hover:text-[#1C1917] disabled:opacity-30"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-1 h-6 w-px bg-[#E8E0E0]" />

        {/* 4 Core Writing Instruments: Normal Pen -> Color Pencil -> Marker -> Fountain Pen */}
        <div className="flex items-center gap-1">
          {instruments.map((inst) => {
            const active = tool === "draw" && penStyle === inst.id;
            const pref = instrumentPrefs[inst.id];
            return (
              <button
                key={inst.id}
                type="button"
                onClick={() => handleInstrumentClick(inst.id)}
                title={`${inst.label} — tap again for colors & thickness`}
                className={`group relative flex h-9 flex-col items-center justify-center rounded-lg px-2.5 transition-all ${
                  active
                    ? "bg-[#FDF2F2] ring-1 ring-[#F3C6C8] shadow-2xs"
                    : "hover:bg-white"
                }`}
              >
                <div
                  className={`transition-transform duration-150 ${
                    active ? "-translate-y-0.5 scale-105" : "group-hover:-translate-y-0.5"
                  }`}
                >
                  {inst.id === "pen" && <NormalPenIcon inkColor={pref.color} active={active} />}
                  {inst.id === "pencil" && <ColorPencilIcon inkColor={pref.color} active={active} />}
                  {inst.id === "marker" && <MarkerIcon inkColor={pref.color} active={active} />}
                  {inst.id === "fountain" && <FountainPenIcon inkColor={pref.color} active={active} />}
                </div>
                <span
                  className="mt-0.5 h-1 w-4 rounded-full transition-opacity"
                  style={{
                    backgroundColor: pref.color,
                    opacity: active ? 1 : 0.45,
                  }}
                />
              </button>
            );
          })}

          {/* Eraser */}
          <button
            type="button"
            onClick={() => {
              blurFocusedButton();
              if (tool === "eraser") {
                setOpenPopover((cur) => (cur === "eraser" ? null : "eraser"));
              } else {
                onSelectTool("eraser");
                setOpenPopover(null);
              }
            }}
            title={t("toolbar.eraser")}
            className={`group relative flex h-9 flex-col items-center justify-center rounded-lg px-2.5 transition-all ${
              tool === "eraser"
                ? "bg-[#FDF2F2] ring-1 ring-[#F3C6C8] shadow-2xs"
                : "hover:bg-white"
            }`}
          >
            <div className={tool === "eraser" ? "-translate-y-0.5 scale-105 transition-transform" : "transition-transform group-hover:-translate-y-0.5"}>
              <EraserIcon active={tool === "eraser"} />
            </div>
            <span
              className={`mt-0.5 h-1 w-4 rounded-full ${
                tool === "eraser" ? "bg-[#EC4899]" : "bg-transparent"
              }`}
            />
          </button>

          {/* Text Tool */}
          <button
            type="button"
            onClick={() => {
              blurFocusedButton();
              if (tool === "text") {
                setOpenPopover((cur) => (cur === "text" ? null : "text"));
              } else {
                onSelectTool("text");
                setOpenPopover(null);
              }
            }}
            title={t("toolbar.text")}
            className={`group relative flex h-9 flex-col items-center justify-center rounded-lg px-2.5 transition-all ${
              tool === "text"
                ? "bg-[#FDF2F2] ring-1 ring-[#F3C6C8] shadow-2xs"
                : "hover:bg-white"
            }`}
          >
            <TextToolIcon color={textColor} active={tool === "text"} />
            <span
              className={`mt-0.5 h-1 w-4 rounded-full ${
                tool === "text" ? "bg-[#1C1917]" : "bg-transparent"
              }`}
            />
          </button>

          {/* Direct Shapes Tool (18 Geometric Shapes + Hold-to-Snap!) */}
          <button
            type="button"
            onClick={() => {
              blurFocusedButton();
              if (tool === "shape") {
                setOpenPopover((cur) => (cur === "shape" ? null : "shape"));
              } else {
                onSelectTool("shape");
                setOpenPopover("shape");
              }
            }}
            title={t("toolbar.shapes")}
            className={`group relative flex h-9 flex-col items-center justify-center rounded-lg px-2.5 transition-all ${
              tool === "shape"
                ? "bg-[#FDF2F2] text-[#96161C] ring-1 ring-[#F3C6C8] shadow-2xs"
                : "text-[#44403C] hover:bg-white hover:text-[#1C1917]"
            }`}
          >
            <Shapes className="h-[19px] w-[19px]" />
            <span
              className="mt-0.5 h-1 w-4 rounded-full"
              style={{
                backgroundColor: tool === "shape" ? instrumentPrefs[penStyle].color : "transparent",
              }}
            />
          </button>

          {/* Select / Move Annotations */}
          <button
            type="button"
            onClick={() => {
              blurFocusedButton();
              onSelectTool("select");
              setOpenPopover(null);
            }}
            title={t("toolbar.select")}
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-all ${
              tool === "select"
                ? "bg-[#1C1917] text-white shadow-2xs"
                : "text-[#44403C] hover:bg-white hover:text-[#1C1917]"
            }`}
          >
            <MousePointer2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-1 h-6 w-px bg-[#E8E0E0]" />

        {/* Live Color Wheel & Active Pigment Button */}
        <button
          type="button"
          onClick={openActiveColorPopover}
          title="Colors & Stroke Options (120+ colors)"
          className="flex h-9 items-center gap-1.5 rounded-xl border border-[#EAE2E2] bg-[#FAF8F8] px-2 transition hover:border-[#1C1917]"
        >
          <span
            className="h-5 w-5 rounded-full border border-black/20 shadow-xs"
            style={{ backgroundColor: activeColorDot }}
          />
          <span
            className="h-3.5 w-3.5 rounded-full border border-black/15"
            style={{
              background:
                "conic-gradient(#EF4444, #F59E0B, #EAB308, #22C55E, #06B6D4, #3B82F6, #8B5CF6, #EC4899, #EF4444)",
            }}
          />
        </button>

        {/* More PDF Markup Tools (Highlight Box, Sticky Note, Redact, Stamp) */}
        <button
          type="button"
          onClick={() => setOpenPopover((cur) => (cur === "more" ? null : "more"))}
          title={t("toolbar.moreTools")}
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            openPopover === "more" || isMoreToolActive
              ? "bg-[#FDF2F2] text-[#B81D24] ring-1 ring-[#F3C6C8]"
              : "text-[#44403C] hover:bg-[#F5F0F0] hover:text-[#1C1917]"
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {/* Pencil Gestures & Input Settings Gear */}
        <button
          type="button"
          onClick={() => setOpenPopover((cur) => (cur === "settings" ? null : "settings"))}
          title={t("toolbar.stylusSettings")}
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            openPopover === "settings"
              ? "bg-[#1C1917] text-white"
              : "text-[#57534E] hover:bg-[#F5F0F0] hover:text-[#1C1917]"
          }`}
        >
          <Settings2 className="h-4 w-4" />
        </button>
      </div>

      {/* ==================== POPOVERS ==================== */}

      {/* 1. Writing Instrument Popover (Normal Pen / Color Pencil / Marker / Fountain Pen) */}
      {(openPopover === "pen" ||
        openPopover === "pencil" ||
        openPopover === "marker" ||
        openPopover === "fountain") && (() => {
        const instId = openPopover;
        const instMeta = instruments.find((i) => i.id === instId)!;
        const pref = instrumentPrefs[instId];
        return (
          <div className="absolute left-1/2 top-full z-50 mt-1.5 w-[312px] max-w-[calc(100vw-16px)] -translate-x-1/2 rounded-2xl border border-[#DFD5D5] bg-white p-3.5 shadow-[0_18px_40px_-10px_rgba(28,25,23,0.24)]">
            <div className="mb-2.5 flex items-center justify-between">
              <div>
                <div className="text-xs font-extrabold text-[#1C1917]">{instMeta.label}</div>
                <div className="text-[10px] font-medium text-[#78716C]">{instMeta.subtitle}</div>
              </div>
              <span className="rounded-full bg-[#FAF6F6] px-2 py-0.5 font-mono-code text-[10px] font-bold text-[#44403C]">
                {pref.strokeWidth.toFixed(1)}px
              </span>
            </div>

            {/* Live Rendered Ink Wave Preview */}
            <StrokePreviewBanner style={instId} pref={pref} />

            {/* Stroke Thickness Dots + Fine Slider */}
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-1 rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] px-2 py-1.5">
                {STROKE_PRESETS.map((sz) => {
                  const selected = Math.abs(pref.strokeWidth - sz) < 0.35;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdateInstrumentPref(instId, { strokeWidth: sz })}
                      title={`${sz}px`}
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
                        selected
                          ? "bg-white ring-2 ring-[#1C1917] shadow-xs"
                          : "hover:bg-white/80"
                      }`}
                    >
                      <span
                        className="rounded-full"
                        style={{
                          width: Math.min(18, Math.max(4, sz + 2.5)),
                          height: Math.min(18, Math.max(4, sz + 2.5)),
                          backgroundColor: pref.color,
                          border: isLightHex(pref.color) ? "1px solid rgba(0,0,0,0.2)" : undefined,
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 px-0.5">
                <span className="w-11 text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                  {t("toolbar.size")}
                </span>
                <input
                  type="range"
                  min={1}
                  max={18}
                  step={0.5}
                  value={pref.strokeWidth}
                  onChange={(e) =>
                    onUpdateInstrumentPref(instId, { strokeWidth: Number(e.target.value) })
                  }
                  className="h-1.5 flex-1 cursor-pointer accent-[#B81D24]"
                />
                <span className="w-8 text-right font-mono-code text-[10px] font-semibold text-[#57534E]">
                  {pref.strokeWidth}
                </span>
              </div>

              <div className="flex items-center gap-2.5 px-0.5">
                <span className="w-11 text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                  {t("toolbar.opacity")}
                </span>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={pref.opacity}
                  onChange={(e) =>
                    onUpdateInstrumentPref(instId, { opacity: Number(e.target.value) })
                  }
                  className="h-1.5 flex-1 cursor-pointer accent-[#B81D24]"
                />
                <span className="w-8 text-right font-mono-code text-[10px] font-semibold text-[#57534E]">
                  {Math.round(pref.opacity * 100)}%
                </span>
              </div>
            </div>

            <div className="my-3 h-px bg-[#F0EAEA]" />

            {/* 120-Color Full Spectrum Grid */}
            <ColorGridPicker
              value={pref.color}
              onChange={(hex) => onUpdateInstrumentPref(instId, { color: hex })}
              quickColors={
                instId === "marker" ? DEFAULT_MARKER_QUICK_COLORS : DEFAULT_QUICK_INK_COLORS
              }
              customColors={customColors}
              onAddCustomColor={onAddCustomColor}
              onRemoveCustomColor={onRemoveCustomColor}
            />
          </div>
        );
      })()}

      {/* 2. Eraser Popover */}
      {openPopover === "eraser" && (
        <div className="absolute left-1/2 top-full z-50 mt-1.5 w-[264px] max-w-[calc(100vw-16px)] -translate-x-1/2 rounded-2xl border border-[#DFD5D5] bg-white p-3.5 shadow-[0_18px_40px_-10px_rgba(28,25,23,0.24)] space-y-3">
          <div className="text-xs font-extrabold text-[#1C1917]">{t("toolbar.eraserOptions")}</div>

          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#FAF6F6] p-1">
            <button
              type="button"
              onClick={() => onChangeEraserMode("stroke")}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                eraserMode === "stroke"
                  ? "bg-white text-[#1C1917] shadow-xs"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              {t("toolbar.wholeStroke")}
            </button>
            <button
              type="button"
              onClick={() => onChangeEraserMode("partial")}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                eraserMode === "partial"
                  ? "bg-white text-[#1C1917] shadow-xs"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              {t("toolbar.partialEraser")}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
              <span>{t("toolbar.size")}</span>
              <span className="font-mono-code text-[#44403C]">{eraserSize}px</span>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] px-3 py-1.5">
              {[10, 18, 28, 42].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChangeEraserSize(sz)}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                    eraserSize === sz
                      ? "bg-white ring-2 ring-[#B81D24] shadow-xs"
                      : "hover:bg-white"
                  }`}
                >
                  <span
                    className="rounded-full border border-[#B81D24]/60 bg-[#FDF2F2]"
                    style={{
                      width: Math.min(22, Math.max(8, sz * 0.5)),
                      height: Math.min(22, Math.max(8, sz * 0.5)),
                    }}
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={!hasPageMarkups}
            onClick={() => {
              onClearPage();
              setOpenPopover(null);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#F3C6C8] bg-[#FDF2F2] px-3 py-2 text-xs font-bold text-[#96161C] transition hover:bg-[#FAE3E4] disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t("toolbar.clearPage")}
          </button>
        </div>
      )}

      {/* 3. Text Tool Popover (Size + 120-Color Spectrum Grid) */}
      {openPopover === "text" && (
        <div className="absolute left-1/2 top-full z-50 mt-1.5 w-[312px] max-w-[calc(100vw-16px)] -translate-x-1/2 rounded-2xl border border-[#DFD5D5] bg-white p-3.5 shadow-[0_18px_40px_-10px_rgba(28,25,23,0.24)] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-extrabold text-[#1C1917]">{t("toolbar.textOptions")}</div>
              <div className="text-[10px] font-medium text-[#78716C]">
                Tap the PDF to place or style selected text
              </div>
            </div>
            <FontSizeControl
              value={fontSize}
              onChange={onChangeFontSize}
              min={6}
              max={100}
              compact
            />
          </div>

          <div className="h-px bg-[#F0EAEA]" />

          <ColorGridPicker
            value={textColor}
            onChange={onChangeTextColor}
            quickColors={DEFAULT_QUICK_INK_COLORS}
            customColors={customColors}
            onAddCustomColor={onAddCustomColor}
            onRemoveCustomColor={onRemoveCustomColor}
          />
        </div>
      )}

      {/* 3b. Direct 18-Shape Studio Popover */}
      {openPopover === "shape" && (
        <div className="absolute left-1/2 top-full z-50 mt-1.5 w-[312px] max-w-[calc(100vw-16px)] -translate-x-1/2 rounded-2xl border border-[#DFD5D5] bg-white p-3.5 shadow-[0_18px_40px_-10px_rgba(28,25,23,0.24)] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-extrabold text-[#1C1917]">{t("toolbar.shapes")}</div>
              <div className="text-[10px] font-medium text-[#78716C]">
                Drag on canvas to place, or draw &amp; hold with any pen
              </div>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1">
            {SHAPE_GALLERY.map((sh) => {
              const active = activeShapeKind === sh.id;
              return (
                <button
                  key={sh.id}
                  type="button"
                  title={sh.label}
                  onClick={() => {
                    blurFocusedButton();
                    onSelectShapeKind(sh.id);
                    onSelectTool("shape");
                    setOpenPopover(null);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border p-1.5 transition ${
                    active
                      ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                      : "border-[#EFE9E9] bg-[#FAF8F8] text-[#44403C] hover:border-[#D9C8C8] hover:bg-white"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
                    <path
                      d={sh.svgPath}
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="mt-0.5 max-w-full truncate text-[8.5px] font-semibold">
                    {sh.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Stroke Width for Shapes */}
          <div className="flex items-center gap-2 rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] px-2 py-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
              Width
            </span>
            <div className="flex flex-1 items-center justify-between">
              {STROKE_PRESETS.map((sz) => {
                const selected = Math.abs(instrumentPrefs[penStyle].strokeWidth - sz) < 0.35;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onUpdateInstrumentPref(penStyle, { strokeWidth: sz })}
                    className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
                      selected ? "bg-white ring-2 ring-[#B81D24] shadow-2xs" : "hover:bg-white"
                    }`}
                  >
                    <span
                      className="rounded-full"
                      style={{
                        width: Math.min(15, Math.max(4, sz + 2)),
                        height: Math.min(15, Math.max(4, sz + 2)),
                        backgroundColor: instrumentPrefs[penStyle].color,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <ColorGridPicker
            value={instrumentPrefs[penStyle].color}
            onChange={(hex) => onUpdateInstrumentPref(penStyle, { color: hex })}
            quickColors={DEFAULT_QUICK_INK_COLORS}
            customColors={customColors}
            onAddCustomColor={onAddCustomColor}
            onRemoveCustomColor={onRemoveCustomColor}
          />
        </div>
      )}

      {/* 4. More Markup Tools Popover */}
      {openPopover === "more" && (
        <div className="absolute left-1/2 top-full z-50 mt-1.5 w-[264px] max-w-[calc(100vw-16px)] -translate-x-1/2 rounded-2xl border border-[#DFD5D5] bg-white p-3 shadow-[0_18px_40px_-10px_rgba(28,25,23,0.24)] space-y-2">
          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
            {t("toolbar.moreTools")}
          </div>
          {(
            [
              {
                id: "highlight" as const,
                label: t("toolbar.highlightBox"),
                desc: "Drag translucent box over text",
                icon: Highlighter,
              },
              {
                id: "note" as const,
                label: t("toolbar.stickyNote"),
                desc: "Pin a review callout card",
                icon: MessageSquarePlus,
              },
              {
                id: "redact" as const,
                label: t("toolbar.redact"),
                desc: "Black out sensitive regions",
                icon: Square,
              },
              {
                id: "stamp" as const,
                label: t("toolbar.stamp"),
                desc: "Place approval / status stamp",
                icon: Stamp,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  blurFocusedButton();
                  onSelectTool(item.id);
                  if (item.id !== "stamp") setOpenPopover(null);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                  active
                    ? "bg-[#FDF2F2] text-[#96161C] ring-1 ring-[#F3C6C8]"
                    : "hover:bg-[#FAF6F6] text-[#1C1917]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">{item.label}</div>
                  <div className="text-[10px] text-[#78716C]">{item.desc}</div>
                </div>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}

          {tool === "stamp" && (
            <div className="rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] p-2">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                Stamp Label
              </div>
              <div className="flex flex-wrap gap-1">
                {stampOptions.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      onChangeStampText(st);
                      setOpenPopover(null);
                    }}
                    className={`rounded-md px-2 py-1 text-[10px] font-extrabold tracking-wide transition ${
                      stampText === st
                        ? "bg-[#B81D24] text-white"
                        : "bg-white text-[#57534E] ring-1 ring-[#E6DEDE] hover:text-[#1C1917]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-[#F0EAEA] pt-2">
            <button
              type="button"
              disabled={!hasPageMarkups}
              onClick={() => {
                onClearPage();
                setOpenPopover(null);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#B81D24] hover:bg-[#FDF2F2] disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("toolbar.clearPage")}
            </button>
          </div>
        </div>
      )}

      {/* 5. Pencil Gestures & Input Settings Popover */}
      {openPopover === "settings" && (
        <div className="absolute left-1/2 top-full z-50 mt-1.5 w-[328px] max-w-[calc(100vw-16px)] -translate-x-1/2 rounded-2xl border border-[#DFD5D5] bg-white p-4 shadow-[0_18px_40px_-10px_rgba(28,25,23,0.24)] space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDF2F2] text-[#B81D24]">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-[#1C1917]">
                {t("toolbar.stylusSettings")}
              </div>
              <div className="text-[10px] text-[#78716C]">
                {t("settings.stylusDesc")}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            {(
              [
                { key: "holdShape" as const, title: t("toolbar.holdShape") },
                { key: "touchUndoRedo" as const, title: t("toolbar.touchUndoRedo") },
                { key: "quickRadial" as const, title: t("toolbar.quickRadial") },
                { key: "barrelToggle" as const, title: t("toolbar.barrelToggle") },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] px-3 py-2 transition hover:border-[#D9C8C8]"
              >
                <div className="min-w-0 text-[11px] font-bold text-[#1C1917]">{item.title}</div>
                <input
                  type="checkbox"
                  checked={gestureConfig[item.key]}
                  onChange={(e) => onChangeGestureConfig({ [item.key]: e.target.checked })}
                  className="h-4 w-4 shrink-0 accent-[#B81D24]"
                />
              </label>
            ))}
          </div>

          <div className="border-t border-[#F0EAEA] pt-2.5">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#EFEAEA] bg-white px-3 py-2">
              <div className="min-w-0 text-[11px] font-bold text-[#1C1917]">
                {t("toolbar.fingerDrawing")}
              </div>
              <input
                type="checkbox"
                checked={!gestureConfig.palmRejection}
                onChange={(e) => onChangeGestureConfig({ palmRejection: !e.target.checked })}
                className="h-4 w-4 shrink-0 accent-[#B81D24]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
