import React, { useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Plus,
  Presentation,
  Sigma,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { MoonPdfData, WorkspaceFile } from "../types/workspace";
import {
  combineFilesIntoSinglePdf,
  combineKindLabel,
  detectCombineKind,
  type CombineItemKind,
  type CombinePageSize,
  type CombineQueueItem,
} from "../utils/fileCombiner";
import { uid } from "../utils/templates";
import { useI18n } from "../i18n";

interface PdfCombineModalProps {
  open: boolean;
  onClose: () => void;
  currentPdfName?: string;
  currentPdfBytes?: Uint8Array | null;
  currentPdfData?: Partial<MoonPdfData>;
  workspaceFiles: WorkspaceFile[];
  onCombined: (bytes: Uint8Array, fileName: string, totalPages: number, warnings: string[]) => void;
}

const ACCEPTED_EXTENSIONS =
  ".pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.docx,.xlsx,.pptx,.csv,.html,.htm,.txt,.md,.json,.tex";

function formatSize(bytes: number): string {
  if (bytes <= 0) return "Workspace";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function badgeColorsFor(kind: CombineItemKind): string {
  switch (kind) {
    case "pdf":
    case "moonpdf":
      return "border-[#F3C6C8] bg-[#FDF2F2] text-[#96161C]";
    case "image":
      return "border-[#E8CBE0] bg-[#FAF1F7] text-[#6D285B]";
    case "docx":
    case "moondoc":
    case "html":
    case "text":
      return "border-[#BDD4EE] bg-[#EFF5FC] text-[#12345B]";
    case "xlsx":
    case "csv":
    case "moonsheet":
      return "border-[#B6DFCF] bg-[#EEF8F4] text-[#0D4A36]";
    case "pptx":
    case "moonslide":
      return "border-[#F4D5A6] bg-[#FEF7EC] text-[#78350F]";
    case "moonlatex":
      return "border-[#99F6E4] bg-[#F0FDFA] text-[#115E59]";
  }
}

export const PdfCombineModal: React.FC<PdfCombineModalProps> = ({
  open,
  onClose,
  currentPdfName,
  currentPdfBytes,
  currentPdfData,
  workspaceFiles,
  onCombined,
}) => {
  const { t } = useI18n();
  const [queue, setQueue] = useState<CombineQueueItem[]>([]);
  const [outputName, setOutputName] = useState("Combined Document.pdf");
  const [pageSize, setPageSize] = useState<CombinePageSize>("auto");
  const [dragOver, setDragOver] = useState(false);
  const [showWorkspacePicker, setShowWorkspacePicker] = useState(false);
  const [combining, setCombining] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const addLocalFiles = async (fileList: FileList | File[]) => {
    if (combining) return;
    const arr = Array.from(fileList);
    if (!arr.length) return;
    setErrorText(null);
    const added: CombineQueueItem[] = [];
    let failedCount = 0;
    for (const f of arr) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        added.push({
          id: uid("cmb"),
          name: f.name,
          kind: detectCombineKind(f.name, f.type),
          sizeBytes: bytes.byteLength,
          bytes,
          mime: f.type,
        });
      } catch {
        failedCount++;
      }
    }
    if (added.length > 0) {
      setQueue((prev) => [...prev, ...added]);
    }
    if (failedCount > 0) {
      setErrorText(
        failedCount === 1
          ? "1 selected file could not be read."
          : `${failedCount} selected files could not be read.`
      );
    }
  };

  const addCurrentPdf = () => {
    if (combining || !currentPdfBytes) return;
    setErrorText(null);
    setQueue((prev) => [
      ...prev,
      {
        id: uid("cmb"),
        name: currentPdfName || "Current Document.pdf",
        kind: "moonpdf",
        sizeBytes: currentPdfBytes.byteLength,
        currentPdf: {
          bytes: currentPdfBytes,
          data: currentPdfData,
        },
      },
    ]);
  };

  const addWorkspaceFile = (wf: WorkspaceFile) => {
    if (combining) return;
    setErrorText(null);
    const kindMap: Record<WorkspaceFile["kind"], CombineItemKind> = {
      doc: "moondoc",
      slide: "moonslide",
      sheet: "moonsheet",
      latex: "moonlatex",
      pdf: "moonpdf",
    };
    setQueue((prev) => [
      ...prev,
      {
        id: uid("cmb"),
        name: wf.name,
        kind: kindMap[wf.kind],
        sizeBytes: 0,
        workspaceFile: wf,
      },
    ]);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setQueue((prev) => {
      const target = idx + dir;
      if (idx < 0 || idx >= prev.length || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeItem = (id: string) => {
    if (combining) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCombine = async () => {
    if (combining) return;
    if (queue.length === 0) {
      setErrorText("Add at least one file to combine into a PDF.");
      return;
    }
    setCombining(true);
    setErrorText(null);
    try {
      const result = await combineFilesIntoSinglePdf(queue, pageSize, (idx, total, name) => {
        setProgressText(`Processing ${idx + 1} of ${total}: ${name}`);
      });
      const cleanName = outputName.trim()
        ? outputName.trim().toLowerCase().endsWith(".pdf")
          ? outputName.trim()
          : `${outputName.trim()}.pdf`
        : "Combined Document.pdf";
      onCombined(result.bytes, cleanName, result.totalPages, result.warnings);
      setQueue([]);
      setProgressText(null);
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : "Could not combine the selected files."
      );
    } finally {
      setCombining(false);
      setProgressText(null);
    }
  };

  const workspaceIcon = (kind: WorkspaceFile["kind"]) => {
    if (kind === "pdf") return <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" />;
    if (kind === "doc") return <FileText className="h-3.5 w-3.5 text-[#1D4E89]" />;
    if (kind === "slide") return <Presentation className="h-3.5 w-3.5 text-[#B45309]" />;
    if (kind === "latex") return <Sigma className="h-3.5 w-3.5 text-[#0F766E]" />;
    return <FileSpreadsheet className="h-3.5 w-3.5 text-[#15694E]" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !combining) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E6DEDE] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFE8E8] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#B81D24]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1C1917]">{t("combine.title")}</h2>
              <p className="text-[11px] text-[#78716C]">
                {t("combine.subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={combining}
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#F5F0F0] hover:text-[#1C1917] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_EXTENSIONS}
            onChange={(e) => {
              if (e.target.files) void addLocalFiles(e.target.files);
              e.target.value = "";
            }}
            className="hidden"
          />

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!combining && e.dataTransfer.files?.length) {
                void addLocalFiles(e.dataTransfer.files);
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
              dragOver
                ? "border-[#B81D24] bg-[#FDF2F2]"
                : "border-[#DDD4D4] bg-[#FAF8F8] hover:border-[#B81D24]/60"
            }`}
          >
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#B81D24] shadow-2xs">
              <Upload className="h-5 w-5" />
            </div>
            <div className="mt-2.5 text-xs font-bold text-[#1C1917]">
              {t("combine.dropTitle")}
            </div>
            <div className="mt-1 text-[11px] text-[#78716C]">
              {t("combine.dropSub")}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={combining}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B81D24] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#96161C] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" /> {t("combine.addDevice")}
              </button>
              {currentPdfBytes && currentPdfBytes.byteLength > 0 && (
                <button
                  type="button"
                  disabled={combining}
                  onClick={addCurrentPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-3 py-1.5 text-xs font-semibold text-[#292524] hover:border-[#B81D24] hover:text-[#B81D24] disabled:opacity-40"
                >
                  <FileCheck2 className="h-3.5 w-3.5 text-[#B81D24]" /> {t("combine.includeCurrent")}
                </button>
              )}
              {workspaceFiles.length > 0 && (
                <button
                  type="button"
                  disabled={combining}
                  onClick={() => setShowWorkspacePicker((s) => !s)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                    showWorkspacePicker
                      ? "border-[#B81D24] bg-[#FDF2F2] text-[#96161C]"
                      : "border-[#E6DEDE] bg-white text-[#292524] hover:border-[#B81D24]"
                  }`}
                >
                  <FolderPlus className="h-3.5 w-3.5" /> {t("combine.addWorkspace", { count: workspaceFiles.length })}
                </button>
              )}
            </div>
          </div>

          {/* Saved Moon Workspace Picker */}
          {showWorkspacePicker && workspaceFiles.length > 0 && (
            <div className="rounded-xl border border-[#E6DEDE] bg-[#FAF8F8] p-3">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                Click any Moon file to append to the PDF queue
              </div>
              <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {workspaceFiles.map((wf) => (
                  <button
                    key={wf.id}
                    type="button"
                    disabled={combining}
                    onClick={() => addWorkspaceFile(wf)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-2 text-left text-xs transition hover:border-[#B81D24] disabled:opacity-40"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {workspaceIcon(wf.kind)}
                      <span className="truncate font-semibold text-[#1C1917]">{wf.name}</span>
                    </span>
                    <Plus className="h-3.5 w-3.5 shrink-0 text-[#B81D24]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Ordered Queue */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                {t("combine.filesToCombine", { count: queue.length })}
              </span>
              {queue.length > 0 && (
                <button
                  type="button"
                  disabled={combining}
                  onClick={() => setQueue([])}
                  className="text-[11px] font-semibold text-[#B81D24] hover:underline disabled:opacity-40"
                >
                  {t("combine.clearList")}
                </button>
              )}
            </div>

            {queue.length === 0 ? (
              <div className="rounded-xl border border-[#EFE8E8] bg-white px-4 py-6 text-center text-xs text-[#78716C]">
                {t("combine.emptyQueue")}
              </div>
            ) : (
              <div className="divide-y divide-[#F0EAEA] overflow-hidden rounded-xl border border-[#E6DEDE] bg-white">
                {queue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F5F0F0] text-[11px] font-bold text-[#57534E]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#1C1917]">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeColorsFor(
                              item.kind
                            )}`}
                          >
                            {item.kind === "image" && <ImageIcon className="h-2.5 w-2.5" />}
                            {combineKindLabel(item.kind)}
                          </span>
                          <span className="text-[10px] text-[#78716C]">
                            {formatSize(item.sizeBytes)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0 || combining}
                        onClick={() => moveItem(idx, -1)}
                        title={t("pdf.moveUp")}
                        className="rounded p-1 text-[#57534E] hover:bg-[#F5F0F0] disabled:opacity-30"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queue.length - 1 || combining}
                        onClick={() => moveItem(idx, 1)}
                        title={t("pdf.moveDown")}
                        className="rounded p-1 text-[#57534E] hover:bg-[#F5F0F0] disabled:opacity-30"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={combining}
                        onClick={() => removeItem(item.id)}
                        title={t("common.delete")}
                        className="rounded p-1 text-[#78716C] hover:bg-[#FDF2F2] hover:text-[#B81D24] disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Output Options */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#EFE8E8] bg-[#FAF8F8] p-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-[#57534E]">
                {t("combine.outputName")}
              </label>
              <input
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DDD4D4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#B81D24]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#57534E]">
                {t("combine.pageSize")}
              </label>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as CombinePageSize)}
                className="mt-1 w-full rounded-lg border border-[#DDD4D4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#B81D24]"
              >
                <option value="auto">{t("combine.sizeAuto")}</option>
                <option value="letter">{t("combine.sizeLetter")}</option>
                <option value="a4">{t("combine.sizeA4")}</option>
              </select>
            </div>
          </div>

          {errorText && (
            <div className="rounded-xl border border-[#F3C6C8] bg-[#FDF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#96161C]">
              {errorText}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#EFE8E8] bg-[#FAF8F8] px-5 py-3.5">
          <div className="text-[11px] font-medium text-[#57534E]">
            {progressText ||
              (queue.length > 0
                ? t("combine.readyCount", {
                    count: queue.length,
                    unit: queue.length === 1 ? t("common.file") : t("common.files"),
                  })
                : t("combine.getStarted"))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={combining}
              onClick={onClose}
              className="rounded-lg border border-[#DDD4D4] bg-white px-3.5 py-2 text-xs font-semibold text-[#57534E] hover:text-[#1C1917] disabled:opacity-40"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              disabled={combining || queue.length === 0}
              onClick={handleCombine}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B81D24] px-4 py-2 text-xs font-semibold text-white hover:bg-[#96161C] disabled:opacity-40"
            >
              <Layers className="h-3.5 w-3.5" />
              {combining ? t("combine.combining") : t("combine.action")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
