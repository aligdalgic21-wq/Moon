/**
 * Automatic Overleaf-style LaTeX Package Manager for MoonLaTeX.
 * Detects \usepackage{...} / \RequirePackage{...} in LaTeX source, automatically
 * downloads real package metadata and .sty definitions via Cloudflare Worker (/api/latex/package),
 * persists them locally in IndexedDB for instant offline reuse, and resolves transitive dependencies.
 */

export interface ExtractedLatexMacro {
  name: string;
  argCount: number;
  optionalDefault?: string;
  body: string;
}

export interface ExtractedMathOperator {
  name: string;
  text: string;
  limits: boolean;
}

export interface ExtractedLatexEnvironment {
  name: string;
  argCount: number;
  beginCode: string;
  endCode: string;
}

export interface ExtractedTheoremDef {
  name: string;
  title: string;
}

export interface ExtractedColorDef {
  name: string;
  css: string;
}

export interface CtanPackagePayload {
  name: string;
  ctanId: string;
  title: string;
  caption: string;
  version?: string;
  versionDate?: string;
  texlive?: string;
  ctanPath?: string;
  ctanUrl: string;
  licenses: string[];
  topics: string[];
  provides?: string;
  files: string[];
  dependencies: string[];
  macros: ExtractedLatexMacro[];
  mathOperators: ExtractedMathOperator[];
  environments: ExtractedLatexEnvironment[];
  theorems: ExtractedTheoremDef[];
  colors: ExtractedColorDef[];
  commands: string[];
  styPreview?: string;
  sourceFileName?: string;
  sourceBytes?: number;
  sourceOrigin: "ctan-sty" | "ctan-tds-zip" | "ctan-dtx" | "ctan-meta" | "builtin";
  fetchedAt: number;
}

export interface CtanSearchHit {
  key: string;
  name: string;
  caption: string;
}

export interface RequestedLatexPackage {
  name: string;
  options: string[];
  rawOptions: string;
  line: number;
}

export type LatexPackageStatus =
  | "downloading"
  | "ready"
  | "cached"
  | "builtin"
  | "not-found"
  | "offline";

export interface LatexPackageRecord {
  name: string;
  status: LatexPackageStatus;
  options: string[];
  line: number;
  isDependency?: boolean;
  requiredBy?: string;
  payload?: CtanPackagePayload;
  error?: string;
}

export type LoadedLatexPackageMap = Record<string, LatexPackageRecord>;

interface BuiltinPackageSpec {
  name: string;
  ctanId?: string;
  caption: string;
  commands?: string[];
  environments?: string[];
  hasNativeRuntime?: boolean;
}

export const BUILTIN_LATEX_PACKAGES: BuiltinPackageSpec[] = [
  { name: "amsmath", caption: "AMS mathematical facilities & align/equation environments", hasNativeRuntime: true, commands: ["dfrac", "tfrac", "binom", "overset", "underset", "boxed", "text", "operatorname", "eqref", "tag", "nonumber", "substack"], environments: ["align", "align*", "gather", "gather*", "multline", "pmatrix", "bmatrix", "Bmatrix", "vmatrix", "Vmatrix", "cases"] },
  { name: "amssymb", ctanId: "amsfonts", caption: "AMS extended mathematical symbols (ℝ, ℕ, ≤, ∴, □)", hasNativeRuntime: true, commands: ["mathbb", "mathfrak", "therefore", "because", "blacksquare", "square", "checkmark", "varnothing", "nless", "ngtr", "subsetneq", "supsetneq", "triangleq", "lesssim", "gtrsim"] },
  { name: "amsfonts", caption: "AMS TeX fonts & blackboard bold symbols", hasNativeRuntime: true, commands: ["mathbb", "mathfrak"] },
  { name: "amsthm", ctanId: "amscls", caption: "Theorem, lemma, definition & proof environments", hasNativeRuntime: true, commands: ["newtheorem", "qedhere"], environments: ["theorem", "lemma", "proposition", "corollary", "definition", "example", "remark", "proof"] },
  { name: "mathtools", caption: "Mathematical tools extending amsmath (≔, paired delimiters)", hasNativeRuntime: true, commands: ["coloneqq", "eqqcolon", "vcentcolon", "prescript", "xRightarrow", "xLeftarrow", "xrightarrow", "xleftarrow", "DeclarePairedDelimiter"], environments: ["dcases", "rcases", "multlined", "pmatrix*", "bmatrix*"] },
  { name: "physics", caption: "Derivatives, bra-ket notation, matrices & auto-sized delimiters", hasNativeRuntime: true, commands: ["dv", "pdv", "fdv", "dd", "qty", "pqty", "bqty", "Bqty", "vqty", "abs", "norm", "eval", "bra", "ket", "braket", "ip", "op", "expval", "matrixel", "comm", "acomm", "pb", "order", "vb", "vu", "va", "grad", "curl", "laplacian", "mqty", "pmqty", "bmqty", "vmqty", "dmat", "imat", "zmat", "Tr", "Res", "erf", "sech", "csch"] },
  { name: "braket", caption: "Dirac bra-ket notation for quantum mechanics", hasNativeRuntime: true, commands: ["bra", "ket", "braket", "set", "Bra", "Ket", "Braket", "Set"] },
  { name: "siunitx", caption: "Comprehensive SI units, numbers & angle formatting", hasNativeRuntime: true, commands: ["SI", "si", "unit", "qty", "num", "ang", "SIrange", "qtyrange", "numrange"] },
  { name: "cancel", caption: "Diagonal cancellation lines through math expressions", hasNativeRuntime: true, commands: ["cancel", "bcancel", "xcancel", "cancelto"] },
  { name: "mhchem", caption: "Chemical formulas, isotopes & reaction equations", hasNativeRuntime: true, commands: ["ce"] },
  { name: "xcolor", caption: "Driver-independent color extensions, mixing & palettes", hasNativeRuntime: true, commands: ["textcolor", "color", "colorbox", "fcolorbox", "definecolor", "colorlet", "rowcolor", "cellcolor", "pagecolor"] },
  { name: "color", ctanId: "graphics", caption: "Standard foreground & background text colors", hasNativeRuntime: true, commands: ["textcolor", "color", "colorbox", "definecolor"] },
  { name: "geometry", caption: "Flexible page dimensions, margins & landscape orientation", hasNativeRuntime: true, commands: ["geometry", "newgeometry"] },
  { name: "graphicx", ctanId: "graphics", caption: "Enhanced graphics inclusion (\\includegraphics)", hasNativeRuntime: true, commands: ["includegraphics", "rotatebox", "scalebox", "resizebox"] },
  { name: "hyperref", caption: "Clickable hyperlinks, URLs & cross-references", hasNativeRuntime: true, commands: ["href", "url", "hypersetup", "autoref", "nameref", "texorpdfstring"] },
  { name: "cleveref", caption: "Intelligent cross-referencing (\\cref, \\Cref)", hasNativeRuntime: true, commands: ["cref", "Cref", "cpageref", "Cpageref"] },
  { name: "booktabs", caption: "Publication-quality horizontal table rules", hasNativeRuntime: true, commands: ["toprule", "midrule", "bottomrule", "cmidrule", "addlinespace"] },
  { name: "multirow", caption: "Tabular cells spanning multiple rows", hasNativeRuntime: true, commands: ["multirow"] },
  { name: "makecell", caption: "Multi-line tabular cells & custom column heads", hasNativeRuntime: true, commands: ["makecell", "thead"] },
  { name: "array", ctanId: "tools", caption: "Extended array and tabular column specifications", hasNativeRuntime: true },
  { name: "tabularx", ctanId: "tools", caption: "Tables with auto-adjusting X columns", hasNativeRuntime: true, environments: ["tabularx"] },
  { name: "longtable", ctanId: "tools", caption: "Multi-page tables", hasNativeRuntime: true, environments: ["longtable"] },
  { name: "colortbl", caption: "Add color to LaTeX table rows and cells", hasNativeRuntime: true, commands: ["rowcolor", "cellcolor", "columncolor"] },
  { name: "enumitem", caption: "Control layout of itemize, enumerate & description lists", hasNativeRuntime: true },
  { name: "multicol", ctanId: "tools", caption: "Intermix single and multiple columns", hasNativeRuntime: true, environments: ["multicols"] },
  { name: "setspace", caption: "Set space between lines (single, one-half, double)", hasNativeRuntime: true, commands: ["singlespacing", "onehalfspacing", "doublespacing", "setstretch"] },
  { name: "parskip", caption: "Zero paragraph indent with clean vertical spacing", hasNativeRuntime: true },
  { name: "fancyhdr", caption: "Custom running page headers and footers", hasNativeRuntime: true, commands: ["lhead", "chead", "rhead", "lfoot", "cfoot", "rfoot", "fancyhead", "fancyfoot", "pagestyle"] },
  { name: "soul", caption: "Highlighting (\\hl), strikethrough (\\st) & letterspacing", hasNativeRuntime: true, commands: ["hl", "st", "ul", "so", "caps"] },
  { name: "ulem", caption: "Underlining, wavy lines & strikethrough (\\sout)", hasNativeRuntime: true, commands: ["sout", "uwave", "uuline", "xout", "uline"] },
  { name: "tcolorbox", caption: "Colored framed callout boxes for theorems & notes", hasNativeRuntime: true, environments: ["tcolorbox"] },
  { name: "framed", caption: "Framed or shaded regions that break across pages", hasNativeRuntime: true, environments: ["framed", "shaded", "leftbar"] },
  { name: "mdframed", caption: "Framed environments with customizable borders", hasNativeRuntime: true, environments: ["mdframed"] },
  { name: "lipsum", caption: "Lorem Ipsum dummy text generator", hasNativeRuntime: true, commands: ["lipsum"] },
  { name: "blindtext", caption: "Producing blind/placeholder text for layout testing", hasNativeRuntime: true, commands: ["blindtext", "Blindtext"] },
  { name: "listings", caption: "Typeset source code listings with syntax headers", hasNativeRuntime: true, commands: ["lstinline", "lstset"], environments: ["lstlisting"] },
  { name: "minted", caption: "Highlighted source code listings", hasNativeRuntime: true, commands: ["mintinline"], environments: ["minted"] },
  { name: "algorithm2e", caption: "Floating algorithm pseudocode environments", hasNativeRuntime: true, commands: ["KwIn", "KwOut", "KwData", "KwResult", "KwTo", "Return", "For", "While", "If", "Else", "eIf"], environments: ["algorithm", "algorithm2e"] },
  { name: "algorithm", ctanId: "algorithms", caption: "Floating wrapper for algorithms", hasNativeRuntime: true, environments: ["algorithm"] },
  { name: "algorithmic", ctanId: "algorithms", caption: "Pseudocode statements for algorithms", hasNativeRuntime: true, environments: ["algorithmic"] },
  { name: "algpseudocode", ctanId: "algorithmicx", caption: "Algorithmicx pseudocode layout (\\State, \\For, \\If)", hasNativeRuntime: true, commands: ["State", "Require", "Ensure", "For", "EndFor", "While", "EndWhile", "If", "ElsIf", "Else", "EndIf", "Return", "Function", "EndFunction", "Comment"], environments: ["algorithmic"] },
  { name: "algorithmicx", caption: "Flexible pseudocode typesetting", hasNativeRuntime: true, environments: ["algorithmic"] },
  { name: "tikz", ctanId: "pgf", caption: "Create vector graphics & diagrams natively in LaTeX", hasNativeRuntime: true, commands: ["usetikzlibrary", "tikz"], environments: ["tikzpicture"] },
  { name: "tikz-cd", caption: "Commutative diagrams with TikZ", hasNativeRuntime: true, environments: ["tikzcd"] },
  { name: "pgfplots", caption: "Publication-quality 2D/3D function & data plots", hasNativeRuntime: true, environments: ["axis"] },
  { name: "fontawesome5", caption: "Font Awesome 5 vector icons for CVs and documents", hasNativeRuntime: true, commands: ["faIcon", "faGithub", "faEnvelope", "faGlobe", "faPhone", "faLinkedin", "faTwitter", "faCheck", "faTimes", "faStar", "faBook", "faCode", "faFile", "faDownload", "faLink", "faMapMarker", "faCalendar", "faUser", "faGraduationCap", "faFlask", "faLightbulb"] },
  { name: "fontawesome", caption: "Font Awesome icons in LaTeX", hasNativeRuntime: true, commands: ["faGithub", "faEnvelope", "faGlobe", "faPhone", "faLinkedin", "faCheck", "faStar"] },
  { name: "pifont", ctanId: "psnfss", caption: "Zapf Dingbats symbols (\\ding{51}, \\ding{55})", hasNativeRuntime: true, commands: ["ding"] },
  { name: "gensymb", ctanId: "was", caption: "Generic symbols for text & math (\\degree, \\celsius, \\ohm)", hasNativeRuntime: true, commands: ["degree", "celsius", "ohm", "micro", "perthousand"] },
  { name: "eurosym", caption: "Official Euro currency symbol (\\euro)", hasNativeRuntime: true, commands: ["euro", "EUR"] },
  { name: "textcomp", ctanId: "latex-base", caption: "Text companion symbols (©, ®, ™, °, €)", hasNativeRuntime: true, commands: ["texteuro", "textcopyright", "textregistered", "texttrademark", "textdegree", "textcelsius", "textpm", "texttimes"] },
  { name: "nicefrac", ctanId: "units", caption: "Typeset clean diagonal inline fractions (½)", hasNativeRuntime: true, commands: ["nicefrac"] },
  { name: "xfrac", ctanId: "l3packages", caption: "Split-level diagonal fractions (\\sfrac)", hasNativeRuntime: true, commands: ["sfrac"] },
  { name: "bm", ctanId: "tools", caption: "Access bold symbols in maths mode", hasNativeRuntime: true, commands: ["bm"] },
  { name: "dsfont", ctanId: "doublestroke", caption: "Doublestroke blackboard math fonts (\\mathds)", hasNativeRuntime: true, commands: ["mathds"] },
  { name: "bbm", ctanId: "bbm-macros", caption: "Blackboard-style cm fonts (\\mathbbm{1})", hasNativeRuntime: true, commands: ["mathbbm"] },
  { name: "mathrsfs", ctanId: "jknapltx", caption: "Ralph Smith's Formal Script math font (\\mathscr)", hasNativeRuntime: true, commands: ["mathscr"] },
  { name: "upgreek", ctanId: "was", caption: "Upright Greek letters (\\upalpha, \\uppi, \\upmu)", hasNativeRuntime: true, commands: ["upalpha", "upbeta", "upgamma", "updelta", "upmu", "uppi", "upsigma", "upomega"] },
  { name: "stmaryrd", caption: "St Mary Road symbols for theoretical computer science", hasNativeRuntime: true, commands: ["llbracket", "rrbracket", "mapsfrom", "longmapsfrom", "shortrightarrow", "shortleftarrow", "bigsqcap"] },
  { name: "wasysym", caption: "Waldi Symbol fonts (\\checked, \\lightning, \\smiley)", hasNativeRuntime: true, commands: ["checked", "XBox", "Box", "lightning", "smiley", "frownie", "permil", "diameter"] },
  { name: "csquotes", caption: "Context-sensitive quotation marks (\\enquote)", hasNativeRuntime: true, commands: ["enquote", "textquote", "blockquote"] },
  { name: "epigraph", caption: "Typeset chapter or section epigraphs", hasNativeRuntime: true, commands: ["epigraph"] },
  { name: "todonotes", caption: "Inline and margin TODO callout notes", hasNativeRuntime: true, commands: ["todo", "missingfigure"] },
  { name: "comment", caption: "Selectively exclude blocks of LaTeX text", hasNativeRuntime: true, environments: ["comment"] },
  { name: "verbatim", ctanId: "tools", caption: "Reimplementation of verbatim and comment environments", hasNativeRuntime: true, environments: ["verbatim", "comment"] },
  { name: "babel", caption: "Multilingual support & localized document headings", hasNativeRuntime: true },
  { name: "microtype", caption: "Subliminal refinements towards typographical perfection", hasNativeRuntime: true },
  { name: "inputenc", ctanId: "latex-base", caption: "Accept UTF-8 input encoding", hasNativeRuntime: true },
  { name: "fontenc", ctanId: "latex-base", caption: "Standard package for selecting font encodings (T1)", hasNativeRuntime: true },
  { name: "lmodern", ctanId: "lm", caption: "Latin Modern serif family", hasNativeRuntime: true },
  { name: "times", ctanId: "psnfss", caption: "Times Roman document typography", hasNativeRuntime: true },
  { name: "mathptmx", ctanId: "psnfss", caption: "Times Roman text and matching math", hasNativeRuntime: true },
  { name: "palatino", ctanId: "psnfss", caption: "Palatino / Book serif typography", hasNativeRuntime: true },
  { name: "mathpazo", ctanId: "psnfss", caption: "Palatino text and Pazo math typography", hasNativeRuntime: true },
  { name: "helvet", ctanId: "psnfss", caption: "Helvetica / Inter sans-serif typography", hasNativeRuntime: true },
  { name: "FiraSans", ctanId: "fira", caption: "Modern geometric sans-serif typeface", hasNativeRuntime: true },
  { name: "natbib", caption: "Flexible author-year and numbered bibliography citations", hasNativeRuntime: true, commands: ["citep", "citet", "citeauthor", "citeyear"] },
  { name: "biblatex", caption: "Sophisticated bibliographies in LaTeX", hasNativeRuntime: true, commands: ["parencite", "textcite", "autocite", "printbibliography"] },
  { name: "url", caption: "Verbatim URL formatting with line breaks", hasNativeRuntime: true, commands: ["url"] },
  { name: "cite", caption: "Improved numeric citation handling", hasNativeRuntime: true },
  { name: "float", caption: "Improved interface for floating objects ([H] placement)", hasNativeRuntime: true },
  { name: "caption", caption: "Customising captions in floating environments", hasNativeRuntime: true, commands: ["captionof"] },
  { name: "subcaption", ctanId: "caption", caption: "Support for sub-figures and sub-tables", hasNativeRuntime: true, environments: ["subfigure", "subtable"] },
  { name: "wrapfig", caption: "Produces figures which text can flow around", hasNativeRuntime: true, environments: ["wrapfigure", "wraptable"] },
  { name: "rotating", caption: "Sideways tables and figures", hasNativeRuntime: true, environments: ["sidewaystable", "sidewaysfigure"] },
  { name: "pdflscape", caption: "Landscape pages in PDF output", hasNativeRuntime: true, environments: ["landscape"] },
  { name: "appendix", caption: "Extra control of appendices", hasNativeRuntime: true, commands: ["appendix"], environments: ["appendices"] },
  { name: "titlesec", caption: "Select alternative section titles", hasNativeRuntime: true },
  { name: "xspace", ctanId: "tools", caption: "Smart space after macros", hasNativeRuntime: true, commands: ["xspace"] },
  { name: "beamer", caption: "LaTeX presentation slides class, frames, blocks, columns & overlays", hasNativeRuntime: true, commands: ["usetheme", "usecolortheme", "usefonttheme", "setbeamertemplate", "setbeamercolor", "frametitle", "framesubtitle", "titlepage", "sectionpage", "pause", "alert", "structure", "only", "uncover", "visible", "onslide", "alt", "subtitle", "institute", "inst"], environments: ["frame", "block", "alertblock", "exampleblock", "columns", "column", "onlyenv", "uncoverenv", "visibleenv", "beamercolorbox"] },
  { name: "beamerthememetropolis", ctanId: "beamertheme-metropolis", caption: "Modern Beamer theme with dark header & clean typography", hasNativeRuntime: true },
  { name: "appendixnumberbeamer", caption: "Manage frame numbering in Beamer appendices", hasNativeRuntime: true },
];

const BUILTIN_BY_LOWER = new Map<string, BuiltinPackageSpec>(
  BUILTIN_LATEX_PACKAGES.map((p) => [p.name.toLowerCase(), p])
);

export function hasBuiltinPackageRuntime(name: string): boolean {
  return Boolean(BUILTIN_BY_LOWER.get(name.toLowerCase())?.hasNativeRuntime);
}

export function getBuiltinPackageSpec(name: string): BuiltinPackageSpec | undefined {
  return BUILTIN_BY_LOWER.get(name.toLowerCase());
}

/* ==================== PARSE \usepackage / \RequirePackage ==================== */

const VALID_PKG_NAME_RX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export function extractRequestedPackages(source: string): RequestedLatexPackage[] {
  const lines = source.split(/\r?\n/);
  const resultMap = new Map<string, RequestedLatexPackage>();
  let verbatimEnv: string | null = null;
  const cleanedLines: string[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    if (verbatimEnv) {
      const endRx = new RegExp(`\\\\end\\{${verbatimEnv.replace("*", "\\*")}\\}`);
      if (endRx.test(rawLine)) {
        verbatimEnv = null;
      }
      cleanedLines.push("");
      continue;
    }

    let line = rawLine;
    for (let i = 0; i < rawLine.length; i++) {
      if (rawLine[i] === "%") {
        let bs = 0;
        for (let k = i - 1; k >= 0 && rawLine[k] === "\\"; k--) bs++;
        if (bs % 2 === 0) {
          line = rawLine.slice(0, i);
          break;
        }
      }
    }

    const verbBegin = /\\begin\{(verbatim\*?|lstlisting|minted|comment)\}/.exec(line);
    if (verbBegin) {
      const env = verbBegin[1];
      const restOfLine = line.slice(verbBegin.index + verbBegin[0].length);
      const endRx = new RegExp(`\\\\end\\{${env.replace("*", "\\*")}\\}`);
      if (!endRx.test(restOfLine)) {
        verbatimEnv = env;
      }
      cleanedLines.push(line.slice(0, verbBegin.index));
      continue;
    }

    cleanedLines.push(line);
  }

  // Scan across line boundaries so multi-line \usepackage[\n  margin=1in\n]{geometry} is captured accurately
  const joined = cleanedLines.join("\n");
  const rx = /\\(?:usepackage|RequirePackage)\*?(?:\s*\[([^\]]*)\])?\s*\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(joined)) !== null) {
    const lineNum = joined.slice(0, m.index).split("\n").length;
    const rawOptions = (m[1] || "").replace(/\s+/g, " ").trim();
    const options = rawOptions
      ? rawOptions
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean)
      : [];
    const names = m[2]
      .split(",")
      .map((n) => n.trim().replace(/\.sty$/i, ""))
      .filter((n) => VALID_PKG_NAME_RX.test(n));

    for (const name of names) {
      const key = name.toLowerCase();
      const existing = resultMap.get(key);
      if (existing) {
        for (const opt of options) {
          if (!existing.options.includes(opt)) existing.options.push(opt);
        }
        if (rawOptions && !existing.rawOptions.includes(rawOptions)) {
          existing.rawOptions = existing.rawOptions
            ? `${existing.rawOptions}, ${rawOptions}`
            : rawOptions;
        }
      } else {
        resultMap.set(key, {
          name,
          options: [...options],
          rawOptions,
          line: lineNum,
        });
      }
    }
  }

  return Array.from(resultMap.values());
}

/* ==================== PERSISTENT INDEXEDDB CACHE ==================== */

const DB_NAME = "moon_latex_packages_v1";
const DB_VERSION = 1;
const STORE_NAME = "packages";

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryPackageCache = new Map<string, CtanPackagePayload>();
const notFoundCache = new Map<string, number>(); // key -> timestamp
const deletedKeysInSession = new Set<string>();
let cacheGeneration = 0;
const inFlightDownloads = new Map<
  string,
  Promise<{ ok: true; payload: CtanPackagePayload } | { ok: false; status: "not-found" | "offline"; error: string }>
>();
let hydrated = false;
let hydrateInFlight: Promise<CtanPackagePayload[]> | null = null;

function openPackageDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  let settled = false;
  let openProm!: Promise<IDBDatabase | null>;
  openProm = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (settled || dbPromise !== openProm) {
          try {
            db.close();
          } catch {
            // ignore
          }
          resolve(null);
          return;
        }
        settled = true;
        db.onversionchange = () => {
          if (dbPromise === openProm) dbPromise = null;
          try {
            db.close();
          } catch {
            // ignore
          }
        };
        db.onclose = () => {
          if (dbPromise === openProm) dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        settled = true;
        if (dbPromise === openProm) dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        settled = true;
        if (dbPromise === openProm) dbPromise = null;
        resolve(null);
      };
    } catch {
      settled = true;
      dbPromise = null;
      resolve(null);
    }
  });
  dbPromise = openProm;
  return openProm;
}

export async function hydratePackageCache(): Promise<CtanPackagePayload[]> {
  if (hydrated) return Array.from(memoryPackageCache.values());
  if (hydrateInFlight) return hydrateInFlight;

  const genAtStart = cacheGeneration;
  hydrateInFlight = (async () => {
    const db = await openPackageDb();
    if (!db) {
      hydrateInFlight = null;
      return Array.from(memoryPackageCache.values());
    }

    return new Promise<CtanPackagePayload[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const items = Array.isArray(req.result) ? (req.result as CtanPackagePayload[]) : [];
          if (cacheGeneration === genAtStart) {
            for (const item of items) {
              if (item && typeof item.name === "string") {
                const k = item.name.toLowerCase();
                // Do not overwrite freshly downloaded/mutated entries or entries deleted this session
                if (!memoryPackageCache.has(k) && !deletedKeysInSession.has(k)) {
                  memoryPackageCache.set(k, item);
                }
              }
            }
          }
          hydrated = true;
          hydrateInFlight = null;
          resolve(Array.from(memoryPackageCache.values()));
        };
        req.onerror = () => {
          hydrateInFlight = null;
          resolve(Array.from(memoryPackageCache.values()));
        };
      } catch {
        dbPromise = null;
        hydrateInFlight = null;
        resolve(Array.from(memoryPackageCache.values()));
      }
    });
  })();
  return hydrateInFlight;
}

async function persistPackageToDb(payload: CtanPackagePayload): Promise<void> {
  const key = payload.name.toLowerCase();
  deletedKeysInSession.delete(key);
  memoryPackageCache.set(key, payload);
  const db = await openPackageDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(payload, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      dbPromise = null;
      resolve();
    }
  });
}

export async function removeCachedLatexPackage(name: string): Promise<void> {
  const key = name.toLowerCase();
  cacheGeneration++;
  deletedKeysInSession.add(key);
  memoryPackageCache.delete(key);
  notFoundCache.delete(key);
  const db = await openPackageDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      dbPromise = null;
      resolve();
    }
  });
}

export async function clearAllCachedLatexPackages(): Promise<void> {
  cacheGeneration++;
  memoryPackageCache.clear();
  notFoundCache.clear();
  deletedKeysInSession.clear();
  const db = await openPackageDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      dbPromise = null;
      resolve();
    }
  });
}

export function getAllCachedLatexPackages(): CtanPackagePayload[] {
  return Array.from(memoryPackageCache.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
}

export function getCachedLatexPackage(name: string): CtanPackagePayload | undefined {
  return memoryPackageCache.get(name.toLowerCase());
}

function makeBuiltinFallbackPayload(name: string): CtanPackagePayload | undefined {
  const spec = BUILTIN_BY_LOWER.get(name.toLowerCase());
  if (!spec) return undefined;
  return {
    name,
    ctanId: spec.ctanId || spec.name,
    title: spec.name,
    caption: spec.caption,
    ctanUrl: `https://ctan.org/pkg/${encodeURIComponent(spec.ctanId || spec.name)}`,
    licenses: [],
    topics: [],
    files: [`${spec.name}.sty`],
    dependencies: [],
    macros: [],
    mathOperators: [],
    environments: [],
    theorems: [],
    colors: [],
    commands: spec.commands ?? [],
    sourceOrigin: "builtin",
    fetchedAt: Date.now(),
  };
}

/* ==================== CTAN AUTO-DOWNLOADER ==================== */

export async function downloadLatexPackage(
  name: string,
  options?: { forceRefresh?: boolean }
): Promise<
  | { ok: true; payload: CtanPackagePayload; fromCache: boolean }
  | { ok: false; status: "not-found" | "offline"; error: string }
> {
  const key = name.toLowerCase();
  if (!options?.forceRefresh) {
    const cached = memoryPackageCache.get(key);
    if (cached && cached.sourceOrigin !== "builtin") {
      return { ok: true, payload: cached, fromCache: true };
    }
    const nfAt = notFoundCache.get(key);
    if (nfAt && Date.now() - nfAt < 5 * 60 * 1000) {
      return {
        ok: false,
        status: "not-found",
        error: `Package '${name}' was not found on CTAN.`,
      };
    }
  } else {
    notFoundCache.delete(key);
  }

  const flightKey = options?.forceRefresh ? `${key}:refresh` : key;
  const existingFlight = inFlightDownloads.get(flightKey);
  if (existingFlight) {
    const res = await existingFlight;
    return res.ok ? { ...res, fromCache: false } : res;
  }

  const genAtStart = cacheGeneration;
  const task = (async (): Promise<
    | { ok: true; payload: CtanPackagePayload }
    | { ok: false; status: "not-found" | "offline"; error: string }
  > => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const qs = new URLSearchParams({ name });
      if (options?.forceRefresh) qs.set("refresh", "1");
      const res = await fetch(`/api/latex/package?${qs.toString()}`, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (res.status === 404) {
        if (cacheGeneration === genAtStart) {
          notFoundCache.set(key, Date.now());
        }
        return {
          ok: false,
          status: "not-found",
          error: `Package '${name}' was not found on CTAN.`,
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          status: "offline",
          error: `CTAN resolver unavailable (HTTP ${res.status}).`,
        };
      }

      const data = (await res.json()) as {
        ok?: boolean;
        package?: CtanPackagePayload;
        message?: string;
      };
      if (!data?.ok || !data.package) {
        return {
          ok: false,
          status: "offline",
          error: data?.message || `Could not download '${name}' from CTAN.`,
        };
      }

      // Avoid resurrecting packages if the user cleared the cache while this request was in flight
      if (cacheGeneration === genAtStart) {
        await persistPackageToDb(data.package);
      }
      return { ok: true, payload: data.package };
    } catch {
      return {
        ok: false,
        status: "offline",
        error: "Offline — unable to reach CTAN package server.",
      };
    } finally {
      clearTimeout(timer);
    }
  })();

  inFlightDownloads.set(flightKey, task);
  try {
    const res = await task;
    return res.ok ? { ...res, fromCache: false } : res;
  } finally {
    if (inFlightDownloads.get(flightKey) === task) {
      inFlightDownloads.delete(flightKey);
    }
  }
}

/**
 * Resolves all requested \usepackage packages:
 * - Immediately serves cached packages from IndexedDB (0 ms)
 * - Auto-downloads missing packages from CTAN via the Cloudflare Worker
 * - Auto-downloads transitive \RequirePackage dependencies (1 level deep, capped sensibly)
 */
export async function syncRequestedLatexPackages(
  requested: RequestedLatexPackage[],
  onProgress: (map: LoadedLatexPackageMap) => void,
  signal?: AbortSignal
): Promise<LoadedLatexPackageMap> {
  await hydratePackageCache();
  if (signal?.aborted) return {};

  const state: LoadedLatexPackageMap = {};
  const toDownload: RequestedLatexPackage[] = [];
  const discoveredDeps: Array<{ name: string; requiredBy: string; line: number }> = [];

  for (const req of requested) {
    const key = req.name.toLowerCase();
    const cached = memoryPackageCache.get(key);
    if (cached && cached.sourceOrigin !== "builtin") {
      state[key] = {
        name: req.name,
        status: "cached",
        options: req.options,
        line: req.line,
        payload: cached,
      };
      // Also collect transitive dependencies for cached packages so they persist across reloads!
      for (const dep of cached.dependencies.slice(0, 6)) {
        const depKey = dep.toLowerCase();
        if (depKey !== key) {
          discoveredDeps.push({ name: dep, requiredBy: req.name, line: req.line });
        }
      }
    } else {
      const builtinFallback = makeBuiltinFallbackPayload(req.name);
      state[key] = {
        name: req.name,
        status: "downloading",
        options: req.options,
        line: req.line,
        payload: builtinFallback,
      };
      toDownload.push(req);
    }
  }

  onProgress({ ...state });

  // Download missing top-level packages in parallel (batches of 4)
  for (let i = 0; i < toDownload.length; i += 4) {
    if (signal?.aborted) return state;
    const batch = toDownload.slice(i, i + 4);
    await Promise.all(
      batch.map(async (req) => {
        const key = req.name.toLowerCase();
        const res = await downloadLatexPackage(req.name);
        if (signal?.aborted) return;

        if (res.ok) {
          state[key] = {
            name: req.name,
            status: res.fromCache ? "cached" : "ready",
            options: req.options,
            line: req.line,
            payload: res.payload,
          };
          for (const dep of res.payload.dependencies.slice(0, 6)) {
            const depKey = dep.toLowerCase();
            if (!state[depKey] && depKey !== key) {
              discoveredDeps.push({ name: dep, requiredBy: req.name, line: req.line });
            }
          }
        } else if (res.status === "offline" && hasBuiltinPackageRuntime(req.name)) {
          state[key] = {
            name: req.name,
            status: "builtin",
            options: req.options,
            line: req.line,
            payload: makeBuiltinFallbackPayload(req.name),
          };
        } else {
          state[key] = {
            name: req.name,
            status: res.status,
            options: req.options,
            line: req.line,
            payload: res.status === "offline" ? makeBuiltinFallbackPayload(req.name) : undefined,
            error: res.error,
          };
        }
        onProgress({ ...state });
      })
    );
  }

  // Auto-download discovered transitive \RequirePackage dependencies (capped at 8 total)
  const uniqueDeps = new Map<string, { name: string; requiredBy: string; line: number }>();
  for (const dep of discoveredDeps) {
    const depKey = dep.name.toLowerCase();
    if (!state[depKey] && !uniqueDeps.has(depKey)) {
      uniqueDeps.set(depKey, dep);
    }
  }
  const depsList = Array.from(uniqueDeps.values()).slice(0, 8);
  if (depsList.length > 0 && !signal?.aborted) {
    for (const dep of depsList) {
      const depKey = dep.name.toLowerCase();
      const cached = memoryPackageCache.get(depKey);
      if (cached) {
        state[depKey] = {
          name: dep.name,
          status: "cached",
          options: [],
          line: dep.line,
          isDependency: true,
          requiredBy: dep.requiredBy,
          payload: cached,
        };
      } else {
        state[depKey] = {
          name: dep.name,
          status: "downloading",
          options: [],
          line: dep.line,
          isDependency: true,
          requiredBy: dep.requiredBy,
        };
      }
    }
    onProgress({ ...state });

    const missingDeps = depsList.filter((d) => state[d.name.toLowerCase()]?.status === "downloading");
    for (let i = 0; i < missingDeps.length; i += 4) {
      if (signal?.aborted) return state;
      const batch = missingDeps.slice(i, i + 4);
      await Promise.all(
        batch.map(async (dep) => {
          const depKey = dep.name.toLowerCase();
          const res = await downloadLatexPackage(dep.name);
          if (signal?.aborted) return;
          if (res.ok) {
            state[depKey] = {
              name: dep.name,
              status: res.fromCache ? "cached" : "ready",
              options: [],
              line: dep.line,
              isDependency: true,
              requiredBy: dep.requiredBy,
              payload: res.payload,
            };
          } else if (hasBuiltinPackageRuntime(dep.name)) {
            state[depKey] = {
              name: dep.name,
              status: "builtin",
              options: [],
              line: dep.line,
              isDependency: true,
              requiredBy: dep.requiredBy,
              payload: makeBuiltinFallbackPayload(dep.name),
            };
          } else {
            // Silently ignore internal kernel-only \RequirePackage dependencies not listed individually on CTAN
            delete state[depKey];
          }
          onProgress({ ...state });
        })
      );
    }
  }

  return state;
}

/* ==================== LIVE CTAN PACKAGE CATALOG SEARCH ==================== */

export function searchLocalPackageCatalog(query: string): CtanSearchHit[] {
  const q = query.trim().toLowerCase();
  const hitsMap = new Map<string, CtanSearchHit>();

  for (const pkg of BUILTIN_LATEX_PACKAGES) {
    if (
      !q ||
      pkg.name.toLowerCase().includes(q) ||
      pkg.caption.toLowerCase().includes(q)
    ) {
      hitsMap.set(pkg.name.toLowerCase(), {
        key: pkg.name,
        name: pkg.name,
        caption: pkg.caption,
      });
    }
  }

  for (const cached of memoryPackageCache.values()) {
    const key = cached.name.toLowerCase();
    if (
      !hitsMap.has(key) &&
      (!q ||
        key.includes(q) ||
        cached.caption.toLowerCase().includes(q))
    ) {
      hitsMap.set(key, {
        key: cached.name,
        name: cached.title || cached.name,
        caption: cached.caption,
      });
    }
  }

  return Array.from(hitsMap.values())
    .sort((a, b) => {
      if (!q) return a.key.localeCompare(b.key);
      const aScore = a.key.toLowerCase() === q ? 3 : a.key.toLowerCase().startsWith(q) ? 2 : 1;
      const bScore = b.key.toLowerCase() === q ? 3 : b.key.toLowerCase().startsWith(q) ? 2 : 1;
      return bScore - aScore || a.key.localeCompare(b.key);
    })
    .slice(0, 18);
}

export async function searchCtanCatalog(
  query: string,
  signal?: AbortSignal
): Promise<CtanSearchHit[]> {
  const localHits = searchLocalPackageCatalog(query);
  const trimmed = query.trim();
  if (trimmed.length < 2) return localHits;

  try {
    const res = await fetch(`/api/latex/search?q=${encodeURIComponent(trimmed)}`, {
      headers: { Accept: "application/json" },
      signal,
    });
    if (!res.ok) return localHits;
    const data = (await res.json()) as { ok?: boolean; hits?: CtanSearchHit[] };
    const remoteHits = Array.isArray(data.hits) ? data.hits : [];

    const merged = new Map<string, CtanSearchHit>();
    for (const h of localHits) merged.set(h.key.toLowerCase(), h);
    for (const h of remoteHits) {
      if (h.key && !merged.has(h.key.toLowerCase())) {
        merged.set(h.key.toLowerCase(), h);
      }
    }
    const q = trimmed.toLowerCase();
    return Array.from(merged.values())
      .sort((a, b) => {
        const aScore = a.key.toLowerCase() === q ? 3 : a.key.toLowerCase().startsWith(q) ? 2 : 1;
        const bScore = b.key.toLowerCase() === q ? 3 : b.key.toLowerCase().startsWith(q) ? 2 : 1;
        return bScore - aScore || a.key.localeCompare(b.key);
      })
      .slice(0, 20);
  } catch {
    return localHits;
  }
}
