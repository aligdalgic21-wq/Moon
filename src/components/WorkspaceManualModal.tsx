import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  FileText,
  FunctionSquare,
  Keyboard,
  Presentation,
  Search,
  Sigma,
  Sparkles,
  X,
} from "lucide-react";
import { SHEET_FUNCTIONS, type SheetFunctionCategory } from "../utils/sheetAutocomplete";
import { useI18n } from "../i18n";

export type ManualToolId = "doc" | "slide" | "sheet" | "latex";

interface WorkspaceManualModalProps {
  open: boolean;
  initialTool?: ManualToolId;
  onClose: () => void;
  onOpenTool?: (tool: ManualToolId) => void;
}

interface ManualTopic {
  id: string;
  title: string;
  badge?: string;
  summary: string;
  bullets: Array<{ label: string; detail: string }>;
}

interface ShortcutItem {
  keys: string;
  action: string;
}

interface ToolManualContent {
  id: ManualToolId;
  name: string;
  tagline: string;
  overview: string;
  accentHex: string;
  softBg: string;
  borderHex: string;
  pillText: string;
  topics: ManualTopic[];
  shortcuts: ShortcutItem[];
}

const TOOL_MANUALS: Record<ManualToolId, ToolManualContent> = {
  doc: {
    id: "doc",
    name: "MoonDoc",
    tagline: "Rich Document Editor & Page Layout Studio",
    overview:
      "Write structured reports, memos, proposals, and study guides on a live paginated canvas with custom fonts, tables, review comments, and one-click PDF export.",
    accentHex: "#1D4E89",
    softBg: "#EFF5FC",
    borderHex: "#BDD4EE",
    pillText: "#12345B",
    topics: [
      {
        id: "doc-start",
        title: "1. Getting Started & Templates",
        badge: "File Tab",
        summary:
          "Start with a blank document or pick a structured starter template from the Suite Hub or File ribbon.",
        bullets: [
          {
            label: "Rename Anytime",
            detail: "Click the document title field in the top-left ribbon bar to rename your file immediately.",
          },
          {
            label: "Import Existing Documents",
            detail: "Click Import in the top bar, File tab, or Suite Hub—or drag and drop a file directly onto the page—to import .docx, .odt, .pdf (editable text), .md, .html, .rtf, or .txt documents locally with headings, bold/italic, lists, tables, and embedded images preserved.",
          },
          {
            label: "Unified Style Templates & Full Inspector",
            detail: "Choose a text-free style template from the Suite Hub, File tab, or Design tab to apply one cohesive visual style across every page, and customize page backgrounds, patterns, borders, accent bars, typography, callouts, tables, and dividers in the Style Inspector.",
          },
          {
            label: "Zoom & Live Stats",
            detail: "Use the bottom status bar zoom controls and inspect live word count, character count, and estimated reading time.",
          },
          {
            label: "Auto-Save Locally",
            detail: "Every edit is saved automatically in your browser storage so your work stays private and ready offline.",
          },
        ],
      },
      {
        id: "doc-home",
        title: "2. Typography, Styles & Formatting",
        badge: "Home Tab",
        summary:
          "Format selected text or set document-wide defaults with crisp editorial typography.",
        bullets: [
          {
            label: "Font Family & Size (6–100 px)",
            detail: "Select text to style a phrase, or click with no selection to change the base font family and size for the entire document.",
          },
          {
            label: "Inline Emphasis",
            detail: "Toggle Bold, Italic, Underline, Strikethrough, and Text Ink colors from the Home toolbar.",
          },
          {
            label: "Heading Hierarchy",
            detail: "Apply Body, H1, H2, H3, or Quote Callout block styles to structure long documents cleanly.",
          },
          {
            label: "Alignment & Lists",
            detail: "Switch between Left, Center, Right, or Justify alignment and insert Bullet or Numbered lists.",
          },
        ],
      },
      {
        id: "doc-insert",
        title: "3. Tables, Images & Callouts",
        badge: "Insert Tab",
        summary:
          "Drop structured elements straight at your cursor without leaving the page.",
        bullets: [
          {
            label: "Editable Tables",
            detail: "Insert ready-made 3×3 or 4×4 tables with styled column headers and editable cells.",
          },
          {
            label: "Pictures",
            detail: "Click Picture to embed local images cleanly scaled to fit your page margins.",
          },
          {
            label: "Dividers, Callouts & Dates",
            detail: "Insert horizontal Divider Lines, highlighted Callout Blocks, or a formatted Date Stamp in one click.",
          },
        ],
      },
      {
        id: "doc-layout",
        title: "4. Page Setup, Headers & Footers",
        badge: "Layout Tab",
        summary:
          "Control paper dimensions, print margins, and running page chrome.",
        bullets: [
          {
            label: "Paper Size & Orientation",
            detail: "Choose US Letter or A4 and switch between Portrait and Landscape layouts.",
          },
          {
            label: "Margins",
            detail: "Adjust page padding between Normal, Narrow, and Wide depending on content density.",
          },
          {
            label: "Headers, Footers & Page Numbers",
            detail: "Enter custom Header and Footer text and check Page Numbers to display them on the page and in exports.",
          },
        ],
      },
      {
        id: "doc-review",
        title: "5. Comments & Find / Replace",
        badge: "Review Tab",
        summary:
          "Edit drafts faster with bulk text replacement and side-margin comments.",
        bullets: [
          {
            label: "Margin Comments",
            detail: "Open Comments to add reviewer notes tagged with your workspace display name, mark threads resolved, or remove notes.",
          },
          {
            label: "Find & Replace All",
            detail: "Toggle Find & Replace to search for a phrase across the document and replace every match in one action.",
          },
        ],
      },
      {
        id: "doc-export",
        title: "6. Exporting & Opening in MoonPDF",
        badge: "Export",
        summary:
          "Turn finished documents into shareable files or hand them off for handwritten markup.",
        bullets: [
          {
            label: "Export PDF",
            detail: "Downloads a clean paginated PDF matching your page size, orientation, and margins.",
          },
          {
            label: "Open in MoonPDF",
            detail: "Converts your MoonDoc into a PDF and opens it immediately in the PDF & stylus editor for ink notes or signing.",
          },
          {
            label: "HTML, Markdown & Print",
            detail: "From the File tab, export standalone .HTML or .MD files, or open your browser print dialog.",
          },
        ],
      },
    ],
    shortcuts: [
      { keys: "Ctrl / Cmd + B", action: "Toggle Bold on selected text" },
      { keys: "Ctrl / Cmd + I", action: "Toggle Italic on selected text" },
      { keys: "Ctrl / Cmd + U", action: "Toggle Underline on selected text" },
      { keys: "Ctrl / Cmd + Z / Y", action: "Undo / Redo recent edits" },
      { keys: "Ctrl / Cmd + K", action: "Open Command Palette to jump between files" },
      { keys: "Ctrl / Cmd + .", action: "Toggle Quick Scratchpad & Focus Timer" },
    ],
  },

  slide: {
    id: "slide",
    name: "MoonSlide",
    tagline: "Widescreen 16:9 Presentation Deck Studio",
    overview:
      "Design clean visual decks with drag-and-resize layouts, PPTX/ODP/PDF presentation import, deck-wide themes, speaker notes, fullscreen presentation mode with pointer controls, and direct PDF export.",
    accentHex: "#B45309",
    softBg: "#FFFBEB",
    borderHex: "#FDE68A",
    pillText: "#78350F",
    topics: [
      {
        id: "slide-manage",
        title: "1. Managing Slides & Layouts",
        badge: "Home Tab & Rail",
        summary:
          "Build and reorder multi-slide decks from the left thumbnail rail and Home ribbon.",
        bullets: [
          {
            label: "Add Slides by Layout",
            detail: "Click New Slide for Title & Content, or open + Add Layout to pick Title Cover, Two Column Cards, Section Break, or Blank Canvas—all automatically styled to match your deck.",
          },
          {
            label: "Duplicate, Reorder & Delete",
            detail: "Use the left slide rail arrows (↑ / ↓) to move slides, Duplicate to clone a slide's layout, or Delete to remove extra slides.",
          },
          {
            label: "Import Existing Presentations",
            detail: "Click Import in the top bar, File tab, or Suite Hub—or drag and drop a deck directly onto the stage—to import .pptx, .odp, .pdf, .md, or .txt presentations locally with slides, layouts, shapes, images, tables, and speaker notes preserved.",
          },
          {
            label: "Unified Style Templates",
            detail: "Pick any text-free style template in the Digital Workspace, File tab, Design tab, or Style Inspector to style every slide in your deck consistently.",
          },
        ],
      },
      {
        id: "slide-canvas",
        title: "2. Editing, Moving & Resizing Elements",
        badge: "Canvas",
        summary:
          "Every text box, shape, and image on the 16:9 stage can be positioned freely.",
        bullets: [
          {
            label: "Move & Resize",
            detail: "Click any element to select it, drag its frame to reposition, or drag its bottom-right corner handle to resize smoothly.",
          },
          {
            label: "Full Element & Slide Styling",
            detail: "Use the right-side Style Inspector to customize text fonts, weights, italic/underline/strikethrough, case, alignment, line/letter spacing, box fills & gradients, borders, corners, padding, shadows, opacity, rotation, layer order, slide gradients, patterns, and accent chrome.",
          },
          {
            label: "Shape Colors & Removal",
            detail: "Select any shape to switch its Fill swatch from the Home ribbon, or click Delete Item to remove the selected element.",
          },
        ],
      },
      {
        id: "slide-insert",
        title: "3. Inserting Text, Shapes & Images",
        badge: "Insert Tab",
        summary:
          "Layer crisp visual building blocks directly onto the active slide.",
        bullets: [
          {
            label: "Text Box",
            detail: "Adds a fresh editable text frame positioned cleanly on the stage.",
          },
          {
            label: "Visual Shapes",
            detail: "Insert Card Shapes (rounded containers), Circles, or Accent Lines to call out metrics and structure columns.",
          },
          {
            label: "Images",
            detail: "Upload local PNG, JPG, or WebP images and resize them freely on any slide.",
          },
        ],
      },
      {
        id: "slide-design",
        title: "4. Themes, Backgrounds & Transitions",
        badge: "Design & Transitions",
        summary:
          "Keep every slide cohesive with one-click themes and subtle motion.",
        bullets: [
          {
            label: "Deck Themes",
            detail: "Switch instantly between Crimson Classic, Porcelain Minimal, Blush Editorial, and Charcoal Stage dark mode.",
          },
          {
            label: "Per-Slide Fill & Accent Bar",
            detail: "Override an individual slide's background color with Slide Fill or toggle the Top Crimson Accent Bar.",
          },
          {
            label: "Slide Transitions",
            detail: "Open the Transitions tab to choose slide transition styles for presentation playback.",
          },
        ],
      },
      {
        id: "slide-present",
        title: "5. Speaker Notes, Live Presenting & Export",
        badge: "Present & Export",
        summary:
          "Deliver directly from MoonSlide or export your slides as a crisp widescreen PDF.",
        bullets: [
          {
            label: "Speaker Notes Drawer",
            detail: "Write talking points in the Speaker Notes box below the stage; reveal them anytime during Present mode with the Notes toggle.",
          },
          {
            label: "Fullscreen Present Mode",
            detail: "Click Present to launch a distraction-free 16:9 stage with slide controls, Notes toggle, and a Pointer cursor mode.",
          },
          {
            label: "PDF & MoonPDF Handoff",
            detail: "Click PDF to download a widescreen PDF deck, or Open in MoonPDF to annotate slides with your stylus.",
          },
        ],
      },
    ],
    shortcuts: [
      { keys: "→ / Space / PageDown", action: "Next slide in Present mode" },
      { keys: "← / PageUp", action: "Previous slide in Present mode" },
      { keys: "Esc", action: "Exit fullscreen Present mode" },
      { keys: "Click & Drag Frame", action: "Move selected element on the 16:9 stage" },
      { keys: "Drag Corner Handle", action: "Resize selected text box, shape, or image" },
      { keys: "Ctrl / Cmd + K", action: "Open Command Palette" },
    ],
  },

  sheet: {
    id: "sheet",
    name: "MoonSheet",
    tagline: "Multi-Tab Spreadsheet, Formulas, Autocomplete & Charts",
    overview:
      "Organize tables, calculate live formulas across 37 built-in functions, speed up data entry with formula/column/drag-handle autocomplete, plot 7 interactive chart types, and import Excel/ODS/CSV/TSV/JSON spreadsheets.",
    accentHex: "#15694E",
    softBg: "#EEF8F4",
    borderHex: "#B6DFCF",
    pillText: "#0D4A36",
    topics: [
      {
        id: "sheet-grid",
        title: "1. Navigating & Selecting the Grid",
        badge: "Grid Basics",
        summary:
          "Move rapidly across the 26-column (A–Z) × 60-row worksheet with mouse or keyboard.",
        bullets: [
          {
            label: "Move & Extend Selections",
            detail: "Use Arrow keys to navigate cell by cell, Shift+Arrow or click-and-drag to highlight a cell range (shown in the Name Box as e.g. B2:D8).",
          },
          {
            label: "Quick Editing",
            detail: "Start typing on any selected cell to replace its contents, press F2 or double-click to edit existing text/formulas, or use the top fx Formula Bar.",
          },
          {
            label: "Multi-Tab Workbooks & Live Summary",
            detail: "Add or switch sheets at the bottom bar. The bottom-right status strip automatically displays Sum, Avg, and Count for the active column.",
          },
        ],
      },
      {
        id: "sheet-autocomplete",
        title: "2. Smart Autocomplete (Formulas, Column Text & Fill Handle)",
        badge: "New",
        summary:
          "Three integrated autocomplete helpers accelerate formulas, repeated labels, and data series.",
        bullets: [
          {
            label: "Formula Function Autocomplete",
            detail: "Type = followed by letters (such as =su, =av, or =if) in any cell or the fx bar to open the live suggestion menu. Use ↑ / ↓ to choose and Tab or Enter to insert FUNC(.",
          },
          {
            label: "Click-to-Insert Cell Ranges & Parameter Hints",
            detail: "While inside an open formula like =SUM(, a syntax bar highlights the current parameter. Click or drag any cells on the grid to insert B2 or B2:B8 directly, then press Enter (missing closing parentheses auto-close automatically).",
          },
          {
            label: "Column Text Ghost Autocomplete",
            detail: "When typing plain text that matches an earlier entry in the same column, MoonSheet shows the remaining text inline in gray. Press Tab, Enter, or → to accept, or press Backspace / Esc to dismiss.",
          },
          {
            label: "Drag-to-AutoFill Corner Handle",
            detail: "Select 2+ numbers (like 1 and 2) and drag the green corner square to continue the pattern (3, 4, 5…), or drag a single number while holding Ctrl / Alt (or click the Fill Series pill right after releasing) to count up by +1. Also continues weekdays (Mon → Tue), months (Jan → Feb), quarters (Q1 → Q2), dates (YYYY-MM-DD), numbered labels (Item 1 → Item 2), and shifts relative formula references while honoring $ locks like $B$2.",
          },
        ],
      },
      {
        id: "sheet-formatting",
        title: "3. Cell Formatting, Sorting & Importing Spreadsheets",
        badge: "Home, Data & File",
        summary:
          "Style tables for readability, sort records cleanly, and import Excel, OpenDocument, or CSV files.",
        bullets: [
          {
            label: "Number & Text Styles",
            detail: "Apply Bold, Italic, alignment, Fill color swatches, and Currency, Percent, or 0.00 numeric formatting across a single cell or an entire range.",
          },
          {
            label: "Column Sorting (A→Z / Z→A)",
            detail: "Select any cell in a column and click Sort Column A→Z or Z→A in the Data tab. Row 1 headers stay pinned at the top while data rows sort cleanly.",
          },
          {
            label: "Excel, ODS, CSV, TSV & JSON Import",
            detail: "Click Import in the top bar, File tab, or Suite Hub—or drag and drop a file onto the grid—to import multi-tab .xlsx and .ods workbooks (preserving sheet names, live formulas, and formatting) as well as .csv, .tsv, .html tables, and .json data.",
          },
        ],
      },
      {
        id: "sheet-charts",
        title: "4. Interactive Charts & Chart Studio",
        badge: "Charts Tab",
        summary:
          "Visualize table ranges as live floating graphics that update whenever cell values change.",
        bullets: [
          {
            label: "7 Built-In Chart Types",
            detail: "Select a table range (or let MoonSheet auto-detect columns) and insert Column, Bar, Line, Area, Pie, Donut, or Scatter charts.",
          },
          {
            label: "Move, Resize & Customize",
            detail: "Drag floating chart cards anywhere on the sheet, resize them, or open the Chart Studio side panel to edit titles, series ranges, labels, and color palettes.",
          },
          {
            label: "Toggle Floating Visibility",
            detail: "Use Floating On / Hidden in the Charts tab whenever you want an unobstructed view of the underlying cells.",
          },
        ],
      },
    ],
    shortcuts: [
      { keys: "Arrow Keys", action: "Move active cell up, down, left, or right" },
      { keys: "Shift + Arrows", action: "Extend rectangular cell selection" },
      { keys: "Tab / Shift + Tab", action: "Accept autocomplete / commit and move right or left" },
      { keys: "Enter / Shift + Enter", action: "Accept autocomplete / commit and move down or up" },
      { keys: "F2 or Double-Click", action: "Edit active cell with cursor inside text" },
      { keys: "= + Letters", action: "Open live Formula Function Autocomplete menu" },
      { keys: "Drag Green Corner", action: "AutoFill series, dates, labels, or shifted formulas" },
      { keys: "Double-Click Corner", action: "AutoFill down to match adjacent column rows" },
      { keys: "Delete / Backspace", action: "Clear contents of selected cell or range" },
    ],
  },

  latex: {
    id: "latex",
    name: "MoonLaTeX",
    tagline: "Live LaTeX Document & MathML Typesetting Studio",
    overview:
      "Author academic papers, problem sets, technical specifications, and CVs with live split-pane rendering, native MathML equations, document outlines, syntax diagnostics, and PDF export.",
    accentHex: "#0F766E",
    softBg: "#F0FDFA",
    borderHex: "#99F6E4",
    pillText: "#115E59",
    topics: [
      {
        id: "latex-editor",
        title: "1. Split-Pane Live Typesetting",
        badge: "Code & Preview",
        summary:
          "Switch seamlessly between Code, Split, and Preview modes with synchronized outline navigation.",
        bullets: [
          {
            label: "Instant MathML Rendering",
            detail: "Write inline ($...$, \\(...\\)) or display ($$...$$, \\[...\\], equation, align) math with fractions, roots, integrals, summations, limits, matrices, and piecewise cases.",
          },
          {
            label: "Document Outline & Diagnostics",
            detail: "Click any section in the left Outline sidebar to jump to its exact line, and open the bottom Compiler Log to inspect unmatched braces or environments.",
          },
          {
            label: "Starter Templates & .tex Import",
            detail: "Launch from Academic Research Paper, Math Problem Set, Technical Specification, or Academic CV templates, or drag and drop any .tex file onto the workspace.",
          },
        ],
      },
      {
        id: "latex-macros",
        title: "2. Environments, Symbols & Export",
        badge: "Insert & Export",
        summary:
          "Insert common structures and Greek/math symbols in one click, then export cleanly.",
        bullets: [
          {
            label: "Theorems, Counters, Pages & Bibliography",
            detail: "Supports theorem, lemma, definition, proof (with QED), tabular tables, figures with captions, footnotes, \\setcounter/\\addtocounter/\\stepcounter, multi-page \\newpage sheets, \\label/\\ref/\\eqref, \\cite, and custom \\newcommand macros.",
          },
          {
            label: "Automatic CTAN Package Downloading (Overleaf-Style)",
            detail: "Write \\usepackage{physics}, \\usepackage{siunitx}, \\usepackage{mhchem}, \\usepackage{cancel}, \\usepackage{tcolorbox}, \\usepackage{tikz}, \\usepackage{algorithm2e}, \\usepackage{geometry}, or any of 6,000+ CTAN packages—MoonLaTeX automatically downloads .sty definitions via Cloudflare, caches them offline in your browser, activates their commands/macros/colors, and adds them to Tab autocomplete.",
          },
          {
            label: "VS Code-Style Tab Autocomplete",
            detail: "Predicts LaTeX commands, environments, math symbols, counters, labels, citations, and repeated document terms as inline ghost text—press Tab to accept, Alt+] to cycle, or Ctrl+Right to accept word by word.",
          },
          {
            label: "Project Files, Images & Multi-File Projects",
            detail: "Open the Files sidebar (or paste/drop images directly into the editor) to attach PNG, JPG, WebP, SVG, GIF, PDF, .bib, .tex, .sty, .csv, or source code files. Reference them with \\includegraphics[width=0.8\\textwidth]{images/fig.png}, \\input{sections/intro}, \\bibliography{refs}, \\lstinputlisting{script.py}, \\csvautotabular{data.csv}, or \\includepdf{appendix.pdf} — all rendered live and embedded into PDF, HTML, and .zip exports.",
          },
          {
            label: "Export .tex, Project .zip, HTML & MoonPDF",
            detail: "Download raw .tex, a full multi-file .zip archive (Overleaf-compatible), standalone multi-page .html, or PDF with embedded figures, or hand off directly into MoonPDF for stylus annotations.",
          },
        ],
      },
    ],
    shortcuts: [
      { keys: "Tab", action: "Accept predicted autocomplete / jump to next snippet tab-stop (or indent)" },
      { keys: "Ctrl / Alt + Right", action: "Accept next word of inline ghost prediction" },
      { keys: "Alt + ] / [", action: "Cycle through alternative autocomplete predictions" },
      { keys: "Esc", action: "Dismiss active autocomplete prediction" },
      { keys: "Ctrl / Cmd + B", action: "Wrap selection in \\textbf{...}" },
      { keys: "Ctrl / Cmd + I", action: "Wrap selection in \\textit{...}" },
      { keys: "Ctrl / Cmd + M", action: "Wrap selection in inline math $...$" },
      { keys: "Ctrl / Cmd + F", action: "Open Find & Replace bar" },
    ],
  },
};

const TOOL_ORDER: ManualToolId[] = ["doc", "slide", "sheet", "latex"];
const FN_CATEGORIES: Array<"All" | SheetFunctionCategory> = [
  "All",
  "Math",
  "Stats",
  "Logic",
  "Text",
  "Date",
];

export const WorkspaceManualModal: React.FC<WorkspaceManualModalProps> = ({
  open,
  initialTool = "doc",
  onClose,
  onOpenTool,
}) => {
  const { t } = useI18n();
  const [activeTool, setActiveTool] = useState<ManualToolId>(initialTool);
  const [query, setQuery] = useState("");
  const [fnCategory, setFnCategory] = useState<"All" | SheetFunctionCategory>("All");

  useEffect(() => {
    if (!open) return;
    setActiveTool(initialTool);
    setQuery("");
    setFnCategory("All");
  }, [open, initialTool]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const manual = TOOL_MANUALS[activeTool];
  const q = query.trim().toLowerCase();

  const filteredTopics = useMemo(() => {
    if (!q) return manual.topics;
    return manual.topics.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.bullets.some(
          (b) => b.label.toLowerCase().includes(q) || b.detail.toLowerCase().includes(q)
        )
    );
  }, [manual, q]);

  const filteredShortcuts = useMemo(() => {
    if (!q) return manual.shortcuts;
    return manual.shortcuts.filter(
      (s) => s.keys.toLowerCase().includes(q) || s.action.toLowerCase().includes(q)
    );
  }, [manual, q]);

  const filteredFunctions = useMemo(() => {
    if (activeTool !== "sheet") return [];
    return SHEET_FUNCTIONS.filter((fn) => {
      if (fnCategory !== "All" && fn.category !== fnCategory) return false;
      if (!q) return true;
      return (
        fn.name.toLowerCase().includes(q) ||
        fn.category.toLowerCase().includes(q) ||
        fn.description.toLowerCase().includes(q) ||
        fn.example.toLowerCase().includes(q)
      );
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [activeTool, fnCategory, q]);

  // Show match counts across all 3 tools while searching
  const matchCountsByTool = useMemo(() => {
    if (!q) return null;
    const counts: Record<ManualToolId, number> = {
      doc: 0,
      slide: 0,
      sheet: 0,
      latex: 0,
    };
    for (const id of TOOL_ORDER) {
      const m = TOOL_MANUALS[id];
      counts[id] =
        m.topics.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.summary.toLowerCase().includes(q) ||
            t.bullets.some(
              (b) => b.label.toLowerCase().includes(q) || b.detail.toLowerCase().includes(q)
            )
        ).length +
        m.shortcuts.filter(
          (s) => s.keys.toLowerCase().includes(q) || s.action.toLowerCase().includes(q)
        ).length;
    }
    counts.sheet += SHEET_FUNCTIONS.filter(
      (fn) =>
        fn.name.toLowerCase().includes(q) ||
        fn.category.toLowerCase().includes(q) ||
        fn.description.toLowerCase().includes(q) ||
        fn.example.toLowerCase().includes(q)
    ).length;
    return counts;
  }, [q]);

  if (!open) return null;

  const toolMeta = (id: ManualToolId) => {
    if (id === "doc") {
      return {
        label: "MoonDoc",
        sub: t("suite.docs"),
        icon: FileText,
        activeCls: "border-[#1D4E89] bg-[#EFF5FC] text-[#1D4E89]",
      };
    }
    if (id === "slide") {
      return {
        label: "MoonSlide",
        sub: t("suite.slides"),
        icon: Presentation,
        activeCls: "border-[#B45309] bg-[#FFFBEB] text-[#B45309]",
      };
    }
    if (id === "latex") {
      return {
        label: "MoonLaTeX",
        sub: t("suite.latex"),
        icon: Sigma,
        activeCls: "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]",
      };
    }
    return {
      label: "MoonSheet",
      sub: t("suite.sheets"),
      icon: FileSpreadsheet,
      activeCls: "border-[#15694E] bg-[#EEF8F4] text-[#15694E]",
    };
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-3 backdrop-blur-[2px] sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-[#DCE1EA] bg-white shadow-2xl"
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF1F6] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0F172A] text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0F172A] sm:text-lg">
                {t("manual.title")}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Complete guide, formulas, typesetting tips &amp; shortcuts for MoonDoc,
                MoonSlide, MoonSheet, and MoonLaTeX
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="rounded-full p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Tool Switcher + Live Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] bg-[#F8FAFC] px-5 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {TOOL_ORDER.map((id) => {
              const meta = toolMeta(id);
              const Icon = meta.icon;
              const isActive = activeTool === id;
              const matches = matchCountsByTool?.[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTool(id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? `${meta.activeCls} shadow-2xs`
                      : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{meta.label}</span>
                  <span className="hidden text-[10px] font-medium opacity-75 sm:inline">
                    · {meta.sub}
                  </span>
                  {matches !== undefined && (
                    <span className="rounded-full bg-[#0F172A]/10 px-1.5 py-0.2 font-mono-code text-[10px]">
                      {matches}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("manual.searchPlaceholder")}
              className="w-full rounded-full border border-[#DCE1EA] bg-white py-1.5 pl-8 pr-7 text-xs text-[#0F172A] outline-none transition focus:border-[#2563EB]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-2 text-[#94A3B8] hover:text-[#0F172A]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Manual Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          {/* Active Tool Intro Banner */}
          <div
            className="rounded-2xl border p-4 sm:p-5"
            style={{
              backgroundColor: manual.softBg,
              borderColor: manual.borderHex,
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <div
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider"
                  style={{ color: manual.accentHex }}
                >
                  <Sparkles className="h-3 w-3" />
                  {manual.name} Guide
                </div>
                <h3 className="mt-2 font-display text-lg font-extrabold text-[#0F172A]">
                  {manual.tagline}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                  {manual.overview}
                </p>
              </div>
              {onOpenTool && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenTool(manual.id);
                    onClose();
                  }}
                  style={{ backgroundColor: manual.accentHex }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90"
                >
                  {t("manual.openTool", { name: manual.name })}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Structured Feature Topics */}
          {filteredTopics.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredTopics.map((topic) => (
                <section
                  key={topic.id}
                  className="flex flex-col rounded-2xl border border-[#E2E6EE] bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-[#0F172A]">{topic.title}</h4>
                    {topic.badge && (
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: manual.softBg,
                          color: manual.pillText,
                        }}
                      >
                        {topic.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{topic.summary}</p>
                  <ul className="mt-3 space-y-2 border-t border-[#F1F5F9] pt-3">
                    {topic.bullets.map((b) => (
                      <li key={b.label} className="text-xs leading-relaxed text-[#334155]">
                        <strong className="font-semibold text-[#0F172A]">{b.label}:</strong>{" "}
                        {b.detail}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {/* MoonSheet Complete Interactive Function Reference */}
          {activeTool === "sheet" && (
            <section className="rounded-2xl border border-[#E2E6EE] bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FunctionSquare className="h-4.5 w-4.5 text-[#15694E]" />
                  <div>
                    <h4 className="text-sm font-bold text-[#0F172A]">
                      MoonSheet Formula &amp; Function Reference ({SHEET_FUNCTIONS.length} Functions)
                    </h4>
                    <p className="text-[11px] text-[#64748B]">
                      All functions support live autocomplete when you type <code className="rounded bg-[#F1F5F9] px-1 font-mono-code font-semibold text-[#0D4A36]">=</code> in any cell or the formula bar.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {FN_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFnCategory(cat)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        fnCategory === cat
                          ? "bg-[#15694E] text-white"
                          : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {filteredFunctions.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] py-6 text-center text-xs text-[#64748B]">
                  No functions match &ldquo;{query}&rdquo; in this category.
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredFunctions.map((fn) => (
                    <div
                      key={fn.name}
                      className="flex flex-col justify-between rounded-xl border border-[#E6ECEA] bg-[#FAFDFC] p-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-code text-xs font-bold text-[#0D4A36]">
                            {fn.name}
                          </span>
                          <span className="rounded bg-white px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#64748B] ring-1 ring-[#E2E8F0]">
                            {fn.category}
                          </span>
                        </div>
                        <div className="mt-1 font-mono-code text-[10.5px] text-[#475569]">
                          {fn.signature}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[#475569]">
                          {fn.description}
                        </p>
                      </div>
                      <div className="mt-2 border-t border-[#E6ECEA] pt-1.5 font-mono-code text-[10px] text-[#15694E]">
                        Ex: {fn.example}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Keyboard Shortcuts Table */}
          {filteredShortcuts.length > 0 && (
            <section className="rounded-2xl border border-[#E2E6EE] bg-[#F8FAFC] p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#0F172A]" />
                <h4 className="text-sm font-bold text-[#0F172A]">
                  {manual.name} Keyboard &amp; Interaction Shortcuts
                </h4>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredShortcuts.map((s) => (
                  <div
                    key={s.keys}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                  >
                    <span className="text-[#334155]">{s.action}</span>
                    <kbd className="shrink-0 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 font-mono-code text-[10.5px] font-bold text-[#0F172A]">
                      {s.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Empty Search Fallback */}
          {filteredTopics.length === 0 &&
            filteredShortcuts.length === 0 &&
            filteredFunctions.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center">
                <p className="text-sm font-bold text-[#0F172A]">
                  No matches in {manual.name} for &ldquo;{query}&rdquo;
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Try switching to another tool tab above (badge counts show matches in each guide)
                  or clearing your search filter.
                </p>
              </div>
            )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF1F6] bg-[#F8FAFC] px-5 py-3 sm:px-6">
          <span className="text-[11px] text-[#64748B]">
            Tip: Every MoonDoc and MoonSlide file can be exported directly into MoonPDF for stylus
            annotation.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#0F172A] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1E293B]"
          >
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
};
