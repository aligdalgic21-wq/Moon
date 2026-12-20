import type { MoonLatexData, MoonLatexProjectFile } from "../types/workspace";
import {
  hasBuiltinPackageRuntime,
  type ExtractedLatexEnvironment,
  type ExtractedLatexMacro,
  type LoadedLatexPackageMap,
} from "../services/latexPackageManager";
import {
  getCachedLatexAssetUrl,
  sanitizeDisplayImageDataUrl,
  svgTextToSafeDataUrl,
} from "../services/latexAssetStore";
import {
  extractGraphicsPaths,
  formatBibEntryLatex,
  getFileExtension,
  normalizeProjectPath,
  parseBibTeX,
  parseCsvTable,
  parseIncludeGraphicsOptions,
  resolveProjectFile,
  type BibEntry,
} from "./latexProjectFiles";
import {
  extractPackagePageLayout,
  formatSiunitxAngleHtml,
  formatSiunitxNumberHtml,
  formatSiunitxUnitHtml,
  formatSiunitxUnitPlain,
  generatePlaceholderParagraphs,
  PACKAGE_MATH_SYMBOLS,
  PACKAGE_TEXT_SYMBOLS,
  parseColorModelSpec,
  renderAlgorithmHtml,
  renderFontAwesomeIcon,
  renderMhchemHtml,
  renderPifontDing,
  renderTikzCdSvg,
  renderTikzPictureSvg,
  resolveLatexColor,
  type LatexPageLayout,
} from "./latexPackageRuntime";
import {
  isOverlayHiddenInHandout,
  parseBeamerColumnWidth,
  parseBeamerConfig,
  parseBeamerFrameHeader,
  readBeamerOverlay,
  type BeamerConfig,
} from "./latexBeamer";

export interface LatexDiagnostic {
  line: number;
  severity: "error" | "warning";
  message: string;
}

export interface LatexOutlineItem {
  id: string;
  level: 1 | 2 | 3;
  number: string;
  title: string;
  line: number;
}

export interface LatexCompiledPage {
  pageNumber: number;
  html: string;
  slideTitle?: string;
  slideSection?: string;
  isPlainSlide?: boolean;
}

export interface CompiledLatexResult {
  html: string;
  pages: LatexCompiledPage[];
  title: string;
  author: string;
  date: string;
  outline: LatexOutlineItem[];
  diagnostics: LatexDiagnostic[];
  wordCount: number;
  equationCount: number;
  sectionCount: number;
  compileMs: number;
  pageLayout: LatexPageLayout;
  activePackages: string[];
  documentClass: string;
  isBeamer: boolean;
  beamerConfig?: BeamerConfig;
}

export interface LatexCompileOptions {
  projectFiles?: MoonLatexProjectFile[];
  /** Map of project file id or blobKey -> displayable data URL */
  assetUrls?: Record<string, string>;
}

export interface LatexStarterTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  paperSize: "letter" | "a4";
  theme: "classic" | "modern" | "academic-serif";
  source: string;
}

/* ==================== HTML ESCAPING ==================== */

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isSafeHref(url: string): boolean {
  const t = url.trim().toLowerCase();
  return t.startsWith("https://") || t.startsWith("http://") || t.startsWith("mailto:");
}

function sanitizeCssColor(raw: string, customColors?: Map<string, string>): string | null {
  return resolveLatexColor(raw, customColors);
}

/* ==================== SYMBOL & FONT TABLES ==================== */

const GREEK_AND_SYMBOLS: Record<string, { ch: string; tag: "mi" | "mo" }> = {
  // Lowercase Greek
  alpha: { ch: "α", tag: "mi" },
  beta: { ch: "β", tag: "mi" },
  gamma: { ch: "γ", tag: "mi" },
  delta: { ch: "δ", tag: "mi" },
  epsilon: { ch: "ϵ", tag: "mi" },
  varepsilon: { ch: "ε", tag: "mi" },
  zeta: { ch: "ζ", tag: "mi" },
  eta: { ch: "η", tag: "mi" },
  theta: { ch: "θ", tag: "mi" },
  vartheta: { ch: "ϑ", tag: "mi" },
  iota: { ch: "ι", tag: "mi" },
  kappa: { ch: "κ", tag: "mi" },
  lambda: { ch: "λ", tag: "mi" },
  mu: { ch: "μ", tag: "mi" },
  nu: { ch: "ν", tag: "mi" },
  xi: { ch: "ξ", tag: "mi" },
  pi: { ch: "π", tag: "mi" },
  varpi: { ch: "ϖ", tag: "mi" },
  rho: { ch: "ρ", tag: "mi" },
  varrho: { ch: "ϱ", tag: "mi" },
  sigma: { ch: "σ", tag: "mi" },
  varsigma: { ch: "ς", tag: "mi" },
  tau: { ch: "τ", tag: "mi" },
  upsilon: { ch: "υ", tag: "mi" },
  phi: { ch: "ϕ", tag: "mi" },
  varphi: { ch: "φ", tag: "mi" },
  chi: { ch: "χ", tag: "mi" },
  psi: { ch: "ψ", tag: "mi" },
  omega: { ch: "ω", tag: "mi" },
  // Uppercase Greek
  Gamma: { ch: "Γ", tag: "mi" },
  Delta: { ch: "Δ", tag: "mi" },
  Theta: { ch: "Θ", tag: "mi" },
  Lambda: { ch: "Λ", tag: "mi" },
  Xi: { ch: "Ξ", tag: "mi" },
  Pi: { ch: "Π", tag: "mi" },
  Sigma: { ch: "Σ", tag: "mi" },
  Upsilon: { ch: "Υ", tag: "mi" },
  Phi: { ch: "Φ", tag: "mi" },
  Psi: { ch: "Ψ", tag: "mi" },
  Omega: { ch: "Ω", tag: "mi" },
  // Constants & Special Letters
  infty: { ch: "∞", tag: "mi" },
  partial: { ch: "∂", tag: "mo" },
  nabla: { ch: "∇", tag: "mo" },
  hbar: { ch: "ℏ", tag: "mi" },
  ell: { ch: "ℓ", tag: "mi" },
  imath: { ch: "ı", tag: "mi" },
  jmath: { ch: "ȷ", tag: "mi" },
  Re: { ch: "ℜ", tag: "mi" },
  Im: { ch: "ℑ", tag: "mi" },
  aleph: { ch: "ℵ", tag: "mi" },
  wp: { ch: "℘", tag: "mi" },
  emptyset: { ch: "∅", tag: "mi" },
  varnothing: { ch: "∅", tag: "mi" },
  // Arithmetic & Binary Operators
  pm: { ch: "±", tag: "mo" },
  mp: { ch: "∓", tag: "mo" },
  times: { ch: "×", tag: "mo" },
  div: { ch: "÷", tag: "mo" },
  cdot: { ch: "·", tag: "mo" },
  ast: { ch: "∗", tag: "mo" },
  star: { ch: "⋆", tag: "mo" },
  circ: { ch: "∘", tag: "mo" },
  bullet: { ch: "•", tag: "mo" },
  oplus: { ch: "⊕", tag: "mo" },
  ominus: { ch: "⊖", tag: "mo" },
  otimes: { ch: "⊗", tag: "mo" },
  odot: { ch: "⊙", tag: "mo" },
  wedge: { ch: "∧", tag: "mo" },
  vee: { ch: "∨", tag: "mo" },
  land: { ch: "∧", tag: "mo" },
  lor: { ch: "∨", tag: "mo" },
  neg: { ch: "¬", tag: "mo" },
  lnot: { ch: "¬", tag: "mo" },
  setminus: { ch: "∖", tag: "mo" },
  cap: { ch: "∩", tag: "mo" },
  cup: { ch: "∪", tag: "mo" },
  uplus: { ch: "⊎", tag: "mo" },
  sqcap: { ch: "⊓", tag: "mo" },
  sqcup: { ch: "⊔", tag: "mo" },
  dagger: { ch: "†", tag: "mo" },
  ddagger: { ch: "‡", tag: "mo" },
  // Relations
  leq: { ch: "≤", tag: "mo" },
  le: { ch: "≤", tag: "mo" },
  geq: { ch: "≥", tag: "mo" },
  ge: { ch: "≥", tag: "mo" },
  neq: { ch: "≠", tag: "mo" },
  ne: { ch: "≠", tag: "mo" },
  equiv: { ch: "≡", tag: "mo" },
  approx: { ch: "≈", tag: "mo" },
  sim: { ch: "∼", tag: "mo" },
  simeq: { ch: "≃", tag: "mo" },
  cong: { ch: "≅", tag: "mo" },
  propto: { ch: "∝", tag: "mo" },
  ll: { ch: "≪", tag: "mo" },
  gg: { ch: "≫", tag: "mo" },
  prec: { ch: "≺", tag: "mo" },
  succ: { ch: "≻", tag: "mo" },
  preceq: { ch: "⪯", tag: "mo" },
  succeq: { ch: "⪰", tag: "mo" },
  subset: { ch: "⊂", tag: "mo" },
  supset: { ch: "⊃", tag: "mo" },
  subseteq: { ch: "⊆", tag: "mo" },
  supseteq: { ch: "⊇", tag: "mo" },
  in: { ch: "∈", tag: "mo" },
  notin: { ch: "∉", tag: "mo" },
  ni: { ch: "∋", tag: "mo" },
  mid: { ch: "∣", tag: "mo" },
  parallel: { ch: "∥", tag: "mo" },
  perp: { ch: "⊥", tag: "mo" },
  vdash: { ch: "⊢", tag: "mo" },
  models: { ch: "⊨", tag: "mo" },
  bowtie: { ch: "⋈", tag: "mo" },
  // Quantifiers & Arrows
  forall: { ch: "∀", tag: "mo" },
  exists: { ch: "∃", tag: "mo" },
  nexists: { ch: "∄", tag: "mo" },
  to: { ch: "→", tag: "mo" },
  rightarrow: { ch: "→", tag: "mo" },
  leftarrow: { ch: "←", tag: "mo" },
  gets: { ch: "←", tag: "mo" },
  leftrightarrow: { ch: "↔", tag: "mo" },
  Rightarrow: { ch: "⇒", tag: "mo" },
  Leftarrow: { ch: "⇐", tag: "mo" },
  Leftrightarrow: { ch: "⇔", tag: "mo" },
  implies: { ch: "⟹", tag: "mo" },
  impliedby: { ch: "⟸", tag: "mo" },
  iff: { ch: "⟺", tag: "mo" },
  longrightarrow: { ch: "⟶", tag: "mo" },
  longleftarrow: { ch: "⟵", tag: "mo" },
  longleftrightarrow: { ch: "⟷", tag: "mo" },
  mapsto: { ch: "↦", tag: "mo" },
  uparrow: { ch: "↑", tag: "mo" },
  downarrow: { ch: "↓", tag: "mo" },
  updownarrow: { ch: "↕", tag: "mo" },
  nearrow: { ch: "↗", tag: "mo" },
  searrow: { ch: "↘", tag: "mo" },
  // Dots & Geometry
  cdots: { ch: "⋯", tag: "mo" },
  ldots: { ch: "…", tag: "mo" },
  dots: { ch: "…", tag: "mo" },
  vdots: { ch: "⋮", tag: "mo" },
  ddots: { ch: "⋱", tag: "mo" },
  angle: { ch: "∠", tag: "mo" },
  triangle: { ch: "△", tag: "mo" },
  square: { ch: "□", tag: "mo" },
  blacksquare: { ch: "■", tag: "mo" },
  checkmark: { ch: "✓", tag: "mo" },
  degree: { ch: "°", tag: "mo" },
  prime: { ch: "′", tag: "mo" },
  therefore: { ch: "∴", tag: "mo" },
  because: { ch: "∵", tag: "mo" },
  // Delimiters
  langle: { ch: "⟨", tag: "mo" },
  rangle: { ch: "⟩", tag: "mo" },
  lfloor: { ch: "⌊", tag: "mo" },
  rfloor: { ch: "⌋", tag: "mo" },
  lceil: { ch: "⌈", tag: "mo" },
  rceil: { ch: "⌉", tag: "mo" },
  lbrace: { ch: "{", tag: "mo" },
  rbrace: { ch: "}", tag: "mo" },
  vert: { ch: "|", tag: "mo" },
  Vert: { ch: "‖", tag: "mo" },
  "|": { ch: "‖", tag: "mo" },
};

const BIG_OPERATORS: Record<string, string> = {
  sum: "∑",
  prod: "∏",
  coprod: "∐",
  int: "∫",
  iint: "∬",
  iiint: "∭",
  oint: "∮",
  bigcup: "⋃",
  bigcap: "⋂",
  bigoplus: "⨁",
  bigotimes: "⨂",
  bigvee: "⋁",
  bigwedge: "⋀",
  bigsqcup: "⨆",
};

const LIMIT_FUNCTIONS = new Set([
  "lim",
  "limsup",
  "liminf",
  "sup",
  "inf",
  "max",
  "min",
  "argmax",
  "argmin",
  "det",
  "Pr",
]);

const NAMED_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "coth",
  "log",
  "ln",
  "lg",
  "exp",
  "dim",
  "ker",
  "deg",
  "gcd",
  "lcm",
  "arg",
  "hom",
  "mod",
  "rank",
  "tr",
  "span",
  "sgn",
  "Var",
  "Cov",
]);

const DOUBLE_STRUCK: Record<string, string> = {
  A: "𝔸", B: "𝔹", C: "ℂ", D: "𝔻", E: "𝔼", F: "𝔽", G: "𝔾", H: "ℍ",
  I: "𝕀", J: "𝕁", K: "𝕂", L: "𝕃", M: "𝕄", N: "ℕ", O: "𝕆", P: "ℙ",
  Q: "ℚ", R: "ℝ", S: "𝕊", T: "𝕋", U: "𝕌", V: "𝕍", W: "𝕎", X: "𝕏",
  Y: "𝕐", Z: "ℤ", "0": "𝟘", "1": "𝟙",
};

const CALLIGRAPHIC: Record<string, string> = {
  A: "𝒜", B: "ℬ", C: "𝒞", D: "𝒟", E: "ℰ", F: "ℱ", G: "𝒢", H: "ℋ",
  I: "ℐ", J: "𝒥", K: "𝒦", L: "ℒ", M: "ℳ", N: "𝒩", O: "𝒪", P: "𝒫",
  Q: "𝒬", R: "ℛ", S: "𝒮", T: "𝒯", U: "𝒰", V: "𝒱", W: "𝒲", X: "𝒳",
  Y: "𝒴", Z: "𝒵",
};

const FRAKTUR: Record<string, string> = {
  A: "𝔄", B: "𝔅", C: "ℭ", D: "𝔇", E: "𝔈", F: "𝔉", G: "𝔊", H: "ℌ",
  I: "ℑ", J: "𝔍", K: "𝔎", L: "𝔏", M: "𝔐", N: "𝔑", O: "𝔒", P: "𝔓",
  Q: "𝔔", R: "ℜ", S: "𝔖", T: "𝔗", U: "𝔘", V: "𝔙", W: "𝔚", X: "𝔛",
  Y: "𝔜", Z: "ℨ",
};

/* ==================== MATH -> MATHML PARSER ==================== */

export interface MathRuntimeContext {
  customOperators?: Map<string, { text: string; limits: boolean }>;
  customColors?: Map<string, string>;
  hasSiunitx?: boolean;
  hasPhysics?: boolean;
}

class MathParser {
  private src: string;
  private pos = 0;
  private displayMode: boolean;
  private runtime?: MathRuntimeContext;

  constructor(src: string, displayMode: boolean, runtime?: MathRuntimeContext) {
    this.src = src;
    this.displayMode = displayMode;
    this.runtime = runtime;
  }

  parse(): string {
    const inner = this.parseSequence();
    return `<math xmlns="http://www.w3.org/1998/Math/MathML" display="${
      this.displayMode ? "block" : "inline"
    }"><mrow>${inner}</mrow></math>`;
  }

  private eof(): boolean {
    return this.pos >= this.src.length;
  }

  private peek(): string {
    return this.src[this.pos] || "";
  }

  private skipSpaces(): void {
    while (!this.eof() && /\s/.test(this.src[this.pos])) {
      this.pos++;
    }
  }

  private readCommandName(): string {
    if (this.peek() !== "\\") return "";
    this.pos++; // consume backslash
    if (this.eof()) return "";
    const ch = this.src[this.pos];
    if (/[a-zA-Z]/.test(ch)) {
      const start = this.pos;
      while (!this.eof() && /[a-zA-Z]/.test(this.src[this.pos])) {
        this.pos++;
      }
      return this.src.slice(start, this.pos);
    }
    this.pos++;
    return ch;
  }

  private readRawBraceGroup(): string {
    this.skipSpaces();
    if (this.peek() !== "{") {
      // Single token fallback
      if (this.peek() === "\\") {
        const start = this.pos;
        this.readCommandName();
        return this.src.slice(start, this.pos);
      }
      if (!this.eof()) return this.src[this.pos++];
      return "";
    }
    this.pos++; // consume {
    let depth = 1;
    const start = this.pos;
    while (!this.eof() && depth > 0) {
      const c = this.src[this.pos];
      if (c === "\\") {
        this.pos += 2;
        continue;
      }
      if (c === "{") depth++;
      else if (c === "}") depth--;
      if (depth > 0) this.pos++;
    }
    const content = this.src.slice(start, this.pos);
    if (this.peek() === "}") this.pos++;
    return content;
  }

  private readOptionalBracket(): string | null {
    this.skipSpaces();
    if (this.peek() !== "[") return null;
    this.pos++;
    let depth = 1;
    const start = this.pos;
    while (!this.eof() && depth > 0) {
      const c = this.src[this.pos];
      if (c === "[") depth++;
      else if (c === "]") depth--;
      if (depth > 0) this.pos++;
    }
    const content = this.src.slice(start, this.pos);
    if (this.peek() === "]") this.pos++;
    return content;
  }

  private readDelimiter(): string {
    this.skipSpaces();
    if (this.eof()) return "";
    if (this.peek() === ".") {
      this.pos++;
      return "";
    }
    if (this.peek() === "\\") {
      const cmd = this.readCommandName();
      if (cmd === "{" || cmd === "lbrace") return "{";
      if (cmd === "}" || cmd === "rbrace") return "}";
      if (cmd === "|" || cmd === "Vert") return "‖";
      if (cmd === "vert") return "|";
      if (cmd === "langle") return "⟨";
      if (cmd === "rangle") return "⟩";
      if (cmd === "lfloor") return "⌊";
      if (cmd === "rfloor") return "⌋";
      if (cmd === "lceil") return "⌈";
      if (cmd === "rceil") return "⌉";
      return GREEK_AND_SYMBOLS[cmd]?.ch || cmd;
    }
    return this.src[this.pos++];
  }

  private parseSequence(stopAtRight = false, stopAtBrace = false): string {
    const parts: string[] = [];
    while (!this.eof()) {
      this.skipSpaces();
      if (this.eof()) break;
      const ch = this.peek();
      if (stopAtBrace && ch === "}") {
        this.pos++;
        break;
      }
      if (stopAtRight && this.src.startsWith("\\right", this.pos)) {
        break;
      }
      parts.push(this.parseAtomWithScripts());
    }
    return parts.join("");
  }

  private parseAtomWithScripts(): string {
    const { xml: base, isBigOp } = this.parseAtom();
    let sub: string | null = null;
    let sup: string | null = null;
    let primeCount = 0;

    while (!this.eof()) {
      this.skipSpaces();
      const ch = this.peek();
      if (ch === "'") {
        this.pos++;
        primeCount++;
      } else if (ch === "_") {
        this.pos++;
        sub = this.parseArgAsMathML();
      } else if (ch === "^") {
        this.pos++;
        sup = this.parseArgAsMathML();
      } else {
        break;
      }
    }

    if (primeCount > 0) {
      const primes = `<mo>${"′".repeat(primeCount)}</mo>`;
      sup = sup ? `<mrow>${primes}${sup}</mrow>` : primes;
    }

    if (sub && sup) {
      if (isBigOp && this.displayMode) {
        return `<munderover>${base}${sub}${sup}</munderover>`;
      }
      return `<msubsup>${base}${sub}${sup}</msubsup>`;
    }
    if (sub) {
      if (isBigOp && this.displayMode) {
        return `<munder>${base}${sub}</munder>`;
      }
      return `<msub>${base}${sub}</msub>`;
    }
    if (sup) {
      if (isBigOp && this.displayMode) {
        return `<mover>${base}${sup}</mover>`;
      }
      return `<msup>${base}${sup}</msup>`;
    }
    return base;
  }

  private parseArgAsMathML(): string {
    this.skipSpaces();
    if (this.peek() === "{") {
      this.pos++;
      const inner = this.parseSequence(false, true);
      return `<mrow>${inner}</mrow>`;
    }
    const { xml } = this.parseAtom();
    return xml;
  }

  private parseAtom(): { xml: string; isBigOp: boolean } {
    this.skipSpaces();
    if (this.eof()) return { xml: "", isBigOp: false };

    const ch = this.peek();
    if (ch === "{") {
      this.pos++;
      const inner = this.parseSequence(false, true);
      return { xml: `<mrow>${inner}</mrow>`, isBigOp: false };
    }
    if (ch === "}") {
      this.pos++;
      return { xml: "", isBigOp: false };
    }

    if (ch === "\\") {
      const cmd = this.readCommandName();
      return this.handleCommand(cmd);
    }

    // Numbers (digits + optional decimal point)
    if (/[0-9]/.test(ch)) {
      const start = this.pos;
      while (!this.eof() && /[0-9.]/.test(this.src[this.pos])) {
        this.pos++;
      }
      return { xml: `<mn>${escapeHtml(this.src.slice(start, this.pos))}</mn>`, isBigOp: false };
    }

    // Single Latin variable
    if (/[a-zA-Z]/.test(ch)) {
      this.pos++;
      return { xml: `<mi>${escapeHtml(ch)}</mi>`, isBigOp: false };
    }

    // Operators and punctuation
    this.pos++;
    if (ch === "-") return { xml: `<mo>−</mo>`, isBigOp: false };
    if (ch === "~") return { xml: `<mspace width="0.33em"/>`, isBigOp: false };
    return { xml: `<mo>${escapeHtml(ch)}</mo>`, isBigOp: false };
  }

  private handleCommand(cmd: string): { xml: string; isBigOp: boolean } {
    // Spacing commands
    if (cmd === "," || cmd === "thinspace") return { xml: `<mspace width="0.17em"/>`, isBigOp: false };
    if (cmd === ";" || cmd === ":") return { xml: `<mspace width="0.28em"/>`, isBigOp: false };
    if (cmd === "!" ) return { xml: `<mspace width="-0.12em"/>`, isBigOp: false };
    if (cmd === "quad") return { xml: `<mspace width="1em"/>`, isBigOp: false };
    if (cmd === "qquad") return { xml: `<mspace width="2em"/>`, isBigOp: false };
    if (cmd === " ") return { xml: `<mspace width="0.35em"/>`, isBigOp: false };
    if (cmd === "\\" || cmd === "newline") return { xml: `<mspace linebreak="newline"/>`, isBigOp: false };
    if (cmd === "limits" || cmd === "nolimits" || cmd === "displaystyle" || cmd === "textstyle" || cmd === "scriptstyle") {
      return { xml: "", isBigOp: false };
    }
    if (cmd === "nonumber" || cmd === "notag") {
      return { xml: "", isBigOp: false };
    }
    if (cmd === "label" || cmd === "tag") {
      this.readRawBraceGroup();
      return { xml: "", isBigOp: false };
    }
    if (cmd === "big" || cmd === "Big" || cmd === "bigg" || cmd === "Bigg" || cmd === "bigl" || cmd === "bigr" || cmd === "Bigl" || cmd === "Bigr") {
      const d = this.readDelimiter();
      return { xml: d ? `<mo stretchy="true">${escapeHtml(d)}</mo>` : "", isBigOp: false };
    }

    // Fractions & Binomials
    if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
      const num = this.parseArgAsMathML();
      const den = this.parseArgAsMathML();
      return { xml: `<mfrac>${num}${den}</mfrac>`, isBigOp: false };
    }
    if (cmd === "binom" || cmd === "dbinom" || cmd === "tbinom") {
      const n = this.parseArgAsMathML();
      const k = this.parseArgAsMathML();
      return {
        xml: `<mrow><mo stretchy="true">(</mo><mfrac linethickness="0">${n}${k}</mfrac><mo stretchy="true">)</mo></mrow>`,
        isBigOp: false,
      };
    }

    // Roots
    if (cmd === "sqrt") {
      const opt = this.readOptionalBracket();
      const body = this.parseArgAsMathML();
      if (opt !== null) {
        const idxXml = new MathParser(opt, false, this.runtime).parseSequence();
        return { xml: `<mroot>${body}<mrow>${idxXml}</mrow></mroot>`, isBigOp: false };
      }
      return { xml: `<msqrt>${body}</msqrt>`, isBigOp: false };
    }

    // nicefrac / xfrac diagonal fractions
    if (cmd === "nicefrac" || cmd === "sfrac") {
      const num = this.parseArgAsMathML();
      const den = this.parseArgAsMathML();
      return {
        xml: `<mrow><msup><mrow></mrow>${num}</msup><mo>/</mo><msub><mrow></mrow>${den}</msub></mrow>`,
        isBigOp: false,
      };
    }

    // cancel package (\cancel, \bcancel, \xcancel, \cancelto)
    if (cmd === "cancel" || cmd === "bcancel" || cmd === "xcancel") {
      const body = this.parseArgAsMathML();
      const notation =
        cmd === "cancel"
          ? "updiagonalstrike"
          : cmd === "bcancel"
          ? "downdiagonalstrike"
          : "updiagonalstrike downdiagonalstrike";
      const cls = `latex-math-${cmd}`;
      return {
        xml: `<menclose notation="${notation}" class="${cls}">${body}</menclose>`,
        isBigOp: false,
      };
    }
    if (cmd === "cancelto") {
      const target = this.parseArgAsMathML();
      const body = this.parseArgAsMathML();
      return {
        xml: `<msup><menclose notation="updiagonalstrike updiagonalarrow" class="latex-math-cancel">${body}</menclose>${target}</msup>`,
        isBigOp: false,
      };
    }

    // physics & braket package commands
    if (cmd === "dv" || cmd === "pdv" || cmd === "fdv") {
      const sym = cmd === "pdv" ? "∂" : cmd === "fdv" ? "δ" : "d";
      const tag = cmd === "dv" ? `<mi mathvariant="normal">d</mi>` : `<mo>${sym}</mo>`;
      const orderOpt = this.readOptionalBracket();
      const arg1 = this.readRawBraceGroup();
      this.skipSpaces();
      const hasSecond = this.peek() === "{";
      const arg2 = hasSecond ? this.readRawBraceGroup() : null;
      this.skipSpaces();
      const hasThird = hasSecond && this.peek() === "{";
      const arg3 = hasThird ? this.readRawBraceGroup() : null;

      if (arg2 !== null && arg3 !== null) {
        const fXml = new MathParser(arg1, false, this.runtime).parseSequence();
        const xXml = new MathParser(arg2, false, this.runtime).parseSequence();
        const yXml = new MathParser(arg3, false, this.runtime).parseSequence();
        return {
          xml: `<mfrac><mrow><msup>${tag}<mn>2</mn></msup>${fXml}</mrow><mrow>${tag}${xXml}<mspace width="0.15em"/>${tag}${yXml}</mrow></mfrac>`,
          isBigOp: false,
        };
      }
      if (arg2 !== null) {
        const fXml = new MathParser(arg1, false, this.runtime).parseSequence();
        const xXml = new MathParser(arg2, false, this.runtime).parseSequence();
        if (orderOpt) {
          const nXml = new MathParser(orderOpt, false, this.runtime).parseSequence();
          return {
            xml: `<mfrac><mrow><msup>${tag}<mrow>${nXml}</mrow></msup>${fXml}</mrow><mrow>${tag}<msup><mrow>${xXml}</mrow><mrow>${nXml}</mrow></msup></mrow></mfrac>`,
            isBigOp: false,
          };
        }
        return {
          xml: `<mfrac><mrow>${tag}${fXml}</mrow><mrow>${tag}${xXml}</mrow></mfrac>`,
          isBigOp: false,
        };
      }
      const xXml = new MathParser(arg1, false, this.runtime).parseSequence();
      if (orderOpt) {
        const nXml = new MathParser(orderOpt, false, this.runtime).parseSequence();
        return {
          xml: `<mfrac><msup>${tag}<mrow>${nXml}</mrow></msup><mrow>${tag}<msup><mrow>${xXml}</mrow><mrow>${nXml}</mrow></msup></mrow></mfrac>`,
          isBigOp: false,
        };
      }
      return { xml: `<mfrac>${tag}<mrow>${tag}${xXml}</mrow></mfrac>`, isBigOp: false };
    }
    if (cmd === "dd") {
      const opt = this.readOptionalBracket();
      this.skipSpaces();
      const body =
        this.peek() === "{"
          ? this.parseArgAsMathML()
          : /[a-zA-Z]/.test(this.peek())
          ? `<mi>${escapeHtml(this.src[this.pos++])}</mi>`
          : "";
      const dEl = opt
        ? `<msup><mi mathvariant="normal">d</mi><mrow>${new MathParser(opt, false, this.runtime).parseSequence()}</mrow></msup>`
        : `<mi mathvariant="normal">d</mi>`;
      return { xml: `<mrow><mspace width="0.15em"/>${dEl}${body}</mrow>`, isBigOp: false };
    }
    if (cmd === "abs" || cmd === "vqty") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mrow><mo stretchy="true">|</mo>${body}<mo stretchy="true">|</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "norm") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mrow><mo stretchy="true">‖</mo>${body}<mo stretchy="true">‖</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "pqty" || cmd === "bqty" || cmd === "Bqty") {
      const body = this.parseArgAsMathML();
      const [l, r] = cmd === "pqty" ? ["(", ")"] : cmd === "bqty" ? ["[", "]"] : ["{", "}"];
      return {
        xml: `<mrow><mo stretchy="true">${l}</mo>${body}<mo stretchy="true">${r}</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "qty") {
      this.skipSpaces();
      const nextCh = this.peek();
      // physics \qty(...) / \qty[...] / \qty|...|
      if (nextCh === "(" || nextCh === "[" || nextCh === "|") {
        const closeMap: Record<string, string> = { "(": ")", "[": "]", "|": "|" };
        const closeCh = closeMap[nextCh];
        this.pos++;
        const start = this.pos;
        let depth = 1;
        while (!this.eof() && depth > 0) {
          const c = this.src[this.pos];
          if (c === "\\") {
            this.pos += 2;
            continue;
          }
          if (nextCh !== "|" && c === nextCh) depth++;
          else if (c === closeCh) depth--;
          if (depth > 0) this.pos++;
        }
        const innerRaw = this.src.slice(start, this.pos);
        if (this.peek() === closeCh) this.pos++;
        const innerXml = new MathParser(innerRaw, false, this.runtime).parseSequence();
        return {
          xml: `<mrow><mo stretchy="true">${nextCh}</mo><mrow>${innerXml}</mrow><mo stretchy="true">${closeCh}</mo></mrow>`,
          isBigOp: false,
        };
      }
      // siunitx \qty{val}{unit} vs physics \qty{expr}
      const first = this.readRawBraceGroup();
      this.skipSpaces();
      if (this.peek() === "{") {
        const unitRaw = this.readRawBraceGroup();
        const unitText = formatSiunitxUnitPlain(unitRaw);
        const valText = first.trim().replace(/e([+-]?\d+)/i, "×10^$1");
        const valXml = valText.includes("×10^")
          ? (() => {
              const [mPart, ePart] = valText.split("×10^");
              return `<mn>${escapeHtml(mPart)}</mn><mo>×</mo><msup><mn>10</mn><mn>${escapeHtml(ePart)}</mn></msup>`;
            })()
          : `<mn>${escapeHtml(first.trim())}</mn>`;
        return {
          xml: `<mrow>${valXml}<mspace width="0.22em"/><mi mathvariant="normal">${escapeHtml(unitText)}</mi></mrow>`,
          isBigOp: false,
        };
      }
      const innerXml = new MathParser(first, false, this.runtime).parseSequence();
      return {
        xml: `<mrow><mo stretchy="true">{</mo><mrow>${innerXml}</mrow><mo stretchy="true">}</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "eval") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mrow>${body}<mo stretchy="true">|</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "bra" || cmd === "Bra") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mrow><mo stretchy="true">⟨</mo>${body}<mo stretchy="true">|</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "ket" || cmd === "Ket") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mrow><mo stretchy="true">|</mo>${body}<mo stretchy="true">⟩</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "braket" || cmd === "Braket" || cmd === "ip") {
      const first = this.readRawBraceGroup();
      this.skipSpaces();
      if (this.peek() === "{") {
        const second = this.readRawBraceGroup();
        const aXml = new MathParser(first, false, this.runtime).parseSequence();
        const bXml = new MathParser(second, false, this.runtime).parseSequence();
        return {
          xml: `<mrow><mo stretchy="true">⟨</mo><mrow>${aXml}</mrow><mo stretchy="true">|</mo><mrow>${bXml}</mrow><mo stretchy="true">⟩</mo></mrow>`,
          isBigOp: false,
        };
      }
      const parts = first.split("|");
      const inner = parts
        .map((p) => `<mrow>${new MathParser(p.trim(), false, this.runtime).parseSequence()}</mrow>`)
        .join(`<mo stretchy="true">|</mo>`);
      return {
        xml: `<mrow><mo stretchy="true">⟨</mo>${inner}<mo stretchy="true">⟩</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "op") {
      const a = this.parseArgAsMathML();
      this.skipSpaces();
      const b = this.peek() === "{" ? this.parseArgAsMathML() : a;
      return {
        xml: `<mrow><mo stretchy="true">|</mo>${a}<mo stretchy="true">⟩</mo><mo stretchy="true">⟨</mo>${b}<mo stretchy="true">|</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "expval") {
      const op = this.parseArgAsMathML();
      this.skipSpaces();
      if (this.peek() === "{") {
        const st = this.parseArgAsMathML();
        return {
          xml: `<mrow><mo stretchy="true">⟨</mo>${st}<mo stretchy="true">|</mo>${op}<mo stretchy="true">|</mo>${st}<mo stretchy="true">⟩</mo></mrow>`,
          isBigOp: false,
        };
      }
      return {
        xml: `<mrow><mo stretchy="true">⟨</mo>${op}<mo stretchy="true">⟩</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "matrixel") {
      const a = this.parseArgAsMathML();
      const op = this.parseArgAsMathML();
      const b = this.parseArgAsMathML();
      return {
        xml: `<mrow><mo stretchy="true">⟨</mo>${a}<mo stretchy="true">|</mo>${op}<mo stretchy="true">|</mo>${b}<mo stretchy="true">⟩</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "comm" || cmd === "acomm" || cmd === "pb") {
      const a = this.parseArgAsMathML();
      const b = this.parseArgAsMathML();
      const [l, r] = cmd === "comm" ? ["[", "]"] : ["{", "}"];
      return {
        xml: `<mrow><mo stretchy="true">${l}</mo>${a}<mo>,</mo><mspace width="0.16em"/>${b}<mo stretchy="true">${r}</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "order") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mrow><mi mathvariant="normal">𝒪</mi><mo stretchy="true">(</mo>${body}<mo stretchy="true">)</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "vb" || cmd === "va") {
      const body = this.parseArgAsMathML();
      return { xml: `<mrow style="font-weight:700">${body}</mrow>`, isBigOp: false };
    }
    if (cmd === "vu") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mover accent="true"><mrow style="font-weight:700">${body}</mrow><mo stretchy="true">^</mo></mover>`,
        isBigOp: false,
      };
    }
    if (cmd === "curl") {
      return { xml: `<mrow><mo>∇</mo><mo>×</mo></mrow>`, isBigOp: false };
    }
    if (cmd === "Tr" || cmd === "Res" || cmd === "erf" || cmd === "sech" || cmd === "csch") {
      return {
        xml: `<mi mathvariant="normal">${escapeHtml(cmd)}</mi><mspace width="0.12em"/>`,
        isBigOp: false,
      };
    }
    if (cmd === "real") return { xml: `<mi>ℜ</mi>`, isBigOp: false };
    if (cmd === "imaginary") return { xml: `<mi>ℑ</mi>`, isBigOp: false };
    if (cmd === "set" || cmd === "Set") {
      const raw = this.readRawBraceGroup();
      const parts = raw.split("|");
      const inner = parts
        .map((p) => `<mrow>${new MathParser(p.trim(), false, this.runtime).parseSequence()}</mrow>`)
        .join(`<mspace width="0.2em"/><mo stretchy="true">|</mo><mspace width="0.2em"/>`);
      return {
        xml: `<mrow><mo stretchy="true">{</mo>${inner}<mo stretchy="true">}</mo></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "pmqty" || cmd === "bmqty" || cmd === "vmqty" || cmd === "mqty") {
      const raw = this.readRawBraceGroup();
      const env =
        cmd === "bmqty" ? "bmatrix" : cmd === "vmqty" ? "vmatrix" : "pmatrix";
      return { xml: this.renderMathEnvironment(env, raw), isBigOp: false };
    }
    if (cmd === "dmat") {
      const raw = this.readRawBraceGroup();
      const items = raw.split(",").map((s) => s.trim());
      const rows = items
        .map((val, rIdx) =>
          items.map((_, cIdx) => (rIdx === cIdx ? val : "0")).join(" & ")
        )
        .join(" \\\\ ");
      return { xml: this.renderMathEnvironment("pmatrix", rows), isBigOp: false };
    }
    if (cmd === "imat" || cmd === "zmat") {
      const nRaw = this.readRawBraceGroup();
      const n = Math.max(1, Math.min(6, Number.parseInt(nRaw.trim(), 10) || 2));
      const rows = Array.from({ length: n }, (_, r) =>
        Array.from({ length: n }, (_, c) => (cmd === "imat" && r === c ? "1" : "0")).join(" & ")
      ).join(" \\\\ ");
      return { xml: this.renderMathEnvironment("pmatrix", rows), isBigOp: false };
    }

    // siunitx in math mode (\SI, \si, \unit, \num, \ang)
    if (cmd === "SI") {
      const val = this.readRawBraceGroup();
      const unit = this.readRawBraceGroup();
      const unitText = formatSiunitxUnitPlain(unit);
      return {
        xml: `<mrow><mn>${escapeHtml(val.trim())}</mn><mspace width="0.22em"/><mi mathvariant="normal">${escapeHtml(unitText)}</mi></mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "si" || cmd === "unit") {
      const unit = this.readRawBraceGroup();
      return {
        xml: `<mi mathvariant="normal">${escapeHtml(formatSiunitxUnitPlain(unit))}</mi>`,
        isBigOp: false,
      };
    }
    if (cmd === "num") {
      const raw = this.readRawBraceGroup().trim();
      const sciM = /^([+-]?\d*(?:\.\d+)?)[eE]([+-]?\d+)$/.exec(raw);
      if (sciM) {
        return {
          xml: `<mrow><mn>${escapeHtml(sciM[1])}</mn><mo>×</mo><msup><mn>10</mn><mn>${escapeHtml(sciM[2])}</mn></msup></mrow>`,
          isBigOp: false,
        };
      }
      return { xml: `<mn>${escapeHtml(raw)}</mn>`, isBigOp: false };
    }
    if (cmd === "ang") {
      const parts = this.readRawBraceGroup().split(";").map((p) => p.trim());
      const str = `${parts[0] || "0"}°${parts[1] ? `${parts[1]}′` : ""}${parts[2] ? `${parts[2]}″` : ""}`;
      return { xml: `<mn>${escapeHtml(str)}</mn>`, isBigOp: false };
    }

    // mhchem \ce{...} in math mode
    if (cmd === "ce") {
      const raw = this.readRawBraceGroup();
      return {
        xml: `<mtext class="latex-chem-inline">${renderMhchemHtml(raw)}</mtext>`,
        isBigOp: false,
      };
    }

    // mathtools extensible arrows & prescript
    if (
      cmd === "xrightarrow" ||
      cmd === "xleftarrow" ||
      cmd === "xRightarrow" ||
      cmd === "xLeftarrow" ||
      cmd === "xleftrightarrow"
    ) {
      const subOpt = this.readOptionalBracket();
      const supArg = this.parseArgAsMathML();
      const arrowMap: Record<string, string> = {
        xrightarrow: "⟶",
        xleftarrow: "⟵",
        xRightarrow: "⟹",
        xLeftarrow: "⟸",
        xleftrightarrow: "⟷",
      };
      const arrowEl = `<mo stretchy="true">${arrowMap[cmd] || "⟶"}</mo>`;
      if (subOpt) {
        const subXml = `<mrow>${new MathParser(subOpt, false, this.runtime).parseSequence()}</mrow>`;
        return { xml: `<munderover>${arrowEl}${subXml}${supArg}</munderover>`, isBigOp: false };
      }
      return { xml: `<mover>${arrowEl}${supArg}</mover>`, isBigOp: false };
    }
    if (cmd === "prescript") {
      const sup = this.parseArgAsMathML();
      const sub = this.parseArgAsMathML();
      const base = this.parseArgAsMathML();
      return { xml: `<mmultiscripts>${base}<mprescripts/>${sub}${sup}</mmultiscripts>`, isBigOp: false };
    }
    if (cmd === "mathclap" || cmd === "mathllap" || cmd === "mathrlap") {
      return { xml: this.parseArgAsMathML(), isBigOp: false };
    }

    // Stretchy delimiters \left ... \right
    if (cmd === "left") {
      const open = this.readDelimiter();
      const inner = this.parseSequence(true, false);
      let close = "";
      if (this.src.startsWith("\\right", this.pos)) {
        this.pos += 6;
        close = this.readDelimiter();
      }
      return {
        xml: `<mrow>${open ? `<mo stretchy="true">${escapeHtml(open)}</mo>` : ""}<mrow>${inner}</mrow>${
          close ? `<mo stretchy="true">${escapeHtml(close)}</mo>` : ""
        }</mrow>`,
        isBigOp: false,
      };
    }
    if (cmd === "middle") {
      const mid = this.readDelimiter();
      return { xml: mid ? `<mo stretchy="true">${escapeHtml(mid)}</mo>` : "", isBigOp: false };
    }

    // Accents & Over/Under decorations
    const accentMap: Record<string, string> = {
      hat: "^",
      widehat: "^",
      bar: "¯",
      overline: "¯",
      tilde: "~",
      widetilde: "~",
      vec: "→",
      dot: "˙",
      ddot: "¨",
      check: "ˇ",
      breve: "˘",
    };
    if (accentMap[cmd]) {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mover accent="true">${body}<mo stretchy="true">${accentMap[cmd]}</mo></mover>`,
        isBigOp: false,
      };
    }
    if (cmd === "underline") {
      const body = this.parseArgAsMathML();
      return { xml: `<munder accentunder="true">${body}<mo stretchy="true">_</mo></munder>`, isBigOp: false };
    }
    if (cmd === "overbrace") {
      const body = this.parseArgAsMathML();
      return { xml: `<mover>${body}<mo stretchy="true">⏞</mo></mover>`, isBigOp: true };
    }
    if (cmd === "underbrace") {
      const body = this.parseArgAsMathML();
      return { xml: `<munder>${body}<mo stretchy="true">⏟</mo></munder>`, isBigOp: true };
    }
    if (cmd === "overset") {
      const top = this.parseArgAsMathML();
      const base = this.parseArgAsMathML();
      return { xml: `<mover>${base}${top}</mover>`, isBigOp: false };
    }
    if (cmd === "underset") {
      const bot = this.parseArgAsMathML();
      const base = this.parseArgAsMathML();
      return { xml: `<munder>${base}${bot}</munder>`, isBigOp: false };
    }
    if (cmd === "boxed") {
      const body = this.parseArgAsMathML();
      return {
        xml: `<mrow style="border:1px solid currentColor;padding:2px 6px;border-radius:3px">${body}</mrow>`,
        isBigOp: false,
      };
    }

    // Color in math
    if (cmd === "color" || cmd === "textcolor") {
      const colRaw = this.readRawBraceGroup();
      const col = sanitizeCssColor(colRaw, this.runtime?.customColors) || "currentColor";
      if (cmd === "textcolor") {
        const body = this.parseArgAsMathML();
        return { xml: `<mrow style="color:${col}">${body}</mrow>`, isBigOp: false };
      }
      return { xml: "", isBigOp: false };
    }

    // Text & Math Font Styles
    if (cmd === "text" || cmd === "textrm" || cmd === "mbox" || cmd === "hbox") {
      const raw = this.readRawBraceGroup();
      return { xml: `<mtext>${escapeHtml(raw)}</mtext>`, isBigOp: false };
    }
    if (cmd === "textbf") {
      const raw = this.readRawBraceGroup();
      return { xml: `<mtext style="font-weight:700">${escapeHtml(raw)}</mtext>`, isBigOp: false };
    }
    if (cmd === "textit") {
      const raw = this.readRawBraceGroup();
      return { xml: `<mtext style="font-style:italic">${escapeHtml(raw)}</mtext>`, isBigOp: false };
    }
    if (cmd === "operatorname") {
      const raw = this.readRawBraceGroup();
      return { xml: `<mo form="prefix">${escapeHtml(raw)}</mo>`, isBigOp: true };
    }
    if (cmd === "mathbb" || cmd === "mathds" || cmd === "mathbbm") {
      const raw = this.readRawBraceGroup();
      const mapped = raw
        .split("")
        .map((c) => DOUBLE_STRUCK[c] || c)
        .join("");
      return { xml: `<mi mathvariant="normal">${escapeHtml(mapped)}</mi>`, isBigOp: false };
    }
    if (cmd === "mathcal" || cmd === "mathscr") {
      const raw = this.readRawBraceGroup();
      const mapped = raw
        .split("")
        .map((c) => CALLIGRAPHIC[c] || c)
        .join("");
      return { xml: `<mi mathvariant="normal">${escapeHtml(mapped)}</mi>`, isBigOp: false };
    }
    if (cmd === "mathfrak") {
      const raw = this.readRawBraceGroup();
      const mapped = raw
        .split("")
        .map((c) => FRAKTUR[c] || c)
        .join("");
      return { xml: `<mi mathvariant="normal">${escapeHtml(mapped)}</mi>`, isBigOp: false };
    }
    if (cmd === "mathbf" || cmd === "boldsymbol" || cmd === "bm") {
      const body = this.parseArgAsMathML();
      return { xml: `<mrow style="font-weight:700">${body}</mrow>`, isBigOp: false };
    }
    if (cmd === "mathrm" || cmd === "mathsf" || cmd === "mathtt") {
      const raw = this.readRawBraceGroup();
      const family =
        cmd === "mathtt"
          ? "font-family:var(--font-mono,monospace)"
          : cmd === "mathsf"
          ? "font-family:Inter,sans-serif"
          : "font-style:normal";
      return { xml: `<mi mathvariant="normal" style="${family}">${escapeHtml(raw)}</mi>`, isBigOp: false };
    }
    if (cmd === "pmod") {
      const raw = this.parseArgAsMathML();
      return {
        xml: `<mrow><mspace width="0.4em"/><mo>(</mo><mi mathvariant="normal">mod</mi><mspace width="0.25em"/>${raw}<mo>)</mo></mrow>`,
        isBigOp: false,
      };
    }

    // Matrix / Cases / Array environments inside math
    if (cmd === "begin") {
      const envName = this.readRawBraceGroup().trim();
      if (envName === "array") {
        // Consume column spec like {cc}
        this.readRawBraceGroup();
      }
      const endMarker = `\\end{${envName}}`;
      const endIdx = this.src.indexOf(endMarker, this.pos);
      const innerRaw = endIdx >= 0 ? this.src.slice(this.pos, endIdx) : this.src.slice(this.pos);
      this.pos = endIdx >= 0 ? endIdx + endMarker.length : this.src.length;
      return { xml: this.renderMathEnvironment(envName, innerRaw), isBigOp: false };
    }

    // Big Operators (\sum, \int, \prod, ...)
    if (BIG_OPERATORS[cmd]) {
      return {
        xml: `<mo largeop="true" movablelimits="true">${BIG_OPERATORS[cmd]}</mo>`,
        isBigOp: true,
      };
    }

    // Limit-taking named operators (\lim, \sup, \inf, \max, \min, ...)
    if (LIMIT_FUNCTIONS.has(cmd)) {
      return {
        xml: `<mo movablelimits="true">${escapeHtml(cmd)}</mo>`,
        isBigOp: true,
      };
    }

    // Standard upright math functions (\sin, \cos, \log, ...)
    if (NAMED_FUNCTIONS.has(cmd)) {
      return {
        xml: `<mi mathvariant="normal">${escapeHtml(cmd)}</mi><mspace width="0.12em"/>`,
        isBigOp: false,
      };
    }

    // Custom \DeclareMathOperator from preamble or downloaded CTAN packages
    const customOp = this.runtime?.customOperators?.get(cmd);
    if (customOp) {
      return {
        xml: customOp.limits
          ? `<mo movablelimits="true">${escapeHtml(customOp.text)}</mo>`
          : `<mi mathvariant="normal">${escapeHtml(customOp.text)}</mi><mspace width="0.12em"/>`,
        isBigOp: customOp.limits,
      };
    }

    // Greek letters & standard symbols + extended CTAN package symbols
    const sym = GREEK_AND_SYMBOLS[cmd] || PACKAGE_MATH_SYMBOLS[cmd];
    if (sym) {
      return { xml: `<${sym.tag}>${escapeHtml(sym.ch)}</${sym.tag}>`, isBigOp: false };
    }

    // Escaped punctuation \{ \} \% \$ \_ \& \#
    if (cmd === "{" || cmd === "}" || cmd === "%" || cmd === "$" || cmd === "_" || cmd === "&" || cmd === "#") {
      return { xml: `<mo>${escapeHtml(cmd)}</mo>`, isBigOp: false };
    }

    // Fallback: render unknown command cleanly
    return { xml: `<mi mathvariant="normal">${escapeHtml(cmd)}</mi>`, isBigOp: false };
  }

  private renderMathEnvironment(envName: string, body: string): string {
    let cleanBody = body;
    // Consume optional column alignment [r] / [l] / [c] for mathtools pmatrix* etc.
    if (envName.endsWith("*") && cleanBody.trimStart().startsWith("[")) {
      const cb = cleanBody.indexOf("]");
      if (cb > 0) cleanBody = cleanBody.slice(cb + 1);
    }
    const baseEnv = envName.replace(/\*$/, "");
    const rows = splitLatexRows(cleanBody).filter((r) => r.trim().length > 0);
    const mtrXml = rows
      .map((row) => {
        const cols = splitLatexCols(row);
        const tds = cols
          .map((cell) => {
            const cellXml = new MathParser(cell.trim(), false, this.runtime).parseSequence();
            return `<mtd>${cellXml}</mtd>`;
          })
          .join("");
        return `<mtr>${tds}</mtr>`;
      })
      .join("");
    const table = `<mtable rowspacing="0.35em" columnspacing="0.8em">${mtrXml}</mtable>`;

    switch (baseEnv) {
      case "pmatrix":
        return `<mrow><mo stretchy="true">(</mo>${table}<mo stretchy="true">)</mo></mrow>`;
      case "bmatrix":
        return `<mrow><mo stretchy="true">[</mo>${table}<mo stretchy="true">]</mo></mrow>`;
      case "Bmatrix":
        return `<mrow><mo stretchy="true">{</mo>${table}<mo stretchy="true">}</mo></mrow>`;
      case "vmatrix":
        return `<mrow><mo stretchy="true">|</mo>${table}<mo stretchy="true">|</mo></mrow>`;
      case "Vmatrix":
        return `<mrow><mo stretchy="true">‖</mo>${table}<mo stretchy="true">‖</mo></mrow>`;
      case "cases":
      case "dcases":
        return `<mrow><mo stretchy="true">{</mo><mtable rowspacing="0.35em" columnspacing="1em" columnalign="left left">${rows
          .map((row) => {
            const cols = splitLatexCols(row);
            return `<mtr>${cols
              .map((c) => `<mtd>${new MathParser(c.trim(), false, this.runtime).parseSequence()}</mtd>`)
              .join("")}</mtr>`;
          })
          .join("")}</mtable></mrow>`;
      case "rcases":
        return `<mrow><mtable rowspacing="0.35em" columnspacing="1em" columnalign="left left">${rows
          .map((row) => {
            const cols = splitLatexCols(row);
            return `<mtr>${cols
              .map((c) => `<mtd>${new MathParser(c.trim(), false, this.runtime).parseSequence()}</mtd>`)
              .join("")}</mtr>`;
          })
          .join("")}</mtable><mo stretchy="true">}</mo></mrow>`;
      default:
        return table;
    }
  }
}

function splitLatexRows(body: string): string[] {
  const rows: string[] = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "{") depth++;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === "\\" && body[i + 1] === "\\") {
      rows.push(cur);
      cur = "";
      i++;
      // Optional \\[4pt] spacing argument
      if (body[i + 1] === "[") {
        const closeB = body.indexOf("]", i + 1);
        if (closeB > 0) i = closeB;
      }
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) rows.push(cur);
  return rows;
}

function splitLatexCols(row: string): string[] {
  const cols: string[] = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === "\\" && row[i + 1] === "&") {
      cur += "\\&";
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === "&") {
      cols.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  cols.push(cur);
  return cols;
}

export function renderLatexMathToMathML(
  tex: string,
  displayMode: boolean,
  runtime?: MathRuntimeContext
): string {
  return new MathParser(tex.trim(), displayMode, runtime).parse();
}

/* ==================== BRACE / MACRO HELPERS ==================== */

function readBalancedBraces(src: string, openPos: number): { value: string; nextPos: number } | null {
  if (src[openPos] !== "{") return null;
  let depth = 1;
  let i = openPos + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "{") depth++;
    else if (src[i] === "}") depth--;
    i++;
  }
  if (depth !== 0) return null;
  return { value: src.slice(openPos + 1, i - 1), nextPos: i };
}

function readBalancedBrackets(src: string, openPos: number): { value: string; nextPos: number } | null {
  if (src[openPos] !== "[") return null;
  let depth = 1;
  let i = openPos + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "[") depth++;
    else if (src[i] === "]") depth--;
    i++;
  }
  if (depth !== 0) return null;
  return { value: src.slice(openPos + 1, i - 1), nextPos: i };
}

function isEscapedChar(line: string, index: number): boolean {
  let backslashes = 0;
  for (let k = index - 1; k >= 0 && line[k] === "\\"; k--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

function stripLatexComments(source: string): string {
  let verbatimEnv: string | null = null;
  return source
    .split(/\r?\n/)
    .map((line) => {
      if (verbatimEnv) {
        const endRx = new RegExp(`\\\\end\\{${verbatimEnv.replace("*", "\\*")}\\}`);
        if (endRx.test(line)) {
          verbatimEnv = null;
        }
        return line;
      }
      // Strip unescaped % comments FIRST so a commented-out "% \begin{verbatim}" never disables comment stripping
      let uncommented = line;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "%" && !isEscapedChar(line, i)) {
          uncommented = line.slice(0, i);
          break;
        }
      }
      const vb = /\\begin\{(verbatim\*?|lstlisting|minted)\}/.exec(uncommented);
      if (vb) {
        const env = vb[1];
        const rest = uncommented.slice(vb.index + vb[0].length);
        const endRx = new RegExp(`\\\\end\\{${env.replace("*", "\\*")}\\}`);
        if (!endRx.test(rest)) {
          verbatimEnv = env;
        }
      }
      return uncommented;
    })
    .join("\n");
}

interface MacroDef {
  name: string;
  argCount: number;
  optionalDefault?: string;
  body: string;
}

function extractMacros(preamble: string): MacroDef[] {
  const macros: MacroDef[] = [];
  const rx = /\\(?:re|provide)?(?:new)?command\*?|\\DeclareRobustCommand\*?/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(preamble)) !== null) {
    let cursor = m.index + m[0].length;
    while (cursor < preamble.length && /\s/.test(preamble[cursor])) cursor++;
    let name = "";
    if (preamble[cursor] === "{") {
      const grp = readBalancedBraces(preamble, cursor);
      if (!grp) continue;
      const nm = /^\\([a-zA-Z]+)$/.exec(grp.value.trim());
      if (!nm) continue;
      name = nm[1];
      cursor = grp.nextPos;
    } else if (preamble[cursor] === "\\") {
      const nm = /^\\([a-zA-Z]+)/.exec(preamble.slice(cursor));
      if (!nm) continue;
      name = nm[1];
      cursor += nm[0].length;
    } else {
      continue;
    }
    while (cursor < preamble.length && /\s/.test(preamble[cursor])) cursor++;
    let argCount = 0;
    let optionalDefault: string | undefined;
    if (preamble[cursor] === "[") {
      const cb = preamble.indexOf("]", cursor);
      if (cb > cursor) {
        const parsed = Number.parseInt(preamble.slice(cursor + 1, cb).trim(), 10);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 9) argCount = parsed;
        cursor = cb + 1;
        while (cursor < preamble.length && /\s/.test(preamble[cursor])) cursor++;
        if (preamble[cursor] === "[") {
          const cb2 = preamble.indexOf("]", cursor);
          if (cb2 > cursor) {
            optionalDefault = preamble.slice(cursor + 1, cb2).trim();
            cursor = cb2 + 1;
          }
        }
      }
    }
    while (cursor < preamble.length && /\s/.test(preamble[cursor])) cursor++;
    const bodyGrp = readBalancedBraces(preamble, cursor);
    if (bodyGrp) {
      macros.push({
        name,
        argCount,
        ...(optionalDefault !== undefined ? { optionalDefault } : {}),
        body: bodyGrp.value,
      });
    }
  }

  // Also support mathtools \DeclarePairedDelimiter{\norm}{\lVert}{\rVert}
  const pairedRx = /\\DeclarePairedDelimiter\*?\s*\{?\\([a-zA-Z]+)\}?\s*\{([^}]+)\}\s*\{([^}]+)\}/g;
  while ((m = pairedRx.exec(preamble)) !== null) {
    macros.push({
      name: m[1],
      argCount: 1,
      body: `\\left${m[2]} #1 \\right${m[3]}`,
    });
  }

  return macros;
}

function expandMacros(text: string, macros: MacroDef[]): string {
  if (macros.length === 0) return text;
  let out = text;
  for (const mac of macros) {
    if (mac.argCount === 0) {
      const rx = new RegExp(`\\\\${mac.name}(?![a-zA-Z])`, "g");
      out = out.replace(rx, () => mac.body);
    } else {
      const marker = `\\${mac.name}`;
      let idx = out.indexOf(marker);
      let guard = 0;
      while (idx >= 0 && guard < 200) {
        guard++;
        let afterName = idx + marker.length;
        if (out[afterName] === "*") afterName++;
        if (/[a-zA-Z]/.test(out[afterName] || "")) {
          idx = out.indexOf(marker, afterName);
          continue;
        }
        let cursor = afterName;
        const args: string[] = [];
        let ok = true;
        for (let a = 0; a < mac.argCount; a++) {
          while (cursor < out.length && /\s/.test(out[cursor])) cursor++;
          if (a === 0 && mac.optionalDefault !== undefined) {
            if (out[cursor] === "[") {
              const cb = out.indexOf("]", cursor);
              if (cb > cursor) {
                args.push(out.slice(cursor + 1, cb));
                cursor = cb + 1;
                continue;
              }
            }
            args.push(mac.optionalDefault);
            continue;
          }
          const grp = readBalancedBraces(out, cursor);
          if (!grp) {
            ok = false;
            break;
          }
          args.push(grp.value);
          cursor = grp.nextPos;
        }
        if (!ok) {
          idx = out.indexOf(marker, afterName);
          continue;
        }
        let replaced = mac.body;
        args.forEach((val, aIdx) => {
          replaced = replaced.replace(new RegExp(`#${aIdx + 1}`, "g"), () => val);
        });
        out = out.slice(0, idx) + replaced + out.slice(cursor);
        idx = out.indexOf(marker, idx + replaced.length);
      }
    }
  }
  return out;
}

/* ==================== DIAGNOSTICS CHECKER ==================== */

function analyzeLatexDiagnostics(source: string): LatexDiagnostic[] {
  const diagnostics: LatexDiagnostic[] = [];
  const lines = source.split(/\r?\n/);
  const envStack: Array<{ name: string; line: number }> = [];
  const braceStack: number[] = [];
  let inVerbatimEnv: string | null = null;

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    // Strip unescaped comment
    let line = rawLine;
    for (let i = 0; i < rawLine.length; i++) {
      if (rawLine[i] === "%" && !isEscapedChar(rawLine, i)) {
        line = rawLine.slice(0, i);
        break;
      }
    }

    if (inVerbatimEnv) {
      const endVerbRx = new RegExp(`\\\\end\\{${inVerbatimEnv.replace("*", "\\*")}\\}`);
      if (endVerbRx.test(line)) {
        inVerbatimEnv = null;
        if (envStack.length > 0 && envStack[envStack.length - 1].name === "verbatim-like") {
          envStack.pop();
        }
      }
      return;
    }

    const startVerbM = /\\begin\{(verbatim\*?|lstlisting|minted)\}/.exec(line);
    if (startVerbM) {
      const env = startVerbM[1];
      const rest = line.slice(startVerbM.index + startVerbM[0].length);
      const endVerbRx = new RegExp(`\\\\end\\{${env.replace("*", "\\*")}\\}`);
      if (!endVerbRx.test(rest)) {
        inVerbatimEnv = env;
        envStack.push({ name: "verbatim-like", line: lineNum });
      }
      return;
    }

    // Check \begin{} and \end{}
    const envRx = /\\(begin|end)\{([^}]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = envRx.exec(line)) !== null) {
      const kind = m[1];
      const name = m[2].trim();
      if (kind === "begin") {
        envStack.push({ name, line: lineNum });
      } else {
        const top = envStack[envStack.length - 1];
        if (!top) {
          diagnostics.push({
            line: lineNum,
            severity: "error",
            message: `Unexpected \\end{${name}} without matching \\begin{${name}}.`,
          });
        } else if (top.name !== name) {
          diagnostics.push({
            line: lineNum,
            severity: "error",
            message: `Mismatched environment: expected \\end{${top.name}} (opened on line ${top.line}), found \\end{${name}}.`,
          });
          envStack.pop();
        } else {
          envStack.pop();
        }
      }
    }

    // Check unescaped braces & inline $ balance per line
    let inlineDollars = 0;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "{") braceStack.push(lineNum);
      else if (c === "}") {
        if (braceStack.length === 0) {
          diagnostics.push({
            line: lineNum,
            severity: "error",
            message: "Extra closing brace '}' with no matching '{'.",
          });
        } else {
          braceStack.pop();
        }
      } else if (c === "$") {
        if (line[i + 1] === "$") {
          i++;
        } else {
          inlineDollars++;
        }
      }
    }
    if (inlineDollars % 2 === 1) {
      diagnostics.push({
        line: lineNum,
        severity: "warning",
        message: "Odd number of inline math '$' delimiters on this line.",
      });
    }
  });

  for (const unclosed of envStack) {
    if (unclosed.name !== "verbatim-like") {
      diagnostics.push({
        line: unclosed.line,
        severity: "error",
        message: `Unclosed environment \\begin{${unclosed.name}}.`,
      });
    }
  }
  if (braceStack.length > 0) {
    diagnostics.push({
      line: braceStack[braceStack.length - 1],
      severity: "error",
      message: `${braceStack.length} unclosed '{' brace${braceStack.length > 1 ? "s" : ""}.`,
    });
  }

  return diagnostics.slice(0, 16);
}

/* ==================== FULL DOCUMENT COMPILER ==================== */

interface PageFootnote {
  num: number | string;
  html: string;
}

/** LaTeX \fnsymbol sequence used by \thanks inside \title / \author / \date */
const THANKS_SYMBOLS = ["*", "†", "‡", "§", "¶", "‖", "**", "††", "‡‡"];

function thanksSymbol(n: number): string {
  if (n >= 1 && n <= THANKS_SYMBOLS.length) return THANKS_SYMBOLS[n - 1];
  return String(n);
}

/** Remove \thanks{...} notes (with nested braces) from plain metadata strings */
function stripThanks(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const m = /^\\thanks(?![a-zA-Z])\s*/.exec(text.slice(i));
    if (m && text[i + m[0].length] === "{") {
      const grp = readBalancedBraces(text, i + m[0].length);
      if (grp) {
        i = grp.nextPos;
        continue;
      }
    }
    const fm = /^\\footnotemark(?![a-zA-Z])(?:\s*\[[^\]]*\])?/.exec(text.slice(i));
    if (fm) {
      i += fm[0].length;
      continue;
    }
    out += text[i];
    i++;
  }
  return out.replace(/\s*\\and\b\s*/g, ", ").trim();
}

/** Split an \author{...} string on top-level \and separators (ignoring \and inside braces like \thanks{...}) */
function splitTopLevelAnd(authorSrc: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < authorSrc.length; i++) {
    const ch = authorSrc[i];
    if (ch === "\\") {
      if (depth === 0) {
        const m = /^\\and(?![a-zA-Z])/.exec(authorSrc.slice(i));
        if (m) {
          parts.push(authorSrc.slice(start, i));
          i += m[0].length - 1;
          start = i + 1;
          continue;
        }
      }
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}" && depth > 0) depth--;
  }
  parts.push(authorSrc.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

interface BeamerCompiledSlide {
  frameNumber: number;
  noFrameNumbering: boolean;
  isPlain: boolean;
  vAlign: "top" | "center" | "bottom";
  titleHtml: string;
  subtitleHtml: string;
  plainTitle: string;
  sectionIdx: number;
  sectionTitle: string;
  subsectionTitle: string;
  bodyHtml: string;
  footnotesHtml: string;
  outlineId: string;
}

interface BeamerSectionEntry {
  index: number;
  title: string;
  outlineId: string;
  subsections: Array<{ index: number; title: string }>;
}

interface CompileContext {
  outline: LatexOutlineItem[];
  pageFootnotes: PageFootnote[];
  pageNumbers: number[];
  labels: Map<string, string>;
  labelKinds: Map<string, string>;
  labelTitles: Map<string, string>;
  bibKeys: Map<string, number>;
  bibEntries: BibEntry[];
  projectFiles: MoonLatexProjectFile[];
  assetUrls: Record<string, string>;
  graphicsPaths: string[];
  diagnostics: LatexDiagnostic[];
  missingFileSet: Set<string>;
  sec1: number;
  sec2: number;
  sec3: number;
  eqNum: number;
  totalEquations: number;
  thmCount: number;
  figCount: number;
  tblCount: number;
  algCount: number;
  footnoteCount: number;
  thanksCount: number;
  inTitleBlock: boolean;
  pageNum: number;
  customCounters: Map<string, number>;
  customColors: Map<string, string>;
  customTheorems: Map<string, string>;
  customEnvs: Map<string, ExtractedLatexEnvironment>;
  mathRuntime: MathRuntimeContext;
  pageLayout: LatexPageLayout;
  title: string;
  shortTitle: string;
  subtitle: string;
  author: string;
  shortAuthor: string;
  institute: string;
  shortInstitute: string;
  date: string;
  shortDate: string;
  titleGraphic: string;
  beamerLogo: string;
  isBeamer: boolean;
  beamerConfig: BeamerConfig;
  beamerSlides: BeamerCompiledSlide[];
  beamerSections: BeamerSectionEntry[];
  currentSectionIdx: number;
  currentSectionTitle: string;
  currentSubsectionTitle: string;
  currentFrameNumber: number;
  inBeamerFrame: boolean;
  inAtBeginHook: boolean;
  atBeginSectionBody: string;
  atBeginSectionStarred: string;
  atBeginSubsectionBody: string;
  findFrameLine: (rawTitle?: string) => number;
}

function recordMissingFileWarning(ctx: CompileContext, refPath: string, kindLabel: string): void {
  const key = `${kindLabel}:${refPath}`;
  if (ctx.missingFileSet.has(key)) return;
  ctx.missingFileSet.add(key);
  ctx.diagnostics.push({
    line: 1,
    severity: "warning",
    message: `${kindLabel} '${refPath}' was not found in Project Files.`,
  });
}

function resolveProjectImageUrl(file: MoonLatexProjectFile, ctx: CompileContext): string | null {
  const fromMap = ctx.assetUrls[file.id] || (file.blobKey ? ctx.assetUrls[file.blobKey] : "");
  const safeMap = sanitizeDisplayImageDataUrl(fromMap);
  if (safeMap) return safeMap;
  if (getFileExtension(file.path) === "svg" && typeof file.textContent === "string" && file.textContent.trim()) {
    return svgTextToSafeDataUrl(file.textContent);
  }
  const safeInline = sanitizeDisplayImageDataUrl(file.dataUrl);
  if (safeInline) return safeInline;
  if (file.blobKey) {
    const safeCached = sanitizeDisplayImageDataUrl(getCachedLatexAssetUrl(file.blobKey));
    if (safeCached) return safeCached;
  }
  return null;
}

function renderIncludeGraphicsHtml(
  rawOpt: string,
  rawPath: string,
  ctx: CompileContext,
  inline: boolean
): string {
  const cleanRef = rawPath.trim();
  const file = resolveProjectFile(cleanRef, ctx.projectFiles, {
    searchDirs: ctx.graphicsPaths,
    defaultExts: [".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".pdf", ".bmp", ".avif"],
  });

  if (!file) {
    recordMissingFileWarning(ctx, cleanRef, "Image/figure file");
    if (inline) {
      return `<span class="latex-fig-missing-inline" title="Upload this file in the Files panel">[Missing image: <code>${escapeHtml(
        cleanRef
      )}</code>]</span>`;
    }
    return `<div class="latex-fig-placeholder latex-fig-missing">Image not found: <code>${escapeHtml(
      cleanRef
    )}</code> — upload it in the <strong>Files</strong> panel.</div>`;
  }

  if (file.kind !== "image" && file.kind !== "pdf") {
    if (inline) {
      return `<span class="latex-fig-missing-inline">[Unsupported graphic: <code>${escapeHtml(
        file.path
      )}</code>]</span>`;
    }
    return `<div class="latex-fig-placeholder">Attached file <code>${escapeHtml(
      file.path
    )}</code> (${escapeHtml(file.kind)}) cannot be rendered via <code>\\includegraphics</code>.</div>`;
  }

  const displayUrl = resolveProjectImageUrl(file, ctx);
  if (!displayUrl) {
    if (inline) {
      return `<span class="latex-fig-missing-inline">[Loading <code>${escapeHtml(file.path)}</code>…]</span>`;
    }
    return `<div class="latex-fig-placeholder">Loading graphic asset: <code>${escapeHtml(
      file.path
    )}</code>…</div>`;
  }

  const opts = parseIncludeGraphicsOptions(rawOpt);
  const styles: string[] = ["max-width:100%"];
  if (opts.cssWidth) styles.push(`width:${opts.cssWidth}`);
  if (opts.cssHeight) {
    styles.push(`height:${opts.cssHeight}`);
    styles.push(opts.keepAspectRatio !== false ? "object-fit:contain" : "object-fit:fill");
  } else {
    styles.push("height:auto");
  }
  if (opts.angle !== undefined && opts.angle !== 0) {
    styles.push(`transform:rotate(${-opts.angle}deg)`);
  }

  const imgTag = `<img src="${escapeHtml(displayUrl)}" alt="${escapeHtml(
    file.path
  )}" class="latex-figure-img" style="${styles.join(";")}" />`;

  if (inline) {
    return `<span class="latex-fig-inline">${imgTag}</span>`;
  }
  return `<div class="latex-fig-wrap">${imgTag}</div>`;
}

function expandProjectTexInputs(
  src: string,
  projectFiles: MoonLatexProjectFile[],
  diagnostics: LatexDiagnostic[],
  stack = new Set<string>(),
  depth = 0
): string {
  if (projectFiles.length === 0 || depth > 8) return src;
  let out = "";
  let i = 0;
  while (i < src.length) {
    // Skip verbatim/verbatim*/lstlisting/minted environments untouched
    if (src.startsWith("\\begin{", i) && !isEscapedChar(src, i)) {
      const envM = /^\\begin\{(verbatim\*?|lstlisting|minted)\}/.exec(src.slice(i));
      if (envM) {
        const endMarker = `\\end{${envM[1]}}`;
        const endIdx = src.indexOf(endMarker, i + envM[0].length);
        if (endIdx >= 0) {
          out += src.slice(i, endIdx + endMarker.length);
          i = endIdx + endMarker.length;
          continue;
        }
      }
    }

    // Skip inline \verb|...| and \lstinline|...| untouched
    if (src[i] === "\\" && !isEscapedChar(src, i)) {
      const verbM = /^\\(verb\*?|lstinline)(?![a-zA-Z])/.exec(src.slice(i));
      if (verbM) {
        let cur = i + verbM[0].length;
        if (verbM[1] === "lstinline" && src[cur] === "[") {
          const cb = src.indexOf("]", cur);
          if (cb > cur) cur = cb + 1;
        }
        const delim = src[cur];
        if (delim) {
          const closeDelim = delim === "{" ? "}" : delim;
          const endIdx = src.indexOf(closeDelim, cur + 1);
          if (endIdx > cur) {
            out += src.slice(i, endIdx + 1);
            i = endIdx + 1;
            continue;
          }
        }
      }
    }

    if (src[i] === "\\" && !isEscapedChar(src, i)) {
      const m = /^\\(input|include|subfile)(?![a-zA-Z])\s*\{/.exec(src.slice(i));
      if (m) {
        const cmd = m[1];
        const grp = readBalancedBraces(src, i + m[0].length - 1);
        if (grp) {
          const refPath = grp.value.trim();
          const resolved = resolveProjectFile(refPath, projectFiles, {
            defaultExts: [".tex", ".latex", ".ltx"],
          });
          if (!resolved) {
            diagnostics.push({
              line: src.slice(0, i).split(/\r?\n/).length,
              severity: "warning",
              message: `Included file '${refPath}' was not found in Project Files.`,
            });
            out += `\\moonmissingfile{${refPath}}`;
            i = grp.nextPos;
            continue;
          }
          const normKey = normalizeProjectPath(resolved.path).toLowerCase();
          if (stack.has(normKey)) {
            diagnostics.push({
              line: src.slice(0, i).split(/\r?\n/).length,
              severity: "warning",
              message: `Circular \\${cmd}{${resolved.path}} include skipped.`,
            });
            i = grp.nextPos;
            continue;
          }
          const subRaw = resolved.textContent ?? "";
          let subClean = stripLatexComments(subRaw);
          // For \subfile, extract inside \begin{document}...\end{document} if present
          if (cmd === "subfile") {
            const bIdx = subClean.indexOf("\\begin{document}");
            const eIdx = subClean.lastIndexOf("\\end{document}");
            if (bIdx >= 0) {
              subClean = subClean.slice(
                bIdx + "\\begin{document}".length,
                eIdx > bIdx ? eIdx : undefined
              );
            }
          }
          const nextStack = new Set(stack);
          nextStack.add(normKey);
          const expandedSub = expandProjectTexInputs(
            subClean,
            projectFiles,
            diagnostics,
            nextStack,
            depth + 1
          );
          out += cmd === "include" ? `\n\\clearpage\n${expandedSub}\n\\clearpage\n` : `\n${expandedSub}\n`;
          i = grp.nextPos;
          continue;
        }
      }
    }

    out += src[i++];
  }
  return out;
}

function renderBibEntriesSection(entries: BibEntry[], ctx: CompileContext): string {
  if (entries.length === 0) {
    return `<section class="latex-bib"><h2 class="latex-h1">${escapeHtml(
      ctx.pageLayout.locale.references
    )}</h2><div class="latex-muted">No bibliography entries found in attached <code>.bib</code> files.</div></section>`;
  }
  const rowsHtml = entries
    .map((entry, idx) => {
      const num = ctx.bibKeys.get(entry.key) ?? idx + 1;
      const formattedTex = formatBibEntryLatex(entry);
      return `<div class="latex-bib-item"><span class="latex-bib-num">[${num}]</span><span>${renderInline(
        formattedTex,
        ctx
      )}</span></div>`;
    })
    .join("");
  return `<section class="latex-bib"><h2 class="latex-h1">${escapeHtml(
    ctx.pageLayout.locale.references
  )}</h2>${rowsHtml}</section>`;
}

function getCounterValue(ctx: CompileContext, rawName: string): number {
  const name = rawName.trim().toLowerCase();
  switch (name) {
    case "section":
      return ctx.sec1;
    case "subsection":
      return ctx.sec2;
    case "subsubsection":
      return ctx.sec3;
    case "equation":
      return ctx.eqNum;
    case "figure":
      return ctx.figCount;
    case "table":
      return ctx.tblCount;
    case "footnote":
      return ctx.footnoteCount;
    case "page":
      return ctx.pageNum;
    case "theorem":
    case "lemma":
    case "proposition":
    case "corollary":
    case "definition":
    case "example":
    case "remark":
    case "callout":
      return ctx.thmCount;
    default:
      return ctx.customCounters.get(name) ?? 0;
  }
}

function setCounterValue(ctx: CompileContext, rawName: string, value: number): void {
  if (!Number.isFinite(value)) return;
  const val = Math.trunc(value);
  const name = rawName.trim().toLowerCase();
  switch (name) {
    case "section":
      ctx.sec1 = val;
      break;
    case "subsection":
      ctx.sec2 = val;
      break;
    case "subsubsection":
      ctx.sec3 = val;
      break;
    case "equation":
      ctx.eqNum = val;
      break;
    case "figure":
      ctx.figCount = val;
      break;
    case "table":
      ctx.tblCount = val;
      break;
    case "footnote":
      ctx.footnoteCount = val;
      break;
    case "page":
      ctx.pageNum = val;
      if (ctx.pageNumbers.length > 0) {
        ctx.pageNumbers[ctx.pageNumbers.length - 1] = val;
      }
      break;
    case "theorem":
    case "lemma":
    case "proposition":
    case "corollary":
    case "definition":
    case "example":
    case "remark":
    case "callout":
      ctx.thmCount = val;
      break;
    default:
      ctx.customCounters.set(name, val);
      break;
  }
}

function stepCounterValue(ctx: CompileContext, rawName: string): void {
  const name = rawName.trim().toLowerCase();
  setCounterValue(ctx, name, getCounterValue(ctx, name) + 1);
  if (name === "section") {
    ctx.sec2 = 0;
    ctx.sec3 = 0;
  } else if (name === "subsection") {
    ctx.sec3 = 0;
  }
}

function parseCounterArg(raw: string, ctx: CompileContext): number | null {
  const trimmed = raw.trim();
  const valMatch = /^\\value\{([^}]+)\}$/.exec(trimmed);
  if (valMatch) {
    return getCounterValue(ctx, valMatch[1]);
  }
  const parsed = parseInt(trimmed, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function formatRoman(num: number, upper: boolean): string {
  if (num <= 0) return String(num);
  const pairs: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = Math.min(3999, num);
  let res = "";
  for (const [v, s] of pairs) {
    while (n >= v) {
      res += s;
      n -= v;
    }
  }
  return upper ? res : res.toLowerCase();
}

function formatAlph(num: number, upper: boolean): string {
  if (num < 1 || num > 26) return String(num);
  return String.fromCharCode((upper ? 64 : 96) + num);
}

function tryConsumeCounterCommand(
  src: string,
  cmd: string,
  afterCmd: number,
  ctx: CompileContext
): number | null {
  if (cmd === "setcounter" || cmd === "addtocounter") {
    let cursor = afterCmd;
    while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
    const nameGrp = readBalancedBraces(src, cursor);
    if (!nameGrp) return null;
    cursor = nameGrp.nextPos;
    while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
    const valGrp = readBalancedBraces(src, cursor);
    if (!valGrp) return null;
    const num = parseCounterArg(valGrp.value, ctx);
    if (num !== null) {
      if (cmd === "setcounter") {
        setCounterValue(ctx, nameGrp.value, num);
      } else {
        setCounterValue(ctx, nameGrp.value, getCounterValue(ctx, nameGrp.value) + num);
      }
    }
    return valGrp.nextPos;
  }
  if (cmd === "stepcounter" || cmd === "refstepcounter") {
    let cursor = afterCmd;
    while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
    const nameGrp = readBalancedBraces(src, cursor);
    if (!nameGrp) return null;
    stepCounterValue(ctx, nameGrp.value);
    return nameGrp.nextPos;
  }
  if (cmd === "newcounter") {
    let cursor = afterCmd;
    while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
    const nameGrp = readBalancedBraces(src, cursor);
    if (!nameGrp) return null;
    cursor = nameGrp.nextPos;
    while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
    if (src[cursor] === "[") {
      const cb = src.indexOf("]", cursor);
      if (cb > cursor) cursor = cb + 1;
    }
    const key = nameGrp.value.trim().toLowerCase();
    if (!ctx.customCounters.has(key)) {
      ctx.customCounters.set(key, 0);
    }
    return cursor;
  }
  return null;
}

function applyPreambleCounters(preamble: string, ctx: CompileContext): void {
  const rx = /\\(setcounter|addtocounter|stepcounter|refstepcounter|newcounter)(?![a-zA-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(preamble)) !== null) {
    const nextPos = tryConsumeCounterCommand(preamble, m[1], m.index + m[0].length, ctx);
    if (nextPos !== null) {
      rx.lastIndex = nextPos;
    }
  }
}

function renderFootnotesBlock(footnotes: PageFootnote[]): string {
  if (footnotes.length === 0) return "";
  const fnList = footnotes
    .map(
      (fn) =>
        `<div class="latex-footnote-item"><span class="latex-footnote-num">${escapeHtml(
          typeof fn.num === "number" ? `${fn.num}.` : fn.num
        )}</span><span>${fn.html}</span></div>`
    )
    .join("");
  return `<footer class="latex-footnotes"><hr class="latex-footnote-rule"/>${fnList}</footer>`;
}

const NATIVE_RUNTIME_COMMANDS = new Set([
  "dv", "pdv", "fdv", "dd", "abs", "norm", "qty", "pqty", "bqty", "Bqty", "vqty",
  "eval", "bra", "ket", "braket", "Bra", "Ket", "Braket", "ip", "op", "expval",
  "matrixel", "comm", "acomm", "pb", "order", "vb", "vu", "va", "grad", "curl",
  "laplacian", "mqty", "pmqty", "bmqty", "vmqty", "dmat", "imat", "zmat", "set", "Set",
  "SI", "si", "unit", "num", "ang", "SIrange", "qtyrange", "numrange",
  "ce", "cancel", "bcancel", "xcancel", "cancelto",
  "hl", "st", "ul", "so", "caps", "uwave", "uuline", "xout", "uline", "sout",
  "enquote", "textquote", "blockquote", "epigraph", "todo", "lipsum", "blindtext", "Blindtext",
  "cref", "Cref", "autoref", "nameref", "texorpdfstring", "nicefrac", "sfrac",
  "faIcon", "ding", "multirow", "makecell", "thead", "rowcolor", "cellcolor", "fcolorbox",
  "lstinline", "mintinline", "xrightarrow", "xleftarrow", "xRightarrow", "xLeftarrow",
  "xleftrightarrow", "prescript", "mathclap", "mathds", "mathbbm", "mathscr", "bm",
  "citep", "citet", "parencite", "textcite", "autocite", "Tr", "Res", "erf", "sech", "csch",
  "real", "imaginary", "xspace", "coloneqq", "eqqcolon",
]);

export function compileLatexDocument(
  source: string,
  loadedPackages: LoadedLatexPackageMap = {},
  options?: LatexCompileOptions
): CompiledLatexResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const projectFiles = options?.projectFiles ?? [];
  const assetUrls = options?.assetUrls ?? {};
  const diagnostics = analyzeLatexDiagnostics(source);

  const localStyleNameSet = new Set<string>();
  for (const pf of projectFiles) {
    if (pf.kind === "style") {
      const base = (normalizeProjectPath(pf.path).split("/").pop() || "").toLowerCase();
      if (base.endsWith(".sty") || base.endsWith(".cls")) {
        localStyleNameSet.add(base.replace(/\.(sty|cls)$/, ""));
      }
    }
  }

  // Add Overleaf-style diagnostics for any package that failed CTAN lookup (unless satisfied by a local .sty file)
  for (const rec of Object.values(loadedPackages)) {
    if (
      !rec.isDependency &&
      rec.status === "not-found" &&
      !localStyleNameSet.has(rec.name.toLowerCase())
    ) {
      diagnostics.push({
        line: rec.line || 1,
        severity: "warning",
        message: `Package '${rec.name}' was not found on CTAN. Check spelling or package name.`,
      });
    }
  }

  const rawLines = source.split(/\r?\n/);
  // Pre-scan section & frame line numbers from raw source so outline jumps land on exact source lines
  const sectionLineMap: Array<{ title: string; line: number }> = [];
  const frameLineMap: number[] = [];
  rawLines.forEach((ln, idx) => {
    const m = /\\(section|subsection|subsubsection)\*?(?:\[[^\]]*\])?\{([^}]*)\}/.exec(ln);
    if (m) {
      sectionLineMap.push({ title: m[2].trim(), line: idx + 1 });
    }
    if (/\\begin\{frame\}|\\frame(?:\s*<[^>]*>)?(?:\s*\[[^\]]*\])?\s*\{/.test(ln)) {
      frameLineMap.push(idx + 1);
    }
  });

  const cleanWithoutInputs = stripLatexComments(source);
  const clean = expandProjectTexInputs(cleanWithoutInputs, projectFiles, diagnostics);
  const beginDocIdx = clean.indexOf("\\begin{document}");
  const endDocIdx = clean.lastIndexOf("\\end{document}");

  const preamble = beginDocIdx >= 0 ? clean.slice(0, beginDocIdx) : clean;
  let body =
    beginDocIdx >= 0
      ? clean.slice(beginDocIdx + "\\begin{document}".length, endDocIdx > beginDocIdx ? endDocIdx : undefined)
      : clean;

  // Collect definitions from downloaded CTAN packages first, then local .sty/.cls files, then user preamble
  const customColors = new Map<string, string>();
  const customOperators = new Map<string, { text: string; limits: boolean }>();
  const customTheorems = new Map<string, string>();
  const customEnvs = new Map<string, ExtractedLatexEnvironment>();
  const pkgMacrosMap = new Map<string, MacroDef>();
  const activePackages: string[] = [];

  for (const [pkgKey, rec] of Object.entries(loadedPackages)) {
    if (rec.status === "not-found") continue;
    activePackages.push(rec.name);
    const payload = rec.payload;
    if (!payload) continue;
    for (const c of payload.colors) {
      const safeCss = resolveLatexColor(c.css);
      if (safeCss) customColors.set(c.name.toLowerCase(), safeCss);
    }
    for (const op of payload.mathOperators) {
      customOperators.set(op.name, { text: op.text, limits: op.limits });
    }
    for (const th of payload.theorems) {
      customTheorems.set(th.name, th.title);
    }
    for (const env of payload.environments) {
      customEnvs.set(env.name, env);
    }
    const isNativePkg = hasBuiltinPackageRuntime(rec.name);
    if (!isNativePkg) {
      for (const mac of payload.macros as ExtractedLatexMacro[]) {
        if (
          !NATIVE_RUNTIME_COMMANDS.has(mac.name) &&
          !NAMED_FUNCTIONS.has(mac.name) &&
          !LIMIT_FUNCTIONS.has(mac.name) &&
          !BIG_OPERATORS[mac.name] &&
          !GREEK_AND_SYMBOLS[mac.name] &&
          !PACKAGE_MATH_SYMBOLS[mac.name] &&
          !pkgMacrosMap.has(mac.name)
        ) {
          pkgMacrosMap.set(mac.name, {
            name: mac.name,
            argCount: mac.argCount,
            optionalDefault: mac.optionalDefault,
            body: mac.body,
          });
        }
      }
    }
    void pkgKey;
  }

  // Merge local project .sty / .cls files requested via \usepackage / \RequirePackage / \documentclass
  const localStySources: string[] = [];
  if (projectFiles.length > 0) {
    const requestedLocalNames = new Set<string>();
    const usePkgRx = /\\(?:usepackage|RequirePackage|documentclass)(?:\[[^\]]*\])?\{([^}]+)\}/g;
    let umMatch: RegExpExecArray | null;
    while ((umMatch = usePkgRx.exec(preamble)) !== null) {
      for (const part of umMatch[1].split(",")) {
        const nm = part.trim();
        if (nm) requestedLocalNames.add(nm);
      }
    }
    for (const reqName of requestedLocalNames) {
      const styFile = resolveProjectFile(reqName, projectFiles, {
        defaultExts: [".sty", ".cls"],
      });
      if (styFile && styFile.kind === "style" && styFile.textContent) {
        localStySources.push(stripLatexComments(styFile.textContent));
        if (!activePackages.includes(reqName)) activePackages.push(reqName);
      }
    }
  }
  const effectivePreamble =
    localStySources.length > 0 ? `${localStySources.join("\n")}\n${preamble}` : preamble;

  // Extract \definecolor, \colorlet, \DeclareMathOperator, \newtheorem, \newenvironment from local .sty + user preamble
  let pm: RegExpExecArray | null;
  const defColRx = /\\definecolor(?:\[[^\]]*\])?\{([^}]+)\}\{([^}]+)\}\{([^}]+)\}/g;
  while ((pm = defColRx.exec(effectivePreamble)) !== null) {
    const css = parseColorModelSpec(pm[2], pm[3]);
    if (css) customColors.set(pm[1].trim().toLowerCase(), css);
  }
  const colLetRx = /\\colorlet\{([^}]+)\}\{([^}]+)\}/g;
  while ((pm = colLetRx.exec(effectivePreamble)) !== null) {
    const resolved = resolveLatexColor(pm[2], customColors);
    if (resolved) customColors.set(pm[1].trim().toLowerCase(), resolved);
  }
  const opRx = /\\DeclareMathOperator(\*?)\s*\{?\\([a-zA-Z]+)\}?\s*\{([^}]+)\}/g;
  while ((pm = opRx.exec(effectivePreamble)) !== null) {
    customOperators.set(pm[2], {
      text: pm[3].replace(/\\[,;:]/g, " ").replace(/[{}]/g, "").trim(),
      limits: pm[1] === "*",
    });
  }
  const thmRx = /\\newtheorem\*?\s*\{([a-zA-Z][a-zA-Z0-9*-]*)\}\s*(?:\[[^\]]*\]\s*)?\{([^}]+)\}/g;
  while ((pm = thmRx.exec(effectivePreamble)) !== null) {
    customTheorems.set(pm[1].trim(), pm[2].trim());
  }
  const envDefRx = /\\(?:re)?newenvironment\*?\s*\{([a-zA-Z][a-zA-Z0-9*-]*)\}\s*\{/g;
  while ((pm = envDefRx.exec(effectivePreamble)) !== null) {
    const envName = pm[1].trim();
    const bGrp = readBalancedBraces(effectivePreamble, pm.index + pm[0].length - 1);
    if (bGrp) {
      let cur = bGrp.nextPos;
      while (cur < effectivePreamble.length && /\s/.test(effectivePreamble[cur])) cur++;
      const eGrp = readBalancedBraces(effectivePreamble, cur);
      if (eGrp) {
        customEnvs.set(envName, {
          name: envName,
          argCount: 0,
          beginCode: bGrp.value,
          endCode: eGrp.value,
        });
      }
    }
  }

  // Merge package macros + local .sty macros + user preamble macros (user macros take precedence!)
  const userMacros = extractMacros(effectivePreamble);
  for (const um of userMacros) {
    pkgMacrosMap.set(um.name, um);
  }
  const allMacros = Array.from(pkgMacrosMap.values());
  body = expandMacros(body, allMacros);

  const pageLayout = extractPackagePageLayout(effectivePreamble, loadedPackages, customColors);
  const beamerConfig = parseBeamerConfig(effectivePreamble, clean, customColors);
  const graphicsPaths = extractGraphicsPaths(clean);
  const mathRuntime: MathRuntimeContext = {
    customOperators,
    customColors,
    hasSiunitx: Boolean(loadedPackages["siunitx"]),
    hasPhysics: Boolean(loadedPackages["physics"]),
  };

  const extractAllMetaWithShort = (cmd: string): Array<{ value: string; short: string }> => {
    const results: Array<{ value: string; short: string }> = [];
    const rx = new RegExp(`\\\\${cmd}(?![a-zA-Z])`, "g");
    let m: RegExpExecArray | null;
    while ((m = rx.exec(clean)) !== null) {
      // Skip macro definitions like \renewcommand{\title}{...} or \newcommand\title{...}
      const before = clean.slice(Math.max(0, m.index - 40), m.index);
      if (/\\(?:re|provide)?(?:new)?command\*?\s*\{?\s*$/.test(before)) continue;
      let cur = m.index + m[0].length;
      while (cur < clean.length && /\s/.test(clean[cur])) cur++;
      let shortVal = "";
      if (clean[cur] === "[") {
        const br = readBalancedBrackets(clean, cur);
        if (br) {
          shortVal = expandMacros(br.value.trim(), allMacros);
          cur = br.nextPos;
          while (cur < clean.length && /\s/.test(clean[cur])) cur++;
        }
      }
      if (clean[cur] === "{") {
        const grp = readBalancedBraces(clean, cur);
        if (grp) {
          results.push({
            value: expandMacros(grp.value.trim(), allMacros),
            short: shortVal,
          });
          rx.lastIndex = grp.nextPos;
        }
      }
    }
    return results;
  };
  const extractMetaEntry = (cmd: string): { value: string; short: string } | null => {
    const all = extractAllMetaWithShort(cmd);
    return all.length > 0 ? all[all.length - 1] : null;
  };

  // Extract Beamer \AtBeginSection[starred]{body} and \AtBeginSubsection[starred]{body} from preamble
  const extractAtBeginHook = (
    hookName: "AtBeginSection" | "AtBeginSubsection"
  ): { main: string; starred: string } => {
    let main = "";
    let starred = "";
    const rx = new RegExp(`\\\\${hookName}(?![a-zA-Z])`, "g");
    let hm: RegExpExecArray | null;
    while ((hm = rx.exec(effectivePreamble)) !== null) {
      let cur = hm.index + hm[0].length;
      while (cur < effectivePreamble.length && /\s/.test(effectivePreamble[cur])) cur++;
      let st = "";
      if (effectivePreamble[cur] === "[") {
        const br = readBalancedBrackets(effectivePreamble, cur);
        if (br) {
          st = br.value.trim();
          cur = br.nextPos;
          while (cur < effectivePreamble.length && /\s/.test(effectivePreamble[cur])) cur++;
        }
      }
      if (effectivePreamble[cur] === "{") {
        const grp = readBalancedBraces(effectivePreamble, cur);
        if (grp) {
          main = expandMacros(grp.value.trim(), allMacros);
          starred = expandMacros(st, allMacros);
          rx.lastIndex = grp.nextPos;
        }
      }
    }
    return { main, starred };
  };
  const atBeginSec = beamerConfig.isBeamer
    ? extractAtBeginHook("AtBeginSection")
    : { main: "", starred: "" };
  const atBeginSubsec = beamerConfig.isBeamer
    ? extractAtBeginHook("AtBeginSubsection")
    : { main: "", starred: "" };

  const todayStr = new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const titleEntry = extractMetaEntry("title");
  const title = titleEntry?.value ?? "";
  const shortTitle = titleEntry?.short || title;
  const subtitleEntry = extractMetaEntry("subtitle");
  const subtitle = subtitleEntry?.value ?? "";
  const authorEntries = extractAllMetaWithShort("author").filter((a) => a.value);
  const author = authorEntries.map((a) => a.value).join(" \\and ");
  const shortAuthor =
    authorEntries
      .map((a) => a.short || a.value)
      .filter(Boolean)
      .join(", ") || "";
  const instEntries = extractAllMetaWithShort("institute").filter((a) => a.value);
  const institute = instEntries.map((a) => a.value).join(" \\and ");
  const shortInstitute =
    instEntries
      .map((a) => a.short || a.value)
      .filter(Boolean)
      .join(", ") || "";
  const dateEntry = extractMetaEntry("date");
  // \date{} intentionally suppresses the date; only a missing \date falls back to \today
  const date =
    dateEntry === null ? todayStr : dateEntry.value.replace(/\\today\b/g, todayStr);
  const shortDate =
    dateEntry === null
      ? todayStr
      : (dateEntry.short || dateEntry.value).replace(/\\today\b/g, todayStr);
  const titleGraphic = extractMetaEntry("titlegraphic")?.value ?? "";
  const beamerLogo = extractMetaEntry("logo")?.value ?? "";

  let frameLineCursor = 0;
  const findFrameLine = (): number => {
    if (frameLineCursor < frameLineMap.length) {
      return frameLineMap[frameLineCursor++];
    }
    return 1;
  };

  const ctx: CompileContext = {
    outline: [],
    pageFootnotes: [],
    pageNumbers: [1],
    labels: new Map(),
    labelKinds: new Map(),
    labelTitles: new Map(),
    bibKeys: new Map(),
    bibEntries: [],
    projectFiles,
    assetUrls,
    graphicsPaths,
    diagnostics,
    missingFileSet: new Set(),
    sec1: 0,
    sec2: 0,
    sec3: 0,
    eqNum: 0,
    totalEquations: 0,
    thmCount: 0,
    figCount: 0,
    tblCount: 0,
    algCount: 0,
    footnoteCount: 0,
    thanksCount: 0,
    inTitleBlock: false,
    pageNum: 1,
    customCounters: new Map(),
    customColors,
    customTheorems,
    customEnvs,
    mathRuntime,
    pageLayout,
    title,
    shortTitle,
    subtitle,
    author,
    shortAuthor,
    institute,
    shortInstitute,
    date,
    shortDate,
    titleGraphic,
    beamerLogo,
    isBeamer: beamerConfig.isBeamer,
    beamerConfig,
    beamerSlides: [],
    beamerSections: [],
    currentSectionIdx: 0,
    currentSectionTitle: "",
    currentSubsectionTitle: "",
    currentFrameNumber: 0,
    inBeamerFrame: false,
    inAtBeginHook: false,
    atBeginSectionBody: atBeginSec.main,
    atBeginSectionStarred: atBeginSec.starred,
    atBeginSubsectionBody: atBeginSubsec.main,
    findFrameLine,
  };

  if (beginDocIdx >= 0) {
    applyPreambleCounters(preamble, ctx);
  }

  // Pre-index bibliography items (inline \bibitem + attached .bib files) so \cite{key} resolves everywhere
  let bibCounter = 0;
  const bibRx = /\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g;
  let bm: RegExpExecArray | null;
  while ((bm = bibRx.exec(body)) !== null) {
    bibCounter++;
    ctx.bibKeys.set(bm[1].trim(), bibCounter);
  }

  if (projectFiles.length > 0) {
    const referencedBibFiles: MoonLatexProjectFile[] = [];
    const seenBibIds = new Set<string>();
    const bibRefRx = /\\(?:bibliography|addbibresource)\{([^}]+)\}/g;
    let brm: RegExpExecArray | null;
    while ((brm = bibRefRx.exec(clean)) !== null) {
      for (const name of brm[1].split(",")) {
        const trimmedName = name.trim();
        if (!trimmedName) continue;
        const resolved = resolveProjectFile(trimmedName, projectFiles, {
          defaultExts: [".bib"],
        });
        if (resolved && !seenBibIds.has(resolved.id)) {
          seenBibIds.add(resolved.id);
          referencedBibFiles.push(resolved);
        }
      }
    }
    // Also index any attached .bib files so citations resolve cleanly even before adding \bibliography
    for (const pf of projectFiles) {
      if (pf.kind === "bib" && !seenBibIds.has(pf.id)) {
        seenBibIds.add(pf.id);
        referencedBibFiles.push(pf);
      }
    }
    for (const bf of referencedBibFiles) {
      const parsedEntries = parseBibTeX(bf.textContent || "");
      for (const entry of parsedEntries) {
        if (!ctx.bibKeys.has(entry.key)) {
          bibCounter++;
          ctx.bibKeys.set(entry.key, bibCounter);
          ctx.bibEntries.push(entry);
        }
      }
    }
  }

  let sectionCursor = 0;
  const findSectionLine = (rawTitle: string): number => {
    for (let i = sectionCursor; i < sectionLineMap.length; i++) {
      if (sectionLineMap[i].title === rawTitle.trim()) {
        sectionCursor = i + 1;
        return sectionLineMap[i].line;
      }
    }
    return 1;
  };

  // Render body blocks
  let html = renderBlocks(body, ctx, findSectionLine);

  // Append footnotes for the final page if any exist (non-Beamer; Beamer flushes per frame)
  if (!ctx.isBeamer && ctx.pageFootnotes.length > 0) {
    html += renderFootnotesBlock(ctx.pageFootnotes);
    ctx.pageFootnotes = [];
  }

  const resolveRefsAndTokens = (inputHtml: string, totalFramesCount: number): string => {
    let resolvedHtml = inputHtml.replace(
      /<!--MOON_BEAMER_TOTAL_FRAMES-->/g,
      String(totalFramesCount)
    );

    // Resolve \tableofcontents placeholders (supports multiple occurrences & Beamer [currentsection])
    resolvedHtml = resolvedHtml.replace(
      /<!--MOON_TOC(?::([^>]*))?-->/g,
      (_, spec?: string) => {
        if (ctx.isBeamer) {
          const parts = (spec || "").split(":");
          const mode = parts[0] || "all";
          const activeSecIdx = parts[1] ? Number.parseInt(parts[1], 10) : 0;
          const hideSubs = parts.includes("hidesubs");
          const hideOtherSubs = parts.includes("hideothersubs");
          if (ctx.beamerSections.length === 0) {
            return `<div class="latex-beamer-toc"><div class="latex-muted">Add <code>\\section{...}</code> commands to populate the outline.</div></div>`;
          }
          const rows = ctx.beamerSections
            .map((sec) => {
              const dimmed =
                mode === "currentsection" && activeSecIdx > 0 && sec.index !== activeSecIdx;
              const subsHtml =
                !hideSubs &&
                sec.subsections.length > 0 &&
                (!hideOtherSubs || !dimmed)
                  ? sec.subsections
                      .map(
                        (sub) =>
                          `<div class="latex-beamer-toc-sub${dimmed ? " dimmed" : ""}">${escapeHtml(
                            `${sec.index}.${sub.index}`
                          )} ${escapeHtml(sub.title)}</div>`
                      )
                      .join("")
                  : "";
              return `<div class="latex-beamer-toc-item${dimmed ? " dimmed" : ""}"><span class="latex-beamer-toc-badge">${sec.index}</span><span>${escapeHtml(
                sec.title
              )}</span></div>${subsHtml}`;
            })
            .join("");
          return `<nav class="latex-beamer-toc">${rows}</nav>`;
        }

        const tocItems = ctx.outline
          .map(
            (item) =>
              `<div class="latex-toc-row latex-toc-l${item.level}"><span class="latex-toc-num">${escapeHtml(
                item.number
              )}</span><span>${escapeHtml(item.title)}</span></div>`
          )
          .join("");
        return `<nav class="latex-toc"><div class="latex-toc-title">${escapeHtml(
          ctx.pageLayout.locale.contents
        )}</div>${
          tocItems || `<div class="latex-muted">No numbered sections yet.</div>`
        }</nav>`;
      }
    );

    // Resolve forward \ref{} / \eqref{} / \cref{} / \Cref{} / \autoref{} / \nameref{} references
    resolvedHtml = resolvedHtml.replace(
      /<span data-latex-ref="([^"]+)" data-eq="(0|1|cref|Cref|autoref|nameref)"><\/span>/g,
      (_, key: string, mode: string) => {
        const resolved = ctx.labels.get(key) || "??";
        if (mode === "1") {
          return `<span class="latex-ref">(${escapeHtml(resolved)})</span>`;
        }
        if (mode === "nameref") {
          const titleTxt = ctx.labelTitles.get(key) || resolved;
          return `<span class="latex-ref">${escapeHtml(titleTxt)}</span>`;
        }
        if (mode === "cref" || mode === "Cref" || mode === "autoref") {
          const kind = ctx.labelKinds.get(key) || "";
          const cap = mode !== "cref";
          const kindMap: Record<string, [string, string]> = {
            equation: ["eq.", "Eq."],
            section: ["section", "Section"],
            figure: ["fig.", "Figure"],
            table: ["table", "Table"],
            theorem: ["theorem", "Theorem"],
            lemma: ["lemma", "Lemma"],
            proposition: ["proposition", "Proposition"],
            corollary: ["corollary", "Corollary"],
            definition: ["definition", "Definition"],
            algorithm: ["algorithm", "Algorithm"],
            frame: ["slide", "Slide"],
          };
          const pair = kindMap[kind];
          const prefix = pair ? (cap ? pair[1] : pair[0]) : "";
          const val = kind === "equation" ? `(${resolved})` : resolved;
          return `<span class="latex-ref">${prefix ? `${escapeHtml(prefix)} ` : ""}${escapeHtml(val)}</span>`;
        }
        return `<span class="latex-ref">${escapeHtml(resolved)}</span>`;
      }
    );

    return resolvedHtml;
  };

  let pages: LatexCompiledPage[];
  let joinedHtml: string;

  if (ctx.isBeamer) {
    const totalNumberedFrames = Math.max(1, ctx.currentFrameNumber);
    const cfg = ctx.beamerConfig;
    const styleCls = `beamer-style-${cfg.palette.layoutStyle}`;
    const shortAuthorHtml = ctx.shortAuthor
      ? renderInline(stripThanks(ctx.shortAuthor).replace(/\\inst\{[^}]*\}/g, ""), ctx)
      : "";
    const shortInstHtml = ctx.shortInstitute
      ? renderInline(stripThanks(ctx.shortInstitute).replace(/\\inst\{[^}]*\}/g, ""), ctx)
      : "";
    const footLeft =
      shortAuthorHtml && shortInstHtml
        ? `${shortAuthorHtml} (${shortInstHtml})`
        : shortAuthorHtml || shortInstHtml;
    const footCenter = ctx.shortTitle ? renderInline(stripThanks(ctx.shortTitle), ctx) : "";
    const footDate = ctx.shortDate ? renderInline(stripThanks(ctx.shortDate), ctx) : "";
    const logoHtml = ctx.beamerLogo
      ? `<div class="latex-beamer-logo">${renderInline(ctx.beamerLogo, ctx)}</div>`
      : "";

    const renderedSectionAnchors = new Set<number>();

    const assembleBeamerSlideHtml = (slide: BeamerCompiledSlide): string => {
      let secAnchorHtml = "";
      if (slide.sectionIdx > 0 && !renderedSectionAnchors.has(slide.sectionIdx)) {
        const secEntry = ctx.beamerSections.find((s) => s.index === slide.sectionIdx);
        if (secEntry?.outlineId) {
          renderedSectionAnchors.add(slide.sectionIdx);
          secAnchorHtml = `<span id="${escapeHtml(secEntry.outlineId)}" class="sr-only"></span>`;
        }
      }
      const headlineHtml =
        !slide.isPlain && cfg.showHeadline && ctx.beamerSections.length > 0
          ? `<div class="latex-beamer-headline">${ctx.beamerSections
              .map(
                (sec) =>
                  `<span class="latex-beamer-headline-sec${
                    sec.index === slide.sectionIdx ? " active" : ""
                  }"><span class="latex-beamer-headline-dot"></span>${escapeHtml(sec.title)}</span>`
              )
              .join("")}</div>`
          : "";

      const headerHtml =
        slide.titleHtml || slide.subtitleHtml
          ? `<header class="latex-beamer-header">${
              slide.titleHtml
                ? `<h2 class="latex-beamer-frametitle">${slide.titleHtml}</h2>`
                : ""
            }${
              slide.subtitleHtml
                ? `<div class="latex-beamer-framesubtitle">${slide.subtitleHtml}</div>`
                : ""
            }</header>`
          : "";

      const pct = Math.min(
        100,
        Math.max(4, Math.round((Math.max(1, slide.frameNumber) / totalNumberedFrames) * 100))
      );
      const progressHtml =
        !slide.isPlain && cfg.showProgressBar && (slide.titleHtml || slide.frameNumber > 1)
          ? `<div class="latex-beamer-progress"><div class="latex-beamer-progress-bar" style="width:${pct}%"></div></div>`
          : "";

      const numBadge = slide.noFrameNumbering
        ? ""
        : `${slide.frameNumber} / ${totalNumberedFrames}`;

      let footlineHtml = "";
      if (!slide.isPlain && cfg.showFootline) {
        if (cfg.minimalFootline) {
          footlineHtml = `<footer class="latex-beamer-footline minimal"><span class="latex-beamer-foot-left">${footCenter}</span><span class="latex-beamer-foot-right">${escapeHtml(
            numBadge
          )}</span></footer>`;
        } else {
          const rightPart = [footDate, numBadge].filter(Boolean).join(" · ");
          footlineHtml = `<footer class="latex-beamer-footline"><span class="latex-beamer-foot-left">${footLeft}</span><span class="latex-beamer-foot-center">${footCenter}</span><span class="latex-beamer-foot-right">${rightPart}</span></footer>`;
        }
      }

      const bodyResolved = resolveRefsAndTokens(slide.bodyHtml, totalNumberedFrames);
      const fnResolved = slide.footnotesHtml
        ? resolveRefsAndTokens(slide.footnotesHtml, totalNumberedFrames)
        : "";

      return `<div id="${escapeHtml(slide.outlineId)}" class="latex-beamer-slide ${styleCls}">${secAnchorHtml}${headlineHtml}${headerHtml}${progressHtml}<div class="latex-beamer-body valign-${slide.vAlign}">${bodyResolved}${fnResolved}</div>${
        slide.isPlain ? "" : logoHtml
      }${footlineHtml}</div>`;
    };

    const builtPages: LatexCompiledPage[] = [];
    // Walk output stream so frames and any stray loose content stay in exact document order
    const slideTokenRx = /<!--MOON_BEAMER_SLIDE:(\d+)-->/g;
    let lastPos = 0;
    let sm: RegExpExecArray | null;
    while ((sm = slideTokenRx.exec(html)) !== null) {
      const beforeLoose = html.slice(lastPos, sm.index).replace(/<!--MOON_PAGE_BREAK-->/g, "").trim();
      if (beforeLoose) {
        const looseHtml = resolveRefsAndTokens(beforeLoose, totalNumberedFrames);
        builtPages.push({
          pageNumber: builtPages.length + 1,
          html: `<div class="latex-beamer-slide ${styleCls}"><div class="latex-beamer-body valign-center">${looseHtml}</div></div>`,
        });
      }
      const sIdx = Number.parseInt(sm[1], 10);
      const slide = ctx.beamerSlides[sIdx];
      if (slide) {
        builtPages.push({
          pageNumber: slide.frameNumber || builtPages.length + 1,
          html: assembleBeamerSlideHtml(slide),
          slideTitle: slide.plainTitle || undefined,
          slideSection: slide.sectionTitle || undefined,
          isPlainSlide: slide.isPlain,
        });
      }
      lastPos = sm.index + sm[0].length;
    }
    const trailingLoose = html.slice(lastPos).replace(/<!--MOON_PAGE_BREAK-->/g, "").trim();
    if (trailingLoose) {
      const looseHtml = resolveRefsAndTokens(trailingLoose, totalNumberedFrames);
      builtPages.push({
        pageNumber: builtPages.length + 1,
        html: `<div class="latex-beamer-slide ${styleCls}"><div class="latex-beamer-body valign-center">${looseHtml}</div></div>`,
      });
    }

    if (builtPages.length === 0) {
      pages = [{ pageNumber: 1, html: "" }];
    } else {
      pages = builtPages;
    }
    joinedHtml = pages.map((p) => p.html).join("\n");
  } else {
    html = resolveRefsAndTokens(html, 1);
    // Split compiled output into discrete pages on \newpage / \clearpage / \pagebreak
    const rawPageChunks = html.split("<!--MOON_PAGE_BREAK-->");
    pages = rawPageChunks.map((chunk, idx) => ({
      pageNumber: ctx.pageNumbers[idx] ?? idx + 1,
      html: chunk.trim(),
    }));
    joinedHtml = pages.map((p) => p.html).join("\n");
  }

  const plainWords = body
    .replace(/\\(setcounter|addtocounter|stepcounter|refstepcounter|newcounter)\{[^}]*\}(?:\{[^}]*\})?/g, " ")
    .replace(/\\[a-zA-Z]+\*?/g, " ")
    .replace(/[{}$\\[\]]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const compileMs = Math.max(
    1,
    Math.round(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0) * 10) / 10
  );

  return {
    html: joinedHtml,
    pages,
    title: stripThanks(title) || "Untitled LaTeX Document",
    author: stripThanks(author),
    date: stripThanks(date),
    outline: ctx.outline,
    diagnostics,
    wordCount: plainWords,
    equationCount: ctx.totalEquations,
    sectionCount: ctx.isBeamer ? ctx.beamerSections.length : ctx.outline.length,
    compileMs,
    pageLayout,
    activePackages,
    documentClass: beamerConfig.documentClass || "article",
    isBeamer: beamerConfig.isBeamer,
    beamerConfig: beamerConfig.isBeamer ? beamerConfig : undefined,
  };
}

function renderBlocks(
  src: string,
  ctx: CompileContext,
  findSectionLine: (rawTitle: string) => number
): string {
  const out: string[] = [];
  let pos = 0;
  let paragraphBuf = "";

  const flushParagraph = () => {
    const trimmed = paragraphBuf.trim();
    paragraphBuf = "";
    if (!trimmed) return;
    out.push(`<p>${renderInline(trimmed, ctx)}</p>`);
  };

  while (pos < src.length) {
    // Blank line ends paragraph
    if (src[pos] === "\n") {
      let nlCount = 0;
      let j = pos;
      while (j < src.length && (src[j] === "\n" || src[j] === " " || src[j] === "\t")) {
        if (src[j] === "\n") nlCount++;
        j++;
      }
      if (nlCount >= 2) {
        flushParagraph();
        pos = j;
        continue;
      }
      paragraphBuf += " ";
      pos++;
      continue;
    }

    // Display math $$...$$
    if (src[pos] === "$" && src[pos + 1] === "$") {
      const end = src.indexOf("$$", pos + 2);
      if (end > pos) {
        flushParagraph();
        const tex = src.slice(pos + 2, end);
        ctx.totalEquations++;
        out.push(
          `<div class="latex-math-display">${renderLatexMathToMathML(tex, true, ctx.mathRuntime)}</div>`
        );
        pos = end + 2;
        continue;
      }
    }

    // Display math \[ ... \]
    if (src[pos] === "\\" && src[pos + 1] === "[") {
      const end = src.indexOf("\\]", pos + 2);
      if (end > pos) {
        flushParagraph();
        const tex = src.slice(pos + 2, end);
        ctx.totalEquations++;
        out.push(
          `<div class="latex-math-display">${renderLatexMathToMathML(tex, true, ctx.mathRuntime)}</div>`
        );
        pos = end + 2;
        continue;
      }
    }

    // Block commands
    if (src[pos] === "\\") {
      const cmdMatch = /^\\([a-zA-Z]+)(\*?)/.exec(src.slice(pos));
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        const starred = cmdMatch[2] === "*";
        const afterCmd = pos + cmdMatch[0].length;

        // Counter directives (\setcounter, \addtocounter, \stepcounter, \refstepcounter, \newcounter)
        const afterCounter = tryConsumeCounterCommand(src, cmd, afterCmd, ctx);
        if (afterCounter !== null) {
          pos = afterCounter;
          continue;
        }

        // Ignore preamble/meta/package/beamer configuration directives if written in body
        if (
          cmd === "documentclass" ||
          cmd === "usepackage" ||
          cmd === "RequirePackage" ||
          cmd === "title" ||
          cmd === "subtitle" ||
          cmd === "author" ||
          cmd === "institute" ||
          cmd === "date" ||
          cmd === "titlegraphic" ||
          cmd === "logo" ||
          cmd === "usetheme" ||
          cmd === "usecolortheme" ||
          cmd === "usefonttheme" ||
          cmd === "useinnertheme" ||
          cmd === "useoutertheme" ||
          cmd === "setbeamercovered" ||
          cmd === "AtBeginSection" ||
          cmd === "AtBeginSubsection" ||
          cmd === "AtBeginPart" ||
          cmd === "pagestyle" ||
          cmd === "thispagestyle" ||
          cmd === "bibliographystyle" ||
          cmd === "addbibresource" ||
          cmd === "geometry" ||
          cmd === "newgeometry" ||
          cmd === "hypersetup" ||
          cmd === "usetikzlibrary" ||
          cmd === "lstset" ||
          cmd === "captionsetup" ||
          cmd === "graphicspath" ||
          cmd === "setstretch" ||
          cmd === "lhead" ||
          cmd === "chead" ||
          cmd === "rhead" ||
          cmd === "lfoot" ||
          cmd === "cfoot" ||
          cmd === "rfoot" ||
          cmd === "fancyhead" ||
          cmd === "fancyfoot" ||
          cmd === "fancyhf" ||
          cmd === "pagecolor"
        ) {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) cursor = br.nextPos;
            while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          }
          const grp = readBalancedBraces(src, cursor);
          pos = grp ? grp.nextPos : afterCmd;
          continue;
        }

        // Two-argument Beamer template/color/font configuration commands
        if (
          cmd === "setbeamertemplate" ||
          cmd === "setbeamercolor" ||
          cmd === "setbeamerfont" ||
          cmd === "addtobeamertemplate"
        ) {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          const g1 = readBalancedBraces(src, cursor);
          if (g1) {
            cursor = g1.nextPos;
            while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            if (src[cursor] === "[") {
              const br = readBalancedBrackets(src, cursor);
              if (br) cursor = br.nextPos;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
            if (src[cursor] === "[") {
              const br2 = readBalancedBrackets(src, cursor);
              if (br2) cursor = br2.nextPos;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
            const g2 = readBalancedBraces(src, cursor);
            if (g2) {
              cursor = g2.nextPos;
              if (cmd === "addtobeamertemplate") {
                while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
                const g3 = readBalancedBraces(src, cursor);
                if (g3) cursor = g3.nextPos;
              }
            }
            pos = cursor;
            continue;
          }
        }

        // Beamer zero-arg transitions, navigation suppression & speaker notes
        if (
          cmd === "beamertemplatenavigationsymbolsempty" ||
          cmd === "transfade" ||
          cmd === "transdissolve" ||
          cmd === "transwipe" ||
          cmd === "transboxin" ||
          cmd === "transboxout" ||
          cmd === "transsplitverticalin" ||
          cmd === "transsplithorizontalin" ||
          cmd === "transblindshorizontal" ||
          cmd === "transblindsvertical" ||
          cmd === "transglitter" ||
          cmd === "transduration" ||
          cmd === "vfill" ||
          cmd === "hfill"
        ) {
          let cursor = afterCmd;
          const ov = readBeamerOverlay(src, cursor);
          if (ov) cursor = ov.nextPos;
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) cursor = br.nextPos;
          }
          if (cmd === "transduration") {
            const g = readBalancedBraces(src, cursor);
            if (g) cursor = g.nextPos;
          }
          pos = cursor;
          continue;
        }

        if (cmd === "mode") {
          let cursor = afterCmd;
          if (starred) {
            pos = cursor;
            continue;
          }
          const ov = readBeamerOverlay(src, cursor);
          const modeSpec = (ov?.spec || "").toLowerCase();
          if (ov) cursor = ov.nextPos;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            const skipMode = modeSpec === "article" || modeSpec === "handout:0" || modeSpec === "0";
            if (!skipMode && grp.value.trim()) {
              out.push(renderBlocks(grp.value, ctx, findSectionLine));
            }
            pos = grp.nextPos;
            continue;
          }
          pos = cursor;
          continue;
        }

        if (cmd === "pause") {
          let cursor = afterCmd;
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) cursor = br.nextPos;
          }
          pos = cursor;
          continue;
        }

        if (cmd === "note") {
          let cursor = afterCmd;
          while (cursor < src.length && (src[cursor] === " " || src[cursor] === "\t")) cursor++;
          const ov = readBeamerOverlay(src, cursor);
          if (ov) cursor = ov.nextPos;
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) cursor = br.nextPos;
          }
          const ov2 = readBeamerOverlay(src, cursor);
          if (ov2) cursor = ov2.nextPos;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          const grp = readBalancedBraces(src, cursor);
          pos = grp ? grp.nextPos : afterCmd;
          continue;
        }

        // Beamer \frame<overlay>[opts]{body} macro form
        if (cmd === "frame" && ctx.isBeamer) {
          let cursor = afterCmd;
          let syntheticHeader = "";
          for (let pass = 0; pass < 3; pass++) {
            while (cursor < src.length && (src[cursor] === " " || src[cursor] === "\t")) cursor++;
            const ov = readBeamerOverlay(src, cursor);
            if (ov) {
              syntheticHeader += `<${ov.spec}>`;
              cursor = ov.nextPos;
              continue;
            }
            if (src[cursor] === "[") {
              const br = readBalancedBrackets(src, cursor);
              if (br) {
                syntheticHeader += `[${br.value}]`;
                cursor = br.nextPos;
                continue;
              }
            }
            break;
          }
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            flushParagraph();
            out.push(renderBeamerFrame(`${syntheticHeader}\n${grp.value}`, ctx, findSectionLine));
            pos = grp.nextPos;
            continue;
          }
        }

        // Beamer block-level overlay commands: \only<...>{...}, \uncover<...>{...}, \visible<...>{...}, \invisible<...>{...}, \onslide<...>{...}, \alt<...>{A}{B}, \temporal<...>{a}{b}{c}, \action<...>{...}
        if (
          !paragraphBuf.trim() &&
          (cmd === "only" ||
            cmd === "uncover" ||
            cmd === "visible" ||
            cmd === "invisible" ||
            cmd === "onslide" ||
            cmd === "alt" ||
            cmd === "temporal" ||
            cmd === "action")
        ) {
          let cursor = afterCmd;
          if (cmd === "onslide" && (src[cursor] === "+" || src[cursor] === "*")) cursor++;
          const ov = readBeamerOverlay(src, cursor);
          const ovSpec = ov?.spec || "";
          if (ov) cursor = ov.nextPos;
          while (cursor < src.length && (src[cursor] === " " || src[cursor] === "\t")) cursor++;
          if (src[cursor] === "{") {
            const g1 = readBalancedBraces(src, cursor);
            if (g1) {
              let endCursor = g1.nextPos;
              let chosen = g1.value;
              let hidden = false;
              if (cmd === "only" && isOverlayHiddenInHandout(ovSpec)) {
                hidden = true;
              } else if (cmd === "invisible" && !isOverlayHiddenInHandout(ovSpec)) {
                hidden = true;
              } else if (cmd === "alt") {
                let c2 = g1.nextPos;
                while (c2 < src.length && /\s/.test(src[c2])) c2++;
                const g2 = readBalancedBraces(src, c2);
                if (g2) endCursor = g2.nextPos;
                if (isOverlayHiddenInHandout(ovSpec) && g2) chosen = g2.value;
              } else if (cmd === "temporal") {
                let c2 = g1.nextPos;
                while (c2 < src.length && /\s/.test(src[c2])) c2++;
                const g2 = readBalancedBraces(src, c2);
                let c3 = g2 ? g2.nextPos : c2;
                while (c3 < src.length && /\s/.test(src[c3])) c3++;
                const g3 = readBalancedBraces(src, c3);
                if (g2) chosen = g2.value;
                if (g3) endCursor = g3.nextPos;
                else if (g2) endCursor = g2.nextPos;
              }
              if (!hidden && chosen.trim()) {
                out.push(renderBlocks(chosen, ctx, findSectionLine));
              }
              pos = endCursor;
              continue;
            }
          } else if (cmd === "onslide") {
            pos = cursor;
            continue;
          }
        }

        if (cmd === "moonmissingfile") {
          const grp = readBalancedBraces(src, afterCmd);
          if (grp) {
            flushParagraph();
            out.push(
              `<div class="latex-fig-placeholder latex-fig-missing">Included file not found: <code>${escapeHtml(
                grp.value
              )}</code> — upload or create it in the <strong>Files</strong> panel.</div>`
            );
            pos = grp.nextPos;
            continue;
          }
        }

        if (cmd === "bibliography") {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            flushParagraph();
            const names = grp.value
              .split(",")
              .map((n) => n.trim())
              .filter(Boolean);
            const matchedEntries: BibEntry[] = [];
            const seenKeys = new Set<string>();
            for (const name of names) {
              const bf = resolveProjectFile(name, ctx.projectFiles, {
                defaultExts: [".bib"],
              });
              if (!bf) {
                recordMissingFileWarning(ctx, name, "Bibliography file");
                continue;
              }
              for (const entry of parseBibTeX(bf.textContent || "")) {
                if (!seenKeys.has(entry.key)) {
                  seenKeys.add(entry.key);
                  matchedEntries.push(entry);
                }
              }
            }
            const toRender = matchedEntries.length > 0 ? matchedEntries : ctx.bibEntries;
            out.push(renderBibEntriesSection(toRender, ctx));
            pos = grp.nextPos;
            continue;
          }
        }

        if (cmd === "printbibliography") {
          flushParagraph();
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) cursor = cb + 1;
          }
          out.push(renderBibEntriesSection(ctx.bibEntries, ctx));
          pos = cursor;
          continue;
        }

        if (cmd === "includegraphics") {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          let rawOpt = "";
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) {
              rawOpt = src.slice(cursor + 1, cb);
              cursor = cb + 1;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
          }
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            if (paragraphBuf.trim()) {
              // Inside a paragraph: delegate cleanly to renderInline
              paragraphBuf += src.slice(pos, grp.nextPos);
            } else {
              out.push(renderIncludeGraphicsHtml(rawOpt, grp.value, ctx, false));
            }
            pos = grp.nextPos;
            continue;
          }
        }

        if (cmd === "includepdf") {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          let rawOpt = "";
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) {
              rawOpt = src.slice(cursor + 1, cb);
              cursor = cb + 1;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
          }
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            flushParagraph();
            const cleanRef = grp.value.trim();
            const pdfFile = resolveProjectFile(cleanRef, ctx.projectFiles, {
              defaultExts: [".pdf"],
            });
            if (!pdfFile) {
              recordMissingFileWarning(ctx, cleanRef, "PDF file");
              out.push(
                `<div class="latex-fig-placeholder latex-fig-missing">PDF file not found: <code>${escapeHtml(
                  cleanRef
                )}</code> — upload it in the <strong>Files</strong> panel.</div>`
              );
            } else {
              const displayUrl = resolveProjectImageUrl(pdfFile, ctx);
              const pageNote = pdfFile.pageCount
                ? ` · ${pdfFile.pageCount} page${pdfFile.pageCount === 1 ? "" : "s"}`
                : "";
              if (displayUrl) {
                out.push(
                  `<div class="latex-pdf-embed"><div class="latex-pdf-embed-bar">PDF Attachment: <code>${escapeHtml(
                    pdfFile.path
                  )}</code>${escapeHtml(pageNote)}${
                    rawOpt ? ` · [${escapeHtml(rawOpt)}]` : ""
                  }</div><img src="${escapeHtml(displayUrl)}" alt="${escapeHtml(
                    pdfFile.path
                  )}" class="latex-figure-img" style="max-width:100%;height:auto" /></div>`
                );
              } else {
                out.push(
                  `<div class="latex-fig-placeholder">Attached PDF: <code>${escapeHtml(
                    pdfFile.path
                  )}</code>${escapeHtml(pageNote)}</div>`
                );
              }
            }
            pos = grp.nextPos;
            continue;
          }
        }

        if (cmd === "lstinputlisting" || cmd === "verbatiminput" || cmd === "inputminted") {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          let optStr = "";
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) {
              optStr = src.slice(cursor + 1, cb);
              cursor = cb + 1;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
          }
          let lang = "";
          if (cmd === "inputminted") {
            const langGrp = readBalancedBraces(src, cursor);
            if (langGrp) {
              lang = langGrp.value.trim();
              cursor = langGrp.nextPos;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
          }
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            flushParagraph();
            const cleanRef = grp.value.trim();
            const file = resolveProjectFile(cleanRef, ctx.projectFiles);
            if (!file) {
              recordMissingFileWarning(ctx, cleanRef, "Code/text file");
              out.push(
                `<div class="latex-fig-placeholder latex-fig-missing">File not found: <code>${escapeHtml(
                  cleanRef
                )}</code> — upload it in the <strong>Files</strong> panel.</div>`
              );
            } else {
              const lM = /language\s*=\s*([^,\]]+)/i.exec(optStr);
              if (lM && !lang) lang = lM[1].trim();
              const cM = /caption\s*=\s*(?:\{([^}]*)\}|([^,\]]+))/i.exec(optStr);
              const explicitCaption = cM ? (cM[1] ?? cM[2] ?? "").trim() : "";
              const flM = /firstline\s*=\s*(\d+)/i.exec(optStr);
              const llM = /lastline\s*=\s*(\d+)/i.exec(optStr);
              let text = file.textContent ?? "";
              if (flM || llM) {
                const linesArr = text.split(/\r?\n/);
                const startIdx = flM ? Math.max(0, parseInt(flM[1], 10) - 1) : 0;
                const endIdx = llM ? Math.min(linesArr.length, parseInt(llM[1], 10)) : linesArr.length;
                text = linesArr.slice(startIdx, endIdx).join("\n");
              }
              const captionHtml = explicitCaption
                ? renderInline(explicitCaption, ctx)
                : escapeHtml(file.path);
              const header = `<div class="latex-code-header"><span class="latex-code-caption">${captionHtml}</span>${
                lang
                  ? `<span class="latex-code-lang">${escapeHtml(lang)}</span>`
                  : `<span class="latex-code-lang">${escapeHtml(getFileExtension(file.path) || "TEXT")}</span>`
              }</div>`;
              out.push(
                `<div class="latex-code-wrap">${header}<pre class="latex-code"><code>${escapeHtml(
                  text
                )}</code></pre></div>`
              );
            }
            pos = grp.nextPos;
            continue;
          }
        }

        if (cmd === "csvautotabular" || cmd === "pgfplotstabletypeset") {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) {
              cursor = cb + 1;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
          }
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            flushParagraph();
            const cleanRef = grp.value.trim();
            const dataFile = resolveProjectFile(cleanRef, ctx.projectFiles, {
              defaultExts: [".csv", ".tsv"],
            });
            if (!dataFile) {
              recordMissingFileWarning(ctx, cleanRef, "Data table file");
              out.push(
                `<div class="latex-fig-placeholder latex-fig-missing">Table file not found: <code>${escapeHtml(
                  cleanRef
                )}</code> — upload it in the <strong>Files</strong> panel.</div>`
              );
            } else {
              const rows = parseCsvTable(
                dataFile.textContent || "",
                getFileExtension(dataFile.path) === "tsv"
              );
              if (rows.length === 0) {
                out.push(
                  `<div class="latex-fig-placeholder">Empty data table: <code>${escapeHtml(
                    dataFile.path
                  )}</code></div>`
                );
              } else {
                const trHtml = rows
                  .map((r, rIdx) => {
                    const tag = rIdx === 0 && rows.length > 1 ? "th" : "td";
                    const cells = r
                      .map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`)
                      .join("");
                    return `<tr>${cells}</tr>`;
                  })
                  .join("");
                out.push(
                  `<div class="latex-table-wrap"><table class="latex-table">${trHtml}</table></div>`
                );
              }
            }
            pos = grp.nextPos;
            continue;
          }
        }

        if (
          cmd === "singlespacing" ||
          cmd === "onehalfspacing" ||
          cmd === "doublespacing" ||
          cmd === "appendix"
        ) {
          pos = afterCmd;
          continue;
        }

        if (cmd === "definecolor") {
          let cursor = afterCmd;
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > 0) cursor = cb + 1;
          }
          const g1 = readBalancedBraces(src, cursor);
          const g2 = g1 ? readBalancedBraces(src, g1.nextPos) : null;
          const g3 = g2 ? readBalancedBraces(src, g2.nextPos) : null;
          if (g1 && g2 && g3) {
            const css = parseColorModelSpec(g2.value, g3.value);
            if (css) ctx.customColors.set(g1.value.trim().toLowerCase(), css);
            pos = g3.nextPos;
            continue;
          }
        }

        if (cmd === "colorlet") {
          const g1 = readBalancedBraces(src, afterCmd);
          const g2 = g1 ? readBalancedBraces(src, g1.nextPos) : null;
          if (g1 && g2) {
            const css = resolveLatexColor(g2.value, ctx.customColors);
            if (css) ctx.customColors.set(g1.value.trim().toLowerCase(), css);
            pos = g2.nextPos;
            continue;
          }
        }

        if (cmd === "lipsum" || cmd === "blindtext" || cmd === "Blindtext") {
          flushParagraph();
          let cursor = afterCmd;
          let opt: string | null = null;
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) {
              opt = src.slice(cursor + 1, cb);
              cursor = cb + 1;
            }
          }
          out.push(generatePlaceholderParagraphs(opt ?? (cmd === "Blindtext" ? "1-3" : "1-2")));
          pos = cursor;
          continue;
        }

        if (cmd === "epigraph") {
          const g1 = readBalancedBraces(src, afterCmd);
          const g2 = g1 ? readBalancedBraces(src, g1.nextPos) : null;
          if (g1 && g2) {
            flushParagraph();
            out.push(
              `<div class="latex-epigraph"><div class="latex-epigraph-text">${renderInline(
                g1.value,
                ctx
              )}</div><div class="latex-epigraph-source">— ${renderInline(g2.value, ctx)}</div></div>`
            );
            pos = g2.nextPos;
            continue;
          }
        }

        if (cmd === "setlength") {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          const g1 = readBalancedBraces(src, cursor);
          if (g1) {
            cursor = g1.nextPos;
            while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            const g2 = readBalancedBraces(src, cursor);
            pos = g2 ? g2.nextPos : g1.nextPos;
            continue;
          }
        }

        if (cmd === "titlepage") {
          flushParagraph();
          out.push(renderBeamerTitlePageHtml(ctx));
          pos = afterCmd;
          continue;
        }

        if (cmd === "sectionpage") {
          flushParagraph();
          const secLabel = ctx.currentSectionIdx > 0 ? `Section ${ctx.currentSectionIdx}` : "Section";
          const secTitle = ctx.currentSectionTitle || ctx.title || "Section";
          out.push(
            `<div class="latex-beamer-sectionpage"><div class="latex-beamer-sectionpage-num">${escapeHtml(
              secLabel
            )}</div><div class="latex-beamer-sectionpage-title">${renderInline(
              secTitle,
              ctx
            )}</div></div>`
          );
          pos = afterCmd;
          continue;
        }

        if (cmd === "subsectionpage") {
          flushParagraph();
          const subLabel = ctx.currentSectionTitle || "Subsection";
          const subTitle = ctx.currentSubsectionTitle || "Subsection";
          out.push(
            `<div class="latex-beamer-sectionpage"><div class="latex-beamer-sectionpage-num">${renderInline(
              subLabel,
              ctx
            )}</div><div class="latex-beamer-sectionpage-title">${renderInline(
              subTitle,
              ctx
            )}</div></div>`
          );
          pos = afterCmd;
          continue;
        }

        if (cmd === "maketitle") {
          flushParagraph();
          if (ctx.isBeamer) {
            if (ctx.inBeamerFrame) {
              out.push(renderBeamerTitlePageHtml(ctx));
            } else {
              out.push(renderBeamerFrame("[plain]\n\\titlepage", ctx, findSectionLine));
            }
            pos = afterCmd;
            continue;
          }
          ctx.inTitleBlock = true;
          const titleHtml = ctx.title
            ? `<h1 class="latex-doc-title">${renderInline(ctx.title, ctx)}</h1>`
            : "";
          const authorHtml = ctx.author
            ? `<div class="latex-doc-author">${splitTopLevelAnd(ctx.author)
                .map((a) => `<span class="latex-doc-author-item">${renderInline(a, ctx)}</span>`)
                .join("")}</div>`
            : "";
          const dateHtml = ctx.date
            ? `<div class="latex-doc-date">${renderInline(ctx.date, ctx)}</div>`
            : "";
          ctx.inTitleBlock = false;
          out.push(`<header class="latex-title-block">${titleHtml}${authorHtml}${dateHtml}</header>`);
          pos = afterCmd;
          continue;
        }

        if (cmd === "tableofcontents") {
          flushParagraph();
          let cursor = afterCmd;
          while (cursor < src.length && (src[cursor] === " " || src[cursor] === "\t")) cursor++;
          let tocSpec = "all";
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) {
              const lowerOpt = br.value.toLowerCase();
              const parts: string[] = [];
              if (lowerOpt.includes("currentsection")) {
                parts.push("currentsection", String(ctx.currentSectionIdx));
              } else {
                parts.push("all", "0");
              }
              if (lowerOpt.includes("hideallsubsections")) parts.push("hidesubs");
              else if (lowerOpt.includes("hideothersubsections")) parts.push("hideothersubs");
              tocSpec = parts.join(":");
              cursor = br.nextPos;
            }
          }
          out.push(`<!--MOON_TOC:${tocSpec}-->`);
          pos = cursor;
          continue;
        }

        if (cmd === "newpage" || cmd === "clearpage" || cmd === "cleardoublepage" || cmd === "pagebreak") {
          flushParagraph();
          let cursor = afterCmd;
          if (cmd === "pagebreak" && src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) cursor = cb + 1;
          }
          if (ctx.pageFootnotes.length > 0) {
            out.push(renderFootnotesBlock(ctx.pageFootnotes));
            ctx.pageFootnotes = [];
          }
          out.push("<!--MOON_PAGE_BREAK-->");
          ctx.pageNum++;
          ctx.pageNumbers.push(ctx.pageNum);
          pos = cursor;
          continue;
        }

        if (cmd === "hrule" || cmd === "hline") {
          flushParagraph();
          out.push(`<hr class="latex-rule"/>`);
          pos = afterCmd;
          continue;
        }

        if (cmd === "noindent" || cmd === "centering" || cmd === "bigskip" || cmd === "medskip" || cmd === "smallskip") {
          pos = afterCmd;
          continue;
        }

        if (cmd === "vspace" || cmd === "hspace") {
          const grp = readBalancedBraces(src, afterCmd);
          if (cmd === "vspace") {
            flushParagraph();
            out.push(`<div class="latex-vspace"></div>`);
          }
          pos = grp ? grp.nextPos : afterCmd;
          continue;
        }

        // Sections (supports optional [Short Title] and Beamer section navigation + \AtBeginSection hooks)
        if (cmd === "section" || cmd === "subsection" || cmd === "subsubsection" || cmd === "paragraph") {
          let cursor = afterCmd;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          let shortOptTitle = "";
          if (cmd !== "paragraph" && src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) {
              shortOptTitle = br.value.trim();
              cursor = br.nextPos;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
          }
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            flushParagraph();
            const rawTitle = grp.value.trim();
            if (cmd === "paragraph") {
              out.push(`<p class="latex-para-heading"><strong>${renderInline(rawTitle, ctx)}.</strong></p>`);
            } else {
              let num = "";
              const level: 1 | 2 | 3 = cmd === "section" ? 1 : cmd === "subsection" ? 2 : 3;
              const cleanPlainTitle = (shortOptTitle || rawTitle)
                .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
                .trim();
              if (!starred) {
                if (level === 1) {
                  ctx.sec1++;
                  ctx.sec2 = 0;
                  ctx.sec3 = 0;
                  num = `${ctx.sec1}`;
                } else if (level === 2) {
                  ctx.sec2++;
                  ctx.sec3 = 0;
                  num = `${ctx.sec1}.${ctx.sec2}`;
                } else {
                  ctx.sec3++;
                  num = `${ctx.sec1}.${ctx.sec2}.${ctx.sec3}`;
                }
              }
              const id = `sec-${ctx.outline.length + 1}`;
              ctx.outline.push({
                id,
                level,
                number: num,
                title: rawTitle.replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1"),
                line: findSectionLine(rawTitle),
              });
              // Capture immediately following \label{...}
              let nextP = grp.nextPos;
              const lblMatch = /^\s*\\label\{([^}]+)\}/.exec(src.slice(nextP));
              if (lblMatch && num) {
                const lKey = lblMatch[1].trim();
                ctx.labels.set(lKey, num);
                ctx.labelKinds.set(lKey, "section");
                ctx.labelTitles.set(lKey, rawTitle.replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1"));
                nextP += lblMatch[0].length;
              }

              if (ctx.isBeamer && !ctx.inBeamerFrame) {
                if (level === 1) {
                  ctx.currentSectionTitle = rawTitle;
                  ctx.currentSubsectionTitle = "";
                  if (!starred) {
                    ctx.currentSectionIdx = ctx.sec1;
                    ctx.beamerSections.push({
                      index: ctx.sec1,
                      title: cleanPlainTitle,
                      outlineId: id,
                      subsections: [],
                    });
                  }
                  const hookBody = starred ? ctx.atBeginSectionStarred : ctx.atBeginSectionBody;
                  if (hookBody && !ctx.inAtBeginHook) {
                    ctx.inAtBeginHook = true;
                    out.push(renderBlocks(hookBody, ctx, findSectionLine));
                    ctx.inAtBeginHook = false;
                  }
                } else if (level === 2) {
                  ctx.currentSubsectionTitle = rawTitle;
                  if (!starred && ctx.beamerSections.length > 0) {
                    const lastSec = ctx.beamerSections[ctx.beamerSections.length - 1];
                    lastSec.subsections.push({ index: ctx.sec2, title: cleanPlainTitle });
                  }
                  if (!starred && ctx.atBeginSubsectionBody && !ctx.inAtBeginHook) {
                    ctx.inAtBeginHook = true;
                    out.push(renderBlocks(ctx.atBeginSubsectionBody, ctx, findSectionLine));
                    ctx.inAtBeginHook = false;
                  }
                }
                pos = nextP;
                continue;
              }

              const tag = level === 1 ? "h2" : level === 2 ? "h3" : "h4";
              out.push(
                `<${tag} id="${id}" class="latex-h${level}">${
                  num ? `<span class="latex-sec-num">${escapeHtml(num)}</span>` : ""
                }${renderInline(rawTitle, ctx)}</${tag}>`
              );
              pos = nextP;
              continue;
            }
            pos = grp.nextPos;
            continue;
          }
        }

        // Environments \begin{name} ... \end{name}
        if (cmd === "begin") {
          const envGrp = readBalancedBraces(src, afterCmd);
          if (envGrp) {
            const envName = envGrp.value.trim();
            const matched = findMatchingEnd(src, envGrp.nextPos, envName);
            flushParagraph();
            out.push(renderEnvironment(envName, matched.inner, ctx, findSectionLine));
            pos = matched.nextPos;
            continue;
          }
        }
      }
    }

    paragraphBuf += src[pos++];
  }

  flushParagraph();
  return out.join("\n");
}

function findMatchingEnd(
  src: string,
  startPos: number,
  envName: string
): { inner: string; nextPos: number } {
  const beginTag = `\\begin{${envName}}`;
  const endTag = `\\end{${envName}}`;
  let depth = 1;
  let i = startPos;
  while (i < src.length && depth > 0) {
    if (src.startsWith(beginTag, i)) {
      depth++;
      i += beginTag.length;
      continue;
    }
    if (src.startsWith(endTag, i)) {
      depth--;
      if (depth === 0) {
        return { inner: src.slice(startPos, i), nextPos: i + endTag.length };
      }
      i += endTag.length;
      continue;
    }
    i++;
  }
  return { inner: src.slice(startPos), nextPos: src.length };
}

function renderBeamerTitlePageHtml(ctx: CompileContext): string {
  ctx.inTitleBlock = true;
  const titleHtml = ctx.title
    ? `<h1 class="latex-beamer-tp-title">${renderInline(ctx.title, ctx)}</h1>`
    : `<h1 class="latex-beamer-tp-title">Untitled Presentation</h1>`;
  const subtitleHtml = ctx.subtitle
    ? `<div class="latex-beamer-tp-subtitle">${renderInline(ctx.subtitle, ctx)}</div>`
    : "";
  const authorHtml = ctx.author
    ? `<div class="latex-beamer-tp-author">${splitTopLevelAnd(ctx.author)
        .map((a) => `<span class="latex-doc-author-item">${renderInline(a, ctx)}</span>`)
        .join("")}</div>`
    : "";
  const instHtml = ctx.institute
    ? `<div class="latex-beamer-tp-institute">${splitTopLevelAnd(ctx.institute)
        .map((inst) => `<span class="latex-doc-author-item">${renderInline(inst, ctx)}</span>`)
        .join("")}</div>`
    : "";
  const dateHtml = ctx.date
    ? `<div class="latex-beamer-tp-date">${renderInline(ctx.date, ctx)}</div>`
    : "";
  const graphicHtml = ctx.titleGraphic
    ? `<div class="latex-beamer-tp-graphic">${renderInline(ctx.titleGraphic, ctx)}</div>`
    : "";
  ctx.inTitleBlock = false;
  return `<div class="latex-beamer-titlepage"><div class="latex-beamer-titlecard">${titleHtml}${subtitleHtml}</div>${authorHtml}${instHtml}${dateHtml}${graphicHtml}</div>`;
}

function renderBeamerFrame(
  inner: string,
  ctx: CompileContext,
  findSectionLine: (rawTitle: string) => number
): string {
  const parsed = parseBeamerFrameHeader(inner, ctx.beamerConfig.defaultVAlign);
  const frameNum = parsed.noFrameNumbering
    ? ctx.currentFrameNumber
    : ++ctx.currentFrameNumber;
  const outlineId = `frame-${ctx.beamerSlides.length + 1}`;
  const plainTitle = parsed.title
    .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  if (parsed.label) {
    ctx.labels.set(parsed.label, String(frameNum));
    ctx.labelKinds.set(parsed.label, "frame");
    ctx.labelTitles.set(parsed.label, plainTitle || `Slide ${frameNum}`);
  }

  const line = ctx.inAtBeginHook ? 1 : ctx.findFrameLine(plainTitle);
  const hasTitlePage = /\\titlepage\b|\\maketitle\b/.test(parsed.body);
  const outlineLabel =
    plainTitle || (hasTitlePage ? stripThanks(ctx.title) || "Title Slide" : `Slide ${frameNum}`);

  if (!ctx.inAtBeginHook) {
    ctx.outline.push({
      id: outlineId,
      level: ctx.beamerSections.length > 0 ? 2 : 1,
      number: parsed.noFrameNumbering ? "" : `#${frameNum}`,
      title: outlineLabel,
      line,
    });
  }

  const prevInFrame = ctx.inBeamerFrame;
  const savedFootnotes = ctx.pageFootnotes;
  ctx.inBeamerFrame = true;
  ctx.pageFootnotes = [];

  const titleHtml = parsed.title ? renderInline(parsed.title, ctx) : "";
  const subtitleHtml = parsed.subtitle ? renderInline(parsed.subtitle, ctx) : "";
  const bodyHtml = renderBlocks(parsed.body, ctx, findSectionLine);
  const footnotesHtml =
    ctx.pageFootnotes.length > 0 ? renderFootnotesBlock(ctx.pageFootnotes) : "";

  ctx.inBeamerFrame = prevInFrame;
  ctx.pageFootnotes = savedFootnotes;

  const slideIdx = ctx.beamerSlides.length;
  ctx.beamerSlides.push({
    frameNumber: frameNum,
    noFrameNumbering: parsed.noFrameNumbering,
    isPlain: parsed.isPlain,
    vAlign: parsed.vAlign,
    titleHtml,
    subtitleHtml,
    plainTitle: outlineLabel,
    sectionIdx: ctx.currentSectionIdx,
    sectionTitle: ctx.currentSectionTitle
      .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
      .trim(),
    subsectionTitle: ctx.currentSubsectionTitle
      .replace(/\\[a-zA-Z]+\{([^}]*)\}/g, "$1")
      .trim(),
    bodyHtml,
    footnotesHtml,
    outlineId,
  });

  return `<!--MOON_BEAMER_SLIDE:${slideIdx}-->`;
}

function splitTopLevelBeamerColumns(
  body: string
): Array<{ widthRaw: string; content: string }> {
  const cols: Array<{ widthRaw: string; content: string }> = [];
  let depth = 0;
  let i = 0;
  let activeWidth: string | null = null;
  let activeStart = -1;

  while (i < body.length) {
    if (body.startsWith("\\begin{", i)) {
      depth++;
      i += 7;
      continue;
    }
    if (body.startsWith("\\end{", i)) {
      depth = Math.max(0, depth - 1);
      i += 5;
      continue;
    }
    if (depth === 0 && body[i] === "\\") {
      const cm = /^\\column(?![a-zA-Z])/.exec(body.slice(i));
      if (cm) {
        if (activeStart >= 0 && activeWidth !== null) {
          cols.push({ widthRaw: activeWidth, content: body.slice(activeStart, i).trim() });
        }
        let cur = i + cm[0].length;
        while (cur < body.length && (body[cur] === " " || body[cur] === "\t")) cur++;
        const ov = readBeamerOverlay(body, cur);
        if (ov) {
          cur = ov.nextPos;
          while (cur < body.length && (body[cur] === " " || body[cur] === "\t")) cur++;
        }
        if (body[cur] === "[") {
          const br = readBalancedBrackets(body, cur);
          if (br) {
            cur = br.nextPos;
            while (cur < body.length && /\s/.test(body[cur])) cur++;
          }
        }
        const wGrp = readBalancedBraces(body, cur);
        if (wGrp) {
          activeWidth = wGrp.value.trim();
          activeStart = wGrp.nextPos;
          i = wGrp.nextPos;
          continue;
        }
      }
    }
    i++;
  }
  if (activeStart >= 0 && activeWidth !== null) {
    cols.push({ widthRaw: activeWidth, content: body.slice(activeStart).trim() });
  }
  return cols;
}

function renderEnvironment(
  envName: string,
  inner: string,
  ctx: CompileContext,
  findSectionLine: (rawTitle: string) => number
): string {
  // comment package: exclude content entirely
  if (envName === "comment") {
    return "";
  }

  // Beamer frame (slide) environment
  if (envName === "frame") {
    return renderBeamerFrame(inner, ctx, findSectionLine);
  }

  // Beamer block, alertblock, exampleblock
  if (envName === "block" || envName === "alertblock" || envName === "exampleblock") {
    let cursor = 0;
    while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    let ovSpec = "";
    const ov1 = readBeamerOverlay(inner, cursor);
    if (ov1) {
      ovSpec = ov1.spec;
      cursor = ov1.nextPos;
      while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    }
    if (inner[cursor] === "[") {
      const br = readBalancedBrackets(inner, cursor);
      if (br) {
        cursor = br.nextPos;
        while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
      }
    }
    let blockTitle = "";
    if (inner[cursor] === "{") {
      const tGrp = readBalancedBraces(inner, cursor);
      if (tGrp) {
        blockTitle = tGrp.value.trim();
        cursor = tGrp.nextPos;
      }
    }
    while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    const ov2 = readBeamerOverlay(inner, cursor);
    if (ov2) {
      if (!ovSpec) ovSpec = ov2.spec;
      cursor = ov2.nextPos;
    }
    if (ovSpec && isOverlayHiddenInHandout(ovSpec)) return "";

    const variant =
      envName === "alertblock"
        ? "alert"
        : envName === "exampleblock"
        ? "example"
        : "default";
    const body = inner.slice(cursor).trim();
    return `<div class="latex-beamer-block latex-beamer-block-${variant}">${
      blockTitle
        ? `<div class="latex-beamer-block-head">${renderInline(blockTitle, ctx)}</div>`
        : ""
    }<div class="latex-beamer-block-body">${renderBlocks(body, ctx, findSectionLine)}</div></div>`;
  }

  // Beamer columns container (supports both \begin{column}{w} and \column{w} command syntax)
  if (envName === "columns") {
    let cursor = 0;
    let alignCls = "align-center";
    while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    const ov = readBeamerOverlay(inner, cursor);
    if (ov) {
      cursor = ov.nextPos;
      while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    }
    if (inner[cursor] === "[") {
      const br = readBalancedBrackets(inner, cursor);
      if (br) {
        const opts = br.value
          .split(",")
          .map((o) => o.trim());
        for (const o of opts) {
          if (o === "T" || o === "t") alignCls = "align-top";
          else if (o === "b") alignCls = "align-bottom";
          else if (o === "c") alignCls = "align-center";
        }
        cursor = br.nextPos;
      }
    }
    const body = inner.slice(cursor).trim();
    const cmdCols = splitTopLevelBeamerColumns(body);
    if (cmdCols.length > 0) {
      const colHtml = cmdCols
        .map((c) => {
          const parsed = parseBeamerColumnWidth(c.widthRaw);
          const flexGrow = parsed.fraction ? Math.round(parsed.fraction * 100) : 50;
          return `<div class="latex-beamer-col" style="flex:${flexGrow} 1 0%">${renderBlocks(
            c.content,
            ctx,
            findSectionLine
          )}</div>`;
        })
        .join("");
      return `<div class="latex-beamer-columns ${alignCls}">${colHtml}</div>`;
    }
    return `<div class="latex-beamer-columns ${alignCls}">${renderBlocks(
      body,
      ctx,
      findSectionLine
    )}</div>`;
  }

  // Beamer single column inside columns
  if (envName === "column") {
    let cursor = 0;
    while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    const ov = readBeamerOverlay(inner, cursor);
    if (ov) {
      cursor = ov.nextPos;
      while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    }
    if (inner[cursor] === "[") {
      const br = readBalancedBrackets(inner, cursor);
      if (br) {
        cursor = br.nextPos;
        while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
      }
    }
    let widthRaw = "";
    if (inner[cursor] === "{") {
      const wGrp = readBalancedBraces(inner, cursor);
      if (wGrp) {
        widthRaw = wGrp.value.trim();
        cursor = wGrp.nextPos;
      }
    }
    const parsed = parseBeamerColumnWidth(widthRaw);
    const flexGrow = parsed.fraction ? Math.round(parsed.fraction * 100) : 50;
    return `<div class="latex-beamer-col" style="flex:${flexGrow} 1 0%">${renderBlocks(
      inner.slice(cursor).trim(),
      ctx,
      findSectionLine
    )}</div>`;
  }

  // Beamer overlay & box environments
  if (
    envName === "onlyenv" ||
    envName === "uncoverenv" ||
    envName === "visibleenv" ||
    envName === "actionenv" ||
    envName === "altenv" ||
    envName === "overlayarea" ||
    envName === "overprint"
  ) {
    let cursor = 0;
    while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    const ov = readBeamerOverlay(inner, cursor);
    if (ov) {
      if (envName === "onlyenv" && isOverlayHiddenInHandout(ov.spec)) return "";
      cursor = ov.nextPos;
    }
    if (envName === "overprint" && inner[cursor] === "[") {
      const br = readBalancedBrackets(inner, cursor);
      if (br) cursor = br.nextPos;
    } else if (envName === "overlayarea") {
      for (let k = 0; k < 2; k++) {
        while (cursor < inner.length && /\s/.test(inner[cursor])) cursor++;
        const g = readBalancedBraces(inner, cursor);
        if (g) cursor = g.nextPos;
      }
    } else if (envName === "altenv") {
      for (let k = 0; k < 4; k++) {
        while (cursor < inner.length && /\s/.test(inner[cursor])) cursor++;
        const g = readBalancedBraces(inner, cursor);
        if (g) cursor = g.nextPos;
      }
    }
    return renderBlocks(inner.slice(cursor).trim(), ctx, findSectionLine);
  }

  if (envName === "beamercolorbox" || envName === "beamerboxesrounded") {
    let cursor = 0;
    let extraStyle = "";
    while (cursor < inner.length && (inner[cursor] === " " || inner[cursor] === "\t")) cursor++;
    if (inner[cursor] === "[") {
      const br = readBalancedBrackets(inner, cursor);
      if (br) {
        if (/\bcenter\b/i.test(br.value)) extraStyle += "text-align:center;";
        else if (/\bright\b/i.test(br.value)) extraStyle += "text-align:right;";
        cursor = br.nextPos;
        while (cursor < inner.length && /\s/.test(inner[cursor])) cursor++;
      }
    }
    let boxArg = "";
    if (inner[cursor] === "{") {
      const g = readBalancedBraces(inner, cursor);
      if (g) {
        boxArg = g.value.trim();
        cursor = g.nextPos;
      }
    }
    const body = inner.slice(cursor).trim();
    if (envName === "beamerboxesrounded") {
      return `<div class="latex-beamer-block latex-beamer-block-default">${
        boxArg ? `<div class="latex-beamer-block-head">${renderInline(boxArg, ctx)}</div>` : ""
      }<div class="latex-beamer-block-body">${renderBlocks(body, ctx, findSectionLine)}</div></div>`;
    }
    return `<div class="latex-beamer-colorbox"${
      extraStyle ? ` style="${extraStyle}"` : ""
    }>${renderBlocks(body, ctx, findSectionLine)}</div>`;
  }

  // Abstract
  if (envName === "abstract") {
    return `<section class="latex-abstract"><div class="latex-abstract-title">${escapeHtml(
      ctx.pageLayout.locale.abstract
    )}</div>${renderBlocks(inner, ctx, findSectionLine)}</section>`;
  }

  // multicol package: \begin{multicols}{2} ... \end{multicols}
  if (envName === "multicols" || envName === "multicols*") {
    let body = inner.trim();
    let cols = 2;
    if (body.startsWith("{")) {
      const grp = readBalancedBraces(body, 0);
      if (grp) {
        const parsed = Number.parseInt(grp.value.trim(), 10);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 4) cols = parsed;
        body = body.slice(grp.nextPos);
      }
    }
    return `<div class="latex-multicols" style="column-count:${cols};column-gap:1.8rem">${renderBlocks(
      body,
      ctx,
      findSectionLine
    )}</div>`;
  }

  // tcolorbox / framed / shaded / leftbar / mdframed packages
  if (
    envName === "tcolorbox" ||
    envName === "framed" ||
    envName === "shaded" ||
    envName === "leftbar" ||
    envName === "mdframed"
  ) {
    let body = inner.trim();
    let boxTitle = "";
    let colBack = envName === "shaded" ? "#F1F5F9" : "#F8FAFC";
    let colFrame = "#0F766E";
    if (body.startsWith("[")) {
      const cb = body.indexOf("]");
      if (cb > 0) {
        const optStr = body.slice(1, cb);
        body = body.slice(cb + 1);
        const tM = /title\s*=\s*(?:\{([^}]*)\}|([^,\]]+))/.exec(optStr);
        if (tM) boxTitle = (tM[1] ?? tM[2] ?? "").trim();
        const bgM = /(?:colback|backgroundcolor)\s*=\s*([^,\]]+)/.exec(optStr);
        if (bgM) {
          const resolved = sanitizeCssColor(bgM[1], ctx.customColors);
          if (resolved) colBack = resolved;
        }
        const frM = /(?:colframe|linecolor)\s*=\s*([^,\]]+)/.exec(optStr);
        if (frM) {
          const resolved = sanitizeCssColor(frM[1], ctx.customColors);
          if (resolved) colFrame = resolved;
        }
      }
    }
    if (envName === "leftbar") {
      return `<div class="latex-leftbar" style="border-left-color:${colFrame}">${renderBlocks(
        body,
        ctx,
        findSectionLine
      )}</div>`;
    }
    return `<div class="latex-tcolorbox" style="background:${colBack};border-color:${colFrame}">${
      boxTitle
        ? `<div class="latex-tcolorbox-head" style="background:${colFrame}">${renderInline(
            boxTitle,
            ctx
          )}</div>`
        : ""
    }<div class="latex-tcolorbox-body">${renderBlocks(body, ctx, findSectionLine)}</div></div>`;
  }

  // algorithm / algorithm2e / algorithmic packages
  if (envName === "algorithm" || envName === "algorithm2e" || envName === "algorithmic") {
    ctx.algCount++;
    const lblM = /\\label\{([^}]+)\}/.exec(inner);
    if (lblM) {
      ctx.labels.set(lblM[1].trim(), String(ctx.algCount));
      ctx.labelKinds.set(lblM[1].trim(), "algorithm");
    }
    return renderAlgorithmHtml(inner, ctx.algCount, ctx.pageLayout.locale, (tex) =>
      renderInline(tex, ctx)
    );
  }

  // tikz & tikz-cd packages
  if (envName === "tikzpicture") {
    let body = inner.trim();
    if (body.startsWith("[")) {
      const cb = body.indexOf("]");
      if (cb > 0) body = body.slice(cb + 1);
    }
    return renderTikzPictureSvg(body, ctx.customColors);
  }
  if (envName === "tikzcd") {
    let body = inner.trim();
    if (body.startsWith("[")) {
      const cb = body.indexOf("]");
      if (cb > 0) body = body.slice(cb + 1);
    }
    return renderTikzCdSvg(body);
  }

  // subfigure / subtable / wrapfigure / wraptable / landscape / appendices
  if (
    envName === "subfigure" ||
    envName === "subtable" ||
    envName === "wrapfigure" ||
    envName === "wraptable" ||
    envName === "sidewaystable" ||
    envName === "sidewaysfigure" ||
    envName === "landscape" ||
    envName === "appendices"
  ) {
    let body = inner.trim();
    // Skip up to 2 optional/width arguments like [b]{0.45\textwidth} or {r}{0.4\textwidth}
    for (let k = 0; k < 2; k++) {
      body = body.trimStart();
      if (body.startsWith("[")) {
        const cb = body.indexOf("]");
        if (cb > 0) body = body.slice(cb + 1);
      } else if (body.startsWith("{")) {
        const grp = readBalancedBraces(body, 0);
        if (grp && grp.value.length < 32) body = body.slice(grp.nextPos);
        else break;
      } else {
        break;
      }
    }
    return `<div class="latex-subfloat">${renderBlocks(body, ctx, findSectionLine)}</div>`;
  }

  // Equations & Align
  if (
    envName === "equation" ||
    envName === "equation*" ||
    envName === "align" ||
    envName === "align*" ||
    envName === "gather" ||
    envName === "gather*" ||
    envName === "multline" ||
    envName === "multline*"
  ) {
    const isStarred = envName.endsWith("*");
    const isMultiLine = envName.startsWith("align") || envName.startsWith("gather");
    const rows = isMultiLine ? splitLatexRows(inner).filter((r) => r.trim().length > 0) : [inner.trim()];

    const renderedRows = rows
      .map((row) => {
        const noNum = isStarred || /\\(nonumber|notag)\b/.test(row);
        const tagM = /\\tag\{([^}]+)\}/.exec(row);
        const lblM = /\\label\{([^}]+)\}/.exec(row);
        let eqNumStr = "";
        if (tagM) {
          eqNumStr = tagM[1].trim();
          ctx.totalEquations++;
        } else if (!noNum) {
          ctx.eqNum++;
          ctx.totalEquations++;
          eqNumStr = String(ctx.eqNum);
        } else {
          ctx.totalEquations++;
        }
        if (lblM && eqNumStr) {
          const lKey = lblM[1].trim();
          ctx.labels.set(lKey, eqNumStr);
          ctx.labelKinds.set(lKey, "equation");
        }

        const cleanedRow = row
          .replace(/\\label\{[^}]+\}/g, "")
          .replace(/\\tag\{[^}]+\}/g, "")
          .replace(/\\(nonumber|notag)\b/g, "")
          .replace(/&/g, " ")
          .trim();

        const mathHtml = renderLatexMathToMathML(cleanedRow, true, ctx.mathRuntime);
        return `<div class="latex-eq-row"><div class="latex-eq-formula">${mathHtml}</div>${
          eqNumStr ? `<div class="latex-eq-num">(${escapeHtml(eqNumStr)})</div>` : ""
        }</div>`;
      })
      .join("");

    return `<div class="latex-eq-block">${renderedRows}</div>`;
  }

  // Lists: itemize, enumerate, description (with enumitem [label=..., start=...] & Beamer [<+->] / nested lists support)
  if (envName === "itemize" || envName === "enumerate" || envName === "description") {
    let body = inner;
    let listStyleType = "";
    let startAttr = "";
    let trimmed = body.trimStart();
    const leadOv = readBeamerOverlay(trimmed, 0);
    if (leadOv) {
      trimmed = trimmed.slice(leadOv.nextPos).trimStart();
      body = trimmed;
    }
    if (trimmed.startsWith("[")) {
      const br = readBalancedBrackets(trimmed, 0);
      if (br) {
        const optStr = br.value;
        body = trimmed.slice(br.nextPos);
        if (/\\alph\b/i.test(optStr)) {
          listStyleType = optStr.includes("\\Alph") ? "upper-alpha" : "lower-alpha";
        } else if (/\\roman\b/i.test(optStr)) {
          listStyleType = optStr.includes("\\Roman") ? "upper-roman" : "lower-roman";
        }
        const stM = /start\s*=\s*(\d+)/.exec(optStr);
        if (stM) startAttr = ` start="${stM[1]}"`;
      }
    }
    const items = splitListItems(body);
    const tag = envName === "enumerate" ? "ol" : "ul";
    const cls = envName === "description" ? "latex-desc-list" : `latex-${envName}`;
    const styleAttr = listStyleType ? ` style="list-style-type:${listStyleType}"` : "";
    const liHtml = items
      .map((it) => {
        const labelHtml = it.optLabel
          ? `<strong class="latex-item-label">${renderInline(it.optLabel, ctx)}</strong> `
          : "";
        const itemBody = it.body.trim();
        const hasBlocks = /\\begin\{|\\\[|\$\$|\n\s*\n/.test(itemBody);
        const contentHtml = hasBlocks
          ? renderBlocks(itemBody, ctx, findSectionLine)
          : renderInline(itemBody, ctx);
        return `<li>${labelHtml}${contentHtml}</li>`;
      })
      .join("");
    return `<${tag} class="${cls}"${startAttr}${styleAttr}>${liHtml}</${tag}>`;
  }

  // Tabular (plus tabularx & longtable, booktabs, multirow, makecell, colortbl)
  if (
    envName === "tabular" ||
    envName === "tabular*" ||
    envName === "tabularx" ||
    envName === "longtable"
  ) {
    let body = inner.trim();
    // tabularx / tabular* takes a width argument before column spec: {\textwidth}{lXr}
    if ((envName === "tabularx" || envName === "tabular*") && body.startsWith("{")) {
      const wGrp = readBalancedBraces(body, 0);
      if (wGrp) body = body.slice(wGrp.nextPos).trimStart();
    }
    // Consume optional [t]/[b]/[c] placement
    if (body.startsWith("[")) {
      const cb = body.indexOf("]");
      if (cb > 0) body = body.slice(cb + 1).trimStart();
    }
    // Consume column spec {l|c|r}
    const colAligns: Array<"left" | "center" | "right"> = [];
    if (body.startsWith("{")) {
      const spec = readBalancedBraces(body, 0);
      if (spec) {
        body = body.slice(spec.nextPos);
        for (const ch of spec.value) {
          if (ch === "l" || ch === "X" || ch === "p" || ch === "m") colAligns.push("left");
          else if (ch === "c") colAligns.push("center");
          else if (ch === "r") colAligns.push("right");
        }
      }
    }
    const rawRows = splitLatexRows(body);
    const trHtml: string[] = [];
    const activeRowSpans: number[] = [];
    rawRows.forEach((rawRow, rIdx) => {
      const hasTopRule = /\\(hline|toprule|midrule)\b/.test(rawRow);
      let rowBg = "";
      const rowColorM = /\\rowcolor(?:\[[^\]]*\])?\{([^}]+)\}/.exec(rawRow);
      if (rowColorM) {
        rowBg = sanitizeCssColor(rowColorM[1], ctx.customColors) || "";
      }
      const cleaned = rawRow
        .replace(/\\rowcolor(?:\[[^\]]*\])?\{[^}]+\}/g, "")
        .replace(/\\(hline|toprule|midrule|bottomrule|addlinespace|endfirsthead|endhead|endfoot|endlastfoot|cline\{[^}]*\}|cmidrule(?:\([^)]*\))?\{[^}]*\})/g, "")
        .trim();
      if (!cleaned) return;
      const cells = splitLatexCols(cleaned);
      const isHeader = rIdx === 0 && rawRows.length > 1;
      const cellTag = isHeader ? "th" : "td";
      const tds: string[] = [];
      let colCursor = 0;
      cells.forEach((c) => {
        let cellText = c.trim();
        if (activeRowSpans[colCursor] > 0 && !cellText) {
          activeRowSpans[colCursor]--;
          colCursor++;
          return;
        }
        let colspan = 1;
        let rowspan = 1;
        let align = colAligns[colCursor] || "left";
        let cellBg = "";

        const cellColM = /^\\cellcolor(?:\[[^\]]*\])?\{([^}]+)\}\s*/.exec(cellText);
        if (cellColM) {
          cellBg = sanitizeCssColor(cellColM[1], ctx.customColors) || "";
          cellText = cellText.slice(cellColM[0].length);
        }

        const mc = /^\\multicolumn\{(\d+)\}\{([^}]*)\}\{([\s\S]*)\}$/.exec(cellText);
        if (mc) {
          colspan = Math.max(1, parseInt(mc[1], 10));
          if (mc[2].includes("c")) align = "center";
          else if (mc[2].includes("r")) align = "right";
          cellText = mc[3];
        }

        const mr = /^\\multirow\{(-?\d+)\}\{[^}]*\}\{([\s\S]*)\}$/.exec(cellText);
        if (mr) {
          rowspan = Math.max(1, Math.abs(parseInt(mr[1], 10)));
          cellText = mr[2];
          if (rowspan > 1) {
            activeRowSpans[colCursor] = rowspan - 1;
          }
        }

        const makecellM = /^\\(?:makecell|thead)(?:\[[^\]]*\])?\{([\s\S]*)\}$/.exec(cellText);
        if (makecellM) {
          cellText = makecellM[1];
        }

        const bgStyle = cellBg ? `;background-color:${cellBg}` : "";
        tds.push(
          `<${cellTag}${colspan > 1 ? ` colspan="${colspan}"` : ""}${
            rowspan > 1 ? ` rowspan="${rowspan}"` : ""
          } style="text-align:${align}${bgStyle}">${renderInline(cellText, ctx)}</${cellTag}>`
        );
        colCursor += colspan;
      });
      const trStyle = rowBg ? ` style="background-color:${rowBg}"` : "";
      trHtml.push(`<tr class="${hasTopRule ? "latex-tr-rule" : ""}"${trStyle}>${tds.join("")}</tr>`);
    });
    return `<div class="latex-table-wrap"><table class="latex-table">${trHtml.join("")}</table></div>`;
  }

  // minipage environment (often used for side-by-side figures)
  if (envName === "minipage") {
    let body = inner.trim();
    if (body.startsWith("[")) {
      const cb = body.indexOf("]");
      if (cb > 0) body = body.slice(cb + 1).trimStart();
    }
    let widthStyle = "";
    if (body.startsWith("{")) {
      const wGrp = readBalancedBraces(body, 0);
      if (wGrp) {
        const parsed = parseIncludeGraphicsOptions(`width=${wGrp.value}`);
        if (parsed.cssWidth) {
          widthStyle = ` style="width:${parsed.cssWidth};max-width:100%"`;
        }
        body = body.slice(wGrp.nextPos);
      }
    }
    return `<div class="latex-minipage"${widthStyle}>${renderBlocks(
      body,
      ctx,
      findSectionLine
    )}</div>`;
  }

  // Float wrappers: table & figure (including starred two-column table* & figure*)
  if (
    envName === "table" ||
    envName === "table*" ||
    envName === "figure" ||
    envName === "figure*"
  ) {
    const baseFloat = envName.replace(/\*$/, "") as "table" | "figure";
    let body = inner.trim();
    if (body.startsWith("[")) {
      const cb = body.indexOf("]");
      if (cb > 0) body = body.slice(cb + 1);
    }
    // Find top-level \caption and \label (ignoring nested environments like subfigure/subtable)
    let captionHtml = "";
    let topCaptionStart = -1;
    let topCaptionEnd = -1;
    let topCaptionValue = "";
    const topLabels: Array<{ start: number; end: number; key: string }> = [];
    {
      let scan = 0;
      let envDepth = 0;
      while (scan < body.length) {
        if (body[scan] === "\\" && !isEscapedChar(body, scan)) {
          const bM = /^\\begin\{([^}]+)\}/.exec(body.slice(scan));
          if (bM) {
            envDepth++;
            scan += bM[0].length;
            continue;
          }
          const eM = /^\\end\{([^}]+)\}/.exec(body.slice(scan));
          if (eM) {
            envDepth = Math.max(0, envDepth - 1);
            scan += eM[0].length;
            continue;
          }
          if (envDepth === 0 && topCaptionStart < 0) {
            const cM = /^\\caption(?:\s*\[[^\]]*\])?\s*\{/.exec(body.slice(scan));
            if (cM) {
              const grp = readBalancedBraces(body, scan + cM[0].length - 1);
              if (grp) {
                topCaptionStart = scan;
                topCaptionEnd = grp.nextPos;
                topCaptionValue = grp.value;
                scan = grp.nextPos;
                continue;
              }
            }
          }
          if (envDepth === 0) {
            const lM = /^\\label\{([^}]+)\}/.exec(body.slice(scan));
            if (lM) {
              topLabels.push({ start: scan, end: scan + lM[0].length, key: lM[1].trim() });
              scan += lM[0].length;
              continue;
            }
          }
        }
        scan++;
      }
    }

    if (topCaptionStart >= 0) {
      const num = baseFloat === "figure" ? ++ctx.figCount : ++ctx.tblCount;
      const prefix =
        baseFloat === "figure"
          ? `${ctx.pageLayout.locale.figure} ${num}`
          : `${ctx.pageLayout.locale.table} ${num}`;
      captionHtml = `<figcaption class="latex-caption"><strong>${escapeHtml(prefix)}:</strong> ${renderInline(
        topCaptionValue,
        ctx
      )}</figcaption>`;
      for (const lbl of topLabels) {
        if (lbl.key) {
          ctx.labels.set(lbl.key, String(num));
          ctx.labelKinds.set(lbl.key, baseFloat);
        }
      }
    }

    // Remove ONLY the extracted top-level caption and top-level labels (preserving nested subfigure captions/labels!)
    const removals: Array<{ start: number; end: number }> = [
      ...topLabels.map((l) => ({ start: l.start, end: l.end })),
    ];
    if (topCaptionStart >= 0) {
      removals.push({ start: topCaptionStart, end: topCaptionEnd });
    }
    removals.sort((a, b) => b.start - a.start);
    for (const r of removals) {
      body = body.slice(0, r.start) + body.slice(r.end);
    }

    return `<figure class="latex-float latex-float-${baseFloat}">${renderBlocks(
      body,
      ctx,
      findSectionLine
    )}${captionHtml}</figure>`;
  }

  // Theorem-like environments (built-in + Beamer defaults + custom \newtheorem)
  const loc = ctx.pageLayout.locale;
  const thmTitles: Record<string, string> = {
    theorem: loc.theorem,
    lemma: loc.lemma,
    proposition: loc.proposition,
    corollary: loc.corollary,
    definition: loc.definition,
    example: loc.example,
    examples: `${loc.example}s`,
    remark: loc.remark,
    fact: "Fact",
    solution: "Solution",
    conjecture: "Conjecture",
    assumption: "Assumption",
    problem: "Problem",
    callout: "Note",
  };
  const customThmTitle = ctx.customTheorems.get(envName);
  const resolvedThmTitle = thmTitles[envName] || customThmTitle;
  if (resolvedThmTitle) {
    let body = inner.trim();
    const leadOv = readBeamerOverlay(body, 0);
    if (leadOv) body = body.slice(leadOv.nextPos).trimStart();
    let optName = "";
    if (body.startsWith("[")) {
      const br = readBalancedBrackets(body, 0);
      if (br) {
        optName = br.value.trim();
        body = body.slice(br.nextPos);
      }
    }
    ctx.thmCount++;
    const lblM = /\\label\{([^}]+)\}/.exec(body);
    if (lblM) {
      const lKey = lblM[1].trim();
      ctx.labels.set(lKey, String(ctx.thmCount));
      ctx.labelKinds.set(lKey, thmTitles[envName] ? envName : "theorem");
      body = body.replace(lblM[0], "");
    }
    const italicBody =
      envName === "theorem" ||
      envName === "lemma" ||
      envName === "proposition" ||
      envName === "corollary";
    if (ctx.isBeamer) {
      const variant =
        envName === "example" || envName === "examples" || envName === "solution"
          ? "example"
          : "default";
      const headLabel = optName
        ? `${resolvedThmTitle} (${optName})`
        : `${resolvedThmTitle}`;
      return `<div class="latex-beamer-block latex-beamer-block-${variant}"><div class="latex-beamer-block-head">${escapeHtml(
        headLabel
      )}</div><div class="latex-beamer-block-body${
        italicBody ? " italic" : ""
      }">${renderBlocks(body, ctx, findSectionLine)}</div></div>`;
    }
    return `<div class="latex-theorem ${italicBody ? "latex-theorem-italic" : ""}"><div class="latex-theorem-head">${escapeHtml(
      resolvedThmTitle
    )} ${ctx.thmCount}${optName ? ` (${escapeHtml(optName)})` : ""}.</div><div class="latex-theorem-body">${renderBlocks(
      body,
      ctx,
      findSectionLine
    )}</div></div>`;
  }

  if (envName === "proof") {
    let body = inner.trim();
    let head = loc.proof;
    if (body.startsWith("[")) {
      const cb = body.indexOf("]");
      if (cb > 0) {
        head = body.slice(1, cb).trim();
        body = body.slice(cb + 1);
      }
    }
    return `<div class="latex-proof"><span class="latex-proof-head">${escapeHtml(
      head
    )}.</span> ${renderBlocks(body, ctx, findSectionLine)}<span class="latex-qed" title="Q.E.D.">□</span></div>`;
  }

  if (envName === "quote" || envName === "quotation") {
    return `<blockquote class="latex-quote">${renderBlocks(inner, ctx, findSectionLine)}</blockquote>`;
  }

  if (envName === "center") {
    return `<div class="latex-center">${renderBlocks(inner, ctx, findSectionLine)}</div>`;
  }
  if (envName === "flushright") {
    return `<div class="latex-right">${renderBlocks(inner, ctx, findSectionLine)}</div>`;
  }
  if (envName === "flushleft") {
    return `<div class="latex-left">${renderBlocks(inner, ctx, findSectionLine)}</div>`;
  }

  if (envName === "verbatim" || envName === "lstlisting" || envName === "minted") {
    let code = inner;
    let lang = "";
    let caption = "";
    if (code.trimStart().startsWith("[")) {
      const trimmed = code.trimStart();
      const cb = trimmed.indexOf("]");
      if (cb > 0) {
        const optStr = trimmed.slice(1, cb);
        const lM = /language\s*=\s*([^,\]]+)/i.exec(optStr);
        if (lM) lang = lM[1].trim();
        const cM = /caption\s*=\s*(?:\{([^}]*)\}|([^,\]]+))/i.exec(optStr);
        if (cM) caption = (cM[1] ?? cM[2] ?? "").trim();
        code = trimmed.slice(cb + 1);
      }
    }
    if (envName === "minted" && code.trimStart().startsWith("{")) {
      const trimmed = code.trimStart();
      const grp = readBalancedBraces(trimmed, 0);
      if (grp) {
        lang = grp.value.trim();
        code = trimmed.slice(grp.nextPos);
      }
    }
    const header =
      lang || caption
        ? `<div class="latex-code-header">${
            caption ? `<span class="latex-code-caption">${renderInline(caption, ctx)}</span>` : "<span></span>"
          }${lang ? `<span class="latex-code-lang">${escapeHtml(lang)}</span>` : ""}</div>`
        : "";
    return `<div class="latex-code-wrap">${header}<pre class="latex-code"><code>${escapeHtml(
      code.replace(/^\r?\n/, "")
    )}</code></pre></div>`;
  }

  if (envName === "thebibliography") {
    let body = inner.trim();
    if (body.startsWith("{")) {
      const grp = readBalancedBraces(body, 0);
      if (grp) body = body.slice(grp.nextPos);
    }
    const entries: Array<{ key: string; text: string }> = [];
    const rx = /\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g;
    const matches: Array<{ key: string; start: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = rx.exec(body)) !== null) {
      matches.push({ key: m[1].trim(), start: m.index, end: m.index + m[0].length });
    }
    matches.forEach((mt, i) => {
      const nextStart = matches[i + 1]?.start ?? body.length;
      entries.push({ key: mt.key, text: body.slice(mt.end, nextStart).trim() });
    });
    const rowsHtml = entries
      .map((e, i) => {
        const num = ctx.bibKeys.get(e.key) ?? i + 1;
        return `<div class="latex-bib-item"><span class="latex-bib-num">[${num}]</span><span>${renderInline(
          e.text,
          ctx
        )}</span></div>`;
      })
      .join("");
    return `<section class="latex-bib"><h2 class="latex-h1">${escapeHtml(
      ctx.pageLayout.locale.references
    )}</h2>${rowsHtml}</section>`;
  }

  // Custom \newenvironment defined in preamble or downloaded CTAN .sty
  const customEnv = ctx.customEnvs.get(envName);
  if (customEnv) {
    const expanded = `${customEnv.beginCode}\n${inner}\n${customEnv.endCode}`;
    return `<div class="latex-env">${renderBlocks(expanded, ctx, findSectionLine)}</div>`;
  }

  return `<div class="latex-env">${renderBlocks(inner, ctx, findSectionLine)}</div>`;
}

function splitListItems(body: string): Array<{ optLabel?: string; body: string }> {
  const items: Array<{ optLabel?: string; body: string }> = [];
  let depth = 0;
  let curStart = -1;
  let curOpt: string | undefined;

  for (let i = 0; i < body.length; i++) {
    if (body.startsWith("\\begin{", i)) {
      depth++;
      i += 6;
      continue;
    }
    if (body.startsWith("\\end{", i)) {
      depth = Math.max(0, depth - 1);
      i += 4;
      continue;
    }
    if (depth === 0 && body.startsWith("\\item", i) && !/[a-zA-Z]/.test(body[i + 5] || "")) {
      if (curStart >= 0) {
        items.push({ optLabel: curOpt, body: body.slice(curStart, i) });
      }
      let next = i + 5;
      while (next < body.length && (body[next] === " " || body[next] === "\t")) next++;
      curOpt = undefined;
      // Consume Beamer overlay spec before or after optional [label], e.g. \item<2->[Tag] or \item[Tag]<2->
      const ovBefore = readBeamerOverlay(body, next);
      if (ovBefore) {
        next = ovBefore.nextPos;
        while (next < body.length && (body[next] === " " || body[next] === "\t")) next++;
      }
      if (body[next] === "[") {
        const br = readBalancedBrackets(body, next);
        if (br) {
          curOpt = br.value;
          next = br.nextPos;
          while (next < body.length && (body[next] === " " || body[next] === "\t")) next++;
        }
      }
      const ovAfter = readBeamerOverlay(body, next);
      if (ovAfter) {
        next = ovAfter.nextPos;
      }
      curStart = next;
      i = next - 1;
    }
  }
  if (curStart >= 0) {
    items.push({ optLabel: curOpt, body: body.slice(curStart) });
  }
  return items;
}

function renderInline(src: string, ctx: CompileContext): string {
  let out = "";
  let i = 0;

  while (i < src.length) {
    // Inline math $...$
    if (src[i] === "$") {
      if (src[i + 1] === "$") {
        const end = src.indexOf("$$", i + 2);
        if (end > i) {
          ctx.totalEquations++;
          out += `<div class="latex-math-display">${renderLatexMathToMathML(
            src.slice(i + 2, end),
            true,
            ctx.mathRuntime
          )}</div>`;
          i = end + 2;
          continue;
        }
      } else {
        let end = i + 1;
        while (end < src.length) {
          if (src[end] === "\\" && end + 1 < src.length) {
            end += 2;
            continue;
          }
          if (src[end] === "$") break;
          end++;
        }
        if (end < src.length && src[end] === "$") {
          out += `<span class="latex-math-inline">${renderLatexMathToMathML(
            src.slice(i + 1, end),
            false,
            ctx.mathRuntime
          )}</span>`;
          i = end + 1;
          continue;
        }
      }
    }

    // Inline math \( ... \)
    if (src[i] === "\\" && src[i + 1] === "(") {
      const end = src.indexOf("\\)", i + 2);
      if (end > i) {
        out += `<span class="latex-math-inline">${renderLatexMathToMathML(
          src.slice(i + 2, end),
          false,
          ctx.mathRuntime
        )}</span>`;
        i = end + 2;
        continue;
      }
    }

    // Line break \\
    if (src[i] === "\\" && src[i + 1] === "\\") {
      out += "<br/>";
      i += 2;
      if (src[i] === "[") {
        const cb = src.indexOf("]", i);
        if (cb > i) i = cb + 1;
      }
      continue;
    }

    // Commands
    if (src[i] === "\\") {
      const nextCh = src[i + 1] || "";
      if (["%", "$", "&", "#", "_", "{", "}"].includes(nextCh)) {
        out += escapeHtml(nextCh);
        i += 2;
        continue;
      }
      if (nextCh === "," || nextCh === " ") {
        out += "&nbsp;";
        i += 2;
        continue;
      }

      const cm = /^\\([a-zA-Z]+)\*?/.exec(src.slice(i));
      if (cm) {
        const cmd = cm[1];
        const after = i + cm[0].length;

        const afterCounter = tryConsumeCounterCommand(src, cmd, after, ctx);
        if (afterCounter !== null) {
          i = afterCounter;
          continue;
        }

        if (cmd === "thesection") {
          out += escapeHtml(String(ctx.sec1));
          i = after;
          continue;
        }
        if (cmd === "thesubsection") {
          out += escapeHtml(`${ctx.sec1}.${ctx.sec2}`);
          i = after;
          continue;
        }
        if (cmd === "thesubsubsection") {
          out += escapeHtml(`${ctx.sec1}.${ctx.sec2}.${ctx.sec3}`);
          i = after;
          continue;
        }
        if (cmd === "theequation") {
          out += escapeHtml(String(ctx.eqNum));
          i = after;
          continue;
        }
        if (cmd === "thepage") {
          out += escapeHtml(String(ctx.pageNum));
          i = after;
          continue;
        }
        if (cmd === "thefigure") {
          out += escapeHtml(String(ctx.figCount));
          i = after;
          continue;
        }
        if (cmd === "thetable") {
          out += escapeHtml(String(ctx.tblCount));
          i = after;
          continue;
        }

        if (cmd === "LaTeX") {
          out += `<span class="latex-brand">L<sup>A</sup>T<sub>E</sub>X</span>`;
          i = after;
          continue;
        }
        if (cmd === "TeX") {
          out += `<span class="latex-brand">T<sub>E</sub>X</span>`;
          i = after;
          continue;
        }
        if (cmd === "today") {
          out += escapeHtml(
            new Date().toLocaleDateString(undefined, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })
          );
          i = after;
          continue;
        }
        if (cmd === "newline") {
          out += "<br/>";
          i = after;
          continue;
        }
        if (cmd === "xspace") {
          i = after;
          continue;
        }
        if (cmd === "lstinline" || cmd === "verb") {
          let cursor = after;
          if (cmd === "lstinline" && src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) cursor = cb + 1;
          }
          const delim = src[cursor];
          if (delim) {
            const closeDelim = delim === "{" ? "}" : delim;
            const endIdx = src.indexOf(closeDelim, cursor + 1);
            if (endIdx > cursor) {
              out += `<code class="latex-inline-code">${escapeHtml(src.slice(cursor + 1, endIdx))}</code>`;
              i = endIdx + 1;
              continue;
            }
          }
        }
        if (cmd === "todo") {
          let cursor = after;
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) cursor = cb + 1;
          }
          const grpTodo = readBalancedBraces(src, cursor);
          if (grpTodo) {
            out += `<span class="latex-todo-badge">TODO: ${renderInline(grpTodo.value, ctx)}</span>`;
            i = grpTodo.nextPos;
            continue;
          }
        }
        if (cmd === "mintinline") {
          let cursor = after;
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) cursor = cb + 1;
          }
          const langGrp = readBalancedBraces(src, cursor);
          const codeGrp = langGrp ? readBalancedBraces(src, langGrp.nextPos) : null;
          if (codeGrp) {
            out += `<code class="latex-inline-code">${escapeHtml(codeGrp.value)}</code>`;
            i = codeGrp.nextPos;
            continue;
          }
        }

        if (cmd === "includegraphics") {
          let cursor = after;
          const ovImg = readBeamerOverlay(src, cursor);
          if (ovImg) cursor = ovImg.nextPos;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          let rawOpt = "";
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) {
              rawOpt = br.value;
              cursor = br.nextPos;
              while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
            }
          }
          const grpImg = readBalancedBraces(src, cursor);
          if (grpImg) {
            out += renderIncludeGraphicsHtml(rawOpt, grpImg.value, ctx, true);
            i = grpImg.nextPos;
            continue;
          }
        }

        // Beamer zero-arg metadata & frame counter insert macros
        if (cmd === "insertframenumber") {
          out += escapeHtml(String(ctx.currentFrameNumber || 1));
          i = after;
          continue;
        }
        if (cmd === "inserttotalframenumber") {
          out += "<!--MOON_BEAMER_TOTAL_FRAMES-->";
          i = after;
          continue;
        }
        if (cmd === "inserttitle") {
          out += ctx.title ? renderInline(ctx.title, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertshorttitle") {
          out += ctx.shortTitle ? renderInline(ctx.shortTitle, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertsubtitle") {
          out += ctx.subtitle ? renderInline(ctx.subtitle, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertauthor") {
          out += ctx.author ? renderInline(ctx.author, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertshortauthor") {
          out += ctx.shortAuthor ? renderInline(ctx.shortAuthor, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertinstitute") {
          out += ctx.institute ? renderInline(ctx.institute, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertshortinstitute") {
          out += ctx.shortInstitute ? renderInline(ctx.shortInstitute, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertdate") {
          out += ctx.date ? renderInline(ctx.date, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertshortdate") {
          out += ctx.shortDate ? renderInline(ctx.shortDate, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertsection" || cmd === "insertsectionhead") {
          out += ctx.currentSectionTitle ? renderInline(ctx.currentSectionTitle, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "insertsubsection" || cmd === "insertsubsectionhead") {
          out += ctx.currentSubsectionTitle ? renderInline(ctx.currentSubsectionTitle, ctx) : "";
          i = after;
          continue;
        }
        if (cmd === "mode") {
          let cursor = after;
          const ov = readBeamerOverlay(src, cursor);
          const modeSpec = (ov?.spec || "").toLowerCase();
          if (ov) cursor = ov.nextPos;
          while (cursor < src.length && /\s/.test(src[cursor])) cursor++;
          const grp = readBalancedBraces(src, cursor);
          if (grp) {
            const skipMode = modeSpec === "article" || modeSpec === "handout:0" || modeSpec === "0";
            if (!skipMode && grp.value.trim()) {
              out += renderInline(grp.value, ctx);
            }
            i = grp.nextPos;
            continue;
          }
          i = cursor;
          continue;
        }

        if (cmd === "pause") {
          let cursor = after;
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) cursor = br.nextPos;
          }
          i = cursor;
          continue;
        }
        if (cmd === "note") {
          let cursor = after;
          const ov = readBeamerOverlay(src, cursor);
          if (ov) cursor = ov.nextPos;
          if (src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) cursor = br.nextPos;
          }
          const ov2 = readBeamerOverlay(src, cursor);
          if (ov2) cursor = ov2.nextPos;
          const g = readBalancedBraces(src, cursor);
          i = g ? g.nextPos : cursor;
          continue;
        }
        if (
          cmd === "only" ||
          cmd === "uncover" ||
          cmd === "visible" ||
          cmd === "invisible" ||
          cmd === "onslide" ||
          cmd === "alt" ||
          cmd === "temporal" ||
          cmd === "action"
        ) {
          let cursor = after;
          if (cmd === "onslide" && (src[cursor] === "+" || src[cursor] === "*")) cursor++;
          const ov = readBeamerOverlay(src, cursor);
          const ovSpec = ov?.spec || "";
          if (ov) cursor = ov.nextPos;
          if (src[cursor] === "{") {
            const g1 = readBalancedBraces(src, cursor);
            if (g1) {
              let endPos = g1.nextPos;
              let chosen = g1.value;
              let hidden = false;
              if (cmd === "only" && isOverlayHiddenInHandout(ovSpec)) hidden = true;
              else if (cmd === "invisible" && !isOverlayHiddenInHandout(ovSpec)) hidden = true;
              else if (cmd === "alt") {
                const g2 = readBalancedBraces(src, g1.nextPos);
                if (g2) endPos = g2.nextPos;
                if (isOverlayHiddenInHandout(ovSpec) && g2) chosen = g2.value;
              } else if (cmd === "temporal") {
                const g2 = readBalancedBraces(src, g1.nextPos);
                const g3 = g2 ? readBalancedBraces(src, g2.nextPos) : null;
                if (g2) chosen = g2.value;
                if (g3) endPos = g3.nextPos;
                else if (g2) endPos = g2.nextPos;
              }
              if (!hidden) out += renderInline(chosen, ctx);
              i = endPos;
              continue;
            }
          }
          i = cursor;
          continue;
        }
        if (cmd === "color" || cmd === "vspace" || cmd === "hspace" || cmd === "phantom" || cmd === "hphantom" || cmd === "vphantom") {
          let cursor = after;
          const ov = readBeamerOverlay(src, cursor);
          if (ov) cursor = ov.nextPos;
          if (cmd === "color" && src[cursor] === "[") {
            const br = readBalancedBrackets(src, cursor);
            if (br) cursor = br.nextPos;
          }
          const g = readBalancedBraces(src, cursor);
          if (cmd === "hspace" && g) {
            out += `<span style="display:inline-block;width:0.8em"></span>`;
          }
          i = g ? g.nextPos : cursor;
          continue;
        }

        if (cmd === "moonmissingfile") {
          const grpMiss = readBalancedBraces(src, after);
          if (grpMiss) {
            out += `<span class="latex-fig-missing-inline">[Missing file: <code>${escapeHtml(
              grpMiss.value
            )}</code>]</span>`;
            i = grpMiss.nextPos;
            continue;
          }
        }

        if (cmd === "footnotemark") {
          let cursor = after;
          let explicitNum: number | null = null;
          while (cursor < src.length && (src[cursor] === " " || src[cursor] === "\t")) cursor++;
          if (src[cursor] === "[") {
            const cb = src.indexOf("]", cursor);
            if (cb > cursor) {
              const parsed = parseInt(src.slice(cursor + 1, cb).trim(), 10);
              if (Number.isFinite(parsed) && parsed > 0) explicitNum = parsed;
              cursor = cb + 1;
            }
          }
          if (ctx.inTitleBlock) {
            const idx = explicitNum ?? ++ctx.thanksCount;
            out += `<sup class="latex-fn-mark">${escapeHtml(thanksSymbol(idx))}</sup>`;
          } else {
            const idx = explicitNum ?? ++ctx.footnoteCount;
            out += `<sup class="latex-fn-mark">${idx}</sup>`;
          }
          i = cursor;
          continue;
        }

        // Single-argument (or optional-overlay/bracket + brace) formatting & package commands
        let argStart = after;
        let footnoteOptNum: number | null = null;
        // Consume optional Beamer <overlay> on formatting commands (\textbf<2>{...}, \alert<2>{...}, etc.)
        const inlineOv = readBeamerOverlay(src, argStart);
        if (inlineOv) {
          argStart = inlineOv.nextPos;
        }
        if (cmd === "thanks" || cmd === "footnote" || cmd === "footnotetext") {
          while (argStart < src.length && /\s/.test(src[argStart])) argStart++;
        }
        if (
          (cmd === "SI" ||
            cmd === "qty" ||
            cmd === "num" ||
            cmd === "si" ||
            cmd === "unit" ||
            cmd === "ang" ||
            cmd === "cite" ||
            cmd === "citep" ||
            cmd === "citet" ||
            cmd === "parencite" ||
            cmd === "textcite" ||
            cmd === "autocite" ||
            cmd === "footnote" ||
            cmd === "footnotetext") &&
          src[argStart] === "["
        ) {
          const cb = src.indexOf("]", argStart);
          if (cb > argStart) {
            if (cmd === "footnote" || cmd === "footnotetext") {
              const parsed = parseInt(src.slice(argStart + 1, cb).trim(), 10);
              if (Number.isFinite(parsed) && parsed > 0) footnoteOptNum = parsed;
            }
            argStart = cb + 1;
            if (cmd === "footnote" || cmd === "footnotetext") {
              while (argStart < src.length && /\s/.test(src[argStart])) argStart++;
            }
          }
        }
        const grp = readBalancedBraces(src, argStart);
        if (grp) {
          const val = grp.value;
          switch (cmd) {
            case "textbf":
            case "bf":
              out += `<strong>${renderInline(val, ctx)}</strong>`;
              i = grp.nextPos;
              continue;
            case "textit":
            case "emph":
            case "it":
              out += `<em>${renderInline(val, ctx)}</em>`;
              i = grp.nextPos;
              continue;
            case "underline":
            case "ul":
            case "uline":
              out += `<u>${renderInline(val, ctx)}</u>`;
              i = grp.nextPos;
              continue;
            case "uwave":
              out += `<span style="text-decoration:underline wavy #0F766E">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "uuline":
              out += `<span style="text-decoration:underline double">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "sout":
            case "st":
            case "xout":
              out += `<s>${renderInline(val, ctx)}</s>`;
              i = grp.nextPos;
              continue;
            case "hl":
              out += `<mark class="latex-hl">${renderInline(val, ctx)}</mark>`;
              i = grp.nextPos;
              continue;
            case "so":
              out += `<span style="letter-spacing:0.14em">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "caps":
            case "textsc":
              out += `<span style="font-variant:small-caps">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "enquote":
            case "textquote":
              out += `“${renderInline(val, ctx)}”`;
              i = grp.nextPos;
              continue;
            case "blockquote":
              out += `<blockquote class="latex-quote">${renderInline(val, ctx)}</blockquote>`;
              i = grp.nextPos;
              continue;
            case "texttt":
              out += `<code class="latex-inline-code">${escapeHtml(val)}</code>`;
              i = grp.nextPos;
              continue;
            case "textsf":
              out += `<span style="font-family:Inter,sans-serif">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "textrm":
              out += `<span>${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "textsuperscript":
              out += `<sup>${renderInline(val, ctx)}</sup>`;
              i = grp.nextPos;
              continue;
            case "textsubscript":
              out += `<sub>${renderInline(val, ctx)}</sub>`;
              i = grp.nextPos;
              continue;
            case "nicefrac":
            case "sfrac": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              if (grp2) {
                out += `<span class="latex-nicefrac"><sup>${renderInline(val, ctx)}</sup>&frasl;<sub>${renderInline(
                  grp2.value,
                  ctx
                )}</sub></span>`;
                i = grp2.nextPos;
                continue;
              }
              break;
            }
            case "SI":
            case "qty": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              if (grp2) {
                out += `<span class="latex-si">${formatSiunitxNumberHtml(val)}&thinsp;${formatSiunitxUnitHtml(
                  grp2.value
                )}</span>`;
                i = grp2.nextPos;
                continue;
              }
              out += `<span class="latex-si">${formatSiunitxNumberHtml(val)}</span>`;
              i = grp.nextPos;
              continue;
            }
            case "SIrange":
            case "qtyrange": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              const grp3 = grp2 ? readBalancedBraces(src, grp2.nextPos) : null;
              if (grp2 && grp3) {
                out += `<span class="latex-si">${formatSiunitxNumberHtml(val)} to ${formatSiunitxNumberHtml(
                  grp2.value
                )}&thinsp;${formatSiunitxUnitHtml(grp3.value)}</span>`;
                i = grp3.nextPos;
                continue;
              }
              break;
            }
            case "numrange": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              if (grp2) {
                out += `<span class="latex-si">${formatSiunitxNumberHtml(val)} to ${formatSiunitxNumberHtml(
                  grp2.value
                )}</span>`;
                i = grp2.nextPos;
                continue;
              }
              break;
            }
            case "si":
            case "unit":
              out += `<span class="latex-si">${formatSiunitxUnitHtml(val)}</span>`;
              i = grp.nextPos;
              continue;
            case "num":
              out += `<span class="latex-si">${formatSiunitxNumberHtml(val)}</span>`;
              i = grp.nextPos;
              continue;
            case "ang":
              out += `<span class="latex-si">${formatSiunitxAngleHtml(val)}</span>`;
              i = grp.nextPos;
              continue;
            case "ce":
              out += `<span class="latex-chem">${renderMhchemHtml(val)}</span>`;
              i = grp.nextPos;
              continue;
            case "faIcon":
              out += renderFontAwesomeIcon(val);
              i = grp.nextPos;
              continue;
            case "ding":
              out += renderPifontDing(val);
              i = grp.nextPos;
              continue;
            case "cancel":
            case "bcancel":
            case "xcancel":
              out += `<span class="latex-text-${cmd}">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "texorpdfstring": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              out += renderInline(val, ctx);
              i = grp2 ? grp2.nextPos : grp.nextPos;
              continue;
            }
            case "url": {
              const linkCol = ctx.pageLayout.linkColor ? ` style="color:${ctx.pageLayout.linkColor}"` : "";
              if (isSafeHref(val)) {
                out += `<a href="${escapeHtml(val)}" target="_blank" rel="noopener noreferrer" class="latex-link"${linkCol}>${escapeHtml(val)}</a>`;
              } else {
                out += `<code class="latex-inline-code">${escapeHtml(val)}</code>`;
              }
              i = grp.nextPos;
              continue;
            }
            case "href": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              if (grp2) {
                const linkCol = ctx.pageLayout.linkColor ? ` style="color:${ctx.pageLayout.linkColor}"` : "";
                if (isSafeHref(val)) {
                  out += `<a href="${escapeHtml(val)}" target="_blank" rel="noopener noreferrer" class="latex-link"${linkCol}>${renderInline(
                    grp2.value,
                    ctx
                  )}</a>`;
                } else {
                  out += renderInline(grp2.value, ctx);
                }
                i = grp2.nextPos;
                continue;
              }
              break;
            }
            case "textcolor":
            case "colorbox": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              if (grp2) {
                const col = sanitizeCssColor(val, ctx.customColors) || "#0F766E";
                const style =
                  cmd === "textcolor"
                    ? `color:${col}`
                    : `background-color:${col};padding:1px 5px;border-radius:3px`;
                out += `<span style="${style}">${renderInline(grp2.value, ctx)}</span>`;
                i = grp2.nextPos;
                continue;
              }
              break;
            }
            case "fcolorbox": {
              const grp2 = readBalancedBraces(src, grp.nextPos);
              const grp3 = grp2 ? readBalancedBraces(src, grp2.nextPos) : null;
              if (grp2 && grp3) {
                const frameCol = sanitizeCssColor(val, ctx.customColors) || "#0F766E";
                const fillCol = sanitizeCssColor(grp2.value, ctx.customColors) || "#F8FAFC";
                out += `<span style="border:1.5px solid ${frameCol};background-color:${fillCol};padding:1px 6px;border-radius:3px">${renderInline(
                  grp3.value,
                  ctx
                )}</span>`;
                i = grp3.nextPos;
                continue;
              }
              break;
            }
            case "thanks": {
              ctx.thanksCount++;
              const mark = thanksSymbol(ctx.thanksCount);
              ctx.pageFootnotes.push({ num: mark, html: renderInline(val, ctx) });
              out += `<sup class="latex-fn-mark">${escapeHtml(mark)}</sup>`;
              i = grp.nextPos;
              continue;
            }
            case "footnote": {
              const num = footnoteOptNum ?? ++ctx.footnoteCount;
              ctx.pageFootnotes.push({ num, html: renderInline(val, ctx) });
              out += `<sup class="latex-fn-mark">${num}</sup>`;
              i = grp.nextPos;
              continue;
            }
            case "footnotetext": {
              const num =
                footnoteOptNum ??
                (ctx.footnoteCount > 0 ? ctx.footnoteCount : ++ctx.footnoteCount);
              ctx.pageFootnotes.push({ num, html: renderInline(val, ctx) });
              i = grp.nextPos;
              continue;
            }
            case "arabic":
              out += escapeHtml(String(getCounterValue(ctx, val)));
              i = grp.nextPos;
              continue;
            case "roman":
              out += escapeHtml(formatRoman(getCounterValue(ctx, val), false));
              i = grp.nextPos;
              continue;
            case "Roman":
              out += escapeHtml(formatRoman(getCounterValue(ctx, val), true));
              i = grp.nextPos;
              continue;
            case "alph":
              out += escapeHtml(formatAlph(getCounterValue(ctx, val), false));
              i = grp.nextPos;
              continue;
            case "Alph":
              out += escapeHtml(formatAlph(getCounterValue(ctx, val), true));
              i = grp.nextPos;
              continue;
            case "cite":
            case "citep":
            case "citet":
            case "parencite":
            case "textcite":
            case "autocite": {
              const keys = val.split(",").map((k) => k.trim());
              const nums = keys.map((k) => String(ctx.bibKeys.get(k) ?? k));
              out += `<span class="latex-cite">[${escapeHtml(nums.join(", "))}]</span>`;
              i = grp.nextPos;
              continue;
            }
            case "ref":
              out += `<span data-latex-ref="${escapeHtml(val.trim())}" data-eq="0"></span>`;
              i = grp.nextPos;
              continue;
            case "eqref":
              out += `<span data-latex-ref="${escapeHtml(val.trim())}" data-eq="1"></span>`;
              i = grp.nextPos;
              continue;
            case "cref":
              out += `<span data-latex-ref="${escapeHtml(val.trim())}" data-eq="cref"></span>`;
              i = grp.nextPos;
              continue;
            case "Cref":
              out += `<span data-latex-ref="${escapeHtml(val.trim())}" data-eq="Cref"></span>`;
              i = grp.nextPos;
              continue;
            case "autoref":
              out += `<span data-latex-ref="${escapeHtml(val.trim())}" data-eq="autoref"></span>`;
              i = grp.nextPos;
              continue;
            case "nameref":
              out += `<span data-latex-ref="${escapeHtml(val.trim())}" data-eq="nameref"></span>`;
              i = grp.nextPos;
              continue;
            case "alert":
              out += `<span class="latex-beamer-alert">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "structure":
              out += `<span class="latex-beamer-structure">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "inst":
              out += `<sup class="latex-beamer-inst">${renderInline(val, ctx)}</sup>`;
              i = grp.nextPos;
              continue;
            case "beamerbutton":
              out += `<span class="latex-beamer-btn">${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "beamergotobutton":
              out += `<span class="latex-beamer-btn">▸ ${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "beamerskipbutton":
              out += `<span class="latex-beamer-btn">▸▸ ${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "beamerreturnbutton":
              out += `<span class="latex-beamer-btn">◂ ${renderInline(val, ctx)}</span>`;
              i = grp.nextPos;
              continue;
            case "hyperlink":
            case "hypertarget": {
              let c2 = grp.nextPos;
              const ovH = readBeamerOverlay(src, c2);
              if (ovH) c2 = ovH.nextPos;
              const grp2 = readBalancedBraces(src, c2);
              if (grp2) {
                out +=
                  cmd === "hyperlink"
                    ? `<span class="latex-link">${renderInline(grp2.value, ctx)}</span>`
                    : renderInline(grp2.value, ctx);
                i = grp2.nextPos;
                continue;
              }
              break;
            }
            case "label":
              i = grp.nextPos;
              continue;
            default:
              out += renderInline(val, ctx);
              i = grp.nextPos;
              continue;
          }
        }

        // Known text-mode symbol fallback (standard + package symbols + fontawesome)
        if (Object.prototype.hasOwnProperty.call(PACKAGE_TEXT_SYMBOLS, cmd)) {
          out += escapeHtml(PACKAGE_TEXT_SYMBOLS[cmd]);
          i = after;
          continue;
        }
        if (Object.prototype.hasOwnProperty.call(GREEK_AND_SYMBOLS, cmd)) {
          out += escapeHtml(GREEK_AND_SYMBOLS[cmd].ch);
          i = after;
          continue;
        }
        if (Object.prototype.hasOwnProperty.call(PACKAGE_MATH_SYMBOLS, cmd)) {
          out += escapeHtml(PACKAGE_MATH_SYMBOLS[cmd].ch);
          i = after;
          continue;
        }
        i = after;
        continue;
      }
    }

    // Typographic quotes & dashes
    if (src[i] === "`" && src[i + 1] === "`") {
      out += "“";
      i += 2;
      continue;
    }
    if (src[i] === "'" && src[i + 1] === "'") {
      out += "”";
      i += 2;
      continue;
    }
    if (src[i] === "-" && src[i + 1] === "-" && src[i + 2] === "-") {
      out += "—";
      i += 3;
      continue;
    }
    if (src[i] === "-" && src[i + 1] === "-") {
      out += "–";
      i += 2;
      continue;
    }
    if (src[i] === "~") {
      out += "&nbsp;";
      i++;
      continue;
    }
    if (src[i] === "{") {
      // Support scoped TeX switches like {\Large Title}, {\small note}, {\color{blue} text}, {\bfseries text}
      const grp = readBalancedBraces(src, i);
      if (grp) {
        const innerRaw = grp.value;
        const switchM =
          /^\s*\\(tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge|bfseries|itshape|scshape|ttfamily|sffamily|rmfamily|bf|it|color)(?![a-zA-Z])/.exec(
            innerRaw
          );
        if (switchM) {
          const sw = switchM[1];
          let rest = innerRaw.slice(switchM[0].length);
          let style = "";
          const sizeMap: Record<string, string> = {
            tiny: "font-size:0.68em",
            scriptsize: "font-size:0.75em",
            footnotesize: "font-size:0.82em",
            small: "font-size:0.9em",
            normalsize: "font-size:1em",
            large: "font-size:1.15em",
            Large: "font-size:1.32em",
            LARGE: "font-size:1.5em",
            huge: "font-size:1.72em",
            Huge: "font-size:1.95em",
            bfseries: "font-weight:700",
            bf: "font-weight:700",
            itshape: "font-style:italic",
            it: "font-style:italic",
            scshape: "font-variant:small-caps",
            ttfamily: 'font-family:"JetBrains Mono",ui-monospace,monospace',
            sffamily: 'font-family:"Inter",sans-serif',
            rmfamily: 'font-family:"Source Serif 4",Georgia,serif',
          };
          if (sw === "color") {
            let cPos = 0;
            const ovC = readBeamerOverlay(rest, cPos);
            if (ovC) cPos = ovC.nextPos;
            if (rest[cPos] === "[") {
              const br = readBalancedBrackets(rest, cPos);
              if (br) cPos = br.nextPos;
            }
            const colGrp = readBalancedBraces(rest, cPos);
            if (colGrp) {
              const resolved = sanitizeCssColor(colGrp.value, ctx.customColors);
              if (resolved) style = `color:${resolved}`;
              rest = rest.slice(colGrp.nextPos);
            }
          } else if (sizeMap[sw]) {
            style = sizeMap[sw];
          }
          out += style
            ? `<span style="${style}">${renderInline(rest.trimStart(), ctx)}</span>`
            : renderInline(rest.trimStart(), ctx);
          i = grp.nextPos;
          continue;
        }
      }
      i++;
      continue;
    }
    if (src[i] === "}") {
      i++;
      continue;
    }

    out += escapeHtml(src[i]);
    i++;
  }

  return out;
}

/* ==================== STARTER TEMPLATES ==================== */

export const LATEX_TEMPLATES: LatexStarterTemplate[] = [
  {
    id: "latex-paper",
    name: "Academic Research Paper",
    category: "Research",
    description: "Structured scientific paper with abstract, numbered equations, theorems, comparison table, and bibliography.",
    paperSize: "a4",
    theme: "classic",
    source: `\\documentclass[11pt]{article}
\\usepackage{amsmath, amssymb, amsthm}

\\title{Adaptive Spectral Methods for High-Dimensional Inference}
\\author{Dr. Elena Vance \\and Marcus Lindqvist}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
We present a fast variational formulation for estimating low-rank spectral structures from noisy observations. Our estimator achieves minimax-optimal convergence rates while reducing per-iteration complexity from $\\mathcal{O}(n^3)$ to $\\mathcal{O}(n k^2)$.
\\end{abstract}

\\section{Introduction}
Modern scientific computing routinely encounters large observation matrices $Y \\in \\mathbb{R}^{n \\times p}$ corrupted by isotropic noise. Building on prior spectral regularization frameworks \\cite{spectral2024}, we formulate a convex surrogate objective with closed-form updates.\\footnote{All derivations follow directly from standard variational bounds.}

\\section{Mathematical Formulation}
Let $\\Omega \\subseteq \\{1, \\dots, n\\} \\times \\{1, \\dots, p\\}$ denote observed indices. We minimize the regularized objective:
\\begin{equation}
\\mathcal{L}(X) = \\frac{1}{2} \\sum_{(i,j) \\in \\Omega} \\left( X_{ij} - Y_{ij} \\right)^2 + \\lambda \\sum_{k=1}^{r} \\sigma_k(X)
\\label{eq:objective}
\\end{equation}
where $\\sigma_k(X)$ denotes the $k$-th singular value and $\\lambda > 0$ controls spectral sparsity.

\\begin{theorem}[Convergence Guarantee]
Under mild incoherence assumptions with step size $\\eta \\leq \\frac{1}{L}$, the iterates $X^{(t)}$ satisfy:
\\[
\\left\\| X^{(t)} - X^{\\star} \\right\\|_F^2 \\leq \\left( 1 - \\frac{\\mu}{L} \\right)^t \\left\\| X^{(0)} - X^{\\star} \\right\\|_F^2 + \\frac{2 \\sigma^2 r}{n}.
\\]
\\end{theorem}

\\begin{proof}
Applying strong convexity of the smooth term in \\eqref{eq:objective} together with the proximal inequality yields a geometric contraction at every iteration.
\\end{proof}

\\section{Empirical Benchmarks}
\\begin{table}[h]
\\centering
\\begin{tabular}{l|c|c|r}
\\hline
Method & Complexity & Relative Error & Runtime (ms) \\\\
\\hline
Exact SVD & $\\mathcal{O}(n^3)$ & $1.42 \\times 10^{-3}$ & 418 \\\\
Randomized PCA & $\\mathcal{O}(n^2 k)$ & $2.15 \\times 10^{-3}$ & 64 \\\\
\\textbf{Adaptive Spectral} & $\\mathcal{O}(n k^2)$ & $\\mathbf{1.38 \\times 10^{-3}}$ & \\textbf{19} \\\\
\\hline
\\end{tabular}
\\caption{Reconstruction accuracy and runtime across $n = 2048$ synthetic trials.}
\\end{table}

\\begin{thebibliography}{9}
\\bibitem{spectral2024} A. Chen and R. Patel, \\textit{Foundations of Low-Rank Spectral Estimation}, Journal of Computational Mathematics, 2024.
\\end{thebibliography}

\\end{document}`,
  },
  {
    id: "latex-homework",
    name: "Math Problem Set",
    category: "Education",
    description: "Clean homework and proof sheet featuring integrals, matrices, piecewise cases, and aligned derivations.",
    paperSize: "letter",
    theme: "academic-serif",
    source: `\\documentclass[11pt]{article}
\\usepackage{amsmath, amssymb}

\\title{Calculus \\& Linear Algebra — Problem Set 4}
\\author{Student Name}
\\date{\\today}

\\begin{document}
\\maketitle

\\section*{Problem 1: Gaussian Integral Evaluation}
Evaluate the improper integral $I = \\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx$ by squaring and converting to polar coordinates.

\\begin{align}
I^2 &= \\left(\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx\\right) \\left(\\int_{-\\infty}^{\\infty} e^{-y^2}\\,dy\\right) \\\\
    &= \\int_{0}^{2\\pi} \\int_{0}^{\\infty} r e^{-r^2}\\,dr\\,d\\theta \\\\
    &= 2\\pi \\left[ -\\frac{1}{2} e^{-r^2} \\right]_0^{\\infty} = \\pi.
\\end{align}
Since the integrand is strictly positive, it follows that $\\boxed{I = \\sqrt{\\pi}}$.

\\section*{Problem 2: Eigenvalues of a Symmetric Matrix}
Consider the $2 \\times 2$ real symmetric matrix:
\\[
A = \\begin{pmatrix} 5 & 2 \\\\ 2 & 2 \\end{pmatrix}.
\\]
Its characteristic polynomial is $\\det(A - \\lambda I) = (5 - \\lambda)(2 - \\lambda) - 4 = \\lambda^2 - 7\\lambda + 6 = (\\lambda - 6)(\\lambda - 1) = 0$.
Thus the eigenvalues are $\\lambda_1 = 6$ and $\\lambda_2 = 1$.

\\section*{Problem 3: Piecewise Activation Function}
Define the smooth piecewise response:
\\[
f(x) = \\begin{cases}
x^2 + 1 & \\text{if } x \\geq 0 \\\\
e^{x} & \\text{if } x < 0
\\end{cases}
\\]
\\begin{itemize}
  \\item Continuity at $x = 0$: $\\lim_{x \\to 0^+} f(x) = 1 = \\lim_{x \\to 0^-} f(x)$.
  \\item Right derivative: $f'_+(0) = 0$, whereas left derivative $f'_-(0) = 1$.
\\end{itemize}

\\end{document}`,
  },
  {
    id: "latex-report",
    name: "Technical Specification",
    category: "Engineering",
    description: "Structured engineering document with table of contents, system equations, code listings, and architecture notes.",
    paperSize: "a4",
    theme: "modern",
    source: `\\documentclass[11pt]{article}

\\title{Distributed Cache Consistency Protocol — Technical Report}
\\author{Systems Engineering Group}
\\date{\\today}

\\begin{document}
\\maketitle
\\tableofcontents

\\section{Overview}
This specification defines the quorum replication bounds and bounded-staleness guarantees for edge cache clusters.

\\section{Quorum Bounds}
Let $N$ be the replication factor, $W$ the write quorum, and $R$ the read quorum. Linearizable reads are guaranteed whenever:
\\begin{equation}
R + W > N \\quad \\text{and} \\quad W > \\frac{N}{2}.
\\end{equation}

\\subsection{Latency Model}
Assuming independent node service times $T_i \\sim \\text{Exp}(\\lambda)$, the expected quorum completion time for the $k$-th order statistic is:
\\[
\\mathbb{E}[T_{(k)}] = \\frac{1}{\\lambda} \\sum_{j=N-k+1}^{N} \\frac{1}{j}.
\\]

\\section{Reference Implementation}
\\begin{verbatim}
def is_strict_quorum(n: int, r: int, w: int) -> bool:
    return (r + w > n) and (w > n / 2)
\\end{verbatim}

\\section{Checklist}
\\begin{enumerate}
  \\item Verify heartbeat timeouts remain below $150\\,\\text{ms}$ across availability zones.
  \\item Enable monotonic epoch fencing tokens on every write lease.
  \\item Audit failover recovery under $3\\times$ peak read load.
\\end{enumerate}

\\end{document}`,
  },
  {
    id: "latex-cv",
    name: "Academic CV",
    category: "Career",
    description: "Clean, well-proportioned curriculum vitae tailored for research, academia, and technical roles.",
    paperSize: "letter",
    theme: "modern",
    source: `\\documentclass[11pt]{article}

\\title{Alex Rivera — Curriculum Vitae}
\\author{alex.rivera@university.edu \\quad $\\cdot$ \\quad Zurich, Switzerland}
\\date{Updated \\today}

\\begin{document}
\\maketitle

\\section*{Education}
\\begin{description}
  \\item[Ph.D. in Computer Science (2022–2026)] ETH Zurich — Thesis on local-first scientific computing and symbolic compilers.
  \\item[B.Sc. in Applied Mathematics (2018–2022)] Technical University of Munich — Graduated with distinction.
\\end{description}

\\section*{Selected Research \\& Experience}
\\begin{itemize}
  \\item \\textbf{Research Fellow, Interactive Systems Lab (2023–Present):} Designed real-time document layout engines and WebAssembly scientific runtimes.
  \\item \\textbf{Software Engineering Intern, Numerical Tools Group (2022):} Built sparse linear algebra kernels achieving $3.2\\times$ throughput gains.
\\end{itemize}

\\section*{Selected Publications}
\\begin{enumerate}
  \\item A. Rivera, M. Weber. \\textit{Deterministic Browser-Side Typesetting for Mathematical Documents}. Proceedings of Document Engineering, 2025.
  \\item A. Rivera, S. Cho. \\textit{Zero-Latency Sandboxed Notebooks for Education}. Learning at Scale, 2024.
\\end{enumerate}

\\section*{Technical Skills}
\\textbf{Languages:} Python, TypeScript, C++, Rust, \\LaTeX \\\\
\\textbf{Domains:} Numerical Analysis, Compilers, Computer Graphics, Distributed Systems

\\end{document}`,
  },
  {
    id: "latex-beamer",
    name: "Beamer Presentation",
    category: "Slides",
    description: "Widescreen 16:9 Beamer slide deck with themes, blocks, multi-column layout, equations, and outline.",
    paperSize: "letter",
    theme: "modern",
    source: `\\documentclass[aspectratio=169, 11pt]{beamer}
\\usetheme{Madrid}
\\usecolortheme{default}

\\title[Spectral Inference]{Adaptive Spectral Methods for High-Dimensional Inference}
\\subtitle{Live Beamer Presentation in MoonLaTeX}
\\author[E. Vance \\& M. Lindqvist]{Dr. Elena Vance\\inst{1} \\and Marcus Lindqvist\\inst{2}}
\\institute[ETH / MIT]{\\inst{1}ETH Zurich \\and \\inst{2}MIT CSAIL}
\\date{\\today}

\\begin{document}

\\begin{frame}[plain]
  \\titlepage
\\end{frame}

\\begin{frame}{Outline}
  \\tableofcontents
\\end{frame}

\\section{Motivation}
\\begin{frame}{Why Spectral Methods?}
  \\begin{itemize}[<+->]
    \\item High-dimensional observations $Y \\in \\mathbb{R}^{n \\times p}$ are often corrupted by noise.
    \\item Classical SVD scales as $\\mathcal{O}(n^3)$ — prohibitive for interactive analysis.
    \\item \\alert{Goal:} achieve minimax-optimal accuracy at $\\mathcal{O}(n k^2)$ cost.
  \\end{itemize}

  \\begin{block}{Key Takeaway}
    A convex variational surrogate recovers the leading $r$-dimensional subspace in closed form.
  \\end{block}
\\end{frame}

\\section{Methodology}
\\begin{frame}{Formulation \\& Architecture}{Two-Column Comparison}
  \\begin{columns}[T]
    \\begin{column}{0.52\\textwidth}
      \\begin{block}{Regularized Objective}
        \\[
          \\mathcal{L}(X) = \\frac{1}{2}\\|P_\\Omega(X - Y)\\|_F^2 + \\lambda \\sum_{k=1}^{r} \\sigma_k(X)
        \\]
      \\end{block}
      \\begin{exampleblock}{Convergence Rate}
        Geometric contraction whenever step size $\\eta \\leq \\frac{1}{L}$.
      \\end{exampleblock}
    \\end{column}
    \\begin{column}{0.46\\textwidth}
      \\begin{alertblock}{Practical Bottlenecks}
        \\begin{itemize}
          \\item Memory bandwidth on dense matrices
          \\item Rank selection under heavy tails
          \\item Adaptive step-size tuning
        \\end{itemize}
      \\end{alertblock}
    \\end{column}
  \\end{columns}
\\end{frame}

\\section{Results}
\\begin{frame}{Empirical Benchmarks}
  \\begin{table}
    \\centering
    \\begin{tabular}{l|c|c|r}
      \\hline
      Method & Complexity & Rel. Error & Runtime \\\\
      \\hline
      Exact SVD & $\\mathcal{O}(n^3)$ & $1.42 \\times 10^{-3}$ & 418 ms \\\\
      Randomized PCA & $\\mathcal{O}(n^2 k)$ & $2.15 \\times 10^{-3}$ & 64 ms \\\\
      \\textbf{Adaptive Spectral} & $\\mathcal{O}(n k^2)$ & $\\mathbf{1.38 \\times 10^{-3}}$ & \\textbf{19 ms} \\\\
      \\hline
    \\end{tabular}
  \\end{table}
  \\pause
  \\begin{center}
    \\structure{Questions? Thank you for attending!}
  \\end{center}
\\end{frame}

\\end{document}`,
  },
  {
    id: "latex-blank",
    name: "Blank LaTeX Document",
    category: "Minimal",
    description: "Empty LaTeX document ready for writing and live mathematical typesetting.",
    paperSize: "letter",
    theme: "classic",
    source: "",
  },
];

export function createBlankLatexData(): MoonLatexData {
  return {
    source: "",
    paperSize: "letter",
    fontScale: "normal",
    theme: "classic",
    showLineNumbers: true,
    wordWrap: true,
  };
}

export function createLatexFromTemplate(templateId?: string): {
  data: MoonLatexData;
  name: string;
  summary: string;
} {
  const tpl = LATEX_TEMPLATES.find((t) => t.id === templateId) || LATEX_TEMPLATES[0];
  return {
    name: `${tpl.name}.tex`,
    summary: `${tpl.category} · LaTeX`,
    data: {
      source: tpl.source,
      templateId: tpl.id,
      paperSize: tpl.paperSize,
      fontScale: "normal",
      theme: tpl.theme,
      showLineNumbers: true,
      wordWrap: true,
    },
  };
}
