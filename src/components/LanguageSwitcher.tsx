import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { useI18n } from "../i18n";

export const LanguageSwitcher: React.FC = () => {
  const { lang, currentLanguage, languages, setLang, t, isRtl } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={`${t("nav.language")}: ${currentLanguage.nativeName}`}
        aria-label={t("nav.language")}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
          open
            ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
            : "border-[#E2E6EE] bg-white text-[#57534E] hover:border-[#2563EB] hover:text-[#0F172A]"
        }`}
      >
        <Globe className="h-3.5 w-3.5 text-[#2563EB]" />
        <span className="font-mono-code text-[11px]">{currentLanguage.shortCode}</span>
        <ChevronDown className="h-3 w-3 opacity-70" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t("nav.language")}
          className={`absolute top-full z-50 mt-1.5 w-56 overflow-hidden rounded-2xl border border-[#DFD5D5] bg-white p-1.5 shadow-2xl ${
            isRtl ? "left-0" : "right-0"
          }`}
        >
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#78716C]">
            {t("nav.language")} ({languages.length})
          </div>
          <div className="max-h-72 space-y-0.5 overflow-y-auto">
            {languages.map((item) => {
              const selected = item.code === lang;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setLang(item.code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                    selected
                      ? "bg-[#EFF6FF] font-bold text-[#1D4ED8]"
                      : "font-medium text-[#292524] hover:bg-[#F5F7FA]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex w-9 shrink-0 items-center justify-center rounded-md bg-[#F1F5F9] px-1 py-0.5 font-mono-code text-[10px] font-bold text-[#475569]">
                      {item.code.toUpperCase()}
                    </span>
                    <span className="truncate">{item.nativeName}</span>
                  </span>
                  {selected ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  ) : (
                    <span className="shrink-0 text-[10px] text-[#94A3B8]">
                      {item.englishName}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
