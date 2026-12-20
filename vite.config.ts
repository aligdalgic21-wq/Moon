import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import netlify from "@netlify/vite-plugin";
import { cloudflare } from "@cloudflare/vite-plugin";

const runtimeEnv =
  (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env ?? {};

const isCloudflare =
  runtimeEnv.CLOUDFLARE_CF_AUTH === "true" ||
  runtimeEnv.CLOUDFLARE_VITE_FORCE_BUILD_OUTPUT === "true" ||
  runtimeEnv.CLOUDFLARE_BUILD === "true";

function fnv1aHex(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

interface MinimalFs {
  existsSync: (p: string) => boolean;
  statSync: (p: string) => { isFile: () => boolean; size: number };
  readdirSync: (p: string) => string[];
  readFileSync: (p: string) => Uint8Array;
  mkdirSync: (p: string, opts?: { recursive?: boolean }) => void;
  copyFileSync: (src: string, dest: string) => void;
}
interface MinimalPath {
  resolve: (...parts: string[]) => string;
  join: (...parts: string[]) => string;
  extname: (p: string) => string;
  sep: string;
}

async function loadNodeModules(): Promise<{ fs: MinimalFs; path: MinimalPath }> {
  const fsId: string = "node:fs";
  const pathId: string = "node:path";
  const [fs, path] = await Promise.all([
    import(/* @vite-ignore */ fsId),
    import(/* @vite-ignore */ pathId),
  ]);
  return { fs: fs as MinimalFs, path: path as MinimalPath };
}

const PDFJS_SUBDIRS = ["cmaps", "standard_fonts", "wasm", "iccs"] as const;

const PRIORITY_CMAP_FILES = new Set([
  "Identity-H.bcmap",
  "Identity-V.bcmap",
  "Adobe-CNS1-UCS2.bcmap",
  "Adobe-GB1-UCS2.bcmap",
  "Adobe-Japan1-UCS2.bcmap",
  "Adobe-Korea1-UCS2.bcmap",
  "UniJIS-UTF16-H.bcmap",
  "UniJIS-UTF16-V.bcmap",
  "UniGB-UTF16-H.bcmap",
  "UniCNS-UTF16-H.bcmap",
  "UniKS-UTF16-H.bcmap",
  "78-EUC-H.bcmap",
  "90ms-RKSJ-H.bcmap",
  "GBK-EUC-H.bcmap",
  "KSC-EUC-H.bcmap",
  "ETen-B5-H.bcmap",
]);

async function collectPdfJsRuntimeUrls(): Promise<{
  essentialUrls: string[];
  extraUrls: string[];
  fingerprint: string;
}> {
  const { fs, path } = await loadNodeModules();
  const baseDir = path.resolve("node_modules", "pdfjs-dist");
  const essentialUrls: string[] = [];
  const extraUrls: string[] = [];
  const sigParts: string[] = [];

  for (const dir of PDFJS_SUBDIRS) {
    const srcDir = path.join(baseDir, dir);
    if (!fs.existsSync(srcDir)) continue;
    const names = [...fs.readdirSync(srcDir)].sort();
    for (const name of names) {
      if (name.startsWith("LICENSE")) continue;
      const full = path.join(srcDir, name);
      const stat = fs.statSync(full);
      if (!stat.isFile()) continue;
      const url = `/pdfjs/${dir}/${name}`;
      sigParts.push(`${url}:${stat.size}`);

      if (dir === "standard_fonts" || dir === "iccs") {
        essentialUrls.push(url);
      } else if (dir === "wasm") {
        // isEvalSupported is false, so quickjs-eval is optional; keep image/color decoders essential
        if (name.startsWith("quickjs-eval")) {
          extraUrls.push(url);
        } else {
          essentialUrls.push(url);
        }
      } else if (dir === "cmaps") {
        if (PRIORITY_CMAP_FILES.has(name)) {
          essentialUrls.push(url);
        } else {
          extraUrls.push(url);
        }
      }
    }
  }

  return {
    essentialUrls,
    extraUrls,
    fingerprint: fnv1aHex(sigParts.join("|")),
  };
}

function moonPdfJsAssetsPlugin(): Plugin {
  const mimeByExt: Record<string, string> = {
    ".wasm": "application/wasm",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".bcmap": "application/octet-stream",
    ".pfb": "application/octet-stream",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".icc": "application/vnd.iccprofile",
  };

  return {
    name: "moon-pdfjs-assets",
    async configureServer(server) {
      const { fs, path } = await loadNodeModules();
      const baseDir = path.resolve("node_modules", "pdfjs-dist");
      server.middlewares.use("/pdfjs/", (req, res, next) => {
        const reqUrl = (req as { url?: string }).url || "";
        const rawUrl = reqUrl.split("?")[0].replace(/^\/+/, "");
        const segments = rawUrl.split("/").filter(Boolean);
        if (
          segments.length !== 2 ||
          !(PDFJS_SUBDIRS as readonly string[]).includes(segments[0]) ||
          segments[1].includes("..")
        ) {
          next();
          return;
        }
        const filePath = path.resolve(baseDir, segments[0], segments[1]);
        if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
          next();
          return;
        }
        try {
          if (!fs.statSync(filePath).isFile()) {
            next();
            return;
          }
          const ext = path.extname(filePath).toLowerCase();
          const httpRes = res as unknown as {
            setHeader: (name: string, value: string) => void;
            end: (data: Uint8Array) => void;
          };
          httpRes.setHeader("Content-Type", mimeByExt[ext] || "application/octet-stream");
          httpRes.setHeader("Cache-Control", "public, max-age=604800");
          httpRes.end(fs.readFileSync(filePath));
        } catch {
          next();
        }
      });
    },
    async writeBundle(options, bundle) {
      if (!bundle["index.html"]) return;
      const { fs, path } = await loadNodeModules();
      const baseDir = path.resolve("node_modules", "pdfjs-dist");
      const outDir = options.dir || path.resolve("dist");
      for (const dir of PDFJS_SUBDIRS) {
        const srcDir = path.join(baseDir, dir);
        if (!fs.existsSync(srcDir)) continue;
        const destDir = path.join(outDir, "pdfjs", dir);
        fs.mkdirSync(destDir, { recursive: true });
        for (const name of fs.readdirSync(srcDir)) {
          if (name.startsWith("LICENSE")) continue;
          const full = path.join(srcDir, name);
          if (!fs.statSync(full).isFile()) continue;
          fs.copyFileSync(full, path.join(destDir, name));
        }
      }
    },
  };
}

function moonOfflineServiceWorkerPlugin(): Plugin {
  return {
    name: "moon-offline-sw",
    apply: "build",
    enforce: "post",
    generateBundle: {
      order: "post",
      async handler(_options, bundle) {
        // Only emit sw.js on the client asset bundle (skip SSR/worker bundles)
        if (!bundle["index.html"]) return;

        const emittedUrls = Object.keys(bundle)
          .filter(
            (name) =>
              !name.endsWith(".map") &&
              name !== "sw.js" &&
              name !== "index.html" &&
              name !== "_headers" &&
              name !== "_redirects" &&
              !name.startsWith("pdfjs/")
          )
          .map((name) => `/${name.replace(/^\/+/, "")}`);

        const staticUrls = [
          "/",
          "/favicon.svg",
          "/manifest.webmanifest",
          "/icon-192.png",
          "/icon-512.png",
          "/apple-touch-icon.png",
        ];

        const criticalShellUrls = Array.from(new Set([...staticUrls, ...emittedUrls])).sort();
        const pdfjsAssets = await collectPdfJsRuntimeUrls();

        const indexItem = bundle["index.html"];
        const indexContent =
          indexItem && "source" in indexItem && typeof indexItem.source === "string"
            ? indexItem.source
            : "";
        const versionHash = fnv1aHex(
          `${criticalShellUrls.join("|")}::${indexContent}::${pdfjsAssets.fingerprint}`
        );
        const buildStamp = Date.now().toString(36).padStart(9, "0");
        const cacheName = `moon-offline-${buildStamp}-${versionHash}`;
        const pdfjsCacheName = `moon-pdfjs-${pdfjsAssets.fingerprint}`;

        const swSource = `/* Auto-generated Moon Offline-First Service Worker (${cacheName}) */
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PDFJS_CACHE = ${JSON.stringify(pdfjsCacheName)};
const FONT_CACHE = "moon-fonts-v1";
const CRITICAL_SHELL_URLS = ${JSON.stringify(criticalShellUrls, null, 2)};
const PDFJS_ESSENTIAL_URLS = ${JSON.stringify(pdfjsAssets.essentialUrls, null, 2)};
const PDFJS_EXTRA_URLS = ${JSON.stringify(pdfjsAssets.extraUrls, null, 2)};

/**
 * Safari/WebKit rejects Service Worker navigation responses whose redirected flag is true
 * (e.g., Cloudflare Assets redirecting /index.html -> /). Rebuilding the Response guarantees
 * redirected === false across all hosts and browsers.
 */
async function cleanResponse(res) {
  if (!res || !res.redirected || res.type === "opaqueredirect" || res.status < 200 || res.status > 599) {
    return res;
  }
  const nullBody = res.status === 204 || res.status === 205 || res.status === 304;
  const body = nullBody ? null : await res.arrayBuffer();
  const headers = new Headers(res.headers);
  headers.delete("location");
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

async function fetchClean(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(new Request(url, { cache: "reload", redirect: "follow" }), {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res || !res.ok) {
      throw new Error("Precache failed for " + url + " (" + (res ? res.status : "no response") + ")");
    }
    return await cleanResponse(res);
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function cacheUrlsInBatches(cache, urls, batchSize) {
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (existing) return;
          const res = await fetchClean(url, 12000);
          await cache.put(url, res);
        } catch {
          // Non-fatal for optional/background runtime assets
        }
      })
    );
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // 1. Atomic shell precache: fetch canonical "/" and store clean non-redirected HTML
      // under both "/" and "/index.html". Any failure aborts install so the old working cache stays intact!
      const shellRes = await fetchClean("/");
      const shellContentType = (shellRes.headers.get("content-type") || "").toLowerCase();
      if (shellContentType && !shellContentType.includes("text/html")) {
        throw new Error("Unexpected shell content-type: " + shellContentType);
      }
      await cache.put("/", shellRes.clone());
      await cache.put("/index.html", shellRes);

      const otherCritical = CRITICAL_SHELL_URLS.filter((u) => u !== "/" && u !== "/index.html");
      for (let i = 0; i < otherCritical.length; i += 6) {
        const batch = otherCritical.slice(i, i + 6);
        await Promise.all(
          batch.map(async (url) => {
            const res = await fetchClean(url);
            await cache.put(url, res);
          })
        );
      }

      // 2. Cache essential PDF.js fonts, ICC profiles, WASM decoders & common CMaps
      // in persistent PDFJS_CACHE so PDFs render with full text & images offline.
      const pdfjsCache = await caches.open(PDFJS_CACHE);
      await cacheUrlsInBatches(pdfjsCache, PDFJS_ESSENTIAL_URLS, 6);

      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const activeWindows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const oldOfflineKeys = keys
        .filter((k) => k.startsWith("moon-offline-") && k !== CACHE_NAME)
        .sort();
      // Preserve the single newest previous offline cache while existing tabs are still open
      // so lazy chunks from the previous version don't break mid-session before reload.
      const preserveKey =
        activeWindows.length > 0 && oldOfflineKeys.length > 0
          ? oldOfflineKeys[oldOfflineKeys.length - 1]
          : null;

      await Promise.all(
        keys
          .filter((k) => {
            if (k.startsWith("moon-offline-") && k !== CACHE_NAME && k !== preserveKey) return true;
            if (k.startsWith("moon-pdfjs-") && k !== PDFJS_CACHE) return true;
            return false;
          })
          .map((k) => caches.delete(k))
      );

      await self.clients.claim();

      // Warm remaining PDF.js CMaps inside activate waitUntil so the browser keeps the SW alive
      if (PDFJS_EXTRA_URLS.length > 0) {
        const pdfjsCache = await caches.open(PDFJS_CACHE);
        await cacheUrlsInBatches(pdfjsCache, PDFJS_EXTRA_URLS, 4);
      }
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (event.data === "WARM_PDFJS") {
    event.waitUntil(
      (async () => {
        const pdfjsCache = await caches.open(PDFJS_CACHE);
        await cacheUrlsInBatches(pdfjsCache, PDFJS_ESSENTIAL_URLS, 6);
        await cacheUrlsInBatches(pdfjsCache, PDFJS_EXTRA_URLS, 4);
      })()
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Never intercept backend API health checks or internal PDF binary storage mirror keys
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/api/") || url.pathname.startsWith("/__moon_pdf_blob__/"))
  ) {
    return;
  }

  // 1. Page navigations: Cache-first immutable app shell (matches exact precached JS/CSS chunks).
  // Instant offline open on Safari/iOS/Desktop with zero redirect errors or 3.5s network stalls.
  // Updates arrive cleanly via SW versioning when online.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = (await cache.match("/")) || (await cache.match("/index.html"));
        if (cached) {
          return cleanResponse(cached);
        }
        try {
          const networkRes = await fetchClean("/", 5000);
          await cache.put("/", networkRes.clone()).catch(() => {});
          await cache.put("/index.html", networkRes.clone()).catch(() => {});
          return networkRes;
        } catch {
          const anyCached =
            (await caches.match("/")) || (await caches.match("/index.html"));
          if (anyCached) return cleanResponse(anyCached);
          return new Response(
            "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Moon Offline</title><body style='font-family:-apple-system,system-ui,sans-serif;padding:2rem;text-align:center'><h2>Moon is offline</h2><p>Connect to the internet once to cache Moon, then reopen.</p></body>",
            {
              status: 503,
              headers: { "Content-Type": "text/html; charset=utf-8" },
            }
          );
        }
      })()
    );
    return;
  }

  // 2. Same-origin /pdfjs/* runtime assets (fonts, CMaps, WASM decoders, ICCs): Cache-first
  if (url.origin === self.location.origin && url.pathname.startsWith("/pdfjs/")) {
    event.respondWith(
      (async () => {
        const pdfjsCache = await caches.open(PDFJS_CACHE);
        const cached =
          (await pdfjsCache.match(req)) ||
          (await pdfjsCache.match(url.pathname)) ||
          (await caches.match(req, { ignoreSearch: true }));
        if (cached) return cleanResponse(cached);
        try {
          const networkRes = await fetch(req);
          const ctype = (networkRes?.headers?.get("content-type") || "").toLowerCase();
          if (networkRes && networkRes.ok && !ctype.includes("text/html")) {
            const cleaned = await cleanResponse(networkRes);
            await pdfjsCache.put(url.pathname, cleaned.clone()).catch(() => {});
            return cleaned;
          }
          return networkRes;
        } catch {
          return new Response("", { status: 504 });
        }
      })()
    );
    return;
  }

  // 3. Same-origin hashed /assets/* immutable bundles & workers: Cache-first across all caches
  if (url.origin === self.location.origin && url.pathname.startsWith("/assets/")) {
    event.respondWith(
      (async () => {
        const cached =
          (await caches.match(req)) ||
          (await caches.match(url.pathname)) ||
          (await caches.match(req, { ignoreSearch: true }));
        if (cached) return cleanResponse(cached);
        try {
          const networkRes = await fetch(req);
          const ctype = (networkRes?.headers?.get("content-type") || "").toLowerCase();
          if (networkRes && networkRes.ok && !ctype.includes("text/html")) {
            const cleaned = await cleanResponse(networkRes);
            const cache = await caches.open(CACHE_NAME);
            await cache.put(url.pathname, cleaned.clone()).catch(() => {});
            return cleaned;
          }
          return networkRes;
        } catch {
          return new Response("", { status: 504 });
        }
      })()
    );
    return;
  }

  // 4. Other same-origin static files (icons, manifest, favicon): Stale-while-revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = (await cache.match(req)) || (await cache.match(url.pathname));
        const fetchPromise = fetch(req)
          .then(async (res) => {
            const ctype = (res?.headers?.get("content-type") || "").toLowerCase();
            const isHtmlPath = url.pathname === "/" || url.pathname.endsWith(".html");
            if (res && res.ok && (isHtmlPath || !ctype.includes("text/html"))) {
              const cleaned = await cleanResponse(res);
              await cache.put(req, cleaned.clone()).catch(() => {});
              return cleaned;
            }
            return res;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(fetchPromise);
          return cleanResponse(cached);
        }
        return (await fetchPromise) || new Response("", { status: 404 });
      })()
    );
    return;
  }

  // 5. Google Fonts stylesheets & font binaries: Cache-first with fast timeout so offline/captive Wi-Fi never blocks paint
  if (
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com"
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(FONT_CACHE);
        const cached = await cache.match(req);
        if (cached) return cached;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        try {
          const res = await fetch(req, { signal: controller.signal });
          clearTimeout(timer);
          if (res && (res.ok || res.type === "opaque")) {
            cache.put(req, res.clone()).catch(() => {});
          }
          return res;
        } catch {
          clearTimeout(timer);
          if (url.hostname === "fonts.googleapis.com") {
            return new Response("", {
              status: 200,
              headers: { "Content-Type": "text/css; charset=utf-8" },
            });
          }
          return new Response("", { status: 504 });
        }
      })()
    );
    return;
  }

  // 6. Cloudflare Web Analytics beacon: silently succeed empty when offline
  if (url.hostname === "static.cloudflareinsights.com") {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response("", {
            status: 200,
            headers: { "Content-Type": "text/javascript; charset=utf-8" },
          })
      )
    );
  }
});
`;

        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: swSource,
        });
      },
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    moonPdfJsAssetsPlugin(),
    moonOfflineServiceWorkerPlugin(),
    isCloudflare ? cloudflare() : netlify({ edgeFunctions: { enabled: false } }),
  ],
  optimizeDeps: {
    include: ["pdf-lib", "pdfjs-dist/legacy/build/pdf.mjs"],
  },
  build: {
    target: "es2022",
  },
});
