import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { clampFontSize, FONT_SIZE_PRESETS } from "../utils/fonts";

interface FontSizeControlProps {
  value: number; // numeric px size (6..100)
  onChange: (size: number) => void;
  min?: number;
  max?: number;
  compact?: boolean;
}

export const FontSizeControl: React.FC<FontSizeControlProps> = ({
  value,
  onChange,
  min = 6,
  max = 100,
  compact = false,
}) => {
  const [draft, setDraft] = useState(String(value));
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const skipBlurCommitRef = useRef(false);

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const commit = (raw: string) => {
    const parsed = parseInt(raw.replace(/[^\d]/g, ""), 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, clampFontSize(parsed)));
    setDraft(String(clamped));
    onChange(clamped);
  };

  const step = (delta: number) => {
    const next = Math.max(min, Math.min(max, value + delta));
    setDraft(String(next));
    onChange(next);
  };

  return (
    <div ref={rootRef} className="relative inline-flex items-center">
      <div className="inline-flex items-center overflow-hidden rounded-md border border-[#DDD4D4] bg-[#FAF8F8] focus-within:border-[#1D4E89] focus-within:bg-white">
        {!compact && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => step(-1)}
            disabled={value <= min}
            title="Decrease font size"
            className="px-1.5 py-1 text-[#57534E] hover:bg-[#EFEAEA] hover:text-[#1C1917] disabled:opacity-35"
          >
            <Minus className="h-3 w-3" />
          </button>
        )}

        <input
          type="text"
          inputMode="numeric"
          aria-label="Font size (6 to 100)"
          title="Type any size from 6 to 100 and press Enter"
          value={draft}
          onFocus={() => {
            skipBlurCommitRef.current = false;
          }}
          onChange={(e) => {
            skipBlurCommitRef.current = false;
            const onlyDigits = e.target.value.replace(/[^\d]/g, "").slice(0, 3);
            setDraft(onlyDigits);
          }}
          onBlur={() => {
            if (skipBlurCommitRef.current) {
              skipBlurCommitRef.current = false;
              return;
            }
            if (draft !== String(value)) {
              commit(draft);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              skipBlurCommitRef.current = true;
              commit(draft);
              setOpen(false);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              step(1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              step(-1);
            } else if (e.key === "Escape") {
              skipBlurCommitRef.current = true;
              setDraft(String(value));
              setOpen(false);
            }
          }}
          className="w-10 bg-transparent py-1 text-center font-mono-code text-xs font-semibold text-[#1C1917] outline-none"
        />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen((o) => !o)}
          title="Preset font sizes (8 to 100)"
          className="border-l border-[#E6DEDE] px-1 py-1 text-[#57534E] hover:bg-[#EFEAEA] hover:text-[#1C1917]"
        >
          <ChevronDown className="h-3 w-3" />
        </button>

        {!compact && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => step(1)}
            disabled={value >= max}
            title="Increase font size"
            className="border-l border-[#E6DEDE] px-1.5 py-1 text-[#57534E] hover:bg-[#EFEAEA] hover:text-[#1C1917] disabled:opacity-35"
          >
            <Plus className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 max-h-60 w-24 overflow-y-auto rounded-lg border border-[#DDD4D4] bg-white py-1 shadow-xl">
          {FONT_SIZE_PRESETS.filter((s) => s >= min && s <= max).map((sz) => {
            const active = sz === value;
            return (
              <button
                key={sz}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(sz);
                  setDraft(String(sz));
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-1 text-left font-mono-code text-xs transition ${
                  active
                    ? "bg-[#EFF5FC] font-bold text-[#1D4E89]"
                    : "text-[#1C1917] hover:bg-[#FAF8F8]"
                }`}
              >
                <span>{sz}</span>
                <span className="text-[10px] text-[#78716C]">px</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
