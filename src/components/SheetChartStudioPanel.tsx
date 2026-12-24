import React, { useMemo, useRef } from "react";
import {
  AreaChart,
  BarChart3,
  BarChartHorizontal,
  CircleDot,
  Copy,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LineChart,
  PieChart,
  Plus,
  RefreshCw,
  ScatterChart,
  Trash2,
  X,
} from "lucide-react";
import type {
  MoonSheetTab,
  SheetChart,
  SheetChartPaletteId,
  SheetChartType,
  SheetCurrencyCode,
} from "../types/workspace";
import { colIndexToLetter, NUM_COLS, NUM_ROWS, type EvalResult } from "../utils/sheetEngine";
import {
  detectDefaultChartConfig,
  detectSheetColumns,
  exportChartSvgElement,
  SHEET_CHART_PALETTES,
  SheetChartGraphic,
} from "./SheetChartGraphic";

interface SheetChartStudioPanelProps {
  tab: MoonSheetTab;
  evaluatedMap: Map<string, EvalResult>;
  charts: SheetChart[];
  selectedChartId: string | null;
  showFloatingCharts: boolean;
  selectionRange: { start: string; end: string } | null;
  currency?: SheetCurrencyCode;
  onSelectChart: (id: string) => void;
  onInsertChart: (type?: SheetChartType) => void;
  onUpdateChart: (id: string, patch: Partial<SheetChart>) => void;
  onDuplicateChart: (id: string) => void;
  onDeleteChart: (id: string) => void;
  onToggleFloatingCharts: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const CHART_TYPES: Array<{
  id: SheetChartType;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: "column", label: "Column", icon: BarChart3 },
  { id: "bar", label: "Bar", icon: BarChartHorizontal },
  { id: "line", label: "Line", icon: LineChart },
  { id: "area", label: "Area", icon: AreaChart },
  { id: "pie", label: "Pie", icon: PieChart },
  { id: "donut", label: "Donut", icon: CircleDot },
  { id: "scatter", label: "Scatter", icon: ScatterChart },
];

export const SheetChartStudioPanel: React.FC<SheetChartStudioPanelProps> = ({
  tab,
  evaluatedMap,
  charts,
  selectedChartId,
  showFloatingCharts,
  selectionRange,
  currency = "USD",
  onSelectChart,
  onInsertChart,
  onUpdateChart,
  onDuplicateChart,
  onDeleteChart,
  onToggleFloatingCharts,
  onClose,
  onNotify,
}) => {
  const previewSvgRef = useRef<SVGSVGElement | null>(null);

  const activeChart = useMemo(
    () => charts.find((c) => c.id === selectedChartId) ?? charts[0] ?? null,
    [charts, selectedChartId]
  );

  const { populatedCols } = useMemo(
    () => detectSheetColumns(tab, evaluatedMap),
    [tab, evaluatedMap]
  );

  // Build candidate columns: all populated cols + at least A..H so blank sheets are configurable immediately
  const columnOptions = useMemo(() => {
    const map = new Map<number, { col: number; letter: string; header: string; hasNumbers: boolean }>();
    for (let c = 0; c < Math.min(NUM_COLS, 8); c++) {
      map.set(c, {
        col: c,
        letter: colIndexToLetter(c),
        header: `Column ${colIndexToLetter(c)}`,
        hasNumbers: false,
      });
    }
    for (const pc of populatedCols) {
      map.set(pc.col, pc);
    }
    if (activeChart) {
      const needed = [activeChart.labelCol, ...activeChart.valueCols];
      for (const c of needed) {
        if (!map.has(c) && c >= 0 && c < NUM_COLS) {
          map.set(c, {
            col: c,
            letter: colIndexToLetter(c),
            header: `Column ${colIndexToLetter(c)}`,
            hasNumbers: false,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.col - b.col);
  }, [populatedCols, activeChart]);

  const toggleValueCol = (col: number) => {
    if (!activeChart) return;
    const exists = activeChart.valueCols.includes(col);
    if (exists) {
      if (activeChart.valueCols.length <= 1) return; // keep at least 1 series
      onUpdateChart(activeChart.id, {
        valueCols: activeChart.valueCols.filter((c) => c !== col),
      });
    } else {
      onUpdateChart(activeChart.id, {
        valueCols: [...activeChart.valueCols, col].sort((a, b) => a - b),
      });
    }
  };

  const applyAutoRange = (useSelection: boolean) => {
    if (!activeChart) return;
    const detected = detectDefaultChartConfig(
      tab,
      evaluatedMap,
      useSelection ? selectionRange : null,
      activeChart.type
    );
    onUpdateChart(activeChart.id, {
      labelCol: detected.labelCol,
      valueCols: detected.valueCols,
      startRow: detected.startRow,
      endRow: detected.endRow,
      title: detected.title,
    });
    onNotify(useSelection ? "Updated chart from selected cells" : "Auto-detected sheet range");
  };

  const handleExport = async (format: "png" | "svg") => {
    if (!activeChart) return;
    const ok = await exportChartSvgElement(previewSvgRef.current, activeChart.title, format);
    onNotify(ok ? `Exported "${activeChart.title}.${format}"` : "Add data to export chart");
  };

  return (
    <aside className="absolute inset-y-0 right-0 z-40 flex w-[88vw] max-w-[340px] shrink-0 flex-col border-l border-[#E6DEDE] bg-white shadow-2xl md:static md:z-auto md:w-[340px] md:shadow-none">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#F0EAEA] px-4 py-3">
        <div>
          <div className="text-xs font-extrabold tracking-tight text-[#1C1917]">
            Charts &amp; Graphics Studio
          </div>
          <div className="text-[11px] text-[#78716C]">
            {charts.length === 0
              ? "Insert live interactive charts"
              : `${charts.length} chart${charts.length === 1 ? "" : "s"} on ${tab.name}`}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleFloatingCharts}
            title={showFloatingCharts ? "Hide charts on sheet grid" : "Show charts on sheet grid"}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold ${
              showFloatingCharts
                ? "border-[#B6DFCF] bg-[#EEF8F4] text-[#0D4A36]"
                : "border-[#E6DEDE] bg-[#FAF8F8] text-[#57534E]"
            }`}
          >
            {showFloatingCharts ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            Sheet
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#78716C] hover:bg-[#F5F0F0] hover:text-[#1C1917]"
            title="Close Chart Studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Chart Switcher Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#F0EAEA] bg-[#FAF8F8] px-3 py-2">
        {charts.map((c) => {
          const isCurrent = activeChart?.id === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectChart(c.id)}
              className={`max-w-[140px] shrink-0 truncate rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                isCurrent
                  ? "border-[#15694E] bg-white text-[#0D4A36] shadow-xs"
                  : "border-[#E6DEDE] bg-white/70 text-[#57534E] hover:border-[#15694E]"
              }`}
            >
              {c.title}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onInsertChart("column")}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#15694E] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0F523C]"
        >
          <Plus className="h-3 w-3" /> New Chart
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {!activeChart ? (
          <div className="rounded-xl border border-dashed border-[#DCD3D3] bg-[#FAF8F8] p-5 text-center">
            <BarChart3 className="mx-auto h-8 w-8 text-[#15694E]" />
            <div className="mt-2 text-xs font-bold text-[#1C1917]">
              Visualize your sheet data
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#78716C]">
              Select any cells or pick a chart type below to insert a live, interactive graphic that updates automatically as you edit numbers or formulas.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {CHART_TYPES.map((ct) => {
                const Icon = ct.icon;
                return (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => onInsertChart(ct.id)}
                    className="flex items-center gap-2 rounded-lg border border-[#E6DEDE] bg-white px-3 py-2 text-left text-xs font-semibold text-[#292524] transition hover:border-[#15694E] hover:bg-[#EEF8F4] hover:text-[#0D4A36]"
                  >
                    <Icon className="h-4 w-4 text-[#15694E]" />
                    {ct.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Live Preview Box inside Studio (always synced & also used for instant PNG/SVG export) */}
            <div className="rounded-xl border border-[#E6DEDE] bg-[#FFFDFD] p-2.5">
              <div className="mb-1 flex items-center justify-between px-1">
                <span className="truncate text-[11px] font-bold text-[#1C1917]">
                  {activeChart.title}
                </span>
                <span className="text-[10px] font-medium text-[#78716C]">
                  Rows {activeChart.startRow}–{activeChart.endRow}
                </span>
              </div>
              <div className="h-44 w-full">
                <SheetChartGraphic
                  tab={tab}
                  evaluatedMap={evaluatedMap}
                  chart={activeChart}
                  currency={currency}
                  svgRef={previewSvgRef}
                  compact
                />
              </div>
            </div>

            {/* Chart Type Selector */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                Chart Type
              </label>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {CHART_TYPES.map((ct) => {
                  const Icon = ct.icon;
                  const active = activeChart.type === ct.id;
                  return (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => onUpdateChart(activeChart.id, { type: ct.id })}
                      className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[10px] font-semibold transition ${
                        active
                          ? "border-[#15694E] bg-[#EEF8F4] text-[#0D4A36]"
                          : "border-[#E6DEDE] bg-white text-[#57534E] hover:border-[#15694E]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {ct.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chart Title */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                Chart Title
              </label>
              <input
                value={activeChart.title}
                onChange={(e) => onUpdateChart(activeChart.id, { title: e.target.value })}
                placeholder="Chart title"
                className="mt-1 w-full rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#15694E] focus:bg-white"
              />
            </div>

            {/* Data Columns & Row Range */}
            <div className="space-y-3 rounded-xl border border-[#EFE9E9] bg-[#FAF8F8] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                  Data Range
                </span>
                <div className="flex items-center gap-1">
                  {selectionRange && selectionRange.start !== selectionRange.end && (
                    <button
                      type="button"
                      onClick={() => applyAutoRange(true)}
                      className="rounded border border-[#B6DFCF] bg-[#EEF8F4] px-2 py-0.5 text-[10px] font-semibold text-[#0D4A36] hover:bg-[#DCF2E9]"
                    >
                      Use {selectionRange.start}:{selectionRange.end}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => applyAutoRange(false)}
                    className="inline-flex items-center gap-1 rounded border border-[#E6DEDE] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#57534E] hover:border-[#15694E] hover:text-[#15694E]"
                  >
                    <RefreshCw className="h-2.5 w-2.5" /> Auto
                  </button>
                </div>
              </div>

              {/* Label Column */}
              <div>
                <label className="block text-[11px] font-semibold text-[#44403C]">
                  Labels / Categories (X-Axis)
                </label>
                <select
                  value={activeChart.labelCol}
                  onChange={(e) =>
                    onUpdateChart(activeChart.id, { labelCol: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] outline-none focus:border-[#15694E]"
                >
                  {columnOptions.map((opt) => (
                    <option key={opt.col} value={opt.col}>
                      {opt.letter} — {opt.header}
                    </option>
                  ))}
                </select>
              </div>

              {/* Value Series Columns */}
              <div>
                <label className="block text-[11px] font-semibold text-[#44403C]">
                  Data Series (Numeric Columns)
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {columnOptions.map((opt) => {
                    const checked = activeChart.valueCols.includes(opt.col);
                    return (
                      <button
                        key={opt.col}
                        type="button"
                        onClick={() => toggleValueCol(opt.col)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                          checked
                            ? "border-[#15694E] bg-[#15694E] text-white"
                            : opt.hasNumbers
                            ? "border-[#B6DFCF] bg-white text-[#0D4A36] hover:border-[#15694E]"
                            : "border-[#E6DEDE] bg-white text-[#78716C] hover:border-[#15694E]"
                        }`}
                      >
                        <span className="font-mono-code">{opt.letter}</span>
                        {opt.header !== `Column ${opt.letter}` && (
                          <span className="max-w-[82px] truncate font-normal opacity-90">
                            {opt.header}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {(activeChart.type === "pie" || activeChart.type === "donut") &&
                  activeChart.valueCols.length > 1 && (
                    <p className="mt-1 text-[10px] text-[#78716C]">
                      Pie &amp; donut charts plot the first selected series (Column{" "}
                      {colIndexToLetter(activeChart.valueCols[0])}).
                    </p>
                  )}
              </div>

              {/* Start / End Row */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-[#57534E]">
                    Start Row
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={NUM_ROWS}
                    value={activeChart.startRow}
                    onChange={(e) =>
                      onUpdateChart(activeChart.id, {
                        startRow: Math.max(1, Math.min(NUM_ROWS, Number(e.target.value) || 1)),
                      })
                    }
                    className="mt-0.5 w-full rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-mono-code text-xs font-semibold text-[#1C1917] outline-none focus:border-[#15694E]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[#57534E]">
                    End Row
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={NUM_ROWS}
                    value={activeChart.endRow}
                    onChange={(e) =>
                      onUpdateChart(activeChart.id, {
                        endRow: Math.max(1, Math.min(NUM_ROWS, Number(e.target.value) || 1)),
                      })
                    }
                    className="mt-0.5 w-full rounded-lg border border-[#E6DEDE] bg-white px-2.5 py-1 font-mono-code text-xs font-semibold text-[#1C1917] outline-none focus:border-[#15694E]"
                  />
                </div>
              </div>
            </div>

            {/* Color Palette */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                Color Theme
              </label>
              <div className="mt-1.5 space-y-1.5">
                {(Object.keys(SHEET_CHART_PALETTES) as SheetChartPaletteId[]).map((pid) => {
                  const pal = SHEET_CHART_PALETTES[pid];
                  const active = activeChart.palette === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onUpdateChart(activeChart.id, { palette: pid })}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "border-[#15694E] bg-[#EEF8F4] text-[#0D4A36]"
                          : "border-[#E6DEDE] bg-white text-[#292524] hover:border-[#15694E]"
                      }`}
                    >
                      <span>{pal.name}</span>
                      <span className="flex items-center gap-1">
                        {pal.colors.slice(0, 5).map((hex) => (
                          <span
                            key={hex}
                            className="h-3.5 w-3.5 rounded-full border border-black/10"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Display Options */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                Display Options
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    { key: "showLegend", label: "Legend" },
                    { key: "showLabels", label: "Data Labels" },
                    { key: "showGrid", label: "Gridlines" },
                    { key: "excludeTotals", label: "Skip Totals" },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1.5 text-[11px] font-semibold text-[#292524]"
                  >
                    <input
                      type="checkbox"
                      checked={activeChart[opt.key]}
                      onChange={(e) =>
                        onUpdateChart(activeChart.id, { [opt.key]: e.target.checked })
                      }
                      className="accent-[#15694E]"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            {/* Export & Actions */}
            <div className="space-y-2 border-t border-[#F0EAEA] pt-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleExport("png")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-2 text-xs font-semibold text-white hover:bg-[#153B69]"
                >
                  <ImageIcon className="h-3.5 w-3.5" /> Export PNG
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("svg")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] hover:border-[#1D4E89] hover:text-[#1D4E89]"
                >
                  <Download className="h-3.5 w-3.5" /> Export SVG
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onDuplicateChart(activeChart.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-3 py-1.5 text-xs font-semibold text-[#292524] hover:border-[#15694E]"
                >
                  <Copy className="h-3.5 w-3.5" /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteChart(activeChart.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#F3C6C8] bg-[#FDF2F2] px-3 py-1.5 text-xs font-semibold text-[#B81D24] hover:bg-[#FAE3E4]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
