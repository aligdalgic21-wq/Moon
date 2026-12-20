import type { MoonLatexProjectFile } from "../types/workspace";
import { base64ToUint8, uint8ToBase64 } from "../utils/samplePdf";
import { buildPdfDocumentOptions, getPdfJs, hasValidPdfHeader } from "../utils/pdfjsConfig";

const DB_NAME = "moon_latex_assets_v1";
const DB_VERSION = 1;
const STORE_NAME = "assets";

/** Maximum inline dataUrl string length stored in localStorage alongside IndexedDB */
export const LATEX_INLINE_DATAURL_MAX_CHARS = 120_000;

export interface StoredLatexAssetRecord {
  bytes: Uint8Array;
  mimeType: string;
  previewDataUrl?: string;
  width?: number;
  height?: number;
  pageCount?: number;
}

interface RawIdbAssetRecord {
  bytes?: ArrayBuffer | Uint8Array;
  mimeType?: string;
  previewDataUrl?: string;
  width?: number;
  height?: number;
  pageCount?: number;
}

const recordMemoryCache = new Map<string, StoredLatexAssetRecord>();
const urlMemoryCache = new Map<string, string>();
let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

function resetAssetDb(): void {
  const prev = cachedDbPromise;
  cachedDbPromise = null;
  if (prev) {
    void prev.then((db) => {
      try {
        db?.close();
      } catch {
        // ignore
      }
    });
  }
}

function openAssetDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;

  let syncFailed = false;
  let openPromise!: Promise<IDBDatabase | null>;
  openPromise = new Promise<IDBDatabase | null>((resolve) => {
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
        if (cachedDbPromise !== openPromise) {
          try {
            db.close();
          } catch {
            // ignore
          }
          resolve(null);
          return;
        }
        db.onversionchange = () => {
          if (cachedDbPromise === openPromise) cachedDbPromise = null;
          try {
            db.close();
          } catch {
            // ignore
          }
        };
        db.onclose = () => {
          if (cachedDbPromise === openPromise) cachedDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        if (cachedDbPromise === openPromise) cachedDbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        if (cachedDbPromise === openPromise) cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      syncFailed = true;
      resolve(null);
    }
  });

  if (!syncFailed) {
    cachedDbPromise = openPromise;
  }
  return openPromise;
}

async function withAssetDbRetry<T>(
  op: (db: IDBDatabase) => Promise<T>,
  fallback: T
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const db = await openAssetDb();
    if (!db) {
      if (attempt === 0) {
        resetAssetDb();
        await new Promise((r) => setTimeout(r, 50));
        continue;
      }
      return fallback;
    }
    try {
      return await op(db);
    } catch {
      resetAssetDb();
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 50));
      }
    }
  }
  return fallback;
}

export function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  const safeMime = (mimeType || "application/octet-stream").split(";")[0].trim();
  return `data:${safeMime};base64,${uint8ToBase64(bytes)}`;
}

export function dataUrlToBytes(
  dataUrl: string
): { bytes: Uint8Array; mimeType: string } | null {
  if (!dataUrl || !dataUrl.startsWith("data:")) return null;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const isBase64 = /;base64$/i.test(header);
  const mimeType = header.replace(/;base64$/i, "").split(";")[0].trim() || "application/octet-stream";
  try {
    if (isBase64) {
      return { bytes: base64ToUint8(payload), mimeType };
    }
    const decoded = decodeURIComponent(payload);
    return { bytes: new TextEncoder().encode(decoded), mimeType };
  } catch {
    return null;
  }
}

export function sanitizeSvgText(svgText: string): string {
  return (svgText || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, "");
}

export function svgTextToSafeDataUrl(svgText: string): string {
  const clean = sanitizeSvgText(svgText);
  const bytes = new TextEncoder().encode(clean);
  return `data:image/svg+xml;base64,${uint8ToBase64(bytes)}`;
}

export function isSafeDisplayImageDataUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  return /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=\s]+$/i.test(
    url.trim()
  );
}

export function measureImageDataUrl(
  dataUrl: string
): Promise<{ width: number; height: number } | null> {
  if (typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function renderPdfFirstPagePreview(
  bytes: Uint8Array
): Promise<{ dataUrl: string; width: number; height: number; pageCount: number } | null> {
  if (typeof document === "undefined" || !hasValidPdfHeader(bytes)) return null;
  let doc: { numPages: number; getPage: (n: number) => Promise<unknown>; destroy: () => Promise<void> } | null = null;
  try {
    const pdfjs = await getPdfJs();
    const task = pdfjs.getDocument(buildPdfDocumentOptions(bytes) as never);
    doc = (await task.promise) as unknown as {
      numPages: number;
      getPage: (n: number) => Promise<unknown>;
      destroy: () => Promise<void>;
    };
    const pageCount = doc.numPages || 1;
    const page = (await doc.getPage(1)) as {
      getViewport: (opts: { scale: number }) => { width: number; height: number };
      render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => {
        promise: Promise<void>;
      };
    };
    const baseViewport = page.getViewport({ scale: 1 });
    const targetMaxDim = 1100;
    const scale = Math.min(2, Math.max(0.8, targetMaxDim / Math.max(baseViewport.width, baseViewport.height, 1)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL("image/png");
    return {
      dataUrl,
      width: Math.round(baseViewport.width),
      height: Math.round(baseViewport.height),
      pageCount,
    };
  } catch {
    return null;
  } finally {
    if (doc) {
      try {
        await doc.destroy();
      } catch {
        // ignore
      }
    }
  }
}

export async function saveLatexAsset(
  key: string,
  bytes: Uint8Array,
  mimeType: string,
  meta?: { previewDataUrl?: string; width?: number; height?: number; pageCount?: number }
): Promise<boolean> {
  if (!key || !bytes) return false;
  const copy = new Uint8Array(bytes);
  const safeMime = mimeType || "application/octet-stream";
  const record: StoredLatexAssetRecord = {
    bytes: copy,
    mimeType: safeMime,
    previewDataUrl: meta?.previewDataUrl,
    width: meta?.width,
    height: meta?.height,
    pageCount: meta?.pageCount,
  };
  recordMemoryCache.set(key, record);

  const displayUrl =
    meta?.previewDataUrl ||
    (safeMime.startsWith("image/") ? bytesToDataUrl(copy, safeMime) : undefined);
  if (displayUrl && isSafeDisplayImageDataUrl(displayUrl)) {
    urlMemoryCache.set(key, displayUrl);
  }

  const storedPayload: RawIdbAssetRecord = {
    bytes: toExactArrayBuffer(copy),
    mimeType: safeMime,
    ...(meta?.previewDataUrl ? { previewDataUrl: meta.previewDataUrl } : {}),
    ...(meta?.width ? { width: meta.width } : {}),
    ...(meta?.height ? { height: meta.height } : {}),
    ...(meta?.pageCount ? { pageCount: meta.pageCount } : {}),
  };

  return withAssetDbRetry(
    (db) =>
      new Promise<boolean>((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).put(storedPayload, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error || new Error("IDB asset write error"));
          tx.onabort = () => reject(tx.error || new Error("IDB asset write abort"));
        } catch (err) {
          reject(err);
        }
      }),
    false
  );
}

export async function loadLatexAssetRecord(
  key: string
): Promise<StoredLatexAssetRecord | null> {
  if (!key) return null;
  const cached = recordMemoryCache.get(key);
  if (cached) {
    return {
      ...cached,
      bytes: new Uint8Array(cached.bytes),
    };
  }

  const raw = await withAssetDbRetry<RawIdbAssetRecord | null>(
    (db) =>
      new Promise<RawIdbAssetRecord | null>((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_NAME, "readonly");
          const req = tx.objectStore(STORE_NAME).get(key);
          req.onsuccess = () => {
            resolve((req.result as RawIdbAssetRecord | undefined) ?? null);
          };
          req.onerror = () => reject(req.error || new Error("IDB asset read error"));
          tx.onabort = () => reject(tx.error || new Error("IDB asset read abort"));
        } catch (err) {
          reject(err);
        }
      }),
    null
  );

  if (!raw || !raw.bytes) return null;
  const bytes =
    raw.bytes instanceof Uint8Array
      ? new Uint8Array(raw.bytes)
      : new Uint8Array(raw.bytes);
  const mimeType = raw.mimeType || "application/octet-stream";
  const record: StoredLatexAssetRecord = {
    bytes,
    mimeType,
    previewDataUrl: raw.previewDataUrl,
    width: raw.width,
    height: raw.height,
    pageCount: raw.pageCount,
  };
  recordMemoryCache.set(key, record);
  const displayUrl =
    raw.previewDataUrl ||
    (mimeType.startsWith("image/") ? bytesToDataUrl(bytes, mimeType) : undefined);
  if (displayUrl && isSafeDisplayImageDataUrl(displayUrl)) {
    urlMemoryCache.set(key, displayUrl);
  }
  return { ...record, bytes: new Uint8Array(bytes) };
}

export async function loadLatexAssetBytes(
  key: string
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const rec = await loadLatexAssetRecord(key);
  if (!rec) return null;
  return { bytes: rec.bytes, mimeType: rec.mimeType };
}

export async function loadLatexAssetDisplayUrl(
  file: MoonLatexProjectFile
): Promise<string | null> {
  // SVG text file: always derive a safe sanitized data URL from latest textContent
  if (
    file.path.toLowerCase().endsWith(".svg") &&
    typeof file.textContent === "string" &&
    file.textContent.trim().length > 0
  ) {
    return svgTextToSafeDataUrl(file.textContent);
  }
  if (file.dataUrl && isSafeDisplayImageDataUrl(file.dataUrl)) {
    if (file.blobKey) urlMemoryCache.set(file.blobKey, file.dataUrl);
    return file.dataUrl;
  }
  if (file.blobKey) {
    const cached = urlMemoryCache.get(file.blobKey);
    if (cached) return cached;
    const rec = await loadLatexAssetRecord(file.blobKey);
    if (rec) {
      if (rec.previewDataUrl && isSafeDisplayImageDataUrl(rec.previewDataUrl)) {
        urlMemoryCache.set(file.blobKey, rec.previewDataUrl);
        return rec.previewDataUrl;
      }
      if (rec.mimeType.startsWith("image/")) {
        const url =
          rec.mimeType === "image/svg+xml"
            ? svgTextToSafeDataUrl(new TextDecoder().decode(rec.bytes))
            : bytesToDataUrl(rec.bytes, rec.mimeType);
        if (isSafeDisplayImageDataUrl(url)) {
          urlMemoryCache.set(file.blobKey, url);
          return url;
        }
      }
      if (file.kind === "pdf") {
        const rendered = await renderPdfFirstPagePreview(rec.bytes);
        if (rendered?.dataUrl) {
          urlMemoryCache.set(file.blobKey, rendered.dataUrl);
          void saveLatexAsset(file.blobKey, rec.bytes, rec.mimeType, {
            previewDataUrl: rendered.dataUrl,
            width: rendered.width,
            height: rendered.height,
            pageCount: rendered.pageCount,
          });
          return rendered.dataUrl;
        }
      }
    }
  }
  return null;
}

export function getCachedLatexAssetUrl(key: string): string | null {
  return urlMemoryCache.get(key) ?? null;
}

export async function hydrateLatexProjectAssets(
  files: MoonLatexProjectFile[] | undefined
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!files || files.length === 0) return out;
  await Promise.all(
    files.map(async (f) => {
      if (f.kind !== "image" && f.kind !== "pdf") return;
      const url = await loadLatexAssetDisplayUrl(f);
      if (url) {
        out[f.id] = url;
        if (f.blobKey) out[f.blobKey] = url;
      }
    })
  );
  return out;
}

export async function cloneLatexAsset(
  sourceKey: string,
  targetKey: string
): Promise<boolean> {
  const rec = await loadLatexAssetRecord(sourceKey);
  if (!rec) return false;
  return saveLatexAsset(targetKey, rec.bytes, rec.mimeType, {
    previewDataUrl: rec.previewDataUrl,
    width: rec.width,
    height: rec.height,
    pageCount: rec.pageCount,
  });
}

export async function deleteLatexAsset(key: string): Promise<void> {
  if (!key) return;
  recordMemoryCache.delete(key);
  urlMemoryCache.delete(key);
  await withAssetDbRetry(
    (db) =>
      new Promise<void>((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error("IDB asset delete error"));
          tx.onabort = () => reject(tx.error || new Error("IDB asset delete abort"));
        } catch (err) {
          reject(err);
        }
      }),
    undefined
  );
}

export async function clearAllLatexAssets(): Promise<void> {
  recordMemoryCache.clear();
  urlMemoryCache.clear();
  await withAssetDbRetry(
    (db) =>
      new Promise<void>((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error("IDB asset clear error"));
          tx.onabort = () => reject(tx.error || new Error("IDB asset clear abort"));
        } catch (err) {
          reject(err);
        }
      }),
    undefined
  );
}
