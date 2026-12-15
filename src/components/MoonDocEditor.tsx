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
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  MessageSquare,
  Minus,
  Printer,
  Quote,
  Redo2,
  Replace,
  Strikethrough,
  Table,
  Trash2,
  Underline,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { MoonDocData } from "../types/workspace";
import { createBlankDocData, DOC_TEMPLATES, uid } from "../utils/templates";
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

const DOC_INK_SWATCHES = [
  { name: "Charcoal", value: "#1C1917" },
  { name: "Crimson", value: "#B81D24" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Emerald Pine", value: "#15694E" },
  { name: "Warm Amber", value: "#B45309" },
  { name: "Deep Plum", value: "#6D285B" },
];

function rgbStringToHex(val: string): string | null {
  if (!val) return null;
  if (val.startsWith("#")) return val.toUpperCase();
  const m = /rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i.exec(val);
  if (!m) return null;
  const toHex = (n: string) => Number(n).toString(16).padStart(2, "0").toUpperCase();
  return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`;
}

type DocRibbonTab = "home" | "insert" | "layout" | "review" | "file";

interface MoonDocEditorProps {
  fileName: string;
  data: MoonDocData;
  authorName?: string;
  onRename: (name: string) => void;
  onChange: (data: MoonDocData, summary?: string) => void;
  onOpenInMoonPdf: (pdfBytes: Uint8Array, suggestedName: string) => void;
  onOpenManual?: () => void;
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
  const [ribbonTab, setRibbonTab] = useState<DocRibbonTab>("home");
  const [zoom, setZoom] = useState(100);
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [activeInkColor, setActiveInkColor] = useState("#1C1917");
  const [activeFontSize, setActiveFontSize] = useState<number>(() =>
    clampFontSize(parseInt(data.fontSize, 10) || 15)
  );
  const [activeFontFamily, setActiveFontFamily] = useState<string>(data.fontFamily || "Inter");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [importingDoc, setImportingDoc] = useState(false);
  const [isDragOverDoc, setIsDragOverDoc] = useState(false);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docImportInputRef = useRef<HTMLInputElement | null>(null);
  const lastHtmlRef = useRef<string>(data.html);

  const flash = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 2800);
  };

  // Sync external document switches into contentEditable cleanly without clobbering cursor
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== data.html) {
      editorRef.current.innerHTML = data.html;
      lastHtmlRef.current = data.html;
    }
  }, [data.html]);

  const emitHtml = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    lastHtmlRef.current = html;
    const plain = (editorRef.current.innerText || "").trim();
    const words = plain ? plain.split(/\s+/).length : 0;
    onChange({ ...data, html }, `${words} words · ${data.pageSize.toUpperCase()}`);
  };

  useEffect(() => {
    setActiveFontSize(clampFontSize(parseInt(data.fontSize, 10) || 15));
    setActiveFontFamily(data.fontFamily || "Inter");
  }, [data.fontSize, data.fontFamily]);

  // Sync active ink color, font size, and font family from cursor selection inside the editor
  useEffect(() => {
    const syncSelectionFormat = () => {
      const sel = window.getSelection();
      if (!sel || !editorRef.current || !editorRef.current.contains(sel.anchorNode)) return;
      const raw = document.queryCommandValue("foreColor");
      const hex = rgbStringToHex(String(raw || ""));
      if (hex) setActiveInkColor(hex);

      const node =
        sel.anchorNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel.anchorNode?.parentElement;
      if (node && editorRef.current.contains(node)) {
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

  const hasExpandedEditorSelection = (): boolean => {
    const sel = window.getSelection();
    return Boolean(
      sel &&
        !sel.isCollapsed &&
        editorRef.current &&
        editorRef.current.contains(sel.anchorNode) &&
        editorRef.current.contains(sel.focusNode)
    );
  };

  const applyFontSize = (px: number) => {
    const clamped = clampFontSize(px);
    setActiveFontSize(clamped);
    if (hasExpandedEditorSelection() && editorRef.current) {
      editorRef.current.focus();
      document.execCommand("fontSize", false, "7");
      const markers = editorRef.current.querySelectorAll('font[size="7"]');
      markers.forEach((el) => {
        const span = document.createElement("span");
        span.style.fontSize = `${clamped}px`;
        span.style.lineHeight = clamped >= 36 ? "1.2" : "1.5";
        while (el.firstChild) span.appendChild(el.firstChild);
        el.replaceWith(span);
      });
      emitHtml();
    } else {
      onChange({ ...data, fontSize: `${clamped}px` });
    }
  };

  const applyFontFamily = (fontName: string) => {
    setActiveFontFamily(fontName);
    if (hasExpandedEditorSelection() && editorRef.current) {
      editorRef.current.focus();
      document.execCommand("fontName", false, formatFontStack(fontName));
      emitHtml();
    } else {
      onChange({ ...data, fontFamily: fontName });
    }
  };

  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    emitHtml();
  };

  const insertHtmlAtCursor = (html: string) => {
    editorRef.current?.focus();
    document.execCommand("insertHTML", false, html);
    emitHtml();
  };

  const insertTable = (rows: number, cols: number) => {
    const header = `<thead><tr>${Array.from({ length: cols })
      .map((_, i) => `<th>Column ${i + 1}</th>`)
      .join("")}</tr></thead>`;
    const body = `<tbody>${Array.from({ length: rows - 1 })
      .map(
        () =>
          `<tr>${Array.from({ length: cols })
            .map(() => `<td>Cell</td>`)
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
      if (typeof reader.result === "string") {
        insertHtmlAtCursor(
          `<p><img src="${reader.result}" alt="${file.name}" style="max-width:100%;border-radius:8px;border:1px solid #e6dede;margin:8px 0;" /></p>`
        );
        flash(`Inserted image ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const importSingleDocumentFile = async (file: File) => {
    setImportingDoc(true);
    try {
      const res = await importDocumentFileToMoonDoc(file);
      if (editorRef.current) {
        editorRef.current.innerHTML = res.html;
        lastHtmlRef.current = res.html;
      }
      onChange(
        { ...data, html: res.html },
        `${res.wordCount} words · ${data.pageSize.toUpperCase()}`
      );
      onRename(res.title);
      const warnSuffix = res.warnings.length > 0 ? ` (${res.warnings[0]})` : "";
      flash(`Imported ${res.formatLabel}: ${res.title} · ${res.wordCount} words${warnSuffix}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not import this document file.";
      flash(msg);
    } finally {
      setImportingDoc(false);
    }
  };

  const handleImportDocInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await importSingleDocumentFile(file);
  };

  const handleFindReplaceAll = () => {
    if (!findText.trim() || !editorRef.current) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "gi");
    const updated = editorRef.current.innerHTML.replace(regex, replaceText);
    editorRef.current.innerHTML = updated;
    emitHtml();
    flash(`Replaced occurrences of "${findText}"`);
  };

  const handleExportPdf = async (openInStudio: boolean) => {
    const bytes = await exportMoonDocToPdf(fileName, data);
    const pdfName = `${fileName.replace(/\.(pdf|html|md|doc)$/i, "")}.pdf`;
    if (openInStudio) {
      onOpenInMoonPdf(bytes, pdfName);
    } else {
      triggerFileDownload(bytes as BlobPart, pdfName, "application/pdf");
      flash(`Downloaded ${pdfName}`);
    }
  };

  const handleExportHtml = () => {
    const htmlDoc = `<!doctype html><html><head><meta charset="utf-8"><title>${fileName}</title><style>body{font-family:${data.fontFamily},sans-serif;max-width:780px;margin:40px auto;padding:0 24px;color:#1c1917;line-height:1.65;}h1,h2{color:#1c1917;}h3{color:#b81d24;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #ddd;padding:8px;}</style></head><body>${data.html}</body></html>`;
    triggerFileDownload(htmlDoc, `${fileName}.html`, "text/html");
    flash("Exported HTML document");
  };

  const handleExportMarkdown = () => {
    const tmp = document.createElement("div");
    tmp.innerHTML = data.html;
    const lines: string[] = [];
    tmp.childNodes.forEach((n) => {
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
    const tmp = document.createElement("div");
    tmp.innerHTML = data.html || "";
    const text = (tmp.textContent || "").trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = text.length;
    const readMins = Math.max(1, Math.ceil(words / 220));
    return { words, chars, readMins };
  }, [data.html]);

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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2ECEC] px-4 pt-2">
          <div className="flex items-center gap-3">
            <input
              value={fileName}
              onChange={(e) => onRename(e.target.value)}
              className="w-48 rounded-lg border border-transparent bg-[#FAF8F8] px-2.5 py-1 text-xs font-bold text-[#1C1917] outline-none hover:border-[#E6DEDE] focus:border-[#B81D24] focus:bg-white sm:w-60"
            />
            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: "file", label: t("ribbon.file") },
                  { id: "home", label: t("ribbon.home") },
                  { id: "insert", label: t("ribbon.insert") },
                  { id: "layout", label: t("ribbon.layout") },
                  { id: "review", label: t("ribbon.review") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRibbonTab(tab.id)}
                  className={`border-b-2 px-3 py-1.5 text-xs font-semibold transition ${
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

          <div className="flex items-center gap-2 pb-1.5">
            <button
              type="button"
              disabled={importingDoc}
              onClick={() => docImportInputRef.current?.click()}
              title="Import DOCX, ODT, PDF, Markdown, HTML, RTF, or TXT document"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#BDD4EE] bg-[#EFF5FC] px-2.5 py-1 text-xs font-semibold text-[#12345B] hover:border-[#1D4E89] hover:bg-[#E1EEFB] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5 text-[#1D4E89]" />
              <span>{importingDoc ? t("suite.importing") : t("common.import")}</span>
            </button>
            {onOpenManual && (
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
            <button
              type="button"
              onClick={() => handleExportPdf(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 text-xs font-semibold text-[#292524] hover:border-[#B81D24] hover:text-[#B81D24]"
              title={t("editor.openInPdf")}
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" /> {t("editor.openInPdf")}
            </button>
            <button
              type="button"
              onClick={() => handleExportPdf(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1 text-xs font-semibold text-white hover:bg-[#153B68]"
            >
              <Download className="h-3.5 w-3.5" /> {t("pdf.exportPdf")}
            </button>
          </div>
        </div>

        {/* Active Ribbon Panel */}
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 text-xs">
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
                className="max-w-[168px]"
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
                  className="rounded-md border border-[#EAE2E2] bg-[#FAF8F8] px-2 py-1 text-[11px] font-bold text-[#292524] hover:border-[#B81D24] hover:bg-[#FDF2F2] hover:text-[#96161C]"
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

              {/* Text Ink Swatches */}
              <ColorSwatchPicker
                label="Ink"
                options={DOC_INK_SWATCHES}
                value={activeInkColor}
                onChange={(c) => {
                  setActiveInkColor(c);
                  exec("foreColor", c);
                }}
                size="sm"
              />
            </>
          )}

          {ribbonTab === "insert" && (
            <>
              <button
                type="button"
                onClick={() => insertTable(3, 3)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Table className="h-3.5 w-3.5 text-[#B81D24]" /> 3×3 Table
              </button>
              <button
                type="button"
                onClick={() => insertTable(4, 4)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Table className="h-3.5 w-3.5 text-[#B81D24]" /> 4×4 Table
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[#B81D24]" /> Picture
              </button>
              <button
                type="button"
                onClick={() => insertHtmlAtCursor("<hr/><p></p>")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Minus className="h-3.5 w-3.5 text-[#B81D24]" /> Divider Line
              </button>
              <button
                type="button"
                onClick={() =>
                  insertHtmlAtCursor(
                    `<blockquote><strong>Key Callout:</strong> Highlight critical insight or policy summary here.</blockquote><p></p>`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Quote className="h-3.5 w-3.5 text-[#B81D24]" /> Callout Block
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#B81D24]" /> Date Stamp
              </button>
            </>
          )}

          {ribbonTab === "layout" && (
            <>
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
                className="w-36 rounded border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-xs outline-none focus:border-[#B81D24]"
              />
              <input
                value={data.footerText}
                onChange={(e) => onChange({ ...data, footerText: e.target.value })}
                placeholder="Footer text"
                className="w-36 rounded border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-1 text-xs outline-none focus:border-[#B81D24]"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#292524]">
                <input
                  type="checkbox"
                  checked={data.showPageNumbers}
                  onChange={(e) => onChange({ ...data, showPageNumbers: e.target.checked })}
                  className="accent-[#B81D24]"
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
                    ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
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
                    ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                    : "border-[#E6DEDE] bg-[#FAF8F8] text-[#292524]"
                }`}
              >
                <Replace className="h-3.5 w-3.5" /> Find &amp; Replace
              </button>
              <span className="ml-2 text-[#57534E]">
                <strong>{stats.words}</strong> words · <strong>{stats.chars}</strong> characters · ~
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
                  flash("Started a blank MoonDoc");
                }}
                className="rounded-lg border border-[#BDD4EE] bg-[#EFF5FC] px-2.5 py-1 font-semibold text-[#12345B] hover:border-[#1D4E89]"
              >
                Blank Document
              </button>
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <span className="font-semibold text-[#78716C]">Templates:</span>
              {DOC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onChange(structuredClone(tpl.data));
                    onRename(tpl.name);
                    flash(`Loaded "${tpl.name}" template`);
                  }}
                  className="rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1 font-semibold text-[#292524] hover:border-[#1D4E89] hover:text-[#1D4E89]"
                >
                  {tpl.name}
                </button>
              ))}
              <div className="mx-1 h-5 w-px bg-[#E6DEDE]" />
              <button
                type="button"
                onClick={handleExportHtml}
                className="rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                Export .HTML
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                Export .MD
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-semibold hover:border-[#B81D24]"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
            </>
          )}
        </div>

        {/* Inline Find & Replace */}
        {showFindReplace && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EAEA] bg-[#FDF2F2] px-4 py-2 text-xs">
            <input
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Find text..."
              className="w-40 rounded border border-[#E6DEDE] bg-white px-2.5 py-1 outline-none focus:border-[#B81D24]"
            />
            <input
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Replace with..."
              className="w-40 rounded border border-[#E6DEDE] bg-white px-2.5 py-1 outline-none focus:border-[#B81D24]"
            />
            <button
              type="button"
              onClick={handleFindReplaceAll}
              className="rounded-md bg-[#B81D24] px-3 py-1 font-semibold text-white hover:bg-[#96161C]"
            >
              Replace All
            </button>
          </div>
        )}
      </div>

      {/* Main Document Desk + Optional Comments Rail (Supports Drag & Drop Document Import) */}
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
              if (typeof reader.result === "string") {
                insertHtmlAtCursor(
                  `<p><img src="${reader.result}" alt="${dropped.name}" style="max-width:100%;border-radius:8px;border:1px solid #e6dede;margin:8px 0;" /></p>`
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
        <div className="flex-1 overflow-auto p-6 sm:p-10">
          <div
            className="mx-auto origin-top transition-transform"
            style={{
              width: pageWidthPx,
              transform: `scale(${zoom / 100})`,
              transformOrigin: "top center",
            }}
          >
            {/* Visual Horizontal Ruler */}
            <div className="no-print mb-2 flex h-5 items-end justify-between rounded-t-md border border-[#E6DEDE] bg-white/80 px-6 text-[9px] font-mono-code text-[#8C8480]">
              {Array.from({ length: 13 }).map((_, i) => (
                <div key={i} className="flex flex-col items-center">
                  <span>{i}</span>
                  <div className="h-1.5 w-px bg-[#D4C8C8]" />
                </div>
              ))}
            </div>

            {/* Paper Page */}
            <div className="min-h-[1040px] rounded-sm border border-[#E2DADA] bg-white shadow-md flex flex-col justify-between">
              <div>
                <div
                  className="h-1.5 w-full"
                  style={{ backgroundColor: data.accentColor || "#1D4E89" }}
                />
                {data.headerText && (
                  <div className="border-b border-[#F4EEEE] px-16 py-3 text-[11px] font-medium text-[#78716C]">
                    {data.headerText}
                  </div>
                )}

                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  data-placeholder="Start typing..."
                  onInput={emitHtml}
                  className={`moon-doc-canvas min-h-[860px] ${pagePaddingClass}`}
                  style={
                    {
                      fontFamily: formatFontStack(data.fontFamily || "Inter"),
                      fontSize: data.fontSize,
                      "--doc-accent": data.accentColor || "#2B579A",
                    } as React.CSSProperties
                  }
                />
              </div>

              {(data.footerText || data.showPageNumbers) && (
                <div className="flex items-center justify-between border-t border-[#F4EEEE] px-16 py-3.5 text-[11px] text-[#78716C]">
                  <span>{data.footerText}</span>
                  {data.showPageNumbers && <span>Page 1</span>}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Review Comments Drawer */}
        {showComments && (
          <aside className="no-print flex w-72 shrink-0 flex-col border-l border-[#E6DEDE] bg-white">
            <div className="border-b border-[#F0EAEA] bg-[#FAF8F8] px-4 py-3 text-xs font-bold text-[#1C1917]">
              Editorial Comments ({data.comments.length})
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {data.comments.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#78716C]">
                  No review comments yet.
                </p>
              ) : (
                data.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3 text-xs ${
                      c.resolved
                        ? "border-[#EAE2E2] bg-[#FAF8F8] opacity-65"
                        : "border-[#F3C6C8] bg-[#FDF2F2]/60"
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
                          className="text-[#57534E] hover:text-[#B81D24]"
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
                className="w-full resize-none rounded-lg border border-[#DDD4D4] bg-[#FAF8F8] p-2 text-xs outline-none focus:border-[#B81D24] focus:bg-white"
              />
              <button
                type="submit"
                className="mt-2 w-full rounded-lg bg-[#B81D24] py-1.5 text-xs font-semibold text-white hover:bg-[#96161C]"
              >
                Post Comment
              </button>
            </form>
          </aside>
        )}
      </div>

      {/* Bottom Status Bar */}
      <div className="no-print flex items-center justify-between border-t border-[#E6DEDE] bg-white px-4 py-1.5 text-xs text-[#57534E]">
        <div className="flex items-center gap-3">
          <span>
            <strong className="text-[#1C1917]">{stats.words}</strong> {t("editor.words")}
          </span>
          <span>·</span>
          <span>{stats.chars} {t("editor.chars")}</span>
          <span>·</span>
          <span>{data.pageSize.toUpperCase()} ({data.orientation})</span>
          {statusNotice && (
            <span className="rounded-full bg-[#FDF2F2] px-2.5 py-0.5 font-semibold text-[#96161C]">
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
