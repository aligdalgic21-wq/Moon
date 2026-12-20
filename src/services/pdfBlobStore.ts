const DB_NAME = "moon_workspace_blobs_v1";
const DB_VERSION = 2;
const STORE_NAME = "pdf_binaries";
const THUMB_STORE_NAME = "pdf_thumbnails";
const MIRROR_CACHE_NAME = "moon-pdf-binaries-v1";
const MIRROR_URL_PREFIX = "/__moon_pdf_blob__/";

export interface PdfCoverThumb {
  dataUrl: string;
  width: number;
  height: number;
  isBlank: boolean;
  versionKey: string;
  numPages?: number;
}

const MAX_MEMORY_CACHE_BYTES = 64 * 1024 * 1024;
const MAX_THUMB_CACHE_ENTRIES = 120;

const memoryCache = new Map<string, Uint8Array>();
let memoryCacheBytes = 0;
const thumbMemoryCache = new Map<string, PdfCoverThumb>();
const keyMutationRev = new Map<string, number>();
let globalClearRev = 0;
let persistenceRequested = false;
let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function bumpKeyRev(key: string): number {
  const next = (keyMutationRev.get(key) ?? 0) + 1;
  keyMutationRev.set(key, next);
  return next;
}

function getKeyRev(key: string): number {
  return keyMutationRev.get(key) ?? 0;
}

function setMemoryCacheEntry(key: string, copy: Uint8Array): void {
  const existing = memoryCache.get(key);
  if (existing) {
    memoryCacheBytes = Math.max(0, memoryCacheBytes - existing.byteLength);
    memoryCache.delete(key);
  }
  if (copy.byteLength > MAX_MEMORY_CACHE_BYTES) {
    // Still keep the single active large PDF cached while evicting older entries
    memoryCache.clear();
    memoryCacheBytes = 0;
    memoryCache.set(key, copy);
    memoryCacheBytes = copy.byteLength;
    return;
  }
  while (memoryCacheBytes + copy.byteLength > MAX_MEMORY_CACHE_BYTES && memoryCache.size > 0) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldest = memoryCache.get(oldestKey);
    memoryCache.delete(oldestKey);
    if (oldest) {
      memoryCacheBytes = Math.max(0, memoryCacheBytes - oldest.byteLength);
    }
  }
  memoryCache.set(key, copy);
  memoryCacheBytes += copy.byteLength;
}

function deleteMemoryCacheEntry(key: string): void {
  const existing = memoryCache.get(key);
  if (existing) {
    memoryCacheBytes = Math.max(0, memoryCacheBytes - existing.byteLength);
    memoryCache.delete(key);
  }
}

function setThumbMemoryCacheEntry(key: string, thumb: PdfCoverThumb): void {
  if (thumbMemoryCache.has(key)) {
    thumbMemoryCache.delete(key);
  }
  while (thumbMemoryCache.size >= MAX_THUMB_CACHE_ENTRIES) {
    const oldestKey = thumbMemoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    thumbMemoryCache.delete(oldestKey);
  }
  thumbMemoryCache.set(key, thumb);
}

function requestPersistentStorageOnce(): void {
  if (persistenceRequested) return;
  persistenceRequested = true;
  try {
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }
  } catch {
    // ignore
  }
}

function mirrorUrlFor(key: string): string {
  return `${MIRROR_URL_PREFIX}${encodeURIComponent(key)}`;
}

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

async function normalizeStoredBytes(res: unknown): Promise<Uint8Array | null> {
  if (res instanceof Uint8Array) {
    return res.byteLength > 0 ? new Uint8Array(res) : null;
  }
  if (res instanceof ArrayBuffer) {
    return res.byteLength > 0 ? new Uint8Array(res) : null;
  }
  if (ArrayBuffer.isView(res)) {
    if (res.byteLength === 0) return null;
    const view = new Uint8Array(res.buffer, res.byteOffset, res.byteLength);
    return new Uint8Array(view);
  }
  if (typeof Blob !== "undefined" && res instanceof Blob) {
    if (res.size === 0) return null;
    const ab = await res.arrayBuffer();
    return ab.byteLength > 0 ? new Uint8Array(ab) : null;
  }
  return null;
}

function resetBlobDb(): void {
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

function openBlobDb(): Promise<IDBDatabase | null> {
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
        if (!db.objectStoreNames.contains(THUMB_STORE_NAME)) {
          db.createObjectStore(THUMB_STORE_NAME);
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

/**
 * Run an IndexedDB operation with 1 automatic connection-reset retry.
 * Recovers cleanly from iOS/iPadOS Safari terminating idle IDB connections after backgrounding.
 */
async function withBlobDbRetry<T>(
  op: (db: IDBDatabase) => Promise<T>,
  fallback: T
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const db = await openBlobDb();
    if (!db) {
      if (attempt === 0) {
        resetBlobDb();
        await new Promise((r) => setTimeout(r, 60));
        continue;
      }
      return fallback;
    }
    try {
      return await op(db);
    } catch {
      resetBlobDb();
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 60));
      }
    }
  }
  return fallback;
}

async function saveToCacheMirror(key: string, bytes: Uint8Array): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    const cache = await caches.open(MIRROR_CACHE_NAME);
    const body = toExactArrayBuffer(bytes);
    const res = new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "X-Moon-Blob-Bytes": String(bytes.byteLength),
      },
    });
    await cache.put(mirrorUrlFor(key), res);
    return true;
  } catch {
    return false;
  }
}

async function loadFromCacheMirror(key: string): Promise<Uint8Array | null> {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(MIRROR_CACHE_NAME);
    const res = await cache.match(mirrorUrlFor(key));
    if (!res) return null;
    const ab = await res.arrayBuffer();
    if (!ab || ab.byteLength === 0) return null;
    return new Uint8Array(ab);
  } catch {
    return null;
  }
}

async function deleteFromCacheMirror(key: string): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open(MIRROR_CACHE_NAME);
    await cache.delete(mirrorUrlFor(key));
  } catch {
    // ignore
  }
}

async function saveToIndexedDb(key: string, bytes: Uint8Array): Promise<boolean> {
  const payload = toExactArrayBuffer(bytes);
  return withBlobDbRetry(
    (db) =>
      new Promise<boolean>((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).put(payload, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error || new Error("IDB write error"));
          tx.onabort = () => reject(tx.error || new Error("IDB write abort"));
        } catch (err) {
          reject(err);
        }
      }),
    false
  );
}

async function loadFromIndexedDb(key: string): Promise<Uint8Array | null> {
  return withBlobDbRetry(
    (db) =>
      new Promise<Uint8Array | null>((resolve, reject) => {
        try {
          const tx = db.transaction(STORE_NAME, "readonly");
          const req = tx.objectStore(STORE_NAME).get(key);
          req.onsuccess = () => {
            void normalizeStoredBytes(req.result).then(resolve, () => resolve(null));
          };
          req.onerror = () => reject(req.error || new Error("IDB read error"));
          tx.onabort = () => reject(tx.error || new Error("IDB read abort"));
        } catch (err) {
          reject(err);
        }
      }),
    null
  );
}

export async function savePdfBinary(key: string, bytes: Uint8Array): Promise<boolean> {
  if (!key || !bytes || bytes.byteLength === 0) return false;
  requestPersistentStorageOnce();
  bumpKeyRev(key);
  // Always keep a clean independent copy in memory so PDF.js worker buffer transfers never detach it
  const copy = new Uint8Array(bytes);
  setMemoryCacheEntry(key, copy);

  // Dual persistence: IndexedDB primary + Cache Storage mirror for offline/Safari resilience
  const [idbOk, cacheOk] = await Promise.all([
    saveToIndexedDb(key, copy),
    saveToCacheMirror(key, copy),
  ]);
  return idbOk || cacheOk;
}

export async function loadPdfBinary(key: string): Promise<Uint8Array | null> {
  if (!key) return null;
  const cached = memoryCache.get(key);
  if (cached && cached.byteLength > 0) {
    // Refresh LRU recency
    memoryCache.delete(key);
    memoryCache.set(key, cached);
    return new Uint8Array(cached);
  }

  const startKeyRev = getKeyRev(key);
  const startClearRev = globalClearRev;

  // 1. Primary: IndexedDB (with automatic stale-connection reconnect retry)
  const fromIdb = await loadFromIndexedDb(key);
  if (fromIdb && fromIdb.byteLength > 0) {
    if (getKeyRev(key) !== startKeyRev || globalClearRev !== startClearRev) {
      return null;
    }
    const copy = new Uint8Array(fromIdb);
    setMemoryCacheEntry(key, copy);
    // Quietly ensure Cache Storage mirror exists as secondary offline backup
    void saveToCacheMirror(key, copy);
    return new Uint8Array(copy);
  }

  // 2. Fallback: Cache Storage mirror (self-heals IndexedDB automatically when recovered)
  const fromMirror = await loadFromCacheMirror(key);
  if (fromMirror && fromMirror.byteLength > 0) {
    if (getKeyRev(key) !== startKeyRev || globalClearRev !== startClearRev) {
      return null;
    }
    const copy = new Uint8Array(fromMirror);
    setMemoryCacheEntry(key, copy);
    void saveToIndexedDb(key, copy);
    return new Uint8Array(copy);
  }

  return null;
}

export function getCachedPdfCoverThumb(key: string): PdfCoverThumb | null {
  return thumbMemoryCache.get(key) ?? null;
}

export async function savePdfCoverThumb(key: string, thumb: PdfCoverThumb): Promise<void> {
  setThumbMemoryCacheEntry(key, thumb);

  await withBlobDbRetry(
    (db) => {
      if (!db.objectStoreNames.contains(THUMB_STORE_NAME)) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        try {
          const tx = db.transaction(THUMB_STORE_NAME, "readwrite");
          tx.objectStore(THUMB_STORE_NAME).put(thumb, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error("IDB thumb write error"));
          tx.onabort = () => reject(tx.error || new Error("IDB thumb write abort"));
        } catch (err) {
          reject(err);
        }
      });
    },
    undefined
  );
}

export async function loadPdfCoverThumb(key: string): Promise<PdfCoverThumb | null> {
  const cached = thumbMemoryCache.get(key);
  if (cached) return cached;

  const startKeyRev = getKeyRev(key);
  const startClearRev = globalClearRev;

  const loaded = await withBlobDbRetry<PdfCoverThumb | null>(
    (db) => {
      if (!db.objectStoreNames.contains(THUMB_STORE_NAME)) return Promise.resolve(null);
      return new Promise<PdfCoverThumb | null>((resolve, reject) => {
        try {
          const tx = db.transaction(THUMB_STORE_NAME, "readonly");
          const req = tx.objectStore(THUMB_STORE_NAME).get(key);
          req.onsuccess = () => {
            const res = req.result as PdfCoverThumb | undefined;
            if (res && typeof res.versionKey === "string") {
              resolve(res);
            } else {
              resolve(null);
            }
          };
          req.onerror = () => reject(req.error || new Error("IDB thumb read error"));
          tx.onabort = () => reject(tx.error || new Error("IDB thumb read abort"));
        } catch (err) {
          reject(err);
        }
      });
    },
    null
  );

  if (loaded && getKeyRev(key) === startKeyRev && globalClearRev === startClearRev) {
    setThumbMemoryCacheEntry(key, loaded);
    return loaded;
  }
  return null;
}

export async function deletePdfBinary(key: string): Promise<void> {
  bumpKeyRev(key);
  deleteMemoryCacheEntry(key);
  thumbMemoryCache.delete(key);

  await Promise.all([
    deleteFromCacheMirror(key),
    withBlobDbRetry(
      (db) =>
        new Promise<void>((resolve, reject) => {
          try {
            const stores = db.objectStoreNames.contains(THUMB_STORE_NAME)
              ? [STORE_NAME, THUMB_STORE_NAME]
              : [STORE_NAME];
            const tx = db.transaction(stores, "readwrite");
            tx.objectStore(STORE_NAME).delete(key);
            if (db.objectStoreNames.contains(THUMB_STORE_NAME)) {
              tx.objectStore(THUMB_STORE_NAME).delete(key);
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error("IDB delete error"));
            tx.onabort = () => reject(tx.error || new Error("IDB delete abort"));
          } catch (err) {
            reject(err);
          }
        }),
      undefined
    ),
  ]);
}

export async function clearAllPdfBinaries(): Promise<void> {
  globalClearRev += 1;
  memoryCache.clear();
  memoryCacheBytes = 0;
  thumbMemoryCache.clear();

  await Promise.all([
    typeof caches !== "undefined" ? caches.delete(MIRROR_CACHE_NAME).catch(() => false) : false,
    withBlobDbRetry(
      (db) =>
        new Promise<void>((resolve, reject) => {
          try {
            const stores = db.objectStoreNames.contains(THUMB_STORE_NAME)
              ? [STORE_NAME, THUMB_STORE_NAME]
              : [STORE_NAME];
            const tx = db.transaction(stores, "readwrite");
            tx.objectStore(STORE_NAME).clear();
            if (db.objectStoreNames.contains(THUMB_STORE_NAME)) {
              tx.objectStore(THUMB_STORE_NAME).clear();
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error("IDB clear error"));
            tx.onabort = () => reject(tx.error || new Error("IDB clear abort"));
          } catch (err) {
            reject(err);
          }
        }),
      undefined
    ),
  ]);
}
