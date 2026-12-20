import type { PdfPageSpec } from "../types/workspace";
import {
  loadPdfBinary,
  loadPdfCoverThumb,
  savePdfCoverThumb,
  type PdfCoverThumb,
} from "../services/pdfBlobStore";
import { base64ToUint8 } from "./samplePdf";
import { getPaperDimensions, renderPaperTemplateToCanvas } from "./pdfPaperTemplates";
import { buildPdfDocumentOptions, getPdfJs } from "./pdfjsConfig";

export function computeCoverVersionKey(
  byteLength: number | undefined,
  firstSpec?: PdfPageSpec | null
): string {
  const pagePart = !firstSpec
    ? "0:0"
    : firstSpec.isBlank
    ? `blank:${firstSpec.paperTemplate || "blank"}:${firstSpec.paperTone || "white"}:${firstSpec.rotationDelta % 360}`
    : `${firstSpec.sourcePageIndex}:${firstSpec.rotationDelta % 360}`;
  return `${byteLength ?? 0}:${pagePart}`;
}

function isCanvasVisuallyBlank(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return true;
  try {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    // Sample every 6th pixel (~0.25ms on a 360x480 canvas)
    const step = 6 * 4;
    let nonWhiteCount = 0;
    for (let i = 0; i < data.length; i += step) {
      if (data[i] < 248 || data[i + 1] < 248 || data[i + 2] < 248) {
        nonWhiteCount++;
        if (nonWhiteCount >= 4) return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Snapshot an already-rendered Page 1 canvas from MoonPdfEditor in ~2ms (zero extra PDF.js work).
 */
export function snapshotCanvasToCoverThumb(
  sourceCanvas: HTMLCanvasElement,
  versionKey: string,
  numPages: number,
  isExplicitBlank = false
): PdfCoverThumb | null {
  if (isExplicitBlank || sourceCanvas.width <= 0 || sourceCanvas.height <= 0) {
    return {
      dataUrl: "",
      width: 360,
      height: 466,
      isBlank: true,
      versionKey,
      numPages,
    };
  }
  try {
    const targetW = 360;
    const aspect = sourceCanvas.height / Math.max(1, sourceCanvas.width);
    const targetH = Math.max(80, Math.min(540, Math.round(targetW * aspect)));
    const out = document.createElement("canvas");
    out.width = targetW;
    out.height = targetH;
    const ctx = out.getContext("2d", { alpha: false });
    if (!ctx) return null;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(sourceCanvas, 0, 0, targetW, targetH);
    const isBlank = isCanvasVisuallyBlank(out);
    const dataUrl = isBlank ? "" : out.toDataURL("image/jpeg", 0.78);
    out.width = 0;
    out.height = 0;
    return {
      dataUrl,
      width: targetW,
      height: targetH,
      isBlank,
      versionKey,
      numPages,
    };
  } catch {
    return null;
  }
}

// Sequential render queue so rendering covers for many imported PDFs stays silky-smooth
let renderChain: Promise<unknown> = Promise.resolve();
const inflightByCacheKey = new Map<string, Promise<PdfCoverThumb | null>>();

function enqueueRender<T>(task: () => Promise<T>): Promise<T> {
  const next = renderChain.then(task, task);
  renderChain = next.catch(() => undefined);
  return next;
}

/**
 * Render Page 1 of a PDF Uint8Array into a crisp ~360px JPEG thumbnail and detect blank pages.
 */
export async function renderPdfFirstPageThumb(
  bytes: Uint8Array,
  firstSpec?: PdfPageSpec | null
): Promise<PdfCoverThumb | null> {
  const versionKey = computeCoverVersionKey(bytes.byteLength, firstSpec);
  if (firstSpec?.isBlank) {
    const tplId = firstSpec.paperTemplate ?? "blank";
    const tone = firstSpec.paperTone ?? "white";
    if (tplId === "blank" && tone === "white") {
      return {
        dataUrl: "",
        width: 360,
        height: 466,
        isBlank: true,
        versionKey,
      };
    }
    try {
      const rotDelta = firstSpec.rotationDelta ?? 0;
      const [baseW, baseH] = getPaperDimensions(tplId);
      const swap = rotDelta % 180 !== 0;
      const effW = swap ? baseH : baseW;
      const effH = swap ? baseW : baseH;
      const targetW = 360;
      const targetH = Math.max(80, Math.min(540, Math.round(targetW * (effH / effW))));
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (ctx) {
        renderPaperTemplateToCanvas(ctx, targetW, targetH, 1, tplId, tone, rotDelta);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        canvas.width = 0;
        canvas.height = 0;
        return {
          dataUrl,
          width: targetW,
          height: targetH,
          isBlank: false,
          versionKey,
        };
      }
    } catch {
      // fall through to blank fallback
    }
    return {
      dataUrl: "",
      width: 360,
      height: 466,
      isBlank: true,
      versionKey,
    };
  }

  return enqueueRender(async () => {
    let loadingTask: { promise: Promise<any>; destroy: () => Promise<void> } | null = null;
    try {
      const pdfjs = await getPdfJs();
      loadingTask = pdfjs.getDocument(buildPdfDocumentOptions(bytes) as Parameters<typeof pdfjs.getDocument>[0]);
      const doc = await loadingTask.promise;
      const numPages = doc.numPages || 1;
      const pageIdx = firstSpec && firstSpec.sourcePageIndex >= 0 ? firstSpec.sourcePageIndex : 0;
      const safePageNum = Math.min(Math.max(1, pageIdx + 1), numPages);
      const page = await doc.getPage(safePageNum);

      const rotDelta = firstSpec?.rotationDelta ?? 0;
      const totalRotation = ((((page.rotate || 0) + rotDelta) % 360) + 360) % 360;
      const unitVp = page.getViewport({ scale: 1, rotation: totalRotation });
      const targetW = 360;
      const scale = Math.min(
        targetW / Math.max(1, unitVp.width),
        540 / Math.max(1, unitVp.height)
      );
      const vp = page.getViewport({ scale: Math.max(0.15, scale), rotation: totalRotation });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      try {
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return null;

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

        const isBlank = isCanvasVisuallyBlank(canvas);
        const dataUrl = isBlank ? "" : canvas.toDataURL("image/jpeg", 0.78);
        return {
          dataUrl,
          width: canvas.width,
          height: canvas.height,
          isBlank,
          versionKey,
          numPages,
        };
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        try {
          page.cleanup();
        } catch {
          // ignore
        }
      }
    } catch {
      return null;
    } finally {
      if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore
        }
      }
    }
  });
}

/**
 * Load cached Page 1 cover thumbnail from IndexedDB, or render & cache it on demand
 * from the stored PDF binary (works for newly imported and previously imported PDFs!).
 */
export async function ensurePdfCoverThumb(params: {
  blobKey: string;
  pdfBase64?: string;
  byteLength?: number;
  firstSpec?: PdfPageSpec | null;
  knownBytes?: Uint8Array | null;
}): Promise<PdfCoverThumb | null> {
  const { blobKey, pdfBase64, byteLength, firstSpec, knownBytes } = params;
  const expectedKey = computeCoverVersionKey(byteLength ?? knownBytes?.byteLength, firstSpec);
  const dedupeKey = `${blobKey}::${expectedKey}`;

  // 1. Try persistent IndexedDB / memory cache first
  const cached = await loadPdfCoverThumb(blobKey);
  if (cached) {
    // Match exact version, OR accept legacy cached thumb if byteLength wasn't recorded yet
    if (cached.versionKey === expectedKey || (!byteLength && !knownBytes && cached.dataUrl)) {
      return cached;
    }
  }

  // 2. Avoid duplicate concurrent work for the same card
  const existing = inflightByCacheKey.get(dedupeKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      let bytes = knownBytes ?? (await loadPdfBinary(blobKey));
      if ((!bytes || bytes.byteLength === 0) && pdfBase64) {
        bytes = base64ToUint8(pdfBase64);
      }
      if (!bytes || bytes.byteLength === 0) return null;

      const actualKey = computeCoverVersionKey(bytes.byteLength, firstSpec);
      if (cached && cached.versionKey === actualKey) {
        return cached;
      }

      const rendered = await renderPdfFirstPageThumb(bytes, firstSpec);
      if (rendered) {
        await savePdfCoverThumb(blobKey, rendered);
      }
      return rendered;
    } catch {
      return null;
    } finally {
      inflightByCacheKey.delete(dedupeKey);
    }
  })();

  inflightByCacheKey.set(dedupeKey, promise);
  return promise;
}
