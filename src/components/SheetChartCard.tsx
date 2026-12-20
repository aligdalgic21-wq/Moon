import React, { useRef } from "react";
import {
  Copy,
  Download,
  GripHorizontal,
  Image as ImageIcon,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { MoonSheetTab, SheetChart, SheetCurrencyCode } from "../types/workspace";
import type { EvalResult } from "../utils/sheetEngine";
import { exportChartSvgElement, SheetChartGraphic } from "./SheetChartGraphic";

interface SheetChartCardProps {
  tab: MoonSheetTab;
  evaluatedMap: Map<string, EvalResult>;
  chart: SheetChart;
  currency?: SheetCurrencyCode;
  selected: boolean;
  onSelect: () => void;
  onOpenEditor: () => void;
  onUpdate: (patch: Partial<SheetChart>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onNotify: (msg: string) => void;
}

const TYPE_LABELS: Record<SheetChart["type"], string> = {
  column: "Column",
  bar: "Bar",
  line: "Line",
  area: "Area",
  pie: "Pie",
  donut: "Donut",
  scatter: "Scatter",
};

export const SheetChartCard: React.FC<SheetChartCardProps> = ({
  tab,
  evaluatedMap,
  chart,
  currency = "USD",
  selected,
  onSelect,
  onOpenEditor,
  onUpdate,
  onDuplicate,
  onDelete,
  onNotify,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = chart.x;
    const origY = chart.y;

    const handleMove = (ev: PointerEvent) => {
      const nextX = Math.max(48, Math.round(origX + (ev.clientX - startX)));
      const nextY = Math.max(32, Math.round(origY + (ev.clientY - startY)));
      onUpdate({ x: nextX, y: nextY });
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onSelect();

    const startX = e.clientX;
    const startY = e.clientY;
    const origW = chart.w;
    const origH = chart.h;

    const handleMove = (ev: PointerEvent) => {
      const nextW = Math.max(300, Math.min(920, Math.round(origW + (ev.clientX - startX))));
      const nextH = Math.max(230, Math.min(640, Math.round(origH + (ev.clientY - startY))));
      onUpdate({ w: nextW, h: nextH });
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const handleExport = async (format: "png" | "svg") => {
    const ok = await exportChartSvgElement(svgRef.current, chart.title, format);
    onNotify(ok ? `Exported "${chart.title}.${format}"` : "Add data to export chart");
  };

  return (
    <div
      onMouseDown={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={`absolute flex flex-col overflow-hidden rounded-xl border bg-white transition-shadow ${
        selected
          ? "z-30 border-[#15694E] shadow-xl ring-2 ring-[#15694E]/20"
          : "z-20 border-[#DDD3D3] shadow-md hover:border-[#B6A9A9]"
      }`}
      style={{
        left: chart.x,
        top: chart.y,
        width: chart.w,
        height: chart.h,
      }}
    >
      {/* Draggable Card Header */}
      <div
        onPointerDown={startDrag}
        className="flex cursor-grab items-center justify-between gap-2 border-b border-[#F0EAEA] bg-[#FAF8F8] px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-2">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-[#A8A29E]" />
          <span className="truncate text-xs font-bold text-[#1C1917]">{chart.title}</span>
          <span className="shrink-0 rounded-full border border-[#E6DEDE] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#57534E]">
            {TYPE_LABELS[chart.type]}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onOpenEditor}
            title="Customize chart"
            className="rounded p-1 text-[#57534E] hover:bg-[#EEF8F4] hover:text-[#15694E]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleExport("png")}
            title="Download PNG image"
            className="rounded p-1 text-[#57534E] hover:bg-[#EFF5FC] hover:text-[#1D4E89]"
          >
            <ImageIcon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleExport("svg")}
            title="Download SVG vector"
            className="rounded p-1 text-[#57534E] hover:bg-[#EFF5FC] hover:text-[#1D4E89]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            title="Duplicate chart"
            className="rounded p-1 text-[#57534E] hover:bg-[#F5F0F0] hover:text-[#1C1917]"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Delete chart"
            className="rounded p-1 text-[#78716C] hover:bg-[#FDF2F2] hover:text-[#B81D24]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live SVG Chart Body */}
      <div className="min-h-0 flex-1 p-2.5">
        <SheetChartGraphic
          tab={tab}
          evaluatedMap={evaluatedMap}
          chart={chart}
          currency={currency}
          svgRef={svgRef}
        />
      </div>

      {/* Resize Handle (Bottom-Right) */}
      <div
        onPointerDown={startResize}
        title="Drag to resize chart"
        className="absolute bottom-0 right-0 flex h-4 w-4 cursor-nwse-resize items-end justify-end p-0.5 text-[#A8A29E] hover:text-[#15694E]"
      >
        <svg viewBox="0 0 10 10" className="h-2.5 w-2.5">
          <path d="M2 9 L9 2 M5.5 9 L9 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
};
