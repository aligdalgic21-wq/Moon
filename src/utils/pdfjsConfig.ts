import type * as PdfJsTypes from "pdfjs-dist";

export type PdfJsLib = typeof PdfJsTypes;

let pdfjsModulePromise: Promise<PdfJsLib> | null = null;

/**
 * Lazily load the polyfilled legacy PDF.js build and configure its worker once.
 * Using `pdfjs-dist/legacy/build/pdf.mjs` avoids crashes on Safari/iPadOS/older browsers
 * that lack ES2025/2026 APIs (`Map.prototype.getOrInsertComputed`, `Math.sumPrecise`, etc.).
 */
export async function getPdfJs(): Promise<PdfJsLib> {
  if (!pdfjsModulePromise) {
    pdfjsModulePromise = Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    ]).then(([pdfjs, workerMod]) => {
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
      }
      return pdfjs as unknown as PdfJsLib;
    }).catch((err) => {
      // Allow a retry after a transient chunk-load failure instead of caching the rejection forever
      pdfjsModulePromise = null;
      throw err;
    });
  }
  return pdfjsModulePromise;
}

/**
 * Configure a statically imported legacy PDF.js module with its worker URL.
 */
export function configurePdfJsWorker(pdfjs: PdfJsLib, workerUrl: string): void {
  if (!pdfjs.GlobalWorkerOptions.workerSrc || pdfjs.GlobalWorkerOptions.workerSrc !== workerUrl) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }
}

/**
 * Check whether a byte buffer contains a valid `%PDF-` signature within the first 1024 bytes
 * (per the PDF 1.7 / 2.0 specification).
 */
export function hasValidPdfHeader(bytes: Uint8Array | null | undefined): boolean {
  if (!bytes || bytes.byteLength < 8) return false;
  const limit = Math.min(bytes.byteLength - 5, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Build safe PDF.js `getDocument()` parameters with:
 * - cloned byte buffer (prevents worker transfer from detaching React state)
 * - local CMaps, standard fonts, WASM decoders (JBIG2 / JPEG2000 / QCMS), and ICC profiles
 * - disabled secondary RendererWorker to keep canvas rendering deterministic & crash-free
 */
export function buildPdfDocumentOptions(
  bytes: Uint8Array,
  extra?: { password?: string }
): Record<string, unknown> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return {
    data: copy,
    useSystemFonts: true,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
    isEvalSupported: false,
    disableWorkerRendering: true,
    ...(extra?.password ? { password: extra.password } : {}),
  };
}
