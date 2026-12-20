import type { MoonSheetTab, SheetCellFormat, SheetCurrencyCode } from "../types/workspace";

export const NUM_COLS = 26; // A..Z
export const NUM_ROWS = 60;

export function colIndexToLetter(index: number): string {
  let result = "";
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function letterToColIndex(letters: string): number {
  let col = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    col = col * 26 + (upper.charCodeAt(i) - 64);
  }
  return col - 1;
}

export function cellKey(col: number, row: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

export function parseCellRef(ref: string): { col: number; row: number } | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref.trim());
  if (!m) return null;
  return {
    col: letterToColIndex(m[1]),
    row: parseInt(m[2], 10) - 1,
  };
}

export function expandRange(startRef: string, endRef: string): string[] {
  const s = parseCellRef(startRef);
  const e = parseCellRef(endRef);
  if (!s || !e) return [];
  const minCol = Math.min(s.col, e.col);
  const maxCol = Math.max(s.col, e.col);
  const minRow = Math.min(s.row, e.row);
  const maxRow = Math.max(s.row, e.row);
  const keys: string[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      keys.push(cellKey(c, r));
    }
  }
  return keys;
}

export type EvalResult = string | number | boolean;

function splitArgs(argsStr: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let inQuotes = false;
  let current = "";
  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes && ch === "(") {
      depth++;
      current += ch;
    } else if (!inQuotes && ch === ")") {
      depth--;
      current += ch;
    } else if (!inQuotes && depth === 0 && ch === ",") {
      args.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) {
    args.push(current.trim());
  }
  return args;
}

function toNumber(v: EvalResult): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  const cleaned = String(v).replace(/[$,%\s,]/g, "");
  if (cleaned === "") return 0;
  const n = Number(cleaned);
  return Number.isNaN(n) ? NaN : n;
}

function collectValuesFromArg(
  arg: string,
  tab: MoonSheetTab,
  visited: Set<string>,
  cache: Map<string, EvalResult>
): EvalResult[] {
  const rangeMatch = /^\$?([A-Za-z]+)\$?(\d+)\s*:\s*\$?([A-Za-z]+)\$?(\d+)$/.exec(arg.trim());
  if (rangeMatch) {
    const keys = expandRange(`${rangeMatch[1]}${rangeMatch[2]}`, `${rangeMatch[3]}${rangeMatch[4]}`);
    return keys.map((k) => evaluateCell(k, tab, visited, cache));
  }
  return [evaluateExpression(arg, tab, visited, cache)];
}

function matchesCriterion(val: EvalResult, criterionRaw: string): boolean {
  const crit = criterionRaw.replace(/^"|"$/g, "").trim();
  const opMatch = /^(>=|<=|<>|>|<|=)(.*)$/.exec(crit);
  if (opMatch) {
    const op = opMatch[1];
    const rhs = opMatch[2].trim();
    const numVal = toNumber(val);
    const numRhs = Number(rhs);
    // Blank cells and blank criteria never take part in numeric comparisons (Excel semantics)
    if (String(val).trim() !== "" && rhs !== "" && !Number.isNaN(numVal) && !Number.isNaN(numRhs)) {
      if (op === ">=") return numVal >= numRhs;
      if (op === "<=") return numVal <= numRhs;
      if (op === "<>") return numVal !== numRhs;
      if (op === ">") return numVal > numRhs;
      if (op === "<") return numVal < numRhs;
      if (op === "=") return numVal === numRhs;
    }
    const sVal = String(val).toLowerCase();
    const sRhs = rhs.toLowerCase();
    if (op === "<>") return sVal !== sRhs;
    if (op === "=") return sVal === sRhs;
    return false;
  }
  return String(val).toLowerCase() === crit.toLowerCase();
}

function evaluateFunction(
  name: string,
  argsStr: string,
  tab: MoonSheetTab,
  visited: Set<string>,
  cache: Map<string, EvalResult>
): EvalResult {
  const fn = name.toUpperCase();
  const args = splitArgs(argsStr);

  if (fn === "TODAY") {
    return new Date().toISOString().slice(0, 10);
  }
  if (fn === "NOW") {
    return new Date().toLocaleString();
  }
  if (fn === "IF") {
    if (args.length < 2) return "#ERROR!";
    const cond = evaluateExpression(args[0], tab, visited, cache);
    if (typeof cond === "string" && cond.startsWith("#")) return cond;
    const truthy = typeof cond === "boolean" ? cond : Boolean(cond) && cond !== "FALSE" && cond !== 0;
    return truthy
      ? evaluateExpression(args[1], tab, visited, cache)
      : args[2] !== undefined
      ? evaluateExpression(args[2], tab, visited, cache)
      : false;
  }
  if (fn === "IFERROR") {
    if (args.length < 2) return "#ERROR!";
    const primary = evaluateExpression(args[0], tab, visited, cache);
    if (typeof primary === "string" && primary.startsWith("#")) {
      return evaluateExpression(args[1], tab, visited, cache);
    }
    return primary;
  }
  if (fn === "AND") {
    if (args.length === 0) return "#ERROR!";
    const vals = args.flatMap((a) => collectValuesFromArg(a, tab, visited, cache));
    return vals.every((v) =>
      typeof v === "boolean" ? v : Boolean(v) && String(v).toUpperCase() !== "FALSE" && v !== 0
    );
  }
  if (fn === "OR") {
    if (args.length === 0) return "#ERROR!";
    const vals = args.flatMap((a) => collectValuesFromArg(a, tab, visited, cache));
    return vals.some((v) =>
      typeof v === "boolean" ? v : Boolean(v) && String(v).toUpperCase() !== "FALSE" && v !== 0
    );
  }
  if (fn === "NOT") {
    if (args.length < 1) return "#ERROR!";
    const v = evaluateExpression(args[0], tab, visited, cache);
    const truthy = typeof v === "boolean" ? v : Boolean(v) && String(v).toUpperCase() !== "FALSE" && v !== 0;
    return !truthy;
  }
  if (fn === "SUMIF") {
    if (args.length < 2) return "#ERROR!";
    const rangeVals = collectValuesFromArg(args[0], tab, visited, cache);
    const crit = String(evaluateExpression(args[1], tab, visited, cache));
    const sumVals = args[2] ? collectValuesFromArg(args[2], tab, visited, cache) : rangeVals;
    let total = 0;
    for (let i = 0; i < rangeVals.length; i++) {
      if (matchesCriterion(rangeVals[i], crit)) {
        const n = toNumber(sumVals[i] ?? 0);
        if (!Number.isNaN(n)) total += n;
      }
    }
    return total;
  }
  if (fn === "COUNTIF") {
    if (args.length < 2) return "#ERROR!";
    const rangeVals = collectValuesFromArg(args[0], tab, visited, cache);
    const crit = String(evaluateExpression(args[1], tab, visited, cache));
    return rangeVals.filter((v) => matchesCriterion(v, crit)).length;
  }
  if (fn === "AVERAGEIF") {
    if (args.length < 2) return "#ERROR!";
    const rangeVals = collectValuesFromArg(args[0], tab, visited, cache);
    const crit = String(evaluateExpression(args[1], tab, visited, cache));
    const avgVals = args[2] ? collectValuesFromArg(args[2], tab, visited, cache) : rangeVals;
    let total = 0;
    let count = 0;
    for (let i = 0; i < rangeVals.length; i++) {
      if (matchesCriterion(rangeVals[i], crit)) {
        const n = toNumber(avgVals[i] ?? 0);
        if (!Number.isNaN(n)) {
          total += n;
          count++;
        }
      }
    }
    return count === 0 ? "#DIV/0!" : total / count;
  }

  const allValues = args.flatMap((a) => collectValuesFromArg(a, tab, visited, cache));
  const numericValues = allValues
    .filter((v) => v !== "" && v !== null && v !== undefined && typeof v !== "boolean")
    .map((v) => toNumber(v))
    .filter((n) => !Number.isNaN(n));

  switch (fn) {
    case "SUM":
      return numericValues.reduce((acc, n) => acc + n, 0);
    case "AVERAGE":
    case "AVG":
      if (numericValues.length === 0) return "#DIV/0!";
      return numericValues.reduce((acc, n) => acc + n, 0) / numericValues.length;
    case "MIN":
      return numericValues.length ? Math.min(...numericValues) : 0;
    case "MAX":
      return numericValues.length ? Math.max(...numericValues) : 0;
    case "COUNT":
      return numericValues.length;
    case "COUNTA":
      return allValues.filter((v) => String(v).trim() !== "").length;
    case "MEDIAN": {
      if (!numericValues.length) return 0;
      const sorted = [...numericValues].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    }
    case "PRODUCT":
      return numericValues.length ? numericValues.reduce((acc, n) => acc * n, 1) : 0;
    case "ABS": {
      const n = toNumber(allValues[0] ?? 0);
      return Number.isNaN(n) ? "#VALUE!" : Math.abs(n);
    }
    case "ROUND": {
      const n = toNumber(allValues[0] ?? 0);
      const digits = Math.max(0, Math.round(toNumber(allValues[1] ?? 0)));
      if (Number.isNaN(n)) return "#VALUE!";
      const factor = Math.pow(10, digits);
      return Math.round(n * factor) / factor;
    }
    case "ROUNDUP": {
      const n = toNumber(allValues[0] ?? 0);
      const digits = Math.max(0, Math.round(toNumber(allValues[1] ?? 0)));
      if (Number.isNaN(n)) return "#VALUE!";
      const factor = Math.pow(10, digits);
      return (n >= 0 ? Math.ceil(n * factor) : Math.floor(n * factor)) / factor;
    }
    case "ROUNDDOWN": {
      const n = toNumber(allValues[0] ?? 0);
      const digits = Math.max(0, Math.round(toNumber(allValues[1] ?? 0)));
      if (Number.isNaN(n)) return "#VALUE!";
      const factor = Math.pow(10, digits);
      return Math.trunc(n * factor) / factor;
    }
    case "INT": {
      const n = toNumber(allValues[0] ?? 0);
      return Number.isNaN(n) ? "#VALUE!" : Math.floor(n);
    }
    case "SQRT": {
      const n = toNumber(allValues[0] ?? 0);
      if (Number.isNaN(n)) return "#VALUE!";
      return n < 0 ? "#NUM!" : Math.sqrt(n);
    }
    case "POWER": {
      const base = toNumber(allValues[0] ?? 0);
      const exp = toNumber(allValues[1] ?? 1);
      if (Number.isNaN(base) || Number.isNaN(exp)) return "#VALUE!";
      return Math.pow(base, exp);
    }
    case "MOD": {
      const n = toNumber(allValues[0] ?? 0);
      const d = toNumber(allValues[1] ?? 0);
      if (Number.isNaN(n) || Number.isNaN(d)) return "#VALUE!";
      if (d === 0) return "#DIV/0!";
      return ((n % d) + d) % d;
    }
    case "CONCAT":
    case "CONCATENATE":
      return allValues.map((v) => String(v)).join("");
    case "LEFT": {
      const s = String(allValues[0] ?? "");
      const count = Math.max(0, Math.round(toNumber(allValues[1] ?? 1)));
      return s.slice(0, Number.isNaN(count) ? 1 : count);
    }
    case "RIGHT": {
      const s = String(allValues[0] ?? "");
      const count = Math.max(0, Math.round(toNumber(allValues[1] ?? 1)));
      if (Number.isNaN(count) || count === 0) return "";
      return s.slice(-count);
    }
    case "MID": {
      const s = String(allValues[0] ?? "");
      const start = Math.max(1, Math.round(toNumber(allValues[1] ?? 1)));
      const count = Math.max(0, Math.round(toNumber(allValues[2] ?? 0)));
      if (Number.isNaN(start) || Number.isNaN(count)) return "#VALUE!";
      return s.slice(start - 1, start - 1 + count);
    }
    case "TRIM":
      return String(allValues[0] ?? "").trim().replace(/\s+/g, " ");
    case "UPPER":
      return String(allValues[0] ?? "").toUpperCase();
    case "LOWER":
      return String(allValues[0] ?? "").toLowerCase();
    case "PROPER":
      return String(allValues[0] ?? "").replace(
        /\w\S*/g,
        (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
      );
    case "LEN":
      return String(allValues[0] ?? "").length;
    default:
      return `#NAME?`;
  }
}

function findMatchingParen(expr: string, openIdx: number): number {
  let depth = 0;
  let inQuotes = false;
  for (let i = openIdx; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch === "(") depth++;
    else if (!inQuotes && ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function evaluateExpression(
  rawExpr: string,
  tab: MoonSheetTab,
  visited: Set<string>,
  cache: Map<string, EvalResult>
): EvalResult {
  const expr = rawExpr.trim();
  if (!expr) return "";

  // String literal
  if (expr.startsWith('"') && expr.endsWith('"') && expr.length >= 2) {
    // Check there's no closing quote before the end
    let innerClosed = false;
    for (let i = 1; i < expr.length - 1; i++) {
      if (expr[i] === '"') {
        innerClosed = true;
        break;
      }
    }
    if (!innerClosed) return expr.slice(1, -1);
  }

  // Boolean literals
  if (expr.toUpperCase() === "TRUE") return true;
  if (expr.toUpperCase() === "FALSE") return false;

  // Resolve top-level comparisons (=, <>, >=, <=, >, <)
  const compResult = splitTopLevelComparison(expr);
  if (compResult) {
    const left = evaluateExpression(compResult.left, tab, visited, cache);
    const right = evaluateExpression(compResult.right, tab, visited, cache);
    const lNum = toNumber(left);
    const rNum = toNumber(right);
    const bothNum =
      typeof left !== "boolean" &&
      typeof right !== "boolean" &&
      String(left).trim() !== "" &&
      String(right).trim() !== "" &&
      !Number.isNaN(lNum) &&
      !Number.isNaN(rNum);
    const a = bothNum ? lNum : String(left).toLowerCase();
    const b = bothNum ? rNum : String(right).toLowerCase();
    switch (compResult.op) {
      case "=":
        return a === b;
      case "<>":
        return a !== b;
      case ">=":
        return a >= b;
      case "<=":
        return a <= b;
      case ">":
        return a > b;
      case "<":
        return a < b;
    }
  }

  // Replace function calls iteratively (innermost/leftmost)
  let processed = expr;
  let guard = 0;
  while (guard++ < 40) {
    const fnMatch = /([A-Za-z_][A-Za-z0-9_]*)\s*\(/.exec(processed);
    if (!fnMatch) break;
    const startIdx = fnMatch.index;
    const openParenIdx = startIdx + fnMatch[0].length - 1;
    const closeParenIdx = findMatchingParen(processed, openParenIdx);
    if (closeParenIdx === -1) return "#ERROR!";
    const innerArgs = processed.slice(openParenIdx + 1, closeParenIdx);
    const res = evaluateFunction(fnMatch[1], innerArgs, tab, visited, cache);
    if (typeof res === "string" && res.startsWith("#")) return res;
    const replacement =
      typeof res === "string"
        ? `"${res.replace(/"/g, "")}"`
        : typeof res === "boolean"
        ? res
          ? "1"
          : "0"
        : String(res);
    processed = processed.slice(0, startIdx) + replacement + processed.slice(closeParenIdx + 1);
  }

  // Replace cell references outside quotes
  let substituted = "";
  let inQuotes = false;
  let i = 0;
  while (i < processed.length) {
    const ch = processed[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      substituted += ch;
      i++;
      continue;
    }
    if (!inQuotes) {
      const rest = processed.slice(i);
      const refMatch = /^\$?([A-Za-z]{1,2})\$?(\d+)\b/.exec(rest);
      if (refMatch) {
        const key = `${refMatch[1].toUpperCase()}${refMatch[2]}`;
        const val = evaluateCell(key, tab, visited, cache);
        if (typeof val === "string" && val.startsWith("#")) return val;
        const numVal = val === "" ? 0 : toNumber(val);
        substituted += Number.isNaN(numVal) ? `"${String(val).replace(/"/g, "")}"` : String(numVal);
        i += refMatch[0].length;
        continue;
      }
    }
    substituted += ch;
    i++;
  }

  const trimmedSub = substituted.trim();
  if (trimmedSub.startsWith('"') && trimmedSub.endsWith('"')) {
    return trimmedSub.slice(1, -1);
  }

  // Safe arithmetic parser (numbers, + - * / ^ parentheses)
  const arith = evaluateArithmetic(trimmedSub);
  return arith;
}

function splitTopLevelComparison(
  expr: string
): { left: string; op: string; right: string } | null {
  let depth = 0;
  let inQuotes = false;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch === "(") depth++;
    else if (!inQuotes && ch === ")") depth--;
    else if (!inQuotes && depth === 0) {
      const two = expr.slice(i, i + 2);
      if (two === ">=" || two === "<=" || two === "<>") {
        return { left: expr.slice(0, i), op: two, right: expr.slice(i + 2) };
      }
      if (ch === "=" || ch === ">" || ch === "<") {
        return { left: expr.slice(0, i), op: ch, right: expr.slice(i + 1) };
      }
    }
  }
  return null;
}

// Recursive descent safe arithmetic evaluator
function evaluateArithmetic(input: string): EvalResult {
  const tokens: string[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = "";
      while (i < input.length && /[0-9.]/.test(input[i])) {
        num += input[i++];
      }
      tokens.push(num);
      continue;
    }
    if ("+-*/^()".includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    return "#ERROR!";
  }

  let pos = 0;
  let divByZero = false;

  function parseAddSub(): number {
    let val = parseMulDiv();
    while (pos < tokens.length && (tokens[pos] === "+" || tokens[pos] === "-")) {
      const op = tokens[pos++];
      const rhs = parseMulDiv();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseMulDiv(): number {
    let val = parsePower();
    while (pos < tokens.length && (tokens[pos] === "*" || tokens[pos] === "/")) {
      const op = tokens[pos++];
      const rhs = parsePower();
      if (op === "/") {
        if (rhs === 0) {
          divByZero = true;
          return 0;
        }
        val = val / rhs;
      } else {
        val = val * rhs;
      }
    }
    return val;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (pos < tokens.length && tokens[pos] === "^") {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (tokens[pos] === "-") {
      pos++;
      return -parseUnary();
    }
    if (tokens[pos] === "+") {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (tokens[pos] === "(") {
      pos++;
      const val = parseAddSub();
      if (tokens[pos] !== ")") throw new Error("Missing )");
      pos++;
      return val;
    }
    const tok = tokens[pos++];
    if (tok === undefined) throw new Error("Unexpected end");
    const n = Number(tok);
    if (Number.isNaN(n)) throw new Error("NaN");
    return n;
  }

  try {
    if (tokens.length === 0) return "";
    const result = parseAddSub();
    if (divByZero) return "#DIV/0!";
    if (pos < tokens.length) return "#ERROR!";
    if (!Number.isFinite(result)) return "#NUM!";
    return Math.round(result * 1e10) / 1e10;
  } catch {
    return "#ERROR!";
  }
}

export function evaluateCell(
  key: string,
  tab: MoonSheetTab,
  visited = new Set<string>(),
  cache = new Map<string, EvalResult>()
): EvalResult {
  const upperKey = key.toUpperCase();
  if (cache.has(upperKey)) return cache.get(upperKey)!;
  if (visited.has(upperKey)) return "#CYCLE!";

  const cell = tab.cells[upperKey];
  if (!cell || cell.raw === "") {
    cache.set(upperKey, "");
    return "";
  }

  const raw = cell.raw.trim();
  if (!raw.startsWith("=")) {
    const asNum = Number(raw);
    const val: EvalResult = raw !== "" && !Number.isNaN(asNum) ? asNum : cell.raw;
    cache.set(upperKey, val);
    return val;
  }

  const nextVisited = new Set(visited);
  nextVisited.add(upperKey);
  const res = evaluateExpression(raw.slice(1), tab, nextVisited, cache);
  cache.set(upperKey, res);
  return res;
}

export function formatCellValue(
  value: EvalResult,
  format?: SheetCellFormat,
  currency: SheetCurrencyCode = "USD"
): string {
  if (value === "" || value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") {
    if (value.startsWith("#")) return value;
    return value;
  }
  const numFormat = format?.numberFormat ?? "general";
  if (numFormat === "currency") {
    const decimals = currency === "JPY" ? 0 : 2;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  }
  if (numFormat === "percent") {
    return `${(value * 100).toFixed(1)}%`;
  }
  if (numFormat === "number") {
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10000) / 10000);
}

export function exportTabToCsv(tab: MoonSheetTab): string {
  let maxRow = 0;
  let maxCol = 0;
  for (const key of Object.keys(tab.cells)) {
    const parsed = parseCellRef(key);
    if (parsed && tab.cells[key]?.raw) {
      maxRow = Math.max(maxRow, parsed.row);
      maxCol = Math.max(maxCol, parsed.col);
    }
  }
  const cache = new Map<string, EvalResult>();
  const lines: string[] = [];
  for (let r = 0; r <= maxRow; r++) {
    const cols: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const k = cellKey(c, r);
      const val = evaluateCell(k, tab, new Set(), cache);
      const formatted = formatCellValue(val, tab.cells[k]?.format);
      const escaped =
        formatted.includes(",") || formatted.includes('"') || formatted.includes("\n")
          ? `"${formatted.replace(/"/g, '""')}"`
          : formatted;
      cols.push(escaped);
    }
    lines.push(cols.join(","));
  }
  return lines.join("\n");
}

export function importCsvToCells(csv: string): Record<string, { raw: string }> {
  const cells: Record<string, { raw: string }> = {};
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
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

  rows.slice(0, NUM_ROWS).forEach((cols, r) => {
    cols.slice(0, NUM_COLS).forEach((val, c) => {
      const trimmed = val.trim();
      if (trimmed) {
        cells[cellKey(c, r)] = { raw: trimmed };
      }
    });
  });

  return cells;
}
