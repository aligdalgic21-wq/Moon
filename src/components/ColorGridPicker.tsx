import React, { useMemo, useState } from "react";
import { Check, Plus, X } from "lucide-react";

/**
 * 120-color full spectrum studio grid (12 columns × 10 rows):
 * - Row 1: 12 grayscale & warm/cool ink neutrals (Pure White -> Pure Black)
 * - Rows 2..10: 12 hue columns × 9 brightness/saturation tiers (delicate pastel -> vibrant -> deep classic ink)
 */
export const SPECTRUM_GRID_ROWS: string[][] = [
  // Row 1: Neutrals & Ink Grays (12)
  [
    "#FFFFFF", "#F5F5F4", "#E7E5E4", "#D6D3D1", "#A8A29E", "#78716C",
    "#57534E", "#44403C", "#292524", "#1C1917", "#0F172A", "#000000",
  ],
  // Row 2: Ultra-Light Pastels (ideal for Marker / subtle text fills)
  [
    "#FEE2E2", "#FFEDD5", "#FEF3C7", "#FEF9C3", "#ECFCCB", "#DCFCE7",
    "#CCFBF1", "#CFFAFE", "#DBEAFE", "#E0E7FF", "#F3E8FF", "#FCE7F3",
  ],
  // Row 3: Soft Pastels
  [
    "#FECACA", "#FED7AA", "#FDE68A", "#FEF08A", "#D9F99D", "#BBF7D0",
    "#99F6E4", "#A5F3FC", "#BFDBFE", "#C7D2FE", "#E9D5FF", "#FBCFE8",
  ],
  // Row 4: Bright Highlighter Tones
  [
    "#FCA5A5", "#FDBA74", "#FCD34D", "#FDE047", "#BEF264", "#86EFAC",
    "#5EEAD4", "#67E8F9", "#93C5FD", "#A5B4FC", "#D8B4FE", "#F9A8D4",
  ],
  // Row 5: Vivid Mid-Light
  [
    "#F87171", "#FB923C", "#FBBF24", "#FACC15", "#A3E635", "#4ADE80",
    "#2DD4BF", "#22D3EE", "#60A5FA", "#818CF8", "#C084FC", "#F472B6",
  ],
  // Row 6: Pure Saturated Core
  [
    "#EF4444", "#F97316", "#F59E0B", "#EAB308", "#84CC16", "#22C55E",
    "#14B8A6", "#06B6D4", "#3B82F6", "#6366F1", "#A855F7", "#EC4899",
  ],
  // Row 7: Classic Writing Inks
  [
    "#DC2626", "#EA580C", "#D97706", "#CA8A04", "#65A30D", "#16A34A",
    "#0D9488", "#0891B2", "#2563EB", "#4F46E5", "#9333EA", "#DB2777",
  ],
  // Row 8: Rich Editorial Inks
  [
    "#B81D24", "#C2410C", "#B45309", "#A16207", "#4D7C0F", "#15803D",
    "#0F766E", "#0E7490", "#1D4ED8", "#4338CA", "#7E22CE", "#BE185D",
  ],
  // Row 9: Deep Corporate & Fountain Pen Inks
  [
    "#991B1B", "#9A3412", "#92400E", "#854D0E", "#3F6212", "#166534",
    "#115E59", "#155E75", "#1E40AF", "#3730A3", "#6B21A8", "#9D174D",
  ],
  // Row 10: Midnight / Dark Shades
  [
    "#7F1D1D", "#7C2D12", "#78350F", "#713F12", "#365314", "#14532D",
    "#134E4A", "#164E63", "#1E3A8A", "#312E81", "#581C87", "#831843",
  ],
];

export const DEFAULT_QUICK_INK_COLORS: string[] = [
  "#1C1917",
  "#B81D24",
  "#1D4ED8",
  "#15803D",
  "#D97706",
  "#7E22CE",
  "#0E7490",
  "#EC4899",
];

export const DEFAULT_MARKER_QUICK_COLORS: string[] = [
  "#FDE047",
  "#86EFAC",
  "#67E8F9",
  "#F9A8D4",
  "#FDBA74",
  "#C4B5FD",
  "#FCA5A5",
  "#93C5FD",
];

export function isLightHex(hex: string): boolean {
  const clean = (hex || "").replace("#", "").trim();
  if (clean.length !== 6 && clean.length !== 3) return true;
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return true;
  return 0.299 * r + 0.587 * g + 0.114 * b > 172;
}

function normalizeHex(hex: string): string {
  const trimmed = (hex || "").trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9A-F]{3}$/.test(trimmed)) {
    return (
      "#" +
      trimmed
        .slice(1)
        .split("")
        .map((c) => c + c)
        .join("")
    );
  }
  return trimmed;
}

interface ColorGridPickerProps {
  value: string;
  onChange: (hex: string) => void;
  quickColors?: string[];
  customColors?: string[];
  onAddCustomColor?: (hex: string) => void;
  onRemoveCustomColor?: (hex: string) => void;
  allowClear?: boolean;
  compact?: boolean;
}

export const ColorGridPicker: React.FC<ColorGridPickerProps> = ({
  value,
  onChange,
  quickColors = DEFAULT_QUICK_INK_COLORS,
  customColors = [],
  onAddCustomColor,
  onRemoveCustomColor,
  allowClear = false,
  compact = false,
}) => {
  const normalizedVal = useMemo(() => normalizeHex(value), [value]);
  const [hexDraft, setHexDraft] = useState(normalizedVal || "#1C1917");

  React.useEffect(() => {
    if (normalizedVal && normalizedVal.startsWith("#")) {
      setHexDraft(normalizedVal);
    }
  }, [normalizedVal]);

  const applyHexDraft = (raw: string) => {
    setHexDraft(raw);
    const cleaned = raw.startsWith("#") ? raw : `#${raw}`;
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
      onChange(cleaned.toUpperCase());
    }
  };

  const canPinCurrent =
    Boolean(onAddCustomColor) &&
    /^#[0-9A-F]{6}$/.test(normalizedVal) &&
    !customColors.some((c) => normalizeHex(c) === normalizedVal);

  return (
    <div className={compact ? "w-[264px] space-y-2.5" : "w-[288px] space-y-3"}>
      {/* Quick Swatches + Saved Custom Favorites */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
            Quick Swatches
          </span>
          {allowClear && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-[10px] font-semibold text-[#B81D24] hover:underline"
            >
              Reset / None
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {quickColors.map((hex) => {
            const norm = normalizeHex(hex);
            const selected = norm === normalizedVal;
            const light = isLightHex(norm);
            return (
              <button
                key={`q-${norm}`}
                type="button"
                title={norm}
                onClick={() => onChange(norm)}
                className={`relative flex h-6 w-6 items-center justify-center rounded-full border transition-transform hover:scale-110 ${
                  selected
                    ? "scale-110 border-[#1C1917] ring-2 ring-[#1C1917] ring-offset-1"
                    : "border-black/20"
                }`}
                style={{ backgroundColor: norm }}
              >
                {selected && (
                  <Check
                    className={`h-3 w-3 stroke-[3] ${light ? "text-[#1C1917]" : "text-white"}`}
                  />
                )}
              </button>
            );
          })}

          {customColors.map((hex) => {
            const norm = normalizeHex(hex);
            const selected = norm === normalizedVal;
            const light = isLightHex(norm);
            return (
              <div key={`c-${norm}`} className="group relative">
                <button
                  type="button"
                  title={`Saved color ${norm}`}
                  onClick={() => onChange(norm)}
                  className={`relative flex h-6 w-6 items-center justify-center rounded-full border transition-transform hover:scale-110 ${
                    selected
                      ? "scale-110 border-[#1C1917] ring-2 ring-[#1C1917] ring-offset-1"
                      : "border-black/20"
                  }`}
                  style={{ backgroundColor: norm }}
                >
                  {selected && (
                    <Check
                      className={`h-3 w-3 stroke-[3] ${light ? "text-[#1C1917]" : "text-white"}`}
                    />
                  )}
                </button>
                {onRemoveCustomColor && (
                  <button
                    type="button"
                    title="Remove saved swatch"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveCustomColor(norm);
                    }}
                    className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-[#1C1917] text-white group-hover:flex"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })}

          {canPinCurrent && onAddCustomColor && (
            <button
              type="button"
              onClick={() => onAddCustomColor(normalizedVal)}
              title={`Save ${normalizedVal} to Quick Swatches`}
              className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[#A8A29E] bg-[#FAF8F8] text-[#57534E] transition hover:border-[#1C1917] hover:text-[#1C1917]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 120-Color Full Spectrum Grid */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
            Spectrum Grid (120 Colors)
          </span>
          <span className="font-mono-code text-[10px] font-semibold text-[#57534E]">
            {normalizedVal || "Default"}
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E4DCDC] bg-white p-1 shadow-inner">
          <div className="grid grid-cols-12 gap-[2px]">
            {SPECTRUM_GRID_ROWS.flatMap((row, rIdx) =>
              row.map((hex, cIdx) => {
                const norm = normalizeHex(hex);
                const selected = norm === normalizedVal;
                const light = isLightHex(norm);
                return (
                  <button
                    key={`${rIdx}-${cIdx}-${norm}`}
                    type="button"
                    title={norm}
                    aria-label={`Color ${norm}`}
                    onClick={() => onChange(norm)}
                    className={`relative flex aspect-square w-full items-center justify-center rounded-[3px] transition-transform hover:z-10 hover:scale-125 hover:shadow-md ${
                      selected
                        ? "z-10 scale-110 ring-2 ring-[#1C1917] ring-offset-1"
                        : rIdx === 0 && cIdx === 0
                        ? "ring-1 ring-inset ring-black/15"
                        : ""
                    }`}
                    style={{ backgroundColor: norm }}
                  >
                    {selected && (
                      <Check
                        className={`h-2.5 w-2.5 stroke-[3.5] ${
                          light ? "text-[#1C1917]" : "text-white"
                        }`}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Custom Color Wheel + Hex Code Input */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EAE2E2] bg-[#FAF8F8] px-2.5 py-1.5">
        <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-[#44403C]">
          <span
            className="relative flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-black/20 shadow-xs"
            style={{
              background:
                "conic-gradient(#EF4444, #F59E0B, #EAB308, #22C55E, #06B6D4, #3B82F6, #8B5CF6, #EC4899, #EF4444)",
            }}
          >
            <input
              type="color"
              value={/^#[0-9A-F]{6}$/.test(normalizedVal) ? normalizedVal : "#1C1917"}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              aria-label="Custom color picker"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </span>
          <span>Custom</span>
        </label>

        <div className="flex items-center gap-1.5">
          <span
            className="h-4 w-4 rounded-md border border-black/20"
            style={{
              backgroundColor: /^#[0-9A-F]{6}$/.test(normalizedVal) ? normalizedVal : "#FFFFFF",
            }}
          />
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => applyHexDraft(e.target.value)}
            maxLength={7}
            spellCheck={false}
            placeholder="#1C1917"
            aria-label="Hex color value"
            className="w-[74px] rounded-md border border-[#DDD4D4] bg-white px-1.5 py-0.5 font-mono-code text-[11px] font-semibold uppercase text-[#1C1917] outline-none focus:border-[#B81D24]"
          />
        </div>
      </div>
    </div>
  );
};
