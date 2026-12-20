import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfWorkerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CopyPlus,
  Download,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Lock,
  Maximize2,
  MoreHorizontal,
  PanelLeft,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  MoonPdfData,
  PdfAnnotation,
  PdfPageSpec,
  PdfPaperTemplateId,
  PdfPaperTone,
  PdfStrokePoint,
  WorkspaceFile,
  WorkspaceSettings,
  WorkspaceSubject,
} from "../types/workspace";
import {
  base64ToUint8,
  generateBlankPdf,
  generateSampleMoonPdf,
  generateSignOffPdf,
  uint8ToBase64,
} from "../utils/samplePdf";
import {
  PDF_PAPER_TONES,
  generatePaperTemplatePdf,
  getPaperDimensions,
  getPaperTemplateMeta,
  renderPaperTemplateToCanvas,
} from "../utils/pdfPaperTemplates";
import {
  exportAnnotatedPdf,
  extractPdfPages,
  imagesToPdf,
  mergePdfFiles,
  triggerFileDownload,
} from "../utils/pdfExport";
import { loadPdfBinary, savePdfBinary, savePdfCoverThumb } from "../services/pdfBlobStore";
import { computeCoverVersionKey, snapshotCanvasToCoverThumb } from "../utils/pdfThumbnail";
import {
  buildArrowPoints,
  buildGeometricShapePoints,
  buildStraightLinePoints,
  eraseStrokePartially,
  getEffectiveStrokeWidth,
  hitTestStroke,
  recognizeAndSnapShape,
  scaleSnappedShapePoints,
  stabilizeStrokePoint,
  type SnappedShapeKind,
} from "../utils/stylusInk";
import {
  renderCommittedInkCanvas,
  renderLiveInkCanvas,
  type SnappedAnchorCue,
} from "../utils/canvasInkRenderer";
import { uid } from "../utils/templates";
import { DEFAULT_QUICK_INK_COLORS } from "./ColorGridPicker";
import {
  PdfStudioToolbar,
  type ActivePenInstrument,
  type EraserMode,
  type InstrumentPrefs,
  type PdfGestureConfig,
  type PdfTool,
} from "./PdfStudioToolbar";
import { PdfCombineModal } from "./PdfCombineModal";
import { PdfTemplatePickerModal } from "./PdfTemplatePickerModal";
import { useI18n } from "../i18n";
import {
  buildPdfDocumentOptions,
  configurePdfJsWorker,
  hasValidPdfHeader,
  type PdfJsLib,
} from "../utils/pdfjsConfig";

configurePdfJsWorker(pdfjsLib as unknown as PdfJsLib, pdfWorkerUrl);

interface MoonPdfEditorProps {
  fileId: string;
  fileName: string;
  initialData: MoonPdfData | null;
  workspaceFiles?: WorkspaceFile[];
  subjects?: WorkspaceSubject[];
  subjectId?: string | null;
  onChangeSubject?: (subjectId: string | null) => void;
  onBackToLibrary?: () => void;
  onOpenLocalPdfAsNew?: (file: File) => Promise<{ ok: boolean; message?: string }>;
  defaultInkColor?: string;
  defaultZoom?: number;
  gestureConfig?: PdfGestureConfig;
  customColors?: string[];
  onUpdatePdfSettings?: (patch: Partial<WorkspaceSettings>) => void;
  triggerAction?: "blank" | "sample" | "signoff" | "upload" | "merge" | "images" | null;
  onClearTriggerAction?: () => void;
  onRename: (name: string) => void;
  onSaveData: (data: MoonPdfData, summary?: string) => void;
}

const STAMP_OPTIONS = ["APPROVED", "CONFIDENTIAL", "DRAFT", "REVIEWED", "SIGNED"];

const DEFAULT_GESTURE_CONFIG: PdfGestureConfig = {
  palmRejection: true,
  holdShape: true,
  touchUndoRedo: true,
  quickRadial: true,
  barrelToggle: true,
};

const INLINE_BASE64_LIMIT = 400_000; // Keep localStorage small; IndexedDB stores full binaries of any size

function isWorkerDestroyedError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const message = (err as { message?: string }).message || "";
  return (
    message.includes("Worker was destroyed") ||
    message.includes("Worker is not available") ||
    message.includes("Transport destroyed")
  );
}

function isCancelError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name || "";
  const message = (err as { message?: string }).message || "";
  return (
    name === "RenderingCancelledException" ||
    name === "AbortException" ||
    message.includes("Rendering cancelled")
  );
}

function thumbKeyFor(spec: PdfPageSpec): string {
  if (spec.isBlank) {
    return `blank:${spec.paperTemplate || "blank"}:${spec.paperTone || "white"}:${spec.rotationDelta % 360}`;
  }
  return `${spec.sourcePageIndex}:${spec.rotationDelta % 360}`;
}

export const MoonPdfEditor: React.FC<MoonPdfEditorProps> = ({
  fileId,
  fileName,
  initialData,
  workspaceFiles = [],
  subjects = [],
  subjectId = null,
  onChangeSubject,
  onBackToLibrary,
  onOpenLocalPdfAsNew,
  defaultInkColor = "#1C1917",
  defaultZoom = 1.1,
  gestureConfig: gestureConfigProp,
  customColors: customColorsProp,
  onUpdatePdfSettings,
  triggerAction,
  onClearTriggerAction,
  onRename,
  onSaveData,
}) => {
  const { t } = useI18n();
  const [showPageRail, setShowPageRail] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1280
  );
  const [autoFitWidth, setAutoFitWidth] = useState(true);
  const [showNoteMenu, setShowNoteMenu] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const noteMenuRef = useRef<HTMLDivElement | null>(null);
  const naturalPageWRef = useRef<number>(612);
  const [naturalPageW, setNaturalPageW] = useState<number>(612);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 900,
    h: typeof window !== "undefined" ? window.innerHeight - 48 : 760,
  }));
  const autoFitRef = useRef<boolean>(true);
  autoFitRef.current = autoFitWidth;
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [docVersion, setDocVersion] = useState(0);
  const [pages, setPages] = useState<PdfPageSpec[]>([]);
  const [currentPage, setCurrentPage] = useState(0); // 0-based logical page index
  const [pageJumpInput, setPageJumpInput] = useState("1");
  const [zoom, setZoom] = useState(defaultZoom);
  // Silently tracks whether a hardware stylus has been detected in this session.
  // Until a stylus is detected, finger touch draws naturally; once detected, palm rejection engages automatically.
  const [stylusDetected, setStylusDetected] = useState(false);
  const stylusDetectedRef = useRef(false);
  // Default tool on open: Normal Pen
  const [tool, setTool] = useState<PdfTool>("draw");
  const [penStyle, setPenStyle] = useState<ActivePenInstrument>("pen");
  const [activeShapeKind, setActiveShapeKind] = useState<SnappedShapeKind>("line");
  const [instrumentPrefs, setInstrumentPrefs] = useState<
    Record<ActivePenInstrument, InstrumentPrefs>
  >(() => ({
    pen: {
      color: initialData?.paperTone === "dark" ? "#F8FAFC" : defaultInkColor || "#1C1917",
      strokeWidth: 2.6,
      opacity: 1,
    },
    pencil: { color: "#2563EB", strokeWidth: 4, opacity: 0.82 },
    marker: { color: "#FDE047", strokeWidth: 6, opacity: 0.36 },
    fountain: {
      color: initialData?.paperTone === "dark" ? "#93C5FD" : "#1E3A8A",
      strokeWidth: 3.8,
      opacity: 1,
    },
  }));
  const [textColor, setTextColor] = useState(
    initialData?.paperTone === "dark" ? "#F8FAFC" : defaultInkColor || "#1C1917"
  );
  const [fontSize, setFontSize] = useState(15);
  const [eraserMode, setEraserMode] = useState<EraserMode>("stroke");
  const [eraserSize, setEraserSize] = useState<number>(18);
  const [stampText, setStampText] = useState("APPROVED");
  const [watermark, setWatermark] = useState(initialData?.watermark || "");
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>(initialData?.annotations || []);
  const [undoStack, setUndoStack] = useState<PdfAnnotation[][]>([]);
  const [redoStack, setRedoStack] = useState<PdfAnnotation[][]>([]);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [sourceTexts, setSourceTexts] = useState<Record<number, string>>({});
  const [indexingSearch, setIndexingSearch] = useState(false);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [visibleRange, setVisibleRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 5,
  });
  const [mainReadySeq, setMainReadySeq] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [splitRange, setSplitRange] = useState("1");
  const [showSplitBox, setShowSplitBox] = useState(false);
  const [showWatermarkBox, setShowWatermarkBox] = useState(false);
  const [showCombineModal, setShowCombineModal] = useState(false);
  const [templateModalMode, setTemplateModalMode] = useState<null | "new-note" | "insert-page">(
    null
  );
  const [notePaperTemplate, setNotePaperTemplate] = useState<PdfPaperTemplateId>(
    initialData?.paperTemplate || "blank"
  );
  const [notePaperTone, setNotePaperTone] = useState<PdfPaperTone>(
    initialData?.paperTone || "white"
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfLoadError, setPdfLoadError] = useState<string | null>(null);
  const pdfLoadErrorRef = useRef<string | null>(null);
  pdfLoadErrorRef.current = pdfLoadError;
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [pdfPasswordInput, setPdfPasswordInput] = useState("");
  const [pdfPassword, setPdfPassword] = useState("");
  const [renderRetrySeq, setRenderRetrySeq] = useState(0);
  const [canvasRecoverySeq, setCanvasRecoverySeq] = useState(0);
  const [storageRetrySeq, setStorageRetrySeq] = useState(0);
  const workerRecoveryAttemptedRef = useRef(false);

  // Local fallback gesture/color settings synced cleanly with WorkspaceSettings
  const [localGestureConfig, setLocalGestureConfig] = useState<PdfGestureConfig>(
    () => gestureConfigProp ?? DEFAULT_GESTURE_CONFIG
  );
  const [localCustomColors, setLocalCustomColors] = useState<string[]>(
    () => customColorsProp ?? []
  );
  const gestureConfig = gestureConfigProp ?? localGestureConfig;
  const customColors = customColorsProp ?? localCustomColors;

  // Quick Floating Palette opened via Press-and-Hold Pencil Gesture
  const [quickPalette, setQuickPalette] = useState<{ x: number; y: number } | null>(null);

  const numPages = pages.length;
  const activeSpec = pages[currentPage] ?? null;

  // Interactive drawing / dragging states (live strokes & eraser dimming run directly on GPU canvas refs for 0 React re-renders)
  const [dragBox, setDragBox] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({ w: 612, h: 792 });

  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const suppressedPointerIdRef = useRef<number | null>(null);
  const strokeStartTimeRef = useRef<number>(0);
  const erasingActiveRef = useRef(false);
  const pendingEraseIdsRef = useRef<Set<string>>(new Set());
  const dragBoxRef = useRef<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const movingAnnRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const gestureConfigRef = useRef<PdfGestureConfig>(gestureConfig);
  const effectivePalmRejection = gestureConfig.palmRejection && stylusDetected;
  const effectivePalmRejectionRef = useRef<boolean>(effectivePalmRejection);
  const toolRef = useRef<PdfTool>(tool);
  const penStyleRef = useRef<ActivePenInstrument>(penStyle);
  const instrumentPrefsRef = useRef<Record<ActivePenInstrument, InstrumentPrefs>>(instrumentPrefs);
  const activeShapeKindRef = useRef<SnappedShapeKind>(activeShapeKind);
  const annotationsRef = useRef<PdfAnnotation[]>(annotations);
  const undoStackRef = useRef<PdfAnnotation[][]>(undoStack);
  const redoStackRef = useRef<PdfAnnotation[][]>(redoStack);
  const activeStrokeRef = useRef<PdfStrokePoint[] | null>(null);
  const snappedShapeRef = useRef<SnappedShapeKind | null>(null);
  const snappedAnchorOverlayRef = useRef<SnappedAnchorCue>(null);
  const shapeDragStartRef = useRef<PdfStrokePoint | null>(null);
  const snappedBaseRef = useRef<{
    points: PdfStrokePoint[];
    center: { x: number; y: number };
    baseDistPx: number;
    holdSnapPtPx: { x: number; y: number };
    unlockedResize: boolean;
  } | null>(null);
  const eraseSnapshotPushedRef = useRef(false);
  const holdShapeTimerRef = useRef<number | null>(null);
  const quickPaletteTimerRef = useRef<number | null>(null);
  const strokeStartPxRef = useRef<{ x: number; y: number } | null>(null);
  const strokeMaxTravelPxRef = useRef<number>(0);
  const holdAnchorPxRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerClientPxRef = useRef<{ x: number; y: number } | null>(null);
  const lastActivePenRef = useRef<ActivePenInstrument>(penStyle);
  const previousToolRef = useRef<{ tool: PdfTool; penStyle: ActivePenInstrument }>({
    tool: "draw",
    penStyle: "pen",
  });
  const canvasDimsRef = useRef(canvasDims);
  const zoomRef = useRef(zoom);
  const numPagesRef = useRef(numPages);
  const isPinchingRef = useRef(false);
  const lastZoomWheelSnapRef = useRef(0);

  gestureConfigRef.current = gestureConfig;
  effectivePalmRejectionRef.current = effectivePalmRejection;
  toolRef.current = tool;
  penStyleRef.current = penStyle;
  instrumentPrefsRef.current = instrumentPrefs;
  activeShapeKindRef.current = activeShapeKind;
  annotationsRef.current = annotations;
  undoStackRef.current = undoStack;
  redoStackRef.current = redoStack;
  canvasDimsRef.current = canvasDims;
  zoomRef.current = zoom;
  numPagesRef.current = numPages;
  if (tool === "draw") {
    lastActivePenRef.current = penStyle;
  }
  if (tool !== "eraser") {
    previousToolRef.current = { tool, penStyle };
  }

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageCardRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const committedInkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveInkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveInkRafRef = useRef<number | null>(null);
  const pinchRafRef = useRef<number | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const sidebarListRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const thumbRenderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const renderSeqRef = useRef(0);
  const docLoadEpochRef = useRef(0);
  const isMountedRef = useRef(true);
  const statusTimerRef = useRef<number | null>(null);
  const triggerClickTimerRef = useRef<number | null>(null);
  const renderedKeyRef = useRef<string>("");
  const lastGoodPdfBytesRef = useRef<Uint8Array | null>(null);
  const thumbnailsRef = useRef<Record<string, string>>({});
  const sourceTextsRef = useRef<Record<number, string>>({});
  const pendingSavedPagesRef = useRef<PdfPageSpec[] | null>(null);
  const savedBinaryRef = useRef<Uint8Array | null>(null);
  const cachedInlineB64Ref = useRef<{ bytes: Uint8Array | null; b64: string }>({
    bytes: null,
    b64: "",
  });
  const pagesRef = useRef<PdfPageSpec[]>(pages);
  pagesRef.current = pages;
  const pdfBytesRef = useRef<Uint8Array | null>(pdfBytes);
  pdfBytesRef.current = pdfBytes;
  const openInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // Keep latest callbacks in refs so parent re-renders never trigger PDF reloads or save loops
  const onSaveDataRef = useRef(onSaveData);
  const onRenameRef = useRef(onRename);
  const initialDataRef = useRef(initialData);
  const currentPageRef = useRef(currentPage);
  initialDataRef.current = initialData;
  currentPageRef.current = currentPage;
  useEffect(() => {
    onSaveDataRef.current = onSaveData;
  }, [onSaveData]);
  useEffect(() => {
    onRenameRef.current = onRename;
  }, [onRename]);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      statusTimerRef.current = null;
      setStatusMessage((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  // Auto-detect stylus presence silently on first pen pointer event (finger drawing works automatically until then)
  useEffect(() => {
    const detectPen = (e: PointerEvent) => {
      if (e.pointerType === "pen" && !stylusDetectedRef.current) {
        stylusDetectedRef.current = true;
        setStylusDetected(true);
      }
    };
    window.addEventListener("pointerdown", detectPen, { capture: true, passive: true });
    window.addEventListener("pointermove", detectPen, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", detectPen, { capture: true });
      window.removeEventListener("pointermove", detectPen, { capture: true });
    };
  }, []);

  // GPU Canvas Ink Painters (zero React re-renders during 120Hz drawing & whole-stroke eraser dimming)
  const paintLiveInkNow = useCallback(() => {
    liveInkRafRef.current = null;
    const liveCanvas = liveInkCanvasRef.current;
    if (!liveCanvas) return;
    const dims = canvasDimsRef.current;
    const curPen = penStyleRef.current;
    const pref = instrumentPrefsRef.current[curPen];
    renderLiveInkCanvas(
      liveCanvas,
      activeStrokeRef.current,
      dims.w,
      dims.h,
      zoomRef.current,
      curPen,
      pref.color,
      pref.strokeWidth,
      pref.opacity,
      snappedShapeRef.current,
      snappedAnchorOverlayRef.current
    );
  }, []);

  const scheduleLiveInkDraw = useCallback(() => {
    if (liveInkRafRef.current !== null) return;
    liveInkRafRef.current = window.requestAnimationFrame(paintLiveInkNow);
  }, [paintLiveInkNow]);

  const redrawCommittedInkNow = useCallback(() => {
    const inkCanvas = committedInkCanvasRef.current;
    if (!inkCanvas) return;
    const dims = canvasDimsRef.current;
    const curPage = currentPageRef.current;
    const curPageDraw = annotationsRef.current.filter(
      (a) => a.pageIndex === curPage && a.type === "draw" && a.points && a.points.length > 0
    );
    renderCommittedInkCanvas(
      inkCanvas,
      curPageDraw,
      dims.w,
      dims.h,
      zoomRef.current,
      pendingEraseIdsRef.current
    );
    // Clear live canvas right after committed layer has painted so strokes never blink for even 1 frame
    if (!activeStrokeRef.current) {
      paintLiveInkNow();
    }
  }, [paintLiveInkNow]);

  // Repaint committed ink layer ONLY when page, annotations, canvas size, or zoom change (0ms during drawing!)
  useEffect(() => {
    redrawCommittedInkNow();
  }, [annotations, currentPage, canvasDims, zoom, redrawCommittedInkNow]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (liveInkRafRef.current !== null) window.cancelAnimationFrame(liveInkRafRef.current);
      if (pinchRafRef.current !== null) window.cancelAnimationFrame(pinchRafRef.current);
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      if (triggerClickTimerRef.current !== null) window.clearTimeout(triggerClickTimerRef.current);
    };
  }, []);

  // Close compact top-right note menu on outside tap
  useEffect(() => {
    if (!showNoteMenu) return;
    const onDown = (e: PointerEvent) => {
      if (noteMenuRef.current && !noteMenuRef.current.contains(e.target as Node)) {
        setShowNoteMenu(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [showNoteMenu]);

  // Compute full-width edge-to-edge tablet/screen fit zoom cleanly (supports huge scanned PDFs down to 15%)
  const calcFitZoom = useCallback((pageNatW: number, stageW: number) => {
    const gutter = stageW < 1024 ? 14 : 36;
    const availW = Math.max(260, stageW - gutter);
    const maxCap = stageW < 1200 ? 2.15 : 1.72;
    return Math.max(0.15, Math.min(maxCap, +(availW / Math.max(1, pageNatW)).toFixed(3)));
  }, []);

  const computeFitZoom = useCallback(
    (pageNatW: number) => {
      const stageW =
        stageRef.current?.clientWidth ||
        (typeof window !== "undefined" ? window.innerWidth : 900);
      return calcFitZoom(pageNatW, stageW);
    },
    [calcFitZoom]
  );

  const fitZoom = useMemo(
    () => calcFitZoom(naturalPageW, stageSize.w),
    [calcFitZoom, naturalPageW, stageSize.w]
  );

  // Stable Fit Mode: locked horizontal axis, rock-solid corner-swipe guard, strict vertical navigation
  const isStableFit = autoFitWidth || zoom <= fitZoom + 0.035;
  const pageFitsVertically = canvasDims.h + 28 <= stageSize.h;

  const fitZoomRef = useRef(fitZoom);
  const isStableFitRef = useRef(isStableFit);
  fitZoomRef.current = fitZoom;
  isStableFitRef.current = isStableFit;

  // Keep page width fitted automatically on tablet rotation, resize, or sidebar toggle
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || typeof ResizeObserver === "undefined") return;
    const updateSize = () => {
      const w = stageEl.clientWidth;
      const h = stageEl.clientHeight;
      if (w > 0 && h > 0) {
        setStageSize((prev) =>
          Math.abs(prev.w - w) > 1 || Math.abs(prev.h - h) > 1 ? { w, h } : prev
        );
      }
      if (!autoFitRef.current) return;
      const target = computeFitZoom(naturalPageWRef.current);
      setZoom((prev) => (Math.abs(prev - target) > 0.015 ? target : prev));
      stageEl.scrollLeft = 0;
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [computeFitZoom]);

  // Enforce centered horizontal lock whenever Stable Fit engages
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !isStableFit) return;
    stageEl.scrollLeft = 0;
  }, [isStableFit]);

  // Reset scroll cleanly to top when switching pages
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    stageEl.scrollTop = 0;
    if (isStableFitRef.current) {
      stageEl.scrollLeft = 0;
    }
  }, [currentPage]);

  // Sync page-jump box when currentPage changes
  useEffect(() => {
    setPageJumpInput(String(currentPage + 1));
  }, [currentPage]);

  const applyLoadedDocument = useCallback(
    (
      bytes: Uint8Array,
      opts?: { template?: PdfPaperTemplateId; tone?: PdfPaperTone }
    ) => {
      const tpl = opts?.template ?? "blank";
      const tone = opts?.tone ?? "white";
      docLoadEpochRef.current += 1;
      pendingSavedPagesRef.current = null;
      renderedKeyRef.current = "";
      pagesRef.current = [];
      annotationsRef.current = [];
      undoStackRef.current = [];
      redoStackRef.current = [];
      pdfBytesRef.current = bytes;
      setPdfLoadError(null);
      setPasswordRequired(false);
      setPdfPassword("");
      setPdfPasswordInput("");
      setUndoStack([]);
      setRedoStack([]);
      setSelectedAnnId(null);
      setQuickPalette(null);
      setPages([]);
      setAnnotations([]);
      setWatermark("");
      setSearchQuery("");
      setNotePaperTemplate(tpl);
      setNotePaperTone(tone);
      setCurrentPage(0);
      setPdfBytes(bytes);
    },
    []
  );

  // Load initial PDF ONCE per mounted fileId (IndexedDB -> Cache Storage mirror -> base64 fallback).
  // NEVER destructively overwrite an existing PDF with a blank 1-page PDF if storage hiccups!
  // Never depends on initialData?.pdfBase64 so auto-saving never wipes or re-imports the active PDF!
  useEffect(() => {
    let cancelled = false;
    const myEpoch = docLoadEpochRef.current;
    const isStale = () => cancelled || docLoadEpochRef.current !== myEpoch;
    async function init() {
      setLoadingPdf(true);
      const initData = initialDataRef.current;
      const blobKey = initData?.blobKey || fileId;
      const expectedExistingPdf = Boolean(
        initData &&
          ((initData.byteLength && initData.byteLength > 0) ||
            (initData.pages && initData.pages.length > 0) ||
            (initData.annotations && initData.annotations.length > 0) ||
            Boolean(initData.blobKey))
      );

      try {
        let fromBlob = await loadPdfBinary(blobKey);
        if ((!fromBlob || fromBlob.byteLength === 0) && blobKey !== fileId) {
          fromBlob = await loadPdfBinary(fileId);
        }
        if (isStale()) return;

        if (fromBlob && fromBlob.byteLength > 0) {
          pendingSavedPagesRef.current = initData?.pages || null;
          if (blobKey !== fileId) {
            void savePdfBinary(fileId, fromBlob);
          }
          savedBinaryRef.current = fromBlob;
          setPdfLoadError(null);
          setPdfBytes(fromBlob);
          setAnnotations(initData?.annotations || []);
          setWatermark(initData?.watermark || "");
          setNotePaperTemplate(initData?.paperTemplate || "blank");
          setNotePaperTone(initData?.paperTone || "white");
          return;
        }

        if (initData?.pdfBase64) {
          const bytes = base64ToUint8(initData.pdfBase64);
          if (!isStale() && bytes.byteLength > 0) {
            pendingSavedPagesRef.current = initData.pages || null;
            savedBinaryRef.current = bytes;
            // Self-heal durable IndexedDB + Cache Storage mirror in background
            void savePdfBinary(fileId, bytes);
            if (blobKey !== fileId) {
              void savePdfBinary(blobKey, bytes);
            }
            setPdfLoadError(null);
            setPdfBytes(bytes);
            setAnnotations(initData.annotations || []);
            setWatermark(initData.watermark || "");
            setNotePaperTemplate(initData.paperTemplate || "blank");
            setNotePaperTone(initData.paperTone || "white");
            return;
          }
        }

        if (expectedExistingPdf) {
          // Preserve metadata/annotations in state and refuse to overwrite the file with a blank page!
          if (!isStale()) {
            setAnnotations(initData?.annotations || []);
            setWatermark(initData?.watermark || "");
            setNotePaperTemplate(initData?.paperTemplate || "blank");
            setNotePaperTone(initData?.paperTone || "white");
            setPdfLoadError(
              "Could not load this PDF from local offline storage right now. Tap Retry to reload it, or reopen the PDF from your device (your annotations are preserved)."
            );
          }
          return;
        }

        const blank = await generateBlankPdf(1);
        if (!isStale()) {
          pendingSavedPagesRef.current = null;
          setPdfLoadError(null);
          setPdfBytes(blank);
          setAnnotations([]);
          setWatermark("");
          setNotePaperTemplate("blank");
          setNotePaperTone("white");
        }
      } catch (err) {
        console.error("Failed to initialize PDF:", err);
        if (expectedExistingPdf) {
          if (!isStale()) {
            setAnnotations(initData?.annotations || []);
            setWatermark(initData?.watermark || "");
            setNotePaperTemplate(initData?.paperTemplate || "blank");
            setNotePaperTone(initData?.paperTone || "white");
            setPdfLoadError(
              "Offline storage was temporarily unavailable while opening this PDF. Tap Retry to reload it."
            );
          }
        } else {
          const blank = await generateBlankPdf(1);
          if (!isStale()) {
            pendingSavedPagesRef.current = null;
            setPdfBytes(blank);
            setAnnotations([]);
            setWatermark("");
          }
        }
      } finally {
        if (!isStale()) setLoadingPdf(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [fileId, storageRetrySeq]);

  // Handle quick-launch triggers from Home page
  useEffect(() => {
    if (!triggerAction) return;
    if (triggerAction === "upload") {
      if (triggerClickTimerRef.current !== null) {
        window.clearTimeout(triggerClickTimerRef.current);
      }
      triggerClickTimerRef.current = window.setTimeout(() => {
        triggerClickTimerRef.current = null;
        openInputRef.current?.click();
      }, 80);
    } else if (triggerAction === "merge") {
      setShowCombineModal(true);
    } else if (triggerAction === "images") {
      if (triggerClickTimerRef.current !== null) {
        window.clearTimeout(triggerClickTimerRef.current);
      }
      triggerClickTimerRef.current = window.setTimeout(() => {
        triggerClickTimerRef.current = null;
        imageInputRef.current?.click();
      }, 80);
    } else if (triggerAction === "signoff") {
      generateSignOffPdf()
        .then(async (b) => {
          await savePdfBinary(fileId, b);
          if (!isMountedRef.current) return;
          savedBinaryRef.current = b;
          applyLoadedDocument(b);
          onRenameRef.current("Approval & Sign-Off Form.pdf");
          flashStatus("Loaded Sign-Off Form template");
        })
        .catch((err) => {
          console.error("Failed to load Sign-Off Form:", err);
          if (isMountedRef.current) flashStatus("Unable to generate Sign-Off Form.");
        });
    } else if (triggerAction === "sample") {
      generateSampleMoonPdf()
        .then(async (b) => {
          await savePdfBinary(fileId, b);
          if (!isMountedRef.current) return;
          savedBinaryRef.current = b;
          applyLoadedDocument(b);
          onRenameRef.current("Multi-Page Review Sample.pdf");
          flashStatus("Loaded Multi-Page Review Sample");
        })
        .catch((err) => {
          console.error("Failed to load sample PDF:", err);
          if (isMountedRef.current) flashStatus("Unable to generate sample PDF.");
        });
    } else if (triggerAction === "blank") {
      generateBlankPdf(1)
        .then(async (b) => {
          await savePdfBinary(fileId, b);
          if (!isMountedRef.current) return;
          savedBinaryRef.current = b;
          applyLoadedDocument(b);
          onRenameRef.current("Untitled.pdf");
        })
        .catch((err) => {
          console.error("Failed to load blank PDF:", err);
          if (isMountedRef.current) flashStatus("Unable to create blank PDF.");
        });
    }
    onClearTriggerAction?.();
  }, [triggerAction, onClearTriggerAction, flashStatus, fileId, applyLoadedDocument]);

  // Open PDF document with PDF.js when bytes change — fast non-blocking open + clean worker destruction
  useEffect(() => {
    if (!pdfBytes) return;
    let cancelled = false;
    let currentTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function loadDoc() {
      setLoadingPdf(true);
      setPdfLoadError(null);
      renderedKeyRef.current = "";

      // Cancel any in-flight canvas or thumbnail renders and wait cleanly before destroying worker
      if (thumbRenderTaskRef.current) {
        const prevThumb = thumbRenderTaskRef.current;
        thumbRenderTaskRef.current = null;
        try {
          prevThumb.cancel();
          await prevThumb.promise;
        } catch {
          // ignore
        }
      }
      if (renderTaskRef.current) {
        const prevRender = renderTaskRef.current;
        renderTaskRef.current = null;
        try {
          prevRender.cancel();
          await prevRender.promise;
        } catch {
          // ignore
        }
      }
      pdfDocRef.current = null;
      if (loadingTaskRef.current) {
        const oldTask = loadingTaskRef.current;
        loadingTaskRef.current = null;
        try {
          await oldTask.destroy();
        } catch {
          // ignore
        }
      }

      if (cancelled) return;

      try {
        currentTask = pdfjsLib.getDocument(
          buildPdfDocumentOptions(
            pdfBytes!,
            pdfPassword ? { password: pdfPassword } : undefined
          ) as Parameters<typeof pdfjsLib.getDocument>[0]
        );
        loadingTaskRef.current = currentTask;
        const doc = await currentTask.promise;
        if (cancelled) {
          currentTask.destroy().catch(() => {});
          return;
        }
        pdfDocRef.current = doc;
        lastGoodPdfBytesRef.current = pdfBytes;
        setPasswordRequired(false);
        setPdfLoadError(null);
        thumbnailsRef.current = {};
        sourceTextsRef.current = {};

        // Restore persisted page order/deletions/rotations if valid for this binary, else default 0..N-1
        const savedSpecs = pendingSavedPagesRef.current;
        pendingSavedPagesRef.current = null;
        const validSaved =
          savedSpecs &&
          savedSpecs.length > 0 &&
          savedSpecs.every(
            (s) => s.isBlank || (s.sourcePageIndex >= 0 && s.sourcePageIndex < doc.numPages)
          );
        const initialPages: PdfPageSpec[] = validSaved
          ? savedSpecs!
          : Array.from({ length: doc.numPages }, (_, i) => ({
              id: uid("pg"),
              sourcePageIndex: i,
              rotationDelta: 0,
            }));

        setThumbnails({});
        setSourceTexts({});
        setMainReadySeq(0);
        setPages(initialPages);
        setVisibleRange({ start: 0, end: Math.min(5, Math.max(0, initialPages.length - 1)) });
        setCurrentPage((p) => Math.min(p, Math.max(0, initialPages.length - 1)));
        setDocVersion((v) => v + 1);
      } catch (err) {
        if (!cancelled && !isCancelError(err)) {
          const errObj = err as { name?: string; message?: string; code?: number } | null;
          if (errObj?.name === "PasswordException") {
            setPasswordRequired(true);
            setPdfLoadError(
              errObj.code === 2
                ? "Incorrect password. Please try again."
                : "This PDF is password protected."
            );
          } else {
            console.error("PDF load error:", err);
            const detail =
              errObj?.message && errObj.message.length < 180
                ? errObj.message
                : "This PDF could not be parsed or appears to be damaged.";
            setPdfLoadError(detail);
            flashStatus("Could not parse this PDF file.");
          }
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    }

    loadDoc();
    return () => {
      cancelled = true;
      if (currentTask) {
        if (loadingTaskRef.current === currentTask) {
          loadingTaskRef.current = null;
        }
        pdfDocRef.current = null;
        currentTask.destroy().catch(() => {});
      }
    };
  }, [pdfBytes, pdfPassword, renderRetrySeq, flashStatus]);

  // Render active page FIRST at crisp HiDPI — immediately cancels any competing thumbnail render
  const activeSpecId = activeSpec?.id ?? "";
  const activeSourceIndex = activeSpec?.sourcePageIndex ?? -1;
  const activeRotationDelta = activeSpec?.rotationDelta ?? 0;
  const activeIsBlank = Boolean(activeSpec?.isBlank);
  const activePaperTemplate: PdfPaperTemplateId = activeSpec?.paperTemplate ?? "blank";
  const activePaperTone: PdfPaperTone = activeSpec?.paperTone ?? "white";

  useEffect(() => {
    let cancelled = false;
    const mySeq = ++renderSeqRef.current;

    async function renderPage() {
      const canvas = canvasRef.current;
      if (!canvas || !activeSpecId) return;

      // Always preempt background thumbnail rendering so main page gets 100% worker priority
      if (thumbRenderTaskRef.current) {
        try {
          thumbRenderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        thumbRenderTaskRef.current = null;
      }

      // Wait for any previous render task on this canvas to cleanly cancel before reusing it
      if (renderTaskRef.current) {
        const prevTask = renderTaskRef.current;
        renderTaskRef.current = null;
        try {
          prevTask.cancel();
          await prevTask.promise;
        } catch {
          // expected RenderingCancelledException
        }
      }

      if (cancelled || renderSeqRef.current !== mySeq) return;

      // Fast path for inserted blank / templated pages (0ms, zero PDF.js call needed)
      if (activeIsBlank || activeSourceIndex < 0) {
        const [baseW, baseH] = getPaperDimensions(activePaperTemplate);
        const swap = activeRotationDelta % 180 !== 0;
        const natW = swap ? baseH : baseW;
        const natH = swap ? baseW : baseH;
        naturalPageWRef.current = natW;
        setNaturalPageW((prev) => (Math.abs(prev - natW) > 0.5 ? natW : prev));
        let effectiveZoom = zoom;
        if (autoFitRef.current) {
          const fit = computeFitZoom(natW);
          effectiveZoom = fit;
          if (Math.abs(fit - zoom) > 0.015) {
            setZoom(fit);
          }
        }
        const w = natW * effectiveZoom;
        const h = natH * effectiveZoom;
        const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
        const maxSide = 3072;
        const maxArea = 8_000_000;
        const sideCap = Math.min(
          1,
          maxSide / Math.max(1, w * rawDpr),
          maxSide / Math.max(1, h * rawDpr)
        );
        const areaRaw = w * rawDpr * (h * rawDpr);
        const areaCap = areaRaw > maxArea ? Math.sqrt(maxArea / areaRaw) : 1;
        const dpr = Math.max(0.25, rawDpr * Math.min(sideCap, areaCap));
        const renderKey = `blank:${docVersion}:${activeSpecId}:${activePaperTemplate}:${activePaperTone}:${activeRotationDelta}:${effectiveZoom.toFixed(3)}`;
        if (renderedKeyRef.current === renderKey && canvas.width > 0 && canvas.height > 0) {
          return;
        }
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        setCanvasDims({ w, h });
        const ctx = canvas.getContext("2d", { alpha: false });
        if (ctx) {
          renderPaperTemplateToCanvas(
            ctx,
            w,
            h,
            dpr,
            activePaperTemplate,
            activePaperTone,
            activeRotationDelta
          );
        }
        renderedKeyRef.current = renderKey;
        if (currentPageRef.current === 0) {
          const vKey = computeCoverVersionKey(pdfBytesRef.current?.byteLength, pagesRef.current[0]);
          const isPlainWhiteBlank =
            activePaperTemplate === "blank" && activePaperTone === "white";
          const thumb = snapshotCanvasToCoverThumb(
            canvas,
            vKey,
            pagesRef.current.length,
            isPlainWhiteBlank
          );
          if (thumb) {
            void savePdfCoverThumb(fileId, thumb);
          }
        }
        setMainReadySeq((s) => s + 1);
        return;
      }

      const doc = pdfDocRef.current;
      if (!doc) return;

      const safePageNum = Math.min(Math.max(1, activeSourceIndex + 1), doc.numPages);
      let offscreen: HTMLCanvasElement | null = null;
      try {
        const page = await doc.getPage(safePageNum);
        if (cancelled || renderSeqRef.current !== mySeq) return;

        const totalRotation = ((((page.rotate || 0) + activeRotationDelta) % 360) + 360) % 360;
        const unitViewport = page.getViewport({ scale: 1, rotation: totalRotation });
        naturalPageWRef.current = unitViewport.width;
        setNaturalPageW((prev) =>
          Math.abs(prev - unitViewport.width) > 0.5 ? unitViewport.width : prev
        );
        let effectiveZoom = zoom;
        if (autoFitRef.current) {
          const fit = computeFitZoom(unitViewport.width);
          effectiveZoom = fit;
          if (Math.abs(fit - zoom) > 0.015) {
            setZoom(fit);
          }
        }
        const renderKey = `pdf:${docVersion}:${activeSpecId}:${safePageNum}:${totalRotation}:${effectiveZoom.toFixed(3)}`;
        if (renderedKeyRef.current === renderKey && canvas.width > 0 && canvas.height > 0) {
          return;
        }

        const baseViewport = page.getViewport({ scale: effectiveZoom, rotation: totalRotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
        const maxBackingPx = 3072;
        const maxBackingArea = 8_000_000;
        const sideCap = Math.min(
          1,
          maxBackingPx / Math.max(1, baseViewport.width * dpr),
          maxBackingPx / Math.max(1, baseViewport.height * dpr)
        );
        const rawArea = baseViewport.width * dpr * (baseViewport.height * dpr);
        const areaCap = rawArea > maxBackingArea ? Math.sqrt(maxBackingArea / rawArea) : 1;
        const effDpr = Math.max(0.25, dpr * Math.min(sideCap, areaCap));

        // Fresh offscreen canvas per render avoids PDF.js #canvasInUse collisions & prevents white flicker
        offscreen = document.createElement("canvas");
        const backingW = Math.max(1, Math.floor(baseViewport.width * effDpr));
        const backingH = Math.max(1, Math.floor(baseViewport.height * effDpr));
        offscreen.width = backingW;
        offscreen.height = backingH;

        const offCtx = offscreen.getContext("2d", { alpha: false });
        if (!offCtx) return;
        offCtx.setTransform(1, 0, 0, 1, 0, 0);
        offCtx.fillStyle = "#FFFFFF";
        offCtx.fillRect(0, 0, backingW, backingH);

        const scaleX = backingW / Math.max(1, baseViewport.width);
        const scaleY = backingH / Math.max(1, baseViewport.height);
        const renderTransform =
          Math.abs(scaleX - 1) > 0.001 || Math.abs(scaleY - 1) > 0.001
            ? [scaleX, 0, 0, scaleY, 0, 0]
            : undefined;

        const task = page.render({
          canvasContext: offCtx,
          viewport: baseViewport,
          canvas: offscreen,
          transform: renderTransform,
        });
        renderTaskRef.current = task;
        try {
          await task.promise;
        } finally {
          if (renderTaskRef.current === task) {
            renderTaskRef.current = null;
          }
        }
        if (!cancelled && renderSeqRef.current === mySeq) {
          // Atomic single-frame swap onto visible canvas (zero blank flicker)
          canvas.width = backingW;
          canvas.height = backingH;
          canvas.style.width = `${baseViewport.width}px`;
          canvas.style.height = `${baseViewport.height}px`;
          const visCtx = canvas.getContext("2d", { alpha: false });
          if (visCtx) {
            visCtx.setTransform(1, 0, 0, 1, 0, 0);
            visCtx.drawImage(offscreen, 0, 0);
          }
          renderedKeyRef.current = renderKey;
          workerRecoveryAttemptedRef.current = false;
          setPdfLoadError(null);
          setCanvasDims({ w: baseViewport.width, h: baseViewport.height });

          if (currentPageRef.current === 0) {
            const vKey = computeCoverVersionKey(
              pdfBytesRef.current?.byteLength,
              pagesRef.current[0]
            );
            const thumb = snapshotCanvasToCoverThumb(
              canvas,
              vKey,
              pagesRef.current.length,
              false
            );
            if (thumb) {
              void savePdfCoverThumb(fileId, thumb);
            }
          }
          setMainReadySeq((s) => s + 1);
        }
      } catch (err) {
        if (!cancelled && !isCancelError(err)) {
          if (isWorkerDestroyedError(err) && pdfBytesRef.current && !workerRecoveryAttemptedRef.current) {
            // Safari/iOS can suspend or terminate Web Workers when backgrounded; auto-reopen once cleanly
            workerRecoveryAttemptedRef.current = true;
            renderedKeyRef.current = "";
            setRenderRetrySeq((s) => s + 1);
          } else {
            console.error("PDF page render error:", err);
            setPdfLoadError("Could not render this PDF page. Try retrying or reopening the file.");
          }
        }
      } finally {
        if (offscreen) {
          offscreen.width = 0;
          offscreen.height = 0;
        }
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [
    docVersion,
    activeSpecId,
    activeSourceIndex,
    activeRotationDelta,
    activeIsBlank,
    activePaperTemplate,
    activePaperTone,
    zoom,
    renderRetrySeq,
    canvasRecoverySeq,
  ]);

  // Recover purged Safari/iOS GPU canvas backing stores and suspended PDF.js workers when
  // returning from background, Control Center (Airplane Mode), or network transitions
  useEffect(() => {
    const triggerCanvasRecovery = () => {
      renderedKeyRef.current = "";
      redrawCommittedInkNow();
      if (!pdfBytesRef.current) {
        if (pdfLoadErrorRef.current) {
          setStorageRetrySeq((s) => s + 1);
        }
        return;
      }
      if (!pdfDocRef.current) {
        setRenderRetrySeq((s) => s + 1);
      } else {
        setCanvasRecoverySeq((s) => s + 1);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerCanvasRecovery();
      }
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        triggerCanvasRecovery();
      }
    };
    const onNetworkFlip = () => {
      if (document.visibilityState === "visible") {
        renderedKeyRef.current = "";
        redrawCommittedInkNow();
        if (pdfBytesRef.current && pdfDocRef.current) {
          setCanvasRecoverySeq((s) => s + 1);
        }
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("offline", onNetworkFlip);
    window.addEventListener("online", onNetworkFlip);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("offline", onNetworkFlip);
      window.removeEventListener("online", onNetworkFlip);
    };
  }, [redrawCommittedInkNow]);

  // Track which sidebar thumbnail cards are scrolled into view (throttled via rAF)
  const handleSidebarScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = sidebarListRef.current;
      if (!el) return;
      const estItemHeight = 148;
      const start = Math.max(0, Math.floor(el.scrollTop / estItemHeight) - 1);
      const end = Math.min(
        Math.max(0, pagesRef.current.length - 1),
        Math.ceil((el.scrollTop + el.clientHeight) / estItemHeight) + 1
      );
      setVisibleRange((prev) =>
        prev.start === start && prev.end === end ? prev : { start, end }
      );
    });
  }, []);

  // Viewport-only background thumbnail rendering — runs strictly AFTER main page paints,
  // renders only the ~5-7 visible cards, yields 80ms between cards, and caches by sourcePage:rotation
  useEffect(() => {
    const activeDoc = pdfDocRef.current;
    if (!activeDoc || pages.length === 0 || docVersion === 0 || mainReadySeq === 0) return;

    const specsToRender: Array<{ key: string; spec: PdfPageSpec }> = [];
    const seen = new Set<string>();
    const start = Math.max(0, Math.min(visibleRange.start, pages.length - 1));
    const end = Math.min(pages.length - 1, visibleRange.end);

    for (let i = start; i <= end; i++) {
      const spec = pages[i];
      if (!spec) continue;
      if (spec.isBlank || spec.sourcePageIndex < 0) {
        const isStyledBlank =
          (spec.paperTemplate && spec.paperTemplate !== "blank") ||
          (spec.paperTone && spec.paperTone !== "white");
        if (!isStyledBlank) continue;
      }
      const key = thumbKeyFor(spec);
      if (!thumbnailsRef.current[key] && !seen.has(key)) {
        seen.add(key);
        specsToRender.push({ key, spec });
      }
    }

    // Also include active page thumbnail if missing
    const curSpec = pages[currentPage];
    if (curSpec) {
      const isPlainWhiteBlank =
        (curSpec.isBlank || curSpec.sourcePageIndex < 0) &&
        (!curSpec.paperTemplate || curSpec.paperTemplate === "blank") &&
        (!curSpec.paperTone || curSpec.paperTone === "white");
      if (!isPlainWhiteBlank) {
        const curKey = thumbKeyFor(curSpec);
        if (!thumbnailsRef.current[curKey] && !seen.has(curKey)) {
          seen.add(curKey);
          specsToRender.unshift({ key: curKey, spec: curSpec });
        }
      }
    }

    if (specsToRender.length === 0) return;

    let cancelled = false;

    async function renderVisibleThumbnails() {
      // Brief quiet period so rapid clicking/deleting/jumping never queues unnecessary thumbnail renders
      await new Promise((r) => setTimeout(r, 240));
      if (cancelled || pdfDocRef.current !== activeDoc) return;

      const tCanvas = document.createElement("canvas");
      const tCtx = tCanvas.getContext("2d", { alpha: false });
      if (!tCtx) return;

      for (const { key, spec } of specsToRender) {
        if (cancelled || pdfDocRef.current !== activeDoc) break;
        if (thumbnailsRef.current[key]) continue;

        try {
          if (spec.isBlank || spec.sourcePageIndex < 0) {
            const tplId = spec.paperTemplate ?? "blank";
            const tone = spec.paperTone ?? "white";
            const [baseW, baseH] = getPaperDimensions(tplId);
            const swap = spec.rotationDelta % 180 !== 0;
            const effW = swap ? baseH : baseW;
            const effH = swap ? baseW : baseH;
            const tScale = 0.22;
            const tw = Math.max(1, Math.floor(effW * tScale));
            const th = Math.max(1, Math.floor(effH * tScale));
            tCanvas.width = tw;
            tCanvas.height = th;
            renderPaperTemplateToCanvas(tCtx, tw, th, 1, tplId, tone, spec.rotationDelta);
            const dataUrl = tCanvas.toDataURL("image/jpeg", 0.72);
            thumbnailsRef.current = { ...thumbnailsRef.current, [key]: dataUrl };
            setThumbnails((prev) => ({ ...prev, [key]: dataUrl }));
            continue;
          }

          const page = await activeDoc!.getPage(spec.sourcePageIndex + 1);
          if (cancelled || pdfDocRef.current !== activeDoc) break;

          const totalRotation = ((((page.rotate || 0) + spec.rotationDelta) % 360) + 360) % 360;
          const vp = page.getViewport({ scale: 0.16, rotation: totalRotation });
          tCanvas.width = Math.max(1, Math.floor(vp.width));
          tCanvas.height = Math.max(1, Math.floor(vp.height));
          tCtx.fillStyle = "#FFFFFF";
          tCtx.fillRect(0, 0, tCanvas.width, tCanvas.height);

          const renderTask = page.render({ canvasContext: tCtx, viewport: vp, canvas: tCanvas });
          thumbRenderTaskRef.current = renderTask;
          try {
            await renderTask.promise;
          } finally {
            if (thumbRenderTaskRef.current === renderTask) {
              thumbRenderTaskRef.current = null;
            }
          }
          if (cancelled || pdfDocRef.current !== activeDoc) break;

          const dataUrl = tCanvas.toDataURL("image/jpeg", 0.6);
          thumbnailsRef.current = { ...thumbnailsRef.current, [key]: dataUrl };
          setThumbnails((prev) => ({ ...prev, [key]: dataUrl }));

          const curActiveSpec = pagesRef.current[currentPageRef.current];
          if (!curActiveSpec || curActiveSpec.sourcePageIndex !== spec.sourcePageIndex) {
            try {
              page.cleanup();
            } catch {
              // ignore
            }
          }
        } catch (err) {
          if (!isCancelError(err)) {
            // Skip failed thumbnail without interrupting the rest
          }
        }

        // Generous yield between thumbnails so the UI stays 100% responsive even on dense vector PDFs
        await new Promise((r) => setTimeout(r, 80));
      }

      tCanvas.width = 0;
      tCanvas.height = 0;
    }

    renderVisibleThumbnails();
    return () => {
      cancelled = true;
      if (thumbRenderTaskRef.current) {
        try {
          thumbRenderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        thumbRenderTaskRef.current = null;
      }
    };
  }, [docVersion, mainReadySeq, visibleRange.start, visibleRange.end, pages, currentPage]);

  // Lazy progressive text indexing ONLY when user actually searches
  useEffect(() => {
    const q = searchQuery.trim();
    const doc = pdfDocRef.current;
    if (!q || !doc || pages.length === 0) return;

    // Only index unique source pages that still exist in the document and aren't indexed yet
    const neededSourceIndices: number[] = [];
    const seen = new Set<number>();
    for (const spec of pages) {
      if (
        !spec.isBlank &&
        spec.sourcePageIndex >= 0 &&
        !seen.has(spec.sourcePageIndex) &&
        sourceTextsRef.current[spec.sourcePageIndex] === undefined
      ) {
        seen.add(spec.sourcePageIndex);
        neededSourceIndices.push(spec.sourcePageIndex);
      }
    }
    if (neededSourceIndices.length === 0) return;

    let cancelled = false;

    async function indexRemainingText() {
      setIndexingSearch(true);
      try {
        for (let idx = 0; idx < neededSourceIndices.length; idx++) {
          const srcIdx = neededSourceIndices[idx];
          if (cancelled || pdfDocRef.current !== doc) break;
          if (sourceTextsRef.current[srcIdx] !== undefined) continue;

          try {
            const page = await doc!.getPage(srcIdx + 1);
            if (cancelled || pdfDocRef.current !== doc) break;
            const content = await page.getTextContent();
            if (cancelled || pdfDocRef.current !== doc) break;
            const str = content.items
              .map((it) => ("str" in it ? it.str : ""))
              .join(" ")
              .replace(/\s+/g, " ")
              .trim();
            sourceTextsRef.current[srcIdx] = str;
            if (idx % 5 === 4 || idx === neededSourceIndices.length - 1) {
              setSourceTexts({ ...sourceTextsRef.current });
              await new Promise((r) => setTimeout(r, 16));
            }
            const curActiveSpec = pagesRef.current[currentPageRef.current];
            if (!curActiveSpec || curActiveSpec.sourcePageIndex !== srcIdx) {
              try {
                page.cleanup();
              } catch {
                // ignore
              }
            }
          } catch {
            sourceTextsRef.current[srcIdx] = "";
          }
        }
        if (!cancelled && pdfDocRef.current === doc) {
          setSourceTexts({ ...sourceTextsRef.current });
        }
      } finally {
        if (!cancelled) setIndexingSearch(false);
      }
    }

    indexRemainingText();
    return () => {
      cancelled = true;
    };
  }, [searchQuery, docVersion, pages]);

  // Persist binary to IndexedDB ONLY when pdfBytes changes + cached inline base64 (never re-encoded per stroke!)
  const persistPayloadRef = useRef<() => void>(() => {});
  persistPayloadRef.current = () => {
    const curBytes = pdfBytesRef.current;
    const curPages = pagesRef.current;
    if (!curBytes || curPages.length === 0) return;
    if (cachedInlineB64Ref.current.bytes !== curBytes) {
      cachedInlineB64Ref.current = {
        bytes: curBytes,
        b64: curBytes.byteLength < INLINE_BASE64_LIMIT ? uint8ToBase64(curBytes) : "",
      };
    }
    onSaveDataRef.current(
      {
        pdfBase64: cachedInlineB64Ref.current.b64,
        blobKey: fileId,
        byteLength: curBytes.byteLength,
        pages: curPages,
        annotations: annotationsRef.current,
        watermark,
        paperTemplate: notePaperTemplate,
        paperTone: notePaperTone,
      },
      `${curPages.length} page${curPages.length === 1 ? "" : "s"}${
        notePaperTemplate !== "blank"
          ? ` · ${getPaperTemplateMeta(notePaperTemplate).shortName}`
          : ""
      }`
    );
  };

  useEffect(() => {
    if (!pdfBytes || pages.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (savedBinaryRef.current !== pdfBytes) {
        await savePdfBinary(fileId, pdfBytes);
        if (cancelled) return;
        savedBinaryRef.current = pdfBytes;
      }
      if (!cancelled) {
        persistPayloadRef.current();
      }
    }, 900);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pdfBytes, pages, annotations, watermark, notePaperTemplate, notePaperTone, fileId]);

  useEffect(() => {
    const flushNow = () => {
      const curBytes = pdfBytesRef.current;
      if (curBytes && savedBinaryRef.current !== curBytes) {
        savedBinaryRef.current = curBytes;
        void savePdfBinary(fileId, curBytes);
      }
      persistPayloadRef.current();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushNow();
      }
    };
    window.addEventListener("moon-flush-editors", flushNow);
    window.addEventListener("beforeunload", flushNow);
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("moon-flush-editors", flushNow);
      window.removeEventListener("beforeunload", flushNow);
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flushNow();
    };
  }, [fileId]);

  const clearGestureTimers = useCallback(() => {
    if (holdShapeTimerRef.current !== null) {
      window.clearTimeout(holdShapeTimerRef.current);
      holdShapeTimerRef.current = null;
    }
    if (quickPaletteTimerRef.current !== null) {
      window.clearTimeout(quickPaletteTimerRef.current);
      quickPaletteTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearGestureTimers, [clearGestureTimers]);

  // Reset any lingering pointer/gesture state & release toolbar button focus on every tool switch
  // (Prevents Safari/WebKit from swallowing the very first Apple Pencil stroke after switching tools)
  useEffect(() => {
    clearGestureTimers();
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    suppressedPointerIdRef.current = null;
    erasingActiveRef.current = false;
    eraseSnapshotPushedRef.current = false;
    if (pendingEraseIdsRef.current.size > 0) {
      pendingEraseIdsRef.current = new Set();
      redrawCommittedInkNow();
    }
    dragBoxRef.current = null;
    movingAnnRef.current = null;
    shapeDragStartRef.current = null;
    snappedBaseRef.current = null;
    holdAnchorPxRef.current = null;
    activeStrokeRef.current = null;
    snappedShapeRef.current = null;
    snappedAnchorOverlayRef.current = null;
    setDragBox(null);
    paintLiveInkNow();

    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement && activeEl.tagName === "BUTTON") {
      activeEl.blur();
    }
  }, [tool, penStyle, activeShapeKind, clearGestureTimers, paintLiveInkNow, redrawCommittedInkNow]);

  const commitAnnotationsWithUndo = useCallback(
    (updater: (prev: PdfAnnotation[]) => PdfAnnotation[]) => {
      const prev = annotationsRef.current;
      const next = updater(prev);
      if (next === prev) return;
      annotationsRef.current = next;
      const nextUndo = [...undoStackRef.current.slice(-59), prev];
      undoStackRef.current = nextUndo;
      redoStackRef.current = [];
      setAnnotations(next);
      setUndoStack(nextUndo);
      setRedoStack([]);
    },
    []
  );

  const transformAnnotationsAndHistory = useCallback(
    (transform: (list: PdfAnnotation[]) => PdfAnnotation[]) => {
      const nextAnns = transform(annotationsRef.current);
      const nextUndo = undoStackRef.current.map(transform);
      const nextRedo = redoStackRef.current.map(transform);
      annotationsRef.current = nextAnns;
      undoStackRef.current = nextUndo;
      redoStackRef.current = nextRedo;
      setAnnotations(nextAnns);
      setUndoStack(nextUndo);
      setRedoStack(nextRedo);
    },
    []
  );

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    const nextUndo = stack.slice(0, -1);
    const nextRedo = [...redoStackRef.current.slice(-59), annotationsRef.current];
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    annotationsRef.current = previous;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    setAnnotations(previous);
    setSelectedAnnId(null);
  }, []);

  const handleRedo = useCallback(() => {
    const rStack = redoStackRef.current;
    if (rStack.length === 0) return;
    const next = rStack[rStack.length - 1];
    const nextRedo = rStack.slice(0, -1);
    const nextUndo = [...undoStackRef.current.slice(-59), annotationsRef.current];
    redoStackRef.current = nextRedo;
    undoStackRef.current = nextUndo;
    annotationsRef.current = next;
    setRedoStack(nextRedo);
    setUndoStack(nextUndo);
    setAnnotations(next);
    setSelectedAnnId(null);
  }, []);

  const handleChangeGestureConfig = useCallback(
    (patch: Partial<PdfGestureConfig>) => {
      setLocalGestureConfig((prev) => ({ ...prev, ...patch }));
      if (onUpdatePdfSettings) {
        const mapped: Partial<WorkspaceSettings> = {};
        if (patch.palmRejection !== undefined) mapped.pdfPalmRejection = patch.palmRejection;
        if (patch.holdShape !== undefined) mapped.pdfGestureHoldShape = patch.holdShape;
        if (patch.touchUndoRedo !== undefined) mapped.pdfGestureTouchUndoRedo = patch.touchUndoRedo;
        if (patch.quickRadial !== undefined) mapped.pdfGestureQuickRadial = patch.quickRadial;
        if (patch.barrelToggle !== undefined) mapped.pdfGestureBarrelToggle = patch.barrelToggle;
        onUpdatePdfSettings(mapped);
      }
    },
    [onUpdatePdfSettings]
  );

  const handleAddCustomColor = useCallback(
    (hex: string) => {
      const upper = hex.toUpperCase();
      const next = [...customColors.filter((c) => c.toUpperCase() !== upper), upper].slice(-12);
      setLocalCustomColors(next);
      onUpdatePdfSettings?.({ pdfCustomColors: next });
    },
    [customColors, onUpdatePdfSettings]
  );

  const handleRemoveCustomColor = useCallback(
    (hex: string) => {
      const upper = hex.toUpperCase();
      const next = customColors.filter((c) => c.toUpperCase() !== upper);
      setLocalCustomColors(next);
      onUpdatePdfSettings?.({ pdfCustomColors: next });
    },
    [customColors, onUpdatePdfSettings]
  );

  const handleUpdateInstrumentPref = useCallback(
    (style: ActivePenInstrument, patch: Partial<InstrumentPrefs>) => {
      setInstrumentPrefs((prev) => ({
        ...prev,
        [style]: { ...prev[style], ...patch },
      }));
    },
    []
  );

  const handleChangeTextColor = useCallback(
    (hex: string) => {
      setTextColor(hex);
      if (selectedAnnId) {
        setAnnotations((prev) =>
          prev.map((a) =>
            a.id === selectedAnnId && (a.type === "text" || a.type === "highlight" || a.type === "stamp")
              ? { ...a, color: hex }
              : a
          )
        );
      }
    },
    [selectedAnnId]
  );

  const handleChangeFontSize = useCallback(
    (size: number) => {
      setFontSize(size);
      if (selectedAnnId) {
        setAnnotations((prev) =>
          prev.map((a) => (a.id === selectedAnnId && a.type === "text" ? { ...a, fontSize: size } : a))
        );
      }
    },
    [selectedAnnId]
  );

  // Keyboard shortcuts: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  // Unified Touch & Wheel Stage Controller:
  // 1) Corner-swipe guard (swiping up from corners never pulls or moves the note)
  // 2) Stable Fit strict vertical lock & multi-page up/down navigation
  // 3) Smooth 60fps 2-finger pinch-to-zoom & Ctrl/Cmd+Wheel zoom with magnetic snap-back to Stable Fit
  // 4) Stylus scroll prevention + 2-finger Undo / 3-finger Redo taps
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    let tapStartTime = 0;
    let maxTouchCount = 0;
    let movedTooFar = false;
    const startPositions = new Map<number, { x: number; y: number }>();

    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    let pinchScale = 1;
    let pinchActivated = false;
    let pinchOriginX = 50;
    let pinchOriginY = 20;

    let cornerSwipeLocked = false;
    let singleTracking = false;
    let singleStartX = 0;
    let singleStartY = 0;
    let singleLastX = 0;
    let singleLastY = 0;
    let singleStartScrollTop = 0;
    let singleStartMaxScroll = 0;

    let wheelEdgeAccum = 0;
    let lastPageTurnAt = 0;
    let activeStylusPointerId: number | null = null;

    const onPointerDownCapture = (ev: PointerEvent) => {
      if (ev.pointerType === "pen") {
        activeStylusPointerId = ev.pointerId;
      }
    };
    const onPointerEndCapture = (ev: PointerEvent) => {
      if (activeStylusPointerId === ev.pointerId) {
        activeStylusPointerId = null;
      }
    };

    const isInteractiveTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el?.closest("[data-studio-toolbar], [data-quick-palette], button, input, textarea, select")
      );
    };

    const isCornerTouch = (clientX: number, clientY: number) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = stageEl.getBoundingClientRect();
      const nearViewportCorner =
        (clientX <= 86 || clientX >= vw - 86) && (clientY <= 86 || clientY >= vh - 86);
      const relX = clientX - rect.left;
      const relY = clientY - rect.top;
      const nearStageCorner =
        (relX <= 86 || relX >= rect.width - 86) && (relY <= 86 || relY >= rect.height - 86);
      return nearViewportCorner || nearStageCorner;
    };

    const snapToStableFit = () => {
      const targetFit = fitZoomRef.current;
      setAutoFitWidth(true);
      setZoom(targetFit);
      requestAnimationFrame(() => {
        if (stageRef.current) stageRef.current.scrollLeft = 0;
      });
    };

    const applyPinchDomTransform = (scale: number, ox: number, oy: number) => {
      const card = pageCardRef.current;
      if (!card) return;
      card.style.willChange = "transform";
      card.style.transformOrigin = `${ox}% ${oy}%`;
      card.style.transform = `scale(${scale})`;
    };

    const clearPinchDomTransform = () => {
      if (pinchRafRef.current !== null) {
        window.cancelAnimationFrame(pinchRafRef.current);
        pinchRafRef.current = null;
      }
      const card = pageCardRef.current;
      if (!card) return;
      card.style.transform = "";
      card.style.transformOrigin = "";
      card.style.willChange = "";
    };

    const cancelAccidentalTouchStroke = () => {
      if (activePointerTypeRef.current !== "touch") return;
      const elapsed = performance.now() - strokeStartTimeRef.current;
      if (elapsed > 240 && strokeMaxTravelPxRef.current > 46) return;
      clearGestureTimers();
      if (activePointerIdRef.current !== null) {
        try {
          overlayRef.current?.releasePointerCapture(activePointerIdRef.current);
        } catch {
          // ignore
        }
        activePointerIdRef.current = null;
      }
      activePointerTypeRef.current = null;
      activeStrokeRef.current = null;
      snappedShapeRef.current = null;
      snappedAnchorOverlayRef.current = null;
      shapeDragStartRef.current = null;
      snappedBaseRef.current = null;
      erasingActiveRef.current = false;
      if (pendingEraseIdsRef.current.size > 0) {
        pendingEraseIdsRef.current = new Set();
        redrawCommittedInkNow();
      }
      if (dragBoxRef.current) {
        dragBoxRef.current = null;
        setDragBox(null);
      }
      paintLiveInkNow();
    };

    const onTouchStart = (ev: TouchEvent) => {
      if (isInteractiveTarget(ev.target)) return;

      const touches = Array.from(ev.touches) as Array<Touch & { touchType?: string }>;
      const isStylusTouch =
        touches.some((t) => t.touchType === "stylus") ||
        activeStylusPointerId !== null;
      const activeTool = toolRef.current;
      const isMarkupTool =
        activeTool === "draw" ||
        activeTool === "shape" ||
        activeTool === "eraser" ||
        activeTool === "highlight" ||
        activeTool === "redact";
      const fingerDrawingAllowed = isMarkupTool && !effectivePalmRejectionRef.current;

      // Multi-finger Undo/Redo tap candidate tracking
      if (!isStylusTouch && gestureConfigRef.current.touchUndoRedo) {
        if (ev.touches.length === ev.changedTouches.length) {
          tapStartTime = performance.now();
          maxTouchCount = ev.touches.length;
          movedTooFar = false;
          startPositions.clear();
        } else {
          maxTouchCount = Math.max(maxTouchCount, ev.touches.length);
        }
        for (const t of Array.from(ev.changedTouches)) {
          startPositions.set(t.identifier, { x: t.clientX, y: t.clientY });
        }
      }

      if (ev.touches.length === 2) {
        // Two-finger pinch-to-zoom candidate: cancel any just-started single-finger ink dot cleanly
        cancelAccidentalTouchStroke();
        ev.preventDefault();
        cornerSwipeLocked = false;
        singleTracking = false;
        const [t0, t1] = [ev.touches[0], ev.touches[1]];
        pinchStartDist = Math.max(20, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
        pinchStartZoom = zoomRef.current;
        pinchScale = 1;
        pinchActivated = false;
        const pageRect = pageCardRef.current?.getBoundingClientRect();
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        pinchOriginX =
          pageRect && pageRect.width > 0
            ? Math.max(0, Math.min(100, ((midX - pageRect.left) / pageRect.width) * 100))
            : 50;
        pinchOriginY =
          pageRect && pageRect.height > 0
            ? Math.max(0, Math.min(100, ((midY - pageRect.top) / pageRect.height) * 100))
            : 20;
        return;
      }

      if (ev.touches.length >= 3) {
        cancelAccidentalTouchStroke();
        if (pinchActivated) {
          clearPinchDomTransform();
          isPinchingRef.current = false;
        }
        pinchStartDist = 0;
        pinchActivated = false;
        singleTracking = false;
        cornerSwipeLocked = false;
        return;
      }

      if (isStylusTouch || (fingerDrawingAllowed && touches.length === 1)) {
        ev.preventDefault();
        singleTracking = false;
        cornerSwipeLocked = false;
        return;
      }

      if (ev.touches.length === 1 && !isStylusTouch) {
        pinchStartDist = 0;
        pinchActivated = false;
        const t = ev.touches[0];
        cornerSwipeLocked = isCornerTouch(t.clientX, t.clientY);
        singleTracking = true;
        singleStartX = t.clientX;
        singleStartY = t.clientY;
        singleLastX = t.clientX;
        singleLastY = t.clientY;
        singleStartScrollTop = stageEl.scrollTop;
        singleStartMaxScroll = Math.max(0, stageEl.scrollHeight - stageEl.clientHeight);
        return;
      }
    };

    const onTouchMove = (ev: TouchEvent) => {
      const touches = Array.from(ev.touches) as Array<Touch & { touchType?: string }>;
      if (
        touches.some((t) => t.touchType === "stylus") ||
        activeStylusPointerId !== null ||
        (activePointerIdRef.current !== null && ev.touches.length === 1)
      ) {
        ev.preventDefault();
        return;
      }

      if (startPositions.size > 0 && !movedTooFar) {
        for (const t of Array.from(ev.changedTouches)) {
          const orig = startPositions.get(t.identifier);
          if (orig && Math.hypot(t.clientX - orig.x, t.clientY - orig.y) > 18) {
            movedTooFar = true;
            break;
          }
        }
      }

      // Active 2-finger pinch-to-zoom (direct GPU transform — zero React re-renders during pinch!)
      if (ev.touches.length === 2 && pinchStartDist > 0) {
        ev.preventDefault();
        const [t0, t1] = [ev.touches[0], ev.touches[1]];
        const curDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        if (!pinchActivated && Math.abs(curDist - pinchStartDist) > 10) {
          pinchActivated = true;
          isPinchingRef.current = true;
          movedTooFar = true;
        }
        if (pinchActivated) {
          const fit = fitZoomRef.current;
          const minZoom = Math.max(0.15, fit * 0.55);
          const maxZoom = 3.0;
          const rawZoom = pinchStartZoom * (curDist / pinchStartDist);
          const clampedZoom = Math.max(minZoom, Math.min(maxZoom, rawZoom));
          // Subtle magnetic pull when passing right over original Stable Fit size
          const previewZoom =
            Math.abs(clampedZoom - fit) <= fit * 0.045 ? fit : clampedZoom;
          pinchScale = previewZoom / Math.max(0.1, pinchStartZoom);
          if (pinchRafRef.current === null) {
            pinchRafRef.current = window.requestAnimationFrame(() => {
              pinchRafRef.current = null;
              applyPinchDomTransform(pinchScale, pinchOriginX, pinchOriginY);
            });
          }
        }
        return;
      }

      // Single-finger guards: Corner-Swipe Lock + Stable Fit horizontal/bounce lock
      if (ev.touches.length === 1 && singleTracking) {
        const t = ev.touches[0];
        singleLastX = t.clientX;
        singleLastY = t.clientY;

        if (cornerSwipeLocked) {
          ev.preventDefault();
          return;
        }

        if (isStableFitRef.current) {
          if (stageEl.scrollLeft !== 0) stageEl.scrollLeft = 0;
          const dx = t.clientX - singleStartX;
          const dy = t.clientY - singleStartY;
          const maxScroll = Math.max(0, stageEl.scrollHeight - stageEl.clientHeight);

          // If page fits completely vertically, block ALL native bounce/lift
          if (maxScroll <= 4) {
            ev.preventDefault();
            return;
          }
          // Block horizontal drag or rubber-banding past top/bottom edges
          if (
            (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 8) ||
            (stageEl.scrollTop <= 0 && dy > 2) ||
            (stageEl.scrollTop >= maxScroll - 1 && dy < -2)
          ) {
            ev.preventDefault();
          }
        }
      }
    };

    const onTouchEnd = (ev: TouchEvent) => {
      if (ev.type === "touchcancel") {
        if (pinchActivated) {
          clearPinchDomTransform();
        }
        pinchActivated = false;
        pinchStartDist = 0;
        isPinchingRef.current = false;
        singleTracking = false;
        cornerSwipeLocked = false;
        maxTouchCount = 0;
        startPositions.clear();
        return;
      }

      // Commit active pinch zoom
      if (pinchActivated && ev.touches.length < 2) {
        const fit = fitZoomRef.current;
        const minZoom = Math.max(0.15, fit * 0.55);
        const maxZoom = 3.0;
        const rawNext = Math.max(
          minZoom,
          Math.min(maxZoom, +(pinchStartZoom * pinchScale).toFixed(3))
        );
        pinchActivated = false;
        pinchStartDist = 0;
        isPinchingRef.current = false;
        clearPinchDomTransform();

        const comingFromZoomedIn = pinchStartZoom > fit * 1.03;
        const shouldSnapStable = comingFromZoomedIn
          ? rawNext >= fit * 0.8 && rawNext <= fit * 1.09
          : Math.abs(rawNext - fit) <= fit * 0.09;

        if (shouldSnapStable) {
          snapToStableFit();
        } else {
          setAutoFitWidth(false);
          setZoom(rawNext);
        }
        if (ev.touches.length === 0) {
          maxTouchCount = 0;
          startPositions.clear();
        }
        return;
      }

      if (ev.touches.length < 2) {
        pinchStartDist = 0;
      }

      // Stable-Mode vertical page-to-page navigation when swiping cleanly up/down at boundary
      if (
        ev.touches.length === 0 &&
        singleTracking &&
        !cornerSwipeLocked &&
        !isPinchingRef.current &&
        isStableFitRef.current &&
        numPagesRef.current > 1
      ) {
        const dx = singleLastX - singleStartX;
        const dy = singleLastY - singleStartY;
        const isStrictVertical = Math.abs(dy) >= 58 && Math.abs(dy) > Math.abs(dx) * 1.75;
        if (isStrictVertical) {
          const total = numPagesRef.current;
          const cur = currentPageRef.current;
          if (dy < -58 && singleStartScrollTop >= singleStartMaxScroll - 10 && cur < total - 1) {
            setCurrentPage(cur + 1);
          } else if (dy > 58 && singleStartScrollTop <= 10 && cur > 0) {
            setCurrentPage(cur - 1);
          }
        }
      }

      if (ev.touches.length === 0) {
        singleTracking = false;
        cornerSwipeLocked = false;
        isPinchingRef.current = false;
      }

      // 2-finger tap Undo / 3-finger tap Redo
      if (
        gestureConfigRef.current.touchUndoRedo &&
        ev.touches.length === 0 &&
        maxTouchCount >= 2 &&
        !movedTooFar &&
        !isPinchingRef.current
      ) {
        const elapsed = performance.now() - tapStartTime;
        if (elapsed > 20 && elapsed < 320) {
          if (maxTouchCount === 2) {
            handleUndo();
          } else if (maxTouchCount === 3) {
            handleRedo();
          }
        }
        maxTouchCount = 0;
        startPositions.clear();
      }
    };

    const onWheel = (ev: WheelEvent) => {
      if (isInteractiveTarget(ev.target)) return;

      // Trackpad pinch or Ctrl/Cmd + Wheel zoom with magnetic detent back to Stable Fit
      if (ev.ctrlKey || ev.metaKey) {
        ev.preventDefault();
        const now = performance.now();
        if (now - lastZoomWheelSnapRef.current < 240 && Math.abs(ev.deltaY) < 20) {
          return;
        }
        const fit = fitZoomRef.current;
        const minZoom = Math.max(0.15, fit * 0.55);
        const maxZoom = 3.0;
        const factor = Math.exp(-ev.deltaY * 0.0045);
        const curZoom = zoomRef.current;
        const rawNext = Math.max(minZoom, Math.min(maxZoom, +(curZoom * factor).toFixed(3)));

        const crossedIntoFit =
          (curZoom > fit * 1.02 && rawNext <= fit * 1.04) ||
          (curZoom < fit * 0.98 && rawNext >= fit * 0.96);

        if (crossedIntoFit) {
          lastZoomWheelSnapRef.current = now;
          snapToStableFit();
        } else {
          setAutoFitWidth(false);
          setZoom(rawNext);
        }
        return;
      }

      // Stable Fit wheel behavior: lock horizontal, allow strict vertical + multi-page stepping
      if (isStableFitRef.current) {
        if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) && Math.abs(ev.deltaX) > 2) {
          ev.preventDefault();
          return;
        }
        const maxScroll = Math.max(0, stageEl.scrollHeight - stageEl.clientHeight);
        if (numPagesRef.current <= 1) {
          if (maxScroll <= 4) ev.preventDefault();
          return;
        }

        const now = performance.now();
        const atBottom = stageEl.scrollTop >= maxScroll - 3;
        const atTop = stageEl.scrollTop <= 3;

        if (atBottom && ev.deltaY > 0) {
          wheelEdgeAccum = wheelEdgeAccum > 0 ? wheelEdgeAccum + ev.deltaY : ev.deltaY;
          if (wheelEdgeAccum > 110 && now - lastPageTurnAt > 420) {
            const cur = currentPageRef.current;
            if (cur < numPagesRef.current - 1) {
              lastPageTurnAt = now;
              wheelEdgeAccum = 0;
              setCurrentPage(cur + 1);
            }
          }
        } else if (atTop && ev.deltaY < 0) {
          wheelEdgeAccum = wheelEdgeAccum < 0 ? wheelEdgeAccum + ev.deltaY : ev.deltaY;
          if (wheelEdgeAccum < -110 && now - lastPageTurnAt > 420) {
            const cur = currentPageRef.current;
            if (cur > 0) {
              lastPageTurnAt = now;
              wheelEdgeAccum = 0;
              setCurrentPage(cur - 1);
            }
          }
        } else {
          wheelEdgeAccum = 0;
        }
      }
    };

    stageEl.addEventListener("pointerdown", onPointerDownCapture, { capture: true });
    window.addEventListener("pointerup", onPointerEndCapture, { capture: true });
    window.addEventListener("pointercancel", onPointerEndCapture, { capture: true });
    stageEl.addEventListener("touchstart", onTouchStart, { passive: false });
    stageEl.addEventListener("touchmove", onTouchMove, { passive: false });
    stageEl.addEventListener("touchend", onTouchEnd, { passive: true });
    stageEl.addEventListener("touchcancel", onTouchEnd, { passive: true });
    stageEl.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearPinchDomTransform();
      isPinchingRef.current = false;
      stageEl.removeEventListener("pointerdown", onPointerDownCapture, { capture: true });
      window.removeEventListener("pointerup", onPointerEndCapture, { capture: true });
      window.removeEventListener("pointercancel", onPointerEndCapture, { capture: true });
      stageEl.removeEventListener("touchstart", onTouchStart);
      stageEl.removeEventListener("touchmove", onTouchMove);
      stageEl.removeEventListener("touchend", onTouchEnd);
      stageEl.removeEventListener("touchcancel", onTouchEnd);
      stageEl.removeEventListener("wheel", onWheel);
    };
  }, [handleUndo, handleRedo, clearGestureTimers, paintLiveInkNow, redrawCommittedInkNow]);

  // Coordinate helper supporting MouseEvent & PointerEvent
  const getNormalizedPoint = (
    clientX: number,
    clientY: number,
    pressure?: number
  ): PdfStrokePoint => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0, p: pressure };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
      p: pressure,
    };
  };

  const eraseStrokesAt = (pt: { x: number; y: number }) => {
    const radiusNorm = Math.max(0.012, (eraserSize * 0.65) / Math.max(300, canvasDimsRef.current.w));

    // Whole-stroke eraser: dim touched strokes to ghost opacity directly on GPU canvas (0 React re-renders!), commit erase on lift
    if (eraserMode === "stroke") {
      let added = false;
      for (const ann of annotationsRef.current) {
        if (ann.pageIndex !== currentPage || ann.type !== "draw" || !ann.points) continue;
        if (pendingEraseIdsRef.current.has(ann.id)) continue;
        if (hitTestStroke(ann.points, pt, radiusNorm)) {
          pendingEraseIdsRef.current.add(ann.id);
          added = true;
        }
      }
      if (added) {
        redrawCommittedInkNow();
      }
      return;
    }

    // Partial precision eraser: slice touched stroke segments immediately
    const prev = annotationsRef.current;
    let changed = false;
    const out: PdfAnnotation[] = [];

    for (const ann of prev) {
      if (ann.pageIndex !== currentPage || ann.type !== "draw" || !ann.points) {
        out.push(ann);
        continue;
      }
      if (!hitTestStroke(ann.points, pt, radiusNorm)) {
        out.push(ann);
        continue;
      }
      const remaining = eraseStrokePartially(ann.points, pt, radiusNorm);
      if (remaining.length === 1 && remaining[0] === ann.points) {
        out.push(ann);
        continue;
      }
      changed = true;
      for (const seg of remaining) {
        out.push({
          ...ann,
          id: uid("ann"),
          points: seg,
          snappedShape: undefined,
        });
      }
    }

    if (!changed) return;
    if (!eraseSnapshotPushedRef.current) {
      eraseSnapshotPushedRef.current = true;
      const nextUndo = [...undoStackRef.current.slice(-59), prev];
      undoStackRef.current = nextUndo;
      redoStackRef.current = [];
      setUndoStack(nextUndo);
      setRedoStack([]);
    }
    annotationsRef.current = out;
    setAnnotations(out);
  };

  const scheduleHoldShapeSnap = useCallback(() => {
    if (holdShapeTimerRef.current !== null) {
      window.clearTimeout(holdShapeTimerRef.current);
      holdShapeTimerRef.current = null;
    }
    if (!gestureConfigRef.current.holdShape) return;
    if (snappedShapeRef.current !== null) return;

    holdShapeTimerRef.current = window.setTimeout(() => {
      const pts = activeStrokeRef.current;
      if (!pts || pts.length < 4) return;
      const dims = canvasDimsRef.current;
      const result = recognizeAndSnapShape(pts, dims.w, dims.h);
      if (result) {
        snappedShapeRef.current = result.kind;
        activeStrokeRef.current = result.points;

        if ((result.kind === "line" || result.kind === "arrow") && result.points.length >= 2) {
          snappedBaseRef.current = null;
          snappedAnchorOverlayRef.current = {
            kind: "endpoints",
            p1: result.points[0],
            p2: result.points[1],
          };
        } else if (result.center) {
          const lastPt = pts[pts.length - 1];
          const baseDistPx = Math.max(
            18,
            Math.hypot(
              (lastPt.x - result.center.x) * dims.w,
              (lastPt.y - result.center.y) * dims.h
            )
          );
          snappedBaseRef.current = {
            points: result.points,
            center: result.center,
            baseDistPx,
            holdSnapPtPx: lastPointerClientPxRef.current ?? { x: 0, y: 0 },
            unlockedResize: false,
          };
          snappedAnchorOverlayRef.current = {
            kind: "center",
            center: result.center,
            handle: lastPt,
          };
        } else {
          snappedBaseRef.current = null;
          snappedAnchorOverlayRef.current = null;
        }
        scheduleLiveInkDraw();
      }
    }, 340);
  }, [scheduleLiveInkDraw]);

  const beginOverlayInteraction = (e: React.PointerEvent<HTMLDivElement>) => {
    if (quickPalette) setQuickPalette(null);
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest("[data-quick-palette]")) return;
    if (tool === "select" && e.target !== overlayRef.current) return;

    // Ensure no toolbar button holds stale focus during a stylus stroke
    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement && activeEl.tagName === "BUTTON") {
      activeEl.blur();
    }

    const isPen = e.pointerType === "pen";
    const isTouch = e.pointerType === "touch";
    if (isPen && !stylusDetectedRef.current) {
      stylusDetectedRef.current = true;
      setStylusDetected(true);
    }
    const isHardwareEraser = isPen && (e.button === 5 || (e.buttons & 32) !== 0);
    const isBarrelToggle = isPen && e.button === 2 && gestureConfig.barrelToggle;

    // Stylus barrel button toggles instantly between Eraser and last Pen instrument
    if (isBarrelToggle) {
      e.preventDefault();
      suppressedPointerIdRef.current = e.pointerId;
      if (tool === "eraser") {
        setTool("draw");
        setPenStyle(lastActivePenRef.current);
      } else {
        setTool("eraser");
      }
      return;
    }

    // Auto-Adaptive Palm Rejection: finger touch draws freely when no stylus has been detected;
    // once a stylus is active, palm touches scroll/pinch smoothly unless disabled in Settings.
    if (isTouch && effectivePalmRejectionRef.current) {
      return;
    }

    const pressure = isPen ? (e.pressure > 0 ? e.pressure : 0.5) : undefined;
    const pt = getNormalizedPoint(e.clientX, e.clientY, pressure);

    // Hardware stylus eraser end erases strokes regardless of active tool
    if (isHardwareEraser || tool === "eraser") {
      e.preventDefault();
      try {
        overlayRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      activePointerIdRef.current = e.pointerId;
      activePointerTypeRef.current = e.pointerType;
      strokeStartTimeRef.current = performance.now();
      eraseSnapshotPushedRef.current = false;
      pendingEraseIdsRef.current = new Set();
      erasingActiveRef.current = true;
      eraseStrokesAt(pt);
      return;
    }

    // Auto-Ink for active styluses in Select mode: touching with a pen writes immediately
    if (tool === "select") {
      if (isPen) {
        e.preventDefault();
        try {
          overlayRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        activePointerIdRef.current = e.pointerId;
        activePointerTypeRef.current = e.pointerType;
        strokeStartTimeRef.current = performance.now();
        setSelectedAnnId(null);
        shapeDragStartRef.current = null;
        snappedBaseRef.current = null;
        snappedShapeRef.current = null;
        snappedAnchorOverlayRef.current = null;
        strokeStartPxRef.current = { x: e.clientX, y: e.clientY };
        holdAnchorPxRef.current = { x: e.clientX, y: e.clientY };
        lastPointerClientPxRef.current = { x: e.clientX, y: e.clientY };
        strokeMaxTravelPxRef.current = 0;
        activeStrokeRef.current = [pt];
        scheduleLiveInkDraw();
        return;
      }
      setSelectedAnnId(null);
      return;
    }

    if (tool === "text") {
      e.preventDefault();
      suppressedPointerIdRef.current = e.pointerId;
      const id = uid("ann");
      const newAnn: PdfAnnotation = {
        id,
        pageIndex: currentPage,
        type: "text",
        x: pt.x,
        y: pt.y,
        text: "",
        fontSize,
        color: textColor,
      };
      commitAnnotationsWithUndo((prev) => [...prev, newAnn]);
      setSelectedAnnId(id);
      setTool("select");
      return;
    }
    if (tool === "note") {
      e.preventDefault();
      suppressedPointerIdRef.current = e.pointerId;
      const id = uid("ann");
      const newAnn: PdfAnnotation = {
        id,
        pageIndex: currentPage,
        type: "note",
        x: pt.x,
        y: pt.y,
        w: 0.34,
        text: "",
        fontSize: 12,
        color: textColor || "#B81D24",
      };
      commitAnnotationsWithUndo((prev) => [...prev, newAnn]);
      setSelectedAnnId(id);
      setTool("select");
      return;
    }
    if (tool === "stamp") {
      e.preventDefault();
      suppressedPointerIdRef.current = e.pointerId;
      const id = uid("ann");
      const newAnn: PdfAnnotation = {
        id,
        pageIndex: currentPage,
        type: "stamp",
        x: pt.x,
        y: pt.y,
        text: stampText,
        color: textColor === "#1C1917" ? "#B81D24" : textColor,
      };
      commitAnnotationsWithUndo((prev) => [...prev, newAnn]);
      setSelectedAnnId(id);
      setTool("select");
      return;
    }
    if (tool === "highlight" || tool === "redact") {
      e.preventDefault();
      try {
        overlayRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      activePointerIdRef.current = e.pointerId;
      activePointerTypeRef.current = e.pointerType;
      strokeStartTimeRef.current = performance.now();
      const box = { startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y };
      dragBoxRef.current = box;
      setDragBox(box);
      return;
    }
    if (tool === "shape") {
      e.preventDefault();
      try {
        overlayRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      clearGestureTimers();
      activePointerIdRef.current = e.pointerId;
      activePointerTypeRef.current = e.pointerType;
      strokeStartTimeRef.current = performance.now();
      setSelectedAnnId(null);
      snappedBaseRef.current = null;
      shapeDragStartRef.current = pt;
      snappedShapeRef.current = activeShapeKind;
      snappedAnchorOverlayRef.current = null;
      strokeStartPxRef.current = { x: e.clientX, y: e.clientY };
      lastPointerClientPxRef.current = { x: e.clientX, y: e.clientY };
      strokeMaxTravelPxRef.current = 0;
      activeStrokeRef.current = [pt];
      scheduleLiveInkDraw();
      return;
    }
    if (tool === "draw") {
      e.preventDefault();
      try {
        overlayRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      activePointerIdRef.current = e.pointerId;
      activePointerTypeRef.current = e.pointerType;
      strokeStartTimeRef.current = performance.now();
      setSelectedAnnId(null);
      shapeDragStartRef.current = null;
      snappedBaseRef.current = null;
      snappedShapeRef.current = null;
      snappedAnchorOverlayRef.current = null;
      strokeStartPxRef.current = { x: e.clientX, y: e.clientY };
      holdAnchorPxRef.current = { x: e.clientX, y: e.clientY };
      lastPointerClientPxRef.current = { x: e.clientX, y: e.clientY };
      strokeMaxTravelPxRef.current = 0;
      activeStrokeRef.current = [pt];
      scheduleLiveInkDraw();

      // Press-and-Hold Stationary Gesture -> Open Quick Palette at the nib
      clearGestureTimers();
      if (gestureConfigRef.current.quickRadial) {
        const overlayRect = overlayRef.current?.getBoundingClientRect();
        const localX = overlayRect ? e.clientX - overlayRect.left : 120;
        const localY = overlayRect ? e.clientY - overlayRect.top : 120;
        const capturedId = e.pointerId;
        quickPaletteTimerRef.current = window.setTimeout(() => {
          if (strokeMaxTravelPxRef.current < 7 && activePointerIdRef.current === capturedId) {
            try {
              overlayRef.current?.releasePointerCapture(capturedId);
            } catch {
              // ignore
            }
            activePointerIdRef.current = null;
            activePointerTypeRef.current = null;
            suppressedPointerIdRef.current = capturedId;
            activeStrokeRef.current = null;
            paintLiveInkNow();
            setQuickPalette({
              x: Math.max(16, Math.min(canvasDimsRef.current.w - 252, localX - 110)),
              y: Math.max(16, Math.min(canvasDimsRef.current.h - 140, localY - 12)),
            });
          }
        }, 550);
      }
    }
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (suppressedPointerIdRef.current === e.pointerId) {
      suppressedPointerIdRef.current = null;
    }
    beginOverlayInteraction(e);
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (suppressedPointerIdRef.current === e.pointerId) {
      return;
    }
    // Recovery for iPadOS Safari / WebKit swallowing the very first pointerdown after tapping a toolbar button:
    // If a stylus (or allowed touch) is actively pressed onto the glass (buttons/pressure > 0; never triggers on Hover!)
    // without an active gesture yet, seamlessly kick off the interaction right on this first pointermove.
    const isPen = e.pointerType === "pen";
    const isTouch = e.pointerType === "touch";
    const hasActiveOp =
      activePointerIdRef.current !== null ||
      activeStrokeRef.current !== null ||
      shapeDragStartRef.current !== null ||
      erasingActiveRef.current ||
      dragBoxRef.current !== null ||
      movingAnnRef.current !== null;

    if (!hasActiveOp) {
      const penContact =
        isPen && ((e.buttons & 1) !== 0 || (e.buttons & 32) !== 0 || e.pressure > 0.001);
      const allowedTouchContact =
        isTouch &&
        !effectivePalmRejectionRef.current &&
        (e.buttons & 1) !== 0 &&
        !isPinchingRef.current;
      if (penContact || allowedTouchContact) {
        beginOverlayInteraction(e);
        return;
      }
    }

    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
      return;
    }

    lastPointerClientPxRef.current = { x: e.clientX, y: e.clientY };
    const pressure = isPen ? (e.pressure > 0 ? e.pressure : 0.5) : undefined;
    const pt = getNormalizedPoint(e.clientX, e.clientY, pressure);

    if (movingAnnRef.current) {
      e.preventDefault();
      const moving = movingAnnRef.current;
      setAnnotations((prev) =>
        prev.map((a) =>
          a.id === moving.id
            ? {
                ...a,
                x: Math.max(0, Math.min(0.95, pt.x - moving.offsetX)),
                y: Math.max(0, Math.min(0.95, pt.y - moving.offsetY)),
              }
            : a
        )
      );
      return;
    }

    if (erasingActiveRef.current) {
      e.preventDefault();
      eraseStrokesAt(pt);
      return;
    }

    if (dragBoxRef.current) {
      e.preventDefault();
      const updated = { ...dragBoxRef.current, curX: pt.x, curY: pt.y };
      dragBoxRef.current = updated;
      setDragBox(updated);
      return;
    }

    // Direct Drag-to-Place Shapes Mode (GPU canvas — 0 React re-renders!)
    if (shapeDragStartRef.current) {
      e.preventDefault();
      if (strokeStartPxRef.current) {
        const travel = Math.hypot(
          e.clientX - strokeStartPxRef.current.x,
          e.clientY - strokeStartPxRef.current.y
        );
        if (travel > strokeMaxTravelPxRef.current) {
          strokeMaxTravelPxRef.current = travel;
        }
      }
      const dims = canvasDimsRef.current;
      const kind = activeShapeKindRef.current;
      const built = buildGeometricShapePoints(kind, shapeDragStartRef.current, pt, dims.w, dims.h);
      activeStrokeRef.current = built;
      if (kind === "line" && built.length >= 2) {
        snappedAnchorOverlayRef.current = { kind: "endpoints", p1: built[0], p2: built[1] };
      } else if (kind === "arrow" && built.length >= 2) {
        snappedAnchorOverlayRef.current = { kind: "endpoints", p1: built[0], p2: built[1] };
      } else if (kind === "double-arrow" && built.length >= 5) {
        snappedAnchorOverlayRef.current = { kind: "endpoints", p1: built[1], p2: built[4] };
      } else {
        snappedAnchorOverlayRef.current = null;
      }
      scheduleLiveInkDraw();
      return;
    }

    if (activeStrokeRef.current) {
      e.preventDefault();

      if (strokeStartPxRef.current) {
        const travel = Math.hypot(
          e.clientX - strokeStartPxRef.current.x,
          e.clientY - strokeStartPxRef.current.y
        );
        if (travel > strokeMaxTravelPxRef.current) {
          strokeMaxTravelPxRef.current = travel;
        }
        if (travel >= 7 && quickPaletteTimerRef.current !== null) {
          window.clearTimeout(quickPaletteTimerRef.current);
          quickPaletteTimerRef.current = null;
        }
      }

      // Hold-to-Snap Straight Line: keep aiming/pivoting smoothly until lift!
      if (snappedShapeRef.current === "line" && activeStrokeRef.current.length >= 1) {
        const dims = canvasDimsRef.current;
        const aimed = buildStraightLinePoints(activeStrokeRef.current[0], pt, dims.w, dims.h);
        activeStrokeRef.current = aimed;
        snappedAnchorOverlayRef.current = { kind: "endpoints", p1: aimed[0], p2: aimed[1] };
        scheduleLiveInkDraw();
        return;
      }

      // Hold-to-Snap Arrow: keep aiming/extending shaft + arrowhead smoothly until lift!
      if (snappedShapeRef.current === "arrow" && activeStrokeRef.current.length >= 1) {
        const dims = canvasDimsRef.current;
        const aimed = buildArrowPoints(activeStrokeRef.current[0], pt, dims.w, dims.h, false);
        activeStrokeRef.current = aimed;
        snappedAnchorOverlayRef.current = { kind: "endpoints", p1: aimed[0], p2: aimed[1] };
        scheduleLiveInkDraw();
        return;
      }

      // Hold-to-Snap Closed Shape: rock-steady within 8px tremor deadzone, smoothly resizes if dragged!
      if (snappedShapeRef.current !== null) {
        const base = snappedBaseRef.current;
        if (base) {
          if (!base.unlockedResize) {
            const dragSinceSnap = Math.hypot(
              e.clientX - base.holdSnapPtPx.x,
              e.clientY - base.holdSnapPtPx.y
            );
            if (dragSinceSnap <= 8) return;
            base.unlockedResize = true;
          }
          const dims = canvasDimsRef.current;
          const scaled = scaleSnappedShapePoints(
            base.points,
            base.center,
            base.baseDistPx,
            pt,
            dims.w,
            dims.h
          );
          activeStrokeRef.current = scaled;
          snappedAnchorOverlayRef.current = { kind: "center", center: base.center, handle: pt };
          scheduleLiveInkDraw();
        }
        return;
      }

      // Coalesced high-frequency samples appended straight into mutable ref + rAF GPU paint (0 React re-renders!)
      const coalesced =
        typeof e.nativeEvent.getCoalescedEvents === "function"
          ? e.nativeEvent.getCoalescedEvents()
          : [e.nativeEvent];
      const samples = coalesced.length > 0 ? coalesced : [e.nativeEvent];

      const strokeArr = activeStrokeRef.current;
      let last = strokeArr[strokeArr.length - 1];
      const dims = canvasDimsRef.current;
      let appended = false;
      for (const ev of samples) {
        const pVal = ev.pointerType === "pen" ? (ev.pressure > 0 ? ev.pressure : 0.5) : undefined;
        const rawPt = getNormalizedPoint(ev.clientX, ev.clientY, pVal);
        if (!last) {
          strokeArr.push(rawPt);
          last = rawPt;
          appended = true;
        } else {
          const stabilized = stabilizeStrokePoint(last, rawPt, dims.w, dims.h);
          if (stabilized) {
            strokeArr.push(stabilized);
            last = stabilized;
            appended = true;
          }
        }
      }
      if (appended) {
        scheduleLiveInkDraw();
      }

      // Forgiving 10px stillness anchor so natural hand tremor never blocks Hold-to-Snap
      const anchor = holdAnchorPxRef.current;
      if (!anchor || Math.hypot(e.clientX - anchor.x, e.clientY - anchor.y) > 10) {
        holdAnchorPxRef.current = { x: e.clientX, y: e.clientY };
        if (strokeMaxTravelPxRef.current > 20) {
          scheduleHoldShapeSnap();
        }
      }
    }
  };

  const handleOverlayPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (suppressedPointerIdRef.current === e.pointerId) {
      suppressedPointerIdRef.current = null;
      return;
    }
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
      return;
    }
    clearGestureTimers();
    if (activePointerIdRef.current !== null) {
      try {
        overlayRef.current?.releasePointerCapture(activePointerIdRef.current);
      } catch {
        // ignore
      }
      activePointerIdRef.current = null;
    }
    activePointerTypeRef.current = null;
    erasingActiveRef.current = false;
    eraseSnapshotPushedRef.current = false;
    pendingEraseIdsRef.current = new Set();
    movingAnnRef.current = null;
    dragBoxRef.current = null;
    setDragBox(null);
    shapeDragStartRef.current = null;
    snappedBaseRef.current = null;
    holdAnchorPxRef.current = null;
    snappedAnchorOverlayRef.current = null;
    activeStrokeRef.current = null;
    snappedShapeRef.current = null;
    paintLiveInkNow();
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (suppressedPointerIdRef.current === e.pointerId) {
      suppressedPointerIdRef.current = null;
      return;
    }
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
      return;
    }
    clearGestureTimers();
    if (activePointerIdRef.current !== null) {
      try {
        overlayRef.current?.releasePointerCapture(activePointerIdRef.current);
      } catch {
        // ignore
      }
      activePointerIdRef.current = null;
    }
    activePointerTypeRef.current = null;

    if (erasingActiveRef.current) {
      erasingActiveRef.current = false;
      const erasedPartial = eraseSnapshotPushedRef.current;
      eraseSnapshotPushedRef.current = false;
      let erasedWhole = false;
      if (pendingEraseIdsRef.current.size > 0) {
        erasedWhole = true;
        const toDelete = new Set(pendingEraseIdsRef.current);
        pendingEraseIdsRef.current = new Set();
        commitAnnotationsWithUndo((prev) => prev.filter((a) => !toDelete.has(a.id)));
      }
      if ((erasedWhole || erasedPartial) && toolRef.current === "eraser") {
        const prev = previousToolRef.current;
        if (prev.tool === "draw") {
          setPenStyle(prev.penStyle);
        }
        setTool(prev.tool);
      }
      return;
    }
    if (movingAnnRef.current) {
      movingAnnRef.current = null;
      return;
    }
    if (dragBoxRef.current) {
      const box = dragBoxRef.current;
      dragBoxRef.current = null;
      const x = Math.min(box.startX, box.curX);
      const y = Math.min(box.startY, box.curY);
      const w = Math.abs(box.curX - box.startX);
      const h = Math.abs(box.curY - box.startY);
      if (w > 0.012 && h > 0.008) {
        const id = uid("ann");
        commitAnnotationsWithUndo((prev) => [
          ...prev,
          {
            id,
            pageIndex: currentPage,
            type: tool === "redact" ? "redact" : "highlight",
            x,
            y,
            w,
            h,
            color: tool === "redact" ? "#141414" : textColor === "#1C1917" ? "#FDE047" : textColor,
          },
        ]);
        setSelectedAnnId(id);
      }
      setDragBox(null);
      return;
    }

    const wasShapeDrag = shapeDragStartRef.current !== null;
    shapeDragStartRef.current = null;
    snappedBaseRef.current = null;
    holdAnchorPxRef.current = null;
    snappedAnchorOverlayRef.current = null;

    const finishedStroke = activeStrokeRef.current;
    const finishedSnap = snappedShapeRef.current;

    if (wasShapeDrag && strokeMaxTravelPxRef.current < 8) {
      activeStrokeRef.current = null;
      snappedShapeRef.current = null;
      paintLiveInkNow();
      return;
    }

    if (finishedStroke && finishedStroke.length > 0) {
      const id = uid("ann");
      const pref = instrumentPrefs[penStyle];
      const effWidth = getEffectiveStrokeWidth(pref.strokeWidth, penStyle);
      const committedPoints = [...finishedStroke];
      activeStrokeRef.current = null;
      snappedShapeRef.current = null;
      commitAnnotationsWithUndo((prev) => [
        ...prev,
        {
          id,
          pageIndex: currentPage,
          type: "draw",
          x: 0,
          y: 0,
          color: pref.color,
          points: committedPoints,
          strokeWidth: effWidth,
          opacity: pref.opacity,
          penStyle,
          snappedShape: finishedSnap ?? undefined,
        },
      ]);
      // Note: live canvas keeps the finished stroke visible for 1 tick and clears atomically
      // inside redrawCommittedInkNow() once committedInkCanvasRef has painted it (zero blink!)
    } else {
      activeStrokeRef.current = null;
      snappedShapeRef.current = null;
      paintLiveInkNow();
    }
  };

  // Instant non-destructive page operations (< 1ms; materialized cleanly on Export / Split)
  const handleRotatePage = () => {
    if (!pages[currentPage]) return;
    setPages((prev) =>
      prev.map((spec, idx) =>
        idx === currentPage
          ? { ...spec, rotationDelta: (spec.rotationDelta + 90) % 360 }
          : spec
      )
    );
    // Keep existing annotations (and undo/redo history) aligned with the rotated page content (90° CW: (x, y) -> (1 - y, x))
    const rotPageIdx = currentPage;
    transformAnnotationsAndHistory((list) =>
      list.map((ann) => {
        if (ann.pageIndex !== rotPageIdx) return ann;
        if (ann.type === "draw" && ann.points) {
          return {
            ...ann,
            points: ann.points.map((pt) => ({
              ...pt,
              x: Math.max(0, Math.min(1, 1 - pt.y)),
              y: Math.max(0, Math.min(1, pt.x)),
            })),
          };
        }
        if (ann.type === "highlight" || ann.type === "redact") {
          const w = ann.w ?? 0.2;
          const h = ann.h ?? 0.04;
          return {
            ...ann,
            x: Math.max(0, Math.min(1, 1 - (ann.y + h))),
            y: Math.max(0, Math.min(1, ann.x)),
            w: h,
            h: w,
          };
        }
        return {
          ...ann,
          x: Math.max(0, Math.min(0.95, 1 - ann.y)),
          y: Math.max(0, Math.min(0.95, ann.x)),
        };
      })
    );
    flashStatus(`Rotated page ${currentPage + 1} by 90°`);
  };

  const syncPenContrastForTone = useCallback(
    (tone: PdfPaperTone) => {
      const darkInks = new Set(["#1C1917", "#0F172A", "#000000", "#1E293B", "#292524"]);
      if (tone === "dark") {
        setInstrumentPrefs((prev) => ({
          ...prev,
          pen: darkInks.has(prev.pen.color.toUpperCase())
            ? { ...prev.pen, color: "#F8FAFC" }
            : prev.pen,
          fountain:
            prev.fountain.color.toUpperCase() === "#1E3A8A"
              ? { ...prev.fountain, color: "#93C5FD" }
              : prev.fountain,
        }));
        setTextColor((cur) => (darkInks.has(cur.toUpperCase()) ? "#F8FAFC" : cur));
      } else {
        const fallbackDark = defaultInkColor || "#1C1917";
        setInstrumentPrefs((prev) => ({
          ...prev,
          pen:
            prev.pen.color.toUpperCase() === "#F8FAFC"
              ? { ...prev.pen, color: fallbackDark }
              : prev.pen,
          fountain:
            prev.fountain.color.toUpperCase() === "#93C5FD"
              ? { ...prev.fountain, color: "#1E3A8A" }
              : prev.fountain,
        }));
        setTextColor((cur) => (cur.toUpperCase() === "#F8FAFC" ? fallbackDark : cur));
      }
    },
    [defaultInkColor]
  );

  const handleInsertTemplatePage = (
    templateId: PdfPaperTemplateId,
    tone: PdfPaperTone
  ) => {
    if (pages.length === 0) return;
    const insertAt = currentPage + 1;
    setPages((prev) => {
      const next = [...prev];
      next.splice(insertAt, 0, {
        id: uid("pg"),
        sourcePageIndex: -1,
        rotationDelta: 0,
        isBlank: true,
        paperTemplate: templateId,
        paperTone: tone,
      });
      return next;
    });
    transformAnnotationsAndHistory((list) =>
      list.map((a) => (a.pageIndex >= insertAt ? { ...a, pageIndex: a.pageIndex + 1 } : a))
    );
    setNotePaperTemplate(templateId);
    setNotePaperTone(tone);
    syncPenContrastForTone(tone);
    setCurrentPage(insertAt);
    const meta = getPaperTemplateMeta(templateId);
    flashStatus(
      templateId === "blank" && tone === "white"
        ? "Inserted blank page"
        : `Inserted ${meta.name} page`
    );
  };

  const handleStartFromPaperTemplate = async (
    templateId: PdfPaperTemplateId,
    tone: PdfPaperTone
  ) => {
    try {
      const meta = getPaperTemplateMeta(templateId);
      const bytes = await generatePaperTemplatePdf(templateId, tone, 1);
      const dateStamp = new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      });
      await savePdfBinary(fileId, bytes);
      if (!isMountedRef.current) return;
      savedBinaryRef.current = bytes;
      applyLoadedDocument(bytes, { template: templateId, tone });
      syncPenContrastForTone(tone);
      onRenameRef.current(
        templateId === "blank" && tone === "white"
          ? "Untitled.pdf"
          : `${meta.name} (${dateStamp}).pdf`
      );
      flashStatus(
        templateId === "blank" && tone === "white"
          ? "Created blank note"
          : `Loaded ${meta.name}`
      );
    } catch (err) {
      console.error("Failed to create paper template PDF:", err);
      if (isMountedRef.current) flashStatus("Unable to load paper template.");
    }
  };

  const handleAddBlankPage = () => {
    const cur = pages[currentPage];
    const nextTpl = cur?.isBlank && cur.paperTemplate ? cur.paperTemplate : notePaperTemplate;
    const nextTone = cur?.isBlank && cur.paperTone ? cur.paperTone : notePaperTone;
    handleInsertTemplatePage(nextTpl, nextTone);
  };

  const handleDuplicatePage = () => {
    const cur = pages[currentPage];
    if (!cur) return;
    const insertAt = currentPage + 1;
    setPages((prev) => {
      const next = [...prev];
      next.splice(insertAt, 0, {
        id: uid("pg"),
        sourcePageIndex: cur.sourcePageIndex,
        rotationDelta: cur.rotationDelta,
        isBlank: cur.isBlank,
        paperTemplate: cur.paperTemplate,
        paperTone: cur.paperTone,
      });
      return next;
    });
    transformAnnotationsAndHistory((list) =>
      list.map((a) => (a.pageIndex >= insertAt ? { ...a, pageIndex: a.pageIndex + 1 } : a))
    );
    setCurrentPage(insertAt);
    flashStatus(`Duplicated page ${currentPage + 1}`);
  };

  const handleDeletePage = () => {
    if (pages.length <= 1) {
      flashStatus("A PDF must have at least 1 page.");
      return;
    }
    const delIdx = currentPage;
    const nextLen = pages.length - 1;
    setPages((prev) => prev.filter((_, idx) => idx !== delIdx));
    transformAnnotationsAndHistory((list) =>
      list
        .filter((a) => a.pageIndex !== delIdx)
        .map((a) => (a.pageIndex > delIdx ? { ...a, pageIndex: a.pageIndex - 1 } : a))
    );
    setSelectedAnnId(null);
    setCurrentPage(Math.max(0, Math.min(delIdx, nextLen - 1)));
    flashStatus(`Removed page ${delIdx + 1}`);
  };

  const handleMovePage = (dir: -1 | 1) => {
    const target = currentPage + dir;
    if (target < 0 || target >= pages.length) return;
    const fromIdx = currentPage;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    transformAnnotationsAndHistory((list) =>
      list.map((a) => {
        if (a.pageIndex === fromIdx) return { ...a, pageIndex: target };
        if (a.pageIndex === target) return { ...a, pageIndex: fromIdx };
        return a;
      })
    );
    setCurrentPage(target);
    flashStatus(`Moved page to position ${target + 1}`);
  };

  // File operations
  const handleOpenLocalPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.byteLength === 0) {
        flashStatus(t("pdf.statusEmptyFile"));
        return;
      }
      if (!hasValidPdfHeader(bytes)) {
        flashStatus(t("pdf.statusInvalidPdf"));
        return;
      }

      // If the currently open PDF already has markups or non-blank content, preserve it safely
      // and open the newly chosen local PDF as a separate Library document so nothing is ever lost!
      const hasExistingWork =
        annotationsRef.current.length > 0 ||
        pagesRef.current.length > 1 ||
        Boolean(watermark.trim()) ||
        (pdfBytesRef.current !== null && pdfBytesRef.current.byteLength > 20_000);

      if (hasExistingWork && onOpenLocalPdfAsNew) {
        if (pdfBytesRef.current && savedBinaryRef.current !== pdfBytesRef.current) {
          await savePdfBinary(fileId, pdfBytesRef.current);
          savedBinaryRef.current = pdfBytesRef.current;
        }
        persistPayloadRef.current();
        const res = await onOpenLocalPdfAsNew(file);
        if (!res.ok && res.message) {
          flashStatus(res.message);
        }
        return;
      }

      // Untouched blank note: persist binary immediately & reset all transient editor state cleanly
      await savePdfBinary(fileId, bytes);
      if (!isMountedRef.current) return;
      savedBinaryRef.current = bytes;
      applyLoadedDocument(bytes);
      onRenameRef.current(file.name);
      flashStatus(t("pdf.statusOpened", { name: file.name }));
    } catch (err) {
      console.error("Open PDF error:", err);
      flashStatus(t("pdf.statusReadError"));
    } finally {
      e.target.value = "";
    }
  };

  const handleMergeFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (list.length < 2) {
      flashStatus("Select 2 or more PDF files to merge.");
      e.target.value = "";
      return;
    }
    try {
      const buffers = await Promise.all(
        list.map(async (f) => new Uint8Array(await f.arrayBuffer()))
      );
      const merged = await mergePdfFiles(buffers);
      await savePdfBinary(fileId, merged);
      if (!isMountedRef.current) return;
      savedBinaryRef.current = merged;
      applyLoadedDocument(merged);
      onRenameRef.current(`Merged (${list.length} PDFs).pdf`);
      flashStatus(`Merged ${list.length} PDF files`);
    } catch (err) {
      console.error("Merge PDF error:", err);
      flashStatus("Unable to merge one or more selected PDFs.");
    } finally {
      e.target.value = "";
    }
  };

  const handleImagesToPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (!list.length) return;
    try {
      const imgs = await Promise.all(
        list.map(async (f) => ({ bytes: new Uint8Array(await f.arrayBuffer()), mime: f.type }))
      );
      const converted = await imagesToPdf(imgs);
      await savePdfBinary(fileId, converted);
      if (!isMountedRef.current) return;
      savedBinaryRef.current = converted;
      applyLoadedDocument(converted);
      onRenameRef.current(`Images Pack (${list.length}).pdf`);
      flashStatus(`Converted ${list.length} image(s) to PDF`);
    } catch (err) {
      console.error("Images to PDF error:", err);
      flashStatus("Unable to convert selected image(s) to PDF.");
    } finally {
      e.target.value = "";
    }
  };

  const handleExtractSplit = async () => {
    if (!pdfBytes) return;
    const indices = new Set<number>();
    splitRange.split(",").forEach((part) => {
      const trimmed = part.trim();
      if (trimmed.includes("-")) {
        const [a, b] = trimmed.split("-").map((n) => parseInt(n.trim(), 10));
        if (!Number.isNaN(a) && !Number.isNaN(b)) {
          const lo = Math.max(1, Math.min(a, b));
          const hi = Math.min(numPages, Math.max(a, b));
          for (let i = lo; i <= hi; i++) indices.add(i - 1);
        }
      } else {
        const n = parseInt(trimmed, 10);
        if (!Number.isNaN(n)) indices.add(n - 1);
      }
    });
    const list = Array.from(indices).filter((i) => i >= 0 && i < numPages);
    if (!list.length) {
      flashStatus(`Enter page numbers between 1 and ${numPages}.`);
      return;
    }
    try {
      const selectedSpecs: PdfPageSpec[] =
        pages.length > 0
          ? list.map((origIdx) => pages[origIdx]).filter((s): s is PdfPageSpec => Boolean(s))
          : list.map((origIdx) => ({
              id: `extract-${origIdx}`,
              sourcePageIndex: origIdx,
              rotationDelta: 0,
            }));
      const remappedAnnotations: PdfAnnotation[] = [];
      list.forEach((origIdx, newIdx) => {
        for (const ann of annotations) {
          if (ann.pageIndex === origIdx) {
            remappedAnnotations.push({ ...ann, pageIndex: newIdx });
          }
        }
      });
      const extracted =
        remappedAnnotations.length > 0 || watermark.trim().length > 0
          ? await exportAnnotatedPdf(pdfBytes, remappedAnnotations, watermark, selectedSpecs)
          : await extractPdfPages(pdfBytes, list, pages);
      triggerFileDownload(
        extracted as BlobPart,
        `${fileName.replace(/\.pdf$/i, "")}-pages-${splitRange.replace(/\s+/g, "")}.pdf`,
        "application/pdf"
      );
      setShowSplitBox(false);
      flashStatus(`Extracted ${list.length} page(s) to PDF`);
    } catch (err) {
      console.error("Extract split error:", err);
      flashStatus("Unable to extract pages from this PDF.");
    }
  };

  const handleDownloadEditedPdf = async () => {
    if (!pdfBytes) return;
    try {
      const out = await exportAnnotatedPdf(pdfBytes, annotations, watermark, pages);
      const baseName = fileName.trim() || "Untitled";
      const outName = baseName.toLowerCase().endsWith(".pdf") ? baseName : `${baseName}.pdf`;
      triggerFileDownload(out as BlobPart, outName, "application/pdf");
      flashStatus(`Exported ${outName} with all edits flattened`);
    } catch (err) {
      console.error("Export annotated PDF error:", err);
      flashStatus("Unable to flatten edits on this PDF.");
    }
  };

  const commitPageJump = () => {
    const parsed = parseInt(pageJumpInput, 10);
    if (!Number.isNaN(parsed) && numPages > 0) {
      const clamped = Math.max(1, Math.min(numPages, parsed));
      setCurrentPage(clamped - 1);
      setPageJumpInput(String(clamped));
    } else {
      setPageJumpInput(String(currentPage + 1));
    }
  };

  const pageAnnotations = useMemo(
    () => annotations.filter((a) => a.pageIndex === currentPage),
    [annotations, currentPage]
  );

  const markCountByPage = useMemo(() => {
    const map = new Map<number, number>();
    for (const a of annotations) {
      map.set(a.pageIndex, (map.get(a.pageIndex) ?? 0) + 1);
    }
    return map;
  }, [annotations]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const matches: number[] = [];
    for (let i = 0; i < pages.length; i++) {
      const spec = pages[i];
      if (!spec || spec.isBlank || spec.sourcePageIndex < 0) continue;
      const txt = sourceTexts[spec.sourcePageIndex];
      if (txt && txt.toLowerCase().includes(q)) {
        matches.push(i);
      }
    }
    return matches;
  }, [sourceTexts, searchQuery, pages]);

  return (
    <div className="flex h-full flex-col bg-[#F5F0F0]">
      {/* Hidden File Inputs */}
      <input
        ref={openInputRef}
        type="file"
        accept="application/pdf"
        onChange={handleOpenLocalPdf}
        className="hidden"
      />
      <input
        ref={mergeInputRef}
        type="file"
        accept="application/pdf"
        multiple
        onChange={handleMergeFiles}
        className="hidden"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg"
        multiple
        onChange={handleImagesToPdf}
        className="hidden"
      />

      {/* Row 1: Docked MoonPDF Studio Document Bar (Warm Porcelain + Crimson Editorial Chrome) */}
      <div className="relative z-40 border-b border-[#EFE8E8] bg-white px-2.5 sm:px-3.5">
        <div className="flex h-11 items-center justify-between gap-2">
          {/* Left: Back to Library, Editable Title & Folder/Subject Pill */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {onBackToLibrary && (
              <button
                type="button"
                onClick={onBackToLibrary}
                title={t("pdf.backToLibrary")}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 text-xs font-semibold text-[#44403C] transition hover:border-[#B81D24] hover:text-[#B81D24]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t("nav.library")}</span>
              </button>
            )}

            <input
              value={fileName}
              placeholder={t("pdf.docNamePlaceholder")}
              onChange={(e) => onRenameRef.current(e.target.value)}
              onBlur={(e) => {
                if (!e.target.value.trim()) {
                  onRenameRef.current("Untitled.pdf");
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.currentTarget.blur();
                }
              }}
              className="min-w-[100px] max-w-[230px] flex-1 truncate rounded-lg border border-transparent bg-[#FAF8F8] px-2 py-1 text-xs font-bold text-[#1C1917] outline-none placeholder:font-normal placeholder:text-[#A8A29E] hover:border-[#E6DEDE] focus:border-[#B81D24] focus:bg-white sm:text-sm"
            />

            {onChangeSubject && subjects.length > 0 && (
              <div className="hidden items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 md:inline-flex">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      subjects.find((s) => s.id === subjectId)?.color || "#A8A29E",
                  }}
                />
                <select
                  value={subjectId || ""}
                  onChange={(e) => onChangeSubject(e.target.value || null)}
                  aria-label={t("pdf.folder")}
                  className="max-w-[115px] bg-transparent text-[11px] font-semibold text-[#44403C] outline-none"
                >
                  <option value="">{t("common.unfiled")}</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Right: Direct MoonPDF Studio Actions (Pages, Open, Templates, Combine, Zoom, Export) */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setShowPageRail((s) => !s)}
              title={showPageRail ? "Hide pages rail" : "Show pages organizer"}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                showPageRail
                  ? "border-[#F3C6C8] bg-[#FDF2F2] text-[#96161C]"
                  : "border-[#E6DEDE] bg-white text-[#44403C] hover:border-[#B81D24] hover:text-[#B81D24]"
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span className="hidden font-mono-code text-[11px] sm:inline">{numPages}</span>
            </button>

            <button
              type="button"
              onClick={() => openInputRef.current?.click()}
              title={t("pdf.openLocal")}
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 text-xs font-semibold text-[#44403C] transition hover:border-[#B81D24] hover:text-[#B81D24] lg:inline-flex"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#B81D24]" />
              <span>{t("common.open")}</span>
            </button>

            <button
              type="button"
              onClick={() => setTemplateModalMode("insert-page")}
              title={t("pdf.paperTemplates")}
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 text-xs font-semibold text-[#44403C] transition hover:border-[#B81D24] hover:text-[#B81D24] md:inline-flex"
            >
              <LayoutTemplate className="h-3.5 w-3.5 text-[#B81D24]" />
              <span>{t("library.templates")}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCombineModal(true)}
              title={t("pdf.combineFiles")}
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 text-xs font-semibold text-[#44403C] transition hover:border-[#B81D24] hover:text-[#B81D24] xl:inline-flex"
            >
              <Layers className="h-3.5 w-3.5 text-[#B81D24]" />
              <span>{t("library.combine")}</span>
            </button>

            {/* Inline Zoom Controls on wide viewports */}
            <div className="hidden items-center gap-0.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-1 py-0.5 xl:inline-flex">
              <button
                type="button"
                onClick={() => {
                  const minZ = Math.max(0.15, +(fitZoom * 0.55).toFixed(2));
                  const next = Math.max(minZ, +(zoom - 0.15).toFixed(2));
                  const snapTol = Math.min(0.08, fitZoom * 0.09);
                  if (Math.abs(next - fitZoom) <= snapTol || (zoom > fitZoom && next <= fitZoom)) {
                    setAutoFitWidth(true);
                    setZoom(fitZoom);
                    if (stageRef.current) stageRef.current.scrollLeft = 0;
                  } else {
                    setAutoFitWidth(false);
                    setZoom(next);
                  }
                }}
                title={t("pdf.zoomOut")}
                className="rounded p-1 text-[#57534E] hover:bg-white hover:text-[#1C1917]"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[38px] text-center font-mono-code text-[11px] font-bold text-[#1C1917]">
                {Math.round((zoom / Math.max(0.1, fitZoom)) * 100)}%
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = Math.min(3.0, +(zoom + 0.15).toFixed(2));
                  const snapTol = Math.min(0.08, fitZoom * 0.09);
                  if (Math.abs(next - fitZoom) <= snapTol || (zoom < fitZoom && next >= fitZoom)) {
                    setAutoFitWidth(true);
                    setZoom(fitZoom);
                    if (stageRef.current) stageRef.current.scrollLeft = 0;
                  } else {
                    setAutoFitWidth(false);
                    setZoom(next);
                  }
                }}
                title={t("pdf.zoomIn")}
                className="rounded p-1 text-[#57534E] hover:bg-white hover:text-[#1C1917]"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoFitWidth(true);
                  setZoom(fitZoom);
                  if (stageRef.current) stageRef.current.scrollLeft = 0;
                }}
                title={t("pdf.fitWidthTitle")}
                className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold transition ${
                  autoFitWidth
                    ? "bg-[#B81D24] text-white"
                    : "text-[#57534E] hover:bg-white hover:text-[#1C1917]"
                }`}
              >
                {t("pdf.fit")}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSearchBar((s) => !s)}
              title="Search text in PDF"
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                showSearchBar || searchQuery.trim()
                  ? "border-[#F3C6C8] bg-[#FDF2F2] text-[#96161C]"
                  : "border-[#E6DEDE] bg-white text-[#57534E] hover:border-[#B81D24] hover:text-[#B81D24]"
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>

            {/* Document Actions Popover */}
            <div ref={noteMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowNoteMenu((m) => !m)}
                title="More PDF tools (Split, Watermark, Images to PDF, Templates & Zoom)"
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                  showNoteMenu
                    ? "border-[#B81D24] bg-[#B81D24] text-white"
                    : "border-[#E6DEDE] bg-white text-[#57534E] hover:border-[#B81D24] hover:text-[#B81D24]"
                }`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {showNoteMenu && (
                <div className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-[#DFD5D5] bg-white p-2.5 shadow-2xl space-y-2">
                  {/* Zoom & Fit Controls */}
                  <div className="flex items-center justify-between gap-1 rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        const minZ = Math.max(0.15, +(fitZoom * 0.55).toFixed(2));
                        const next = Math.max(minZ, +(zoom - 0.15).toFixed(2));
                        const snapTol = Math.min(0.08, fitZoom * 0.09);
                        if (Math.abs(next - fitZoom) <= snapTol || (zoom > fitZoom && next <= fitZoom)) {
                          setAutoFitWidth(true);
                          setZoom(fitZoom);
                          if (stageRef.current) stageRef.current.scrollLeft = 0;
                        } else {
                          setAutoFitWidth(false);
                          setZoom(next);
                        }
                      }}
                      title={t("pdf.zoomOut")}
                      className="rounded-lg p-1.5 text-[#57534E] hover:bg-white hover:text-[#1C1917]"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono-code text-xs font-bold text-[#1C1917]">
                      {Math.round((zoom / Math.max(0.1, fitZoom)) * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.min(3.0, +(zoom + 0.15).toFixed(2));
                        const snapTol = Math.min(0.08, fitZoom * 0.09);
                        if (Math.abs(next - fitZoom) <= snapTol || (zoom < fitZoom && next >= fitZoom)) {
                          setAutoFitWidth(true);
                          setZoom(fitZoom);
                          if (stageRef.current) stageRef.current.scrollLeft = 0;
                        } else {
                          setAutoFitWidth(false);
                          setZoom(next);
                        }
                      }}
                      title={t("pdf.zoomIn")}
                      className="rounded-lg p-1.5 text-[#57534E] hover:bg-white hover:text-[#1C1917]"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAutoFitWidth(true);
                        setZoom(fitZoom);
                        if (stageRef.current) stageRef.current.scrollLeft = 0;
                      }}
                      title={t("pdf.fitWidthTitle")}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                        autoFitWidth
                          ? "bg-[#B81D24] text-white"
                          : "bg-white text-[#57534E] hover:text-[#1C1917]"
                      }`}
                    >
                      <Maximize2 className="h-3 w-3" /> {t("pdf.fit")}
                    </button>
                  </div>

                  {/* Mobile Subject Selector */}
                  {onChangeSubject && subjects.length > 0 && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] px-2.5 py-1.5 md:hidden">
                      <span className="text-[11px] font-semibold text-[#78716C]">{t("pdf.folder")}</span>
                      <select
                        value={subjectId || ""}
                        onChange={(e) => onChangeSubject(e.target.value || null)}
                        className="max-w-[140px] bg-transparent text-xs font-bold text-[#1C1917] outline-none"
                      >
                        <option value="">{t("common.unfiled")}</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="space-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteMenu(false);
                        openInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-semibold text-[#292524] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                    >
                      <FolderOpen className="h-4 w-4 text-[#B81D24]" /> {t("pdf.openLocal")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteMenu(false);
                        setShowCombineModal(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-semibold text-[#292524] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                    >
                      <Layers className="h-4 w-4 text-[#B81D24]" /> {t("pdf.combineFiles")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteMenu(false);
                        setShowSplitBox((s) => !s);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-semibold text-[#292524] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                    >
                      <Scissors className="h-4 w-4 text-[#57534E]" /> {t("pdf.splitExtract")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteMenu(false);
                        imageInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-semibold text-[#292524] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                    >
                      <ImageIcon className="h-4 w-4 text-[#57534E]" /> {t("pdf.imagesToPdf")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNoteMenu(false);
                        setShowWatermarkBox((s) => !s);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 font-semibold text-[#292524] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                    >
                      <Sparkles className="h-4 w-4 text-[#57534E]" />
                      {watermark ? t("pdf.watermarkLabel", { text: watermark }) : t("pdf.addWatermark")}
                    </button>
                  </div>

                  <div className="border-t border-[#F0EAEA] pt-2">
                    <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                      {t("pdf.paperTemplates")}
                    </div>
                    <div className="grid grid-cols-1 gap-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNoteMenu(false);
                          setTemplateModalMode("insert-page");
                        }}
                        className="flex items-center gap-2 rounded-lg bg-[#FDF2F2] px-2.5 py-1.5 text-left font-semibold text-[#96161C] hover:bg-[#FAE3E4]"
                      >
                        <LayoutTemplate className="h-3.5 w-3.5" />
                        {t("pdf.insertTemplatePage")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNoteMenu(false);
                          setTemplateModalMode("new-note");
                        }}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-[#292524] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                      >
                        <FilePlus2 className="h-3.5 w-3.5 text-[#B81D24]" />
                        {t("pdf.browseTemplates")}
                      </button>
                      <div className="my-1 grid grid-cols-2 gap-1 px-1">
                        {(
                          [
                            { id: "grid-medium", label: "Grid 5mm" },
                            { id: "dot-grid", label: "Dot Paper" },
                            { id: "lined-college", label: "College Ruled" },
                            { id: "cornell", label: "Cornell" },
                          ] as const
                        ).map((quick) => (
                          <button
                            key={quick.id}
                            type="button"
                            onClick={() => {
                              setShowNoteMenu(false);
                              handleInsertTemplatePage(quick.id, notePaperTone);
                            }}
                            title={`Insert ${quick.label} page`}
                            className="rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-center text-[11px] font-semibold text-[#44403C] hover:border-[#B81D24] hover:text-[#B81D24]"
                          >
                            + {quick.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNoteMenu(false);
                          void handleStartFromPaperTemplate("blank", "white");
                        }}
                        className="rounded-lg px-2.5 py-1.5 text-left font-medium text-[#57534E] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                      >
                        {t("pdf.resetBlank")}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setShowNoteMenu(false);
                          try {
                            const b = await generateSignOffPdf();
                            await savePdfBinary(fileId, b);
                            if (!isMountedRef.current) return;
                            savedBinaryRef.current = b;
                            applyLoadedDocument(b);
                            onRenameRef.current("Approval & Sign-Off Form.pdf");
                            flashStatus("Loaded Sign-Off Form");
                          } catch (err) {
                            console.error("Failed to load Sign-Off Form:", err);
                            if (isMountedRef.current) flashStatus("Unable to generate Sign-Off Form.");
                          }
                        }}
                        className="rounded-lg px-2.5 py-1.5 text-left font-medium text-[#57534E] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                      >
                        {t("pdf.approvalForm")}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setShowNoteMenu(false);
                          try {
                            const b = await generateSampleMoonPdf();
                            await savePdfBinary(fileId, b);
                            if (!isMountedRef.current) return;
                            savedBinaryRef.current = b;
                            applyLoadedDocument(b);
                            onRenameRef.current("Multi-Page Review Sample.pdf");
                            flashStatus("Loaded Review Sample");
                          } catch (err) {
                            console.error("Failed to load Review Sample:", err);
                            if (isMountedRef.current) flashStatus("Unable to generate Review Sample.");
                          }
                        }}
                        className="rounded-lg px-2.5 py-1.5 text-left font-medium text-[#57534E] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
                      >
                        {t("pdf.reviewSample")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleDownloadEditedPdf}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#B81D24] px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#96161C]"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("pdf.exportPdf")}</span>
            </button>
          </div>
        </div>

        {/* Collapsible Search Bar Strip */}
        {showSearchBar && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EAEA] py-1.5 text-xs">
            <div className="relative flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1.5 h-3.5 w-3.5 text-[#A8A29E]" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("pdf.searchPlaceholder")}
                className="w-full rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] py-1 pl-7 pr-3 text-xs text-[#1C1917] outline-none focus:border-[#B81D24] focus:bg-white"
              />
            </div>
            {searchQuery.trim() && (
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[#96161C]">
                {searchMatches.length > 0 ? (
                  <>
                    {searchMatches.slice(0, 5).map((pIdx) => (
                      <button
                        key={pIdx}
                        type="button"
                        onClick={() => setCurrentPage(pIdx)}
                        className="rounded-md border border-[#F3C6C8] bg-[#FDF2F2] px-2 py-0.5 hover:bg-[#FAE3E4]"
                      >
                        p.{pIdx + 1}
                      </button>
                    ))}
                    {searchMatches.length > 5 && (
                      <span className="text-[#78716C]">+{searchMatches.length - 5}</span>
                    )}
                  </>
                ) : (
                  <span className="text-[#78716C]">
                    {indexingSearch ? t("pdf.searching") : t("pdf.noMatches")}
                  </span>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setShowSearchBar(false);
              }}
              className="ml-auto rounded-lg p-1 text-[#78716C] hover:bg-[#FAF6F6] hover:text-[#1C1917]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Inline Split / Watermark Utility Popovers */}
        {showSplitBox && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EAEA] py-1.5 text-xs">
            <span className="font-semibold text-[#96161C]">{t("pdf.extractRangeLabel")}</span>
            <input
              value={splitRange}
              onChange={(e) => setSplitRange(e.target.value)}
              className="w-32 rounded-lg border border-[#E6DEDE] bg-white px-2 py-1 text-xs outline-none focus:border-[#B81D24]"
            />
            <button
              type="button"
              onClick={handleExtractSplit}
              className="rounded-lg bg-[#B81D24] px-3 py-1 font-semibold text-white hover:bg-[#96161C]"
            >
              {t("pdf.downloadExtracted")}
            </button>
            <button
              type="button"
              onClick={() => setShowSplitBox(false)}
              className="ml-auto rounded-lg p-1 text-[#78716C] hover:bg-[#FAF6F6]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {showWatermarkBox && (
          <div className="mb-1.5 mt-1 flex flex-wrap items-center gap-2 rounded-xl border border-[#E6DEDE] bg-[#FAF8F8] px-3 py-2 text-xs">
            <span className="font-semibold text-[#1C1917]">{t("pdf.diagonalWatermark")}</span>
            <input
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              placeholder={t("pdf.watermarkPlaceholder")}
              className="w-56 rounded-md border border-[#DDD4D4] bg-white px-2.5 py-1 text-xs outline-none focus:border-[#B81D24]"
            />
            {watermark && (
              <button
                type="button"
                onClick={() => setWatermark("")}
                className="text-xs font-semibold text-[#B81D24] hover:underline"
              >
                {t("common.clear")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowWatermarkBox(false)}
              className="ml-auto rounded-lg p-1 text-[#78716C] hover:bg-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Docked Moon Studio Ink & Markup Ribbon */}
      <PdfStudioToolbar
        tool={tool}
        penStyle={penStyle}
        activeShapeKind={activeShapeKind}
        instrumentPrefs={instrumentPrefs}
        textColor={textColor}
        fontSize={fontSize}
        eraserMode={eraserMode}
        eraserSize={eraserSize}
        stampText={stampText}
        stampOptions={STAMP_OPTIONS}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        hasPageMarkups={pageAnnotations.length > 0}
        customColors={customColors}
        gestureConfig={gestureConfig}
        onSelectInstrument={(inst) => {
          setPenStyle(inst);
          setTool("draw");
        }}
        onSelectShapeKind={(kind) => {
          setActiveShapeKind(kind);
          setTool("shape");
        }}
        onUpdateInstrumentPref={handleUpdateInstrumentPref}
        onSelectTool={setTool}
        onChangeTextColor={handleChangeTextColor}
        onChangeFontSize={handleChangeFontSize}
        onChangeEraserMode={setEraserMode}
        onChangeEraserSize={setEraserSize}
        onChangeStampText={setStampText}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClearPage={() =>
          commitAnnotationsWithUndo((prev) => prev.filter((a) => a.pageIndex !== currentPage))
        }
        onAddCustomColor={handleAddCustomColor}
        onRemoveCustomColor={handleRemoveCustomColor}
        onChangeGestureConfig={handleChangeGestureConfig}
      />

      {/* Main Split Workspace: Collapsible Pages Rail + Studio Document Canvas */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Page Thumbnails & Organizer Rail */}
        {showPageRail && (
        <>
        <div
          onClick={() => setShowPageRail(false)}
          className="fixed inset-0 z-30 bg-[#1C1917]/20 backdrop-blur-[1px] lg:hidden"
        />
        <aside className="absolute inset-y-0 left-0 z-40 flex w-48 shrink-0 flex-col border-r border-[#E6DEDE] bg-[#FAF8F8] shadow-2xl lg:static lg:z-auto lg:w-44 lg:shadow-none">
          <div className="flex items-center justify-between border-b border-[#EDE5E5] px-3 py-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
              {t("pdf.pagesCount", { count: numPages })}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleRotatePage}
                title={t("pdf.rotatePage")}
                className="rounded p-1 text-[#57534E] hover:bg-white hover:text-[#B81D24]"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleAddBlankPage}
                title={
                  notePaperTemplate === "blank"
                    ? t("pdf.insertBlankAfter")
                    : `Insert ${getPaperTemplateMeta(notePaperTemplate).shortName} page after`
                }
                className="rounded p-1 text-[#57534E] hover:bg-white hover:text-[#B81D24]"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTemplateModalMode("insert-page")}
                title={t("pdf.insertTemplateTitle")}
                className="rounded p-1 text-[#57534E] hover:bg-white hover:text-[#B81D24]"
              >
                <LayoutTemplate className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDuplicatePage}
                title={t("pdf.duplicatePage")}
                className="rounded p-1 text-[#57534E] hover:bg-white hover:text-[#B81D24]"
              >
                <CopyPlus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDeletePage}
                disabled={numPages <= 1}
                title={t("pdf.deletePage")}
                className="rounded p-1 text-[#57534E] hover:bg-[#FDF2F2] hover:text-[#B81D24] disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={sidebarListRef}
            onScroll={handleSidebarScroll}
            className="flex-1 space-y-2.5 overflow-y-auto p-3"
          >
            {pages.map((spec, idx) => {
              const active = idx === currentPage;
              const markCount = markCountByPage.get(idx) ?? 0;
              const tKey = thumbKeyFor(spec);
              const thumbSrc = thumbnails[tKey];
              const blankMeta = spec.isBlank
                ? getPaperTemplateMeta(spec.paperTemplate ?? "blank")
                : null;
              const blankTonePal = spec.isBlank
                ? PDF_PAPER_TONES[spec.paperTone ?? "white"]
                : null;
              return (
                <div
                  key={spec.id}
                  onClick={() => setCurrentPage(idx)}
                  className={`group cursor-pointer rounded-xl border p-2 transition ${
                    active
                      ? "border-[#B81D24] bg-[#FDF2F2]"
                      : "border-[#E6DEDE] bg-white hover:border-[#D4C8C8]"
                  }`}
                >
                  <div className="relative overflow-hidden rounded-lg border border-[#ECE4E4] bg-white">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={`Page ${idx + 1}`}
                        loading="lazy"
                        className="w-full object-contain"
                      />
                    ) : spec.isBlank ? (
                      <div
                        className="flex h-28 items-center justify-center px-2 text-center text-[11px] font-medium"
                        style={{
                          backgroundColor: blankTonePal?.bgHex ?? "#FFFFFF",
                          color: blankTonePal?.mutedHex ?? "#94A3B8",
                        }}
                      >
                        {blankMeta && blankMeta.id !== "blank" ? blankMeta.shortName : t("pdf.blankPage")}
                      </div>
                    ) : (
                      <div className="flex h-28 items-center justify-center text-xs font-medium text-[#78716C]">
                        {t("pdf.pageNum", { n: idx + 1 })}
                      </div>
                    )}
                    {markCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 rounded-full bg-[#B81D24] px-1.5 py-0.5 text-[9px] font-bold text-white">
                        {markCount}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    <span className={`font-semibold ${active ? "text-[#96161C]" : "text-[#57534E]"}`}>
                      {t("pdf.pageNum", { n: idx + 1 })}
                    </span>
                    {active && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMovePage(-1);
                          }}
                          disabled={idx === 0}
                          title={t("pdf.moveUp")}
                          className="rounded p-0.5 text-[#57534E] hover:bg-white disabled:opacity-30"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMovePage(1);
                          }}
                          disabled={idx === numPages - 1}
                          title={t("pdf.moveDown")}
                          className="rounded p-0.5 text-[#57534E] hover:bg-white disabled:opacity-30"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePage();
                          }}
                          disabled={numPages <= 1}
                          title={t("pdf.deletePage")}
                          className="rounded p-0.5 text-[#57534E] hover:bg-white hover:text-[#B81D24] disabled:opacity-30"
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
        </>
        )}

        {/* Interactive Document Canvas Stage */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            ref={stageRef}
            style={{
              touchAction: !isStableFit
                ? "pan-x pan-y"
                : pageFitsVertically
                ? "none"
                : "pan-y",
            }}
            className={`relative flex-1 overscroll-none ${
              !isStableFit
                ? "overflow-auto"
                : pageFitsVertically
                ? "overflow-hidden"
                : "overflow-y-auto overflow-x-hidden"
            }`}
          >
            {loadingPdf && (
              <div className="pointer-events-none absolute inset-x-0 top-4 z-10 text-center text-xs font-medium text-[#78716C]">
                {t("pdf.loadingDoc")}
              </div>
            )}

            {(pdfLoadError || passwordRequired) && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#F5F0F0]/90 p-6 backdrop-blur-[2px]">
                <div className="w-full max-w-md rounded-2xl border border-[#F3C6C8] bg-white p-6 text-center shadow-lg">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#FDF2F2] text-[#B81D24]">
                    {passwordRequired ? (
                      <Lock className="h-5 w-5" />
                    ) : (
                      <AlertTriangle className="h-5 w-5" />
                    )}
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-[#1C1917]">
                    {passwordRequired ? t("pdf.passwordTitle") : t("pdf.errorTitle")}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                    {pdfLoadError || t("pdf.passwordPlaceholder")}
                  </p>
                  {passwordRequired ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!pdfPasswordInput.trim()) return;
                        setPdfPassword(pdfPasswordInput);
                      }}
                      className="mt-4 flex items-center gap-2"
                    >
                      <input
                        type="password"
                        autoFocus
                        value={pdfPasswordInput}
                        onChange={(e) => setPdfPasswordInput(e.target.value)}
                        placeholder={t("pdf.passwordPlaceholder")}
                        className="flex-1 rounded-lg border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 text-xs text-[#1C1917] outline-none focus:border-[#B81D24] focus:bg-white"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#B81D24] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#96161C]"
                      >
                        {t("pdf.unlock")}
                      </button>
                    </form>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        renderedKeyRef.current = "";
                        workerRecoveryAttemptedRef.current = false;
                        setPdfLoadError(null);
                        if (!pdfBytesRef.current) {
                          setStorageRetrySeq((s) => s + 1);
                        } else {
                          setRenderRetrySeq((s) => s + 1);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#B81D24] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#96161C]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {t("common.retry")}
                    </button>
                    {lastGoodPdfBytesRef.current &&
                      lastGoodPdfBytesRef.current !== pdfBytes && (
                        <button
                          type="button"
                          onClick={() => {
                            setPdfLoadError(null);
                            setPasswordRequired(false);
                            setPdfPassword("");
                            setPdfBytes(lastGoodPdfBytesRef.current);
                          }}
                          className="rounded-lg border border-[#DDD4D4] bg-white px-3.5 py-2 text-xs font-semibold text-[#44403C] hover:border-[#B81D24] hover:text-[#B81D24]"
                        >
                          {t("pdf.restorePrevious")}
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => openInputRef.current?.click()}
                      className="rounded-lg border border-[#DDD4D4] bg-white px-3.5 py-2 text-xs font-semibold text-[#44403C] hover:border-[#B81D24] hover:text-[#B81D24]"
                    >
                      {t("pdf.openLocal")}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div
              className={`flex w-fit min-w-full items-start justify-center px-2 pt-3 sm:px-4 sm:pt-4 ${
                isStableFit && pageFitsVertically ? "pb-3" : "pb-12"
              }`}
            >
              <div
                ref={pageCardRef}
                dir="ltr"
                className="relative shrink-0 bg-white shadow-md ring-1 ring-[#DFD6D6]"
                style={{
                  width: canvasDims.w,
                  height: canvasDims.h,
                  minWidth: canvasDims.w,
                  minHeight: canvasDims.h,
                }}
              >
                <canvas ref={canvasRef} className="block" />

                {/* Watermark Preview Overlay */}
                {watermark.trim() && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                    <span
                      className="select-none font-display font-extrabold uppercase tracking-widest text-[#B81D24]/15"
                      style={{
                        fontSize: Math.max(24, canvasDims.w * 0.085),
                        transform: "rotate(-34deg)",
                      }}
                    >
                      {watermark}
                    </span>
                  </div>
                )}

                {/* Annotation Interaction Layer */}
                <div
                  ref={overlayRef}
                  onPointerDown={handleOverlayPointerDown}
                  onPointerMove={handleOverlayPointerMove}
                  onPointerUp={handleOverlayPointerUp}
                  onPointerCancel={handleOverlayPointerCancel}
                  onContextMenu={(e) => {
                    if (tool === "draw" || tool === "shape" || tool === "eraser") e.preventDefault();
                  }}
                  style={{
                    touchAction:
                      !effectivePalmRejection &&
                      (tool === "draw" ||
                        tool === "shape" ||
                        tool === "eraser" ||
                        tool === "highlight" ||
                        tool === "redact")
                        ? "none"
                        : !isStableFit
                        ? "pan-x pan-y"
                        : pageFitsVertically
                        ? "none"
                        : "pan-y",
                  }}
                  className={`absolute inset-0 select-none ${
                    tool === "select"
                      ? "cursor-default"
                      : tool === "draw" ||
                        tool === "shape" ||
                        tool === "eraser" ||
                        tool === "highlight" ||
                        tool === "redact"
                      ? "cursor-crosshair"
                      : "cursor-copy"
                  }`}
                >
                  {/* GPU-Accelerated Dual-Canvas Ink Architecture:
                      1) Static committed strokes canvas (repaints only on commit / erase / page change)
                      2) Live active stroke canvas (60-120fps rAF painting with ZERO React re-renders!) */}
                  <canvas
                    ref={committedInkCanvasRef}
                    className="pointer-events-none absolute inset-0 block"
                  />
                  <canvas
                    ref={liveInkCanvasRef}
                    className="pointer-events-none absolute inset-0 block"
                  />

                  {/* Press-and-Hold Floating Quick Stylus Palette */}
                  {quickPalette && (
                    <div
                      data-quick-palette="true"
                      onPointerDown={(e) => e.stopPropagation()}
                      style={{ left: quickPalette.x, top: quickPalette.y }}
                      className="absolute z-30 w-[238px] rounded-2xl border border-[#DFD5D5] bg-white/95 p-2.5 shadow-2xl backdrop-blur-md space-y-2"
                    >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
                        {t("pdf.quickPalette")}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            handleUndo();
                            setQuickPalette(null);
                          }}
                          disabled={undoStack.length === 0}
                          title={t("toolbar.undo")}
                          className="rounded-lg p-1 text-[#44403C] hover:bg-[#F5F0F0] disabled:opacity-30"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleRedo();
                            setQuickPalette(null);
                          }}
                          disabled={redoStack.length === 0}
                          title={t("toolbar.redo")}
                          className="rounded-lg p-1 text-[#44403C] hover:bg-[#F5F0F0] disabled:opacity-30"
                        >
                          <Redo2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "pen", label: t("toolbar.pen"), action: () => { setPenStyle("pen"); setTool("draw"); }, active: tool === "draw" && penStyle === "pen" },
                          { id: "pencil", label: t("toolbar.pencil"), action: () => { setPenStyle("pencil"); setTool("draw"); }, active: tool === "draw" && penStyle === "pencil" },
                          { id: "marker", label: t("toolbar.marker"), action: () => { setPenStyle("marker"); setTool("draw"); }, active: tool === "draw" && penStyle === "marker" },
                          { id: "fountain", label: t("toolbar.fountain"), action: () => { setPenStyle("fountain"); setTool("draw"); }, active: tool === "draw" && penStyle === "fountain" },
                          { id: "eraser", label: t("toolbar.eraser"), action: () => setTool("eraser"), active: tool === "eraser" },
                          { id: "text", label: t("toolbar.text"), action: () => setTool("text"), active: tool === "text" },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            item.action();
                            setQuickPalette(null);
                          }}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                            item.active
                              ? "bg-[#1C1917] text-white"
                              : "bg-[#FAF6F6] text-[#44403C] hover:bg-[#F0EAEA]"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 px-0.5 pt-0.5">
                      {DEFAULT_QUICK_INK_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            if (tool === "text") {
                              handleChangeTextColor(hex);
                            } else {
                              handleUpdateInstrumentPref(penStyle, { color: hex });
                              setTool("draw");
                            }
                            setQuickPalette(null);
                          }}
                          className="h-5 w-5 rounded-full border border-black/20 transition-transform hover:scale-115"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Active Drag Box Preview */}
                {dragBox && (
                  <div
                    className="pointer-events-none absolute border border-dashed border-[#B81D24]"
                    style={{
                      left: `${Math.min(dragBox.startX, dragBox.curX) * 100}%`,
                      top: `${Math.min(dragBox.startY, dragBox.curY) * 100}%`,
                      width: `${Math.abs(dragBox.curX - dragBox.startX) * 100}%`,
                      height: `${Math.abs(dragBox.curY - dragBox.startY) * 100}%`,
                      backgroundColor:
                        tool === "redact" ? "rgba(20,20,20,0.85)" : `${textColor}45`,
                    }}
                  />
                )}

                {/* Rendered Interactive Annotations */}
                {pageAnnotations
                  .filter((a) => a.type !== "draw")
                  .map((ann) => {
                    const isSelected = ann.id === selectedAnnId;
                    const annInteractive = tool === "select";
                    const startDrag = (e: React.PointerEvent) => {
                      if (tool !== "select") return;
                      e.stopPropagation();
                      setSelectedAnnId(ann.id);
                      const pt = getNormalizedPoint(e.clientX, e.clientY);
                      activePointerIdRef.current = e.pointerId;
                      try {
                        overlayRef.current?.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      movingAnnRef.current = {
                        id: ann.id,
                        offsetX: pt.x - ann.x,
                        offsetY: pt.y - ann.y,
                      };
                    };

                    if (ann.type === "highlight" || ann.type === "redact") {
                      return (
                        <div
                          key={ann.id}
                          onPointerDown={startDrag}
                          className={`absolute ${
                            annInteractive ? "cursor-move" : "pointer-events-none"
                          } ${isSelected ? "ring-2 ring-[#B81D24]" : ""}`}
                          style={{
                            left: `${ann.x * 100}%`,
                            top: `${ann.y * 100}%`,
                            width: `${(ann.w ?? 0.2) * 100}%`,
                            height: `${(ann.h ?? 0.04) * 100}%`,
                            backgroundColor:
                              ann.type === "redact" ? "#141414" : `${ann.color}50`,
                          }}
                        >
                          {isSelected && (
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                commitAnnotationsWithUndo((prev) => prev.filter((a) => a.id !== ann.id));
                                setSelectedAnnId(null);
                              }}
                              className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B81D24] text-white shadow"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    }

                    if (ann.type === "stamp") {
                      return (
                        <div
                          key={ann.id}
                          onPointerDown={startDrag}
                          className={`absolute select-none rounded-md border-2 bg-[#FDF2F2]/90 px-3 py-1 font-display text-xs font-extrabold tracking-wider ${
                            annInteractive ? "cursor-move" : "pointer-events-none"
                          } ${isSelected ? "ring-2 ring-[#1C1917]" : ""}`}
                          style={{
                            left: `${ann.x * 100}%`,
                            top: `${ann.y * 100}%`,
                            borderColor: ann.color,
                            color: ann.color,
                          }}
                        >
                          {ann.text}
                          {isSelected && (
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                commitAnnotationsWithUndo((prev) => prev.filter((a) => a.id !== ann.id));
                                setSelectedAnnId(null);
                              }}
                              className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B81D24] text-white shadow"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    }

                    // Editable text or note box
                    return (
                      <div
                        key={ann.id}
                        onPointerDown={startDrag}
                        className={`absolute ${
                          annInteractive ? "cursor-move" : "pointer-events-none"
                        } ${
                          ann.type === "note"
                            ? "rounded-lg border border-[#B81D24] bg-[#FDF6F6]/95 p-2 shadow-sm"
                            : "px-1 py-0.5"
                        } ${isSelected ? "ring-2 ring-[#B81D24]" : ""}`}
                        style={{
                          left: `${ann.x * 100}%`,
                          top: `${ann.y * 100}%`,
                          width: ann.type === "note" ? `${(ann.w ?? 0.35) * 100}%` : undefined,
                        }}
                      >
                        <textarea
                          autoFocus={isSelected}
                          rows={ann.type === "note" ? 3 : 1}
                          value={ann.text || ""}
                          placeholder={ann.type === "note" ? t("pdf.writeNotePlaceholder") : t("pdf.typeTextPlaceholder")}
                          onPointerDown={(e) => e.stopPropagation()}
                          onFocus={() => setSelectedAnnId(ann.id)}
                          onChange={(e) =>
                            setAnnotations((prev) =>
                              prev.map((item) =>
                                item.id === ann.id ? { ...item, text: e.target.value } : item
                              )
                            )
                          }
                          className="min-w-[140px] resize bg-transparent font-semibold outline-none placeholder:font-normal placeholder:text-[#8C8480]"
                          style={{
                            color: ann.type === "note" ? "#1C1917" : ann.color,
                            fontSize: `${(ann.fontSize || 14) * zoom}px`,
                            width: ann.type === "note" ? "100%" : undefined,
                          }}
                        />
                        {isSelected && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              commitAnnotationsWithUndo((prev) => prev.filter((a) => a.id !== ann.id));
                              setSelectedAnnId(null);
                            }}
                            className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B81D24] text-white shadow"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Corner Zoom Snap-Back & Page Switcher Pill */}
      <div className="pointer-events-none fixed bottom-3 right-3 z-30 flex items-center gap-1.5">
        {!autoFitWidth && Math.abs(zoom - fitZoom) > 0.04 && (
          <button
            type="button"
            onClick={() => {
              setAutoFitWidth(true);
              setZoom(fitZoom);
              if (stageRef.current) stageRef.current.scrollLeft = 0;
            }}
            title="Snap back to fit width"
            className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[#F3C6C8] bg-white/95 px-2.5 py-1.5 font-mono-code text-[11px] font-bold text-[#96161C] shadow-lg backdrop-blur-md transition hover:bg-[#FDF2F2]"
          >
            <Maximize2 className="h-3 w-3" />
            {Math.round((zoom / Math.max(0.1, fitZoom)) * 100)}%
          </button>
        )}
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-[#E6DEDE] bg-white/95 px-1.5 py-1 text-xs shadow-lg backdrop-blur-md">
          <button
            type="button"
            disabled={currentPage <= 0}
            onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
            title={t("pdf.prevPage")}
            className="rounded-full p-1 text-[#57534E] hover:bg-[#FAF6F6] disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="inline-flex items-center gap-1 px-1 font-semibold text-[#1C1917]">
            <input
              type="number"
              min={1}
              max={Math.max(1, numPages)}
              value={pageJumpInput}
              onChange={(e) => setPageJumpInput(e.target.value)}
              onBlur={commitPageJump}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitPageJump();
                }
              }}
              aria-label="Current page number"
              className="w-8 rounded-md bg-[#FAF8F8] px-1 py-0.5 text-center font-mono-code text-[11px] font-bold text-[#1C1917] outline-none focus:ring-1 focus:ring-[#B81D24]"
            />
            <span className="text-[11px] text-[#78716C]">/ {numPages}</span>
          </span>
          <button
            type="button"
            disabled={currentPage >= numPages - 1}
            onClick={() => setCurrentPage((p) => Math.min(numPages - 1, p + 1))}
            title={t("pdf.nextPage")}
            className="rounded-full p-1 text-[#57534E] hover:bg-[#FAF6F6] disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <div className="mx-0.5 h-3.5 w-px bg-[#E6DEDE]" />
          <button
            type="button"
            onClick={handleAddBlankPage}
            title={
              notePaperTemplate === "blank"
                ? t("pdf.addBlankPage")
                : `Add ${getPaperTemplateMeta(notePaperTemplate).shortName} page`
            }
            className="rounded-full p-1 text-[#B81D24] hover:bg-[#FDF2F2]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Transient Floating Status Toast */}
      {statusMessage && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 z-40 -translate-x-1/2">
          <span className="inline-block rounded-full bg-[#1C1917]/90 px-3.5 py-1 text-[11px] font-semibold text-white shadow-lg backdrop-blur-sm">
            {statusMessage}
          </span>
        </div>
      )}

      {/* PDF Paper Templates Picker Modal */}
      <PdfTemplatePickerModal
        open={templateModalMode !== null}
        mode={templateModalMode ?? "insert-page"}
        initialTemplate={
          templateModalMode === "insert-page" && notePaperTemplate !== "blank"
            ? notePaperTemplate
            : "grid-medium"
        }
        initialTone={notePaperTone}
        onClose={() => setTemplateModalMode(null)}
        onSelect={(tplId, tone) => {
          if (templateModalMode === "insert-page") {
            handleInsertTemplatePage(tplId, tone);
          } else {
            void handleStartFromPaperTemplate(tplId, tone);
          }
        }}
      />

      {/* Combine Any Files into 1 PDF Modal */}
      <PdfCombineModal
        open={showCombineModal}
        onClose={() => setShowCombineModal(false)}
        currentPdfName={fileName}
        currentPdfBytes={pdfBytes}
        currentPdfData={{ pages, annotations, watermark }}
        workspaceFiles={workspaceFiles}
        onCombined={(bytes, combinedName, totalPages, warnings) => {
          void savePdfBinary(fileId, bytes);
          savedBinaryRef.current = bytes;
          applyLoadedDocument(bytes);
          onRenameRef.current(combinedName);
          flashStatus(
            warnings.length > 0
              ? `Combined into ${totalPages} pages (${warnings.length} skipped)`
              : `Combined files into ${totalPages}-page PDF`
          );
        }}
      />
    </div>
  );
};
