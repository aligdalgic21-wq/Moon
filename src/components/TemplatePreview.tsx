import React, { useMemo } from "react";
import type {
  MoonDocData,
  MoonSheetWorkbookData,
  MoonSlideDeckData,
  WorkspaceFileKind,
} from "../types/workspace";
import { cellKey, evaluateCell, formatCellValue, type EvalResult } from "../utils/sheetEngine";
import { formatFontStack } from "../utils/fonts";

interface TemplatePreviewProps {
  kind: WorkspaceFileKind;
  templateId: string;
  docData?: MoonDocData;
  slideData?: MoonSlideDeckData;
  sheetData?: MoonSheetWorkbookData;
}

export const TemplatePreview: React.FC<TemplatePreviewProps> = ({
  kind,
  templateId,
  docData,
  slideData,
  sheetData,
}) => {
  if (kind === "doc" && docData) {
    return <DocMiniPreview data={docData} />;
  }
  if (kind === "slide" && slideData) {
    return <SlideMiniPreview data={slideData} />;
  }
  if (kind === "sheet" && sheetData) {
    return <SheetMiniPreview data={sheetData} />;
  }
  return <PdfMiniPreview templateId={templateId} />;
};

const DocMiniPreview: React.FC<{ data: MoonDocData }> = ({ data }) => (
  <div className="relative flex h-44 w-full items-start justify-center overflow-hidden bg-[#F2ECEC] px-4 pt-3.5">
    <div className="relative h-full w-full max-w-[236px] overflow-hidden rounded-t-md border border-b-0 border-[#DCD3D3] bg-white shadow-sm">
      <div className="h-1.5 w-full" style={{ backgroundColor: data.accentColor || "#1D4E89" }} />
      {data.headerText && (
        <div className="border-b border-[#F4EEEE] px-3 py-1 text-[6px] font-medium text-[#78716C]">
          {data.headerText}
        </div>
      )}
      <div className="relative h-full w-full overflow-hidden">
        <div
          className="moon-doc-canvas pointer-events-none origin-top-left px-6 py-4"
          style={
            {
              width: "275%",
              transform: "scale(0.36)",
              fontFamily: formatFontStack(data.fontFamily || "Inter"),
              fontSize: "14px",
              "--doc-accent": data.accentColor || "#2B579A",
            } as React.CSSProperties
          }
          dangerouslySetInnerHTML={{ __html: data.html }}
        />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-white via-white/75 to-transparent" />
    </div>
  </div>
);

const SlideMiniPreview: React.FC<{ data: MoonSlideDeckData }> = ({ data }) => {
  const slide = data.slides[0];
  if (!slide) return null;

  return (
    <div className="relative flex h-44 w-full items-center justify-center overflow-hidden bg-[#F2ECEC] p-3.5">
      <div
        className="relative aspect-video w-full max-w-[264px] overflow-hidden rounded-md border border-[#D8CECE] shadow-sm"
        style={{ backgroundColor: slide.background }}
      >
        {slide.accentBar && <div className="absolute inset-x-0 top-0 h-1.5 bg-[#B81D24]" />}

        {slide.elements.map((el) => (
          <div
            key={el.id}
            className="pointer-events-none absolute overflow-hidden"
            style={{
              left: `${el.x}%`,
              top: `${el.y}%`,
              width: `${el.w}%`,
              height: `${el.h}%`,
            }}
          >
            {el.type === "shape" ? (
              el.shapeKind === "line" ? (
                <div
                  className="h-full w-full rounded-full"
                  style={{ backgroundColor: el.fill || "#B81D24" }}
                />
              ) : (
                <div
                  className="h-full w-full"
                  style={{
                    backgroundColor: el.fill || "#FDF2F2",
                    border: el.stroke ? `1px solid ${el.stroke}` : undefined,
                    borderRadius:
                      el.shapeKind === "circle"
                        ? "9999px"
                        : el.shapeKind === "rounded"
                        ? "4px"
                        : "1px",
                  }}
                />
              )
            ) : el.type === "image" && el.imageUrl ? (
              <img src={el.imageUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div
                className="h-full w-full whitespace-pre-wrap break-words leading-tight"
                style={{
                  fontFamily: el.fontFamily ? formatFontStack(el.fontFamily) : undefined,
                  fontSize: `${Math.max(5.5, (el.fontSize || 20) * 0.29)}px`,
                  fontWeight:
                    el.fontWeight === "bold" ? 700 : el.fontWeight === "semibold" ? 600 : 400,
                  textAlign: el.align || "left",
                  color: el.color || "#1C1917",
                }}
              >
                {el.content}
              </div>
            )}
          </div>
        ))}

        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold text-white">
          {data.slides.length} {data.slides.length === 1 ? "slide" : "slides"}
        </span>
      </div>
    </div>
  );
};

const SheetMiniPreview: React.FC<{ data: MoonSheetWorkbookData }> = ({ data }) => {
  const tab = data.tabs[0];

  const rows = useMemo(() => {
    if (!tab) return [];
    const cache = new Map<string, EvalResult>();
    const out: Array<Array<{ text: string; bg?: string; color?: string; bold?: boolean; align?: string }>> = [];
    for (let r = 0; r < 7; r++) {
      const cols = [];
      let rowHasValue = false;
      for (let c = 0; c < 4; c++) {
        const k = cellKey(c, r);
        const cell = tab.cells[k];
        const evaluated = evaluateCell(k, tab, new Set(), cache);
        const text = formatCellValue(evaluated, cell?.format);
        if (text) rowHasValue = true;
        cols.push({
          text,
          bg: cell?.format?.bg,
          color: cell?.format?.color,
          bold: cell?.format?.bold,
          align: cell?.format?.align || (typeof evaluated === "number" ? "right" : "left"),
        });
      }
      if (rowHasValue || r < 5) out.push(cols);
    }
    return out.slice(0, 6);
  }, [tab]);

  const headerBg = tab?.cells?.A1?.format?.bg || "#EEF8F4";
  const headerFg = tab?.cells?.A1?.format?.color || "#0D4A36";

  return (
    <div className="relative flex h-44 w-full items-start justify-center overflow-hidden bg-[#F2ECEC] px-3.5 pt-3.5">
      <div className="h-full w-full overflow-hidden rounded-t-md border border-b-0 border-[#D8CECE] bg-white shadow-sm">
        <div
          className="flex items-center justify-between border-b border-[#E6DEDE] px-2 py-1 text-[8px] font-bold"
          style={{ backgroundColor: headerBg, color: headerFg }}
        >
          <span>{tab?.name || "Sheet 1"}</span>
          <span className="font-mono-code opacity-75">fx Live</span>
        </div>
        <table className="w-full table-fixed border-collapse text-[8px]">
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className="truncate border-b border-r border-[#EFEAEA] px-1.5 py-1"
                    style={{
                      backgroundColor: cell.bg || "#FFFFFF",
                      color: cell.color || "#1C1917",
                      fontWeight: cell.bold ? 700 : 400,
                      textAlign: (cell.align as "left" | "center" | "right") || "left",
                    }}
                  >
                    {cell.text || "\u00A0"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const PdfMiniPreview: React.FC<{ templateId: string }> = ({ templateId }) => {
  const isSignOff = templateId === "pdf-signoff";

  return (
    <div className="relative flex h-44 w-full items-start justify-center overflow-hidden bg-[#F2ECEC] px-4 pt-3.5">
      <div className="relative h-full w-full max-w-[236px] overflow-hidden rounded-t-md border border-b-0 border-[#DCD3D3] bg-white shadow-sm">
        {isSignOff ? (
          <>
            <div className="h-1.5 w-full bg-[#B81D24]" />
            <div className="p-3 space-y-2">
              <div>
                <div className="text-[10px] font-extrabold text-[#1C1917]">
                  Approval &amp; Sign-Off Form
                </div>
                <div className="text-[7px] font-semibold text-[#B81D24]">
                  Document Authorization Record
                </div>
              </div>
              <div className="space-y-1.5">
                {["Document / Project Title", "Prepared By", "Department"].map((lbl) => (
                  <div key={lbl}>
                    <div className="text-[6px] font-bold text-[#78716C]">{lbl}</div>
                    <div className="mt-0.5 h-3.5 rounded-[2px] border border-[#E6DEDE] bg-[#FAF8F8]" />
                  </div>
                ))}
              </div>
              <div className="rounded border border-[#E6DEDE] bg-[#FAF8F8] p-2">
                <div className="flex items-end justify-between gap-2 pt-3">
                  <div className="flex-1 border-b border-[#78716C] pb-0.5 text-[6px] font-bold text-[#78716C]">
                    Authorized Signature
                  </div>
                  <div className="w-12 border-b border-[#78716C] pb-0.5 text-[6px] font-bold text-[#78716C]">
                    Date
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between bg-[#B81D24] px-3 py-1.5 text-white">
              <span className="text-[8px] font-extrabold tracking-wide">MOON</span>
              <span className="text-[6px] opacity-85">PDF WORKSPACE</span>
            </div>
            <div className="p-3 space-y-2">
              <div>
                <div className="text-[10px] font-extrabold text-[#1C1917]">
                  Moon Sample Document
                </div>
                <div className="text-[7px] font-semibold text-[#B81D24]">
                  Interactive PDF Review &amp; Annotation Packet
                </div>
              </div>
              <div className="space-y-1 text-[6.5px] leading-relaxed text-[#44403C]">
                <div>1. Add text annotations or review notes on any page.</div>
                <div>2. Highlight passages or apply solid redaction blocks.</div>
                <div>3. Sketch signatures or stamp APPROVED badges.</div>
              </div>
              <div className="rounded border border-[#F3C6C8] bg-[#FDF2F2] p-2">
                <div className="text-[6.5px] font-bold text-[#B81D24]">
                  Interactive Review Packet
                </div>
                <div className="mt-0.5 text-[6px] text-[#57534E]">
                  3 pages · Includes overview &amp; signature test sheet
                </div>
              </div>
            </div>
            <span className="absolute bottom-1.5 right-1.5 rounded bg-[#1C1917]/75 px-1.5 py-0.5 text-[8px] font-semibold text-white">
              3 pages
            </span>
          </>
        )}
      </div>
    </div>
  );
};
