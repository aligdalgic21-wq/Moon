import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Globe,
  HardDrive,
  Palette,
  Presentation,
  RotateCcw,
  Settings,
  Timer,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  MoonLatexData,
  MoonPdfData,
  ScratchpadNote,
  SheetCurrencyCode,
  WorkspaceFile,
  WorkspaceFileKind,
  WorkspaceSettings,
} from "../types/workspace";
import {
  DEFAULT_WORKSPACE_SETTINGS,
  estimateWorkspaceStorageBytes,
} from "../services/storage";
import { loadPdfBinary } from "../services/pdfBlobStore";
import { bytesToDataUrl, loadLatexAssetBytes } from "../services/latexAssetStore";
import { triggerFileDownload } from "../utils/pdfExport";
import { uint8ToBase64 } from "../utils/samplePdf";
import { clampFontSize } from "../utils/fonts";
import { ColorSwatchPicker } from "./ColorSwatchPicker";
import { FontFamilySelect } from "./FontFamilySelect";
import { FontSizeControl } from "./FontSizeControl";
import { MoonLogo } from "./MoonLogo";
import { GithubIcon } from "./GithubIcon";
import { LEGAL_OPERATOR, LEGAL_PATHS, type LegalPageId } from "../config/legal";
import { useI18n } from "../i18n";
import { useIsMobile } from "../hooks/useMobileLayout";

interface SettingsViewProps {
  settings: WorkspaceSettings;
  files: WorkspaceFile[];
  notes: ScratchpadNote[];
  onChangeSettings: (next: WorkspaceSettings) => void;
  onResetSettings: () => void;
  onImportBackup: (payload: {
    files?: WorkspaceFile[];
    notes?: ScratchpadNote[];
    settings?: Partial<WorkspaceSettings>;
  }) => void;
  onClearAllFiles: () => void;
  onClearAllNotes: () => void;
  onOpenLegal?: (page: LegalPageId) => void;
}

type SettingsSectionId = "general" | "doc" | "pdf" | "suite" | "storage";

const ACCENT_SWATCHES = [
  { name: "Crimson", value: "#B81D24" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Emerald Pine", value: "#15694E" },
  { name: "Warm Amber", value: "#B45309" },
  { name: "Deep Plum", value: "#6D285B" },
];

const PDF_INK_SWATCHES = [
  { name: "Crimson", value: "#B81D24" },
  { name: "Charcoal", value: "#1C1917" },
  { name: "Oxford Navy", value: "#1D4E89" },
  { name: "Emerald Pine", value: "#15694E" },
  { name: "Warm Amber", value: "#B45309" },
  { name: "Deep Plum", value: "#6D285B" },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  files,
  notes,
  onChangeSettings,
  onResetSettings,
  onImportBackup,
  onClearAllFiles,
  onClearAllNotes,
  onOpenLegal,
}) => {
  const { t, languages } = useI18n();
  const isMobile = useIsMobile();
  const [activeSection, setActiveSection] = useState<SettingsSectionId>("general");
  const [confirmClearFiles, setConfirmClearFiles] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const exportingBackupRef = useRef(false);

  const [timerDrafts, setTimerDrafts] = useState({
    focus: String(settings.focusMinutes),
    short: String(settings.shortBreakMinutes),
    long: String(settings.longBreakMinutes),
  });

  useEffect(() => {
    setTimerDrafts({
      focus: String(settings.focusMinutes),
      short: String(settings.shortBreakMinutes),
      long: String(settings.longBreakMinutes),
    });
  }, [settings.focusMinutes, settings.shortBreakMinutes, settings.longBreakMinutes]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const flash = (msg: string) => {
    setStatusBanner(msg);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setStatusBanner(null);
    }, 3200);
  };

  const patch = (partial: Partial<WorkspaceSettings>) => {
    onChangeSettings({ ...settings, ...partial });
    flash(t("settings.saved"));
  };

  const handleTimerDraftChange = (
    field: "focus" | "short" | "long",
    settingKey: "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes",
    min: number,
    max: number,
    raw: string
  ) => {
    setTimerDrafts((prev) => ({ ...prev, [field]: raw }));
    if (raw.trim() === "") return;
    const num = Number(raw);
    if (Number.isInteger(num) && num >= min && num <= max) {
      patch({ [settingKey]: num });
    }
  };

  const handleTimerDraftBlur = (
    field: "focus" | "short" | "long",
    settingKey: "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes",
    min: number,
    max: number,
    fallback: number
  ) => {
    const raw = timerDrafts[field].trim();
    const num = Number(raw);
    const clamped =
      raw !== "" && Number.isFinite(num)
        ? Math.max(min, Math.min(max, Math.round(num)))
        : fallback;
    setTimerDrafts((prev) => ({ ...prev, [field]: String(clamped) }));
    if (settings[settingKey] !== clamped) {
      patch({ [settingKey]: clamped });
    }
  };

  const counts = useMemo(
    () => ({
      pdf: files.filter((f) => f.kind === "pdf").length,
      doc: files.filter((f) => f.kind === "doc").length,
      slide: files.filter((f) => f.kind === "slide").length,
      sheet: files.filter((f) => f.kind === "sheet").length,
      latex: files.filter((f) => f.kind === "latex").length,
      storageKb: Math.max(1, Math.round(estimateWorkspaceStorageBytes() / 1024)),
    }),
    [files, notes, settings]
  );

  const handleExportBackup = async () => {
    if (exportingBackupRef.current) return;
    exportingBackupRef.current = true;
    try {
      const exportedFiles = await Promise.all(
        files.map(async (f) => {
          if (f.kind === "pdf" && f.data && typeof f.data === "object") {
            const pdfData = f.data as MoonPdfData;
            if (!pdfData.pdfBase64) {
              const bytes = await loadPdfBinary(pdfData.blobKey || f.id);
              if (bytes && bytes.byteLength > 0) {
                return {
                  ...f,
                  data: {
                    ...pdfData,
                    pdfBase64: uint8ToBase64(bytes),
                    byteLength: bytes.byteLength,
                  },
                };
              }
            }
          }
          if (f.kind === "latex" && f.data && typeof f.data === "object") {
            const latexData = f.data as MoonLatexData;
            if (Array.isArray(latexData.files) && latexData.files.length > 0) {
              const hydratedFiles = await Promise.all(
                latexData.files.map(async (af) => {
                  if (af.blobKey && af.textContent === undefined) {
                    const rec = await loadLatexAssetBytes(af.blobKey);
                    if (rec && rec.bytes.byteLength > 0) {
                      return {
                        ...af,
                        dataUrl: bytesToDataUrl(rec.bytes, rec.mimeType || af.mimeType),
                      };
                    }
                  }
                  return af;
                })
              );
              return { ...f, data: { ...latexData, files: hydratedFiles } };
            }
          }
          return f;
        })
      );
      const bundle = {
        app: "Moon Workspace",
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
        files: exportedFiles,
        notes,
      };
      const stamp = new Date().toISOString().slice(0, 10);
      triggerFileDownload(
        JSON.stringify(bundle, null, 2),
        `moon-workspace-backup-${stamp}.json`,
        "application/json"
      );
      flash("Downloaded full Moon workspace backup (.json)");
    } catch {
      flash("Could not export workspace backup");
    } finally {
      exportingBackupRef.current = false;
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        files?: WorkspaceFile[];
        notes?: ScratchpadNote[];
        settings?: Partial<WorkspaceSettings>;
      };
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid backup format");
      }
      const allowedKinds = new Set<WorkspaceFileKind>(["pdf", "doc", "slide", "sheet", "latex"]);
      const validFiles = Array.isArray(parsed.files)
        ? parsed.files.filter(
            (f) =>
              f &&
              typeof f === "object" &&
              typeof f.id === "string" &&
              typeof f.name === "string" &&
              allowedKinds.has(f.kind)
          )
        : undefined;
      const validNotes = Array.isArray(parsed.notes)
        ? parsed.notes.filter(
            (n) =>
              n &&
              typeof n === "object" &&
              typeof n.id === "string" &&
              typeof n.text === "string"
          )
        : undefined;
      const validSettings =
        parsed.settings && typeof parsed.settings === "object" && !Array.isArray(parsed.settings)
          ? parsed.settings
          : undefined;
      if (!validFiles && !validNotes && !validSettings) {
        throw new Error("Invalid backup format");
      }
      onImportBackup({
        files: validFiles,
        notes: validNotes,
        settings: validSettings,
      });
      flash(`Imported workspace backup from ${file.name}`);
    } catch {
      flash("Could not read backup JSON file");
    }
    e.target.value = "";
  };

  const navItems: Array<{
    id: SettingsSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    { id: "general", label: t("settings.navGeneral"), icon: Palette, accent: "text-[#B81D24]" },
    { id: "doc", label: t("settings.navDoc"), icon: FileText, accent: "text-[#1D4E89]" },
    { id: "pdf", label: t("settings.navPdf"), icon: FileCheck2, accent: "text-[#B81D24]" },
    { id: "suite", label: t("settings.navSuite"), icon: Presentation, accent: "text-[#B45309]" },
    { id: "storage", label: t("settings.navStorage"), icon: Database, accent: "text-[#15694E]" },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[#FAF8F8]">
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Page Header */}
      <div className="border-b border-[#EAE2E2] bg-white">
        <div
          className={`mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 ${
            isMobile ? "px-4 py-4" : "gap-4 px-6 py-7"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#F3C6C8] bg-[#FDF2F2] text-[#B81D24] sm:h-11 sm:w-11">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-[#1C1917] sm:text-2xl">
                {t("settings.title")}
              </h1>
              <p className="mt-0.5 text-xs text-[#57534E]">
                {t("settings.subtitle")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {statusBanner && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B6DFCF] bg-[#EEF8F4] px-3 py-1 text-xs font-semibold text-[#0D4A36]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {statusBanner}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                onResetSettings();
                flash(t("settings.resetDone"));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DEDE] bg-white px-3 py-1.5 text-xs font-semibold text-[#57534E] transition hover:border-[#B81D24] hover:text-[#B81D24] sm:px-3.5 sm:py-2"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("settings.resetDefaults")}
            </button>
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div
        className={`mx-auto grid max-w-5xl grid-cols-1 md:grid-cols-12 ${
          isMobile ? "gap-4 px-4 py-4" : "gap-6 px-6 py-8"
        }`}
      >
        {/* Left Category Rail (horizontal pills on narrow viewports) */}
        <aside className="md:col-span-4 lg:col-span-3 space-y-1.5">
          <div
            className={
              isMobile
                ? "no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1"
                : "space-y-1.5"
            }
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={
                    isMobile
                      ? `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-[#B81D24] bg-[#B81D24] text-white shadow-2xs"
                            : "border-[#E6DEDE] bg-white text-[#57534E]"
                        }`
                      : `flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                          active
                            ? "border-[#E6DEDE] bg-white text-[#1C1917] shadow-2xs"
                            : "border-transparent text-[#57534E] hover:bg-white/70 hover:text-[#1C1917]"
                        }`
                  }
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isMobile
                        ? active
                          ? "text-white"
                          : "text-[#78716C]"
                        : active
                        ? item.accent
                        : "text-[#78716C]"
                    }`}
                  />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className={`${isMobile ? "hidden" : "mt-6"} rounded-2xl border border-[#EAE2E2] bg-white p-4`}>
            <div className="flex items-center gap-2.5">
              <MoonLogo size={26} />
              <div className="min-w-0">
                <div className="font-display text-xs font-extrabold text-[#1C1917]">Moon</div>
                <div className="truncate text-[11px] text-[#78716C]">{LEGAL_OPERATOR.domain}</div>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-[#57534E]">
              {t("settings.localPrivacy")}
            </p>
            <div className="mt-3 border-t border-[#F1EAEA] pt-3">
              <a
                href={LEGAL_OPERATOR.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-between gap-2 rounded-xl border border-[#EAE2E2] bg-[#FAF8F8] px-2.5 py-2 text-xs font-semibold text-[#1C1917] transition hover:border-[#B81D24] hover:bg-white hover:text-[#B81D24]"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <GithubIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">GitHub</span>
                </span>
                <ExternalLink className="h-3 w-3 shrink-0 text-[#78716C]" />
              </a>
            </div>
            {onOpenLegal && (
              <div className="mt-3.5 border-t border-[#F1EAEA] pt-3 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#8C8480]">
                  {t("legal.sectionTitle")}
                </div>
                <div className="flex flex-col gap-0.5 text-xs font-medium text-[#57534E]">
                  {(
                    [
                      { id: "privacy", label: t("legal.privacyFull") },
                      { id: "terms", label: t("legal.termsFull") },
                      { id: "legal", label: t("legal.legalFull") },
                      { id: "licenses", label: t("legal.licensesFull") },
                    ] as const
                  ).map((item) => (
                    <a
                      key={item.id}
                      href={LEGAL_PATHS[item.id]}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenLegal(item.id);
                      }}
                      className="rounded-lg px-2 py-1 transition hover:bg-[#FAF6F6] hover:text-[#B81D24]"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Right Settings Content Cards */}
        <div className="md:col-span-8 lg:col-span-9 space-y-5">
          {activeSection === "general" && (
            <section className="rounded-2xl border border-[#E6DEDE] bg-white p-6 space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#1C1917]">{t("settings.generalHeading")}</h2>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  {t("settings.generalDesc")}
                </p>
              </div>

              <div className="space-y-5">
                {/* Language Picker Grid (English + 12 Languages) */}
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#292524]">
                    <Globe className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>{t("settings.languageHeading")}</span>
                    <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 font-mono-code text-[10px] font-bold text-[#1D4ED8]">
                      {languages.length}
                    </span>
                  </div>
                  <p className="mb-3 text-[11px] text-[#78716C]">
                    {t("settings.languageDesc")}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {languages.map((item) => {
                      const active = settings.language === item.code;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => patch({ language: item.code })}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                            active
                              ? "border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A] shadow-2xs"
                              : "border-[#E6DEDE] bg-[#FAF8F8] text-[#292524] hover:border-[#2563EB]/60 hover:bg-white"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold">{item.nativeName}</div>
                            <div className="truncate text-[10px] text-[#78716C]">
                              {item.englishName}
                            </div>
                          </div>
                          {active ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                          ) : (
                            <span className="shrink-0 font-mono-code text-[10px] font-semibold text-[#A8A29E]">
                              {item.code.toUpperCase()}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[#F2ECEC] pt-4">
                  <label className="mb-1.5 block text-xs font-semibold text-[#292524]">
                    {t("settings.authorName")}
                  </label>
                  <input
                    type="text"
                    value={settings.displayName}
                    onChange={(e) => patch({ displayName: e.target.value })}
                    placeholder="Workspace Author"
                    className="w-full max-w-sm rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3.5 py-2 text-sm text-[#1C1917] outline-none transition focus:border-[#B81D24] focus:bg-white"
                  />
                  <p className="mt-1 text-[11px] text-[#78716C]">
                    {t("settings.authorDesc")}
                  </p>
                </div>

                <div className="border-t border-[#F2ECEC] pt-4">
                  <div className="mb-2 text-xs font-semibold text-[#292524]">
                    {t("settings.accentColor")}
                  </div>
                  <ColorSwatchPicker
                    label="Accent"
                    options={ACCENT_SWATCHES}
                    value={settings.accentColor}
                    onChange={(accentColor) => patch({ accentColor })}
                  />
                  <p className="mt-1.5 text-[11px] text-[#78716C]">
                    {t("settings.accentDesc")}
                  </p>
                </div>

                <div className="border-t border-[#F2ECEC] pt-4 space-y-3">
                  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#EFEAEA] bg-[#FAF8F8] px-4 py-3">
                    <div>
                      <div className="text-xs font-semibold text-[#1C1917]">{t("settings.compactBar")}</div>
                      <div className="text-[11px] text-[#57534E]">
                        {t("settings.compactBarDesc")}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.compactHeader}
                      onChange={(e) => patch({ compactHeader: e.target.checked })}
                      className="h-4 w-4 accent-[#B81D24]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#EFEAEA] bg-[#FAF8F8] px-4 py-3">
                    <div>
                      <div className="text-xs font-semibold text-[#1C1917]">{t("settings.reduceMotion")}</div>
                      <div className="text-[11px] text-[#57534E]">
                        {t("settings.reduceMotionDesc")}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.reduceMotion}
                      onChange={(e) => patch({ reduceMotion: e.target.checked })}
                      className="h-4 w-4 accent-[#B81D24]"
                    />
                  </label>
                </div>
              </div>
            </section>
          )}

          {activeSection === "doc" && (
            <section className="rounded-2xl border border-[#E6DEDE] bg-white p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#1C1917]">{t("settings.navDoc")}</h2>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  {t("settings.docDesc")}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#292524]">
                    {t("settings.defaultPageSize")}
                  </label>
                  <select
                    value={settings.docPageSize}
                    onChange={(e) =>
                      patch({ docPageSize: e.target.value as "letter" | "a4" })
                    }
                    className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#1D4E89] focus:bg-white"
                  >
                    <option value="letter">{t("combine.sizeLetter")}</option>
                    <option value="a4">{t("combine.sizeA4")}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#292524]">
                    {t("settings.defaultMargins")}
                  </label>
                  <select
                    value={settings.docMargins}
                    onChange={(e) =>
                      patch({ docMargins: e.target.value as "normal" | "narrow" | "wide" })
                    }
                    className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#1D4E89] focus:bg-white"
                  >
                    <option value="normal">{t("settings.marginNormal")}</option>
                    <option value="narrow">{t("settings.marginNarrow")}</option>
                    <option value="wide">{t("settings.marginWide")}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#292524]">
                    {t("settings.defaultFontFamily")}
                  </label>
                  <FontFamilySelect
                    value={settings.docFontFamily}
                    onChange={(docFontFamily) => patch({ docFontFamily })}
                    className="w-full py-2"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#292524]">
                    {t("settings.defaultFontSize")}
                  </label>
                  <FontSizeControl
                    value={clampFontSize(parseInt(settings.docFontSize, 10) || 15)}
                    onChange={(sz) => patch({ docFontSize: `${sz}px` })}
                    min={6}
                    max={100}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#EFEAEA] bg-[#FAF8F8] px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#1C1917]">
                    {t("settings.showPageNumbers")}
                  </div>
                  <div className="text-[11px] text-[#57534E]">
                    {t("settings.showPageNumbersDesc")}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.docShowPageNumbers}
                  onChange={(e) => patch({ docShowPageNumbers: e.target.checked })}
                  className="h-4 w-4 accent-[#1D4E89]"
                />
              </label>
            </section>
          )}

          {activeSection === "pdf" && (
            <section className="rounded-2xl border border-[#E6DEDE] bg-white p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#1C1917]">{t("settings.navPdf")}</h2>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  {t("settings.pdfDesc")}
                </p>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-[#292524]">
                  {t("settings.defaultInkColor")}
                </div>
                <ColorSwatchPicker
                  label="Ink"
                  options={PDF_INK_SWATCHES}
                  value={settings.pdfInkColor}
                  onChange={(pdfInkColor) => patch({ pdfInkColor })}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#F2ECEC] pt-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#292524]">
                    {t("settings.defaultZoom")}
                  </label>
                  <select
                    value={settings.pdfDefaultZoom}
                    onChange={(e) => patch({ pdfDefaultZoom: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#B81D24] focus:bg-white"
                  >
                    <option value={0.85}>85%</option>
                    <option value={1}>100%</option>
                    <option value={1.1}>110%</option>
                    <option value={1.25}>125%</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#292524]">
                    {t("settings.defaultWatermark")}
                  </label>
                  <input
                    type="text"
                    value={settings.pdfDefaultWatermark}
                    onChange={(e) => patch({ pdfDefaultWatermark: e.target.value })}
                    placeholder={t("pdf.watermarkPlaceholder")}
                    className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 text-xs text-[#1C1917] outline-none focus:border-[#B81D24] focus:bg-white"
                  />
                </div>
              </div>

              <div className="border-t border-[#F2ECEC] pt-4 space-y-3">
                <div>
                  <div className="text-xs font-bold text-[#1C1917]">
                    {t("settings.stylusHeading")}
                  </div>
                  <div className="text-[11px] text-[#57534E]">
                    {t("settings.stylusDesc")}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#EFEAEA] bg-[#FAF8F8] px-4 py-3">
                  <div>
                    <div className="text-xs font-semibold text-[#1C1917]">
                      {t("toolbar.fingerDrawing")}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!settings.pdfPalmRejection}
                    onChange={(e) => patch({ pdfPalmRejection: !e.target.checked })}
                    className="h-4 w-4 accent-[#B81D24]"
                  />
                </label>

                {(
                  [
                    { key: "pdfGestureHoldShape" as const, title: t("toolbar.holdShape") },
                    { key: "pdfGestureTouchUndoRedo" as const, title: t("toolbar.touchUndoRedo") },
                    { key: "pdfGestureQuickRadial" as const, title: t("toolbar.quickRadial") },
                    { key: "pdfGestureBarrelToggle" as const, title: t("toolbar.barrelToggle") },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#EFEAEA] bg-[#FAF8F8] px-4 py-2.5"
                  >
                    <div className="text-xs font-semibold text-[#1C1917]">{item.title}</div>
                    <input
                      type="checkbox"
                      checked={settings[item.key]}
                      onChange={(e) => patch({ [item.key]: e.target.checked })}
                      className="h-4 w-4 accent-[#B81D24]"
                    />
                  </label>
                ))}
              </div>
            </section>
          )}

          {activeSection === "suite" && (
            <section className="rounded-2xl border border-[#E6DEDE] bg-white p-6 space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#1C1917]">
                  {t("settings.suiteHeading")}
                </h2>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  {t("settings.suiteDesc")}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#292524]">
                    <Presentation className="h-3.5 w-3.5 text-[#B45309]" />
                    {t("settings.slideLayout")}
                  </label>
                  <select
                    value={settings.slideStarterLayout}
                    onChange={(e) =>
                      patch({
                        slideStarterLayout: e.target.value as "title" | "title-content" | "blank",
                      })
                    }
                    className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#B45309] focus:bg-white"
                  >
                    <option value="title">Title Slide</option>
                    <option value="title-content">Title &amp; Content</option>
                    <option value="blank">{t("pdf.blankPage")}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#292524]">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#15694E]" />
                    {t("settings.sheetCurrency")}
                  </label>
                  <select
                    value={settings.sheetCurrency}
                    onChange={(e) =>
                      patch({ sheetCurrency: e.target.value as SheetCurrencyCode })
                    }
                    className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#15694E] focus:bg-white"
                  >
                    <option value="USD">US Dollar ($)</option>
                    <option value="EUR">Euro (€)</option>
                    <option value="GBP">British Pound (£)</option>
                    <option value="JPY">Japanese Yen (¥)</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-[#F2ECEC] pt-4">
                <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
                  <Timer className="h-4 w-4 text-[#B81D24]" />
                  {t("settings.timerHeading")}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                      {t("settings.focusSession")}
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={90}
                      value={timerDrafts.focus}
                      onChange={(e) =>
                        handleTimerDraftChange("focus", "focusMinutes", 5, 90, e.target.value)
                      }
                      onBlur={() =>
                        handleTimerDraftBlur("focus", "focusMinutes", 5, 90, 25)
                      }
                      className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 font-mono-code text-xs font-semibold text-[#1C1917] outline-none focus:border-[#B81D24] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                      {t("settings.shortBreak")}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={timerDrafts.short}
                      onChange={(e) =>
                        handleTimerDraftChange(
                          "short",
                          "shortBreakMinutes",
                          1,
                          30,
                          e.target.value
                        )
                      }
                      onBlur={() =>
                        handleTimerDraftBlur("short", "shortBreakMinutes", 1, 30, 5)
                      }
                      className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 font-mono-code text-xs font-semibold text-[#1C1917] outline-none focus:border-[#B81D24] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#57534E]">
                      {t("settings.longBreak")}
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={60}
                      value={timerDrafts.long}
                      onChange={(e) =>
                        handleTimerDraftChange("long", "longBreakMinutes", 5, 60, e.target.value)
                      }
                      onBlur={() =>
                        handleTimerDraftBlur("long", "longBreakMinutes", 5, 60, 15)
                      }
                      className="w-full rounded-xl border border-[#DDD4D4] bg-[#FAF8F8] px-3 py-2 font-mono-code text-xs font-semibold text-[#1C1917] outline-none focus:border-[#B81D24] focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeSection === "storage" && (
            <section className="rounded-2xl border border-[#E6DEDE] bg-white p-6 space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#1C1917]">{t("settings.storageHeading")}</h2>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    {t("settings.storageDesc")}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B6DFCF] bg-[#EEF8F4] px-3 py-1 font-mono-code text-[11px] font-bold text-[#0D4A36]">
                  <HardDrive className="h-3.5 w-3.5" />
                  {t("settings.usedStorage", { kb: counts.storageKb })}
                </span>
              </div>

              {/* Storage Breakdown Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: "MoonPDF", value: counts.pdf, cls: "border-[#F3C6C8] bg-[#FDF2F2] text-[#88131A]" },
                  { label: "MoonDoc", value: counts.doc, cls: "border-[#BDD4EE] bg-[#EFF5FC] text-[#12345B]" },
                  { label: "MoonSlide", value: counts.slide, cls: "border-[#F4D5A6] bg-[#FEF7EC] text-[#78350F]" },
                  { label: "MoonSheet", value: counts.sheet, cls: "border-[#B6DFCF] bg-[#EEF8F4] text-[#0D4A36]" },
                  { label: "MoonLaTeX", value: counts.latex, cls: "border-[#99F6E4] bg-[#F0FDFA] text-[#115E59]" },
                  { label: t("common.notes"), value: notes.length, cls: "border-[#E6DEDE] bg-[#FAF8F8] text-[#1C1917]" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`rounded-xl border px-3 py-2.5 text-center ${stat.cls}`}
                  >
                    <div className="text-lg font-extrabold">{stat.value}</div>
                    <div className="text-[11px] font-semibold">{stat.label}</div>
                  </div>
                ))}
              </div>

              {/* Export / Import Backup */}
              <div className="flex flex-wrap items-center gap-3 border-t border-[#F2ECEC] pt-4">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#15694E] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0F523C]"
                >
                  <Download className="h-4 w-4" />
                  {t("settings.exportBackup")}
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DDD4D4] bg-white px-4 py-2.5 text-xs font-semibold text-[#1C1917] transition hover:border-[#1D4E89] hover:text-[#1D4E89]"
                >
                  <Upload className="h-4 w-4" />
                  {t("settings.importBackup")}
                </button>
              </div>

              {/* Danger Zone */}
              <div className="rounded-xl border border-[#F3C6C8] bg-[#FDF2F2]/60 p-4 space-y-3">
                <div className="text-xs font-bold text-[#88131A]">{t("settings.localCleanup")}</div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {!confirmClearFiles ? (
                    <button
                      type="button"
                      disabled={files.length === 0}
                      onClick={() => setConfirmClearFiles(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#F3C6C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#B81D24] hover:bg-[#FDF2F2] disabled:opacity-45"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t("settings.clearFiles", { count: files.length })}
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#88131A]">
                        {t("settings.confirmDeleteAll", { count: files.length })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllFiles();
                          setConfirmClearFiles(false);
                          flash(t("settings.saved"));
                        }}
                        className="rounded-lg bg-[#B81D24] px-3 py-1 text-xs font-semibold text-white hover:bg-[#96161C]"
                      >
                        {t("settings.yesDeleteAll")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearFiles(false)}
                        className="rounded-lg border border-[#DDD4D4] bg-white px-3 py-1 text-xs font-semibold text-[#57534E]"
                      >
                        {t("common.cancel")}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={notes.length === 0}
                    onClick={() => {
                      onClearAllNotes();
                      flash(t("settings.saved"));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-3 py-1.5 text-xs font-semibold text-[#57534E] hover:border-[#B81D24] hover:text-[#B81D24] disabled:opacity-45"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t("settings.clearNotes", { count: notes.length })}
                  </button>
                </div>
                <p className="text-[11px] text-[#78716C]">
                  Resetting defaults restores standard Moon preferences (
                  {DEFAULT_WORKSPACE_SETTINGS.docPageSize.toUpperCase()},{" "}
                  {DEFAULT_WORKSPACE_SETTINGS.docFontFamily},{" "}
                  {DEFAULT_WORKSPACE_SETTINGS.sheetCurrency}) without deleting your files.
                </p>
              </div>
            </section>
          )}
          {isMobile && (
            <div className="mt-4 rounded-2xl border border-[#EAE2E2] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <MoonLogo size={24} />
                  <div className="min-w-0">
                    <div className="font-display text-xs font-extrabold text-[#1C1917]">Moon</div>
                    <div className="truncate text-[11px] text-[#78716C]">{LEGAL_OPERATOR.domain}</div>
                  </div>
                </div>
                <a
                  href={LEGAL_OPERATOR.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE2E2] bg-[#FAF8F8] px-3 py-1 text-xs font-semibold text-[#1C1917]"
                >
                  <GithubIcon className="h-3.5 w-3.5" />
                  <span>GitHub</span>
                </a>
              </div>
              {onOpenLegal && (
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-[#F1EAEA] pt-3 text-xs font-medium text-[#57534E]">
                  {(
                    [
                      { id: "privacy", label: t("legal.privacyFull") },
                      { id: "terms", label: t("legal.termsFull") },
                      { id: "legal", label: t("legal.legalFull") },
                      { id: "licenses", label: t("legal.licenses") },
                    ] as const
                  ).map((item) => (
                    <a
                      key={item.id}
                      href={LEGAL_PATHS[item.id]}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenLegal(item.id);
                      }}
                      className="transition hover:text-[#B81D24] hover:underline"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
