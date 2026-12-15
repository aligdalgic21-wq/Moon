import React, { useMemo, useRef, useState } from "react";
import type {
  MoonSheetTab,
  SheetCellFormat,
  SheetChart,
  SheetChartPaletteId,
  SheetChartType,
  SheetCurrencyCode,
} from "../types/workspace";
import {
  cellKey,
  colIndexToLetter,
  formatCellValue,
  NUM_COLS,
  NUM_ROWS,
  parseCellRef,
  type EvalResult,
} from "../utils/sheetEngine";
import { triggerFileDownload } from "../utils/pdfExport";

export const SHEET_CHART_PALETTES: Record<
  SheetChartPaletteId,
  { name: string; colors: string[] }
> = {
  editorial: {
    name: "Moon Editorial",
    colors: ["#B81D24", "#1D4E89", "#15694E", "#B45309", "#6D285B", "#475569"],
  },
  ocean: {
    name: "Oxford Ocean",
    colors: ["#1D4E89", "#0F766E", "#3B4CCA", "#0369A1", "#334155", "#64748B"],
  },
  forest: {
    name: "Emerald Pine",
    colors: ["#15694E", "#2D6A4F", "#B45309", "#0F766E", "#4D7C0F", "#57534E"],
  },
  terracotta: {
    name: "Crimson & Amber",
    colors: ["#B81D24", "#B45309", "#9A3412", "#6D285B", "#D97706", "#78716C"],
  },
  monochrome: {
    name: "Charcoal Ink",
    colors: ["#1C1917", "#57534E", "#78716C", "#A8A29E", "#292524", "#B81D24"],
  },
};

export interface ExtractedSeries {
  col: number;
  name: string;
  values: number[];
  numberFormat?: SheetCellFormat["numberFormat"];
}

export interface ExtractedChartData {
  labels: string[];
  numericLabels: Array<number | null>;
  series: ExtractedSeries[];
}

const TOTAL_LABEL_RE = /^(total|subtotal|grand\s+total|quarter\s+total|pipeline\s+total|average|net\s+total)\b/i;

export function getColumnHeaderName(
  tab: MoonSheetTab,
  evaluatedMap: Map<string, EvalResult>,
  col: number
): string {
  const headerVal = evaluatedMap.get(cellKey(col, 0));
  const text = String(headerVal ?? "").trim();
  return text || `Column ${colIndexToLetter(col)}`;
}

export function detectSheetColumns(
  tab: MoonSheetTab,
  evaluatedMap: Map<string, EvalResult>
): {
  populatedCols: Array<{ col: number; letter: string; header: string; hasNumbers: boolean }>;
  maxRow: number;
} {
  let maxRow = 1;
  const colHasContent = new Set<number>();
  const colHasNumbers = new Set<number>();

  for (const [k, cell] of Object.entries(tab.cells)) {
    if (!cell.raw.trim()) continue;
    const p = parseCellRef(k);
    if (!p) continue;
    colHasContent.add(p.col);
    maxRow = Math.max(maxRow, p.row + 1);
    if (p.row >= 1) {
      const val = evaluatedMap.get(k);
      if (typeof val === "number" && Number.isFinite(val)) {
        colHasNumbers.add(p.col);
      }
    }
  }

  const populatedCols = Array.from(colHasContent)
    .sort((a, b) => a - b)
    .map((col) => ({
      col,
      letter: colIndexToLetter(col),
      header: getColumnHeaderName(tab, evaluatedMap, col),
      hasNumbers: colHasNumbers.has(col),
    }));

  return { populatedCols, maxRow: Math.min(NUM_ROWS, Math.max(maxRow, 2)) };
}

export function detectDefaultChartConfig(
  tab: MoonSheetTab,
  evaluatedMap: Map<string, EvalResult>,
  selectionRange?: { start: string; end: string } | null,
  preferredType: SheetChartType = "column"
): Omit<SheetChart, "id" | "x" | "y" | "w" | "h"> {
  let startRow = 2;
  let endRow = 10;
  let labelCol = 0;
  let valueCols: number[] = [];

  if (selectionRange) {
    const s = parseCellRef(selectionRange.start);
    const e = parseCellRef(selectionRange.end);
    if (s && e && (s.col !== e.col || s.row !== e.row)) {
      const minC = Math.min(s.col, e.col);
      const maxC = Math.max(s.col, e.col);
      const minR = Math.min(s.row, e.row);
      const maxR = Math.max(s.row, e.row);

      labelCol = minC;
      // If first row in selection looks like text headers while row+1 has numbers, start data at minR + 2 (1-based)
      let firstRowHasNums = false;
      for (let c = minC + 1; c <= maxC; c++) {
        if (typeof evaluatedMap.get(cellKey(c, minR)) === "number") {
          firstRowHasNums = true;
        }
      }
      startRow = !firstRowHasNums && maxR > minR ? minR + 2 : minR + 1;
      endRow = maxR + 1;

      const numericCols: number[] = [];
      for (let c = minC; c <= maxC; c++) {
        if (c === labelCol && maxC > minC) continue;
        let hasNum = false;
        for (let r = startRow - 1; r <= endRow - 1; r++) {
          if (typeof evaluatedMap.get(cellKey(c, r)) === "number") {
            hasNum = true;
            break;
          }
        }
        if (hasNum) numericCols.push(c);
      }
      valueCols = numericCols.length > 0 ? numericCols.slice(0, 4) : [Math.min(NUM_COLS - 1, labelCol + 1)];
    }
  }

  if (valueCols.length === 0) {
    const { populatedCols, maxRow } = detectSheetColumns(tab, evaluatedMap);
    const firstTextCol = populatedCols.find((c) => !c.hasNumbers);
    labelCol = firstTextCol ? firstTextCol.col : populatedCols[0]?.col ?? 0;

    const numericCols = populatedCols
      .filter((c) => c.hasNumbers && c.col !== labelCol)
      .map((c) => c.col);

    if (numericCols.length > 0) {
      valueCols = numericCols.slice(0, preferredType === "pie" || preferredType === "donut" ? 1 : 2);
    } else {
      const fallbackNum = populatedCols.find((c) => c.hasNumbers);
      valueCols = [fallbackNum ? fallbackNum.col : Math.min(NUM_COLS - 1, labelCol + 1)];
    }

    // Check if row 1 (index 0) is a header row
    const row0HasNumbersInValues = valueCols.some(
      (c) => typeof evaluatedMap.get(cellKey(c, 0)) === "number"
    );
    startRow = row0HasNumbersInValues ? 1 : 2;
    endRow = Math.max(startRow, maxRow);
  }

  const seriesNames = valueCols.map((c) => getColumnHeaderName(tab, evaluatedMap, c));
  const labelHeader = getColumnHeaderName(tab, evaluatedMap, labelCol);
  const title =
    seriesNames.length === 1
      ? `${seriesNames[0]} by ${labelHeader}`
      : seriesNames.length === 2
      ? `${seriesNames[0]} vs ${seriesNames[1]}`
      : `${tab.name} Overview`;

  return {
    title,
    type: preferredType,
    labelCol,
    valueCols,
    startRow,
    endRow,
    palette: "editorial",
    showLegend: valueCols.length > 1 || preferredType === "pie" || preferredType === "donut",
    showLabels: preferredType === "bar" || preferredType === "pie" || preferredType === "donut",
    showGrid: true,
    excludeTotals: true,
  };
}

export function extractChartDataset(
  tab: MoonSheetTab,
  evaluatedMap: Map<string, EvalResult>,
  chart: SheetChart
): ExtractedChartData {
  const safeStart = Math.max(1, Math.min(NUM_ROWS, Math.min(chart.startRow, chart.endRow)));
  const safeEnd = Math.max(1, Math.min(NUM_ROWS, Math.max(chart.startRow, chart.endRow)));
  const cols = chart.valueCols.length > 0 ? chart.valueCols : [Math.min(NUM_COLS - 1, chart.labelCol + 1)];

  const rawRows: Array<{
    rowNum: number;
    label: string;
    numericLabel: number | null;
    values: number[];
    isTotal: boolean;
  }> = [];

  for (let rowNum = safeStart; rowNum <= safeEnd; rowNum++) {
    const r = rowNum - 1;
    const labelRaw = evaluatedMap.get(cellKey(chart.labelCol, r));
    const labelStr = String(labelRaw ?? "").trim();
    const numericLabel =
      typeof labelRaw === "number" && Number.isFinite(labelRaw) ? labelRaw : null;

    const values: number[] = [];
    let hasAnyNumber = false;
    for (const c of cols) {
      const v = evaluatedMap.get(cellKey(c, r));
      if (typeof v === "number" && Number.isFinite(v)) {
        values.push(v);
        hasAnyNumber = true;
      } else {
        values.push(NaN);
      }
    }

    if (!hasAnyNumber) continue;

    const displayLabel = labelStr || `Row ${rowNum}`;
    const isTotal = TOTAL_LABEL_RE.test(displayLabel);
    rawRows.push({
      rowNum,
      label: displayLabel,
      numericLabel,
      values: values.map((v) => (Number.isNaN(v) ? 0 : v)),
      isTotal,
    });
  }

  const filtered =
    chart.excludeTotals && rawRows.some((row) => !row.isTotal)
      ? rawRows.filter((row) => !row.isTotal)
      : rawRows;

  const series: ExtractedSeries[] = cols.map((col, sIdx) => {
    // Infer number format from first formatted cell in this column within row range
    let numberFormat: SheetCellFormat["numberFormat"] | undefined;
    for (let rowNum = safeStart; rowNum <= safeEnd; rowNum++) {
      const fmt = tab.cells[cellKey(col, rowNum - 1)]?.format?.numberFormat;
      if (fmt && fmt !== "general") {
        numberFormat = fmt;
        break;
      }
    }
    return {
      col,
      name: getColumnHeaderName(tab, evaluatedMap, col),
      values: filtered.map((row) => row.values[sIdx] ?? 0),
      numberFormat,
    };
  });

  return {
    labels: filtered.map((r) => r.label),
    numericLabels: filtered.map((r) => r.numericLabel),
    series,
  };
}

function compactNumber(val: number, fmt?: SheetCellFormat["numberFormat"], currency: SheetCurrencyCode = "USD"): string {
  if (fmt === "percent") {
    return `${(val * 100).toFixed(0)}%`;
  }
  const abs = Math.abs(val);
  const symbol =
    fmt === "currency"
      ? currency === "EUR"
        ? "€"
        : currency === "GBP"
        ? "£"
        : currency === "JPY"
        ? "¥"
        : "$"
      : "";
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${symbol}${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}${symbol}${Number.isInteger(abs) ? abs : abs.toFixed(1)}`;
}

function formatFullValue(
  val: number,
  fmt?: SheetCellFormat["numberFormat"],
  currency: SheetCurrencyCode = "USD"
): string {
  if (fmt && fmt !== "general") {
    return formatCellValue(val, { numberFormat: fmt }, currency);
  }
  return Number.isInteger(val) ? val.toLocaleString() : val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function niceScale(minVal: number, maxVal: number, tickCount = 5): { min: number; max: number; ticks: number[] } {
  let lo = Math.min(0, minVal);
  let hi = Math.max(0, maxVal);
  if (lo === hi) {
    hi = lo === 0 ? 10 : lo + Math.abs(lo) * 0.2 + 1;
  }
  const range = hi - lo;
  const roughStep = range / Math.max(1, tickCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  let stepMag = 1;
  if (norm <= 1) stepMag = 1;
  else if (norm <= 2) stepMag = 2;
  else if (norm <= 2.5) stepMag = 2.5;
  else if (norm <= 5) stepMag = 5;
  else stepMag = 10;
  const step = stepMag * mag;
  const niceMin = Math.floor(lo / step) * step;
  const niceMax = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(Math.round(v * 1e9) / 1e9);
  }
  return { min: niceMin, max: niceMax, ticks };
}

function truncateLabel(text: string, maxLen: number): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const startOuter = polarToCartesian(cx, cy, outerR, endAngle);
  const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  if (innerR <= 0) {
    return [
      `M ${cx} ${cy}`,
      `L ${startOuter.x} ${startOuter.y}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 0 ${endOuter.x} ${endOuter.y}`,
      "Z",
    ].join(" ");
  }

  const startInner = polarToCartesian(cx, cy, innerR, startAngle);
  const endInner = polarToCartesian(cx, cy, innerR, endAngle);
  return [
    `M ${startOuter.x} ${startOuter.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${endOuter.x} ${endOuter.y}`,
    `L ${startInner.x} ${startInner.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${endInner.x} ${endInner.y}`,
    "Z",
  ].join(" ");
}

export function exportChartSvgElement(
  svgEl: SVGSVGElement | null,
  title: string,
  format: "svg" | "png"
): Promise<boolean> {
  return new Promise((resolve) => {
    if (!svgEl) {
      resolve(false);
      return;
    }

    const vb = svgEl.viewBox.baseVal;
    const width = vb && vb.width > 0 ? vb.width : svgEl.clientWidth || 560;
    const height = vb && vb.height > 0 ? vb.height : svgEl.clientHeight || 340;
    const headerPad = 40;
    const outW = Math.round(width + 32);
    const outH = Math.round(height + headerPad + 20);

    const cloned = svgEl.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    cloned.setAttribute("x", "16");
    cloned.setAttribute("y", String(headerPad));
    cloned.setAttribute("width", String(width));
    cloned.setAttribute("height", String(height));

    const safeTitle = title
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    const innerSvgMarkup = new XMLSerializer().serializeToString(cloned);
    const wrapperMarkup = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${outW} ${outH}">
  <rect width="100%" height="100%" rx="12" fill="#FFFFFF" />
  <text x="20" y="28" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="15" font-weight="700" fill="#1C1917">${safeTitle}</text>
  ${innerSvgMarkup}
</svg>`;

    const slug = (title || "moon-chart").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "moon-chart";

    if (format === "svg") {
      triggerFileDownload(wrapperMarkup, `${slug}.svg`, "image/svg+xml;charset=utf-8");
      resolve(true);
      return;
    }

    const svgBlob = new Blob([wrapperMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = outW * scale;
      canvas.height = outH * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(false);
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, 0, 0, outW, outH);
      URL.revokeObjectURL(url);

      canvas.toBlob((pngBlob) => {
        if (!pngBlob) {
          resolve(false);
          return;
        }
        triggerFileDownload(pngBlob, `${slug}.png`, "image/png");
        resolve(true);
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
}

interface TooltipState {
  title: string;
  detail: string;
  color: string;
  x: number;
  y: number;
}

interface SheetChartGraphicProps {
  tab: MoonSheetTab;
  evaluatedMap: Map<string, EvalResult>;
  chart: SheetChart;
  currency?: SheetCurrencyCode;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  compact?: boolean;
}

export const SheetChartGraphic: React.FC<SheetChartGraphicProps> = ({
  tab,
  evaluatedMap,
  chart,
  currency = "USD",
  svgRef: externalSvgRef,
  compact = false,
}) => {
  const internalSvgRef = useRef<SVGSVGElement | null>(null);
  const svgRef = externalSvgRef ?? internalSvgRef;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const palette = SHEET_CHART_PALETTES[chart.palette]?.colors ?? SHEET_CHART_PALETTES.editorial.colors;

  const dataset = useMemo(
    () => extractChartDataset(tab, evaluatedMap, chart),
    [tab, evaluatedMap, chart]
  );

  const showTip = (e: React.MouseEvent, title: string, detail: string, color: string, key: string) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHoveredKey(key);
    setTooltip({
      title,
      detail,
      color,
      x: Math.min(rect.width - 150, Math.max(8, e.clientX - rect.left + 10)),
      y: Math.max(8, e.clientY - rect.top - 48),
    });
  };

  const clearTip = () => {
    setHoveredKey(null);
    setTooltip(null);
  };

  if (dataset.labels.length === 0 || dataset.series.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center rounded-lg border border-dashed border-[#E6DEDE] bg-[#FAF8F8] p-4 text-center">
        <div className="text-xs font-bold text-[#44403C]">No numeric data in selected range</div>
        <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-[#78716C]">
          Type labels in Column {colIndexToLetter(chart.labelCol)} and numbers in{" "}
          {chart.valueCols.map((c) => `Column ${colIndexToLetter(c)}`).join(", ")} (rows{" "}
          {chart.startRow}–{chart.endRow}), or adjust the chart range.
        </p>
      </div>
    );
  }

  const vw = compact ? 460 : 560;
  const vh = compact ? 250 : 290;
  const primaryFmt = dataset.series[0]?.numberFormat;
  const isSingleSeries = dataset.series.length === 1;

  // Render Pie / Donut
  const renderPieOrDonut = () => {
    const s = dataset.series[0];
    const items = dataset.labels
      .map((label, idx) => ({
        label,
        value: Math.max(0, s.values[idx] ?? 0),
        color: palette[idx % palette.length],
      }))
      .filter((d) => d.value > 0);

    const total = items.reduce((acc, item) => acc + item.value, 0);
    if (total <= 0) {
      return (
        <div className="flex h-full items-center justify-center text-xs text-[#78716C]">
          Pie and donut charts require positive values.
        </div>
      );
    }

    const cx = chart.showLegend ? vw * 0.36 : vw * 0.5;
    const cy = vh * 0.5;
    const outerR = Math.min(vw * (chart.showLegend ? 0.28 : 0.36), vh * 0.42);
    const innerR = chart.type === "donut" ? outerR * 0.56 : 0;

    let currentAngle = 0;
    const slices = items.map((item, idx) => {
      const pct = (item.value / total) * 100;
      const sweep = (item.value / total) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;
      const midAngle = startAngle + sweep / 2;
      const labelPos = polarToCartesian(cx, cy, innerR > 0 ? (outerR + innerR) / 2 : outerR * 0.65, midAngle);
      return { ...item, idx, pct, startAngle, endAngle, labelPos };
    });

    const hoveredSlice = slices.find((sl) => `slice-${sl.idx}` === hoveredKey);

    return (
      <svg
        ref={svgRef}
        viewBox={`0 0 ${vw} ${vh}`}
        className="h-full w-full select-none"
        role="img"
        aria-label={chart.title}
      >
        {slices.map((sl) => {
          const k = `slice-${sl.idx}`;
          const isHov = hoveredKey === k;
          const isFullCircle = sl.endAngle - sl.startAngle >= 359.99;

          return (
            <g
              key={k}
              onMouseMove={(e) =>
                showTip(
                  e,
                  sl.label,
                  `${formatFullValue(sl.value, s.numberFormat, currency)} (${sl.pct.toFixed(1)}%)`,
                  sl.color,
                  k
                )
              }
              onMouseLeave={clearTip}
              className="cursor-pointer transition-opacity"
              style={{ opacity: hoveredKey && !isHov ? 0.55 : 1 }}
            >
              {isFullCircle ? (
                innerR > 0 ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={(outerR + innerR) / 2}
                    fill="none"
                    stroke={sl.color}
                    strokeWidth={outerR - innerR}
                  />
                ) : (
                  <circle cx={cx} cy={cy} r={outerR} fill={sl.color} />
                )
              ) : (
                <path
                  d={describeArcSlice(cx, cy, isHov ? outerR + 4 : outerR, innerR, sl.startAngle, sl.endAngle)}
                  fill={sl.color}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              )}
              {chart.showLabels && sl.pct >= 7 && (
                <text
                  x={sl.labelPos.x}
                  y={sl.labelPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#FFFFFF"
                  fontSize={10}
                  fontWeight={700}
                  fontFamily="Inter, system-ui, sans-serif"
                  pointerEvents="none"
                >
                  {sl.pct.toFixed(0)}%
                </text>
              )}
            </g>
          );
        })}

        {chart.type === "donut" && (
          <g pointerEvents="none">
            <text
              x={cx}
              y={cy - 8}
              textAnchor="middle"
              fill="#78716C"
              fontSize={10}
              fontWeight={600}
              fontFamily="Inter, system-ui, sans-serif"
            >
              {hoveredSlice ? truncateLabel(hoveredSlice.label, 14) : "Total"}
            </text>
            <text
              x={cx}
              y={cy + 10}
              textAnchor="middle"
              fill="#1C1917"
              fontSize={14}
              fontWeight={800}
              fontFamily="Inter, system-ui, sans-serif"
            >
              {hoveredSlice
                ? compactNumber(hoveredSlice.value, s.numberFormat, currency)
                : compactNumber(total, s.numberFormat, currency)}
            </text>
          </g>
        )}

        {chart.showLegend && (
          <g transform={`translate(${Math.round(vw * 0.67)}, ${Math.max(18, cy - Math.min(slices.length, 8) * 11)})`}>
            {slices.slice(0, 9).map((sl, i) => (
              <g
                key={`leg-${sl.idx}`}
                transform={`translate(0, ${i * 22})`}
                onMouseMove={(e) =>
                  showTip(
                    e,
                    sl.label,
                    `${formatFullValue(sl.value, s.numberFormat, currency)} (${sl.pct.toFixed(1)}%)`,
                    sl.color,
                    `slice-${sl.idx}`
                  )
                }
                onMouseLeave={clearTip}
                className="cursor-pointer"
              >
                <rect x={0} y={2} width={10} height={10} rx={3} fill={sl.color} />
                <text
                  x={16}
                  y={10.5}
                  fill="#292524"
                  fontSize={10.5}
                  fontWeight={600}
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {truncateLabel(sl.label, 15)}
                </text>
                <text
                  x={vw * 0.3}
                  y={10.5}
                  textAnchor="end"
                  fill="#78716C"
                  fontSize={10}
                  fontWeight={600}
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {sl.pct.toFixed(0)}%
                </text>
              </g>
            ))}
          </g>
        )}
      </svg>
    );
  };

  // Render Horizontal Bar Chart
  const renderHorizontalBar = () => {
    const padLeft = 108;
    const padRight = chart.showLabels ? 56 : 20;
    const padTop = chart.showLegend && !isSingleSeries ? 30 : 14;
    const padBottom = 26;
    const plotW = vw - padLeft - padRight;
    const plotH = vh - padTop - padBottom;

    const allVals = dataset.series.flatMap((s) => s.values);
    const scale = niceScale(Math.min(...allVals), Math.max(...allVals), 5);
    const span = scale.max - scale.min || 1;
    const toX = (v: number) => padLeft + ((v - scale.min) / span) * plotW;
    const zeroX = toX(0);

    const rowCount = dataset.labels.length;
    const groupH = plotH / Math.max(1, rowCount);
    const seriesCount = dataset.series.length;
    const barGap = 2;
    const usableH = Math.min(groupH * 0.76, seriesCount * 22);
    const barH = Math.max(6, (usableH - barGap * (seriesCount - 1)) / seriesCount);

    return (
      <svg ref={svgRef} viewBox={`0 0 ${vw} ${vh}`} className="h-full w-full select-none" role="img" aria-label={chart.title}>
        {/* Legend */}
        {chart.showLegend && !isSingleSeries && (
          <g transform={`translate(${padLeft}, 6)`}>
            {dataset.series.map((s, si) => (
              <g key={s.col} transform={`translate(${si * 110}, 0)`}>
                <rect x={0} y={2} width={10} height={10} rx={2.5} fill={palette[si % palette.length]} />
                <text x={14} y={10.5} fill="#44403C" fontSize={10.5} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
                  {truncateLabel(s.name, 13)}
                </text>
              </g>
            ))}
          </g>
        )}

        {/* Vertical gridlines & X ticks */}
        {scale.ticks.map((tick) => {
          const x = toX(tick);
          return (
            <g key={`xt-${tick}`}>
              {chart.showGrid && (
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={padTop + plotH}
                  stroke={tick === 0 ? "#D6CACA" : "#F0EAEA"}
                  strokeWidth={tick === 0 ? 1.2 : 1}
                />
              )}
              <text
                x={x}
                y={padTop + plotH + 15}
                textAnchor="middle"
                fill="#78716C"
                fontSize={9.5}
                fontFamily="Inter, system-ui, sans-serif"
              >
                {compactNumber(tick, primaryFmt, currency)}
              </text>
            </g>
          );
        })}

        {/* Bars */}
        {dataset.labels.map((label, ri) => {
          const cy = padTop + ri * groupH + groupH / 2;
          const groupStartY = cy - usableH / 2;

          return (
            <g key={`row-${ri}`}>
              <text
                x={padLeft - 8}
                y={cy}
                textAnchor="end"
                dominantBaseline="central"
                fill="#292524"
                fontSize={10.5}
                fontWeight={600}
                fontFamily="Inter, system-ui, sans-serif"
              >
                {truncateLabel(label, 14)}
              </text>
              {dataset.series.map((s, si) => {
                const v = s.values[ri] ?? 0;
                const xVal = toX(v);
                const x = Math.min(zeroX, xVal);
                const w = Math.max(2, Math.abs(xVal - zeroX));
                const y = groupStartY + si * (barH + barGap);
                const color = isSingleSeries
                  ? palette[ri % palette.length]
                  : palette[si % palette.length];
                const k = `hbar-${ri}-${si}`;
                const isHov = hoveredKey === k;

                return (
                  <g
                    key={k}
                    onMouseMove={(e) =>
                      showTip(
                        e,
                        `${label} · ${s.name}`,
                        formatFullValue(v, s.numberFormat, currency),
                        color,
                        k
                      )
                    }
                    onMouseLeave={clearTip}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={barH}
                      rx={3}
                      fill={color}
                      opacity={hoveredKey && !isHov ? 0.55 : 1}
                    />
                    {chart.showLabels && (
                      <text
                        x={v >= 0 ? x + w + 5 : x - 5}
                        y={y + barH / 2}
                        textAnchor={v >= 0 ? "start" : "end"}
                        dominantBaseline="central"
                        fill="#44403C"
                        fontSize={9.5}
                        fontWeight={700}
                        fontFamily="Inter, system-ui, sans-serif"
                        pointerEvents="none"
                      >
                        {compactNumber(v, s.numberFormat, currency)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    );
  };

  // Render Column / Line / Area Chart
  const renderCartesian = () => {
    const padLeft = 56;
    const padRight = 18;
    const padTop = chart.showLegend && !isSingleSeries ? 32 : 16;
    const padBottom = 42;
    const plotW = vw - padLeft - padRight;
    const plotH = vh - padTop - padBottom;

    const allVals = dataset.series.flatMap((s) => s.values);
    const scale = niceScale(Math.min(...allVals), Math.max(...allVals), 5);
    const span = scale.max - scale.min || 1;
    const toY = (v: number) => padTop + plotH - ((v - scale.min) / span) * plotH;
    const zeroY = toY(0);

    const n = dataset.labels.length;
    const slotW = plotW / Math.max(1, n);
    const seriesCount = dataset.series.length;

    return (
      <svg ref={svgRef} viewBox={`0 0 ${vw} ${vh}`} className="h-full w-full select-none" role="img" aria-label={chart.title}>
        <defs>
          {dataset.series.map((s, si) => {
            const color = palette[si % palette.length];
            return (
              <linearGradient key={`grad-${s.col}`} id={`moon-area-grad-${chart.id}-${si}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.28" />
                <stop offset="100%" stopColor={color} stopOpacity="0.02" />
              </linearGradient>
            );
          })}
        </defs>

        {/* Legend */}
        {chart.showLegend && (
          <g transform={`translate(${padLeft}, 6)`}>
            {dataset.series.map((s, si) => (
              <g key={s.col} transform={`translate(${si * 116}, 0)`}>
                <rect x={0} y={2} width={10} height={10} rx={2.5} fill={palette[si % palette.length]} />
                <text x={14} y={10.5} fill="#44403C" fontSize={10.5} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
                  {truncateLabel(s.name, 14)}
                </text>
              </g>
            ))}
          </g>
        )}

        {/* Horizontal gridlines & Y ticks */}
        {scale.ticks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={`yt-${tick}`}>
              {chart.showGrid && (
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke={tick === 0 ? "#D6CACA" : "#F0EAEA"}
                  strokeWidth={tick === 0 ? 1.2 : 1}
                />
              )}
              <text
                x={padLeft - 8}
                y={y}
                textAnchor="end"
                dominantBaseline="central"
                fill="#78716C"
                fontSize={9.5}
                fontFamily="Inter, system-ui, sans-serif"
              >
                {compactNumber(tick, primaryFmt, currency)}
              </text>
            </g>
          );
        })}

        {/* X-axis category labels */}
        {dataset.labels.map((label, ri) => {
          const cx = padLeft + ri * slotW + slotW / 2;
          const maxChars = n > 8 ? 7 : n > 5 ? 10 : 14;
          return (
            <text
              key={`xl-${ri}`}
              x={cx}
              y={padTop + plotH + 17}
              textAnchor="middle"
              fill="#44403C"
              fontSize={9.5}
              fontWeight={600}
              fontFamily="Inter, system-ui, sans-serif"
            >
              {truncateLabel(label, maxChars)}
            </text>
          );
        })}

        {/* Column Bars */}
        {chart.type === "column" &&
          dataset.labels.map((label, ri) => {
            const cx = padLeft + ri * slotW + slotW / 2;
            const groupW = Math.min(slotW * 0.72, seriesCount * 34);
            const gap = seriesCount > 1 ? 3 : 0;
            const barW = Math.max(8, (groupW - gap * (seriesCount - 1)) / seriesCount);
            const startX = cx - groupW / 2;

            return (
              <g key={`colgrp-${ri}`}>
                {dataset.series.map((s, si) => {
                  const v = s.values[ri] ?? 0;
                  const yVal = toY(v);
                  const y = Math.min(zeroY, yVal);
                  const h = Math.max(2, Math.abs(yVal - zeroY));
                  const x = startX + si * (barW + gap);
                  const color = isSingleSeries
                    ? palette[ri % palette.length]
                    : palette[si % palette.length];
                  const k = `col-${ri}-${si}`;
                  const isHov = hoveredKey === k;

                  return (
                    <g
                      key={k}
                      onMouseMove={(e) =>
                        showTip(
                          e,
                          `${label} · ${s.name}`,
                          formatFullValue(v, s.numberFormat, currency),
                          color,
                          k
                        )
                      }
                      onMouseLeave={clearTip}
                      className="cursor-pointer"
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={h}
                        rx={3.5}
                        fill={color}
                        opacity={hoveredKey && !isHov ? 0.55 : 1}
                      />
                      {chart.showLabels && (
                        <text
                          x={x + barW / 2}
                          y={v >= 0 ? y - 5 : y + h + 11}
                          textAnchor="middle"
                          fill="#44403C"
                          fontSize={9}
                          fontWeight={700}
                          fontFamily="Inter, system-ui, sans-serif"
                          pointerEvents="none"
                        >
                          {compactNumber(v, s.numberFormat, currency)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

        {/* Line / Area */}
        {(chart.type === "line" || chart.type === "area") &&
          dataset.series.map((s, si) => {
            const color = palette[si % palette.length];
            const points = s.values.map((v, ri) => ({
              x: padLeft + ri * slotW + slotW / 2,
              y: toY(v),
              v,
              label: dataset.labels[ri],
            }));
            const linePath = points
              .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
              .join(" ");
            const areaPath =
              points.length > 0
                ? `${linePath} L ${points[points.length - 1].x} ${zeroY} L ${points[0].x} ${zeroY} Z`
                : "";

            return (
              <g key={`series-${s.col}`}>
                {chart.type === "area" && areaPath && (
                  <path d={areaPath} fill={`url(#moon-area-grad-${chart.id}-${si})`} />
                )}
                <path
                  d={linePath}
                  fill="none"
                  stroke={color}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {points.map((pt, ri) => {
                  const k = `pt-${si}-${ri}`;
                  const isHov = hoveredKey === k;
                  return (
                    <g
                      key={k}
                      onMouseMove={(e) =>
                        showTip(
                          e,
                          `${pt.label} · ${s.name}`,
                          formatFullValue(pt.v, s.numberFormat, currency),
                          color,
                          k
                        )
                      }
                      onMouseLeave={clearTip}
                      className="cursor-pointer"
                    >
                      <circle cx={pt.x} cy={pt.y} r={10} fill="transparent" />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHov ? 5.5 : 4}
                        fill={color}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                      {chart.showLabels && (
                        <text
                          x={pt.x}
                          y={pt.y - 9}
                          textAnchor="middle"
                          fill="#44403C"
                          fontSize={9}
                          fontWeight={700}
                          fontFamily="Inter, system-ui, sans-serif"
                          pointerEvents="none"
                        >
                          {compactNumber(pt.v, s.numberFormat, currency)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
      </svg>
    );
  };

  // Render Scatter Plot
  const renderScatter = () => {
    const padLeft = 56;
    const padRight = 22;
    const padTop = chart.showLegend ? 32 : 16;
    const padBottom = 42;
    const plotW = vw - padLeft - padRight;
    const plotH = vh - padTop - padBottom;

    // Determine X values: if 2+ valueCols, use valueCols[0] as X and valueCols[1..] as Y series;
    // else if labelCol is numeric, use labelCol as X; else use 1..N index
    const useFirstSeriesAsX = dataset.series.length >= 2;
    const xValues = useFirstSeriesAsX
      ? dataset.series[0].values
      : dataset.numericLabels.every((v) => v !== null)
      ? (dataset.numericLabels as number[])
      : dataset.labels.map((_, i) => i + 1);
    const xTitle = useFirstSeriesAsX
      ? dataset.series[0].name
      : dataset.numericLabels.every((v) => v !== null)
      ? getColumnHeaderName(tab, evaluatedMap, chart.labelCol)
      : "Item Index";
    const xFmt = useFirstSeriesAsX ? dataset.series[0].numberFormat : undefined;

    const ySeriesList = useFirstSeriesAsX ? dataset.series.slice(1) : dataset.series;
    const xScale = niceScale(Math.min(...xValues), Math.max(...xValues), 5);
    const allY = ySeriesList.flatMap((s) => s.values);
    const yScale = niceScale(Math.min(...allY), Math.max(...allY), 5);

    const xSpan = xScale.max - xScale.min || 1;
    const ySpan = yScale.max - yScale.min || 1;
    const toX = (v: number) => padLeft + ((v - xScale.min) / xSpan) * plotW;
    const toY = (v: number) => padTop + plotH - ((v - yScale.min) / ySpan) * plotH;

    return (
      <svg ref={svgRef} viewBox={`0 0 ${vw} ${vh}`} className="h-full w-full select-none" role="img" aria-label={chart.title}>
        {chart.showLegend && (
          <g transform={`translate(${padLeft}, 6)`}>
            {ySeriesList.map((s, si) => (
              <g key={s.col} transform={`translate(${si * 124}, 0)`}>
                <circle cx={5} cy={7} r={4.5} fill={palette[si % palette.length]} />
                <text x={14} y={10.5} fill="#44403C" fontSize={10.5} fontWeight={600} fontFamily="Inter, system-ui, sans-serif">
                  {truncateLabel(s.name, 14)}
                </text>
              </g>
            ))}
          </g>
        )}

        {/* Gridlines */}
        {yScale.ticks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={`sy-${tick}`}>
              {chart.showGrid && (
                <line x1={padLeft} y1={y} x2={padLeft + plotW} y2={y} stroke="#F0EAEA" strokeWidth={1} />
              )}
              <text x={padLeft - 8} y={y} textAnchor="end" dominantBaseline="central" fill="#78716C" fontSize={9.5} fontFamily="Inter, system-ui, sans-serif">
                {compactNumber(tick, ySeriesList[0]?.numberFormat, currency)}
              </text>
            </g>
          );
        })}
        {xScale.ticks.map((tick) => {
          const x = toX(tick);
          return (
            <g key={`sx-${tick}`}>
              {chart.showGrid && (
                <line x1={x} y1={padTop} x2={x} y2={padTop + plotH} stroke="#F0EAEA" strokeWidth={1} />
              )}
              <text x={x} y={padTop + plotH + 15} textAnchor="middle" fill="#78716C" fontSize={9.5} fontFamily="Inter, system-ui, sans-serif">
                {compactNumber(tick, xFmt, currency)}
              </text>
            </g>
          );
        })}

        {/* X Axis Label */}
        <text
          x={padLeft + plotW / 2}
          y={vh - 5}
          textAnchor="middle"
          fill="#57534E"
          fontSize={10}
          fontWeight={700}
          fontFamily="Inter, system-ui, sans-serif"
        >
          {xTitle}
        </text>

        {/* Points */}
        {ySeriesList.map((s, si) => {
          const color = palette[si % palette.length];
          return s.values.map((yv, ri) => {
            const xv = xValues[ri] ?? 0;
            const px = toX(xv);
            const py = toY(yv);
            const k = `sc-${si}-${ri}`;
            const isHov = hoveredKey === k;
            return (
              <g
                key={k}
                onMouseMove={(e) =>
                  showTip(
                    e,
                    dataset.labels[ri],
                    `${xTitle}: ${formatFullValue(xv, xFmt, currency)} · ${s.name}: ${formatFullValue(yv, s.numberFormat, currency)}`,
                    color,
                    k
                  )
                }
                onMouseLeave={clearTip}
                className="cursor-pointer"
              >
                <circle cx={px} cy={py} r={11} fill="transparent" />
                <circle
                  cx={px}
                  cy={py}
                  r={isHov ? 7 : 5.5}
                  fill={color}
                  fillOpacity={0.88}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                {chart.showLabels && (
                  <text
                    x={px}
                    y={py - 9}
                    textAnchor="middle"
                    fill="#44403C"
                    fontSize={8.5}
                    fontWeight={600}
                    fontFamily="Inter, system-ui, sans-serif"
                    pointerEvents="none"
                  >
                    {truncateLabel(dataset.labels[ri], 10)}
                  </text>
                )}
              </g>
            );
          });
        })}
      </svg>
    );
  };

  return (
    <div ref={containerRef} className="relative h-full w-full">
      {chart.type === "pie" || chart.type === "donut"
        ? renderPieOrDonut()
        : chart.type === "bar"
        ? renderHorizontalBar()
        : chart.type === "scatter"
        ? renderScatter()
        : renderCartesian()}

      {tooltip && (
        <div
          className="pointer-events-none absolute z-40 rounded-lg border border-[#E6DEDE] bg-[#1C1917] px-2.5 py-1.5 text-[11px] text-white shadow-lg"
          style={{ left: tooltip.x, top: tooltip.y, maxWidth: 220 }}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: tooltip.color }}
            />
            <span className="truncate">{tooltip.title}</span>
          </div>
          <div className="mt-0.5 font-mono-code text-[11px] text-[#F5F0F0]">{tooltip.detail}</div>
        </div>
      )}
    </div>
  );
};
