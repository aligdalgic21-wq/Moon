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
  return (
    <select
      aria-label="Font family (30 fonts)"
      title="Choose from 30 fonts"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`rounded-md border border-[#DDD4D4] bg-[#FAF8F8] px-2 py-1 text-xs font-medium text-[#1C1917] outline-none focus:border-[#1D4E89] focus:bg-white ${className}`}
      style={{ fontFamily: formatFontStack(value) }}
    >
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
