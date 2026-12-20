import type {
  MoonSheetTab,
  MoonSheetWorkbookData,
  SheetCell,
  SheetCellFormat,
} from "../types/workspace";
import { cellKey, colIndexToLetter, NUM_COLS, parseCellRef } from "./sheetEngine";
import { uid } from "./templates";
import { SimpleZipArchive } from "./zipReader";
import {
  childElements,
  findAllDeep,
  findChild,
  findChildren,
  findFirstDeep,
  getAttr,
  getNodeText,
  isOle2BinaryMagic,
  isZipMagic,
  parseXml,
  relsPathForPart,
  resolveZipRelativePath,
  type XmlNode,
} from "./xmlLite";

export const MOON_SHEET_IMPORT_ACCEPT =
  ".xlsx,.ods,.csv,.tsv,.txt,.html,.htm,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet,text/csv,text/tab-separated-values,text/plain,text/html,application/json";

export const MAX_IMPORT_SHEET_ROWS = 150;
export const MAX_IMPORT_SHEET_COLS = NUM_COLS; // 26 (A..Z)
const MAX_IMPORT_TABS = 20;

export interface ImportedMoonSheetResult {
  title: string;
  data: MoonSheetWorkbookData;
  formatLabel: string;
  tabCount: number;
  cellCount: number;
  warnings: string[];
}

/* ==================== SHARED CELL & FORMULA HELPERS ==================== */

function excelSerialToIsoDate(serial: number, date1904: boolean): string | null {
  if (!Number.isFinite(serial) || serial < 0 || serial > 2958465) return null;
  // Excel 1900 system starts at 1899-12-30 (accounting for Excel's 1900 leap-year bug); 1904 system starts at 1904-01-01
  const epochMs = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const wholeDays = Math.floor(serial);
  const dt = new Date(epochMs + wholeDays * 86_400_000);
  if (Number.isNaN(dt.getTime())) return null;
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function shiftExcelFormulaRefs(formula: string, dCol: number, dRow: number): string {
  if (dCol === 0 && dRow === 0) return formula;
  let out = "";
  let inQuotes = false;
  let i = 0;

  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      out += ch;
      i++;
      continue;
    }
    if (!inQuotes) {
      const rest = formula.slice(i);
      const m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)\b/.exec(rest);
      const prevChar = i > 0 ? formula[i - 1] : "";
      const nextChar = m ? formula[i + m[0].length] || "" : "";
      if (m && !/[A-Za-z0-9_!]/.test(prevChar) && nextChar !== "(") {
        const parsed = parseCellRef(`${m[2]}${m[4]}`);
        if (parsed) {
          const colLocked = m[1] === "$";
          const rowLocked = m[3] === "$";
          const nextCol = colLocked ? parsed.col : Math.max(0, parsed.col + dCol);
          const nextRow = rowLocked ? parsed.row : Math.max(0, parsed.row + dRow);
          out += `${m[1]}${colIndexToLetter(nextCol)}${m[3]}${nextRow + 1}`;
          i += m[0].length;
          continue;
        }
      }
    }
    out += ch;
    i++;
  }
  return out;
}

function cleanExcelFormula(rawFormula: string): string {
  let f = rawFormula.trim();
  if (!f) return "";
  if (f.startsWith("=")) f = f.slice(1).trim();
  // Strip Excel future-function prefixes like _xlfn.CONCAT -> CONCAT
  f = f.replace(/\b_xlfn\./gi, "");
  return f ? `=${f}` : "";
}

/** Convert OpenFormula (ODS) syntax like `of:=SUM([.B2:.B7])` -> `=SUM(B2:B7)`. */
export function convertOpenFormulaToSheetFormula(rawFormula: string): string {
  let f = rawFormula.trim();
  if (!f) return "";
  f = f.replace(/^[a-zA-Z0-9_-]+:/, "").trim();
  if (!f.startsWith("=")) f = `=${f}`;
  // Convert single-sheet range refs `[.A1:.B5]` -> `A1:B5` and `[.A1]` -> `A1`
  f = f.replace(/\[\.(\$?[A-Za-z]+\$?\d+):\.(\$?[A-Za-z]+\$?\d+)\]/g, "$1:$2");
  f = f.replace(/\[\.(\$?[A-Za-z]+\$?\d+)\]/g, "$1");
  // Convert semicolon argument separators outside quotes into commas
  let out = "";
  let inQuotes = false;
  for (let i = 0; i < f.length; i++) {
    const ch = f[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      out += ch;
    } else if (!inQuotes && ch === ";") {
      out += ",";
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeXlsxColor(argb: string | undefined): string | null {
  if (!argb) return null;
  const clean = argb.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{8}$/.test(clean)) {
    const alpha = parseInt(clean.slice(0, 2), 16);
    if (alpha === 0) return null;
    return `#${clean.slice(2).toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return null;
}

function parsePlainCellValue(rawVal: string): SheetCell {
  const trimmed = rawVal.trim();
  if (!trimmed) return { raw: "" };
  if (trimmed.startsWith("=")) {
    return { raw: trimmed };
  }
  // Detect clean currency literals like "$1,250.00" or "-$42.50" so formulas & charts compute live
  const curMatch = /^(-?)\s*\$\s*(-?\d{1,3}(?:,\d{3})*(?:\.\d+)?|-?\d+(?:\.\d+)?)$/.exec(trimmed);
  if (curMatch) {
    const sign = curMatch[1] === "-" || curMatch[2].startsWith("-") ? "-" : "";
    const numStr = curMatch[2].replace(/^-/, "").replace(/,/g, "");
    if (!Number.isNaN(Number(numStr))) {
      return {
        raw: `${sign}${numStr}`,
        format: { numberFormat: "currency", align: "right" },
      };
    }
  }
  // Detect clean percentage literals like "18.5%" -> 0.185 with percent display
  const pctMatch = /^(-?\d+(?:\.\d+)?)%$/.exec(trimmed);
  if (pctMatch) {
    const num = Number(pctMatch[1]);
    if (Number.isFinite(num)) {
      return {
        raw: String(Math.round((num / 100) * 1e10) / 1e10),
        format: { numberFormat: "percent", align: "right" },
      };
    }
  }
  return { raw: trimmed };
}

function countWorkbookCells(tabs: MoonSheetTab[]): number {
  let count = 0;
  for (const tab of tabs) {
    for (const cell of Object.values(tab.cells)) {
      if (cell.raw.trim() !== "") count++;
    }
  }
  return count;
}

/* ==================== XLSX (.xlsx) IMPORTER ==================== */

interface XlsxCellStyleMeta {
  format: SheetCellFormat;
  isDate: boolean;
}

function classifyNumFmt(
  numFmtId: number,
  customCode: string | undefined
): { numberFormat?: SheetCellFormat["numberFormat"]; isDate: boolean } {
  if (
    (numFmtId >= 14 && numFmtId <= 22) ||
    (numFmtId >= 45 && numFmtId <= 47)
  ) {
    return { isDate: true };
  }
  if ((numFmtId >= 5 && numFmtId <= 8) || numFmtId === 42 || numFmtId === 44) {
    return { numberFormat: "currency", isDate: false };
  }
  if (numFmtId === 9 || numFmtId === 10) {
    return { numberFormat: "percent", isDate: false };
  }
  if (numFmtId === 2 || numFmtId === 4 || (numFmtId >= 37 && numFmtId <= 40)) {
    return { numberFormat: "number", isDate: false };
  }

  if (customCode) {
    // Strip bracketed locale/color tags except currency markers [$...] and quoted literals
    const hasCurrency = /\[\$[^-\]]|[$€£¥]/.test(customCode);
    if (hasCurrency) return { numberFormat: "currency", isDate: false };
    const stripped = customCode
      .replace(/"[^"]*"/g, "")
      .replace(/\[[^\]]*\]/g, "");
    if (stripped.includes("%")) return { numberFormat: "percent", isDate: false };
    if (/[ymd]/i.test(stripped) && !/[#0]/.test(stripped.replace(/[ymdhs]/gi, ""))) {
      return { isDate: true };
    }
    if (/0\.0|#,##0/.test(stripped)) {
      return { numberFormat: "number", isDate: false };
    }
  }
  return { isDate: false };
}

function parseXlsxStyles(xmlText: string | null): XlsxCellStyleMeta[] {
  if (!xmlText) return [];
  const root = parseXml(xmlText);

  // 1) Custom number formats
  const numFmtCodes = new Map<number, string>();
  const numFmts = findFirstDeep(root, "numfmts");
  for (const nf of findChildren(numFmts, "numfmt")) {
    const id = parseInt(getAttr(nf, "numfmtid") || "", 10);
    const code = getAttr(nf, "formatcode");
    if (Number.isFinite(id) && code) {
      numFmtCodes.set(id, code);
    }
  }

  // 2) Fonts
  const fonts: Array<{ bold?: boolean; italic?: boolean; color?: string }> = [];
  const fontsNode = findFirstDeep(root, "fonts");
  for (const f of findChildren(fontsNode, "font")) {
    const bNode = findChild(f, "b");
    const iNode = findChild(f, "i");
    const bold = Boolean(bNode && getAttr(bNode, "val") !== "0" && getAttr(bNode, "val") !== "false");
    const italic = Boolean(iNode && getAttr(iNode, "val") !== "0" && getAttr(iNode, "val") !== "false");
    const colNode = findChild(f, "color");
    const rgbHex = normalizeXlsxColor(getAttr(colNode, "rgb"));
    fonts.push({
      bold: bold || undefined,
      italic: italic || undefined,
      color: rgbHex && rgbHex !== "#000000" ? rgbHex : undefined,
    });
  }

  // 3) Fills
  const fills: Array<string | undefined> = [];
  const fillsNode = findFirstDeep(root, "fills");
  for (const fill of findChildren(fillsNode, "fill")) {
    const pf = findChild(fill, "patternfill");
    const pt = (getAttr(pf, "patterntype") || "").toLowerCase();
    if (pt === "solid") {
      const fg = findChild(pf, "fgcolor");
      const hex = normalizeXlsxColor(getAttr(fg, "rgb"));
      fills.push(hex && hex !== "#FFFFFF" ? hex : undefined);
    } else {
      fills.push(undefined);
    }
  }

  // 4) CellXfs
  const cellXfsNode = findFirstDeep(root, "cellxfs");
  const metas: XlsxCellStyleMeta[] = [];
  for (const xf of findChildren(cellXfsNode, "xf")) {
    const numFmtId = parseInt(getAttr(xf, "numfmtid") || "0", 10) || 0;
    const fontId = parseInt(getAttr(xf, "fontid") || "0", 10) || 0;
    const fillId = parseInt(getAttr(xf, "fillid") || "0", 10) || 0;
    const alignNode = findChild(xf, "alignment");
    const horiz = (getAttr(alignNode, "horizontal") || "").toLowerCase();

    const nf = classifyNumFmt(numFmtId, numFmtCodes.get(numFmtId));
    const font = fonts[fontId];
    const bg = fills[fillId];

    const format: SheetCellFormat = {};
    if (font?.bold) format.bold = true;
    if (font?.italic) format.italic = true;
    if (font?.color) format.color = font.color;
    if (bg) format.bg = bg;
    if (horiz === "left" || horiz === "center" || horiz === "right") {
      format.align = horiz;
    }
    if (nf.numberFormat) format.numberFormat = nf.numberFormat;

    metas.push({ format, isDate: nf.isDate });
  }
  return metas;
}

async function importXlsxBytes(
  bytes: Uint8Array,
  warnings: string[]
): Promise<MoonSheetWorkbookData> {
  const zip = new SimpleZipArchive(bytes);

  // 1) Shared Strings
  const sharedStrings: string[] = [];
  const ssXml = await zip.readText("xl/sharedStrings.xml");
  if (ssXml) {
    const ssRoot = parseXml(ssXml);
    for (const si of findAllDeep(ssRoot, "si")) {
      const parts: string[] = [];
      for (const ch of childElements(si)) {
        if (ch.local === "t") {
          parts.push(getNodeText(ch));
        } else if (ch.local === "r") {
          const tNode = findChild(ch, "t");
          if (tNode) parts.push(getNodeText(tNode));
        }
      }
      sharedStrings.push(parts.join(""));
    }
  }

  // 2) Styles
  const styles = parseXlsxStyles(await zip.readText("xl/styles.xml"));

  // 3) Workbook sheet names + paths
  let date1904 = false;
  const sheetEntries: Array<{ name: string; path: string }> = [];
  const wbXmlText = await zip.readText("xl/workbook.xml");
  const wbRelsText = await zip.readText(relsPathForPart("xl/workbook.xml"));

  if (wbXmlText) {
    const wbRoot = parseXml(wbXmlText);
    const wbPr = findFirstDeep(wbRoot, "workbookpr");
    if (getAttr(wbPr, "date1904") === "1" || getAttr(wbPr, "date1904") === "true") {
      date1904 = true;
    }

    const relMap = new Map<string, string>();
    if (wbRelsText) {
      const relRoot = parseXml(wbRelsText);
      for (const rel of findAllDeep(relRoot, "relationship")) {
        const id = getAttr(rel, "id");
        const target = getAttr(rel, "target");
        if (id && target) {
          relMap.set(id, resolveZipRelativePath("xl/workbook.xml", target));
        }
      }
    }

    const sheetsNode = findFirstDeep(wbRoot, "sheets");
    for (const sh of findChildren(sheetsNode, "sheet")) {
      const name = getAttr(sh, "name") || `Sheet ${sheetEntries.length + 1}`;
      const rId = getAttr(sh, "r:id", "id");
      const targetPath = rId ? relMap.get(rId) : undefined;
      if (targetPath && zip.has(targetPath)) {
        sheetEntries.push({ name, path: targetPath });
      }
    }
  }

  if (sheetEntries.length === 0) {
    const discovered = zip
      .listFiles()
      .filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(f))
      .sort((a, b) => {
        const na = parseInt(/sheet(\d+)/i.exec(a)?.[1] || "0", 10);
        const nb = parseInt(/sheet(\d+)/i.exec(b)?.[1] || "0", 10);
        return na - nb;
      });
    discovered.forEach((p, idx) => sheetEntries.push({ name: `Sheet ${idx + 1}`, path: p }));
  }

  if (sheetEntries.length === 0) {
    throw new Error("No worksheets were found inside this .xlsx workbook.");
  }

  if (sheetEntries.length > MAX_IMPORT_TABS) {
    warnings.push(`Imported first ${MAX_IMPORT_TABS} of ${sheetEntries.length} worksheets.`);
    sheetEntries.length = MAX_IMPORT_TABS;
  }

  let truncatedGrid = false;
  const tabs: MoonSheetTab[] = [];

  for (const entry of sheetEntries) {
    const sheetXmlText = await zip.readText(entry.path);
    if (!sheetXmlText) continue;

    const sheetRoot = parseXml(sheetXmlText);
    const sheetData = findFirstDeep(sheetRoot, "sheetdata");
    const cells: Record<string, SheetCell> = {};
    const sharedFormulaMasters = new Map<
      string,
      { formula: string; baseCol: number; baseRow: number }
    >();

    let implicitRowIdx = 0;
    for (const rowNode of findChildren(sheetData, "row")) {
      const rAttr = parseInt(getAttr(rowNode, "r") || "", 10);
      const rowIdx = Number.isFinite(rAttr) && rAttr >= 1 ? rAttr - 1 : implicitRowIdx;
      implicitRowIdx = rowIdx + 1;

      if (rowIdx >= MAX_IMPORT_SHEET_ROWS) {
        if (childElements(rowNode).length > 0) truncatedGrid = true;
        continue;
      }

      let implicitColIdx = 0;
      for (const cNode of findChildren(rowNode, "c")) {
        const refAttr = getAttr(cNode, "r");
        const parsedRef = refAttr ? parseCellRef(refAttr) : null;
        const colIdx = parsedRef ? parsedRef.col : implicitColIdx;
        const targetRow = parsedRef ? parsedRef.row : rowIdx;
        implicitColIdx = colIdx + 1;

        if (colIdx >= MAX_IMPORT_SHEET_COLS || targetRow >= MAX_IMPORT_SHEET_ROWS) {
          truncatedGrid = true;
          continue;
        }

        const cellType = getAttr(cNode, "t") || "";
        const styleIdx = parseInt(getAttr(cNode, "s") || "-1", 10);
        const styleMeta = styleIdx >= 0 ? styles[styleIdx] : undefined;

        const fNode = findChild(cNode, "f");
        const vNode = findChild(cNode, "v");
        const isNode = findChild(cNode, "is");

        // Resolve cached display value
        let cachedValue = "";
        if (cellType === "s") {
          const idx = parseInt(getNodeText(vNode).trim(), 10);
          cachedValue = Number.isFinite(idx) && idx >= 0 ? sharedStrings[idx] ?? "" : "";
        } else if (cellType === "inlineStr") {
          cachedValue = findAllDeep(isNode, "t")
            .map((t) => getNodeText(t))
            .join("");
        } else if (cellType === "b") {
          cachedValue = getNodeText(vNode).trim() === "1" ? "TRUE" : "FALSE";
        } else if (cellType === "str" || cellType === "e") {
          cachedValue = getNodeText(vNode);
        } else {
          const vText = getNodeText(vNode).trim();
          if (vText && styleMeta?.isDate) {
            const serial = Number(vText);
            const iso = excelSerialToIsoDate(serial, date1904);
            cachedValue = iso ?? vText;
          } else {
            cachedValue = vText;
          }
        }

        // Resolve live formula (including Excel shared formulas!)
        let raw = cachedValue;
        if (fNode) {
          const fType = (getAttr(fNode, "t") || "").toLowerCase();
          const si = getAttr(fNode, "si") || "";
          const fBody = getNodeText(fNode).trim();
          let resolvedFormula = "";

          if (fType === "shared" && si) {
            if (fBody) {
              sharedFormulaMasters.set(si, {
                formula: fBody,
                baseCol: colIdx,
                baseRow: targetRow,
              });
              resolvedFormula = cleanExcelFormula(fBody);
            } else {
              const master = sharedFormulaMasters.get(si);
              if (master) {
                resolvedFormula = cleanExcelFormula(
                  shiftExcelFormulaRefs(
                    master.formula,
                    colIdx - master.baseCol,
                    targetRow - master.baseRow
                  )
                );
              }
            }
          } else if (fBody) {
            resolvedFormula = cleanExcelFormula(fBody);
          }

          // Keep live single-sheet formulas; fall back to cached value for cross-sheet references (`Sheet2!A1`)
          if (resolvedFormula && !resolvedFormula.includes("!")) {
            raw = resolvedFormula;
          } else if (cachedValue) {
            raw = cachedValue;
          } else if (resolvedFormula) {
            raw = resolvedFormula;
          }
        }

        const hasFmt = styleMeta && Object.keys(styleMeta.format).length > 0;
        if (raw !== "" || hasFmt) {
          const key = cellKey(colIdx, targetRow);
          cells[key] = hasFmt ? { raw, format: { ...styleMeta!.format } } : { raw };
        }
      }
    }

    tabs.push({
      id: uid("tab"),
      name: entry.name.slice(0, 32),
      cells,
    });
  }

  if (truncatedGrid) {
    warnings.push(
      `Imported first ${MAX_IMPORT_SHEET_ROWS} rows × ${MAX_IMPORT_SHEET_COLS} columns for smooth editing.`
    );
  }

  if (tabs.length === 0) {
    tabs.push({ id: uid("tab"), name: "Sheet 1", cells: {} });
  }

  return {
    activeTabId: tabs[0].id,
    tabs,
  };
}

/* ==================== ODS (.ods) OPENDOCUMENT SPREADSHEET IMPORTER ==================== */

async function importOdsBytes(
  bytes: Uint8Array,
  warnings: string[]
): Promise<MoonSheetWorkbookData> {
  const zip = new SimpleZipArchive(bytes);
  const contentText = await zip.readText("content.xml");
  if (!contentText) {
    throw new Error("Could not find content.xml inside this .ods spreadsheet.");
  }

  const root = parseXml(contentText);
  const spreadsheet = findFirstDeep(root, "spreadsheet");
  const tables = findChildren(spreadsheet, "table");
  if (tables.length === 0) {
    throw new Error("No sheets were found inside this .ods file.");
  }

  if (tables.length > MAX_IMPORT_TABS) {
    warnings.push(`Imported first ${MAX_IMPORT_TABS} of ${tables.length} sheets.`);
    tables.length = MAX_IMPORT_TABS;
  }

  let truncatedGrid = false;
  const tabs: MoonSheetTab[] = [];

  for (let tIdx = 0; tIdx < tables.length; tIdx++) {
    const tbl = tables[tIdx];
    const tabName = getAttr(tbl, "table:name", "name") || `Sheet ${tIdx + 1}`;
    const cells: Record<string, SheetCell> = {};

    let rowIdx = 0;
    for (const rowNode of findChildren(tbl, "table-row")) {
      const rowRepeat = Math.max(
        1,
        parseInt(getAttr(rowNode, "table:number-rows-repeated") || "1", 10) || 1
      );

      if (rowIdx >= MAX_IMPORT_SHEET_ROWS) {
        // Check if this row actually contains data before warning
        const hasAnyText = findAllDeep(rowNode, "p").some((p) => getNodeText(p).trim().length > 0);
        if (hasAnyText) truncatedGrid = true;
        break;
      }

      // Extract non-empty cells from this row template
      const rowCells: Array<{ col: number; cell: SheetCell }> = [];
      let colIdx = 0;
      for (const ch of childElements(rowNode)) {
        if (ch.local !== "table-cell" && ch.local !== "covered-table-cell") continue;
        const colRepeat = Math.max(
          1,
          parseInt(getAttr(ch, "table:number-columns-repeated") || "1", 10) || 1
        );

        const formulaAttr = getAttr(ch, "table:formula");
        const valType = (getAttr(ch, "office:value-type") || "").toLowerCase();
        const numVal = getAttr(ch, "office:value");
        const dateVal = getAttr(ch, "office:date-value");
        const boolVal = getAttr(ch, "office:boolean-value");
        const textContent = findChildren(ch, "p")
          .map((p) => getNodeText(p))
          .join("\n")
          .trim();

        let raw = "";
        let format: SheetCellFormat | undefined;

        if (formulaAttr) {
          const converted = convertOpenFormulaToSheetFormula(formulaAttr);
          // Unconverted bracketed refs (e.g. cross-sheet `[$Sheet2.A1]`) remain in brackets; decimals like `0.5` are fine
          if (converted && !converted.includes("!") && !converted.includes("[")) {
            raw = converted;
          } else if (numVal !== undefined) {
            raw = numVal;
          } else {
            raw = textContent || converted;
          }
        } else if (valType === "currency" && numVal !== undefined) {
          raw = numVal;
          format = { numberFormat: "currency", align: "right" };
        } else if (valType === "percentage" && numVal !== undefined) {
          raw = numVal;
          format = { numberFormat: "percent", align: "right" };
        } else if (valType === "float" && numVal !== undefined) {
          raw = numVal;
        } else if (valType === "date" && dateVal) {
          raw = dateVal.slice(0, 10);
        } else if (valType === "boolean" && boolVal) {
          raw = boolVal.toUpperCase();
        } else if (textContent) {
          raw = textContent;
        }

        if (raw) {
          const maxRepeat = Math.min(colRepeat, MAX_IMPORT_SHEET_COLS - colIdx);
          if (colIdx + colRepeat > MAX_IMPORT_SHEET_COLS) truncatedGrid = true;
          for (let k = 0; k < maxRepeat; k++) {
            rowCells.push({
              col: colIdx + k,
              cell: format ? { raw, format: { ...format } } : { raw },
            });
          }
        }

        colIdx += colRepeat;
        if (colIdx >= MAX_IMPORT_SHEET_COLS + 64) {
          // Stop scanning massive trailing empty column repeats (e.g., 1024 empty cols)
          break;
        }
      }

      if (rowCells.length === 0) {
        // Empty repeated rows (like LibreOffice's 1,048,576 trailing blank rows) advance cursor safely
        rowIdx += Math.min(rowRepeat, MAX_IMPORT_SHEET_ROWS + 1);
        continue;
      }

      const appliedRows = Math.min(rowRepeat, MAX_IMPORT_SHEET_ROWS - rowIdx);
      if (rowIdx + rowRepeat > MAX_IMPORT_SHEET_ROWS) truncatedGrid = true;
      for (let rr = 0; rr < appliedRows; rr++) {
        for (const item of rowCells) {
          cells[cellKey(item.col, rowIdx + rr)] = item.cell.format
            ? { raw: item.cell.raw, format: { ...item.cell.format } }
            : { raw: item.cell.raw };
        }
      }
      rowIdx += appliedRows;
    }

    tabs.push({
      id: uid("tab"),
      name: tabName.slice(0, 32),
      cells,
    });
  }

  if (truncatedGrid) {
    warnings.push(
      `Imported first ${MAX_IMPORT_SHEET_ROWS} rows × ${MAX_IMPORT_SHEET_COLS} columns for smooth editing.`
    );
  }

  return {
    activeTabId: tabs[0].id,
    tabs,
  };
}

/* ==================== CSV / TSV DELIMITED IMPORTER ==================== */

function detectDelimiter(text: string, forceTab: boolean): string {
  if (forceTab) return "\t";
  const sampleLines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .slice(0, 10);

  const countOutsideQuotes = (line: string, delim: string): number => {
    let inQ = false;
    let count = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && ch === delim) count++;
    }
    return count;
  };

  let commas = 0;
  let semis = 0;
  let tabs = 0;
  for (const line of sampleLines) {
    commas += countOutsideQuotes(line, ",");
    semis += countOutsideQuotes(line, ";");
    tabs += countOutsideQuotes(line, "\t");
  }

  if (tabs > commas && tabs >= semis && tabs > 0) return "\t";
  if (semis > commas && semis > 0) return ";";
  return ",";
}

export function parseDelimitedToCells(
  text: string,
  delimiter?: string
): { cells: Record<string, SheetCell>; truncated: boolean } {
  const clean = text.replace(/^\uFEFF/, "");
  const sep = delimiter ?? detectDelimiter(clean, false);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  let truncated = rows.length > MAX_IMPORT_SHEET_ROWS;
  const cells: Record<string, SheetCell> = {};

  rows.slice(0, MAX_IMPORT_SHEET_ROWS).forEach((cols, r) => {
    if (cols.length > MAX_IMPORT_SHEET_COLS) truncated = true;
    cols.slice(0, MAX_IMPORT_SHEET_COLS).forEach((val, c) => {
      const parsed = parsePlainCellValue(val);
      if (parsed.raw) {
        cells[cellKey(c, r)] = parsed;
      }
    });
  });

  return { cells, truncated };
}

/* ==================== HTML TABLE IMPORTER ==================== */

export function htmlTablesToMoonSheetWorkbook(
  html: string,
  warnings: string[]
): MoonSheetWorkbookData {
  const tables: Array<{ name: string; rows: Array<Array<{ text: string; isHeader: boolean }>> }> = [];

  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const tblEls = Array.from(doc.querySelectorAll("table")).slice(0, MAX_IMPORT_TABS);
    tblEls.forEach((tbl, idx) => {
      const caption = tbl.querySelector("caption")?.textContent?.trim();
      const rows = Array.from(tbl.querySelectorAll("tr")).map((tr) =>
        Array.from(tr.querySelectorAll("th, td")).map((cell) => ({
          text: (cell.textContent || "").trim(),
          isHeader: cell.tagName.toLowerCase() === "th",
        }))
      );
      if (rows.some((r) => r.some((c) => c.text.length > 0))) {
        tables.push({ name: caption || `Sheet ${idx + 1}`, rows });
      }
    });
  } else {
    // Fallback regex extractor for non-DOM environments
    const tableMatches = html.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || [];
    tableMatches.slice(0, MAX_IMPORT_TABS).forEach((tblHtml, idx) => {
      const trMatches = tblHtml.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
      const rows = trMatches.map((tr) => {
        const out: Array<{ text: string; isHeader: boolean }> = [];
        const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
        let m: RegExpExecArray | null;
        while ((m = cellRegex.exec(tr)) !== null) {
          const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          out.push({ text, isHeader: m[1].toLowerCase() === "th" });
        }
        return out;
      });
      if (rows.some((r) => r.some((c) => c.text.length > 0))) {
        tables.push({ name: `Sheet ${idx + 1}`, rows });
      }
    });
  }

  if (tables.length === 0) {
    throw new Error("No HTML tables were found in this file.");
  }

  let truncated = false;
  const tabs: MoonSheetTab[] = tables.map((tbl) => {
    const cells: Record<string, SheetCell> = {};
    if (tbl.rows.length > MAX_IMPORT_SHEET_ROWS) truncated = true;
    tbl.rows.slice(0, MAX_IMPORT_SHEET_ROWS).forEach((row, r) => {
      if (row.length > MAX_IMPORT_SHEET_COLS) truncated = true;
      row.slice(0, MAX_IMPORT_SHEET_COLS).forEach((item, c) => {
        const parsed = parsePlainCellValue(item.text);
        if (parsed.raw) {
          cells[cellKey(c, r)] = item.isHeader
            ? { ...parsed, format: { ...parsed.format, bold: true, bg: "#EEF8F4" } }
            : parsed;
        }
      });
    });
    return {
      id: uid("tab"),
      name: tbl.name.slice(0, 32),
      cells,
    };
  });

  if (truncated) {
    warnings.push(
      `Imported first ${MAX_IMPORT_SHEET_ROWS} rows × ${MAX_IMPORT_SHEET_COLS} columns for smooth editing.`
    );
  }

  return {
    activeTabId: tabs[0].id,
    tabs,
  };
}

/* ==================== JSON TABULAR IMPORTER ==================== */

function arrayToSheetCells(
  arr: unknown[],
  warnings: string[]
): Record<string, SheetCell> {
  const cells: Record<string, SheetCell> = {};
  if (arr.length === 0) return cells;

  let truncated = false;

  // Case A: 2D array [[a, b], [1, 2]]
  if (Array.isArray(arr[0])) {
    if (arr.length > MAX_IMPORT_SHEET_ROWS) truncated = true;
    arr.slice(0, MAX_IMPORT_SHEET_ROWS).forEach((rawRow, r) => {
      if (!Array.isArray(rawRow)) return;
      if (rawRow.length > MAX_IMPORT_SHEET_COLS) truncated = true;
      rawRow.slice(0, MAX_IMPORT_SHEET_COLS).forEach((val, c) => {
        if (val === null || val === undefined) return;
        const parsed = parsePlainCellValue(String(val));
        if (parsed.raw) cells[cellKey(c, r)] = parsed;
      });
    });
  } else if (typeof arr[0] === "object" && arr[0] !== null) {
    // Case B: Array of objects [{ name: "Alice", score: 95 }, ...]
    const keySet = new Set<string>();
    for (const item of arr.slice(0, MAX_IMPORT_SHEET_ROWS)) {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        for (const k of Object.keys(item as Record<string, unknown>)) {
          keySet.add(k);
        }
      }
    }
    const headers = Array.from(keySet);
    if (headers.length > MAX_IMPORT_SHEET_COLS) truncated = true;
    const cols = headers.slice(0, MAX_IMPORT_SHEET_COLS);

    cols.forEach((h, c) => {
      cells[cellKey(c, 0)] = {
        raw: h,
        format: { bold: true, bg: "#EEF8F4" },
      };
    });

    if (arr.length + 1 > MAX_IMPORT_SHEET_ROWS) truncated = true;
    arr.slice(0, MAX_IMPORT_SHEET_ROWS - 1).forEach((item, idx) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return;
      const obj = item as Record<string, unknown>;
      cols.forEach((h, c) => {
        const val = obj[h];
        if (val === null || val === undefined) return;
        const str = typeof val === "object" ? JSON.stringify(val) : String(val);
        const parsed = parsePlainCellValue(str);
        if (parsed.raw) cells[cellKey(c, idx + 1)] = parsed;
      });
    });
  } else {
    // Case C: 1D primitive array
    if (arr.length > MAX_IMPORT_SHEET_ROWS) truncated = true;
    arr.slice(0, MAX_IMPORT_SHEET_ROWS).forEach((val, r) => {
      if (val === null || val === undefined) return;
      const parsed = parsePlainCellValue(String(val));
      if (parsed.raw) cells[cellKey(0, r)] = parsed;
    });
  }

  if (truncated) {
    warnings.push(
      `Imported first ${MAX_IMPORT_SHEET_ROWS} rows × ${MAX_IMPORT_SHEET_COLS} columns for smooth editing.`
    );
  }
  return cells;
}

export function jsonToMoonSheetWorkbook(
  rawJson: string,
  warnings: string[]
): MoonSheetWorkbookData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("This .json file is not valid JSON.");
  }

  // Direct MoonSheetWorkbookData snapshot support
  if (
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    Array.isArray((parsed as { tabs?: unknown }).tabs)
  ) {
    const maybeTabs = (parsed as MoonSheetWorkbookData).tabs.filter(
      (t) => t && typeof t.name === "string" && t.cells && typeof t.cells === "object"
    );
    if (maybeTabs.length > 0) {
      const cloned = maybeTabs.slice(0, MAX_IMPORT_TABS).map((t) => ({
        ...t,
        id: uid("tab"),
      }));
      return { activeTabId: cloned[0].id, tabs: cloned };
    }
  }

  if (Array.isArray(parsed)) {
    const tab: MoonSheetTab = {
      id: uid("tab"),
      name: "Data",
      cells: arrayToSheetCells(parsed, warnings),
    };
    return { activeTabId: tab.id, tabs: [tab] };
  }

  if (parsed && typeof parsed === "object") {
    const entries = Object.entries(parsed as Record<string, unknown>);
    const arrayEntries = entries.filter(([, v]) => Array.isArray(v)) as Array<[string, unknown[]]>;
    if (arrayEntries.length > 0) {
      const tabs: MoonSheetTab[] = arrayEntries.slice(0, MAX_IMPORT_TABS).map(([k, arr]) => ({
        id: uid("tab"),
        name: k.slice(0, 32),
        cells: arrayToSheetCells(arr, warnings),
      }));
      return { activeTabId: tabs[0].id, tabs };
    }
    // Single key-value record -> 2-column table
    const cells: Record<string, SheetCell> = {
      A1: { raw: "Key", format: { bold: true, bg: "#EEF8F4" } },
      B1: { raw: "Value", format: { bold: true, bg: "#EEF8F4" } },
    };
    entries.slice(0, MAX_IMPORT_SHEET_ROWS - 1).forEach(([k, v], idx) => {
      cells[cellKey(0, idx + 1)] = { raw: k };
      const str = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
      if (str) cells[cellKey(1, idx + 1)] = parsePlainCellValue(str);
    });
    const tab: MoonSheetTab = { id: uid("tab"), name: "Sheet 1", cells };
    return { activeTabId: tab.id, tabs: [tab] };
  }

  throw new Error("Could not interpret this JSON file as tabular spreadsheet data.");
}

/* ==================== UNIFIED ENTRY POINT ==================== */

function stripSheetExtension(fileName: string): string {
  const stripped = fileName
    .replace(/\.(xlsx|ods|csv|tsv|txt|html|htm|json|xls|numbers)$/i, "")
    .trim();
  return stripped || "Imported Sheet";
}

export async function importSpreadsheetFileToMoonSheet(file: {
  name: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
}): Promise<ImportedMoonSheetResult> {
  const rawBuf = await file.arrayBuffer();
  const bytes = new Uint8Array(rawBuf);
  if (bytes.byteLength === 0) {
    throw new Error("The selected spreadsheet file is empty.");
  }

  const lower = file.name.toLowerCase();
  const warnings: string[] = [];

  if (lower.endsWith(".xls") || isOle2BinaryMagic(bytes)) {
    throw new Error(
      "Legacy binary .xls files cannot be read directly. Save or export as .xlsx, .ods, or .csv and import again."
    );
  }

  if (lower.endsWith(".numbers")) {
    throw new Error(
      "Apple Numbers (.numbers) files should be exported as .xlsx or .csv from Numbers before importing."
    );
  }

  let data: MoonSheetWorkbookData;
  let formatLabel = "Spreadsheet";

  if (lower.endsWith(".xlsx")) {
    data = await importXlsxBytes(bytes, warnings);
    formatLabel = "XLSX";
  } else if (lower.endsWith(".ods")) {
    data = await importOdsBytes(bytes, warnings);
    formatLabel = "ODS";
  } else if (isZipMagic(bytes)) {
    const zip = new SimpleZipArchive(bytes);
    if (zip.has("content.xml") && !zip.has("xl/workbook.xml")) {
      data = await importOdsBytes(bytes, warnings);
      formatLabel = "ODS";
    } else if (
      zip.has("xl/workbook.xml") ||
      zip.listFiles().some((f) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(f))
    ) {
      data = await importXlsxBytes(bytes, warnings);
      formatLabel = "XLSX";
    } else {
      throw new Error(
        "This archive does not appear to be an .xlsx or .ods spreadsheet."
      );
    }
  } else {
    const text = new TextDecoder("utf-8").decode(bytes);
    if (lower.endsWith(".json")) {
      data = jsonToMoonSheetWorkbook(text, warnings);
      formatLabel = "JSON";
    } else if (
      lower.endsWith(".html") ||
      lower.endsWith(".htm") ||
      /<table\b/i.test(text)
    ) {
      data = htmlTablesToMoonSheetWorkbook(text, warnings);
      formatLabel = "HTML Table";
    } else {
      const isTsv = lower.endsWith(".tsv");
      const delim = detectDelimiter(text, isTsv);
      const { cells, truncated } = parseDelimitedToCells(text, delim);
      if (truncated) {
        warnings.push(
          `Imported first ${MAX_IMPORT_SHEET_ROWS} rows × ${MAX_IMPORT_SHEET_COLS} columns for smooth editing.`
        );
      }
      const tabId = uid("tab");
      data = {
        activeTabId: tabId,
        tabs: [
          {
            id: tabId,
            name: stripSheetExtension(file.name).slice(0, 28) || "Sheet 1",
            cells,
          },
        ],
      };
      formatLabel = isTsv || delim === "\t" ? "TSV" : "CSV";
    }
  }

  return {
    title: stripSheetExtension(file.name),
    data,
    formatLabel,
    tabCount: data.tabs.length,
    cellCount: countWorkbookCells(data.tabs),
    warnings,
  };
}
