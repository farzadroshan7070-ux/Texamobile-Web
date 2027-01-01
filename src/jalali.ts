// Jalali (Persian) date helpers — offline port of TexaMobileCore JalaliDate.swift.
// Stored/displayed format: yyyy/MM/dd (e.g. 1404/01/15).

export interface JalaliParts {
  year: number;
  month: number;
  day: number;
}

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192,
  2262, 2324, 2394, 2456, 3178,
];

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - Math.trunc(a / b) * b;
}

/** jalCal (jalaali-js): returns Gregorian year and Farvardin 1 day of March (1-based). */
function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  if (jy < jp || jy >= BREAKS[bl - 1]) {
    throw new Error('Invalid Jalali year ' + jy);
  }
  let jump = 0;
  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

/** Gregorian date to Julian day number. */
export function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

/** Julian day number to Jalali date. */
export function d2j(jdn: number): JalaliParts {
  const g = d2g(jdn);
  const gy = g.gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) {
      return { year: jy, month: 1 + div(k, 31), day: mod(k, 31) + 1 };
    }
    k -= 186;
  } else {
    // Previous Jalali year (before Farvardin 1).
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  return { year: jy, month: 7 + div(k, 30), day: mod(k, 30) + 1 };
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Convert Persian/Arabic digits to Latin and strip bidi controls. */
export function normalizeDigits(text: string): string {
  let out = '';
  for (const ch of text) {
    const f = FA_DIGITS.indexOf(ch);
    const a = AR_DIGITS.indexOf(ch);
    const code = ch.codePointAt(0)!;
    if (f >= 0) out += String(f);
    else if (a >= 0) out += String(a);
    else if (code === 0x200e || code === 0x200f || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069) || code === 0xfeff) continue;
    else out += ch;
  }
  return out;
}

export function parse(text: string): JalaliParts | null {
  const cleaned = normalizeDigits(text).trim();
  const parts = cleaned.split(/[/-]/).map((p) => p.trim());
  if (parts.length !== 3) return null;
  if (!parts.every((p) => /^\d+$/.test(p))) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (year < 1 || year > 1500) return null;
  try {
    const jdn = j2d(year, month, day);
    const back = d2j(jdn);
    if (back.year !== year || back.month !== month || back.day !== day) return null;
    return { year, month, day };
  } catch {
    return null;
  }
}

export function isValid(text: string): boolean {
  return parse(text) !== null;
}

export function format(parts: JalaliParts): string {
  const p2 = (n: number) => (n < 10 ? '0' + n : String(n));
  return String(parts.year).padStart(4, '0') + '/' + p2(parts.month) + '/' + p2(parts.day);
}

export function today(): string {
  const now = new Date();
  const jdn = g2d(now.getFullYear(), now.getMonth() + 1, now.getDate());
  return format(d2j(jdn));
}

export function addDays(days: number, text: string): string | null {
  const p = parse(text);
  if (!p) return null;
  return format(d2j(j2d(p.year, p.month, p.day) + days));
}

export function isBefore(a: string, b: string): boolean | null {
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return null;
  return j2d(pa.year, pa.month, pa.day) < j2d(pb.year, pb.month, pb.day);
}

/** Day count from `from` to `to` (to − from); null when invalid. */
export function dayCount(from: string, to: string): number | null {
  const a = parse(from);
  const b = parse(to);
  if (!a || !b) return null;
  return j2d(b.year, b.month, b.day) - j2d(a.year, a.month, a.day);
}

/** Parse numeric text (Persian/Arabic/Latin digits, thousands separators, decimal separator) to a clean number string. */
export function parseNumberText(text: string): string | null {
  let s = normalizeDigits(text)
    .replace(/[\u066c,]/g, '')
    .replace(/\u066b/g, '.')
    .replace(/[\u00a0\s]/g, '');
  if (!s) return null;
  if (!/^[-0-9.]+$/.test(s)) return null;
  if ((s.match(/\./g) || []).length > 1) return null;
  if (s.startsWith('.') || s.endsWith('.')) return null;
  if (s.includes('-') && (!s.startsWith('-') || s.length === 1)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return n.toString();
}

/** Parse integer text; null when invalid. */
export function parseIntegerText(text: string): number | null {
  const s = normalizeDigits(text).replace(/[\u066c,\s\u00a0]/g, '');
  if (!/^-?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}
