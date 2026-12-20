export const MOON_DOC_IMPORT_ACCEPT =
  ".docx,.odt,.pdf,.md,.markdown,.html,.htm,.txt,.rtf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,application/pdf,text/markdown,text/html,text/plain,application/rtf,text/rtf";

export interface ImportedMoonDocResult {
  title: string;
  html: string;
  formatLabel: string;
  wordCount: number;
  warnings: string[];
}

/* ==================== HTML ESCAPING & SANITIZATION ==================== */

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeXmlEntities(raw: string): string {
  return raw.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos|nbsp);/g,
    (_, entity: string) => {
      if (entity === "amp") return "&";
      if (entity === "lt") return "<";
      if (entity === "gt") return ">";
      if (entity === "quot") return '"';
      if (entity === "apos") return "'";
      if (entity === "nbsp") return " ";
      if (entity.startsWith("#x") || entity.startsWith("#X")) {
        const cp = parseInt(entity.slice(2), 16);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      }
      if (entity.startsWith("#")) {
        const cp = parseInt(entity.slice(1), 10);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      }
      return "";
    }
  );
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("mailto:")
  );
}

function isSafeImageDataUrl(src: string): boolean {
  const trimmed = src.trim().toLowerCase();
  // Full match on the base64 alphabet so the value can never break out of the src="..." attribute.
  return /^data:image\/(png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=\s]*$/.test(trimmed);
}

function sanitizeColorHex(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const upper = cleaned.toUpperCase();
    if (upper === "000000" || upper === "FFFFFF") return null;
    return `#${upper}`;
  }
  return null;
}

const ALLOWED_HTML_TAGS = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "br",
  "hr",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "del",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "a",
  "span",
  "img",
  "sub",
  "sup",
]);

const STRIP_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "svg",
  "math",
  "head",
  "title",
  "meta",
  "link",
]);

/**
 * Strict allowlist sanitizer for imported HTML so untrusted files can never inject scripts or unsafe attributes.
 */
export function sanitizeMoonDocHtml(rawHtml: string): string {
  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml || "", "text/html");

    const serializeNode = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return escapeHtml(node.textContent || "");
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (STRIP_CONTENT_TAGS.has(tag)) return "";

      const inner = Array.from(el.childNodes).map(serializeNode).join("");

      if (tag === "div" || tag === "section" || tag === "article" || tag === "main" || tag === "header" || tag === "footer") {
        const trimmed = inner.trim();
        if (!trimmed) return "";
        // If div only contains inline content, wrap cleanly in <p>
        if (!/^<(h[1-6]|p|ul|ol|table|blockquote|pre|hr)\b/i.test(trimmed)) {
          return `<p>${trimmed}</p>`;
        }
        return trimmed;
      }

      if (!ALLOWED_HTML_TAGS.has(tag)) {
        return inner;
      }

      if (tag === "br" || tag === "hr") return `<${tag}/>`;

      if (tag === "img") {
        const src = el.getAttribute("src") || "";
        if (!isSafeImageDataUrl(src)) return "";
        const alt = escapeHtml(el.getAttribute("alt") || "Imported image");
        return `<img src="${escapeHtml(src.trim())}" alt="${alt}" style="max-width:100%;border-radius:8px;border:1px solid #e6dede;margin:8px 0;"/>`;
      }

      if (tag === "a") {
        const href = el.getAttribute("href") || "";
        if (!isSafeUrl(href)) return inner;
        return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
      }

      // Normalize h4-h6 -> h3 for MoonDoc editorial styling
      const outTag = tag === "h4" || tag === "h5" || tag === "h6" ? "h3" : tag;

      // Preserve safe alignment or text color on paragraphs/headings/spans
      const safeStyles: string[] = [];
      const align = el.style?.textAlign?.toLowerCase();
      if (align === "center" || align === "right" || align === "justify") {
        safeStyles.push(`text-align:${align}`);
      }
      const color = el.style?.color;
      if (color && /^#[0-9a-f]{3,6}$|^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/i.test(color.trim())) {
        safeStyles.push(`color:${color.trim()}`);
      }
      const styleAttr = safeStyles.length > 0 ? ` style="${safeStyles.join(";")}"` : "";

      return `<${outTag}${styleAttr}>${inner}</${outTag}>`;
    };

    const sanitized = Array.from(doc.body.childNodes).map(serializeNode).join("").trim();
    return sanitized || "<p></p>";
  }

  // Fallback sanitizer for non-DOM environments (Node unit tests)
  return (
    rawHtml
      .replace(/<!doctype[^>]*>/gi, "")
      .replace(/<(head|script|style|iframe|object|embed|svg|noscript|math)[\s\S]*?<\/\1>/gi, "")
      .replace(/<\/?(html|body)\b[^>]*>/gi, "")
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/<a\b[^>]*\bhref\s*=\s*("[^"]*"|'[^']*')[^>]*>([\s\S]*?)<\/a>/gi, (_, quotedHref: string, inner: string) => {
        const href = quotedHref.slice(1, -1);
        return isSafeUrl(href)
          ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
          : inner;
      })
      .replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, (_, quotedStyle: string) => {
        const styleVal = quotedStyle.slice(1, -1);
        const safeParts: string[] = [];
        const alignM = /(?:^|;)\s*text-align\s*:\s*(center|right|justify)\b/i.exec(styleVal);
        if (alignM) safeParts.push(`text-align:${alignM[1].toLowerCase()}`);
        const colorM = /(?:^|;)\s*color\s*:\s*(#[0-9a-f]{3,6}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\))/i.exec(styleVal);
        if (colorM) safeParts.push(`color:${colorM[1].trim()}`);
        return safeParts.length > 0 ? ` style="${safeParts.join(";")}"` : "";
      })
      .trim() || "<p></p>"
  );
}

/* ==================== ZERO-DEPENDENCY ZIP READER ==================== */

interface ZipEntryMeta {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function readU16LE(buf: Uint8Array, offset: number): number {
  return buf[offset] | (buf[offset + 1] << 8);
}

function readU32LE(buf: Uint8Array, offset: number): number {
  return (
    (buf[offset] |
      (buf[offset + 1] << 8) |
      (buf[offset + 2] << 16) |
      (buf[offset + 3] << 24)) >>>
    0
  );
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser does not support native ZIP decompression.");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  // Write and read concurrently so large streams (>64 KB) never hit backpressure deadlock.
  const writePromise = writer.write(copy).then(() => writer.close());
  // Attach a no-op rejection handler upfront so stream errors never emit unhandledrejection.
  void writePromise.catch(() => {});

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
  } catch (err) {
    void writePromise.catch(() => {});
    throw err;
  }
  const merged = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    merged.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return merged;
}

function normalizeZipPath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/+/, "").replace(/^(?:\.\/)+/, "");
}

function indexZipEntries(bytes: Uint8Array): Map<string, ZipEntryMeta> {
  const entries = new Map<string, ZipEntryMeta>();
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from tail
  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdPos = -1;
  let fallbackPos = -1;
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      const commentLen = readU16LE(bytes, i + 20);
      if (i + 22 + commentLen === bytes.length) {
        eocdPos = i;
        break;
      }
      if (fallbackPos < 0) fallbackPos = i;
    }
  }
  if (eocdPos < 0) eocdPos = fallbackPos;
  if (eocdPos < 0) {
    throw new Error("Invalid document archive (missing ZIP central directory).");
  }

  const cdCount = readU16LE(bytes, eocdPos + 10);
  const cdOffset = readU32LE(bytes, eocdPos + 16);
  const decoder = new TextDecoder("utf-8");

  let cursor = cdOffset;
  for (let i = 0; i < cdCount && cursor + 46 <= bytes.length; i++) {
    if (readU32LE(bytes, cursor) !== 0x02014b50) break;
    const compressionMethod = readU16LE(bytes, cursor + 10);
    const compressedSize = readU32LE(bytes, cursor + 20);
    const nameLen = readU16LE(bytes, cursor + 28);
    const extraLen = readU16LE(bytes, cursor + 30);
    const commentLen = readU16LE(bytes, cursor + 32);
    const localHeaderOffset = readU32LE(bytes, cursor + 42);
    const name = normalizeZipPath(
      decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen))
    );

    entries.set(name, {
      name,
      compressionMethod,
      compressedSize,
      localHeaderOffset,
    });
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function lookupZipEntry(
  entries: Map<string, ZipEntryMeta>,
  rawName: string
): ZipEntryMeta | undefined {
  const tryMatch = (candidate: string): ZipEntryMeta | undefined => {
    const exact = entries.get(candidate);
    if (exact) return exact;
    const lower = candidate.toLowerCase();
    for (const [k, v] of entries) {
      if (k.toLowerCase() === lower) return v;
    }
    return undefined;
  };
  const norm = normalizeZipPath(rawName);
  const direct = tryMatch(norm);
  if (direct) return direct;
  if (norm.includes("%")) {
    try {
      return tryMatch(normalizeZipPath(decodeURIComponent(norm)));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function readZipEntry(
  bytes: Uint8Array,
  entries: Map<string, ZipEntryMeta>,
  name: string
): Promise<Uint8Array | null> {
  const meta = lookupZipEntry(entries, name);
  if (!meta) return null;
  const off = meta.localHeaderOffset;
  if (off + 30 > bytes.length || readU32LE(bytes, off) !== 0x04034b50) {
    return null;
  }
  const localNameLen = readU16LE(bytes, off + 26);
  const localExtraLen = readU16LE(bytes, off + 28);
  const dataStart = off + 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + meta.compressedSize;
  if (dataEnd > bytes.length) return null;

  const slice = bytes.subarray(dataStart, dataEnd);
  if (meta.compressionMethod === 0) {
    return slice;
  }
  if (meta.compressionMethod === 8) {
    return inflateRawBytes(slice);
  }
  throw new Error(`Unsupported ZIP compression method (${meta.compressionMethod}).`);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/* ==================== LIGHTWEIGHT DETERMINISTIC XML PARSER ==================== */

interface XmlNode {
  tag: string; // local or prefixed lowercase tag, e.g. "w:p"
  attrs: Record<string, string>;
  children: Array<XmlNode | string>;
}

function parseXml(xml: string): XmlNode {
  const root: XmlNode = { tag: "#root", attrs: {}, children: [] };
  const stack: XmlNode[] = [root];
  const tokenRegex =
    /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![A-Z][^>]*>|<\/([^\s>]+)\s*>|<([^\s/>]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;

  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(xml)) !== null) {
    const parent = stack[stack.length - 1];
    if (m[1] !== undefined) {
      parent.children.push(m[1]);
    } else if (m[2] !== undefined) {
      const closing = m[2].toLowerCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tag === closing) {
          stack.length = i;
          break;
        }
      }
    } else if (m[3] !== undefined) {
      const tag = m[3].toLowerCase();
      const attrStr = m[4] || "";
      const selfClosing = m[5] === "/";
      const attrs: Record<string, string> = {};
      const attrRegex = /([A-Za-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let am: RegExpExecArray | null;
      while ((am = attrRegex.exec(attrStr)) !== null) {
        attrs[am[1].toLowerCase()] = decodeXmlEntities(am[2] ?? am[3] ?? "");
      }
      const node: XmlNode = { tag, attrs, children: [] };
      parent.children.push(node);
      if (!selfClosing) {
        stack.push(node);
      }
    } else if (m[6] !== undefined) {
      parent.children.push(decodeXmlEntities(m[6]));
    }
  }
  return root;
}

function findChild(node: XmlNode, tag: string): XmlNode | undefined {
  for (const ch of node.children) {
    if (typeof ch !== "string" && ch.tag === tag) return ch;
  }
  return undefined;
}

function findAllDeep(node: XmlNode, tag: string, out: XmlNode[] = []): XmlNode[] {
  for (const ch of node.children) {
    if (typeof ch !== "string") {
      if (ch.tag === tag) out.push(ch);
      findAllDeep(ch, tag, out);
    }
  }
  return out;
}

function getNodeText(node: XmlNode): string {
  let out = "";
  for (const ch of node.children) {
    if (typeof ch === "string") out += ch;
    else out += getNodeText(ch);
  }
  return out;
}

/* ==================== DOCX (.docx) IMPORTER ==================== */

function inferImageMime(path: string): string | null {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  return null;
}

function resolveDocxTargetPath(target: string): string {
  const cleanTarget = target.replace(/\\/g, "/").trim();
  const isRootRelative = cleanTarget.startsWith("/");
  const baseParts = isRootRelative ? [] : ["word"];
  const targetSegs = (isRootRelative ? cleanTarget.replace(/^\/+/, "") : cleanTarget).split("/");
  for (const seg of targetSegs) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      baseParts.pop();
    } else {
      baseParts.push(seg);
    }
  }
  return baseParts.join("/");
}

async function importDocxBytes(
  bytes: Uint8Array,
  warnings: string[]
): Promise<string> {
  const entries = indexZipEntries(bytes);
  const docBytes = await readZipEntry(bytes, entries, "word/document.xml");
  if (!docBytes) {
    throw new Error("Could not find document content inside this .docx file.");
  }

  const decoder = new TextDecoder("utf-8");
  const docXml = parseXml(decoder.decode(docBytes));

  // Parse relationships for hyperlinks & embedded images
  const relsMap = new Map<string, { type: string; target: string }>();
  const relsBytes = await readZipEntry(bytes, entries, "word/_rels/document.xml.rels");
  if (relsBytes) {
    const relsXml = parseXml(decoder.decode(relsBytes));
    for (const rel of findAllDeep(relsXml, "relationship")) {
      const id = rel.attrs["id"];
      const target = rel.attrs["target"];
      const type = rel.attrs["type"] || "";
      if (id && target) {
        relsMap.set(id, { type, target });
      }
    }
  }

  // Parse numbering definitions to distinguish ordered (<ol>) vs unordered (<ul>) lists
  const numIdToOrdered = new Map<string, boolean>();
  const numBytes = await readZipEntry(bytes, entries, "word/numbering.xml");
  if (numBytes) {
    const numXml = parseXml(decoder.decode(numBytes));
    const abstractOrdered = new Map<string, boolean>();
    for (const abs of findAllDeep(numXml, "w:abstractnum")) {
      const absId = abs.attrs["w:abstractnumid"];
      if (!absId) continue;
      const lvl0 = findAllDeep(abs, "w:lvl")[0];
      const numFmt = lvl0 ? findChild(lvl0, "w:numfmt")?.attrs["w:val"]?.toLowerCase() : "";
      abstractOrdered.set(
        absId,
        Boolean(numFmt && numFmt !== "bullet" && numFmt !== "none")
      );
    }
    for (const num of findAllDeep(numXml, "w:num")) {
      const numId = num.attrs["w:numid"];
      const absRef = findChild(num, "w:abstractnumid")?.attrs["w:val"];
      if (numId && absRef && abstractOrdered.has(absRef)) {
        numIdToOrdered.set(numId, abstractOrdered.get(absRef)!);
      }
    }
  }

  // Parse style names so localized or custom heading styles map accurately
  const styleIdToName = new Map<string, string>();
  const stylesBytes = await readZipEntry(bytes, entries, "word/styles.xml");
  if (stylesBytes) {
    const stylesXml = parseXml(decoder.decode(stylesBytes));
    for (const st of findAllDeep(stylesXml, "w:style")) {
      const id = st.attrs["w:styleid"];
      const nameVal = findChild(st, "w:name")?.attrs["w:val"];
      if (id && nameVal) {
        styleIdToName.set(id.toLowerCase(), nameVal.toLowerCase());
      }
    }
  }

  // Lazy-load embedded images from word/media/* (cap total image budget cleanly at 3 MB)
  const imageDataUrlCache = new Map<string, string>();
  let totalEmbeddedBytes = 0;

  const resolveRelImage = async (rId: string): Promise<string | null> => {
    if (imageDataUrlCache.has(rId)) return imageDataUrlCache.get(rId)!;
    const rel = relsMap.get(rId);
    if (!rel) return null;
    const resolvedPath = resolveDocxTargetPath(rel.target);
    const normTarget = normalizeZipPath(rel.target);
    const zipPath =
      lookupZipEntry(entries, resolvedPath) || !normTarget.startsWith("word/")
        ? resolvedPath
        : normTarget;
    const mime = inferImageMime(zipPath);
    if (!mime) return null;
    const imgBytes = await readZipEntry(bytes, entries, zipPath);
    if (!imgBytes) return null;
    if (totalEmbeddedBytes + imgBytes.byteLength > 3_500_000) {
      warnings.push("Skipped extra large embedded images to keep document fast.");
      return null;
    }
    totalEmbeddedBytes += imgBytes.byteLength;
    const url = `data:${mime};base64,${bytesToBase64(imgBytes)}`;
    imageDataUrlCache.set(rId, url);
    return url;
  };

  const renderRun = async (run: XmlNode): Promise<string> => {
    const rPr = findChild(run, "w:rpr");
    const isBold = Boolean(
      rPr && findChild(rPr, "w:b") && findChild(rPr, "w:b")?.attrs["w:val"] !== "0" && findChild(rPr, "w:b")?.attrs["w:val"] !== "false"
    );
    const isItalic = Boolean(
      rPr && findChild(rPr, "w:i") && findChild(rPr, "w:i")?.attrs["w:val"] !== "0" && findChild(rPr, "w:i")?.attrs["w:val"] !== "false"
    );
    const uNode = rPr ? findChild(rPr, "w:u") : undefined;
    const isUnderline = Boolean(uNode && uNode.attrs["w:val"] !== "none");
    const isStrike = Boolean(
      rPr &&
        findChild(rPr, "w:strike") &&
        findChild(rPr, "w:strike")?.attrs["w:val"] !== "0" &&
        findChild(rPr, "w:strike")?.attrs["w:val"] !== "false"
    );
    const colorHex = sanitizeColorHex(rPr ? findChild(rPr, "w:color")?.attrs["w:val"] : undefined);

    let out = "";
    for (const ch of run.children) {
      if (typeof ch === "string") continue;
      if (ch.tag === "w:t") {
        out += escapeHtml(getNodeText(ch));
      } else if (ch.tag === "w:tab") {
        out += "&nbsp;&nbsp;&nbsp;&nbsp;";
      } else if (ch.tag === "w:br" || ch.tag === "w:cr") {
        out += "<br/>";
      } else if (ch.tag === "w:drawing" || ch.tag === "w:pict") {
        const blips = [...findAllDeep(ch, "a:blip"), ...findAllDeep(ch, "v:imagedata")];
        for (const blip of blips) {
          const rId = blip.attrs["r:embed"] || blip.attrs["r:id"];
          if (rId) {
            const dataUrl = await resolveRelImage(rId);
            if (dataUrl) {
              out += `<img src="${dataUrl}" alt="Document image" style="max-width:100%;border-radius:8px;border:1px solid #e6dede;margin:8px 0;"/>`;
            }
          }
        }
      }
    }

    if (!out) return "";
    if (isBold) out = `<strong>${out}</strong>`;
    if (isItalic) out = `<em>${out}</em>`;
    if (isUnderline) out = `<u>${out}</u>`;
    if (isStrike) out = `<s>${out}</s>`;
    if (colorHex) out = `<span style="color:${colorHex}">${out}</span>`;
    return out;
  };

  const renderParagraphInner = async (p: XmlNode): Promise<string> => {
    let html = "";
    for (const ch of p.children) {
      if (typeof ch === "string") continue;
      if (ch.tag === "w:r") {
        html += await renderRun(ch);
      } else if (ch.tag === "w:hyperlink") {
        const rId = ch.attrs["r:id"];
        const rel = rId ? relsMap.get(rId) : undefined;
        let inner = "";
        for (const hch of ch.children) {
          if (typeof hch !== "string" && hch.tag === "w:r") {
            inner += await renderRun(hch);
          }
        }
        if (inner) {
          if (rel && isSafeUrl(rel.target)) {
            html += `<a href="${escapeHtml(rel.target)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
          } else {
            html += inner;
          }
        }
      } else if (ch.tag === "w:ins") {
        for (const ich of ch.children) {
          if (typeof ich !== "string" && ich.tag === "w:r") {
            html += await renderRun(ich);
          }
        }
      }
    }
    return html;
  };

  const renderTable = async (tbl: XmlNode): Promise<string> => {
    const rows = tbl.children.filter(
      (ch): ch is XmlNode => typeof ch !== "string" && ch.tag === "w:tr"
    );
    if (rows.length === 0) return "";
    const renderedRows: string[] = [];
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const cells = rows[rIdx].children.filter(
        (ch): ch is XmlNode => typeof ch !== "string" && ch.tag === "w:tc"
      );
      const cellTag = rIdx === 0 && rows.length > 1 ? "th" : "td";
      const cellHtmls: string[] = [];
      for (const tc of cells) {
        const paras = tc.children.filter(
          (ch): ch is XmlNode => typeof ch !== "string" && ch.tag === "w:p"
        );
        const parts: string[] = [];
        for (const p of paras) {
          const inner = await renderParagraphInner(p);
          if (inner.trim()) parts.push(inner);
        }
        cellHtmls.push(`<${cellTag}>${parts.join("<br/>") || "&nbsp;"}</${cellTag}>`);
      }
      renderedRows.push(`<tr>${cellHtmls.join("")}</tr>`);
    }
    if (renderedRows.length > 1) {
      return `<table><thead>${renderedRows[0]}</thead><tbody>${renderedRows.slice(1).join("")}</tbody></table>`;
    }
    return `<table><tbody>${renderedRows.join("")}</tbody></table>`;
  };

  const body = findAllDeep(docXml, "w:body")[0];
  if (!body) {
    throw new Error("This .docx file has no readable body content.");
  }

  const blocks: string[] = [];
  let openListTag: "ul" | "ol" | null = null;

  const closeList = () => {
    if (openListTag) {
      blocks.push(`</${openListTag}>`);
      openListTag = null;
    }
  };

  for (const ch of body.children) {
    if (typeof ch === "string") continue;

    if (ch.tag === "w:tbl") {
      closeList();
      const tblHtml = await renderTable(ch);
      if (tblHtml) blocks.push(tblHtml);
      continue;
    }

    if (ch.tag !== "w:p") continue;

    const pPr = findChild(ch, "w:ppr");
    const pStyleVal = (findChild(pPr ?? ch, "w:pstyle")?.attrs["w:val"] || "").toLowerCase();
    const styleName = styleIdToName.get(pStyleVal) || pStyleVal;
    const jcVal = (pPr ? findChild(pPr, "w:jc")?.attrs["w:val"] : "")?.toLowerCase();
    const alignStyle =
      jcVal === "center"
        ? ' style="text-align:center"'
        : jcVal === "right"
        ? ' style="text-align:right"'
        : jcVal === "both" || jcVal === "distribute"
        ? ' style="text-align:justify"'
        : "";

    const numPr = pPr ? findChild(pPr, "w:numpr") : undefined;
    const numId = numPr ? findChild(numPr, "w:numid")?.attrs["w:val"] || "" : "";
    const inner = await renderParagraphInner(ch);

    if (numPr && numId !== "0") {
      if (!inner.trim()) continue;
      const listTag: "ul" | "ol" = numIdToOrdered.get(numId) ? "ol" : "ul";
      if (openListTag && openListTag !== listTag) {
        closeList();
      }
      if (!openListTag) {
        blocks.push(`<${listTag}>`);
        openListTag = listTag;
      }
      blocks.push(`<li>${inner}</li>`);
      continue;
    }

    closeList();

    if (!inner.trim()) continue;

    if (styleName === "title" || /^heading\s*1$|^heading1$|^h1$/.test(styleName)) {
      blocks.push(`<h1${alignStyle}>${inner}</h1>`);
    } else if (styleName === "subtitle" || /^heading\s*2$|^heading2$|^h2$/.test(styleName)) {
      blocks.push(`<h2${alignStyle}>${inner}</h2>`);
    } else if (/^heading\s*[3-6]$|^heading[3-6]$|^h[3-6]$/.test(styleName)) {
      blocks.push(`<h3${alignStyle}>${inner}</h3>`);
    } else if (styleName.includes("quote")) {
      blocks.push(`<blockquote>${inner}</blockquote>`);
    } else {
      blocks.push(`<p${alignStyle}>${inner}</p>`);
    }
  }

  closeList();
  return blocks.join("\n") || "<p></p>";
}

/* ==================== ODT (.odt) OPENDOCUMENT IMPORTER ==================== */

async function importOdtBytes(
  bytes: Uint8Array,
  warnings: string[]
): Promise<string> {
  const entries = indexZipEntries(bytes);
  const contentBytes = await readZipEntry(bytes, entries, "content.xml");
  if (!contentBytes) {
    throw new Error("Could not find content.xml inside this .odt file.");
  }
  const decoder = new TextDecoder("utf-8");
  const xml = parseXml(decoder.decode(contentBytes));

  // Parse automatic span styles (bold / italic / underline)
  const styleFlags = new Map<string, { bold?: boolean; italic?: boolean; underline?: boolean }>();
  for (const st of findAllDeep(xml, "style:style")) {
    const name = st.attrs["style:name"];
    const tp = findChild(st, "style:text-properties");
    if (!name || !tp) continue;
    styleFlags.set(name, {
      bold: tp.attrs["fo:font-weight"] === "bold",
      italic: tp.attrs["fo:font-style"] === "italic",
      underline: Boolean(
        tp.attrs["style:text-underline-style"] && tp.attrs["style:text-underline-style"] !== "none"
      ),
    });
  }

  let embeddedImgTotal = 0;

  const renderInline = async (node: XmlNode): Promise<string> => {
    let out = "";
    for (const ch of node.children) {
      if (typeof ch === "string") {
        out += escapeHtml(ch);
      } else if (ch.tag === "text:s") {
        const cnt = Math.min(20, Math.max(1, parseInt(ch.attrs["text:c"] || "1", 10) || 1));
        out += " ".repeat(cnt);
      } else if (ch.tag === "text:tab") {
        out += "&nbsp;&nbsp;&nbsp;&nbsp;";
      } else if (ch.tag === "text:line-break") {
        out += "<br/>";
      } else if (ch.tag === "text:span") {
        let inner = await renderInline(ch);
        const flags = styleFlags.get(ch.attrs["text:style-name"] || "");
        if (flags?.bold) inner = `<strong>${inner}</strong>`;
        if (flags?.italic) inner = `<em>${inner}</em>`;
        if (flags?.underline) inner = `<u>${inner}</u>`;
        out += inner;
      } else if (ch.tag === "text:a") {
        const href = ch.attrs["xlink:href"] || "";
        const inner = await renderInline(ch);
        if (inner && isSafeUrl(href)) {
          out += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
        } else {
          out += inner;
        }
      } else if (ch.tag === "draw:frame") {
        const imgNode = findAllDeep(ch, "draw:image")[0];
        const href = imgNode?.attrs["xlink:href"];
        if (href) {
          const mime = inferImageMime(href);
          const imgBytes = mime ? await readZipEntry(bytes, entries, href) : null;
          if (mime && imgBytes && embeddedImgTotal + imgBytes.byteLength <= 3_500_000) {
            embeddedImgTotal += imgBytes.byteLength;
            out += `<img src="data:${mime};base64,${bytesToBase64(imgBytes)}" alt="Document image" style="max-width:100%;border-radius:8px;border:1px solid #e6dede;margin:8px 0;"/>`;
          } else if (imgBytes) {
            warnings.push("Skipped oversized embedded image from .odt file.");
          }
        }
      } else {
        out += await renderInline(ch);
      }
    }
    return out;
  };

  // Locate the ODT body text container (<...:body> -> <...:text>)
  const findFirstByLocalName = (node: XmlNode, local: string): XmlNode | undefined => {
    for (const ch of node.children) {
      if (typeof ch === "string") continue;
      if (ch.tag === local || ch.tag.endsWith(`:${local}`)) return ch;
      const nested = findFirstByLocalName(ch, local);
      if (nested) return nested;
    }
    return undefined;
  };
  const bodyContainer = findFirstByLocalName(xml, "body");
  const bodyText = bodyContainer ? findFirstByLocalName(bodyContainer, "text") : undefined;
  if (!bodyText) {
    throw new Error("No readable text content found in this .odt file.");
  }

  const blocks: string[] = [];
  for (const ch of bodyText.children) {
    if (typeof ch === "string") continue;
    if (ch.tag === "text:h") {
      const level = Math.min(3, Math.max(1, parseInt(ch.attrs["text:outline-level"] || "1", 10) || 1));
      const inner = await renderInline(ch);
      if (inner.trim()) blocks.push(`<h${level}>${inner}</h${level}>`);
    } else if (ch.tag === "text:p") {
      const inner = await renderInline(ch);
      if (inner.trim()) blocks.push(`<p>${inner}</p>`);
    } else if (ch.tag === "text:list") {
      const items = ch.children.filter(
        (c): c is XmlNode => typeof c !== "string" && c.tag === "text:list-item"
      );
      const liHtml: string[] = [];
      for (const li of items) {
        const inner = await renderInline(li);
        if (inner.trim()) liHtml.push(`<li>${inner}</li>`);
      }
      if (liHtml.length > 0) blocks.push(`<ul>${liHtml.join("")}</ul>`);
    } else if (ch.tag === "table:table") {
      const rows = ch.children.filter(
        (c): c is XmlNode => typeof c !== "string" && c.tag === "table:table-row"
      );
      const trs: string[] = [];
      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const cells = rows[rIdx].children.filter(
          (c): c is XmlNode => typeof c !== "string" && c.tag === "table:table-cell"
        );
        const tag = rIdx === 0 && rows.length > 1 ? "th" : "td";
        const tds: string[] = [];
        for (const tc of cells) {
          const inner = await renderInline(tc);
          tds.push(`<${tag}>${inner.trim() || "&nbsp;"}</${tag}>`);
        }
        trs.push(`<tr>${tds.join("")}</tr>`);
      }
      if (trs.length > 1) {
        blocks.push(`<table><thead>${trs[0]}</thead><tbody>${trs.slice(1).join("")}</tbody></table>`);
      } else if (trs.length === 1) {
        blocks.push(`<table><tbody>${trs[0]}</tbody></table>`);
      }
    }
  }

  return blocks.join("\n") || "<p></p>";
}

/* ==================== MARKDOWN (.md) IMPORTER ==================== */

function applyMarkdownEmphasis(text: string): string {
  let s = text;
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^a-zA-Z0-9])__([^_]+)__(?![a-zA-Z0-9])/g, "$1<strong>$2</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(/(^|[^a-zA-Z0-9])_([^_]+)_(?![a-zA-Z0-9])/g, "$1<em>$2</em>");
  s = s.replace(/~~([^~]+)~~/g, "<s>$1</s>");
  return s;
}

function renderMarkdownInline(text: string): string {
  let s = escapeHtml(text);
  const tokens: string[] = [];
  const stash = (html: string): string => {
    const idx = tokens.length;
    tokens.push(html);
    return `\uE000${idx}\uE001`;
  };

  // Protect inline code spans before emphasis/links so *, _, ~~, and [] inside code stay intact
  s = s.replace(/`([^`]+)`/g, (_, code: string) => stash(`<code>${code}</code>`));

  // Process links before emphasis so underscores/asterisks inside URLs are never corrupted
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, url: string) => {
    const cleanUrl = decodeXmlEntities(url.trim());
    const formattedLabel = applyMarkdownEmphasis(label);
    if (!isSafeUrl(cleanUrl)) return stash(formattedLabel);
    return stash(
      `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer">${formattedLabel}</a>`
    );
  });

  s = applyMarkdownEmphasis(s);

  for (let idx = tokens.length - 1; idx >= 0; idx--) {
    s = s.replace(`\uE000${idx}\uE001`, () => tokens[idx]);
  }
  return s;
}

export function markdownToMoonDocHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push("<hr/>");
      i++;
      continue;
    }

    // Headings
    const hMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      const lvl = Math.min(3, hMatch[1].length);
      blocks.push(`<h${lvl}>${renderMarkdownInline(hMatch[2].trim())}</h${lvl}>`);
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(`<blockquote>${renderMarkdownInline(quoteLines.join(" "))}</blockquote>`);
      continue;
    }

    // Markdown table (| a | b | followed by | --- | --- |)
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => c.trim());
      const headers = splitRow(trimmed);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        bodyRows.push(splitRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers
        .map((h) => `<th>${renderMarkdownInline(h)}</th>`)
        .join("")}</tr></thead>`;
      const tbody = `<tbody>${bodyRows
        .map(
          (r) =>
            `<tr>${headers
              .map((_, cIdx) => `<td>${renderMarkdownInline(r[cIdx] ?? "")}</td>`)
              .join("")}</tr>`
        )
        .join("")}</tbody>`;
      blocks.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Bullet list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(
          `<li>${renderMarkdownInline(lines[i].trim().replace(/^[-*+]\s+/, ""))}</li>`
        );
        i++;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Numbered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(
          `<li>${renderMarkdownInline(lines[i].trim().replace(/^\d+[.)]\s+/, ""))}</li>`
        );
        i++;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Regular paragraph (merge consecutive non-blank plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,6}\s+|```|>|[-*+]\s+|\d+[.)]\s+|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push(`<p>${renderMarkdownInline(paraLines.join(" "))}</p>`);
    }
  }

  return blocks.join("\n") || "<p></p>";
}

/* ==================== RTF (.rtf) IMPORTER ==================== */

export function rtfToMoonDocHtml(rtf: string): string {
  const skipDestinations = new Set([
    "fonttbl",
    "colortbl",
    "stylesheet",
    "info",
    "pict",
    "header",
    "footer",
    "headerl",
    "headerr",
    "footerl",
    "footerr",
    "listtable",
    "listoverridetable",
    "fldinst",
    "mmathPr",
  ]);

  interface RtfState {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    skip: boolean;
  }

  const stack: RtfState[] = [{ bold: false, italic: false, underline: false, skip: false }];
  const paragraphs: string[] = [];
  let currentPara = "";
  let pendingText = "";
  let pendingStyle = { bold: false, italic: false, underline: false };
  let i = 0;

  const flushPending = () => {
    if (!pendingText) return;
    let chunk = escapeHtml(pendingText);
    if (pendingStyle.bold) chunk = `<strong>${chunk}</strong>`;
    if (pendingStyle.italic) chunk = `<em>${chunk}</em>`;
    if (pendingStyle.underline) chunk = `<u>${chunk}</u>`;
    currentPara += chunk;
    pendingText = "";
  };

  const appendStyled = (text: string) => {
    const st = stack[stack.length - 1];
    if (st.skip || !text) return;
    if (
      pendingText &&
      (pendingStyle.bold !== st.bold ||
        pendingStyle.italic !== st.italic ||
        pendingStyle.underline !== st.underline)
    ) {
      flushPending();
    }
    if (!pendingText) {
      pendingStyle = { bold: st.bold, italic: st.italic, underline: st.underline };
    }
    pendingText += text;
  };

  const endParagraph = () => {
    flushPending();
    paragraphs.push(currentPara);
    currentPara = "";
  };

  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === "{") {
      const top = stack[stack.length - 1];
      stack.push({ ...top });
      i++;
      continue;
    }
    if (ch === "}") {
      if (stack.length > 1) stack.pop();
      i++;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      i++;
      continue;
    }
    if (ch === "\\") {
      i++;
      if (i >= rtf.length) break;
      const next = rtf[i];
      if (next === "\\" || next === "{" || next === "}") {
        appendStyled(next);
        i++;
        continue;
      }
      if (next === "*") {
        stack[stack.length - 1].skip = true;
        i++;
        continue;
      }
      if (next === "'") {
        const hex = rtf.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          appendStyled(String.fromCharCode(parseInt(hex, 16)));
          i += 3;
          continue;
        }
      }
      if (next === "\n" || next === "\r") {
        if (!stack[stack.length - 1].skip) {
          endParagraph();
        }
        i++;
        continue;
      }

      // Control word + optional numeric param
      const wm = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i));
      if (wm) {
        const word = wm[1];
        const param = wm[2] !== undefined ? parseInt(wm[2], 10) : undefined;
        i += wm[0].length;

        const top = stack[stack.length - 1];
        if (skipDestinations.has(word)) {
          top.skip = true;
        } else if (!top.skip) {
          if (word === "par") {
            endParagraph();
          } else if (word === "line") {
            flushPending();
            currentPara += "<br/>";
          } else if (word === "tab") {
            flushPending();
            currentPara += "&nbsp;&nbsp;&nbsp;&nbsp;";
          } else if (word === "b") {
            top.bold = param !== 0;
          } else if (word === "i") {
            top.italic = param !== 0;
          } else if (word === "ul") {
            top.underline = param !== 0;
          } else if (word === "ulnone") {
            top.underline = false;
          } else if (word === "plain") {
            top.bold = false;
            top.italic = false;
            top.underline = false;
          } else if (word === "u" && param !== undefined) {
            const cp = param < 0 ? param + 65536 : param;
            if (Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff) {
              appendStyled(String.fromCodePoint(cp));
            }
            // Skip fallback ANSI character right after \uN (either a literal char like "?" or a \'hh escape)
            if (rtf[i] === "\\" && rtf[i + 1] === "'" && /^[0-9a-fA-F]{2}$/.test(rtf.slice(i + 2, i + 4))) {
              i += 4;
            } else if (rtf[i] === "?") {
              i++;
            }
          }
        }
        continue;
      }
      i++;
      continue;
    }

    appendStyled(ch);
    i++;
  }

  flushPending();
  if (currentPara.trim()) {
    paragraphs.push(currentPara);
  }

  const html = paragraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p}</p>`)
    .join("\n");

  return html || "<p></p>";
}

/* ==================== PLAIN TEXT (.txt) IMPORTER ==================== */

export function plainTextToMoonDocHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "<p></p>";
  const paras = normalized.split(/\n{2,}/);
  return paras
    .map((block) => `<p>${escapeHtml(block.trim()).replace(/\n/g, "<br/>")}</p>`)
    .join("\n");
}

/* ==================== PDF (.pdf) -> EDITABLE MOONDOC IMPORTER ==================== */

async function importPdfToMoonDocHtml(
  bytes: Uint8Array,
  warnings: string[]
): Promise<string> {
  const { buildPdfDocumentOptions, getPdfJs } = await import("./pdfjsConfig");
  const pdfjsLib = await getPdfJs();
  const task = pdfjsLib.getDocument(
    buildPdfDocumentOptions(bytes) as Parameters<typeof pdfjsLib.getDocument>[0]
  );
  const blocks: string[] = [];
  try {
  const doc = await task.promise;
  const maxPages = Math.min(doc.numPages, 80);
  if (doc.numPages > maxPages) {
    warnings.push(`Imported first ${maxPages} of ${doc.numPages} pages for smooth editing.`);
  }

  for (let p = 1; p <= maxPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();

    interface LineBucket {
      y: number;
      maxHeight: number;
      parts: Array<{ x: number; str: string }>;
    }
    const buckets: LineBucket[] = [];

    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const tr = item.transform;
      const x = tr[4];
      const y = tr[5];
      const h = Math.abs(tr[3]) || Math.abs(item.height) || 11;
      const existing = buckets.find((b) => Math.abs(b.y - y) <= Math.max(3.5, h * 0.45));
      if (existing) {
        existing.parts.push({ x, str: item.str });
        if (h > existing.maxHeight) existing.maxHeight = h;
      } else {
        buckets.push({ y, maxHeight: h, parts: [{ x, str: item.str }] });
      }
    }

    buckets.sort((a, b) => b.y - a.y);

    // Estimate median body font height to detect headings automatically
    const heights = buckets.map((b) => b.maxHeight).sort((a, b) => a - b);
    const bodyHeight = heights.length > 0 ? heights[Math.floor(heights.length * 0.5)] : 11;

    let currentPara: string[] = [];
    let prevY: number | null = null;

    const flushPara = () => {
      if (currentPara.length > 0) {
        blocks.push(`<p>${escapeHtml(currentPara.join(" ").replace(/\s+/g, " ").trim())}</p>`);
        currentPara = [];
      }
    };

    for (const bucket of buckets) {
      bucket.parts.sort((a, b) => a.x - b.x);
      const lineText = bucket.parts
        .map((part) => part.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!lineText) continue;

      const isLargeHeading = bucket.maxHeight >= bodyHeight * 1.38 && lineText.length <= 120;
      const isSubHeading =
        !isLargeHeading && bucket.maxHeight >= bodyHeight * 1.18 && lineText.length <= 120;

      if (isLargeHeading) {
        flushPara();
        blocks.push(`<h1>${escapeHtml(lineText)}</h1>`);
      } else if (isSubHeading) {
        flushPara();
        blocks.push(`<h2>${escapeHtml(lineText)}</h2>`);
      } else {
        const yGap = prevY !== null ? prevY - bucket.y : 0;
        if (prevY !== null && yGap > bodyHeight * 1.75) {
          flushPara();
        }
        currentPara.push(lineText);
      }
      prevY = bucket.y;
    }

    flushPara();
    if (p < maxPages && buckets.length > 0) {
      blocks.push("<hr/>");
    }
    try {
      page.cleanup();
    } catch {
      // ignore
    }
  }
  } finally {
    await task.destroy().catch(() => {});
  }

  if (blocks.length === 0) {
    warnings.push("This PDF appears to be scanned images without selectable text.");
    return "<p><em>No selectable text was found in this PDF. Open it in MoonPDF to view or annotate scanned pages.</em></p>";
  }
  return blocks.join("\n");
}

/* ==================== UNIFIED ENTRY POINT ==================== */

function stripDocExtension(fileName: string): string {
  const stripped = fileName.replace(/\.(docx|odt|pdf|md|markdown|html|htm|txt|rtf|doc)$/i, "").trim();
  return stripped || "Imported Document";
}

function countWordsFromHtml(html: string): number {
  const plain = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain ? plain.split(" ").length : 0;
}

export async function importDocumentFileToMoonDoc(
  file: { name: string; arrayBuffer: () => Promise<ArrayBuffer> }
): Promise<ImportedMoonDocResult> {
  const rawBuf = await file.arrayBuffer();
  const bytes = new Uint8Array(rawBuf);
  if (bytes.byteLength === 0) {
    throw new Error("The selected document file is empty.");
  }

  const lower = file.name.toLowerCase();
  const warnings: string[] = [];

  // Detect legacy binary .doc OLE2 header (D0 CF 11 E0)
  if (
    lower.endsWith(".doc") ||
    (bytes.length >= 4 &&
      bytes[0] === 0xd0 &&
      bytes[1] === 0xcf &&
      bytes[2] === 0x11 &&
      bytes[3] === 0xe0)
  ) {
    throw new Error(
      "Legacy binary .doc files cannot be read directly. Save or export as .docx, .odt, .pdf, or .rtf and import again."
    );
  }

  const isZipMagic = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  const isPdfMagic =
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46;

  let html = "";
  let formatLabel = "Document";

  if (lower.endsWith(".docx")) {
    html = await importDocxBytes(bytes, warnings);
    formatLabel = "DOCX";
  } else if (lower.endsWith(".odt")) {
    html = await importOdtBytes(bytes, warnings);
    formatLabel = "ODT";
  } else if (isZipMagic) {
    const entries = indexZipEntries(bytes);
    if (entries.has("content.xml") && !entries.has("word/document.xml")) {
      html = await importOdtBytes(bytes, warnings);
      formatLabel = "ODT";
    } else {
      html = await importDocxBytes(bytes, warnings);
      formatLabel = "DOCX";
    }
  } else if (lower.endsWith(".pdf") || isPdfMagic) {
    html = await importPdfToMoonDocHtml(bytes, warnings);
    formatLabel = "PDF";
  } else {
    const text = new TextDecoder("utf-8").decode(bytes);
    if (lower.endsWith(".rtf") || text.trimStart().startsWith("{\\rtf")) {
      html = rtfToMoonDocHtml(text);
      formatLabel = "RTF";
    } else if (
      lower.endsWith(".html") ||
      lower.endsWith(".htm") ||
      /^\s*<!doctype html|^\s*<html/i.test(text)
    ) {
      html = sanitizeMoonDocHtml(text);
      formatLabel = "HTML";
    } else if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
      html = markdownToMoonDocHtml(text);
      formatLabel = "Markdown";
    } else {
      html = plainTextToMoonDocHtml(text);
      formatLabel = "Plain Text";
    }
  }

  const cleanHtml = sanitizeMoonDocHtml(html);
  const wordCount = countWordsFromHtml(cleanHtml);

  return {
    title: stripDocExtension(file.name),
    html: cleanHtml,
    formatLabel,
    wordCount,
    warnings,
  };
}
