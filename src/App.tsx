import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Command,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Keyboard,
  LayoutGrid,
  Presentation,
  Search,
  Settings,
  Sigma,
  StickyNote,
  Timer,
} from "lucide-react";
import type {
  LibraryFilter,
  MoonAppId,
  MoonDocData,
  MoonLatexData,
  MoonPdfData,
  MoonSheetWorkbookData,
  MoonSlideDeckData,
  PdfPaperTemplateId,
  PdfPaperTone,
  ScratchpadNote,
  WorkspaceFile,
  WorkspaceFileKind,
  WorkspaceSettings,
} from "./types/workspace";
import {
  DEFAULT_WORKSPACE_SETTINGS,
  loadScratchpadNotes,
  loadWorkspaceFiles,
  loadWorkspaceFolders,
  loadWorkspaceSettings,
  saveScratchpadNotes,
  saveWorkspaceFiles,
  saveWorkspaceFolders,
  saveWorkspaceSettings,
  type WorkspaceFolderState,
} from "./services/storage";
import {
  clearAllPdfBinaries,
  deletePdfBinary,
  loadPdfBinary,
  savePdfBinary,
} from "./services/pdfBlobStore";
import {
  clearAllLatexAssets,
  cloneLatexAsset,
  dataUrlToBytes,
  deleteLatexAsset,
  LATEX_INLINE_DATAURL_MAX_CHARS,
  renderPdfFirstPagePreview,
  sanitizeDisplayImageDataUrl,
  saveLatexAsset,
  svgTextToSafeDataUrl,
} from "./services/latexAssetStore";
import {
  getFileExtension,
  importLatexZipArchive,
  makeLatexAssetId,
} from "./utils/latexProjectFiles";
import { WorkspaceErrorBoundary } from "./components/WorkspaceErrorBoundary";
import {
  createBlankDocData,
  createBlankSheetData,
  createBlankSlideDeckData,
  createDocFromStyleTemplate,
  createSheetFromStyleTemplate,
  createSlideDeckFromStyleTemplate,
  getStyleTemplateById,
  uid,
} from "./utils/templates";
import {
  base64ToUint8,
  generateBlankPdf,
  generateSampleMoonPdf,
  generateSignOffPdf,
  uint8ToBase64,
} from "./utils/samplePdf";
import {
  generatePaperTemplatePdf,
  getPaperTemplateMeta,
} from "./utils/pdfPaperTemplates";
import { ensurePdfCoverThumb } from "./utils/pdfThumbnail";
import { hasValidPdfHeader } from "./utils/pdfjsConfig";
import { importDocumentFileToMoonDoc } from "./utils/docImport";
import { importPresentationFileToMoonSlide } from "./utils/slideImport";
import { importSpreadsheetFileToMoonSheet } from "./utils/sheetImport";
import { MoonLogo } from "./components/MoonLogo";
import { GithubIcon } from "./components/GithubIcon";
import { LibraryView } from "./components/LibraryView";
import { SuiteHubView } from "./components/SuiteHubView";
import { MoonDocEditor } from "./components/MoonDocEditor";
import { MoonSlideEditor } from "./components/MoonSlideEditor";
import { MoonSheetEditor } from "./components/MoonSheetEditor";
import { MoonLatexEditor } from "./components/MoonLatexEditor";
import { createBlankLatexData, createLatexFromTemplate } from "./utils/latexEngine";
import { SettingsView } from "./components/SettingsView";
import { LegalPagesView } from "./components/LegalPagesView";
import {
  LEGAL_OPERATOR,
  LEGAL_PATHS,
  parseLegalPageFromPath,
  type LegalPageId,
} from "./config/legal";
import {
  CommandPalette,
  ScratchpadDrawer,
  ShortcutsModal,
} from "./components/QuickUtilities";
import {
  WorkspaceManualModal,
  type ManualToolId,
} from "./components/WorkspaceManualModal";
import { LanguageSwitcher } from "./components/LanguageSwitcher";
import { I18nProvider, isSupportedLanguage, translateMessage } from "./i18n";
import { useIsMobile } from "./hooks/useMobileLayout";

const MoonPdfEditor = lazy(() =>
  import("./components/MoonPdfEditor").then((m) => ({ default: m.MoonPdfEditor }))
);

interface MoonHistoryState {
  __moonNav: true;
  __moonIdx: number;
  app: MoonAppId;
  fileId?: string | null;
  legalPage?: LegalPageId;
  libraryFilter?: LibraryFilter;
}

const FILE_KINDS = new Set<WorkspaceFileKind>(["pdf", "doc", "slide", "sheet", "latex"]);

function isFileKindApp(app: MoonAppId): app is WorkspaceFileKind {
  return FILE_KINDS.has(app as WorkspaceFileKind);
}

function buildRouteUrl(
  app: MoonAppId,
  opts?: {
    fileId?: string | null;
    legalPage?: LegalPageId;
    libraryFilter?: LibraryFilter;
  }
): string {
  if (app === "legal") {
    return LEGAL_PATHS[opts?.legalPage || "privacy"];
  }
  if (app === "home") {
    const f = opts?.libraryFilter;
    if (!f || f.type === "all") return "/";
    const params = new URLSearchParams();
    if (f.type === "subject") {
      params.set("subject", f.id);
    } else if (f.type === "divider") {
      params.set("divider", f.id);
    } else {
      params.set("view", f.type);
    }
    return `/?${params.toString()}`;
  }
  if (app === "suite" || app === "settings") {
    return `/${app}`;
  }
  if (opts?.fileId) {
    return `/${app}?file=${encodeURIComponent(opts.fileId)}`;
  }
  return `/${app}`;
}

function parseRouteFromLocation(
  pathname: string,
  search: string,
  availableFiles: WorkspaceFile[]
): {
  app: MoonAppId;
  fileId: string | null;
  legalPage: LegalPageId;
  libraryFilter: LibraryFilter;
} {
  const matchedLegal = parseLegalPageFromPath(pathname);
  if (matchedLegal) {
    return {
      app: "legal",
      fileId: null,
      legalPage: matchedLegal,
      libraryFilter: { type: "all" },
    };
  }

  const normPath = pathname.replace(/\/+$/, "").toLowerCase() || "/";
  const params = new URLSearchParams(search);

  if (normPath === "/suite") {
    return { app: "suite", fileId: null, legalPage: "privacy", libraryFilter: { type: "all" } };
  }
  if (normPath === "/settings") {
    return { app: "settings", fileId: null, legalPage: "privacy", libraryFilter: { type: "all" } };
  }

  const kindSegment = normPath.slice(1) as WorkspaceFileKind;
  if (FILE_KINDS.has(kindSegment)) {
    const reqFileId = params.get("file");
    const exact = reqFileId
      ? availableFiles.find((f) => f.id === reqFileId && f.kind === kindSegment)
      : null;
    const fallback = exact || availableFiles.find((f) => f.kind === kindSegment) || null;
    if (fallback) {
      return {
        app: kindSegment,
        fileId: fallback.id,
        legalPage: "privacy",
        libraryFilter: { type: "all" },
      };
    }
    return {
      app: kindSegment === "pdf" ? "home" : "suite",
      fileId: null,
      legalPage: "privacy",
      libraryFilter: { type: "all" },
    };
  }

  let libraryFilter: LibraryFilter = { type: "all" };
  const subjectParam = params.get("subject");
  const dividerParam = params.get("divider");
  const viewParam = params.get("view");
  if (subjectParam) {
    libraryFilter = { type: "subject", id: subjectParam };
  } else if (dividerParam) {
    libraryFilter = { type: "divider", id: dividerParam };
  } else if (viewParam === "favorites" || viewParam === "recent" || viewParam === "unfiled") {
    libraryFilter = { type: viewParam };
  }

  return {
    app: "home",
    fileId: null,
    legalPage: "privacy",
    libraryFilter,
  };
}

export function App() {
  const isMobile = useIsMobile();
  const [files, setFiles] = useState<WorkspaceFile[]>(() => loadWorkspaceFiles());
  const initialRoute = useMemo(() => {
    if (typeof window === "undefined") {
      return {
        app: "home" as MoonAppId,
        fileId: null as string | null,
        legalPage: "privacy" as LegalPageId,
        libraryFilter: { type: "all" } as LibraryFilter,
      };
    }
    return parseRouteFromLocation(window.location.pathname, window.location.search, files);
    // Only parse initial location once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [legalPage, setLegalPage] = useState<LegalPageId>(() => initialRoute.legalPage);
  const [activeApp, setActiveApp] = useState<MoonAppId>(() => initialRoute.app);
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>(
    () => initialRoute.libraryFilter
  );
  const [settings, setSettings] = useState<WorkspaceSettings>(() => loadWorkspaceSettings());
  const [folders, setFolders] = useState<WorkspaceFolderState>(() => loadWorkspaceFolders());
  const [activeFileIdByKind, setActiveFileIdByKind] = useState<
    Record<WorkspaceFileKind, string | null>
  >(() => {
    const base: Record<WorkspaceFileKind, string | null> = {
      pdf: files.find((f) => f.kind === "pdf")?.id ?? null,
      doc: files.find((f) => f.kind === "doc")?.id ?? null,
      slide: files.find((f) => f.kind === "slide")?.id ?? null,
      sheet: files.find((f) => f.kind === "sheet")?.id ?? null,
      latex: files.find((f) => f.kind === "latex")?.id ?? null,
    };
    if (isFileKindApp(initialRoute.app) && initialRoute.fileId) {
      base[initialRoute.app] = initialRoute.fileId;
    }
    return base;
  });

  // Workspace utilities state
  const [commandOpen, setCommandOpen] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTool, setManualTool] = useState<ManualToolId>("doc");
  const openManualFor = useCallback((tool?: ManualToolId) => {
    if (tool) {
      setManualTool(tool);
    }
    setManualOpen(true);
  }, []);
  const [notes, setNotes] = useState<ScratchpadNote[]>(() => loadScratchpadNotes());
  const [timerMode, setTimerMode] = useState<"focus" | "short" | "long">("focus");
  const [timerSeconds, setTimerSeconds] = useState(() => loadWorkspaceSettings().focusMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [pdfTriggerAction, setPdfTriggerAction] = useState<
    "blank" | "sample" | "signoff" | "upload" | "merge" | "images" | null
  >(null);

  const timerDurationsSeconds = useMemo(
    () => ({
      focus: settings.focusMinutes * 60,
      short: settings.shortBreakMinutes * 60,
      long: settings.longBreakMinutes * 60,
    }),
    [settings.focusMinutes, settings.shortBreakMinutes, settings.longBreakMinutes]
  );

  // Apply appearance preferences (accent CSS variable & reduced motion)
  useEffect(() => {
    saveWorkspaceSettings(settings);
    document.documentElement.style.setProperty("--moon-crimson", settings.accentColor);
    document.documentElement.classList.toggle("moon-reduce-motion", settings.reduceMotion);
  }, [settings]);

  // Sync timer countdown when duration settings change while paused
  // (timerRunning is read via ref so pausing does not reset the remaining time)
  const timerRunningRef = React.useRef(timerRunning);
  timerRunningRef.current = timerRunning;
  useEffect(() => {
    if (!timerRunningRef.current) {
      setTimerSeconds(timerDurationsSeconds[timerMode]);
    }
  }, [timerDurationsSeconds, timerMode]);

  // Persist workspace changes cleanly without blocking rapid ink strokes on main thread
  const latestFilesRef = React.useRef(files);
  latestFilesRef.current = files;
  const activeAppRef = React.useRef(activeApp);
  activeAppRef.current = activeApp;
  const legalPageRef = React.useRef(legalPage);
  legalPageRef.current = legalPage;
  const libraryFilterRef = React.useRef(libraryFilter);
  libraryFilterRef.current = libraryFilter;
  const activeFileIdByKindRef = React.useRef(activeFileIdByKind);
  activeFileIdByKindRef.current = activeFileIdByKind;
  const currentHistoryIdxRef = React.useRef(0);

  const flushWorkspaceNow = useCallback(() => {
    window.dispatchEvent(new Event("moon-flush-editors"));
    saveWorkspaceFiles(latestFilesRef.current);
  }, []);

  const navigateTo = useCallback(
    (
      nextApp: MoonAppId,
      opts?: {
        fileId?: string | null;
        legalPage?: LegalPageId;
        libraryFilter?: LibraryFilter;
        replace?: boolean;
      }
    ) => {
      const resolvedLegal =
        nextApp === "legal" ? (opts?.legalPage ?? legalPageRef.current) : undefined;
      const resolvedLibFilter =
        nextApp === "home" ? (opts?.libraryFilter ?? libraryFilterRef.current) : undefined;
      let resolvedFileId: string | null = null;
      if (isFileKindApp(nextApp)) {
        resolvedFileId =
          opts?.fileId !== undefined
            ? opts.fileId
            : activeFileIdByKindRef.current[nextApp] ??
              latestFilesRef.current.find((f) => f.kind === nextApp)?.id ??
              null;
        if (resolvedFileId) {
          setActiveFileIdByKind((prev) =>
            prev[nextApp] === resolvedFileId ? prev : { ...prev, [nextApp]: resolvedFileId }
          );
        }
      }

      if (resolvedLegal) {
        setLegalPage(resolvedLegal);
      }
      if (resolvedLibFilter) {
        setLibraryFilter(resolvedLibFilter);
      }
      setActiveApp(nextApp);

      if (typeof window === "undefined") return;
      const targetUrl = buildRouteUrl(nextApp, {
        fileId: resolvedFileId,
        legalPage: resolvedLegal,
        libraryFilter: resolvedLibFilter,
      });
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (opts?.replace || currentUrl === targetUrl) {
        const nextState: MoonHistoryState = {
          __moonNav: true,
          __moonIdx: currentHistoryIdxRef.current,
          app: nextApp,
          fileId: resolvedFileId,
          legalPage: resolvedLegal,
          libraryFilter: resolvedLibFilter,
        };
        window.history.replaceState(nextState, "", targetUrl);
      } else {
        currentHistoryIdxRef.current += 1;
        const nextState: MoonHistoryState = {
          __moonNav: true,
          __moonIdx: currentHistoryIdxRef.current,
          app: nextApp,
          fileId: resolvedFileId,
          legalPage: resolvedLegal,
          libraryFilter: resolvedLibFilter,
        };
        window.history.pushState(nextState, "", targetUrl);
      }
    },
    []
  );

  const goBackOr = useCallback(
    (fallbackApp: MoonAppId) => {
      if (typeof window !== "undefined" && currentHistoryIdxRef.current > 0) {
        window.history.back();
      } else {
        navigateTo(fallbackApp);
      }
    },
    [navigateTo]
  );

  // Stamp initial browser history state so Back/Forward can return to the exact initial screen
  useEffect(() => {
    if (typeof window === "undefined") return;
    const initFileId = isFileKindApp(initialRoute.app) ? initialRoute.fileId : null;
    const initUrl = buildRouteUrl(initialRoute.app, {
      fileId: initFileId,
      legalPage: initialRoute.app === "legal" ? initialRoute.legalPage : undefined,
      libraryFilter: initialRoute.app === "home" ? initialRoute.libraryFilter : undefined,
    });
    const initState: MoonHistoryState = {
      __moonNav: true,
      __moonIdx: 0,
      app: initialRoute.app,
      fileId: initFileId,
      legalPage: initialRoute.app === "legal" ? initialRoute.legalPage : undefined,
      libraryFilter: initialRoute.app === "home" ? initialRoute.libraryFilter : undefined,
    };
    currentHistoryIdxRef.current = 0;
    window.history.replaceState(initState, "", initUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync browser Back/Forward across every view, open file, library folder, and legal page
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const state = e.state as Partial<MoonHistoryState> | null;
      const parsed =
        state && state.__moonNav && state.app
          ? {
              app: state.app,
              fileId: state.fileId ?? null,
              legalPage: state.legalPage || "privacy",
              libraryFilter: state.libraryFilter || ({ type: "all" } as LibraryFilter),
            }
          : parseRouteFromLocation(
              window.location.pathname,
              window.location.search,
              latestFilesRef.current
            );

      currentHistoryIdxRef.current =
        typeof state?.__moonIdx === "number" ? state.__moonIdx : 0;

      if (parsed.app === "legal") {
        setLegalPage(parsed.legalPage);
        setActiveApp("legal");
        return;
      }

      if (parsed.app === "home") {
        setLibraryFilter(parsed.libraryFilter);
        setActiveApp("home");
        return;
      }

      if (isFileKindApp(parsed.app)) {
        const kind = parsed.app;
        const exact = parsed.fileId
          ? latestFilesRef.current.find((f) => f.id === parsed.fileId && f.kind === kind)
          : null;
        const fallback = exact || latestFilesRef.current.find((f) => f.kind === kind) || null;
        if (fallback) {
          setActiveFileIdByKind((prev) =>
            prev[kind] === fallback.id ? prev : { ...prev, [kind]: fallback.id }
          );
          setActiveApp(kind);
        } else {
          setActiveApp(kind === "pdf" ? "home" : "suite");
        }
        return;
      }

      setActiveApp(parsed.app);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const openLegalPage = useCallback(
    (page: LegalPageId) => {
      navigateTo("legal", { legalPage: page });
    },
    [navigateTo]
  );

  const closeLegalPage = useCallback(() => {
    goBackOr("home");
  }, [goBackOr]);

  const handleChangeLibraryFilter = useCallback(
    (nextFilter: LibraryFilter) => {
      navigateTo("home", { libraryFilter: nextFilter });
    },
    [navigateTo]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveWorkspaceFiles(latestFilesRef.current);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [files]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushWorkspaceNow();
      }
    };
    window.addEventListener("beforeunload", flushWorkspaceNow);
    window.addEventListener("pagehide", flushWorkspaceNow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("beforeunload", flushWorkspaceNow);
      window.removeEventListener("pagehide", flushWorkspaceNow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [flushWorkspaceNow]);

  useEffect(() => {
    saveWorkspaceFolders(folders);
  }, [folders]);

  useEffect(() => {
    saveScratchpadNotes(notes);
  }, [notes]);

  // Pomodoro timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (timerRunning && timerSeconds <= 0) {
      setTimerRunning(false);
    }
  }, [timerRunning, timerSeconds]);

  // Global keyboard shortcuts (Ctrl+K, Ctrl+., Ctrl+,)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if ((e.ctrlKey || e.metaKey) && e.key === ".") {
        e.preventDefault();
        setScratchpadOpen((o) => !o);
      } else if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        navigateTo("settings");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        const target = e.target as HTMLElement | null;
        const isEditable =
          target instanceof Element &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            (target as HTMLElement).isContentEditable ||
            Boolean(target.closest("[contenteditable='true'], .moon-doc-canvas")));
        if (!isEditable) {
          e.preventDefault();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigateTo]);

  const getActiveFile = useCallback(
    (kind: WorkspaceFileKind): WorkspaceFile | null => {
      const targetId = activeFileIdByKind[kind];
      const found = files.find((f) => f.id === targetId && f.kind === kind);
      if (found) return found;
      return files.find((f) => f.kind === kind) ?? null;
    },
    [files, activeFileIdByKind]
  );

  const updateFileById = useCallback(
    (id: string, patch: Partial<WorkspaceFile>) => {
      const now = Date.now();
      latestFilesRef.current = latestFilesRef.current.map((f) =>
        f.id === id ? { ...f, ...patch, updatedAt: now } : f
      );
      setFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, ...patch, updatedAt: now } : f))
      );
    },
    []
  );

  // ==================== DIVIDERS & SUBJECTS CRUD ====================

  const handleCreateDivider = useCallback((name: string) => {
    setFolders((prev) => ({
      ...prev,
      dividers: [
        ...prev.dividers,
        { id: uid("div"), name, collapsed: false, order: prev.dividers.length },
      ],
    }));
  }, []);

  const handleRenameDivider = useCallback((id: string, name: string) => {
    setFolders((prev) => ({
      ...prev,
      dividers: prev.dividers.map((d) => (d.id === id ? { ...d, name } : d)),
    }));
  }, []);

  const handleDeleteDivider = useCallback((id: string) => {
    setFolders((prev) => ({
      dividers: prev.dividers.filter((d) => d.id !== id),
      subjects: prev.subjects.map((s) => (s.dividerId === id ? { ...s, dividerId: null } : s)),
    }));
  }, []);

  const handleToggleDividerCollapsed = useCallback((id: string) => {
    setFolders((prev) => ({
      ...prev,
      dividers: prev.dividers.map((d) =>
        d.id === id ? { ...d, collapsed: !d.collapsed } : d
      ),
    }));
  }, []);

  const handleCreateSubject = useCallback(
    (name: string, color: string, dividerId: string | null) => {
      setFolders((prev) => ({
        ...prev,
        subjects: [
          ...prev.subjects,
          { id: uid("sub"), name, color, dividerId, order: prev.subjects.length },
        ],
      }));
    },
    []
  );

  const handleUpdateSubject = useCallback(
    (id: string, patch: { name?: string; color?: string; dividerId?: string | null }) => {
      setFolders((prev) => ({
        ...prev,
        subjects: prev.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
    },
    []
  );

  const handleDeleteSubject = useCallback((id: string) => {
    setFolders((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
    }));
    setFiles((prev) =>
      prev.map((f) => (f.subjectId === id ? { ...f, subjectId: null } : f))
    );
  }, []);

  const handleMoveFileToSubject = useCallback(
    (fileId: string, subjectId: string | null) => {
      setFiles((prev) =>
        prev.map((f) => (f.id === fileId ? { ...f, subjectId } : f))
      );
    },
    []
  );

  // ==================== FILE CREATION & OPERATIONS ====================

  const handleCreateFromTemplate = useCallback(
    async (kind: WorkspaceFileKind, templateId?: string, subjectId?: string | null) => {
      const now = Date.now();
      let newFile: WorkspaceFile;

      if (kind === "doc") {
        const tpl = getStyleTemplateById(templateId);
        const blankDoc: MoonDocData = {
          ...createBlankDocData(),
          pageSize: settings.docPageSize,
          fontFamily: settings.docFontFamily,
          fontSize: settings.docFontSize,
          margins: settings.docMargins,
          showPageNumbers: settings.docShowPageNumbers,
        };
        const docData = tpl
          ? createDocFromStyleTemplate(tpl, {
              pageSize: settings.docPageSize,
              margins: settings.docMargins,
              showPageNumbers: settings.docShowPageNumbers,
            })
          : blankDoc;
        newFile = {
          id: uid("file"),
          name: tpl ? tpl.name : "Untitled Document",
          kind: "doc",
          createdAt: now,
          updatedAt: now,
          summary: tpl ? `${tpl.name} style` : "Blank document",
          data: docData,
        };
      } else if (kind === "slide") {
        const tpl = getStyleTemplateById(templateId);
        const deckData: MoonSlideDeckData = tpl
          ? createSlideDeckFromStyleTemplate(tpl, settings.slideStarterLayout)
          : createBlankSlideDeckData(settings.slideStarterLayout);
        newFile = {
          id: uid("file"),
          name: tpl ? tpl.name : "Untitled Presentation",
          kind: "slide",
          createdAt: now,
          updatedAt: now,
          summary: tpl ? `1 slide · ${tpl.name}` : "Blank presentation",
          data: deckData,
        };
      } else if (kind === "sheet") {
        const tpl = getStyleTemplateById(templateId);
        newFile = {
          id: uid("file"),
          name: tpl ? tpl.name : "Untitled Sheet",
          kind: "sheet",
          createdAt: now,
          updatedAt: now,
          summary: tpl ? `1 sheet · ${tpl.name}` : "Blank workbook",
          data: tpl ? createSheetFromStyleTemplate(tpl) : createBlankSheetData(),
        };
      } else if (kind === "latex") {
        const created = templateId
          ? createLatexFromTemplate(templateId)
          : { name: "Untitled.tex", summary: "LaTeX document", data: createBlankLatexData() };
        newFile = {
          id: uid("file"),
          name: created.name,
          kind: "latex",
          createdAt: now,
          updatedAt: now,
          summary: created.summary,
          data: created.data,
        };
      } else {
        let bytes: Uint8Array;
        let name = `Note ${new Date().toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })}.pdf`;
        let summary = "1 page · Blank note";
        if (templateId === "pdf-signoff") {
          bytes = await generateSignOffPdf();
          name = "Approval & Sign-Off Form.pdf";
          summary = "1 page · Authorization sheet";
        } else if (templateId === "pdf-sample") {
          bytes = await generateSampleMoonPdf();
          name = "Multi-Page Review Sample.pdf";
          summary = "3 pages · Review packet";
        } else {
          bytes = await generateBlankPdf(1);
        }
        const fileId = uid("file");
        await savePdfBinary(fileId, bytes);
        newFile = {
          id: fileId,
          name,
          kind: "pdf",
          createdAt: now,
          updatedAt: now,
          subjectId: subjectId ?? null,
          summary,
          data: {
            pdfBase64: bytes.byteLength < 400_000 ? uint8ToBase64(bytes) : "",
            blobKey: fileId,
            byteLength: bytes.byteLength,
            annotations: [],
            watermark: templateId ? "" : settings.pdfDefaultWatermark,
          } satisfies MoonPdfData,
        };
      }

      setFiles((prev) => [newFile, ...prev]);
      navigateTo(kind, { fileId: newFile.id });
    },
    [settings, navigateTo]
  );

  const handleCreatePaperTemplateNote = useCallback(
    async (
      templateId: PdfPaperTemplateId,
      tone: PdfPaperTone,
      subjectId?: string | null
    ) => {
      const now = Date.now();
      const meta = getPaperTemplateMeta(templateId);
      const bytes = await generatePaperTemplatePdf(templateId, tone, 1);
      const dateStamp = new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      });
      const name =
        templateId === "blank" && tone === "white"
          ? `Note ${dateStamp}.pdf`
          : `${meta.name} (${dateStamp}).pdf`;
      const fileId = uid("file");
      await savePdfBinary(fileId, bytes);
      const newFile: WorkspaceFile = {
        id: fileId,
        name,
        kind: "pdf",
        createdAt: now,
        updatedAt: now,
        subjectId: subjectId ?? null,
        summary: `1 page · ${meta.shortName}`,
        data: {
          pdfBase64: bytes.byteLength < 400_000 ? uint8ToBase64(bytes) : "",
          blobKey: fileId,
          byteLength: bytes.byteLength,
          annotations: [],
          watermark: settings.pdfDefaultWatermark,
          paperTemplate: templateId,
          paperTone: tone,
        } satisfies MoonPdfData,
      };
      setFiles((prev) => [newFile, ...prev]);
      navigateTo("pdf", { fileId: newFile.id });
      void ensurePdfCoverThumb({ blobKey: fileId, knownBytes: bytes }).catch(() => {});
    },
    [settings.pdfDefaultWatermark, navigateTo]
  );

  const handleImportDocFile = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await importDocumentFileToMoonDoc(file);
        const now = Date.now();
        const newDoc: WorkspaceFile = {
          id: uid("file"),
          name: res.title,
          kind: "doc",
          createdAt: now,
          updatedAt: now,
          summary: `${res.wordCount} words · ${res.formatLabel}`,
          data: {
            ...createBlankDocData(),
            html: res.html,
            pageSize: settings.docPageSize,
            fontFamily: settings.docFontFamily,
            fontSize: settings.docFontSize,
            margins: settings.docMargins,
            showPageNumbers: settings.docShowPageNumbers,
          } satisfies MoonDocData,
        };
        setFiles((prev) => [newDoc, ...prev]);
        navigateTo("doc", { fileId: newDoc.id });
        return {
          ok: true,
          message: `Imported ${res.title} (${res.formatLabel} · ${res.wordCount} words)`,
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : "Could not import this document file.",
        };
      }
    },
    [settings, navigateTo]
  );

  const handleImportSlideFile = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await importPresentationFileToMoonSlide(file);
        const now = Date.now();
        const newDeck: WorkspaceFile = {
          id: uid("file"),
          name: res.title,
          kind: "slide",
          createdAt: now,
          updatedAt: now,
          summary: `${res.slideCount} slide${res.slideCount === 1 ? "" : "s"} · ${res.formatLabel}`,
          data: res.data,
        };
        setFiles((prev) => [newDeck, ...prev]);
        navigateTo("slide", { fileId: newDeck.id });
        return {
          ok: true,
          message: `Imported ${res.title} (${res.formatLabel} · ${res.slideCount} slide${
            res.slideCount === 1 ? "" : "s"
          })`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error ? err.message : "Could not import this presentation file.",
        };
      }
    },
    [navigateTo]
  );

  const handleImportSheetFile = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await importSpreadsheetFileToMoonSheet(file);
        const now = Date.now();
        const newSheet: WorkspaceFile = {
          id: uid("file"),
          name: res.title,
          kind: "sheet",
          createdAt: now,
          updatedAt: now,
          summary: `${res.tabCount} sheet${res.tabCount === 1 ? "" : "s"} · ${res.cellCount} cells · ${res.formatLabel}`,
          data: res.data,
        };
        setFiles((prev) => [newSheet, ...prev]);
        navigateTo("sheet", { fileId: newSheet.id });
        return {
          ok: true,
          message: `Imported ${res.title} (${res.formatLabel} · ${res.tabCount} sheet${
            res.tabCount === 1 ? "" : "s"
          })`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error ? err.message : "Could not import this spreadsheet file.",
        };
      }
    },
    [navigateTo]
  );

  const handleImportLatexFile = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        const now = Date.now();
        if (file.name.toLowerCase().endsWith(".zip")) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const imported = await importLatexZipArchive(bytes, file.name);
          const words = imported.mainSource
            .replace(/\\[a-zA-Z]+\*?/g, " ")
            .trim()
            .split(/\s+/)
            .filter(Boolean).length;
          const filesPart =
            imported.files.length > 0
              ? ` · ${imported.files.length} ${imported.files.length === 1 ? "file" : "files"}`
              : "";
          const newLatex: WorkspaceFile = {
            id: uid("file"),
            name: imported.mainName,
            kind: "latex",
            createdAt: now,
            updatedAt: now,
            summary: `${words} words${filesPart} · LaTeX`,
            data: {
              ...createBlankLatexData(),
              source: imported.mainSource,
              files: imported.files,
            } satisfies MoonLatexData,
          };
          setFiles((prev) => [newLatex, ...prev]);
          navigateTo("latex", { fileId: newLatex.id });
          return {
            ok: true,
            message: `Imported ${imported.mainName} (${imported.files.length} attached file${
              imported.files.length === 1 ? "" : "s"
            })`,
          };
        }

        const text = (await file.text()).replace(/\r\n?/g, "\n");
        const cleanName = file.name.toLowerCase().endsWith(".tex")
          ? file.name
          : `${file.name.replace(/\.[^.]+$/, "")}.tex`;
        const words = text.replace(/\\[a-zA-Z]+\*?/g, " ").trim().split(/\s+/).filter(Boolean).length;
        const newLatex: WorkspaceFile = {
          id: uid("file"),
          name: cleanName,
          kind: "latex",
          createdAt: now,
          updatedAt: now,
          summary: `${words} words · LaTeX`,
          data: {
            ...createBlankLatexData(),
            source: text,
          } satisfies MoonLatexData,
        };
        setFiles((prev) => [newLatex, ...prev]);
        navigateTo("latex", { fileId: newLatex.id });
        return { ok: true, message: `Imported ${cleanName}` };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : "Could not import this LaTeX file.",
        };
      }
    },
    [navigateTo]
  );

  const handleImportPdfFile = useCallback(
    async (file: File, subjectId?: string | null): Promise<{ ok: boolean; message?: string }> => {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.byteLength === 0) {
          return { ok: false, message: "Selected PDF file is empty." };
        }
        if (!hasValidPdfHeader(bytes)) {
          return { ok: false, message: "Selected file is not a valid PDF document." };
        }
        const now = Date.now();
        const fileId = uid("file");
        await savePdfBinary(fileId, bytes);
        const newPdf: WorkspaceFile = {
          id: fileId,
          name: file.name,
          kind: "pdf",
          createdAt: now,
          updatedAt: now,
          subjectId: subjectId ?? null,
          summary: "Imported PDF",
          data: {
            pdfBase64: bytes.byteLength < 400_000 ? uint8ToBase64(bytes) : "",
            blobKey: fileId,
            byteLength: bytes.byteLength,
            annotations: [],
            watermark: "",
          } satisfies MoonPdfData,
        };
        setFiles((prev) => [newPdf, ...prev]);
        navigateTo("pdf", { fileId: newPdf.id });

        // Pre-render Page 1 dashboard thumbnail & true page count in background
        void ensurePdfCoverThumb({ blobKey: fileId, knownBytes: bytes })
          .then((thumb) => {
            if (thumb?.numPages) {
              const pagesLabel = `${thumb.numPages} page${thumb.numPages === 1 ? "" : "s"}`;
              setFiles((prev) =>
                prev.map((f) =>
                  f.id === fileId && f.summary === "Imported PDF" ? { ...f, summary: pagesLabel } : f
                )
              );
            }
          })
          .catch(() => {});
        return { ok: true };
      } catch (err) {
        console.error("Failed to import local PDF:", err);
        return { ok: false, message: "Could not read this PDF file." };
      }
    },
    [navigateTo]
  );

  const handleOpenFile = useCallback(
    (file: WorkspaceFile) => {
      navigateTo(file.kind, { fileId: file.id });
    },
    [navigateTo]
  );

  const handleOpenInMoonPdf = useCallback(
    async (pdfBytes: Uint8Array, suggestedName: string) => {
      const now = Date.now();
      const fileId = uid("file");
      await savePdfBinary(fileId, pdfBytes);
      const newPdf: WorkspaceFile = {
        id: fileId,
        name: suggestedName,
        kind: "pdf",
        createdAt: now,
        updatedAt: now,
        subjectId: null,
        summary: "Exported from Docs · Slides · Sheets",
        data: {
          pdfBase64: pdfBytes.byteLength < 400_000 ? uint8ToBase64(pdfBytes) : "",
          blobKey: fileId,
          byteLength: pdfBytes.byteLength,
          annotations: [],
          watermark: "",
        } satisfies MoonPdfData,
      };
      setFiles((prev) => [newPdf, ...prev]);
      navigateTo("pdf", { fileId: newPdf.id });
      void ensurePdfCoverThumb({ blobKey: fileId, knownBytes: pdfBytes }).catch(() => {});
    },
    [navigateTo]
  );

  const handleDeleteFile = useCallback((id: string) => {
    const target = latestFilesRef.current.find((f) => f.id === id);
    if (target?.kind === "pdf") {
      const blobKey =
        target.data && typeof target.data === "object"
          ? (target.data as MoonPdfData).blobKey
          : undefined;
      const isKeyShared = (key: string) =>
        latestFilesRef.current.some(
          (f) =>
            f.id !== id &&
            f.kind === "pdf" &&
            (((f.data as MoonPdfData | null)?.blobKey || f.id) === key || f.id === key)
        );
      if (!isKeyShared(id)) {
        void deletePdfBinary(id);
      }
      if (blobKey && blobKey !== id && !isKeyShared(blobKey)) {
        void deletePdfBinary(blobKey);
      }
    }
    if (target?.kind === "latex" && target.data && typeof target.data === "object") {
      const latexData = target.data as MoonLatexData;
      const attached = latexData.files ?? [];
      if (attached.length > 0) {
        const otherKeys = new Set<string>();
        for (const f of latestFilesRef.current) {
          if (f.id === id || f.kind !== "latex" || !f.data || typeof f.data !== "object") continue;
          const otherFiles = (f.data as MoonLatexData).files ?? [];
          for (const af of otherFiles) {
            if (af.blobKey) otherKeys.add(af.blobKey);
          }
        }
        for (const af of attached) {
          if (af.blobKey && !otherKeys.has(af.blobKey)) {
            void deleteLatexAsset(af.blobKey);
          }
        }
      }
    }
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleDuplicateFile = useCallback(async (id: string) => {
    const target = latestFilesRef.current.find((f) => f.id === id);
    if (!target) return;
    try {
      const newId = uid("file");
      const clonedData = structuredClone(target.data);
      if (target.kind === "pdf" && clonedData && typeof clonedData === "object") {
        const srcPdf = target.data as MoonPdfData;
        const srcKey = srcPdf.blobKey || target.id;
        (clonedData as MoonPdfData).blobKey = newId;
        let bytes = await loadPdfBinary(srcKey);
        if ((!bytes || bytes.byteLength === 0) && srcPdf.pdfBase64) {
          try {
            bytes = base64ToUint8(srcPdf.pdfBase64);
          } catch {
            bytes = null;
          }
        }
        if (bytes && bytes.byteLength > 0) {
          await savePdfBinary(newId, bytes);
        }
      }
      if (target.kind === "latex" && clonedData && typeof clonedData === "object") {
        const lx = clonedData as MoonLatexData;
        if (Array.isArray(lx.files) && lx.files.length > 0) {
          lx.files = await Promise.all(
            lx.files.map(async (af) => {
              const nextId = makeLatexAssetId("lxf");
              if (!af.blobKey) return { ...af, id: nextId };
              const nextBlobKey = makeLatexAssetId("lxblob");
              const clonedOk = await cloneLatexAsset(af.blobKey, nextBlobKey);
              if (clonedOk) {
                return { ...af, id: nextId, blobKey: nextBlobKey };
              }
              if (af.dataUrl && af.kind !== "pdf") {
                const decoded = dataUrlToBytes(af.dataUrl);
                if (decoded && decoded.bytes.byteLength > 0) {
                  const safePreview =
                    af.kind === "image"
                      ? sanitizeDisplayImageDataUrl(af.dataUrl) ?? undefined
                      : undefined;
                  const savedFallback = await saveLatexAsset(
                    nextBlobKey,
                    decoded.bytes,
                    af.mimeType || decoded.mimeType,
                    {
                      previewDataUrl: safePreview,
                      width: af.width,
                      height: af.height,
                      pageCount: af.pageCount,
                    }
                  );
                  if (savedFallback) {
                    return { ...af, id: nextId, blobKey: nextBlobKey };
                  }
                }
              }
              return { ...af, id: nextId, blobKey: undefined };
            })
          );
        }
      }
      const now = Date.now();
      const copy: WorkspaceFile = {
        ...target,
        tags: target.tags ? [...target.tags] : undefined,
        id: newId,
        data: clonedData,
        name: `${target.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
        pinned: false,
      };
      setFiles((prev) => [copy, ...prev]);
    } catch (err) {
      console.error("Failed to duplicate file:", err);
    }
  }, []);

  const handleTogglePin = useCallback((id: string) => {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, pinned: !f.pinned } : f)));
  }, []);

  const handleImportBackup = useCallback(
    async (payload: {
      files?: WorkspaceFile[];
      notes?: ScratchpadNote[];
      settings?: Partial<WorkspaceSettings>;
    }) => {
      if (payload.settings) {
        const sanitized = { ...payload.settings };
        if (sanitized.language !== undefined && !isSupportedLanguage(sanitized.language)) {
          delete sanitized.language;
        }
        setSettings((prev) => ({ ...prev, ...sanitized }));
      }
      if (payload.files) {
        const allowedKinds = new Set<WorkspaceFileKind>(["pdf", "doc", "slide", "sheet", "latex"]);
        const existingIds = new Set(latestFilesRef.current.map((f) => f.id));
        const seenIncomingIds = new Set<string>();
        const candidates = payload.files.filter((f) => {
          if (
            !f ||
            typeof f !== "object" ||
            typeof f.id !== "string" ||
            typeof f.name !== "string" ||
            !allowedKinds.has(f.kind) ||
            existingIds.has(f.id) ||
            seenIncomingIds.has(f.id)
          ) {
            return false;
          }
          seenIncomingIds.add(f.id);
          return true;
        });

        const usedPdfKeys = new Set<string>();
        const usedLatexKeys = new Set<string>();
        for (const existing of latestFilesRef.current) {
          if (existing.kind === "pdf" && existing.data && typeof existing.data === "object") {
            const pd = existing.data as MoonPdfData;
            usedPdfKeys.add(pd.blobKey || existing.id);
            usedPdfKeys.add(existing.id);
          } else if (existing.kind === "latex" && existing.data && typeof existing.data === "object") {
            const ld = existing.data as MoonLatexData;
            for (const af of ld.files ?? []) {
              if (af.blobKey) usedLatexKeys.add(af.blobKey);
            }
          }
        }

        const allocatePdfKey = (preferred?: string): string => {
          let key = preferred && !usedPdfKeys.has(preferred) ? preferred : uid("pdfblob");
          while (usedPdfKeys.has(key)) {
            key = uid("pdfblob");
          }
          usedPdfKeys.add(key);
          return key;
        };

        const allocateLatexKey = (preferred?: string): string => {
          let key =
            preferred && !usedLatexKeys.has(preferred) ? preferred : makeLatexAssetId("lxblob");
          while (usedLatexKeys.has(key)) {
            key = makeLatexAssetId("lxblob");
          }
          usedLatexKeys.add(key);
          return key;
        };

        const prepared = await Promise.all(
          candidates.map(async (f) => {
            if (f.kind === "pdf" && f.data && typeof f.data === "object") {
              const pdfData = f.data as MoonPdfData;
              if (pdfData.pdfBase64) {
                try {
                  const bytes = base64ToUint8(pdfData.pdfBase64);
                  if (bytes.byteLength > 0) {
                    const key = allocatePdfKey(pdfData.blobKey || f.id);
                    const saved = await savePdfBinary(key, bytes);
                    return {
                      ...f,
                      data: {
                        ...pdfData,
                        blobKey: key,
                        byteLength: bytes.byteLength,
                        ...(saved && bytes.byteLength >= 400_000 ? { pdfBase64: "" } : {}),
                      },
                    };
                  }
                } catch {
                  // ignore invalid base64
                }
              } else if (pdfData.blobKey && usedPdfKeys.has(pdfData.blobKey)) {
                return {
                  ...f,
                  data: { ...pdfData, blobKey: allocatePdfKey() },
                };
              }
            }
            if (f.kind === "latex" && f.data && typeof f.data === "object") {
              const latexData = f.data as MoonLatexData;
              if (Array.isArray(latexData.files) && latexData.files.length > 0) {
                const nextAttached = await Promise.all(
                  latexData.files.map(async (af) => {
                    // Text-editable subfiles (.tex, .bib, .sty, .csv, .svg, etc.)
                    if (typeof af.textContent === "string") {
                      const cleanText = af.textContent.replace(/\r\n?/g, "\n");
                      const isSvg = getFileExtension(af.path) === "svg";
                      const safeSvgUrl = isSvg ? svgTextToSafeDataUrl(cleanText) : undefined;
                      return {
                        ...af,
                        textContent: cleanText,
                        blobKey: undefined,
                        dataUrl:
                          safeSvgUrl && safeSvgUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS
                            ? safeSvgUrl
                            : undefined,
                      };
                    }

                    // Binary attached files
                    if (af.dataUrl) {
                      const decoded = dataUrlToBytes(af.dataUrl);
                      if (!decoded || decoded.bytes.byteLength === 0) {
                        return {
                          ...af,
                          blobKey: af.blobKey && usedLatexKeys.has(af.blobKey) ? undefined : af.blobKey,
                          dataUrl: "",
                        };
                      }

                      const key = allocateLatexKey(af.blobKey);

                      if (af.kind === "pdf") {
                        const preview = await renderPdfFirstPagePreview(decoded.bytes);
                        await saveLatexAsset(key, decoded.bytes, "application/pdf", {
                          previewDataUrl: preview?.dataUrl,
                          width: preview?.width ?? af.width,
                          height: preview?.height ?? af.height,
                          pageCount: preview?.pageCount ?? af.pageCount,
                        });
                        return {
                          ...af,
                          mimeType: "application/pdf",
                          blobKey: key,
                          width: preview?.width ?? af.width,
                          height: preview?.height ?? af.height,
                          pageCount: preview?.pageCount ?? af.pageCount,
                          dataUrl:
                            preview && preview.dataUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS
                              ? preview.dataUrl
                              : "",
                        };
                      }

                      if (af.kind === "image") {
                        const safeImgUrl = sanitizeDisplayImageDataUrl(af.dataUrl);
                        let bytesToStore = decoded.bytes;
                        let mimeToStore = af.mimeType || decoded.mimeType;
                        if (safeImgUrl && /^data:image\/svg\+xml;/i.test(safeImgUrl)) {
                          const safeDecoded = dataUrlToBytes(safeImgUrl);
                          if (safeDecoded) {
                            bytesToStore = safeDecoded.bytes;
                            mimeToStore = "image/svg+xml";
                          }
                        }
                        const saved = await saveLatexAsset(key, bytesToStore, mimeToStore, {
                          previewDataUrl: safeImgUrl ?? undefined,
                          width: af.width,
                          height: af.height,
                        });
                        return {
                          ...af,
                          blobKey: key,
                          dataUrl:
                            safeImgUrl &&
                            (!saved || safeImgUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS)
                              ? safeImgUrl
                              : "",
                        };
                      }

                      // Other non-image binary files: persist in IDB and never leave raw data URLs inline
                      await saveLatexAsset(key, decoded.bytes, af.mimeType || decoded.mimeType);
                      return { ...af, blobKey: key, dataUrl: "" };
                    }

                    // Binary metadata entry with no inline dataUrl
                    if (af.blobKey && usedLatexKeys.has(af.blobKey)) {
                      return { ...af, blobKey: undefined };
                    }
                    return af;
                  })
                );
                return { ...f, data: { ...latexData, files: nextAttached } };
              }
            }
            return f;
          })
        );

        if (prepared.length > 0) {
          setFiles((prev) => {
            const currentIds = new Set(prev.map((f) => f.id));
            const uniqueIncoming = prepared.filter((f) => !currentIds.has(f.id));
            return uniqueIncoming.length > 0 ? [...uniqueIncoming, ...prev] : prev;
          });
        }
      }
      if (payload.notes) {
        setNotes((prev) => {
          const existingIds = new Set(prev.map((n) => n.id));
          const seenNoteIds = new Set<string>();
          const incoming = payload.notes!.filter((n) => {
            if (
              !n ||
              typeof n !== "object" ||
              typeof n.id !== "string" ||
              typeof n.text !== "string" ||
              existingIds.has(n.id) ||
              seenNoteIds.has(n.id)
            ) {
              return false;
            }
            seenNoteIds.add(n.id);
            return true;
          });
          return incoming.length > 0 ? [...incoming, ...prev] : prev;
        });
      }
    },
    []
  );

  const activePdfFile = useMemo(() => getActiveFile("pdf"), [getActiveFile]);
  const activeDocFile = useMemo(() => getActiveFile("doc"), [getActiveFile]);
  const activeSlideFile = useMemo(() => getActiveFile("slide"), [getActiveFile]);
  const activeSheetFile = useMemo(() => getActiveFile("sheet"), [getActiveFile]);
  const activeLatexFile = useMemo(() => getActiveFile("latex"), [getActiveFile]);

  const ensureAndNavigate = useCallback(
    (app: MoonAppId) => {
      if (app === "doc" && !activeDocFile) {
        void handleCreateFromTemplate("doc");
        return;
      }
      if (app === "slide" && !activeSlideFile) {
        void handleCreateFromTemplate("slide");
        return;
      }
      if (app === "sheet" && !activeSheetFile) {
        void handleCreateFromTemplate("sheet");
        return;
      }
      if (app === "latex" && !activeLatexFile) {
        void handleCreateFromTemplate("latex");
        return;
      }
      if (app === "pdf" && !activePdfFile) {
        void handleCreateFromTemplate("pdf");
        return;
      }
      const fileId =
        app === "doc"
          ? activeDocFile?.id
          : app === "slide"
          ? activeSlideFile?.id
          : app === "sheet"
          ? activeSheetFile?.id
          : app === "latex"
          ? activeLatexFile?.id
          : app === "pdf"
          ? activePdfFile?.id
          : undefined;
      navigateTo(app, { fileId });
    },
    [
      activeDocFile,
      activeSlideFile,
      activeSheetFile,
      activeLatexFile,
      activePdfFile,
      handleCreateFromTemplate,
      navigateTo,
    ]
  );

  const isInSuiteApp =
    activeApp === "suite" ||
    activeApp === "doc" ||
    activeApp === "slide" ||
    activeApp === "sheet" ||
    activeApp === "latex";

  const isEditorView =
    activeApp === "pdf" ||
    activeApp === "doc" ||
    activeApp === "slide" ||
    activeApp === "sheet" ||
    activeApp === "latex";

  const showMobileBottomNav =
    isMobile && (activeApp === "home" || activeApp === "suite" || activeApp === "settings");

  const timerLabel = `${String(Math.floor(timerSeconds / 60)).padStart(2, "0")}:${String(
    timerSeconds % 60
  ).padStart(2, "0")}`;

  const t = useCallback(
    (key: Parameters<typeof translateMessage>[1], vars?: Record<string, string | number>) =>
      translateMessage(settings.language, key, vars),
    [settings.language]
  );

  const mobileHeaderTitle =
    activeApp === "home"
      ? "Moon"
      : activeApp === "suite"
      ? t("nav.suiteShort")
      : activeApp === "pdf"
      ? t("nav.moonpdf")
      : activeApp === "doc"
      ? "MoonDoc"
      : activeApp === "slide"
      ? "MoonSlide"
      : activeApp === "sheet"
      ? "MoonSheet"
      : activeApp === "latex"
      ? "MoonLaTeX"
      : activeApp === "settings"
      ? t("nav.settings")
      : t("legal.legal");

  return (
    <I18nProvider
      lang={settings.language}
      onChangeLang={(language) => setSettings((prev) => ({ ...prev, language }))}
    >
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F4F6FA] text-[#0F172A]">
      {/* Unified Moon Studio Top Navigation Bar */}
      {isMobile ? (
        <header className="no-print z-40 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#E6DEDE] bg-white px-3">
          <div className="flex min-w-0 items-center gap-2">
            {isEditorView || activeApp === "legal" ? (
              <button
                type="button"
                onClick={() =>
                  goBackOr(activeApp === "pdf" || activeApp === "legal" ? "home" : "suite")
                }
                aria-label={t("common.back")}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E6DEDE] bg-[#FAF8F8] text-[#1C1917] active:bg-[#F2ECEC]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo("home", { libraryFilter: { type: "all" } })}
                className="flex shrink-0 items-center"
              >
                <MoonLogo size={26} />
              </button>
            )}
            <span className="truncate font-display text-sm font-extrabold tracking-tight text-[#1C1917]">
              {mobileHeaderTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label={t("nav.search")}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E6EE] bg-[#F8FAFC] text-[#475569] active:bg-[#EEF2F7]"
            >
              <Search className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setScratchpadOpen(true)}
              aria-label={t("nav.scratchpad")}
              className={`flex h-8 items-center justify-center gap-1 rounded-full border px-2 text-[11px] font-semibold ${
                timerRunning
                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border-[#E2E6EE] bg-white text-[#475569]"
              }`}
            >
              {timerRunning ? (
                <>
                  <Timer className="h-3.5 w-3.5" />
                  <span className="font-mono-code">{timerLabel}</span>
                </>
              ) : (
                <StickyNote className="h-3.5 w-3.5" />
              )}
            </button>

            <LanguageSwitcher />
          </div>
        </header>
      ) : (
      <header
        className={`no-print z-40 flex shrink-0 items-center justify-between gap-3 border-b border-[#E6DEDE] bg-white px-4 ${
          settings.compactHeader || activeApp === "pdf" ? "h-11" : "h-13"
        }`}
      >
        {/* Left: Brand & Clean 3-Space Navigation */}
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => navigateTo("home", { libraryFilter: { type: "all" } })}
            className="flex items-center gap-2 text-left transition hover:opacity-85"
          >
            <MoonLogo size={settings.compactHeader || activeApp === "pdf" ? 24 : 28} />
            <span className="font-display text-sm font-extrabold tracking-tight text-[#1C1917]">
              Moon
            </span>
          </button>

          {/* Primary Clean Segmented Switcher */}
          <nav className="flex items-center gap-0.5 rounded-full bg-[#F5F0F0] p-1">
            <button
              type="button"
              onClick={() => navigateTo("home")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                activeApp === "home"
                  ? "bg-white text-[#B81D24] shadow-2xs"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" />
              <span>{t("nav.library")}</span>
            </button>

            <button
              type="button"
              onClick={() => ensureAndNavigate("pdf")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                activeApp === "pdf"
                  ? "bg-white text-[#B81D24] shadow-2xs"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>{t("nav.moonpdf")}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo("suite")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                isInSuiteApp
                  ? "bg-white text-[#1C1917] shadow-2xs"
                  : "text-[#57534E] hover:text-[#1C1917]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("nav.suite")}</span>
              <span className="sm:hidden">{t("nav.suiteShort")}</span>
            </button>
          </nav>

          {/* Subtle Sub-Pills when inside the Digital Workspace editors */}
          {(activeApp === "doc" ||
            activeApp === "slide" ||
            activeApp === "sheet" ||
            activeApp === "latex") && (
            <div className="hidden items-center gap-1 border-l border-[#E2E6EE] pl-3 md:flex">
              {(
                [
                  { id: "doc" as const, label: t("nav.doc"), icon: FileText, activeCls: "bg-[#EFF6FF] text-[#1D4ED8]" },
                  { id: "slide" as const, label: t("nav.slide"), icon: Presentation, activeCls: "bg-[#FFFBEB] text-[#B45309]" },
                  { id: "sheet" as const, label: t("nav.sheet"), icon: FileSpreadsheet, activeCls: "bg-[#ECFDF5] text-[#047857]" },
                  { id: "latex" as const, label: t("nav.latex"), icon: Sigma, activeCls: "bg-[#F0FDFA] text-[#0F766E]" },
                ] as const
              ).map((sub) => {
                const Icon = sub.icon;
                const active = activeApp === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => ensureAndNavigate(sub.id)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active ? sub.activeCls : "text-[#64748B] hover:bg-[#F1F4F9] hover:text-[#0F172A]"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {sub.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Quick Search, Scratchpad/Timer, Language & Settings */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title={t("nav.searchTitle")}
            className="hidden items-center gap-1.5 rounded-full border border-[#E2E6EE] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-[#64748B] transition hover:border-[#2563EB] hover:text-[#0F172A] lg:inline-flex"
          >
            <Command className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>{t("nav.search")}</span>
            <kbd className="rounded bg-white px-1.5 py-0.2 font-mono-code text-[10px] text-[#94A3B8] ring-1 ring-[#E2E6EE]">
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setScratchpadOpen(true)}
            title={t("nav.scratchpadTitle")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
              timerRunning
                ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                : "border-[#E2E6EE] bg-white text-[#64748B] hover:border-[#2563EB] hover:text-[#0F172A]"
            }`}
          >
            {timerRunning ? <Timer className="h-3.5 w-3.5" /> : <StickyNote className="h-3.5 w-3.5" />}
            <span className="hidden font-mono-code sm:inline">
              {timerRunning ? timerLabel : t("nav.scratchpad")}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              openManualFor(
                activeApp === "slide"
                  ? "slide"
                  : activeApp === "sheet"
                  ? "sheet"
                  : activeApp === "latex"
                  ? "latex"
                  : "doc"
              )
            }
            title={t("nav.manualTitle")}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E6EE] bg-white px-2.5 py-1 text-xs font-semibold text-[#64748B] transition hover:border-[#2563EB] hover:text-[#0F172A]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#2563EB]" />
            <span className="hidden sm:inline">{t("nav.manual")}</span>
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            title={t("nav.shortcutsTitle")}
            className="hidden rounded-full border border-[#E2E6EE] bg-white p-1.5 text-[#64748B] hover:border-[#2563EB] hover:text-[#0F172A] sm:inline-flex"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>

          <a
            href={LEGAL_OPERATOR.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={`GitHub (${LEGAL_OPERATOR.githubRepo})`}
            aria-label="GitHub Repository"
            className="hidden rounded-full border border-[#E2E6EE] bg-white p-1.5 text-[#64748B] transition hover:border-[#2563EB] hover:text-[#0F172A] sm:inline-flex"
          >
            <GithubIcon className="h-3.5 w-3.5" />
          </a>

          <LanguageSwitcher />

          <button
            type="button"
            onClick={() =>
              activeApp === "settings" ? goBackOr("home") : navigateTo("settings")
            }
            title={t("nav.settingsTitle")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
              activeApp === "settings"
                ? "border-[#B81D24] bg-[#B81D24] text-white"
                : "border-[#E6DEDE] bg-white text-[#57534E] hover:border-[#B81D24] hover:text-[#1C1917]"
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("nav.settings")}</span>
          </button>
        </div>
      </header>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main className="min-w-0 flex-1 overflow-hidden">
          {activeApp === "home" && (
            <LibraryView
              files={files}
              dividers={folders.dividers}
              subjects={folders.subjects}
              filter={libraryFilter}
              onChangeFilter={handleChangeLibraryFilter}
              onOpenFile={handleOpenFile}
              onCreateNote={(subjectId, templateId) =>
                void handleCreateFromTemplate("pdf", templateId, subjectId)
              }
              onCreateFromPaperTemplate={(templateId, tone, subjectId) =>
                void handleCreatePaperTemplateNote(templateId, tone, subjectId)
              }
              onImportPdfFile={(file, subjectId) => void handleImportPdfFile(file, subjectId)}
              onOpenCombineModal={(subjectId) => {
                if (!activePdfFile) {
                  void handleCreateFromTemplate("pdf", undefined, subjectId)
                    .then(() => {
                      setPdfTriggerAction("merge");
                    })
                    .catch(() => {});
                } else {
                  navigateTo("pdf", { fileId: activePdfFile.id });
                  setPdfTriggerAction("merge");
                }
              }}
              onOpenSuiteHub={() => navigateTo("suite")}
              onOpenLegal={openLegalPage}
              onDeleteFile={handleDeleteFile}
              onDuplicateFile={handleDuplicateFile}
              onToggleFavorite={handleTogglePin}
              onMoveFileToSubject={handleMoveFileToSubject}
              onCreateDivider={handleCreateDivider}
              onRenameDivider={handleRenameDivider}
              onDeleteDivider={handleDeleteDivider}
              onToggleDividerCollapsed={handleToggleDividerCollapsed}
              onCreateSubject={handleCreateSubject}
              onUpdateSubject={handleUpdateSubject}
              onDeleteSubject={handleDeleteSubject}
            />
          )}

          {activeApp === "suite" && (
            <SuiteHubView
              files={files}
              onBackToLibrary={() => navigateTo("home")}
              onOpenFile={handleOpenFile}
              onCreateFromTemplate={(kind, templateId) =>
                void handleCreateFromTemplate(kind, templateId)
              }
              onImportDocFile={handleImportDocFile}
              onImportSlideFile={handleImportSlideFile}
              onImportSheetFile={handleImportSheetFile}
              onImportLatexFile={handleImportLatexFile}
              onOpenManual={(tool) => openManualFor(tool)}
              onDeleteFile={handleDeleteFile}
              onDuplicateFile={handleDuplicateFile}
              onTogglePin={handleTogglePin}
            />
          )}

          {activeApp === "pdf" && (
            <WorkspaceErrorBoundary
              key={activePdfFile?.id || "default-pdf"}
              label="MoonPDF"
              onReset={() => navigateTo("home")}
            >
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center bg-[#EEF1F6] text-xs font-semibold text-[#64748B]">
                    {t("nav.loadingStudio")}
                  </div>
                }
              >
                <MoonPdfEditor
                  key={activePdfFile?.id || "default-pdf"}
                  fileId={activePdfFile?.id || "default-pdf"}
                  fileName={activePdfFile?.name ?? "Untitled.pdf"}
                  initialData={(activePdfFile?.data as MoonPdfData) || null}
                  workspaceFiles={files}
                  subjects={folders.subjects}
                  subjectId={activePdfFile?.subjectId ?? null}
                  onChangeSubject={(nextSubId) => {
                    if (activePdfFile) handleMoveFileToSubject(activePdfFile.id, nextSubId);
                  }}
                  onBackToLibrary={() => navigateTo("home")}
                  onOpenLocalPdfAsNew={(file) =>
                    handleImportPdfFile(file, activePdfFile?.subjectId ?? null)
                  }
                  defaultInkColor={settings.pdfInkColor}
                  defaultZoom={settings.pdfDefaultZoom}
                  gestureConfig={{
                    palmRejection: settings.pdfPalmRejection,
                    holdShape: settings.pdfGestureHoldShape,
                    touchUndoRedo: settings.pdfGestureTouchUndoRedo,
                    quickRadial: settings.pdfGestureQuickRadial,
                    barrelToggle: settings.pdfGestureBarrelToggle,
                  }}
                  customColors={settings.pdfCustomColors}
                  onUpdatePdfSettings={(patch) =>
                    setSettings((prev) => ({ ...prev, ...patch }))
                  }
                  triggerAction={pdfTriggerAction}
                  onClearTriggerAction={() => setPdfTriggerAction(null)}
                  onRename={(name) => {
                    if (activePdfFile) updateFileById(activePdfFile.id, { name });
                  }}
                  onSaveData={(pdfData, summary) => {
                    if (activePdfFile) {
                      updateFileById(activePdfFile.id, { data: pdfData, summary });
                    }
                  }}
                />
              </Suspense>
            </WorkspaceErrorBoundary>
          )}

          {activeApp === "doc" && activeDocFile && (
            <WorkspaceErrorBoundary
              key={activeDocFile.id}
              label="MoonDoc"
              onReset={() => navigateTo("suite")}
            >
              <MoonDocEditor
                key={activeDocFile.id}
                fileName={activeDocFile.name}
                data={activeDocFile.data as MoonDocData}
                authorName={settings.displayName}
                onRename={(name) => updateFileById(activeDocFile.id, { name })}
                onChange={(docData, summary) =>
                  updateFileById(activeDocFile.id, { data: docData, summary })
                }
                onOpenInMoonPdf={handleOpenInMoonPdf}
                onOpenManual={() => openManualFor("doc")}
              />
            </WorkspaceErrorBoundary>
          )}

          {activeApp === "slide" && activeSlideFile && (
            <WorkspaceErrorBoundary
              key={activeSlideFile.id}
              label="MoonSlide"
              onReset={() => navigateTo("suite")}
            >
              <MoonSlideEditor
                key={activeSlideFile.id}
                fileName={activeSlideFile.name}
                data={activeSlideFile.data as MoonSlideDeckData}
                onRename={(name) => updateFileById(activeSlideFile.id, { name })}
                onChange={(deckData, summary) =>
                  updateFileById(activeSlideFile.id, { data: deckData, summary })
                }
                onOpenInMoonPdf={handleOpenInMoonPdf}
                onOpenManual={() => openManualFor("slide")}
              />
            </WorkspaceErrorBoundary>
          )}

          {activeApp === "sheet" && activeSheetFile && (
            <WorkspaceErrorBoundary
              key={activeSheetFile.id}
              label="MoonSheet"
              onReset={() => navigateTo("suite")}
            >
              <MoonSheetEditor
                key={activeSheetFile.id}
                fileName={activeSheetFile.name}
                data={activeSheetFile.data as MoonSheetWorkbookData}
                currency={settings.sheetCurrency}
                onRename={(name) => updateFileById(activeSheetFile.id, { name })}
                onChange={(sheetData, summary) =>
                  updateFileById(activeSheetFile.id, { data: sheetData, summary })
                }
                onOpenManual={() => openManualFor("sheet")}
              />
            </WorkspaceErrorBoundary>
          )}

          {activeApp === "latex" && activeLatexFile && (
            <WorkspaceErrorBoundary
              key={activeLatexFile.id}
              label="MoonLaTeX"
              onReset={() => navigateTo("suite")}
            >
              <MoonLatexEditor
                key={activeLatexFile.id}
                fileName={activeLatexFile.name}
                data={activeLatexFile.data as MoonLatexData}
                onRename={(name) => updateFileById(activeLatexFile.id, { name })}
                onChange={(latexData, summary) =>
                  updateFileById(activeLatexFile.id, { data: latexData, summary })
                }
                onSaveNow={flushWorkspaceNow}
                onOpenInMoonPdf={handleOpenInMoonPdf}
                onOpenManual={() => openManualFor("latex")}
              />
            </WorkspaceErrorBoundary>
          )}

          {activeApp === "settings" && (
            <SettingsView
              settings={settings}
              files={files}
              notes={notes}
              onChangeSettings={setSettings}
              onResetSettings={() => setSettings({ ...DEFAULT_WORKSPACE_SETTINGS })}
              onImportBackup={handleImportBackup}
              onClearAllFiles={() => {
                void clearAllPdfBinaries();
                void clearAllLatexAssets();
                setFiles([]);
                setActiveFileIdByKind({
                  pdf: null,
                  doc: null,
                  slide: null,
                  sheet: null,
                  latex: null,
                });
              }}
              onClearAllNotes={() => setNotes([])}
              onOpenLegal={openLegalPage}
            />
          )}

          {activeApp === "legal" && (
            <LegalPagesView
              page={legalPage}
              onSelectPage={openLegalPage}
              onBack={closeLegalPage}
            />
          )}
        </main>
      </div>

      {/* Bottom Tab Bar on compact viewports */}
      {showMobileBottomNav && (
        <nav
          aria-label="Primary navigation"
          className="no-print safe-bottom z-40 grid shrink-0 grid-cols-4 border-t border-[#E2E6EE] bg-white/95 backdrop-blur-md"
        >
          {(
            [
              {
                id: "home" as const,
                label: t("nav.library"),
                icon: FolderKanban,
                active: activeApp === "home",
                onClick: () => navigateTo("home"),
              },
              {
                id: "pdf" as const,
                label: t("nav.moonpdf"),
                icon: FileCheck2,
                active: (activeApp as MoonAppId) === "pdf",
                onClick: () => ensureAndNavigate("pdf"),
              },
              {
                id: "suite" as const,
                label: t("nav.suiteShort"),
                icon: LayoutGrid,
                active: isInSuiteApp,
                onClick: () => navigateTo("suite"),
              },
              {
                id: "settings" as const,
                label: t("nav.settings"),
                icon: Settings,
                active: activeApp === "settings",
                onClick: () => navigateTo("settings"),
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10.5px] font-semibold transition ${
                  item.active ? "text-[#B81D24]" : "text-[#64748B]"
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                    item.active ? "bg-[#FDF2F2]" : ""
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals & Drawers */}
      <CommandPalette
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        files={files}
        onNavigate={ensureAndNavigate}
        onOpenFile={handleOpenFile}
        onCreateNew={(k) => void handleCreateFromTemplate(k)}
        onOpenScratchpad={() => setScratchpadOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenManual={() =>
          openManualFor(
            activeApp === "slide"
              ? "slide"
              : activeApp === "sheet"
              ? "sheet"
              : activeApp === "latex"
              ? "latex"
              : "doc"
          )
        }
      />

      <ScratchpadDrawer
        isOpen={scratchpadOpen}
        onClose={() => setScratchpadOpen(false)}
        notes={notes}
        onChangeNotes={setNotes}
        timerSeconds={timerSeconds}
        timerRunning={timerRunning}
        timerMode={timerMode}
        timerDurationsMinutes={{
          focus: settings.focusMinutes,
          short: settings.shortBreakMinutes,
          long: settings.longBreakMinutes,
        }}
        onToggleTimer={() => {
          if (!timerRunning && timerSeconds <= 0) {
            setTimerSeconds(timerDurationsSeconds[timerMode]);
          }
          setTimerRunning((r) => !r);
        }}
        onResetTimer={() => {
          setTimerRunning(false);
          setTimerSeconds(timerDurationsSeconds[timerMode]);
        }}
        onSetTimerMode={(mode) => {
          setTimerMode(mode);
          setTimerRunning(false);
          setTimerSeconds(timerDurationsSeconds[mode]);
        }}
      />

      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <WorkspaceManualModal
        open={manualOpen}
        initialTool={manualTool}
        onClose={() => setManualOpen(false)}
        onOpenTool={(tool) => ensureAndNavigate(tool)}
      />
    </div>
    </I18nProvider>
  );
}

export default App;
