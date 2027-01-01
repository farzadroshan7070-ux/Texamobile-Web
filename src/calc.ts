// Calculator expression evaluator (shared by the app and the calculator tests).
// This file has no DOM code. It is a helper tool and is not part of the core estimate logic.
import * as Jalali from './jalali.ts';

export function normalizeCalcExpr(raw: string): string {
  return Jalali.normalizeDigits(String(raw ?? ''))
    .replace(/٫/g, '.')
    .replace(/[،,\s\u00a0]/g, '')
    .replace(/[×*xX]/g, '*')
    .replace(/[÷/]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
}

/**
 * Small recursive-descent evaluator: + - × ÷, percent, x², x³, √, ∛, parentheses.
 * Percent:
 * - after + or -: percent of the value on the left (50 + 10% = 55, 100 - 20% = 80)
 * - after × or ÷: plain division by 100 (200 × 10% = 20, 200 ÷ 10% = 2000)
 * Returns null when invalid.
 */
export function evalCalc(raw: string): number | null {
  const s = normalizeCalcExpr(raw);
  if (s === '') return null;
  let i = 0;
  // True when the last parsed term ended with a top-level percent sign.
  let pctFlag = false;
  const bad = (): never => {
    throw new Error('calc');
  };
  function primary(): number {
    const c = s[i];
    if (c === '(') {
      i += 1;
      const v = expr();
      if (s[i] === ')') i += 1;
      pctFlag = false;
      return v;
    }
    const m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) return bad();
    i += m[0].length;
    return Number(m[0]);
  }
  function postfix(): number {
    let v = primary();
    pctFlag = false;
    while (s[i] === '%') {
      i += 1;
      v /= 100;
      pctFlag = true;
    }
    return v;
  }
  function power(): number {
    const base = postfix();
    const basePct = pctFlag;
    if (s[i] === '^') {
      i += 1;
      const exponent = unary();
      pctFlag = false;
      return Math.pow(base, exponent);
    }
    pctFlag = basePct;
    return base;
  }
  function unary(): number {
    const c = s[i];
    if (c === '-') {
      i += 1;
      return -unary();
    }
    if (c === '+') {
      i += 1;
      return unary();
    }
    if (c === '√') {
      i += 1;
      const v = unary();
      pctFlag = false;
      return Math.sqrt(v);
    }
    if (c === '∛') {
      i += 1;
      const v = unary();
      pctFlag = false;
      return Math.cbrt(v);
    }
    return power();
  }
  function term(): number {
    let v = unary();
    let pct = pctFlag;
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i];
      i += 1;
      const r = unary();
      pct = false;
      if (op === '*') v *= r;
      else {
        if (r === 0) return bad();
        v /= r;
      }
    }
    pctFlag = pct;
    return v;
  }
  function expr(): number {
    let v = term();
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i];
      i += 1;
      const r = term();
      const delta = pctFlag ? v * r : r;
      v = op === '+' ? v + delta : v - delta;
    }
    return v;
  }
  try {
    const value = expr();
    if (i !== s.length) return null;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
