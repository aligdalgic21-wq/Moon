import React, { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  Copy,
  FileSpreadsheet,
  FileText,
  Pin,
  PinOff,
  Plus,
  Presentation,
  Search,
  Sigma,
  Trash2,
  Upload,
} from "lucide-react";
import type { WorkspaceFile } from "../types/workspace";
import { STYLE_TEMPLATES } from "../utils/templates";
import { LATEX_TEMPLATES } from "../utils/latexEngine";
import { MOON_DOC_IMPORT_ACCEPT } from "../utils/docImport";
import { MOON_SLIDE_IMPORT_ACCEPT } from "../utils/slideImport";
import { MOON_SHEET_IMPORT_ACCEPT } from "../utils/sheetImport";
import { MOON_LATEX_IMPORT_ACCEPT } from "./MoonLatexEditor";
import { TemplatePreview } from "./TemplatePreview";
import { useI18n } from "../i18n";
import { useIsMobile } from "../hooks/useMobileLayout";

const MOON_SUITE_IMPORT_ACCEPT = [
  MOON_DOC_IMPORT_ACCEPT,
  MOON_SLIDE_IMPORT_ACCEPT,
  MOON_SHEET_IMPORT_ACCEPT,
  MOON_LATEX_IMPORT_ACCEPT,
].join(",");

export type SuiteKind = "doc" | "slide" | "sheet" | "latex";

interface SuiteHubViewProps {
  files: WorkspaceFile[];
  onBackToLibrary: () => void;
  onOpenFile: (file: WorkspaceFile) => void;
  onCreateFromTemplate: (kind: SuiteKind, templateId?: string) => void;
  onImportDocFile?: (file: File) => Promise<{ ok: boolean; message: string }>;
  onImportSlideFile?: (file: File) => Promise<{ ok: boolean; message: string }>;
  onImportSheetFile?: (file: File) => Promise<{ ok: boolean; message: string }>;
  onImportLatexFile?: (file: File) => Promise<{ ok: boolean; message: string }>;
  onOpenManual?: (tool: SuiteKind) => void;
  onDeleteFile: (id: string) => void;
  onDuplicateFile: (id: string) => void;
  onTogglePin: (id: string) => void;
}

export const SuiteHubView: React.FC<SuiteHubViewProps> = ({
  files,
  onBackToLibrary,
  onOpenFile,
  onCreateFromTemplate,
  onImportDocFile,
  onImportSlideFile,
  onImportSheetFile,
  onImportLatexFile,
  onOpenManual,
  onDeleteFile,
  onDuplicateFile,
  onTogglePin,
}) => {
  const { t, formatRelativeTime } = useI18n();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [fileFilter, setFileFilter] = useState<"all" | SuiteKind>("all");
  const [templateFilter, setTemplateFilter] = useState<"all" | SuiteKind>("all");
  const [importBusyKind, setImportBusyKind] = useState<SuiteKind | "auto" | null>(null);
  const [importNotice, setImportNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const docImportInputRef = useRef<HTMLInputElement | null>(null);
  const slideImportInputRef = useRef<HTMLInputElement | null>(null);
  const sheetImportInputRef = useRef<HTMLInputElement | null>(null);
  const latexImportInputRef = useRef<HTMLInputElement | null>(null);
  const autoImportInputRef = useRef<HTMLInputElement | null>(null);

  const importBusy = importBusyKind !== null;

  const runImport = async (
    kind: SuiteKind | "auto",
    file: File,
    importer: ((f: File) => Promise<{ ok: boolean; message: string }>) | undefined
  ) => {
    if (!importer) return;
    setImportBusyKind(kind);
    setImportNotice(null);
    try {
      const res = await importer(file);
      if (!res.ok) {
        setImportNotice({ ok: false, text: res.message });
      }
    } catch (err) {
      setImportNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Could not import this file.",
      });
    } finally {
      setImportBusyKind(null);
    }
  };

  const handleKindImportChange = async (
    kind: SuiteKind,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const importer =
      kind === "doc"
        ? onImportDocFile
        : kind === "slide"
        ? onImportSlideFile
        : kind === "sheet"
        ? onImportSheetFile
        : onImportLatexFile;
    await runImport(kind, file, importer);
  };

  const handleAutoImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (/\.(tex|latex|bib|zip)$/.test(lower) && onImportLatexFile) {
      await runImport("auto", file, onImportLatexFile);
    } else if (/\.(pptx|odp|ppt|key)$/.test(lower) && onImportSlideFile) {
      await runImport("auto", file, onImportSlideFile);
    } else if (/\.(xlsx|ods|csv|tsv|json|xls|numbers)$/.test(lower) && onImportSheetFile) {
      await runImport("auto", file, onImportSheetFile);
    } else if (onImportDocFile) {
      await runImport("auto", file, onImportDocFile);
    } else if (onImportSlideFile) {
      await runImport("auto", file, onImportSlideFile);
    } else if (onImportSheetFile) {
      await runImport("auto", file, onImportSheetFile);
    } else if (onImportLatexFile) {
      await runImport("auto", file, onImportLatexFile);
    }
  };

  const suiteFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files
      .filter((f): f is WorkspaceFile & { kind: SuiteKind } => f.kind !== "pdf")
      .filter((f) => (fileFilter === "all" ? true : f.kind === fileFilter))
      .filter(
        (f) =>
          !q ||
          f.name.toLowerCase().includes(q) ||
          (f.summary && f.summary.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [files, fileFilter, search]);

  const kindBadge = (kind: SuiteKind) => {
    if (kind === "doc") {
      return {
        label: "MoonDoc",
        icon: FileText,
        box: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
        text: "text-[#1E40AF]",
      };
    }
    if (kind === "slide") {
      return {
        label: "MoonSlide",
        icon: Presentation,
        box: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
        text: "text-[#92400E]",
      };
    }
    if (kind === "latex") {
      return {
        label: "MoonLaTeX",
        icon: Sigma,
        box: "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]",
        text: "text-[#115E59]",
      };
    }
    return {
      label: "MoonSheet",
      icon: FileSpreadsheet,
      box: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]",
      text: "text-[#065F46]",
    };
  };

  const launchCards = [
    {
      kind: "doc" as const,
      name: "MoonDoc",
      desc: t("suite.docDesc"),
      cta: t("suite.newBlankDoc"),
      icon: FileText,
      accentBg: "bg-[#2563EB]",
      hoverBorder: "hover:border-[#93C5FD]",
      ctaText: "text-[#1D4ED8]",
      importEnabled: Boolean(onImportDocFile),
      importTitle: "Import .docx, .odt, .pdf, .md, .html, .rtf, or .txt",
      importClass:
        "border-[#BDD4EE] bg-[#EFF5FC] text-[#12345B] hover:border-[#1D4E89] hover:bg-[#E1EEFB]",
      onTriggerImport: () => docImportInputRef.current?.click(),
    },
    {
      kind: "slide" as const,
      name: "MoonSlide",
      desc: t("suite.slideDesc"),
      cta: t("suite.newBlankDeck"),
      icon: Presentation,
      accentBg: "bg-[#D97706]",
      hoverBorder: "hover:border-[#FCD34D]",
      ctaText: "text-[#B45309]",
      importEnabled: Boolean(onImportSlideFile),
      importTitle: "Import .pptx, .odp, .pdf, .md, or .txt presentation",
      importClass:
        "border-[#F4D5A6] bg-[#FFFBEB] text-[#78350F] hover:border-[#B45309] hover:bg-[#FEF3C7]",
      onTriggerImport: () => slideImportInputRef.current?.click(),
    },
    {
      kind: "sheet" as const,
      name: "MoonSheet",
      desc: t("suite.sheetDesc"),
      cta: t("suite.newBlankSheet"),
      icon: FileSpreadsheet,
      accentBg: "bg-[#059669]",
      hoverBorder: "hover:border-[#6EE7B7]",
      ctaText: "text-[#047857]",
      importEnabled: Boolean(onImportSheetFile),
      importTitle: "Import .xlsx, .ods, .csv, .tsv, .html, or .json spreadsheet",
      importClass:
        "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] hover:border-[#059669] hover:bg-[#D1FAE5]",
      onTriggerImport: () => sheetImportInputRef.current?.click(),
    },
    {
      kind: "latex" as const,
      name: "MoonLaTeX",
      desc: t("suite.latexDesc"),
      cta: t("suite.newBlankLatex"),
      icon: Sigma,
      accentBg: "bg-[#0F766E]",
      hoverBorder: "hover:border-[#5EEAD4]",
      ctaText: "text-[#0F766E]",
      importEnabled: Boolean(onImportLatexFile),
      importTitle: "Import .tex, .latex, .bib, or multi-file .zip LaTeX project",
      importClass:
        "border-[#99F6E4] bg-[#F0FDFA] text-[#115E59] hover:border-[#0F766E] hover:bg-[#CCFBF1]",
      onTriggerImport: () => latexImportInputRef.current?.click(),
    },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[#F4F6FA]">
      <input
        ref={docImportInputRef}
        type="file"
        accept={MOON_DOC_IMPORT_ACCEPT}
        onChange={(e) => void handleKindImportChange("doc", e)}
        className="hidden"
      />
      <input
        ref={slideImportInputRef}
        type="file"
        accept={MOON_SLIDE_IMPORT_ACCEPT}
        onChange={(e) => void handleKindImportChange("slide", e)}
        className="hidden"
      />
      <input
        ref={sheetImportInputRef}
        type="file"
        accept={MOON_SHEET_IMPORT_ACCEPT}
        onChange={(e) => void handleKindImportChange("sheet", e)}
        className="hidden"
      />
      <input
        ref={latexImportInputRef}
        type="file"
        accept={MOON_LATEX_IMPORT_ACCEPT}
        onChange={(e) => void handleKindImportChange("latex", e)}
        className="hidden"
      />
      <input
        ref={autoImportInputRef}
        type="file"
        accept={MOON_SUITE_IMPORT_ACCEPT}
        onChange={(e) => void handleAutoImportChange(e)}
        className="hidden"
      />

      {/* Digital Workspace Header */}
      <div className="border-b border-[#E2E6EE] bg-white">
        <div className={`mx-auto max-w-6xl ${isMobile ? "px-4 py-4" : "px-6 py-7"}`}>
          {!isMobile && (
            <button
              type="button"
              onClick={onBackToLibrary}
              className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#475569] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t("suite.backToLibrary")}
            </button>
          )}

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end sm:gap-4">
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                {t("suite.title")}
              </h1>
              <p className="mt-1 text-xs text-[#64748B] sm:text-sm">
                {t("suite.subtitle")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {(onImportDocFile ||
                onImportSlideFile ||
                onImportSheetFile ||
                onImportLatexFile) && (
                <button
                  type="button"
                  disabled={importBusy}
                  onClick={() => autoImportInputRef.current?.click()}
                  title="Import documents (.docx, .odt, .pdf, .md), presentations (.pptx, .odp), spreadsheets (.xlsx, .csv), or LaTeX (.tex)"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#BDD4EE] bg-[#EFF5FC] px-3 py-1.5 text-xs font-semibold text-[#12345B] shadow-2xs transition hover:border-[#1D4E89] hover:bg-[#E1EEFB] disabled:opacity-50 sm:px-3.5 sm:py-2"
                >
                  <Upload className="h-3.5 w-3.5 text-[#1D4E89]" />
                  {importBusy ? t("suite.importing") : t("suite.importFile")}
                </button>
              )}
              {onOpenManual && (
                <button
                  type="button"
                  onClick={() => onOpenManual("doc")}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] shadow-2xs transition hover:border-[#2563EB] hover:text-[#1D4ED8] sm:px-3.5 sm:py-2"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#2563EB]" />
                  {t("suite.usersManual")}
                </button>
              )}
            </div>
          </div>

          {importNotice && (
            <div
              className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                importNotice.ok
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
              }`}
            >
              {importNotice.text}
            </div>
          )}

          {/* 4 Workspace Editor Launch Cards */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-3.5 lg:grid-cols-4">
            {launchCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.kind}
                  onClick={() => onCreateFromTemplate(card.kind)}
                  className={`group flex cursor-pointer flex-col justify-between rounded-2xl border border-[#E2E6EE] bg-[#FAFBFD] p-3 text-left transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md sm:p-4 ${card.hoverBorder}`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl text-white sm:h-9 sm:w-9 ${card.accentBg}`}
                      >
                        <Icon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                      </span>
                      <Plus className="h-4 w-4 text-[#94A3B8] transition group-hover:text-[#0F172A]" />
                    </div>
                    <h2 className="mt-2.5 text-xs font-bold text-[#0F172A] sm:mt-3 sm:text-sm">
                      {card.name}
                    </h2>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#64748B] sm:mt-1 sm:line-clamp-none sm:text-xs">
                      {card.desc}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 sm:mt-4 sm:gap-2">
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold sm:text-xs ${card.ctaText}`}
                    >
                      {isMobile ? t("common.open") : card.cta}
                      <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5 sm:h-3.5 sm:w-3.5" />
                    </span>
                    <div className="flex items-center gap-1">
                      {card.importEnabled && (
                        <button
                          type="button"
                          disabled={importBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            card.onTriggerImport();
                          }}
                          title={card.importTitle}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition disabled:opacity-50 sm:px-2.5 sm:text-[11px] ${card.importClass}`}
                        >
                          <Upload className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                          {importBusyKind === card.kind ? t("suite.importing") : t("common.import")}
                        </button>
                      )}
                      {onOpenManual && !isMobile && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenManual(card.kind);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
                        >
                          <BookOpen className="h-3 w-3" />
                          {t("suite.guide")}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Container: Saved Workspace Files + Templates Gallery */}
      <div className={`mx-auto max-w-6xl space-y-8 ${isMobile ? "px-4 py-5" : "space-y-10 px-6 py-8"}`}>
        {/* Saved Workspace Files */}
        <section>
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">{t("suite.yourFiles")}</h2>
              <p className="text-xs text-[#64748B]">
                {t("suite.savedInBrowser", {
                  count: suiteFiles.length,
                  unit: suiteFiles.length === 1 ? t("common.file") : t("common.files"),
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("suite.filterPlaceholder")}
                  className="w-44 rounded-full border border-[#DCE1EA] bg-white py-1.5 pl-8 pr-3 text-xs text-[#0F172A] outline-none focus:border-[#2563EB]"
                />
              </div>
              <div className="flex flex-wrap rounded-full border border-[#DCE1EA] bg-white p-0.5 text-xs">
                {(
                  [
                    { id: "all", label: t("common.all") },
                    { id: "doc", label: t("suite.docs") },
                    { id: "slide", label: t("suite.slides") },
                    { id: "sheet", label: t("suite.sheets") },
                    { id: "latex", label: t("suite.latex") },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFileFilter(tab.id)}
                    className={`rounded-full px-3 py-1 font-semibold transition ${
                      fileFilter === tab.id
                        ? "bg-[#0F172A] text-white"
                        : "text-[#64748B] hover:text-[#0F172A]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {suiteFiles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white/80 p-8 text-center text-xs text-[#64748B]">
              {t("suite.emptySuite")}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {suiteFiles.map((f) => {
                const meta = kindBadge(f.kind);
                const Icon = meta.icon;
                return (
                  <div
                    key={f.id}
                    onClick={() => onOpenFile(f)}
                    className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#E2E6EE] bg-white p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:border-[#BFDBFE] hover:shadow-sm"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${meta.box}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#0F172A] group-hover:text-[#1D4ED8]">
                          {f.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                          <span className={`font-semibold ${meta.text}`}>{meta.label}</span>
                          <span>·</span>
                          <Clock className="h-3 w-3" />
                          <span>{formatRelativeTime(f.updatedAt)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePin(f.id);
                        }}
                        title={f.pinned ? t("library.removeFavorite") : t("library.addFavorite")}
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                      >
                        {f.pinned ? (
                          <PinOff className="h-3.5 w-3.5 text-[#2563EB]" />
                        ) : (
                          <Pin className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateFile(f.id);
                        }}
                        title={t("common.duplicate")}
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteFile(f.id);
                        }}
                        title={t("common.delete")}
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Templates Gallery */}
        <section>
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">{t("suite.templatesGallery")}</h2>
              <p className="text-xs text-[#64748B]">
                {STYLE_TEMPLATES.length} clean, text-free style templates across Docs, Slides, and
                Sheets, plus LaTeX starter templates.
              </p>
            </div>
            <div className="flex flex-wrap rounded-full border border-[#DCE1EA] bg-white p-0.5 text-xs">
              {(
                [
                  { id: "all", label: `${t("common.all")} (${STYLE_TEMPLATES.length})` },
                  { id: "doc", label: `${t("suite.docs")} (${STYLE_TEMPLATES.length})` },
                  { id: "slide", label: `${t("suite.slides")} (${STYLE_TEMPLATES.length})` },
                  { id: "sheet", label: `${t("suite.sheets")} (${STYLE_TEMPLATES.length})` },
                  { id: "latex", label: `${t("suite.latex")} (${LATEX_TEMPLATES.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTemplateFilter(tab.id)}
                  className={`rounded-full px-3 py-1 font-semibold transition ${
                    templateFilter === tab.id
                      ? "bg-[#2563EB] text-white"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {templateFilter === "latex" ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {LATEX_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => onCreateFromTemplate("latex", tpl.id)}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E2E6EE] bg-white text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#5EEAD4] hover:shadow-md"
                >
                  <div className="flex h-36 items-start justify-center overflow-hidden bg-[#EAF2F3] px-5 pt-4">
                    <div className="h-full w-full max-w-[230px] rounded-t-md border border-b-0 border-[#CBD5E1] bg-white p-3.5 shadow-sm">
                      <div className="mx-auto h-2 w-24 rounded-full bg-[#0F172A]" />
                      <div className="mx-auto mt-1 h-1 w-14 rounded-full bg-[#94A3B8]" />
                      <div className="my-2 h-px w-full bg-[#E2E8F0]" />
                      <div className="flex items-center justify-center rounded bg-[#F0FDFA] py-1.5 font-serif text-[11px] font-semibold text-[#0F766E]">
                        ∫ f(x) dx = F(b) − F(a)
                      </div>
                      <div className="mt-2 space-y-1">
                        <div className="h-1 w-full rounded-full bg-[#CBD5E1]" />
                        <div className="h-1 w-5/6 rounded-full bg-[#E2E8F0]" />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-[#99F6E4] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                          {tpl.category}
                        </span>
                        <span className="font-mono-code text-[10px] text-[#94A3B8]">
                          {tpl.paperSize.toUpperCase()}
                        </span>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-[#0F172A]">{tpl.name}</h3>
                      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#64748B]">
                        {tpl.description}
                      </p>
                    </div>
                    <div className="mt-3.5 border-t border-[#F1F5F9] pt-2.5">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F766E] group-hover:underline">
                        Open in MoonLaTeX
                        <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STYLE_TEMPLATES.map((tpl) => {
                const previewMode = templateFilter === "all" ? "suite" : templateFilter;
                const singleKind = templateFilter !== "all" ? templateFilter : null;

                return (
                  <div
                    key={tpl.id}
                    onClick={
                      singleKind ? () => onCreateFromTemplate(singleKind, tpl.id) : undefined
                    }
                    className={`group flex flex-col overflow-hidden rounded-2xl border border-[#E2E6EE] bg-white text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-md ${
                      singleKind ? "cursor-pointer" : ""
                    }`}
                  >
                    <TemplatePreview template={tpl} mode={previewMode} />

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-bold text-[#475569]">
                            {tpl.category}
                          </span>
                          <div className="flex items-center gap-1" title="Style palette">
                            {[tpl.pageBg, tpl.surfaceBg, tpl.accentColor, tpl.secondaryAccent].map(
                              (sw, idx) => (
                                <span
                                  key={idx}
                                  className="h-3 w-3 rounded-full border border-black/15"
                                  style={{ backgroundColor: sw }}
                                />
                              )
                            )}
                          </div>
                        </div>
                        <h3 className="mt-2 text-sm font-bold text-[#0F172A]">{tpl.name}</h3>
                        <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#64748B]">
                          {tpl.description}
                        </p>
                        <div className="mt-2 text-[10px] font-semibold text-[#94A3B8]">
                          {tpl.headingFont} · {tpl.bodyFont}
                        </div>
                      </div>

                      {singleKind ? (
                        <div className="mt-3.5 border-t border-[#F1F5F9] pt-2.5">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] group-hover:underline">
                            Open in{" "}
                            {singleKind === "doc"
                              ? "MoonDoc"
                              : singleKind === "slide"
                              ? "MoonSlide"
                              : "MoonSheet"}
                            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      ) : (
                        <div className="mt-3.5 grid grid-cols-3 gap-1.5 border-t border-[#F1F5F9] pt-3">
                          <button
                            type="button"
                            onClick={() => onCreateFromTemplate("doc", tpl.id)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] py-1.5 text-[11px] font-bold text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
                          >
                            <FileText className="h-3 w-3" /> Doc
                          </button>
                          <button
                            type="button"
                            onClick={() => onCreateFromTemplate("slide", tpl.id)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] py-1.5 text-[11px] font-bold text-[#B45309] transition hover:bg-[#FEF3C7]"
                          >
                            <Presentation className="h-3 w-3" /> Slide
                          </button>
                          <button
                            type="button"
                            onClick={() => onCreateFromTemplate("sheet", tpl.id)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] py-1.5 text-[11px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]"
                          >
                            <FileSpreadsheet className="h-3 w-3" /> Sheet
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
