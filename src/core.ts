// Calculation core for the TexaMobile web test app.
// Ported from TexaMobileCore (EstimateCalculator.swift, AdjustmentCalculator.swift,
// ProjectModels.swift: ItemCode / AppendixMatching / EquipmentChapter).
// All money math uses BigInt fixed-point decimals (scale 1e12) so results match Swift Decimal.

import * as Jalali from './jalali.ts';

export const SCALE = 12;
export const ONE = 10n ** BigInt(SCALE);

export type RowKind = 'base' | 'plus' | 'minus';
export type Pricing = 'unit' | 'star' | 'factorial';

export interface ItemRow {
  code: string;
  title: string;
  unit: string;
  chapter: string;
  group: string;
  rowKind: RowKind;
  pricing: Pricing;
  unitPrice: string; // decimal text; 0 for star/factorial rows
  appendix: boolean;
  branch?: string; // 'abnieh' (default) | 'mechanic' | 'barghi'
}

/** Chapter key per booklet: abnieh chapters stay numeric, other branches get a prefix so the same chapter number does not collide. */
export function chapterKeyFor(branch: string, chapter: string): string {
  if (branch === 'mechanic') return 'M' + chapter;
  if (branch === 'barghi') return 'E' + chapter;
  return chapter;
}

export interface MeasurementSubrow {
  id: string;
  count: string; // decimal text; empty = 1
  length: string; // decimal text; empty = 0
  width: string; // decimal text; empty = 0
  height: string; // decimal text; empty = 1
}

export interface Row extends ItemRow {
  id: string;
  quantity: string; // decimal text
  subrows?: MeasurementSubrow[]; // dimension table (طول × عرض × ارتفاع); when present, quantity = sum of subrows
  quantityMode?: 'dimensions' | 'manual'; // 'manual' = user typed the final quantity, dimensions are ignored
  parentRowId?: string; // dependent plus/minus row linked to a base row
  isPayaKar: boolean;
  noAdjustment: boolean;
  branch?: string;
}

export interface Coefficients {
  listFactor: string;
  chapterFactors: Record<string, string>;
  itemTypeFactors: Record<string, string>;
  overhead: string;
  logical: string;
  difficulty: string;
  tunnelDifficulty: string;
  payaKarFactor: string;
  regionFactor: string;
  roundingStep: string;
}

export interface AdjustmentPeriod {
  fromDate: string;
  toDate: string;
  coefficient: string;
  indexValue: string;
}

export interface Adjustment {
  enabled: boolean;
  baseIndex: string;
  contractCoefficient: string;
  interimIndex: string;
  postCompletionAverage: string;
  postCompletionMethod: string; // 'عادی' | 'وزنی'
  periods: AdjustmentPeriod[];
}

export interface ContractInfo {
  title: string;
  contractNumber: string;
  employer: string;
  consultant: string;
  contractor: string;
  amount: string;
  durationDays: string;
  startDate: string;
  endDate: string;
  subjectToAdjustment: boolean;
  // تجهیز و برچیدن کارگاه: off by default. 'percent' = 4% of the total before this row, 'fixed' = free amount.
  workshopEnabled: boolean;
  workshopMode: 'percent' | 'fixed';
  workshopAmount: string;
}

export interface StatementVersion {
  id: string;
  title: string;
  role: 'contractor' | 'consultant';
  percent: string;
  amount: string;
  date: string;
}

/** Global app settings. applyPayaKar is off by default to avoid mistakes. */
export const Settings = {
  applyPayaKar: false,
};

export function setApplyPayaKar(value: boolean): void {
  Settings.applyPayaKar = Boolean(value);
}

export interface Project {
  id: string;
  name: string;
  details: string;
  section: 'estimate' | 'proposal' | 'statement';
  baseYear: number;
  branch: string;
  branches?: string[];
  createdAt: string;
  updatedAt: string;
  createdWithVersion?: string; // app version that created this project (e.g. "v20")
  contract: ContractInfo;
  coefficients: Coefficients;
  rows: Row[];
  manualChapterAmounts: Record<string, string>;
  adjustment: Adjustment;
  statementPercent?: string; // درصد کارکرد صورت‌وضعیت (پیش‌فرض 100)
  statementVersions?: StatementVersion[];
  appendixChapterOverrides: Record<string, string>;
  sampleQuantities: boolean;
}

// ---------------------------------------------------------------------------
// Decimal helpers (BigInt, scale 1e12)
// ---------------------------------------------------------------------------

/** Decimal text → scaled BigInt. Throws on invalid input. */
export function dec(text: string | number | bigint): bigint {
  if (typeof text === 'bigint') return text;
  let s = typeof text === 'number' ? numberToPlain(text) : String(text).trim();
  if (!s) throw new Error('عدد نامعتبر');
  s = s.replace(/\u066b/g, '.');
  let negative = false;
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) throw new Error('عدد نامعتبر: ' + text);
  const [whole, frac = ''] = s.split('.');
  const fracPadded = (frac + '0'.repeat(SCALE)).slice(0, SCALE);
  const value = BigInt(whole || '0') * ONE + BigInt(fracPadded || '0');
  return negative ? -value : value;
}

function numberToPlain(n: number): string {
  if (!Number.isFinite(n)) throw new Error('عدد نامعتبر');
  if (Number.isInteger(n)) return BigInt(n).toString();
  const s = n.toFixed(12).replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

/** Scaled BigInt → decimal text, trailing zeros trimmed. */
export function decText(value: bigint): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / ONE;
  const frac = (abs % ONE).toString().padStart(SCALE, '0').replace(/0+$/, '');
  const out = frac ? whole.toString() + '.' + frac : whole.toString();
  return negative ? '-' + out : out;
}

export function isZero(value: bigint): boolean {
  return value === 0n;
}

export function add(a: bigint, b: bigint): bigint {
  return a + b;
}

export function sub(a: bigint, b: bigint): bigint {
  return a - b;
}

/** Multiply two scaled values, rounding half away from zero. */
export function mul(a: bigint, b: bigint): bigint {
  const product = a * b;
  const negative = product < 0n;
  const abs = negative ? -product : product;
  const q = (abs + ONE / 2n) / ONE;
  return negative ? -q : q;
}

/** Divide two scaled values, rounding half away from zero. */
export function div(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new Error('تقسیم بر صفر');
  const negative = (a < 0n) !== (b < 0n);
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  const q = (absA * ONE + absB / 2n) / absB;
  return negative ? -q : q;
}

/** Round a scaled value to `digits` decimal places (half away from zero, like NSDecimalRound .plain). */
export function roundTo(value: bigint, digits: number): bigint {
  const d = Math.max(0, Math.min(12, Math.trunc(digits)));
  if (d >= SCALE) return value;
  const step = 10n ** BigInt(SCALE - d);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const q = (abs + step / 2n) / step;
  const rounded = q * step;
  return negative ? -rounded : rounded;
}

export function sum(values: bigint[]): bigint {
  return values.reduce((a, b) => a + b, 0n);
}

// ---------------------------------------------------------------------------
// Item code rules (BR-07) and appendix matching (ADR-0015)
// ---------------------------------------------------------------------------

export const ItemCode = {
  normalize(raw: string): string {
    return Jalali.normalizeDigits(raw)
      .replace(/[–—]/g, '-')
      .trim();
  },
  isValid(raw: string): boolean {
    const code = ItemCode.normalize(raw);
    if (!code || code.startsWith('-') || code.endsWith('-')) return false;
    if (!/^[0-9-]+$/.test(code)) return false;
    return (code.match(/\d/g) || []).length >= 2;
  },
  digits(raw: string): string {
    return ItemCode.normalize(raw).replace(/[^0-9]/g, '');
  },
  chapter(raw: string): string {
    return ItemCode.digits(raw).slice(0, 2);
  },
  group(raw: string): string {
    return ItemCode.digits(raw).slice(2, 4);
  },
};

/** Default appendix-1 (41xxxx) group → main chapter map (ADR-0015). */
export const APPENDIX_CHAPTER = '41';
export const DEFAULT_APPENDIX_CHAPTER_BY_GROUP: Record<string, string> = {
  '02': '08',
  '03': '04',
  '05': '08',
  '06': '18',
  '07': '11',
  '08': '12',
  '09': '09',
  '10': '07',
  '11': '16',
  '12': '16',
  '13': '18',
  '14': '17',
  '19': '19',
  '20': '19',
  '24': '27',
  '28': '12',
  '29': '21',
  '31': '25',
};

export const AppendixMatching = {
  chapterFor(row: ItemRow, overrides: Record<string, string> = {}): string {
    if (row.chapter !== APPENDIX_CHAPTER) return row.chapter;
    const override = overrides[row.code];
    if (override) return override;
    const group = row.group || ItemCode.group(row.code);
    return DEFAULT_APPENDIX_CHAPTER_BY_GROUP[group] ?? row.chapter;
  },
  isPayaKar(row: ItemRow & { isPayaKar?: boolean }): boolean {
    return Boolean(row.isPayaKar) || row.chapter === APPENDIX_CHAPTER;
  },
};

export const EquipmentChapter = {
  codes: ['42', '99'],
  isEquipment(chapter: string): boolean {
    return chapter === '42' || chapter === '99';
  },
};

export function sectionAppliesPayaKar(project: Pick<Project, 'section'>): boolean {
  return Settings.applyPayaKar && project.section === 'statement';
}

// ---------------------------------------------------------------------------
// Coefficients (BR-02) and row amounts
// ---------------------------------------------------------------------------

export function factorFor(
  c: Coefficients,
  chapter: string,
  pricing: Pricing
): bigint {
  let value = dec(c.listFactor || '1');
  if (c.chapterFactors[chapter] !== undefined && c.chapterFactors[chapter] !== '') value = dec(c.chapterFactors[chapter]);
  if (c.itemTypeFactors[pricing] !== undefined && c.itemTypeFactors[pricing] !== '') value = dec(c.itemTypeFactors[pricing]);
  const region = dec(c.regionFactor || '1');
  // The overhead factor is part of the chapter factor product (region × overhead × list/chapter/type).
  const overhead = dec(c.overhead || '1');
  // Empty rounding step uses the default 3 decimal places.
  const digits = Number(c.roundingStep === '' || c.roundingStep == null ? '3' : c.roundingStep);
  return roundTo(mul(mul(value, region), overhead), Number.isFinite(digits) ? digits : 3);
}

/** Product of the general coefficients: list/proposed × region × overhead. */
export function totalFactor(c: Coefficients): bigint {
  const list = dec(c.listFactor || '1');
  const region = dec(c.regionFactor || '1');
  const overhead = dec(c.overhead || '1');
  const digits = Number(c.roundingStep === '' || c.roundingStep == null ? '3' : c.roundingStep);
  return roundTo(mul(mul(list, region), overhead), Number.isFinite(digits) ? digits : 3);
}

/** Decimal text → scaled BigInt; empty or invalid text → 0 (used for dimension cells). */
function safeDec(text: string | undefined): bigint {
  if (text === undefined || text === null || String(text).trim() === '') return 0n;
  try {
    return dec(text);
  } catch {
    return 0n;
  }
}

/** True when no dimension has been entered yet (old default count=1/height=1 counts as blank). */
export function isSubrowBlank(sub: MeasurementSubrow | undefined): boolean {
  if (!sub) return true;
  const len = String(sub.length ?? '').trim();
  const wid = String(sub.width ?? '').trim();
  const hei = String(sub.height ?? '').trim();
  const cnt = String(sub.count ?? '').trim();
  return len === '' && wid === '' && (hei === '' || hei === '1') && (cnt === '' || cnt === '1');
}

/** One dimension subrow: count × length × width × height. Empty dimensions count as 1; a blank subrow is 0. */
export function subrowAmount(sub: MeasurementSubrow): bigint {
  if (isSubrowBlank(sub)) return 0n;
  const count = safeDec(sub.count) || ONE;
  const length = safeDec(sub.length) || ONE;
  const width = safeDec(sub.width) || ONE;
  const height = safeDec(sub.height) || ONE;
  return mul(mul(mul(count, length), width), height);
}

export function subrowsTotal(subrows: MeasurementSubrow[]): bigint {
  return sum(subrows.map(subrowAmount));
}

export function newSubrow(): MeasurementSubrow {
  return { id: newId(), count: '', length: '', width: '', height: '' };
}

/** Row quantity: sum of the dimension table when it exists and is active, else the manual quantity. */
export function rowQuantity(row: Row): bigint {
  if (row.quantityMode !== 'manual' && row.subrows && row.subrows.length > 0) return subrowsTotal(row.subrows);
  return safeDec(row.quantity);
}

/** Keep row.quantity in sync with the dimension table (manual quantity is kept as typed). */
export function syncRowQuantity(row: Row): void {
  if (row.quantityMode !== 'manual' && row.subrows && row.subrows.length > 0) {
    row.quantity = decText(subrowsTotal(row.subrows));
  }
}

export function baseAmount(row: Row): bigint {
  return mul(rowQuantity(row), dec(row.unitPrice || '0'));
}

/** Row adjustment factor (ADR-0018: payaKar rows use the destination chapter's factor too). */
export function rowAdjustmentFactor(project: Project, row: Row): bigint {
  if (!project.adjustment.enabled || row.noAdjustment) return ONE;
  return adjustmentFactor(project.adjustment, project.contract.endDate);
}

/** Row amount with adjustment applied (FinancialRow.amount). */
export function adjustedAmount(project: Project, row: Row): bigint {
  return mul(baseAmount(row), rowAdjustmentFactor(project, row));
}

/** Statement amount: adjustment (ADR-0018), chapter factor, then payaKarFactor (ADR-0017). */
export function statementAmount(project: Project, row: Row): bigint {
  const adjusted = adjustedAmount(project, row);
  const isPaya = Settings.applyPayaKar && AppendixMatching.isPayaKar(row);
  const chapter = AppendixMatching.chapterFor(row, project.appendixChapterOverrides);
  const factor = factorFor(project.coefficients, chapter, row.pricing);
  const withFactor = row.pricing === 'unit' || isPaya ? mul(adjusted, factor) : adjusted;
  if (!isPaya) return withFactor;
  return mul(withFactor, dec(project.coefficients.payaKarFactor || '0.70'));
}

// ---------------------------------------------------------------------------
// Adjustment (BR-20/21/22/23/24 — ADR-0016/0018)
// ---------------------------------------------------------------------------

export interface WorkPeriod {
  year: number;
  quarter: number;
  fromDate: string;
  toDate: string;
  days: number;
  share: bigint;
  label: string;
}

export interface PeriodLine {
  label: string;
  days: number;
  share: bigint;
  indexValue: bigint;
  coefficient: bigint;
  workAmount: bigint;
  adjustmentAmount: bigint;
}

export function periodDays(period: AdjustmentPeriod): number {
  const diff = Jalali.dayCount(period.fromDate, period.toDate);
  if (diff === null || diff < 0) return 0;
  return diff + 1;
}

/** BR-21: split [previousDate, currentDate) over Jalali quarters by working days. */
export function interpolatePeriods(previousDate: string, currentDate: string): WorkPeriod[] {
  const start = Jalali.parse(previousDate);
  const end = Jalali.parse(currentDate);
  if (!start || !end) return [];
  const startJdn = Jalali.j2d(start.year, start.month, start.day);
  const endJdn = Jalali.j2d(end.year, end.month, end.day);
  if (startJdn >= endJdn) return [];
  const buckets: { year: number; quarter: number; from: number; to: number; days: number }[] = [];
  for (let jdn = startJdn; jdn < endJdn; jdn += 1) {
    const p = Jalali.d2j(jdn);
    const quarter = Math.floor((p.month - 1) / 3) + 1;
    const last = buckets[buckets.length - 1];
    if (last && last.year === p.year && last.quarter === quarter) {
      last.days += 1;
      last.to = jdn;
    } else {
      buckets.push({ year: p.year, quarter, from: jdn, to: jdn, days: 1 });
    }
  }
  const totalDays = buckets.reduce((a, b) => a + b.days, 0);
  if (totalDays <= 0) return [];
  return buckets.map((b) => ({
    year: b.year,
    quarter: b.quarter,
    fromDate: Jalali.format(Jalali.d2j(b.from)),
    toDate: Jalali.format(Jalali.d2j(b.to)),
    days: b.days,
    share: div(dec(BigInt(b.days)), dec(BigInt(totalDays))),
    label: `${b.year} سه‌ماهه ${b.quarter}`,
  }));
}

/** BR-24: post-completion allowed average index (normal or weighted). */
export function postCompletionIndex(
  allowed: { days: bigint; index: bigint }[],
  weighted: boolean,
  fallback: bigint
): bigint {
  const usable = allowed.filter((x) => x.index > 0n);
  if (usable.length === 0) return fallback;
  if (weighted) {
    const totalDays = usable.reduce((a, x) => a + (x.days > 0n ? x.days : 0n), 0n);
    if (totalDays <= 0n) return fallback;
    const s = usable.reduce((a, x) => a + mul(x.days > 0n ? x.days : 0n, x.index), 0n);
    return div(s, totalDays);
  }
  const s = usable.reduce((a, x) => a + x.index, 0n);
  return div(s, dec(BigInt(usable.length)));
}

function periodWeights(periods: AdjustmentPeriod[]): bigint[] {
  if (periods.length === 0) return [];
  const dayCounts = periods.map((p) => periodDays(p));
  const totalDays = dayCounts.reduce((a, b) => a + b, 0);
  if (totalDays > 0) {
    return dayCounts.map((d) => div(dec(BigInt(d)), dec(BigInt(totalDays))));
  }
  const coefficients = periods.map((p) => {
    const v = dec(p.coefficient || '0');
    return v > 0n ? v : 0n;
  });
  const totalCoeff = coefficients.reduce((a, b) => a + b, 0n);
  if (totalCoeff > 0n) {
    return coefficients.map((v) => div(v, totalCoeff));
  }
  const even = div(ONE, dec(BigInt(periods.length)));
  return periods.map(() => even);
}

function isAfterCompletion(period: AdjustmentPeriod, contractEndDate: string): boolean {
  if (!contractEndDate) return false;
  const before = Jalali.isBefore(contractEndDate, period.fromDate);
  return before === true;
}

function resolvedIndices(adjustment: Adjustment, contractEndDate: string): bigint[] {
  const weightedMethod = adjustment.postCompletionMethod.includes('وزنی');
  const allowed = adjustment.periods
    .filter((p) => !isAfterCompletion(p, contractEndDate))
    .map((p) => ({ days: dec(BigInt(Math.max(1, periodDays(p)))), index: dec(p.indexValue || '0') }));
  const postAvg = dec(adjustment.postCompletionAverage || '0');
  const interimRaw = dec(adjustment.interimIndex || '0');
  const fallback = postAvg > 0n ? postAvg : interimRaw;
  const meanIndex = postCompletionIndex(allowed, weightedMethod, fallback);
  const interim = interimRaw > 0n ? interimRaw : ONE;
  return adjustment.periods.map((p) => {
    if (isAfterCompletion(p, contractEndDate)) return meanIndex;
    const idx = dec(p.indexValue || '0');
    if (idx > 0n) return idx;
    return interim;
  });
}

/** Total adjustment factor (BR-20/21/24). No periods → contract coefficient. */
export function adjustmentFactor(adjustment: Adjustment, contractEndDate = ''): bigint {
  if (adjustment.periods.length === 0) return dec(adjustment.contractCoefficient || '1');
  const baseRaw = dec(adjustment.baseIndex || '1');
  const base = baseRaw > 0n ? baseRaw : ONE;
  const weights = periodWeights(adjustment.periods);
  const indices = resolvedIndices(adjustment, contractEndDate);
  let total = 0n;
  for (let i = 0; i < adjustment.periods.length; i += 1) {
    total += mul(weights[i], div(indices[i], base));
  }
  return total > 0n ? total : dec(adjustment.contractCoefficient || '1');
}

/** BR-22: adjustment lines for a difference amount. */
export function periodLines(difference: bigint, adjustment: Adjustment, contractEndDate = ''): PeriodLine[] {
  if (adjustment.periods.length === 0) return [];
  const baseRaw = dec(adjustment.baseIndex || '1');
  const base = baseRaw > 0n ? baseRaw : ONE;
  const weights = periodWeights(adjustment.periods);
  const indices = resolvedIndices(adjustment, contractEndDate);
  return adjustment.periods.map((p, i) => {
    const share = weights[i];
    const coefficient = div(indices[i], base);
    const workAmount = mul(difference, share);
    return {
      label: !p.fromDate && !p.toDate ? `دوره ${i + 1}` : `${p.fromDate} تا ${p.toDate}`,
      days: periodDays(p),
      share,
      indexValue: indices[i],
      coefficient,
      workAmount,
      adjustmentAmount: mul(workAmount, coefficient),
    };
  });
}

// ---------------------------------------------------------------------------
// Estimate calculator
// ---------------------------------------------------------------------------

export interface ChapterTotal {
  chapter: string;
  normal: bigint;
  plus: bigint;
  minus: bigint;
  star: bigint;
  factorial: bigint;
  payaKar: bigint;
  payaKarFull: bigint;
  withCoefficients: bigint;
  final: bigint;
  isManual: boolean;
}

export interface BookletTotals {
  total: bigint;
  chaptersTotal: bigint;
  equipmentTotal: bigint;
  adjustmentNet: bigint;
  workshopTotal: bigint;
  grandTotal: bigint;
}

/**
 * Chapter totals (EstimateCalculator.chapterTotals):
 * - equipment chapters 42/99 are excluded from chapter totals (reported separately)
 * - appendix 41 rows are mapped to the destination chapter (AppendixMatching)
 * - payaKar rows are split only in the statement section (ADR-0017)
 * - star/factorial rows are added after coefficients; adjustment is not part of chapter totals
 */
export function chapterTotals(project: Project): ChapterTotal[] {
  const appliesPayaKar = sectionAppliesPayaKar(project);
  const chapterRows = project.rows.filter((r) => !EquipmentChapter.isEquipment(r.chapter));
  const mapped = chapterRows.map((r) => ({
    chapter: AppendixMatching.chapterFor(r, project.appendixChapterOverrides),
    row: r,
  }));
  const groups = new Map<string, Row[]>();
  for (const m of mapped) {
    const list = groups.get(m.chapter) ?? [];
    list.push(m.row);
    groups.set(m.chapter, list);
  }
  const manualKeys = Object.keys(project.manualChapterAmounts).filter(
    (k) => !EquipmentChapter.isEquipment(k) && project.manualChapterAmounts[k] !== ''
  );
  for (const k of manualKeys) if (!groups.has(k)) groups.set(k, []);
  const chapters = Array.from(groups.keys()).sort();

  return chapters.map((chapter) => {
    const all = groups.get(chapter) ?? [];
    const rows = appliesPayaKar ? all.filter((r) => !AppendixMatching.isPayaKar(r)) : all;
    const payaKarRows = appliesPayaKar ? all.filter((r) => AppendixMatching.isPayaKar(r)) : [];

    // Adjustment (ADR-0018) is applied row by row only in the statement section.
    const rowBase = (r: Row) => (project.section === 'statement' ? adjustedAmount(project, r) : baseAmount(r));
    const normal = sum(rows.filter((r) => r.pricing === 'unit' && r.rowKind === 'base').map(rowBase));
    const plus = sum(rows.filter((r) => r.rowKind === 'plus').map(rowBase));
    const minus = sum(rows.filter((r) => r.rowKind === 'minus').map(rowBase));
    const star = sum(rows.filter((r) => r.pricing === 'star').map(rowBase));
    const factorial = sum(rows.filter((r) => r.pricing === 'factorial').map(rowBase));

    const factor = factorFor(project.coefficients, chapter, 'unit');
    const payaKarFull = sum(
      payaKarRows.map((row) => {
        const pkFactor = factorFor(project.coefficients, chapter, row.pricing);
        return mul(rowBase(row), pkFactor);
      })
    );
    const payaKar = mul(payaKarFull, dec(project.coefficients.payaKarFactor || '0.70'));
    const withCoefficients = mul(normal + plus + minus, factor) + payaKar + star + factorial;
    const manualRaw = project.manualChapterAmounts[chapter];
    const isManual = manualRaw !== undefined && manualRaw !== '';
    const final = isManual ? dec(manualRaw) : withCoefficients;
    return {
      chapter,
      normal,
      plus,
      minus,
      star,
      factorial,
      payaKar,
      payaKarFull,
      withCoefficients,
      final,
      isManual,
    };
  });
}

function preWorkshopTotals(project: Project): { total: bigint; equipment: bigint; netAdjustment: bigint; base: bigint } {
  const chapters = chapterTotals(project);
  const total = chapters.reduce((a, c) => a + c.final, 0n);
  const equipmentRows = sum(
    project.rows.filter((r) => EquipmentChapter.isEquipment(r.chapter)).map(baseAmount)
  );
  const equipmentManual = sum(
    Object.entries(project.manualChapterAmounts)
      .filter(([k, v]) => EquipmentChapter.isEquipment(k) && v !== '')
      .map(([, v]) => dec(v))
  );
  const equipment = equipmentRows + equipmentManual;
  const netAdjustment = adjustmentNet(project);
  return { total, equipment, netAdjustment, base: total + equipment + netAdjustment };
}

/** تجهیز و برچیدن کارگاه: 4% of the amount before this row (chapters with coefficients + equipment + adjustment), or a fixed amount. Off by default. */
function workshopFor(project: Project, preGrand: bigint): bigint {
  const c = project.contract;
  if (!c || !c.workshopEnabled) return 0n;
  if (c.workshopMode === 'fixed') {
    try {
      return dec(c.workshopAmount || '0');
    } catch {
      return 0n;
    }
  }
  // Round to the nearest rial so the workshop amount has no decimals.
  return roundTo(mul(preGrand, dec('0.04')), 0);
}

export function workshopAmount(project: Project): bigint {
  return workshopFor(project, preWorkshopTotals(project).base);
}

/** Gross total before coefficients: raw row amounts (normal + plus + minus + star + factorial) + equipment. */
export function grossTotal(project: Project): bigint {
  const chapters = chapterTotals(project);
  const chaptersGross = chapters.reduce(
    (a, c) => a + (c.isManual ? c.final : c.normal + c.plus + c.minus + c.star + c.factorial + c.payaKar),
    0n
  );
  const equipment = preWorkshopTotals(project).equipment;
  return chaptersGross + equipment;
}

export function bookletsTotals(project: Project): BookletTotals {
  const pre = preWorkshopTotals(project);
  const workshop = workshopFor(project, pre.base);
  return {
    total: pre.total + pre.equipment,
    chaptersTotal: pre.total,
    equipmentTotal: pre.equipment,
    adjustmentNet: pre.netAdjustment,
    workshopTotal: workshop,
    grandTotal: pre.base + workshop,
  };
}

/** Net manual adjustment lines (deductions − additions per AdjustmentInput.netAdditions − netDeductions). */
export function adjustmentNet(project: Project): bigint {
  const adj = project.adjustment as Adjustment & {
    lines?: { amount: string; isDeduction: boolean }[];
  };
  const lines = adj.lines ?? [];
  let net = 0n;
  for (const line of lines) {
    const value = dec(line.amount || '0');
    net += line.isDeduction ? -value : value;
  }
  return net;
}

/** Statement row total at 100%: chapter totals (coefficients + adjustment + payaKar) + equipment. */
export function statementTotal(project: Project): bigint {
  const totals = bookletsTotals(project);
  return totals.chaptersTotal + totals.equipmentTotal;
}

/** Statement total before adjustment is applied (the base that adjustment lines split, BR-22). */
export function statementWorkBase(project: Project): bigint {
  const base: Project = {
    ...project,
    section: 'statement',
    adjustment: { ...project.adjustment, enabled: false },
  };
  return statementTotal(base);
}

/** Statement grand total at 100%: chapter totals (all coefficients) + equipment + adjustment lines + workshop. */
export function statementGrandTotal(project: Project): bigint {
  const st: Project = { ...project, section: 'statement' };
  return bookletsTotals(st).grandTotal;
}

/** Statement work percent (0..100), stored per project as text. */
export function statementPercentValue(project: Project): bigint {
  const raw = project.statementPercent;
  if (raw === undefined || raw === null || String(raw).trim() === '') return dec('100');
  try {
    const v = dec(raw);
    return v < 0n ? 0n : v;
  } catch {
    return dec('100');
  }
}

/** Scale a full (100%) amount by the statement work percent. */
export function statementPercentAmount(project: Project, full: bigint): bigint {
  return mul(full, div(statementPercentValue(project), dec('100')));
}

/** Codes of other items mentioned in a plus/minus title (e.g. «اضافه بها به ردیف ۰۱۰۱۲۱»). */
export function referencedCodes(title: string, selfCode = ''): string[] {
  const text = Jalali.normalizeDigits(String(title ?? ''));
  const out = new Set<string>();
  for (const match of text.matchAll(/[0-9]{5,6}/g)) {
    let code = match[0];
    if (code.length === 5) code = '0' + code;
    if (code !== selfCode) out.add(code);
  }
  return Array.from(out);
}

/** Grand total for cards and reports: adjusted statement total when adjustment is on, else booklets grand total. */
export function projectGrandTotal(project: Project): bigint {
  if (project.section === 'statement' && project.adjustment.enabled) return statementGrandTotal(project);
  return bookletsTotals(project).grandTotal;
}

export interface HealthCheck {
  ok: boolean;
  label: string;
}

/** Group integer digits with commas (e.g. 216839406070 -> 216,839,406,070). */
function groupedInt(text: string): string {
  const [whole, frac] = text.split('.');
  const out = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? out + '.' + frac : out;
}

/**
 * Self-test used by the «بررسی سلامت اپ» button and the golden tests.
 * Runs real calculations on the loaded 1404 data and reports ✅/❌ per layer.
 */
export function healthChecks(abnieh: ItemRow[], mechanic: ItemRow[], barghi: ItemRow[]): HealthCheck[] {
  const checks: HealthCheck[] = [];
  const add = (label: string, ok: boolean) => checks.push({ ok, label });
  const previousPayaKar = Settings.applyPayaKar;
  try {
    // 1. Overhead factor is part of the product: 1.16 × 1.30 × 1.50 = 2.262.
    const c = defaultCoefficients();
    c.regionFactor = '1.16';
    c.overhead = '1.30';
    c.listFactor = '1.50';
    const tf = decText(totalFactor(c));
    add(`ضریب بالاسری اعمال می‌شود (ضریب کل = ${tf})`, tf === '2.262');

    // 2. Sample 1404 estimate with payaKar off and no coefficients.
    Settings.applyPayaKar = false;
    const sample = createSampleProject(abnieh, true);
    const estimate = decText(bookletsTotals(sample).grandTotal);
    add(`جمع برآورد نمونه ۱۴۰۴ = ${groupedInt(estimate)}`, estimate === '216839406070');

    // 3. Statement with payaKar on.
    sample.section = 'statement';
    Settings.applyPayaKar = true;
    const stPayaKar = decText(statementGrandTotal(sample));
    add(`صورت‌وضعیت با پای کار روشن = ${groupedInt(stPayaKar)}`, stPayaKar === '210736675270');

    // 4. Statement at 100% with payaKar off equals the estimate grand total.
    Settings.applyPayaKar = false;
    const stFull = statementGrandTotal(sample);
    add('صورت‌وضعیت ۱۰۰٪ = جمع کل', decText(statementPercentAmount(sample, stFull)) === estimate && decText(stFull) === estimate);
  } finally {
    Settings.applyPayaKar = previousPayaKar;
  }

  // 5-7. Loaded row counts per 1404 booklet.
  add(`تعداد ردیف بسته ۱۴۰۴ ابنیه = ${abnieh.length}`, abnieh.length === 1565);
  add(`تعداد ردیف مکانیکی = ${mechanic.length}`, mechanic.length === 1113);
  add(`تعداد ردیف برقی = ${barghi.length}`, barghi.length === 1521);
  return checks;
}

/** Validate project rows (EstimateCalculator.validate) — returns error message or null. */
export function validateProject(project: Project): string | null {
  for (const row of project.rows) {
    let qty: bigint;
    let price: bigint;
    try {
      qty = rowQuantity(row);
      price = dec(row.unitPrice || '0');
    } catch {
      return `ردیف ${row.code}: مقدار یا بهای واحد نامعتبر است.`;
    }
    if (qty < 0n) return 'مقدار نباید منفی باشد.';
    if (row.pricing === 'unit' && price < 0n && row.rowKind !== 'minus') {
      return `ردیف ${row.code}: بهای واحد برای ردیف غیرکسربها نمی‌تواند منفی باشد.`;
    }
  }
  if (
    project.adjustment.enabled &&
    project.adjustment.periods.length === 0 &&
    dec(project.adjustment.contractCoefficient || '1') <= 0n
  ) {
    return 'دوره تعدیل معتبر وجود ندارد.';
  }
  return null;
}

/** Progress percent (BR-33). */
export function progressPercent(done: bigint, base: bigint): bigint | null {
  if (base === 0n) return null;
  return mul(div(done, base), dec('100'));
}

// ---------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function defaultCoefficients(): Coefficients {
  // All coefficients start empty and are entered by hand for each project.
  return {
    listFactor: '',
    chapterFactors: {},
    itemTypeFactors: {},
    overhead: '',
    logical: '',
    difficulty: '',
    tunnelDifficulty: '',
    payaKarFactor: '',
    regionFactor: '',
    roundingStep: '',
  };
}

export function defaultAdjustment(): Adjustment {
  return {
    enabled: false,
    baseIndex: '1',
    contractCoefficient: '1',
    interimIndex: '1',
    postCompletionAverage: '1',
    postCompletionMethod: 'عادی',
    periods: [],
  };
}

export function defaultContract(): ContractInfo {
  return {
    title: '',
    contractNumber: '',
    employer: '',
    consultant: '',
    contractor: '',
    amount: '0',
    durationDays: '0',
    startDate: '',
    endDate: '',
    subjectToAdjustment: false,
    workshopEnabled: false,
    workshopMode: 'percent',
    workshopAmount: '0',
  };
}

export function createProject(name: string, createdWithVersion = ''): Project {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name: name.trim() || 'پروژه بدون نام',
    details: '',
    section: 'estimate',
    baseYear: 1404,
    branch: 'abnieh',
    branches: ['abnieh', 'mechanic', 'barghi'],
    createdAt: now,
    updatedAt: now,
    createdWithVersion,
    contract: defaultContract(),
    coefficients: defaultCoefficients(),
    rows: [],
    manualChapterAmounts: {},
    adjustment: defaultAdjustment(),
    statementPercent: '100',
    statementVersions: [],
    appendixChapterOverrides: {},
    sampleQuantities: false,
  };
}

/** Build a row from an item of the 1404 bundle. */
export function rowFromItem(item: ItemRow, index: number, sampleQuantities: boolean): Row {
  const quantity = sampleQuantities ? String(((index % 5) + 1) * 10) : '';
  const row: Row = {
    id: newId(),
    code: item.code,
    title: item.title,
    unit: item.unit,
    chapter: item.chapter,
    group: item.group,
    rowKind: item.rowKind,
    pricing: item.pricing,
    unitPrice: item.pricing === 'star' ? '0' : item.unitPrice,
    appendix: item.appendix,
    quantity,
    isPayaKar: false,
    noAdjustment: false,
    branch: item.branch ?? 'abnieh',
  };
  // New rows start with an empty dimension subrow (طول/عرض/ارتفاع) for the user to fill.
  if (!sampleQuantities) row.subrows = [newSubrow()];
  return row;
}

/**
 * Create the 1404 sample project: all 1565 rows with an empty dimension table (quantity is blank).
 * With `withDemoQuantities` the rows get test quantities ((i mod 5) + 1) × 10 (used by the regression test).
 */
export function createSampleProject(items: ItemRow[], withDemoQuantities = false, createdWithVersion = ''): Project {
  const project = createProject('پروژه نمونه ۱۴۰۴ ابنیه', createdWithVersion);
  project.sampleQuantities = withDemoQuantities;
  project.rows = items.map((item, index) => rowFromItem(item, index, withDemoQuantities));
  return project;
}
