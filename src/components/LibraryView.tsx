import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Grid2X2,
  Inbox,
  Layers,
  LayoutTemplate,
  List,
  Pencil,
  Plus,
  Presentation,
  Search,
  Sigma,
  Star,
  Trash2,
  Upload,
  WifiOff,
  X,
} from "lucide-react";
import type {
  LibraryFilter,
  MoonPdfData,
  PdfPaperTemplateId,
  PdfPaperTone,
  WorkspaceDivider,
  WorkspaceFile,
  WorkspaceSubject,
} from "../types/workspace";
import { PdfTemplatePickerModal } from "./PdfTemplatePickerModal";
import { SUBJECT_COLORS } from "../services/storage";
import { LEGAL_OPERATOR, LEGAL_PATHS, type LegalPageId } from "../config/legal";
import { getCachedPdfCoverThumb, type PdfCoverThumb } from "../services/pdfBlobStore";
import { ensurePdfCoverThumb } from "../utils/pdfThumbnail";
import {
  buildLinearStrokePath,
  buildSmoothStrokePath,
  isLinearSnappedShape,
} from "../utils/stylusInk";
import { useI18n } from "../i18n";
import { useIsMobile } from "../hooks/useMobileLayout";

interface LibraryViewProps {
  files: WorkspaceFile[];
  dividers: WorkspaceDivider[];
  subjects: WorkspaceSubject[];
  filter?: LibraryFilter;
  onChangeFilter?: (next: LibraryFilter) => void;
  onOpenFile: (file: WorkspaceFile) => void;
  onCreateNote: (subjectId?: string | null, templateId?: string) => void;
  onCreateFromPaperTemplate?: (
    templateId: PdfPaperTemplateId,
    tone: PdfPaperTone,
    subjectId?: string | null
  ) => void;
  onImportPdfFile: (file: File, subjectId?: string | null) => void;
  onOpenCombineModal: (subjectId?: string | null) => void;
  onOpenSuiteHub: () => void;
  onOpenLegal?: (page: LegalPageId) => void;
  onDeleteFile: (id: string) => void;
  onDuplicateFile: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onMoveFileToSubject: (fileId: string, subjectId: string | null) => void;
  onCreateDivider: (name: string) => void;
  onRenameDivider: (id: string, name: string) => void;
  onDeleteDivider: (id: string) => void;
  onToggleDividerCollapsed: (id: string) => void;
  onCreateSubject: (name: string, color: string, dividerId: string | null) => void;
  onUpdateSubject: (
    id: string,
    patch: { name?: string; color?: string; dividerId?: string | null }
  ) => void;
  onDeleteSubject: (id: string) => void;
}

function usePdfCoverThumb(file: WorkspaceFile): PdfCoverThumb | null {
  const pdfData = file.data as MoonPdfData | null;
  const blobKey = pdfData?.blobKey || file.id;
  const firstSpec = pdfData?.pages?.[0] ?? null;
  const firstSpecKey = firstSpec
    ? `${
        firstSpec.isBlank
          ? `b:${firstSpec.paperTemplate || "blank"}:${firstSpec.paperTone || "white"}`
          : firstSpec.sourcePageIndex
      }:${firstSpec.rotationDelta}`
    : "0:0";
  const byteLength = pdfData?.byteLength;
  const pdfBase64 = pdfData?.pdfBase64;

  const [cover, setCover] = useState<PdfCoverThumb | null>(() => getCachedPdfCoverThumb(blobKey));

  useEffect(() => {
    let cancelled = false;
    void ensurePdfCoverThumb({
      blobKey,
      pdfBase64,
      byteLength,
      firstSpec,
    })
      .then((result) => {
        if (!cancelled && result) {
          setCover(result);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [blobKey, pdfBase64, byteLength, firstSpecKey]);

  return cover;
}

/* Crisp Miniature Paper Preview showing imported PDF Page 1 + live ink strokes & annotations */
const NotePaperThumb: React.FC<{ file: WorkspaceFile; accentColor?: string }> = ({
  file,
  accentColor = "#2563EB",
}) => {
  const { t } = useI18n();
  const pdfData = file.data as MoonPdfData | null;
  const cover = usePdfCoverThumb(file);
  const page0Anns = useMemo(
    () => (pdfData?.annotations || []).filter((a) => a.pageIndex === 0),
    [pdfData]
  );
  const drawAnns = useMemo(
    () => page0Anns.filter((a) => a.type === "draw" && a.points && a.points.length > 0),
    [page0Anns]
  );
  const highlightAnns = useMemo(
    () => page0Anns.filter((a) => a.type === "highlight" || a.type === "redact"),
    [page0Anns]
  );
  const textAnns = useMemo(
    () => page0Anns.filter((a) => a.type === "text" && a.text?.trim()),
    [page0Anns]
  );
  const pageCount = pdfData?.pages?.length || cover?.numPages || 1;
  const hasPdfCover = Boolean(cover && !cover.isBlank && cover.dataUrl);
  const svgW = hasPdfCover ? cover!.width : 180;
  const svgH = hasPdfCover ? cover!.height : 140;

  return (
    <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-[#F1F4F9] px-5 pt-4">
      <div className="relative h-full w-full max-w-[196px] overflow-hidden rounded-t-xl border border-b-0 border-[#DDE2EB] bg-white shadow-xs transition-transform duration-200 group-hover:-translate-y-0.5">
        {/* Top subtle color hairline */}
        <div className="relative z-10 h-1 w-full" style={{ backgroundColor: accentColor }} />

        {hasPdfCover ? (
          /* Real Rendered Page 1 Cover for Imported / Populated PDFs + Live Markups Overlay */
          <div className="relative w-full bg-white">
            <img
              src={cover!.dataUrl}
              alt=""
              draggable={false}
              className="block h-auto w-full select-none"
            />
            {highlightAnns.map((h) => (
              <div
                key={h.id}
                className="pointer-events-none absolute"
                style={{
                  left: `${h.x * 100}%`,
                  top: `${h.y * 100}%`,
                  width: `${(h.w ?? 0.2) * 100}%`,
                  height: `${(h.h ?? 0.04) * 100}%`,
                  backgroundColor: h.type === "redact" ? "#141414" : `${h.color}55`,
                }}
              />
            ))}
            {drawAnns.length > 0 && (
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                shapeRendering="geometricPrecision"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {drawAnns.slice(0, 60).map((a) => {
                  const pts = a.points!;
                  const isLinear = isLinearSnappedShape(a.snappedShape);
                  const d = isLinear
                    ? buildLinearStrokePath(pts, svgW, svgH)
                    : buildSmoothStrokePath(pts, svgW, svgH);
                  return (
                    <path
                      key={a.id}
                      d={d}
                      fill="none"
                      stroke={a.color}
                      strokeWidth={Math.max(1.4, Math.min(8, (a.strokeWidth ?? 2.6) * 0.65))}
                      strokeOpacity={a.opacity ?? 1}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}
              </svg>
            )}
            {textAnns.slice(0, 4).map((t) => (
              <div
                key={t.id}
                className="pointer-events-none absolute max-w-[85%] truncate text-[7px] font-semibold"
                style={{
                  left: `${Math.min(82, t.x * 100)}%`,
                  top: `${Math.min(88, t.y * 100)}%`,
                  color: t.color,
                }}
              >
                {t.text}
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Subtle notebook paper rules for blank notes */}
            <div className="pointer-events-none absolute inset-x-3 top-4 bottom-2 space-y-2.5 opacity-45">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-px w-full bg-[#E5E9F0]" />
              ))}
            </div>

            {/* Live miniature SVG strokes from page 1 */}
            {drawAnns.length > 0 && (
              <svg
                viewBox="0 0 180 140"
                shapeRendering="geometricPrecision"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {drawAnns.slice(0, 50).map((a) => {
                  const pts = a.points!;
                  const isLinear = isLinearSnappedShape(a.snappedShape);
                  const d = isLinear
                    ? buildLinearStrokePath(pts, 180, 140)
                    : buildSmoothStrokePath(pts, 180, 140);
                  return (
                    <path
                      key={a.id}
                      d={d}
                      fill="none"
                      stroke={a.color}
                      strokeWidth={Math.max(1.1, Math.min(5, (a.strokeWidth ?? 2.6) * 0.42))}
                      strokeOpacity={a.opacity ?? 1}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}
              </svg>
            )}

            {/* Live miniature text snippets */}
            {textAnns.slice(0, 3).map((t) => (
              <div
                key={t.id}
                className="pointer-events-none absolute max-w-[85%] truncate text-[8px] font-semibold"
                style={{
                  left: `${Math.min(82, t.x * 100)}%`,
                  top: `${Math.min(82, t.y * 100)}%`,
                  color: t.color,
                }}
              >
                {t.text}
              </div>
            ))}
          </>
        )}

        {/* Clean subtle page count pill */}
        <span className="absolute bottom-1.5 right-2 z-10 rounded-full bg-[#0F172A]/75 px-1.5 py-0.5 text-[9px] font-semibold text-white">
          {pageCount} {pageCount === 1 ? t("common.pg") : t("common.pgs")}
        </span>
      </div>
    </div>
  );
};

/* Compact mini page icon / Page 1 thumbnail for List View */
const NoteMiniThumb: React.FC<{ file: WorkspaceFile; accentColor?: string }> = ({
  file,
  accentColor = "#94A3B8",
}) => {
  const cover = usePdfCoverThumb(file);
  if (cover && !cover.isBlank && cover.dataUrl) {
    return (
      <div className="relative h-10 w-8 shrink-0 overflow-hidden rounded-md border border-[#DCE2EC] bg-white shadow-2xs">
        <img
          src={cover.dataUrl}
          alt=""
          draggable={false}
          className="h-full w-full object-cover object-top select-none"
        />
      </div>
    );
  }
  return (
    <div className="relative flex h-10 w-8 shrink-0 flex-col overflow-hidden rounded-md border border-[#DCE2EC] bg-white shadow-2xs">
      <div className="h-1 w-full" style={{ backgroundColor: accentColor }} />
      <div className="flex-1 space-y-1 p-1.5 opacity-50">
        <div className="h-px w-full bg-[#CBD5E1]" />
        <div className="h-px w-4/5 bg-[#CBD5E1]" />
        <div className="h-px w-full bg-[#CBD5E1]" />
      </div>
    </div>
  );
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  files,
  dividers,
  subjects,
  filter: controlledFilter,
  onChangeFilter,
  onOpenFile,
  onCreateNote,
  onCreateFromPaperTemplate,
  onImportPdfFile,
  onOpenCombineModal,
  onOpenSuiteHub,
  onOpenLegal,
  onDeleteFile,
  onDuplicateFile,
  onToggleFavorite,
  onMoveFileToSubject,
  onCreateDivider,
  onRenameDivider,
  onDeleteDivider,
  onToggleDividerCollapsed,
  onCreateSubject,
  onUpdateSubject,
  onDeleteSubject,
}) => {
  const { t, formatRelativeTime } = useI18n();
  const isMobile = useIsMobile();
  const [internalFilter, setInternalFilter] = useState<LibraryFilter>({ type: "all" });
  const filter = controlledFilter ?? internalFilter;
  const setFilter = (next: LibraryFilter) => {
    if (onChangeFilter) {
      onChangeFilter(next);
    } else {
      setInternalFilter(next);
    }
    if (isMobile) {
      setFoldersDrawerOpen(false);
    }
  };
  const [foldersDrawerOpen, setFoldersDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "name">("recent");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [dragOverSubjectId, setDragOverSubjectId] = useState<string | null>(null);
  const [moveMenuFileId, setMoveMenuFileId] = useState<string | null>(null);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== "undefined" && navigator.onLine === false
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Create / Edit Subject & Divider state
  const [creatingKind, setCreatingKind] = useState<"subject" | "divider" | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftColor, setDraftColor] = useState(SUBJECT_COLORS[0]);
  const [draftDividerId, setDraftDividerId] = useState<string | null>(null);

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjectName, setEditSubjectName] = useState("");
  const [editSubjectColor, setEditSubjectColor] = useState(SUBJECT_COLORS[0]);
  const [editSubjectDividerId, setEditSubjectDividerId] = useState<string | null>(null);

  const [editingDividerId, setEditingDividerId] = useState<string | null>(null);
  const [editDividerName, setEditDividerName] = useState("");

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const pdfNotes = useMemo(() => files.filter((f) => f.kind === "pdf"), [files]);
  const suiteCounts = useMemo(
    () => ({
      doc: files.filter((f) => f.kind === "doc").length,
      slide: files.filter((f) => f.kind === "slide").length,
      sheet: files.filter((f) => f.kind === "sheet").length,
      latex: files.filter((f) => f.kind === "latex").length,
    }),
    [files]
  );
  const totalSuiteFiles = suiteCounts.doc + suiteCounts.slide + suiteCounts.sheet + suiteCounts.latex;

  const subjectMap = useMemo(() => {
    const map = new Map<string, WorkspaceSubject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const countForSubject = (subId: string) =>
    pdfNotes.filter((f) => f.subjectId === subId).length;

  const countForDivider = (divId: string) => {
    const childSubIds = new Set(subjects.filter((s) => s.dividerId === divId).map((s) => s.id));
    return pdfNotes.filter((f) => f.subjectId && childSubIds.has(f.subjectId)).length;
  };

  const activeSubjectId = filter.type === "subject" ? filter.id : null;

  const visibleNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = [...pdfNotes];

    if (filter.type === "favorites") {
      list = list.filter((f) => f.pinned);
    } else if (filter.type === "unfiled") {
      list = list.filter((f) => !f.subjectId || !subjectMap.has(f.subjectId));
    } else if (filter.type === "subject") {
      list = list.filter((f) => f.subjectId === filter.id);
    } else if (filter.type === "divider") {
      const childSubIds = new Set(
        subjects.filter((s) => s.dividerId === filter.id).map((s) => s.id)
      );
      list = list.filter((f) => f.subjectId && childSubIds.has(f.subjectId));
    }

    if (q) {
      list = list.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          (f.summary && f.summary.toLowerCase().includes(q))
      );
    }

    if (filter.type === "recent") {
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      list = list.slice(0, 15);
      if (sortBy === "name") {
        list.sort((a, b) => a.name.localeCompare(b.name));
      }
      return list;
    }

    list.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });

    return list;
  }, [pdfNotes, filter, search, sortBy, subjectMap, subjects]);

  const headerMeta = useMemo(() => {
    if (filter.type === "all") return { title: t("library.allNotes"), color: "#2563EB" };
    if (filter.type === "favorites") return { title: t("library.favorites"), color: "#F59E0B" };
    if (filter.type === "recent") return { title: t("library.recent"), color: "#6366F1" };
    if (filter.type === "unfiled") return { title: t("library.unfiledNotes"), color: "#64748B" };
    if (filter.type === "divider") {
      const div = dividers.find((d) => d.id === filter.id);
      return { title: div?.name || t("library.newDivider"), color: "#475569" };
    }
    const sub = subjectMap.get(filter.id);
    return { title: sub?.name || t("library.subject"), color: sub?.color || "#2563EB" };
  }, [filter, dividers, subjectMap, t]);

  const topLevelSubjects = useMemo(
    () =>
      subjects
        .filter((s) => !s.dividerId || !dividers.some((d) => d.id === s.dividerId))
        .sort((a, b) => a.order - b.order),
    [subjects, dividers]
  );

  const sortedDividers = useMemo(
    () => [...dividers].sort((a, b) => a.order - b.order),
    [dividers]
  );

  const openCreateSubject = (dividerId: string | null = null) => {
    setCreatingKind("subject");
    setDraftName("");
    setDraftColor(SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length]);
    setDraftDividerId(dividerId);
    setEditingSubjectId(null);
    setEditingDividerId(null);
  };

  const openCreateDivider = () => {
    setCreatingKind("divider");
    setDraftName("");
    setEditingSubjectId(null);
    setEditingDividerId(null);
  };

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    if (creatingKind === "divider") {
      onCreateDivider(trimmed);
    } else if (creatingKind === "subject") {
      onCreateSubject(trimmed, draftColor, draftDividerId);
    }
    setCreatingKind(null);
    setDraftName("");
  };

  const handleDropOnSubject = (e: React.DragEvent, targetSubjectId: string | null) => {
    e.preventDefault();
    setDragOverSubjectId(null);
    const fileId = e.dataTransfer.getData("text/moon-file-id");
    if (fileId) {
      onMoveFileToSubject(fileId, targetSubjectId);
    }
  };

  const renderSubjectRow = (sub: WorkspaceSubject, indented = false) => {
    const active = filter.type === "subject" && filter.id === sub.id;
    const isDropTarget = dragOverSubjectId === sub.id;
    const count = countForSubject(sub.id);

    if (editingSubjectId === sub.id) {
      return (
        <div
          key={sub.id}
          className={`rounded-xl border border-[#CBD5E1] bg-white p-2.5 shadow-sm space-y-2 ${
            indented ? "ml-3" : ""
          }`}
        >
          <input
            autoFocus
            value={editSubjectName}
            onChange={(e) => setEditSubjectName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && editSubjectName.trim()) {
                onUpdateSubject(sub.id, {
                  name: editSubjectName.trim(),
                  color: editSubjectColor,
                  dividerId: editSubjectDividerId,
                });
                setEditingSubjectId(null);
              } else if (e.key === "Escape") {
                setEditingSubjectId(null);
              }
            }}
            className="w-full rounded-lg border border-[#DCE1EA] px-2 py-1 text-xs font-semibold text-[#0F172A] outline-none focus:border-[#2563EB]"
          />
          <div className="flex flex-wrap gap-1">
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setEditSubjectColor(c)}
                className={`h-4 w-4 rounded-full transition-transform ${
                  editSubjectColor === c ? "scale-125 ring-2 ring-[#0F172A] ring-offset-1" : ""
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <select
            value={editSubjectDividerId || ""}
            onChange={(e) => setEditSubjectDividerId(e.target.value || null)}
            className="w-full rounded-lg border border-[#DCE1EA] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#334155] outline-none"
          >
            <option value="">{t("library.noDivider")}</option>
            {sortedDividers.map((d) => (
              <option key={d.id} value={d.id}>
                {t("library.insidePrefix", { name: d.name })}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditingSubjectId(null)}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-[#F1F5F9]"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (editSubjectName.trim()) {
                  onUpdateSubject(sub.id, {
                    name: editSubjectName.trim(),
                    color: editSubjectColor,
                    dividerId: editSubjectDividerId,
                  });
                }
                setEditingSubjectId(null);
              }}
              className="rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
            >
              {t("common.save")}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        key={sub.id}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverSubjectId(sub.id);
        }}
        onDragLeave={() => setDragOverSubjectId((cur) => (cur === sub.id ? null : cur))}
        onDrop={(e) => handleDropOnSubject(e, sub.id)}
        onClick={() => setFilter({ type: "subject", id: sub.id })}
        className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
          indented ? "ml-3" : ""
        } ${
          isDropTarget
            ? "bg-[#DBEAFE] text-[#1D4ED8] ring-2 ring-[#2563EB]"
            : active
            ? "bg-[#EBF2FF] font-semibold text-[#1E40AF]"
            : "text-[#334155] hover:bg-[#EEF2F7]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-3 w-3 shrink-0 rounded-full shadow-2xs"
            style={{ backgroundColor: sub.color }}
          />
          <span className="truncate">{sub.name}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditingSubjectId(sub.id);
              setEditSubjectName(sub.name);
              setEditSubjectColor(sub.color);
              setEditSubjectDividerId(sub.dividerId ?? null);
            }}
            title="Edit subject"
            className="hidden rounded p-0.5 text-[#64748B] hover:bg-white hover:text-[#0F172A] group-hover:inline-flex"
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (filter.type === "subject" && filter.id === sub.id) {
                setFilter({ type: "all" });
              }
              onDeleteSubject(sub.id);
            }}
            title="Delete subject (notes stay in Unfiled)"
            className="hidden rounded p-0.5 text-[#64748B] hover:bg-white hover:text-[#DC2626] group-hover:inline-flex"
          >
            <Trash2 className="h-3 w-3" />
          </button>
          <span
            className={`min-w-[18px] text-right font-mono-code text-[11px] ${
              active ? "font-bold text-[#1D4ED8]" : "text-[#94A3B8]"
            }`}
          >
            {count}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      onClick={() => moveMenuFileId && setMoveMenuFileId(null)}
      className="relative flex h-full overflow-hidden bg-[#F4F6FA]"
    >
      <input
        ref={importInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportPdfFile(f, activeSubjectId);
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* ==================== LEFT DIVIDER & SUBJECT SIDEBAR ==================== */}
      {(!isMobile || foldersDrawerOpen) && (
        <>
          {isMobile && (
            <div
              onClick={() => setFoldersDrawerOpen(false)}
              className="absolute inset-0 z-30 bg-[#0F172A]/35 backdrop-blur-[1px]"
            />
          )}
          <aside
            className={
              isMobile
                ? "absolute inset-y-0 left-0 z-40 flex w-[84vw] max-w-[300px] flex-col border-r border-[#E2E6EE] bg-[#F9FAFC] shadow-2xl"
                : "flex w-64 shrink-0 flex-col border-r border-[#E2E6EE] bg-[#F9FAFC] sm:w-[272px]"
            }
          >
            {isMobile && (
              <div className="flex items-center justify-between border-b border-[#E2E6EE] bg-white px-4 py-3">
                <span className="font-display text-sm font-extrabold text-[#0F172A]">
                  {t("library.subjects")}
                </span>
                <button
                  type="button"
                  onClick={() => setFoldersDrawerOpen(false)}
                  className="rounded-full p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                  aria-label={t("common.close")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {/* Smart Collections */}
          <div className="space-y-0.5">
            {(
              [
                {
                  id: "all" as const,
                  label: t("library.allNotes"),
                  icon: FileCheck2,
                  iconCls: "text-[#2563EB]",
                  count: pdfNotes.length,
                },
                {
                  id: "favorites" as const,
                  label: t("library.favorites"),
                  icon: Star,
                  iconCls: "text-[#F59E0B]",
                  count: pdfNotes.filter((f) => f.pinned).length,
                },
                {
                  id: "recent" as const,
                  label: t("library.recent"),
                  icon: Clock,
                  iconCls: "text-[#6366F1]",
                  count: Math.min(15, pdfNotes.length),
                },
                {
                  id: "unfiled" as const,
                  label: t("library.unfiledNotes"),
                  icon: Inbox,
                  iconCls: "text-[#64748B]",
                  count: pdfNotes.filter((f) => !f.subjectId || !subjectMap.has(f.subjectId))
                    .length,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = filter.type === item.id;
              const isUnfiledDrop = item.id === "unfiled" && dragOverSubjectId === "__unfiled__";
              return (
                <button
                  key={item.id}
                  type="button"
                  onDragOver={
                    item.id === "unfiled"
                      ? (e) => {
                          e.preventDefault();
                          setDragOverSubjectId("__unfiled__");
                        }
                      : undefined
                  }
                  onDragLeave={
                    item.id === "unfiled"
                      ? () =>
                          setDragOverSubjectId((cur) => (cur === "__unfiled__" ? null : cur))
                      : undefined
                  }
                  onDrop={
                    item.id === "unfiled" ? (e) => handleDropOnSubject(e, null) : undefined
                  }
                  onClick={() => setFilter({ type: item.id })}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
                    isUnfiledDrop
                      ? "bg-[#DBEAFE] text-[#1D4ED8] ring-2 ring-[#2563EB]"
                      : active
                      ? "bg-[#EBF2FF] text-[#1E40AF]"
                      : "text-[#334155] hover:bg-[#EEF2F7]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${active ? "text-[#2563EB]" : item.iconCls}`} />
                    {item.label}
                  </span>
                  <span
                    className={`font-mono-code text-[11px] ${
                      active ? "font-bold text-[#1D4ED8]" : "text-[#94A3B8]"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Subjects & Dividers Header */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                {t("library.subjects")}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openCreateSubject(null)}
                  title={t("library.newSubject")}
                  className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-[#2563EB] transition hover:bg-[#EBF2FF]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("library.subject")}
                </button>
                <button
                  type="button"
                  onClick={openCreateDivider}
                  title={t("library.newDivider")}
                  className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:bg-[#EEF2F7]"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Inline Creation Card */}
            {creatingKind && (
              <form
                onSubmit={submitCreate}
                className="rounded-xl border border-[#BFDBFE] bg-white p-3 shadow-sm space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#1E3A8A]">
                    {creatingKind === "divider" ? t("library.newDivider") : t("library.newSubject")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingKind(null)}
                    className="rounded p-0.5 text-[#94A3B8] hover:text-[#334155]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={
                    creatingKind === "divider" ? "e.g. Fall Semester, Clients" : "e.g. Biology, Contracts"
                  }
                  className="w-full rounded-lg border border-[#DCE1EA] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] outline-none focus:border-[#2563EB]"
                />
                {creatingKind === "subject" && (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {SUBJECT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDraftColor(c)}
                          className={`h-4.5 w-4.5 rounded-full transition-transform ${
                            draftColor === c ? "scale-125 ring-2 ring-[#0F172A] ring-offset-1" : ""
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    {sortedDividers.length > 0 && (
                      <select
                        value={draftDividerId || ""}
                        onChange={(e) => setDraftDividerId(e.target.value || null)}
                        className="w-full rounded-lg border border-[#DCE1EA] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#334155] outline-none"
                      >
                        <option value="">{t("library.noDivider")}</option>
                        {sortedDividers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {t("library.dividerPrefix", { name: d.name })}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCreatingKind(null)}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-[#F1F5F9]"
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#2563EB] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    {t("common.add")}
                  </button>
                </div>
              </form>
            )}

            {/* Empty Folders State */}
            {topLevelSubjects.length === 0 && sortedDividers.length === 0 && !creatingKind && (
              <div className="rounded-xl border border-dashed border-[#DCE2EC] bg-white/70 px-3 py-3 text-[11px] leading-relaxed text-[#94A3B8]">
                {t("library.noFoldersYet")}
              </div>
            )}

            {/* Top-Level Subjects */}
            <div className="space-y-0.5">
              {topLevelSubjects.map((sub) => renderSubjectRow(sub, false))}
            </div>

            {/* Dividers with Nested Subjects */}
            <div className="space-y-2 pt-1">
              {sortedDividers.map((div) => {
                const nestedSubjects = subjects
                  .filter((s) => s.dividerId === div.id)
                  .sort((a, b) => a.order - b.order);
                const activeDiv = filter.type === "divider" && filter.id === div.id;
                const divCount = countForDivider(div.id);

                return (
                  <div key={div.id} className="space-y-0.5">
                    {editingDividerId === div.id ? (
                      <div className="flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2 py-1">
                        <input
                          autoFocus
                          value={editDividerName}
                          onChange={(e) => setEditDividerName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && editDividerName.trim()) {
                              onRenameDivider(div.id, editDividerName.trim());
                              setEditingDividerId(null);
                            } else if (e.key === "Escape") {
                              setEditingDividerId(null);
                            }
                          }}
                          className="min-w-0 flex-1 text-xs font-bold text-[#0F172A] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editDividerName.trim()) {
                              onRenameDivider(div.id, editDividerName.trim());
                            }
                            setEditingDividerId(null);
                          }}
                          className="rounded p-1 text-[#2563EB] hover:bg-[#EBF2FF]"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div
                        className={`group flex items-center justify-between rounded-xl px-2 py-1.5 text-xs font-bold transition ${
                          activeDiv
                            ? "bg-[#EBF2FF] text-[#1E40AF]"
                            : "text-[#475569] hover:bg-[#EEF2F7]"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleDividerCollapsed(div.id)}
                            className="rounded p-0.5 text-[#64748B] hover:bg-white/80 hover:text-[#0F172A]"
                          >
                            {div.collapsed ? (
                              <ChevronRight className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFilter({ type: "divider", id: div.id })}
                            className="truncate text-left tracking-tight"
                          >
                            {div.name}
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openCreateSubject(div.id)}
                            title={`Add subject inside ${div.name}`}
                            className="hidden rounded p-0.5 text-[#64748B] hover:bg-white hover:text-[#2563EB] group-hover:inline-flex"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDividerId(div.id);
                              setEditDividerName(div.name);
                            }}
                            title="Rename divider"
                            className="hidden rounded p-0.5 text-[#64748B] hover:bg-white hover:text-[#0F172A] group-hover:inline-flex"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (filter.type === "divider" && filter.id === div.id) {
                                setFilter({ type: "all" });
                              }
                              onDeleteDivider(div.id);
                            }}
                            title="Delete divider (subjects stay intact)"
                            className="hidden rounded p-0.5 text-[#64748B] hover:bg-white hover:text-[#DC2626] group-hover:inline-flex"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                          <span className="ml-1 font-mono-code text-[10px] font-semibold text-[#94A3B8]">
                            {divCount}
                          </span>
                        </div>
                      </div>
                    )}

                    {!div.collapsed && (
                      <div className="space-y-0.5">
                        {nestedSubjects.length > 0 ? (
                          nestedSubjects.map((sub) => renderSubjectRow(sub, true))
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCreateSubject(div.id)}
                            className="ml-5 flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[#94A3B8] hover:bg-[#EEF2F7] hover:text-[#2563EB]"
                          >
                            <Plus className="h-3 w-3" /> {t("library.addSubject")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Dedicated Bottom Drawer Card for Extra Studio: Docs, Slides & Sheets */}
        <div className="border-t border-[#E2E6EE] p-3">
          <button
            type="button"
            onClick={onOpenSuiteHub}
            className="group flex w-full items-center justify-between rounded-2xl border border-[#DCE2EC] bg-white p-3 text-left shadow-2xs transition hover:border-[#2563EB] hover:shadow-sm"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#EFF6FF] text-[#1D4ED8]">
                  <FileText className="h-3 w-3" />
                </span>
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#FEF3C7] text-[#B45309]">
                  <Presentation className="h-3 w-3" />
                </span>
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#ECFDF5] text-[#047857]">
                  <FileSpreadsheet className="h-3 w-3" />
                </span>
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#F0FDFA] text-[#0F766E]">
                  <Sigma className="h-3 w-3" />
                </span>
              </div>
              <div className="mt-2 text-xs font-bold text-[#0F172A] group-hover:text-[#1D4ED8]">
                {t("nav.suite")}
              </div>
              <div className="text-[11px] text-[#64748B]">
                {t("library.suiteFilesSummary", {
                  count: totalSuiteFiles,
                  unit: totalSuiteFiles === 1 ? t("common.file") : t("common.files"),
                })}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#2563EB]" />
          </button>

          {onOpenLegal && (
            <nav
              aria-label={t("legal.sectionTitle")}
              className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-1 text-[10.5px] font-medium text-[#64748B]"
            >
              {(
                [
                  { id: "privacy", label: t("legal.privacy") },
                  { id: "terms", label: t("legal.terms") },
                  { id: "legal", label: t("legal.legal") },
                  { id: "licenses", label: t("legal.licenses") },
                ] as const
              ).map((item, idx) => (
                <React.Fragment key={item.id}>
                  {idx > 0 && <span className="text-[#CBD5E1]">·</span>}
                  <a
                    href={LEGAL_PATHS[item.id]}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenLegal(item.id);
                    }}
                    className="transition hover:text-[#1D4ED8] hover:underline"
                  >
                    {item.label}
                  </a>
                </React.Fragment>
              ))}
              <span className="text-[#CBD5E1]">·</span>
              <a
                href={LEGAL_OPERATOR.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="transition hover:text-[#1D4ED8] hover:underline"
              >
                GitHub
              </a>
            </nav>
          )}
        </div>
      </aside>
        </>
      )}

      {/* ==================== RIGHT MAIN LIBRARY CANVAS ==================== */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Clean Minimal Library Header */}
        {isMobile ? (
          <div className="space-y-2.5 border-b border-[#E2E6EE] bg-white px-3.5 py-3">
            {/* Top row: Folders button + Current Collection Title + View/Sort */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFoldersDrawerOpen(true)}
                  aria-label={t("library.subjects")}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#334155] active:bg-[#EEF2F7]"
                >
                  <Folder className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>{t("library.subjects")}</span>
                </button>
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: headerMeta.color }}
                  />
                  <h1 className="truncate font-display text-base font-extrabold tracking-tight text-[#0F172A]">
                    {headerMeta.title}
                  </h1>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSortBy((s) => (s === "recent" ? "name" : "recent"))}
                  className="rounded-full border border-[#DCE1EA] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569]"
                >
                  {sortBy === "recent" ? t("library.sortRecent") : t("library.sortName")}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode((v) => (v === "grid" ? "list" : "grid"))}
                  title={viewMode === "grid" ? t("library.listView") : t("library.gridView")}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#DCE1EA] bg-[#F8FAFC] text-[#475569]"
                >
                  {viewMode === "grid" ? (
                    <List className="h-3.5 w-3.5" />
                  ) : (
                    <Grid2X2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Full-width Pill Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("library.searchPlaceholder")}
                className="w-full rounded-full border border-[#DCE1EA] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs text-[#0F172A] outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            {/* Horizontal Scrollable Collection & Subject Chips */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: "all" as const, label: t("library.allNotes"), count: pdfNotes.length },
                  {
                    id: "favorites" as const,
                    label: t("library.favorites"),
                    count: pdfNotes.filter((f) => f.pinned).length,
                  },
                  { id: "recent" as const, label: t("library.recent"), count: Math.min(15, pdfNotes.length) },
                  {
                    id: "unfiled" as const,
                    label: t("library.unfiledNotes"),
                    count: pdfNotes.filter((f) => !f.subjectId || !subjectMap.has(f.subjectId))
                      .length,
                  },
                ] as const
              ).map((chip) => {
                const active = filter.type === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilter({ type: chip.id })}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[#2563EB] text-white shadow-2xs"
                        : "border border-[#E2E6EE] bg-[#F8FAFC] text-[#475569]"
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span className={`font-mono-code text-[10px] ${active ? "text-white/85" : "text-[#94A3B8]"}`}>
                      {chip.count}
                    </span>
                  </button>
                );
              })}

              {subjects.map((sub) => {
                const active = filter.type === "subject" && filter.id === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setFilter({ type: "subject", id: sub.id })}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[#0F172A] text-white shadow-2xs"
                        : "border border-[#E2E6EE] bg-white text-[#334155]"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span>{sub.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Action Pill Row */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE1EA] bg-white px-3 py-1 text-[11px] font-semibold text-[#334155]"
              >
                <Upload className="h-3 w-3 text-[#2563EB]" />
                {t("library.importPdf")}
              </button>
              <button
                type="button"
                onClick={() => onOpenCombineModal(activeSubjectId)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE1EA] bg-white px-3 py-1 text-[11px] font-semibold text-[#334155]"
              >
                <Layers className="h-3 w-3 text-[#2563EB]" />
                {t("library.combine")}
              </button>
              <button
                type="button"
                onClick={() => setShowTemplatesModal(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE1EA] bg-white px-3 py-1 text-[11px] font-semibold text-[#334155]"
              >
                <LayoutTemplate className="h-3 w-3 text-[#2563EB]" />
                {t("library.templates")}
              </button>
              {isOffline && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1 text-[10.5px] font-semibold text-[#334155]">
                  <WifiOff className="h-3 w-3" />
                  {t("library.offlineReady")}
                </span>
              )}
            </div>
          </div>
        ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6EE] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <span
              className="h-3.5 w-3.5 rounded-full shadow-2xs"
              style={{ backgroundColor: headerMeta.color }}
            />
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-[#0F172A]">
                {headerMeta.title}
              </h1>
              <p className="text-[11px] font-medium text-[#64748B]">
                {t("library.dragHint", {
                  count: visibleNotes.length,
                  unit: visibleNotes.length === 1 ? t("common.note") : t("common.notes"),
                })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOffline && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-semibold text-[#334155]">
                <WifiOff className="h-3 w-3 text-[#475569]" />
                {t("library.offlineReady")}
              </span>
            )}
            {/* Pill Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("library.searchPlaceholder")}
                className="w-44 rounded-full border border-[#DCE1EA] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] outline-none transition focus:w-56 focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            {/* Sort & View Toggle */}
            <div className="flex items-center rounded-full border border-[#DCE1EA] bg-[#F8FAFC] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setSortBy("recent")}
                className={`rounded-full px-2.5 py-1 transition ${
                  sortBy === "recent" ? "bg-white text-[#0F172A] shadow-2xs" : "text-[#64748B]"
                }`}
              >
                {t("library.sortRecent")}
              </button>
              <button
                type="button"
                onClick={() => setSortBy("name")}
                className={`rounded-full px-2.5 py-1 transition ${
                  sortBy === "name" ? "bg-white text-[#0F172A] shadow-2xs" : "text-[#64748B]"
                }`}
              >
                {t("library.sortName")}
              </button>
            </div>

            <div className="flex items-center rounded-full border border-[#DCE1EA] bg-[#F8FAFC] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title={t("library.gridView")}
                className={`rounded-full p-1.5 transition ${
                  viewMode === "grid" ? "bg-white text-[#0F172A] shadow-2xs" : "text-[#64748B]"
                }`}
              >
                <Grid2X2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                title={t("library.listView")}
                className={`rounded-full p-1.5 transition ${
                  viewMode === "list" ? "bg-white text-[#0F172A] shadow-2xs" : "text-[#64748B]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Primary Studio Actions */}
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#334155] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
            >
              <Upload className="h-3.5 w-3.5" />
              {t("library.importPdf")}
            </button>
            <button
              type="button"
              onClick={() => onOpenCombineModal(activeSubjectId)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#334155] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
            >
              <Layers className="h-3.5 w-3.5" />
              {t("library.combine")}
            </button>
            <button
              type="button"
              onClick={() => setShowTemplatesModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#334155] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
            >
              <LayoutTemplate className="h-3.5 w-3.5 text-[#2563EB]" />
              {t("library.templates")}
            </button>
            <button
              type="button"
              onClick={() => onCreateNote(activeSubjectId)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4" />
              {t("library.newNote")}
            </button>
          </div>
        </div>
        )}

        {/* Notes & PDFs Collection Grid / List */}
        <div className={`flex-1 overflow-y-auto ${isMobile ? "p-3.5 pb-20" : "p-6"}`}>
          {visibleNotes.length === 0 ? (
            <div className="mx-auto mt-10 max-w-lg rounded-3xl border border-dashed border-[#CBD5E1] bg-white/80 p-10 text-center">
              <div
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-sm"
                style={{ backgroundColor: headerMeta.color }}
              >
                <Folder className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-[#0F172A]">
                {search.trim()
                  ? t("library.noMatchingNotes", { query: search })
                  : t("library.noNotesIn", { title: headerMeta.title })}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                {t("library.emptyDesc")}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onCreateNote(activeSubjectId)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
                >
                  <Plus className="h-4 w-4" /> {t("library.newBlankNote")}
                </button>
                <button
                  type="button"
                  onClick={() => setShowTemplatesModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2 text-xs font-semibold text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
                >
                  <LayoutTemplate className="h-3.5 w-3.5" /> {t("library.paperTemplates")}
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-white px-4 py-2 text-xs font-semibold text-[#334155] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
                >
                  <Upload className="h-3.5 w-3.5" /> {t("library.importPdf")}
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-[#F1F5F9] pt-5 text-[11px]">
                <span className="font-semibold text-[#94A3B8]">{t("library.quickTemplates")}</span>
                {(
                  [
                    { id: "grid-medium", label: "Grid Paper" },
                    { id: "dot-grid", label: "Dot Paper" },
                    { id: "lined-college", label: "College Ruled" },
                    { id: "cornell", label: "Cornell Notes" },
                    { id: "coordinate-grid", label: "XY Graph" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onCreateFromPaperTemplate?.(item.id, "white", activeSubjectId)}
                    className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-semibold text-[#475569] hover:border-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onCreateNote(activeSubjectId, "pdf-signoff")}
                  className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-semibold text-[#475569] hover:border-[#2563EB] hover:text-[#1D4ED8]"
                >
                  {t("library.signOffForm")}
                </button>
                <button
                  type="button"
                  onClick={() => onCreateNote(activeSubjectId, "pdf-sample")}
                  className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-semibold text-[#475569] hover:border-[#2563EB] hover:text-[#1D4ED8]"
                >
                  {t("library.reviewSample")}
                </button>
              </div>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {visibleNotes.map((file) => {
                const sub = file.subjectId ? subjectMap.get(file.subjectId) : undefined;
                const moveOpen = moveMenuFileId === file.id;
                return (
                  <div
                    key={file.id}
                    draggable={!isMobile}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/moon-file-id", file.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => onOpenFile(file)}
                    className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E2E6EE] bg-white shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] transition hover:-translate-y-0.5 hover:border-[#BFDBFE] hover:shadow-[0_14px_30px_-10px_rgba(37,99,235,0.18)]"
                  >
                    <NotePaperThumb file={file} accentColor={sub?.color || "#2563EB"} />

                    {/* Favorite Star floating top-right */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(file.id);
                      }}
                      title={file.pinned ? t("library.removeFavorite") : t("library.addFavorite")}
                      className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-sm transition ${
                        file.pinned
                          ? "bg-[#FEF3C7]/95 text-[#F59E0B] shadow-xs"
                          : isMobile
                          ? "bg-white/85 text-[#94A3B8]"
                          : "bg-white/80 text-[#94A3B8] opacity-0 hover:text-[#F59E0B] group-hover:opacity-100"
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${file.pinned ? "fill-[#F59E0B]" : ""}`} />
                    </button>

                    <div className="flex flex-1 flex-col justify-between p-3.5">
                      <div>
                        <div className="truncate text-sm font-bold text-[#0F172A] group-hover:text-[#1D4ED8]">
                          {file.name}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                          <span>{formatRelativeTime(file.updatedAt)}</span>
                          <span className="truncate pl-2 text-[#94A3B8]">
                            {(file.summary || "PDF Note").replace(/\s*·\s*\d+\s+markups?/i, "")}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                        {/* Subject Pill + 1-Click Folder Assignment Menu */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMoveMenuFileId((cur) => (cur === file.id ? null : file.id));
                            }}
                            className="inline-flex max-w-[140px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[10px] font-semibold text-[#475569] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
                            title={t("library.moveToSubject")}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: sub?.color || "#94A3B8" }}
                            />
                            <span className="truncate">{sub ? sub.name : t("common.unfiled")}</span>
                          </button>

                          {moveOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute bottom-full left-0 z-30 mb-1.5 w-48 rounded-xl border border-[#DCE1EA] bg-white p-1.5 shadow-xl"
                            >
                              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                                {t("library.moveToSubject")}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onMoveFileToSubject(file.id, null);
                                  setMoveMenuFileId(null);
                                }}
                                className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-medium hover:bg-[#F1F5F9] ${
                                  !file.subjectId ? "font-bold text-[#2563EB]" : "text-[#475569]"
                                }`}
                              >
                                <span>{t("common.unfiled")}</span>
                                {!file.subjectId && <Check className="h-3.5 w-3.5" />}
                              </button>
                              <div className="max-h-44 overflow-y-auto">
                                {subjects.map((s) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => {
                                      onMoveFileToSubject(file.id, s.id);
                                      setMoveMenuFileId(null);
                                    }}
                                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-medium hover:bg-[#F1F5F9] ${
                                      file.subjectId === s.id
                                        ? "font-bold text-[#1D4ED8]"
                                        : "text-[#334155]"
                                    }`}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span
                                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                                        style={{ backgroundColor: s.color }}
                                      />
                                      <span className="truncate">{s.name}</span>
                                    </span>
                                    {file.subjectId === s.id && (
                                      <Check className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateFile(file.id);
                            }}
                            title={t("library.duplicateNote")}
                            className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteFile(file.id);
                            }}
                            title={t("library.deleteNote")}
                            className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Crisp List View */
            <div className="rounded-2xl border border-[#E2E6EE] bg-white shadow-2xs">
              {visibleNotes.map((file, idx) => {
                const sub = file.subjectId ? subjectMap.get(file.subjectId) : undefined;
                const moveOpen = moveMenuFileId === file.id;
                const openUpward = idx >= visibleNotes.length - 2 && visibleNotes.length > 2;
                return (
                  <div
                    key={file.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/moon-file-id", file.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => onOpenFile(file)}
                    className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#F8FAFC] first:rounded-t-2xl last:rounded-b-2xl ${
                      idx > 0 ? "border-t border-[#F1F5F9]" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <NoteMiniThumb file={file} accentColor={sub?.color || "#94A3B8"} />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#0F172A]">
                          {file.name}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {sub ? sub.name : t("common.unfiled")} ·{" "}
                          {(file.summary || "PDF Note").replace(/\s*·\s*\d+\s+markups?/i, "")}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-[#94A3B8]">
                        {formatRelativeTime(file.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(file.id);
                        }}
                        title={file.pinned ? t("library.removeFavorite") : t("library.addFavorite")}
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#FEF3C7] hover:text-[#F59E0B]"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            file.pinned ? "fill-[#F59E0B] text-[#F59E0B]" : ""
                          }`}
                        />
                      </button>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMoveMenuFileId((cur) => (cur === file.id ? null : file.id));
                          }}
                          title={t("library.moveToSubject")}
                          className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                        >
                          <FolderInput className="h-3.5 w-3.5" />
                        </button>
                        {moveOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-0 z-30 w-48 rounded-xl border border-[#DCE1EA] bg-white p-1.5 shadow-xl ${
                              openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
                            }`}
                          >
                            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                              {t("library.moveToSubject")}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onMoveFileToSubject(file.id, null);
                                setMoveMenuFileId(null);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-medium hover:bg-[#F1F5F9] ${
                                !file.subjectId ? "font-bold text-[#2563EB]" : "text-[#475569]"
                              }`}
                            >
                              <span>{t("common.unfiled")}</span>
                              {!file.subjectId && <Check className="h-3.5 w-3.5" />}
                            </button>
                            <div className="max-h-44 overflow-y-auto">
                              {subjects.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => {
                                    onMoveFileToSubject(file.id, s.id);
                                    setMoveMenuFileId(null);
                                  }}
                                  className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-medium hover:bg-[#F1F5F9] ${
                                    file.subjectId === s.id
                                      ? "font-bold text-[#1D4ED8]"
                                      : "text-[#334155]"
                                  }`}
                                >
                                  <span className="flex min-w-0 items-center gap-2">
                                    <span
                                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: s.color }}
                                    />
                                    <span className="truncate">{s.name}</span>
                                  </span>
                                  {file.subjectId === s.id && (
                                    <Check className="h-3.5 w-3.5 shrink-0" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateFile(file.id);
                        }}
                        title={t("library.duplicateNote")}
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteFile(file.id);
                        }}
                        title={t("library.deleteNote")}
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

          {onOpenLegal && (
            <footer className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-[#E2E6EE] pt-4 text-[11px] font-medium text-[#64748B] md:hidden">
              {(
                [
                  { id: "privacy", label: t("legal.privacyFull") },
                  { id: "terms", label: t("legal.termsFull") },
                  { id: "legal", label: t("legal.legalFull") },
                  { id: "licenses", label: t("legal.licenses") },
                ] as const
              ).map((item, idx) => (
                <React.Fragment key={item.id}>
                  {idx > 0 && <span className="text-[#CBD5E1]">·</span>}
                  <a
                    href={LEGAL_PATHS[item.id]}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenLegal(item.id);
                    }}
                    className="transition hover:text-[#1D4ED8] hover:underline"
                  >
                    {item.label}
                  </a>
                </React.Fragment>
              ))}
              <span className="text-[#CBD5E1]">·</span>
              <a
                href={LEGAL_OPERATOR.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="transition hover:text-[#1D4ED8] hover:underline"
              >
                GitHub
              </a>
            </footer>
          )}
        </div>
      </div>

      {/* Floating New Note Action Button on compact viewports */}
      {isMobile && (
        <button
          type="button"
          onClick={() => onCreateNote(activeSubjectId)}
          aria-label={t("library.newNote")}
          className="fixed bottom-20 right-4 z-30 inline-flex h-12 items-center gap-1.5 rounded-full bg-[#2563EB] px-4 text-xs font-bold text-white shadow-lg shadow-[#2563EB]/30 active:scale-95"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>{t("library.newNote")}</span>
        </button>
      )}

      <PdfTemplatePickerModal
        open={showTemplatesModal}
        mode="new-note"
        onClose={() => setShowTemplatesModal(false)}
        onSelect={(tplId, tone) => {
          onCreateFromPaperTemplate?.(tplId, tone, activeSubjectId);
        }}
      />
    </div>
  );
};
