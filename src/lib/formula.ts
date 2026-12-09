/**
 * The formula input: a number field that also takes 8+2, 7*3, 2*(3+4). A record keeps the
 * result in its numeric field, so totals and charts never parse a formula; the text is kept
 * only when it holds an operator, in `record.expr[field]` (keepExpr). x, X and × become *,
 * ÷ becomes /, so "7x3" works from the iPhone letter keyboard. A clock field counts seconds
 * and also takes m:ss or h:mm:ss (1:30 = 90).
 */
import { fmtSecs } from "@/lib/units";

const CALC_BAD = /[^0-9+\-*/().,\s]/g;
const CALC_BAD_CLOCK = /[^0-9+\-*/().,:\s]/g;

/** The text with only what a formula field accepts. */
export function calcClean(text: string, clock = false): string {
  const t = String(text).replace(/[xX×]/g, "*").replace(/÷/g, "/");
  return t.replace(clock ? CALC_BAD_CLOCK : CALC_BAD, "");
}

/**
 * Evaluates + - * / with unary minus and parentheses; "," is a decimal point. NaN for
 * anything malformed or non-finite (8+, (), 1/0). Never uses eval.
 */
export function calc(text: unknown): number {
  const src = String(text ?? "")
    .replace(/\s+/g, "")
    .replace(/,/g, ".");
  let i = 0;
  const peek = () => src[i];

  function atom(): number {
    if (peek() === "-") {
      i++;
      return -atom();
    }
    if (peek() === "+") {
      i++;
      return atom();
    }
    if (peek() === "(") {
      i++;
      const v = sum();
      if (peek() !== ")") return Number.NaN;
      i++;
      return v;
    }
    const m = /^\d+\.?\d*|^\.\d+/.exec(src.slice(i));
    if (!m) return Number.NaN;
    i += m[0].length;
    return Number(m[0]);
  }
  function product(): number {
    let v = atom();
    while (peek() === "*" || peek() === "/") {
      const op = src[i++];
      if (peek() === "*" || peek() === "/") return Number.NaN; // 2**3, 4//2
      const r = atom();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function sum(): number {
    let v = product();
    while (peek() === "+" || peek() === "-") {
      const op = src[i++];
      const r = product();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }

  if (!src) return Number.NaN;
  const v = sum();
  if (i !== src.length || !Number.isFinite(v)) return Number.NaN;
  return Math.round(v * 1e6) / 1e6; // 0.1+0.2 → 0.3
}

/** calc() for a clock field: m:ss and h:mm:ss read as seconds. */
export function clockCalc(text: unknown): number {
  return calc(
    String(text ?? "").replace(
      /(\d+):(\d{1,2})(?::(\d{1,2}))?/g,
      (_m, a: string, b: string, c: string | undefined) =>
        c === undefined ? `(${a}*60+${b})` : `(${a}*3600+${b}*60+${c})`,
    ),
  );
}

/** Whether the text holds an operator (a leading minus alone does not count). */
export function hasOp(text: string): boolean {
  return /[+\-*/]/.test(String(text).trim().replace(/^-/, ""));
}

/** Seconds the way a clock field shows them: 45 → "45", 90 → "1:30". */
export function clockText(n: number): string {
  return n < 60 ? String(n) : fmtSecs(n);
}

/** A field's typed text read: n is the result (NaN when empty or malformed), expr the formula or "". */
export function readCalc(text: string, clock = false): { n: number; expr: string } {
  const t = text.trim();
  const n = clock ? clockCalc(t) : calc(t);
  return { n, expr: t && hasOp(t) && !Number.isNaN(n) ? t : "" };
}

/** The record with `expr[key]` set to the formula, or removed when there is none. */
export function keepExpr<T extends { expr?: Record<string, string> }>(
  rec: T,
  key: string,
  expr: string,
): T {
  if (expr) return { ...rec, expr: { ...rec.expr, [key]: expr } };
  if (!rec.expr || !(key in rec.expr)) return rec;
  const { [key]: _gone, ...rest } = rec.expr;
  const next: T = { ...rec, expr: rest };
  if (!Object.keys(rest).length) delete next.expr;
  return next;
}
