import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Command,
  FileSpreadsheet,
  FileText,
  Keyboard,
  Pause,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Sigma,
  StickyNote,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import type {
  MoonAppId,
  ScratchpadNote,
  WorkspaceFile,
  WorkspaceFileKind,
} from "../types/workspace";
import { uid } from "../utils/templates";
import { useI18n } from "../i18n";

/* ---------------- COMMAND PALETTE (Ctrl+K) ---------------- */

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  files: WorkspaceFile[];
  onNavigate: (app: MoonAppId) => void;
  onOpenFile: (file: WorkspaceFile) => void;
  onCreateNew: (kind: WorkspaceFileKind) => void;
  onOpenScratchpad: () => void;
  onOpenShortcuts: () => void;
  onOpenManual?: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  files,
  onNavigate,
  onOpenFile,
  onCreateNew,
  onOpenScratchpad,
  onOpenShortcuts,
  onOpenManual,
}) => {
  const { t } = useI18n();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (isOpen) setQuery("");
  }, [isOpen]);

  const actions = useMemo(() => {
    const base = [
      { id: "nav-home", label: t("cmd.goHome"), group: t("cmd.groupNav"), run: () => onNavigate("home") },
      { id: "nav-pdf", label: t("cmd.openPdf"), group: t("cmd.groupNav"), run: () => onNavigate("pdf") },
      { id: "nav-doc", label: t("cmd.openDoc"), group: t("cmd.groupNav"), run: () => onNavigate("doc") },
      { id: "nav-slide", label: t("cmd.openSlide"), group: t("cmd.groupNav"), run: () => onNavigate("slide") },
      { id: "nav-sheet", label: t("cmd.openSheet"), group: t("cmd.groupNav"), run: () => onNavigate("sheet") },
      { id: "nav-latex", label: t("cmd.openLatex"), group: t("cmd.groupNav"), run: () => onNavigate("latex") },
      { id: "nav-settings", label: t("cmd.openSettings"), group: t("cmd.groupNav"), run: () => onNavigate("settings") },
      { id: "new-pdf", label: t("cmd.newPdf"), group: t("cmd.groupCreate"), run: () => onCreateNew("pdf") },
      { id: "new-doc", label: t("cmd.newDoc"), group: t("cmd.groupCreate"), run: () => onCreateNew("doc") },
      { id: "new-slide", label: t("cmd.newSlide"), group: t("cmd.groupCreate"), run: () => onCreateNew("slide") },
      { id: "new-sheet", label: t("cmd.newSheet"), group: t("cmd.groupCreate"), run: () => onCreateNew("sheet") },
      { id: "new-latex", label: t("cmd.newLatex"), group: t("cmd.groupCreate"), run: () => onCreateNew("latex") },
      { id: "util-notes", label: t("cmd.toggleScratchpad"), group: t("cmd.groupUtilities"), run: onOpenScratchpad },
      { id: "util-keys", label: t("cmd.viewShortcuts"), group: t("cmd.groupUtilities"), run: onOpenShortcuts },
      ...(onOpenManual
        ? [
            {
              id: "util-manual",
              label: t("cmd.openManual"),
              group: t("cmd.groupUtilities"),
              run: onOpenManual,
            },
          ]
        : []),
      ...files.map((f) => ({
        id: `file-${f.id}`,
        label: `${t("common.open")} "${f.name}"`,
        group: f.kind.toUpperCase(),
        run: () => onOpenFile(f),
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return base.slice(0, 14);
    return base.filter(
      (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    );
  }, [query, files, onNavigate, onOpenFile, onCreateNew, onOpenScratchpad, onOpenShortcuts, onOpenManual, t]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#1C1917]/35 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E6DEDE] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[#EDE5E5] px-4 py-3">
          <Search className="h-4 w-4 text-[#B81D24]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && actions[0]) {
                actions[0].run();
                onClose();
              }
            }}
            placeholder={t("cmd.placeholder")}
            className="flex-1 bg-transparent text-sm text-[#1C1917] outline-none placeholder:text-[#8C8480]"
          />
          <kbd className="rounded border border-[#E6DEDE] bg-[#FAF8F8] px-1.5 py-0.5 font-mono-code text-[10px] text-[#78716C]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {actions.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#78716C]">
              {t("cmd.noMatches")}
            </div>
          ) : (
            actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  act.run();
                  onClose();
                }}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs transition hover:bg-[#FDF2F2]"
              >
                <span className="font-medium text-[#1C1917]">{act.label}</span>
                <span className="rounded-md bg-[#F5F0F0] px-2 py-0.5 text-[10px] font-semibold text-[#57534E]">
                  {act.group}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#EDE5E5] bg-[#FAF8F8] px-4 py-2 text-[11px] text-[#78716C]">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" /> {t("cmd.footerTitle")}
          </span>
          <span>{t("cmd.footerHint")}</span>
        </div>
      </div>
    </div>
  );
};

/* ---------------- SCRATCHPAD & FOCUS TIMER DRAWER ---------------- */

interface ScratchpadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notes: ScratchpadNote[];
  onChangeNotes: (notes: ScratchpadNote[]) => void;
  timerSeconds: number;
  timerRunning: boolean;
  timerMode: "focus" | "short" | "long";
  timerDurationsMinutes?: { focus: number; short: number; long: number };
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onSetTimerMode: (mode: "focus" | "short" | "long") => void;
}

export const ScratchpadDrawer: React.FC<ScratchpadDrawerProps> = ({
  isOpen,
  onClose,
  notes,
  onChangeNotes,
  timerSeconds,
  timerRunning,
  timerMode,
  timerDurationsMinutes = { focus: 25, short: 5, long: 15 },
  onToggleTimer,
  onResetTimer,
  onSetTimerMode,
}) => {
  const { t } = useI18n();
  if (!isOpen) return null;

  const mins = String(Math.floor(timerSeconds / 60)).padStart(2, "0");
  const secs = String(timerSeconds % 60).padStart(2, "0");

  const addNote = () => {
    onChangeNotes([
      { id: uid("note"), text: "", updatedAt: Date.now(), color: "white" },
      ...notes,
    ]);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#1C1917]/25 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-sm flex-col border-l border-[#E6DEDE] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EDE5E5] bg-[#FAF8F8] px-4 py-3">
          <div className="flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-[#B81D24]" />
            <span className="text-sm font-bold text-[#1C1917]">{t("scratchpad.title")}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#EFEAEA] hover:text-[#1C1917]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Pomodoro Focus Timer */}
        <div className="border-b border-[#EDE5E5] p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1917]">
              <Timer className="h-3.5 w-3.5 text-[#B81D24]" />
              {t("scratchpad.focusSession")}
            </span>
            <div className="flex gap-1">
              {(
                [
                  { id: "focus", label: `${timerDurationsMinutes.focus}m` },
                  { id: "short", label: `${timerDurationsMinutes.short}m` },
                  { id: "long", label: `${timerDurationsMinutes.long}m` },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSetTimerMode(m.id)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                    timerMode === m.id
                      ? "bg-[#B81D24] text-white"
                      : "bg-[#F5F0F0] text-[#57534E] hover:text-[#1C1917]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-[#EFE6E6] bg-[#FAF8F8] px-4 py-3">
            <span className="font-mono-code text-2xl font-bold tracking-tight text-[#1C1917]">
              {mins}:{secs}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleTimer}
                className="inline-flex items-center gap-1 rounded-lg bg-[#B81D24] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#96161C]"
              >
                {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {timerRunning ? t("scratchpad.pause") : t("scratchpad.start")}
              </button>
              <button
                type="button"
                onClick={onResetTimer}
                className="rounded-lg border border-[#E6DEDE] bg-white p-1.5 text-[#57534E] hover:border-[#B81D24] hover:text-[#B81D24]"
                title={t("scratchpad.resetTimer")}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Sticky Notes */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <span className="text-xs font-semibold text-[#57534E]">
            {t("scratchpad.quickNotes", { count: notes.length })}
          </span>
          <button
            type="button"
            onClick={addNote}
            className="inline-flex items-center gap-1 rounded-lg border border-[#F3C6C8] bg-[#FDF2F2] px-2.5 py-1 text-xs font-semibold text-[#96161C] hover:bg-[#FAE3E4]"
          >
            <Plus className="h-3.5 w-3.5" /> {t("scratchpad.newNote")}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2.5">
          {notes.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-3 transition ${
                n.color === "blush"
                  ? "border-[#F3C6C8] bg-[#FDF2F2]"
                  : n.color === "stone"
                  ? "border-[#E6DEDE] bg-[#F5F0F0]"
                  : "border-[#E6DEDE] bg-white"
              }`}
            >
              <textarea
                rows={4}
                value={n.text}
                onChange={(e) =>
                  onChangeNotes(
                    notes.map((item) =>
                      item.id === n.id
                        ? { ...item, text: e.target.value, updatedAt: Date.now() }
                        : item
                    )
                  )
                }
                placeholder={t("scratchpad.placeholder")}
                className="w-full resize-none bg-transparent text-xs leading-relaxed text-[#1C1917] outline-none placeholder:text-[#8C8480]"
              />
              <div className="mt-1.5 flex items-center justify-between border-t border-black/5 pt-1.5">
                <div className="flex items-center gap-1.5">
                  {(["white", "blush", "stone"] as const).map((col) => {
                    const selected = n.color === col;
                    return (
                      <button
                        key={col}
                        type="button"
                        title={`Note tint: ${col}`}
                        onClick={() =>
                          onChangeNotes(
                            notes.map((item) => (item.id === n.id ? { ...item, color: col } : item))
                          )
                        }
                        className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                          col === "blush"
                            ? "bg-[#FDF2F2] border-[#B81D24]"
                            : col === "stone"
                            ? "bg-[#EDE6E6] border-[#78716C]"
                            : "bg-white border-[#A89F9F]"
                        } ${selected ? "ring-2 ring-[#1C1917] ring-offset-1" : "hover:scale-105"}`}
                        aria-label={`Set note color ${col}`}
                        aria-pressed={selected}
                      >
                        {selected && <Check className="h-3 w-3 stroke-[3] text-[#1C1917]" />}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => onChangeNotes(notes.filter((item) => item.id !== n.id))}
                  className="rounded p-1 text-[#78716C] hover:text-[#B81D24]"
                  title={t("library.deleteNote")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ---------------- KEYBOARD SHORTCUTS MODAL ---------------- */

export const ShortcutsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useI18n();
  if (!isOpen) return null;

  const groups = [
    {
      title: "Global Workspace",
      icon: Command,
      items: [
        ["Ctrl / Cmd + K", "Open Command Palette"],
        ["Ctrl / Cmd + .", "Toggle Quick Scratchpad & Focus Timer"],
        ["Ctrl / Cmd + ,", "Open Workspace Settings"],
      ],
    },
    {
      title: "MoonDoc & MoonPDF",
      icon: FileText,
      items: [
        ["Ctrl / Cmd + B / I / U", "Bold / Italic / Underline text"],
        ["Ctrl / Cmd + Z", "Undo recent edit or PDF annotation"],
        ["Ctrl / Cmd + P", "Print or save page layout"],
      ],
    },
    {
      title: "MoonSlide",
      icon: Presentation,
      items: [
        ["Arrow Left / Right", "Navigate slides in Presentation Mode"],
        ["Escape", "Exit fullscreen Presentation Mode"],
      ],
    },
    {
      title: "MoonSheet",
      icon: FileSpreadsheet,
      items: [
        ["Enter / Tab", "Commit formula and move down / right"],
        ["=", "Begin a live formula (SUM, AVERAGE, IF, MIN, MAX, SUMIF, COUNTIF)"],
      ],
    },
    {
      title: "MoonLaTeX",
      icon: Sigma,
      items: [
        ["Ctrl / Cmd + B / I", "Wrap selection in \\textbf{} / \\textit{}"],
        ["Ctrl / Cmd + M", "Wrap selection in inline math $...$"],
        ["Ctrl / Cmd + F", "Open Find & Replace in LaTeX source"],
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E6DEDE] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EDE5E5] bg-[#FAF8F8] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#B81D24]" />
            <h3 className="text-sm font-bold text-[#1C1917]">{t("shortcuts.title")}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#78716C] hover:bg-[#EFEAEA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5 space-y-4">
          {groups.map((g) => (
            <div key={g.title}>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#7A1217]">
                <g.icon className="h-3.5 w-3.5" />
                {g.title}
              </div>
              <div className="divide-y divide-[#F0EAEA] rounded-xl border border-[#EAE2E2]">
                {g.items.map(([keys, desc]) => (
                  <div key={keys} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="text-[#44403C]">{desc}</span>
                    <kbd className="rounded-md border border-[#E6DEDE] bg-[#FAF8F8] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[#1C1917]">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
