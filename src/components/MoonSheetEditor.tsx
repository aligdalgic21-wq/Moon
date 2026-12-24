import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AreaChart,
  ArrowDownAZ,
  ArrowUpZA,
  BarChart3,
  BarChartHorizontal,
  Bold,
  BookOpen,
  CircleDot,
  DollarSign,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FunctionSquare,
  Hash,
  Italic,
  LineChart,
  Percent,
  PieChart,
  Plus,
  ScatterChart,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  MoonSheetTab,
  MoonSheetWorkbookData,
  SheetCellFormat,
  SheetChart,
  SheetChartType,
  SheetCurrencyCode,
} from "../types/workspace";
import {
  cellKey,
  colIndexToLetter,
  evaluateCell,
  exportTabToCsv,
  formatCellValue,
  NUM_COLS,
  NUM_ROWS,
  parseCellRef,
  type EvalResult,
} from "../utils/sheetEngine";
import {
  importSpreadsheetFileToMoonSheet,
  MAX_IMPORT_SHEET_ROWS,
  MOON_SHEET_IMPORT_ACCEPT,
} from "../utils/sheetImport";
import {
  SHEET_FUNCTIONS,
  applyFormulaSuggestion,
  autoCloseFormulaParens,
  canInsertFormulaCellRef,
  computeAutoFillSlice,
  findColumnTextSuggestion,
  getActiveFormulaHint,
  getFormulaAutocompleteContext,
  type AutoFillMode,
  type SheetFunctionSpec,
} from "../utils/sheetAutocomplete";
import {
  applyStyleTemplateToSheet,
  createBlankSheetData,
  createSheetFromStyleTemplate,
  STYLE_TEMPLATES,
  uid,
} from "../utils/templates";
import { hexToRgba, isDarkHex } from "../utils/canvasStyles";
import { formatFontStack } from "../utils/fonts";
import { triggerFileDownload } from "../utils/pdfExport";
import { ColorSwatchPicker } from "./ColorSwatchPicker";
import { detectDefaultChartConfig, detectSheetColumns } from "./SheetChartGraphic";
import { SheetChartCard } from "./SheetChartCard";
import { SheetChartStudioPanel } from "./SheetChartStudioPanel";
import { useI18n } from "../i18n";
import { useIsMobile } from "../hooks/useMobileLayout";

type SheetRibbonTab = "home" | "formulas" | "charts" | "design" | "data" | "file";

interface MoonSheetEditorProps {
  fileName: string;
  data: MoonSheetWorkbookData;
  currency?: SheetCurrencyCode;
  onRename: (name: string) => void;
  onChange: (data: MoonSheetWorkbookData, summary?: string) => void;
  onOpenManual?: () => void;
}

const CELL_BG_SWATCHES = [
  { name: "Clear", value: "", dark: false },
  { name: "Blush", value: "#FDF2F2", dark: false },
  { name: "Ice Blue", value: "#EFF5FC", dark: false },
  { name: "Mint Sage", value: "#EEF8F4", dark: false },
  { name: "Warm Sand", value: "#FEF7EC", dark: false },
  { name: "Soft Lavender", value: "#F1F2FE", dark: false },
  { name: "Crimson", value: "#B81D24", dark: true },
  { name: "Oxford Navy", value: "#1D4E89", dark: true },
  { name: "Emerald Pine", value: "#15694E", dark: true },
];

const CELL_TEXT_SWATCHES = [
  { name: "Default", value: "" },
  { name: "Charcoal", value: "#1C1917" },
  { name: "White", value: "#FFFFFF" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Navy", value: "#1D4E89" },
  { name: "Emerald", value: "#15694E" },
  { name: "Amber", value: "#B45309" },
];

const QUICK_CHART_BUTTONS: Array<{
  type: SheetChartType;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { type: "column", label: "Column", icon: BarChart3 },
  { type: "bar", label: "Bar", icon: BarChartHorizontal },
  { type: "line", label: "Line", icon: LineChart },
  { type: "area", label: "Area", icon: AreaChart },
  { type: "pie", label: "Pie", icon: PieChart },
  { type: "donut", label: "Donut", icon: CircleDot },
  { type: "scatter", label: "Scatter", icon: ScatterChart },
];

export const MoonSheetEditor: React.FC<MoonSheetEditorProps> = ({
  fileName,
  data,
  currency = "USD",
  onRename,
  onChange,
  onOpenManual,
}) => {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const [ribbonTab, setRibbonTab] = useState<SheetRibbonTab>("home");
  const [selectedCell, setSelectedCell] = useState<string>("A1");
  const [selectionAnchor, setSelectionAnchor] = useState<string>("A1");
  const [selectionFocus, setSelectionFocus] = useState<string>("A1");
  const [isSelectingRange, setIsSelectingRange] = useState(false);
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [formulaBarFocused, setFormulaBarFocused] = useState(false);
  const [formulaInput, setFormulaInput] = useState<string>("");
  const [editCursorPos, setEditCursorPos] = useState<number>(0);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number>(0);
  const [dismissedAutoToken, setDismissedAutoToken] = useState<string | null>(null);
  const [suppressColSuggest, setSuppressColSuggest] = useState<boolean>(false);
  const [isDraggingFill, setIsDraggingFill] = useState<boolean>(false);
  const [fillTargetCell, setFillTargetCell] = useState<string | null>(null);
  const [fillDragModKey, setFillDragModKey] = useState<boolean>(false);
  const [lastAutoFill, setLastAutoFill] = useState<{
    sourceBounds: { minC: number; maxC: number; minR: number; maxR: number };
    axis: "row" | "col";
    sign: 1 | -1;
    count: number;
    newAnchor: string;
    newFocus: string;
    mode: "series" | "copy";
    anchorCellKey: string;
    canToggleSeries: boolean;
  } | null>(null);
  const [showChartStudio, setShowChartStudio] = useState(false);
  const [showFloatingCharts, setShowFloatingCharts] = useState(true);
  const [selectedChartId, setSelectedChartId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [importingSheet, setImportingSheet] = useState(false);
  const [isDragOverSheet, setIsDragOverSheet] = useState(false);

  const sheetImportInputRef = useRef<HTMLInputElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const formulaBarInputRef = useRef<HTMLInputElement | null>(null);
  const cellInputRef = useRef<HTMLInputElement | null>(null);
  const dragAnchorRef = useRef<string | null>(null);
  const wasAlreadySelectedRef = useRef(false);
  const didDragRangeRef = useRef(false);
  const editOriginRef = useRef<"typing" | "cursor">("typing");
  const justCommittedRef = useRef<boolean>(false);
  const formulaRefDragRef = useRef<{
    basePrefix: string;
    baseSuffix: string;
    anchorKey: string;
    target: "cell" | "bar";
  } | null>(null);

  const activeTab = useMemo(
    () => data.tabs.find((t) => t.id === data.activeTabId) || data.tabs[0],
    [data]
  );

  const sheetTheme = useMemo(() => {
    const s = data.sheetStyle;
    const isDark = Boolean(s?.isDark);
    const accent = s?.accentColor || "#15694E";
    return {
      hasTemplateStyle: Boolean(s),
      isDark,
      canvasBg: s?.canvasBg || "#FFFFFF",
      surfaceBg: s?.surfaceBg || "#F8FAFC",
      headerBg: s?.headerBg || "#F5F0F0",
      headerText: s?.headerText || "#57534E",
      accentColor: accent,
      secondaryAccent: s?.secondaryAccent || "#10B981",
      textColor: s?.textColor || "#1C1917",
      mutedColor: s?.mutedColor || "#78716C",
      gridBorderColor: s?.gridBorderColor || "#EDE7E7",
      fontFamily: s?.fontFamily || "Inter",
      showZebraRows: Boolean(s?.showZebraRows),
      highlightRow1: Boolean(s?.highlightRow1),
      chartPalette: s?.chartPalette,
      row1Bg: s?.highlightRow1
        ? hexToRgba(accent, isDark ? 0.24 : 0.1)
        : undefined,
      rangeTint: hexToRgba(accent, isDark ? 0.22 : 0.1),
      fillPreviewTint: hexToRgba(accent, isDark ? 0.3 : 0.16),
      selectedHeaderBg: hexToRgba(accent, isDark ? 0.35 : 0.16),
    };
  }, [data.sheetStyle]);

  // Dynamically expand visible grid rows cleanly when imported sheets contain >60 rows
  const visibleRows = useMemo(() => {
    if (!activeTab) return NUM_ROWS;
    let maxRow = NUM_ROWS - 1;
    for (const key of Object.keys(activeTab.cells)) {
      const ref = parseCellRef(key);
      if (ref && ref.row > maxRow) maxRow = ref.row;
    }
    return Math.min(MAX_IMPORT_SHEET_ROWS, Math.max(NUM_ROWS, maxRow + 6));
  }, [activeTab]);

  const tabCharts = activeTab?.charts ?? [];

  const flash = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  // Focus the grid on mount so 4-way arrow navigation works immediately on opening a sheet
  useEffect(() => {
    gridContainerRef.current?.focus({ preventScroll: true });
  }, []);

  // End drag range selection when mouse is released anywhere
  useEffect(() => {
    if (!isSelectingRange) return;
    const handleUp = () => {
      setIsSelectingRange(false);
      if (!didDragRangeRef.current && dragAnchorRef.current) {
        if (wasAlreadySelectedRef.current) {
          editOriginRef.current = "cursor";
          setEditingCell(dragAnchorRef.current);
        } else {
          gridContainerRef.current?.focus({ preventScroll: true });
        }
      } else {
        gridContainerRef.current?.focus({ preventScroll: true });
      }
      dragAnchorRef.current = null;
      wasAlreadySelectedRef.current = false;
      didDragRangeRef.current = false;
    };
    window.addEventListener("mouseup", handleUp);
    return () => window.removeEventListener("mouseup", handleUp);
  }, [isSelectingRange]);

  // Keep selectedChartId in sync with active tab
  useEffect(() => {
    if (tabCharts.length === 0) {
      setSelectedChartId(null);
    } else if (!selectedChartId || !tabCharts.some((c) => c.id === selectedChartId)) {
      setSelectedChartId(tabCharts[0].id);
    }
  }, [activeTab?.id, tabCharts, selectedChartId]);

  // Sync formula bar when selection changes
  useEffect(() => {
    setFormulaInput(activeTab?.cells[selectedCell]?.raw ?? "");
  }, [selectedCell, activeTab]);

  // Normalized cell selection bounds
  const selectionInfo = useMemo(() => {
    const a = parseCellRef(selectionAnchor);
    const f = parseCellRef(selectionFocus);
    if (!a || !f) {
      const sp = parseCellRef(selectedCell) ?? { col: 0, row: 0 };
      return {
        keys: new Set<string>([selectedCell]),
        range: null as { start: string; end: string } | null,
        label: selectedCell,
        bounds: { minC: sp.col, maxC: sp.col, minR: sp.row, maxR: sp.row },
        bottomRightKey: selectedCell,
      };
    }
    const minC = Math.min(a.col, f.col);
    const maxC = Math.max(a.col, f.col);
    const minR = Math.min(a.row, f.row);
    const maxR = Math.max(a.row, f.row);
    const keys = new Set<string>();
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        keys.add(cellKey(c, r));
      }
    }
    const start = cellKey(minC, minR);
    const end = cellKey(maxC, maxR);
    return {
      keys,
      range: start !== end ? { start, end } : null,
      label: start !== end ? `${start}:${end}` : start,
      bounds: { minC, maxC, minR, maxR },
      bottomRightKey: end,
    };
  }, [selectionAnchor, selectionFocus, selectedCell]);

  // Compute live drag-to-fill target region preview + last value tooltip
  const fillPreview = useMemo(() => {
    if (!isDraggingFill || !fillTargetCell || !activeTab) return null;
    const t = parseCellRef(fillTargetCell);
    if (!t) return null;
    const { minC, maxC, minR, maxR } = selectionInfo.bounds;
    const dDown = t.row - maxR;
    const dUp = minR - t.row;
    const dRight = t.col - maxC;
    const dLeft = minC - t.col;
    const maxV = Math.max(dDown, dUp);
    const maxH = Math.max(dRight, dLeft);
    if (maxV <= 0 && maxH <= 0) return null;

    const activeMode: AutoFillMode = fillDragModKey ? "series" : "auto";
    const previewKeys = new Set<string>();
    let axis: "row" | "col";
    let sign: 1 | -1;
    let count: number;
    let newAnchor: string;
    let newFocus: string;
    let badgeCellKey: string;

    if (maxV >= maxH) {
      axis = "row";
      if (dDown > 0) {
        sign = 1;
        count = dDown;
        for (let r = maxR + 1; r <= t.row; r++) {
          for (let c = minC; c <= maxC; c++) previewKeys.add(cellKey(c, r));
        }
        newAnchor = cellKey(minC, minR);
        newFocus = cellKey(maxC, t.row);
        badgeCellKey = cellKey(maxC, t.row);
      } else {
        sign = -1;
        count = dUp;
        for (let r = t.row; r < minR; r++) {
          for (let c = minC; c <= maxC; c++) previewKeys.add(cellKey(c, r));
        }
        newAnchor = cellKey(minC, t.row);
        newFocus = cellKey(maxC, maxR);
        badgeCellKey = cellKey(maxC, t.row);
      }
    } else {
      axis = "col";
      if (dRight > 0) {
        sign = 1;
        count = dRight;
        for (let r = minR; r <= maxR; r++) {
          for (let c = maxC + 1; c <= t.col; c++) previewKeys.add(cellKey(c, r));
        }
        newAnchor = cellKey(minC, minR);
        newFocus = cellKey(t.col, maxR);
        badgeCellKey = cellKey(t.col, maxR);
      } else {
        sign = -1;
        count = dLeft;
        for (let r = minR; r <= maxR; r++) {
          for (let c = t.col; c < minC; c++) previewKeys.add(cellKey(c, r));
        }
        newAnchor = cellKey(t.col, minR);
        newFocus = cellKey(maxC, maxR);
        badgeCellKey = cellKey(t.col, maxR);
      }
    }

    // Compute sample preview of the final filled cell in the first slice
    const sampleSrc: string[] = [];
    if (axis === "row") {
      for (let r = minR; r <= maxR; r++) {
        sampleSrc.push(activeTab.cells[cellKey(minC, r)]?.raw ?? "");
      }
    } else {
      for (let c = minC; c <= maxC; c++) {
        sampleSrc.push(activeTab.cells[cellKey(c, minR)]?.raw ?? "");
      }
    }
    const sampleOut = computeAutoFillSlice(sampleSrc, count, axis, sign, activeMode);
    const sampleSeries = computeAutoFillSlice(sampleSrc, count, axis, sign, "series");
    const sampleCopy = computeAutoFillSlice(sampleSrc, count, axis, sign, "copy");
    const lastVal = sampleOut[sampleOut.length - 1] ?? "";
    const isSingleNumberCopy =
      sampleSrc.length === 1 &&
      !fillDragModKey &&
      sampleSeries.join("\0") !== sampleCopy.join("\0") &&
      sampleOut.join("\0") === sampleCopy.join("\0");

    return {
      axis,
      sign,
      count,
      keys: previewKeys,
      newAnchor,
      newFocus,
      badgeCellKey,
      previewLastValue: lastVal,
      isSingleNumberCopy,
    };
  }, [isDraggingFill, fillTargetCell, selectionInfo.bounds, activeTab, fillDragModKey]);

  // Active autocomplete contexts (Formula Function Dropdown, Parameter Hint, and Column Ghost Text)
  const isActivelyEditing = Boolean(editingCell || formulaBarFocused);
  const activeEditKey = editingCell ?? selectedCell;
  const activeEditValue = editingCell
    ? activeTab?.cells[editingCell]?.raw ?? ""
    : formulaInput;

  const formulaAutoCtx = useMemo(() => {
    if (!isActivelyEditing) return null;
    const ctx = getFormulaAutocompleteContext(activeEditValue, editCursorPos);
    if (!ctx) return null;
    if (dismissedAutoToken && dismissedAutoToken === ctx.token.toUpperCase()) return null;
    return ctx;
  }, [isActivelyEditing, activeEditValue, editCursorPos, dismissedAutoToken]);

  const activeFormulaHint = useMemo(() => {
    if (!isActivelyEditing) return null;
    return getActiveFormulaHint(activeEditValue, editCursorPos);
  }, [isActivelyEditing, activeEditValue, editCursorPos]);

  const columnTextSuggestion = useMemo(() => {
    if (!isActivelyEditing || suppressColSuggest) return null;
    return findColumnTextSuggestion(activeTab, activeEditKey, activeEditValue);
  }, [isActivelyEditing, suppressColSuggest, activeTab, activeEditKey, activeEditValue]);

  useEffect(() => {
    setActiveSuggestionIdx(0);
  }, [formulaAutoCtx?.token]);

  useEffect(() => {
    setDismissedAutoToken(null);
    setSuppressColSuggest(false);
    setLastAutoFill(null);
  }, [selectedCell, editingCell]);

  const updateActiveTab = (updater: (tab: MoonSheetTab) => MoonSheetTab) => {
    const nextTabs = data.tabs.map((t) => (t.id === activeTab.id ? updater(t) : t));
    const current = nextTabs.find((t) => t.id === activeTab.id);
    const populatedCount = Object.values(current?.cells || {}).filter(
      (c) => c.raw.trim() !== ""
    ).length;
    const chartCount = current?.charts?.length ?? 0;
    onChange(
      { ...data, tabs: nextTabs },
      `${nextTabs.length} sheet${nextTabs.length === 1 ? "" : "s"} · ${populatedCount} cells${
        chartCount > 0 ? ` · ${chartCount} chart${chartCount === 1 ? "" : "s"}` : ""
      }`
    );
  };

  const setCellRaw = (key: string, raw: string) => {
    updateActiveTab((tab) => {
      const existing = tab.cells[key];
      const nextCells = { ...tab.cells };
      if (!raw && !existing?.format) {
        delete nextCells[key];
      } else {
        nextCells[key] = { ...existing, raw };
      }
      return { ...tab, cells: nextCells };
    });
  };

  const setCellFormat = (patch: Partial<SheetCellFormat>) => {
    const targets = Array.from(selectionInfo.keys);
    updateActiveTab((tab) => {
      const nextCells = { ...tab.cells };
      for (const k of targets) {
        const existing = nextCells[k] || { raw: "" };
        nextCells[k] = {
          ...existing,
          format: { ...existing.format, ...patch },
        };
      }
      return { ...tab, cells: nextCells };
    });
  };

  const clearSelectedCells = () => {
    const targets = Array.from(selectionInfo.keys);
    updateActiveTab((tab) => {
      const nextCells = { ...tab.cells };
      for (const k of targets) {
        delete nextCells[k];
      }
      return { ...tab, cells: nextCells };
    });
    setFormulaInput("");
  };

  // Apply smart drag-to-fill (or re-apply when switching Fill Series <-> Copy Cells!)
  const runAutoFillOp = (
    sourceBounds: { minC: number; maxC: number; minR: number; maxR: number },
    axis: "row" | "col",
    sign: 1 | -1,
    count: number,
    newAnchor: string,
    newFocus: string,
    requestedMode: AutoFillMode
  ) => {
    if (!activeTab) return;
    const { minC, maxC, minR, maxR } = sourceBounds;
    let filledCount = 0;
    let anyDiffBetweenSeriesAndCopy = false;
    let usedSeriesMode = requestedMode === "series";

    updateActiveTab((tab) => {
      const nextCells = { ...tab.cells };
      if (axis === "row") {
        for (let c = minC; c <= maxC; c++) {
          const srcRaws: string[] = [];
          const srcFmts: Array<SheetCellFormat | undefined> = [];
          for (let r = minR; r <= maxR; r++) {
            const existing = tab.cells[cellKey(c, r)];
            srcRaws.push(existing?.raw ?? "");
            srcFmts.push(existing?.format);
          }
          const generated = computeAutoFillSlice(srcRaws, count, "row", sign, requestedMode);
          const asSeries = computeAutoFillSlice(srcRaws, count, "row", sign, "series");
          const asCopy = computeAutoFillSlice(srcRaws, count, "row", sign, "copy");
          if (asSeries.join("\0") !== asCopy.join("\0")) {
            anyDiffBetweenSeriesAndCopy = true;
            if (generated.join("\0") === asSeries.join("\0")) usedSeriesMode = true;
          }
          for (let i = 0; i < generated.length; i++) {
            const targetRow = sign === 1 ? maxR + 1 + i : minR - 1 - i;
            if (targetRow < 0 || targetRow >= visibleRows) continue;
            const srcFmt =
              srcFmts[
                sign === 1
                  ? i % srcFmts.length
                  : (srcFmts.length - 1 - (i % srcFmts.length) + srcFmts.length) % srcFmts.length
              ];
            const tk = cellKey(c, targetRow);
            if (!generated[i] && !srcFmt) {
              delete nextCells[tk];
            } else {
              nextCells[tk] = {
                raw: generated[i],
                ...(srcFmt ? { format: { ...srcFmt } } : {}),
              };
            }
            filledCount++;
          }
        }
      } else {
        for (let r = minR; r <= maxR; r++) {
          const srcRaws: string[] = [];
          const srcFmts: Array<SheetCellFormat | undefined> = [];
          for (let c = minC; c <= maxC; c++) {
            const existing = tab.cells[cellKey(c, r)];
            srcRaws.push(existing?.raw ?? "");
            srcFmts.push(existing?.format);
          }
          const generated = computeAutoFillSlice(srcRaws, count, "col", sign, requestedMode);
          const asSeries = computeAutoFillSlice(srcRaws, count, "col", sign, "series");
          const asCopy = computeAutoFillSlice(srcRaws, count, "col", sign, "copy");
          if (asSeries.join("\0") !== asCopy.join("\0")) {
            anyDiffBetweenSeriesAndCopy = true;
            if (generated.join("\0") === asSeries.join("\0")) usedSeriesMode = true;
          }
          for (let i = 0; i < generated.length; i++) {
            const targetCol = sign === 1 ? maxC + 1 + i : minC - 1 - i;
            if (targetCol < 0 || targetCol >= NUM_COLS) continue;
            const srcFmt =
              srcFmts[
                sign === 1
                  ? i % srcFmts.length
                  : (srcFmts.length - 1 - (i % srcFmts.length) + srcFmts.length) % srcFmts.length
              ];
            const tk = cellKey(targetCol, r);
            if (!generated[i] && !srcFmt) {
              delete nextCells[tk];
            } else {
              nextCells[tk] = {
                raw: generated[i],
                ...(srcFmt ? { format: { ...srcFmt } } : {}),
              };
            }
            filledCount++;
          }
        }
      }
      return { ...tab, cells: nextCells };
    });

    setSelectionAnchor(newAnchor);
    setSelectionFocus(newFocus);

    const fA = parseCellRef(newAnchor);
    const fF = parseCellRef(newFocus);
    const anchorCellKey =
      fA && fF ? cellKey(Math.max(fA.col, fF.col), Math.max(fA.row, fF.row)) : newFocus;

    setLastAutoFill({
      sourceBounds,
      axis,
      sign,
      count,
      newAnchor,
      newFocus,
      mode: usedSeriesMode ? "series" : "copy",
      anchorCellKey,
      canToggleSeries: anyDiffBetweenSeriesAndCopy,
    });

    if (filledCount > 0) {
      flash(
        usedSeriesMode
          ? `Filled series across ${filledCount} cell${filledCount === 1 ? "" : "s"}`
          : `Copied across ${filledCount} cell${filledCount === 1 ? "" : "s"}`
      );
    }
  };

  // Double-click fill handle: auto-fill down to the last populated row of an adjacent column
  const handleFillHandleDoubleClick = () => {
    if (!activeTab) return;
    const { minC, maxC, minR, maxR } = selectionInfo.bounds;
    const neighborCols = [minC - 1, maxC + 1].filter((c) => c >= 0 && c < NUM_COLS);
    let targetEndRow = maxR;
    for (const nc of neighborCols) {
      let r = maxR + 1;
      while (r < visibleRows && (activeTab.cells[cellKey(nc, r)]?.raw ?? "").trim() !== "") {
        r++;
      }
      if (r - 1 > targetEndRow) {
        targetEndRow = r - 1;
        break;
      }
    }
    if (targetEndRow <= maxR) return;
    runAutoFillOp(
      selectionInfo.bounds,
      "row",
      1,
      targetEndRow - maxR,
      cellKey(minC, minR),
      cellKey(maxC, targetEndRow),
      "auto"
    );
  };

  // Track pointer movement (works for mouse, trackpad, touch & stylus) + Ctrl/Alt modifier while dragging fill handle
  useEffect(() => {
    if (!isDraggingFill) return;
    const handleMove = (e: PointerEvent) => {
      setFillDragModKey(e.ctrlKey || e.altKey);
      const hit = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>("td[data-cell-key]");
      const key = hit?.dataset.cellKey;
      if (key) setFillTargetCell(key);
    };
    const handleKey = (e: KeyboardEvent) => {
      setFillDragModKey(e.ctrlKey || e.altKey);
    };
    const handleUp = (e: PointerEvent) => {
      const modMode: AutoFillMode = e.ctrlKey || e.altKey || fillDragModKey ? "series" : "auto";
      if (fillPreview) {
        runAutoFillOp(
          selectionInfo.bounds,
          fillPreview.axis,
          fillPreview.sign,
          fillPreview.count,
          fillPreview.newAnchor,
          fillPreview.newFocus,
          modMode
        );
      }
      setIsDraggingFill(false);
      setFillTargetCell(null);
      setFillDragModKey(false);
      gridContainerRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    window.addEventListener("keydown", handleKey);
    window.addEventListener("keyup", handleKey);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("keyup", handleKey);
    };
  }, [isDraggingFill, fillPreview, selectionInfo.bounds, fillDragModKey]);

  useEffect(() => {
    const handleUp = () => {
      if (!formulaRefDragRef.current) return;
      const target = formulaRefDragRef.current.target;
      formulaRefDragRef.current = null;
      requestAnimationFrame(() => {
        const inputEl = target === "bar" ? formulaBarInputRef.current : cellInputRef.current;
        if (inputEl) {
          inputEl.focus();
          const pos = inputEl.selectionEnd ?? inputEl.value.length;
          inputEl.setSelectionRange(pos, pos);
          setEditCursorPos(pos);
        }
      });
    };
    window.addEventListener("mouseup", handleUp);
    return () => window.removeEventListener("mouseup", handleUp);
  }, []);

  // Accept a function from formula autocomplete into the active cell or formula bar
  const acceptFormulaSuggestion = (
    fnSpec: SheetFunctionSpec,
    target: "cell" | "bar"
  ) => {
    const { nextValue, nextCursor } = applyFormulaSuggestion(
      activeEditValue,
      editCursorPos,
      fnSpec
    );
    setCellRaw(activeEditKey, nextValue);
    setFormulaInput(nextValue);
    setEditCursorPos(nextCursor);
    setDismissedAutoToken(null);
    editOriginRef.current = "cursor";
    requestAnimationFrame(() => {
      const inputEl = target === "bar" ? formulaBarInputRef.current : cellInputRef.current;
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  // Finalize current cell/formula value (accepting column text autocomplete or auto-closing parens)
  const commitActiveEditValue = (acceptColAuto: boolean) => {
    let finalVal = activeEditValue;
    if (acceptColAuto && columnTextSuggestion) {
      finalVal = columnTextSuggestion.fullText;
    } else if (finalVal.trimStart().startsWith("=")) {
      finalVal = autoCloseFormulaParens(finalVal);
    }
    if (finalVal !== activeEditValue) {
      setCellRaw(activeEditKey, finalVal);
      setFormulaInput(finalVal);
    }
    setDismissedAutoToken(null);
    setSuppressColSuggest(false);
  };

  // Evaluate entire visible sheet with shared memo cache
  const evaluatedMap = useMemo(() => {
    const cache = new Map<string, EvalResult>();
    if (!activeTab) return cache;
    for (const key of Object.keys(activeTab.cells)) {
      evaluateCell(key, activeTab, new Set(), cache);
    }
    return cache;
  }, [activeTab]);

  // Quick numeric summary for active column
  const columnSummary = useMemo(() => {
    const parsed = parseCellRef(selectedCell);
    if (!parsed || !activeTab) return null;
    const nums: number[] = [];
    for (let r = 0; r < visibleRows; r++) {
      const k = cellKey(parsed.col, r);
      const val = evaluatedMap.get(k);
      if (typeof val === "number" && !Number.isNaN(val)) nums.push(val);
    }
    if (!nums.length) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      colLetter: colIndexToLetter(parsed.col),
      count: nums.length,
      sum,
      avg: sum / nums.length,
      max: Math.max(...nums),
      min: Math.min(...nums),
    };
  }, [selectedCell, activeTab, evaluatedMap]);

  // Chart CRUD helpers
  const insertChart = (type: SheetChartType = "column") => {
    if (!activeTab) return;
    const defaults = detectDefaultChartConfig(
      activeTab,
      evaluatedMap,
      selectionInfo.range,
      type
    );
    const { populatedCols } = detectSheetColumns(activeTab, evaluatedMap);
    const widestCol = populatedCols.length > 0 ? populatedCols[populatedCols.length - 1].col : 3;
    const stagger = tabCharts.length * 26;
    const initialX = Math.min(720, Math.max(380, (widestCol + 1) * 106 + 56)) + stagger;
    const initialY = 44 + stagger;

    const newChart: SheetChart = {
      id: uid("chart"),
      ...defaults,
      palette: sheetTheme.chartPalette || defaults.palette,
      x: initialX,
      y: initialY,
      w: 470,
      h: 315,
    };

    updateActiveTab((tab) => ({
      ...tab,
      charts: [...(tab.charts ?? []), newChart],
    }));
    setSelectedChartId(newChart.id);
    setShowFloatingCharts(true);
    setShowChartStudio(true);
    flash(`Inserted ${type} chart "${newChart.title}"`);
  };

  const updateChart = (chartId: string, patch: Partial<SheetChart>) => {
    updateActiveTab((tab) => ({
      ...tab,
      charts: (tab.charts ?? []).map((c) => (c.id === chartId ? { ...c, ...patch } : c)),
    }));
  };

  const duplicateChart = (chartId: string) => {
    const source = tabCharts.find((c) => c.id === chartId);
    if (!source) return;
    const copy: SheetChart = {
      ...source,
      id: uid("chart"),
      title: `${source.title} (Copy)`,
      x: source.x + 28,
      y: source.y + 28,
    };
    updateActiveTab((tab) => ({
      ...tab,
      charts: [...(tab.charts ?? []), copy],
    }));
    setSelectedChartId(copy.id);
    flash(`Duplicated "${source.title}"`);
  };

  const deleteChart = (chartId: string) => {
    const target = tabCharts.find((c) => c.id === chartId);
    updateActiveTab((tab) => ({
      ...tab,
      charts: (tab.charts ?? []).filter((c) => c.id !== chartId),
    }));
    if (target) flash(`Removed "${target.title}"`);
  };

  const insertAutoFunction = (fnName: string) => {
    const parsed = parseCellRef(selectedCell);
    if (!parsed) return;
    const col = colIndexToLetter(parsed.col);
    const endRow = Math.max(2, parsed.row);
    const formula =
      fnName === "IF"
        ? `=IF(${col}2>0,"Positive","Check")`
        : `=${fnName}(${col}2:${col}${endRow})`;
    setCellRaw(selectedCell, formula);
    setFormulaInput(formula);
    flash(`Inserted ${formula} into ${selectedCell}`);
  };

  const sortActiveColumn = (asc: boolean) => {
    const parsed = parseCellRef(selectedCell);
    if (!parsed || !activeTab) return;
    const colIdx = parsed.col;

    // Collect rows 1..N (preserving row 0 as header)
    const rowsData: Array<{
      cells: Record<number, MoonSheetTab["cells"][string]>;
      sortVal: EvalResult;
    }> = [];
    let maxRow = 0;
    for (const k of Object.keys(activeTab.cells)) {
      const p = parseCellRef(k);
      if (p && p.row > 0) maxRow = Math.max(maxRow, p.row);
    }
    for (let r = 1; r <= maxRow; r++) {
      const rowObj: Record<number, MoonSheetTab["cells"][string]> = {};
      let nonEmpty = false;
      for (let c = 0; c < NUM_COLS; c++) {
        const cell = activeTab.cells[cellKey(c, r)];
        if (cell) {
          rowObj[c] = cell;
          if (cell.raw.trim()) nonEmpty = true;
        }
      }
      if (nonEmpty) {
        rowsData.push({ cells: rowObj, sortVal: evaluatedMap.get(cellKey(colIdx, r)) ?? "" });
      }
    }

    rowsData.sort((a, b) => {
      const av = a.sortVal;
      const bv = b.sortVal;
      let cmp = 0;
      if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
      else cmp = String(av).localeCompare(String(bv));
      return asc ? cmp : -cmp;
    });

    updateActiveTab((tab) => {
      const nextCells: MoonSheetTab["cells"] = {};
      // Keep row 0 headers
      for (let c = 0; c < NUM_COLS; c++) {
        const h = tab.cells[cellKey(c, 0)];
        if (h) nextCells[cellKey(c, 0)] = h;
      }
      rowsData.forEach((rd, idx) => {
        const r = idx + 1;
        for (const [cStr, cell] of Object.entries(rd.cells)) {
          nextCells[cellKey(Number(cStr), r)] = cell;
        }
      });
      return { ...tab, cells: nextCells };
    });
    flash(`Sorted column ${colIndexToLetter(colIdx)} ${asc ? "A → Z" : "Z → A"}`);
  };

  const importSingleSpreadsheetFile = async (file: File) => {
    setImportingSheet(true);
    try {
      const res = await importSpreadsheetFileToMoonSheet(file);
      onChange(
        res.data,
        `${res.tabCount} sheet${res.tabCount === 1 ? "" : "s"} · ${res.cellCount} cells · ${res.formatLabel}`
      );
      onRename(res.title);
      selectSingleCell("A1");
      setEditingCell(null);
      const warnSuffix = res.warnings.length > 0 ? ` (${res.warnings[0]})` : "";
      flash(
        `Imported ${res.formatLabel}: ${res.title} · ${res.tabCount} sheet${
          res.tabCount === 1 ? "" : "s"
        } · ${res.cellCount} cells${warnSuffix}`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not import this spreadsheet file.";
      flash(msg);
    } finally {
      setImportingSheet(false);
    }
  };

  const handleImportSheetInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await importSingleSpreadsheetFile(file);
  };

  const handleExportCsv = () => {
    if (!activeTab) return;
    const csv = exportTabToCsv(activeTab);
    triggerFileDownload(csv, `${fileName}-${activeTab.name}.csv`, "text/csv");
    flash(`Exported ${activeTab.name}.csv`);
  };

  const selectSingleCell = (key: string) => {
    setSelectedCell(key);
    setSelectionAnchor(key);
    setSelectionFocus(key);
  };

  const scrollCellIntoView = (key: string) => {
    requestAnimationFrame(() => {
      const td = gridContainerRef.current?.querySelector<HTMLElement>(
        `td[data-cell-key="${key}"]`
      );
      td?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };

  const moveSelection = (dCol: number, dRow: number, startEditing = false) => {
    const parsed = parseCellRef(selectedCell);
    if (!parsed) return;
    const nextCol = Math.max(0, Math.min(NUM_COLS - 1, parsed.col + dCol));
    const nextRow = Math.max(0, Math.min(visibleRows - 1, parsed.row + dRow));
    const nextKey = cellKey(nextCol, nextRow);
    selectSingleCell(nextKey);
    scrollCellIntoView(nextKey);
    if (startEditing) {
      editOriginRef.current = "typing";
      setEditingCell(nextKey);
    } else {
      setEditingCell(null);
      gridContainerRef.current?.focus({ preventScroll: true });
    }
  };

  const extendSelection = (dCol: number, dRow: number) => {
    const parsed = parseCellRef(selectionFocus);
    if (!parsed) return;
    const nextCol = Math.max(0, Math.min(NUM_COLS - 1, parsed.col + dCol));
    const nextRow = Math.max(0, Math.min(visibleRows - 1, parsed.row + dRow));
    const nextKey = cellKey(nextCol, nextRow);
    setSelectionFocus(nextKey);
    scrollCellIntoView(nextKey);
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Ignore when focused inside an input/textarea/select (inline cell editor, formula bar, chart controls)
    const target = e.target as HTMLElement | null;
    if (
      editingCell ||
      (target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable))
    ) {
      return;
    }

    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (e.shiftKey) extendSelection(-1, 0);
      else moveSelection(-1, 0, false);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (e.shiftKey) extendSelection(1, 0);
      else moveSelection(1, 0, false);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (e.shiftKey) extendSelection(0, -1);
      else moveSelection(0, -1, false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (e.shiftKey) extendSelection(0, 1);
      else moveSelection(0, 1, false);
    } else if (e.key === "Tab") {
      e.preventDefault();
      moveSelection(e.shiftKey ? -1 : 1, 0, false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      moveSelection(0, e.shiftKey ? -1 : 1, false);
    } else if (e.key === "F2") {
      e.preventDefault();
      editOriginRef.current = "cursor";
      setEditingCell(selectedCell);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      clearSelectedCells();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      editOriginRef.current = "typing";
      setCellRaw(selectedCell, e.key);
      setFormulaInput(e.key);
      setEditCursorPos(1);
      setDismissedAutoToken(null);
      setSuppressColSuggest(false);
      setEditingCell(selectedCell);
    }
  };

  const selectedFmt = activeTab?.cells[selectedCell]?.format;

  return (
    <div className="flex h-full flex-col bg-[#F5F0F0]">
      <input
        ref={sheetImportInputRef}
        type="file"
        accept={MOON_SHEET_IMPORT_ACCEPT}
        onChange={(e) => void handleImportSheetInput(e)}
        className="hidden"
      />

      {/* Top Ribbon */}
      <div className="border-b border-[#E6DEDE] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2ECEC] px-3 pt-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <input
              value={fileName}
              onChange={(e) => onRename(e.target.value)}
              className="w-32 rounded-lg border border-transparent bg-[#FAF8F8] px-2 py-1 text-xs font-bold text-[#1C1917] outline-none hover:border-[#E6DEDE] focus:border-[#B81D24] focus:bg-white sm:w-52 sm:px-2.5"
            />
            <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto">
              {(
                [
                  { id: "home", label: t("ribbon.home") },
                  { id: "formulas", label: t("ribbon.formulas") },
                  { id: "charts", label: t("ribbon.charts") },
                  { id: "design", label: t("ribbon.design") },
                  { id: "data", label: t("ribbon.data") },
                  { id: "file", label: t("ribbon.file") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRibbonTab(tab.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                    ribbonTab === tab.id
                      ? "border-[#15694E] text-[#15694E]"
                      : "border-transparent text-[#57534E] hover:text-[#1C1917]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 pb-1.5 sm:gap-2">
            {!isMobile && (
              <button
                type="button"
                disabled={importingSheet}
                onClick={() => sheetImportInputRef.current?.click()}
                title="Import XLSX, ODS, CSV, TSV, HTML table, or JSON spreadsheet"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B6DFCF] bg-[#EEF8F4] px-2.5 py-1 text-xs font-semibold text-[#0D4A36] hover:border-[#15694E] hover:bg-[#E1F3EB] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 text-[#15694E]" />
                <span>{importingSheet ? t("suite.importing") : t("common.import")}</span>
              </button>
            )}
            {onOpenManual && !isMobile && (
              <button
                type="button"
                onClick={onOpenManual}
                title="Open MoonSheet User Guide"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#57534E] hover:border-[#15694E] hover:text-[#15694E]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t("suite.guide")}</span>
              </button>
            )}
            {!isMobile && (
              <button
                type="button"
                onClick={() => insertChart("column")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B6DFCF] bg-[#EEF8F4] px-2.5 py-1 text-xs font-semibold text-[#0D4A36] hover:border-[#15694E] hover:bg-[#E1F3EB]"
              >
                <Plus className="h-3.5 w-3.5" /> {t("ribbon.charts")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowChartStudio((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold sm:gap-1.5 sm:px-2.5 ${
                showChartStudio
                  ? "border-[#15694E] bg-[#15694E] text-white"
                  : "border-[#E6DEDE] bg-white text-[#292524] hover:border-[#15694E]"
              }`}
            >
              <BarChart3 className={`h-3.5 w-3.5 ${showChartStudio ? "text-white" : "text-[#15694E]"}`} />
              {t("ribbon.charts")}{tabCharts.length > 0 ? ` (${tabCharts.length})` : ""}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-lg bg-[#15694E] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F523C] sm:gap-1.5 sm:px-3"
            >
              <Download className="h-3.5 w-3.5" /> {isMobile ? "CSV" : t("editor.exportCsv")}
            </button>
          </div>
        </div>

        {/* Ribbon Controls */}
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
                onClick={() => setCellFormat({ bold: !selectedFmt?.bold })}
                className={`rounded p-1.5 ${
                  selectedFmt?.bold ? "bg-[#B81D24] text-white" : "hover:bg-[#F5F0F0]"
                }`}
                title="Bold"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCellFormat({ italic: !selectedFmt?.italic })}
                className={`rounded p-1.5 ${
                  selectedFmt?.italic ? "bg-[#B81D24] text-white" : "hover:bg-[#F5F0F0]"
                }`}
                title="Italic"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={() => setCellFormat({ align: "left" })}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Align Left"
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCellFormat({ align: "center" })}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Align Center"
              >
                <AlignCenter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCellFormat({ align: "right" })}
                className="rounded p-1.5 hover:bg-[#F5F0F0]"
                title="Align Right"
              >
                <AlignRight className="h-3.5 w-3.5" />
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              <button
                type="button"
                onClick={() => setCellFormat({ numberFormat: "currency", align: "right" })}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-semibold ${
                  selectedFmt?.numberFormat === "currency"
                    ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                    : "border-[#E6DEDE] bg-[#FAF8F8]"
                }`}
                title="Currency Format"
              >
                <DollarSign className="h-3 w-3" /> Currency
              </button>
              <button
                type="button"
                onClick={() => setCellFormat({ numberFormat: "percent", align: "right" })}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-semibold ${
                  selectedFmt?.numberFormat === "percent"
                    ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                    : "border-[#E6DEDE] bg-[#FAF8F8]"
                }`}
                title="Percent Format"
              >
                <Percent className="h-3 w-3" /> Percent
              </button>
              <button
                type="button"
                onClick={() => setCellFormat({ numberFormat: "number", align: "right" })}
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-semibold ${
                  selectedFmt?.numberFormat === "number"
                    ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                    : "border-[#E6DEDE] bg-[#FAF8F8]"
                }`}
                title="Number 0.00"
              >
                <Hash className="h-3 w-3" /> 0.00
              </button>

              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />

              <ColorSwatchPicker
                label="Fill"
                options={CELL_BG_SWATCHES}
                value={selectedFmt?.bg || ""}
                onChange={(val) => {
                  setCellFormat({
                    bg: val || undefined,
                    color: val
                      ? isDarkHex(val)
                        ? "#FFFFFF"
                        : "#1C1917"
                      : undefined,
                  });
                }}
                size="sm"
                showActiveLabel={false}
              />

              <ColorSwatchPicker
                label="Text"
                options={CELL_TEXT_SWATCHES}
                value={selectedFmt?.color || ""}
                onChange={(val) => {
                  setCellFormat({
                    color: val || undefined,
                  });
                }}
                size="sm"
                showActiveLabel={false}
              />

              <button
                type="button"
                onClick={clearSelectedCells}
                className="ml-2 inline-flex items-center gap-1 rounded border border-[#E6DEDE] bg-white px-2 py-1 text-[11px] font-semibold text-[#57534E] hover:border-[#B81D24] hover:text-[#B81D24]"
              >
                <Eraser className="h-3 w-3" /> Clear
              </button>
            </>
          )}

          {ribbonTab === "formulas" && (
            <>
              <span className="inline-flex items-center gap-1 font-semibold text-[#7A1217]">
                <FunctionSquare className="h-3.5 w-3.5" /> Quick Functions:
              </span>
              {["SUM", "AVERAGE", "MIN", "MAX", "COUNT", "MEDIAN", "IF"].map((fn) => (
                <button
                  key={fn}
                  type="button"
                  onClick={() => insertAutoFunction(fn)}
                  className="rounded-lg border border-[#F3C6C8] bg-[#FDF2F2] px-2.5 py-1 font-mono-code text-[11px] font-semibold text-[#96161C] hover:bg-[#FAE3E4]"
                >
                  ={fn}()
                </button>
              ))}
              <span className="ml-2 text-[11px] text-[#78716C]">
                Type <code className="rounded bg-[#F5F0F0] px-1 font-mono-code font-bold text-[#15694E]">=</code> for live autocomplete across {SHEET_FUNCTIONS.length} functions (SUMIF, IFERROR, AVERAGEIF, LEFT, PROPER, TODAY &amp; more)
              </span>
            </>
          )}

          {ribbonTab === "charts" && (
            <>
              <span className="font-semibold text-[#0D4A36]">Insert Graphic:</span>
              {QUICK_CHART_BUTTONS.map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.type}
                    type="button"
                    onClick={() => insertChart(btn.type)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold text-[#292524] transition hover:border-[#15694E] hover:bg-[#EEF8F4] hover:text-[#0D4A36]"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#15694E]" />
                    {btn.label}
                  </button>
                );
              })}
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={() => setShowFloatingCharts((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold ${
                  showFloatingCharts
                    ? "border-[#B6DFCF] bg-[#EEF8F4] text-[#0D4A36]"
                    : "border-[#E6DEDE] bg-white text-[#57534E]"
                }`}
              >
                {showFloatingCharts ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {showFloatingCharts ? "Floating On" : "Floating Hidden"}
              </button>
              <button
                type="button"
                onClick={() => setShowChartStudio((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold text-[#292524] hover:border-[#15694E]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#15694E]" />
                {showChartStudio ? "Hide Studio" : "Customize"}
              </button>
            </>
          )}

          {ribbonTab === "design" && (
            <>
              <span className="font-semibold text-[#78716C]">Style Template (All Sheets):</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {STYLE_TEMPLATES.map((tpl) => {
                  const active = data.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onChange(applyStyleTemplateToSheet(data, tpl));
                        flash(`Applied "${tpl.name}" style to all sheets`);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        active
                          ? "border-[#15694E] bg-[#EEF8F4] text-[#0D4A36]"
                          : "border-[#E6DEDE] bg-white text-[#292524] hover:border-[#15694E]"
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
              {data.sheetStyle && (
                <>
                  <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#292524]">
                    <input
                      type="checkbox"
                      checked={Boolean(data.sheetStyle.showZebraRows)}
                      onChange={(e) =>
                        onChange({
                          ...data,
                          sheetStyle: {
                            ...data.sheetStyle!,
                            showZebraRows: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#15694E]"
                    />
                    Banded Rows
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#292524]">
                    <input
                      type="checkbox"
                      checked={Boolean(data.sheetStyle.highlightRow1)}
                      onChange={(e) =>
                        onChange({
                          ...data,
                          sheetStyle: {
                            ...data.sheetStyle!,
                            highlightRow1: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#15694E]"
                    />
                    Styled Header Row
                  </label>
                </>
              )}
            </>
          )}

          {ribbonTab === "data" && (
            <>
              <button
                type="button"
                onClick={() => sortActiveColumn(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <ArrowDownAZ className="h-3.5 w-3.5 text-[#B81D24]" /> Sort Column A→Z
              </button>
              <button
                type="button"
                onClick={() => sortActiveColumn(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <ArrowUpZA className="h-3.5 w-3.5 text-[#B81D24]" /> Sort Column Z→A
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={() => setShowChartStudio((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B6DFCF] bg-[#EEF8F4] px-2.5 py-1 font-semibold text-[#0D4A36]"
              >
                <BarChart3 className="h-3.5 w-3.5" /> {showChartStudio ? "Hide" : "Open"} Chart Studio
              </button>
              {selectionInfo.range && (
                <span className="ml-2 rounded-md bg-[#EEF8F4] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[#0D4A36]">
                  Selected {selectionInfo.label} — click Insert Chart to plot
                </span>
              )}
            </>
          )}

          {ribbonTab === "file" && (
            <>
              <button
                type="button"
                disabled={importingSheet}
                onClick={() => sheetImportInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15694E] px-2.5 py-1 font-semibold text-white hover:bg-[#0F523C] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {importingSheet ? "Importing..." : "Import Spreadsheet"}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#15694E]"
              >
                <Download className="h-3.5 w-3.5 text-[#15694E]" /> Export CSV
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={() => {
                  onChange(createBlankSheetData());
                  onRename("Untitled Sheet");
                  selectSingleCell("A1");
                  flash("Started a blank workbook");
                }}
                className="rounded-lg border border-[#B6DFCF] bg-[#EEF8F4] px-2.5 py-1 font-semibold text-[#0D4A36] hover:border-[#15694E]"
              >
                Blank Workbook
              </button>
              <span className="font-semibold text-[#78716C]">New From Style Template:</span>
              <select
                defaultValue=""
                aria-label="New workbook from style template"
                onChange={(e) => {
                  const tpl = STYLE_TEMPLATES.find((item) => item.id === e.target.value);
                  e.target.value = "";
                  if (!tpl) return;
                  onChange(createSheetFromStyleTemplate(tpl), `1 sheet · ${tpl.name}`);
                  onRename(tpl.name);
                  selectSingleCell("A1");
                  setShowFloatingCharts(true);
                  flash(`Created new "${tpl.name}" workbook`);
                }}
                className="max-w-[230px] rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 text-[11px] font-semibold text-[#292524] outline-none hover:border-[#15694E] focus:border-[#15694E]"
              >
                <option value="" disabled>
                  Choose Style Template...
                </option>
                {STYLE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.category})
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {/* Name Box + Formula Bar (with Formula Autocomplete, Parameter Hint & Column Text Ghost Completion) */}
        <div className="relative flex items-center border-t border-[#EAE2E2] bg-[#FAF8F8] px-3 py-1.5">
          <div className="flex min-w-[68px] shrink-0 items-center justify-center rounded-md border border-[#B6DFCF] bg-[#EEF8F4] px-2 py-1 font-mono-code text-xs font-bold text-[#0D4A36]">
            {selectionInfo.label}
          </div>
          <div className="mx-2 font-mono-code text-xs font-bold italic text-[#78716C]">fx</div>
          <div className="relative flex-1">
            <input
              ref={formulaBarInputRef}
              value={formulaInput}
              onFocus={(e) => {
                setFormulaBarFocused(true);
                setEditCursorPos(e.currentTarget.selectionStart ?? e.currentTarget.value.length);
              }}
              onBlur={() => {
                if (formulaRefDragRef.current) return;
                setFormulaBarFocused(false);
              }}
              onSelect={(e) => {
                setEditCursorPos(e.currentTarget.selectionStart ?? e.currentTarget.value.length);
              }}
              onChange={(e) => {
                const val = e.target.value;
                setFormulaInput(val);
                setCellRaw(selectedCell, val);
                setEditCursorPos(e.target.selectionStart ?? val.length);
                setDismissedAutoToken(null);
                setSuppressColSuggest(false);
              }}
              onKeyDown={(e) => {
                if (formulaAutoCtx && formulaAutoCtx.suggestions.length > 0) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveSuggestionIdx((i) => (i + 1) % formulaAutoCtx.suggestions.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveSuggestionIdx(
                      (i) =>
                        (i - 1 + formulaAutoCtx.suggestions.length) %
                        formulaAutoCtx.suggestions.length
                    );
                    return;
                  }
                  if (e.key === "Tab" || e.key === "Enter") {
                    e.preventDefault();
                    const picked =
                      formulaAutoCtx.suggestions[
                        Math.min(activeSuggestionIdx, formulaAutoCtx.suggestions.length - 1)
                      ];
                    if (picked) acceptFormulaSuggestion(picked, "bar");
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setDismissedAutoToken(formulaAutoCtx.token.toUpperCase());
                    return;
                  }
                }

                if (columnTextSuggestion && formulaBarFocused) {
                  if (e.key === "Backspace" || e.key === "Delete") {
                    setSuppressColSuggest(true);
                  } else if (
                    e.key === "ArrowRight" &&
                    e.currentTarget.selectionStart === e.currentTarget.value.length
                  ) {
                    e.preventDefault();
                    const full = columnTextSuggestion.fullText;
                    setFormulaInput(full);
                    setCellRaw(selectedCell, full);
                    setEditCursorPos(full.length);
                    return;
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setSuppressColSuggest(true);
                    return;
                  }
                }

                if (e.key === "Enter") {
                  e.preventDefault();
                  commitActiveEditValue(true);
                  setFormulaBarFocused(false);
                  moveSelection(0, e.shiftKey ? -1 : 1, false);
                } else if (e.key === "Tab") {
                  e.preventDefault();
                  commitActiveEditValue(true);
                  setFormulaBarFocused(false);
                  moveSelection(e.shiftKey ? -1 : 1, 0, false);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  setFormulaBarFocused(false);
                  gridContainerRef.current?.focus({ preventScroll: true });
                }
              }}
              placeholder="Type value or formula (e.g. =SUM(B2:B7)) — live autocomplete enabled"
              className="relative z-10 w-full rounded-md border border-[#E2DADA] bg-transparent px-3 py-1 font-mono-code text-xs text-[#1C1917] outline-none focus:border-[#15694E]"
            />
            {/* Formula Bar Background + Column Ghost Autocomplete Mirror */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center overflow-hidden rounded-md bg-white px-3 py-1 font-mono-code text-xs whitespace-pre"
            >
              {formulaBarFocused && columnTextSuggestion && (
                <>
                  <span className="invisible">{formulaInput}</span>
                  <span className="text-[#94A3B8]">{columnTextSuggestion.suffix}</span>
                </>
              )}
            </div>

            {/* Formula Bar Autocomplete Dropdown */}
            {formulaBarFocused && formulaAutoCtx && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="absolute left-0 top-full z-50 mt-1 w-full max-w-md overflow-hidden rounded-xl border border-[#DCE1EA] bg-white shadow-xl"
              >
                <div className="max-h-64 overflow-y-auto py-1">
                  {formulaAutoCtx.suggestions.map((fn, idx) => {
                    const isActive = idx === activeSuggestionIdx;
                    return (
                      <button
                        key={fn.name}
                        type="button"
                        onMouseEnter={() => setActiveSuggestionIdx(idx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          acceptFormulaSuggestion(fn, "bar");
                        }}
                        className={`flex w-full flex-col gap-0.5 px-3 py-1.5 text-left transition ${
                          isActive ? "bg-[#EEF8F4]" : "hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-code text-xs font-bold text-[#0D4A36]">
                            {fn.name}
                            <span className="font-normal text-[#64748B]">
                              ({fn.params.join(", ")})
                            </span>
                          </span>
                          <span className="shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#64748B]">
                            {fn.category}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#57534E]">{fn.description}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between border-t border-[#F1F5F9] bg-[#FAF8F8] px-3 py-1 text-[10px] text-[#78716C]">
                  <span>↑↓ Navigate · Tab / Enter insert · Click cells to add range</span>
                  <span>Esc dismiss</span>
                </div>
              </div>
            )}

            {/* Formula Bar Active Function Parameter Hint Pill */}
            {isActivelyEditing && !formulaAutoCtx && activeFormulaHint && (
              <div className="pointer-events-none absolute left-0 top-full z-40 mt-1 inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#B6DFCF] bg-[#EEF8F4] px-2.5 py-1 font-mono-code text-[11px] text-[#0D4A36] shadow-md">
                <span className="font-bold">{activeFormulaHint.fn.name}(</span>
                {activeFormulaHint.fn.params.map((param, idx) => {
                  const isCur =
                    idx === activeFormulaHint.activeParamIndex ||
                    (param === "..." &&
                      activeFormulaHint.activeParamIndex >= activeFormulaHint.fn.params.length - 1);
                  return (
                    <React.Fragment key={`${param}-${idx}`}>
                      {idx > 0 && <span className="text-[#64748B]">, </span>}
                      <span
                        className={
                          isCur
                            ? "rounded bg-[#15694E] px-1 py-0.2 font-bold text-white"
                            : "text-[#334155]"
                        }
                      >
                        {param}
                      </span>
                    </React.Fragment>
                  );
                })}
                <span className="font-bold">)</span>
                <span className="ml-1.5 font-sans text-[10.5px] text-[#475569]">
                  — {activeFormulaHint.fn.description}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Grid (with Floating Interactive Charts & Drag-Drop Import) + Chart Studio Side Panel */}
      <div
        className="relative flex min-h-0 flex-1 overflow-hidden"
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes("Files")) {
            e.preventDefault();
            setIsDragOverSheet(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsDragOverSheet(false);
        }}
        onDrop={(e) => {
          const dropped = e.dataTransfer.files?.[0];
          if (!dropped) return;
          e.preventDefault();
          setIsDragOverSheet(false);
          void importSingleSpreadsheetFile(dropped);
        }}
      >
        {isDragOverSheet && (
          <div className="pointer-events-none absolute inset-4 z-40 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#15694E] bg-[#EEF8F4]/92 text-center backdrop-blur-xs">
            <Upload className="h-8 w-8 text-[#15694E]" />
            <div className="mt-2 text-sm font-bold text-[#0D4A36]">
              Drop spreadsheet to import into MoonSheet
            </div>
            <div className="mt-0.5 text-xs text-[#15694E]">
              Supports .xlsx, .ods, .csv, .tsv, .html tables, and .json
            </div>
          </div>
        )}
        <div
          ref={gridContainerRef}
          dir="ltr"
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
          className="flex-1 overflow-auto outline-none"
          style={{
            backgroundColor: sheetTheme.canvasBg,
            fontFamily: formatFontStack(sheetTheme.fontFamily),
          }}
        >
          {sheetTheme.hasTemplateStyle && (
            <div
              className="sticky left-0 top-0 z-30 h-1 w-full"
              style={{
                background: `linear-gradient(90deg, ${sheetTheme.accentColor} 0%, ${sheetTheme.secondaryAccent} 100%)`,
              }}
            />
          )}
          <div className="relative inline-block min-w-full">
            <table className="border-collapse text-xs">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th
                    className="sticky left-0 z-30 h-7 w-11 border-b border-r"
                    style={{
                      backgroundColor: sheetTheme.headerBg,
                      borderColor: sheetTheme.gridBorderColor,
                    }}
                  />
                  {Array.from({ length: NUM_COLS }).map((_, c) => {
                    const letter = colIndexToLetter(c);
                    const isColSelected = parseCellRef(selectedCell)?.col === c;
                    return (
                      <th
                        key={c}
                        className="h-7 min-w-[104px] border-b border-r font-semibold"
                        style={{
                          backgroundColor: isColSelected
                            ? sheetTheme.hasTemplateStyle
                              ? sheetTheme.accentColor
                              : "#EEF8F4"
                            : sheetTheme.headerBg,
                          color: isColSelected
                            ? sheetTheme.hasTemplateStyle
                              ? isDarkHex(sheetTheme.accentColor)
                                ? "#FFFFFF"
                                : "#0F172A"
                              : "#0D4A36"
                            : sheetTheme.headerText,
                          borderColor: sheetTheme.gridBorderColor,
                        }}
                      >
                        {letter}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: visibleRows }).map((_, r) => {
                  const isRowSelected = parseCellRef(selectedCell)?.row === r;
                  return (
                    <tr key={r}>
                      <td
                        className="sticky left-0 z-10 h-7 border-b border-r text-center font-mono-code text-[11px] font-semibold"
                        style={{
                          backgroundColor: isRowSelected
                            ? sheetTheme.hasTemplateStyle
                              ? sheetTheme.accentColor
                              : "#EEF8F4"
                            : sheetTheme.hasTemplateStyle
                            ? sheetTheme.surfaceBg
                            : "#FAF8F8",
                          color: isRowSelected
                            ? sheetTheme.hasTemplateStyle
                              ? isDarkHex(sheetTheme.accentColor)
                                ? "#FFFFFF"
                                : "#0F172A"
                              : "#0D4A36"
                            : sheetTheme.mutedColor,
                          borderColor: sheetTheme.gridBorderColor,
                        }}
                      >
                        {r + 1}
                      </td>
                      {Array.from({ length: NUM_COLS }).map((__, c) => {
                        const k = cellKey(c, r);
                        const cell = activeTab?.cells[k];
                        const isSelected = selectedCell === k;
                        const isInRange = selectionInfo.keys.has(k) && selectionInfo.keys.size > 1;
                        const { minC: selMinC, maxC: selMaxC, minR: selMinR, maxR: selMaxR } =
                          selectionInfo.bounds;
                        const isInFillPreview = Boolean(fillPreview?.keys.has(k));
                        const isBottomRightOfSelection =
                          selectionInfo.bottomRightKey === k && !editingCell;
                        const showFillPreviewBadge =
                          Boolean(fillPreview && fillPreview.badgeCellKey === k);
                        const showAutoFillOptions = Boolean(
                          !isDraggingFill &&
                            !editingCell &&
                            lastAutoFill?.canToggleSeries &&
                            lastAutoFill.anchorCellKey === k
                        );
                        const isEditing = editingCell === k;
                        const evaluated = evaluatedMap.get(k) ?? "";
                        const displayText = formatCellValue(evaluated, cell?.format, currency);
                        const isError = typeof evaluated === "string" && evaluated.startsWith("#");

                        // Crisp outer perimeter border when a multi-cell range is selected
                        const ringCol = sheetTheme.accentColor;
                        const rangeEdgeStyle: React.CSSProperties = isInRange
                          ? {
                              boxShadow: [
                                r === selMinR ? `inset 0 2px 0 0 ${ringCol}` : "",
                                r === selMaxR ? `inset 0 -2px 0 0 ${ringCol}` : "",
                                c === selMinC ? `inset 2px 0 0 0 ${ringCol}` : "",
                                c === selMaxC ? `inset -2px 0 0 0 ${ringCol}` : "",
                              ]
                                .filter(Boolean)
                                .join(", ") || undefined,
                            }
                          : isEditing || isSelected || isBottomRightOfSelection
                          ? {
                              boxShadow: `inset 0 0 0 2px ${ringCol}`,
                            }
                          : isInFillPreview
                          ? {
                              boxShadow: `inset 0 0 0 1px ${ringCol}`,
                            }
                          : {};

                        return (
                          <td
                            key={k}
                            data-cell-key={k}
                            onMouseDown={(e) => {
                              if (e.button !== 0) return;
                              if (isEditing) return;
                              setLastAutoFill(null);

                              // Click-to-insert cell/range reference while editing a formula!
                              if (
                                isActivelyEditing &&
                                k !== activeEditKey &&
                                canInsertFormulaCellRef(activeEditValue, editCursorPos)
                              ) {
                                e.preventDefault();
                                const prefix = activeEditValue.slice(0, editCursorPos);
                                const suffix = activeEditValue.slice(editCursorPos);
                                const target = formulaBarFocused ? "bar" : "cell";
                                formulaRefDragRef.current = {
                                  basePrefix: prefix,
                                  baseSuffix: suffix,
                                  anchorKey: k,
                                  target,
                                };
                                const nextVal = prefix + k + suffix;
                                const nextCur = prefix.length + k.length;
                                setCellRaw(activeEditKey, nextVal);
                                setFormulaInput(nextVal);
                                setEditCursorPos(nextCur);
                                setDismissedAutoToken(null);
                                requestAnimationFrame(() => {
                                  const el =
                                    target === "bar"
                                      ? formulaBarInputRef.current
                                      : cellInputRef.current;
                                  el?.setSelectionRange(nextCur, nextCur);
                                });
                                return;
                              }

                              if (editingCell && editingCell !== k) {
                                commitActiveEditValue(false);
                              }

                              if (e.shiftKey) {
                                setSelectionFocus(k);
                                setEditingCell(null);
                                gridContainerRef.current?.focus({ preventScroll: true });
                                return;
                              }
                              wasAlreadySelectedRef.current =
                                selectedCell === k && selectionInfo.keys.size === 1;
                              setSelectedCell(k);
                              setSelectionAnchor(k);
                              setSelectionFocus(k);
                              dragAnchorRef.current = k;
                              didDragRangeRef.current = false;
                              setIsSelectingRange(true);
                              if (editingCell && editingCell !== k) setEditingCell(null);
                            }}
                            onDoubleClick={() => {
                              selectSingleCell(k);
                              editOriginRef.current = "cursor";
                              const rawLen = (activeTab?.cells[k]?.raw ?? "").length;
                              setEditCursorPos(rawLen);
                              setEditingCell(k);
                            }}
                            onMouseEnter={() => {
                              if (formulaRefDragRef.current) {
                                const drag = formulaRefDragRef.current;
                                const refStr =
                                  drag.anchorKey === k ? k : `${drag.anchorKey}:${k}`;
                                const nextVal = drag.basePrefix + refStr + drag.baseSuffix;
                                const nextCur = drag.basePrefix.length + refStr.length;
                                setCellRaw(activeEditKey, nextVal);
                                setFormulaInput(nextVal);
                                setEditCursorPos(nextCur);
                                requestAnimationFrame(() => {
                                  const el =
                                    drag.target === "bar"
                                      ? formulaBarInputRef.current
                                      : cellInputRef.current;
                                  el?.setSelectionRange(nextCur, nextCur);
                                });
                                return;
                              }
                              if (isDraggingFill) {
                                setFillTargetCell(k);
                                return;
                              }
                              if (isSelectingRange) {
                                if (k !== dragAnchorRef.current) {
                                  didDragRangeRef.current = true;
                                }
                                setSelectionFocus(k);
                              }
                            }}
                            className={`relative h-7 max-w-[180px] cursor-text border-b border-r px-2 transition-colors ${
                              isEditing
                                ? "z-30"
                                : isBottomRightOfSelection || showFillPreviewBadge || showAutoFillOptions
                                ? "z-20"
                                : isSelected || isInFillPreview
                                ? "z-10"
                                : ""
                            }`}
                            style={{
                              ...rangeEdgeStyle,
                              borderColor: sheetTheme.gridBorderColor,
                              backgroundColor:
                                cell?.format?.bg ||
                                (isInFillPreview
                                  ? sheetTheme.fillPreviewTint
                                  : isInRange
                                  ? sheetTheme.rangeTint
                                  : r === 0 && sheetTheme.row1Bg
                                  ? sheetTheme.row1Bg
                                  : sheetTheme.showZebraRows && r > 0 && r % 2 === 1
                                  ? sheetTheme.surfaceBg
                                  : sheetTheme.canvasBg),
                              color: isError
                                ? "#B81D24"
                                : cell?.format?.color || sheetTheme.textColor,
                              fontWeight:
                                cell?.format?.bold !== undefined
                                  ? cell.format.bold
                                    ? 700
                                    : 400
                                  : r === 0 && sheetTheme.highlightRow1
                                  ? 700
                                  : 400,
                              fontStyle: cell?.format?.italic ? "italic" : "normal",
                              textAlign:
                                cell?.format?.align ||
                                (typeof evaluated === "number" ? "right" : "left"),
                            }}
                          >
                            {isEditing ? (
                              <div
                                className="relative flex h-full w-full items-center"
                                style={{ backgroundColor: sheetTheme.canvasBg }}
                              >
                                {/* Ghost Inline Column Autocomplete Layer */}
                                {columnTextSuggestion && (
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 flex items-center overflow-hidden font-mono-code text-xs whitespace-pre"
                                    style={{ backgroundColor: sheetTheme.canvasBg }}
                                  >
                                    <span className="invisible">{cell?.raw ?? ""}</span>
                                    <span className="text-[#94A3B8]">
                                      {columnTextSuggestion.suffix}
                                    </span>
                                  </div>
                                )}
                                <input
                                  ref={cellInputRef}
                                  autoFocus
                                  value={cell?.raw ?? ""}
                                  onFocus={(e) => {
                                    justCommittedRef.current = false;
                                    const len = e.currentTarget.value.length;
                                    e.currentTarget.setSelectionRange(len, len);
                                    setEditCursorPos(len);
                                  }}
                                  onSelect={(e) => {
                                    setEditCursorPos(
                                      e.currentTarget.selectionStart ?? e.currentTarget.value.length
                                    );
                                  }}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setCellRaw(k, val);
                                    setFormulaInput(val);
                                    setEditCursorPos(e.currentTarget.selectionStart ?? val.length);
                                    setDismissedAutoToken(null);
                                    setSuppressColSuggest(false);
                                  }}
                                  onBlur={() => {
                                    if (formulaRefDragRef.current) return;
                                    if (justCommittedRef.current) {
                                      justCommittedRef.current = false;
                                      return;
                                    }
                                    commitActiveEditValue(false);
                                    setEditingCell((cur) => (cur === k ? null : cur));
                                  }}
                                  onKeyDown={(e) => {
                                    // 1) Formula Function Dropdown Controls
                                    if (formulaAutoCtx && formulaAutoCtx.suggestions.length > 0) {
                                      if (e.key === "ArrowDown") {
                                        e.preventDefault();
                                        setActiveSuggestionIdx(
                                          (i) => (i + 1) % formulaAutoCtx.suggestions.length
                                        );
                                        return;
                                      }
                                      if (e.key === "ArrowUp") {
                                        e.preventDefault();
                                        setActiveSuggestionIdx(
                                          (i) =>
                                            (i - 1 + formulaAutoCtx.suggestions.length) %
                                            formulaAutoCtx.suggestions.length
                                        );
                                        return;
                                      }
                                      if (e.key === "Tab" || e.key === "Enter") {
                                        e.preventDefault();
                                        const picked =
                                          formulaAutoCtx.suggestions[
                                            Math.min(
                                              activeSuggestionIdx,
                                              formulaAutoCtx.suggestions.length - 1
                                            )
                                          ];
                                        if (picked) acceptFormulaSuggestion(picked, "cell");
                                        return;
                                      }
                                      if (e.key === "Escape") {
                                        e.preventDefault();
                                        setDismissedAutoToken(formulaAutoCtx.token.toUpperCase());
                                        return;
                                      }
                                    }

                                    // 2) Column Text Ghost AutoComplete Controls
                                    if (columnTextSuggestion) {
                                      if (e.key === "Backspace" || e.key === "Delete") {
                                        setSuppressColSuggest(true);
                                      } else if (
                                        e.key === "ArrowRight" &&
                                        e.currentTarget.selectionStart ===
                                          e.currentTarget.value.length
                                      ) {
                                        e.preventDefault();
                                        const full = columnTextSuggestion.fullText;
                                        setCellRaw(k, full);
                                        setFormulaInput(full);
                                        setEditCursorPos(full.length);
                                        editOriginRef.current = "cursor";
                                        return;
                                      } else if (e.key === "Escape") {
                                        e.preventDefault();
                                        setSuppressColSuggest(true);
                                        return;
                                      }
                                    }

                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      justCommittedRef.current = true;
                                      commitActiveEditValue(true);
                                      moveSelection(0, e.shiftKey ? -1 : 1, false);
                                    } else if (e.key === "Tab") {
                                      e.preventDefault();
                                      justCommittedRef.current = true;
                                      commitActiveEditValue(true);
                                      moveSelection(e.shiftKey ? -1 : 1, 0, false);
                                    } else if (e.key === "ArrowDown") {
                                      e.preventDefault();
                                      justCommittedRef.current = true;
                                      commitActiveEditValue(false);
                                      moveSelection(0, 1, false);
                                    } else if (e.key === "ArrowUp") {
                                      e.preventDefault();
                                      justCommittedRef.current = true;
                                      commitActiveEditValue(false);
                                      moveSelection(0, -1, false);
                                    } else if (e.key === "ArrowLeft") {
                                      const atStart =
                                        e.currentTarget.selectionStart === 0 &&
                                        e.currentTarget.selectionEnd === 0;
                                      if (editOriginRef.current === "typing" || atStart) {
                                        e.preventDefault();
                                        justCommittedRef.current = true;
                                        commitActiveEditValue(false);
                                        moveSelection(-1, 0, false);
                                      }
                                    } else if (e.key === "ArrowRight") {
                                      const len = e.currentTarget.value.length;
                                      const atEnd =
                                        e.currentTarget.selectionStart === len &&
                                        e.currentTarget.selectionEnd === len;
                                      if (editOriginRef.current === "typing" || atEnd) {
                                        e.preventDefault();
                                        justCommittedRef.current = true;
                                        commitActiveEditValue(false);
                                        moveSelection(1, 0, false);
                                      }
                                    } else if (e.key === "Escape") {
                                      e.preventDefault();
                                      justCommittedRef.current = true;
                                      setEditingCell(null);
                                      gridContainerRef.current?.focus({ preventScroll: true });
                                    }
                                  }}
                                  className="relative z-10 h-full w-full bg-transparent font-mono-code text-xs outline-none"
                                  style={{ color: cell?.format?.color || sheetTheme.textColor }}
                                />

                                {/* Inline Cell Formula Autocomplete Dropdown */}
                                {!formulaBarFocused && formulaAutoCtx && (
                                  <div
                                    onMouseDown={(e) => e.preventDefault()}
                                    className="absolute left-0 top-full z-50 mt-1 w-80 overflow-hidden rounded-xl border border-[#DCE1EA] bg-white text-left shadow-xl"
                                  >
                                    <div className="max-h-56 overflow-y-auto py-1">
                                      {formulaAutoCtx.suggestions.map((fn, idx) => {
                                        const isActive = idx === activeSuggestionIdx;
                                        return (
                                          <button
                                            key={fn.name}
                                            type="button"
                                            onMouseEnter={() => setActiveSuggestionIdx(idx)}
                                            onMouseDown={(e) => {
                                              e.preventDefault();
                                              acceptFormulaSuggestion(fn, "cell");
                                            }}
                                            className={`flex w-full flex-col gap-0.5 px-2.5 py-1.5 text-left transition ${
                                              isActive ? "bg-[#EEF8F4]" : "hover:bg-[#F8FAFC]"
                                            }`}
                                          >
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="truncate font-mono-code text-[11.5px] font-bold text-[#0D4A36]">
                                                {fn.name}
                                                <span className="font-normal text-[#64748B]">
                                                  ({fn.params.join(", ")})
                                                </span>
                                              </span>
                                              <span className="shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#64748B]">
                                                {fn.category}
                                              </span>
                                            </div>
                                            <span className="line-clamp-1 text-[10.5px] text-[#57534E]">
                                              {fn.description}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <div className="flex items-center justify-between border-t border-[#F1F5F9] bg-[#FAF8F8] px-2.5 py-1 text-[9.5px] text-[#78716C]">
                                      <span>↑↓ Pick · Tab/Enter insert</span>
                                      <span>Esc</span>
                                    </div>
                                  </div>
                                )}

                                {/* Subtle Column Autocomplete Hint Badge */}
                                {!formulaBarFocused && columnTextSuggestion && (
                                  <button
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      const full = columnTextSuggestion.fullText;
                                      setCellRaw(k, full);
                                      setFormulaInput(full);
                                      setEditCursorPos(full.length);
                                    }}
                                    className="absolute left-0 top-full z-40 mt-1 inline-flex max-w-[240px] items-center gap-1.5 truncate rounded-lg border border-[#B6DFCF] bg-[#EEF8F4] px-2 py-0.5 text-[10px] font-semibold text-[#0D4A36] shadow-sm"
                                  >
                                    <span className="truncate">{columnTextSuggestion.fullText}</span>
                                    <kbd className="shrink-0 rounded bg-white px-1 py-0.2 font-mono-code text-[9px] text-[#475569] ring-1 ring-[#CBD5E1]">
                                      Tab
                                    </kbd>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <>
                                <div className="truncate select-none">{displayText}</div>
                                {/* Smart AutoFill Corner Drag Handle (generous 16x16 hit target) */}
                                {isBottomRightOfSelection && (
                                  <div
                                    title="Drag to auto-fill (select 1 & 2 for series, or hold Ctrl/Alt while dragging 1) · Double-click to fill down"
                                    onPointerDown={(e) => {
                                      if (e.button !== 0 && e.pointerType === "mouse") return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setLastAutoFill(null);
                                      setFillDragModKey(e.ctrlKey || e.altKey);
                                      setIsDraggingFill(true);
                                      setFillTargetCell(k);
                                    }}
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                    }}
                                    onDoubleClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleFillHandleDoubleClick();
                                    }}
                                    className="group/handle absolute -bottom-[7px] -right-[7px] z-30 flex h-[16px] w-[16px] touch-none cursor-crosshair items-center justify-center"
                                  >
                                    <span
                                      className="h-[9px] w-[9px] rounded-[1.5px] border border-white shadow-2xs transition-transform group-hover/handle:scale-125"
                                      style={{ backgroundColor: sheetTheme.accentColor }}
                                    />
                                  </div>
                                )}

                                {/* Live Value Preview Badge While Dragging Fill Handle */}
                                {showFillPreviewBadge && fillPreview && (
                                  <div className="pointer-events-none absolute left-full top-1/2 z-40 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#15694E] bg-[#0D4A36] px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-white shadow-md">
                                    {fillPreview.previewLastValue || "Empty"}
                                    {fillPreview.isSingleNumberCopy && (
                                      <span className="ml-1.5 font-sans text-[9.5px] font-medium text-[#A7F3D0]">
                                        (Hold Ctrl for Series)
                                      </span>
                                    )}
                                  </div>
                                )}

                                {/* Post-Drag 1-Click AutoFill Options Pill (Fill Series vs Copy Cells) */}
                                {showAutoFillOptions && lastAutoFill && (
                                  <div
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute right-0 top-full z-40 mt-1.5 flex items-center gap-0.5 whitespace-nowrap rounded-lg border border-[#B6DFCF] bg-white p-0.5 text-[10.5px] font-semibold shadow-lg"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        runAutoFillOp(
                                          lastAutoFill.sourceBounds,
                                          lastAutoFill.axis,
                                          lastAutoFill.sign,
                                          lastAutoFill.count,
                                          lastAutoFill.newAnchor,
                                          lastAutoFill.newFocus,
                                          "series"
                                        )
                                      }
                                      className={`rounded-md px-2 py-0.5 transition ${
                                        lastAutoFill.mode === "series"
                                          ? "bg-[#15694E] text-white"
                                          : "text-[#0D4A36] hover:bg-[#EEF8F4]"
                                      }`}
                                    >
                                      Fill Series
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        runAutoFillOp(
                                          lastAutoFill.sourceBounds,
                                          lastAutoFill.axis,
                                          lastAutoFill.sign,
                                          lastAutoFill.count,
                                          lastAutoFill.newAnchor,
                                          lastAutoFill.newFocus,
                                          "copy"
                                        )
                                      }
                                      className={`rounded-md px-2 py-0.5 transition ${
                                        lastAutoFill.mode === "copy"
                                          ? "bg-[#15694E] text-white"
                                          : "text-[#57534E] hover:bg-[#F5F0F0]"
                                      }`}
                                    >
                                      Copy Cells
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Draggable & Resizable Live Charts Floating on the Sheet */}
            {showFloatingCharts &&
              activeTab &&
              tabCharts.map((chart) => (
                <SheetChartCard
                  key={chart.id}
                  tab={activeTab}
                  evaluatedMap={evaluatedMap}
                  chart={chart}
                  currency={currency}
                  selected={selectedChartId === chart.id}
                  onSelect={() => setSelectedChartId(chart.id)}
                  onOpenEditor={() => {
                    setSelectedChartId(chart.id);
                    setShowChartStudio(true);
                  }}
                  onUpdate={(patch) => updateChart(chart.id, patch)}
                  onDuplicate={() => duplicateChart(chart.id)}
                  onDelete={() => deleteChart(chart.id)}
                  onNotify={flash}
                />
              ))}
          </div>
        </div>

        {/* Charts & Graphics Studio Side Panel */}
        {showChartStudio && activeTab && (
          <>
            {isMobile && (
              <div
                onClick={() => setShowChartStudio(false)}
                className="absolute inset-0 z-30 bg-[#0F172A]/35 backdrop-blur-[1px]"
              />
            )}
            <SheetChartStudioPanel
              tab={activeTab}
              evaluatedMap={evaluatedMap}
              charts={tabCharts}
              selectedChartId={selectedChartId}
              showFloatingCharts={showFloatingCharts}
              selectionRange={selectionInfo.range}
              currency={currency}
              onSelectChart={(id) => setSelectedChartId(id)}
              onInsertChart={insertChart}
              onUpdateChart={updateChart}
              onDuplicateChart={duplicateChart}
              onDeleteChart={deleteChart}
              onToggleFloatingCharts={() => setShowFloatingCharts((v) => !v)}
              onClose={() => setShowChartStudio(false)}
              onNotify={flash}
            />
          </>
        )}
      </div>

      {/* Bottom Sheet Tabs + Live Calculation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DEDE] bg-[#FAF8F8] px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1 overflow-x-auto">
          {data.tabs.map((tab) => {
            const active = tab.id === activeTab.id;
            const chartCount = tab.charts?.length ?? 0;
            return (
                <div
                  key={tab.id}
                  className={`group flex items-center gap-1 rounded-t-lg border px-3 py-1 font-semibold transition ${
                    active
                      ? "border-[#E6DEDE] border-b-white bg-white"
                      : "border-transparent text-[#57534E] hover:bg-white/60"
                  }`}
                  style={active ? { color: sheetTheme.accentColor } : undefined}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ ...data, activeTabId: tab.id });
                      selectSingleCell("A1");
                    }}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span>{tab.name}</span>
                    {chartCount > 0 && (
                      <span className="rounded bg-[#EEF8F4] px-1 text-[10px] font-bold text-[#0D4A36]">
                        {chartCount}
                      </span>
                    )}
                  </button>
                  {data.tabs.length > 1 && active && (
                    <button
                      type="button"
                      onClick={() => {
                        const remaining = data.tabs.filter((t) => t.id !== tab.id);
                        onChange({ ...data, activeTabId: remaining[0].id, tabs: remaining });
                      }}
                      title="Delete sheet"
                      className="ml-1 text-[#78716C] hover:text-[#B81D24]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => {
                const newTab: MoonSheetTab = {
                  id: uid("tab"),
                  name: `Sheet ${data.tabs.length + 1}`,
                  cells: {},
                };
                onChange({ ...data, activeTabId: newTab.id, tabs: [...data.tabs, newTab] });
                selectSingleCell("A1");
              }}
            className="ml-1 inline-flex items-center gap-1 rounded-md border border-[#E6DEDE] bg-white px-2 py-1 text-[11px] font-semibold text-[#57534E] hover:border-[#B81D24] hover:text-[#B81D24]"
          >
            <Plus className="h-3 w-3" /> Sheet
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#57534E]">
          {statusNotice && (
            <span className="rounded-full bg-[#FDF2F2] px-2.5 py-0.5 font-semibold text-[#96161C]">
              {statusNotice}
            </span>
          )}
          {columnSummary && (
            <div className="hidden items-center gap-3 font-mono-code sm:flex">
              <span>
                Col {columnSummary.colLetter} Sum:{" "}
                <strong className="text-[#1C1917]">
                  {columnSummary.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </span>
              <span>
                Avg:{" "}
                <strong className="text-[#1C1917]">
                  {columnSummary.avg.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </span>
              <span>
                Count: <strong className="text-[#1C1917]">{columnSummary.count}</strong>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
