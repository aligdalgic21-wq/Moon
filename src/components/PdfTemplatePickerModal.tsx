import React, { useEffect, useMemo, useState } from "react";
import { Check, LayoutTemplate, Plus, X } from "lucide-react";
import type { PdfPaperTemplateId, PdfPaperTone } from "../types/workspace";
import {
  PDF_PAPER_TEMPLATES,
  PDF_PAPER_TONES,
  type PdfPaperTemplateMeta,
  type PdfTemplateCategory,
} from "../utils/pdfPaperTemplates";
import { useI18n } from "../i18n";

interface PdfTemplatePickerModalProps {
  open: boolean;
  mode?: "new-note" | "insert-page";
  initialTemplate?: PdfPaperTemplateId;
  initialTone?: PdfPaperTone;
  onClose: () => void;
  onSelect: (templateId: PdfPaperTemplateId, tone: PdfPaperTone) => void;
}

const CATEGORIES: Array<"All" | PdfTemplateCategory> = [
  "All",
  "Basic",
  "Grid & Dots",
  "Math & Tech",
  "Planners & Studio",
];

const TONE_LIST: PdfPaperTone[] = ["white", "cream", "dark"];

/** Crisp miniature SVG paper preview reflecting exact template geometry & live tone */
const TemplateMiniPreview: React.FC<{
  template: PdfPaperTemplateMeta;
  tone: PdfPaperTone;
}> = ({ template, tone }) => {
  const pal = PDF_PAPER_TONES[tone];
  const w = template.landscape ? 116 : 88;
  const h = template.landscape ? 88 : 114;
  const id = template.id;

  return (
    <div className="flex h-[126px] w-full items-center justify-center rounded-xl bg-[#EEF2F7] p-2">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: w, height: h }}
        className="rounded-md shadow-xs ring-1 ring-black/10"
      >
        <rect x="0" y="0" width={w} height={h} fill={pal.bgHex} />

        {(id === "lined-college" || id === "lined-wide" || id === "lined-narrow") && (
          <>
            {Array.from({
              length: id === "lined-wide" ? 8 : id === "lined-narrow" ? 15 : 11,
            }).map((_, idx) => {
              const step = id === "lined-wide" ? 11 : id === "lined-narrow" ? 6.2 : 8.4;
              const y = 16 + idx * step;
              return (
                <line
                  key={idx}
                  x1="0"
                  y1={y}
                  x2={w}
                  y2={y}
                  stroke={pal.lineHex}
                  strokeWidth="0.7"
                />
              );
            })}
            <line x1="15" y1="0" x2="15" y2={h} stroke={pal.marginHex} strokeWidth="0.9" />
          </>
        )}

        {(id === "grid-medium" || id === "grid-fine") && (() => {
          const step = id === "grid-fine" ? 5.5 : 8.5;
          const cols = Math.floor((w - 12) / step);
          const rows = Math.floor((h - 12) / step);
          const x0 = (w - cols * step) / 2;
          const y0 = (h - rows * step) / 2;
          return (
            <>
              {Array.from({ length: cols + 1 }).map((_, c) => (
                <line
                  key={`c${c}`}
                  x1={x0 + c * step}
                  y1={y0}
                  x2={x0 + c * step}
                  y2={y0 + rows * step}
                  stroke={c % 5 === 0 ? pal.majorHex : pal.subtleHex}
                  strokeWidth={c % 5 === 0 ? "0.7" : "0.45"}
                />
              ))}
              {Array.from({ length: rows + 1 }).map((_, r) => (
                <line
                  key={`r${r}`}
                  x1={x0}
                  y1={y0 + r * step}
                  x2={x0 + cols * step}
                  y2={y0 + r * step}
                  stroke={r % 5 === 0 ? pal.majorHex : pal.subtleHex}
                  strokeWidth={r % 5 === 0 ? "0.7" : "0.45"}
                />
              ))}
            </>
          );
        })()}

        {(id === "dot-grid" || id === "dot-wide") && (() => {
          const step = id === "dot-wide" ? 12 : 8;
          const cols = Math.floor((w - 14) / step);
          const rows = Math.floor((h - 14) / step);
          const x0 = (w - cols * step) / 2;
          const y0 = (h - rows * step) / 2;
          const dots: React.ReactNode[] = [];
          for (let r = 0; r <= rows; r++) {
            for (let c = 0; c <= cols; c++) {
              dots.push(
                <circle
                  key={`${r}-${c}`}
                  cx={x0 + c * step}
                  cy={y0 + r * step}
                  r={id === "dot-wide" ? 1.0 : 0.8}
                  fill={pal.dotHex}
                />
              );
            }
          }
          return <>{dots}</>;
        })()}

        {id === "coordinate-grid" && (() => {
          const step = 7;
          const cols = 10;
          const rows = 14;
          const x0 = (w - cols * step) / 2;
          const y0 = (h - rows * step) / 2;
          const mx = x0 + (cols / 2) * step;
          const my = y0 + (rows / 2) * step;
          return (
            <>
              {Array.from({ length: cols + 1 }).map((_, c) => (
                <line
                  key={`c${c}`}
                  x1={x0 + c * step}
                  y1={y0}
                  x2={x0 + c * step}
                  y2={y0 + rows * step}
                  stroke={pal.subtleHex}
                  strokeWidth="0.5"
                />
              ))}
              {Array.from({ length: rows + 1 }).map((_, r) => (
                <line
                  key={`r${r}`}
                  x1={x0}
                  y1={y0 + r * step}
                  x2={x0 + cols * step}
                  y2={y0 + r * step}
                  stroke={pal.subtleHex}
                  strokeWidth="0.5"
                />
              ))}
              <line x1={x0 - 3} y1={my} x2={x0 + cols * step + 3} y2={my} stroke={pal.textHex} strokeWidth="1.15" />
              <line x1={mx} y1={y0 - 3} x2={mx} y2={y0 + rows * step + 3} stroke={pal.textHex} strokeWidth="1.15" />
            </>
          );
        })()}

        {id === "isometric" && (
          <g clipPath={`inset(6px 6px 6px 6px)`}>
            {Array.from({ length: 10 }).map((_, i) => (
              <line
                key={`v${i}`}
                x1={8 + i * 8}
                y1="6"
                x2={8 + i * 8}
                y2={h - 6}
                stroke={pal.subtleHex}
                strokeWidth="0.55"
              />
            ))}
            {Array.from({ length: 18 }).map((_, i) => {
              const y = -40 + i * 9.5;
              return (
                <React.Fragment key={`d${i}`}>
                  <line x1="6" y1={y} x2={w - 6} y2={y + (w - 12) * 0.577} stroke={pal.subtleHex} strokeWidth="0.55" />
                  <line x1="6" y1={y + 44} x2={w - 6} y2={y + 44 - (w - 12) * 0.577} stroke={pal.subtleHex} strokeWidth="0.55" />
                </React.Fragment>
              );
            })}
            <rect x="6" y="6" width={w - 12} height={h - 12} fill="none" stroke={pal.lineHex} strokeWidth="0.7" />
          </g>
        )}

        {id === "cornell" && (
          <>
            <line x1="7" y1="18" x2={w - 7} y2="18" stroke={pal.majorHex} strokeWidth="1" />
            <line x1="29" y1="18" x2="29" y2={h - 24} stroke={pal.majorHex} strokeWidth="0.9" />
            <line x1="7" y1={h - 24} x2={w - 7} y2={h - 24} stroke={pal.majorHex} strokeWidth="1" />
            {Array.from({ length: 8 }).map((_, i) => (
              <line key={i} x1="32" y1={26 + i * 7.5} x2={w - 7} y2={26 + i * 7.5} stroke={pal.subtleHex} strokeWidth="0.6" />
            ))}
            <line x1="7" y1={h - 15} x2={w - 7} y2={h - 15} stroke={pal.subtleHex} strokeWidth="0.6" />
            <line x1="7" y1={h - 8} x2={w - 7} y2={h - 8} stroke={pal.subtleHex} strokeWidth="0.6" />
          </>
        )}

        {id === "daily-planner" && (
          <>
            <rect x="7" y="8" width="28" height="3.5" rx="1" fill={pal.textHex} opacity="0.8" />
            <line x1="7" y1="16" x2={w - 7} y2="16" stroke={pal.majorHex} strokeWidth="0.9" />
            <line x1="47" y1="20" x2="47" y2={h - 7} stroke={pal.subtleHex} strokeWidth="0.7" />
            {Array.from({ length: 9 }).map((_, i) => (
              <line key={`h${i}`} x1="14" y1={24 + i * 9} x2="44" y2={24 + i * 9} stroke={pal.lineHex} strokeWidth="0.6" />
            ))}
            {[0, 1, 2].map((i) => (
              <rect key={`p${i}`} x="51" y={22 + i * 9} width="30" height="6.5" rx="1" fill="none" stroke={pal.lineHex} strokeWidth="0.65" />
            ))}
            {[0, 1, 2, 3].map((i) => (
              <React.Fragment key={`t${i}`}>
                <rect x="51" y={54 + i * 7} width="3.5" height="3.5" fill="none" stroke={pal.majorHex} strokeWidth="0.6" />
                <line x1="57" y1={57 + i * 7} x2="81" y2={57 + i * 7} stroke={pal.subtleHex} strokeWidth="0.6" />
              </React.Fragment>
            ))}
            <rect x="51" y="84" width="30" height="22" fill="none" stroke={pal.lineHex} strokeWidth="0.65" />
          </>
        )}

        {id === "weekly-planner" && (
          <>
            <rect x="6" y="6" width="32" height="3.5" rx="1" fill={pal.textHex} opacity="0.8" />
            <line x1="6" y1="14" x2={w - 6} y2="14" stroke={pal.majorHex} strokeWidth="0.8" />
            {Array.from({ length: 8 }).map((_, i) => {
              const col = i % 4;
              const row = Math.floor(i / 4);
              const cw = 24;
              const ch = 31;
              const x = 6 + col * 26.5;
              const y = 18 + row * 33.5;
              return (
                <React.Fragment key={i}>
                  <rect x={x} y={y} width={cw} height={ch} fill="none" stroke={pal.lineHex} strokeWidth="0.7" />
                  <rect x={x} y={y} width={cw} height="5.5" fill={pal.subtleHex} opacity="0.65" />
                </React.Fragment>
              );
            })}
          </>
        )}

        {id === "music-sheet" && (
          <>
            {Array.from({ length: 7 }).map((_, st) => {
              const y0 = 14 + st * 13.5;
              return (
                <g key={st}>
                  {[0, 1, 2, 3, 4].map((l) => (
                    <line
                      key={l}
                      x1="8"
                      y1={y0 + l * 1.8}
                      x2={w - 8}
                      y2={y0 + l * 1.8}
                      stroke={pal.majorHex}
                      strokeWidth="0.55"
                    />
                  ))}
                </g>
              );
            })}
          </>
        )}

        {id === "storyboard" && (
          <>
            <line x1="8" y1="14" x2={w - 8} y2="14" stroke={pal.majorHex} strokeWidth="0.8" />
            {[0, 1, 2].map((r) =>
              [0, 1].map((c) => {
                const x = 8 + c * 38;
                const y = 20 + r * 30;
                return (
                  <g key={`${r}-${c}`}>
                    <rect x={x} y={y} width="34" height="19" fill="none" stroke={pal.majorHex} strokeWidth="0.8" />
                    <line x1={x} y1={y + 23} x2={x + 34} y2={y + 23} stroke={pal.lineHex} strokeWidth="0.55" />
                    <line x1={x} y1={y + 26.5} x2={x + 28} y2={y + 26.5} stroke={pal.lineHex} strokeWidth="0.55" />
                  </g>
                );
              })
            )}
          </>
        )}
      </svg>
    </div>
  );
};

export const PdfTemplatePickerModal: React.FC<PdfTemplatePickerModalProps> = ({
  open,
  mode = "new-note",
  initialTemplate = "grid-medium",
  initialTone = "white",
  onClose,
  onSelect,
}) => {
  const { t } = useI18n();
  const [category, setCategory] = useState<"All" | PdfTemplateCategory>("All");
  const [tone, setTone] = useState<PdfPaperTone>(initialTone);
  const [selectedId, setSelectedId] = useState<PdfPaperTemplateId>(initialTemplate);

  useEffect(() => {
    if (!open) return;
    setSelectedId(initialTemplate);
    setTone(initialTone);
    setCategory("All");
  }, [open, initialTemplate, initialTone]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const visibleTemplates = useMemo(
    () =>
      category === "All"
        ? PDF_PAPER_TEMPLATES
        : PDF_PAPER_TEMPLATES.filter((t) => t.category === category),
    [category]
  );

  if (!open) return null;

  const isInsert = mode === "insert-page";

  const getCategoryLabel = (cat: "All" | PdfTemplateCategory): string => {
    if (cat === "All") return t("tplModal.catAll");
    if (cat === "Basic") return t("tplModal.catBasic");
    if (cat === "Grid & Dots") return t("tplModal.catGrid");
    if (cat === "Math & Tech") return t("tplModal.catMath");
    return t("tplModal.catPlanners");
  };

  const getToneLabel = (paperTone: PdfPaperTone): string => {
    if (paperTone === "cream") return t("tplModal.toneCream");
    if (paperTone === "dark") return t("tplModal.toneDark");
    return t("tplModal.toneWhite");
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-3 backdrop-blur-[2px] sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#DCE1EA] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF1F6] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
              <LayoutTemplate className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0F172A] sm:text-lg">
                {isInsert ? t("tplModal.insertTitle") : t("tplModal.newTitle")}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {t("tplModal.subtitle")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="rounded-full p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filters & Paper Tone Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] bg-[#F8FAFC] px-5 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  category === cat
                    ? "bg-[#2563EB] text-white shadow-2xs"
                    : "text-[#475569] hover:bg-white hover:text-[#0F172A]"
                }`}
              >
                {getCategoryLabel(cat)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
              {t("tplModal.paperTone")}
            </span>
            <div className="flex items-center gap-1 rounded-full border border-[#DCE1EA] bg-white p-0.5">
              {TONE_LIST.map((paperTone) => {
                const pal = PDF_PAPER_TONES[paperTone];
                const active = tone === paperTone;
                const label = getToneLabel(paperTone);
                return (
                  <button
                    key={paperTone}
                    type="button"
                    onClick={() => setTone(paperTone)}
                    title={label}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[#0F172A] text-white"
                        : "text-[#475569] hover:bg-[#F1F5F9]"
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/20"
                      style={{ backgroundColor: pal.bgHex }}
                    />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Visual Template Gallery Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
            {visibleTemplates.map((tpl) => {
              const active = selectedId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedId(tpl.id)}
                  onDoubleClick={() => {
                    onSelect(tpl.id, tone);
                    onClose();
                  }}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border p-2.5 text-left transition ${
                    active
                      ? "border-[#2563EB] bg-[#EFF6FF]/60 ring-2 ring-[#2563EB]/25"
                      : "border-[#E2E6EE] bg-white hover:border-[#94A3B8] hover:shadow-sm"
                  }`}
                >
                  <TemplateMiniPreview template={tpl} tone={tone} />
                  {active && (
                    <span className="absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-xs">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                  <div className="mt-2.5 px-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold text-[#0F172A]">
                        {tpl.name}
                      </span>
                      {tpl.landscape && (
                        <span className="shrink-0 rounded bg-[#F1F5F9] px-1 py-0.5 text-[9px] font-bold uppercase text-[#64748B]">
                          Wide
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[#64748B]">
                      {tpl.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF1F6] bg-[#F8FAFC] px-5 py-3.5 sm:px-6">
          <div className="text-xs text-[#64748B]">
            <strong className="text-[#0F172A]">
              {PDF_PAPER_TEMPLATES.find((tpl) => tpl.id === selectedId)?.name}
            </strong>{" "}
            · {getToneLabel(tone)}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#DCE1EA] bg-white px-4 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={() => {
                onSelect(selectedId, tone);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1D4ED8]"
            >
              <Plus className="h-3.5 w-3.5" />
              {isInsert ? t("tplModal.insertBtn") : t("tplModal.createBtn")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
