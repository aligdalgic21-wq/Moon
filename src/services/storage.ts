import type {
  ScratchpadNote,
  WorkspaceDivider,
  WorkspaceFile,
  WorkspaceSettings,
  WorkspaceSubject,
} from "../types/workspace";
import { detectBrowserLanguage, isSupportedLanguage } from "../i18n/languages";

const FILES_KEY = "moon_workspace_files_v2";
const NOTES_KEY = "moon_scratchpad_notes_v2";
const SETTINGS_KEY = "moon_workspace_settings_v1";
const FOLDERS_KEY = "moon_workspace_folders_v1";
const STARTER_CLEANED_KEY = "moon_starter_folders_removed_v1";

const LEGACY_STARTER_DIVIDER_IDS = new Set(["div-work", "div-personal"]);
const LEGACY_STARTER_SUBJECT_IDS = new Set([
  "sub-meetings",
  "sub-projects",
  "sub-reading",
  "sub-quick",
]);

export const SUBJECT_COLORS: string[] = [
  "#2563EB", // Studio Blue
  "#0EA5E9", // Sky Cyan
  "#10B981", // Emerald
  "#F59E0B", // Warm Amber
  "#EF4444", // Coral Red
  "#EC4899", // Rose Pink
  "#8B5CF6", // Soft Violet
  "#6366F1", // Indigo
  "#14B8A6", // Teal
  "#F97316", // Tangerine
  "#64748B", // Cool Slate
  "#1C1917", // Ink Charcoal
];

export interface WorkspaceFolderState {
  dividers: WorkspaceDivider[];
  subjects: WorkspaceSubject[];
}

export const DEFAULT_WORKSPACE_FOLDERS: WorkspaceFolderState = {
  dividers: [],
  subjects: [],
};

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  language: "en",
  displayName: "Workspace Author",
  accentColor: "#2563EB",
  compactHeader: false,
  reduceMotion: false,
  docPageSize: "letter",
  docFontFamily: "Inter",
  docFontSize: "15px",
  docMargins: "normal",
  docShowPageNumbers: false,
  pdfInkColor: "#1C1917",
  pdfDefaultZoom: 1.1,
  pdfDefaultWatermark: "",
  pdfPalmRejection: true,
  pdfGestureHoldShape: true,
  pdfGestureTouchUndoRedo: true,
  pdfGestureQuickRadial: true,
  pdfGestureBarrelToggle: true,
  pdfCustomColors: [],
  slideStarterLayout: "title",
  sheetCurrency: "USD",
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
};

export function loadWorkspaceSettings(): WorkspaceSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return { ...DEFAULT_WORKSPACE_SETTINGS, language: detectBrowserLanguage() };
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceSettings>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...DEFAULT_WORKSPACE_SETTINGS, language: detectBrowserLanguage() };
    }
    const lang = isSupportedLanguage(parsed.language)
      ? parsed.language
      : detectBrowserLanguage();
    return { ...DEFAULT_WORKSPACE_SETTINGS, ...parsed, language: lang };
  } catch {
    return { ...DEFAULT_WORKSPACE_SETTINGS, language: detectBrowserLanguage() };
  }
}

export function saveWorkspaceSettings(settings: WorkspaceSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadWorkspaceFolders(): WorkspaceFolderState {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) {
      localStorage.setItem(STARTER_CLEANED_KEY, "1");
      return { dividers: [], subjects: [] };
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceFolderState>;
    let dividers = Array.isArray(parsed.dividers) ? parsed.dividers : [];
    let subjects = Array.isArray(parsed.subjects) ? parsed.subjects : [];

    // One-time cleanup of previously pre-seeded starter folders without losing any notes
    if (!localStorage.getItem(STARTER_CLEANED_KEY)) {
      dividers = dividers.filter((d) => !LEGACY_STARTER_DIVIDER_IDS.has(d.id));
      subjects = subjects
        .filter((s) => !LEGACY_STARTER_SUBJECT_IDS.has(s.id))
        .map((s) =>
          s.dividerId && LEGACY_STARTER_DIVIDER_IDS.has(s.dividerId)
            ? { ...s, dividerId: null }
            : s
        );
      localStorage.setItem(FOLDERS_KEY, JSON.stringify({ dividers, subjects }));
      localStorage.setItem(STARTER_CLEANED_KEY, "1");
    }

    return { dividers, subjects };
  } catch {
    return { dividers: [], subjects: [] };
  }
}

export function saveWorkspaceFolders(folders: WorkspaceFolderState): void {
  try {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // ignore storage errors
  }
}

export function estimateWorkspaceStorageBytes(): number {
  let total = 0;
  for (const key of [FILES_KEY, NOTES_KEY, SETTINGS_KEY, FOLDERS_KEY]) {
    try {
      const val = localStorage.getItem(key);
      if (val) total += val.length * 2;
    } catch {
      // ignore
    }
  }
  return total;
}

const ALLOWED_WORKSPACE_KINDS = new Set(["pdf", "doc", "slide", "sheet", "latex"]);

export function loadWorkspaceFiles(): WorkspaceFile[] {
  try {
    const raw = localStorage.getItem(FILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WorkspaceFile[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (f) =>
          f &&
          typeof f === "object" &&
          typeof f.id === "string" &&
          typeof f.name === "string" &&
          ALLOWED_WORKSPACE_KINDS.has(f.kind)
      )
      .map((f) =>
        f.subjectId && LEGACY_STARTER_SUBJECT_IDS.has(f.subjectId)
          ? { ...f, subjectId: null }
          : f
      );
  } catch {
    return [];
  }
}

export function saveWorkspaceFiles(files: WorkspaceFile[]): void {
  const stripInlineMedia = (list: WorkspaceFile[], stripAllPdf: boolean): WorkspaceFile[] =>
    list.map((f) => {
      if (f.kind === "pdf" && f.data && typeof f.data === "object") {
        const pdfData = f.data as { pdfBase64?: string; blobKey?: string };
        if (
          stripAllPdf ||
          (pdfData.pdfBase64 && (pdfData.blobKey || pdfData.pdfBase64.length > 200_000))
        ) {
          return { ...f, data: { ...pdfData, blobKey: pdfData.blobKey || f.id, pdfBase64: "" } };
        }
      }
      if (f.kind === "latex" && f.data && typeof f.data === "object") {
        const latexData = f.data as {
          files?: Array<{ dataUrl?: string; blobKey?: string; textContent?: string }>;
        };
        if (
          Array.isArray(latexData.files) &&
          latexData.files.some((af) => af.dataUrl && (af.blobKey || typeof af.textContent === "string"))
        ) {
          return {
            ...f,
            data: {
              ...latexData,
              files: latexData.files.map((af) =>
                af.dataUrl && (af.blobKey || typeof af.textContent === "string")
                  ? { ...af, dataUrl: "" }
                  : af
              ),
            },
          };
        }
      }
      return f;
    });

  try {
    localStorage.setItem(FILES_KEY, JSON.stringify(files));
  } catch {
    // Strip inline pdfBase64 & inline LaTeX asset dataUrls backed by IndexedDB blobKey
    const slim = stripInlineMedia(files, false);
    try {
      localStorage.setItem(FILES_KEY, JSON.stringify(slim));
    } catch {
      // Last-resort fallback: strip all inline pdfBase64 & backed LaTeX dataUrls while keeping blobKeys intact
      const minimal = stripInlineMedia(files, true);
      try {
        localStorage.setItem(FILES_KEY, JSON.stringify(minimal));
      } catch {
        // ignore if still full
      }
    }
  }
}

export function loadScratchpadNotes(): ScratchpadNote[] {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ScratchpadNote[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

export function saveScratchpadNotes(notes: ScratchpadNote[]): void {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch {
    // ignore
  }
}
