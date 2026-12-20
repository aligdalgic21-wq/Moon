import React from "react";
import { FONT_CATEGORIES, formatFontStack, MOON_FONTS } from "../utils/fonts";

interface FontFamilySelectProps {
  value: string;
  onChange: (fontName: string) => void;
  className?: string;
}

export const FontFamilySelect: React.FC<FontFamilySelectProps> = ({
  value,
  onChange,
  className = "",
}) => {
  const trimmed = (value || "").trim();
  const matched = MOON_FONTS.find((f) => f.name.toLowerCase() === trimmed.toLowerCase());
  const selectValue = matched ? matched.name : trimmed || "Inter";

  return (
    <select
      aria-label="Font family (30 fonts)"
      title="Choose from 30 fonts"
      value={selectValue}
      onChange={(e) => onChange(e.target.value)}
      className={`rounded-md border border-[#DDD4D4] bg-[#FAF8F8] px-2 py-1 text-xs font-medium text-[#1C1917] outline-none focus:border-[#1D4E89] focus:bg-white ${className}`}
      style={{ fontFamily: formatFontStack(selectValue) }}
    >
      {!matched && trimmed && (
        <option value={trimmed} style={{ fontFamily: formatFontStack(trimmed) }}>
          {trimmed}
        </option>
      )}
      {FONT_CATEGORIES.map((cat) => (
        <optgroup key={cat} label={cat}>
          {MOON_FONTS.filter((f) => f.category === cat).map((f) => (
            <option
              key={f.name}
              value={f.name}
              style={{ fontFamily: formatFontStack(f.name) }}
            >
              {f.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
};
