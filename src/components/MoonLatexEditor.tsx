import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileCode2,
  FileImage,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  ImagePlus,
  ListTree,
  Loader2,
  Package,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Replace,
  Save,
  Search,
  Sigma,
  Sparkles,
  Trash2,
  Upload,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  LatexProjectFileKind,
  MoonLatexData,
  MoonLatexProjectFile,
} from "../types/workspace";
import {
  compileLatexDocument,
  createBlankLatexData,
  LATEX_TEMPLATES,
} from "../utils/latexEngine";
import { BEAMER_EXPORT_CSS, buildBeamerCssVars } from "../utils/latexBeamer";
import {
  buildLatexDocumentIndex,
  getLatexPredictions,
  type LatexCompletionKind,
  type LatexPrediction,
} from "../utils/latexAutocomplete";
import {
  clearAllCachedLatexPackages,
  downloadLatexPackage,
  extractRequestedPackages,
  getAllCachedLatexPackages,
  getCachedLatexPackage,
  hydratePackageCache,
  searchCtanCatalog,
  searchLocalPackageCatalog,
  syncRequestedLatexPackages,
  type CtanSearchHit,
  type LoadedLatexPackageMap,
} from "../services/latexPackageManager";
import {
  dataUrlToBytes,
  deleteLatexAsset,
  hydrateLatexProjectAssets,
  LATEX_INLINE_DATAURL_MAX_CHARS,
  loadLatexAssetBytes,
  sanitizeDisplayImageDataUrl,
  svgTextToSafeDataUrl,
} from "../services/latexAssetStore";
import {
  buildInsertSnippetForProjectFile,
  createProjectFileFromBrowserFile,
  ensureUsePackageInSource,
  exportLatexProjectToZip,
  formatBytesShort,
  getFileExtension,
  importLatexZipArchive,
  inferMimeTypeFromPath,
  inferProjectFileKind,
  isTextEditableProjectFile,
  makeLatexAssetId,
  makeUniqueProjectPath,
  normalizeProjectPath,
} from "../utils/latexProjectFiles";
import { exportMoonLatexToPdf, triggerFileDownload } from "../utils/pdfExport";
import { useI18n } from "../i18n";
import { useIsMobile, useViewportWidth } from "../hooks/useMobileLayout";

export const MOON_LATEX_IMPORT_ACCEPT =
  ".tex,.latex,.bib,.txt,.zip,text/x-tex,text/plain,application/zip";

type LatexRibbonTab = "file" | "insert" | "math" | "page";
type LatexViewMode = "split" | "code" | "preview";
type LatexSidebarTab = "files" | "outline";

const NEW_PROJECT_FILE_TEMPLATES: Array<{
  label: string;
  ext: string;
  defaultPath: string;
  starter: string;
}> = [
  {
    label: ".tex",
    ext: "tex",
    defaultPath: "sections/section1.tex",
    starter: "\\section{New Section}\n\nWrite section content here.\n",
  },
  {
    label: ".bib",
    ext: "bib",
    defaultPath: "references.bib",
    starter:
      "@article{example2026,\n  author  = {Author Name},\n  title   = {Sample Reference Title},\n  journal = {Journal of Examples},\n  year    = {2026},\n  volume  = {12},\n  pages   = {1--10}\n}\n",
  },
  {
    label: ".sty",
    ext: "sty",
    defaultPath: "custom.sty",
    starter:
      "% Custom project style macros\n\\ProvidesPackage{custom}\n\\newcommand{\\R}{\\mathbb{R}}\n",
  },
  {
    label: ".csv",
    ext: "csv",
    defaultPath: "data/results.csv",
    starter: "Method,Accuracy,Latency\nBaseline,94.2%,42 ms\nProposed,98.6%,14 ms\n",
  },
  {
    label: ".txt",
    ext: "txt",
    defaultPath: "notes.txt",
    starter: "Project notes\n",
  },
];

interface MoonLatexEditorProps {
  fileName: string;
  data: MoonLatexData;
  onRename: (name: string) => void;
  onChange: (data: MoonLatexData, summary?: string) => void;
  onSaveNow?: () => void;
  onOpenInMoonPdf: (pdfBytes: Uint8Array, suggestedName: string) => void;
  onOpenManual?: () => void;
}

const INSERT_SNIPPETS: Array<{ label: string; code: string }> = [
  { label: "Section", code: "\n\\section{Section Title}\n" },
  { label: "Subsection", code: "\n\\subsection{Subsection Title}\n" },
  {
    label: "Equation",
    code: "\n\\begin{equation}\n  E = mc^2\n\\end{equation}\n",
  },
  {
    label: "Align",
    code: "\n\\begin{align}\n  a^2 + b^2 &= c^2 \\\\\n  c &= \\sqrt{a^2 + b^2}\n\\end{align}\n",
  },
  {
    label: "Table",
    code:
      "\n\\begin{table}[h]\n\\centering\n\\begin{tabular}{l|c|r}\n\\hline\nItem & Metric & Value \\\\\n\\hline\nAlpha & Accuracy & 98.4\\% \\\\\nBeta & Latency & 12 ms \\\\\n\\hline\n\\end{tabular}\n\\caption{Summary table}\n\\end{table}\n",
  },
  {
    label: "Bullets",
    code: "\n\\begin{itemize}\n  \\item First point\n  \\item Second point\n\\end{itemize}\n",
  },
  {
    label: "Numbered",
    code: "\n\\begin{enumerate}\n  \\item Step one\n  \\item Step two\n\\end{enumerate}\n",
  },
  {
    label: "Theorem",
    code: "\n\\begin{theorem}[Title]\n  Statement of the theorem.\n\\end{theorem}\n",
  },
  {
    label: "Proof",
    code: "\n\\begin{proof}\n  Step-by-step derivation.\n\\end{proof}\n",
  },
  {
    label: "Code Block",
    code: "\n\\begin{verbatim}\n# Code snippet\n\\end{verbatim}\n",
  },
  { label: "Footnote", code: "\\footnote{Additional note here.}" },
  { label: "New Page", code: "\n\\newpage\n" },
];

const BEAMER_INSERT_SNIPPETS: Array<{ label: string; code: string }> = [
  {
    label: "New Slide",
    code: "\n\\begin{frame}{Slide Title}\n  \\begin{itemize}\n    \\item Key point one\n    \\item Key point two\n  \\end{itemize}\n\\end{frame}\n",
  },
  {
    label: "Block",
    code: "\n\\begin{block}{Block Title}\n  Highlighted statement or theorem.\n\\end{block}\n",
  },
  {
    label: "Alert Block",
    code: "\n\\begin{alertblock}{Important}\n  Critical takeaway or caveat.\n\\end{alertblock}\n",
  },
  {
    label: "Example Block",
    code: "\n\\begin{exampleblock}{Example}\n  Worked example content.\n\\end{exampleblock}\n",
  },
  {
    label: "Columns",
    code:
      "\n\\begin{columns}[T]\n  \\begin{column}{0.48\\textwidth}\n    Left column content.\n  \\end{column}\n  \\begin{column}{0.48\\textwidth}\n    Right column content.\n  \\end{column}\n\\end{columns}\n",
  },
  { label: "Section", code: "\n\\section{Section Title}\n" },
  {
    label: "Equation",
    code: "\n\\begin{equation}\n  E = mc^2\n\\end{equation}\n",
  },
  {
    label: "Bullets",
    code: "\n\\begin{itemize}[<+->]\n  \\item First point\n  \\item Second point\n\\end{itemize}\n",
  },
  { label: "Pause", code: "\n\\pause\n" },
  { label: "Alert", code: "\\alert{important}" },
  {
    label: "Table",
    code:
      "\n\\begin{table}\n\\centering\n\\begin{tabular}{l|c|r}\n\\hline\nItem & Metric & Value \\\\\n\\hline\nAlpha & Accuracy & 98.4\\% \\\\\nBeta & Latency & 12 ms \\\\\n\\hline\n\\end{tabular}\n\\end{table}\n",
  },
];

const COMPLETION_KIND_BADGE: Record<LatexCompletionKind, { text: string; cls: string }> = {
  environment: { text: "ENV", cls: "bg-[#134E4A] text-[#5EEAD4]" },
  math: { text: "MATH", cls: "bg-[#1E3A5F] text-[#7DD3FC]" },
  command: { text: "CMD", cls: "bg-[#312E81] text-[#C7D2FE]" },
  counter: { text: "CTR", cls: "bg-[#4C1D95] text-[#DDD6FE]" },
  package: { text: "PKG", cls: "bg-[#3F3F46] text-[#E4E4E7]" },
  reference: { text: "REF", cls: "bg-[#065F46] text-[#6EE7B7]" },
  citation: { text: "CITE", cls: "bg-[#78350F] text-[#FDE68A]" },
  color: { text: "CLR", cls: "bg-[#831843] text-[#FBCFE8]" },
  snippet: { text: "SNIP", cls: "bg-[#155E75] text-[#67E8F9]" },
  structure: { text: "NEXT", cls: "bg-[#14532D] text-[#86EFAC]" },
  word: { text: "TEXT", cls: "bg-[#334155] text-[#CBD5E1]" },
  file: { text: "FILE", cls: "bg-[#0F766E] text-[#CCFBF1]" },
};

const MATH_QUICK_BUTTONS: Array<{ label: string; title: string; snippet: string }> = [
  { label: "a/b", title: "Fraction", snippet: "\\frac{a}{b}" },
  { label: "√x", title: "Square root", snippet: "\\sqrt{x}" },
  { label: "xⁿ", title: "Superscript", snippet: "x^{n}" },
  { label: "xᵢ", title: "Subscript", snippet: "x_{i}" },
  { label: "∑", title: "Summation", snippet: "\\sum_{i=1}^{n} x_i" },
  { label: "∫", title: "Integral", snippet: "\\int_{a}^{b} f(x)\\,dx" },
  { label: "lim", title: "Limit", snippet: "\\lim_{x \\to \\infty} f(x)" },
  { label: "[ ]", title: "2×2 Matrix", snippet: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}" },
  { label: "{ cases", title: "Piecewise cases", snippet: "\\begin{cases} x & x \\geq 0 \\\\ -x & x < 0 \\end{cases}" },
  { label: "α", title: "Alpha", snippet: "\\alpha" },
  { label: "β", title: "Beta", snippet: "\\beta" },
  { label: "γ", title: "Gamma", snippet: "\\gamma" },
  { label: "δ", title: "Delta", snippet: "\\delta" },
  { label: "θ", title: "Theta", snippet: "\\theta" },
  { label: "λ", title: "Lambda", snippet: "\\lambda" },
  { label: "π", title: "Pi", snippet: "\\pi" },
  { label: "σ", title: "Sigma", snippet: "\\sigma" },
  { label: "ω", title: "Omega", snippet: "\\omega" },
  { label: "∞", title: "Infinity", snippet: "\\infty" },
  { label: "±", title: "Plus-minus", snippet: "\\pm" },
  { label: "≤", title: "Less or equal", snippet: "\\leq" },
  { label: "≥", title: "Greater or equal", snippet: "\\geq" },
  { label: "≠", title: "Not equal", snippet: "\\neq" },
  { label: "≈", title: "Approximately", snippet: "\\approx" },
  { label: "∈", title: "Element of", snippet: "\\in" },
  { label: "ℝ", title: "Real numbers", snippet: "\\mathbb{R}" },
  { label: "∂", title: "Partial derivative", snippet: "\\partial" },
  { label: "∇", title: "Nabla / Gradient", snippet: "\\nabla" },
  { label: "⇒", title: "Implies", snippet: "\\implies" },
  { label: "∀", title: "For all", snippet: "\\forall" },
];

export const MoonLatexEditor: React.FC<MoonLatexEditorProps> = ({
  fileName,
  data,
  onRename,
  onChange,
  onSaveNow,
  onOpenInMoonPdf,
  onOpenManual,
}) => {
  const { t } = useI18n();
  const isMobile = useIsMobile();
  const viewportWidth = useViewportWidth();
  const [ribbonTab, setRibbonTab] = useState<LatexRibbonTab>("insert");
  const [viewMode, setViewMode] = useState<LatexViewMode>(() => (isMobile ? "code" : "split"));
  const [sidebarTab, setSidebarTab] = useState<LatexSidebarTab | null>(() =>
    isMobile ? null : "files"
  );
  const [compileNonce, setCompileNonce] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [savedPulse, setSavedPulse] = useState(false);
  const [uploadingAssets, setUploadingAssets] = useState(false);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFilePath, setNewFilePath] = useState("sections/section1.tex");
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [assetInsertWidth, setAssetInsertWidth] = useState("0.8\\textwidth");
  const [assetInsertCaption, setAssetInsertCaption] = useState("");
  const [assetWrapFigure, setAssetWrapFigure] = useState(true);
  const [packagesOpen, setPackagesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [loadedPackages, setLoadedPackages] = useState<LoadedLatexPackageMap>({});
  const [pkgCacheVersion, setPkgCacheVersion] = useState(0);
  const [pkgSearchQuery, setPkgSearchQuery] = useState("");
  const [pkgSearchHits, setPkgSearchHits] = useState<CtanSearchHit[]>(() =>
    searchLocalPackageCatalog("")
  );
  const [pkgSearching, setPkgSearching] = useState(false);
  const [expandedStyPkg, setExpandedStyPkg] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findWholeWord, setFindWholeWord] = useState(false);
  const [findUseRegex, setFindUseRegex] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [findScrollNonce, setFindScrollNonce] = useState(0);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [cursorLine, setCursorLine] = useState(1);
  const [caret, setCaret] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
  const [autocompleteEnabled, setAutocompleteEnabled] = useState(true);
  const [activePredIndex, setActivePredIndex] = useState(0);
  const [popupNavigated, setPopupNavigated] = useState(false);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [editorScroll, setEditorScroll] = useState({ top: 0, left: 0 });
  const [textareaClientWidth, setTextareaClientWidth] = useState<number | undefined>(undefined);
  const [popupPos, setPopupPos] = useState<{
    top: number;
    bottom: number;
    left: number;
    flipUp: boolean;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const editorWrapRef = useRef<HTMLDivElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const caretAnchorRef = useRef<HTMLSpanElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const imageUploadInputRef = useRef<HTMLInputElement | null>(null);
  const projectFileUploadInputRef = useRef<HTMLInputElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const activeMatchRef = useRef<HTMLElement | null>(null);
  const tabStopsRef = useRef<number[]>([]);
  const dataRef = useRef<MoonLatexData>(data);
  dataRef.current = data;
  const onSaveNowRef = useRef(onSaveNow);
  onSaveNowRef.current = onSaveNow;
  const savePulseTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (isMobile && viewMode === "split") {
      setViewMode("code");
    }
  }, [isMobile, viewMode]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savePulseTimerRef.current !== null) {
        window.clearTimeout(savePulseTimerRef.current);
      }
    };
  }, []);

  const cleanupProjectFileBlobs = (filesToClean: MoonLatexProjectFile[]) => {
    const seen = new Set<string>();
    for (const pf of filesToClean) {
      if (pf.blobKey && !seen.has(pf.blobKey)) {
        seen.add(pf.blobKey);
        void deleteLatexAsset(pf.blobKey);
      }
    }
  };

  const mainSource = data.source || "";
  const projectFiles = useMemo(() => data.files ?? [], [data.files]);

  const activeProjectFile = useMemo(
    () => (activeFileId ? projectFiles.find((f) => f.id === activeFileId) ?? null : null),
    [activeFileId, projectFiles]
  );
  const isEditingTextSubfile = Boolean(
    activeProjectFile &&
      (typeof activeProjectFile.textContent === "string" ||
        (!activeProjectFile.blobKey &&
          isTextEditableProjectFile(activeProjectFile.kind, activeProjectFile.path)))
  );
  const isInspectingBinaryAsset = Boolean(activeProjectFile && !isEditingTextSubfile);
  const sourceText = isEditingTextSubfile
    ? activeProjectFile?.textContent ?? ""
    : mainSource;

  // Fall back to main.tex if the currently selected project file was deleted
  useEffect(() => {
    if (activeFileId && !projectFiles.some((f) => f.id === activeFileId)) {
      setActiveFileId(null);
    }
  }, [activeFileId, projectFiles]);

  // Reset inspector caption draft when switching inspected binary asset
  useEffect(() => {
    if (activeProjectFile) {
      const base = (activeProjectFile.path.split("/").pop() || activeProjectFile.path)
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ");
      setAssetInsertCaption(base);
    }
  }, [activeProjectFile?.id]);

  // Hydrate image & PDF preview data URLs from IndexedDB so preview and HTML export stay instant
  const assetHydrationKey = useMemo(
    () =>
      projectFiles
        .map((f) => `${f.id}:${f.blobKey || ""}:${f.updatedAt}:${f.dataUrl?.length || 0}`)
        .join("|"),
    [projectFiles]
  );
  useEffect(() => {
    let active = true;
    if (projectFiles.length === 0) {
      setAssetUrls({});
      return;
    }
    const validKeys = new Set<string>();
    for (const f of projectFiles) {
      validKeys.add(f.id);
      if (f.blobKey) validKeys.add(f.blobKey);
    }
    void hydrateLatexProjectAssets(projectFiles).then((urls) => {
      if (!active) return;
      setAssetUrls((prev) => {
        const merged: Record<string, string> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (validKeys.has(k) && v) merged[k] = v;
        }
        for (const [k, v] of Object.entries(urls)) {
          if (v) merged[k] = v;
        }
        return merged;
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetHydrationKey]);

  const localStyleNameSet = useMemo(() => {
    const s = new Set<string>();
    for (const pf of projectFiles) {
      if (pf.kind === "style") {
        const base = (normalizeProjectPath(pf.path).split("/").pop() || "").toLowerCase();
        if (base.endsWith(".sty") || base.endsWith(".cls")) {
          s.add(base.replace(/\.(sty|cls)$/, ""));
        }
      }
    }
    return s;
  }, [projectFiles]);

  const requestedPackages = useMemo(() => {
    const combinedSources = [
      mainSource,
      ...projectFiles
        .filter(
          (pf) =>
            (pf.kind === "tex" || pf.kind === "style") && typeof pf.textContent === "string"
        )
        .map((pf) => pf.textContent || ""),
    ].join("\n");
    return extractRequestedPackages(combinedSources).filter(
      (p) => !localStyleNameSet.has(p.name.toLowerCase())
    );
  }, [mainSource, projectFiles, localStyleNameSet]);
  const requestedPkgSignature = useMemo(
    () =>
      requestedPackages
        .map((p) => `${p.name.toLowerCase()}[${p.options.join(",")}]@${p.line}`)
        .join("|"),
    [requestedPackages]
  );

  // Hydrate offline IndexedDB CTAN package cache once on mount
  useEffect(() => {
    let active = true;
    void hydratePackageCache().then(() => {
      if (active) setPkgCacheVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  // Automatically download any \usepackage / \RequirePackage from CTAN (just like Overleaf)
  useEffect(() => {
    if (requestedPackages.length === 0) {
      setLoadedPackages({});
      return;
    }

    const allAlreadyCached = requestedPackages.every((p) => {
      const c = getCachedLatexPackage(p.name);
      return Boolean(c && c.sourceOrigin !== "builtin");
    });

    const controller = new AbortController();
    const delayMs = allAlreadyCached ? 0 : 420;
    const timer = window.setTimeout(() => {
      void syncRequestedLatexPackages(
        requestedPackages,
        (nextMap) => {
          if (!controller.signal.aborted) {
            setLoadedPackages(nextMap);
          }
        },
        controller.signal
      ).then(() => {
        if (!controller.signal.aborted) {
          setPkgCacheVersion((v) => v + 1);
        }
      });
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedPkgSignature]);

  // Live CTAN search when browsing inside the Packages drawer
  useEffect(() => {
    if (!packagesOpen) return;
    setPkgSearchHits(searchLocalPackageCatalog(pkgSearchQuery));
    const trimmed = pkgSearchQuery.trim();
    if (trimmed.length < 2) {
      setPkgSearching(false);
      return;
    }
    const controller = new AbortController();
    setPkgSearching(true);
    const timer = window.setTimeout(() => {
      void searchCtanCatalog(trimmed, controller.signal)
        .then((hits) => {
          if (!controller.signal.aborted) {
            setPkgSearchHits(hits);
            setPkgSearching(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setPkgSearching(false);
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [packagesOpen, pkgSearchQuery, pkgCacheVersion]);

  const compiled = useMemo(
    () => compileLatexDocument(mainSource, loadedPackages, { projectFiles, assetUrls }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mainSource, loadedPackages, projectFiles, assetUrls, compileNonce]
  );
  const lineCount = useMemo(() => sourceText.split(/\r?\n/).length, [sourceText]);
  const docIndex = useMemo(
    () => buildLatexDocumentIndex(mainSource, projectFiles),
    [mainSource, projectFiles]
  );
  const autocompleteAllowedInActiveFile =
    !activeProjectFile ||
    activeProjectFile.kind === "tex" ||
    activeProjectFile.kind === "style";

  const predictions = useMemo(() => {
    if (!autocompleteEnabled || !autocompleteAllowedInActiveFile) return [];
    if (caret.start !== caret.end) return [];
    if (caret.start < 0 || caret.start > sourceText.length) return [];
    const key = `${activeFileId || "main"}:${sourceText.length}:${caret.start}`;
    if (dismissedKey === key) return [];
    return getLatexPredictions(sourceText, caret.start, docIndex, loadedPackages, projectFiles);
  }, [
    autocompleteEnabled,
    autocompleteAllowedInActiveFile,
    activeFileId,
    caret.start,
    caret.end,
    sourceText,
    dismissedKey,
    docIndex,
    loadedPackages,
    projectFiles,
  ]);

  const safePredIndex =
    predictions.length > 0 ? Math.min(activePredIndex, predictions.length - 1) : 0;
  const activePrediction = predictions[safePredIndex] ?? null;

  // Analyze text after caret so inline ghost text never overlaps existing text on the line or below
  const ghostLayout = useMemo(() => {
    if (!activePrediction || caret.start !== caret.end || (findOpen && findQuery.length > 0)) {
      return {
        inlineText: "",
        inlineBadge: "",
        showPopup: false,
        showMultiLinePreview: false,
      };
    }
    const before = sourceText.slice(0, caret.start);
    const after = sourceText.slice(caret.start);
    const lineStart = before.lastIndexOf("\n") + 1;
    const currentLineLen = caret.start - lineStart;
    const nextNlIdx = after.indexOf("\n");
    const restOfLine = nextNlIdx >= 0 ? after.slice(0, nextNlIdx) : after;
    const hasTextAfterOnLine = restOfLine.trim().length > 0;
    const hasNonEmptyLinesBelow =
      nextNlIdx >= 0 && after.slice(nextNlIdx + 1).trim().length > 0;
    const wrapEnabled = data.wordWrap ?? true;
    const ghostLines = activePrediction.ghostText.split("\n");
    const isMultiLine = ghostLines.length > 1;
    const firstLine = ghostLines[0];

    let inlineText = "";
    let inlineBadge = "";
    let showMultiLinePreview = false;

    if (!hasTextAfterOnLine) {
      const approxCharsPerLine = textareaClientWidth
        ? Math.max(24, Math.floor((textareaClientWidth - 28) / 7.9))
        : 70;
      const wouldWrapIntoBelow =
        wrapEnabled &&
        hasNonEmptyLinesBelow &&
        currentLineLen + firstLine.length >= approxCharsPerLine - 2;

      if (!isMultiLine) {
        if (!wouldWrapIntoBelow) {
          inlineText = firstLine;
        }
      } else if (!hasNonEmptyLinesBelow) {
        // Safe to show full multi-line ghost text directly inside the editor!
        inlineText = activePrediction.ghostText;
      } else {
        // Non-empty lines exist below: show first line inline + compact badge + full card below
        if (!wouldWrapIntoBelow && firstLine) {
          inlineText = firstLine;
        }
        inlineBadge = `+${ghostLines.length - 1}L`;
        showMultiLinePreview = true;
      }
    } else if (isMultiLine) {
      showMultiLinePreview = true;
    }

    const isStructuredPopupKind = activePrediction.kind !== "word";
    const showPopup =
      isStructuredPopupKind || hasTextAfterOnLine || showMultiLinePreview || !inlineText;

    return {
      inlineText,
      inlineBadge,
      showPopup,
      showMultiLinePreview,
    };
  }, [activePrediction, caret.start, caret.end, sourceText, data.wordWrap, textareaClientWidth, findOpen, findQuery]);

  // Real-time search matches in the currently active LaTeX / project text file
  const findResult = useMemo<{
    matches: Array<{ start: number; end: number }>;
    regex: RegExp | null;
    error: string | null;
  }>(() => {
    if (!findOpen || !findQuery || isInspectingBinaryAsset) {
      return { matches: [], regex: null, error: null };
    }
    try {
      let pattern = findUseRegex
        ? findQuery
        : findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (findWholeWord) {
        const leadWord = /^\w/.test(findQuery) || findUseRegex;
        const trailWord = /\w$/.test(findQuery) || findUseRegex;
        pattern = `${leadWord ? "\\b" : ""}(?:${pattern})${trailWord ? "\\b" : ""}`;
      }
      const rx = new RegExp(pattern, findCaseSensitive ? "g" : "gi");
      const matches: Array<{ start: number; end: number }> = [];
      let m: RegExpExecArray | null;
      while ((m = rx.exec(sourceText)) !== null) {
        if (m[0].length === 0) {
          rx.lastIndex++;
          continue;
        }
        matches.push({ start: m.index, end: m.index + m[0].length });
        if (matches.length >= 5000) break;
      }
      return { matches, regex: rx, error: null };
    } catch {
      return { matches: [], regex: null, error: "Invalid regex" };
    }
  }, [
    findOpen,
    findQuery,
    findCaseSensitive,
    findWholeWord,
    findUseRegex,
    sourceText,
    isInspectingBinaryAsset,
  ]);

  const safeMatchIndex =
    findResult.matches.length > 0
      ? Math.max(0, Math.min(activeMatchIndex, findResult.matches.length - 1))
      : -1;

  // Jump to nearest match at or after caret whenever search query/options/file change
  useEffect(() => {
    if (!findOpen || findResult.matches.length === 0) {
      setActiveMatchIndex(0);
      return;
    }
    const anchor = textareaRef.current?.selectionStart ?? caret.start;
    const nextIdx = findResult.matches.findIndex((m) => m.start >= anchor);
    setActiveMatchIndex(nextIdx >= 0 ? nextIdx : 0);
    setFindScrollNonce((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpen, findQuery, findCaseSensitive, findWholeWord, findUseRegex, activeFileId]);

  // Auto-scroll editor & mirror to keep the active search match centered in view (only on search/navigation, never while typing in textarea)
  useLayoutEffect(() => {
    if (!findOpen || safeMatchIndex < 0 || findScrollNonce === 0) return;
    const match = findResult.matches[safeMatchIndex];
    if (!match) return;
    const ta = textareaRef.current;
    const mark = activeMatchRef.current;
    const mirror = mirrorRef.current;
    if (!ta) return;

    const lineNum = sourceText.slice(0, match.start).split(/\r?\n/).length;
    setCursorLine(lineNum);

    if (mark) {
      const targetTop = Math.max(0, mark.offsetTop - Math.floor(ta.clientHeight / 2) + 12);
      ta.scrollTop = targetTop;
      if (!(data.wordWrap ?? true)) {
        const targetLeft = Math.max(0, mark.offsetLeft - Math.floor(ta.clientWidth / 3));
        ta.scrollLeft = targetLeft;
      }
      if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
      if (mirror) {
        mirror.scrollTop = ta.scrollTop;
        mirror.scrollLeft = ta.scrollLeft;
      }
      setEditorScroll({ top: ta.scrollTop, left: ta.scrollLeft });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpen, safeMatchIndex, findScrollNonce, viewMode]);

  const openFindBar = (focusReplace = false) => {
    if (viewMode === "preview") setViewMode(isMobile ? "code" : "split");
    if (isInspectingBinaryAsset) setActiveFileId(null);
    const ta = textareaRef.current;
    if (ta && !isInspectingBinaryAsset) {
      const selStart = ta.selectionStart ?? 0;
      const selEnd = ta.selectionEnd ?? selStart;
      if (selEnd > selStart && selEnd - selStart <= 120) {
        const selected = ta.value.slice(selStart, selEnd);
        if (!selected.includes("\n") && !selected.includes("\r")) {
          setFindQuery(selected);
        }
      }
    }
    setFindOpen(true);
    setFindScrollNonce((n) => n + 1);
    requestAnimationFrame(() => {
      const target = focusReplace ? replaceInputRef.current : findInputRef.current;
      target?.focus();
      target?.select();
    });
  };

  const stepFindMatch = (delta: 1 | -1) => {
    const total = findResult.matches.length;
    if (total === 0) return;
    if (viewMode === "preview") setViewMode(isMobile ? "code" : "split");
    setActiveMatchIndex((prev) => {
      const clamped = Math.max(0, Math.min(prev, total - 1));
      return (clamped + delta + total) % total;
    });
    setFindScrollNonce((n) => n + 1);
  };

  const focusActiveMatchInEditor = (closeBar = false) => {
    if (closeBar) setFindOpen(false);
    if (safeMatchIndex < 0) {
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    const match = findResult.matches[safeMatchIndex];
    if (!match) return;
    if (viewMode === "preview") setViewMode(isMobile ? "code" : "split");
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(match.start, match.end);
      setCaret({ start: match.start, end: match.end });
      setCursorLine(sourceText.slice(0, match.start).split(/\r?\n/).length);
    });
  };

  const findShortcutsRef = useRef({
    openFindBar,
    stepFindMatch,
    findOpen,
    hasMatches: findResult.matches.length > 0,
  });
  findShortcutsRef.current = {
    openFindBar,
    stepFindMatch,
    findOpen,
    hasMatches: findResult.matches.length > 0,
  };

  const handleSaveProject = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const current = dataRef.current;
      const currentFiles = current.files ?? [];
      if (currentFiles.length > 0) {
        const hydrated = await hydrateLatexProjectAssets(currentFiles);
        if (!mountedRef.current) return;
        if (Object.keys(hydrated).length > 0) {
          setAssetUrls((prev) => ({ ...prev, ...hydrated }));
        }
      }
      if (!mountedRef.current) return;
      const words = (current.source || "")
        .replace(/\\(setcounter|addtocounter|stepcounter|refstepcounter|newcounter)\{[^}]*\}(?:\{[^}]*\})?/g, " ")
        .replace(/\\[a-zA-Z]+\*?/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
      const attachedCount = currentFiles.length;
      const filesPart =
        attachedCount > 0 ? ` · ${attachedCount} ${attachedCount === 1 ? "file" : "files"}` : "";
      onChange(current, `${words} words${filesPart} · LaTeX`);
      onSaveNowRef.current?.();
      setCompileNonce((n) => n + 1);
      setSavedPulse(true);
      if (savePulseTimerRef.current !== null) {
        window.clearTimeout(savePulseTimerRef.current);
      }
      savePulseTimerRef.current = window.setTimeout(() => {
        savePulseTimerRef.current = null;
        if (mountedRef.current) setSavedPulse(false);
      }, 2000);
      flash("Saved project & updated preview");
    } finally {
      if (mountedRef.current) setIsSaving(false);
    }
  };

  const handleSaveProjectRef = useRef(handleSaveProject);
  handleSaveProjectRef.current = handleSaveProject;

  // Global Ctrl+S / Ctrl+F / Ctrl+H / F3 shortcuts inside MoonLaTeX
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSaveProjectRef.current();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        findShortcutsRef.current.openFindBar(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "h") {
        e.preventDefault();
        findShortcutsRef.current.openFindBar(true);
        return;
      }
      if (e.key === "F3" && findShortcutsRef.current.findOpen && findShortcutsRef.current.hasMatches) {
        e.preventDefault();
        findShortcutsRef.current.stepFindMatch(e.shiftKey ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Keep mirror width locked to textarea.clientWidth so wrapped lines match pixel-for-pixel
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const syncWidth = () => setTextareaClientWidth(ta.clientWidth);
    syncWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncWidth);
    ro.observe(ta);
    return () => ro.disconnect();
  }, [viewMode, sidebarTab, data.wordWrap, activeFileId, isInspectingBinaryAsset]);

  // Reset textarea, gutter, and mirror scroll/caret cleanly when switching active project files
  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.scrollTop = 0;
      ta.scrollLeft = 0;
      try {
        ta.setSelectionRange(0, 0);
      } catch {
        // ignore
      }
    }
    if (gutterRef.current) gutterRef.current.scrollTop = 0;
    if (mirrorRef.current) {
      mirrorRef.current.scrollTop = 0;
      mirrorRef.current.scrollLeft = 0;
    }
    setEditorScroll({ top: 0, left: 0 });
  }, [activeFileId]);

  // Reset popup navigation state when caret or source changes
  useEffect(() => {
    setActivePredIndex(0);
    setPopupNavigated(false);
  }, [sourceText, caret.start]);

  // Measure caret position from the synchronized mirror anchor to place the VS Code suggestion popup
  useLayoutEffect(() => {
    const ta = textareaRef.current;
    const mirror = mirrorRef.current;
    if (ta && mirror) {
      mirror.scrollTop = ta.scrollTop;
      mirror.scrollLeft = ta.scrollLeft;
    }
    if (!ghostLayout.showPopup || !activePrediction) {
      setPopupPos(null);
      return;
    }
    const anchor = caretAnchorRef.current;
    const wrap = editorWrapRef.current;
    if (!anchor || !wrap) return;
    const aRect = anchor.getBoundingClientRect();
    const wRect = wrap.getBoundingClientRect();
    const relTop = aRect.top - wRect.top;
    const relLeft = aRect.left - wRect.left;
    const flipUp = relTop > wRect.height - 220 && relTop > 180;
    const clampedLeft = Math.max(8, Math.min(Math.max(8, wRect.width - 300), relLeft));
    const clampedTop = Math.max(4, Math.min(wRect.height - 28, relTop));
    const bottomOffset = Math.max(8, wRect.height - clampedTop + 4);
    setPopupPos({ top: clampedTop, bottom: bottomOffset, left: clampedLeft, flipUp });
  }, [ghostLayout.showPopup, activePrediction, caret.start, sourceText, editorScroll.top, editorScroll.left, textareaClientWidth]);

  const syncCaretFromTextarea = (ta: HTMLTextAreaElement) => {
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? start;
    setCaret({ start, end });
    const upTo = ta.value.slice(0, start);
    setCursorLine(upTo.split(/\r?\n/).length);
  };

  const flash = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  const updateData = (patch: Partial<MoonLatexData>) => {
    const next: MoonLatexData = { ...dataRef.current, ...patch };
    dataRef.current = next;
    const words = (next.source || "")
      .replace(/\\(setcounter|addtocounter|stepcounter|refstepcounter|newcounter)\{[^}]*\}(?:\{[^}]*\})?/g, " ")
      .replace(/\\[a-zA-Z]+\*?/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    const attachedCount = next.files?.length ?? 0;
    const filesPart =
      attachedCount > 0 ? ` · ${attachedCount} ${attachedCount === 1 ? "file" : "files"}` : "";
    onChange(next, `${words} words${filesPart} · LaTeX`);
  };

  const selectEditorFile = (nextId: string | null) => {
    setActiveFileId(nextId);
    tabStopsRef.current = [];
    setDismissedKey(null);
    setCaret({ start: 0, end: 0 });
    setCursorLine(1);
    if (viewMode === "preview") setViewMode(isMobile ? "code" : "split");
    if (isMobile) setSidebarTab(null);
  };

  const updateActiveText = (nextVal: string) => {
    if (!activeProjectFile) {
      updateData({ source: nextVal });
      return;
    }
    const now = Date.now();
    const isSvg = getFileExtension(activeProjectFile.path) === "svg";
    let updatedUrl: string | undefined;
    if (isSvg) {
      updatedUrl = svgTextToSafeDataUrl(nextVal);
      setAssetUrls((prev) => ({
        ...prev,
        [activeProjectFile.id]: updatedUrl!,
        ...(activeProjectFile.blobKey ? { [activeProjectFile.blobKey]: updatedUrl! } : {}),
      }));
    }
    const nextFiles = projectFiles.map((pf) =>
      pf.id === activeProjectFile.id
        ? {
            ...pf,
            textContent: nextVal,
            size: new TextEncoder().encode(nextVal).byteLength,
            updatedAt: now,
            ...(isSvg && updatedUrl
              ? {
                  dataUrl:
                    updatedUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS ? updatedUrl : "",
                }
              : {}),
          }
        : pf
    );
    updateData({ files: nextFiles });
  };

  const scrollPreviewToBottom = () => {
    requestAnimationFrame(() => {
      const el = previewScrollRef.current;
      if (!el) return;
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    });
  };

  const insertAtCursor = (snippet: string, wrapPair?: [string, string]) => {
    const ta = textareaRef.current;
    const src = sourceText;
    const isNewPageSnippet = snippet.includes("\\newpage");
    if (!ta || isInspectingBinaryAsset) {
      const inserted = wrapPair ? `${wrapPair[0]}${wrapPair[1]}` : snippet;
      const curMain = dataRef.current.source || "";
      const endDocIdx = curMain.lastIndexOf("\\end{document}");
      const next =
        endDocIdx >= 0
          ? curMain.slice(0, endDocIdx) + inserted + curMain.slice(endDocIdx)
          : curMain + inserted;
      updateData({ source: next });
      if (isNewPageSnippet) scrollPreviewToBottom();
      return;
    }
    const start = ta.selectionStart ?? src.length;
    const end = ta.selectionEnd ?? src.length;
    const selected = src.slice(start, end);
    const inserted = wrapPair ? `${wrapPair[0]}${selected}${wrapPair[1]}` : snippet;
    const next = src.slice(0, start) + inserted + src.slice(end);
    tabStopsRef.current = [];
    setDismissedKey(null);
    updateActiveText(next);
    const nextCaret = wrapPair
      ? start + wrapPair[0].length + selected.length
      : start + inserted.length;
    setCaret({ start: nextCaret, end: nextCaret });
    setCursorLine(next.slice(0, nextCaret).split(/\r?\n/).length);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextCaret, nextCaret);
    });
    if (isNewPageSnippet) {
      scrollPreviewToBottom();
    }
  };

  /** Insert a reference snippet for an attached project file into main.tex (auto-adding required \usepackage) */
  const insertProjectFileIntoMain = (
    file: MoonLatexProjectFile,
    opts?: {
      width?: string;
      caption?: string;
      wrapInFigure?: boolean;
      overrideFiles?: MoonLatexProjectFile[];
    }
  ) => {
    const { snippet, requiredPackage } = buildInsertSnippetForProjectFile(file, opts);
    let baseSrc = dataRef.current.source || "";
    const isMainActive = !activeProjectFile;
    const ta = isMainActive ? textareaRef.current : null;
    const origCaret = ta ? ta.selectionStart ?? baseSrc.length : -1;

    let delta = 0;
    if (requiredPackage) {
      const withPkg = ensureUsePackageInSource(baseSrc, requiredPackage);
      delta = withPkg.length - baseSrc.length;
      baseSrc = withPkg;
    }

    const beginDocMatch = /\\begin\{document\}/.exec(baseSrc);
    const minBodyPos = beginDocMatch ? beginDocMatch.index + beginDocMatch[0].length : 0;
    const endDocIdx = baseSrc.lastIndexOf("\\end{document}");

    let insertPos: number;
    if (ta && origCaret >= 0) {
      const shifted = Math.min(baseSrc.length, origCaret + delta);
      if (beginDocMatch && shifted < minBodyPos) {
        // Caret was in the preamble (e.g. default pos 0): place inside document body so it actually renders
        insertPos = endDocIdx >= minBodyPos ? endDocIdx : minBodyPos;
      } else if (endDocIdx >= 0 && shifted > endDocIdx) {
        insertPos = endDocIdx;
      } else {
        insertPos = shifted;
      }
    } else {
      insertPos = endDocIdx >= 0 ? endDocIdx : baseSrc.length;
    }

    const nextSrc = baseSrc.slice(0, insertPos) + snippet + baseSrc.slice(insertPos);
    const nextCaret = insertPos + snippet.length;
    tabStopsRef.current = [];
    setDismissedKey(null);
    setActiveFileId(null);
    updateData({
      source: nextSrc,
      ...(opts?.overrideFiles ? { files: opts.overrideFiles } : {}),
    });
    onSaveNowRef.current?.();
    setCompileNonce((n) => n + 1);
    setCaret({ start: nextCaret, end: nextCaret });
    setCursorLine(nextSrc.slice(0, nextCaret).split(/\r?\n/).length);
    requestAnimationFrame(() => {
      const mainTa = textareaRef.current;
      if (mainTa) {
        mainTa.focus();
        mainTa.setSelectionRange(nextCaret, nextCaret);
      }
    });
    flash(`Inserted ${file.path} into document`);
  };

  const handleAttachProjectFiles = async (
    fileList: File[] | FileList,
    options?: { autoInsertImages?: boolean; folderPrefix?: string }
  ) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setUploadingAssets(true);
    try {
      const workingList: MoonLatexProjectFile[] = [...(dataRef.current.files ?? [])];
      const newlyAdded: MoonLatexProjectFile[] = [];

      for (const file of incoming) {
        try {
          const prefix =
            options?.folderPrefix ??
            (inferProjectFileKind(file.name, file.type) === "image" ? "images" : "");
          const created = await createProjectFileFromBrowserFile(file, workingList, prefix);
          workingList.push(created);
          newlyAdded.push(created);
        } catch {
          // skip unreadable individual file
        }
      }

      if (!mountedRef.current) {
        cleanupProjectFileBlobs(newlyAdded);
        return;
      }

      if (newlyAdded.length === 0) {
        flash("Could not attach the selected file(s).");
        return;
      }

      // Immediately hydrate URLs for newly added images/PDFs so live preview updates right away
      const hydrated = await hydrateLatexProjectAssets(newlyAdded);
      if (!mountedRef.current) {
        cleanupProjectFileBlobs(newlyAdded);
        return;
      }
      if (Object.keys(hydrated).length > 0) {
        setAssetUrls((prev) => ({ ...prev, ...hydrated }));
      }

      // Merge against latest project files so concurrent edits aren't overwritten
      const latestFiles = [...(dataRef.current.files ?? [])];
      const finalAdded: MoonLatexProjectFile[] = [];
      for (const item of newlyAdded) {
        const uniquePath = makeUniqueProjectPath(item.path, latestFiles);
        const mergedItem = uniquePath === item.path ? item : { ...item, path: uniquePath };
        latestFiles.push(mergedItem);
        finalAdded.push(mergedItem);
      }

      if (!isMobile) {
        setSidebarTab("files");
      }

      if (
        options?.autoInsertImages &&
        finalAdded.length === 1 &&
        (finalAdded[0].kind === "image" || finalAdded[0].kind === "pdf")
      ) {
        insertProjectFileIntoMain(finalAdded[0], { overrideFiles: latestFiles });
        return;
      }

      if (options?.autoInsertImages && finalAdded.every((f) => f.kind === "image")) {
        let nextSrc = ensureUsePackageInSource(dataRef.current.source || "", "graphicx");
        const combinedSnippets = finalAdded
          .map((f) => buildInsertSnippetForProjectFile(f).snippet)
          .join("");
        const endDocIdx = nextSrc.lastIndexOf("\\end{document}");
        const pos = endDocIdx >= 0 ? endDocIdx : nextSrc.length;
        nextSrc = nextSrc.slice(0, pos) + combinedSnippets + nextSrc.slice(pos);
        updateData({ source: nextSrc, files: latestFiles });
        onSaveNowRef.current?.();
        setCompileNonce((n) => n + 1);
        flash(`Added & inserted ${finalAdded.length} images`);
        return;
      }

      updateData({ files: latestFiles });
      onSaveNowRef.current?.();
      setCompileNonce((n) => n + 1);
      if (finalAdded.length === 1) {
        flash(`Attached ${finalAdded[0].path}`);
      } else {
        flash(`Attached ${finalAdded.length} files to project`);
      }
    } finally {
      if (mountedRef.current) setUploadingAssets(false);
    }
  };

  const handleCreateNewProjectFile = () => {
    const clean = normalizeProjectPath(newFilePath);
    if (!clean) {
      flash("Enter a file name such as sections/intro.tex or references.bib");
      return;
    }
    const uniquePath = makeUniqueProjectPath(clean, projectFiles);
    const kind = inferProjectFileKind(uniquePath);
    const mimeType = inferMimeTypeFromPath(uniquePath);
    const ext = getFileExtension(uniquePath);
    const matchedTpl = NEW_PROJECT_FILE_TEMPLATES.find((tpl) => tpl.ext === ext);
    const starter = matchedTpl?.starter ?? "";
    const created: MoonLatexProjectFile = {
      id: makeLatexAssetId("lxf"),
      path: uniquePath,
      kind,
      mimeType,
      size: new TextEncoder().encode(starter).byteLength,
      updatedAt: Date.now(),
      textContent: starter,
    };
    const nextFiles = [...projectFiles, created];
    updateData({ files: nextFiles });
    setNewFileOpen(false);
    selectEditorFile(created.id);
    flash(`Created ${uniquePath}`);
  };

  const handleDeleteProjectFile = async (file: MoonLatexProjectFile) => {
    const currentBefore = dataRef.current.files ?? [];
    if (file.blobKey) {
      const shared = currentBefore.some(
        (other) => other.id !== file.id && other.blobKey === file.blobKey
      );
      if (!shared) {
        await deleteLatexAsset(file.blobKey);
      }
    }
    if (!mountedRef.current) return;
    const latestFiles = dataRef.current.files ?? [];
    const nextFiles = latestFiles.filter((f) => f.id !== file.id);
    if (activeFileId === file.id) {
      selectEditorFile(null);
    }
    updateData({ files: nextFiles });
    flash(`Removed ${file.path}`);
  };

  const handleCommitRenameProjectFile = (file: MoonLatexProjectFile) => {
    const trimmed = normalizeProjectPath(renameDraft);
    setRenamingFileId(null);
    if (!trimmed || trimmed === file.path) return;
    const currentFiles = dataRef.current.files ?? [];
    const uniquePath = makeUniqueProjectPath(trimmed, currentFiles, file.id);
    const isText = typeof file.textContent === "string";
    const inferredMime = inferMimeTypeFromPath(uniquePath);
    const ext = getFileExtension(uniquePath);
    let nextMime: string;
    if (isText) {
      nextMime = inferredMime !== "application/octet-stream" ? inferredMime : "text/plain";
    } else if (
      ext !== "svg" &&
      inferredMime !== "application/octet-stream" &&
      (file.mimeType === "application/octet-stream" ||
        inferredMime.split("/")[0] === (file.mimeType || "").split("/")[0])
    ) {
      nextMime = inferredMime;
    } else {
      nextMime = file.mimeType || inferredMime;
    }
    let nextKind = inferProjectFileKind(uniquePath, nextMime);
    if (!isText && file.blobKey && (file.kind === "image" || file.kind === "pdf") && nextKind !== "image" && nextKind !== "pdf") {
      nextKind = file.kind;
    }
    let nextDataUrl = file.dataUrl;
    if (isText) {
      if (ext === "svg") {
        const svgUrl = svgTextToSafeDataUrl(file.textContent || "");
        nextDataUrl = svgUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS ? svgUrl : "";
        setAssetUrls((prev) => ({ ...prev, [file.id]: svgUrl }));
      } else if (getFileExtension(file.path) === "svg") {
        nextDataUrl = undefined;
      }
    }
    const nextFiles = currentFiles.map((f) =>
      f.id === file.id
        ? {
            ...f,
            path: uniquePath,
            kind: nextKind,
            mimeType: nextMime,
            dataUrl: nextDataUrl,
            updatedAt: Date.now(),
          }
        : f
    );
    updateData({ files: nextFiles });
    flash(`Renamed to ${uniquePath}`);
  };

  const handleDownloadProjectFile = async (file: MoonLatexProjectFile) => {
    const outName = file.path.split("/").pop() || file.path;
    if (typeof file.textContent === "string") {
      triggerFileDownload(file.textContent, outName, `${file.mimeType || "text/plain"};charset=utf-8`);
      flash(`Downloaded ${outName}`);
      return;
    }
    if (file.blobKey) {
      const rec = await loadLatexAssetBytes(file.blobKey);
      if (rec?.bytes) {
        triggerFileDownload(rec.bytes as BlobPart, outName, rec.mimeType || file.mimeType);
        flash(`Downloaded ${outName}`);
        return;
      }
    }
    if (file.dataUrl && file.kind !== "pdf") {
      const decoded = dataUrlToBytes(file.dataUrl);
      if (decoded && decoded.bytes.byteLength > 0) {
        triggerFileDownload(
          decoded.bytes as BlobPart,
          outName,
          decoded.mimeType || file.mimeType || "application/octet-stream"
        );
        flash(`Downloaded ${outName}`);
        return;
      }
    }
    flash(`Could not download ${outName}`);
  };

  const handleExportProjectZip = async () => {
    try {
      const zipBytes = await exportLatexProjectToZip(fileName, mainSource, projectFiles);
      const outName = `${fileName.replace(/\.tex$/i, "")}-project.zip`;
      triggerFileDownload(zipBytes as BlobPart, outName, "application/zip");
      flash(`Exported ${outName}`);
    } catch {
      flash("Could not export LaTeX project ZIP.");
    }
  };

  const handleEditorPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedImages: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) {
          const mimeLower = f.type.toLowerCase();
          const ext =
            mimeLower === "image/svg+xml"
              ? "svg"
              : mimeLower === "image/jpeg"
              ? "jpg"
              : mimeLower === "image/x-icon" || mimeLower === "image/vnd.microsoft.icon"
              ? "ico"
              : (mimeLower.split("/")[1] || "png").replace(/[^a-z0-9]/gi, "") || "png";
          const named = new File([f], f.name && f.name !== "image.png" ? f.name : `pasted-image.${ext}`, {
            type: f.type,
          });
          pastedImages.push(named);
        }
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      void handleAttachProjectFiles(pastedImages, { autoInsertImages: true, folderPrefix: "images" });
    }
  };

  const handleOpenNewPage = () => {
    const ta = !activeProjectFile ? textareaRef.current : null;
    const src = mainSource;
    const endDocIdx = src.lastIndexOf("\\end{document}");
    const isSlide = compiled.isBeamer;
    const blockText = isSlide
      ? "\\begin{frame}{New Slide}\n  \\begin{itemize}\n    \\item Key point\n  \\end{itemize}\n\\end{frame}"
      : "\\newpage";
    const noticeMsg = isSlide ? "Added a new Beamer slide" : "Opened a new page";

    // If cursor is outside editor or at/after \end{document}, insert cleanly right before \end{document}
    if (!ta && endDocIdx >= 0) {
      const insertPos = endDocIdx;
      const prefix = src.slice(0, insertPos).endsWith("\n")
        ? `\n${blockText}\n\n`
        : `\n\n${blockText}\n\n`;
      const next = src.slice(0, insertPos) + prefix + src.slice(insertPos);
      updateData({ source: next });
      scrollPreviewToBottom();
      flash(noticeMsg);
      return;
    }
    if (ta && endDocIdx >= 0 && (ta.selectionStart >= endDocIdx || isSlide)) {
      const insertPos = endDocIdx;
      const prefix = src.slice(0, insertPos).endsWith("\n")
        ? `\n${blockText}\n\n`
        : `\n\n${blockText}\n\n`;
      const next = src.slice(0, insertPos) + prefix + src.slice(insertPos);
      const nextCaret = isSlide
        ? insertPos + prefix.indexOf("New Slide")
        : insertPos + prefix.length - 1;
      const nextEnd = isSlide ? nextCaret + "New Slide".length : nextCaret;
      tabStopsRef.current = [];
      updateData({ source: next });
      setCaret({ start: nextCaret, end: nextEnd });
      setCursorLine(next.slice(0, nextCaret).split(/\r?\n/).length);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(nextCaret, nextEnd);
      });
      scrollPreviewToBottom();
      flash(noticeMsg);
      return;
    }
    insertAtCursor(`\n${blockText}\n`);
    flash(noticeMsg);
  };

  const acceptPrediction = (pred: LatexPrediction, partialWord = false) => {
    const ta = textareaRef.current;
    const src = sourceText;
    const pos = ta ? ta.selectionStart : caret.start;
    const swallow = partialWord ? 0 : pred.swallowAfter ?? 0;

    let insertText = pred.ghostText;
    let nextCaret = pos + pred.cursorOffset;
    let nextStops: number[] = [];

    if (partialWord) {
      const m = /^(\s*\\?[A-Za-z0-9_*]+|\s*[^\sA-Za-z0-9_]+)/.exec(pred.ghostText);
      insertText = m ? m[0] : pred.ghostText;
      nextCaret = pos + insertText.length;
    } else {
      nextStops = (pred.tabStops ?? []).map((offset) => pos + offset);
    }

    const nextSource = src.slice(0, pos) + insertText + src.slice(pos + swallow);
    tabStopsRef.current = nextStops;
    setDismissedKey(null);
    setActivePredIndex(0);
    setPopupNavigated(false);
    updateActiveText(nextSource);
    setCaret({ start: nextCaret, end: nextCaret });
    setCursorLine(nextSource.slice(0, nextCaret).split(/\r?\n/).length);

    requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const jumpToLine = (lineNum: number, outlineItemId?: string) => {
    if (outlineItemId) {
      const targetEl = document.getElementById(outlineItemId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    if (activeFileId !== null) {
      setActiveFileId(null);
    }
    if (viewMode === "preview") setViewMode(isMobile ? "code" : "split");
    if (isMobile) setSidebarTab(null);
    const lines = mainSource.split(/\r?\n/);
    const clamped = Math.max(1, Math.min(lines.length, lineNum));
    let charPos = 0;
    for (let i = 0; i < clamped - 1; i++) {
      charPos += lines[i].length + 1;
    }
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(charPos, charPos);
      const lineHeightPx = 21;
      ta.scrollTop = Math.max(0, (clamped - 4) * lineHeightPx);
      setCursorLine(clamped);
      setCaret({ start: charPos, end: charPos });
    });
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;

    if (e.key === "Escape") {
      if (activePrediction) {
        e.preventDefault();
        setDismissedKey(`${activeFileId || "main"}:${sourceText.length}:${ta.selectionStart}`);
        tabStopsRef.current = [];
        return;
      }
      if (tabStopsRef.current.length > 0) {
        tabStopsRef.current = [];
      }
    }

    // Cycle predictions with Alt+] / Alt+[
    if (e.altKey && (e.key === "]" || e.key === "[") && predictions.length > 1) {
      e.preventDefault();
      setActivePredIndex((idx) =>
        e.key === "]"
          ? (idx + 1) % predictions.length
          : (idx - 1 + predictions.length) % predictions.length
      );
      return;
    }

    // Navigate structured popup list with ArrowDown / ArrowUp when multiple suggestions exist
    if (
      ghostLayout.showPopup &&
      predictions.length > 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      (e.key === "ArrowDown" || e.key === "ArrowUp")
    ) {
      e.preventDefault();
      setPopupNavigated(true);
      setActivePredIndex((idx) =>
        e.key === "ArrowDown"
          ? (idx + 1) % predictions.length
          : (idx - 1 + predictions.length) % predictions.length
      );
      return;
    }

    // Accept navigated popup choice on Enter
    if (
      e.key === "Enter" &&
      popupNavigated &&
      ghostLayout.showPopup &&
      activePrediction &&
      !e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey
    ) {
      e.preventDefault();
      acceptPrediction(activePrediction);
      return;
    }

    // Accept next word of inline ghost text with Ctrl+Right or Alt+Right
    if (
      e.key === "ArrowRight" &&
      (e.ctrlKey || e.altKey) &&
      !e.shiftKey &&
      activePrediction &&
      ghostLayout.inlineText
    ) {
      e.preventDefault();
      acceptPrediction(activePrediction, true);
      return;
    }

    // Tab: Accept predictive completion -> or jump to next snippet tab-stop -> or insert 2 spaces
    if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (activePrediction) {
        acceptPrediction(activePrediction);
        return;
      }
      if (tabStopsRef.current.length > 0 && ta.selectionStart === ta.selectionEnd) {
        const nextStop = tabStopsRef.current.shift()!;
        const clamped = Math.max(0, Math.min(sourceText.length, nextStop));
        ta.setSelectionRange(clamped, clamped);
        setCaret({ start: clamped, end: clamped });
        setCursorLine(sourceText.slice(0, clamped).split(/\r?\n/).length);
        return;
      }
      insertAtCursor("  ");
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      insertAtCursor("", ["\\textbf{", "}"]);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") {
      e.preventDefault();
      insertAtCursor("", ["\\textit{", "}"]);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m") {
      e.preventDefault();
      insertAtCursor("", ["$", "$"]);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      openFindBar(false);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "h") {
      e.preventDefault();
      openFindBar(true);
      return;
    }
    if (e.key === "{" && ta.selectionStart === ta.selectionEnd) {
      e.preventDefault();
      const pos = ta.selectionStart;
      const src = sourceText;
      const next = src.slice(0, pos) + "{}" + src.slice(pos);
      if (tabStopsRef.current.length > 0) {
        tabStopsRef.current = tabStopsRef.current.map((s) => (s >= pos ? s + 2 : s));
      }
      setDismissedKey(null);
      updateActiveText(next);
      setCaret({ start: pos + 1, end: pos + 1 });
      requestAnimationFrame(() => {
        ta.setSelectionRange(pos + 1, pos + 1);
      });
      return;
    }
    // Smart skip over existing auto-paired closing brace '}'
    if (
      e.key === "}" &&
      ta.selectionStart === ta.selectionEnd &&
      sourceText[ta.selectionStart] === "}"
    ) {
      e.preventDefault();
      const nextPos = ta.selectionStart + 1;
      ta.setSelectionRange(nextPos, nextPos);
      setCaret({ start: nextPos, end: nextPos });
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".zip")) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const imported = await importLatexZipArchive(bytes, file.name);
        if (!mountedRef.current) {
          cleanupProjectFileBlobs(imported.files);
          return;
        }
        const hydrated = await hydrateLatexProjectAssets(imported.files);
        if (!mountedRef.current) {
          cleanupProjectFileBlobs(imported.files);
          return;
        }
        cleanupProjectFileBlobs(dataRef.current.files ?? []);
        setAssetUrls(hydrated);
        tabStopsRef.current = [];
        setDismissedKey(null);
        setActiveFileId(null);
        setCaret({ start: 0, end: 0 });
        setCursorLine(1);
        updateData({ source: imported.mainSource, files: imported.files });
        onRename(imported.mainName);
        if (imported.files.length > 0) setSidebarTab("files");
        flash(
          `Imported ${imported.mainName} with ${imported.files.length} project file${
            imported.files.length === 1 ? "" : "s"
          }`
        );
        return;
      }
      const text = (await file.text()).replace(/\r\n?/g, "\n");
      if (!mountedRef.current) return;
      tabStopsRef.current = [];
      setDismissedKey(null);
      setActiveFileId(null);
      setCaret({ start: 0, end: 0 });
      setCursorLine(1);
      updateData({ source: text });
      const cleanName = file.name.endsWith(".tex") ? file.name : `${file.name.replace(/\.[^.]+$/, "")}.tex`;
      onRename(cleanName);
      flash(`Imported ${file.name}`);
    } catch {
      if (mountedRef.current) {
        flash("Could not read LaTeX file or project archive.");
      }
    }
  };

  const handleExportTex = () => {
    const outName = fileName.toLowerCase().endsWith(".tex") ? fileName : `${fileName}.tex`;
    triggerFileDownload(data.source || "", outName, "text/x-tex;charset=utf-8");
    flash(`Downloaded ${outName}`);
  };

  const handleExportHtml = () => {
    const isBeamerExport = compiled.isBeamer && Boolean(compiled.beamerConfig);
    const beamerVarsCss =
      isBeamerExport && compiled.beamerConfig
        ? `:root{${Object.entries(buildBeamerCssVars(compiled.beamerConfig.palette))
            .map(([k, v]) => `${k}:${v};`)
            .join("")}}`
        : "";
    const pagesHtml = compiled.pages
      .map(
        (pg) =>
          `<section class="latex-page${isBeamerExport ? " latex-beamer-page" : ""}" data-page="${
            pg.pageNumber
          }">${pg.html}</section>`
      )
      .join("\n");
    const docHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${compiled.title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</title>
<style>
${beamerVarsCss}
body{background:#e8eef0;margin:0;padding:32px 16px;font-family:${paperFontFamily};color:#111827;line-height:${
      isBeamerExport ? 1.5 : 1.65
    };}
.latex-page{max-width:${paperWidthPx}px;min-height:${paperHeightPx}px;margin:0 auto 28px;padding:${
      isBeamerExport ? "0" : compiled.pageLayout.paddingCss || "56px"
    };background:#ffffff;border:1px solid #d4dde0;border-radius:6px;box-shadow:0 8px 24px rgba(15,23,42,0.08);box-sizing:border-box;line-height:${
      isBeamerExport ? 1.5 : compiled.pageLayout.lineHeight || 1.65
    };display:flex;flex-direction:column;}
.latex-beamer-page{overflow:hidden;}
${isBeamerExport ? BEAMER_EXPORT_CSS : ""}
.latex-tcolorbox{margin:1rem 0;border:1.5px solid #0f766e;border-radius:8px;overflow:hidden;}
.latex-tcolorbox-head{padding:0.45rem 0.9rem;font-weight:700;color:#fff;}
.latex-tcolorbox-body{padding:0.75rem 1rem;}
.latex-algorithm{margin:1.1rem 0;border-top:2px solid #0f172a;border-bottom:2px solid #0f172a;padding:0.5rem 0;}
.latex-algorithm-head{border-bottom:1px solid #cbd5e1;padding-bottom:0.35rem;margin-bottom:0.45rem;}
.latex-alg-line{display:flex;gap:0.75rem;padding:0.1rem 0;}
.latex-alg-ln{width:1.5rem;text-align:right;color:#94a3b8;font-family:monospace;font-size:0.8em;}
.latex-hl{background:#fef08a;padding:0.04em 0.22em;border-radius:3px;}
.latex-todo-badge{background:#ffedd5;border:1px solid #fb923c;color:#9a3412;padding:1px 6px;border-radius:4px;font-size:0.82em;font-weight:600;}
.latex-tikz-wrap{display:flex;justify-content:center;margin:1rem 0;}
.latex-math-cancel,.latex-text-cancel{background:linear-gradient(to top right,transparent calc(50% - 0.8px),currentColor 50%,transparent calc(50% + 0.8px));padding:0 2px;}
.latex-math-bcancel,.latex-text-bcancel{background:linear-gradient(to bottom right,transparent calc(50% - 0.8px),currentColor 50%,transparent calc(50% + 0.8px));padding:0 2px;}
.latex-math-xcancel,.latex-text-xcancel{background:linear-gradient(to top right,transparent calc(50% - 0.8px),currentColor 50%,transparent calc(50% + 0.8px)),linear-gradient(to bottom right,transparent calc(50% - 0.8px),currentColor 50%,transparent calc(50% + 0.8px));padding:0 2px;}
h1{font-size:1.9rem;text-align:center;margin-bottom:0.4rem;}
.latex-doc-author,.latex-doc-date{text-align:center;color:#475569;margin-bottom:0.25rem;}
.latex-doc-author-item{display:inline-block;margin:0 1.1em;vertical-align:top;}
.latex-fn-mark{font-size:0.75em;font-weight:700;margin-left:1px;}
.latex-footnotes{margin-top:2rem;font-size:0.85em;color:#475569;}
.latex-footnote-rule{width:35%;border:none;border-top:1px solid #94a3b8;margin:0 0 0.6rem;}
.latex-footnote-item{display:flex;gap:0.5rem;margin:0.35rem 0;}
.latex-footnote-num{font-weight:700;flex-shrink:0;}
.latex-abstract{margin:1.5rem 2rem;font-size:0.95rem;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:0.9rem 0;}
.latex-abstract-title{text-align:center;font-weight:700;margin-bottom:0.4rem;}
.latex-eq-row{display:flex;align-items:center;justify-content:space-between;margin:0.8rem 0;}
.latex-eq-formula{flex:1;text-align:center;}
.latex-eq-num{color:#475569;font-size:0.9rem;}
.latex-center,.latex-center p{text-align:center;}
.latex-right,.latex-right p{text-align:right;}
table{width:100%;border-collapse:collapse;margin:1rem 0;}
th,td{border:1px solid #cbd5e1;padding:6px 10px;}
th{background:#f8fafc;}
pre{background:#f8fafc;border:1px solid #e2e8f0;padding:12px;border-radius:6px;overflow:auto;}
.latex-float{margin:1.25rem 0;text-align:center;}
.latex-caption{margin-top:0.5rem;font-size:0.88em;color:#475569;text-align:center;}
.latex-fig-wrap{margin:0.75rem 0;display:flex;justify-content:center;align-items:center;}
.latex-figure-img{display:inline-block;max-width:100%;height:auto;border-radius:4px;}
.latex-fig-inline{display:inline-flex;vertical-align:middle;margin:0 0.2rem;}
.latex-fig-placeholder{border:1.5px dashed #94a3b8;border-radius:8px;background:#f8fafc;padding:1.2rem;color:#475569;font-size:0.9em;text-align:center;}
.latex-fig-missing{border-color:#f59e0b;background:#fffbeb;color:#92400e;}
.latex-pdf-embed{margin:1rem 0;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;background:#f8fafc;}
.latex-pdf-embed-bar{padding:0.4rem 0.75rem;border-bottom:1px solid #e2e8f0;font-size:0.8em;color:#475569;text-align:left;background:#f1f5f9;}
.latex-minipage{display:inline-block;vertical-align:top;box-sizing:border-box;padding:0 0.35rem;}
.latex-code-header{display:flex;justify-content:space-between;align-items:center;padding:0.35rem 0.75rem;background:#f1f5f9;border:1px solid #e2e8f0;border-bottom:none;border-radius:6px 6px 0 0;font-size:0.82em;color:#334155;}
.latex-code-lang{font-family:monospace;font-size:0.85em;font-weight:700;color:#0f766e;text-transform:uppercase;}
.latex-bib-item{display:flex;gap:0.5rem;margin:0.35rem 0;font-size:0.92em;}
.latex-bib-num{font-weight:700;color:#0f766e;flex-shrink:0;}
${isBeamerExport ? "@page{size:landscape;}" : ""}
@media print{body{background:#fff;padding:0;}.latex-page{margin:0 auto;border:none;box-shadow:none;min-height:${
      isBeamerExport ? `${paperHeightPx}px` : "auto"
    };break-after:page;page-break-after:always;}.latex-page:last-child{break-after:auto;page-break-after:auto;}}
</style>
</head>
<body>${pagesHtml}</body>
</html>`;
    const outName = `${fileName.replace(/\.tex$/i, "")}.html`;
    triggerFileDownload(docHtml, outName, "text/html;charset=utf-8");
    flash(`Exported ${outName}`);
  };

  const handleExportPdf = async (openInStudio: boolean) => {
    const pdfName = `${fileName.replace(/\.tex$/i, "")}.pdf`;
    try {
      const bytes = await exportMoonLatexToPdf(fileName, data);
      if (openInStudio) {
        onOpenInMoonPdf(bytes, pdfName);
      } else {
        triggerFileDownload(bytes as BlobPart, pdfName, "application/pdf");
        flash(`Downloaded ${pdfName}`);
      }
    } catch {
      flash(`Could not export ${pdfName}`);
    }
  };

  const handleReplaceCurrent = () => {
    if (!findQuery || isInspectingBinaryAsset || safeMatchIndex < 0 || !findResult.regex) return;
    const match = findResult.matches[safeMatchIndex];
    if (!match) return;
    const matchedText = sourceText.slice(match.start, match.end);
    const replacement = findUseRegex
      ? matchedText.replace(
          new RegExp(findResult.regex.source, findCaseSensitive ? "" : "i"),
          replaceText
        )
      : replaceText;
    const nextSource =
      sourceText.slice(0, match.start) + replacement + sourceText.slice(match.end);
    updateActiveText(nextSource);
    const remainingCount = findResult.matches.length - 1;
    setActiveMatchIndex(remainingCount > 0 ? Math.min(safeMatchIndex, remainingCount - 1) : 0);
    setFindScrollNonce((n) => n + 1);
  };

  const handleReplaceAll = () => {
    if (!findQuery || isInspectingBinaryAsset || !findResult.regex) return;
    const count = findResult.matches.length;
    if (count === 0) {
      flash(`No matches for "${findQuery}"`);
      return;
    }
    const rx = new RegExp(findResult.regex.source, findResult.regex.flags);
    const nextSource = findUseRegex
      ? sourceText.replace(rx, replaceText)
      : sourceText.replace(rx, () => replaceText);
    updateActiveText(nextSource);
    setActiveMatchIndex(0);
    flash(`Replaced ${count} occurrence${count === 1 ? "" : "s"}`);
  };

  useEffect(() => {
    if (compiled.diagnostics.some((d) => d.severity === "error")) {
      // keep indicator visible
    }
  }, [compiled.diagnostics]);

  const handleInsertUsePackage = (pkgName: string) => {
    const cleanPkg = pkgName.trim();
    if (!cleanPkg) return;
    const src = data.source || "";
    const existing = extractRequestedPackages(src);
    if (existing.some((p) => p.name.toLowerCase() === cleanPkg.toLowerCase())) {
      flash(`\\usepackage{${cleanPkg}} is already in this document`);
      return;
    }
    const lineToInsert = `\\usepackage{${cleanPkg}}`;
    const lines = src.split(/\r?\n/);
    let insertAtLine = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*\\begin\{document\}/.test(lines[i])) break;
      if (/^\s*\\usepackage\b/.test(lines[i])) insertAtLine = i + 1;
      else if (insertAtLine < 0 && /^\s*\\documentclass\b/.test(lines[i])) insertAtLine = i + 1;
    }
    let nextSrc: string;
    if (insertAtLine >= 0) {
      lines.splice(insertAtLine, 0, lineToInsert);
      nextSrc = lines.join("\n");
    } else {
      nextSrc = `${lineToInsert}\n${src}`;
    }
    updateData({ source: nextSrc });
    flash(`Added \\usepackage{${cleanPkg}} — downloading from CTAN…`);
  };

  const handleRefreshPackage = async (pkgName: string) => {
    const key = pkgName.toLowerCase();
    setLoadedPackages((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] ?? { name: pkgName, options: [], line: 1 }),
        status: "downloading",
      },
    }));
    const res = await downloadLatexPackage(pkgName, { forceRefresh: true });
    setLoadedPackages((prev) => {
      const cur = prev[key] ?? { name: pkgName, options: [], line: 1 };
      if (res.ok) {
        return {
          ...prev,
          [key]: { ...cur, status: "ready", payload: res.payload, error: undefined },
        };
      }
      return {
        ...prev,
        [key]: { ...cur, status: res.status, error: res.error },
      };
    });
    setPkgCacheVersion((v) => v + 1);
    flash(res.ok ? `Updated ${pkgName} from CTAN` : `Could not refresh ${pkgName}`);
  };

  const handleClearPackageCache = async () => {
    await clearAllCachedLatexPackages();
    setPkgCacheVersion((v) => v + 1);
    flash("Cleared local CTAN package cache");
  };

  const packageEntries = useMemo(() => Object.values(loadedPackages), [loadedPackages]);
  const downloadingPackages = useMemo(
    () => packageEntries.filter((p) => p.status === "downloading"),
    [packageEntries]
  );
  const missingPackages = useMemo(
    () => packageEntries.filter((p) => !p.isDependency && p.status === "not-found"),
    [packageEntries]
  );
  const cachedTotalCount = useMemo(
    () => getAllCachedLatexPackages().length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pkgCacheVersion]
  );

  const errorCount = compiled.diagnostics.filter((d) => d.severity === "error").length;
  const warnCount = compiled.diagnostics.filter((d) => d.severity === "warning").length;

  const isBeamerDoc = compiled.isBeamer && Boolean(compiled.beamerConfig);
  const beamerCfg = compiled.beamerConfig;
  const effectivePaperSize = compiled.pageLayout.paperSizeOverride || data.paperSize;
  const isLandscape = Boolean(compiled.pageLayout.landscape);
  const baseW = effectivePaperSize === "a4" ? 710 : 732;
  const baseH = effectivePaperSize === "a4" ? 1004 : 947;
  const paperWidthPx =
    isBeamerDoc && beamerCfg
      ? beamerCfg.aspectRatio.widthPx
      : isLandscape
      ? baseH
      : baseW;
  const paperHeightPx =
    isBeamerDoc && beamerCfg
      ? beamerCfg.aspectRatio.heightPx
      : isLandscape
      ? baseW
      : baseH;
  const fontScaleClass =
    data.fontScale === "compact"
      ? "text-[13.5px]"
      : data.fontScale === "large"
      ? "text-[17px]"
      : "text-[15px]";
  const paperFontFamily =
    compiled.pageLayout.fontFamilyOverride ||
    (isBeamerDoc && beamerCfg
      ? beamerCfg.fontFamily
      : data.theme === "modern"
      ? '"Inter", -apple-system, BlinkMacSystemFont, sans-serif'
      : data.theme === "academic-serif"
      ? '"EB Garamond", "Source Serif 4", Georgia, serif'
      : '"Source Serif 4", Georgia, "Times New Roman", serif');
  const beamerCssVars = useMemo(
    () => (isBeamerDoc && beamerCfg ? buildBeamerCssVars(beamerCfg.palette) : undefined),
    [isBeamerDoc, beamerCfg]
  );

  // Render a source slice inside the synchronized mirror with zero-metric-shift search highlights
  const renderMirrorSlice = (sliceStart: number, sliceEnd: number, extraSuffix = "") => {
    const sliceText = sourceText.slice(sliceStart, sliceEnd);
    const matches = findResult.matches;
    if (!findOpen || matches.length === 0) {
      return (
        <span className="text-transparent">
          {sliceText}
          {extraSuffix}
        </span>
      );
    }
    const nodes: React.ReactNode[] = [];
    let cursor = sliceStart;
    for (let idx = 0; idx < matches.length; idx++) {
      const m = matches[idx];
      if (m.end <= sliceStart) continue;
      if (m.start >= sliceEnd) break;
      const segStart = Math.max(m.start, sliceStart);
      const segEnd = Math.min(m.end, sliceEnd);
      if (segStart > cursor) {
        nodes.push(
          <span key={`p-${cursor}`} className="text-transparent">
            {sourceText.slice(cursor, segStart)}
          </span>
        );
      }
      const isActive = idx === safeMatchIndex;
      const attachRef = isActive && segStart === m.start;
      nodes.push(
        <mark
          key={`m-${idx}-${segStart}`}
          ref={attachRef ? activeMatchRef : undefined}
          className={
            isActive
              ? "rounded-[2px] bg-[#14B8A6]/55 text-transparent shadow-[0_0_0_1px_#5EEAD4]"
              : "rounded-[2px] bg-[#F59E0B]/35 text-transparent"
          }
        >
          {sourceText.slice(segStart, segEnd)}
        </mark>
      );
      cursor = segEnd;
    }
    if (cursor < sliceEnd || extraSuffix) {
      nodes.push(
        <span key={`tail-${cursor}`} className="text-transparent">
          {sourceText.slice(cursor, sliceEnd)}
          {extraSuffix}
        </span>
      );
    }
    return nodes;
  };

  const renderProjectFileIcon = (kind: LatexProjectFileKind) => {
    switch (kind) {
      case "image":
        return <FileImage className="h-3.5 w-3.5 text-[#0F766E]" />;
      case "tex":
        return <Sigma className="h-3.5 w-3.5 text-[#0F766E]" />;
      case "bib":
        return <BookMarked className="h-3.5 w-3.5 text-[#B45309]" />;
      case "style":
        return <Package className="h-3.5 w-3.5 text-[#7C3AED]" />;
      case "data":
        return <FileSpreadsheet className="h-3.5 w-3.5 text-[#047857]" />;
      case "code":
        return <FileCode2 className="h-3.5 w-3.5 text-[#1D4ED8]" />;
      case "pdf":
        return <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" />;
      default:
        return <Paperclip className="h-3.5 w-3.5 text-[#64748B]" />;
    }
  };

  const activeAssetPreviewUrl = activeProjectFile
    ? sanitizeDisplayImageDataUrl(
        assetUrls[activeProjectFile.id] ||
          (activeProjectFile.blobKey ? assetUrls[activeProjectFile.blobKey] : "") ||
          activeProjectFile.dataUrl
      ) || ""
    : "";

  const activeAssetSnippetPreview = activeProjectFile
    ? buildInsertSnippetForProjectFile(activeProjectFile, {
        width: assetInsertWidth,
        caption: assetInsertCaption,
        wrapInFigure: assetWrapFigure,
      }).snippet.trim()
    : "";

  return (
    <div
      className="flex h-full flex-col bg-[#F1F5F6]"
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setDragOver(false);
      }}
      onDrop={(e) => {
        const droppedList = Array.from(e.dataTransfer.files || []);
        if (droppedList.length === 0) return;
        e.preventDefault();
        setDragOver(false);
        if (droppedList.length === 1) {
          const single = droppedList[0];
          const lower = single.name.toLowerCase();
          if (lower.endsWith(".zip")) {
            void handleImportFile(single);
            return;
          }
          if (/\.(tex|latex)$/.test(lower) && !mainSource.trim()) {
            void handleImportFile(single);
            return;
          }
        }
        const allImages = droppedList.every(
          (f) => inferProjectFileKind(f.name, f.type) === "image"
        );
        void handleAttachProjectFiles(droppedList, {
          autoInsertImages: allImages && droppedList.length <= 3,
        });
      }}
    >
      <input
        ref={importInputRef}
        type="file"
        accept={MOON_LATEX_IMPORT_ACCEPT}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void handleImportFile(f);
        }}
        className="hidden"
      />
      <input
        ref={imageUploadInputRef}
        type="file"
        multiple
        accept="image/*,.svg,.pdf"
        onChange={(e) => {
          const fl = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = "";
          if (fl.length > 0) {
            void handleAttachProjectFiles(fl, {
              autoInsertImages: true,
              folderPrefix: "images",
            });
          }
        }}
        className="hidden"
      />
      <input
        ref={projectFileUploadInputRef}
        type="file"
        multiple
        onChange={(e) => {
          const fl = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = "";
          if (fl.length > 0) {
            void handleAttachProjectFiles(fl, { autoInsertImages: false });
          }
        }}
        className="hidden"
      />

      {/* Top Ribbon */}
      <div className="border-b border-[#DCE5E6] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF3F4] px-3 pt-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F766E] text-white">
                <Sigma className="h-3.5 w-3.5" />
              </span>
              <input
                value={fileName}
                onChange={(e) => onRename(e.target.value)}
                className="w-32 rounded-lg border border-transparent bg-[#F4F8F8] px-2 py-1 text-xs font-bold text-[#0F172A] outline-none hover:border-[#CBD9DC] focus:border-[#0F766E] focus:bg-white sm:w-52 sm:px-2.5"
              />
            </div>

            <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto">
              {(
                [
                  { id: "file", label: t("ribbon.file") },
                  { id: "insert", label: t("ribbon.insert") },
                  { id: "math", label: isMobile ? "Math" : "Math & Symbols" },
                  { id: "page", label: t("ribbon.layout") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRibbonTab(tab.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 ${
                    ribbonTab === tab.id
                      ? "border-[#0F766E] text-[#0F766E]"
                      : "border-transparent text-[#57534E] hover:text-[#0F172A]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pb-1.5">
            {/* Save & Recompile Button */}
            <button
              type="button"
              disabled={isSaving || uploadingAssets}
              onClick={() => void handleSaveProject()}
              title="Save project & refresh preview (Ctrl+S)"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition disabled:opacity-60 ${
                savedPulse
                  ? "border border-[#10B981] bg-[#ECFDF5] text-[#047857]"
                  : "bg-[#0F766E] text-white shadow-2xs hover:bg-[#115E59]"
              }`}
            >
              {isSaving || uploadingAssets ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : savedPulse ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{savedPulse ? "Saved" : t("common.save")}</span>
            </button>

            {/* Code / Split / Preview Switcher */}
            <div className="flex rounded-lg border border-[#DCE5E6] bg-[#F4F8F8] p-0.5 text-[11px]">
              {(
                isMobile
                  ? ([
                      { id: "code" as const, label: "Code", icon: Code2 },
                      { id: "preview" as const, label: "Preview", icon: Eye },
                    ] as const)
                  : ([
                      { id: "code" as const, label: "Code", icon: Code2 },
                      { id: "split" as const, label: "Split", icon: Columns2 },
                      { id: "preview" as const, label: "Preview", icon: Eye },
                    ] as const)
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition ${
                      viewMode === m.id
                        ? "bg-white text-[#0F766E] shadow-2xs"
                        : "text-[#64748B] hover:text-[#0F172A]"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span className={isMobile ? "inline" : "hidden sm:inline"}>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setSidebarTab((cur) => (cur === "files" ? null : "files"))}
              title="Project Files (images, .bib, .tex, .sty, .csv, code, .pdf)"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${
                sidebarTab === "files"
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#DCE5E6] bg-white text-[#57534E] hover:border-[#0F766E]"
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Files</span>
              {projectFiles.length > 0 && (
                <span className="rounded-full bg-[#0F766E]/12 px-1.5 py-0.2 font-mono-code text-[10px] font-bold text-[#0F766E]">
                  {projectFiles.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSidebarTab((cur) => (cur === "outline" ? null : "outline"))}
              title="Toggle Document Outline"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${
                sidebarTab === "outline"
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#DCE5E6] bg-white text-[#57534E] hover:border-[#0F766E]"
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Outline</span>
            </button>

            <button
              type="button"
              onClick={() => setPackagesOpen((v) => !v)}
              title="LaTeX CTAN Packages (auto-downloaded on \\usepackage)"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${
                packagesOpen
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : missingPackages.length > 0
                  ? "border-[#F59E0B] bg-[#FFFBEB] text-[#B45309]"
                  : "border-[#DCE5E6] bg-white text-[#57534E] hover:border-[#0F766E]"
              }`}
            >
              {downloadingPackages.length > 0 ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
              ) : (
                <Package className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">Packages</span>
              {packageEntries.length > 0 && (
                <span className="rounded-full bg-[#0F766E]/12 px-1.5 py-0.2 font-mono-code text-[10px] font-bold text-[#0F766E]">
                  {packageEntries.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => (findOpen ? setFindOpen(false) : openFindBar(false))}
              title="Find & Replace (Ctrl+F)"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${
                findOpen
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#DCE5E6] bg-white text-[#57534E] hover:border-[#0F766E]"
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Find</span>
            </button>

            {!isMobile && (
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                title="Import .tex file"
                className="inline-flex items-center gap-1 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-xs font-semibold text-[#115E59] hover:border-[#0F766E]"
              >
                <Upload className="h-3.5 w-3.5 text-[#0F766E]" />
                <span className="hidden sm:inline">{t("common.import")}</span>
              </button>
            )}

            {onOpenManual && !isMobile && (
              <button
                type="button"
                onClick={onOpenManual}
                title="Open MoonLaTeX User Guide"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 text-xs font-semibold text-[#57534E] hover:border-[#0F766E] hover:text-[#0F766E]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">{t("suite.guide")}</span>
              </button>
            )}

            {!isMobile && (
              <button
                type="button"
                onClick={() => void handleExportPdf(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#B81D24]"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" />
                <span className="hidden xl:inline">{t("editor.openInPdf")}</span>
              </button>
            )}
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
          {ribbonTab === "file" && (
            <>
              <button
                type="button"
                disabled={isSaving || uploadingAssets}
                onClick={() => void handleSaveProject()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-2.5 py-1 font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" /> {savedPulse ? "Saved" : t("common.save")}
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E] bg-white px-2.5 py-1 font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
              >
                <Upload className="h-3.5 w-3.5" /> Import .tex / .zip
              </button>
              <button
                type="button"
                onClick={() => projectFileUploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 font-semibold text-[#115E59] hover:border-[#0F766E]"
              >
                <Paperclip className="h-3.5 w-3.5" /> Add Project Files
              </button>
              <button
                type="button"
                onClick={() => {
                  cleanupProjectFileBlobs(dataRef.current.files ?? []);
                  selectEditorFile(null);
                  const blank = createBlankLatexData();
                  dataRef.current = blank;
                  setAssetUrls({});
                  onChange(blank, "Blank · LaTeX");
                  onRename("Untitled.tex");
                  flash("Started a blank LaTeX document");
                }}
                className="rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 font-semibold text-[#475569] hover:border-[#0F766E]"
              >
                Blank .tex
              </button>
              <div className="mx-1 h-5 w-px bg-[#DCE5E6]" />
              <select
                defaultValue=""
                aria-label="Load LaTeX starter template"
                onChange={(e) => {
                  const id = e.target.value;
                  e.target.value = "";
                  const tpl = LATEX_TEMPLATES.find((item) => item.id === id);
                  if (!tpl) return;
                  selectEditorFile(null);
                  onChange(
                    {
                      ...data,
                      source: tpl.source,
                      templateId: tpl.id,
                      paperSize: tpl.paperSize,
                      theme: tpl.theme,
                    },
                    `${tpl.category} · LaTeX`
                  );
                  onRename(`${tpl.name}.tex`);
                  flash(`Loaded "${tpl.name}" template`);
                }}
                className="max-w-[230px] rounded-lg border border-[#DCE5E6] bg-[#F4F8F8] px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] outline-none focus:border-[#0F766E]"
              >
                <option value="" disabled>
                  Load LaTeX Template...
                </option>
                {LATEX_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.category})
                  </option>
                ))}
              </select>
              <div className="mx-1 h-5 w-px bg-[#DCE5E6]" />
              <button
                type="button"
                onClick={handleExportTex}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 font-semibold hover:border-[#0F766E]"
              >
                <Download className="h-3.5 w-3.5" /> Export .tex
              </button>
              <button
                type="button"
                onClick={() => void handleExportProjectZip()}
                title="Download main .tex and all attached project files as a ZIP archive"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 font-semibold hover:border-[#0F766E]"
              >
                <Archive className="h-3.5 w-3.5" /> Export .zip
              </button>
              <button
                type="button"
                onClick={handleExportHtml}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 font-semibold hover:border-[#0F766E]"
              >
                <FileCode2 className="h-3.5 w-3.5" /> Export HTML
              </button>
              <button
                type="button"
                onClick={() => void handleExportPdf(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 font-semibold hover:border-[#0F766E]"
              >
                <FileText className="h-3.5 w-3.5" /> Download PDF
              </button>
            </>
          )}

          {ribbonTab === "insert" && (
            <>
              <button
                type="button"
                onClick={() => imageUploadInputRef.current?.click()}
                title="Upload image (PNG, JPG, WebP, SVG, GIF, or PDF) and insert \\includegraphics figure"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#115E59]"
              >
                <ImagePlus className="h-3.5 w-3.5" /> Image
              </button>
              <button
                type="button"
                onClick={() => projectFileUploadInputRef.current?.click()}
                title="Attach any file (.bib, .tex, .sty, .csv, code, .pdf, images) to this LaTeX project"
                className="inline-flex items-center gap-1 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-semibold text-[#115E59] transition hover:border-[#0F766E] hover:bg-[#CCFBF1]"
              >
                <Paperclip className="h-3.5 w-3.5" /> Attach File
              </button>
              <div className="mx-1 h-5 w-px bg-[#DCE5E6]" />
              <button
                type="button"
                onClick={() => insertAtCursor("", ["\\textbf{", "}"])}
                title="Bold (Ctrl+B)"
                className="rounded-md border border-[#DCE5E6] bg-[#F8FAFC] px-2 py-1 font-bold text-[#0F172A] hover:border-[#0F766E]"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor("", ["\\textit{", "}"])}
                title="Italic (Ctrl+I)"
                className="rounded-md border border-[#DCE5E6] bg-[#F8FAFC] px-2 py-1 italic font-semibold text-[#0F172A] hover:border-[#0F766E]"
              >
                I
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor("", ["\\texttt{", "}"])}
                title="Monospace"
                className="rounded-md border border-[#DCE5E6] bg-[#F8FAFC] px-2 py-1 font-mono-code text-[11px] font-semibold text-[#0F172A] hover:border-[#0F766E]"
              >
                tt
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor("", ["$", "$"])}
                title="Inline Math (Ctrl+M)"
                className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-2 py-1 font-mono-code text-[11px] font-bold text-[#0F766E] hover:bg-[#CCFBF1]"
              >
                $x$
              </button>
              <div className="mx-1 h-5 w-px bg-[#DCE5E6]" />
              {(isBeamerDoc ? BEAMER_INSERT_SNIPPETS : INSERT_SNIPPETS).map((sn) => (
                <button
                  key={sn.label}
                  type="button"
                  onClick={() =>
                    sn.label === "New Page" || sn.label === "New Slide"
                      ? handleOpenNewPage()
                      : insertAtCursor(sn.code)
                  }
                  className="rounded-lg border border-[#DCE5E6] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#1E293B] transition hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                >
                  + {sn.label}
                </button>
              ))}
            </>
          )}

          {ribbonTab === "math" && (
            <div className="flex flex-wrap items-center gap-1">
              {MATH_QUICK_BUTTONS.map((btn) => (
                <button
                  key={btn.title}
                  type="button"
                  title={`${btn.title}: ${btn.snippet}`}
                  onClick={() => insertAtCursor(btn.snippet)}
                  className="min-w-[28px] rounded-md border border-[#DCE5E6] bg-[#F8FAFC] px-2 py-1 font-serif text-xs font-semibold text-[#0F172A] transition hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}

          {ribbonTab === "page" && (
            <>
              <span className="font-semibold text-[#64748B]">Paper:</span>
              {(["letter", "a4"] as const).map((ps) => (
                <button
                  key={ps}
                  type="button"
                  onClick={() => updateData({ paperSize: ps })}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase ${
                    data.paperSize === ps
                      ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                      : "border-[#DCE5E6] bg-white text-[#475569]"
                  }`}
                >
                  {ps === "letter" ? "US Letter" : "A4"}
                </button>
              ))}
              <div className="mx-1 h-5 w-px bg-[#DCE5E6]" />
              <span className="font-semibold text-[#64748B]">Typography:</span>
              {(
                [
                  { id: "classic", label: "Classic TeX" },
                  { id: "academic-serif", label: "Book Serif" },
                  { id: "modern", label: "Modern Sans" },
                ] as const
              ).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => updateData({ theme: th.id })}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    data.theme === th.id
                      ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                      : "border-[#DCE5E6] bg-white text-[#475569]"
                  }`}
                >
                  {th.label}
                </button>
              ))}
              <div className="mx-1 h-5 w-px bg-[#DCE5E6]" />
              <span className="font-semibold text-[#64748B]">Scale:</span>
              {(["compact", "normal", "large"] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => updateData({ fontScale: sc })}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold capitalize ${
                    data.fontScale === sc
                      ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                      : "border-[#DCE5E6] bg-white text-[#475569]"
                  }`}
                >
                  {sc}
                </button>
              ))}
              <div className="mx-1 h-5 w-px bg-[#DCE5E6]" />
              <button
                type="button"
                onClick={() => updateData({ wordWrap: !(data.wordWrap ?? true) })}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  (data.wordWrap ?? true)
                    ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                    : "border-[#DCE5E6] bg-white text-[#475569]"
                }`}
              >
                <WrapText className="h-3.5 w-3.5" /> Wrap
              </button>
            </>
          )}
        </div>

        {/* Live Find & Replace Bar */}
        {findOpen && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#EEF3F4] bg-[#F8FAFB] px-4 py-2 text-xs">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                ref={findInputRef}
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    stepFindMatch(e.shiftKey ? -1 : 1);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    focusActiveMatchInEditor(true);
                  }
                }}
                placeholder={`Find in ${activeProjectFile ? activeProjectFile.path : fileName}...`}
                className="w-56 rounded-lg border border-[#CBD9DC] bg-white py-1 pr-6 pl-8 text-xs text-[#0F172A] outline-none focus:border-[#0F766E]"
              />
              {findQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setFindQuery("");
                    findInputRef.current?.focus();
                  }}
                  title="Clear search"
                  className="absolute right-1.5 rounded p-0.5 text-[#94A3B8] hover:text-[#0F172A]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Search mode toggles: Match Case, Whole Word, Regex */}
            <div className="flex items-center gap-0.5 rounded-lg border border-[#DCE5E6] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setFindCaseSensitive((v) => !v)}
                title="Match Case"
                className={`rounded px-1.5 py-0.5 font-mono-code text-[10.5px] font-bold transition ${
                  findCaseSensitive
                    ? "bg-[#0F766E] text-white"
                    : "text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                }`}
              >
                Aa
              </button>
              <button
                type="button"
                onClick={() => setFindWholeWord((v) => !v)}
                title="Match Whole Word"
                className={`rounded px-1.5 py-0.5 font-mono-code text-[10.5px] font-bold transition ${
                  findWholeWord
                    ? "bg-[#0F766E] text-white"
                    : "text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                }`}
              >
                \b
              </button>
              <button
                type="button"
                onClick={() => setFindUseRegex((v) => !v)}
                title="Use Regular Expression"
                className={`rounded px-1.5 py-0.5 font-mono-code text-[10.5px] font-bold transition ${
                  findUseRegex
                    ? "bg-[#0F766E] text-white"
                    : "text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                }`}
              >
                .*
              </button>
            </div>

            {/* Match Counter + Previous / Next Navigation */}
            <div className="flex items-center gap-1">
              <span
                className={`min-w-[68px] text-center font-mono-code text-[11px] font-semibold ${
                  findResult.error
                    ? "text-[#DC2626]"
                    : findQuery && findResult.matches.length === 0
                    ? "text-[#B45309]"
                    : "text-[#475569]"
                }`}
              >
                {findResult.error
                  ? findResult.error
                  : !findQuery
                  ? "0 / 0"
                  : findResult.matches.length === 0
                  ? "No results"
                  : `${safeMatchIndex + 1} / ${findResult.matches.length}`}
              </span>
              <button
                type="button"
                disabled={findResult.matches.length === 0}
                onClick={() => stepFindMatch(-1)}
                title="Previous match (Shift+Enter)"
                className="rounded-md border border-[#DCE5E6] bg-white p-1 text-[#334155] transition hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-40"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={findResult.matches.length === 0}
                onClick={() => stepFindMatch(1)}
                title="Next match (Enter)"
                className="rounded-md border border-[#DCE5E6] bg-white p-1 text-[#334155] transition hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-40"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mx-0.5 h-5 w-px bg-[#DCE5E6]" />

            <div className="relative flex items-center">
              <Replace className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                ref={replaceInputRef}
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    handleReplaceAll();
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    handleReplaceCurrent();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    focusActiveMatchInEditor(true);
                  }
                }}
                placeholder="Replace with..."
                className="w-44 rounded-lg border border-[#CBD9DC] bg-white py-1 pr-2.5 pl-8 text-xs text-[#0F172A] outline-none focus:border-[#0F766E]"
              />
            </div>

            <button
              type="button"
              disabled={findResult.matches.length === 0 || isInspectingBinaryAsset}
              onClick={handleReplaceCurrent}
              title="Replace current match (Enter)"
              className="rounded-lg border border-[#0F766E] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F766E] transition hover:bg-[#F0FDFA] disabled:opacity-40"
            >
              Replace
            </button>
            <button
              type="button"
              disabled={findResult.matches.length === 0 || isInspectingBinaryAsset}
              onClick={handleReplaceAll}
              title="Replace all matches (Ctrl+Enter)"
              className="rounded-lg bg-[#0F766E] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#115E59] disabled:opacity-40"
            >
              Replace All
            </button>

            <button
              type="button"
              onClick={() => focusActiveMatchInEditor(true)}
              title="Close (Esc)"
              className="ml-auto rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {dragOver && (
          <div className="pointer-events-none absolute inset-4 z-40 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#0F766E] bg-[#F0FDFA]/92 text-center backdrop-blur-xs">
            <Upload className="h-8 w-8 text-[#0F766E]" />
            <div className="mt-2 text-sm font-bold text-[#115E59]">
              Drop images, .bib, .tex, .sty, .csv, .pdf, code, or .zip project
            </div>
            <div className="mt-1 text-xs text-[#475569]">
              Images are automatically attached &amp; inserted as figures
            </div>
          </div>
        )}

        {/* Collapsible Project Files & Document Outline Sidebar */}
        {sidebarTab && (
          <>
            {isMobile && (
              <div
                onClick={() => setSidebarTab(null)}
                className="absolute inset-0 z-30 bg-[#0F172A]/35 backdrop-blur-[1px]"
              />
            )}
            <aside
              className={
                isMobile
                  ? "absolute inset-y-0 left-0 z-40 flex w-[84vw] max-w-[300px] flex-col border-r border-[#DCE5E6] bg-white shadow-2xl"
                  : "flex w-60 shrink-0 flex-col border-r border-[#DCE5E6] bg-white"
              }
            >
            {/* Sidebar Mode Switcher */}
            <div className="flex items-center gap-1 border-b border-[#EEF3F4] bg-[#F8FAFB] p-1.5">
              <button
                type="button"
                onClick={() => setSidebarTab("files")}
                className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold transition ${
                  sidebarTab === "files"
                    ? "bg-white text-[#0F766E] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <FolderOpen className="h-3 w-3" />
                <span>Files</span>
                <span className="rounded-full bg-[#0F766E]/10 px-1.5 font-mono-code text-[9.5px] text-[#0F766E]">
                  {projectFiles.length + 1}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab("outline")}
                className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold transition ${
                  sidebarTab === "outline"
                    ? "bg-white text-[#0F766E] shadow-2xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <ListTree className="h-3 w-3" />
                <span>Outline</span>
              </button>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setSidebarTab(null)}
                  className="rounded-md p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                  aria-label="Close panel"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {sidebarTab === "files" ? (
              <>
                <div className="flex items-center gap-1.5 border-b border-[#EEF3F4] px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => projectFileUploadInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0F766E] px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-[#115E59]"
                    title="Upload images, .bib, .tex, .sty, .csv, code, .pdf, or any file"
                  >
                    <Upload className="h-3 w-3" /> Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => imageUploadInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2 py-1 text-[11px] font-semibold text-[#115E59] transition hover:border-[#0F766E]"
                    title="Upload & insert an image"
                  >
                    <ImagePlus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewFileOpen((v) => !v)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      newFileOpen
                        ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                        : "border-[#DCE5E6] bg-white text-[#475569] hover:border-[#0F766E]"
                    }`}
                    title="Create a new .tex, .bib, .sty, .csv, or text file"
                  >
                    <Plus className="h-3 w-3" /> New
                  </button>
                </div>

                {newFileOpen && (
                  <div className="border-b border-[#EEF3F4] bg-[#F8FAFC] p-2.5 text-[11px]">
                    <div className="mb-1.5 flex flex-wrap gap-1">
                      {NEW_PROJECT_FILE_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.ext}
                          type="button"
                          onClick={() => setNewFilePath(tpl.defaultPath)}
                          className="rounded border border-[#CBD9DC] bg-white px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#334155] hover:border-[#0F766E] hover:text-[#0F766E]"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        value={newFilePath}
                        onChange={(e) => setNewFilePath(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleCreateNewProjectFile();
                          if (e.key === "Escape") setNewFileOpen(false);
                        }}
                        placeholder="e.g. sections/intro.tex"
                        className="min-w-0 flex-1 rounded-md border border-[#CBD9DC] bg-white px-2 py-1 font-mono-code text-[11px] text-[#0F172A] outline-none focus:border-[#0F766E]"
                      />
                      <button
                        type="button"
                        onClick={handleCreateNewProjectFile}
                        className="rounded-md bg-[#0F766E] p-1 text-white hover:bg-[#115E59]"
                        title="Create file"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex-1 space-y-1 overflow-y-auto p-2">
                  {/* Main .tex Entry */}
                  <button
                    type="button"
                    onClick={() => selectEditorFile(null)}
                    className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition ${
                      activeFileId === null
                        ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F172A] shadow-2xs"
                        : "border-transparent text-[#334155] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0F766E] text-white">
                      <Sigma className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono-code text-[11.5px] font-bold">
                        {fileName}
                      </div>
                      <div className="text-[10px] text-[#64748B]">Main document</div>
                    </div>
                    <span className="rounded bg-[#0F766E]/12 px-1 py-0.5 font-mono-code text-[9px] font-bold text-[#0F766E]">
                      MAIN
                    </span>
                  </button>

                  {/* Attached Project Files */}
                  {projectFiles.length === 0 ? (
                    <div className="mt-2 rounded-xl border border-dashed border-[#CBD9DC] bg-[#F8FAFC] p-3 text-center text-[11px] text-[#64748B]">
                      <div className="font-semibold text-[#334155]">No extra files yet</div>
                      <p className="mt-1 leading-relaxed">
                        Attach images (PNG, JPG, SVG, WebP),{" "}
                        <code className="font-mono-code text-[#0F766E]">.bib</code>,{" "}
                        <code className="font-mono-code text-[#0F766E]">.tex</code>,{" "}
                        <code className="font-mono-code text-[#0F766E]">.sty</code>,{" "}
                        <code className="font-mono-code text-[#0F766E]">.csv</code>, code, or{" "}
                        <code className="font-mono-code text-[#0F766E]">.pdf</code> files — or paste/drop an image anywhere.
                      </p>
                      <button
                        type="button"
                        onClick={() => imageUploadInputRef.current?.click()}
                        className="mt-2.5 inline-flex items-center gap-1 rounded-lg border border-[#99F6E4] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
                      >
                        <ImagePlus className="h-3.5 w-3.5" /> Add Image
                      </button>
                    </div>
                  ) : (
                    projectFiles.map((pf) => {
                      const isSelected = activeFileId === pf.id;
                      const thumbUrl =
                        sanitizeDisplayImageDataUrl(
                          assetUrls[pf.id] ||
                            (pf.blobKey ? assetUrls[pf.blobKey] : "") ||
                            pf.dataUrl
                        ) || "";
                      const slashIdx = pf.path.lastIndexOf("/");
                      const folderPart = slashIdx >= 0 ? pf.path.slice(0, slashIdx + 1) : "";
                      const basePart = slashIdx >= 0 ? pf.path.slice(slashIdx + 1) : pf.path;
                      const isRenaming = renamingFileId === pf.id;

                      return (
                        <div
                          key={pf.id}
                          className={`group rounded-lg border p-1.5 transition ${
                            isSelected
                              ? "border-[#0F766E] bg-[#F0FDFA]"
                              : "border-transparent hover:border-[#E2E8F0] hover:bg-[#F8FAFC]"
                          }`}
                        >
                          {isRenaming ? (
                            <div className="flex items-center gap-1">
                              <input
                                autoFocus
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleCommitRenameProjectFile(pf);
                                  if (e.key === "Escape") setRenamingFileId(null);
                                }}
                                onBlur={() => handleCommitRenameProjectFile(pf)}
                                className="min-w-0 flex-1 rounded border border-[#0F766E] bg-white px-1.5 py-0.5 font-mono-code text-[11px] text-[#0F172A] outline-none"
                              />
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => selectEditorFile(pf.id)}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                              >
                                {pf.kind === "image" && thumbUrl ? (
                                  <img
                                    src={thumbUrl}
                                    alt={pf.path}
                                    className="h-7 w-7 shrink-0 rounded border border-[#DCE5E6] bg-white object-cover"
                                  />
                                ) : (
                                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#E2E8F0] bg-white">
                                    {renderProjectFileIcon(pf.kind)}
                                  </span>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div
                                    className="truncate font-mono-code text-[11px] font-semibold text-[#0F172A]"
                                    title={pf.path}
                                  >
                                    {folderPart && (
                                      <span className="font-normal text-[#94A3B8]">
                                        {folderPart}
                                      </span>
                                    )}
                                    {basePart}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[9.5px] text-[#64748B]">
                                    <span>{formatBytesShort(pf.size)}</span>
                                    {pf.width && pf.height && (
                                      <span>
                                        · {pf.width}×{pf.height}
                                      </span>
                                    )}
                                    {pf.pageCount && (
                                      <span>
                                        · {pf.pageCount}p
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            </div>
                          )}

                          {!isRenaming && (
                            <div className="mt-1 flex items-center justify-end gap-0.5 opacity-85 group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => insertProjectFileIntoMain(pf)}
                                title={`Insert reference to ${pf.path} in main .tex`}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E] hover:bg-[#CCFBF1]"
                              >
                                <Plus className="h-2.5 w-2.5" /> Insert
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingFileId(pf.id);
                                  setRenameDraft(pf.path);
                                }}
                                title="Rename / move path"
                                className="rounded p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                              >
                                <Pencil className="h-2.5 w-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDownloadProjectFile(pf)}
                                title="Download file"
                                className="rounded p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                              >
                                <Download className="h-2.5 w-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteProjectFile(pf)}
                                title="Remove file from project"
                                className="rounded p-1 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="border-t border-[#EEF3F4] bg-[#F8FAFB] px-2.5 py-2 text-[10px] text-[#64748B]">
                  Tip: Use <code className="font-mono-code text-[#0F766E]">\includegraphics</code>,{" "}
                  <code className="font-mono-code text-[#0F766E]">\input</code>,{" "}
                  <code className="font-mono-code text-[#0F766E]">\bibliography</code>, or paste an image with{" "}
                  <kbd className="rounded bg-white px-1 ring-1 ring-[#DCE5E6]">Ctrl+V</kbd>.
                </div>
              </>
            ) : (
              <>
                <div className="border-b border-[#EEF3F4] px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  Document Outline ({compiled.outline.length})
                </div>
                <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
                  {compiled.outline.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#DCE5E6] bg-[#F8FAFC] p-3 text-[11px] text-[#64748B]">
                      Add <code className="font-mono-code text-[#0F766E]">\section&#123;...&#125;</code> headings to build a live outline.
                    </div>
                  ) : (
                    compiled.outline.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => jumpToLine(item.line, item.id)}
                        className={`flex w-full items-baseline gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-[#F0FDFA] hover:text-[#0F766E] ${
                          item.level === 2 ? "pl-5" : item.level === 3 ? "pl-8" : "font-semibold text-[#0F172A]"
                        }`}
                      >
                        {item.number && (
                          <span className="shrink-0 font-mono-code text-[10px] font-bold text-[#0F766E]">
                            {item.number}
                          </span>
                        )}
                        <span className="truncate">{item.title}</span>
                      </button>
                    ))
                  )}
                </div>
                <div className="border-t border-[#EEF3F4] p-2.5">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Starter Templates
                  </div>
                  <div className="space-y-1">
                    {LATEX_TEMPLATES.slice(0, 5).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          selectEditorFile(null);
                          onChange(
                            {
                              ...data,
                              source: tpl.source,
                              templateId: tpl.id,
                              paperSize: tpl.paperSize,
                              theme: tpl.theme,
                            },
                            `${tpl.category} · LaTeX`
                          );
                          onRename(`${tpl.name}.tex`);
                          flash(`Loaded "${tpl.name}"`);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg border px-2 py-1 text-left text-[11px] font-medium transition ${
                          data.templateId === tpl.id
                            ? "border-[#0F766E] bg-[#F0FDFA] text-[#115E59]"
                            : "border-[#E6EEEE] bg-[#F8FAFB] text-[#334155] hover:border-[#0F766E]"
                        }`}
                      >
                        <span className="truncate">{tpl.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </aside>
          </>
        )}

        {/* Code Editor / Binary Asset Inspector Pane */}
        {(viewMode === "code" || viewMode === "split") && (
          <div
            className={`flex min-w-0 flex-1 flex-col bg-[#0F172A] text-[#E2E8F0] ${
              viewMode === "split" ? "border-r border-[#1E293B]" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#1E293B] bg-[#131D31] px-3 py-1.5 text-[11px] text-[#94A3B8]">
              <div className="flex min-w-0 items-center gap-2">
                {activeProjectFile ? (
                  <>
                    <button
                      type="button"
                      onClick={() => selectEditorFile(null)}
                      className="inline-flex shrink-0 items-center gap-1 rounded bg-[#1E293B] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1] transition hover:bg-[#334155] hover:text-white"
                      title={`Return to ${fileName}`}
                    >
                      <ArrowLeft className="h-3 w-3" /> Main
                    </button>
                    <span className="truncate font-mono-code font-semibold text-[#5EEAD4]">
                      {activeProjectFile.path}
                    </span>
                    <span className="hidden shrink-0 rounded bg-[#1E293B] px-1.5 py-0.5 font-mono-code text-[9.5px] uppercase text-[#94A3B8] sm:inline">
                      {activeProjectFile.kind}
                    </span>
                  </>
                ) : (
                  <span className="truncate font-mono-code font-semibold text-[#5EEAD4]">
                    {fileName} · {lineCount} lines
                  </span>
                )}
              </div>

              {!isInspectingBinaryAsset && (
                <div className="flex shrink-0 items-center gap-2">
                  {activeProjectFile && (
                    <button
                      type="button"
                      onClick={() => insertProjectFileIntoMain(activeProjectFile)}
                      className="inline-flex items-center gap-1 rounded bg-[#134E4A] px-1.5 py-0.5 text-[10px] font-semibold text-[#5EEAD4] hover:bg-[#0F766E] hover:text-white"
                      title={`Insert reference to ${activeProjectFile.path} in ${fileName}`}
                    >
                      <Plus className="h-3 w-3" /> Insert in main
                    </button>
                  )}
                  {activePrediction && (
                    <span className="hidden items-center gap-1 rounded bg-[#1E293B] px-1.5 py-0.5 font-mono-code text-[10px] text-[#5EEAD4] sm:inline-flex">
                      Tab ↹ {activePrediction.label}
                    </span>
                  )}
                  {autocompleteAllowedInActiveFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setAutocompleteEnabled((v) => !v);
                        setDismissedKey(null);
                      }}
                      title="Toggle VS Code-style Tab autocomplete predictions"
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                        autocompleteEnabled
                          ? "bg-[#134E4A]/70 text-[#5EEAD4] hover:bg-[#134E4A]"
                          : "bg-[#1E293B] text-[#64748B] hover:text-[#CBD5E1]"
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Tab Predict</span>
                    </button>
                  )}
                  <span className="font-mono-code">Ln {cursorLine}</span>
                </div>
              )}
            </div>

            {isInspectingBinaryAsset && activeProjectFile ? (
              <div className="flex flex-1 flex-col overflow-y-auto bg-[#0F172A] p-5 text-[#E2E8F0]">
                {/* Preview Stage */}
                <div className="flex min-h-[220px] flex-1 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B1120] p-4">
                  {activeAssetPreviewUrl ? (
                    <img
                      src={activeAssetPreviewUrl}
                      alt={activeProjectFile.path}
                      className="max-h-[380px] max-w-full rounded border border-[#334155] bg-white object-contain shadow-lg"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-center text-[#94A3B8]">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#334155] bg-[#131D31]">
                        {renderProjectFileIcon(activeProjectFile.kind)}
                      </div>
                      <div className="font-mono-code text-xs font-semibold text-white">
                        {activeProjectFile.path}
                      </div>
                      <div className="text-[11px]">
                        {activeProjectFile.mimeType} · {formatBytesShort(activeProjectFile.size)}
                      </div>
                    </div>
                  )}
                </div>

                {/* Metadata & Quick Insert Panel */}
                <div className="mt-4 space-y-3 rounded-xl border border-[#1E293B] bg-[#131D31] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-mono-code text-xs font-bold text-white">
                        {activeProjectFile.path}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                        {activeProjectFile.mimeType} · {formatBytesShort(activeProjectFile.size)}
                        {activeProjectFile.width && activeProjectFile.height
                          ? ` · ${activeProjectFile.width} × ${activeProjectFile.height} px`
                          : ""}
                        {activeProjectFile.pageCount
                          ? ` · ${activeProjectFile.pageCount} page${
                              activeProjectFile.pageCount === 1 ? "" : "s"
                            }`
                          : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDownloadProjectFile(activeProjectFile)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#334155] bg-[#1E293B] px-2.5 py-1 text-[11px] font-semibold text-[#E2E8F0] hover:border-[#5EEAD4]"
                      >
                        <Download className="h-3 w-3" /> Download
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProjectFile(activeProjectFile)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#7F1D1D] bg-[#450A0A]/50 px-2.5 py-1 text-[11px] font-semibold text-[#FCA5A5] hover:bg-[#7F1D1D]"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                  </div>

                  {(activeProjectFile.kind === "image" || activeProjectFile.kind === "pdf") && (
                    <div className="space-y-2.5 border-t border-[#1E293B] pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[#94A3B8]">Width:</span>
                        {[
                          { label: "40%", val: "0.4\\textwidth" },
                          { label: "60%", val: "0.6\\textwidth" },
                          { label: "80%", val: "0.8\\textwidth" },
                          { label: "100%", val: "\\textwidth" },
                        ].map((w) => (
                          <button
                            key={w.label}
                            type="button"
                            onClick={() => setAssetInsertWidth(w.val)}
                            className={`rounded-md border px-2 py-0.5 font-mono-code text-[10.5px] font-semibold transition ${
                              assetInsertWidth === w.val
                                ? "border-[#5EEAD4] bg-[#134E4A] text-[#5EEAD4]"
                                : "border-[#334155] bg-[#0F172A] text-[#CBD5E1] hover:border-[#5EEAD4]"
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                        <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#CBD5E1]">
                          <input
                            type="checkbox"
                            checked={assetWrapFigure}
                            onChange={(e) => setAssetWrapFigure(e.target.checked)}
                            className="accent-[#0F766E]"
                          />
                          Figure + Caption
                        </label>
                      </div>

                      {assetWrapFigure && (
                        <input
                          value={assetInsertCaption}
                          onChange={(e) => setAssetInsertCaption(e.target.value)}
                          placeholder="Figure caption..."
                          className="w-full rounded-lg border border-[#334155] bg-[#0F172A] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#5EEAD4]"
                        />
                      )}
                    </div>
                  )}

                  <pre className="overflow-x-auto rounded-lg border border-[#1E293B] bg-[#0B1120] p-2.5 font-mono-code text-[11px] leading-relaxed text-[#5EEAD4]">
                    {activeAssetSnippetPreview}
                  </pre>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        insertProjectFileIntoMain(activeProjectFile, {
                          width: assetInsertWidth,
                          caption: assetInsertCaption,
                          wrapInFigure: assetWrapFigure,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#14B8A6]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Insert into {fileName}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(activeAssetSnippetPreview);
                        flash("Copied LaTeX snippet to clipboard");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#334155] bg-[#1E293B] px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:border-[#5EEAD4]"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy Snippet
                    </button>
                    <button
                      type="button"
                      onClick={() => selectEditorFile(null)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#94A3B8] hover:text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" /> Back to {fileName}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
            <div className="relative flex min-h-0 flex-1 overflow-hidden">
              {(data.showLineNumbers ?? true) && (
                <div
                  ref={gutterRef}
                  aria-hidden="true"
                  className="w-11 shrink-0 select-none overflow-hidden border-r border-[#1E293B] bg-[#0B1120] py-3 pr-2 text-right font-mono-code text-[12px] leading-[21px] text-[#475569]"
                >
                  {Array.from({ length: lineCount }).map((_, idx) => (
                    <div
                      key={idx}
                      className={idx + 1 === cursorLine ? "font-bold text-[#5EEAD4]" : ""}
                    >
                      {idx + 1}
                    </div>
                  ))}
                </div>
              )}

              <div ref={editorWrapRef} className="relative min-w-0 flex-1 overflow-hidden">
                {/* Synchronized inline ghost-text mirror overlay */}
                <div
                  ref={mirrorRef}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-0 overflow-hidden px-3.5 py-3 font-mono-code text-[13px] leading-[21px] ${
                    (data.wordWrap ?? true)
                      ? "whitespace-pre-wrap break-words"
                      : "whitespace-pre"
                  }`}
                  style={{
                    width: textareaClientWidth ? `${textareaClientWidth}px` : "100%",
                    tabSize: 2,
                  }}
                >
                  {renderMirrorSlice(0, caret.start)}
                  <span ref={caretAnchorRef} className="inline-block w-0 align-baseline">&#8203;</span>
                  {ghostLayout.inlineText && (
                    <span className="text-[#64748B] opacity-85">{ghostLayout.inlineText}</span>
                  )}
                  {ghostLayout.inlineBadge && (
                    <span className="ml-1.5 inline-block rounded border border-[#334155] bg-[#1E293B]/90 px-1 py-0 text-[10px] leading-[16px] text-[#5EEAD4]">
                      {ghostLayout.inlineBadge} ⇥ Tab
                    </span>
                  )}
                  {renderMirrorSlice(caret.start, sourceText.length, "\n")}
                </div>

                <textarea
                  ref={textareaRef}
                  value={sourceText}
                  spellCheck={false}
                  wrap={(data.wordWrap ?? true) ? "soft" : "off"}
                  style={{ tabSize: 2 }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    const prevVal = sourceText;
                    const delta = nextVal.length - prevVal.length;
                    const newStart = e.target.selectionStart ?? nextVal.length;
                    if (tabStopsRef.current.length > 0 && delta !== 0) {
                      const editAnchor = Math.min(caret.start, newStart);
                      tabStopsRef.current = tabStopsRef.current
                        .map((s) => (s >= editAnchor ? s + delta : s))
                        .filter((s) => s > newStart && s <= nextVal.length);
                    }
                    setDismissedKey(null);
                    updateActiveText(nextVal);
                    setCaret({ start: newStart, end: e.target.selectionEnd ?? newStart });
                    setCursorLine(nextVal.slice(0, newStart).split(/\r?\n/).length);
                  }}
                  onKeyDown={handleEditorKeyDown}
                  onPaste={handleEditorPaste}
                  onClick={(e) => {
                    tabStopsRef.current = [];
                    syncCaretFromTextarea(e.currentTarget);
                  }}
                  onKeyUp={(e) => {
                    syncCaretFromTextarea(e.currentTarget);
                  }}
                  onSelect={(e) => {
                    syncCaretFromTextarea(e.currentTarget);
                  }}
                  onFocus={(e) => {
                    syncCaretFromTextarea(e.currentTarget);
                  }}
                  onScroll={(e) => {
                    const top = e.currentTarget.scrollTop;
                    const left = e.currentTarget.scrollLeft;
                    if (gutterRef.current) {
                      gutterRef.current.scrollTop = top;
                    }
                    if (mirrorRef.current) {
                      mirrorRef.current.scrollTop = top;
                      mirrorRef.current.scrollLeft = left;
                    }
                    setEditorScroll({ top, left });
                  }}
                  placeholder="Write LaTeX here... (type \ for Tab autocomplete)"
                  className={`relative z-10 h-full w-full resize-none bg-transparent px-3.5 py-3 font-mono-code text-[13px] leading-[21px] text-[#E2E8F0] caret-[#5EEAD4] outline-none placeholder:text-[#475569] ${
                    (data.wordWrap ?? true)
                      ? "whitespace-pre-wrap break-words overflow-y-auto"
                      : "whitespace-pre overflow-auto"
                  }`}
                />

                {/* VS Code-style Floating Suggestion Card */}
                {ghostLayout.showPopup && activePrediction && popupPos && (
                  <div
                    role="listbox"
                    aria-label="LaTeX autocomplete suggestions"
                    style={{
                      left: `${popupPos.left}px`,
                      top: popupPos.flipUp ? undefined : `${popupPos.top + 23}px`,
                      bottom: popupPos.flipUp ? `${popupPos.bottom}px` : undefined,
                    }}
                    className="absolute z-30 w-[292px] max-w-[calc(100%-16px)] overflow-hidden rounded-lg border border-[#334155] bg-[#131C2E]/96 shadow-2xl backdrop-blur-sm"
                  >
                    <div className="max-h-48 overflow-y-auto py-1">
                      {predictions.slice(0, 6).map((pred, idx) => {
                        const isSelected = idx === safePredIndex;
                        const badge = COMPLETION_KIND_BADGE[pred.kind];
                        return (
                          <button
                            key={pred.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              acceptPrediction(pred);
                            }}
                            onMouseEnter={() => setActivePredIndex(idx)}
                            className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[11.5px] transition ${
                              isSelected
                                ? "bg-[#0F766E]/35 text-white"
                                : "text-[#CBD5E1] hover:bg-[#1E293B]"
                            }`}
                          >
                            <span
                              className={`shrink-0 rounded px-1 py-0.5 font-mono-code text-[9px] font-bold tracking-wide ${badge.cls}`}
                            >
                              {badge.text}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-mono-code font-semibold">
                              {pred.label}
                            </span>
                            <span className="shrink-0 truncate text-[10px] text-[#94A3B8]">
                              {pred.detail}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {ghostLayout.showMultiLinePreview && (
                      <div className="border-t border-[#1E293B] bg-[#0B1120] px-2.5 py-1.5 font-mono-code text-[10.5px] leading-[15px] text-[#94A3B8]">
                        <pre className="m-0 max-h-20 overflow-hidden whitespace-pre-wrap">
                          {activePrediction.ghostText.trim()}
                        </pre>
                      </div>
                    )}

                    <div className="flex items-center justify-between border-t border-[#1E293B] bg-[#0F172A] px-2.5 py-1 text-[10px] text-[#64748B]">
                      <span>
                        <kbd className="rounded bg-[#1E293B] px-1 py-0.5 font-mono-code text-[#5EEAD4]">
                          Tab
                        </kbd>{" "}
                        accept
                        {predictions.length > 1 && (
                          <>
                            {" · "}
                            <kbd className="rounded bg-[#1E293B] px-1 py-0.5 font-mono-code text-[#CBD5E1]">
                              ↑↓
                            </kbd>{" "}
                            switch
                          </>
                        )}
                      </span>
                      <span>
                        <kbd className="rounded bg-[#1E293B] px-1 py-0.5 font-mono-code text-[#94A3B8]">
                          Esc
                        </kbd>
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
            )}
          </div>
        )}

        {/* Live Typeset Preview Pane */}
        {(viewMode === "preview" || viewMode === "split") && (
          <div className="flex min-w-0 flex-1 flex-col bg-[#E8EEF0]">
            <div className="flex items-center justify-between border-b border-[#D4DFE2] bg-[#F5F9FA] px-3 py-1.5 text-[11px] text-[#475569]">
              <span className="font-semibold text-[#0F172A]">
                {isBeamerDoc && beamerCfg ? (
                  <>
                    Beamer Slide Preview ({beamerCfg.aspectRatio.label}
                    {beamerCfg.theme !== "default" ? ` · ${beamerCfg.theme}` : ""} ·{" "}
                    {compiled.pages.length} {compiled.pages.length === 1 ? "slide" : "slides"})
                  </>
                ) : (
                  <>
                    Live Typeset Preview ({effectivePaperSize.toUpperCase()}
                    {isLandscape ? " Landscape" : ""} · {compiled.pages.length}{" "}
                    {compiled.pages.length === 1 ? "page" : "pages"})
                  </>
                )}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenNewPage}
                  title={isBeamerDoc ? "Add a new Beamer slide (\\begin{frame})" : "Open a new page (\\newpage)"}
                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD9DC] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#0F766E] transition hover:border-[#0F766E] hover:bg-[#F0FDFA]"
                >
                  <FilePlus2 className="h-3 w-3" />
                  <span className="hidden sm:inline">{isBeamerDoc ? "New Slide" : "New Page"}</span>
                </button>
                <div className="mx-0.5 h-3.5 w-px bg-[#CBD9DC]" />
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(70, z - 10))}
                  className="rounded p-0.5 hover:bg-white"
                  title="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center font-mono-code font-semibold">{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(150, z + 10))}
                  className="rounded p-0.5 hover:bg-white"
                  title="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div ref={previewScrollRef} className={`flex-1 overflow-auto ${isMobile ? "p-3" : "p-6"}`}>
              {(() => {
                const mobileFit = isMobile
                  ? Math.min(1, Math.max(0.36, (viewportWidth - 24) / paperWidthPx))
                  : 1;
                const effectiveScale = mobileFit * (zoom / 100);
                return (
              <div
                className="mx-auto space-y-7 pb-8 transition-transform"
                style={{
                  width: `${paperWidthPx}px`,
                  transformOrigin: isMobile ? "top left" : "top center",
                  transform:
                    Math.abs(effectiveScale - 1) > 0.005
                      ? `scale(${effectiveScale})`
                      : undefined,
                }}
              >
                {compiled.pages.map((page, pageIdx) => {
                  const totalPages = compiled.pages.length;
                  const hasCustomPageNum = !isBeamerDoc && page.pageNumber !== pageIdx + 1;
                  return (
                    <div key={`page-${pageIdx}`} className="space-y-1.5">
                      {(totalPages > 1 || isBeamerDoc) && (
                        <div className="flex items-center justify-between px-1 text-[10.5px] font-semibold text-[#64748B]">
                          <span>
                            {isBeamerDoc ? (
                              <>
                                Slide {pageIdx + 1} of {totalPages}
                                {page.slideTitle ? ` · ${page.slideTitle}` : ""}
                              </>
                            ) : (
                              <>
                                Page {page.pageNumber}
                                {hasCustomPageNum
                                  ? ` (Sheet ${pageIdx + 1} of ${totalPages})`
                                  : ` of ${totalPages}`}
                              </>
                            )}
                          </span>
                          {isBeamerDoc && page.slideSection && (
                            <span className="truncate font-normal text-[#94A3B8]">
                              {page.slideSection}
                            </span>
                          )}
                        </div>
                      )}
                      {page.html ? (
                        <article
                          dir="ltr"
                          className={`moon-latex-paper flex flex-col select-text rounded-md border border-[#D4DDE0] bg-white shadow-lg ${fontScaleClass} ${
                            compiled.pageLayout.parskip ? "latex-parskip" : ""
                          } ${isBeamerDoc ? "moon-latex-beamer-card" : ""}`}
                          style={{
                            ...(beamerCssVars as React.CSSProperties | undefined),
                            fontFamily: paperFontFamily,
                            minHeight: `${paperHeightPx}px`,
                            padding: isBeamerDoc ? "0" : compiled.pageLayout.paddingCss || "56px",
                            lineHeight: isBeamerDoc ? undefined : compiled.pageLayout.lineHeight,
                            backgroundColor:
                              isBeamerDoc && beamerCfg ? beamerCfg.palette.canvasBg : undefined,
                          }}
                        >
                          {!isBeamerDoc && compiled.pageLayout.header && (
                            <div className="latex-running-header">
                              <span className="text-left">{compiled.pageLayout.header.left || ""}</span>
                              <span className="text-center">{compiled.pageLayout.header.center || ""}</span>
                              <span className="text-right">{compiled.pageLayout.header.right || ""}</span>
                            </div>
                          )}
                          <div
                            className={isBeamerDoc ? "flex flex-1 flex-col" : "flex-1"}
                            dangerouslySetInnerHTML={{ __html: page.html }}
                          />
                          {!isBeamerDoc && compiled.pageLayout.footer && (
                            <div className="latex-running-footer">
                              <span className="text-left">{compiled.pageLayout.footer.left || ""}</span>
                              <span className="text-center">
                                {(compiled.pageLayout.footer.center || "").replace(
                                  /\\thepage\b/g,
                                  String(page.pageNumber)
                                )}
                              </span>
                              <span className="text-right">
                                {(compiled.pageLayout.footer.right || "").replace(
                                  /\\thepage\b/g,
                                  String(page.pageNumber)
                                )}
                              </span>
                            </div>
                          )}
                        </article>
                      ) : (
                        <article
                          dir="ltr"
                          className={`moon-latex-paper flex flex-col items-center justify-center rounded-md border border-[#D4DDE0] bg-white shadow-lg ${fontScaleClass}`}
                          style={{
                            fontFamily: paperFontFamily,
                            minHeight: `${paperHeightPx}px`,
                            padding: compiled.pageLayout.paddingCss || "56px",
                          }}
                        >
                          <div className="text-center text-sm italic text-[#94A3B8]">
                            {isBeamerDoc ? (
                              <>
                                Add{" "}
                                <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono-code text-xs not-italic text-[#0F766E]">
                                  \begin&#123;frame&#125;&#123;Slide Title&#125; ... \end&#123;frame&#125;
                                </code>{" "}
                                to create your first Beamer slide.
                              </>
                            ) : totalPages > 1 ? (
                              <>
                                Page {page.pageNumber} — continue writing after{" "}
                                <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono-code text-xs not-italic text-[#0F766E]">
                                  \newpage
                                </code>
                              </>
                            ) : (
                              "Start typing LaTeX to see your live typeset document."
                            )}
                          </div>
                        </article>
                      )}
                    </div>
                  );
                })}
              </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Collapsible CTAN Packages Auto-Loader Panel */}
        {packagesOpen && (
          <>
            {isMobile && (
              <div
                onClick={() => setPackagesOpen(false)}
                className="absolute inset-0 z-30 bg-[#0F172A]/35 backdrop-blur-[1px]"
              />
            )}
            <aside
              className={
                isMobile
                  ? "absolute inset-y-0 right-0 z-40 flex w-[86vw] max-w-[320px] flex-col border-l border-[#DCE5E6] bg-white shadow-2xl"
                  : "flex w-80 shrink-0 flex-col border-l border-[#DCE5E6] bg-white"
              }
            >
            <div className="flex items-center justify-between border-b border-[#EEF3F4] px-3 py-2">
              <div className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-[#0F766E]" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F172A]">
                  CTAN Auto-Packages
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPackagesOpen(false)}
                className="rounded p-0.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
              {/* Auto-detected packages in current document */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Active in Document ({packageEntries.length})
                  </span>
                  {downloadingPackages.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F766E]">
                      <Loader2 className="h-3 w-3 animate-spin" /> Downloading…
                    </span>
                  )}
                </div>

                {packageEntries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#DCE5E6] bg-[#F8FAFC] p-3 text-[11px] text-[#64748B]">
                    Add{" "}
                    <code className="font-mono-code text-[#0F766E]">
                      \usepackage&#123;physics&#125;
                    </code>{" "}
                    (or any CTAN package) to automatically download and cache it like Overleaf.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {packageEntries.map((pkg) => {
                      const p = pkg.payload;
                      const isExpanded = expandedStyPkg === pkg.name.toLowerCase();
                      const badge =
                        pkg.status === "downloading"
                          ? { text: "Downloading…", cls: "bg-[#F0FDFA] text-[#0F766E]" }
                          : pkg.status === "ready"
                          ? {
                              text: p?.version ? `CTAN v${p.version}` : "CTAN Ready",
                              cls: "bg-[#ECFDF5] text-[#047857]",
                            }
                          : pkg.status === "cached"
                          ? {
                              text: p?.version ? `Cached v${p.version}` : "Cached Offline",
                              cls: "bg-[#F0FDFA] text-[#0F766E]",
                            }
                          : pkg.status === "builtin"
                          ? { text: "Built-in", cls: "bg-[#EFF6FF] text-[#1D4ED8]" }
                          : pkg.status === "not-found"
                          ? { text: "Not Found", cls: "bg-[#FEF2F2] text-[#B91C1C]" }
                          : { text: "Offline", cls: "bg-[#FFFBEB] text-[#B45309]" };

                      const defCounts = [
                        p?.macros.length ? `${p.macros.length} macros` : "",
                        p?.mathOperators.length ? `${p.mathOperators.length} ops` : "",
                        p?.colors.length ? `${p.colors.length} colors` : "",
                        p?.commands.length ? `${p.commands.length} cmds` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ");

                      return (
                        <div
                          key={pkg.name.toLowerCase()}
                          className="rounded-xl border border-[#E2E8F0] bg-[#FAFDFD] p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => jumpToLine(pkg.line)}
                                  className="truncate font-mono-code text-xs font-bold text-[#0F172A] hover:text-[#0F766E]"
                                  title={`Jump to line ${pkg.line}`}
                                >
                                  {pkg.name}
                                </button>
                                {pkg.isDependency && (
                                  <span className="rounded bg-[#E2E8F0] px-1 py-0.2 text-[9px] font-semibold text-[#475569]">
                                    dep
                                  </span>
                                )}
                              </div>
                              {pkg.options.length > 0 && (
                                <div className="mt-0.5 truncate font-mono-code text-[10px] text-[#64748B]">
                                  [{pkg.options.join(", ")}]
                                </div>
                              )}
                            </div>

                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                            >
                              {pkg.status === "downloading" && (
                                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              )}
                              {badge.text}
                            </span>
                          </div>

                          {(p?.caption || pkg.error) && (
                            <p className="mt-1 text-[11px] leading-snug text-[#475569]">
                              {pkg.error || p?.caption}
                            </p>
                          )}

                          {defCounts && (
                            <div className="mt-1 font-mono-code text-[10px] text-[#0F766E]">
                              {defCounts}
                            </div>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px]">
                            <button
                              type="button"
                              onClick={() => void handleRefreshPackage(pkg.name)}
                              className="inline-flex items-center gap-1 font-semibold text-[#64748B] hover:text-[#0F766E]"
                              title="Re-download latest version from CTAN"
                            >
                              <RefreshCw className="h-2.5 w-2.5" /> Refresh
                            </button>
                            {p?.ctanUrl && (
                              <a
                                href={p.ctanUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-semibold text-[#0F766E] hover:underline"
                              >
                                CTAN <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                            {p?.styPreview && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStyPkg(isExpanded ? null : pkg.name.toLowerCase())
                                }
                                className="inline-flex items-center gap-0.5 font-semibold text-[#475569] hover:text-[#0F172A]"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3 w-3" />
                                ) : (
                                  <ChevronRight className="h-3 w-3" />
                                )}
                                {p.sourceFileName || `${pkg.name}.sty`}
                              </button>
                            )}
                          </div>

                          {isExpanded && p?.styPreview && (
                            <pre className="mt-2 max-h-40 overflow-auto rounded-lg border border-[#CBD5E1] bg-[#0F172A] p-2 font-mono-code text-[10px] leading-relaxed text-[#CBD5E1]">
                              {p.styPreview.slice(0, 6000)}
                            </pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Search & Auto-Add from CTAN */}
              <div className="border-t border-[#EEF3F4] pt-3">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  Search CTAN Packages (6,000+)
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                  <input
                    value={pkgSearchQuery}
                    onChange={(e) => setPkgSearchQuery(e.target.value)}
                    placeholder="Search physics, tikz, siunitx, chem..."
                    className="w-full rounded-lg border border-[#CBD9DC] bg-[#F8FAFB] py-1.5 pr-7 pl-8 text-xs text-[#0F172A] outline-none focus:border-[#0F766E] focus:bg-white"
                  />
                  {pkgSearching && (
                    <Loader2 className="absolute top-2 right-2 h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                  )}
                </div>

                <div className="mt-2 max-h-64 space-y-1 overflow-y-auto">
                  {pkgSearchHits.map((hit) => {
                    const alreadyUsed = Boolean(loadedPackages[hit.key.toLowerCase()]);
                    return (
                      <div
                        key={hit.key}
                        className="flex items-start justify-between gap-2 rounded-lg border border-[#EEF3F4] bg-white p-2 hover:border-[#99F6E4]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono-code text-[11.5px] font-bold text-[#0F172A]">
                            {hit.key}
                          </div>
                          <div className="line-clamp-2 text-[10.5px] text-[#64748B]">
                            {hit.caption}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyUsed}
                          onClick={() => handleInsertUsePackage(hit.key)}
                          className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-2 py-1 text-[10.5px] font-semibold transition ${
                            alreadyUsed
                              ? "bg-[#F1F5F9] text-[#94A3B8]"
                              : "bg-[#0F766E] text-white hover:bg-[#115E59]"
                          }`}
                        >
                          {alreadyUsed ? (
                            "Added"
                          ) : (
                            <>
                              <Plus className="h-3 w-3" /> Add
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                  {pkgSearchHits.length === 0 && !pkgSearching && (
                    <div className="py-4 text-center text-[11px] text-[#94A3B8]">
                      No matching CTAN packages found.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#EEF3F4] bg-[#F8FAFB] px-3 py-2 text-[10.5px] text-[#64748B]">
              <span>{cachedTotalCount} cached offline</span>
              {cachedTotalCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearPackageCache()}
                  className="inline-flex items-center gap-1 font-semibold text-[#64748B] hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-3 w-3" /> Clear cache
                </button>
              )}
            </div>
          </aside>
          </>
        )}
      </div>

      {/* Collapsible Diagnostics Drawer */}
      {logOpen && (
        <div className="max-h-36 overflow-y-auto border-t border-[#DCE5E6] bg-white px-4 py-2 text-xs">
          <div className="mb-1 flex items-center justify-between font-bold text-[#0F172A]">
            <span>Compiler Log ({compiled.diagnostics.length} messages)</span>
            <button
              type="button"
              onClick={() => setLogOpen(false)}
              className="rounded p-0.5 text-[#64748B] hover:bg-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {compiled.diagnostics.length === 0 ? (
            <div className="text-[#0F766E]">No syntax errors or warnings detected.</div>
          ) : (
            <div className="space-y-1">
              {compiled.diagnostics.map((d, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => jumpToLine(d.line)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition ${
                    d.severity === "error"
                      ? "bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]"
                      : "bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]"
                  }`}
                >
                  <span className="shrink-0 font-mono-code font-bold">Line {d.line}</span>
                  <span>{d.message}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE5E6] bg-white px-4 py-1.5 text-[11px] text-[#64748B]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setLogOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold transition ${
              errorCount > 0
                ? "bg-[#FEF2F2] text-[#B91C1C]"
                : warnCount > 0
                ? "bg-[#FFFBEB] text-[#B45309]"
                : "bg-[#F0FDFA] text-[#0F766E]"
            }`}
          >
            {errorCount > 0 || warnCount > 0 ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <CheckCircle2 className="h-3 w-3" />
            )}
            {errorCount > 0
              ? `${errorCount} error${errorCount === 1 ? "" : "s"}`
              : warnCount > 0
              ? `${warnCount} warning${warnCount === 1 ? "" : "s"}`
              : `Compiled in ${compiled.compileMs} ms`}
          </button>
          <button
            type="button"
            onClick={() => setPackagesOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold transition ${
              downloadingPackages.length > 0
                ? "bg-[#F0FDFA] text-[#0F766E]"
                : missingPackages.length > 0
                ? "bg-[#FFFBEB] text-[#B45309]"
                : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
            }`}
            title="Inspect automatically downloaded CTAN LaTeX packages"
          >
            {downloadingPackages.length > 0 ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>
                  Downloading {downloadingPackages.map((p) => p.name).slice(0, 2).join(", ")}
                  {downloadingPackages.length > 2 ? ` +${downloadingPackages.length - 2}` : ""}…
                </span>
              </>
            ) : missingPackages.length > 0 ? (
              <>
                <AlertTriangle className="h-3 w-3" />
                <span>{missingPackages.length} pkg not found</span>
              </>
            ) : packageEntries.length > 0 ? (
              <>
                <Package className="h-3 w-3 text-[#0F766E]" />
                <span>
                  {packageEntries.length} {packageEntries.length === 1 ? "package" : "packages"} · CTAN
                </span>
              </>
            ) : (
              <>
                <Package className="h-3 w-3" />
                <span>CTAN Auto-Packages</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab((cur) => (cur === "files" ? null : "files"))}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 font-semibold text-[#475569] transition hover:bg-[#E2E8F0]"
            title="Manage attached project files (images, .bib, .tex, .sty, .csv, .pdf)"
          >
            <FolderOpen className="h-3 w-3 text-[#0F766E]" />
            <span>
              {projectFiles.length === 0
                ? "Project Files"
                : `${projectFiles.length} ${projectFiles.length === 1 ? "file" : "files"}`}
            </span>
          </button>
          <span>{compiled.wordCount} {t("editor.words")}</span>
          <span>·</span>
          <span>
            {compiled.pages.length}{" "}
            {isBeamerDoc
              ? compiled.pages.length === 1
                ? "slide"
                : "slides"
              : compiled.pages.length === 1
              ? "page"
              : "pages"}
          </span>
          <span>·</span>
          <span>{compiled.sectionCount} sections</span>
          <span>·</span>
          <span>{compiled.equationCount} equations</span>
        </div>

        <div className="flex items-center gap-2">
          {statusNotice && (
            <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 font-semibold text-[#0F766E]">
              {statusNotice}
            </span>
          )}
          <span className="hidden font-mono-code text-[10.5px] text-[#94A3B8] sm:inline">
            Tab Autocomplete · Ctrl+F Find · Ctrl+B Bold · Ctrl+I Italic · Ctrl+M Math
          </span>
        </div>
      </div>
    </div>
  );
};
