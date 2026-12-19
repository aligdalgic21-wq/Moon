import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Code2,
  Columns2,
  Download,
  Eye,
  FileCheck2,
  FileCode2,
  FilePlus2,
  FileText,
  ListTree,
  Replace,
  Sigma,
  Sparkles,
  Upload,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { MoonLatexData } from "../types/workspace";
import {
  compileLatexDocument,
  createBlankLatexData,
  LATEX_TEMPLATES,
} from "../utils/latexEngine";
import {
  buildLatexDocumentIndex,
  getLatexPredictions,
  type LatexCompletionKind,
  type LatexPrediction,
} from "../utils/latexAutocomplete";
import { exportMoonLatexToPdf, triggerFileDownload } from "../utils/pdfExport";
import { useI18n } from "../i18n";

export const MOON_LATEX_IMPORT_ACCEPT = ".tex,.latex,.bib,.txt,text/x-tex,text/plain";

type LatexRibbonTab = "file" | "insert" | "math" | "page";
type LatexViewMode = "split" | "code" | "preview";

interface MoonLatexEditorProps {
  fileName: string;
  data: MoonLatexData;
  onRename: (name: string) => void;
  onChange: (data: MoonLatexData, summary?: string) => void;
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
  onOpenInMoonPdf,
  onOpenManual,
}) => {
  const { t } = useI18n();
  const [ribbonTab, setRibbonTab] = useState<LatexRibbonTab>("insert");
  const [viewMode, setViewMode] = useState<LatexViewMode>("split");
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [logOpen, setLogOpen] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceText, setReplaceText] = useState("");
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
  const tabStopsRef = useRef<number[]>([]);

  const sourceText = data.source || "";
  const compiled = useMemo(() => compileLatexDocument(sourceText), [sourceText]);
  const lineCount = useMemo(() => sourceText.split(/\r?\n/).length, [sourceText]);
  const docIndex = useMemo(() => buildLatexDocumentIndex(sourceText), [sourceText]);

  const predictions = useMemo(() => {
    if (!autocompleteEnabled) return [];
    if (caret.start !== caret.end) return [];
    if (caret.start < 0 || caret.start > sourceText.length) return [];
    const key = `${sourceText.length}:${caret.start}`;
    if (dismissedKey === key) return [];
    return getLatexPredictions(sourceText, caret.start, docIndex);
  }, [autocompleteEnabled, caret.start, caret.end, sourceText, dismissedKey, docIndex]);

  const safePredIndex =
    predictions.length > 0 ? Math.min(activePredIndex, predictions.length - 1) : 0;
  const activePrediction = predictions[safePredIndex] ?? null;

  // Analyze text after caret so inline ghost text never overlaps existing text on the line or below
  const ghostLayout = useMemo(() => {
    if (!activePrediction || caret.start !== caret.end) {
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
  }, [activePrediction, caret.start, caret.end, sourceText, data.wordWrap, textareaClientWidth]);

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
  }, [viewMode, outlineOpen, data.wordWrap]);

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
    const next: MoonLatexData = { ...data, ...patch };
    const words = (next.source || "")
      .replace(/\\(setcounter|addtocounter|stepcounter|refstepcounter|newcounter)\{[^}]*\}(?:\{[^}]*\})?/g, " ")
      .replace(/\\[a-zA-Z]+\*?/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    onChange(next, `${words} words · LaTeX`);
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
    const src = data.source || "";
    const isNewPageSnippet = snippet.includes("\\newpage");
    if (!ta) {
      const next = src + snippet;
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
    updateData({ source: next });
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

  const handleOpenNewPage = () => {
    const ta = textareaRef.current;
    const src = data.source || "";
    const endDocIdx = src.lastIndexOf("\\end{document}");
    // If cursor is outside editor or at/after \end{document}, insert cleanly right before \end{document}
    if (!ta && endDocIdx >= 0) {
      const insertPos = endDocIdx;
      const prefix = src.slice(0, insertPos).endsWith("\n") ? "\n\\newpage\n\n" : "\n\n\\newpage\n\n";
      const next = src.slice(0, insertPos) + prefix + src.slice(insertPos);
      updateData({ source: next });
      scrollPreviewToBottom();
      flash("Opened a new page");
      return;
    }
    if (ta && endDocIdx >= 0 && ta.selectionStart >= endDocIdx) {
      const insertPos = endDocIdx;
      const prefix = src.slice(0, insertPos).endsWith("\n") ? "\n\\newpage\n\n" : "\n\n\\newpage\n\n";
      const next = src.slice(0, insertPos) + prefix + src.slice(insertPos);
      const nextCaret = insertPos + prefix.length - 1;
      tabStopsRef.current = [];
      updateData({ source: next });
      setCaret({ start: nextCaret, end: nextCaret });
      setCursorLine(next.slice(0, nextCaret).split(/\r?\n/).length);
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(nextCaret, nextCaret);
      });
      scrollPreviewToBottom();
      flash("Opened a new page");
      return;
    }
    insertAtCursor("\n\\newpage\n");
    flash("Opened a new page");
  };

  const acceptPrediction = (pred: LatexPrediction, partialWord = false) => {
    const ta = textareaRef.current;
    const src = data.source || "";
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
    updateData({ source: nextSource });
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
    const ta = textareaRef.current;
    if (!ta) return;
    if (viewMode === "preview") setViewMode("split");
    const lines = (data.source || "").split(/\r?\n/);
    const clamped = Math.max(1, Math.min(lines.length, lineNum));
    let charPos = 0;
    for (let i = 0; i < clamped - 1; i++) {
      charPos += lines[i].length + 1;
    }
    requestAnimationFrame(() => {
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
        setDismissedKey(`${sourceText.length}:${ta.selectionStart}`);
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
      setFindOpen(true);
      return;
    }
    if (e.key === "{" && ta.selectionStart === ta.selectionEnd) {
      e.preventDefault();
      const pos = ta.selectionStart;
      const src = data.source || "";
      const next = src.slice(0, pos) + "{}" + src.slice(pos);
      if (tabStopsRef.current.length > 0) {
        tabStopsRef.current = tabStopsRef.current.map((s) => (s >= pos ? s + 2 : s));
      }
      setDismissedKey(null);
      updateData({ source: next });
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
      (data.source || "")[ta.selectionStart] === "}"
    ) {
      e.preventDefault();
      const nextPos = ta.selectionStart + 1;
      ta.setSelectionRange(nextPos, nextPos);
      setCaret({ start: nextPos, end: nextPos });
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      tabStopsRef.current = [];
      setDismissedKey(null);
      setCaret({ start: 0, end: 0 });
      setCursorLine(1);
      updateData({ source: text });
      const cleanName = file.name.endsWith(".tex") ? file.name : `${file.name.replace(/\.[^.]+$/, "")}.tex`;
      onRename(cleanName);
      flash(`Imported ${file.name}`);
    } catch {
      flash("Could not read LaTeX file.");
    }
  };

  const handleExportTex = () => {
    const outName = fileName.toLowerCase().endsWith(".tex") ? fileName : `${fileName}.tex`;
    triggerFileDownload(data.source || "", outName, "text/x-tex;charset=utf-8");
    flash(`Downloaded ${outName}`);
  };

  const handleExportHtml = () => {
    const pagesHtml = compiled.pages
      .map(
        (pg) =>
          `<section class="latex-page" data-page="${pg.pageNumber}">${pg.html}</section>`
      )
      .join("\n");
    const docHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${compiled.title.replace(/</g, "&lt;")}</title>
<style>
body{background:#e8eef0;margin:0;padding:32px 16px;font-family:"Source Serif 4",Georgia,serif;color:#111827;line-height:1.65;}
.latex-page{max-width:740px;min-height:940px;margin:0 auto 28px;padding:56px;background:#ffffff;border:1px solid #d4dde0;border-radius:6px;box-shadow:0 8px 24px rgba(15,23,42,0.08);box-sizing:border-box;}
h1{font-size:1.9rem;text-align:center;margin-bottom:0.4rem;}
.latex-doc-author,.latex-doc-date{text-align:center;color:#475569;margin-bottom:0.25rem;}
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
@media print{body{background:#fff;padding:0;}.latex-page{margin:0 auto;border:none;box-shadow:none;min-height:auto;break-after:page;page-break-after:always;}.latex-page:last-child{break-after:auto;page-break-after:auto;}}
</style>
</head>
<body>${pagesHtml}</body>
</html>`;
    const outName = `${fileName.replace(/\.tex$/i, "")}.html`;
    triggerFileDownload(docHtml, outName, "text/html;charset=utf-8");
    flash(`Exported ${outName}`);
  };

  const handleExportPdf = async (openInStudio: boolean) => {
    const bytes = await exportMoonLatexToPdf(fileName, data);
    const pdfName = `${fileName.replace(/\.tex$/i, "")}.pdf`;
    if (openInStudio) {
      onOpenInMoonPdf(bytes, pdfName);
    } else {
      triggerFileDownload(bytes as BlobPart, pdfName, "application/pdf");
      flash(`Downloaded ${pdfName}`);
    }
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const parts = (data.source || "").split(findQuery);
    const matches = parts.length - 1;
    if (matches === 0) {
      flash(`No matches for "${findQuery}"`);
      return;
    }
    updateData({ source: parts.join(replaceText) });
    flash(`Replaced ${matches} occurrence${matches === 1 ? "" : "s"}`);
  };

  useEffect(() => {
    if (compiled.diagnostics.some((d) => d.severity === "error")) {
      // keep indicator visible
    }
  }, [compiled.diagnostics]);

  const errorCount = compiled.diagnostics.filter((d) => d.severity === "error").length;
  const warnCount = compiled.diagnostics.filter((d) => d.severity === "warning").length;

  const paperWidthPx = data.paperSize === "a4" ? 710 : 732;
  const paperHeightPx = data.paperSize === "a4" ? 1004 : 947;
  const fontScaleClass =
    data.fontScale === "compact"
      ? "text-[13.5px]"
      : data.fontScale === "large"
      ? "text-[17px]"
      : "text-[15px]";
  const paperFontFamily =
    data.theme === "modern"
      ? '"Inter", -apple-system, BlinkMacSystemFont, sans-serif'
      : data.theme === "academic-serif"
      ? '"EB Garamond", "Source Serif 4", Georgia, serif'
      : '"Source Serif 4", Georgia, "Times New Roman", serif';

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
        const dropped = e.dataTransfer.files?.[0];
        if (!dropped) return;
        e.preventDefault();
        setDragOver(false);
        void handleImportFile(dropped);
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

      {/* Top Ribbon */}
      <div className="border-b border-[#DCE5E6] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF3F4] px-4 pt-2">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0F766E] text-white">
                <Sigma className="h-3.5 w-3.5" />
              </span>
              <input
                value={fileName}
                onChange={(e) => onRename(e.target.value)}
                className="w-44 rounded-lg border border-transparent bg-[#F4F8F8] px-2.5 py-1 text-xs font-bold text-[#0F172A] outline-none hover:border-[#CBD9DC] focus:border-[#0F766E] focus:bg-white sm:w-52"
              />
            </div>

            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: "file", label: t("ribbon.file") },
                  { id: "insert", label: t("ribbon.insert") },
                  { id: "math", label: "Math & Symbols" },
                  { id: "page", label: t("ribbon.layout") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRibbonTab(tab.id)}
                  className={`border-b-2 px-3 py-1.5 text-xs font-semibold transition ${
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
            {/* Code / Split / Preview Switcher */}
            <div className="flex rounded-lg border border-[#DCE5E6] bg-[#F4F8F8] p-0.5 text-[11px]">
              {(
                [
                  { id: "code" as const, label: "Code", icon: Code2 },
                  { id: "split" as const, label: "Split", icon: Columns2 },
                  { id: "preview" as const, label: "Preview", icon: Eye },
                ] as const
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
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setOutlineOpen((v) => !v)}
              title="Toggle Document Outline"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                outlineOpen
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#DCE5E6] bg-white text-[#57534E] hover:border-[#0F766E]"
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Outline</span>
            </button>

            <button
              type="button"
              onClick={() => setFindOpen((v) => !v)}
              title="Find & Replace (Ctrl+F)"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                findOpen
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                  : "border-[#DCE5E6] bg-white text-[#57534E] hover:border-[#0F766E]"
              }`}
            >
              <Replace className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Import .tex file"
              className="inline-flex items-center gap-1 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 text-xs font-semibold text-[#115E59] hover:border-[#0F766E]"
            >
              <Upload className="h-3.5 w-3.5 text-[#0F766E]" />
              <span className="hidden sm:inline">{t("common.import")}</span>
            </button>

            {onOpenManual && (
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

            <button
              type="button"
              onClick={() => void handleExportPdf(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5E6] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#B81D24]"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" />
              <span className="hidden xl:inline">{t("editor.openInPdf")}</span>
            </button>
          </div>
        </div>

        {/* Ribbon Controls */}
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 text-xs">
          {ribbonTab === "file" && (
            <>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-2.5 py-1 font-semibold text-white hover:bg-[#115E59]"
              >
                <Upload className="h-3.5 w-3.5" /> Import .tex
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(createBlankLatexData(), "Blank · LaTeX");
                  onRename("Untitled.tex");
                  flash("Started a blank LaTeX document");
                }}
                className="rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-2.5 py-1 font-semibold text-[#115E59] hover:border-[#0F766E]"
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
              {INSERT_SNIPPETS.map((sn) => (
                <button
                  key={sn.label}
                  type="button"
                  onClick={() =>
                    sn.label === "New Page" ? handleOpenNewPage() : insertAtCursor(sn.code)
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

        {/* Optional Find & Replace Bar */}
        {findOpen && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#EEF3F4] bg-[#F8FAFB] px-4 py-2 text-xs">
            <input
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              placeholder="Find in LaTeX source..."
              className="w-48 rounded-lg border border-[#CBD9DC] bg-white px-2.5 py-1 text-xs outline-none focus:border-[#0F766E]"
            />
            <input
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Replace with..."
              className="w-48 rounded-lg border border-[#CBD9DC] bg-white px-2.5 py-1 text-xs outline-none focus:border-[#0F766E]"
            />
            <button
              type="button"
              onClick={handleReplaceAll}
              className="rounded-lg bg-[#0F766E] px-3 py-1 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              Replace All
            </button>
            <button
              type="button"
              onClick={() => setFindOpen(false)}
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
            <div className="mt-2 text-sm font-bold text-[#115E59]">Drop .tex file to open</div>
          </div>
        )}

        {/* Collapsible Outline Sidebar */}
        {outlineOpen && (
          <aside className="hidden w-56 shrink-0 flex-col border-r border-[#DCE5E6] bg-white md:flex">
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
                {LATEX_TEMPLATES.slice(0, 4).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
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
          </aside>
        )}

        {/* Code Editor Pane */}
        {(viewMode === "code" || viewMode === "split") && (
          <div
            className={`flex min-w-0 flex-1 flex-col bg-[#0F172A] text-[#E2E8F0] ${
              viewMode === "split" ? "border-r border-[#1E293B]" : ""
            }`}
          >
            <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#131D31] px-3 py-1.5 text-[11px] text-[#94A3B8]">
              <span className="font-mono-code font-semibold text-[#5EEAD4]">
                LaTeX Source · {lineCount} lines
              </span>
              <div className="flex items-center gap-2">
                {activePrediction && (
                  <span className="hidden items-center gap-1 rounded bg-[#1E293B] px-1.5 py-0.5 font-mono-code text-[10px] text-[#5EEAD4] sm:inline-flex">
                    Tab ↹ {activePrediction.label}
                  </span>
                )}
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
                <span className="font-mono-code">Ln {cursorLine}</span>
              </div>
            </div>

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
                  <span className="text-transparent">{sourceText.slice(0, caret.start)}</span>
                  <span ref={caretAnchorRef} className="inline-block w-0 align-baseline">&#8203;</span>
                  {ghostLayout.inlineText && (
                    <span className="text-[#64748B] opacity-85">{ghostLayout.inlineText}</span>
                  )}
                  {ghostLayout.inlineBadge && (
                    <span className="ml-1.5 inline-block rounded border border-[#334155] bg-[#1E293B]/90 px-1 py-0 text-[10px] leading-[16px] text-[#5EEAD4]">
                      {ghostLayout.inlineBadge} ⇥ Tab
                    </span>
                  )}
                  <span className="text-transparent">{sourceText.slice(caret.start)}{"\n"}</span>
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
                    updateData({ source: nextVal });
                    setCaret({ start: newStart, end: e.target.selectionEnd ?? newStart });
                    setCursorLine(nextVal.slice(0, newStart).split(/\r?\n/).length);
                  }}
                  onKeyDown={handleEditorKeyDown}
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
          </div>
        )}

        {/* Live Typeset Preview Pane */}
        {(viewMode === "preview" || viewMode === "split") && (
          <div className="flex min-w-0 flex-1 flex-col bg-[#E8EEF0]">
            <div className="flex items-center justify-between border-b border-[#D4DFE2] bg-[#F5F9FA] px-3 py-1.5 text-[11px] text-[#475569]">
              <span className="font-semibold text-[#0F172A]">
                Live Typeset Preview ({data.paperSize.toUpperCase()} · {compiled.pages.length}{" "}
                {compiled.pages.length === 1 ? "page" : "pages"})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenNewPage}
                  title="Open a new page (\newpage)"
                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD9DC] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#0F766E] transition hover:border-[#0F766E] hover:bg-[#F0FDFA]"
                >
                  <FilePlus2 className="h-3 w-3" />
                  <span className="hidden sm:inline">New Page</span>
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

            <div ref={previewScrollRef} className="flex-1 overflow-auto p-6">
              <div
                className="mx-auto origin-top space-y-7 pb-8 transition-transform"
                style={{
                  width: `${paperWidthPx}px`,
                  transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
                }}
              >
                {compiled.pages.map((page, pageIdx) => {
                  const totalPages = compiled.pages.length;
                  const hasCustomPageNum = page.pageNumber !== pageIdx + 1;
                  return (
                    <div key={`page-${pageIdx}`} className="space-y-1.5">
                      {totalPages > 1 && (
                        <div className="flex items-center justify-between px-1 text-[10.5px] font-semibold text-[#64748B]">
                          <span>
                            Page {page.pageNumber}
                            {hasCustomPageNum
                              ? ` (Sheet ${pageIdx + 1} of ${totalPages})`
                              : ` of ${totalPages}`}
                          </span>
                        </div>
                      )}
                      {page.html ? (
                        <article
                          dir="ltr"
                          className={`moon-latex-paper select-text rounded-md border border-[#D4DDE0] bg-white px-14 py-14 shadow-lg ${fontScaleClass}`}
                          style={{
                            fontFamily: paperFontFamily,
                            minHeight: `${paperHeightPx}px`,
                          }}
                          dangerouslySetInnerHTML={{ __html: page.html }}
                        />
                      ) : (
                        <article
                          dir="ltr"
                          className={`moon-latex-paper flex flex-col items-center justify-center rounded-md border border-[#D4DDE0] bg-white px-14 py-14 shadow-lg ${fontScaleClass}`}
                          style={{
                            fontFamily: paperFontFamily,
                            minHeight: `${paperHeightPx}px`,
                          }}
                        >
                          <div className="text-center text-sm italic text-[#94A3B8]">
                            {totalPages > 1 ? (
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
            </div>
          </div>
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
          <span>{compiled.wordCount} {t("editor.words")}</span>
          <span>·</span>
          <span>{compiled.pages.length} {compiled.pages.length === 1 ? "page" : "pages"}</span>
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
            Tab Autocomplete · Ctrl+B Bold · Ctrl+I Italic · Ctrl+M Math
          </span>
        </div>
      </div>
    </div>
  );
};
