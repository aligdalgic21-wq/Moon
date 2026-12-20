import type { MoonLatexProjectFile } from "../types/workspace";
import {
  BUILTIN_LATEX_PACKAGES,
  getAllCachedLatexPackages,
  type LoadedLatexPackageMap,
} from "../services/latexPackageManager";
import {
  formatBytesShort,
  getFileExtension,
  normalizeProjectPath,
  parseBibTeX,
} from "./latexProjectFiles";
import { BEAMER_COLOR_THEMES, BEAMER_THEMES } from "./latexBeamer";

export type LatexCompletionKind =
  | "command"
  | "environment"
  | "math"
  | "counter"
  | "package"
  | "reference"
  | "citation"
  | "color"
  | "snippet"
  | "word"
  | "structure"
  | "file";

export interface LatexPrediction {
  id: string;
  label: string;
  detail: string;
  kind: LatexCompletionKind;
  /** Text inserted directly at cursor (also shown as inline ghost text) */
  ghostText: string;
  /** Caret offset relative to start of ghostText after accepting */
  cursorOffset: number;
  /** Additional sequential Tab-stop offsets relative to start of ghostText */
  tabStops?: number[];
  /** Number of characters immediately after cursor to replace (e.g. auto-paired '}') */
  swallowAfter?: number;
  /** Ranking score (higher = shown first) */
  score: number;
}

export interface LatexDocumentIndex {
  labels: string[];
  bibKeys: string[];
  macros: Array<{ name: string; argCount: number }>;
  usedPackages: Set<string>;
  customCounters: string[];
  envFreq: Map<string, number>;
  cmdFreq: Map<string, number>;
  mathSuffixFreq: Map<string, Map<string, number>>;
  proseWords: Map<string, number>;
  hasDocumentEnv: boolean;
  hasEndDocument: boolean;
  hasTitle: boolean;
  hasAuthor: boolean;
  hasDate: boolean;
  hasMaketitle: boolean;
  isBeamer: boolean;
}

interface CommandCatalogItem {
  name: string;
  /** Suffix after `\name`, using `$1`, `$2`, `$0` markers for cursor/tab-stops */
  template: string;
  detail: string;
  mode: "any" | "math" | "text" | "preamble";
  kind: LatexCompletionKind;
  priority: number;
}

const MATH_ENVS = new Set([
  "equation",
  "equation*",
  "align",
  "align*",
  "gather",
  "gather*",
  "multline",
  "multline*",
  "flalign",
  "flalign*",
  "eqnarray",
  "eqnarray*",
  "cases",
  "dcases",
  "pmatrix",
  "bmatrix",
  "Bmatrix",
  "vmatrix",
  "Vmatrix",
  "matrix",
  "array",
]);

const STANDARD_COUNTERS: Array<{ name: string; detail: string; priority: number }> = [
  { name: "section", detail: "Section counter", priority: 100 },
  { name: "subsection", detail: "Subsection counter", priority: 96 },
  { name: "subsubsection", detail: "Subsubsection counter", priority: 88 },
  { name: "equation", detail: "Equation number", priority: 92 },
  { name: "page", detail: "Page number", priority: 90 },
  { name: "figure", detail: "Figure counter", priority: 84 },
  { name: "table", detail: "Table counter", priority: 84 },
  { name: "footnote", detail: "Footnote counter", priority: 80 },
  { name: "theorem", detail: "Theorem counter", priority: 78 },
  { name: "enumi", detail: "List item counter", priority: 70 },
];

const STANDARD_PACKAGES: Array<{ name: string; detail: string; priority: number }> = [
  { name: "amsmath", detail: "AMS math environments", priority: 100 },
  { name: "amssymb", detail: "AMS math symbols", priority: 98 },
  { name: "amsfonts", detail: "Blackboard & math fonts", priority: 94 },
  { name: "amsthm", detail: "Theorem & proof environments", priority: 92 },
  { name: "geometry", detail: "Page margins & layout", priority: 93 },
  { name: "graphicx", detail: "Include figures & images", priority: 91 },
  { name: "hyperref", detail: "Clickable links & refs", priority: 90 },
  { name: "xcolor", detail: "Text & highlight colors", priority: 89 },
  { name: "booktabs", detail: "Publication-quality tables", priority: 88 },
  { name: "mathtools", detail: "Extended amsmath tools", priority: 87 },
  { name: "physics", detail: "Derivatives, bra-ket & norms", priority: 86 },
  { name: "siunitx", detail: "SI units, numbers & angles", priority: 85 },
  { name: "tikz", detail: "Vector diagrams & graphics", priority: 84 },
  { name: "tcolorbox", detail: "Colored framed callout boxes", priority: 83 },
  { name: "enumitem", detail: "Custom list formatting", priority: 82 },
  { name: "cleveref", detail: "Smart \\cref cross-references", priority: 81 },
  { name: "cancel", detail: "Math cancellation slashes", priority: 80 },
  { name: "mhchem", detail: "Chemical formulas \\ce{...}", priority: 79 },
  { name: "soul", detail: "Highlight \\hl & strike \\st", priority: 78 },
  { name: "setspace", detail: "Single / 1.5 / double spacing", priority: 77 },
  { name: "fancyhdr", detail: "Custom headers & footers", priority: 76 },
  { name: "listings", detail: "Source code listings", priority: 75 },
  { name: "algorithm2e", detail: "Algorithm pseudocode blocks", priority: 74 },
  { name: "algpseudocode", detail: "Algorithmicx pseudocode", priority: 73 },
  { name: "multicol", detail: "Multi-column text layout", priority: 72 },
  { name: "lipsum", detail: "Placeholder paragraphs", priority: 71 },
  { name: "babel", detail: "Multilingual headings", priority: 70 },
  { name: "fontawesome5", detail: "Font Awesome vector icons", priority: 69 },
  { name: "multirow", detail: "Multi-row table cells", priority: 68 },
  { name: "bm", detail: "Bold math symbols", priority: 67 },
  { name: "braket", detail: "Dirac bra-ket notation", priority: 66 },
  { name: "natbib", detail: "Author-year citations", priority: 65 },
  { name: "inputenc", detail: "UTF-8 source encoding", priority: 64 },
  { name: "fontenc", detail: "Font encoding (T1)", priority: 63 },
];

const DOCUMENT_CLASSES: Array<{ name: string; detail: string; priority: number }> = [
  { name: "article", detail: "Standard paper / article", priority: 100 },
  { name: "report", detail: "Multi-chapter report", priority: 85 },
  { name: "book", detail: "Full book layout", priority: 80 },
  { name: "beamer", detail: "Presentation slides", priority: 76 },
  { name: "letter", detail: "Formal letter", priority: 70 },
];

const SUPPORTED_COLORS = [
  "crimson",
  "teal",
  "blue",
  "navy",
  "red",
  "green",
  "emerald",
  "purple",
  "violet",
  "indigo",
  "orange",
  "amber",
  "cyan",
  "magenta",
  "brown",
  "gray",
  "black",
];

interface EnvSpec {
  name: string;
  detail: string;
  mode: "any" | "math" | "text" | "preamble";
  priority: number;
}

const ENVIRONMENT_SPECS: EnvSpec[] = [
  { name: "equation", detail: "Numbered equation", mode: "text", priority: 98 },
  { name: "equation*", detail: "Unnumbered equation", mode: "text", priority: 96 },
  { name: "align", detail: "Numbered aligned equations", mode: "text", priority: 95 },
  { name: "align*", detail: "Unnumbered aligned equations", mode: "text", priority: 93 },
  { name: "itemize", detail: "Bulleted list", mode: "text", priority: 94 },
  { name: "enumerate", detail: "Numbered list", mode: "text", priority: 92 },
  { name: "description", detail: "Labeled description list", mode: "text", priority: 80 },
  { name: "center", detail: "Centered block", mode: "text", priority: 86 },
  { name: "abstract", detail: "Paper abstract", mode: "text", priority: 88 },
  { name: "table", detail: "Floating table", mode: "text", priority: 89 },
  { name: "tabular", detail: "Data table grid", mode: "text", priority: 87 },
  { name: "figure", detail: "Floating figure", mode: "text", priority: 85 },
  { name: "theorem", detail: "Numbered theorem", mode: "text", priority: 84 },
  { name: "lemma", detail: "Numbered lemma", mode: "text", priority: 80 },
  { name: "proposition", detail: "Numbered proposition", mode: "text", priority: 78 },
  { name: "corollary", detail: "Numbered corollary", mode: "text", priority: 76 },
  { name: "definition", detail: "Numbered definition", mode: "text", priority: 82 },
  { name: "example", detail: "Numbered example", mode: "text", priority: 74 },
  { name: "remark", detail: "Numbered remark", mode: "text", priority: 72 },
  { name: "proof", detail: "Proof with Q.E.D.", mode: "text", priority: 85 },
  { name: "quote", detail: "Indented block quote", mode: "text", priority: 76 },
  { name: "verbatim", detail: "Monospace code block", mode: "text", priority: 78 },
  { name: "flushright", detail: "Right-aligned block", mode: "text", priority: 68 },
  { name: "flushleft", detail: "Left-aligned block", mode: "text", priority: 66 },
  { name: "thebibliography", detail: "References section", mode: "text", priority: 72 },
  { name: "gather", detail: "Centered multi-line equations", mode: "text", priority: 75 },
  { name: "gather*", detail: "Unnumbered gathered equations", mode: "text", priority: 74 },
  { name: "tcolorbox", detail: "Colored callout box (tcolorbox)", mode: "text", priority: 80 },
  { name: "algorithm", detail: "Algorithm pseudocode block", mode: "text", priority: 79 },
  { name: "algorithmic", detail: "Pseudocode statements", mode: "text", priority: 76 },
  { name: "tikzpicture", detail: "TikZ vector diagram", mode: "text", priority: 79 },
  { name: "tikzcd", detail: "Commutative diagram (tikz-cd)", mode: "text", priority: 74 },
  { name: "multicols", detail: "Multi-column section (multicol)", mode: "text", priority: 76 },
  { name: "lstlisting", detail: "Syntax code listing (listings)", mode: "text", priority: 77 },
  { name: "minted", detail: "Highlighted code block (minted)", mode: "text", priority: 74 },
  { name: "framed", detail: "Framed text block (framed)", mode: "text", priority: 70 },
  { name: "comment", detail: "Hidden comment block (comment)", mode: "text", priority: 68 },
  { name: "tabularx", detail: "Auto-width table (tabularx)", mode: "text", priority: 74 },
  { name: "frame", detail: "Beamer presentation slide", mode: "text", priority: 90 },
  { name: "block", detail: "Beamer titled callout block", mode: "text", priority: 84 },
  { name: "alertblock", detail: "Beamer highlighted alert block", mode: "text", priority: 82 },
  { name: "exampleblock", detail: "Beamer green example block", mode: "text", priority: 81 },
  { name: "columns", detail: "Beamer multi-column slide layout", mode: "text", priority: 83 },
  { name: "column", detail: "Beamer single slide column", mode: "text", priority: 81 },
  { name: "onlyenv", detail: "Beamer overlay-only block", mode: "text", priority: 70 },
  { name: "uncoverenv", detail: "Beamer uncover overlay block", mode: "text", priority: 70 },
  { name: "visibleenv", detail: "Beamer visible overlay block", mode: "text", priority: 68 },
  { name: "beamercolorbox", detail: "Beamer styled color box", mode: "text", priority: 72 },
  { name: "document", detail: "Main document body", mode: "preamble", priority: 100 },
  // Math-only inner environments
  { name: "pmatrix", detail: "Parenthesized matrix ( )", mode: "math", priority: 96 },
  { name: "bmatrix", detail: "Bracketed matrix [ ]", mode: "math", priority: 95 },
  { name: "cases", detail: "Piecewise cases {", mode: "math", priority: 97 },
  { name: "vmatrix", detail: "Determinant matrix | |", mode: "math", priority: 86 },
  { name: "Bmatrix", detail: "Braced matrix { }", mode: "math", priority: 80 },
  { name: "Vmatrix", detail: "Norm matrix || ||", mode: "math", priority: 78 },
  { name: "array", detail: "Custom math array", mode: "math", priority: 82 },
];

const COMMAND_CATALOG: CommandCatalogItem[] = [
  // Structure & Document
  { name: "section", template: "{$1}$0", detail: "Numbered section", mode: "text", kind: "command", priority: 100 },
  { name: "subsection", template: "{$1}$0", detail: "Numbered subsection", mode: "text", kind: "command", priority: 98 },
  { name: "subsubsection", template: "{$1}$0", detail: "Numbered subsubsection", mode: "text", kind: "command", priority: 92 },
  { name: "section*", template: "{$1}$0", detail: "Unnumbered section", mode: "text", kind: "command", priority: 88 },
  { name: "subsection*", template: "{$1}$0", detail: "Unnumbered subsection", mode: "text", kind: "command", priority: 85 },
  { name: "paragraph", template: "{$1}$0", detail: "Run-in paragraph heading", mode: "text", kind: "command", priority: 78 },
  { name: "newpage", template: "\n$0", detail: "Open a new page", mode: "text", kind: "command", priority: 96 },
  { name: "clearpage", template: "\n$0", detail: "Flush floats & open new page", mode: "text", kind: "command", priority: 84 },
  { name: "pagebreak", template: "\n$0", detail: "Open a new page", mode: "text", kind: "command", priority: 80 },
  { name: "setcounter", template: "{$1}{$2}$0", detail: "Set section/page/eq counter", mode: "any", kind: "counter", priority: 95 },
  { name: "addtocounter", template: "{$1}{$2}$0", detail: "Add delta to counter", mode: "any", kind: "counter", priority: 82 },
  { name: "stepcounter", template: "{$1}$0", detail: "Increment counter by 1", mode: "any", kind: "counter", priority: 78 },
  { name: "newcounter", template: "{$1}$0", detail: "Define custom counter", mode: "preamble", kind: "counter", priority: 72 },
  { name: "maketitle", template: "\n$0", detail: "Render title header", mode: "text", kind: "command", priority: 90 },
  { name: "tableofcontents", template: "\n$0", detail: "Insert table of contents", mode: "text", kind: "command", priority: 86 },
  { name: "noindent", template: " $0", detail: "Disable paragraph indent", mode: "text", kind: "command", priority: 75 },
  { name: "centering", template: "\n$0", detail: "Center float contents", mode: "text", kind: "command", priority: 80 },
  { name: "caption", template: "{$1}$0", detail: "Figure or table caption", mode: "text", kind: "command", priority: 88 },
  { name: "label", template: "{$1}$0", detail: "Cross-reference label", mode: "any", kind: "reference", priority: 93 },
  { name: "ref", template: "{$1}$0", detail: "Reference section/table/fig", mode: "text", kind: "reference", priority: 93 },
  { name: "eqref", template: "{$1}$0", detail: "Reference equation (n)", mode: "text", kind: "reference", priority: 94 },
  { name: "cite", template: "{$1}$0", detail: "Bibliography citation", mode: "text", kind: "citation", priority: 92 },
  { name: "footnote", template: "{$1}$0", detail: "Insert page footnote", mode: "text", kind: "command", priority: 88 },
  { name: "thanks", template: "{$1}$0", detail: "Title/author acknowledgement footnote", mode: "any", kind: "command", priority: 88 },
  { name: "footnotemark", template: "$0", detail: "Insert footnote mark only", mode: "any", kind: "command", priority: 74 },
  { name: "footnotetext", template: "{$1}$0", detail: "Define footnote text for mark", mode: "text", kind: "command", priority: 74 },
  { name: "and", template: " $0", detail: "Separate multiple authors in \\author", mode: "any", kind: "command", priority: 76 },
  { name: "item", template: " $0", detail: "List item", mode: "text", kind: "command", priority: 94 },
  { name: "bibitem", template: "{$1} $0", detail: "Bibliography entry", mode: "text", kind: "citation", priority: 78 },
  { name: "includegraphics", template: "[width=0.8\\textwidth]{$1}$0", detail: "Insert figure image or PDF", mode: "text", kind: "file", priority: 86 },
  { name: "graphicspath", template: "{{$1/}}$0", detail: "Set image search folders", mode: "preamble", kind: "file", priority: 80 },
  { name: "input", template: "{$1}$0", detail: "Include another .tex file", mode: "any", kind: "file", priority: 85 },
  { name: "include", template: "{$1}$0", detail: "Include chapter .tex (with page break)", mode: "text", kind: "file", priority: 82 },
  { name: "bibliography", template: "{$1}$0", detail: "Render BibTeX .bib references", mode: "text", kind: "citation", priority: 84 },
  { name: "addbibresource", template: "{$1}$0", detail: "Attach .bib bibliography file", mode: "preamble", kind: "citation", priority: 82 },
  { name: "printbibliography", template: "\n$0", detail: "Print attached .bib references", mode: "text", kind: "citation", priority: 80 },
  { name: "lstinputlisting", template: "[language=$1]{$2}$0", detail: "Include code file listing", mode: "text", kind: "file", priority: 78 },
  { name: "verbatiminput", template: "{$1}$0", detail: "Include plain text file verbatim", mode: "text", kind: "file", priority: 74 },
  { name: "csvautotabular", template: "{$1}$0", detail: "Render .csv file as table", mode: "text", kind: "file", priority: 76 },
  { name: "includepdf", template: "[pages=1]{$1}$0", detail: "Embed attached PDF page", mode: "text", kind: "file", priority: 76 },
  { name: "vspace", template: "{$1}$0", detail: "Vertical spacing", mode: "text", kind: "command", priority: 74 },
  { name: "hspace", template: "{$1}$0", detail: "Horizontal spacing", mode: "any", kind: "command", priority: 72 },
  { name: "hline", template: "\n$0", detail: "Horizontal table rule", mode: "text", kind: "command", priority: 82 },
  { name: "multicolumn", template: "{$1}{$2}{$3}$0", detail: "Span table columns", mode: "text", kind: "command", priority: 74 },

  // Text formatting
  { name: "textbf", template: "{$1}$0", detail: "Bold text", mode: "text", kind: "command", priority: 96 },
  { name: "textit", template: "{$1}$0", detail: "Italic text", mode: "text", kind: "command", priority: 95 },
  { name: "emph", template: "{$1}$0", detail: "Emphasized text", mode: "text", kind: "command", priority: 92 },
  { name: "texttt", template: "{$1}$0", detail: "Monospace code text", mode: "text", kind: "command", priority: 88 },
  { name: "underline", template: "{$1}$0", detail: "Underlined text", mode: "any", kind: "command", priority: 84 },
  { name: "textsc", template: "{$1}$0", detail: "Small caps text", mode: "text", kind: "command", priority: 76 },
  { name: "textcolor", template: "{$1}{$2}$0", detail: "Colored text", mode: "any", kind: "color", priority: 84 },
  { name: "colorbox", template: "{$1}{$2}$0", detail: "Highlighted text box", mode: "text", kind: "color", priority: 74 },
  { name: "href", template: "{$1}{$2}$0", detail: "Hyperlink with label", mode: "text", kind: "command", priority: 82 },
  { name: "url", template: "{$1}$0", detail: "Clickable URL", mode: "text", kind: "command", priority: 80 },
  { name: "today", template: "$0", detail: "Current date", mode: "any", kind: "command", priority: 82 },
  { name: "LaTeX", template: "$0", detail: "LaTeX logotype", mode: "text", kind: "command", priority: 76 },

  // Preamble
  { name: "documentclass", template: "[11pt]{$1}$0", detail: "Document class", mode: "preamble", kind: "command", priority: 100 },
  { name: "usepackage", template: "{$1}$0", detail: "Load LaTeX package", mode: "preamble", kind: "package", priority: 99 },
  { name: "title", template: "{$1}$0", detail: "Document title", mode: "preamble", kind: "command", priority: 96 },
  { name: "author", template: "{$1}$0", detail: "Document author", mode: "preamble", kind: "command", priority: 95 },
  { name: "date", template: "{\\today}$0", detail: "Document date", mode: "preamble", kind: "command", priority: 94 },
  { name: "newcommand", template: "{\\$1}{$2}$0", detail: "Define custom macro", mode: "preamble", kind: "command", priority: 90 },
  { name: "renewcommand", template: "{\\$1}{$2}$0", detail: "Redefine macro", mode: "preamble", kind: "command", priority: 82 },

  // Beamer presentation commands
  { name: "usetheme", template: "{$1}$0", detail: "Beamer presentation theme", mode: "preamble", kind: "command", priority: 92 },
  { name: "usecolortheme", template: "{$1}$0", detail: "Beamer color palette theme", mode: "preamble", kind: "command", priority: 90 },
  { name: "usefonttheme", template: "{$1}$0", detail: "Beamer typography theme", mode: "preamble", kind: "command", priority: 82 },
  { name: "setbeamertemplate", template: "{$1}{$2}$0", detail: "Customize Beamer template element", mode: "preamble", kind: "command", priority: 84 },
  { name: "setbeamercolor", template: "{$1}{fg=$2, bg=$3}$0", detail: "Customize Beamer element colors", mode: "preamble", kind: "color", priority: 84 },
  { name: "subtitle", template: "{$1}$0", detail: "Presentation subtitle", mode: "preamble", kind: "command", priority: 88 },
  { name: "institute", template: "{$1}$0", detail: "Author institution / affiliation", mode: "preamble", kind: "command", priority: 88 },
  { name: "titlegraphic", template: "{\\includegraphics[width=2.5cm]{$1}}$0", detail: "Logo or graphic on title slide", mode: "preamble", kind: "file", priority: 78 },
  { name: "AtBeginSection", template: "[]{\n  \\begin{frame}{Outline}\n    \\tableofcontents[currentsection]\n  \\end{frame}\n}$0", detail: "Insert outline slide at each section", mode: "preamble", kind: "snippet", priority: 82 },
  { name: "frametitle", template: "{$1}$0", detail: "Beamer slide heading", mode: "text", kind: "command", priority: 92 },
  { name: "framesubtitle", template: "{$1}$0", detail: "Beamer slide subheading", mode: "text", kind: "command", priority: 85 },
  { name: "titlepage", template: "\n$0", detail: "Render Beamer title slide", mode: "text", kind: "command", priority: 90 },
  { name: "sectionpage", template: "\n$0", detail: "Render Beamer section divider slide", mode: "text", kind: "command", priority: 82 },
  { name: "pause", template: "\n$0", detail: "Beamer incremental reveal pause", mode: "text", kind: "command", priority: 86 },
  { name: "alert", template: "{$1}$0", detail: "Beamer alert highlight text", mode: "text", kind: "command", priority: 88 },
  { name: "structure", template: "{$1}$0", detail: "Beamer theme structure accent text", mode: "text", kind: "command", priority: 84 },
  { name: "only", template: "<$1>{$2}$0", detail: "Show only on specified overlay", mode: "text", kind: "command", priority: 82 },
  { name: "uncover", template: "<$1>{$2}$0", detail: "Uncover on specified overlay", mode: "text", kind: "command", priority: 80 },
  { name: "visible", template: "<$1>{$2}$0", detail: "Visible on specified overlay", mode: "text", kind: "command", priority: 78 },
  { name: "onslide", template: "<$1>{$2}$0", detail: "Display starting on overlay", mode: "text", kind: "command", priority: 78 },
  { name: "alt", template: "<$1>{$2}{$3}$0", detail: "Alternate text by overlay", mode: "text", kind: "command", priority: 76 },
  { name: "column", template: "{0.5\\textwidth}\n$0", detail: "Start column inside columns", mode: "text", kind: "command", priority: 82 },
  { name: "inst", template: "{$1}$0", detail: "Author institution superscript", mode: "any", kind: "command", priority: 78 },
  { name: "note", template: "{$1}$0", detail: "Hidden Beamer speaker note", mode: "text", kind: "command", priority: 74 },
  { name: "beamerbutton", template: "{$1}$0", detail: "Beamer pill action button", mode: "text", kind: "command", priority: 72 },
  { name: "insertframenumber", template: "$0", detail: "Current Beamer slide number", mode: "text", kind: "counter", priority: 74 },
  { name: "inserttotalframenumber", template: "$0", detail: "Total Beamer slide count", mode: "text", kind: "counter", priority: 74 },

  // Math constructions
  { name: "frac", template: "{$1}{$2}$0", detail: "Fraction a/b", mode: "math", kind: "math", priority: 100 },
  { name: "dfrac", template: "{$1}{$2}$0", detail: "Display-size fraction", mode: "math", kind: "math", priority: 86 },
  { name: "tfrac", template: "{$1}{$2}$0", detail: "Text-size fraction", mode: "math", kind: "math", priority: 78 },
  { name: "sqrt", template: "{$1}$0", detail: "Square root √x", mode: "math", kind: "math", priority: 97 },
  { name: "binom", template: "{$1}{$2}$0", detail: "Binomial coefficient", mode: "math", kind: "math", priority: 84 },
  { name: "mathbb", template: "{$1}$0", detail: "Blackboard bold (ℝ, 𝔼)", mode: "math", kind: "math", priority: 98 },
  { name: "mathcal", template: "{$1}$0", detail: "Calligraphic letter (ℒ)", mode: "math", kind: "math", priority: 92 },
  { name: "mathfrak", template: "{$1}$0", detail: "Fraktur letter", mode: "math", kind: "math", priority: 78 },
  { name: "mathbf", template: "{$1}$0", detail: "Bold math symbol", mode: "math", kind: "math", priority: 91 },
  { name: "boldsymbol", template: "{$1}$0", detail: "Bold Greek / symbol", mode: "math", kind: "math", priority: 84 },
  { name: "mathrm", template: "{$1}$0", detail: "Upright roman math", mode: "math", kind: "math", priority: 88 },
  { name: "text", template: "{$1}$0", detail: "Inline text in math", mode: "math", kind: "math", priority: 96 },
  { name: "operatorname", template: "{$1}$0", detail: "Custom math operator", mode: "math", kind: "math", priority: 88 },
  { name: "left", template: "( $1 \\right)$0", detail: "Auto-sized delimiters", mode: "math", kind: "math", priority: 97 },
  { name: "right", template: ")$0", detail: "Closing stretchy delimiter", mode: "math", kind: "math", priority: 86 },
  { name: "bar", template: "{$1}$0", detail: "Overbar accent (x̄)", mode: "math", kind: "math", priority: 93 },
  { name: "hat", template: "{$1}$0", detail: "Hat accent (x̂)", mode: "math", kind: "math", priority: 92 },
  { name: "tilde", template: "{$1}$0", detail: "Tilde accent (x̃)", mode: "math", kind: "math", priority: 89 },
  { name: "vec", template: "{$1}$0", detail: "Vector arrow (x⃗)", mode: "math", kind: "math", priority: 88 },
  { name: "dot", template: "{$1}$0", detail: "Time derivative dot", mode: "math", kind: "math", priority: 86 },
  { name: "ddot", template: "{$1}$0", detail: "Double dot derivative", mode: "math", kind: "math", priority: 80 },
  { name: "overline", template: "{$1}$0", detail: "Wide overline", mode: "math", kind: "math", priority: 84 },
  { name: "widehat", template: "{$1}$0", detail: "Wide hat accent", mode: "math", kind: "math", priority: 82 },
  { name: "widetilde", template: "{$1}$0", detail: "Wide tilde accent", mode: "math", kind: "math", priority: 80 },
  { name: "overbrace", template: "{$1}^{$2}$0", detail: "Overbrace with label", mode: "math", kind: "math", priority: 78 },
  { name: "underbrace", template: "{$1}_{$2}$0", detail: "Underbrace with label", mode: "math", kind: "math", priority: 80 },
  { name: "overset", template: "{$1}{$2}$0", detail: "Place symbol above", mode: "math", kind: "math", priority: 78 },
  { name: "underset", template: "{$1}{$2}$0", detail: "Place symbol below", mode: "math", kind: "math", priority: 78 },
  { name: "boxed", template: "{$1}$0", detail: "Boxed final result", mode: "math", kind: "math", priority: 86 },
  { name: "sum", template: "_{$1}^{$2}$0", detail: "Summation ∑", mode: "math", kind: "math", priority: 97 },
  { name: "prod", template: "_{$1}^{$2}$0", detail: "Product ∏", mode: "math", kind: "math", priority: 88 },
  { name: "int", template: "_{$1}^{$2}$0", detail: "Integral ∫", mode: "math", kind: "math", priority: 96 },
  { name: "iint", template: "_{$1}$0", detail: "Double integral ∬", mode: "math", kind: "math", priority: 76 },
  { name: "oint", template: "_{$1}$0", detail: "Contour integral ∮", mode: "math", kind: "math", priority: 76 },
  { name: "lim", template: "_{$1 \\to $2}$0", detail: "Limit lim", mode: "math", kind: "math", priority: 95 },
  { name: "sup", template: "_{$1}$0", detail: "Supremum", mode: "math", kind: "math", priority: 82 },
  { name: "inf", template: "_{$1}$0", detail: "Infimum", mode: "math", kind: "math", priority: 82 },
  { name: "max", template: "_{$1}$0", detail: "Maximum", mode: "math", kind: "math", priority: 86 },
  { name: "min", template: "_{$1}$0", detail: "Minimum", mode: "math", kind: "math", priority: 86 },
  { name: "argmax", template: "_{$1}$0", detail: "Argmax operator", mode: "math", kind: "math", priority: 84 },
  { name: "argmin", template: "_{$1}$0", detail: "Argmin operator", mode: "math", kind: "math", priority: 84 },
  { name: "log", template: "$0", detail: "Logarithm", mode: "math", kind: "math", priority: 86 },
  { name: "ln", template: "$0", detail: "Natural log", mode: "math", kind: "math", priority: 85 },
  { name: "exp", template: "$0", detail: "Exponential", mode: "math", kind: "math", priority: 86 },
  { name: "sin", template: "$0", detail: "Sine", mode: "math", kind: "math", priority: 84 },
  { name: "cos", template: "$0", detail: "Cosine", mode: "math", kind: "math", priority: 84 },
  { name: "tan", template: "$0", detail: "Tangent", mode: "math", kind: "math", priority: 80 },
  { name: "det", template: "$0", detail: "Determinant", mode: "math", kind: "math", priority: 82 },
  { name: "Cov", template: "$0", detail: "Covariance", mode: "math", kind: "math", priority: 82 },
  { name: "Var", template: "$0", detail: "Variance", mode: "math", kind: "math", priority: 82 },
  { name: "tag", template: "{$1}$0", detail: "Custom equation tag", mode: "math", kind: "math", priority: 80 },
  { name: "nonumber", template: "$0", detail: "Suppress equation number", mode: "math", kind: "math", priority: 82 },
  { name: "quad", template: " $0", detail: "1em math space", mode: "math", kind: "math", priority: 86 },
  { name: "qquad", template: " $0", detail: "2em math space", mode: "math", kind: "math", priority: 80 },

  // Greek letters (lowercase & uppercase)
  { name: "alpha", template: "$0", detail: "α", mode: "math", kind: "math", priority: 94 },
  { name: "beta", template: "$0", detail: "β", mode: "math", kind: "math", priority: 94 },
  { name: "gamma", template: "$0", detail: "γ", mode: "math", kind: "math", priority: 92 },
  { name: "delta", template: "$0", detail: "δ", mode: "math", kind: "math", priority: 92 },
  { name: "epsilon", template: "$0", detail: "ϵ", mode: "math", kind: "math", priority: 91 },
  { name: "varepsilon", template: "$0", detail: "ε", mode: "math", kind: "math", priority: 88 },
  { name: "zeta", template: "$0", detail: "ζ", mode: "math", kind: "math", priority: 82 },
  { name: "eta", template: "$0", detail: "η", mode: "math", kind: "math", priority: 89 },
  { name: "theta", template: "$0", detail: "θ", mode: "math", kind: "math", priority: 93 },
  { name: "kappa", template: "$0", detail: "κ", mode: "math", kind: "math", priority: 84 },
  { name: "lambda", template: "$0", detail: "λ", mode: "math", kind: "math", priority: 95 },
  { name: "mu", template: "$0", detail: "μ", mode: "math", kind: "math", priority: 92 },
  { name: "nu", template: "$0", detail: "ν", mode: "math", kind: "math", priority: 84 },
  { name: "xi", template: "$0", detail: "ξ", mode: "math", kind: "math", priority: 84 },
  { name: "pi", template: "$0", detail: "π", mode: "math", kind: "math", priority: 94 },
  { name: "rho", template: "$0", detail: "ρ", mode: "math", kind: "math", priority: 90 },
  { name: "sigma", template: "$0", detail: "σ", mode: "math", kind: "math", priority: 93 },
  { name: "tau", template: "$0", detail: "τ", mode: "math", kind: "math", priority: 90 },
  { name: "phi", template: "$0", detail: "ϕ", mode: "math", kind: "math", priority: 92 },
  { name: "varphi", template: "$0", detail: "φ", mode: "math", kind: "math", priority: 88 },
  { name: "chi", template: "$0", detail: "χ", mode: "math", kind: "math", priority: 84 },
  { name: "psi", template: "$0", detail: "ψ", mode: "math", kind: "math", priority: 88 },
  { name: "omega", template: "$0", detail: "ω", mode: "math", kind: "math", priority: 92 },
  { name: "Gamma", template: "$0", detail: "Γ", mode: "math", kind: "math", priority: 85 },
  { name: "Delta", template: "$0", detail: "Δ", mode: "math", kind: "math", priority: 90 },
  { name: "Theta", template: "$0", detail: "Θ", mode: "math", kind: "math", priority: 84 },
  { name: "Lambda", template: "$0", detail: "Λ", mode: "math", kind: "math", priority: 85 },
  { name: "Pi", template: "$0", detail: "Π", mode: "math", kind: "math", priority: 84 },
  { name: "Sigma", template: "$0", detail: "Σ", mode: "math", kind: "math", priority: 88 },
  { name: "Phi", template: "$0", detail: "Φ", mode: "math", kind: "math", priority: 85 },
  { name: "Psi", template: "$0", detail: "Ψ", mode: "math", kind: "math", priority: 84 },
  { name: "Omega", template: "$0", detail: "Ω", mode: "math", kind: "math", priority: 88 },

  // Relations, operators & arrows
  { name: "approx", template: " $0", detail: "≈", mode: "math", kind: "math", priority: 94 },
  { name: "equiv", template: " $0", detail: "≡", mode: "math", kind: "math", priority: 88 },
  { name: "leq", template: " $0", detail: "≤", mode: "math", kind: "math", priority: 94 },
  { name: "geq", template: " $0", detail: "≥", mode: "math", kind: "math", priority: 94 },
  { name: "neq", template: " $0", detail: "≠", mode: "math", kind: "math", priority: 92 },
  { name: "propto", template: " $0", detail: "∝", mode: "math", kind: "math", priority: 84 },
  { name: "sim", template: " $0", detail: "∼", mode: "math", kind: "math", priority: 86 },
  { name: "times", template: " $0", detail: "×", mode: "math", kind: "math", priority: 92 },
  { name: "cdot", template: " $0", detail: "·", mode: "math", kind: "math", priority: 94 },
  { name: "pm", template: " $0", detail: "±", mode: "math", kind: "math", priority: 90 },
  { name: "infty", template: "$0", detail: "∞", mode: "math", kind: "math", priority: 94 },
  { name: "partial", template: "$0", detail: "∂", mode: "math", kind: "math", priority: 92 },
  { name: "nabla", template: "$0", detail: "∇", mode: "math", kind: "math", priority: 89 },
  { name: "forall", template: " $0", detail: "∀", mode: "math", kind: "math", priority: 88 },
  { name: "exists", template: " $0", detail: "∃", mode: "math", kind: "math", priority: 86 },
  { name: "in", template: " $0", detail: "∈", mode: "math", kind: "math", priority: 92 },
  { name: "notin", template: " $0", detail: "∉", mode: "math", kind: "math", priority: 84 },
  { name: "subseteq", template: " $0", detail: "⊆", mode: "math", kind: "math", priority: 86 },
  { name: "subset", template: " $0", detail: "⊂", mode: "math", kind: "math", priority: 84 },
  { name: "cup", template: " $0", detail: "∪", mode: "math", kind: "math", priority: 84 },
  { name: "cap", template: " $0", detail: "∩", mode: "math", kind: "math", priority: 84 },
  { name: "to", template: " $0", detail: "→", mode: "math", kind: "math", priority: 93 },
  { name: "rightarrow", template: " $0", detail: "→", mode: "math", kind: "math", priority: 90 },
  { name: "leftarrow", template: " $0", detail: "←", mode: "math", kind: "math", priority: 86 },
  { name: "Rightarrow", template: " $0", detail: "⇒", mode: "math", kind: "math", priority: 88 },
  { name: "implies", template: " $0", detail: "⟹", mode: "math", kind: "math", priority: 92 },
  { name: "iff", template: " $0", detail: "⟺", mode: "math", kind: "math", priority: 89 },
  { name: "mapsto", template: " $0", detail: "↦", mode: "math", kind: "math", priority: 84 },
  { name: "cdots", template: "$0", detail: "⋯", mode: "math", kind: "math", priority: 86 },
  { name: "ldots", template: "$0", detail: "…", mode: "math", kind: "math", priority: 84 },
  { name: "dots", template: "$0", detail: "…", mode: "math", kind: "math", priority: 88 },
  { name: "emptyset", template: "$0", detail: "∅", mode: "math", kind: "math", priority: 82 },
  { name: "langle", template: "$1 \\rangle$0", detail: "⟨…⟩ inner product", mode: "math", kind: "math", priority: 82 },
];

const ACADEMIC_PROSE_WORDS = [
  "abstract",
  "accordingly",
  "algorithm",
  "analysis",
  "appendix",
  "approximately",
  "approximation",
  "assumption",
  "assumptions",
  "asymptotic",
  "background",
  "balance",
  "benchmark",
  "calibration",
  "characterization",
  "coefficient",
  "coefficients",
  "composition",
  "conclusion",
  "conditional",
  "consequently",
  "consistency",
  "constraint",
  "constraints",
  "continuous",
  "convergence",
  "corollary",
  "correlation",
  "covariance",
  "definition",
  "demonstrate",
  "depreciation",
  "depreciations",
  "derivation",
  "derivations",
  "deteriorate",
  "deterministic",
  "differential",
  "dimension",
  "dimensional",
  "distribution",
  "dollarization",
  "dynamics",
  "empirical",
  "endogenous",
  "equation",
  "equations",
  "equilibrium",
  "estimation",
  "estimator",
  "evaluation",
  "exogenous",
  "expectation",
  "expectations",
  "experiment",
  "experimental",
  "expression",
  "financial",
  "formulation",
  "framework",
  "function",
  "furthermore",
  "generalization",
  "government",
  "household",
  "households",
  "hypothesis",
  "identification",
  "implementation",
  "implication",
  "implications",
  "inequality",
  "inference",
  "inflation",
  "interest",
  "introduction",
  "invoicing",
  "iteration",
  "iterations",
  "leverage",
  "likelihood",
  "linearized",
  "macroeconomic",
  "macroeconomics",
  "marginal",
  "methodology",
  "minimization",
  "monetary",
  "nevertheless",
  "normalization",
  "observation",
  "observations",
  "optimization",
  "parameter",
  "parameters",
  "performance",
  "perspective",
  "perturbation",
  "polynomial",
  "portfolio",
  "probability",
  "proposition",
  "proportional",
  "quadratic",
  "reference",
  "references",
  "regression",
  "regularization",
  "relationship",
  "representation",
  "respectively",
  "sensitivity",
  "significance",
  "significant",
  "simulation",
  "specification",
  "stability",
  "stationary",
  "statistical",
  "stochastic",
  "subsequent",
  "subsequently",
  "substitution",
  "symmetric",
  "theorem",
  "therefore",
  "threshold",
  "transition",
  "uncertainty",
  "variance",
  "variational",
  "vulnerability",
  "vulnerable",
];

/** Expand a `$1`, `$2`, `$0` snippet template into plain text + caret/tab-stop offsets. */
function compileSnippetTemplate(template: string): {
  text: string;
  cursorOffset: number;
  tabStops: number[];
} {
  const stops = new Map<number, number>();
  let out = "";
  for (let i = 0; i < template.length; i++) {
    if (template[i] === "$" && /[0-9]/.test(template[i + 1] || "")) {
      const idx = parseInt(template[i + 1], 10);
      if (!stops.has(idx)) {
        stops.set(idx, out.length);
      }
      i++;
      continue;
    }
    out += template[i];
  }

  const ordered: number[] = [];
  for (let n = 1; n <= 9; n++) {
    const pos = stops.get(n);
    if (pos !== undefined) ordered.push(pos);
  }
  const zeroPos = stops.get(0);
  if (zeroPos !== undefined) {
    if (ordered.length === 0 || ordered[ordered.length - 1] !== zeroPos) {
      ordered.push(zeroPos);
    }
  }

  if (ordered.length === 0) {
    return { text: out, cursorOffset: out.length, tabStops: [] };
  }
  return {
    text: out,
    cursorOffset: ordered[0],
    tabStops: ordered.slice(1),
  };
}

/** Build the body + closing `\end{env}` template for an environment. */
function buildEnvironmentBodySnippet(envName: string, indent: string): {
  text: string;
  cursorOffset: number;
  tabStops: number[];
} {
  const innerIndent = `${indent}  `;
  if (envName === "document") {
    return compileSnippetTemplate(`\n\n$1\n\n\\end{document}$0`);
  }
  if (envName === "itemize" || envName === "enumerate") {
    return compileSnippetTemplate(`\n${innerIndent}\\item $1\n${indent}\\end{${envName}}$0`);
  }
  if (envName === "description") {
    return compileSnippetTemplate(`\n${innerIndent}\\item[$1] $2\n${indent}\\end{description}$0`);
  }
  if (envName === "align" || envName === "align*") {
    return compileSnippetTemplate(`\n${innerIndent}$1 &= $2\n${indent}\\end{${envName}}$0`);
  }
  if (envName === "tabular" || envName === "tabular*") {
    return compileSnippetTemplate(
      `{l|c|r}\n${indent}\\hline\n${indent}$1 & $2 & $3 \\\\\n${indent}\\hline\n${indent}\\end{${envName}}$0`
    );
  }
  if (envName === "table") {
    return compileSnippetTemplate(
      `[h]\n${indent}\\centering\n${indent}\\begin{tabular}{l|c|r}\n${indent}\\hline\n${indent}$1 & $2 & $3 \\\\\n${indent}\\hline\n${indent}\\end{tabular}\n${indent}\\caption{$4}\n${indent}\\end{table}$0`
    );
  }
  if (envName === "figure") {
    return compileSnippetTemplate(
      `[h]\n${indent}\\centering\n${indent}\\includegraphics[width=0.8\\textwidth]{$1}\n${indent}\\caption{$2}\n${indent}\\end{figure}$0`
    );
  }
  if (envName === "cases" || envName === "dcases") {
    return compileSnippetTemplate(
      `\n${innerIndent}$1 & \\text{if } $2 \\\\\n${innerIndent}$3 & \\text{otherwise}\n${indent}\\end{${envName}}$0`
    );
  }
  if (
    envName === "pmatrix" ||
    envName === "bmatrix" ||
    envName === "Bmatrix" ||
    envName === "vmatrix" ||
    envName === "Vmatrix"
  ) {
    return compileSnippetTemplate(
      `\n${innerIndent}$1 & $2 \\\\\n${innerIndent}$3 & $4\n${indent}\\end{${envName}}$0`
    );
  }
  if (envName === "thebibliography") {
    return compileSnippetTemplate(`{9}\n${innerIndent}\\bibitem{$1} $2\n${indent}\\end{thebibliography}$0`);
  }
  if (envName === "tcolorbox") {
    return compileSnippetTemplate(`[title=$1]\n${innerIndent}$2\n${indent}\\end{tcolorbox}$0`);
  }
  if (envName === "multicols") {
    return compileSnippetTemplate(`{2}\n${innerIndent}$1\n${indent}\\end{multicols}$0`);
  }
  if (envName === "tikzpicture") {
    return compileSnippetTemplate(`\n${innerIndent}\\draw[->] (0,0) -- (3,0) node {$1};\n${indent}\\end{tikzpicture}$0`);
  }
  if (envName === "algorithm") {
    return compileSnippetTemplate(`\n${innerIndent}\\caption{$1}\n${innerIndent}\\KwIn{$2}\n${innerIndent}\\KwOut{$3}\n${innerIndent}\\Return{$4}\n${indent}\\end{algorithm}$0`);
  }
  if (envName === "frame") {
    return compileSnippetTemplate(`{$1}\n${innerIndent}$2\n${indent}\\end{frame}$0`);
  }
  if (envName === "block" || envName === "alertblock" || envName === "exampleblock") {
    return compileSnippetTemplate(`{$1}\n${innerIndent}$2\n${indent}\\end{${envName}}$0`);
  }
  if (envName === "columns") {
    return compileSnippetTemplate(
      `[T]\n${innerIndent}\\begin{column}{0.48\\textwidth}\n${innerIndent}  $1\n${innerIndent}\\end{column}\n${innerIndent}\\begin{column}{0.48\\textwidth}\n${innerIndent}  $2\n${innerIndent}\\end{column}\n${indent}\\end{columns}$0`
    );
  }
  if (envName === "column") {
    return compileSnippetTemplate(`{0.48\\textwidth}\n${innerIndent}$1\n${indent}\\end{column}$0`);
  }
  if (envName === "beamercolorbox") {
    return compileSnippetTemplate(`[sep=8pt,center]{title}\n${innerIndent}$1\n${indent}\\end{beamercolorbox}$0`);
  }
  return compileSnippetTemplate(`\n${innerIndent}$1\n${indent}\\end{${envName}}$0`);
}

/**
 * Scan the LaTeX document once per edit to collect labels, citations, custom macros,
 * command/environment frequencies, recurring math subscript patterns, and domain words.
 */
export function buildLatexDocumentIndex(
  source: string,
  projectFiles?: MoonLatexProjectFile[]
): LatexDocumentIndex {
  const labelsSet = new Set<string>();
  const bibSet = new Set<string>();
  const macros: Array<{ name: string; argCount: number }> = [];
  const usedPackages = new Set<string>();
  const customCountersSet = new Set<string>();
  const envFreq = new Map<string, number>();
  const cmdFreq = new Map<string, number>();
  const mathSuffixFreq = new Map<string, Map<string, number>>();
  const proseWords = new Map<string, number>();

  // Strip comments line by line
  const clean = source
    .split(/\r?\n/)
    .map((line) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "%" && (i === 0 || line[i - 1] !== "\\")) {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join("\n");

  let m: RegExpExecArray | null;

  const lblRx = /\\label\{([^}]+)\}/g;
  while ((m = lblRx.exec(clean)) !== null) {
    const key = m[1].trim();
    if (key) labelsSet.add(key);
  }

  const bibRx = /\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g;
  while ((m = bibRx.exec(clean)) !== null) {
    const key = m[1].trim();
    if (key) bibSet.add(key);
  }

  const macroRx = /\\(?:re)?newcommand\*?\s*\{\\([a-zA-Z]+)\}(?:\[(\d+)\])?/g;
  while ((m = macroRx.exec(clean)) !== null) {
    macros.push({ name: m[1], argCount: m[2] ? parseInt(m[2], 10) : 0 });
  }

  // Also index labels, macros, and BibTeX keys from attached project files
  if (projectFiles && projectFiles.length > 0) {
    for (const pf of projectFiles) {
      if (!pf.textContent) continue;
      if (pf.kind === "bib") {
        for (const entry of parseBibTeX(pf.textContent)) {
          if (entry.key) bibSet.add(entry.key);
        }
      } else if (pf.kind === "tex" || pf.kind === "style") {
        const subLblRx = /\\label\{([^}]+)\}/g;
        let sm: RegExpExecArray | null;
        while ((sm = subLblRx.exec(pf.textContent)) !== null) {
          const key = sm[1].trim();
          if (key) labelsSet.add(key);
        }
        const subBibRx = /\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g;
        while ((sm = subBibRx.exec(pf.textContent)) !== null) {
          const key = sm[1].trim();
          if (key) bibSet.add(key);
        }
        const subMacRx = /\\(?:re)?newcommand\*?\s*\{\\([a-zA-Z]+)\}(?:\[(\d+)\])?/g;
        while ((sm = subMacRx.exec(pf.textContent)) !== null) {
          if (!macros.some((x) => x.name === sm![1])) {
            macros.push({ name: sm[1], argCount: sm[2] ? parseInt(sm[2], 10) : 0 });
          }
        }
      }
    }
  }

  const pkgRx = /\\usepackage(?:\[[^\]]*\])?\{([^}]+)\}/g;
  while ((m = pkgRx.exec(clean)) !== null) {
    for (const part of m[1].split(",")) {
      const p = part.trim();
      if (p) usedPackages.add(p);
    }
  }

  const newCounterRx = /\\newcounter\{([^}]+)\}/g;
  while ((m = newCounterRx.exec(clean)) !== null) {
    const key = m[1].trim();
    if (key) customCountersSet.add(key);
  }

  const envRx = /\\begin\{([^}]+)\}/g;
  while ((m = envRx.exec(clean)) !== null) {
    const name = m[1].trim();
    if (name && name !== "document") {
      envFreq.set(name, (envFreq.get(name) ?? 0) + 1);
    }
  }

  const cmdRx = /\\([a-zA-Z]+\*?)/g;
  while ((m = cmdRx.exec(clean)) !== null) {
    const name = m[1];
    cmdFreq.set(name, (cmdFreq.get(name) ?? 0) + 1);
  }

  // Learn recurring math subscript/superscript continuations (e.g. `\mathbb{E}_t`, `\lambda_{t+1}`, `\phi_t`)
  const mathPatRx = /(\\[a-zA-Z]+(?:\{[A-Za-z0-9]+\})?)((?:_(?:\{[^{}\n]{1,12}\}|[a-zA-Z0-9])|\^(?:\{[^{}\n]{1,12}\}|[*a-zA-Z0-9])){1,2})/g;
  while ((m = mathPatRx.exec(clean)) !== null) {
    const stem = m[1];
    const suffix = m[2];
    let subMap = mathSuffixFreq.get(stem);
    if (!subMap) {
      subMap = new Map<string, number>();
      mathSuffixFreq.set(stem, subMap);
    }
    subMap.set(suffix, (subMap.get(suffix) ?? 0) + 1);
  }

  // Extract prose words (strip commands & math blocks so only real prose vocabulary is indexed)
  const proseOnly = clean
    .replace(/\\begin\{(?:equation|align|gather|multline|verbatim|lstlisting)\*?\}[\s\S]*?\\end\{(?:equation|align|gather|multline|verbatim|lstlisting)\*?\}/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\\\[[\s\S]*?\\\]/g, " ")
    .replace(/\$[^$\n]+\$/g, " ")
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, " ");

  const wordRx = /\b([A-Za-z]{6,28})\b/g;
  while ((m = wordRx.exec(proseOnly)) !== null) {
    const w = m[1].toLowerCase();
    proseWords.set(w, (proseWords.get(w) ?? 0) + 1);
  }

  return {
    labels: Array.from(labelsSet),
    bibKeys: Array.from(bibSet),
    macros,
    usedPackages,
    customCounters: Array.from(customCountersSet),
    envFreq,
    cmdFreq,
    mathSuffixFreq,
    proseWords,
    hasDocumentEnv: clean.includes("\\begin{document}"),
    hasEndDocument: clean.includes("\\end{document}"),
    hasTitle: /\\title\{/.test(clean),
    hasAuthor: /\\author\{/.test(clean),
    hasDate: /\\date(?:\[[^\]]*\])?\{/.test(clean),
    hasMaketitle: /\\(?:maketitle|titlepage)\b/.test(clean),
    isBeamer: /\\documentclass(?:\[[^\]]*\])?\{beamer\}/.test(clean),
  };
}

interface CursorAnalysis {
  before: string;
  after: string;
  currentLineBefore: string;
  currentLineAfter: string;
  prevNonEmptyLine: string;
  indent: string;
  inComment: boolean;
  inPreamble: boolean;
  inMath: boolean;
  openEnvs: string[];
  unclosedEnvs: string[];
}

function analyzeCursor(source: string, cursorPos: number): CursorAnalysis {
  const before = source.slice(0, cursorPos);
  const after = source.slice(cursorPos);

  const lineStart = before.lastIndexOf("\n") + 1;
  const currentLineBefore = before.slice(lineStart);
  const nextNl = after.indexOf("\n");
  const currentLineAfter = nextNl >= 0 ? after.slice(0, nextNl) : after;

  const indentMatch = /^([ \t]*)/.exec(currentLineBefore);
  const indent = indentMatch ? indentMatch[1] : "";

  // Previous non-empty, non-comment line
  let prevNonEmptyLine = "";
  if (lineStart > 0) {
    const priorLines = before.slice(0, lineStart - 1).split(/\r?\n/);
    for (let i = priorLines.length - 1; i >= 0; i--) {
      const t = priorLines[i].trim();
      if (t && !t.startsWith("%")) {
        prevNonEmptyLine = t;
        break;
      }
    }
  }

  // Check if cursor is inside a `%` comment on the current line
  let inComment = false;
  for (let i = 0; i < currentLineBefore.length; i++) {
    if (currentLineBefore[i] === "%" && (i === 0 || currentLineBefore[i - 1] !== "\\")) {
      inComment = true;
      break;
    }
  }

  // Strip comments from `before` for accurate env/math tracking
  const cleanBefore = before.replace(/(^|[^\\])%[^\n]*/g, "$1");
  const cleanAfter = after.replace(/(^|[^\\])%[^\n]*/g, "$1");

  const beginDocIdx = source.indexOf("\\begin{document}");
  const inPreamble =
    beginDocIdx >= 0
      ? cursorPos <= beginDocIdx
      : /\\documentclass\b/.test(cleanBefore) && !/\\begin\{document\}/.test(cleanBefore);

  // Track open environment stack before cursor
  const openEnvs: string[] = [];
  const envTokenRx = /\\(begin|end)\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = envTokenRx.exec(cleanBefore)) !== null) {
    const kind = m[1];
    const name = m[2].trim();
    if (kind === "begin") {
      openEnvs.push(name);
    } else {
      for (let i = openEnvs.length - 1; i >= 0; i--) {
        if (openEnvs[i] === name) {
          openEnvs.splice(i, 1);
          break;
        }
      }
    }
  }

  // Determine which of `openEnvs` have NO matching `\end{name}` after cursor
  const remainingStack = [...openEnvs];
  const afterEnvRx = /\\(begin|end)\{([^}]+)\}/g;
  while ((m = afterEnvRx.exec(cleanAfter)) !== null) {
    const kind = m[1];
    const name = m[2].trim();
    if (kind === "begin") {
      remainingStack.push(name);
    } else {
      for (let i = remainingStack.length - 1; i >= 0; i--) {
        if (remainingStack[i] === name) {
          remainingStack.splice(i, 1);
          break;
        }
      }
    }
  }
  // Keep only entries that originated before cursor (bounded by original openEnvs length)
  const unclosedEnvs = remainingStack.filter((name) => openEnvs.includes(name));

  // Detect math mode
  let inMath = openEnvs.some((env) => MATH_ENVS.has(env));
  if (!inMath) {
    const lastOpenBracket = cleanBefore.lastIndexOf("\\[");
    const lastCloseBracket = cleanBefore.lastIndexOf("\\]");
    if (lastOpenBracket > lastCloseBracket) {
      inMath = true;
    }
  }
  if (!inMath) {
    const lastOpenParen = cleanBefore.lastIndexOf("\\(");
    const lastCloseParen = cleanBefore.lastIndexOf("\\)");
    if (lastOpenParen > lastCloseParen) {
      inMath = true;
    }
  }
  if (!inMath) {
    // Check $$ and single $ balance within the current paragraph (after last blank line)
    const lastBlank = cleanBefore.lastIndexOf("\n\n");
    const paraSlice = lastBlank >= 0 ? cleanBefore.slice(lastBlank + 2) : cleanBefore;
    let displayToggle = false;
    let inlineToggle = false;
    for (let i = 0; i < paraSlice.length; i++) {
      if (paraSlice[i] === "\\") {
        i++;
        continue;
      }
      if (paraSlice[i] === "$") {
        if (paraSlice[i + 1] === "$") {
          displayToggle = !displayToggle;
          i++;
        } else if (!displayToggle) {
          inlineToggle = !inlineToggle;
        }
      }
    }
    inMath = displayToggle || inlineToggle;
  }

  return {
    before,
    after,
    currentLineBefore,
    currentLineAfter,
    prevNonEmptyLine,
    indent,
    inComment,
    inPreamble,
    inMath,
    openEnvs,
    unclosedEnvs,
  };
}

/**
 * Compute ranked VS Code-style predictive completions for the current cursor position.
 * Returns up to 8 predictions, with index 0 being the primary inline Tab ghost suggestion.
 */
export function getLatexPredictions(
  source: string,
  cursorPos: number,
  index: LatexDocumentIndex,
  loadedPackages?: LoadedLatexPackageMap,
  projectFiles?: MoonLatexProjectFile[]
): LatexPrediction[] {
  const ctx = analyzeCursor(source, cursorPos);
  if (ctx.inComment) return [];

  const results: LatexPrediction[] = [];
  const hasTrailingBrace = ctx.currentLineAfter.startsWith("}");

  // 1. Just finished typing `\begin{envName}` at end of line -> auto-predict body + `\end{envName}`
  const finishedBeginM = /\\begin\{([a-zA-Z*]+)\}$/.exec(ctx.currentLineBefore);
  if (finishedBeginM && ctx.currentLineAfter.trim() === "") {
    const envName = finishedBeginM[1];
    const isUnclosed =
      ctx.unclosedEnvs.length > 0 && ctx.unclosedEnvs[ctx.unclosedEnvs.length - 1] === envName;
    if (isUnclosed) {
      const body = buildEnvironmentBodySnippet(envName, ctx.indent);
      results.push({
        id: `autoclose-${envName}`,
        label: `\\end{${envName}}`,
        detail: "Complete environment",
        kind: "environment",
        ghostText: body.text,
        cursorOffset: body.cursorOffset,
        tabStops: body.tabStops,
        score: 200,
      });
      return results;
    }
  }

  // 2. Inside `\begin{<prefix>` -> predict environment name + full closing block
  const beginArgM = /\\begin\{([a-zA-Z*]*)$/.exec(ctx.currentLineBefore);
  if (beginArgM) {
    const prefix = beginArgM[1];
    const lowerPrefix = prefix.toLowerCase();
    const dynamicEnvSpecs: EnvSpec[] = [...ENVIRONMENT_SPECS];
    const knownEnvNames = new Set(ENVIRONMENT_SPECS.map((e) => e.name));
    if (loadedPackages) {
      for (const rec of Object.values(loadedPackages)) {
        const p = rec.payload;
        if (!p) continue;
        for (const th of p.theorems) {
          if (!knownEnvNames.has(th.name)) {
            knownEnvNames.add(th.name);
            dynamicEnvSpecs.push({ name: th.name, detail: `${th.title} (${rec.name})`, mode: "text", priority: 82 });
          }
        }
        for (const env of p.environments) {
          if (!knownEnvNames.has(env.name)) {
            knownEnvNames.add(env.name);
            dynamicEnvSpecs.push({ name: env.name, detail: `Package ${rec.name}`, mode: "text", priority: 80 });
          }
        }
      }
    }
    const candidates = dynamicEnvSpecs.filter((spec) => {
      if (!prefix) {
        if (ctx.inPreamble) return spec.name === "document";
        if (ctx.inMath) return spec.mode === "math";
        return spec.mode !== "math" && spec.name !== "document";
      }
      return spec.name.toLowerCase().startsWith(lowerPrefix);
    });

    for (const spec of candidates) {
      const remaining = spec.name.slice(prefix.length);
      const escapedName = spec.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const beginsAfter = (ctx.after.match(new RegExp(`\\\\begin\\{${escapedName}\\}`, "g")) || []).length;
      const endsAfter = (ctx.after.match(new RegExp(`\\\\end\\{${escapedName}\\}`, "g")) || []).length;
      const alreadyHasEndBelow = endsAfter > beginsAfter;

      let ghostText: string;
      let cursorOffset: number;
      let tabStops: number[] | undefined;

      if (alreadyHasEndBelow) {
        ghostText = `${remaining}}`;
        cursorOffset = ghostText.length;
      } else {
        const body = buildEnvironmentBodySnippet(spec.name, ctx.indent);
        ghostText = `${remaining}}${body.text}`;
        const shift = remaining.length + 1;
        cursorOffset = shift + body.cursorOffset;
        tabStops = body.tabStops.map((pos) => shift + pos);
      }

      const modeBoost =
        (ctx.inMath && spec.mode === "math") ||
        (ctx.inPreamble && spec.name === "document") ||
        (!ctx.inMath && !ctx.inPreamble && spec.mode === "text")
          ? 25
          : 0;
      const freqBoost = Math.min(24, (index.envFreq.get(spec.name) ?? 0) * 6);
      results.push({
        id: `begin-${spec.name}`,
        label: `\\begin{${spec.name}}`,
        detail: spec.detail,
        kind: "environment",
        ghostText,
        cursorOffset,
        tabStops,
        swallowAfter: hasTrailingBrace ? 1 : 0,
        score: spec.priority + modeBoost + freqBoost,
      });
    }

    return sortAndDedupe(results);
  }

  // 3. Inside `\end{<prefix>` -> prioritize innermost unclosed environment
  const endArgM = /\\end\{([a-zA-Z*]*)$/.exec(ctx.currentLineBefore);
  if (endArgM) {
    const prefix = endArgM[1];
    const lowerPrefix = prefix.toLowerCase();
    const seen = new Set<string>();

    // First: unclosed environments in LIFO order
    for (let i = ctx.unclosedEnvs.length - 1; i >= 0; i--) {
      const envName = ctx.unclosedEnvs[i];
      if (seen.has(envName)) continue;
      if (envName.toLowerCase().startsWith(lowerPrefix)) {
        seen.add(envName);
        const remaining = envName.slice(prefix.length);
        results.push({
          id: `end-unclosed-${envName}`,
          label: `\\end{${envName}}`,
          detail: "Close open environment",
          kind: "environment",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: 180 + i * 5,
        });
      }
    }

    for (const spec of ENVIRONMENT_SPECS) {
      if (seen.has(spec.name)) continue;
      if (spec.name.toLowerCase().startsWith(lowerPrefix)) {
        seen.add(spec.name);
        const remaining = spec.name.slice(prefix.length);
        results.push({
          id: `end-${spec.name}`,
          label: `\\end{${spec.name}}`,
          detail: spec.detail,
          kind: "environment",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: spec.priority,
        });
      }
    }

    return sortAndDedupe(results);
  }

  // 4. Inside counter commands: `\setcounter{<prefix>`, `\addtocounter{<prefix>`, `\stepcounter{<prefix>`
  const counterArgM = /\\(setcounter|addtocounter|stepcounter|refstepcounter)\{([a-zA-Z]*)$/.exec(
    ctx.currentLineBefore
  );
  if (counterArgM) {
    const cmd = counterArgM[1];
    const prefix = counterArgM[2];
    const lowerPrefix = prefix.toLowerCase();
    const needsValueArg = cmd === "setcounter" || cmd === "addtocounter";
    const prevWasSectionCounter = /\\setcounter\{section\}\{/.test(ctx.prevNonEmptyLine);
    const prevWasSubCounter = /\\setcounter\{subsection\}\{/.test(ctx.prevNonEmptyLine);

    const allCounters = [
      ...STANDARD_COUNTERS,
      ...index.customCounters.map((name) => ({ name, detail: "Custom counter", priority: 86 })),
    ];

    for (const item of allCounters) {
      if (!item.name.toLowerCase().startsWith(lowerPrefix)) continue;
      const remaining = item.name.slice(prefix.length);
      let boost = 0;
      if (prevWasSectionCounter && item.name === "subsection") boost = 35;
      if (prevWasSubCounter && item.name === "subsubsection") boost = 35;

      if (needsValueArg) {
        const hasTrailingSecondArg = /^\}\{\}/.test(ctx.currentLineAfter);
        const ghostText = `${remaining}}{}`;
        results.push({
          id: `counter-${item.name}`,
          label: `${item.name}`,
          detail: item.detail,
          kind: "counter",
          ghostText,
          cursorOffset: remaining.length + 2,
          tabStops: [ghostText.length],
          swallowAfter: hasTrailingSecondArg ? 3 : hasTrailingBrace ? 1 : 0,
          score: item.priority + boost,
        });
      } else {
        const ghostText = `${remaining}}`;
        results.push({
          id: `counter-${item.name}`,
          label: `${item.name}`,
          detail: item.detail,
          kind: "counter",
          ghostText,
          cursorOffset: ghostText.length,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: item.priority + boost,
        });
      }
    }

    return sortAndDedupe(results);
  }

  // 5. Inside `\ref{<prefix>` or `\eqref{<prefix>` -> document `\label{...}` keys
  const refArgM = /\\(eq)?ref\{([^}]*)$/.exec(ctx.currentLineBefore);
  if (refArgM) {
    const isEqRef = Boolean(refArgM[1]);
    const prefix = refArgM[2];
    const lowerPrefix = prefix.toLowerCase();
    for (const lbl of index.labels) {
      if (!lbl.toLowerCase().startsWith(lowerPrefix)) continue;
      const remaining = lbl.slice(prefix.length);
      const eqBoost = isEqRef && lbl.toLowerCase().startsWith("eq") ? 20 : 0;
      results.push({
        id: `ref-${lbl}`,
        label: lbl,
        detail: "Document label",
        kind: "reference",
        ghostText: `${remaining}}`,
        cursorOffset: remaining.length + 1,
        swallowAfter: hasTrailingBrace ? 1 : 0,
        score: 120 + eqBoost,
      });
    }
    return sortAndDedupe(results);
  }

  // 5b. Inside file-referencing commands -> attached project files!
  if (projectFiles && projectFiles.length > 0) {
    const imgArgM = /\\includegraphics(?:\[[^\]]*\])?\{([^}]*)$/.exec(ctx.currentLineBefore);
    if (imgArgM) {
      const prefix = imgArgM[1];
      const lowerPrefix = prefix.toLowerCase();
      for (const pf of projectFiles) {
        if (pf.kind !== "image" && pf.kind !== "pdf") continue;
        const p = normalizeProjectPath(pf.path);
        if (!p.toLowerCase().startsWith(lowerPrefix)) continue;
        const remaining = p.slice(prefix.length);
        const dimNote = pf.width && pf.height ? `${pf.width}×${pf.height}` : formatBytesShort(pf.size);
        results.push({
          id: `file-img-${pf.id}`,
          label: p,
          detail: pf.kind === "pdf" ? `PDF · ${dimNote}` : `Image · ${dimNote}`,
          kind: "file",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: pf.kind === "image" ? 135 : 125,
        });
      }
      return sortAndDedupe(results);
    }

    const texArgM = /\\(input|include|subfile)\{([^}]*)$/.exec(ctx.currentLineBefore);
    if (texArgM) {
      const prefix = texArgM[2];
      const lowerPrefix = prefix.toLowerCase();
      for (const pf of projectFiles) {
        if (pf.kind !== "tex") continue;
        const p = normalizeProjectPath(pf.path);
        const noExt = p.replace(/\.tex$/i, "");
        const candidate = p.toLowerCase().startsWith(lowerPrefix)
          ? p
          : noExt.toLowerCase().startsWith(lowerPrefix)
          ? noExt
          : null;
        if (!candidate) continue;
        const remaining = candidate.slice(prefix.length);
        results.push({
          id: `file-tex-${pf.id}`,
          label: candidate,
          detail: "Project .tex file",
          kind: "file",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: 132,
        });
      }
      return sortAndDedupe(results);
    }

    const bibFileM = /\\(bibliography|addbibresource)\{(?:[^}]*,\s*)?([^},]*)$/.exec(
      ctx.currentLineBefore
    );
    if (bibFileM) {
      const cmd = bibFileM[1];
      const prefix = bibFileM[2];
      const lowerPrefix = prefix.toLowerCase();
      for (const pf of projectFiles) {
        if (pf.kind !== "bib") continue;
        const p = normalizeProjectPath(pf.path);
        const suggested = cmd === "bibliography" ? p.replace(/\.bib$/i, "") : p;
        if (!suggested.toLowerCase().startsWith(lowerPrefix)) continue;
        const remaining = suggested.slice(prefix.length);
        results.push({
          id: `file-bib-${pf.id}`,
          label: suggested,
          detail: "BibTeX file",
          kind: "file",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: 132,
        });
      }
      return sortAndDedupe(results);
    }

    const codeFileM =
      /\\(?:lstinputlisting(?:\[[^\]]*\])?|verbatiminput\*?|inputminted(?:\[[^\]]*\])?\{[^}]*\})\{([^}]*)$/.exec(
        ctx.currentLineBefore
      );
    if (codeFileM) {
      const prefix = codeFileM[1];
      const lowerPrefix = prefix.toLowerCase();
      for (const pf of projectFiles) {
        if (pf.textContent === undefined) continue;
        const p = normalizeProjectPath(pf.path);
        if (!p.toLowerCase().startsWith(lowerPrefix)) continue;
        const remaining = p.slice(prefix.length);
        results.push({
          id: `file-code-${pf.id}`,
          label: p,
          detail: `${pf.kind.toUpperCase()} · ${formatBytesShort(pf.size)}`,
          kind: "file",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: 130,
        });
      }
      return sortAndDedupe(results);
    }

    const csvFileM = /\\(?:csvautotabular|pgfplotstabletypeset)(?:\[[^\]]*\])?\{([^}]*)$/.exec(
      ctx.currentLineBefore
    );
    if (csvFileM) {
      const prefix = csvFileM[1];
      const lowerPrefix = prefix.toLowerCase();
      for (const pf of projectFiles) {
        const ext = getFileExtension(pf.path);
        if (ext !== "csv" && ext !== "tsv") continue;
        const p = normalizeProjectPath(pf.path);
        if (!p.toLowerCase().startsWith(lowerPrefix)) continue;
        const remaining = p.slice(prefix.length);
        results.push({
          id: `file-csv-${pf.id}`,
          label: p,
          detail: "CSV/TSV table file",
          kind: "file",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: 132,
        });
      }
      return sortAndDedupe(results);
    }

    const pdfFileM = /\\includepdf(?:\[[^\]]*\])?\{([^}]*)$/.exec(ctx.currentLineBefore);
    if (pdfFileM) {
      const prefix = pdfFileM[1];
      const lowerPrefix = prefix.toLowerCase();
      for (const pf of projectFiles) {
        if (pf.kind !== "pdf") continue;
        const p = normalizeProjectPath(pf.path);
        if (!p.toLowerCase().startsWith(lowerPrefix)) continue;
        const remaining = p.slice(prefix.length);
        results.push({
          id: `file-pdf-${pf.id}`,
          label: p,
          detail: pf.pageCount ? `PDF · ${pf.pageCount} pages` : "PDF attachment",
          kind: "file",
          ghostText: `${remaining}}`,
          cursorOffset: remaining.length + 1,
          swallowAfter: hasTrailingBrace ? 1 : 0,
          score: 132,
        });
      }
      return sortAndDedupe(results);
    }
  }

  // 6. Inside `\cite{<prefix>` (including \citep, \citet, \parencite, \textcite, \autocite) -> document & .bib keys
  const citeArgM = /\\(?:cite[pt]?|parencite|textcite|autocite)(?:\[[^\]]*\])?\{(?:[^}]*,\s*)?([^},]*)$/.exec(
    ctx.currentLineBefore
  );
  if (citeArgM) {
    const prefix = citeArgM[1];
    const lowerPrefix = prefix.toLowerCase();
    for (const key of index.bibKeys) {
      if (!key.toLowerCase().startsWith(lowerPrefix)) continue;
      const remaining = key.slice(prefix.length);
      results.push({
        id: `cite-${key}`,
        label: key,
        detail: "Bibliography key",
        kind: "citation",
        ghostText: `${remaining}}`,
        cursorOffset: remaining.length + 1,
        swallowAfter: hasTrailingBrace ? 1 : 0,
        score: 120,
      });
    }
    return sortAndDedupe(results);
  }

  // 7. Inside `\usepackage{<prefix>` -> local project .sty + LaTeX packages (standard + built-in + locally cached CTAN)
  const pkgArgM = /\\usepackage(?:\[[^\]]*\])?\{(?:[^}]*,\s*)?([a-zA-Z0-9._-]*)$/.exec(
    ctx.currentLineBefore
  );
  if (pkgArgM) {
    const prefix = pkgArgM[1];
    const lowerPrefix = prefix.toLowerCase();
    const seenPkg = new Set<string>();
    const allPkgCandidates: Array<{ name: string; detail: string; priority: number }> = [];

    if (projectFiles) {
      for (const pf of projectFiles) {
        if (pf.kind !== "style") continue;
        const base = (normalizeProjectPath(pf.path).split("/").pop() || "").replace(/\.sty$/i, "");
        if (!base || !pf.path.toLowerCase().endsWith(".sty")) continue;
        if (seenPkg.has(base.toLowerCase())) continue;
        seenPkg.add(base.toLowerCase());
        allPkgCandidates.push({ name: base, detail: `Local file (${pf.path})`, priority: 120 });
      }
    }

    for (const pkg of STANDARD_PACKAGES) {
      if (seenPkg.has(pkg.name.toLowerCase())) continue;
      seenPkg.add(pkg.name.toLowerCase());
      allPkgCandidates.push(pkg);
    }
    for (const pkg of BUILTIN_LATEX_PACKAGES) {
      if (seenPkg.has(pkg.name.toLowerCase())) continue;
      seenPkg.add(pkg.name.toLowerCase());
      allPkgCandidates.push({ name: pkg.name, detail: pkg.caption, priority: 60 });
    }
    for (const cached of getAllCachedLatexPackages()) {
      if (seenPkg.has(cached.name.toLowerCase())) continue;
      seenPkg.add(cached.name.toLowerCase());
      allPkgCandidates.push({
        name: cached.name,
        detail: `CTAN cached · ${cached.caption}`,
        priority: 72,
      });
    }

    for (const pkg of allPkgCandidates) {
      if (index.usedPackages.has(pkg.name)) continue;
      if (!pkg.name.toLowerCase().startsWith(lowerPrefix)) continue;
      const remaining = pkg.name.slice(prefix.length);
      results.push({
        id: `pkg-${pkg.name}`,
        label: pkg.name,
        detail: pkg.detail,
        kind: "package",
        ghostText: `${remaining}}`,
        cursorOffset: remaining.length + 1,
        swallowAfter: hasTrailingBrace ? 1 : 0,
        score: pkg.priority,
      });
    }
    return sortAndDedupe(results);
  }

  // 8. Inside `\documentclass{<prefix>`
  const clsArgM = /\\documentclass(?:\[[^\]]*\])?\{([a-zA-Z]*)$/.exec(ctx.currentLineBefore);
  if (clsArgM) {
    const prefix = clsArgM[1];
    const lowerPrefix = prefix.toLowerCase();
    for (const cls of DOCUMENT_CLASSES) {
      if (!cls.name.toLowerCase().startsWith(lowerPrefix)) continue;
      const remaining = cls.name.slice(prefix.length);
      results.push({
        id: `cls-${cls.name}`,
        label: cls.name,
        detail: cls.detail,
        kind: "command",
        ghostText: `${remaining}}`,
        cursorOffset: remaining.length + 1,
        swallowAfter: hasTrailingBrace ? 1 : 0,
        score: cls.priority,
      });
    }
    return sortAndDedupe(results);
  }

  // 8b. Inside `\usetheme{<prefix>` or `\usecolortheme{<prefix>`
  const beamerThemeM = /\\use(color)?theme(?:\[[^\]]*\])?\{([a-zA-Z]*)$/.exec(
    ctx.currentLineBefore
  );
  if (beamerThemeM) {
    const isColorTheme = Boolean(beamerThemeM[1]);
    const prefix = beamerThemeM[2];
    const lowerPrefix = prefix.toLowerCase();
    const list = isColorTheme ? BEAMER_COLOR_THEMES : BEAMER_THEMES;
    list.forEach((th, idx) => {
      if (!th.name.toLowerCase().startsWith(lowerPrefix)) return;
      const remaining = th.name.slice(prefix.length);
      results.push({
        id: `beamer-${isColorTheme ? "col" : "theme"}-${th.name}`,
        label: th.name,
        detail: th.detail,
        kind: isColorTheme ? "color" : "package",
        ghostText: `${remaining}}`,
        cursorOffset: remaining.length + 1,
        swallowAfter: hasTrailingBrace ? 1 : 0,
        score: 110 - idx,
      });
    });
    return sortAndDedupe(results);
  }

  // 9. Inside `\textcolor{<prefix>` or `\colorbox{<prefix>`
  const colArgM = /\\(?:textcolor|colorbox)\{([a-zA-Z]*)$/.exec(ctx.currentLineBefore);
  if (colArgM) {
    const prefix = colArgM[1];
    const lowerPrefix = prefix.toLowerCase();
    const hasTrailingSecondArg = /^\}\{\}/.test(ctx.currentLineAfter);
    for (const col of SUPPORTED_COLORS) {
      if (!col.startsWith(lowerPrefix)) continue;
      const remaining = col.slice(prefix.length);
      const ghostText = `${remaining}}{}`;
      results.push({
        id: `col-${col}`,
        label: col,
        detail: "Color",
        kind: "color",
        ghostText,
        cursorOffset: remaining.length + 2,
        tabStops: [ghostText.length],
        swallowAfter: hasTrailingSecondArg ? 3 : hasTrailingBrace ? 1 : 0,
        score: 90,
      });
    }
    return sortAndDedupe(results);
  }

  // 10. Inside `\mathbb{` -> predict popular blackboard symbols (boosting doc frequency, e.g. E, R)
  const bbArgM = /\\mathbb\{([A-Z]?)$/.exec(ctx.currentLineBefore);
  if (bbArgM && bbArgM[1] === "") {
    const letters: Array<{ ch: string; detail: string; base: number }> = [
      { ch: "R", detail: "Real numbers ℝ", base: 94 },
      { ch: "E", detail: "Expectation 𝔼", base: 92 },
      { ch: "N", detail: "Natural numbers ℕ", base: 86 },
      { ch: "Z", detail: "Integers ℤ", base: 85 },
      { ch: "C", detail: "Complex numbers ℂ", base: 84 },
      { ch: "P", detail: "Probability ℙ", base: 82 },
    ];
    for (const item of letters) {
      const docCount = (source.match(new RegExp(`\\\\mathbb\\{${item.ch}\\}`, "g")) || []).length;
      const ghostText = `${item.ch}}`;
      results.push({
        id: `bb-${item.ch}`,
        label: `\\mathbb{${item.ch}}`,
        detail: item.detail,
        kind: "math",
        ghostText,
        cursorOffset: ghostText.length,
        swallowAfter: hasTrailingBrace ? 1 : 0,
        score: item.base + docCount * 12,
      });
    }
    return sortAndDedupe(results);
  }

  // 11. Smart `\left(` -> ` \right)` auto-pair in math mode
  if (ctx.inMath && !ctx.currentLineAfter.includes("\\right")) {
    const leftDelimM = /\\left(\(|\[|\\\{|\||\\langle)$/.exec(ctx.currentLineBefore);
    if (leftDelimM) {
      const open = leftDelimM[1];
      const closeMap: Record<string, string> = {
        "(": ")",
        "[": "]",
        "\\{": "\\}",
        "|": "|",
        "\\langle": "\\rangle",
      };
      const close = closeMap[open];
      if (close) {
        const compiled = compileSnippetTemplate(` $1 \\right${close}$0`);
        results.push({
          id: `left-right-${open}`,
          label: `\\left${open} … \\right${close}`,
          detail: "Auto-pair delimiter",
          kind: "math",
          ghostText: compiled.text,
          cursorOffset: compiled.cursorOffset,
          tabStops: compiled.tabStops,
          score: 165,
        });
        return results;
      }
    }
  }

  // 12. Document-learned math subscript continuation (e.g. `\mathbb{E}` -> `_t`, `\lambda` -> `_{t+1}`)
  if (ctx.inMath && (ctx.currentLineAfter === "" || /^[\s),.;\]}$]/.test(ctx.currentLineAfter))) {
    const stemM = /(\\[a-zA-Z]+(?:\{[A-Za-z0-9]+\})?)$/.exec(ctx.currentLineBefore);
    if (stemM) {
      const stem = stemM[1];
      const suffixCounts = index.mathSuffixFreq.get(stem);
      if (suffixCounts) {
        for (const [suffix, count] of suffixCounts.entries()) {
          if (count >= 2) {
            results.push({
              id: `math-pattern-${stem}${suffix}`,
              label: `${stem}${suffix}`,
              detail: "Used in document",
              kind: "math",
              ghostText: suffix,
              cursorOffset: suffix.length,
              score: 135 + Math.min(30, count * 6),
            });
          }
        }
        if (results.length > 0) {
          return sortAndDedupe(results);
        }
      }
    }
  }

  // 13. Typing a LaTeX backslash command `\<prefix>`
  const cmdM = /(?:^|[^\\])\\([a-zA-Z]+\*?)$/.exec(ctx.currentLineBefore);
  if (cmdM) {
    const typed = cmdM[1];
    const lowerTyped = typed.toLowerCase();

    // Special smart `\end` prediction for innermost unclosed environment
    if ("end".startsWith(lowerTyped) && ctx.unclosedEnvs.length > 0) {
      const topEnv = ctx.unclosedEnvs[ctx.unclosedEnvs.length - 1];
      const rem = `end{${topEnv}}`.slice(typed.length);
      results.push({
        id: `cmd-end-${topEnv}`,
        label: `\\end{${topEnv}}`,
        detail: "Close open environment",
        kind: "environment",
        ghostText: rem,
        cursorOffset: rem.length,
        score: 168,
      });
    }

    // Special smart `\begin` prediction (uses most-used env or frame in Beamer / equation otherwise)
    if ("begin".startsWith(lowerTyped)) {
      const topEnv = ctx.inPreamble
        ? "document"
        : ctx.inMath
        ? "pmatrix"
        : index.isBeamer && !ctx.openEnvs.includes("frame")
        ? "frame"
        : pickTopDocumentEnv(index.envFreq);
      const body = buildEnvironmentBodySnippet(topEnv, ctx.indent);
      const prefixRest = `begin{${topEnv}}`.slice(typed.length);
      results.push({
        id: `cmd-begin-${topEnv}`,
        label: `\\begin{${topEnv}}`,
        detail: "Start environment",
        kind: "environment",
        ghostText: `${prefixRest}${body.text}`,
        cursorOffset: prefixRest.length + body.cursorOffset,
        tabStops: body.tabStops.map((p) => prefixRest.length + p),
        score: 132,
      });
    }

    // Special contextual `\setcounter` right after `\setcounter{section}{...}` -> predict `\setcounter{subsection}{}`
    if ("setcounter".startsWith(lowerTyped) && /\\setcounter\{section\}\{/.test(ctx.prevNonEmptyLine)) {
      const full = "setcounter{subsection}{}";
      const rem = full.slice(typed.length);
      results.push({
        id: "cmd-setcounter-sub-smart",
        label: "\\setcounter{subsection}{}",
        detail: "Next counter after section",
        kind: "counter",
        ghostText: rem,
        cursorOffset: rem.length - 1,
        tabStops: [rem.length],
        score: 158,
      });
    }

    // User-defined `\newcommand` macros
    for (const mac of index.macros) {
      if (!mac.name.toLowerCase().startsWith(lowerTyped)) continue;
      if (mac.name === typed && mac.argCount === 0) continue;
      const remName = mac.name.slice(typed.length);
      const argTpl =
        mac.argCount === 0
          ? "$0"
          : Array.from({ length: mac.argCount }, (_, i) => `{$${i + 1}}`).join("") + "$0";
      const compiled = compileSnippetTemplate(argTpl);
      results.push({
        id: `macro-${mac.name}`,
        label: `\\${mac.name}${mac.argCount ? "{…}".repeat(mac.argCount) : ""}`,
        detail: "Custom macro",
        kind: "snippet",
        ghostText: `${remName}${compiled.text}`,
        cursorOffset: remName.length + compiled.cursorOffset,
        tabStops: compiled.tabStops.map((p) => remName.length + p),
        score: 128,
      });
    }

    // Commands & macros from automatically downloaded CTAN packages
    if (loadedPackages) {
      const seenPkgCmd = new Set<string>();
      for (const rec of Object.values(loadedPackages)) {
        const p = rec.payload;
        if (!p || rec.status === "not-found") continue;
        for (const mac of p.macros) {
          if (seenPkgCmd.has(mac.name) || !mac.name.toLowerCase().startsWith(lowerTyped)) continue;
          if (mac.name === typed && mac.argCount === 0) continue;
          seenPkgCmd.add(mac.name);
          const remName = mac.name.slice(typed.length);
          const argTpl =
            mac.argCount === 0
              ? "$0"
              : Array.from({ length: mac.argCount }, (_, i) => `{$${i + 1}}`).join("") + "$0";
          const compiled = compileSnippetTemplate(argTpl);
          results.push({
            id: `pkg-mac-${rec.name}-${mac.name}`,
            label: `\\${mac.name}${mac.argCount ? "{…}".repeat(mac.argCount) : ""}`,
            detail: `Package ${rec.name}`,
            kind: "package",
            ghostText: `${remName}${compiled.text}`,
            cursorOffset: remName.length + compiled.cursorOffset,
            tabStops: compiled.tabStops.map((pos) => remName.length + pos),
            score: 112,
          });
        }
        for (const op of p.mathOperators) {
          if (seenPkgCmd.has(op.name) || !op.name.toLowerCase().startsWith(lowerTyped)) continue;
          if (op.name === typed) continue;
          seenPkgCmd.add(op.name);
          const remName = op.name.slice(typed.length);
          results.push({
            id: `pkg-op-${rec.name}-${op.name}`,
            label: `\\${op.name}`,
            detail: `${op.text} (${rec.name})`,
            kind: "math",
            ghostText: remName,
            cursorOffset: remName.length,
            score: ctx.inMath ? 116 : 80,
          });
        }
        for (const cmdName of p.commands) {
          if (seenPkgCmd.has(cmdName) || !cmdName.toLowerCase().startsWith(lowerTyped)) continue;
          if (cmdName === typed) continue;
          seenPkgCmd.add(cmdName);
          const remName = cmdName.slice(typed.length);
          results.push({
            id: `pkg-cmd-${rec.name}-${cmdName}`,
            label: `\\${cmdName}`,
            detail: `CTAN · ${rec.name}`,
            kind: "package",
            ghostText: remName,
            cursorOffset: remName.length,
            score: 96,
          });
        }
      }
    }

    // Built-in command catalog
    for (const item of COMMAND_CATALOG) {
      if (!item.name.toLowerCase().startsWith(lowerTyped)) continue;
      const remName = item.name.slice(typed.length);
      const compiled = compileSnippetTemplate(item.template);
      const ghostText = `${remName}${compiled.text}`;
      // Skip if exact match with nothing left to complete
      if (!ghostText) continue;

      let modeScore = 0;
      if (ctx.inPreamble) {
        if (item.mode === "preamble") modeScore = 35;
        else if (item.mode === "any") modeScore = 10;
        else modeScore = -25;
      } else if (ctx.inMath) {
        if (item.mode === "math") modeScore = 35;
        else if (item.mode === "any") modeScore = 10;
        else modeScore = -30;
      } else {
        if (item.mode === "text") modeScore = 30;
        else if (item.mode === "any") modeScore = 15;
        else if (item.mode === "preamble") modeScore = -30;
        else modeScore = -18;
      }

      const freqBoost = Math.min(20, (index.cmdFreq.get(item.name) ?? 0) * 4);
      const exactCaseBonus = item.name.startsWith(typed) ? 8 : 0;

      results.push({
        id: `cmd-${item.name}`,
        label: `\\${item.name}${item.template.includes("{") ? "{…}" : ""}`,
        detail: item.detail,
        kind: item.kind,
        ghostText,
        cursorOffset: remName.length + compiled.cursorOffset,
        tabStops: compiled.tabStops.map((p) => remName.length + p),
        score: item.priority + modeScore + freqBoost + exactCaseBonus,
      });
    }

    return sortAndDedupe(results);
  }

  // 14. Structural next-line predictions when on an empty/indented line with nothing after cursor
  if (ctx.currentLineBefore.trim() === "" && ctx.currentLineAfter.trim() === "") {
    const innerEnv = ctx.openEnvs[ctx.openEnvs.length - 1];

    if (
      (innerEnv === "itemize" || innerEnv === "enumerate") &&
      /^\\item\b/.test(ctx.prevNonEmptyLine)
    ) {
      results.push({
        id: "next-list-item",
        label: "\\item",
        detail: "Next list item",
        kind: "structure",
        ghostText: "\\item ",
        cursorOffset: 6,
        score: 140,
      });
      return results;
    }

    if (innerEnv === "description" && /^\\item\[/.test(ctx.prevNonEmptyLine)) {
      const compiled = compileSnippetTemplate("\\item[$1] $0");
      results.push({
        id: "next-desc-item",
        label: "\\item[…]",
        detail: "Next description item",
        kind: "structure",
        ghostText: compiled.text,
        cursorOffset: compiled.cursorOffset,
        tabStops: compiled.tabStops,
        score: 140,
      });
      return results;
    }

    if (ctx.inPreamble) {
      if (/^\\documentclass\b/.test(ctx.prevNonEmptyLine) && !index.usedPackages.has("amsmath")) {
        const ghost = "\\usepackage{amsmath, amssymb}";
        results.push({
          id: "next-preamble-pkg",
          label: ghost,
          detail: "Add math packages",
          kind: "structure",
          ghostText: ghost,
          cursorOffset: ghost.length,
          score: 120,
        });
        return results;
      }
      if (/^\\title\{/.test(ctx.prevNonEmptyLine) && !index.hasAuthor) {
        const compiled = compileSnippetTemplate("\\author{$1}$0");
        results.push({
          id: "next-preamble-author",
          label: "\\author{…}",
          detail: "Add author",
          kind: "structure",
          ghostText: compiled.text,
          cursorOffset: compiled.cursorOffset,
          tabStops: compiled.tabStops,
          score: 125,
        });
        return results;
      }
      if (/^\\author\{/.test(ctx.prevNonEmptyLine) && !index.hasDate) {
        const ghost = "\\date{\\today}";
        results.push({
          id: "next-preamble-date",
          label: ghost,
          detail: "Add document date",
          kind: "structure",
          ghostText: ghost,
          cursorOffset: ghost.length,
          score: 122,
        });
        return results;
      }
      if (!index.hasDocumentEnv && (/^\\(usepackage|date|geometry)\b/.test(ctx.prevNonEmptyLine))) {
        const compiled = compileSnippetTemplate("\\begin{document}\n\n$1\n\n\\end{document}$0");
        results.push({
          id: "next-begin-doc",
          label: "\\begin{document}",
          detail: "Start document body",
          kind: "structure",
          ghostText: compiled.text,
          cursorOffset: compiled.cursorOffset,
          tabStops: compiled.tabStops,
          score: 118,
        });
        return results;
      }
    }

    if (
      ctx.prevNonEmptyLine === "\\begin{document}" &&
      index.hasTitle &&
      !index.hasMaketitle
    ) {
      if (index.isBeamer) {
        const compiled = compileSnippetTemplate("\\begin{frame}[plain]\n  \\titlepage\n\\end{frame}$0");
        results.push({
          id: "next-beamer-titlepage",
          label: "\\begin{frame}[plain] \\titlepage",
          detail: "Insert Beamer title slide",
          kind: "structure",
          ghostText: compiled.text,
          cursorOffset: compiled.cursorOffset,
          tabStops: compiled.tabStops,
          score: 135,
        });
        return results;
      }
      results.push({
        id: "next-maketitle",
        label: "\\maketitle",
        detail: "Render document title",
        kind: "structure",
        ghostText: "\\maketitle",
        cursorOffset: 10,
        score: 130,
      });
      return results;
    }

    if (innerEnv === "table" && /^\\begin\{table\}/.test(ctx.prevNonEmptyLine)) {
      results.push({
        id: "next-table-centering",
        label: "\\centering",
        detail: "Center table",
        kind: "structure",
        ghostText: "\\centering",
        cursorOffset: 10,
        score: 125,
      });
      return results;
    }

    if (innerEnv === "table" && ctx.prevNonEmptyLine === "\\end{tabular}") {
      const compiled = compileSnippetTemplate("\\caption{$1}$0");
      results.push({
        id: "next-table-caption",
        label: "\\caption{…}",
        detail: "Add table caption",
        kind: "structure",
        ghostText: compiled.text,
        cursorOffset: compiled.cursorOffset,
        tabStops: compiled.tabStops,
        score: 125,
      });
      return results;
    }
  }

  // 15. Document-adaptive & academic prose word prediction (when typing at end of a word in prose)
  if (
    !ctx.inMath &&
    !ctx.inPreamble &&
    (ctx.currentLineAfter === "" || /^[\s.,;:!?)]/.test(ctx.currentLineAfter))
  ) {
    const wordM = /(?:^|[\s([{"'`])([A-Za-z]{3,20})$/.exec(ctx.currentLineBefore);
    if (wordM) {
      const typed = wordM[1];
      const lowerTyped = typed.toLowerCase();

      // First: words already used in the user's document (domain vocabulary!)
      for (const [word, freq] of index.proseWords.entries()) {
        if (word.length < typed.length + 3) continue;
        if (!word.startsWith(lowerTyped)) continue;
        // Avoid self-matching the exact word currently being typed if it only appears once
        if (freq === 1 && word === lowerTyped) continue;
        const suffix = word.slice(typed.length);
        results.push({
          id: `doc-word-${word}`,
          label: `${typed}${suffix}`,
          detail: "Document word",
          kind: "word",
          ghostText: suffix,
          cursorOffset: suffix.length,
          score: 80 + Math.min(20, freq * 5) - Math.min(10, suffix.length * 0.4),
        });
      }

      // Second: built-in academic vocabulary (requires >= 4 chars so prose never feels noisy)
      if (typed.length >= 4 && results.length < 4) {
        for (const word of ACADEMIC_PROSE_WORDS) {
          if (word.length < typed.length + 3) continue;
          if (!word.startsWith(lowerTyped)) continue;
          const suffix = word.slice(typed.length);
          results.push({
            id: `acad-word-${word}`,
            label: `${typed}${suffix}`,
            detail: "Suggestion",
            kind: "word",
            ghostText: suffix,
            cursorOffset: suffix.length,
            score: 64 - Math.min(8, suffix.length * 0.3),
          });
        }
      }

      return sortAndDedupe(results);
    }
  }

  return [];
}

function pickTopDocumentEnv(envFreq: Map<string, number>): string {
  let best = "equation";
  let bestCount = 0;
  for (const [env, count] of envFreq.entries()) {
    if (env === "document") continue;
    if (count > bestCount) {
      best = env;
      bestCount = count;
    }
  }
  return best;
}

function sortAndDedupe(items: LatexPrediction[]): LatexPrediction[] {
  items.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const seen = new Set<string>();
  const out: LatexPrediction[] = [];
  for (const item of items) {
    const key = `${item.label}::${item.ghostText}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= 8) break;
  }
  return out;
}
