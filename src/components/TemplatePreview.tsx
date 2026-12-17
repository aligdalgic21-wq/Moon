import React from "react";
import type { StyleTemplate } from "../types/workspace";
import {
  buildSurfaceBackgroundStyle,
  getChromeDecorationLayers,
  hexToRgba,
} from "../utils/canvasStyles";

export type TemplatePreviewMode = "suite" | "doc" | "slide" | "sheet";

interface TemplatePreviewProps {
  template: StyleTemplate;
  mode?: TemplatePreviewMode;
}

/**
 * Pure visual, 100% text-free style previews showing how one StyleTemplate
 * harmonizes across MoonDoc pages, MoonSlide canvases, and MoonSheet grids.
 */
export const TemplatePreview: React.FC<TemplatePreviewProps> = ({
  template,
  mode = "suite",
}) => {
  if (mode === "doc") return <DocStyleMini tpl={template} />;
  if (mode === "slide") return <SlideStyleMini tpl={template} />;
  if (mode === "sheet") return <SheetStyleMini tpl={template} />;
  return <UnifiedSuiteStyleMini tpl={template} />;
};

const ChromeLayers: React.FC<{ tpl: StyleTemplate; scale: number }> = ({ tpl, scale }) => {
  const layers = getChromeDecorationLayers({
    chromeStyle: tpl.chromeStyle,
    primaryColor: tpl.accentColor,
    secondaryColor: tpl.secondaryAccent,
    thickness: tpl.chromeThickness,
    scale,
  });
  return (
    <>
      {layers.map((l) => (
        <div key={l.key} style={l.style} />
      ))}
    </>
  );
};

const UnifiedSuiteStyleMini: React.FC<{ tpl: StyleTemplate }> = ({ tpl }) => {
  const bgStyle = buildSurfaceBackgroundStyle({
    bg: tpl.pageBg,
    bgEnd: tpl.pageBgEnd,
    angle: tpl.pageBgAngle ?? 135,
    pattern: tpl.pagePattern ?? "none",
    scale: 0.4,
  });

  return (
    <div
      className="relative flex h-44 w-full items-center justify-center overflow-hidden px-4 py-3.5"
      style={{
        backgroundColor: tpl.isDark ? "#0B0F19" : "#EDF1F7",
      }}
    >
      {/* Back Left: Mini Doc Page */}
      <div
        className="relative -mr-5 mt-2 h-32 w-24 shrink-0 overflow-hidden shadow-md"
        style={{
          ...bgStyle,
          border: `1px solid ${tpl.borderColor}`,
          borderRadius: `${Math.min(8, tpl.borderRadius)}px`,
        }}
      >
        <ChromeLayers tpl={tpl} scale={0.45} />
        <div className="relative z-10 space-y-1.5 px-3 pt-4">
          <div
            className="h-2 w-12 rounded-full"
            style={{ backgroundColor: tpl.headingColor }}
          />
          <div
            className="h-0.5 w-full rounded-full"
            style={{ backgroundColor: hexToRgba(tpl.accentColor, 0.35) }}
          />
          <div className="space-y-1 pt-0.5">
            <div
              className="h-1 w-full rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.25) }}
            />
            <div
              className="h-1 w-5/6 rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.2) }}
            />
            <div
              className="h-1 w-2/3 rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.2) }}
            />
          </div>
          <div
            className="mt-2 h-6 w-full rounded-xs border-l-2"
            style={{
              backgroundColor: tpl.surfaceBg,
              borderLeftColor: tpl.accentColor,
            }}
          />
          <div className="space-y-1 pt-1">
            <div
              className="h-1 w-full rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.2) }}
            />
            <div
              className="h-1 w-4/5 rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.16) }}
            />
          </div>
        </div>
      </div>

      {/* Center Front: Mini 16:9 Slide */}
      <div
        className="relative z-10 aspect-video w-40 shrink-0 overflow-hidden shadow-lg"
        style={{
          ...bgStyle,
          border: `1px solid ${tpl.borderColor}`,
          borderRadius: `${Math.min(10, tpl.borderRadius)}px`,
        }}
      >
        <ChromeLayers tpl={tpl} scale={0.5} />
        <div className="relative z-10 flex h-full flex-col justify-between p-3.5 pt-4">
          <div className="space-y-1.5">
            <div
              className="h-2.5 w-20 rounded-full"
              style={{ backgroundColor: tpl.headingColor }}
            />
            <div
              className="h-1 w-8 rounded-full"
              style={{ backgroundColor: tpl.accentColor }}
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div
              className="h-8 rounded-xs border"
              style={{
                backgroundColor: tpl.surfaceBg,
                borderColor: tpl.borderColor,
              }}
            />
            <div
              className="h-8 rounded-xs border"
              style={{
                backgroundColor: tpl.isDark ? hexToRgba(tpl.accentColor, 0.14) : tpl.pageBg,
                borderColor: tpl.borderColor,
              }}
            />
          </div>
        </div>
      </div>

      {/* Back Right: Mini Sheet Grid */}
      <div
        className="relative -ml-5 mt-3 h-28 w-24 shrink-0 overflow-hidden shadow-md"
        style={{
          backgroundColor: tpl.pageBg,
          border: `1px solid ${tpl.borderColor}`,
          borderRadius: `${Math.min(8, tpl.borderRadius)}px`,
        }}
      >
        <div
          className="h-3.5 w-full"
          style={{ backgroundColor: tpl.sheetHeaderBg }}
        />
        <div
          className="h-3 w-full border-b"
          style={{
            backgroundColor: hexToRgba(tpl.accentColor, tpl.isDark ? 0.25 : 0.12),
            borderColor: tpl.sheetGridColor,
          }}
        />
        <div className="grid grid-cols-3">
          {Array.from({ length: 15 }).map((_, idx) => {
            const row = Math.floor(idx / 3);
            const isZebra = row % 2 === 1;
            const isSelected = idx === 4;
            return (
              <div
                key={idx}
                className="h-4 border-b border-r"
                style={{
                  backgroundColor: isZebra ? tpl.sheetZebraBg : tpl.pageBg,
                  borderColor: tpl.sheetGridColor,
                  boxShadow: isSelected ? `inset 0 0 0 1.5px ${tpl.accentColor}` : undefined,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};

const DocStyleMini: React.FC<{ tpl: StyleTemplate }> = ({ tpl }) => {
  const bgStyle = buildSurfaceBackgroundStyle({
    bg: tpl.pageBg,
    bgEnd: tpl.pageBgEnd,
    angle: tpl.pageBgAngle ?? 135,
    pattern: tpl.pagePattern ?? "none",
    scale: 0.45,
  });

  return (
    <div
      className="relative flex h-44 w-full items-start justify-center overflow-hidden px-5 pt-3.5"
      style={{ backgroundColor: tpl.isDark ? "#0B0F19" : "#EDF1F7" }}
    >
      <div
        className="relative h-full w-full max-w-[210px] overflow-hidden rounded-t-md border border-b-0 shadow-md"
        style={{
          ...bgStyle,
          borderColor: tpl.borderColor,
          borderTopLeftRadius: `${Math.min(10, tpl.borderRadius)}px`,
          borderTopRightRadius: `${Math.min(10, tpl.borderRadius)}px`,
        }}
      >
        <ChromeLayers tpl={tpl} scale={0.65} />
        <div className="relative z-10 space-y-2.5 px-6 pt-6">
          <div className="space-y-1.5">
            <div
              className="h-3 w-28 rounded-full"
              style={{ backgroundColor: tpl.headingColor }}
            />
            <div
              className="h-0.5 w-full rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.accentColor, 0.3) }}
            />
          </div>
          <div className="space-y-1">
            <div
              className="h-1.5 w-full rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.24) }}
            />
            <div
              className="h-1.5 w-11/12 rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.18) }}
            />
            <div
              className="h-1.5 w-3/4 rounded-full"
              style={{ backgroundColor: hexToRgba(tpl.textColor, 0.18) }}
            />
          </div>
          <div
            className="h-8 w-full rounded-r-sm border-l-3"
            style={{
              backgroundColor: tpl.surfaceBg,
              borderLeftColor: tpl.accentColor,
            }}
          />
          <div
            className="overflow-hidden rounded-xs border"
            style={{ borderColor: tpl.borderColor }}
          >
            <div
              className="h-3 w-full"
              style={{ backgroundColor: tpl.surfaceBg }}
            />
            <div
              className="grid grid-cols-3 border-t"
              style={{ borderColor: tpl.borderColor }}
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-3 border-b border-r"
                  style={{ borderColor: tpl.borderColor }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const SlideStyleMini: React.FC<{ tpl: StyleTemplate }> = ({ tpl }) => {
  const bgStyle = buildSurfaceBackgroundStyle({
    bg: tpl.pageBg,
    bgEnd: tpl.pageBgEnd,
    angle: tpl.pageBgAngle ?? 135,
    pattern: tpl.pagePattern ?? "none",
    scale: 0.5,
  });

  return (
    <div
      className="relative flex h-44 w-full items-center justify-center overflow-hidden p-3.5"
      style={{ backgroundColor: tpl.isDark ? "#0B0F19" : "#EDF1F7" }}
    >
      <div
        className="relative aspect-video w-full max-w-[264px] overflow-hidden shadow-md"
        style={{
          ...bgStyle,
          border: `1px solid ${tpl.borderColor}`,
          borderRadius: `${Math.min(10, tpl.borderRadius)}px`,
        }}
      >
        <ChromeLayers tpl={tpl} scale={0.65} />
        <div className="relative z-10 flex h-full flex-col justify-between p-5 pt-6">
          <div className="space-y-2">
            <div
              className="h-3.5 w-32 rounded-full"
              style={{ backgroundColor: tpl.headingColor }}
            />
            <div
              className="h-1 w-12 rounded-full"
              style={{ backgroundColor: tpl.accentColor }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div
              className="h-14 border"
              style={{
                backgroundColor: tpl.surfaceBg,
                borderColor: tpl.borderColor,
                borderRadius: `${Math.min(8, tpl.borderRadius)}px`,
              }}
            />
            <div
              className="h-14 border"
              style={{
                backgroundColor: tpl.isDark ? hexToRgba(tpl.accentColor, 0.14) : tpl.pageBg,
                borderColor: tpl.borderColor,
                borderRadius: `${Math.min(8, tpl.borderRadius)}px`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const SheetStyleMini: React.FC<{ tpl: StyleTemplate }> = ({ tpl }) => (
  <div
    className="relative flex h-44 w-full items-start justify-center overflow-hidden px-4 pt-3.5"
    style={{ backgroundColor: tpl.isDark ? "#0B0F19" : "#EDF1F7" }}
  >
    <div
      className="h-full w-full overflow-hidden rounded-t-md border border-b-0 shadow-md"
      style={{
        backgroundColor: tpl.pageBg,
        borderColor: tpl.borderColor,
      }}
    >
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${tpl.accentColor} 0%, ${tpl.secondaryAccent} 100%)`,
        }}
      />
      <div
        className="grid grid-cols-5 border-b"
        style={{
          backgroundColor: tpl.sheetHeaderBg,
          borderColor: tpl.sheetGridColor,
        }}
      >
        {Array.from({ length: 5 }).map((_, c) => (
          <div
            key={c}
            className="h-5 border-r"
            style={{ borderColor: hexToRgba(tpl.sheetHeaderText, 0.2) }}
          />
        ))}
      </div>
      <div
        className="grid grid-cols-5 border-b"
        style={{
          backgroundColor: hexToRgba(tpl.accentColor, tpl.isDark ? 0.24 : 0.12),
          borderColor: tpl.sheetGridColor,
        }}
      >
        {Array.from({ length: 5 }).map((_, c) => (
          <div
            key={c}
            className="h-5 border-r"
            style={{ borderColor: tpl.sheetGridColor }}
          />
        ))}
      </div>
      <div className="grid grid-cols-5">
        {Array.from({ length: 25 }).map((_, idx) => {
          const r = Math.floor(idx / 5);
          const isZebra = r % 2 === 1;
          const isFocus = idx === 6;
          return (
            <div
              key={idx}
              className="h-5 border-b border-r"
              style={{
                backgroundColor: isZebra ? tpl.sheetZebraBg : tpl.pageBg,
                borderColor: tpl.sheetGridColor,
                boxShadow: isFocus ? `inset 0 0 0 1.5px ${tpl.accentColor}` : undefined,
              }}
            />
          );
        })}
      </div>
    </div>
  </div>
);
