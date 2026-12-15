import type { MoonSheetTab } from "../types/workspace";
import {
  cellKey,
  colIndexToLetter,
  letterToColIndex,
  NUM_COLS,
  NUM_ROWS,
  parseCellRef,
} from "./sheetEngine";

export type SheetFunctionCategory = "Math" | "Stats" | "Logic" | "Text" | "Date";

export interface SheetFunctionSpec {
  name: string;
  category: SheetFunctionCategory;
  params: string[];
  signature: string;
  description: string;
  example: string;
  zeroArgs?: boolean;
  priority?: number;
}

export const SHEET_FUNCTIONS: SheetFunctionSpec[] = [
  // Math & Aggregates
  {
    name: "SUM",
    category: "Math",
    params: ["value1", "[value2]", "..."],
    signature: "SUM(value1, [value2], ...)",
    description: "Adds all numbers in a range or list of values.",
    example: "=SUM(B2:B10)",
    priority: 100,
  },
  {
    name: "SUMIF",
    category: "Math",
    params: ["range", "criteria", "[sum_range]"],
    signature: "SUMIF(range, criteria, [sum_range])",
    description: "Sums cells that meet a single condition (e.g. \">100\" or \"Sales\").",
    example: "=SUMIF(A2:A10, \"Sales\", B2:B10)",
    priority: 92,
  },
  {
    name: "PRODUCT",
    category: "Math",
    params: ["value1", "[value2]", "..."],
    signature: "PRODUCT(value1, [value2], ...)",
    description: "Multiplies all numbers given as arguments or ranges.",
    example: "=PRODUCT(B2:B5)",
    priority: 65,
  },
  {
    name: "ROUND",
    category: "Math",
    params: ["number", "num_digits"],
    signature: "ROUND(number, num_digits)",
    description: "Rounds a number to a specified number of decimal places.",
    example: "=ROUND(B2, 2)",
    priority: 85,
  },
  {
    name: "ROUNDUP",
    category: "Math",
    params: ["number", "num_digits"],
    signature: "ROUNDUP(number, num_digits)",
    description: "Rounds a number away from zero to the specified digits.",
    example: "=ROUNDUP(B2, 0)",
    priority: 70,
  },
  {
    name: "ROUNDDOWN",
    category: "Math",
    params: ["number", "num_digits"],
    signature: "ROUNDDOWN(number, num_digits)",
    description: "Rounds a number toward zero to the specified digits.",
    example: "=ROUNDDOWN(B2, 1)",
    priority: 68,
  },
  {
    name: "ABS",
    category: "Math",
    params: ["number"],
    signature: "ABS(number)",
    description: "Returns the absolute (non-negative) value of a number.",
    example: "=ABS(B2-C2)",
    priority: 80,
  },
  {
    name: "INT",
    category: "Math",
    params: ["number"],
    signature: "INT(number)",
    description: "Rounds a number down to the nearest integer.",
    example: "=INT(B2)",
    priority: 62,
  },
  {
    name: "SQRT",
    category: "Math",
    params: ["number"],
    signature: "SQRT(number)",
    description: "Returns the positive square root of a number.",
    example: "=SQRT(B2)",
    priority: 66,
  },
  {
    name: "POWER",
    category: "Math",
    params: ["base", "exponent"],
    signature: "POWER(base, exponent)",
    description: "Raises a base number to the specified exponent.",
    example: "=POWER(B2, 2)",
    priority: 64,
  },
  {
    name: "MOD",
    category: "Math",
    params: ["number", "divisor"],
    signature: "MOD(number, divisor)",
    description: "Returns the remainder after dividing a number by a divisor.",
    example: "=MOD(A2, 7)",
    priority: 60,
  },

  // Statistics
  {
    name: "AVERAGE",
    category: "Stats",
    params: ["value1", "[value2]", "..."],
    signature: "AVERAGE(value1, [value2], ...)",
    description: "Calculates the arithmetic mean of numeric cells.",
    example: "=AVERAGE(B2:B10)",
    priority: 98,
  },
  {
    name: "AVERAGEIF",
    category: "Stats",
    params: ["range", "criteria", "[average_range]"],
    signature: "AVERAGEIF(range, criteria, [average_range])",
    description: "Averages cells in a range that match a condition.",
    example: "=AVERAGEIF(A2:A10, \"North\", B2:B10)",
    priority: 82,
  },
  {
    name: "AVG",
    category: "Stats",
    params: ["value1", "[value2]", "..."],
    signature: "AVG(value1, [value2], ...)",
    description: "Short alias for AVERAGE across numeric values.",
    example: "=AVG(B2:B10)",
    priority: 72,
  },
  {
    name: "COUNT",
    category: "Stats",
    params: ["value1", "[value2]", "..."],
    signature: "COUNT(value1, [value2], ...)",
    description: "Counts the number of cells containing numeric values.",
    example: "=COUNT(B2:B20)",
    priority: 94,
  },
  {
    name: "COUNTA",
    category: "Stats",
    params: ["value1", "[value2]", "..."],
    signature: "COUNTA(value1, [value2], ...)",
    description: "Counts all non-empty cells (numbers, text, or formulas).",
    example: "=COUNTA(A2:A20)",
    priority: 86,
  },
  {
    name: "COUNTIF",
    category: "Stats",
    params: ["range", "criteria"],
    signature: "COUNTIF(range, criteria)",
    description: "Counts cells matching a criterion (e.g. \">=80\" or \"Done\").",
    example: "=COUNTIF(C2:C20, \"Done\")",
    priority: 90,
  },
  {
    name: "MIN",
    category: "Stats",
    params: ["value1", "[value2]", "..."],
    signature: "MIN(value1, [value2], ...)",
    description: "Returns the smallest numeric value in a range.",
    example: "=MIN(B2:B10)",
    priority: 89,
  },
  {
    name: "MAX",
    category: "Stats",
    params: ["value1", "[value2]", "..."],
    signature: "MAX(value1, [value2], ...)",
    description: "Returns the largest numeric value in a range.",
    example: "=MAX(B2:B10)",
    priority: 89,
  },
  {
    name: "MEDIAN",
    category: "Stats",
    params: ["value1", "[value2]", "..."],
    signature: "MEDIAN(value1, [value2], ...)",
    description: "Returns the middle value of a sorted set of numbers.",
    example: "=MEDIAN(B2:B10)",
    priority: 78,
  },

  // Logic
  {
    name: "IF",
    category: "Logic",
    params: ["logical_test", "value_if_true", "[value_if_false]"],
    signature: "IF(logical_test, value_if_true, [value_if_false])",
    description: "Returns one value if a condition is TRUE and another if FALSE.",
    example: "=IF(B2>=100, \"On Target\", \"Review\")",
    priority: 99,
  },
  {
    name: "IFERROR",
    category: "Logic",
    params: ["value", "value_if_error"],
    signature: "IFERROR(value, value_if_error)",
    description: "Returns a fallback value if a formula evaluates to an error.",
    example: "=IFERROR(B2/C2, 0)",
    priority: 91,
  },
  {
    name: "AND",
    category: "Logic",
    params: ["logical1", "[logical2]", "..."],
    signature: "AND(logical1, [logical2], ...)",
    description: "Returns TRUE only if every condition is TRUE.",
    example: "=AND(B2>0, C2<100)",
    priority: 79,
  },
  {
    name: "OR",
    category: "Logic",
    params: ["logical1", "[logical2]", "..."],
    signature: "OR(logical1, [logical2], ...)",
    description: "Returns TRUE if at least one condition is TRUE.",
    example: "=OR(A2=\"Urgent\", B2>500)",
    priority: 77,
  },
  {
    name: "NOT",
    category: "Logic",
    params: ["logical"],
    signature: "NOT(logical)",
    description: "Reverses a boolean result (TRUE becomes FALSE).",
    example: "=NOT(A2=\"Archived\")",
    priority: 63,
  },

  // Text
  {
    name: "CONCAT",
    category: "Text",
    params: ["text1", "[text2]", "..."],
    signature: "CONCAT(text1, [text2], ...)",
    description: "Joins multiple text strings or cells into one value.",
    example: "=CONCAT(A2, \" - \", B2)",
    priority: 84,
  },
  {
    name: "CONCATENATE",
    category: "Text",
    params: ["text1", "[text2]", "..."],
    signature: "CONCATENATE(text1, [text2], ...)",
    description: "Combines multiple text strings into a single string.",
    example: "=CONCATENATE(A2, \" \", B2)",
    priority: 69,
  },
  {
    name: "LEFT",
    category: "Text",
    params: ["text", "[num_chars]"],
    signature: "LEFT(text, [num_chars])",
    description: "Extracts the leftmost characters from a text string.",
    example: "=LEFT(A2, 3)",
    priority: 74,
  },
  {
    name: "RIGHT",
    category: "Text",
    params: ["text", "[num_chars]"],
    signature: "RIGHT(text, [num_chars])",
    description: "Extracts the rightmost characters from a text string.",
    example: "=RIGHT(A2, 4)",
    priority: 73,
  },
  {
    name: "MID",
    category: "Text",
    params: ["text", "start_num", "num_chars"],
    signature: "MID(text, start_num, num_chars)",
    description: "Returns characters from the middle of a text string (1-based).",
    example: "=MID(A2, 2, 4)",
    priority: 71,
  },
  {
    name: "TRIM",
    category: "Text",
    params: ["text"],
    signature: "TRIM(text)",
    description: "Removes leading, trailing, and repeated spaces from text.",
    example: "=TRIM(A2)",
    priority: 75,
  },
  {
    name: "UPPER",
    category: "Text",
    params: ["text"],
    signature: "UPPER(text)",
    description: "Converts text to ALL UPPERCASE.",
    example: "=UPPER(A2)",
    priority: 76,
  },
  {
    name: "LOWER",
    category: "Text",
    params: ["text"],
    signature: "LOWER(text)",
    description: "Converts text to all lowercase.",
    example: "=LOWER(A2)",
    priority: 75,
  },
  {
    name: "PROPER",
    category: "Text",
    params: ["text"],
    signature: "PROPER(text)",
    description: "Capitalizes the first letter of each word in text.",
    example: "=PROPER(A2)",
    priority: 72,
  },
  {
    name: "LEN",
    category: "Text",
    params: ["text"],
    signature: "LEN(text)",
    description: "Counts the total number of characters in a text string.",
    example: "=LEN(A2)",
    priority: 76,
  },

  // Date & Time
  {
    name: "TODAY",
    category: "Date",
    params: [],
    signature: "TODAY()",
    description: "Returns the current date in YYYY-MM-DD format.",
    example: "=TODAY()",
    zeroArgs: true,
    priority: 87,
  },
  {
    name: "NOW",
    category: "Date",
    params: [],
    signature: "NOW()",
    description: "Returns the current local date and time.",
    example: "=NOW()",
    zeroArgs: true,
    priority: 79,
  },
];

const FUNCTION_MAP = new Map<string, SheetFunctionSpec>(
  SHEET_FUNCTIONS.map((f) => [f.name.toUpperCase(), f])
);

function isCursorInsideQuotes(text: string, cursorPos: number): boolean {
  let inQuotes = false;
  const limit = Math.min(cursorPos, text.length);
  for (let i = 0; i < limit; i++) {
    if (text[i] === '"') inQuotes = !inQuotes;
  }
  return inQuotes;
}

export interface FormulaAutocompleteContext {
  token: string;
  tokenStart: number;
  tokenEnd: number;
  suggestions: SheetFunctionSpec[];
}

/**
 * Extract the active function identifier right before the cursor when typing a formula (`=...`).
 * Avoids triggering on cell references (like `A1`, `B12`, `$C$4`) or inside quoted strings.
 */
export function getFormulaAutocompleteContext(
  input: string,
  cursorPos: number
): FormulaAutocompleteContext | null {
  if (!input || !input.trimStart().startsWith("=")) return null;
  const safeCursor = Math.max(0, Math.min(cursorPos, input.length));
  if (isCursorInsideQuotes(input, safeCursor)) return null;

  const before = input.slice(0, safeCursor);
  // Look for an identifier made purely of letters/underscore preceded by formula boundary
  const m = /(?:^|[=(\s,+\-*/^<>:;])([A-Za-z][A-Za-z_]*)$/.exec(before);
  if (!m) return null;

  const token = m[1];
  const tokenStart = safeCursor - token.length;
  const tokenEnd = safeCursor;

  // If the character right before token is `$` (like `$A`), user is typing an absolute cell ref
  if (tokenStart > 0 && input[tokenStart - 1] === "$") return null;

  // If immediately followed by a digit (e.g. cursor inside `A1`), it's a cell reference
  if (tokenEnd < input.length && /\d/.test(input[tokenEnd])) return null;

  const upper = token.toUpperCase();
  const prefixMatches: SheetFunctionSpec[] = [];
  const containsMatches: SheetFunctionSpec[] = [];

  for (const fn of SHEET_FUNCTIONS) {
    if (fn.name.startsWith(upper)) {
      prefixMatches.push(fn);
    } else if (upper.length >= 2 && fn.name.includes(upper)) {
      containsMatches.push(fn);
    }
  }

  prefixMatches.sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50) || a.name.localeCompare(b.name));
  containsMatches.sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50) || a.name.localeCompare(b.name));

  const suggestions = [...prefixMatches, ...containsMatches].slice(0, 8);
  if (suggestions.length === 0) return null;

  return {
    token,
    tokenStart,
    tokenEnd,
    suggestions,
  };
}

/**
 * Insert the selected function at the active formula token and position the cursor inside `(`.
 */
export function applyFormulaSuggestion(
  input: string,
  cursorPos: number,
  fnSpec: SheetFunctionSpec
): { nextValue: string; nextCursor: number } {
  const ctx = getFormulaAutocompleteContext(input, cursorPos);
  if (!ctx) {
    return { nextValue: input, nextCursor: cursorPos };
  }

  const after = input.slice(ctx.tokenEnd);
  const alreadyHasParen = after.startsWith("(");
  const insertText = fnSpec.zeroArgs
    ? alreadyHasParen
      ? fnSpec.name
      : `${fnSpec.name}()`
    : alreadyHasParen
    ? fnSpec.name
    : `${fnSpec.name}(`;

  const nextValue = input.slice(0, ctx.tokenStart) + insertText + after;
  const nextCursor =
    ctx.tokenStart + insertText.length + (alreadyHasParen ? 1 : 0);

  return { nextValue, nextCursor };
}

export interface ActiveFormulaHint {
  fn: SheetFunctionSpec;
  activeParamIndex: number;
}

/**
 * Inspect the formula text up to `cursorPos` and find the innermost unclosed function call
 * along with the current argument index (based on top-level commas) for syntax parameter hints.
 */
export function getActiveFormulaHint(
  input: string,
  cursorPos: number
): ActiveFormulaHint | null {
  if (!input || !input.trimStart().startsWith("=")) return null;
  const safeCursor = Math.max(0, Math.min(cursorPos, input.length));
  const before = input.slice(0, safeCursor);

  let inQuotes = false;
  const stack: Array<{ fnName: string | null; argIndex: number }> = [];

  for (let i = 0; i < before.length; i++) {
    const ch = before[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;

    if (ch === "(") {
      const prefix = before.slice(0, i);
      const fnMatch = /([A-Za-z][A-Za-z0-9_]*)\s*$/.exec(prefix);
      stack.push({
        fnName: fnMatch ? fnMatch[1].toUpperCase() : null,
        argIndex: 0,
      });
    } else if (ch === ")") {
      if (stack.length > 0) stack.pop();
    } else if (ch === ",") {
      if (stack.length > 0) {
        stack[stack.length - 1].argIndex += 1;
      }
    }
  }

  for (let i = stack.length - 1; i >= 0; i--) {
    const name = stack[i].fnName;
    if (name && FUNCTION_MAP.has(name)) {
      return {
        fn: FUNCTION_MAP.get(name)!,
        activeParamIndex: stack[i].argIndex,
      };
    }
  }
  return null;
}

/**
 * True when the cursor in an active formula sits right after `=`, `(`, `,`, `:`, or an operator,
 * meaning clicking or dragging grid cells should insert a cell/range reference into the formula.
 */
export function canInsertFormulaCellRef(input: string, cursorPos: number): boolean {
  if (!input || !input.trimStart().startsWith("=")) return false;
  const safeCursor = Math.max(0, Math.min(cursorPos, input.length));
  if (isCursorInsideQuotes(input, safeCursor)) return false;
  const before = input.slice(0, safeCursor).trimEnd();
  if (!before) return false;
  const lastChar = before[before.length - 1];
  return "=(,+-*/^<>:&;".includes(lastChar);
}

/**
 * Gracefully close missing trailing `)` parentheses on formula commit (e.g. `=SUM(B2:B6` -> `=SUM(B2:B6)`).
 */
export function autoCloseFormulaParens(raw: string): string {
  if (!raw.trimStart().startsWith("=")) return raw;
  let inQuotes = false;
  let openCount = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch === "(") openCount++;
    else if (!inQuotes && ch === ")") openCount = Math.max(0, openCount - 1);
  }
  if (inQuotes || openCount <= 0) return raw;
  return raw + ")".repeat(openCount);
}

export interface ColumnTextSuggestion {
  fullText: string;
  suffix: string;
}

/**
 * Classic spreadsheet column autocomplete:
 * Scans other text cells in the same column for case-insensitive prefix matches.
 * Ignores formulas, purely numeric entries, and exact already-complete matches.
 */
export function findColumnTextSuggestion(
  tab: MoonSheetTab | undefined,
  targetCellKey: string,
  typedRaw: string
): ColumnTextSuggestion | null {
  if (!tab || !typedRaw) return null;
  if (typedRaw.trimStart().startsWith("=")) return null;
  if (typedRaw.trim().length === 0) return null;
  // Don't hijack pure numeric entry (e.g. typing "12" when "1200" exists above)
  if (/^[+-]?\d*\.?\d+$/.test(typedRaw.trim())) return null;

  const target = parseCellRef(targetCellKey);
  if (!target) return null;

  const typedLower = typedRaw.toLowerCase();
  const candidates = new Map<
    string,
    { text: string; count: number; nearestDist: number; isAbove: boolean }
  >();

  for (let r = 0; r < NUM_ROWS; r++) {
    if (r === target.row) continue;
    const k = cellKey(target.col, r);
    const raw = tab.cells[k]?.raw;
    if (!raw || raw.trimStart().startsWith("=")) continue;
    if (raw.length <= typedRaw.length) continue;
    if (/^[+-]?\d*\.?\d+$/.test(raw.trim())) continue;

    if (raw.toLowerCase().startsWith(typedLower)) {
      const canon = raw.toLowerCase();
      const dist = Math.abs(target.row - r);
      const isAbove = r < target.row;
      const existing = candidates.get(canon);
      if (!existing) {
        candidates.set(canon, { text: raw, count: 1, nearestDist: dist, isAbove });
      } else {
        existing.count += 1;
        if ((isAbove && !existing.isAbove) || (isAbove === existing.isAbove && dist < existing.nearestDist)) {
          existing.nearestDist = dist;
          existing.isAbove = isAbove;
          existing.text = raw;
        }
      }
    }
  }

  if (candidates.size === 0) return null;

  // Prefer nearest match above the cell, then higher frequency, then closest overall
  const best = Array.from(candidates.values()).sort((a, b) => {
    if (a.isAbove !== b.isAbove) return a.isAbove ? -1 : 1;
    if (a.nearestDist !== b.nearestDist) return a.nearestDist - b.nearestDist;
    if (b.count !== a.count) return b.count - a.count;
    return a.text.length - b.text.length;
  })[0];

  return {
    fullText: best.text,
    suffix: best.text.slice(typedRaw.length),
  };
}

/**
 * Shift relative cell references in a formula by (dCol, dRow), respecting `$` absolute locks
 * (`$A$1` stays locked, `$A1` shifts row only, `A$1` shifts col only, `A1` shifts both).
 */
export function shiftFormulaReferences(
  formula: string,
  dCol: number,
  dRow: number
): string {
  if (!formula.trimStart().startsWith("=")) return formula;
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
      const prevChar = i > 0 ? formula[i - 1] : "";
      const isValidBoundary = !/[A-Za-z0-9_]/.test(prevChar);
      if (isValidBoundary) {
        const m = /^(\$?)([A-Za-z]{1,2})(\$?)(\d+)\b/.exec(rest);
        if (m) {
          const [full, colLock, colLetters, rowLock, rowDigits] = m;
          const nextChar = rest[full.length] ?? "";
          // Don't mistake a function name followed by `(` for a cell reference
          if (nextChar !== "(") {
            const origCol = letterToColIndex(colLetters);
            const origRow = parseInt(rowDigits, 10) - 1;
            const newCol = colLock
              ? origCol
              : Math.max(0, Math.min(NUM_COLS - 1, origCol + dCol));
            const newRow = rowLock
              ? origRow
              : Math.max(0, Math.min(NUM_ROWS - 1, origRow + dRow));
            out += `${colLock}${colIndexToLetter(newCol)}${rowLock}${newRow + 1}`;
            i += full.length;
            continue;
          }
        }
      }
    }
    out += ch;
    i++;
  }

  return out;
}

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FULL_DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function matchCasePattern(sample: string, target: string): string {
  if (sample === sample.toUpperCase()) return target.toUpperCase();
  if (sample === sample.toLowerCase()) return target.toLowerCase();
  return target;
}

function matchCycleList(
  values: string[],
  list: string[]
): { startIdx: number; step: number; sample: string } | null {
  const indices = values.map((v) =>
    list.findIndex((item) => item.toLowerCase() === v.trim().toLowerCase())
  );
  if (indices.some((idx) => idx === -1)) return null;
  if (indices.length === 1) {
    return { startIdx: indices[0], step: 1, sample: values[0].trim() };
  }
  const step = (indices[1] - indices[0] + list.length) % list.length;
  for (let i = 2; i < indices.length; i++) {
    if (((indices[i] - indices[i - 1] + list.length) % list.length) !== step) {
      return null;
    }
  }
  return { startIdx: indices[0], step, sample: values[0].trim() };
}

function parseIsoDate(raw: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatIsoDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export type AutoFillMode = "auto" | "series" | "copy";

/**
 * Generates smart AutoFill values along a 1D slice (either a column slice or row slice).
 * `sourceRaws` are ordered from the start of the source selection in the fill direction.
 * `directionSign` is +1 when dragging down/right and -1 when dragging up/left.
 * `mode`:
 * - `"auto"` (default): continues multi-cell numeric trends, dates, weekdays, months, quarters,
 *   numbered labels, and shifts formulas; repeats a single plain number.
 * - `"series"`: forces +1 increment even for a single plain number (1 -> 2, 3, 4...).
 * - `"copy"`: copies cells cyclically (still shifting relative formula refs unless locked with `$`).
 */
export function computeAutoFillSlice(
  sourceRaws: string[],
  targetCount: number,
  axis: "row" | "col",
  directionSign: 1 | -1,
  mode: AutoFillMode = "auto"
): string[] {
  if (sourceRaws.length === 0 || targetCount <= 0) return [];
  const srcLen = sourceRaws.length;

  // Explicit Copy mode: cycle source cells cleanly (shifting relative formulas)
  if (mode === "copy") {
    const out: string[] = [];
    for (let i = 0; i < targetCount; i++) {
      const srcIdx =
        directionSign === 1
          ? i % srcLen
          : (srcLen - 1 - (i % srcLen) + srcLen) % srcLen;
      const raw = sourceRaws[srcIdx];
      if (raw.trimStart().startsWith("=")) {
        const offsetSteps =
          directionSign === 1
            ? srcLen + i - srcIdx
            : -(i + 1 + (srcLen - 1 - srcIdx));
        out.push(
          shiftFormulaReferences(
            raw,
            axis === "col" ? offsetSteps : 0,
            axis === "row" ? offsetSteps : 0
          )
        );
      } else {
        out.push(raw);
      }
    }
    return out;
  }

  // 1. If every cell in source slice is a formula, shift references cleanly!
  if (sourceRaws.every((r) => r.trimStart().startsWith("="))) {
    const out: string[] = [];
    for (let i = 0; i < targetCount; i++) {
      const srcIdx =
        directionSign === 1
          ? i % srcLen
          : (srcLen - 1 - (i % srcLen) + srcLen) % srcLen;
      const offsetSteps =
        directionSign === 1
          ? srcLen + i - srcIdx
          : -(i + 1 + (srcLen - 1 - srcIdx));
      const dCol = axis === "col" ? offsetSteps : 0;
      const dRow = axis === "row" ? offsetSteps : 0;
      out.push(shiftFormulaReferences(sourceRaws[srcIdx], dCol, dRow));
    }
    return out;
  }

  // 2. Pure numeric series (2+ numbers -> linear trend; 1 number -> +1 in "series" mode, repeat in "auto" mode)
  const nums = sourceRaws.map((r) => {
    const t = r.trim();
    if (t === "") return NaN;
    return Number(t);
  });
  if (nums.every((n) => !Number.isNaN(n))) {
    if (nums.length >= 2) {
      const step = (nums[nums.length - 1] - nums[0]) / (nums.length - 1);
      const out: string[] = [];
      for (let i = 0; i < targetCount; i++) {
        const val =
          directionSign === 1
            ? nums[nums.length - 1] + step * (i + 1)
            : nums[0] - step * (i + 1);
        const clean = Math.round(val * 1e10) / 1e10;
        out.push(String(clean));
      }
      return out;
    }
    if (mode === "series") {
      const base = nums[0];
      const out: string[] = [];
      for (let i = 0; i < targetCount; i++) {
        const val = base + directionSign * (i + 1);
        out.push(String(Math.round(val * 1e10) / 1e10));
      }
      return out;
    }
    // Single number repeats by default (use Fill Series pill or hold Ctrl/Alt to increment)
    return Array.from({ length: targetCount }, () => sourceRaws[0]);
  }

  // 3. ISO Dates (YYYY-MM-DD)
  const dates = sourceRaws.map(parseIsoDate);
  if (dates.every((d): d is Date => d !== null)) {
    const dayMs = 86_400_000;
    const stepDays =
      dates.length >= 2
        ? Math.round((dates[dates.length - 1].getTime() - dates[0].getTime()) / (dayMs * (dates.length - 1)))
        : 1;
    const out: string[] = [];
    for (let i = 0; i < targetCount; i++) {
      const base = directionSign === 1 ? dates[dates.length - 1] : dates[0];
      const next = new Date(base.getTime() + directionSign * stepDays * (i + 1) * dayMs);
      out.push(formatIsoDate(next));
    }
    return out;
  }

  // 4. Quarter pattern: Q1, Q2, Q1 2026, etc.
  const quarterMatches = sourceRaws.map((r) => /^(Q)([1-4])(?:\s+(\d{4}))?$/i.exec(r.trim()));
  if (quarterMatches.every((m): m is RegExpExecArray => m !== null)) {
    const hasYear = quarterMatches.every((m) => Boolean(m[3]));
    const qPrefix = quarterMatches[0][1];
    const absQuarters = quarterMatches.map((m) =>
      (hasYear ? Number(m[3]) : 0) * 4 + (Number(m[2]) - 1)
    );
    const stepQ =
      absQuarters.length >= 2
        ? Math.round((absQuarters[absQuarters.length - 1] - absQuarters[0]) / (absQuarters.length - 1))
        : 1;
    const out: string[] = [];
    for (let i = 0; i < targetCount; i++) {
      const base = directionSign === 1 ? absQuarters[absQuarters.length - 1] : absQuarters[0];
      const val = base + directionSign * stepQ * (i + 1);
      const q = (((val % 4) + 4) % 4) + 1;
      if (hasYear) {
        const y = Math.floor(val / 4);
        out.push(`${qPrefix}${q} ${y}`);
      } else {
        out.push(`${qPrefix}${q}`);
      }
    }
    return out;
  }

  // 5. Days & Months cycle lists
  for (const list of [SHORT_DAYS, FULL_DAYS, SHORT_MONTHS, FULL_MONTHS]) {
    const match = matchCycleList(sourceRaws, list);
    if (match) {
      const lastIdx = (match.startIdx + match.step * (srcLen - 1)) % list.length;
      const out: string[] = [];
      for (let i = 0; i < targetCount; i++) {
        const idx =
          directionSign === 1
            ? (lastIdx + match.step * (i + 1)) % list.length
            : (((match.startIdx - match.step * (i + 1)) % list.length) + list.length) % list.length;
        out.push(matchCasePattern(match.sample, list[idx]));
      }
      return out;
    }
  }

  // 6. Prefix + trailing integer (e.g. "Item 1", "Week 1", "Phase 1", "Row-01")
  const labelMatches = sourceRaws.map((r) => /^(.*?)(\d+)$/.exec(r.trim()));
  if (
    labelMatches.every((m): m is RegExpExecArray => m !== null && m[1].length > 0) &&
    labelMatches.every((m) => m[1] === labelMatches[0][1])
  ) {
    const prefix = labelMatches[0][1];
    const padLen = labelMatches[0][2].startsWith("0") ? labelMatches[0][2].length : 0;
    const vals = labelMatches.map((m) => parseInt(m[2], 10));
    const step =
      vals.length >= 2
        ? Math.round((vals[vals.length - 1] - vals[0]) / (vals.length - 1))
        : 1;
    const out: string[] = [];
    for (let i = 0; i < targetCount; i++) {
      const base = directionSign === 1 ? vals[vals.length - 1] : vals[0];
      const next = base + directionSign * step * (i + 1);
      const formatted = padLen > 0 ? String(Math.max(0, next)).padStart(padLen, "0") : String(next);
      out.push(`${prefix}${formatted}`);
    }
    return out;
  }

  // 7. Mixed or plain text fallback: repeat cycle cleanly (shifting formulas if mixed!)
  const out: string[] = [];
  for (let i = 0; i < targetCount; i++) {
    const srcIdx =
      directionSign === 1
        ? i % srcLen
        : (srcLen - 1 - (i % srcLen) + srcLen) % srcLen;
    const raw = sourceRaws[srcIdx];
    if (raw.trimStart().startsWith("=")) {
      const offsetSteps =
        directionSign === 1
          ? srcLen + i - srcIdx
          : -(i + 1 + (srcLen - 1 - srcIdx));
      out.push(
        shiftFormulaReferences(
          raw,
          axis === "col" ? offsetSteps : 0,
          axis === "row" ? offsetSteps : 0
        )
      );
    } else {
      out.push(raw);
    }
  }
  return out;
}
