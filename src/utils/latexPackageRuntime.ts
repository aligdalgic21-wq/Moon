/**
 * Native runtime helpers for popular CTAN / Overleaf LaTeX packages
 * (physics, braket, siunitx, mhchem, cancel, xcolor, geometry, setspace,
 * fancyhdr, babel, tcolorbox, algorithm2e, algpseudocode, tikz, tikz-cd,
 * fontawesome5, pifont, gensymb, eurosym, upgreek, stmaryrd, soul, ulem, lipsum).
 */

import type { LoadedLatexPackageMap } from "../services/latexPackageManager";

export interface LatexLocaleLabels {
  abstract: string;
  contents: string;
  figure: string;
  table: string;
  references: string;
  algorithm: string;
  theorem: string;
  lemma: string;
  proposition: string;
  corollary: string;
  definition: string;
  example: string;
  remark: string;
  proof: string;
}

export interface LatexHeaderFooter {
  left?: string;
  center?: string;
  right?: string;
}

export interface LatexPageLayout {
  paddingCss?: string;
  paperSizeOverride?: "a4" | "letter";
  landscape?: boolean;
  lineHeight?: number;
  fontFamilyOverride?: string;
  linkColor?: string;
  parskip?: boolean;
  header?: LatexHeaderFooter;
  footer?: LatexHeaderFooter;
  locale: LatexLocaleLabels;
}

const DEFAULT_LOCALE: LatexLocaleLabels = {
  abstract: "Abstract",
  contents: "Contents",
  figure: "Figure",
  table: "Table",
  references: "References",
  algorithm: "Algorithm",
  theorem: "Theorem",
  lemma: "Lemma",
  proposition: "Proposition",
  corollary: "Corollary",
  definition: "Definition",
  example: "Example",
  remark: "Remark",
  proof: "Proof",
};

const BABEL_LOCALES: Record<string, LatexLocaleLabels> = {
  english: DEFAULT_LOCALE,
  american: DEFAULT_LOCALE,
  british: DEFAULT_LOCALE,
  turkish: {
    abstract: "Özet",
    contents: "İçindekiler",
    figure: "Şekil",
    table: "Tablo",
    references: "Kaynakça",
    algorithm: "Algoritma",
    theorem: "Teorem",
    lemma: "Yardımcı Teorem",
    proposition: "Önerme",
    corollary: "Sonuç",
    definition: "Tanım",
    example: "Örnek",
    remark: "Açıklama",
    proof: "İspat",
  },
  german: {
    abstract: "Zusammenfassung",
    contents: "Inhaltsverzeichnis",
    figure: "Abbildung",
    table: "Tabelle",
    references: "Literatur",
    algorithm: "Algorithmus",
    theorem: "Satz",
    lemma: "Lemma",
    proposition: "Proposition",
    corollary: "Korollar",
    definition: "Definition",
    example: "Beispiel",
    remark: "Bemerkung",
    proof: "Beweis",
  },
  ngerman: {
    abstract: "Zusammenfassung",
    contents: "Inhaltsverzeichnis",
    figure: "Abbildung",
    table: "Tabelle",
    references: "Literatur",
    algorithm: "Algorithmus",
    theorem: "Satz",
    lemma: "Lemma",
    proposition: "Proposition",
    corollary: "Korollar",
    definition: "Definition",
    example: "Beispiel",
    remark: "Bemerkung",
    proof: "Beweis",
  },
  french: {
    abstract: "Résumé",
    contents: "Table des matières",
    figure: "Figure",
    table: "Tableau",
    references: "Références",
    algorithm: "Algorithme",
    theorem: "Théorème",
    lemma: "Lemme",
    proposition: "Proposition",
    corollary: "Corollaire",
    definition: "Définition",
    example: "Exemple",
    remark: "Remarque",
    proof: "Démonstration",
  },
  spanish: {
    abstract: "Resumen",
    contents: "Índice general",
    figure: "Figura",
    table: "Tabla",
    references: "Referencias",
    algorithm: "Algoritmo",
    theorem: "Teorema",
    lemma: "Lema",
    proposition: "Proposición",
    corollary: "Corolario",
    definition: "Definición",
    example: "Ejemplo",
    remark: "Observación",
    proof: "Demostración",
  },
  italian: {
    abstract: "Sommario",
    contents: "Indice",
    figure: "Figura",
    table: "Tabella",
    references: "Riferimenti bibliografici",
    algorithm: "Algoritmo",
    theorem: "Teorema",
    lemma: "Lemma",
    proposition: "Proposizione",
    corollary: "Corollario",
    definition: "Definizione",
    example: "Esempio",
    remark: "Osservazione",
    proof: "Dimostrazione",
  },
  portuguese: {
    abstract: "Resumo",
    contents: "Sumário",
    figure: "Figura",
    table: "Tabela",
    references: "Referências",
    algorithm: "Algoritmo",
    theorem: "Teorema",
    lemma: "Lema",
    proposition: "Proposição",
    corollary: "Corolário",
    definition: "Definição",
    example: "Exemplo",
    remark: "Observação",
    proof: "Demonstração",
  },
};

function escHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ==================== EXTENDED XCOLOR REGISTRY & MIXING ==================== */

const BASE_XCOLORS: Record<string, string> = {
  red: "#DC2626",
  blue: "#2563EB",
  green: "#15803D",
  teal: "#0F766E",
  navy: "#1E3A8A",
  purple: "#7C3AED",
  violet: "#6D28D9",
  orange: "#EA580C",
  amber: "#B45309",
  gray: "#64748B",
  grey: "#64748B",
  darkgray: "#334155",
  lightgray: "#CBD5E1",
  black: "#0F172A",
  white: "#FFFFFF",
  crimson: "#B81D24",
  emerald: "#059669",
  indigo: "#4338CA",
  cyan: "#0891B2",
  magenta: "#C026D3",
  brown: "#78350F",
  yellow: "#CA8A04",
  olive: "#65A30D",
  lime: "#84CC16",
  pink: "#EC4899",
  // Popular dvipsnames / svgnames
  royalblue: "#1D4ED8",
  navyblue: "#1E3A8A",
  midnightblue: "#172554",
  cornflowerblue: "#3B82F6",
  cerulean: "#0284C7",
  skyblue: "#38BDF8",
  turquoise: "#14B8A6",
  bluegreen: "#0D9488",
  forestgreen: "#166534",
  pinegreen: "#115E59",
  olivegreen: "#4D7C0F",
  limegreen: "#65A30D",
  brickred: "#991B1B",
  maroon: "#7F1D1D",
  mahogany: "#7C2D12",
  burgundy: "#881337",
  rubinered: "#BE123C",
  wildstrawberry: "#E11D48",
  salmon: "#FB7185",
  burntorange: "#C2410C",
  bittersweet: "#EA580C",
  goldenrod: "#D97706",
  dandelion: "#F59E0B",
  apricot: "#FDBA74",
  plum: "#7E22CE",
  mulberry: "#86198F",
  orchid: "#C084FC",
  lavender: "#A78BFA",
  periwinkle: "#6366F1",
  sepia: "#713F12",
  tan: "#D2B48C",
  slate: "#475569",
  gold: "#CA8A04",
  silver: "#94A3B8",
  coral: "#F97316",
  tomato: "#EF4444",
  steelblue: "#2563EB",
  darkgreen: "#14532D",
  darkblue: "#1E3A8A",
  darkred: "#991B1B",
  darkorange: "#C2410C",
  darkviolet: "#5B21B6",
  lightblue: "#93C5FD",
  lightgreen: "#86EFAC",
  lightyellow: "#FEF08A",
};

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace(/^#/, "");
  if (clean.length === 3) {
    return [
      Number.parseInt(clean[0] + clean[0], 16),
      Number.parseInt(clean[1] + clean[1], 16),
      Number.parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function parseColorModelSpec(modelRaw: string, specRaw: string): string | null {
  const model = modelRaw.trim().toLowerCase();
  const spec = specRaw.trim();
  if (model === "html") {
    const h = spec.replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(h) || /^[0-9a-f]{6}$/i.test(h)) return `#${h}`;
    return null;
  }
  const nums = spec
    .split(/[,\s]+/)
    .map((n) => Number.parseFloat(n))
    .filter((n) => Number.isFinite(n));
  if (model === "rgb" && nums.length >= 3) {
    const isByte = modelRaw.trim() === "RGB" || nums.some((n) => n > 1);
    const scale = isByte ? 1 : 255;
    return rgbToHex(nums[0] * scale, nums[1] * scale, nums[2] * scale);
  }
  if (model === "cmyk" && nums.length >= 4) {
    const [c, m, y, k] = nums.map((n) => Math.max(0, Math.min(1, n)));
    return rgbToHex(255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k));
  }
  if (model === "gray" && nums.length >= 1) {
    const v = nums[0] > 1 ? nums[0] : nums[0] * 255;
    return rgbToHex(v, v, v);
  }
  return null;
}

const SAFE_HEX_COLOR_RX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function resolveLatexColor(
  raw: string,
  customColors?: Map<string, string>
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (SAFE_HEX_COLOR_RX.test(trimmed)) return trimmed;

  const lookupSingle = (token: string): string | null => {
    const key = token.trim().toLowerCase();
    if (!key) return null;
    if (SAFE_HEX_COLOR_RX.test(key)) return key;
    if (customColors?.has(key)) {
      const val = customColors.get(key)?.trim() || "";
      return SAFE_HEX_COLOR_RX.test(val) ? val : null;
    }
    if (Object.prototype.hasOwnProperty.call(BASE_XCOLORS, key)) {
      return BASE_XCOLORS[key];
    }
    return null;
  };

  // Support xcolor mixing syntax: blue!20, teal!75!black, red!40!yellow
  if (trimmed.includes("!")) {
    const parts = trimmed.split("!").map((p) => p.trim());
    const baseHex = lookupSingle(parts[0]);
    if (!baseHex) return null;
    const baseRgb = hexToRgb(baseHex);
    if (!baseRgb) return baseHex;
    const pct = Number.parseFloat(parts[1] || "100");
    if (!Number.isFinite(pct)) return baseHex;
    const w = Math.max(0, Math.min(100, pct)) / 100;
    const mixHex = parts[2] ? lookupSingle(parts[2]) || "#FFFFFF" : "#FFFFFF";
    const mixRgb = hexToRgb(mixHex) || [255, 255, 255];
    return rgbToHex(
      baseRgb[0] * w + mixRgb[0] * (1 - w),
      baseRgb[1] * w + mixRgb[1] * (1 - w),
      baseRgb[2] * w + mixRgb[2] * (1 - w)
    );
  }

  return lookupSingle(trimmed);
}

/* ==================== EXTENDED SYMBOLS (AMS / STMARYRD / UPGREEK / GENSYMB / EUROSYM) ==================== */

export const PACKAGE_MATH_SYMBOLS: Record<string, { ch: string; tag: "mi" | "mo" }> = {
  // mathtools & amssymb extensions
  coloneqq: { ch: "≔", tag: "mo" },
  eqqcolon: { ch: "≕", tag: "mo" },
  vcentcolon: { ch: ":", tag: "mo" },
  triangleq: { ch: "≜", tag: "mo" },
  circeq: { ch: "≗", tag: "mo" },
  doteq: { ch: "≐", tag: "mo" },
  asymp: { ch: "≍", tag: "mo" },
  lesssim: { ch: "≲", tag: "mo" },
  gtrsim: { ch: "≳", tag: "mo" },
  lessgtr: { ch: "≶", tag: "mo" },
  gtrless: { ch: "≷", tag: "mo" },
  nless: { ch: "≮", tag: "mo" },
  ngtr: { ch: "≯", tag: "mo" },
  nleq: { ch: "≰", tag: "mo" },
  ngeq: { ch: "≱", tag: "mo" },
  lll: { ch: "⋘", tag: "mo" },
  ggg: { ch: "⋙", tag: "mo" },
  subsetneq: { ch: "⊊", tag: "mo" },
  supsetneq: { ch: "⊋", tag: "mo" },
  nsubseteq: { ch: "⊈", tag: "mo" },
  nsupseteq: { ch: "⊉", tag: "mo" },
  sqsubset: { ch: "⊏", tag: "mo" },
  sqsupset: { ch: "⊐", tag: "mo" },
  sqsubseteq: { ch: "⊑", tag: "mo" },
  sqsupseteq: { ch: "⊒", tag: "mo" },
  nmid: { ch: "∤", tag: "mo" },
  nparallel: { ch: "∦", tag: "mo" },
  nvdash: { ch: "⊬", tag: "mo" },
  nvDash: { ch: "⊭", tag: "mo" },
  Vdash: { ch: "⊩", tag: "mo" },
  vDash: { ch: "⊨", tag: "mo" },
  twoheadrightarrow: { ch: "↠", tag: "mo" },
  twoheadleftarrow: { ch: "↞", tag: "mo" },
  hookrightarrow: { ch: "↪", tag: "mo" },
  hookleftarrow: { ch: "↩", tag: "mo" },
  rightarrowtail: { ch: "↣", tag: "mo" },
  rightleftharpoons: { ch: "⇌", tag: "mo" },
  leftrightharpoons: { ch: "⇋", tag: "mo" },
  rightharpoonup: { ch: "⇀", tag: "mo" },
  rightharpoondown: { ch: "⇁", tag: "mo" },
  leftharpoonup: { ch: "↼", tag: "mo" },
  leftharpoondown: { ch: "↽", tag: "mo" },
  leadsto: { ch: "⇝", tag: "mo" },
  rightsquigarrow: { ch: "⇝", tag: "mo" },
  leftrightsquigarrow: { ch: "↭", tag: "mo" },
  nrightarrow: { ch: "↛", tag: "mo" },
  nleftarrow: { ch: "↚", tag: "mo" },
  nRightarrow: { ch: "⇏", tag: "mo" },
  nLeftarrow: { ch: "⇍", tag: "mo" },
  nleftrightarrow: { ch: "↮", tag: "mo" },
  nLeftrightarrow: { ch: "⇎", tag: "mo" },
  circlearrowleft: { ch: "↺", tag: "mo" },
  circlearrowright: { ch: "↻", tag: "mo" },
  curvearrowleft: { ch: "↶", tag: "mo" },
  curvearrowright: { ch: "↷", tag: "mo" },
  ltimes: { ch: "⋉", tag: "mo" },
  rtimes: { ch: "⋊", tag: "mo" },
  boxplus: { ch: "⊞", tag: "mo" },
  boxminus: { ch: "⊟", tag: "mo" },
  boxtimes: { ch: "⊠", tag: "mo" },
  boxdot: { ch: "⊡", tag: "mo" },
  circledast: { ch: "⊛", tag: "mo" },
  circledcirc: { ch: "⊚", tag: "mo" },
  circleddash: { ch: "⊝", tag: "mo" },
  veebar: { ch: "⊻", tag: "mo" },
  barwedge: { ch: "⊼", tag: "mo" },
  intercal: { ch: "⊺", tag: "mo" },
  complement: { ch: "∁", tag: "mo" },
  hslash: { ch: "ℏ", tag: "mi" },
  beth: { ch: "ℶ", tag: "mi" },
  gimel: { ch: "ℷ", tag: "mi" },
  daleth: { ch: "ℸ", tag: "mi" },
  mho: { ch: "℧", tag: "mi" },
  measuredangle: { ch: "∡", tag: "mo" },
  sphericalangle: { ch: "∢", tag: "mo" },
  blacktriangle: { ch: "▲", tag: "mo" },
  blacktriangledown: { ch: "▼", tag: "mo" },
  blacklozenge: { ch: "◆", tag: "mo" },
  lozenge: { ch: "◊", tag: "mo" },
  diamond: { ch: "◇", tag: "mo" },
  maltese: { ch: "✠", tag: "mo" },
  // stmaryrd
  llbracket: { ch: "⟦", tag: "mo" },
  rrbracket: { ch: "⟧", tag: "mo" },
  mapsfrom: { ch: "↤", tag: "mo" },
  longmapsfrom: { ch: "⟻", tag: "mo" },
  shortrightarrow: { ch: "→", tag: "mo" },
  shortleftarrow: { ch: "←", tag: "mo" },
  // upgreek
  upalpha: { ch: "α", tag: "mi" },
  upbeta: { ch: "β", tag: "mi" },
  upgamma: { ch: "γ", tag: "mi" },
  updelta: { ch: "δ", tag: "mi" },
  upepsilon: { ch: "ε", tag: "mi" },
  upzeta: { ch: "ζ", tag: "mi" },
  upeta: { ch: "η", tag: "mi" },
  uptheta: { ch: "θ", tag: "mi" },
  upkappa: { ch: "κ", tag: "mi" },
  uplambda: { ch: "λ", tag: "mi" },
  upmu: { ch: "μ", tag: "mi" },
  upnu: { ch: "ν", tag: "mi" },
  upxi: { ch: "ξ", tag: "mi" },
  uppi: { ch: "π", tag: "mi" },
  uprho: { ch: "ρ", tag: "mi" },
  upsigma: { ch: "σ", tag: "mi" },
  uptau: { ch: "τ", tag: "mi" },
  upphi: { ch: "φ", tag: "mi" },
  upchi: { ch: "χ", tag: "mi" },
  uppsi: { ch: "ψ", tag: "mi" },
  upomega: { ch: "ω", tag: "mi" },
  UpGamma: { ch: "Γ", tag: "mi" },
  UpDelta: { ch: "Δ", tag: "mi" },
  UpTheta: { ch: "Θ", tag: "mi" },
  UpLambda: { ch: "Λ", tag: "mi" },
  UpPi: { ch: "Π", tag: "mi" },
  UpSigma: { ch: "Σ", tag: "mi" },
  UpPhi: { ch: "Φ", tag: "mi" },
  UpPsi: { ch: "Ψ", tag: "mi" },
  UpOmega: { ch: "Ω", tag: "mi" },
  // gensymb / eurosym / wasysym
  celsius: { ch: "℃", tag: "mi" },
  ohm: { ch: "Ω", tag: "mi" },
  micro: { ch: "µ", tag: "mi" },
  perthousand: { ch: "‰", tag: "mo" },
  permil: { ch: "‰", tag: "mo" },
  euro: { ch: "€", tag: "mo" },
  EUR: { ch: "€", tag: "mo" },
  checked: { ch: "✓", tag: "mo" },
  XBox: { ch: "☒", tag: "mo" },
  Box: { ch: "☐", tag: "mo" },
  lightning: { ch: "⚡", tag: "mo" },
  diameter: { ch: "⌀", tag: "mo" },
  // physics standalone operators
  grad: { ch: "∇", tag: "mo" },
  laplacian: { ch: "∇²", tag: "mo" },
};

export const PACKAGE_TEXT_SYMBOLS: Record<string, string> = {
  euro: "€",
  EUR: "€",
  texteuro: "€",
  textcopyright: "©",
  copyright: "©",
  textregistered: "®",
  texttrademark: "™",
  textdegree: "°",
  degree: "°",
  celsius: "℃",
  textcelsius: "℃",
  ohm: "Ω",
  micro: "µ",
  perthousand: "‰",
  permil: "‰",
  textpm: "±",
  texttimes: "×",
  textdiv: "÷",
  textbullet: "•",
  textellipsis: "…",
  dots: "…",
  ldots: "…",
  checkmark: "✓",
  checked: "✓",
  XBox: "☒",
  Box: "☐",
  lightning: "⚡",
  smiley: "☺",
  frownie: "☹",
  diameter: "⌀",
  S: "§",
  P: "¶",
  dag: "†",
  ddag: "‡",
  pounds: "£",
  // fontawesome5 direct shortcuts
  faGithub: "⌘",
  faEnvelope: "✉",
  faGlobe: "🌐",
  faPhone: "☎",
  faLinkedin: "in",
  faTwitter: "𝕏",
  faCheck: "✓",
  faCheckCircle: "✔",
  faTimes: "✕",
  faStar: "★",
  faBook: "📖",
  faCode: "</>",
  faFile: "📄",
  faFilePdf: "📄",
  faDownload: "⬇",
  faLink: "🔗",
  faExternalLinkAlt: "↗",
  faMapMarker: "📍",
  faMapMarkerAlt: "📍",
  faCalendar: "📅",
  faCalendarAlt: "📅",
  faUser: "👤",
  faUsers: "👥",
  faGraduationCap: "🎓",
  faUniversity: "🏛",
  faFlask: "⚗",
  faLightbulb: "💡",
  faExclamationTriangle: "⚠",
  faInfoCircle: "ℹ",
  faClock: "🕒",
  faAward: "🏅",
  faBriefcase: "💼",
  faBuilding: "🏢",
  faHome: "⌂",
  faSearch: "🔍",
  faCog: "⚙",
};

export function renderFontAwesomeIcon(name: string): string {
  const clean = name.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  const map: Record<string, string> = {
    github: "⌘",
    envelope: "✉",
    mail: "✉",
    globe: "🌐",
    phone: "☎",
    linkedin: "in",
    twitter: "𝕏",
    check: "✓",
    "check-circle": "✔",
    times: "✕",
    star: "★",
    book: "📖",
    code: "&lt;/&gt;",
    file: "📄",
    "file-pdf": "📄",
    download: "⬇",
    link: "🔗",
    "map-marker": "📍",
    "map-marker-alt": "📍",
    calendar: "📅",
    user: "👤",
    users: "👥",
    "graduation-cap": "🎓",
    university: "🏛",
    flask: "⚗",
    lightbulb: "💡",
    "exclamation-triangle": "⚠",
    "info-circle": "ℹ",
    clock: "🕒",
    award: "🏅",
    briefcase: "💼",
    home: "⌂",
    cog: "⚙",
  };
  const glyph = Object.prototype.hasOwnProperty.call(map, clean) ? map[clean] : "◆";
  return `<span class="latex-fa-icon" title="${escHtml(clean)}">${glyph}</span>`;
}

export function renderPifontDing(codeStr: string): string {
  const code = Number.parseInt(codeStr.trim(), 10);
  const map: Record<number, string> = {
    33: "✁", 34: "✂", 36: "✄", 37: "☎", 38: "✆", 41: "✉", 42: "☛", 43: "☞",
    45: "✍", 51: "✓", 52: "✔", 53: "✕", 54: "✖", 55: "✗", 56: "✘",
    65: "✡", 72: "★", 73: "☆", 74: "✪", 75: "✫", 80: "✰", 81: "✱",
    108: "●", 109: "❍", 110: "■", 111: "❏", 112: "❐", 113: "❑", 114: "❒",
    115: "▲", 116: "▼", 117: "◆", 118: "❖",
    172: "①", 173: "②", 174: "③", 175: "④", 176: "⑤", 177: "⑥", 178: "⑦", 179: "⑧", 180: "⑨", 181: "⑩",
    212: "→", 213: "↔", 214: "↕", 217: "➔", 219: "➝", 220: "➞", 221: "➟", 222: "➠",
    224: "➢", 225: "➣", 226: "➤", 228: "➦", 229: "➧", 232: "➪", 252: "➜",
  };
  return escHtml(map[code] || "•");
}

/* ==================== SIUNITX FORMATTER ==================== */

const SI_PREFIXES: Record<string, string> = {
  yocto: "y", zepto: "z", atto: "a", femto: "f", pico: "p", nano: "n",
  micro: "µ", milli: "m", centi: "c", deci: "d", deca: "da", deka: "da",
  hecto: "h", kilo: "k", mega: "M", giga: "G", tera: "T", peta: "P", exa: "E",
  zetta: "Z", yotta: "Y",
};

const SI_UNITS: Record<string, string> = {
  meter: "m", metre: "m", gram: "g", second: "s", ampere: "A", kelvin: "K",
  mole: "mol", candela: "cd", hertz: "Hz", newton: "N", pascal: "Pa",
  joule: "J", watt: "W", coulomb: "C", volt: "V", farad: "F", ohm: "Ω",
  siemens: "S", weber: "Wb", tesla: "T", henry: "H", lumen: "lm", lux: "lx",
  becquerel: "Bq", gray: "Gy", sievert: "Sv", katal: "kat",
  liter: "L", litre: "L", bar: "bar", electronvolt: "eV", dalton: "Da",
  angstrom: "Å", degree: "°", arcminute: "′", arcsecond: "″",
  celsius: "°C", degreeCelsius: "°C", percent: "%",
  minute: "min", hour: "h", day: "d", year: "yr",
  radian: "rad", steradian: "sr", byte: "B", bit: "b",
  gramme: "g", tonne: "t", hectare: "ha",
};

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "-": "⁻", "+": "⁺",
};

function toUnicodeSup(str: string): string {
  return str
    .split("")
    .map((c) => SUPERSCRIPT_DIGITS[c] || c)
    .join("");
}

export function formatSiunitxNumberHtml(raw: string): string {
  const s = raw.trim().replace(/\s+/g, "");
  // Scientific notation: 1.23e-4 or 1.23E+5 or 1.23+-0.04
  const sciM = /^([+-]?\d*(?:\.\d+)?)(?:\(([\d.]+)\))?[eE]([+-]?\d+)$/.exec(s);
  if (sciM) {
    const mantissa = sciM[1].replace(/^-/, "−");
    const unc = sciM[2] ? `(${escHtml(sciM[2])})` : "";
    const exp = sciM[3].replace(/^\+/, "").replace(/^-/, "−");
    if (!mantissa || mantissa === "1") {
      return `10<sup>${escHtml(exp)}</sup>`;
    }
    return `${escHtml(mantissa)}${unc}&thinsp;×&thinsp;10<sup>${escHtml(exp)}</sup>`;
  }
  const pmM = /^([+-]?[\d.]+)\s*(?:\+\-|\\pm)\s*([\d.]+)$/.exec(raw.trim());
  if (pmM) {
    return `${escHtml(pmM[1].replace(/^-/, "−"))}&thinsp;±&thinsp;${escHtml(pmM[2])}`;
  }
  return escHtml(s.replace(/^-/, "−"));
}

export function formatSiunitxUnitHtml(raw: string): string {
  const src = raw.trim();
  if (!src) return "";
  if (!src.includes("\\")) {
    return escHtml(src);
  }
  const tokens: Array<{ text: string; exp?: number }> = [];
  let pendingPrefix = "";
  let negateNext = false;
  let pendingPower: number | null = null;

  const rx = /\\([a-zA-Z]+)(?:\{([^}]*)\})?|([/\^._\-\dA-Za-z]+)/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(src)) !== null) {
    if (m[1]) {
      const cmd = m[1];
      const arg = m[2];
      if (cmd === "per") {
        negateNext = true;
        continue;
      }
      if (cmd === "square") {
        pendingPower = 2;
        continue;
      }
      if (cmd === "cubic") {
        pendingPower = 3;
        continue;
      }
      if (cmd === "squared" && tokens.length > 0) {
        const last = tokens[tokens.length - 1];
        last.exp = (last.exp ?? 1) < 0 ? -2 : 2;
        continue;
      }
      if (cmd === "cubed" && tokens.length > 0) {
        const last = tokens[tokens.length - 1];
        last.exp = (last.exp ?? 1) < 0 ? -3 : 3;
        continue;
      }
      if (cmd === "tothe" && arg && tokens.length > 0) {
        const p = Number.parseInt(arg.trim(), 10);
        if (Number.isFinite(p)) {
          tokens[tokens.length - 1].exp = p;
        }
        continue;
      }
      if (cmd === "raiseto" && arg) {
        const p = Number.parseInt(arg.trim(), 10);
        if (Number.isFinite(p)) pendingPower = p;
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(SI_PREFIXES, cmd)) {
        pendingPrefix += SI_PREFIXES[cmd];
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(SI_UNITS, cmd)) {
        const exp = pendingPower !== null ? (negateNext ? -pendingPower : pendingPower) : negateNext ? -1 : undefined;
        tokens.push({ text: pendingPrefix + SI_UNITS[cmd], exp });
        pendingPrefix = "";
        negateNext = false;
        pendingPower = null;
        continue;
      }
      // Fallback command text
      tokens.push({ text: pendingPrefix + cmd, exp: negateNext ? -1 : undefined });
      pendingPrefix = "";
      negateNext = false;
      pendingPower = null;
    } else if (m[3]) {
      const lit = m[3].trim();
      if (lit && lit !== ".") {
        tokens.push({ text: lit });
      }
    }
  }

  return tokens
    .map((tk) => {
      const expStr = tk.exp !== undefined && tk.exp !== 1 ? `<sup>${escHtml(String(tk.exp).replace("-", "−"))}</sup>` : "";
      return `${escHtml(tk.text)}${expStr}`;
    })
    .join("&thinsp;");
}

export function formatSiunitxAngleHtml(raw: string): string {
  const parts = raw.split(";").map((p) => p.trim());
  let out = "";
  if (parts[0]) out += `${escHtml(parts[0].replace(/^-/, "−"))}°`;
  if (parts[1]) out += `${escHtml(parts[1])}′`;
  if (parts[2]) out += `${escHtml(parts[2])}″`;
  return out || `${escHtml(raw.trim())}°`;
}

export function formatSiunitxUnitPlain(raw: string): string {
  return formatSiunitxUnitHtml(raw)
    .replace(/<sup>([^<]+)<\/sup>/g, (_, e: string) => toUnicodeSup(e.replace("−", "-")))
    .replace(/&thinsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/* ==================== MHCHEM CHEMICAL FORMULA RENDERER ==================== */

export function renderMhchemHtml(raw: string): string {
  // Store trusted generated arrow fragments in a side table keyed by an unspoofable control sentinel
  const arrowHtmlSlots: string[] = [];
  const makeSlot = (html: string): string => {
    const idx = arrowHtmlSlots.length;
    arrowHtmlSlots.push(html);
    return `\u0000CHEMARROW${idx}\u0000`;
  };

  let s = raw.trim().replace(/\u0000/g, "");
  // Match labeled reaction arrows BEFORE bare arrows so <=>[top][bot] is reachable
  s = s.replace(/<=>\[([^\]]*)\](?:\[([^\]]*)\])?/g, (_, top: string, bot?: string) =>
    makeSlot(
      `<span class="latex-chem-arrow"><span class="latex-chem-top">${escHtml(top)}</span><span class="latex-chem-shaft">⇌</span>${
        bot ? `<span class="latex-chem-bot">${escHtml(bot)}</span>` : ""
      }</span>`
    )
  );
  s = s.replace(/->\[([^\]]*)\](?:\[([^\]]*)\])?/g, (_, top: string, bot?: string) =>
    makeSlot(
      `<span class="latex-chem-arrow"><span class="latex-chem-top">${escHtml(top)}</span><span class="latex-chem-shaft">⟶</span>${
        bot ? `<span class="latex-chem-bot">${escHtml(bot)}</span>` : ""
      }</span>`
    )
  );
  s = s.replace(/<=>/g, " ⇌ ");
  s = s.replace(/<->/g, " ↔ ");
  s = s.replace(/->/g, " → ");
  s = s.replace(/<-/g, " ← ");

  // Tokenize strictly on our internal NUL sentinel so raw HTML in user input is NEVER treated as trusted
  const segments = s.split(/(\u0000CHEMARROW\d+\u0000)/g);
  return segments
    .map((seg) => {
      const slotM = /^\u0000CHEMARROW(\d+)\u0000$/.exec(seg);
      if (slotM) {
        return arrowHtmlSlots[Number(slotM[1])] ?? "";
      }
      let out = "";
      let i = 0;
      while (i < seg.length) {
        const ch = seg[i];
        // Explicit superscript ^{...}
        if (ch === "^" && seg[i + 1] === "{") {
          const end = seg.indexOf("}", i + 2);
          if (end > i) {
            out += `<sup>${escHtml(seg.slice(i + 2, end).replace(/-/g, "−"))}</sup>`;
            i = end + 1;
            continue;
          }
        }
        // Explicit subscript _{...}
        if (ch === "_" && seg[i + 1] === "{") {
          const end = seg.indexOf("}", i + 2);
          if (end > i) {
            out += `<sub>${escHtml(seg.slice(i + 2, end))}</sub>`;
            i = end + 1;
            continue;
          }
        }
        // Short superscript ^2+ or ^- or ^+
        if (ch === "^") {
          const m = /^\^([0-9]*[+-]|[a-zA-Z0-9])/.exec(seg.slice(i));
          if (m) {
            out += `<sup>${escHtml(m[1].replace(/-/g, "−"))}</sup>`;
            i += m[0].length;
            continue;
          }
        }
        // Element followed by digits -> subscript digits (e.g. H2O, SO4, (NH4)2)
        if (/[A-Za-z)\]]/.test(ch)) {
          out += escHtml(ch);
          i++;
          const numM = /^(\d+)/.exec(seg.slice(i));
          if (numM) {
            out += `<sub>${numM[1]}</sub>`;
            i += numM[1].length;
          }
          // Trailing single ionic charge like Fe+ or Cl- (not followed by space+letter like A + B)
          const prevNonSpace = seg[i - 1] || "";
          if (
            /[A-Za-z0-9)\]]/.test(prevNonSpace) &&
            (seg[i] === "+" || seg[i] === "-") &&
            (i + 1 >= seg.length || /[\s,;.)\]]/.test(seg[i + 1]))
          ) {
            out += `<sup>${seg[i] === "-" ? "−" : "+"}</sup>`;
            i++;
          }
          continue;
        }
        out += escHtml(ch);
        i++;
      }
      return out;
    })
    .join("");
}

/* ==================== LIPSUM / BLINDTEXT PLACEHOLDER GENERATOR ==================== */

const SAMPLE_ACADEMIC_PARAGRAPHS = [
  "This placeholder paragraph demonstrates standard academic typography, balanced line wrapping, and inter-paragraph spacing across multi-section manuscripts. Adjust page margins with the geometry package or tune vertical rhythm using setspace to evaluate document flow before drafting final prose.",
  "Structured scientific writing benefits from clear section hierarchies, consistent mathematical notation, and crisp visual alignment between display equations and surrounding commentary. Placeholder blocks allow authors to inspect column widths, running headers, and page breaks in real time.",
  "In empirical evaluations, reproducible layouts ensure that tables, captions, footnotes, and cross-references remain legible across both screen previews and exported PDF editions. Updating preamble options automatically reflows every page according to the active package configuration.",
  "Comparative layout checks help verify how multi-column regions, framed callout boxes, and numbered theorem environments interact near page boundaries. Additional paragraphs can be requested with optional index ranges such as \\lipsum[1-3].",
  "Consistent typographic proportions reduce visual fatigue during long technical reviews. By combining semantic LaTeX markup with automatic package resolution, drafts maintain publication-ready structure throughout iterative editing.",
];

export function generatePlaceholderParagraphs(rangeOpt?: string | null): string {
  let start = 1;
  let end = 2;
  if (rangeOpt) {
    const trimmed = rangeOpt.trim();
    const rangeM = /^(\d+)\s*-\s*(\d+)$/.exec(trimmed);
    const singleM = /^(\d+)$/.exec(trimmed);
    if (rangeM) {
      start = Math.max(1, Number.parseInt(rangeM[1], 10));
      end = Math.min(start + 7, Math.max(start, Number.parseInt(rangeM[2], 10)));
    } else if (singleM) {
      start = Math.max(1, Number.parseInt(singleM[1], 10));
      end = start;
    }
  }
  const paragraphs: string[] = [];
  for (let idx = start; idx <= end; idx++) {
    const text = SAMPLE_ACADEMIC_PARAGRAPHS[(idx - 1) % SAMPLE_ACADEMIC_PARAGRAPHS.length];
    paragraphs.push(`<p class="latex-placeholder-para">${escHtml(text)}</p>`);
  }
  return paragraphs.join("\n");
}

/* ==================== ALGORITHM / PSEUDOCODE RENDERER ==================== */

export function renderAlgorithmHtml(
  inner: string,
  algNum: number,
  locale: LatexLocaleLabels,
  renderInline: (tex: string) => string
): string {
  let body = inner.trim();
  if (body.startsWith("[")) {
    const cb = body.indexOf("]");
    if (cb > 0) body = body.slice(cb + 1);
  }

  let title = "";
  const capM = /\\caption\{([^}]*)\}/.exec(body);
  if (capM) {
    title = capM[1].trim();
    body = body.replace(capM[0], "");
  }
  body = body
    .replace(/\\label\{[^}]*\}/g, "")
    .replace(/\\begin\{algorithmic\}(?:\[\d+\])?/g, "")
    .replace(/\\end\{algorithmic\}/g, "")
    .replace(/\\DontPrintSemicolon\b/g, "")
    .replace(/\\SetAlgoLined\b/g, "");

  const rawLines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let indent = 0;
  let lineNo = 0;
  const rows: string[] = [];

  for (let raw of rawLines) {
    raw = raw.replace(/\\;$/, "").trim();
    if (!raw) continue;

    // Closing block keywords decrease indent first
    if (/^\\(?:EndFor|EndWhile|EndIf|EndFunction|EndProcedure|EndLoop|Until)\b/.test(raw)) {
      indent = Math.max(0, indent - 1);
      const endM = /^\\(EndFor|EndWhile|EndIf|EndFunction|EndProcedure|EndLoop|Until)(?:\{([^}]*)\})?/.exec(raw);
      const kw = endM?.[1] || "end";
      const labelMap: Record<string, string> = {
        EndFor: "end for",
        EndWhile: "end while",
        EndIf: "end if",
        EndFunction: "end function",
        EndProcedure: "end procedure",
        EndLoop: "end loop",
        Until: "until",
      };
      lineNo++;
      rows.push(
        `<div class="latex-alg-line"><span class="latex-alg-ln">${lineNo}</span><span style="padding-left:${indent * 18}px"><strong>${labelMap[kw] || kw}</strong>${endM?.[2] ? ` ${renderInline(endM[2])}` : ""}</span></div>`
      );
      continue;
    }

    if (/^\\(?:Else|ElsIf)\b/.test(raw)) {
      const curIndent = Math.max(0, indent - 1);
      const elsM = /^\\(Else|ElsIf)(?:\{([^}]*)\})?/.exec(raw);
      lineNo++;
      rows.push(
        `<div class="latex-alg-line"><span class="latex-alg-ln">${lineNo}</span><span style="padding-left:${curIndent * 18}px"><strong>${
          elsM?.[1] === "ElsIf" ? "else if" : "else"
        }</strong>${elsM?.[2] ? ` ${renderInline(elsM[2])} <strong>then</strong>` : ""}</span></div>`
      );
      continue;
    }

    // Input / Output directives (no line number)
    const ioM = /^\\(KwIn|KwOut|KwData|KwResult|Require|Ensure)\s*(?:\{([^}]*)\}|(.+))$/.exec(raw);
    if (ioM) {
      const tagMap: Record<string, string> = {
        KwIn: "Input:",
        KwData: "Input:",
        Require: "Require:",
        KwOut: "Output:",
        KwResult: "Output:",
        Ensure: "Ensure:",
      };
      const content = (ioM[2] ?? ioM[3] ?? "").trim();
      rows.push(
        `<div class="latex-alg-io"><strong>${tagMap[ioM[1]] || ioM[1]}</strong> ${renderInline(content)}</div>`
      );
      continue;
    }

    // Opening block keywords (For, While, If, Function, Procedure)
    const blockM = /^\\(For|ForAll|While|If|Function|Procedure)\{([^}]*)\}(?:\{([^}]*)\})?/.exec(raw);
    if (blockM) {
      lineNo++;
      const kw = blockM[1];
      const cond = blockM[2];
      const tail = blockM[3];
      let rendered = "";
      if (kw === "For" || kw === "ForAll") {
        rendered = `<strong>${kw === "ForAll" ? "for all" : "for"}</strong> ${renderInline(cond)} <strong>do</strong>`;
      } else if (kw === "While") {
        rendered = `<strong>while</strong> ${renderInline(cond)} <strong>do</strong>`;
      } else if (kw === "If") {
        rendered = `<strong>if</strong> ${renderInline(cond)} <strong>then</strong>`;
      } else {
        rendered = `<strong>${kw.toLowerCase()}</strong> <span class="latex-alg-fn">${escHtml(cond)}</span>(${tail ? renderInline(tail) : ""})`;
      }
      rows.push(
        `<div class="latex-alg-line"><span class="latex-alg-ln">${lineNo}</span><span style="padding-left:${indent * 18}px">${rendered}</span></div>`
      );
      indent++;
      continue;
    }

    // Standard \State / \Return / plain statement
    lineNo++;
    const commentSlots: string[] = [];
    const stmtWithSlots = raw
      .replace(/\u0000/g, "")
      .replace(/^\\State\s+/, "")
      .replace(/\\Return\b/g, "\u0001RETURN\u0001")
      .replace(/\\Comment\{([^}]*)\}/g, (_, commentText: string) => {
        const idx = commentSlots.length;
        commentSlots.push(
          `<span class="latex-alg-comment">▷ ${renderInline(commentText)}</span>`
        );
        return `\u0000ALGCOMMENT${idx}\u0000`;
      });
    const parts = stmtWithSlots.split(/(\u0000ALGCOMMENT\d+\u0000)/g);
    const renderedStmt = parts
      .map((part) => {
        const slotM = /^\u0000ALGCOMMENT(\d+)\u0000$/.exec(part);
        if (slotM) return commentSlots[Number(slotM[1])] ?? "";
        return renderInline(part).replace(/\u0001RETURN\u0001/g, "<strong>return</strong>");
      })
      .join(" ");

    rows.push(
      `<div class="latex-alg-line"><span class="latex-alg-ln">${lineNo}</span><span style="padding-left:${indent * 18}px">${renderedStmt}</span></div>`
    );
  }

  return `<div class="latex-algorithm">
    <div class="latex-algorithm-head"><strong>${escHtml(locale.algorithm)} ${algNum}</strong>${
    title ? `: ${renderInline(title)}` : ""
  }</div>
    <div class="latex-algorithm-body">${rows.join("")}</div>
  </div>`;
}

/* ==================== TIKZ & TIKZ-CD INLINE SVG RENDERER ==================== */

export function renderTikzPictureSvg(
  body: string,
  customColors?: Map<string, string>
): string {
  const statements = body
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  interface SvgShape {
    kind: "path" | "circle" | "rect" | "grid" | "node";
    pts: Array<[number, number]>;
    r?: number;
    stroke: string;
    fill: string;
    strokeWidth: number;
    dashed?: boolean;
    dotted?: boolean;
    arrowEnd?: boolean;
    arrowStart?: boolean;
    label?: string;
    shape?: "circle" | "rect" | "none";
  }

  const shapes: SvgShape[] = [];
  const coords = new Map<string, [number, number]>();
  const allPoints: Array<[number, number]> = [];

  const parsePoint = (raw: string): [number, number] | null => {
    const clean = raw.trim();
    if (coords.has(clean)) return coords.get(clean)!;
    const m = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(clean);
    if (!m) return null;
    const x = Number.parseFloat(m[1]);
    const y = Number.parseFloat(m[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    allPoints.push([x, y]);
    return [x, y];
  };

  const parseOpts = (rawOpt: string) => {
    const opts = rawOpt
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean);
    let stroke = "#0F172A";
    let fill = "none";
    let strokeWidth = 1.6;
    let dashed = false;
    let dotted = false;
    let arrowEnd = false;
    let arrowStart = false;
    let shape: "circle" | "rect" | "none" = "none";

    for (const o of opts) {
      if (o === "->") arrowEnd = true;
      else if (o === "<-") arrowStart = true;
      else if (o === "<->") {
        arrowStart = true;
        arrowEnd = true;
      } else if (o === "dashed") dashed = true;
      else if (o === "dotted") dotted = true;
      else if (o === "thick") strokeWidth = 2.2;
      else if (o === "very thick" || o === "ultra thick") strokeWidth = 3;
      else if (o === "thin") strokeWidth = 1;
      else if (o === "circle") shape = "circle";
      else if (o === "rectangle" || o === "draw") {
        if (o === "rectangle") shape = "rect";
        else if (shape === "none") shape = "rect";
      } else if (o.startsWith("fill=")) {
        const col = resolveLatexColor(o.slice(5), customColors);
        if (col) fill = col;
      } else if (o.startsWith("draw=")) {
        const col = resolveLatexColor(o.slice(5), customColors);
        if (col) stroke = col;
      } else {
        const col = resolveLatexColor(o, customColors);
        if (col) stroke = col;
      }
    }
    return { stroke, fill, strokeWidth, dashed, dotted, arrowEnd, arrowStart, shape };
  };

  for (const stmt of statements) {
    // \coordinate (A) at (1, 2)
    const coordM = /^\\coordinate\s*\(([^)]+)\)\s*at\s*\(([^)]+)\)/.exec(stmt);
    if (coordM) {
      const pt = parsePoint(coordM[2]);
      if (pt) coords.set(coordM[1].trim(), pt);
      continue;
    }

    // \node[opts] (name) at (x, y) {label}
    const nodeM = /^\\node(?:\[([^\]]*)\])?\s*(?:\(([^)]+)\))?\s*at\s*\(([^)]+)\)\s*\{([\s\S]*)\}$/.exec(stmt);
    if (nodeM) {
      const pt = parsePoint(nodeM[3]);
      if (pt) {
        if (nodeM[2]) coords.set(nodeM[2].trim(), pt);
        const o = parseOpts(nodeM[1] || "");
        shapes.push({
          kind: "node",
          pts: [pt],
          stroke: o.stroke,
          fill: o.fill === "none" ? "#FFFFFF" : o.fill,
          strokeWidth: o.strokeWidth,
          label: nodeM[4].replace(/^\$|\$$/g, "").trim(),
          shape: nodeM[1]?.includes("draw") || o.fill !== "none" ? (o.shape === "none" ? "rect" : o.shape) : "none",
        });
      }
      continue;
    }

    // \draw / \fill / \filldraw
    const drawM = /^\\(draw|fill|filldraw)(?:\[([^\]]*)\])?\s+([\s\S]+)$/.exec(stmt);
    if (drawM) {
      const cmd = drawM[1];
      const o = parseOpts(drawM[2] || "");
      const expr = drawM[3].trim();
      const effectiveFill =
        cmd === "fill" || cmd === "filldraw"
          ? o.fill !== "none"
            ? o.fill
            : o.stroke
          : o.fill;
      const effectiveStroke = cmd === "fill" ? "none" : o.stroke;

      // Circle: (x,y) circle (r) or circle [radius=r]
      const circleM = /^\(([^)]+)\)\s*circle\s*(?:\(([^)]+)\)|\[radius\s*=\s*([^\]]+)\])/.exec(expr);
      if (circleM) {
        const pt = parsePoint(circleM[1]);
        const r = Number.parseFloat((circleM[2] || circleM[3] || "1").replace(/[a-z]+$/i, ""));
        if (pt && Number.isFinite(r)) {
          allPoints.push([pt[0] - r, pt[1] - r], [pt[0] + r, pt[1] + r]);
          shapes.push({
            kind: "circle",
            pts: [pt],
            r,
            stroke: effectiveStroke,
            fill: effectiveFill,
            strokeWidth: o.strokeWidth,
            dashed: o.dashed,
            dotted: o.dotted,
          });
        }
        continue;
      }

      // Rectangle: (x1,y1) rectangle (x2,y2)
      const rectM = /^\(([^)]+)\)\s*rectangle\s*\(([^)]+)\)/.exec(expr);
      if (rectM) {
        const p1 = parsePoint(rectM[1]);
        const p2 = parsePoint(rectM[2]);
        if (p1 && p2) {
          shapes.push({
            kind: "rect",
            pts: [p1, p2],
            stroke: effectiveStroke,
            fill: effectiveFill,
            strokeWidth: o.strokeWidth,
            dashed: o.dashed,
          });
        }
        continue;
      }

      // Grid: (x1,y1) grid (x2,y2)
      const gridM = /^\(([^)]+)\)\s*grid\s*\(([^)]+)\)/.exec(expr);
      if (gridM) {
        const p1 = parsePoint(gridM[1]);
        const p2 = parsePoint(gridM[2]);
        if (p1 && p2) {
          shapes.push({
            kind: "grid",
            pts: [p1, p2],
            stroke: o.stroke === "#0F172A" ? "#CBD5E1" : o.stroke,
            fill: "none",
            strokeWidth: 0.9,
          });
        }
        continue;
      }

      // Polyline: (x1,y1) -- (x2,y2) -- ...
      const ptTokens: Array<[number, number]> = [];
      const ptRx = /\(([^)]+)\)/g;
      let pm: RegExpExecArray | null;
      while ((pm = ptRx.exec(expr)) !== null) {
        const pt = parsePoint(pm[1]);
        if (pt) ptTokens.push(pt);
      }
      if (ptTokens.length >= 2) {
        if (/\bcycle\b/.test(expr)) ptTokens.push(ptTokens[0]);
        const inlineLbl = /node(?:\[[^\]]*\])?\s*\{([^}]*)\}/.exec(expr);
        shapes.push({
          kind: "path",
          pts: ptTokens,
          stroke: effectiveStroke,
          fill: effectiveFill,
          strokeWidth: o.strokeWidth,
          dashed: o.dashed,
          dotted: o.dotted,
          arrowEnd: o.arrowEnd,
          arrowStart: o.arrowStart,
          label: inlineLbl ? inlineLbl[1].replace(/^\$|\$$/g, "").trim() : undefined,
        });
      }
    }
  }

  if (shapes.length === 0 || allPoints.length === 0) {
    return `<div class="latex-tikz-box"><div class="latex-tikz-badge">TikZ Graphic</div><pre class="latex-code"><code>${escHtml(
      body.trim()
    )}</code></pre></div>`;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of allPoints) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const pad = 34;
  const maxSpan = Math.max(spanX, spanY);
  // Fit cleanly within a max 960px canvas while still keeping small unit diagrams crisp
  const scale = Math.min(64, Math.max(0.01, Math.min(360 / maxSpan, (960 - pad * 2) / maxSpan)));
  const svgW = Math.min(1000, Math.max(80, Math.round(spanX * scale + pad * 2)));
  const svgH = Math.min(1000, Math.max(80, Math.round(spanY * scale + pad * 2)));

  const tx = (x: number) => Math.round((x - minX) * scale + pad);
  const ty = (y: number) => Math.round((maxY - y) * scale + pad);
  const safeSvgColor = (c: string, fallback: string) =>
    c === "none" || SAFE_HEX_COLOR_RX.test(c) ? c : fallback;

  const markerId = `tikz-arr-${Math.abs(body.length * 31 + shapes.length)}`;
  const svgEls: string[] = [
    `<defs><marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/></marker></defs>`,
  ];

  for (const s of shapes) {
    const strokeCol = safeSvgColor(s.stroke, "#0F172A");
    const fillCol = safeSvgColor(s.fill, "none");
    const dashAttr = s.dashed
      ? ' stroke-dasharray="6,4"'
      : s.dotted
      ? ' stroke-dasharray="2,4"'
      : "";
    if (s.kind === "grid") {
      const [p1, p2] = s.pts;
      const x0 = Math.ceil(Math.min(p1[0], p2[0]));
      const x1 = Math.floor(Math.max(p1[0], p2[0]));
      const y0 = Math.ceil(Math.min(p1[1], p2[1]));
      const y1 = Math.floor(Math.max(p1[1], p2[1]));
      const stepX = Math.max(1, Math.ceil((x1 - x0 + 1) / 80));
      const stepY = Math.max(1, Math.ceil((y1 - y0 + 1) / 80));
      for (let gx = x0; gx <= x1; gx += stepX) {
        svgEls.push(
          `<line x1="${tx(gx)}" y1="${ty(y0)}" x2="${tx(gx)}" y2="${ty(y1)}" stroke="${strokeCol}" stroke-width="0.9"/>`
        );
      }
      for (let gy = y0; gy <= y1; gy += stepY) {
        svgEls.push(
          `<line x1="${tx(x0)}" y1="${ty(gy)}" x2="${tx(x1)}" y2="${ty(gy)}" stroke="${strokeCol}" stroke-width="0.9"/>`
        );
      }
    } else if (s.kind === "circle") {
      const [cx, cy] = s.pts[0];
      svgEls.push(
        `<circle cx="${tx(cx)}" cy="${ty(cy)}" r="${Math.max(1, Math.min(480, Math.round((s.r || 1) * scale)))}" stroke="${strokeCol}" fill="${fillCol}" stroke-width="${s.strokeWidth}"${dashAttr}/>`
      );
    } else if (s.kind === "rect") {
      const [p1, p2] = s.pts;
      const rx = Math.min(tx(p1[0]), tx(p2[0]));
      const ry = Math.min(ty(p1[1]), ty(p2[1]));
      const rw = Math.abs(tx(p2[0]) - tx(p1[0]));
      const rh = Math.abs(ty(p2[1]) - ty(p1[1]));
      svgEls.push(
        `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" stroke="${strokeCol}" fill="${fillCol}" stroke-width="${s.strokeWidth}"${dashAttr}/>`
      );
    } else if (s.kind === "path") {
      const d = s.pts
        .map((p, idx) => `${idx === 0 ? "M" : "L"} ${tx(p[0])} ${ty(p[1])}`)
        .join(" ");
      const mEnd = s.arrowEnd ? ` marker-end="url(#${markerId})"` : "";
      const mStart = s.arrowStart ? ` marker-start="url(#${markerId})"` : "";
      svgEls.push(
        `<path d="${d}" stroke="${strokeCol}" fill="${fillCol}" stroke-width="${s.strokeWidth}"${dashAttr}${mStart}${mEnd}/>`
      );
      if (s.label) {
        const last = s.pts[s.pts.length - 1];
        svgEls.push(
          `<text x="${tx(last[0]) + 8}" y="${ty(last[1]) - 6}" font-size="13" fill="#0F172A" font-family="serif">${escHtml(s.label)}</text>`
        );
      }
    } else if (s.kind === "node") {
      const [nx, ny] = s.pts[0];
      const px = tx(nx);
      const py = ty(ny);
      if (s.shape === "circle") {
        svgEls.push(
          `<circle cx="${px}" cy="${py}" r="18" stroke="${strokeCol}" fill="${fillCol}" stroke-width="${s.strokeWidth}"/>`
        );
      } else if (s.shape === "rect") {
        const w = Math.max(36, (s.label?.length || 1) * 9 + 18);
        svgEls.push(
          `<rect x="${px - w / 2}" y="${py - 14}" width="${w}" height="28" rx="5" stroke="${strokeCol}" fill="${fillCol}" stroke-width="${s.strokeWidth}"/>`
        );
      }
      if (s.label) {
        svgEls.push(
          `<text x="${px}" y="${py + 4}" text-anchor="middle" font-size="13" fill="#0F172A" font-family="serif">${escHtml(s.label)}</text>`
        );
      }
    }
  }

  return `<div class="latex-tikz-wrap"><svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" class="latex-tikz-svg">${svgEls.join(
    ""
  )}</svg></div>`;
}

export function renderTikzCdSvg(body: string): string {
  const rows = body
    .split(/\\\\/)
    .map((r) => r.trim())
    .filter(Boolean);
  const grid: Array<Array<{ label: string; arrows: Array<{ dir: string; lbl: string }> }>> = [];

  for (const row of rows) {
    const cells = row.split("&").map((c) => c.trim());
    const parsedRow = cells.map((cell) => {
      const arrows: Array<{ dir: string; lbl: string }> = [];
      let label = cell.replace(/\\arrow\[([^\]]*)\]/g, (_, spec: string) => {
        const parts = spec.split(",").map((s) => s.trim());
        const dir = (parts[0] || "r").replace(/["']/g, "");
        const lbl = (parts[1] || "").replace(/^["']|["']$/g, "");
        arrows.push({ dir, lbl });
        return "";
      });
      label = label.replace(/\\rar(?:\[([^\]]*)\])?/g, (_, l?: string) => {
        arrows.push({ dir: "r", lbl: l || "" });
        return "";
      });
      label = label.replace(/\\dar(?:\[([^\]]*)\])?/g, (_, l?: string) => {
        arrows.push({ dir: "d", lbl: l || "" });
        return "";
      });
      return { label: label.trim(), arrows };
    });
    grid.push(parsedRow);
  }

  const numRows = grid.length;
  const numCols = Math.max(1, ...grid.map((r) => r.length));
  const cellW = 110;
  const cellH = 74;
  const pad = 34;
  const svgW = (numCols - 1) * cellW + pad * 2 + 40;
  const svgH = (numRows - 1) * cellH + pad * 2 + 30;
  const cx = (c: number) => pad + 20 + c * cellW;
  const cy = (r: number) => pad + 15 + r * cellH;
  const mId = `cd-arr-${numRows}-${numCols}`;

  const els: string[] = [
    `<defs><marker id="${mId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A"/></marker></defs>`,
  ];

  grid.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell.label) {
        els.push(
          `<text x="${cx(c)}" y="${cy(r) + 5}" text-anchor="middle" font-size="15" font-style="italic" fill="#0F172A" font-family="serif">${escHtml(
            cell.label
          )}</text>`
        );
      }
      for (const arr of cell.arrows) {
        let dr = 0;
        let dc = 0;
        for (const ch of arr.dir) {
          if (ch === "r") dc++;
          else if (ch === "l") dc--;
          else if (ch === "d") dr++;
          else if (ch === "u") dr--;
        }
        const x1 = cx(c);
        const y1 = cy(r);
        const x2 = cx(c + dc);
        const y2 = cy(r + dr);
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const shrink = 18;
        const sx = x1 + (dx / dist) * shrink;
        const sy = y1 + (dy / dist) * shrink;
        const ex = x2 - (dx / dist) * shrink;
        const ey = y2 - (dy / dist) * shrink;
        els.push(
          `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#0F172A" stroke-width="1.3" marker-end="url(#${mId})"/>`
        );
        if (arr.lbl) {
          const mx = (sx + ex) / 2;
          const my = (sy + ey) / 2 - 7;
          els.push(
            `<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" font-size="12" font-style="italic" fill="#0F766E" font-family="serif">${escHtml(
              arr.lbl
            )}</text>`
          );
        }
      }
    });
  });

  return `<div class="latex-tikz-wrap"><svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" class="latex-tikz-svg">${els.join(
    ""
  )}</svg></div>`;
}

/* ==================== LAYOUT / PREAMBLE PACKAGE EXTRACTOR ==================== */

function parseTexLengthToPx(raw: string): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*(in|cm|mm|pt|em|px)?$/i.exec(raw.trim());
  if (!m) return null;
  const val = Number.parseFloat(m[1]);
  if (!Number.isFinite(val)) return null;
  const unit = (m[2] || "in").toLowerCase();
  const pxMap: Record<string, number> = {
    in: 72,
    cm: 28.35,
    mm: 2.835,
    pt: 1,
    em: 14,
    px: 1,
  };
  return Math.max(16, Math.min(136, Math.round(val * (pxMap[unit] ?? 72))));
}

export function extractPackagePageLayout(
  preamble: string,
  loadedPackages: LoadedLatexPackageMap,
  customColors: Map<string, string>
): LatexPageLayout {
  const layout: LatexPageLayout = { locale: DEFAULT_LOCALE };

  // 1. Geometry options from \usepackage[...]{geometry} or \geometry{...}
  const geomPkg = loadedPackages["geometry"];
  const geomSources: string[] = [];
  if (geomPkg && geomPkg.options.length > 0) {
    geomSources.push(geomPkg.options.join(","));
  }
  const geomCmdRx = /\\(?:new)?geometry\{([^}]+)\}/g;
  let gm: RegExpExecArray | null;
  while ((gm = geomCmdRx.exec(preamble)) !== null) {
    geomSources.push(gm[1]);
  }
  if (geomSources.length > 0) {
    let top: number | null = null;
    let right: number | null = null;
    let bottom: number | null = null;
    let left: number | null = null;
    for (const part of geomSources.join(",").split(",")) {
      const token = part.trim();
      if (!token) continue;
      const lower = token.toLowerCase();
      if (lower === "a4paper") layout.paperSizeOverride = "a4";
      else if (lower === "letterpaper") layout.paperSizeOverride = "letter";
      else if (lower === "landscape") layout.landscape = true;
      else if (lower === "portrait") layout.landscape = false;
      else if (token.includes("=")) {
        const [k, v] = token.split("=").map((s) => s.trim());
        const px = parseTexLengthToPx(v);
        if (px !== null) {
          const kl = k.toLowerCase();
          if (kl === "margin") {
            top = right = bottom = left = px;
          } else if (kl === "hmargin") {
            left = right = px;
          } else if (kl === "vmargin") {
            top = bottom = px;
          } else if (kl === "top") {
            top = px;
          } else if (kl === "bottom") {
            bottom = px;
          } else if (kl === "left" || kl === "inner") {
            left = px;
          } else if (kl === "right" || kl === "outer") {
            right = px;
          }
        }
      }
    }
    if (top !== null || right !== null || bottom !== null || left !== null) {
      layout.paddingCss = `${top ?? 56}px ${right ?? 56}px ${bottom ?? 56}px ${left ?? 56}px`;
    }
  }

  // 2. setspace package
  const setspacePkg = loadedPackages["setspace"];
  if (setspacePkg) {
    const opts = setspacePkg.options.map((o) => o.toLowerCase());
    if (opts.includes("doublespacing")) layout.lineHeight = 2.25;
    else if (opts.includes("onehalfspacing")) layout.lineHeight = 1.9;
    else if (opts.includes("singlespacing")) layout.lineHeight = 1.48;
  }
  if (/\\doublespacing\b/.test(preamble)) layout.lineHeight = 2.25;
  else if (/\\onehalfspacing\b/.test(preamble)) layout.lineHeight = 1.9;
  else if (/\\singlespacing\b/.test(preamble)) layout.lineHeight = 1.48;
  const stretchM = /\\setstretch\{([\d.]+)\}/.exec(preamble);
  if (stretchM) {
    const factor = Number.parseFloat(stretchM[1]);
    if (Number.isFinite(factor) && factor >= 0.8 && factor <= 3) {
      layout.lineHeight = Math.round(1.55 * factor * 100) / 100;
    }
  }

  // 3. parskip package
  if (loadedPackages["parskip"]) {
    layout.parskip = true;
  }

  // 4. hyperref \hypersetup{linkcolor=..., urlcolor=...}
  const hyperM = /\\hypersetup\{([\s\S]*?)\}/.exec(preamble);
  if (hyperM) {
    const colM = /(?:urlcolor|linkcolor)\s*=\s*([a-zA-Z0-9#!]+)/.exec(hyperM[1]);
    if (colM) {
      const resolved = resolveLatexColor(colM[1], customColors);
      if (resolved) layout.linkColor = resolved;
    }
  }

  // 5. Font packages
  if (loadedPackages["helvet"] || loadedPackages["firasans"]) {
    layout.fontFamilyOverride = '"Inter", "DM Sans", -apple-system, sans-serif';
  } else if (loadedPackages["ebgaramond"]) {
    layout.fontFamilyOverride = '"EB Garamond", "Source Serif 4", Georgia, serif';
  } else if (loadedPackages["times"] || loadedPackages["mathptmx"] || loadedPackages["newtxtext"]) {
    layout.fontFamilyOverride = '"Times New Roman", "Crimson Pro", Georgia, serif';
  } else if (loadedPackages["palatino"] || loadedPackages["mathpazo"] || loadedPackages["libertine"]) {
    layout.fontFamilyOverride = '"Libre Baskerville", "Source Serif 4", Georgia, serif';
  } else if (loadedPackages["charter"]) {
    layout.fontFamilyOverride = '"Bitter", "Source Serif 4", Georgia, serif';
  }

  // 6. babel localization
  const babelPkg = loadedPackages["babel"];
  if (babelPkg && babelPkg.options.length > 0) {
    for (let i = babelPkg.options.length - 1; i >= 0; i--) {
      const lang = babelPkg.options[i].toLowerCase();
      if (Object.prototype.hasOwnProperty.call(BABEL_LOCALES, lang)) {
        layout.locale = BABEL_LOCALES[lang];
        break;
      }
    }
  }

  // 7. fancyhdr running headers & footers
  const header: LatexHeaderFooter = {};
  const footer: LatexHeaderFooter = {};
  const extractHf = (cmd: string): string | undefined => {
    const m = new RegExp(`\\\\${cmd}\\{([^}]*)\\}`).exec(preamble);
    return m ? m[1].trim() : undefined;
  };
  header.left = extractHf("lhead");
  header.center = extractHf("chead");
  header.right = extractHf("rhead");
  footer.left = extractHf("lfoot");
  footer.center = extractHf("cfoot");
  footer.right = extractHf("rfoot");

  const fancyHeadRx = /\\fancyhead\[([^\]]+)\]\{([^}]*)\}/g;
  let fm: RegExpExecArray | null;
  while ((fm = fancyHeadRx.exec(preamble)) !== null) {
    const pos = fm[1].toUpperCase();
    if (pos.includes("L")) header.left = fm[2].trim();
    if (pos.includes("C")) header.center = fm[2].trim();
    if (pos.includes("R")) header.right = fm[2].trim();
  }
  const fancyFootRx = /\\fancyfoot\[([^\]]+)\]\{([^}]*)\}/g;
  while ((fm = fancyFootRx.exec(preamble)) !== null) {
    const pos = fm[1].toUpperCase();
    if (pos.includes("L")) footer.left = fm[2].trim();
    if (pos.includes("C")) footer.center = fm[2].trim();
    if (pos.includes("R")) footer.right = fm[2].trim();
  }

  if (header.left || header.center || header.right) layout.header = header;
  if (footer.left || footer.center || footer.right) layout.footer = footer;

  return layout;
}
