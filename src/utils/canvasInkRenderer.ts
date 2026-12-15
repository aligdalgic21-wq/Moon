import type { PdfAnnotation, PdfStrokePoint } from "../types/workspace";
import {
  computePressureWidth,
  getDefaultPenOpacity,
  getEffectiveStrokeWidth,
  hasPressureVariation,
  isLinearSnappedShape,
  normalizePenStyle,
  smoothStrokePoints,
  type PenStyle,
  type SnappedShapeKind,
} from "./stylusInk";

export interface CanvasStrokeStyle {
  color: string;
  baseWidth: number;
  opacity: number;
  penStyle: PenStyle;
  snappedShape?: SnappedShapeKind;
}

export type SnappedAnchorCue =
  | { kind: "endpoints"; p1: PdfStrokePoint; p2: PdfStrokePoint }
  | { kind: "center"; center: { x: number; y: number }; handle: PdfStrokePoint }
  | null;

const MAX_INK_CANVAS_SIDE = 3072;
const MAX_INK_CANVAS_AREA = 8_000_000; // Stay well below Safari/iPadOS 16.7M px hard canvas limit

/**
 * Sync backing canvas dimensions only when CSS size or DPR actually changes.
 * Avoids expensive GPU texture reallocations during 120Hz drawing frames and caps
 * total pixel area so large scanned PDFs or high zoom levels never crash Safari/iPadOS.
 */
export function syncHiDpiCanvas(
  canvas: HTMLCanvasElement,
  cssW: number,
  cssH: number,
  maxDpr = 2
): { ctx: CanvasRenderingContext2D | null; dpr: number } {
  const safeW = Math.max(1, cssW);
  const safeH = Math.max(1, cssH);
  const rawDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const sideCap = Math.min(
    1,
    MAX_INK_CANVAS_SIDE / Math.max(1, safeW * rawDpr),
    MAX_INK_CANVAS_SIDE / Math.max(1, safeH * rawDpr)
  );
  const rawArea = safeW * rawDpr * (safeH * rawDpr);
  const areaCap = rawArea > MAX_INK_CANVAS_AREA ? Math.sqrt(MAX_INK_CANVAS_AREA / rawArea) : 1;
  const effDpr = Math.max(0.25, rawDpr * Math.min(sideCap, areaCap));

  const targetW = Math.max(1, Math.floor(safeW * effDpr));
  const targetH = Math.max(1, Math.floor(safeH * effDpr));

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const styleW = `${safeW}px`;
  const styleH = `${safeH}px`;
  if (canvas.style.width !== styleW) canvas.style.width = styleW;
  if (canvas.style.height !== styleH) canvas.style.height = styleH;

  const ctx = canvas.getContext("2d");
  if (!ctx) return { ctx: null, dpr: effDpr };
  ctx.setTransform(targetW / safeW, 0, 0, targetH / safeH, 0, 0);
  return { ctx, dpr: effDpr };
}

function drawPressureRibbonCanvas(
  ctx: CanvasRenderingContext2D,
  points: PdfStrokePoint[],
  canvasW: number,
  canvasH: number,
  baseWidth: number,
  penStyle: PenStyle
): void {
  if (points.length < 2) return;

  const normStyle = normalizePenStyle(penStyle);
  const isFountain = normStyle === "fountain";
  const hasRealPressure = hasPressureVariation(points);
  const nibAngle = -Math.PI / 4;

  const deduped: PdfStrokePoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = deduped[deduped.length - 1];
    const cur = points[i];
    const dPx = Math.hypot((cur.x - prev.x) * canvasW, (cur.y - prev.y) * canvasH);
    if (dPx >= 0.75 || i === points.length - 1) {
      if (dPx >= 0.25) deduped.push(cur);
    }
  }
  if (deduped.length < 2) {
    ctx.beginPath();
    ctx.arc(points[0].x * canvasW, points[0].y * canvasH, Math.max(1.1, baseWidth / 2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const smooth = smoothStrokePoints(deduped, deduped.length < 140 ? 2 : 1);
  const n = smooth.length;

  const leftX = new Float32Array(n);
  const leftY = new Float32Array(n);
  const rightX = new Float32Array(n);
  const rightY = new Float32Array(n);
  const centerX = new Float32Array(n);
  const centerY = new Float32Array(n);
  const radii = new Float32Array(n);

  let smoothedR = computePressureWidth(baseWidth, smooth[0].p ?? 0.5, normStyle) / 2;
  let prevTx = 1;
  let prevTy = 0;

  for (let i = 0; i < n; i++) {
    const cur = smooth[i];
    const prev = smooth[Math.max(0, i - 1)];
    const next = smooth[Math.min(n - 1, i + 1)];

    const px = cur.x * canvasW;
    const py = cur.y * canvasH;
    const dx = (next.x - prev.x) * canvasW;
    const dy = (next.y - prev.y) * canvasH;
    const len = Math.hypot(dx, dy);

    let tx: number;
    let ty: number;
    if (len < 0.001) {
      tx = prevTx;
      ty = prevTy;
    } else {
      tx = dx / len;
      ty = dy / len;
    }
    prevTx = tx;
    prevTy = ty;

    const nx = -ty;
    const ny = tx;

    const rawP = typeof cur.p === "number" && cur.p > 0.001 ? cur.p : 0.5;
    let targetWidth = computePressureWidth(baseWidth, rawP, normStyle);

    if (isFountain) {
      const strokeAngle = Math.atan2(ty, tx);
      const nibFactor = 0.48 + 0.68 * Math.abs(Math.sin(strokeAngle - nibAngle));
      const stepDist =
        i > 0 ? Math.hypot((cur.x - prev.x) * canvasW, (cur.y - prev.y) * canvasH) : 0;
      const speedFactor = hasRealPressure
        ? 1.0 - Math.min(0.2, stepDist / 46)
        : 1.04 - Math.min(0.36, stepDist / 28);

      const tStart = Math.min(1, (i + 0.8) / 4.0);
      const tEnd = Math.min(1, (n - 1 - i + 0.8) / 4.5);
      const taper = Math.min(tStart, tEnd);
      const taperMul = 0.4 + 0.6 * taper;

      targetWidth = Math.max(0.6, targetWidth * nibFactor * speedFactor * taperMul);
    }

    const targetR = targetWidth / 2;
    smoothedR = i === 0 ? targetR : smoothedR * 0.5 + targetR * 0.5;

    centerX[i] = px;
    centerY[i] = py;
    radii[i] = smoothedR;
    leftX[i] = px + nx * smoothedR;
    leftY[i] = py + ny * smoothedR;
    rightX[i] = px - nx * smoothedR;
    rightY[i] = py - ny * smoothedR;
  }

  const endIdx = n - 1;
  const startTanX = centerX[1] - centerX[0];
  const startTanY = centerY[1] - centerY[0];
  const endTanX = centerX[endIdx] - centerX[endIdx - 1];
  const endTanY = centerY[endIdx] - centerY[endIdx - 1];

  const appendRoundCap = (
    cx: number,
    cy: number,
    r: number,
    fromX: number,
    fromY: number,
    outX: number,
    outY: number
  ) => {
    const startAngle = Math.atan2(fromY - cy, fromX - cx);
    const midAngle = Math.atan2(outY, outX);
    let diff = midAngle - startAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const sign = diff >= 0 ? 1 : -1;
    for (let s = 1; s <= 6; s++) {
      const ang = startAngle + sign * (Math.PI * (s / 6));
      ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    }
  };

  ctx.beginPath();
  ctx.moveTo(leftX[0], leftY[0]);
  for (let i = 1; i < n - 1; i++) {
    const mx = (leftX[i] + leftX[i + 1]) * 0.5;
    const my = (leftY[i] + leftY[i + 1]) * 0.5;
    ctx.quadraticCurveTo(leftX[i], leftY[i], mx, my);
  }
  ctx.lineTo(leftX[endIdx], leftY[endIdx]);

  appendRoundCap(
    centerX[endIdx],
    centerY[endIdx],
    radii[endIdx],
    leftX[endIdx],
    leftY[endIdx],
    endTanX,
    endTanY
  );

  for (let i = endIdx - 1; i >= 1; i--) {
    const mx = (rightX[i] + rightX[i - 1]) * 0.5;
    const my = (rightY[i] + rightY[i - 1]) * 0.5;
    ctx.quadraticCurveTo(rightX[i], rightY[i], mx, my);
  }
  ctx.lineTo(rightX[0], rightY[0]);

  appendRoundCap(
    centerX[0],
    centerY[0],
    radii[0],
    rightX[0],
    rightY[0],
    -startTanX,
    -startTanY
  );

  ctx.closePath();
  ctx.fill();
}

/**
 * Paint a single ink stroke directly on a 2D canvas context with zero DOM / SVG overhead.
 */
export function drawStrokeToCanvas(
  ctx: CanvasRenderingContext2D,
  points: PdfStrokePoint[],
  canvasW: number,
  canvasH: number,
  style: CanvasStrokeStyle
): void {
  if (points.length === 0) return;

  const normStyle = normalizePenStyle(style.penStyle);
  const isSnappedPoly = isLinearSnappedShape(style.snappedShape);
  const isMarker = normStyle === "marker";
  const isPencil = normStyle === "pencil";

  ctx.save();
  ctx.globalAlpha = style.opacity;
  if (isMarker) {
    ctx.globalCompositeOperation = "multiply";
  }

  // Single tap dot
  if (points.length === 1) {
    ctx.fillStyle = style.color;
    ctx.beginPath();
    ctx.arc(
      points[0].x * canvasW,
      points[0].y * canvasH,
      Math.max(1.2, style.baseWidth * 0.5),
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
    return;
  }

  // Snapped crisp geometric lines & polygons
  if (isSnappedPoly) {
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.baseWidth;
    ctx.lineCap = isMarker ? "square" : "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(points[0].x * canvasW, points[0].y * canvasH);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x * canvasW, points[i].y * canvasH);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Pressure-sensitive calligraphic / variable-width ribbon
  if (
    !style.snappedShape &&
    (normStyle === "fountain" || (!isMarker && hasPressureVariation(points)))
  ) {
    ctx.fillStyle = style.color;
    drawPressureRibbonCanvas(ctx, points, canvasW, canvasH, style.baseWidth, normStyle);
    ctx.restore();
    return;
  }

  // Smooth freehand stroke via Chaikin + quadratic midpoints (ultra-fast GPU path)
  const smooth = points.length >= 3 ? smoothStrokePoints(points, 1) : points;
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.baseWidth;
  ctx.lineCap = isMarker ? "square" : "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(smooth[0].x * canvasW, smooth[0].y * canvasH);
  if (smooth.length === 2) {
    ctx.lineTo(smooth[1].x * canvasW, smooth[1].y * canvasH);
  } else {
    for (let i = 1; i < smooth.length - 1; i++) {
      const cx = smooth[i].x * canvasW;
      const cy = smooth[i].y * canvasH;
      const mx = (cx + smooth[i + 1].x * canvasW) * 0.5;
      const my = (cy + smooth[i + 1].y * canvasH) * 0.5;
      ctx.quadraticCurveTo(cx, cy, mx, my);
    }
    const last = smooth[smooth.length - 1];
    ctx.lineTo(last.x * canvasW, last.y * canvasH);
  }
  ctx.stroke();

  // Subtle dry-pigment core highlight for Color Pencil (0.05ms vs 20ms SVG feTurbulence)
  if (isPencil && style.baseWidth >= 2) {
    ctx.globalAlpha = style.opacity * 0.28;
    ctx.lineWidth = Math.max(0.8, style.baseWidth * 0.45);
    ctx.setLineDash([1.6, 2.1]);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Redraw the static committed ink layer for the current page (only runs on commit / erase / zoom / page turn).
 */
export function renderCommittedInkCanvas(
  canvas: HTMLCanvasElement,
  annotations: PdfAnnotation[],
  canvasW: number,
  canvasH: number,
  zoom: number,
  pendingEraseIds: ReadonlySet<string>
): void {
  const { ctx } = syncHiDpiCanvas(canvas, canvasW, canvasH, 2);
  if (!ctx) return;

  ctx.clearRect(0, 0, canvasW, canvasH);

  for (const a of annotations) {
    if (a.type !== "draw" || !a.points || a.points.length === 0) continue;
    const normStyle = normalizePenStyle(a.penStyle);
    const baseWidth = (a.strokeWidth ?? 2.6) * zoom;
    const baseOpacity = a.opacity ?? getDefaultPenOpacity(normStyle);
    const isPendingErase = pendingEraseIds.has(a.id);
    const opacity = isPendingErase ? Math.max(0.14, baseOpacity * 0.22) : baseOpacity;

    drawStrokeToCanvas(ctx, a.points, canvasW, canvasH, {
      color: a.color,
      baseWidth,
      opacity,
      penStyle: normStyle,
      snappedShape: a.snappedShape,
    });
  }
}

/**
 * Paint ONLY the active in-progress stroke + optional snapped shape anchor dots on the live ink canvas.
 * Runs inside requestAnimationFrame at 60–120fps with ZERO React re-renders.
 */
export function renderLiveInkCanvas(
  canvas: HTMLCanvasElement,
  points: PdfStrokePoint[] | null,
  canvasW: number,
  canvasH: number,
  zoom: number,
  penStyle: PenStyle,
  color: string,
  strokeWidth: number,
  opacity: number,
  snappedShape: SnappedShapeKind | null,
  anchorOverlay: SnappedAnchorCue
): void {
  const { ctx } = syncHiDpiCanvas(canvas, canvasW, canvasH, 2);
  if (!ctx) return;

  ctx.clearRect(0, 0, canvasW, canvasH);

  if (points && points.length > 0) {
    const effW = getEffectiveStrokeWidth(strokeWidth, penStyle) * zoom;
    drawStrokeToCanvas(ctx, points, canvasW, canvasH, {
      color,
      baseWidth: effW,
      opacity,
      penStyle,
      snappedShape: snappedShape ?? undefined,
    });
  }

  if (anchorOverlay) {
    ctx.save();
    if (anchorOverlay.kind === "endpoints") {
      const p1x = anchorOverlay.p1.x * canvasW;
      const p1y = anchorOverlay.p1.y * canvasH;
      const p2x = anchorOverlay.p2.x * canvasW;
      const p2y = anchorOverlay.p2.y * canvasH;

      ctx.beginPath();
      ctx.arc(p1x, p1y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#B81D24";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p2x, p2y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#B81D24";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();
    } else {
      const cx = anchorOverlay.center.x * canvasW;
      const cy = anchorOverlay.center.y * canvasH;
      const hx = anchorOverlay.handle.x * canvasW;
      const hy = anchorOverlay.handle.y * canvasH;

      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = "#B81D24";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#B81D24";
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();
    }
    ctx.restore();
  }
}
