import type { PdfPenStyle, PdfSnappedShapeKind, PdfStrokePoint } from "../types/workspace";

export type PenStyle = PdfPenStyle;
export type SnappedShapeKind = PdfSnappedShapeKind;

export interface SnappedShapeResult {
  kind: SnappedShapeKind;
  label: string;
  points: PdfStrokePoint[];
  /** Center point in normalized coordinates for live hold-to-resize */
  center?: { x: number; y: number };
}

export function isLinearSnappedShape(kind?: SnappedShapeKind): boolean {
  if (!kind) return false;
  return (
    kind === "line" ||
    kind === "arrow" ||
    kind === "double-arrow" ||
    kind === "elbow" ||
    kind === "square" ||
    kind === "rectangle" ||
    kind === "triangle" ||
    kind === "right-triangle" ||
    kind === "diamond" ||
    kind === "parallelogram" ||
    kind === "pentagon" ||
    kind === "hexagon" ||
    kind === "star" ||
    kind === "check"
  );
}

export function normalizePenStyle(style?: PenStyle): "pen" | "pencil" | "marker" | "fountain" {
  if (style === "calligraphy" || style === "fountain") return "fountain";
  if (style === "pencil") return "pencil";
  if (style === "marker") return "marker";
  return "pen";
}

export function getEffectiveStrokeWidth(baseWidth: number, penStyle: PenStyle = "pen"): number {
  const s = normalizePenStyle(penStyle);
  if (s === "marker") return Math.max(12, baseWidth * 3.0);
  if (s === "pencil") return Math.max(1.2, baseWidth * 1.05);
  return baseWidth;
}

export function getDefaultPenOpacity(penStyle: PenStyle = "pen"): number {
  const s = normalizePenStyle(penStyle);
  if (s === "marker") return 0.36;
  if (s === "pencil") return 0.85;
  return 1;
}

/**
 * Velocity-adaptive input point stabilization:
 * Filters sub-pixel digitizer tremor & hand jitter at slow handwriting speeds
 * while staying responsive with near-zero lag on fast strokes.
 */
export function stabilizeStrokePoint(
  prev: PdfStrokePoint,
  raw: PdfStrokePoint,
  canvasW: number,
  canvasH: number
): PdfStrokePoint | null {
  const w = Math.max(1, canvasW);
  const h = Math.max(1, canvasH);
  const distPx = Math.hypot((raw.x - prev.x) * w, (raw.y - prev.y) * h);

  if (distPx < 1.8) return null;

  const alpha = Math.min(0.86, Math.max(0.48, 0.48 + ((distPx - 1.8) / 14) * 0.38));
  const x = prev.x + (raw.x - prev.x) * alpha;
  const y = prev.y + (raw.y - prev.y) * alpha;

  let p: number | undefined;
  if (typeof raw.p === "number" && raw.p > 0.001) {
    const prevP = typeof prev.p === "number" && prev.p > 0.001 ? prev.p : raw.p;
    p = prevP * 0.62 + raw.p * 0.38;
  } else {
    p = prev.p;
  }

  return { x, y, p };
}

/**
 * Chaikin corner-cutting curve subdivision on normalized (x, y, p) points.
 */
export function smoothStrokePoints(
  points: PdfStrokePoint[],
  passes = 1
): PdfStrokePoint[] {
  if (points.length < 3 || passes <= 0) return points;

  let current = points;
  for (let pass = 0; pass < passes; pass++) {
    if (current.length > 420) break;
    const next: PdfStrokePoint[] = [current[0]];
    for (let i = 0; i < current.length - 1; i++) {
      const a = current[i];
      const b = current[i + 1];
      const ap = a.p;
      const bp = b.p;
      const pQ =
        ap !== undefined && bp !== undefined ? ap * 0.75 + bp * 0.25 : ap ?? bp;
      const pR =
        ap !== undefined && bp !== undefined ? ap * 0.25 + bp * 0.75 : ap ?? bp;

      if (i > 0) {
        next.push({
          x: a.x * 0.75 + b.x * 0.25,
          y: a.y * 0.75 + b.y * 0.25,
          p: pQ,
        });
      }
      if (i < current.length - 2) {
        next.push({
          x: a.x * 0.25 + b.x * 0.75,
          y: a.y * 0.25 + b.y * 0.75,
          p: pR,
        });
      }
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return current;
}

export function computePressureWidth(
  baseWidth: number,
  pressure: number | undefined,
  penStyle: PenStyle = "pen"
): number {
  const p =
    typeof pressure === "number" && pressure > 0.001 && pressure <= 1 ? pressure : 0.5;
  const s = normalizePenStyle(penStyle);
  if (s === "marker") {
    return baseWidth * (0.95 + p * 0.1);
  }
  if (s === "fountain") {
    return Math.max(0.65, baseWidth * (0.34 + p * 1.32));
  }
  if (s === "pencil") {
    return Math.max(0.85, baseWidth * (0.74 + p * 0.52));
  }
  return Math.max(0.75, baseWidth * (0.84 + p * 0.34));
}

export function hasPressureVariation(points: PdfStrokePoint[]): boolean {
  if (points.length < 4) return false;
  let minP = 1;
  let maxP = 0;
  for (const pt of points) {
    if (typeof pt.p === "number" && pt.p > 0.001) {
      if (pt.p < minP) minP = pt.p;
      if (pt.p > maxP) maxP = pt.p;
    }
  }
  return maxP - minP > 0.09;
}

export function buildSmoothStrokePath(
  points: PdfStrokePoint[],
  canvasW: number,
  canvasH: number
): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    const x = points[0].x * canvasW;
    const y = points[0].y * canvasH;
    return `M ${x.toFixed(2)} ${y.toFixed(2)} L ${(x + 0.08).toFixed(2)} ${(y + 0.08).toFixed(2)}`;
  }
  if (points.length === 2) {
    return `M ${(points[0].x * canvasW).toFixed(2)} ${(points[0].y * canvasH).toFixed(2)} L ${(
      points[1].x * canvasW
    ).toFixed(2)} ${(points[1].y * canvasH).toFixed(2)}`;
  }

  const smooth = smoothStrokePoints(points, 1);
  const p0x = smooth[0].x * canvasW;
  const p0y = smooth[0].y * canvasH;
  let d = `M ${p0x.toFixed(2)} ${p0y.toFixed(2)}`;
  for (let i = 1; i < smooth.length - 1; i++) {
    const cx = smooth[i].x * canvasW;
    const cy = smooth[i].y * canvasH;
    const nx = smooth[i + 1].x * canvasW;
    const ny = smooth[i + 1].y * canvasH;
    const mx = (cx + nx) / 2;
    const my = (cy + ny) / 2;
    d += ` Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
  }
  const last = smooth[smooth.length - 1];
  d += ` L ${(last.x * canvasW).toFixed(2)} ${(last.y * canvasH).toFixed(2)}`;
  return d;
}

export function buildLinearStrokePath(
  points: PdfStrokePoint[],
  canvasW: number,
  canvasH: number
): string {
  if (points.length === 0) return "";
  let d = `M ${(points[0].x * canvasW).toFixed(2)} ${(points[0].y * canvasH).toFixed(2)}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${(points[i].x * canvasW).toFixed(2)} ${(points[i].y * canvasH).toFixed(2)}`;
  }
  return d;
}

export function buildPressureRibbonPath(
  points: PdfStrokePoint[],
  canvasW: number,
  canvasH: number,
  baseWidth: number,
  penStyle: PenStyle = "pen"
): string {
  if (points.length < 2) return "";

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
  if (deduped.length < 2) return "";

  const smooth = smoothStrokePoints(deduped, deduped.length < 140 ? 2 : 1);
  const n = smooth.length;

  const leftPts: Array<[number, number]> = [];
  const rightPts: Array<[number, number]> = [];
  const centers: Array<[number, number]> = [];
  const radii: number[] = [];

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

    centers.push([px, py]);
    radii.push(smoothedR);
    leftPts.push([px + nx * smoothedR, py + ny * smoothedR]);
    rightPts.push([px - nx * smoothedR, py - ny * smoothedR]);
  }

  const appendSmoothContour = (pts: Array<[number, number]>): string => {
    if (pts.length <= 1) return "";
    let seg = "";
    for (let i = 1; i < pts.length - 1; i++) {
      const cx = pts[i][0];
      const cy = pts[i][1];
      const mx = (cx + pts[i + 1][0]) / 2;
      const my = (cy + pts[i + 1][1]) / 2;
      seg += ` Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
    }
    const last = pts[pts.length - 1];
    seg += ` L ${last[0].toFixed(2)} ${last[1].toFixed(2)}`;
    return seg;
  };

  const appendRoundCap = (
    cx: number,
    cy: number,
    r: number,
    fromPt: [number, number],
    outwardX: number,
    outwardY: number
  ): string => {
    const startAngle = Math.atan2(fromPt[1] - cy, fromPt[0] - cx);
    const midAngle = Math.atan2(outwardY, outwardX);
    let diff = midAngle - startAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const sign = diff >= 0 ? 1 : -1;
    const steps = 6;
    let seg = "";
    for (let s = 1; s <= steps; s++) {
      const ang = startAngle + sign * (Math.PI * (s / steps));
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      seg += ` L ${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return seg;
  };

  const endIdx = n - 1;
  const startTanX = centers[1][0] - centers[0][0];
  const startTanY = centers[1][1] - centers[0][1];
  const endTanX = centers[endIdx][0] - centers[endIdx - 1][0];
  const endTanY = centers[endIdx][1] - centers[endIdx - 1][1];

  const reversedRight = [...rightPts].reverse();

  let d = `M ${leftPts[0][0].toFixed(2)} ${leftPts[0][1].toFixed(2)}`;
  d += appendSmoothContour(leftPts);
  d += appendRoundCap(
    centers[endIdx][0],
    centers[endIdx][1],
    radii[endIdx],
    leftPts[endIdx],
    endTanX,
    endTanY
  );
  d += appendSmoothContour(reversedRight);
  d += appendRoundCap(
    centers[0][0],
    centers[0][1],
    radii[0],
    rightPts[0],
    -startTanX,
    -startTanY
  );
  d += " Z";

  return d;
}

const strokeBBoxCache = new WeakMap<
  PdfStrokePoint[],
  { minX: number; maxX: number; minY: number; maxY: number }
>();

function getStrokeBBox(points: PdfStrokePoint[]) {
  const cached = strokeBBoxCache.get(points);
  if (cached) return cached;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const box = { minX, maxX, minY, maxY };
  strokeBBoxCache.set(points, box);
  return box;
}

export function hitTestStroke(
  points: PdfStrokePoint[],
  target: { x: number; y: number },
  radiusNorm = 0.018
): boolean {
  if (points.length === 0) return false;
  const r2 = radiusNorm * radiusNorm;
  if (points.length === 1) {
    const dx = points[0].x - target.x;
    const dy = points[0].y - target.y;
    return dx * dx + dy * dy <= r2;
  }
  const box = getStrokeBBox(points);
  if (
    target.x < box.minX - radiusNorm ||
    target.x > box.maxX + radiusNorm ||
    target.y < box.minY - radiusNorm ||
    target.y > box.maxY + radiusNorm
  ) {
    return false;
  }
  for (let i = 1; i < points.length; i++) {
    if (
      pointToSegmentDistSq(
        target.x,
        target.y,
        points[i - 1].x,
        points[i - 1].y,
        points[i].x,
        points[i].y
      ) <= r2
    ) {
      return true;
    }
  }
  return false;
}

export function eraseStrokePartially(
  points: PdfStrokePoint[],
  target: { x: number; y: number },
  radiusNorm = 0.022
): PdfStrokePoint[][] {
  if (points.length === 0) return [];
  const r2 = radiusNorm * radiusNorm;
  if (!hitTestStroke(points, target, radiusNorm)) return [points];

  const dense: PdfStrokePoint[] = [points[0]];
  const maxStep = Math.max(0.004, radiusNorm * 0.45);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist > maxStep) {
      const steps = Math.min(400, Math.ceil(dist / maxStep));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        dense.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          p: a.p !== undefined && b.p !== undefined ? a.p + (b.p - a.p) * t : a.p ?? b.p,
        });
      }
    }
    dense.push(b);
  }

  const chunks: PdfStrokePoint[][] = [];
  let current: PdfStrokePoint[] = [];
  let erasedAny = false;

  for (const pt of dense) {
    const dx = pt.x - target.x;
    const dy = pt.y - target.y;
    if (dx * dx + dy * dy <= r2) {
      erasedAny = true;
      if (current.length >= 2) {
        chunks.push(current);
      }
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (!erasedAny) return [points];
  if (current.length >= 2) {
    chunks.push(current);
  }
  return chunks;
}

/* ==================== SMART DRAW-AND-HOLD & SHAPE BUILDERS ==================== */

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abLen2 = abx * abx + aby * aby;
  const t =
    abLen2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLen2));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function rdpSimplify(
  pts: Array<{ x: number; y: number }>,
  epsilon: number
): Array<{ x: number; y: number }> {
  if (pts.length <= 2) return pts;
  const first = pts[0];
  const last = pts[pts.length - 1];
  let maxDistSq = 0;
  let index = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d2 = pointToSegmentDistSq(pts[i].x, pts[i].y, first.x, first.y, last.x, last.y);
    if (d2 > maxDistSq) {
      maxDistSq = d2;
      index = i;
    }
  }
  if (Math.sqrt(maxDistSq) > epsilon) {
    const left = rdpSimplify(pts.slice(0, index + 1), epsilon);
    const right = rdpSimplify(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Snap a straight line between two normalized points, locking gently to horizontal, vertical,
 * 30°, 45°, and 60° angles when within ±6 degrees.
 */
export function buildStraightLinePoints(
  start: PdfStrokePoint,
  end: PdfStrokePoint,
  canvasW: number,
  canvasH: number
): PdfStrokePoint[] {
  const x1 = start.x * canvasW;
  const y1 = start.y * canvasH;
  let x2 = end.x * canvasW;
  let y2 = end.y * canvasH;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len > 12) {
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const snapAngles = [
      -180, -150, -135, -120, -90, -60, -45, -30, 0, 30, 45, 60, 90, 120, 135, 150, 180,
    ];
    for (const target of snapAngles) {
      if (Math.abs(angleDeg - target) <= 5.5) {
        const rad = (target * Math.PI) / 180;
        x2 = x1 + Math.cos(rad) * len;
        y2 = y1 + Math.sin(rad) * len;
        break;
      }
    }
  }

  const p = start.p ?? end.p ?? 0.5;
  return [
    { x: clamp01(x1 / canvasW), y: clamp01(y1 / canvasH), p },
    { x: clamp01(x2 / canvasW), y: clamp01(y2 / canvasH), p },
  ];
}

export function buildArrowPoints(
  start: PdfStrokePoint,
  end: PdfStrokePoint,
  canvasW: number,
  canvasH: number,
  doubleHeaded = false
): PdfStrokePoint[] {
  const linePts = buildStraightLinePoints(start, end, canvasW, canvasH);
  const sx = linePts[0].x * canvasW;
  const sy = linePts[0].y * canvasH;
  const tx = linePts[1].x * canvasW;
  const ty = linePts[1].y * canvasH;
  const len = Math.hypot(tx - sx, ty - sy);
  const ang = Math.atan2(ty - sy, tx - sx);
  const headLen = Math.max(11, Math.min(28, len * 0.2));
  const wing = Math.PI / 6;
  const p = start.p ?? end.p ?? 0.5;

  const endW1 = {
    x: clamp01((tx - headLen * Math.cos(ang - wing)) / canvasW),
    y: clamp01((ty - headLen * Math.sin(ang - wing)) / canvasH),
    p,
  };
  const endW2 = {
    x: clamp01((tx - headLen * Math.cos(ang + wing)) / canvasW),
    y: clamp01((ty - headLen * Math.sin(ang + wing)) / canvasH),
    p,
  };

  if (!doubleHeaded) {
    return [linePts[0], linePts[1], endW1, linePts[1], endW2];
  }

  const startW1 = {
    x: clamp01((sx + headLen * Math.cos(ang - wing)) / canvasW),
    y: clamp01((sy + headLen * Math.sin(ang - wing)) / canvasH),
    p,
  };
  const startW2 = {
    x: clamp01((sx + headLen * Math.cos(ang + wing)) / canvasW),
    y: clamp01((sy + headLen * Math.sin(ang + wing)) / canvasH),
    p,
  };
  return [startW1, linePts[0], startW2, linePts[0], linePts[1], endW1, linePts[1], endW2];
}

function buildRegularPolygonPx(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number,
  startAngleRad: number,
  canvasW: number,
  canvasH: number,
  p = 0.5
): PdfStrokePoint[] {
  const out: PdfStrokePoint[] = [];
  for (let i = 0; i <= sides; i++) {
    const a = startAngleRad + (i / sides) * Math.PI * 2;
    out.push({
      x: clamp01((cx + Math.cos(a) * rx) / canvasW),
      y: clamp01((cy + Math.sin(a) * ry) / canvasH),
      p,
    });
  }
  return out;
}

function buildStarPx(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  pointsCount: number,
  canvasW: number,
  canvasH: number,
  p = 0.5
): PdfStrokePoint[] {
  const out: PdfStrokePoint[] = [];
  const total = pointsCount * 2;
  const innerRatio = 0.42;
  for (let i = 0; i <= total; i++) {
    const a = -Math.PI / 2 + (i / total) * Math.PI * 2;
    const mul = i % 2 === 0 ? 1 : innerRatio;
    out.push({
      x: clamp01((cx + Math.cos(a) * rx * mul) / canvasW),
      y: clamp01((cy + Math.sin(a) * ry * mul) / canvasH),
      p,
    });
  }
  return out;
}

function buildHeartPx(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  canvasW: number,
  canvasH: number,
  p = 0.5
): PdfStrokePoint[] {
  const steps = 64;
  const out: PdfStrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    out.push({
      x: clamp01((cx + (hx / 16) * rx) / canvasW),
      y: clamp01((cy + ((hy - 1.2) / 15.5) * ry) / canvasH),
      p,
    });
  }
  return out;
}

function buildRoundedRectPx(
  left: number,
  top: number,
  right: number,
  bottom: number,
  canvasW: number,
  canvasH: number,
  p = 0.5
): PdfStrokePoint[] {
  const w = Math.max(4, right - left);
  const h = Math.max(4, bottom - top);
  const r = Math.min(w, h) * 0.2;
  const corners: Array<{ cx: number; cy: number; a0: number; a1: number }> = [
    { cx: right - r, cy: top + r, a0: -Math.PI / 2, a1: 0 },
    { cx: right - r, cy: bottom - r, a0: 0, a1: Math.PI / 2 },
    { cx: left + r, cy: bottom - r, a0: Math.PI / 2, a1: Math.PI },
    { cx: left + r, cy: top + r, a0: Math.PI, a1: (Math.PI * 3) / 2 },
  ];
  const out: PdfStrokePoint[] = [];
  for (const c of corners) {
    for (let s = 0; s <= 6; s++) {
      const a = c.a0 + (c.a1 - c.a0) * (s / 6);
      out.push({
        x: clamp01((c.cx + Math.cos(a) * r) / canvasW),
        y: clamp01((c.cy + Math.sin(a) * r) / canvasH),
        p,
      });
    }
  }
  if (out.length > 0) out.push(out[0]);
  return out;
}

/**
 * Direct drag-to-draw generator for all 15 geometric shapes in the Shapes tool palette.
 */
export function buildGeometricShapePoints(
  kind: SnappedShapeKind,
  start: PdfStrokePoint,
  end: PdfStrokePoint,
  canvasW: number,
  canvasH: number
): PdfStrokePoint[] {
  const p = start.p ?? end.p ?? 0.5;
  if (kind === "line") return buildStraightLinePoints(start, end, canvasW, canvasH);
  if (kind === "arrow") return buildArrowPoints(start, end, canvasW, canvasH, false);
  if (kind === "double-arrow") return buildArrowPoints(start, end, canvasW, canvasH, true);

  const x1 = start.x * canvasW;
  const y1 = start.y * canvasH;
  const x2 = end.x * canvasW;
  const y2 = end.y * canvasH;
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  const w = Math.max(2, right - left);
  const h = Math.max(2, bottom - top);
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const rx = w / 2;
  const ry = h / 2;

  const toNorm = (pts: Array<[number, number]>): PdfStrokePoint[] =>
    pts.map(([x, y]) => ({ x: clamp01(x / canvasW), y: clamp01(y / canvasH), p }));

  switch (kind) {
    case "square": {
      const side = Math.max(w, h);
      const sx2 = x1 + (x2 >= x1 ? side : -side);
      const sy2 = y1 + (y2 >= y1 ? side : -side);
      const l = Math.min(x1, sx2);
      const r = Math.max(x1, sx2);
      const t = Math.min(y1, sy2);
      const b = Math.max(y1, sy2);
      return toNorm([
        [l, t],
        [r, t],
        [r, b],
        [l, b],
        [l, t],
      ]);
    }
    case "rectangle":
      return toNorm([
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom],
        [left, top],
      ]);
    case "rounded-rect":
      return buildRoundedRectPx(left, top, right, bottom, canvasW, canvasH, p);
    case "circle": {
      const rad = Math.max(rx, ry);
      const steps = 64;
      const out: PdfStrokePoint[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        out.push({
          x: clamp01((cx + Math.cos(a) * rad) / canvasW),
          y: clamp01((cy + Math.sin(a) * rad) / canvasH),
          p,
        });
      }
      return out;
    }
    case "ellipse": {
      const steps = 64;
      const out: PdfStrokePoint[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        out.push({
          x: clamp01((cx + Math.cos(a) * rx) / canvasW),
          y: clamp01((cy + Math.sin(a) * ry) / canvasH),
          p,
        });
      }
      return out;
    }
    case "triangle":
      return toNorm([
        [cx, top],
        [right, bottom],
        [left, bottom],
        [cx, top],
      ]);
    case "right-triangle":
      return toNorm([
        [left, top],
        [left, bottom],
        [right, bottom],
        [left, top],
      ]);
    case "diamond":
      return toNorm([
        [cx, top],
        [right, cy],
        [cx, bottom],
        [left, cy],
        [cx, top],
      ]);
    case "parallelogram": {
      const skew = w * 0.22;
      return toNorm([
        [left + skew, top],
        [right, top],
        [right - skew, bottom],
        [left, bottom],
        [left + skew, top],
      ]);
    }
    case "pentagon":
      return buildRegularPolygonPx(cx, cy, rx, ry, 5, -Math.PI / 2, canvasW, canvasH, p);
    case "hexagon":
      return buildRegularPolygonPx(cx, cy, rx, ry, 6, 0, canvasW, canvasH, p);
    case "star":
      return buildStarPx(cx, cy, rx, ry, 5, canvasW, canvasH, p);
    case "heart":
      return buildHeartPx(cx, cy, rx, ry, canvasW, canvasH, p);
    case "check":
      return toNorm([
        [left, top + h * 0.56],
        [left + w * 0.36, bottom],
        [right, top],
      ]);
    case "elbow":
      return toNorm([
        [x1, y1],
        [x2, y1],
        [x2, y2],
      ]);
    default:
      return buildStraightLinePoints(start, end, canvasW, canvasH);
  }
}

/**
 * Scale an already-snapped closed shape smoothly around its center while the user keeps holding
 * and drags the stylus outward/inward before lifting.
 */
export function scaleSnappedShapePoints(
  basePoints: PdfStrokePoint[],
  center: { x: number; y: number },
  baseHandleDistPx: number,
  currentPt: PdfStrokePoint,
  canvasW: number,
  canvasH: number
): PdfStrokePoint[] {
  const curDistPx = Math.hypot(
    (currentPt.x - center.x) * canvasW,
    (currentPt.y - center.y) * canvasH
  );
  const safeBase = Math.max(14, baseHandleDistPx);
  const scale = Math.max(0.35, Math.min(2.6, curDistPx / safeBase));
  return basePoints.map((pt) => ({
    x: clamp01(center.x + (pt.x - center.x) * scale),
    y: clamp01(center.y + (pt.y - center.y) * scale),
    p: pt.p,
  }));
}

/**
 * Enhanced Draw-and-Hold Perfect Shape Recognizer:
 * Recognizes 14 shapes automatically when you draw and hold still at the end of a stroke:
 * Straight Line, Arrow, Right-Angle Elbow, Smooth Arc, Circle, Oval, Square, Rectangle,
 * Diamond, Parallelogram, Triangle, Pentagon, Hexagon, 5-Point Star, and Heart!
 */
export function recognizeAndSnapShape(
  points: PdfStrokePoint[],
  canvasW: number,
  canvasH: number
): SnappedShapeResult | null {
  if (points.length < 4 || canvasW <= 0 || canvasH <= 0) return null;

  const pxPts = points.map((pt) => ({ x: pt.x * canvasW, y: pt.y * canvasH }));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let totalLen = 0;

  for (let i = 0; i < pxPts.length; i++) {
    const p = pxPts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      totalLen += Math.hypot(p.x - pxPts[i - 1].x, p.y - pxPts[i - 1].y);
    }
  }

  const bboxW = maxX - minX;
  const bboxH = maxY - minY;
  const bboxDiag = Math.hypot(bboxW, bboxH);
  if (bboxDiag < 22 || totalLen < 24) return null;

  const first = pxPts[0];
  const last = pxPts[pxPts.length - 1];
  const startEndDist = Math.hypot(last.x - first.x, last.y - first.y);
  const avgPressure =
    points.reduce((acc, pt) => acc + (pt.p ?? 0.5), 0) / Math.max(1, points.length);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const centerNorm = { x: cx / canvasW, y: cy / canvasH };

  // 1. STRAIGHT LINE (very responsive, even slightly wobbly freehand lines)
  if (startEndDist > 22 && totalLen / startEndDist < 1.18) {
    let maxDev = 0;
    for (const p of pxPts) {
      const d = Math.sqrt(pointToSegmentDistSq(p.x, p.y, first.x, first.y, last.x, last.y));
      if (d > maxDev) maxDev = d;
    }
    if (maxDev <= Math.max(13, startEndDist * 0.095)) {
      return {
        kind: "line",
        label: "Straight Line",
        points: buildStraightLinePoints(points[0], points[points.length - 1], canvasW, canvasH),
      };
    }
  }

  // 2. ARROW (straight shaft + crisp arrowhead flick near end)
  if (startEndDist > 32 && startEndDist / bboxDiag > 0.5) {
    let tipIdx = 0;
    let tipDist = 0;
    for (let i = Math.floor(pxPts.length * 0.42); i < pxPts.length; i++) {
      const d = Math.hypot(pxPts[i].x - first.x, pxPts[i].y - first.y);
      if (d > tipDist) {
        tipDist = d;
        tipIdx = i;
      }
    }
    const tailLen = Math.hypot(last.x - pxPts[tipIdx].x, last.y - pxPts[tipIdx].y);
    if (tipIdx > 3 && tipIdx < pxPts.length - 2 && tailLen >= 9 && tailLen <= tipDist * 0.5) {
      const tip = pxPts[tipIdx];
      let shaftMaxDev = 0;
      let shaftLen = 0;
      for (let i = 1; i <= tipIdx; i++) {
        shaftLen += Math.hypot(pxPts[i].x - pxPts[i - 1].x, pxPts[i].y - pxPts[i - 1].y);
        const d = Math.sqrt(
          pointToSegmentDistSq(pxPts[i].x, pxPts[i].y, first.x, first.y, tip.x, tip.y)
        );
        if (d > shaftMaxDev) shaftMaxDev = d;
      }
      if (shaftLen / tipDist < 1.19 && shaftMaxDev <= Math.max(13, tipDist * 0.1)) {
        return {
          kind: "arrow",
          label: "Arrow",
          points: buildArrowPoints(
            points[0],
            { x: tip.x / canvasW, y: tip.y / canvasH, p: avgPressure },
            canvasW,
            canvasH,
            false
          ),
        };
      }
    }
  }

  // 3. OPEN SHAPES: Right-Angle Elbow / Checkmark / Smooth Circular Arc
  const isClosed = startEndDist <= Math.max(32, bboxDiag * 0.36);

  if (!isClosed) {
    const openSimple = rdpSimplify(pxPts, Math.max(9, bboxDiag * 0.08));
    // Two-segment sharp corner (L-bracket / right-angle connector or checkmark)
    if (openSimple.length === 3) {
      const [a, b, c] = openSimple;
      const v1x = a.x - b.x;
      const v1y = a.y - b.y;
      const v2x = c.x - b.x;
      const v2y = c.y - b.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 > 18 && l2 > 18) {
        const cosAng = (v1x * v2x + v1y * v2y) / (l1 * l2);
        const deg = (Math.acos(Math.max(-1, Math.min(1, cosAng))) * 180) / Math.PI;
        if (deg >= 65 && deg <= 115) {
          // Snap corner cleanly to exact 90 degrees if horizontal/vertical
          const seg1 = buildStraightLinePoints(
            { x: a.x / canvasW, y: a.y / canvasH, p: avgPressure },
            { x: b.x / canvasW, y: b.y / canvasH, p: avgPressure },
            canvasW,
            canvasH
          );
          const seg2 = buildStraightLinePoints(
            seg1[1],
            { x: c.x / canvasW, y: c.y / canvasH, p: avgPressure },
            canvasW,
            canvasH
          );
          return {
            kind: "elbow",
            label: "Angle Line",
            points: [seg1[0], seg1[1], seg2[1]],
          };
        }
      }
    }

    // Smooth Circular Arc (circumcircle through start, midpoint, end)
    if (pxPts.length >= 8 && startEndDist > 26 && totalLen / startEndDist >= 1.14 && totalLen / startEndDist <= 2.3) {
      const mid = pxPts[Math.floor(pxPts.length / 2)];
      const ax = first.x, ay = first.y;
      const bx = mid.x, by = mid.y;
      const cx0 = last.x, cy0 = last.y;
      const denom = 2 * (ax * (by - cy0) + bx * (cy0 - ay) + cx0 * (ay - by));
      if (Math.abs(denom) > 1e-3) {
        const a2 = ax * ax + ay * ay;
        const b2 = bx * bx + by * by;
        const c2 = cx0 * cx0 + cy0 * cy0;
        const ux = (a2 * (by - cy0) + b2 * (cy0 - ay) + c2 * (ay - by)) / denom;
        const uy = (a2 * (cx0 - bx) + b2 * (ax - cx0) + c2 * (bx - ax)) / denom;
        const rad = Math.hypot(ax - ux, ay - uy);
        if (rad > 16 && rad < bboxDiag * 4) {
          let errSum = 0;
          for (const pt of pxPts) {
            errSum += Math.abs(Math.hypot(pt.x - ux, pt.y - uy) - rad);
          }
          if (errSum / pxPts.length / rad < 0.095) {
            const angStart = Math.atan2(ay - uy, ax - ux);
            const angMid = Math.atan2(by - uy, bx - ux);
            const angEnd = Math.atan2(cy0 - uy, cx0 - ux);
            const normDiff = (a: number, b: number) => {
              let d = b - a;
              while (d < 0) d += Math.PI * 2;
              return d;
            };
            const ccwSpan = normDiff(angStart, angEnd);
            const ccwMid = normDiff(angStart, angMid);
            const sweep = ccwMid <= ccwSpan ? ccwSpan : -(Math.PI * 2 - ccwSpan);
            const steps = 36;
            const arcPts: PdfStrokePoint[] = [];
            for (let i = 0; i <= steps; i++) {
              const a = angStart + (sweep * i) / steps;
              arcPts.push({
                x: clamp01((ux + Math.cos(a) * rad) / canvasW),
                y: clamp01((uy + Math.sin(a) * rad) / canvasH),
                p: avgPressure,
              });
            }
            return {
              kind: "arc",
              label: "Curved Arc",
              points: arcPts,
              center: centerNorm,
            };
          }
        }
      }
    }
    return null;
  }

  // ==================== CLOSED SHAPES ====================
  if (bboxW < 18 || bboxH < 18) return null;

  const rx = bboxW / 2;
  const ry = bboxH / 2;

  // Radial fit error to ellipse
  let radialErrSum = 0;
  const radiiNorm: number[] = [];
  for (const p of pxPts) {
    const r = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
    radiiNorm.push(r);
    radialErrSum += Math.abs(r - 1);
  }
  const meanRadialErr = radialErrSum / pxPts.length;

  // Simplify closed outline via RDP (tight enough to preserve 5/6-gons, merging close closure endpoints)
  const rawSimplified = rdpSimplify(pxPts, Math.max(5.5, bboxDiag * 0.036));
  const mergedPoly: Array<{ x: number; y: number }> = [];
  const mergeDist = Math.max(14, bboxDiag * 0.12);
  for (const pt of rawSimplified) {
    const prev = mergedPoly[mergedPoly.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= mergeDist) {
      mergedPoly.push(pt);
    }
  }
  const closedPoly =
    mergedPoly.length > 2 &&
    Math.hypot(
      mergedPoly[0].x - mergedPoly[mergedPoly.length - 1].x,
      mergedPoly[0].y - mergedPoly[mergedPoly.length - 1].y
    ) < Math.max(22, bboxDiag * 0.22)
      ? mergedPoly.slice(0, -1)
      : mergedPoly;

  // Prune nearly-collinear spurious mid-edge vertices (turning angle < 24 deg) so true N-gons stay exact
  const poly = [...closedPoly];
  let pruned = true;
  while (pruned && poly.length > 3) {
    pruned = false;
    for (let i = 0; i < poly.length; i++) {
      const prev = poly[(i - 1 + poly.length) % poly.length];
      const cur = poly[i];
      const next = poly[(i + 1) % poly.length];
      const v1x = cur.x - prev.x;
      const v1y = cur.y - prev.y;
      const v2x = next.x - cur.x;
      const v2y = next.y - cur.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 > 1e-3 && l2 > 1e-3) {
        const cosTurn = (v1x * v2x + v1y * v2y) / (l1 * l2);
        if (cosTurn > 0.913) {
          poly.splice(i, 1);
          pruned = true;
          break;
        }
      }
    }
  }

  // Compute average normalized distance from stroke points to the closed polygon's edges
  const computePolyEdgeErr = (verts: Array<{ x: number; y: number }>): number => {
    if (verts.length < 3) return Infinity;
    let errSum = 0;
    for (const p of pxPts) {
      let bestSq = Infinity;
      for (let i = 0; i < verts.length; i++) {
        const a = verts[i];
        const b = verts[(i + 1) % verts.length];
        const dSq = pointToSegmentDistSq(p.x, p.y, a.x, a.y, b.x, b.y);
        if (dSq < bestSq) bestSq = dSq;
      }
      errSum += Math.sqrt(bestSq);
    }
    return errSum / pxPts.length / bboxDiag;
  };
  const meanPolyErr = computePolyEdgeErr(poly);

  // 4. 5-POINT STAR check (alternating radial peaks & valleys, 8–13 simplified vertices)
  if (poly.length >= 8 && poly.length <= 13 && meanRadialErr > 0.16) {
    const vRadii = poly.map((v) => Math.hypot((v.x - cx) / rx, (v.y - cy) / ry));
    const med = [...vRadii].sort((a, b) => a - b)[Math.floor(vRadii.length / 2)];
    let alternations = 0;
    for (let i = 0; i < vRadii.length; i++) {
      const aHigh = vRadii[i] >= med;
      const bHigh = vRadii[(i + 1) % vRadii.length] >= med;
      if (aHigh !== bHigh) alternations++;
    }
    const spread = Math.max(...vRadii) - Math.min(...vRadii);
    if (alternations >= 7 && spread > 0.32) {
      const starR = (rx + ry) / 2;
      return {
        kind: "star",
        label: "Star",
        points: buildStarPx(cx, cy, starR, starR, 5, canvasW, canvasH, avgPressure),
        center: centerNorm,
      };
    }
  }

  // 5. HEART check (twin upper lobes with a top-center cleft + narrow pointed bottom!)
  if (meanRadialErr > 0.12 && pxPts.length >= 16) {
    let topCenterMaxY = -Infinity;
    let topLeftMinY = Infinity;
    let topRightMinY = Infinity;
    let bottomWidthMinX = Infinity;
    let bottomWidthMaxX = -Infinity;
    for (const p of pxPts) {
      const nx = (p.x - cx) / rx;
      const ny = (p.y - cy) / ry;
      if (Math.abs(nx) < 0.22 && ny < 0.15 && ny > topCenterMaxY) topCenterMaxY = ny;
      if (nx < -0.25 && nx > -0.85 && ny < 0 && ny < topLeftMinY) topLeftMinY = ny;
      if (nx > 0.25 && nx < 0.85 && ny < 0 && ny < topRightMinY) topRightMinY = ny;
      if (ny > 0.65) {
        if (nx < bottomWidthMinX) bottomWidthMinX = nx;
        if (nx > bottomWidthMaxX) bottomWidthMaxX = nx;
      }
    }
    const cleftDepth = topCenterMaxY - Math.max(topLeftMinY, topRightMinY);
    const bottomSpan = bottomWidthMaxX - bottomWidthMinX;
    if (
      Number.isFinite(cleftDepth) &&
      cleftDepth > 0.18 &&
      Number.isFinite(bottomSpan) &&
      bottomSpan < 0.68
    ) {
      return {
        kind: "heart",
        label: "Heart",
        points: buildHeartPx(cx, cy, rx, ry, canvasW, canvasH, avgPressure),
        center: centerNorm,
      };
    }
  }

  // 6. TRIANGLE (3 vertices)
  if (poly.length === 3 && meanRadialErr > 0.12) {
    const triPts: PdfStrokePoint[] = [...poly, poly[0]].map((p) => ({
      x: clamp01(p.x / canvasW),
      y: clamp01(p.y / canvasH),
      p: avgPressure,
    }));
    return {
      kind: "triangle",
      label: "Triangle",
      points: triPts,
      center: centerNorm,
    };
  }

  // Compute bounding-box edge alignment for rectangles/squares vs diamonds/parallelograms
  let boxEdgeErrSum = 0;
  for (const p of pxPts) {
    boxEdgeErrSum += Math.min(
      Math.abs(p.x - minX),
      Math.abs(p.x - maxX),
      Math.abs(p.y - minY),
      Math.abs(p.y - maxY)
    );
  }
  const meanBoxEdgeErr = boxEdgeErrSum / pxPts.length / bboxDiag;

  // 7. QUADRILATERALS (Diamond, Square, Rectangle, Parallelogram)
  // Rounded-corner box fallback ONLY when RDP produced >6 vertices (never overrides clean 4/5/6-gons)
  const isBoxLikeRoundedRect =
    poly.length > 6 &&
    meanBoxEdgeErr < 0.042 &&
    meanBoxEdgeErr < meanRadialErr * 0.5;

  if (poly.length === 4 || isBoxLikeRoundedRect) {
    // Check Diamond (vertices sit near top-center, right-middle, bottom-center, left-middle)
    if (poly.length === 4 && meanBoxEdgeErr > 0.06) {
      let diamondScore = 0;
      for (const v of poly) {
        const nx = Math.abs((v.x - cx) / rx);
        const ny = Math.abs((v.y - cy) / ry);
        if ((nx > 0.72 && ny < 0.34) || (ny > 0.72 && nx < 0.34)) {
          diamondScore++;
        }
      }
      if (diamondScore >= 3) {
        const dPts = [
          { x: cx, y: minY },
          { x: maxX, y: cy },
          { x: cx, y: maxY },
          { x: minX, y: cy },
          { x: cx, y: minY },
        ];
        return {
          kind: "diamond",
          label: "Diamond",
          points: dPts.map((pt) => ({
            x: clamp01(pt.x / canvasW),
            y: clamp01(pt.y / canvasH),
            p: avgPressure,
          })),
          center: centerNorm,
        };
      }
    }

    // Check Axis-Aligned Square / Rectangle: all 4 vertices must sit near bbox corners (rejects slanted parallelograms!)
    let boxCornersMatched = 0;
    if (poly.length === 4) {
      for (const v of poly) {
        const nearX = Math.min(Math.abs(v.x - minX), Math.abs(v.x - maxX)) <= bboxW * 0.17;
        const nearY = Math.min(Math.abs(v.y - minY), Math.abs(v.y - maxY)) <= bboxH * 0.17;
        if (nearX && nearY) boxCornersMatched++;
      }
    }
    const isAxisAlignedBox =
      (poly.length === 4 && boxCornersMatched === 4 && meanBoxEdgeErr < 0.075) ||
      isBoxLikeRoundedRect;

    if (isAxisAlignedBox) {
      let left = minX;
      let right = maxX;
      let top = minY;
      let bottom = maxY;
      const aspect = bboxW / bboxH;
      const isSquare = aspect >= 0.84 && aspect <= 1.18;
      if (isSquare) {
        const side = (bboxW + bboxH) / 2;
        left = cx - side / 2;
        right = cx + side / 2;
        top = cy - side / 2;
        bottom = cy + side / 2;
      }
      const corners = [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom },
        { x: left, y: top },
      ];
      return {
        kind: isSquare ? "square" : "rectangle",
        label: isSquare ? "Square" : "Rectangle",
        points: corners.map((c) => ({
          x: clamp01(c.x / canvasW),
          y: clamp01(c.y / canvasH),
          p: avgPressure,
        })),
        center: centerNorm,
      };
    }

    // Slanted 4-vertex Parallelogram / Quad
    if (poly.length === 4 && meanPolyErr < 0.045) {
      return {
        kind: "parallelogram",
        label: "Parallelogram",
        points: [...poly, poly[0]].map((c) => ({
          x: clamp01(c.x / canvasW),
          y: clamp01(c.y / canvasH),
          p: avgPressure,
        })),
        center: centerNorm,
      };
    }
  }

  // 8. PENTAGON (5 clean straight edges fitting tighter than a circle/ellipse)
  if (poly.length === 5 && meanPolyErr < 0.036 && meanPolyErr < meanRadialErr * 0.65) {
    const startAng = Math.atan2(poly[0].y - cy, poly[0].x - cx);
    return {
      kind: "pentagon",
      label: "Pentagon",
      points: buildRegularPolygonPx(cx, cy, rx, ry, 5, startAng, canvasW, canvasH, avgPressure),
      center: centerNorm,
    };
  }

  // 9. HEXAGON (6 clean straight edges fitting tighter than a circle/ellipse)
  if (poly.length === 6 && meanPolyErr < 0.032 && meanPolyErr < meanRadialErr * 0.65) {
    const startAng = Math.atan2(poly[0].y - cy, poly[0].x - cx);
    return {
      kind: "hexagon",
      label: "Hexagon",
      points: buildRegularPolygonPx(cx, cy, rx, ry, 6, startAng, canvasW, canvasH, avgPressure),
      center: centerNorm,
    };
  }

  // 10. CIRCLE / OVAL
  if (meanRadialErr < 0.24) {
    const aspect = rx / ry;
    const isCircle = aspect >= 0.8 && aspect <= 1.25;
    const finalRx = isCircle ? (rx + ry) / 2 : rx;
    const finalRy = isCircle ? (rx + ry) / 2 : ry;
    const steps = 64;
    const circlePts: PdfStrokePoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * Math.PI * 2;
      circlePts.push({
        x: clamp01((cx + Math.cos(theta) * finalRx) / canvasW),
        y: clamp01((cy + Math.sin(theta) * finalRy) / canvasH),
        p: avgPressure,
      });
    }
    return {
      kind: isCircle ? "circle" : "ellipse",
      label: isCircle ? "Circle" : "Oval",
      points: circlePts,
      center: centerNorm,
    };
  }

  return null;
}
