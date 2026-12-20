/**
 * Lightweight, zero-dependency deterministic XML & archive path utilities
 * shared by MoonSlide and MoonSheet importers (works in both browser & Node).
 */

export interface XmlNode {
  tag: string; // full lowercased tag, e.g. "p:sp" or "sheet"
  local: string; // local name without prefix, e.g. "sp" or "sheet"
  attrs: Record<string, string>; // lowercased attribute names -> decoded values
  children: Array<XmlNode | string>;
}

export function decodeXmlEntities(raw: string): string {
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

function localNameOf(tag: string): string {
  const idx = tag.indexOf(":");
  return idx >= 0 ? tag.slice(idx + 1) : tag;
}

export function parseXml(xml: string): XmlNode {
  const root: XmlNode = { tag: "#root", local: "#root", attrs: {}, children: [] };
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
      const node: XmlNode = { tag, local: localNameOf(tag), attrs, children: [] };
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

export function childElements(node: XmlNode | undefined): XmlNode[] {
  if (!node) return [];
  const out: XmlNode[] = [];
  for (const ch of node.children) {
    if (typeof ch !== "string") out.push(ch);
  }
  return out;
}

export function findChild(node: XmlNode | undefined, tagOrLocal: string): XmlNode | undefined {
  if (!node) return undefined;
  const target = tagOrLocal.toLowerCase();
  const hasPrefix = target.includes(":");
  for (const ch of node.children) {
    if (typeof ch === "string") continue;
    if (hasPrefix ? ch.tag === target : ch.local === target) return ch;
  }
  return undefined;
}

export function findChildren(node: XmlNode | undefined, tagOrLocal: string): XmlNode[] {
  if (!node) return [];
  const target = tagOrLocal.toLowerCase();
  const hasPrefix = target.includes(":");
  const out: XmlNode[] = [];
  for (const ch of node.children) {
    if (typeof ch === "string") continue;
    if (hasPrefix ? ch.tag === target : ch.local === target) out.push(ch);
  }
  return out;
}

export function findAllDeep(
  node: XmlNode | undefined,
  tagOrLocal: string,
  out: XmlNode[] = []
): XmlNode[] {
  if (!node) return out;
  const target = tagOrLocal.toLowerCase();
  const hasPrefix = target.includes(":");
  for (const ch of node.children) {
    if (typeof ch === "string") continue;
    if (hasPrefix ? ch.tag === target : ch.local === target) out.push(ch);
    findAllDeep(ch, tagOrLocal, out);
  }
  return out;
}

export function findFirstDeep(node: XmlNode | undefined, tagOrLocal: string): XmlNode | undefined {
  if (!node) return undefined;
  const target = tagOrLocal.toLowerCase();
  const hasPrefix = target.includes(":");
  for (const ch of node.children) {
    if (typeof ch === "string") continue;
    if (hasPrefix ? ch.tag === target : ch.local === target) return ch;
    const nested = findFirstDeep(ch, tagOrLocal);
    if (nested) return nested;
  }
  return undefined;
}

export function getNodeText(node: XmlNode | undefined): string {
  if (!node) return "";
  let out = "";
  for (const ch of node.children) {
    if (typeof ch === "string") out += ch;
    else out += getNodeText(ch);
  }
  return out;
}

export function getAttr(node: XmlNode | undefined, ...names: string[]): string | undefined {
  if (!node) return undefined;
  for (const name of names) {
    const key = name.toLowerCase();
    if (node.attrs[key] !== undefined) return node.attrs[key];
  }
  return undefined;
}

/** Resolve a relative OOXML relationship target like "../media/image1.png" against a part path like "ppt/slides/slide1.xml". */
export function resolveZipRelativePath(basePartPath: string, target: string): string {
  const cleanTarget = target.replace(/\\/g, "/").trim();
  const isRootRelative = cleanTarget.startsWith("/");
  const baseParts = isRootRelative
    ? []
    : basePartPath.replace(/\\/g, "/").split("/").slice(0, -1);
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

/** Compute the OOXML .rels file path for a part like "ppt/slides/slide1.xml" -> "ppt/slides/_rels/slide1.xml.rels". */
export function relsPathForPart(partPath: string): string {
  const norm = partPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const slash = norm.lastIndexOf("/");
  if (slash < 0) return `_rels/${norm}.rels`;
  const dir = norm.slice(0, slash);
  const file = norm.slice(slash + 1);
  return `${dir}/_rels/${file}.rels`;
}

export function inferSafeImageMime(path: string): string | null {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  return null;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function isOle2BinaryMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

export function isZipMagic(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

export function isPdfMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  );
}
