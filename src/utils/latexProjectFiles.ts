import type { LatexProjectFileKind, MoonLatexProjectFile } from "../types/workspace";
import {
  bytesToDataUrl,
  dataUrlToBytes,
  deleteLatexAsset,
  isSafeDisplayImageDataUrl,
  LATEX_INLINE_DATAURL_MAX_CHARS,
  loadLatexAssetBytes,
  measureImageDataUrl,
  normalizeImageMimeType,
  rasterizeImageBytesToPng,
  renderPdfFirstPagePreview,
  saveLatexAsset,
  svgTextToSafeDataUrl,
} from "../services/latexAssetStore";
import { SimpleZipArchive } from "./zipReader";

/* ==================== PATH & FILE CLASSIFICATION ==================== */

export function normalizeProjectPath(raw: string): string {
  const cleaned = (raw || "")
    .replace(/\\/g, "/")
    .replace(/^\s+|\s+$/g, "")
    .replace(/^\/+/, "")
    .replace(/^(?:\.\/)+/, "")
    .replace(/\/{2,}/g, "/");
  const segments = cleaned
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "." && s !== "..");
  return segments.join("/");
}

export function makeUniqueProjectPath(
  desiredPath: string,
  existingFiles: MoonLatexProjectFile[],
  ignoreId?: string
): string {
  const norm = normalizeProjectPath(desiredPath) || "untitled.txt";
  const taken = new Set(
    existingFiles
      .filter((f) => f.id !== ignoreId)
      .map((f) => normalizeProjectPath(f.path).toLowerCase())
  );
  if (!taken.has(norm.toLowerCase())) return norm;

  const slashIdx = norm.lastIndexOf("/");
  const dir = slashIdx >= 0 ? norm.slice(0, slashIdx + 1) : "";
  const fileName = slashIdx >= 0 ? norm.slice(slashIdx + 1) : norm;
  const dotIdx = fileName.lastIndexOf(".");
  const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
  const ext = dotIdx > 0 ? fileName.slice(dotIdx) : "";

  for (let n = 2; n < 9999; n++) {
    const candidate = `${dir}${base}-${n}${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${dir}${base}-${Date.now()}${ext}`;
}

export function getFileExtension(path: string): string {
  const base = path.split("/").pop() || path;
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "jfif", "webp", "gif", "svg", "bmp", "avif", "ico"]);
const TEX_EXTS = new Set(["tex", "latex", "ltx"]);
const BIB_EXTS = new Set(["bib", "bbl"]);
const STYLE_EXTS = new Set(["sty", "cls", "def", "cfg", "clo", "bst"]);
const DATA_EXTS = new Set(["csv", "tsv", "dat", "json", "xml", "yaml", "yml"]);
const CODE_EXTS = new Set([
  "py", "js", "ts", "tsx", "jsx", "c", "h", "cpp", "hpp", "cc", "cxx",
  "java", "rs", "go", "rb", "php", "sh", "bash", "zsh", "sql", "r", "m",
  "jl", "html", "css", "md", "txt", "log", "ini", "toml", "makefile",
]);
const EXTENSIONLESS_TEXT_NAMES = new Set([
  "makefile",
  "readme",
  "license",
  "dockerfile",
  "procfile",
  "gitignore",
]);
const KNOWN_FILE_EXTS = new Set([
  ...IMAGE_EXTS,
  ...TEX_EXTS,
  ...BIB_EXTS,
  ...STYLE_EXTS,
  ...DATA_EXTS,
  ...CODE_EXTS,
  "pdf",
  "eps",
  "ps",
]);

export function inferProjectFileKind(path: string, mimeType = ""): LatexProjectFileKind {
  const ext = getFileExtension(path);
  const baseName = (path.split("/").pop() || path).toLowerCase();
  const lowerMime = (mimeType || "").toLowerCase();
  if (IMAGE_EXTS.has(ext) || lowerMime.startsWith("image/")) return "image";
  if (ext === "pdf" || lowerMime === "application/pdf") return "pdf";
  if (TEX_EXTS.has(ext)) return "tex";
  if (BIB_EXTS.has(ext)) return "bib";
  if (STYLE_EXTS.has(ext)) return "style";
  if (DATA_EXTS.has(ext)) return "data";
  if (
    CODE_EXTS.has(ext) ||
    EXTENSIONLESS_TEXT_NAMES.has(baseName) ||
    lowerMime.startsWith("text/")
  ) {
    return "code";
  }
  return "other";
}

export function inferMimeTypeFromPath(path: string): string {
  const ext = getFileExtension(path);
  const map: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    jfif: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    svg: "image/svg+xml",
    bmp: "image/bmp",
    avif: "image/avif",
    ico: "image/x-icon",
    pdf: "application/pdf",
    tex: "text/x-tex",
    latex: "text/x-tex",
    ltx: "text/x-tex",
    bib: "text/x-bibtex",
    sty: "text/x-tex",
    cls: "text/x-tex",
    csv: "text/csv",
    tsv: "text/tab-separated-values",
    json: "application/json",
    xml: "application/xml",
    yaml: "text/yaml",
    yml: "text/yaml",
    txt: "text/plain",
    md: "text/markdown",
    py: "text/x-python",
    js: "text/javascript",
    ts: "text/typescript",
    html: "text/html",
    css: "text/css",
  };
  return map[ext] || "application/octet-stream";
}

export function isTextEditableProjectFile(kind: LatexProjectFileKind, path: string): boolean {
  if (kind === "tex" || kind === "bib" || kind === "style" || kind === "code" || kind === "data") {
    return true;
  }
  return getFileExtension(path) === "svg";
}

export function formatBytesShort(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10_240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function makeLatexAssetId(prefix = "lxf"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ==================== PATH RESOLUTION & \graphicspath ==================== */

export function extractGraphicsPaths(source: string): string[] {
  const dirs: string[] = [];
  const rx = /\\graphicspath\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(source)) !== null) {
    let i = m.index + m[0].length;
    let depth = 1;
    const start = i;
    while (i < source.length && depth > 0) {
      if (source[i] === "\\") {
        i += 2;
        continue;
      }
      if (source[i] === "{") depth++;
      else if (source[i] === "}") depth--;
      i++;
    }
    if (depth === 0) {
      const inner = source.slice(start, i - 1);
      const dirRx = /\{([^{}]+)\}/g;
      let dm: RegExpExecArray | null;
      while ((dm = dirRx.exec(inner)) !== null) {
        const norm = normalizeProjectPath(dm[1]);
        if (norm) dirs.push(norm);
      }
    }
  }
  return dirs;
}

export function resolveProjectFile(
  refPath: string,
  files: MoonLatexProjectFile[] | undefined,
  options?: { searchDirs?: string[]; defaultExts?: string[] }
): MoonLatexProjectFile | null {
  if (!files || files.length === 0) return null;
  const cleanRef = normalizeProjectPath(refPath);
  if (!cleanRef) return null;

  const exactMap = new Map<string, MoonLatexProjectFile>();
  const lowerMap = new Map<string, MoonLatexProjectFile>();
  for (const f of files) {
    const p = normalizeProjectPath(f.path);
    exactMap.set(p, f);
    lowerMap.set(p.toLowerCase(), f);
  }

  const prefixes = ["", ...(options?.searchDirs || []).map((d) => `${normalizeProjectPath(d)}/`)];
  const refExt = getFileExtension(cleanRef);
  const hasKnownExt = Boolean(refExt && KNOWN_FILE_EXTS.has(refExt));
  // Try exact ref first, then append defaultExts whenever no known extension is present (handles dotted basenames like fig1.2)
  const exts = hasKnownExt ? [""] : ["", ...(options?.defaultExts || [])];

  // 1. Exact path + graphicspath prefixes + default extensions
  for (const pref of prefixes) {
    for (const ext of exts) {
      const candidate = normalizeProjectPath(`${pref}${cleanRef}${ext}`);
      const hit = exactMap.get(candidate) ?? lowerMap.get(candidate.toLowerCase());
      if (hit) return hit;
    }
  }

  // 2. Basename fallback if reference has no slash (matches e.g. "images/plot.png" for \includegraphics{plot})
  if (!cleanRef.includes("/")) {
    const refLower = cleanRef.toLowerCase();
    for (const ext of exts) {
      const targetBase = `${refLower}${ext.toLowerCase()}`;
      const match = files.find((f) => {
        const base = (normalizeProjectPath(f.path).split("/").pop() || "").toLowerCase();
        return base === targetBase;
      });
      if (match) return match;
    }
  }

  return null;
}

/* ==================== \includegraphics OPTIONS PARSER ==================== */

export interface IncludeGraphicsOptions {
  /** CSS width string if specified (e.g. "80%", "8cm", "240pt") */
  cssWidth?: string;
  /** CSS height string if specified */
  cssHeight?: string;
  /** Relative fraction of text width (0.05..1) for PDF export */
  widthFraction?: number;
  /** Explicit width in PDF points (1in=72pt, 1cm=28.35pt) */
  widthPt?: number;
  /** Explicit height in PDF points */
  heightPt?: number;
  /** Scale factor (e.g. 0.5) */
  scale?: number;
  /** Rotation in degrees (LaTeX counter-clockwise) */
  angle?: number;
  /** Requested PDF page (1-based) */
  page?: number;
  keepAspectRatio?: boolean;
}

function parseLatexLength(rawVal: string): { css?: string; fraction?: number; pt?: number } {
  let val = rawVal.trim();
  // Strip optional enclosing braces e.g. width={0.8\textwidth}
  if (val.startsWith("{") && val.endsWith("}")) {
    val = val.slice(1, -1).trim();
  }
  if (!val) return {};

  // Relative to \textwidth / \linewidth / \columnwidth / \paperwidth
  const relM = /^(\d*\.?\d+)?\s*\\(textwidth|linewidth|columnwidth|paperwidth|hsize)\b/.exec(val);
  if (relM) {
    const factor = relM[1] !== undefined && relM[1] !== "" ? parseFloat(relM[1]) : 1;
    if (Number.isFinite(factor) && factor > 0) {
      const clamped = Math.max(0.05, Math.min(1.2, factor));
      return {
        css: `${Math.round(clamped * 1000) / 10}%`,
        fraction: Math.min(1, clamped),
      };
    }
  }

  // Relative to \textheight
  const relH = /^(\d*\.?\d+)?\s*\\(textheight|paperheight)\b/.exec(val);
  if (relH) {
    const factor = relH[1] !== undefined && relH[1] !== "" ? parseFloat(relH[1]) : 1;
    if (Number.isFinite(factor) && factor > 0) {
      const clamped = Math.max(0.05, Math.min(1, factor));
      const pt = clamped * 640;
      return { css: `${Math.round(pt * 1.25)}px`, pt };
    }
  }

  // Absolute TeX / CSS length units (clamped to sane preview/PDF bounds)
  const unitM = /^(\d*\.?\d+)\s*(cm|mm|in|pt|px|em|rem|%)$/i.exec(val);
  if (unitM) {
    const num = parseFloat(unitM[1]);
    const unit = unitM[2].toLowerCase();
    if (!Number.isFinite(num) || num <= 0) return {};
    if (unit === "%") {
      const pct = Math.max(5, Math.min(100, num));
      return { css: `${pct}%`, fraction: pct / 100 };
    }
    let pt = num;
    if (unit === "cm") pt = num * 28.3465;
    else if (unit === "mm") pt = num * 2.83465;
    else if (unit === "in") pt = num * 72;
    else if (unit === "px") pt = num * 0.75;
    else if (unit === "em" || unit === "rem") pt = num * 11;
    const clampedPt = Math.max(8, Math.min(1400, pt));
    const clampedPx = Math.round(clampedPt / 0.75);
    return { css: `${clampedPx}px`, pt: clampedPt };
  }

  return {};
}

export function parseIncludeGraphicsOptions(rawOpt: string): IncludeGraphicsOptions {
  const out: IncludeGraphicsOptions = {};
  if (!rawOpt || !rawOpt.trim()) return out;

  const pairs = rawOpt.split(",");
  for (const part of pairs) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx < 0) {
      if (trimmed.toLowerCase() === "keepaspectratio") {
        out.keepAspectRatio = true;
      }
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim().toLowerCase();
    const val = trimmed.slice(eqIdx + 1).trim();

    if (key === "width" || key === "max width") {
      const parsed = parseLatexLength(val);
      delete out.widthFraction;
      delete out.widthPt;
      if (parsed.css) out.cssWidth = parsed.css;
      if (parsed.fraction !== undefined) out.widthFraction = parsed.fraction;
      if (parsed.pt !== undefined) out.widthPt = parsed.pt;
    } else if (key === "height" || key === "max height") {
      const parsed = parseLatexLength(val);
      delete out.heightPt;
      if (parsed.css) out.cssHeight = parsed.css;
      if (parsed.pt !== undefined) out.heightPt = parsed.pt;
    } else if (key === "scale") {
      const num = parseFloat(val.replace(/^\{|\}$/g, ""));
      if (Number.isFinite(num) && num > 0 && num <= 5) {
        out.scale = num;
        if (!out.cssWidth) {
          const pct = Math.max(5, Math.min(100, Math.round(num * 100)));
          out.cssWidth = `${pct}%`;
        }
      }
    } else if (key === "angle") {
      const deg = parseFloat(val.replace(/^\{|\}$/g, ""));
      if (Number.isFinite(deg)) out.angle = deg;
    } else if (key === "page" || key === "pages") {
      const cleanedPage = val.replace(/^\{|\}$/g, "").trim();
      const firstNumM = /(\d+)/.exec(cleanedPage);
      if (firstNumM) {
        const p = parseInt(firstNumM[1], 10);
        if (Number.isFinite(p) && p >= 1) out.page = p;
      }
    } else if (key === "keepaspectratio") {
      out.keepAspectRatio = val.toLowerCase() !== "false";
    }
  }
  return out;
}

/* ==================== BIBTEX PARSER ==================== */

export interface BibEntry {
  type: string;
  key: string;
  fields: Record<string, string>;
}

function readBibValue(src: string, start: number): { value: string; nextPos: number } {
  let i = start;
  const parts: string[] = [];

  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i++;
    if (i >= src.length) break;

    const ch = src[i];
    if (ch === "{") {
      i++;
      let depth = 1;
      const valStart = i;
      while (i < src.length && depth > 0) {
        if (src[i] === "\\" && i + 1 < src.length) {
          i += 2;
          continue;
        }
        if (src[i] === "{") depth++;
        else if (src[i] === "}") depth--;
        i++;
      }
      parts.push(src.slice(valStart, depth === 0 ? i - 1 : i));
    } else if (ch === '"') {
      i++;
      let depth = 0;
      const valStart = i;
      while (i < src.length) {
        if (src[i] === "\\" && i + 1 < src.length) {
          i += 2;
          continue;
        }
        if (src[i] === "{") depth++;
        else if (src[i] === "}" && depth > 0) depth--;
        else if (src[i] === '"' && depth === 0) break;
        i++;
      }
      parts.push(src.slice(valStart, i));
      if (src[i] === '"') i++;
    } else {
      const valStart = i;
      while (i < src.length && src[i] !== "," && src[i] !== "}" && src[i] !== "#" && src[i] !== ")") {
        i++;
      }
      parts.push(src.slice(valStart, i).trim());
    }

    while (i < src.length && /\s/.test(src[i])) i++;
    if (src[i] === "#") {
      i++;
      continue;
    }
    break;
  }

  return { value: parts.join("").replace(/\s+/g, " ").trim(), nextPos: i };
}

function stripBibComments(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((line) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "%") {
          let bs = 0;
          for (let k = i - 1; k >= 0 && line[k] === "\\"; k--) bs++;
          if (bs % 2 === 0) return line.slice(0, i);
        }
      }
      return line;
    })
    .join("\n");
}

export function parseBibTeX(bibText: string): BibEntry[] {
  const entries: BibEntry[] = [];
  if (!bibText) return entries;
  const cleanText = stripBibComments(bibText);

  let i = 0;
  while (i < cleanText.length) {
    const atIdx = cleanText.indexOf("@", i);
    if (atIdx < 0) break;
    i = atIdx + 1;

    const typeM = /^([a-zA-Z]+)/.exec(cleanText.slice(i));
    if (!typeM) continue;
    const type = typeM[1].toLowerCase();
    i += typeM[0].length;
    while (i < cleanText.length && /\s/.test(cleanText[i])) i++;

    const openChar = cleanText[i];
    if (openChar !== "{" && openChar !== "(") continue;
    const closeChar = openChar === "{" ? "}" : ")";
    i++;

    // Find matching entry closing delimiter while respecting nested {...} and "..."
    let depth = 1;
    let braceNest = openChar === "{" ? 1 : 0;
    let inQuotes = false;
    const bodyStart = i;
    while (i < cleanText.length && depth > 0) {
      const ch = cleanText[i];
      if (ch === "\\" && i + 1 < cleanText.length) {
        i += 2;
        continue;
      }
      if (ch === '"' && braceNest <= (openChar === "{" ? 1 : 0)) {
        inQuotes = !inQuotes;
        i++;
        continue;
      }
      if (!inQuotes) {
        if (ch === "{") {
          braceNest++;
          if (openChar === "{") depth++;
        } else if (ch === "}") {
          if (braceNest > 0) braceNest--;
          if (openChar === "{") depth--;
        } else if (openChar === "(" && braceNest === 0) {
          if (ch === "(") depth++;
          else if (ch === ")") depth--;
        }
      }
      i++;
    }
    const body = cleanText.slice(bodyStart, depth === 0 ? i - 1 : i);
    if (type === "comment" || type === "preamble" || type === "string") continue;

    const firstComma = body.indexOf(",");
    if (firstComma < 0) continue;
    const key = body.slice(0, firstComma).trim();
    if (!key) continue;

    const fields: Record<string, string> = {};
    let cur = firstComma + 1;
    while (cur < body.length) {
      while (cur < body.length && /[\s,]/.test(body[cur])) cur++;
      if (cur >= body.length) break;
      const nameM = /^([a-zA-Z0-9_-]+)\s*=/.exec(body.slice(cur));
      if (!nameM) {
        const nextComma = body.indexOf(",", cur);
        if (nextComma < 0) break;
        cur = nextComma + 1;
        continue;
      }
      const fieldName = nameM[1].toLowerCase();
      cur += nameM[0].length;
      const parsedVal = readBibValue(body, cur);
      fields[fieldName] = parsedVal.value;
      cur = parsedVal.nextPos;
    }

    entries.push({ type, key, fields });
  }

  return entries;
}

const BIB_ACCENT_MAP: Record<string, Record<string, string>> = {
  '"': { a: "ä", e: "ë", i: "ï", o: "ö", u: "ü", y: "ÿ", A: "Ä", E: "Ë", I: "Ï", O: "Ö", U: "Ü" },
  "'": { a: "á", e: "é", i: "í", o: "ó", u: "ú", y: "ý", c: "ć", n: "ń", A: "Á", E: "É", I: "Í", O: "Ó", U: "Ú" },
  "`": { a: "à", e: "è", i: "ì", o: "ò", u: "ù", A: "À", E: "È", I: "Ì", O: "Ò", U: "Ù" },
  "^": { a: "â", e: "ê", i: "î", o: "ô", u: "û", A: "Â", E: "Ê", I: "Î", O: "Ô", U: "Û" },
  "~": { a: "ã", n: "ñ", o: "õ", A: "Ã", N: "Ñ", O: "Õ" },
};

function cleanBibField(val: string | undefined): string {
  if (!val) return "";
  // Decode common BibTeX TeX accent commands first
  let s = val
    .replace(/\{\\(["'`^~])\{?([a-zA-Z])\}?\}/g, (full, acc: string, ch: string) => {
      return BIB_ACCENT_MAP[acc]?.[ch] ?? full;
    })
    .replace(/\\(["'`^~])\{?([a-zA-Z])\}?/g, (full, acc: string, ch: string) => {
      return BIB_ACCENT_MAP[acc]?.[ch] ?? full;
    })
    .replace(/\\c\{([cCsS])\}/g, (_, ch: string) =>
      ch === "c" ? "ç" : ch === "C" ? "Ç" : ch === "s" ? "ş" : "Ş"
    );

  // Strip ONLY non-command case-preserving braces (not preceded by \command, ^, or _)
  let out = "";
  const keepCloseStack: boolean[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "\\" && i + 1 < s.length) {
      out += ch + s[i + 1];
      i++;
      continue;
    }
    if (ch === "{") {
      // Check if preceded by a LaTeX command/arg or math script (^ / _ / })
      const prev = out.trimEnd();
      const isCmdArg =
        /(?:\\[a-zA-Z]+\*?(?:\[[^\]]*\])?|[\^_}])$/.test(prev);
      keepCloseStack.push(isCmdArg);
      if (isCmdArg) out += "{";
      continue;
    }
    if (ch === "}") {
      const keep = keepCloseStack.pop();
      if (keep) out += "}";
      continue;
    }
    out += ch;
  }
  return out.replace(/\s+/g, " ").trim();
}

export function formatBibEntryLatex(entry: BibEntry): string {
  const f = entry.fields;
  const authorRaw = cleanBibField(f.author || f.editor);
  const authors = authorRaw
    ? authorRaw
        .split(/\s+and\s+/i)
        .map((a) => a.trim())
        .filter(Boolean)
        .join(", ")
    : "";
  const title = cleanBibField(f.title);
  const venue = cleanBibField(
    f.journal || f.booktitle || f.publisher || f.institution || f.school || f.howpublished
  );
  const volNum = f.volume
    ? `${cleanBibField(f.volume)}${f.number ? `(${cleanBibField(f.number)})` : ""}`
    : "";
  const pages = f.pages ? `pp. ${cleanBibField(f.pages).replace(/--/g, "–")}` : "";
  const year = cleanBibField(f.year);
  const doi = cleanBibField(f.doi);
  const url = cleanBibField(f.url);

  const parts: string[] = [];
  if (authors) parts.push(authors);
  if (title) parts.push(`\\textit{${title}}`);
  if (venue) parts.push(venue);
  if (volNum) parts.push(volNum);
  if (pages) parts.push(pages);
  if (year) parts.push(year);
  if (doi) {
    const cleanDoi = doi.replace(/^https?:\/\/doi\.org\//i, "");
    parts.push(`\\href{https://doi.org/${cleanDoi}}{doi:${cleanDoi}}`);
  } else if (url) {
    parts.push(`\\url{${url}}`);
  }

  return parts.length > 0 ? `${parts.join(", ")}.` : entry.key;
}

/* ==================== CSV / TSV PARSER ==================== */

export function parseCsvTable(text: string, isTsv = false): string[][] {
  const cleanText = (text || "").replace(/^\uFEFF/, "");
  const delimiter = isTsv ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    // Only enter RFC 4180 quoted mode at the very start of a field (ignoring leading spaces)
    if (ch === '"' && cell.trim().length === 0) {
      cell = "";
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleanText[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

/* ==================== INSERT SNIPPET & PACKAGE HELPER ==================== */

export function ensureUsePackageInSource(source: string, pkgName: string): string {
  const cleanPkg = pkgName.trim();
  if (!cleanPkg) return source;
  // Strip % comments before checking whether package is already loaded
  const uncommented = source
    .split(/\r?\n/)
    .map((line) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "%") {
          let bs = 0;
          for (let k = i - 1; k >= 0 && line[k] === "\\"; k--) bs++;
          if (bs % 2 === 0) return line.slice(0, i);
        }
      }
      return line;
    })
    .join("\n");
  const escapedPkg = cleanPkg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(
    `\\\\(?:usepackage|RequirePackage)(?:\\[[^\\]]*\\])?\\{[^}]*\\b${escapedPkg}\\b[^}]*\\}`
  );
  if (rx.test(uncommented)) return source;

  const lineToInsert = `\\usepackage{${cleanPkg}}`;
  const lines = source.split(/\r?\n/);
  let insertAtLine = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*\\begin\{document\}/.test(lines[i])) break;
    if (/^\s*\\usepackage\b/.test(lines[i])) insertAtLine = i + 1;
    else if (insertAtLine < 0 && /^\s*\\documentclass\b/.test(lines[i])) insertAtLine = i + 1;
  }
  if (insertAtLine >= 0) {
    lines.splice(insertAtLine, 0, lineToInsert);
    return lines.join("\n");
  }
  return `${lineToInsert}\n${source}`;
}

function makeLabelSlug(path: string): string {
  const base = (path.split("/").pop() || path).replace(/\.[^.]+$/, "");
  return (
    base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "asset"
  );
}

export function buildInsertSnippetForProjectFile(
  file: MoonLatexProjectFile,
  options?: { width?: string; caption?: string; wrapInFigure?: boolean }
): { snippet: string; requiredPackage?: string } {
  const cleanPath = normalizeProjectPath(file.path);
  const ext = getFileExtension(cleanPath);
  const withoutExt = cleanPath.replace(/\.[^.]+$/, "");
  const slug = makeLabelSlug(cleanPath);

  if (file.kind === "image") {
    const width = options?.width || "0.8\\textwidth";
    const caption =
      options?.caption?.trim() ||
      (cleanPath.split("/").pop() || cleanPath)
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ");
    if (options?.wrapInFigure === false) {
      return {
        snippet: `\\includegraphics[width=${width}]{${cleanPath}}`,
        requiredPackage: "graphicx",
      };
    }
    return {
      snippet: `\n\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=${width}]{${cleanPath}}\n  \\caption{${caption}}\n  \\label{fig:${slug}}\n\\end{figure}\n`,
      requiredPackage: "graphicx",
    };
  }

  if (file.kind === "tex") {
    return { snippet: `\n\\input{${withoutExt}}\n` };
  }

  if (file.kind === "bib") {
    return { snippet: `\n\\bibliography{${withoutExt}}\n` };
  }

  if (file.kind === "style") {
    const pkgBase = (cleanPath.split("/").pop() || cleanPath).replace(/\.(sty|cls)$/i, "");
    return { snippet: `\\usepackage{${pkgBase}}\n` };
  }

  if (file.kind === "data" && (ext === "csv" || ext === "tsv")) {
    return {
      snippet: `\n\\begin{table}[h]\n  \\centering\n  \\csvautotabular{${cleanPath}}\n  \\caption{Data from ${cleanPath}}\n  \\label{tab:${slug}}\n\\end{table}\n`,
      requiredPackage: "csvsimple",
    };
  }

  if (file.kind === "pdf") {
    const width = options?.width || "0.85\\textwidth";
    if (options?.wrapInFigure === false) {
      return {
        snippet: `\n\\includepdf[pages=1]{${cleanPath}}\n`,
        requiredPackage: "pdfpages",
      };
    }
    return {
      snippet: `\n\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=${width}]{${cleanPath}}\n  \\caption{${slug.replace(/-/g, " ")}}\n  \\label{fig:${slug}}\n\\end{figure}\n`,
      requiredPackage: "graphicx",
    };
  }

  if (file.kind === "code" || file.kind === "data") {
    const langMap: Record<string, string> = {
      py: "Python",
      js: "JavaScript",
      ts: "TypeScript",
      c: "C",
      cpp: "C++",
      java: "Java",
      rs: "Rust",
      go: "Go",
      sh: "Bash",
      sql: "SQL",
      json: "JSON",
      html: "HTML",
      css: "CSS",
    };
    const lang = langMap[ext];
    const opt = lang
      ? `[language=${lang}, caption={${cleanPath}}]`
      : `[caption={${cleanPath}}]`;
    return {
      snippet: `\n\\lstinputlisting${opt}{${cleanPath}}\n`,
      requiredPackage: "listings",
    };
  }

  return {
    snippet: `\\texttt{${cleanPath}}`,
  };
}

/* ==================== CREATE PROJECT FILE FROM BROWSER FILE ==================== */

export async function createProjectFileFromBrowserFile(
  file: File,
  existingFiles: MoonLatexProjectFile[],
  folderPrefix = ""
): Promise<MoonLatexProjectFile> {
  const rawPath = folderPrefix ? `${folderPrefix}/${file.name}` : file.name;
  const path = makeUniqueProjectPath(rawPath, existingFiles);
  const mimeType = file.type || inferMimeTypeFromPath(path);
  const kind = inferProjectFileKind(path, mimeType);
  const id = makeLatexAssetId("lxf");
  const now = Date.now();

  if (isTextEditableProjectFile(kind, path)) {
    const textContent = (await file.text()).replace(/\r\n?/g, "\n");
    const isSvg = getFileExtension(path) === "svg" || mimeType.toLowerCase() === "image/svg+xml";
    let dataUrl: string | undefined;
    let width: number | undefined;
    let height: number | undefined;
    if (isSvg) {
      const svgUrl = svgTextToSafeDataUrl(textContent);
      const dims = await measureImageDataUrl(svgUrl);
      if (dims) {
        width = dims.width;
        height = dims.height;
      }
      if (svgUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS) {
        dataUrl = svgUrl;
      }
    }
    return {
      id,
      path,
      kind,
      mimeType,
      size: file.size || new TextEncoder().encode(textContent).byteLength,
      updatedAt: now,
      textContent,
      ...(dataUrl ? { dataUrl } : {}),
      ...(width ? { width } : {}),
      ...(height ? { height } : {}),
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const effectiveMime =
    kind === "image"
      ? normalizeImageMimeType(
          file.type && file.type !== "application/octet-stream"
            ? file.type
            : inferMimeTypeFromPath(path),
          bytes
        )
      : mimeType;
  const blobKey = makeLatexAssetId("lxblob");
  let previewDataUrl: string | undefined;
  let width: number | undefined;
  let height: number | undefined;
  let pageCount: number | undefined;

  if (kind === "image") {
    const fullUrl =
      effectiveMime.toLowerCase() === "image/svg+xml"
        ? svgTextToSafeDataUrl(new TextDecoder().decode(bytes))
        : bytesToDataUrl(bytes, effectiveMime);
    if (isSafeDisplayImageDataUrl(fullUrl)) {
      previewDataUrl = fullUrl;
      const dims = await measureImageDataUrl(fullUrl);
      if (dims) {
        width = dims.width;
        height = dims.height;
      }
    } else {
      const raster = await rasterizeImageBytesToPng(bytes, effectiveMime);
      if (raster && isSafeDisplayImageDataUrl(raster.dataUrl)) {
        previewDataUrl = raster.dataUrl;
        width = raster.width;
        height = raster.height;
      }
    }
  } else if (kind === "pdf") {
    const rendered = await renderPdfFirstPagePreview(bytes);
    if (rendered) {
      previewDataUrl = rendered.dataUrl;
      width = rendered.width;
      height = rendered.height;
      pageCount = rendered.pageCount;
    }
  }

  await saveLatexAsset(blobKey, bytes, effectiveMime, {
    previewDataUrl,
    width,
    height,
    pageCount,
  });

  const inlineUrl =
    previewDataUrl && previewDataUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS
      ? previewDataUrl
      : "";

  return {
    id,
    path,
    kind,
    mimeType: effectiveMime,
    size: bytes.byteLength,
    updatedAt: now,
    blobKey,
    ...(inlineUrl ? { dataUrl: inlineUrl } : {}),
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(pageCount ? { pageCount } : {}),
  };
}

/* ==================== ZERO-DEPENDENCY ZIP WRITER & IMPORTER ==================== */

let crcTable: Uint32Array | null = null;
function getCrcTable(): Uint32Array {
  if (crcTable) return crcTable;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  crcTable = table;
  return table;
}

function crc32(bytes: Uint8Array): number {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createZipArchive(
  entries: Array<{ name: string; data: Uint8Array }>
): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = normalizeProjectPath(entry.name);
    if (!cleanName) continue;
    const nameBytes = encoder.encode(cleanName);
    const data = entry.data;
    const crc = crc32(data);

    // Local file header (30 bytes + name + data)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(lh.buffer);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true); // version needed
    lhv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lhv.setUint16(8, 0, true); // compression method: STORE
    lhv.setUint16(10, 0, true);
    lhv.setUint16(12, 0, true);
    lhv.setUint32(14, crc, true);
    lhv.setUint32(18, data.byteLength, true);
    lhv.setUint32(22, data.byteLength, true);
    lhv.setUint16(26, nameBytes.length, true);
    lhv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localChunks.push(lh, data);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const chv = new DataView(ch.buffer);
    chv.setUint32(0, 0x02014b50, true);
    chv.setUint16(4, 20, true);
    chv.setUint16(6, 20, true);
    chv.setUint16(8, 0x0800, true);
    chv.setUint16(10, 0, true);
    chv.setUint16(12, 0, true);
    chv.setUint16(14, 0, true);
    chv.setUint32(16, crc, true);
    chv.setUint32(20, data.byteLength, true);
    chv.setUint32(24, data.byteLength, true);
    chv.setUint16(28, nameBytes.length, true);
    chv.setUint16(30, 0, true);
    chv.setUint16(32, 0, true);
    chv.setUint16(34, 0, true);
    chv.setUint16(36, 0, true);
    chv.setUint32(38, 0, true);
    chv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralChunks.push(ch);
    offset += lh.byteLength + data.byteLength;
  }

  const cdOffset = offset;
  let cdSize = 0;
  for (const ch of centralChunks) cdSize += ch.byteLength;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centralChunks.length, true);
  ev.setUint16(10, centralChunks.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);
  ev.setUint16(20, 0, true);

  const totalLen = cdOffset + cdSize + eocd.byteLength;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of localChunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  out.set(eocd, pos);
  return out;
}

export async function exportLatexProjectToZip(
  mainFileName: string,
  mainSource: string,
  projectFiles: MoonLatexProjectFile[] | undefined
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const mainOut = normalizeProjectPath(
    mainFileName.toLowerCase().endsWith(".tex") ? mainFileName : `${mainFileName}.tex`
  ) || "main.tex";

  const entries: Array<{ name: string; data: Uint8Array }> = [
    { name: mainOut, data: encoder.encode(mainSource || "") },
  ];
  const seenNames = new Set<string>([mainOut.toLowerCase()]);

  for (const file of projectFiles || []) {
    const cleanPath = normalizeProjectPath(file.path);
    if (!cleanPath || seenNames.has(cleanPath.toLowerCase())) continue;
    seenNames.add(cleanPath.toLowerCase());

    if (typeof file.textContent === "string") {
      entries.push({ name: cleanPath, data: encoder.encode(file.textContent) });
      continue;
    }
    if (file.blobKey) {
      const rec = await loadLatexAssetBytes(file.blobKey);
      if (rec?.bytes) {
        entries.push({ name: cleanPath, data: rec.bytes });
        continue;
      }
    }
    if (file.dataUrl) {
      // Never write a PDF's PNG preview image bytes under a .pdf filename
      if (file.kind === "pdf" && !/^data:application\/pdf;/i.test(file.dataUrl)) {
        continue;
      }
      const decoded = dataUrlToBytes(file.dataUrl);
      if (decoded && decoded.bytes.byteLength > 0) {
        entries.push({ name: cleanPath, data: decoded.bytes });
      }
    }
  }

  return createZipArchive(entries);
}

export async function importLatexZipArchive(
  bytes: Uint8Array,
  zipFileName: string
): Promise<{ mainName: string; mainSource: string; files: MoonLatexProjectFile[] }> {
  const archive = new SimpleZipArchive(bytes);
  const rawNames = archive
    .listFiles()
    .filter((n) => {
      if (!n || n.endsWith("/")) return false;
      const lower = n.toLowerCase();
      if (lower.startsWith("__macosx/") || lower.includes("/__macosx/")) return false;
      const base = lower.split("/").pop() || "";
      if (base === ".ds_store" || base === "thumbs.db") return false;
      return true;
    });

  if (rawNames.length === 0) {
    throw new Error("The ZIP archive does not contain any project files.");
  }

  // Strip shared single top-level directory if present (e.g. "paper-project/main.tex")
  let stripPrefix = "";
  const firstParts = rawNames.map((n) => n.split("/")[0]);
  if (
    rawNames.every((n) => n.includes("/")) &&
    firstParts.every((p) => p === firstParts[0])
  ) {
    stripPrefix = `${firstParts[0]}/`;
  }

  const normalizedEntries = rawNames
    .map((raw) => ({
      raw,
      path: normalizeProjectPath(stripPrefix ? raw.slice(stripPrefix.length) : raw),
    }))
    .filter((e) => e.path.length > 0);

  // Pick main .tex entry: prefer root main.tex, else a .tex containing \documentclass / \begin{document}
  const texEntries = normalizedEntries.filter((e) =>
    TEX_EXTS.has(getFileExtension(e.path))
  );
  let mainEntry: { raw: string; path: string } | null = null;
  let mainSource = "";

  const texTexts = new Map<string, string>();
  for (const te of texEntries) {
    const txt = ((await archive.readText(te.raw)) ?? "").replace(/\r\n?/g, "\n");
    texTexts.set(te.raw, txt);
  }

  const rootMain = texEntries.find((e) => e.path.toLowerCase() === "main.tex");
  if (rootMain) {
    mainEntry = rootMain;
  } else {
    const docEntry = texEntries.find((e) => {
      const txt = texTexts.get(e.raw) || "";
      return /\\documentclass\b|\\begin\{document\}/.test(txt);
    });
    mainEntry = docEntry || texEntries[0] || null;
  }

  if (mainEntry) {
    mainSource = texTexts.get(mainEntry.raw) || "";
  }

  const attachedFiles: MoonLatexProjectFile[] = [];
  const writtenBlobKeys: string[] = [];
  const now = Date.now();

  try {
    for (const entry of normalizedEntries) {
      if (mainEntry && entry.raw === mainEntry.raw) continue;
      const path = makeUniqueProjectPath(entry.path, attachedFiles);
      const mimeType = inferMimeTypeFromPath(path);
      const kind = inferProjectFileKind(path, mimeType);
      const id = makeLatexAssetId("lxf");

      if (isTextEditableProjectFile(kind, path)) {
        const textContent = (
          texTexts.get(entry.raw) ??
          (await archive.readText(entry.raw)) ??
          ""
        ).replace(/\r\n?/g, "\n");
        const isSvg = getFileExtension(path) === "svg";
        let dataUrl: string | undefined;
        let width: number | undefined;
        let height: number | undefined;
        if (isSvg) {
          const svgUrl = svgTextToSafeDataUrl(textContent);
          const dims = await measureImageDataUrl(svgUrl);
          if (dims) {
            width = dims.width;
            height = dims.height;
          }
          if (svgUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS) {
            dataUrl = svgUrl;
          }
        }
        attachedFiles.push({
          id,
          path,
          kind,
          mimeType,
          size: new TextEncoder().encode(textContent).byteLength,
          updatedAt: now,
          textContent,
          ...(dataUrl ? { dataUrl } : {}),
          ...(width ? { width } : {}),
          ...(height ? { height } : {}),
        });
      } else {
        const entryBytes = await archive.readBytes(entry.raw);
        if (!entryBytes) continue;
        const blobKey = makeLatexAssetId("lxblob");
        let previewDataUrl: string | undefined;
        let width: number | undefined;
        let height: number | undefined;
        let pageCount: number | undefined;

        if (kind === "image") {
          const fullUrl =
            mimeType.toLowerCase() === "image/svg+xml"
              ? svgTextToSafeDataUrl(new TextDecoder().decode(entryBytes))
              : bytesToDataUrl(entryBytes, mimeType);
          if (isSafeDisplayImageDataUrl(fullUrl)) {
            previewDataUrl = fullUrl;
            const dims = await measureImageDataUrl(fullUrl);
            if (dims) {
              width = dims.width;
              height = dims.height;
            }
          }
        } else if (kind === "pdf") {
          const rendered = await renderPdfFirstPagePreview(entryBytes);
          if (rendered) {
            previewDataUrl = rendered.dataUrl;
            width = rendered.width;
            height = rendered.height;
            pageCount = rendered.pageCount;
          }
        }

        await saveLatexAsset(blobKey, entryBytes, mimeType, {
          previewDataUrl,
          width,
          height,
          pageCount,
        });
        writtenBlobKeys.push(blobKey);

        const inlineUrl =
          previewDataUrl && previewDataUrl.length < LATEX_INLINE_DATAURL_MAX_CHARS
            ? previewDataUrl
            : "";

        attachedFiles.push({
          id,
          path,
          kind,
          mimeType,
          size: entryBytes.byteLength,
          updatedAt: now,
          blobKey,
          ...(inlineUrl ? { dataUrl: inlineUrl } : {}),
          ...(width ? { width } : {}),
          ...(height ? { height } : {}),
          ...(pageCount ? { pageCount } : {}),
        });
      }
    }
  } catch (err) {
    // Roll back any IndexedDB blobs persisted before the archive error
    await Promise.all(writtenBlobKeys.map((k) => deleteLatexAsset(k).catch(() => {})));
    throw err;
  }

  const fallbackBase = zipFileName.replace(/\.zip$/i, "") || "Project";
  const mainName = mainEntry
    ? mainEntry.path.split("/").pop() || `${fallbackBase}.tex`
    : `${fallbackBase}.tex`;

  return {
    mainName: mainName.toLowerCase().endsWith(".tex") ? mainName : `${mainName}.tex`,
    mainSource,
    files: attachedFiles,
  };
}
