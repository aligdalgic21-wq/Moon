import React, { useEffect, useRef, useState } from "react";
import { Check, Grid2X2 } from "lucide-react";
import { ColorGridPicker, isLightHex } from "./ColorGridPicker";

export interface SwatchOption {
  name: string;
  value: string; // hex string e.g. "#B81D24" or "" for clear/none
}

interface ColorSwatchPickerProps {
  label?: string;
  options: SwatchOption[];
  value: string;
  onChange: (value: string) => void;
  showActiveLabel?: boolean;
  size?: "sm" | "md";
  /** Show the expandable 120-color full spectrum grid trigger beside the quick swatches */
  showSpectrumGrid?: boolean;
}

function normalizeHex(hex: string | undefined): string {
  return (hex ?? "").trim().toUpperCase();
}

export const ColorSwatchPicker: React.FC<ColorSwatchPickerProps> = ({
  label,
  options,
  value,
  onChange,
  showActiveLabel = true,
  size = "md",
  showSpectrumGrid = true,
}) => {
  const [gridOpen, setGridOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const current = normalizeHex(value);
  const activeOption = options.find((o) => normalizeHex(o.value) === current);
  const hasClearOption = options.some((o) => o.value === "");
  const dim = size === "sm" ? "h-5 w-5" : "h-6 w-6";

  useEffect(() => {
    if (!gridOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setGridOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [gridOpen]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex flex-wrap items-center gap-2 rounded-lg border border-[#E6DEDE] bg-[#FAF8F8] px-2.5 py-1"
    >
      {label && (
        <span className="text-[11px] font-semibold text-[#57534E]">{label}:</span>
      )}

      <div className="flex items-center gap-1.5" role="radiogroup" aria-label={label || "Color"}>
        {options.map((opt) => {
          const isClear = opt.value === "";
          const isSelected = normalizeHex(opt.value) === current;
          const light = isClear || isLightHex(opt.value);

          return (
            <button
              key={opt.name + opt.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              title={opt.name}
              onClick={() => onChange(opt.value)}
              className={`relative flex ${dim} items-center justify-center rounded-full border transition-all focus:outline-none ${
                isSelected
                  ? "scale-105 border-[#1C1917] ring-2 ring-[#1C1917] ring-offset-2 ring-offset-[#FAF8F8]"
                  : "border-black/25 hover:scale-105 hover:border-[#1C1917]"
              }`}
              style={{ backgroundColor: isClear ? "#FFFFFF" : opt.value }}
            >
              {isClear && !isSelected && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none block h-[2px] w-4 -rotate-45 rounded-full bg-[#B81D24]"
                />
              )}
              {isSelected && (
                <Check
                  className={`h-3.5 w-3.5 stroke-[3] ${
                    light ? "text-[#1C1917]" : "text-white"
                  }`}
                />
              )}
            </button>
          );
        })}

        {showSpectrumGrid && (
          <button
            type="button"
            onClick={() => setGridOpen((o) => !o)}
            title="More colors (120-color spectrum grid)"
            className={`relative flex ${dim} items-center justify-center rounded-full border transition-all hover:scale-105 ${
              gridOpen
                ? "border-[#1C1917] ring-2 ring-[#1C1917] ring-offset-2 ring-offset-[#FAF8F8]"
                : "border-black/25 hover:border-[#1C1917]"
            }`}
            style={{
              background:
                "conic-gradient(#EF4444, #F59E0B, #EAB308, #22C55E, #06B6D4, #3B82F6, #8B5CF6, #EC4899, #EF4444)",
            }}
          >
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white/90 text-[#1C1917]">
              <Grid2X2 className="h-2.5 w-2.5" />
            </span>
          </button>
        )}
      </div>

      {showActiveLabel && (
        <span className="ml-0.5 inline-flex items-center gap-1.5 rounded-md border border-[#E6DEDE] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1C1917]">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/25"
            style={{
              backgroundColor: activeOption?.value || (current.startsWith("#") ? current : "#FFFFFF"),
            }}
          />
          {activeOption?.name || (current ? current : "Default")}
        </span>
      )}

      {gridOpen && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute left-0 top-full z-50 mt-2 rounded-2xl border border-[#DFD6D6] bg-white p-3 shadow-2xl"
        >
          <ColorGridPicker
            value={value}
            onChange={(hex) => {
              onChange(hex);
            }}
            quickColors={options.filter((o) => o.value !== "").map((o) => o.value)}
            allowClear={hasClearOption}
            compact
          />
        </div>
      )}
    </div>
  );
};
