/**
 * Cloudflare Worker CTAN Auto-Download & LaTeX Package Resolver
 * Fetches real package metadata and .sty/.dtx sources from CTAN (ctan.org & mirrors.ctan.org),
 * parses macros, math operators, environments, theorems, colors, and dependencies,
 * and caches results at the Cloudflare edge.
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

interface CtanPkgJson {
  id?: string;
  name?: string;
  caption?: string;
  version?: { number?: string; date?: string };
  ctan?: { path?: string; file?: boolean };
  install?: string;
  texlive?: string;
  license?: string | string[];
  topics?: string | string[];
}

interface CtanSearchResponse {
  hits?: Array<{
    title?: string;
    path?: string;
    text?: string | null;
  }>;
}

interface WorkerWaitUntilCtx {
  waitUntil(promise: Promise<unknown>): void;
}

const CACHE_NAME = "moon-ctan-packages-v1";
const USER_AGENT = "MoonLaTeX-PackageResolver/1.0 (+https://moon-digital-workspace.com)";
const MAX_STY_BYTES = 512 * 1024; // 512 KB cap for .sty/.dtx text files
const MAX_ZIP_BYTES = 5 * 1024 * 1024; // 5 MB cap for .tds.zip/.zip archives
const MAX_PREVIEW_CHARS = 48_000;
const FETCH_TIMEOUT_MS = 6500;

const VALID_PKG_RX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

/**
 * Maps common LaTeX \usepackage names whose .sty lives inside a differently named CTAN bundle.
 */
const STY_TO_CTAN_ALIASES: Record<string, string> = {
  graphicx: "graphics",
  color: "graphics",
  epsfig: "graphics",
  lscape: "graphics",
  amssymb: "amsfonts",
  amsthm: "amscls",
  amscd: "amsmath",
  amsopn: "amsmath",
  amstext: "amsmath",
  amsbsy: "amsmath",
  amsxtra: "amsmath",
  tikz: "pgf",
  pgfcore: "pgf",
  pgffor: "pgf",
  multicol: "tools",
  array: "tools",
  tabularx: "tools",
  longtable: "tools",
  bm: "tools",
  xspace: "tools",
  verbatim: "tools",
  calc: "tools",
  enumerate: "tools",
  dcolumn: "tools",
  hhline: "tools",
  varioref: "tools",
  theorem: "tools",
  inputenc: "latex-base",
  fontenc: "latex-base",
  textcomp: "latex-base",
  ifthen: "latex-base",
  makeidx: "latex-base",
  latexsym: "latex-base",
  alltt: "latex-base",
  lmodern: "lm",
  dsfont: "doublestroke",
  mathrsfs: "jknapltx",
  bbm: "bbm-macros",
  nicefrac: "units",
  xfrac: "l3packages",
  xparse: "l3packages",
  expl3: "l3kernel",
  gensymb: "was",
  upgreek: "was",
  pifont: "psnfss",
  times: "psnfss",
  helvet: "psnfss",
  courier: "psnfss",
  mathptmx: "psnfss",
  mathpazo: "psnfss",
  palatino: "psnfss",
  charter: "psnfss",
  bookman: "psnfss",
  newcent: "psnfss",
  subcaption: "caption",
  algpseudocode: "algorithmicx",
  algorithm: "algorithms",
  algorithmic: "algorithms",
  nameref: "hyperref",
  fullpage: "preprint",
  authblk: "preprint",
  balance: "preprint",
  ulem: "ulem",
  soul: "soul",
  pdflscape: "pdflscape",
  mathabx: "mathabx",
  txfonts: "txfonts",
  pxfonts: "pxfonts",
  newtxtext: "newtx",
  newtxmath: "newtx",
  newpxtext: "newpx",
  newpxmath: "newpx",
  firasans: "fira",
  firamono: "fira",
  libertine: "libertine",
  ebgaramond: "ebgaramond",
};

/**
 * Core LaTeX commands that downloaded .sty macro extractors must never overwrite.
 */
const PROTECTED_CORE_COMMANDS = new Set([
  "begin",
  "end",
  "documentclass",
  "usepackage",
  "RequirePackage",
  "title",
  "author",
  "date",
  "maketitle",
  "tableofcontents",
  "section",
  "subsection",
  "subsubsection",
  "paragraph",
  "textbf",
  "textit",
  "emph",
  "texttt",
  "textrm",
  "textsf",
  "textsc",
  "underline",
  "footnote",
  "label",
  "ref",
  "eqref",
  "cite",
  "bibitem",
  "caption",
  "item",
  "frac",
  "dfrac",
  "tfrac",
  "sqrt",
  "binom",
  "sum",
  "prod",
  "int",
  "iint",
  "iiint",
  "oint",
  "lim",
  "left",
  "right",
  "middle",
  "text",
  "mathbb",
  "mathcal",
  "mathfrak",
  "mathbf",
  "mathrm",
  "boldsymbol",
  "color",
  "textcolor",
  "colorbox",
  "href",
  "url",
  "newpage",
  "clearpage",
  "pagebreak",
  "hline",
  "multicolumn",
  "setcounter",
  "addtocounter",
  "stepcounter",
  "newcounter",
  "newcommand",
  "renewcommand",
  "providecommand",
  "def",
  "let",
  "LaTeX",
  "TeX",
  "today",
  "includegraphics",
  "frame",
  "frametitle",
  "framesubtitle",
  "titlepage",
  "sectionpage",
  "subsectionpage",
  "usetheme",
  "usecolortheme",
  "usefonttheme",
  "useinnertheme",
  "useoutertheme",
  "setbeamertemplate",
  "setbeamercolor",
  "setbeamerfont",
  "subtitle",
  "institute",
  "inst",
  "pause",
  "alert",
  "structure",
  "only",
  "uncover",
  "visible",
  "invisible",
  "onslide",
  "alt",
  "temporal",
  "column",
  "note",
]);

/** Patterns indicating low-level TeX internals that shouldn't be blindly substituted in HTML/MathML */
const INTERNAL_TEX_RX =
  /@|\\(?:csname|endcsname|expandafter|if[a-zA-Z]*|else|fi|let|def|edef|gdef|xdef|catcode|makeat|global|protect|futurelet|relax|dimen|skip|count|toks|box|hbox|vbox|kern|hskip|vskip|mkern|mskip|mathchoice|mathpalette|Declare[A-Z]|Provides[A-Z]|RequirePackage|PassOptions|ProcessOptions|AtBegin|AtEnd|Package[A-Z]|Class[A-Z]|Generic[A-Z]|typeout|write|input|openin|closein|newif|newdimen|newlength|newbox|newtoks|toksdef|chardef|mathchardef|string|meaning|the\\|noexpand|unexpanded|detokenize|scantokens)|##/;

const textDecoder = new TextDecoder("utf-8", { fatal: false });

async function cancelBody(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    // ignore cancel failure
  }
}

const SAFE_CTAN_PATH_RX = /^\/[a-zA-Z0-9/_.,+-]+$/;

function sanitizeCtanSubpath(raw: string | undefined): string {
  if (!raw) return "";
  const cleaned = raw.trim().replace(/\/+$/, "");
  if (!cleaned) return "";
  const normalized = cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
  if (normalized.includes("..") || !SAFE_CTAN_PATH_RX.test(normalized)) {
    return "";
  }
  return normalized;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let currentUrl = url;
  try {
    const headers = new Headers(init.headers);
    if (!headers.has("User-Agent")) {
      headers.set("User-Agent", USER_AGENT);
    }
    // Manually follow up to 4 HTTPS-only redirects to block plaintext HTTP downgrade or non-HTTPS schemes
    for (let hop = 0; hop <= 4; hop++) {
      const parsed = new URL(currentUrl);
      if (parsed.protocol !== "https:") {
        throw new Error(`Refusing non-HTTPS upstream URL: ${parsed.protocol}`);
      }
      const res = await fetch(currentUrl, {
        ...init,
        headers,
        redirect: "manual",
        signal: controller.signal,
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        await cancelBody(res);
        if (!loc || hop === 4) {
          throw new Error("Upstream redirect limit reached");
        }
        const nextUrl = new URL(loc, currentUrl);
        if (nextUrl.protocol !== "https:") {
          throw new Error("Refusing insecure HTTP redirect from mirror");
        }
        currentUrl = nextUrl.toString();
        continue;
      }
      return res;
    }
    throw new Error("Upstream redirect loop");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Bounded stream reader with an active read timeout so stalled CTAN mirrors
 * can never hang Worker invocations or exceed memory limits.
 */
async function readResponseBytesBounded(
  response: Response,
  maxBytes: number,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<Uint8Array | null> {
  const contentLen = response.headers.get("content-length");
  if (contentLen) {
    const parsedLen = Number.parseInt(contentLen, 10);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      await cancelBody(response);
      return null;
    }
  }
  if (!response.body) {
    return new Uint8Array(0);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, timeoutMs);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (timedOut) return null;
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    try {
      await reader.cancel();
    } catch {
      // ignore
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/* ==================== BOUNDED ZIP EXTRACTOR (FOR .tds.zip / .zip) ==================== */

interface ZipEntryMeta {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

async function inflateRawBounded(
  compressed: Uint8Array,
  maxUncompressedBytes: number
): Promise<Uint8Array | null> {
  const stream = new DecompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  let writeError: unknown = null;
  const writePromise = writer
    .write(copy)
    .then(() => writer.close())
    .catch((err) => {
      writeError = err;
    });
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxUncompressedBytes) {
        await reader.cancel();
        await writePromise;
        return null;
      }
      chunks.push(value);
    }
    await writePromise;
    if (writeError) return null;
  } catch {
    await reader.cancel().catch(() => {});
    await writePromise;
    return null;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function parseZipEntries(bytes: Uint8Array): ZipEntryMeta[] {
  const minPos = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return [];

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const cdCount = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const cdEnd = Math.min(bytes.length, cdOffset + cdSize);

  const entries: ZipEntryMeta[] = [];
  let pos = cdOffset;
  let count = 0;
  while (pos + 46 <= cdEnd && (cdCount === 0 || count < cdCount)) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const fileNameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);
    const name = textDecoder
      .decode(bytes.subarray(pos + 46, pos + 46 + fileNameLen))
      .replace(/\\/g, "/")
      .replace(/^\/+/, "");
    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    pos += 46 + fileNameLen + extraLen + commentLen;
    count++;
  }
  return entries;
}

async function readZipEntryText(
  bytes: Uint8Array,
  entry: ZipEntryMeta,
  maxBytes: number
): Promise<string | null> {
  if (entry.uncompressedSize > maxBytes) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = entry.localHeaderOffset;
  if (lh + 30 > bytes.length || view.getUint32(lh, true) !== 0x04034b50) return null;
  const lhNameLen = view.getUint16(lh + 26, true);
  const lhExtraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + lhNameLen + lhExtraLen;
  if (dataStart > bytes.length) return null;
  const dataEnd = Math.min(bytes.length, dataStart + entry.compressedSize);
  const raw = bytes.subarray(dataStart, dataEnd);

  if (entry.compressionMethod === 0) {
    if (raw.byteLength > maxBytes) return null;
    return textDecoder.decode(raw);
  }
  if (entry.compressionMethod === 8) {
    const inflated = await inflateRawBounded(raw, maxBytes);
    return inflated ? textDecoder.decode(inflated) : null;
  }
  return null;
}

/* ==================== .STY / .DTX DEFINITION PARSER ==================== */

function readBalanced(
  src: string,
  openPos: number,
  maxScan = 4096
): { value: string; nextPos: number } | null {
  if (src[openPos] !== "{") return null;
  let depth = 1;
  let i = openPos + 1;
  const limit = Math.min(src.length, openPos + maxScan);
  while (i < limit && depth > 0) {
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

function readBracket(src: string, openPos: number): { value: string; nextPos: number } | null {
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

function stripCommentsForSty(source: string, isDtx: boolean): string {
  const lines = source.split(/\r?\n/);
  const cleaned: string[] = [];
  let inMacrocode = !isDtx;
  for (const line of lines) {
    if (isDtx) {
      if (/^%\s*\\begin\{macrocode\}/.test(line)) {
        inMacrocode = true;
        continue;
      }
      if (/^%\s*\\end\{macrocode\}/.test(line)) {
        inMacrocode = false;
        continue;
      }
      if (!inMacrocode) continue;
      if (/^%<[*/!+-]/.test(line)) continue;
    }
    let outLine = line;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "%") {
        let bs = 0;
        for (let j = i - 1; j >= 0 && line[j] === "\\"; j--) bs++;
        if (bs % 2 === 0) {
          outLine = line.slice(0, i);
          break;
        }
      }
    }
    cleaned.push(outLine);
  }
  return cleaned.join("\n");
}

function parseColorSpecToCss(modelRaw: string, specRaw: string): string | null {
  const model = modelRaw.trim().toLowerCase();
  const spec = specRaw.trim();

  if (model === "html") {
    const hex = spec.replace(/^#/, "");
    if (/^[0-9a-f]{6}$/i.test(hex) || /^[0-9a-f]{3}$/i.test(hex)) {
      return `#${hex.toUpperCase()}`;
    }
    return null;
  }

  const nums = spec
    .split(/[,\s]+/)
    .map((s) => Number.parseFloat(s))
    .filter((n) => Number.isFinite(n));

  if (model === "rgb" && specRaw.trim() === specRaw.trim().toUpperCase() && modelRaw.trim() === "RGB") {
    if (nums.length >= 3) {
      const [r, g, b] = nums.map((n) => Math.max(0, Math.min(255, Math.round(n))));
      return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    }
    return null;
  }

  if (model === "rgb" && nums.length >= 3) {
    const scale = nums.some((n) => n > 1) ? 1 : 255;
    const [r, g, b] = nums.map((n) => Math.max(0, Math.min(255, Math.round(n * scale))));
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  }

  if (model === "cmyk" && nums.length >= 4) {
    const [c, m, y, k] = nums.map((n) => Math.max(0, Math.min(1, n)));
    const r = Math.round(255 * (1 - c) * (1 - k));
    const g = Math.round(255 * (1 - m) * (1 - k));
    const b = Math.round(255 * (1 - y) * (1 - k));
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  }

  if (model === "gray" && nums.length >= 1) {
    const v = Math.max(0, Math.min(255, Math.round((nums[0] > 1 ? nums[0] : nums[0] * 255))));
    const hex = v.toString(16).padStart(2, "0").toUpperCase();
    return `#${hex}${hex}${hex}`;
  }

  return null;
}

function isSafeExpandableBody(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed || trimmed.length > 260) return false;
  if (INTERNAL_TEX_RX.test(trimmed)) return false;
  return true;
}

interface ParsedStyArtifacts {
  provides?: string;
  dependencies: string[];
  macros: ExtractedLatexMacro[];
  mathOperators: ExtractedMathOperator[];
  environments: ExtractedLatexEnvironment[];
  theorems: ExtractedTheoremDef[];
  colors: ExtractedColorDef[];
  commands: string[];
}

function parseStySource(rawSource: string, isDtx: boolean): ParsedStyArtifacts {
  const clean = stripCommentsForSty(rawSource, isDtx);

  let provides: string | undefined;
  const provM = /\\Provides(?:Package|Class)\{([^}]+)\}(?:\[([^\]]+)\])?/.exec(clean);
  if (provM) {
    provides = provM[2] ? `${provM[1].trim()} [${provM[2].trim()}]` : provM[1].trim();
  }

  const depSet = new Set<string>();
  const reqRx = /\\RequirePackage(?:WithOptions)?\*?(?:\[[^\]]*\])?\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = reqRx.exec(clean)) !== null) {
    for (const part of m[1].split(",")) {
      const pkg = part.trim();
      if (pkg && VALID_PKG_RX.test(pkg) && !pkg.includes("@")) {
        depSet.add(pkg);
      }
    }
  }

  const commandSet = new Set<string>();
  const macros: ExtractedLatexMacro[] = [];
  const seenMacroNames = new Set<string>();

  // 1. \newcommand / \providecommand / \DeclareRobustCommand (skip \renewcommand which wraps core primitives)
  const newCmdRx =
    /\\(?:new|provide)command\*?|\\DeclareRobustCommand\*?/g;
  while ((m = newCmdRx.exec(clean)) !== null) {
    let cursor = m.index + m[0].length;
    while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;

    let cmdName = "";
    if (clean[cursor] === "{") {
      const grp = readBalanced(clean, cursor);
      if (!grp) continue;
      const nm = /^\\([a-zA-Z@]+)$/.exec(grp.value.trim());
      if (!nm) continue;
      cmdName = nm[1];
      cursor = grp.nextPos;
    } else if (clean[cursor] === "\\") {
      let end = cursor + 1;
      while (end < clean.length && /[a-zA-Z@]/.test(clean[end])) end++;
      if (end === cursor + 1) continue;
      cmdName = clean.slice(cursor + 1, end);
      cursor = end;
    } else {
      continue;
    }

    if (!cmdName || cmdName.length < 2 || cmdName.includes("@")) continue;
    commandSet.add(cmdName);

    while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
    let argCount = 0;
    let optionalDefault: string | undefined;
    if (clean[cursor] === "[") {
      const b1 = readBracket(clean, cursor);
      if (b1) {
        const parsed = Number.parseInt(b1.value.trim(), 10);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 9) {
          argCount = parsed;
        }
        cursor = b1.nextPos;
        while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
        if (clean[cursor] === "[") {
          const b2 = readBracket(clean, cursor);
          if (b2) {
            optionalDefault = b2.value.trim();
            cursor = b2.nextPos;
          }
        }
      }
    }
    while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
    const bodyGrp = readBalanced(clean, cursor);
    if (!bodyGrp) continue;

    if (
      !PROTECTED_CORE_COMMANDS.has(cmdName) &&
      !seenMacroNames.has(cmdName) &&
      argCount <= 4 &&
      isSafeExpandableBody(bodyGrp.value)
    ) {
      seenMacroNames.add(cmdName);
      macros.push({
        name: cmdName,
        argCount,
        ...(optionalDefault !== undefined ? { optionalDefault } : {}),
        body: bodyGrp.value.trim(),
      });
    }
  }

  // 2. \NewDocumentCommand / \DeclareDocumentCommand / \ProvideDocumentCommand (xparse)
  const docCmdRx = /\\(?:New|Renew|Provide|Declare)DocumentCommand\s*\{?\\([a-zA-Z]+)\}?\s*\{([^}]*)\}\s*\{/g;
  while ((m = docCmdRx.exec(clean)) !== null) {
    const cmdName = m[1];
    const spec = m[2].trim();
    if (cmdName.length >= 2 && !cmdName.includes("@")) {
      commandSet.add(cmdName);
    }
    const openPos = m.index + m[0].length - 1;
    const bodyGrp = readBalanced(clean, openPos);
    if (!bodyGrp) continue;
    // Simple mandatory-only spec like "m", "mm", "mmm"
    if (
      /^m{0,4}$/.test(spec) &&
      !PROTECTED_CORE_COMMANDS.has(cmdName) &&
      !seenMacroNames.has(cmdName) &&
      isSafeExpandableBody(bodyGrp.value)
    ) {
      seenMacroNames.add(cmdName);
      macros.push({
        name: cmdName,
        argCount: spec.length,
        body: bodyGrp.value.trim(),
      });
    }
  }

  // 3. \DeclareMathOperator / \DeclareMathOperator*
  const mathOperators: ExtractedMathOperator[] = [];
  const seenOps = new Set<string>();
  const opRx = /\\DeclareMathOperator(\*?)\s*\{?\\([a-zA-Z]+)\}?\s*\{/g;
  while ((m = opRx.exec(clean)) !== null) {
    const limits = m[1] === "*";
    const opName = m[2];
    const openPos = m.index + m[0].length - 1;
    const grp = readBalanced(clean, openPos);
    if (!grp || opName.includes("@")) continue;
    commandSet.add(opName);
    const displayText = grp.value
      .replace(/\\[,;:]/g, " ")
      .replace(/\\(?:text|mathrm|operatorname)\{([^}]*)\}/g, "$1")
      .replace(/[{}]/g, "")
      .trim();
    if (displayText && displayText.length <= 32 && !seenOps.has(opName)) {
      seenOps.add(opName);
      mathOperators.push({ name: opName, text: displayText, limits });
    }
  }

  // 4. Simple \def\name{body}
  const defRx = /(?:^|[\n\s])\\def\\([a-zA-Z]{2,})\s*\{/g;
  while ((m = defRx.exec(clean)) !== null) {
    const cmdName = m[1];
    if (cmdName.includes("@")) continue;
    commandSet.add(cmdName);
    const openPos = m.index + m[0].length - 1;
    const bodyGrp = readBalanced(clean, openPos);
    if (
      bodyGrp &&
      !PROTECTED_CORE_COMMANDS.has(cmdName) &&
      !seenMacroNames.has(cmdName) &&
      isSafeExpandableBody(bodyGrp.value)
    ) {
      seenMacroNames.add(cmdName);
      macros.push({
        name: cmdName,
        argCount: 0,
        body: bodyGrp.value.trim(),
      });
    }
  }

  // 5. \newenvironment / \renewenvironment
  const environments: ExtractedLatexEnvironment[] = [];
  const seenEnvs = new Set<string>();
  const envRx = /\\(?:re)?newenvironment\*?\s*\{([a-zA-Z][a-zA-Z0-9*-]*)\}/g;
  while ((m = envRx.exec(clean)) !== null) {
    const envName = m[1];
    let cursor = m.index + m[0].length;
    while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
    let argCount = 0;
    if (clean[cursor] === "[") {
      const b1 = readBracket(clean, cursor);
      if (b1) {
        const parsed = Number.parseInt(b1.value.trim(), 10);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 3) argCount = parsed;
        cursor = b1.nextPos;
      }
    }
    while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
    if (clean[cursor] === "[") {
      const b2 = readBracket(clean, cursor);
      if (b2) cursor = b2.nextPos;
    }
    while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
    const beginGrp = readBalanced(clean, cursor);
    if (!beginGrp) continue;
    cursor = beginGrp.nextPos;
    while (cursor < clean.length && /\s/.test(clean[cursor])) cursor++;
    const endGrp = readBalanced(clean, cursor);
    if (!endGrp) continue;

    if (
      !seenEnvs.has(envName) &&
      (beginGrp.value.trim() === "" || isSafeExpandableBody(beginGrp.value)) &&
      (endGrp.value.trim() === "" || isSafeExpandableBody(endGrp.value)) &&
      (beginGrp.value.trim() !== "" || endGrp.value.trim() !== "")
    ) {
      seenEnvs.add(envName);
      environments.push({
        name: envName,
        argCount,
        beginCode: beginGrp.value.trim(),
        endCode: endGrp.value.trim(),
      });
    }
  }

  // 6. \newtheorem{name}[shared]{Title}
  const theorems: ExtractedTheoremDef[] = [];
  const seenThms = new Set<string>();
  const thmRx = /\\newtheorem\*?\s*\{([a-zA-Z][a-zA-Z0-9*-]*)\}\s*(?:\[[^\]]*\]\s*)?\{([^}]+)\}/g;
  while ((m = thmRx.exec(clean)) !== null) {
    const name = m[1].trim();
    const title = m[2].trim();
    if (!seenThms.has(name) && title.length <= 48 && !INTERNAL_TEX_RX.test(title)) {
      seenThms.add(name);
      theorems.push({ name, title });
    }
  }

  // 7. \definecolor{name}{model}{spec}
  const colors: ExtractedColorDef[] = [];
  const colorMap = new Map<string, string>();
  const defColRx = /\\definecolor(?:\[[^\]]*\])?\{([^}]+)\}\{([^}]+)\}\{([^}]+)\}/g;
  while ((m = defColRx.exec(clean)) !== null) {
    const name = m[1].trim();
    const css = parseColorSpecToCss(m[2], m[3]);
    if (name && css && !colorMap.has(name.toLowerCase())) {
      colorMap.set(name.toLowerCase(), css);
      colors.push({ name, css });
    }
  }

  // 8. \colorlet{name}{existing}
  const colLetRx = /\\colorlet\{([^}]+)\}\{([^}]+)\}/g;
  while ((m = colLetRx.exec(clean)) !== null) {
    const name = m[1].trim();
    const target = m[2].trim().toLowerCase();
    const resolved = colorMap.get(target);
    if (name && resolved && !colorMap.has(name.toLowerCase())) {
      colorMap.set(name.toLowerCase(), resolved);
      colors.push({ name, css: resolved });
    }
  }

  return {
    provides,
    dependencies: Array.from(depSet).slice(0, 24),
    macros: macros.slice(0, 120),
    mathOperators: mathOperators.slice(0, 80),
    environments: environments.slice(0, 40),
    theorems: theorems.slice(0, 32),
    colors: colors.slice(0, 160),
    commands: Array.from(commandSet).sort().slice(0, 180),
  };
}

/* ==================== CTAN RESOLUTION & DOWNLOADING ==================== */

type CtanLookupResult =
  | { kind: "ok"; meta: CtanPkgJson }
  | { kind: "not_found" }
  | { kind: "error"; message: string };

async function fetchCtanPkgJson(key: string): Promise<CtanLookupResult> {
  const url = `https://www.ctan.org/json/2.0/pkg/${encodeURIComponent(key)}`;
  try {
    const res = await fetchWithTimeout(url, {
      headers: { Accept: "application/json" },
    });
    if (res.status === 404) {
      await cancelBody(res);
      return { kind: "not_found" };
    }
    if (!res.ok) {
      await cancelBody(res);
      return { kind: "error", message: `CTAN returned HTTP ${res.status}` };
    }
    const bytes = await readResponseBytesBounded(res, 256 * 1024);
    if (!bytes) return { kind: "error", message: "CTAN metadata payload too large" };
    const parsed = JSON.parse(textDecoder.decode(bytes)) as CtanPkgJson;
    if (!parsed || typeof parsed !== "object" || !parsed.id) return { kind: "not_found" };
    return { kind: "ok", meta: parsed };
  } catch (err) {
    return {
      kind: "error",
      message: err instanceof Error ? err.message : "Network error contacting CTAN",
    };
  }
}

async function resolveCtanMetadata(requestedName: string): Promise<CtanLookupResult> {
  const lower = requestedName.toLowerCase();
  let lastError: string | null = null;

  // 1. Direct lookup
  const direct = await fetchCtanPkgJson(requestedName);
  if (direct.kind === "ok") return direct;
  if (direct.kind === "error") lastError = direct.message;

  if (lower !== requestedName) {
    const directLower = await fetchCtanPkgJson(lower);
    if (directLower.kind === "ok") return directLower;
    if (directLower.kind === "error") lastError = directLower.message;
  }

  // 2. Curated .sty -> CTAN bundle alias map
  const alias = Object.prototype.hasOwnProperty.call(STY_TO_CTAN_ALIASES, lower)
    ? STY_TO_CTAN_ALIASES[lower]
    : undefined;
  if (alias && alias !== lower) {
    const aliased = await fetchCtanPkgJson(alias);
    if (aliased.kind === "ok") return aliased;
    if (aliased.kind === "error") lastError = aliased.message;
  }

  // 3. CTAN live search fallback for packages whose .sty is nested inside a bundle
  try {
    const searchUrl = `https://www.ctan.org/search/json?phrase=${encodeURIComponent(requestedName)}&max=10`;
    const res = await fetchWithTimeout(searchUrl, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      await cancelBody(res);
      return lastError
        ? { kind: "error", message: lastError }
        : res.status === 404
        ? { kind: "not_found" }
        : { kind: "error", message: `CTAN search returned HTTP ${res.status}` };
    }
    const bytes = await readResponseBytesBounded(res, 128 * 1024);
    if (!bytes) {
      return lastError ? { kind: "error", message: lastError } : { kind: "not_found" };
    }
    const data = JSON.parse(textDecoder.decode(bytes)) as CtanSearchResponse;
    const hits = Array.isArray(data.hits) ? data.hits : [];

    // Rank matching /pkg/... hits carefully so we don't return an unrelated package for a typo
    const pkgHits = hits.filter((h) => typeof h.path === "string" && h.path.startsWith("/pkg/"));
    for (const hit of pkgHits) {
      const slug = hit.path!.slice("/pkg/".length).trim();
      const titleLower = (hit.title || "").toLowerCase();
      const textLower = (hit.text || "").toLowerCase();
      const exactSlug = slug.toLowerCase() === lower;
      const mentionsSty =
        textLower.includes(`${lower}.sty`) ||
        titleLower === `package ${lower}` ||
        titleLower === lower;
      if (exactSlug || mentionsSty) {
        const metaRes = await fetchCtanPkgJson(slug);
        if (metaRes.kind === "ok") return metaRes;
        if (metaRes.kind === "error") lastError = metaRes.message;
      }
    }
    return lastError ? { kind: "error", message: lastError } : { kind: "not_found" };
  } catch (err) {
    return {
      kind: "error",
      message: lastError || (err instanceof Error ? err.message : "CTAN search failed"),
    };
  }
}

interface DownloadedStyResult {
  source: string;
  fileName: string;
  files: string[];
  isDtx: boolean;
  origin: "ctan-sty" | "ctan-tds-zip" | "ctan-dtx";
  bytes: number;
}

async function tryFetchTextFile(url: string): Promise<{ text: string; bytes: number } | null> {
  try {
    const res = await fetchWithTimeout(url, { headers: { Accept: "text/plain, */*" } });
    if (!res.ok) {
      await cancelBody(res);
      return null;
    }
    const ctype = (res.headers.get("content-type") || "").toLowerCase();
    if (ctype.includes("text/html")) {
      await cancelBody(res);
      return null;
    }
    const bytes = await readResponseBytesBounded(res, MAX_STY_BYTES);
    if (!bytes || bytes.byteLength === 0) return null;
    const text = textDecoder.decode(bytes);
    if (/^\s*<!doctype html|^\s*<html/i.test(text)) return null;
    return { text, bytes: bytes.byteLength };
  } catch {
    return null;
  }
}

async function tryExtractFromZip(
  zipUrl: string,
  requestedName: string,
  ctanId: string
): Promise<DownloadedStyResult | null> {
  try {
    const res = await fetchWithTimeout(zipUrl);
    if (!res.ok) {
      await cancelBody(res);
      return null;
    }
    const zipBytes = await readResponseBytesBounded(res, MAX_ZIP_BYTES);
    if (!zipBytes || zipBytes.byteLength < 22) return null;

    const entries = parseZipEntries(zipBytes);
    if (entries.length === 0) return null;

    const texLikeEntries = entries.filter((e) => /\.(sty|cls|def|dtx)$/i.test(e.name));
    const files = texLikeEntries
      .map((e) => e.name.split("/").pop() || e.name)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .slice(0, 40);

    const reqLower = requestedName.toLowerCase();
    const idLower = ctanId.toLowerCase();

    const preferredOrder = [
      (n: string) => n.endsWith(`/${reqLower}.sty`) || n === `${reqLower}.sty`,
      (n: string) => n.endsWith(`/${idLower}.sty`) || n === `${idLower}.sty`,
      (n: string) => n.endsWith(`/${reqLower}.cls`) || n === `${reqLower}.cls`,
      (n: string) => n.endsWith(".sty") && n.includes("/tex/latex/"),
      (n: string) => n.endsWith(".sty"),
      (n: string) => n.endsWith(`/${reqLower}.dtx`) || n === `${reqLower}.dtx`,
      (n: string) => n.endsWith(".dtx"),
    ];

    let chosen: ZipEntryMeta | undefined;
    for (const matcher of preferredOrder) {
      chosen = texLikeEntries.find((e) => matcher(e.name.toLowerCase()));
      if (chosen) break;
    }

    if (!chosen) return null;
    const text = await readZipEntryText(zipBytes, chosen, MAX_STY_BYTES);
    if (!text) return null;

    const baseName = chosen.name.split("/").pop() || chosen.name;
    return {
      source: text,
      fileName: baseName,
      files: files.length > 0 ? files : [baseName],
      isDtx: baseName.toLowerCase().endsWith(".dtx"),
      origin: "ctan-tds-zip",
      bytes: chosen.uncompressedSize || text.length,
    };
  } catch {
    return null;
  }
}

async function downloadPackageSource(
  requestedName: string,
  meta: CtanPkgJson
): Promise<DownloadedStyResult | null> {
  const ctanId = meta.id || requestedName;
  const ctanPath = sanitizeCtanSubpath(meta.ctan?.path);

  // Strategy 1: Direct .sty file on mirrors.ctan.org (no /tex-archive prefix)
  if (ctanPath) {
    if (/\.(sty|tex|cls|def)$/i.test(ctanPath)) {
      const direct = await tryFetchTextFile(`https://mirrors.ctan.org${ctanPath}`);
      if (direct) {
        const fileName = ctanPath.split("/").pop() || `${requestedName}.sty`;
        return {
          source: direct.text,
          fileName,
          files: [fileName],
          isDtx: false,
          origin: "ctan-sty",
          bytes: direct.bytes,
        };
      }
    } else {
      const candidates = Array.from(
        new Set([`${requestedName}.sty`, `${ctanId}.sty`, `${requestedName.toLowerCase()}.sty`])
      );
      for (const candidate of candidates) {
        const direct = await tryFetchTextFile(
          `https://mirrors.ctan.org${ctanPath}/${encodeURIComponent(candidate)}`
        );
        if (direct) {
          return {
            source: direct.text,
            fileName: candidate,
            files: [candidate],
            isDtx: false,
            origin: "ctan-sty",
            bytes: direct.bytes,
          };
        }
      }
    }
  }

  // Strategy 2: CTAN pre-built TDS ZIP archive (/install/<path>.tds.zip)
  const cleanInstall = sanitizeCtanSubpath(meta.install);
  if (cleanInstall) {
    const fromTds = await tryExtractFromZip(
      `https://mirrors.ctan.org/install${cleanInstall}`,
      requestedName,
      ctanId
    );
    if (fromTds) return fromTds;
  }

  // Strategy 3: Direct .dtx source file in CTAN package directory
  if (ctanPath && !/\.[a-z0-9]+$/i.test(ctanPath)) {
    const dtxCandidates = Array.from(new Set([`${requestedName}.dtx`, `${ctanId}.dtx`]));
    for (const candidate of dtxCandidates) {
      const dtx = await tryFetchTextFile(
        `https://mirrors.ctan.org${ctanPath}/${encodeURIComponent(candidate)}`
      );
      if (dtx) {
        return {
          source: dtx.text,
          fileName: candidate,
          files: [candidate],
          isDtx: true,
          origin: "ctan-dtx",
          bytes: dtx.bytes,
        };
      }
    }
  }

  // Strategy 4: Package .zip bundle on mirrors.ctan.org (indicated by ctan.file === true)
  if (ctanPath && meta.ctan?.file && !/\.[a-z0-9]+$/i.test(ctanPath)) {
    const fromZip = await tryExtractFromZip(
      `https://mirrors.ctan.org${ctanPath}.zip`,
      requestedName,
      ctanId
    );
    if (fromZip) return fromZip;
  }

  return null;
}

function toStringList(val: string | string[] | undefined): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => typeof v === "string" && v.trim().length > 0);
  return typeof val === "string" && val.trim().length > 0 ? [val.trim()] : [];
}

function jsonHeaders(cacheControl: string, cacheStatus: "HIT" | "MISS"): HeadersInit {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    "X-Moon-Package-Cache": cacheStatus,
  };
}

export async function handleLatexPackageRequest(
  request: Request,
  ctx?: WorkerWaitUntilCtx
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  const url = new URL(request.url);
  let rawName = url.searchParams.get("name")?.trim() || "";
  if (!rawName && url.pathname.startsWith("/api/latex/packages/")) {
    try {
      rawName = decodeURIComponent(url.pathname.slice("/api/latex/packages/".length)).trim();
    } catch {
      rawName = "";
    }
  }
  rawName = rawName.replace(/\.sty$/i, "");

  if (!rawName || !VALID_PKG_RX.test(rawName)) {
    return Response.json(
      { ok: false, error: "invalid_name", message: "Invalid LaTeX package name." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const bypassCache = url.searchParams.get("refresh") === "1";
  const cacheKeyUrl = `${url.origin}/api/latex/package?name=${encodeURIComponent(rawName.toLowerCase())}`;
  const cacheKey = new Request(cacheKeyUrl, { method: "GET" });

  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE_NAME);
    if (!bypassCache) {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set("X-Moon-Package-Cache", "HIT");
        if (request.method === "HEAD") {
          if (ctx) ctx.waitUntil(cancelBody(cached));
          else await cancelBody(cached);
          return new Response(null, { status: cached.status, headers });
        }
        return new Response(cached.body, {
          status: cached.status,
          headers,
        });
      }
    }
  } catch {
    cache = null;
  }

  try {
    const resolved = await resolveCtanMetadata(rawName);
    if (resolved.kind === "error") {
      console.error(
        JSON.stringify({
          event: "latex_package_upstream_error",
          package: rawName,
          error: resolved.message,
        })
      );
      return Response.json(
        { ok: false, error: "upstream_error", name: rawName, message: resolved.message },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (resolved.kind === "not_found") {
      const notFoundBody = {
        ok: false,
        error: "not_found",
        name: rawName,
        message: `Package '${rawName}' was not found on CTAN.`,
      };
      console.log(
        JSON.stringify({
          event: "latex_package_not_found",
          package: rawName,
        })
      );
      const nfRes = Response.json(notFoundBody, {
        status: 404,
        headers: jsonHeaders("public, max-age=300", "MISS"),
      });
      if (request.method === "HEAD") {
        const headers = new Headers(nfRes.headers);
        if (cache && ctx) {
          ctx.waitUntil(cache.put(cacheKey, nfRes).catch(() => {}));
        } else {
          await cancelBody(nfRes);
        }
        return new Response(null, { status: nfRes.status, headers });
      }
      if (cache && ctx) {
        ctx.waitUntil(cache.put(cacheKey, nfRes.clone()).catch(() => {}));
      }
      return nfRes;
    }

    const meta = resolved.meta;

    const downloaded = await downloadPackageSource(rawName, meta);
    const parsed: ParsedStyArtifacts = downloaded
      ? parseStySource(downloaded.source, downloaded.isDtx)
      : {
          dependencies: [],
          macros: [],
          mathOperators: [],
          environments: [],
          theorems: [],
          colors: [],
          commands: [],
        };

    const ctanId = meta.id || rawName;
    const payload: CtanPackagePayload = {
      name: rawName,
      ctanId,
      title: meta.name || ctanId,
      caption: meta.caption || `CTAN LaTeX package ${ctanId}`,
      version: meta.version?.number || undefined,
      versionDate: meta.version?.date || undefined,
      texlive: meta.texlive || undefined,
      ctanPath: meta.ctan?.path || undefined,
      ctanUrl: `https://ctan.org/pkg/${encodeURIComponent(ctanId)}`,
      licenses: toStringList(meta.license),
      topics: toStringList(meta.topics),
      provides: parsed.provides,
      files: downloaded?.files ?? [],
      dependencies: parsed.dependencies.filter((d) => d.toLowerCase() !== rawName.toLowerCase()),
      macros: parsed.macros,
      mathOperators: parsed.mathOperators,
      environments: parsed.environments,
      theorems: parsed.theorems,
      colors: parsed.colors,
      commands: parsed.commands,
      styPreview: downloaded
        ? downloaded.source.slice(0, MAX_PREVIEW_CHARS)
        : undefined,
      sourceFileName: downloaded?.fileName,
      sourceBytes: downloaded?.bytes,
      sourceOrigin: downloaded?.origin ?? "ctan-meta",
      fetchedAt: Date.now(),
    };

    console.log(
      JSON.stringify({
        event: "latex_package_downloaded",
        package: rawName,
        ctanId,
        origin: payload.sourceOrigin,
        macros: payload.macros.length,
        operators: payload.mathOperators.length,
        colors: payload.colors.length,
        deps: payload.dependencies.length,
      })
    );

    const response = Response.json(
      { ok: true, package: payload },
      {
        status: 200,
        headers: jsonHeaders("public, max-age=86400, s-maxage=604800", "MISS"),
      }
    );

    if (request.method === "HEAD") {
      const headers = new Headers(response.headers);
      if (cache && ctx) {
        ctx.waitUntil(cache.put(cacheKey, response).catch(() => {}));
      } else {
        void cancelBody(response);
      }
      return new Response(null, { status: response.status, headers });
    }
    if (cache && ctx) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
    }
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch package from CTAN";
    console.error(
      JSON.stringify({
        event: "latex_package_error",
        package: rawName,
        error: message,
      })
    );
    return Response.json(
      { ok: false, error: "upstream_error", name: rawName, message },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function handleLatexSearchRequest(
  request: Request,
  ctx?: WorkerWaitUntilCtx
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim();
  if (!query || query.length > 64) {
    return Response.json(
      { ok: true, query: query.slice(0, 64), hits: [] },
      { status: 200, headers: jsonHeaders("public, max-age=600", "MISS") }
    );
  }

  const lowerQ = query.toLowerCase();
  const cacheKey = new Request(
    `${url.origin}/api/latex/search?q=${encodeURIComponent(lowerQ)}`,
    { method: "GET" }
  );

  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set("X-Moon-Package-Cache", "HIT");
      if (request.method === "HEAD") {
        void cancelBody(cached);
        return new Response(null, { status: cached.status, headers });
      }
      return new Response(cached.body, {
        status: cached.status,
        headers,
      });
    }
  } catch {
    cache = null;
  }

  try {
    const hitsMap = new Map<string, CtanSearchHit>();
    let succeededTasks = 0;
    let lastError: string | null = null;

    const tasks: Array<Promise<void>> = [];

    // Prefix lookup on CTAN package index (very fast for exact package names)
    if (/^[a-z0-9._-]{1,40}$/i.test(lowerQ)) {
      tasks.push(
        (async () => {
          const res = await fetchWithTimeout(
            `https://www.ctan.org/json/2.0/packages?key=${encodeURIComponent(lowerQ)}`,
            { headers: { Accept: "application/json" } },
            5000
          );
          if (!res.ok) {
            await cancelBody(res);
            lastError = `CTAN returned HTTP ${res.status}`;
            return;
          }
          const bytes = await readResponseBytesBounded(res, 256 * 1024);
          if (!bytes) {
            lastError = "CTAN package index response too large";
            return;
          }
          const list = JSON.parse(textDecoder.decode(bytes)) as Array<{
            key?: string;
            name?: string;
            caption?: string;
          }>;
          succeededTasks++;
          if (!Array.isArray(list)) return;
          for (const item of list.slice(0, 14)) {
            if (!item.key) continue;
            hitsMap.set(item.key.toLowerCase(), {
              key: item.key,
              name: item.name || item.key,
              caption: item.caption || "CTAN LaTeX package",
            });
          }
        })().catch((err) => {
          lastError = err instanceof Error ? err.message : "CTAN prefix lookup failed";
        })
      );
    }

    // Full-text CTAN search for descriptions & keywords
    tasks.push(
      (async () => {
        const res = await fetchWithTimeout(
          `https://www.ctan.org/search/json?phrase=${encodeURIComponent(query)}&max=14`,
          { headers: { Accept: "application/json" } },
          5000
        );
        if (!res.ok) {
          await cancelBody(res);
          lastError = `CTAN search returned HTTP ${res.status}`;
          return;
        }
        const bytes = await readResponseBytesBounded(res, 128 * 1024);
        if (!bytes) {
          lastError = "CTAN search response too large";
          return;
        }
        const data = JSON.parse(textDecoder.decode(bytes)) as CtanSearchResponse;
        succeededTasks++;
        for (const hit of data.hits ?? []) {
          if (!hit.path || !hit.path.startsWith("/pkg/")) continue;
          const key = hit.path.slice("/pkg/".length).trim();
          if (!key || hitsMap.has(key.toLowerCase())) continue;
          hitsMap.set(key.toLowerCase(), {
            key,
            name: (hit.title || key).replace(/^Package\s+/i, "").trim(),
            caption: (hit.text || "CTAN LaTeX package").replace(/\s+/g, " ").trim().slice(0, 140),
          });
        }
      })().catch((err) => {
        lastError = err instanceof Error ? err.message : "CTAN search failed";
      })
    );

    await Promise.all(tasks);

    if (succeededTasks === 0) {
      return Response.json(
        {
          ok: false,
          error: "search_failed",
          message: lastError || "CTAN search failed",
          hits: [],
        },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const hits = Array.from(hitsMap.values())
      .sort((a, b) => {
        const aExact = a.key.toLowerCase() === lowerQ ? 2 : a.key.toLowerCase().startsWith(lowerQ) ? 1 : 0;
        const bExact = b.key.toLowerCase() === lowerQ ? 2 : b.key.toLowerCase().startsWith(lowerQ) ? 1 : 0;
        return bExact - aExact || a.key.localeCompare(b.key);
      })
      .slice(0, 18);

    const response = Response.json(
      { ok: true, query, hits },
      {
        status: 200,
        headers: jsonHeaders("public, max-age=3600, s-maxage=43200", "MISS"),
      }
    );

    if (request.method === "HEAD") {
      const headers = new Headers(response.headers);
      if (cache && ctx) {
        ctx.waitUntil(cache.put(cacheKey, response).catch(() => {}));
      } else {
        void cancelBody(response);
      }
      return new Response(null, { status: response.status, headers });
    }
    if (cache && ctx) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
    }
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "CTAN search failed";
    return Response.json(
      { ok: false, error: "search_failed", message, hits: [] },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
