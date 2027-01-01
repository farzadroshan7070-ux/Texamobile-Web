import * as Core from './core.ts';
import * as Jalali from './jalali.ts';
import { evalCalc } from './calc.ts';
import { loadCalcState, saveCalcState, clearCalcState } from './calcStorage.ts';

const STORE_KEY = 'texamobile-web-v1';
const ROWS_KEY = 'texamobile-web-rows-v2';
const PKG_KEY = 'texamobile-web-pkgs-v2';
const SETTINGS_KEY = 'texamobile-web-settings-v1';

/** Shown in the header and settings so the user can confirm the loaded version. */
const APP_VERSION = 'v25';

const BRANCHES = [
  { id: 'abnieh', label: 'فهرست بهای ابنیه ۱۴۰۴' },
  { id: 'mechanic', label: 'فهرست بهای تأسیسات مکانیکی ۱۴۰۴' },
  { id: 'barghi', label: 'فهرست بهای تأسیسات برقی ۱۴۰۴' },
] as const;

interface Store {
  projects: Core.Project[];
  activeId: string | null;
}

interface PkgMeta {
  packageId: string;
  baseYear: number;
  branch: string;
  dataVersion: string;
  publishedAt: string;
  source: { name: string; url: string; license: string; trust: string };
  attribution: string;
  chapters: { code: string; title: string }[];
  booklets: { code: string; title: string }[];
  checksum: string;
}

let store: Store = { projects: [], activeId: null };
let rowsByBranch: Record<string, Core.ItemRow[]> = {};
let selectedBranch: string = 'abnieh';
let items: Core.ItemRow[] = [];
let pkgs: PkgMeta[] = [];
let relatedByBranch: Record<string, Map<string, Core.ItemRow[]>> = {};

let view = 'home';
let flash: { kind: 'ok' | 'err'; text: string } | null = null;
let searchQuery = '';
let searchAddTarget = '';
let rowQuery = '';
let rowChapter = '';
let itemCodeQuery = '';
let rowLimit = 60;
let reportKind = 'full';
let reportPreview = '';
let settings: { applyPayaKar: boolean; seenCalcNotice: string } = { applyPayaKar: false, seenCalcNotice: '' };
let healthResults: Core.HealthCheck[] | null = null;

const VIEWS = [
  ['home', 'خانه'],
  ['projects', 'پروژه‌ها'],
  ['contract', 'فرم پیمان'],
  ['rows', 'ریز متره'],
  ['calc', 'ماشین حساب'],
  ['summary', 'خلاصه متره'],
  ['financial', 'برگه مالی'],
  ['statement', 'صورت‌وضعیت'],
  ['adjustment', 'تعدیل'],
  ['reports', 'گزارش‌ها و خروجی'],
  ['settings', 'پشتیبان‌گیری و تنظیمات'],
] as const;

/** Changelog shown in settings. Newest version first. */
const CHANGELOG: { version: string; changes: string[] }[] = [
  {
    version: 'v25',
    changes: [
      'اندازه ماشین حساب گوشی جمع شد تا با ۵ مورد تاریخچه در ۳۹۰×۸۴۴ بدون اسکرول جا شود',
      'راهنمای کوتاه درصد زیر فیلد عبارت',
    ],
  },
  {
    version: 'v24',
    changes: [
      'تاریخچه ماشین حساب، حافظه و لیست جمع اندازه‌ها فقط در همان نشست می‌مانند و با بستن اپ پاک می‌شوند',
      'داده‌های پروژه (ریز متره، صورت‌وضعیت، برگه مالی، تعدیل، پشتیبان و تنظیمات) در localStorage دست‌نخورده می‌مانند',
      'دکمه‌های «پاک کردن تاریخچه» و «ریستارت» به ماشین حساب اضافه شد',
      'ماشین حساب در گوشی (۳۹۰×۸۴۴) بدون اسکرول جا می‌شود',
    ],
  },
  {
    version: 'v23',
    changes: [
      'رفتار درصد در ماشین حساب استاندارد شد: 50+10%=55 و 100−20%=80',
      'درصد بعد از ضرب و تقسیم مثل قبل است: 200×10%=20 و 200÷10%=2000',
      'تست خودکار برای درصد ماشین حساب اضافه شد',
    ],
  },
  {
    version: 'v22',
    changes: [
      'بخش «ماشین حساب» با دو تب: ماشین حساب ساده و جمع اندازه‌ها',
      'دکمه شناور ماشین حساب در صفحه‌های ریز متره و صورت‌وضعیت (پنجره کشویی)',
      'پنجره ماشین حساب با کیبورد گوشی هماهنگ می‌شود و فیلد ورودی بالای پنجره است',
      'لیست جمع اندازه‌ها و تاریخچه در حافظه مرورگر ذخیره می‌شود',
    ],
  },
  {
    version: 'v21',
    changes: [
      'نسخه اپ در سربرگ گزارش به شکل درست (مثل v21) نمایش داده می‌شود',
      'برچسب تجهیز و برچیدن: «۴٪ جمع فصل‌ها با ضرایب» به‌جای «۴٪ جمع کل»',
    ],
  },
  {
    version: 'v20',
    changes: [
      'تست‌های طلایی در CI (اگر شکست بخورد، انتشار متوقف می‌شود)',
      'دکمه «بررسی سلامت اپ» در تنظیمات',
      'نمایش نسخه اپ در گزارش‌های چاپی',
      'دفترچه تغییرات و هشدار تغییرات محاسباتی',
      'ثبت نسخه ساخت در هر پروژه',
      'فایل RULES.md با قوانین غیرقابل تغییر',
    ],
  },
  { version: 'v19', changes: ['خط «جمع کارکرد» در صورت‌وضعیت و گزارش‌ها ضریب‌دار شد'] },
  {
    version: 'v18',
    changes: [
      'ضریب بالاسری در جمع فصل‌ها اعمال شد',
      'خط «ضریب کل» اضافه شد',
      'ضرایب تعریف‌نشده حذف شد',
      'تاریخ شمسی چاپ اصلاح شد',
      'جمع صورت‌وضعیت با جمع کل برآورد یکی شد',
    ],
  },
  { version: 'v17', changes: ['صفر اول هنگام تایپ در خانه‌های عددی پاک می‌شود'] },
  { version: 'v16', changes: ['بعد از خروج از یک خانه، فوکوس روی خانه بعدی می‌ماند و صفحه دوباره رسم نمی‌شود'] },
  {
    version: 'v15',
    changes: [
      'جدول ابعاد در یک ردیف',
      'محاسبه خودکار مقدار',
      'ذخیره زنده بین بخش‌ها',
      'خط جداگانه برای هر ضریب',
      'پنهان‌کردن ردیف‌های صفر',
      'ماسک تاریخ',
      'نمایش شماره نسخه',
    ],
  },
  { version: 'v14', changes: ['حفظ جدول ابعاد برای ردیف‌های افزوده‌شده با کد و مقدار دستی'] },
  {
    version: 'v13',
    changes: [
      'جداکننده هزارگان در خانه‌های عددی',
      'جدول ابعاد و مقدار دستی',
      'گزارش ریز متره بدون بها',
      'جمع ناخالص، ضرایب و تجهیز و برچیدن',
      'اضافه‌بها/کسربهای هر ردیف',
      'کلید تجهیز و برچیدن کارگاه',
    ],
  },
  { version: 'v12', changes: ['سخت‌ترکردن پشتیبان‌گیری و بازیابی روی گوشی'] },
];

/** Calc-logic changes: a temporary banner shows until the user dismisses it. */
const CALC_NOTICES: { version: string; text: string }[] = [
  {
    version: 'v18',
    text: 'این نسخه منطق محاسبه ضرایب را اصلاح کرده. توصیه می‌شود یک بار عددها را با نسخه قبلی مقایسه کنید.',
  },
];

function versionNumber(version: string): number {
  const m = /^v(\d+)$/.exec(String(version ?? '').trim());
  return m ? Number(m[1]) : 0;
}

function activeCalcNotice(): { version: string; text: string } | null {
  const seen = versionNumber(settings.seenCalcNotice);
  let best: { version: string; text: string; num: number } | null = null;
  for (const n of CALC_NOTICES) {
    const num = versionNumber(n.version);
    if (num > seen && (best === null || num > best.num)) best = { ...n, num };
  }
  return best ? { version: best.version, text: best.text } : null;
}

// Simple line icons (24x24, stroke = currentColor).
const TAB_ICONS: Record<string, string> = {
  home: '<path d="M3 11 12 3.5 21 11"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  projects: '<path d="M3 7h6l2 2h10v10H3z"/><path d="M3 7V5h6l2 2"/>',
  contract: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
  rows: '<path d="M3 16.5 16.5 3 21 7.5 7.5 21z"/><path d="M7 12.5l2 2M10 9.5l2 2M13 6.5l2 2"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  summary: '<path d="M17.5 5H7l6 7-6 7h10.5"/>',
  financial: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h4"/>',
  statement: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  adjustment: '<path d="M4 18 10 11l4 3 6-8"/><path d="M15 6h5v5"/>',
  reports: '<rect x="8" y="3" width="11" height="14" rx="1.5"/><path d="M5 7v12.5h11"/><path d="M11 8h5M11 12h5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
};

function tabIcon(key: string): string {
  const path = TAB_ICONS[key] ?? '';
  return `<svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function groupDigits(text: string): string {
  const neg = text.startsWith('-');
  const body = neg ? text.slice(1) : text;
  const [whole, frac] = body.split('.');
  const grouped = (whole || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '−' : '') + grouped + (frac ? '.' + frac : '');
}

/** Format scaled money value with thousands separators. */
function money(value: bigint): string {
  return groupDigits(Core.decText(value));
}

/** Format decimal text (quantity, factor) as-is with grouping of the integer part. */
function numText(text: string): string {
  if (text === '' || text === undefined || text === null) return '۰';
  return groupDigits(String(text));
}

function factorText(value: bigint): string {
  return groupDigits(Core.decText(value));
}

/** Live input formatting: Latin digits with thousands separators, keeps the decimal part and minus sign. */
function formatNumberInput(text: string): string {
  let s = Jalali.normalizeDigits(String(text ?? ''))
    .replace(/[\u066b\u060c]/g, '.')
    .replace(/[\u066c,\s\u00a0]/g, '');
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);
  s = s.replace(/[^0-9.]/g, '');
  const dot = s.indexOf('.');
  if (dot >= 0) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
  if (s === '') return '';
  if (s === '.') return '0.';
  const [whole, frac] = s.split('.');
  // Typing into a field that already shows 0 replaces the leading zero (0 + 1234 -> 1,234).
  const clean = whole.replace(/^0+(?=\d)/, '');
  const grouped = clean.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (negative ? '-' : '') + grouped + (frac !== undefined ? '.' + frac : '');
}

/** HTML value for a numeric field (grouped by comma). */
function numVal(text: unknown): string {
  if (text === undefined || text === null || String(text).trim() === '') return '';
  return esc(formatNumberInput(String(text)));
}

function normalizeDateText(raw: string): string | null {
  const p = Jalali.parse(raw);
  return p ? Jalali.format(p) : null;
}

/** Live date mask for the numeric keypad: 8 digits become 1404/01/01. Only digits and slashes stay. */
function formatDateInput(raw: string): string {
  const digits = Jalali.normalizeDigits(String(raw ?? '')).replace(/[^0-9]/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return digits.slice(0, 4) + '/' + digits.slice(4);
  return digits.slice(0, 4) + '/' + digits.slice(4, 6) + '/' + digits.slice(6);
}

function dimCell(value: string): string {
  if (value === undefined || value === null || String(value).trim() === '') return '—';
  return numText(String(value));
}

function jalaliToday(): string {
  return Jalali.today();
}

function chapterTitle(code: string): string {
  for (const meta of pkgs) {
    const found = meta.chapters.find((c) => c.code === code);
    if (found) return found.title;
  }
  if (code === '41') return 'پیوست ۱ — مصالح پای کار';
  if (code === '42') return 'تجهیز و برچیدن کارگاه';
  if (code === '99') return 'تجهیز و برچیدن کارگاه';
  return 'فصل ' + code;
}

function branchLabel(branch: string): string {
  return BRANCHES.find((b) => b.id === branch)?.label ?? branch;
}

/** Short Persian name for a branch (used in data rows). */
function branchName(branch: string): string {
  return BRANCHES.find((b) => b.id === branch)?.label.replace('فهرست بهای ', '') ?? branch;
}

function chapterBranch(chapter: string): string {
  if (chapter.startsWith('M')) return 'mechanic';
  if (chapter.startsWith('E')) return 'barghi';
  return 'abnieh';
}

function payaKarOn(): boolean {
  return settings.applyPayaKar;
}

function trustLabel(trust: string): string {
  if (trust === 'unofficial') return 'غیررسمی';
  if (trust === 'official') return 'رسمی';
  return trust || 'غیررسمی';
}

function branchOfRow(row: Core.Row): string {
  if (row.branch) return row.branch;
  if (row.chapter.startsWith('M')) return 'mechanic';
  if (row.chapter.startsWith('E')) return 'barghi';
  return 'abnieh';
}

/** Dedup key for rows: branch + code + row kind (the same code exists in different booklets). */
function rowKey(branch: string, code: string, kind: string): string {
  return branch + '|' + code + '|' + kind;
}

function refreshSelectedItems(): void {
  items = rowsByBranch[selectedBranch] ?? [];
}

function allItemsCount(): number {
  return BRANCHES.reduce((n, b) => n + (rowsByBranch[b.id]?.length ?? 0), 0);
}

function activeProject(): Core.Project | null {
  return store.projects.find((p) => p.id === store.activeId) ?? null;
}

function statementCopy(project: Core.Project): Core.Project {
  return { ...project, section: 'statement' };
}

function sectionLabel(section: Core.Project['section']): string {
  if (section === 'estimate') return 'برآورد';
  if (section === 'proposal') return 'پیشنهاد قیمت';
  return 'صورت‌وضعیت';
}

function rowTitleShort(title: string, max = 110): string {
  return title.length > max ? title.slice(0, max) + '…' : title;
}

function saveStore(): boolean {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
    return true;
  } catch {
    flash = { kind: 'err', text: 'ذخیره در حافظه مرورگر انجام نشد (حافظه پر است؟).' };
    return false;
  }
}

function touch(project: Core.Project): void {
  project.updatedAt = new Date().toISOString();
  saveStore();
}

function setFlash(kind: 'ok' | 'err', text: string): void {
  flash = { kind, text };
}

// ---------------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------------

function rowsToItems(rows: unknown[], branch: string): Core.ItemRow[] {
  return rows.map((raw) => {
    const r = raw as [string, string, string, string, string, string, string, number, number];
    return {
      code: String(r[0]),
      title: String(r[1]),
      unit: String(r[2]),
      chapter: Core.chapterKeyFor(branch, String(r[3])),
      group: String(r[4]),
      rowKind: (r[5] as Core.RowKind) || 'base',
      pricing: (r[6] as Core.Pricing) || 'unit',
      unitPrice: String(r[7] ?? 0),
      appendix: Number(r[8]) === 1,
      branch,
    };
  });
}

async function loadData(): Promise<void> {
  let cache: Record<string, unknown[]> = {};
  try {
    const raw = localStorage.getItem(ROWS_KEY);
    if (raw) cache = JSON.parse(raw) ?? {};
  } catch {
    cache = {};
  }
  let rowsChanged = false;
  for (const b of BRANCHES) {
    const cachedRows = cache[b.id];
    if (Array.isArray(cachedRows) && cachedRows.length > 0) {
      rowsByBranch[b.id] = rowsToItems(cachedRows, b.id);
      continue;
    }
    rowsByBranch[b.id] = [];
    try {
      const res = await fetch(`./data/rows-1404.${b.id}.json`);
      if (res.ok) {
        const raw = await res.json();
        cache[b.id] = raw;
        rowsByBranch[b.id] = rowsToItems(raw, b.id);
        rowsChanged = true;
      }
    } catch {
      /* offline first load: no data */
    }
  }
  if (rowsChanged) {
    try {
      localStorage.setItem(ROWS_KEY, JSON.stringify(cache));
    } catch {
      /* ignore quota */
    }
  }
  refreshSelectedItems();
  buildRelatedMap();

  try {
    const cachedPkgs = localStorage.getItem(PKG_KEY);
    if (cachedPkgs) pkgs = JSON.parse(cachedPkgs) as PkgMeta[];
  } catch {
    pkgs = [];
  }
  if (!Array.isArray(pkgs) || pkgs.length === 0) {
    pkgs = [];
    try {
      const catRes = await fetch('./data/catalog.json');
      const cat = catRes.ok ? await catRes.json() : null;
      const entries: any[] = cat?.packages ?? [];
      for (const entry of entries) {
        const file = entry.file ?? `${entry.packageId}.json`;
        const res = await fetch(`./data/${file}`);
        if (!res.ok) continue;
        const rawPkg = await res.json();
        const records: any[] = rawPkg.records ?? [];
        const branch = String(rawPkg.branch ?? entry.branch ?? 'abnieh');
        pkgs.push({
          packageId: rawPkg.packageId ?? entry.packageId ?? '1404.abnieh',
          baseYear: rawPkg.baseYear ?? 1404,
          branch,
          dataVersion: rawPkg.dataVersion ?? '',
          publishedAt: rawPkg.publishedAt ?? '',
          source: rawPkg.source ?? { name: '', url: '', license: '', trust: '' },
          attribution: rawPkg.attribution ?? '',
          chapters: records
            .filter((r) => r.kind === 'chapter')
            .map((r) => ({ code: Core.chapterKeyFor(branch, String(r.attributes?.code ?? '')), title: String(r.attributes?.title ?? '') })),
          booklets: records.filter((r) => r.kind === 'booklet').map((r) => ({ code: String(r.attributes?.code ?? ''), title: String(r.attributes?.title ?? '') })),
          checksum: entry.checksum ?? '',
        });
      }
      if (pkgs.length > 0) {
        try {
          localStorage.setItem(PKG_KEY, JSON.stringify(pkgs));
        } catch {
          /* ignore quota */
        }
      }
    } catch {
      /* ignore */
    }
  }
}

/** Related plus/minus items per base item: codes mentioned in the title, or the same chapter+group as fallback. */
function buildRelatedMap(): void {
  relatedByBranch = {};
  for (const b of BRANCHES) {
    const list = rowsByBranch[b.id] ?? [];
    const bases = list.filter((i) => i.rowKind === 'base' && i.pricing !== 'star');
    const baseCodes = new Set(bases.map((i) => i.code));
    const map = new Map<string, Core.ItemRow[]>();
    const add = (key: string, item: Core.ItemRow) => {
      const arr = map.get(key) ?? [];
      if (!arr.some((x) => x.code === item.code && x.rowKind === item.rowKind)) arr.push(item);
      map.set(key, arr);
    };
    const extras = list.filter((i) => i.rowKind === 'plus' || i.rowKind === 'minus');
    for (const ex of extras) {
      const refs = Core.referencedCodes(ex.title, ex.code).filter((c) => baseCodes.has(c));
      if (refs.length > 0) {
        for (const c of refs) add(c, ex);
      } else {
        for (const base of bases) {
          if (base.chapter === ex.chapter && base.group === ex.group) add(base.code, ex);
        }
      }
    }
    relatedByBranch[b.id] = map;
  }
}

function relatedItemsFor(row: Core.Row): Core.ItemRow[] {
  return relatedByBranch[branchOfRow(row)]?.get(row.code) ?? [];
}

function normalizeStore(parsed: any): Store {
  const projects: Core.Project[] = Array.isArray(parsed?.projects) ? parsed.projects : [];
  projects.forEach((p) => {
    p.coefficients = { ...Core.defaultCoefficients(), ...(p.coefficients ?? {}) };
    p.adjustment = { ...Core.defaultAdjustment(), ...(p.adjustment ?? {}) };
    p.contract = { ...Core.defaultContract(), ...(p.contract ?? {}) };
    p.manualChapterAmounts = p.manualChapterAmounts ?? {};
    p.appendixChapterOverrides = p.appendixChapterOverrides ?? {};
    p.branches = p.branches ?? ['abnieh', 'mechanic', 'barghi'];
    p.statementPercent = p.statementPercent ?? '100';
    p.statementVersions = p.statementVersions ?? [];
    p.createdWithVersion = p.createdWithVersion ?? '';
    for (const r of p.rows ?? []) {
      if (!Array.isArray(r.subrows) || r.subrows.length === 0) r.subrows = [Core.newSubrow()];
      // One row = one item: keep only one dimension line (the first one with data).
      if (r.subrows.length > 1) {
        r.subrows = [r.subrows.find((s) => !Core.isSubrowBlank(s)) ?? r.subrows[0]];
      }
      // Old rows with a typed quantity but empty dimensions stay manual.
      if (r.quantityMode === undefined && String(r.quantity ?? '').trim() !== '' && String(r.quantity) !== '0' && r.subrows.every((s) => Core.isSubrowBlank(s))) {
        r.quantityMode = 'manual';
      }
    }
  });
  const activeId = parsed?.activeId ?? null;
  return { projects, activeId: projects.some((p) => p.id === activeId) ? activeId : null };
}

function loadSettings(): void {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      settings = {
        applyPayaKar: Boolean(parsed?.applyPayaKar),
        seenCalcNotice: typeof parsed?.seenCalcNotice === 'string' ? parsed.seenCalcNotice : '',
      };
    }
  } catch {
    settings = { applyPayaKar: false, seenCalcNotice: '' };
  }
  Core.setApplyPayaKar(settings.applyPayaKar);
}

function saveSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore quota */
  }
  Core.setApplyPayaKar(settings.applyPayaKar);
}

function loadStore(): void {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) store = normalizeStore(JSON.parse(raw));
  } catch {
    store = { projects: [], activeId: null };
  }
  if (store.activeId && !store.projects.some((p) => p.id === store.activeId)) store.activeId = null;
}

// ---------------------------------------------------------------------------
// View: Home
// ---------------------------------------------------------------------------

function projectCard(project: Core.Project): string {
  const totals = Core.bookletsTotals(project);
  const active = project.id === store.activeId;
  return `
    <div class="card" style="${active ? 'border-color:#0f766e;box-shadow:0 0 0 2px #cdeae6' : ''}">
      <div style="display:flex;gap:8px;align-items:start">
        <div style="flex:1;min-width:0">
          <h3>${esc(project.name)} ${active ? '<span class="badge">فعال</span>' : ''}</h3>
          <small>${esc(sectionLabel(project.section))} · ${project.rows.length} ردیف · جمع کل: <span class="num">${money(Core.projectGrandTotal(project))}</span> ریال</small>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="primary small" data-action="open-project" data-id="${esc(project.id)}">${active ? 'ادامه کار' : 'انتخاب و باز کردن'}</button>
        <button class="small" data-action="view" data-view="summary" data-open="${esc(project.id)}">خلاصه</button>
        <button class="danger small" data-action="delete-project" data-id="${esc(project.id)}">حذف</button>
      </div>
    </div>`;
}

function homeView(): string {
  const hasSample = store.projects.some((p) => p.sampleQuantities);
  return `
    <div class="card hero">
      <h1>تکسا موبایل</h1>
      <p>متره، برآورد، صورت‌وضعیت و تعدیل با فهرست‌های ۱۴۰۴: ابنیه، تأسیسات مکانیکی و تأسیسات برقی (${allItemsCount() || 4199} ردیف). بدون نصب و بدون اپل‌آی‌دی.</p>
      <div class="row">
        <button class="hero-btn" data-action="view" data-view="projects">پروژه جدید</button>
        <button class="hero-btn" data-action="load-sample">${hasSample ? 'ساخت دوباره پروژه نمونه ۱۴۰۴' : 'بارگذاری پروژه نمونه ۱۴۰۴'}</button>
      </div>
    </div>

    <div class="card">
      <h2>پروژه‌ها <span class="spacer"></span> <small>${store.projects.length} پروژه</small></h2>
      ${store.projects.length === 0 ? '<p class="muted">هنوز پروژه‌ای نساخته‌ای. دکمه «پروژه جدید» را بزن یا پروژه نمونه ۱۴۰۴ را بارگذاری کن.</p>' : store.projects.map(projectCard).join('')}
    </div>

    <div class="card">
      <h2>راهنمای کوتاه (۴ مرحله)</h2>
      <ol style="margin:0;padding-inline-start:18px">
        <li><strong>پروژه بساز:</strong> از «پروژه‌ها» نام و رشته‌ها را بده، یا پروژه نمونه ۱۴۰۴ را بارگذاری کن.</li>
        <li><strong>ریز متره:</strong> از «ریز متره» رشته را انتخاب کن، کد آیتم را جستجو کن و ردیف را اضافه کن. بعد تعداد، طول، عرض و ارتفاع را پر کن.</li>
        <li><strong>خلاصه و برگه مالی:</strong> جمع فصل‌ها و جمع کل را ببین. در «فرم پیمان» ضرایب را وارد کن.</li>
        <li><strong>صورت‌وضعیت و تعدیل:</strong> در «صورت‌وضعیت» نسخه ذخیره کن و در «تعدیل» دوره‌های کارکرد را بساز.</li>
      </ol>
      <p class="muted" style="font-size:12px;margin-top:8px">محاسبه مصالح پای کار به‌صورت پیش‌فرض غیرفعال است تا از خطا جلوگیری شود. برای فعال‌سازی مطابق تکسا به تنظیمات بروید.</p>
      <p class="muted" style="font-size:12px;margin-top:4px">اگر تغییرات را نمی‌بینید، کش Safari را پاک کنید: Settings → Safari → Advanced → Website Data → حذف داده‌های این سایت → صفحه را دوباره باز کنید.</p>
      <p class="muted" style="font-size:12px;margin-top:4px">نسخه فعلی: ${APP_VERSION}</p>
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Projects
// ---------------------------------------------------------------------------

function projectBranches(project: Core.Project): string[] {
  return project.branches && project.branches.length > 0 ? project.branches : ['abnieh', 'mechanic', 'barghi'];
}

function projectsView(): string {
  const cards = store.projects
    .map((project) => {
      const active = project.id === store.activeId;
      const branches = projectBranches(project);
      const branchChecks = BRANCHES.map((b) => `<label class="check" style="display:inline-flex;align-items:center;gap:5px;margin-inline-end:10px;color:var(--ink);font-size:12px"><input type="checkbox" data-branch-toggle data-id="${esc(project.id)}" data-branch="${b.id}" ${branches.includes(b.id) ? 'checked' : ''} /> ${esc(branchName(b.id))}</label>`).join('');
      const total = Core.projectGrandTotal(project);
      return `
      <div class="card" style="${active ? 'border-color:#0f766e;box-shadow:0 0 0 2px #cdeae6' : ''}">
        <h3>${esc(project.name)} ${active ? '<span class="badge">فعال</span>' : ''}</h3>
        <small>سال پایه ${project.baseYear} · ${project.rows.length} ردیف · جمع کل: <span class="num">${money(total)}</span> ریال</small>
        <div style="margin-top:8px"><small>رشته‌های این پروژه:</small><br />${branchChecks}</div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <button class="primary small" data-action="open-project" data-id="${esc(project.id)}">${active ? 'ادامه کار' : 'انتخاب و باز کردن'}</button>
          <button class="small" data-action="view" data-view="rows" data-open="${esc(project.id)}">ریز متره</button>
          <button class="danger small" data-action="delete-project" data-id="${esc(project.id)}">حذف</button>
        </div>
      </div>`;
    })
    .join('');
  const newBranchChecks = BRANCHES.map((b) => `<label class="check" style="display:inline-flex;align-items:center;gap:5px;margin-inline-end:10px;color:var(--ink);font-size:12px"><input type="checkbox" data-new-branch value="${b.id}" checked /> ${esc(branchName(b.id))}</label>`).join('');
  return `
    <div class="card">
      <h2>پروژه جدید</h2>
      <div class="grid">
        ${field('نام پروژه', `<input id="new-project-name" placeholder="مثلاً پروژه ساختمان الف" />`)}
        ${field('سال پایه', `<input class="num" value="1404" readonly />`)}
      </div>
      <div style="margin-top:8px"><small>رشته‌های فهرست‌بها (می‌توانی بعداً هم عوض کنی):</small><br />${newBranchChecks}</div>
      <div style="margin-top:10px"><button class="primary" data-action="create-project">ساخت پروژه</button></div>
    </div>

    <div class="card">
      <h2>پروژه‌ها <span class="spacer"></span> <small>${store.projects.length} پروژه</small></h2>
      ${cards || '<p class="muted">هنوز پروژه‌ای نساخته‌ای.</p>'}
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Project (contract & coefficients)
// ---------------------------------------------------------------------------

function field(label: string, input: string): string {
  return `<div class="field"><label>${label}</label>${input}</div>`;
}

function projectView(project: Core.Project): string {
  const ct = project.contract;
  const workshop = Core.workshopAmount(project);
  return `
    <div class="card">
      <h2>فرم پیمان</h2>
      <div class="grid">
        ${field('عنوان پیمان', `<input data-project-field="contract.title" value="${esc(ct.title)}" placeholder="عنوان پروژه/پیمان" />`)}
        ${field('شماره پیمان', `<input data-project-field="contract.contractNumber" value="${esc(ct.contractNumber)}" />`)}
        ${field('کارفرما', `<input data-project-field="contract.employer" value="${esc(ct.employer)}" />`)}
        ${field('مشاور', `<input data-project-field="contract.consultant" value="${esc(ct.consultant)}" />`)}
        ${field('پیمانکار', `<input data-project-field="contract.contractor" value="${esc(ct.contractor)}" />`)}
        ${field('مبلغ پیمان (ریال)', `<input class="num" inputmode="decimal" data-project-field="contract.amount" value="${numVal(ct.amount)}" />`)}
        ${field('مدت پیمان (روز)', `<input class="num" inputmode="numeric" data-project-field="contract.durationDays" value="${numVal(ct.durationDays)}" />`)}
        ${field('تاریخ شروع (1404/01/01)', `<input class="num" data-date inputmode="numeric" data-project-field="contract.startDate" value="${esc(ct.startDate)}" placeholder="1404/01/01" />`)}
        ${field('تاریخ خاتمه (1404/12/29)', `<input class="num" data-date inputmode="numeric" data-project-field="contract.endDate" value="${esc(ct.endDate)}" placeholder="1404/12/29" />`)}
        ${field('شرح کوتاه پروژه', `<input data-project-field="details" value="${esc(project.details)}" placeholder="اختیاری" />`)}
      </div>
      <label style="display:flex;align-items:center;gap:8px;margin-top:10px;color:var(--ink);font-size:13px">
        <input type="checkbox" data-project-field="contract.subjectToAdjustment" ${ct.subjectToAdjustment ? 'checked' : ''} />
        مشمول تعدیل
      </label>
      <small>تاریخ‌ها به شکل 1404/01/01 ثابت می‌شوند. تاریخ خاتمه برای قاعده «میانگین پس از خاتمه مجاز» در تعدیل استفاده می‌شود (ADR-0016).</small>
    </div>
    <div class="card">
      <h2>تجهیز و برچیدن کارگاه</h2>
      <label style="display:flex;align-items:center;gap:8px;color:var(--ink);font-size:13px;margin-bottom:8px">
        <input type="checkbox" data-project-field="contract.workshopEnabled" ${ct.workshopEnabled ? 'checked' : ''} />
        <span><strong>تجهیز و برچیدن کارگاه فعال است</strong><br /><small>پیش‌فرض: خاموش. وقتی خاموش است، هیچ مبلغی بابت آن به جمع اضافه نمی‌شود.</small></span>
      </label>
      ${ct.workshopEnabled
        ? `<div class="grid">
            ${field('نحوه محاسبه', `<select data-project-field="contract.workshopMode">
              <option value="percent" ${ct.workshopMode === 'percent' ? 'selected' : ''}>۴ درصد جمع کل (بعد از اعمال همه ضرایب)</option>
              <option value="fixed" ${ct.workshopMode === 'fixed' ? 'selected' : ''}>عدد دلخواه</option>
            </select>`)}
            ${ct.workshopMode === 'fixed'
              ? field('مبلغ دلخواه (ریال)', `<input class="num" inputmode="decimal" data-project-field="contract.workshopAmount" value="${numVal(ct.workshopAmount)}" />`)
              : field('مبلغ ۴ درصد (ریال)', `<input class="num" value="${money(workshop)}" readonly />`)}
          </div>
          <small>مبلغ تجهیز و برچیدن در برگه مالی یک ردیف جداگانه است. در صورت‌وضعیت به نسبت درصد کارکرد اعمال می‌شود.</small>`
        : '<p class="muted" style="font-size:12px;margin:0">خاموش است؛ هیچ مبلغی به جمع اضافه نمی‌شود.</p>'}
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Coefficients (empty by default; entered by hand for each project)
// ---------------------------------------------------------------------------

function coefficientsView(project: Core.Project): string {
  const c = project.coefficients;
  const allEmpty =
    [c.listFactor, c.regionFactor, c.payaKarFactor, c.roundingStep, c.overhead, c.logical]
      .every((v) => !v || String(v).trim() === '');
  const chapterCodes = new Set<string>();
  for (const r of project.rows) chapterCodes.add(r.chapter);
  for (const code of Object.keys(c.chapterFactors)) chapterCodes.add(code);
  for (const code of Object.keys(project.manualChapterAmounts)) chapterCodes.add(code);
  const chaptersInUse = Array.from(chapterCodes)
    .filter((code) => !Core.EquipmentChapter.isEquipment(code))
    .sort();
  const chapterFactorRows = chaptersInUse
    .map((code) => {
      const value = c.chapterFactors[code] ?? '';
      return `<tr>
        <td>${esc(code)} — ${esc(rowTitleShort(chapterTitle(code), 40))}</td>
        <td class="num"><input class="num" data-project-field="coefficients.chapterFactors.${esc(code)}" value="${numVal(value)}" placeholder="خالی" inputmode="decimal" style="width:110px" /></td>
      </tr>`;
    })
    .join('');

  return `
    <div class="card">
      <h2>ضرایب پایه پروژه <span class="spacer"></span><span class="badge">${esc(project.name)}</span></h2>
      <p class="muted" style="font-size:13px">این بخش جدا از فرم پیمان و ریز متره است. همه خانه‌ها خالی شروع می‌شوند و باید برای هر پروژه دستی وارد شوند. ضریب هر پروژه جداگانه ذخیره می‌شود.</p>
      ${allEmpty ? `<div class="alert note" style="margin-bottom:10px">همه ضرایب خالی است. تا وقتی عددی وارد نشود، ضریب‌ها ۱ و ارقام گرد کردن ۳ در نظر گرفته می‌شود${payaKarOn() ? ' و ضریب پای کار در صورت‌وضعیت ۰٫۷۰' : ''}.</div>` : ''}
      <div class="grid cols-3">
        ${field('ضریب پیشنهادی / فهرست', `<input class="num" inputmode="decimal" data-project-field="coefficients.listFactor" value="${numVal(c.listFactor)}" placeholder="دستی وارد کن" />`)}
        ${field('ضریب منطقه‌ای (BR-02)', `<input class="num" inputmode="decimal" data-project-field="coefficients.regionFactor" value="${numVal(c.regionFactor)}" placeholder="دستی وارد کن" />`)}
        ${field('ضریب بالاسری', `<input class="num" inputmode="decimal" data-project-field="coefficients.overhead" value="${numVal(c.overhead)}" placeholder="دستی وارد کن" />`)}
        ${field('ضریب منطقی (اطلاعی)', `<input class="num" inputmode="decimal" data-project-field="coefficients.logical" value="${numVal(c.logical)}" placeholder="دستی وارد کن" />`)}
        ${payaKarOn() ? field('ضریب پای کار (BR-03)', `<input class="num" inputmode="decimal" data-project-field="coefficients.payaKarFactor" value="${numVal(c.payaKarFactor)}" placeholder="پیش‌فرض 0.70" />`) : ''}
        ${field('ارقام اعشار گرد کردن (۰ تا ۱۲)', `<input class="num" data-no-format inputmode="numeric" data-project-field="coefficients.roundingStep" value="${esc(c.roundingStep)}" placeholder="پیش‌فرض 3" />`)}
      </div>
      <p class="muted" style="margin-top:8px;font-size:12px">حاصل‌ضرایب هر فصل = (ضریب فصل یا ضریب پیشنهادی/فهرست) × ضریب منطقه‌ای، گردشده تا ارقام اعشار بالا.${payaKarOn() ? ' پای کار فقط در صورت‌وضعیت اعمال می‌شود (ADR-0017).' : ' محاسبه مصالح پای کار خاموش است.'}</p>
      <h3 style="margin-top:12px">ضریب هر فصل</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>فصل</th><th class="num">ضریب</th></tr></thead>
          <tbody>${chapterFactorRows || '<tr><td colspan="2" class="muted">ردیفی در پروژه نیست.</td></tr>'}</tbody>
        </table>
      </div>
      <small>خالی گذاشتن = ضریب پیشنهادی/فهرست. ردیف‌های «ستاره‌دار» و «فاکتوری» پس از اعمال ضرایب و بدون ضریب به جمع فصل اضافه می‌شوند (مثل Core).</small>
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Rows (ریز متره)
// ---------------------------------------------------------------------------

function filteredItems(): Core.ItemRow[] {
  const q = Jalali.normalizeDigits(searchQuery).trim().toLowerCase();
  const digits = q.replace(/[^0-9]/g, '');
  if (!q) return [];
  const results: Core.ItemRow[] = [];
  for (const item of items) {
    if (digits && item.code.includes(digits)) {
      results.push(item);
    } else if (item.title.toLowerCase().includes(q)) {
      results.push(item);
    } else if (item.code.includes(q)) {
      results.push(item);
    }
    if (results.length >= 40) break;
  }
  return results;
}

function searchResultsHtml(): string {
  const results = filteredItems();
  if (!Jalali.normalizeDigits(searchQuery).trim()) {
    return `<p class="muted" style="font-size:12px">کد یا بخشی از شرح را بنویس (مثلاً 080101 یا بتن). از ${items.length} ردیف «${esc(branchLabel(selectedBranch))}» جستجو می‌شود.</p>`;
  }
  if (results.length === 0) return '<p class="muted">ردیفی پیدا نشد.</p>';
  const project = activeProject();
  const existing = new Set(project?.rows.map((r) => rowKey(branchOfRow(r), r.code, r.rowKind)) ?? []);
  return results
    .map((item) => {
      const added = existing.has(rowKey(item.branch ?? 'abnieh', item.code, item.rowKind));
      const kindBadge = item.rowKind === 'minus' ? '<span class="badge minus">کسربها</span>' : item.rowKind === 'plus' ? '<span class="badge plus">اضافه‌بها</span>' : `<span class="badge">${esc(item.chapter)}</span>`;
      const starBadge = item.pricing === 'star' ? ' <span class="badge star">ستاره‌دار</span>' : '';
      return `<div class="result-row">
        <div class="info">
          <span class="code">${esc(item.code)}</span> ${kindBadge}${starBadge}
          <div class="title">${esc(item.title)}</div>
          <small>${esc(item.unit)} · بهای واحد: <span class="num">${item.pricing === 'star' ? 'بدون بها' : money(Core.dec(item.unitPrice))}</span> ریال</small>
        </div>
        <button class="${added ? '' : 'primary'} small" data-action="add-item" data-code="${esc(item.code)}" data-kind="${esc(item.rowKind)}" ${added ? 'disabled' : ''}>${added ? 'افزوده شد' : 'افزودن'}</button>
      </div>`;
    })
    .join('');
}

function relatedListHtml(row: Core.Row, related: Core.ItemRow[]): string {
  if (related.length === 0) return '';
  const project = activeProject();
  const itemsHtml = related
    .map((item) => {
      const dep = project?.rows.find((r) => r.parentRowId === row.id && r.code === item.code && r.rowKind === item.rowKind);
      const kindBadge = item.rowKind === 'minus' ? '<span class="badge minus">کسربها</span>' : '<span class="badge plus">اضافه‌بها</span>';
      const price = item.pricing === 'star' ? 'بدون بها' : money(Core.dec(item.unitPrice)) + ' ریال';
      return `<label class="related-item">
        <input type="checkbox" data-related-toggle data-parent-id="${esc(row.id)}" data-code="${esc(item.code)}" data-kind="${esc(item.rowKind)}" ${dep ? 'checked' : ''} />
        <span class="rel-body"><span class="code">${esc(item.code)}</span> ${kindBadge}
          <span class="rel-title">${esc(rowTitleShort(item.title, 110))}</span>
          <small>واحد: ${esc(item.unit)} · بهای واحد: <span class="num">${price}</span></small>
        </span>
      </label>`;
    })
    .join('');
  return `<div class="related-box">
    <div class="related-head">اضافه‌بها و کسربهای مرتبط با این آیتم <small>(هیچ‌کدام پیش‌فرض انتخاب نشده؛ هرکدام را خواستی تیک بزن)</small></div>
    ${itemsHtml}
  </div>`;
}

/** One meter row = one table line. Dimensions (length/width/height/count) sit on the same line as quantity. */
function projectRowCard(row: Core.Row): string {
  const project = activeProject();
  if (!project) return '';
  const base = Core.baseAmount(row);
  const sub = row.subrows?.[0] ?? { id: '', count: '', length: '', width: '', height: '' };
  const manual = row.quantityMode === 'manual';
  const kindBadge = row.rowKind === 'minus' ? '<span class="badge minus">کسربها</span>' : row.rowKind === 'plus' ? '<span class="badge plus">اضافه‌بها</span>' : '';
  const starBadge = row.pricing === 'star' ? '<span class="badge star">ستاره‌دار</span>' : '';
  const pkBadge = payaKarOn() && Core.AppendixMatching.isPayaKar(row) ? '<span class="badge payakar">پای کار</span>' : '';
  const parent = row.parentRowId ? project.rows.find((r) => r.id === row.parentRowId) : null;
  const depBadge = row.parentRowId ? `<span class="badge">وابسته به ${esc(parent?.code ?? '')}</span>` : '';
  const shortTitle = rowTitleShort(row.title, 80);
  const fullTitle = row.title.length > shortTitle.length ? `<details class="row-details"><summary>شرح کامل</summary><div>${esc(row.title)}</div></details>` : '';
  const related = row.rowKind === 'base' && !row.parentRowId ? relatedItemsFor(row) : [];
  const dimInput = (field: string, value: string, placeholder: string) =>
    `<input class="num dim${manual ? ' dims-locked' : ''}" inputmode="decimal" data-row-id="${esc(row.id)}" data-subrow-id="${esc(sub.id)}" data-subrow-field="${field}" value="${numVal(value)}" placeholder="${placeholder}" />`;
  return `<tr data-meter-row="${esc(row.id)}">
    <td class="code-cell"><span class="code">${esc(row.code)}</span><br /><small>${esc(row.unit)}</small></td>
    <td class="desc">
      ${kindBadge}${starBadge}${pkBadge}${depBadge}
      <div class="title" title="${esc(row.title)}">${esc(shortTitle)}</div>
      ${fullTitle}
      <div class="meter-flags">
        ${payaKarOn() ? `<label class="check"><input type="checkbox" data-row-id="${esc(row.id)}" data-row-field="isPayaKar" ${row.isPayaKar ? 'checked' : ''} /> پای کار</label>` : ''}
        <label class="check"><input type="checkbox" data-row-id="${esc(row.id)}" data-row-field="noAdjustment" ${row.noAdjustment ? 'checked' : ''} /> فاقد تعدیل</label>
      </div>
    </td>
    <td>${dimInput('length', sub.length, '۱')}</td>
    <td>${dimInput('width', sub.width, '۱')}</td>
    <td>${dimInput('height', sub.height, '۱')}</td>
    <td>${dimInput('count', sub.count, '۱')}</td>
    <td><input class="num qty${manual ? ' manual' : ''}" inputmode="decimal" data-row-id="${esc(row.id)}" data-row-field="quantity" value="${numVal(row.quantity)}" placeholder="—" /></td>
    <td><input class="num price" inputmode="decimal" data-row-id="${esc(row.id)}" data-row-field="unitPrice" value="${numVal(row.unitPrice)}" /></td>
    <td class="num row-amount">${money(base)}</td>
    <td><button class="danger small" data-action="remove-row" data-id="${esc(row.id)}">حذف</button></td>
  </tr>${related.length > 0 ? `<tr class="related-tr"><td colspan="10">${relatedListHtml(row, related)}</td></tr>` : ''}`;
}

function filteredProjectRows(project: Core.Project): Core.Row[] {
  const q = rowQuery.trim().toLowerCase();
  const qDigits = Jalali.normalizeDigits(rowQuery).replace(/[^0-9]/g, '');
  return project.rows.filter((r) => {
    if (rowChapter && r.chapter !== rowChapter) return false;
    if (!q) return true;
    if (qDigits && r.code.includes(qDigits)) return true;
    return r.title.toLowerCase().includes(q) || r.code.includes(q);
  });
}

function projectRowsListHtml(project: Core.Project): string {
  const filtered = filteredProjectRows(project);
  const shown = filtered.slice(0, rowLimit);
  const table = `<div class="table-wrap"><table class="meter-table">
    <thead><tr>
      <th>کد</th><th>شرح</th>
      <th class="num">طول</th><th class="num">عرض</th><th class="num">ارتفاع (عمق)</th><th class="num">تعداد</th>
      <th class="num">مقدار</th><th class="num">بهای واحد (ریال)</th><th class="num">مبلغ (ریال)</th><th></th>
    </tr></thead>
    <tbody>${shown.map(projectRowCard).join('')}</tbody>
  </table></div>`;
  return `${table}${
    filtered.length > shown.length
      ? `<div style="text-align:center;margin-top:8px"><button data-action="show-more-rows">نمایش ${Math.min(60, filtered.length - shown.length)} ردیف بیشتر (از ${filtered.length})</button></div>`
      : ''
  }`;
}

function itemLookupHtml(): string {
  const project = activeProject();
  const q = Core.ItemCode.normalize(itemCodeQuery).replace(/\s+/g, '');
  if (!q) {
    return '<p class="muted" style="font-size:12px">شماره آیتم را وارد کن (مثلاً 080101). شرح، واحد و بهای واحد آیتم همین‌جا نمایش داده می‌شود.</p>';
  }
  const digits = q.replace(/[^0-9]/g, '');
  let matches = items.filter((i) => i.code === q);
  if (matches.length === 0 && digits) matches = items.filter((i) => i.code.replace(/[^0-9]/g, '') === digits);
  if (matches.length === 0) {
    const starts = digits ? items.filter((i) => i.code.replace(/[^0-9]/g, '').startsWith(digits)).slice(0, 5) : [];
    return `<p class="muted" style="font-size:13px">آیتمی با شماره «${esc(q)}» پیدا نشد.</p>${
      starts.length ? `<small>شماره‌های نزدیک: ${starts.map((i) => `<span class="num">${esc(i.code)}</span>`).join(' · ')}</small>` : ''
    }`;
  }
  const existing = new Set(project?.rows.map((r) => rowKey(branchOfRow(r), r.code, r.rowKind)) ?? []);
  return matches
    .map((item) => {
      const added = existing.has(rowKey(item.branch ?? 'abnieh', item.code, item.rowKind));
      const kindBadge = item.rowKind === 'minus' ? '<span class="badge minus">کسربها</span>' : item.rowKind === 'plus' ? '<span class="badge plus">اضافه‌بها</span>' : '';
      const starBadge = item.pricing === 'star' ? '<span class="badge star">ستاره‌دار</span>' : '';
      const priceText = item.pricing === 'star' ? 'بدون بها' : money(Core.dec(item.unitPrice)) + ' ریال';
      return `<div class="result-row lookup-item" style="align-items:flex-start">
        <div class="info">
          <span class="code">${esc(item.code)}</span> ${kindBadge}${starBadge}
          <div class="title" style="color:var(--ink);display:block;-webkit-line-clamp:unset">${esc(item.title)}</div>
          <small>فصل ${esc(item.chapter)} — ${esc(rowTitleShort(chapterTitle(item.chapter), 40))} · واحد: ${esc(item.unit)} · بهای واحد: <span class="num">${priceText}</span></small>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;min-width:140px">
          ${
            added
              ? '<span class="badge">در پروژه هست</span>'
              : `<label>مقدار (${esc(item.unit || 'واحد')})</label>
                 <input class="num" data-lookup-qty inputmode="decimal" placeholder="مثلاً 12.5" />
                 <button class="primary small" data-action="add-by-code" data-code="${esc(item.code)}" data-kind="${esc(item.rowKind)}">افزودن به صورت‌وضعیت</button>`
          }
        </div>
      </div>`;
    })
    .join('');
}

function rowsView(project: Core.Project): string {
  const allowed = projectBranches(project);
  if (!allowed.includes(selectedBranch)) {
    selectedBranch = allowed[0] ?? 'abnieh';
    refreshSelectedItems();
  }
  const shownBranches = BRANCHES.filter((b) => allowed.includes(b.id));
  const chaptersInUse = Array.from(new Set(project.rows.map((r) => r.chapter))).sort();
  const baseTotal = Core.sum(project.rows.map((r) => Core.baseAmount(r)));
  const resultsHtml = searchResultsHtml();
  return `
    <div class="card">
      <h2>انتخاب فهرست بها و افزودن آیتم</h2>
      <div class="grid">
        <div>${field('فهرست بها', `<select id="price-list">${shownBranches.map((b) => `<option value="${b.id}" ${b.id === selectedBranch ? 'selected' : ''}>${esc(b.label)} (${(rowsByBranch[b.id]?.length ?? 0).toLocaleString('fa-IR')} ردیف)</option>`).join('')}</select>`)}</div>
        <div>${field('شماره آیتم', `<input id="item-code" class="num" data-code value="${esc(itemCodeQuery)}" placeholder="مثلاً 080101" inputmode="numeric" autocomplete="off" />`)}</div>
      </div>
      <div id="item-lookup-result" style="margin-top:8px">${itemLookupHtml()}</div>
      <small>شماره آیتم را بنویس؛ شرح، واحد و بهای واحد همان آیتم بالا می‌آید. مقدار را وارد کن و «افزودن به صورت‌وضعیت» را بزن. سه فهرست ۱۴۰۴ بارگذاری شده است: ابنیه، تأسیسات مکانیکی و تأسیسات برقی. فهرست را از خانه بالا عوض کن.</small>
    </div>

    <div class="card">
      <h2>جستجو و افزودن ردیف از ${esc(branchLabel(selectedBranch))}</h2>
      <input id="item-search" placeholder="جستجو در ${items.length} ردیف: کد یا شرح (مثلاً 080101 یا بتن)" value="${esc(searchQuery)}" autocomplete="off" />
      <div id="search-results" style="margin-top:8px">${resultsHtml}</div>
    </div>

    <div class="card">
      <h2>ردیف‌های پروژه <span class="spacer"></span> <small>${project.rows.length} ردیف · جمع پایه: <span class="num">${money(baseTotal)}</span> ریال</small></h2>
      <div class="grid">
        <div>${field('فیلتر فصل', `<select id="row-chapter"><option value="">همه فصل‌ها</option>${chaptersInUse.map((c) => `<option value="${esc(c)}" ${c === rowChapter ? 'selected' : ''}>${esc(c)} — ${esc(rowTitleShort(chapterTitle(c), 30))}</option>`).join('')}</select>`)}</div>
        <div>${field('جستجو در ردیف‌های پروژه', `<input id="row-query" value="${esc(rowQuery)}" placeholder="کد یا شرح" autocomplete="off" />`)}</div>
      </div>
      ${project.rows.length === 0 ? '<p class="muted">هنوز ردیفی نداری. از جستجوی بالا ردیف اضافه کن، یا از «خانه» پروژه نمونه ۱۴۰۴ را بارگذاری کن.</p>' : ''}
      <div id="row-list" style="margin-top:10px">${projectRowsListHtml(project)}</div>
    </div>

    <div class="card">
      <h2>افزودن ردیف دستی (آیتم ستاره‌دار / فاکتوری)</h2>
      <div class="grid">
        ${field('کد (رقم و خط تیره)', `<input id="custom-code" class="num" data-code placeholder="مثلاً 50-205" inputmode="numeric" />`)}
        ${field('واحد', `<input id="custom-unit" placeholder="مترمربع، مقطوع، …" />`)}
        ${field('شرح', `<input id="custom-title" placeholder="شرح آیتم" style="grid-column:1/-1" />`)}
        ${field('نوع قیمت', `<select id="custom-pricing"><option value="unit">عادی (واحد)</option><option value="star">ستاره‌دار (بدون بها)</option><option value="factorial">فاکتوری</option></select>`)}
        ${field('نوع ردیف', `<select id="custom-kind"><option value="base">پایه</option><option value="plus">اضافه‌بها</option><option value="minus">کسربها</option></select>`)}
        ${field('بهای واحد (ریال)', `<input id="custom-price" class="num" inputmode="decimal" value="0" />`)}
        ${field('مقدار', `<input id="custom-qty" class="num" inputmode="decimal" value="0" />`)}
      </div>
      ${payaKarOn() ? `<label class="check" style="display:flex;align-items:center;gap:6px;margin:10px 0;color:var(--ink);font-size:13px">
        <input type="checkbox" id="custom-payakar" /> آیتم پای کار (ضریب کاهش در صورت‌وضعیت، تعدیل با شاخص فصل مقصد)
      </label>` : ''}
      <button class="primary" data-action="add-custom">افزودن ردیف دستی</button>
      <small>کد باید رقم و خط تیره باشد، دست‌کم دو رقم، بدون خط تیره در ابتدا/انتها (BR-07). فصل = دو رقم اول کد.</small>
    </div>

    <div class="card">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="primary" data-action="confirm-rows">تایید و محاسبه</button>
        <button data-action="go-financial">رفتن به برگه مالی</button>
      </div>
      <small style="display:block;margin-top:6px">با «تایید و محاسبه» مقدار همه ردیف‌ها ذخیره و جمع‌ها به‌روز می‌شود. اگر ردیفی مقدار یا ابعاد نداشته باشد، پیام هشدار می‌آید.</small>
    </div>`;
}

// ---------------------------------------------------------------------------
// Shared report sections
// ---------------------------------------------------------------------------

function chaptersTable(project: Core.Project): string {
  const all = Core.chapterTotals(project);
  const isStatement = payaKarOn() && project.section === 'statement';
  // Hide chapters whose amounts are all zero (they do not change any total).
  const chapters = all.filter(
    (c) => !(c.final === 0n && c.normal === 0n && c.plus === 0n && c.minus === 0n && c.star === 0n && c.factorial === 0n && c.payaKar === 0n)
  );
  if (chapters.length === 0) return '<p class="muted" style="font-size:12px">هنوز ردیفی با مقدار در پروژه نیست.</p>';
  // Hide zero columns.
  const hasPlus = chapters.some((c) => c.plus !== 0n);
  const hasMinus = chapters.some((c) => c.minus !== 0n);
  const hasPayaKar = isStatement && chapters.some((c) => c.payaKar !== 0n);
  const hasStar = chapters.some((c) => c.star !== 0n);
  const hasFactorial = chapters.some((c) => c.factorial !== 0n);
  const rows = chapters
    .map((c) => {
      const factor = Core.factorFor(project.coefficients, c.chapter, 'unit');
      return `<tr>
        <td>${esc(c.chapter)}</td>
        <td>${esc(rowTitleShort(chapterTitle(c.chapter), 48))}</td>
        <td class="num">${money(c.normal)}</td>
        ${hasPlus ? `<td class="num">${money(c.plus)}</td>` : ''}
        ${hasMinus ? `<td class="num">${money(c.minus)}</td>` : ''}
        ${hasPayaKar ? `<td class="num">${money(c.payaKar)}</td>` : ''}
        ${hasStar ? `<td class="num">${money(c.star)}</td>` : ''}
        ${hasFactorial ? `<td class="num">${money(c.factorial)}</td>` : ''}
        <td class="num">${factorText(factor)}</td>
        <td class="num">${money(c.final)}</td>
      </tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table>
    <thead><tr>
      <th>فصل</th><th>عنوان</th><th class="num">عادی</th>
      ${hasPlus ? '<th class="num">اضافه‌بها</th>' : ''}${hasMinus ? '<th class="num">کسربها</th>' : ''}
      ${hasPayaKar ? '<th class="num">پای کار</th>' : ''}${hasStar ? '<th class="num">ستاره‌دار</th>' : ''}${hasFactorial ? '<th class="num">فاکتوری</th>' : ''}
      <th class="num">ضریب</th><th class="num">جمع فصل (ریال)</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function branchTotalsHtml(project: Core.Project): string {
  const chapters = Core.chapterTotals(project);
  const rows = project.rows;
  const branches = BRANCHES.map((b) => {
    const branchRows = rows.filter((r) => branchOfRow(r) === b.id);
    const branchChapters = chapters.filter((c) => chapterBranch(c.chapter) === b.id);
    return {
      id: b.id,
      count: branchRows.length,
      normal: Core.sum(branchChapters.map((c) => c.normal)),
      plus: Core.sum(branchChapters.map((c) => c.plus)),
      minus: Core.sum(branchChapters.map((c) => c.minus)),
      star: Core.sum(branchChapters.map((c) => c.star)),
      factorial: Core.sum(branchChapters.map((c) => c.factorial)),
      total: Core.sum(branchChapters.map((c) => c.final)),
      hasManual: Object.keys(project.manualChapterAmounts).some((k) => chapterBranch(k) === b.id && String(project.manualChapterAmounts[k] ?? '').trim() !== ''),
    };
  }).filter((b) => b.count > 0 || b.hasManual || b.total !== 0n || b.normal !== 0n || b.plus !== 0n || b.minus !== 0n || b.star !== 0n || b.factorial !== 0n);
  if (branches.length === 0) return '<p class="muted" style="font-size:12px">هنوز ردیفی در پروژه نیست.</p>';
  const hasPlus = branches.some((b) => b.plus !== 0n);
  const hasMinus = branches.some((b) => b.minus !== 0n);
  const hasStar = branches.some((b) => b.star !== 0n);
  const hasFactorial = branches.some((b) => b.factorial !== 0n);
  const body = branches
    .map(
      (b) => `<tr>
      <td>${esc(branchName(b.id))}</td>
      <td class="num">${b.count}</td>
      <td class="num">${money(b.normal)}</td>
      ${hasPlus ? `<td class="num">${money(b.plus)}</td>` : ''}
      ${hasMinus ? `<td class="num">${money(b.minus)}</td>` : ''}
      ${hasStar ? `<td class="num">${money(b.star)}</td>` : ''}
      ${hasFactorial ? `<td class="num">${money(b.factorial)}</td>` : ''}
      <td class="num"><strong>${money(b.total)}</strong></td>
    </tr>`
    )
    .join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>رشته</th><th class="num">ردیف</th><th class="num">عادی</th>${hasPlus ? '<th class="num">اضافه‌بها</th>' : ''}${hasMinus ? '<th class="num">کسربها</th>' : ''}${hasStar ? '<th class="num">ستاره‌دار</th>' : ''}${hasFactorial ? '<th class="num">فاکتوری</th>' : ''}<th class="num">جمع فصل‌ها (ریال)</th></tr></thead>
    <tbody>${body}</tbody>
  </table></div>`;
}

/** Estimate view of the project: payaKar is never applied here. */
function estimateCopy(project: Core.Project): Core.Project {
  return { ...project, section: 'estimate' };
}

function summaryView(project: Core.Project): string {
  const est = estimateCopy(project);
  const chapters = Core.chapterTotals(est);
  const totals = Core.bookletsTotals(est);
  const chaptersTotal = Core.sum(chapters.map((c) => c.final));
  return `
    <div class="card">
      <h2>خلاصه متره <span class="spacer"></span> <span class="badge">${esc(project.name)}</span></h2>
      <p class="muted" style="font-size:13px">جمع فصل‌ها به تفکیک رشته. ردیف‌های پیوست ۱ (کد ۴۱) به فصل مقصد خود منتقل می‌شوند (ADR-0015) و فصل‌های ۴۲ و ۹۹ جدا از جمع فصل‌ها هستند.</p>
      ${branchTotalsHtml(est)}
    </div>
    ${chapters.length > 0 ? `<div class="card">
      <h2>جمع فصل‌ها</h2>
      ${chaptersTable(est)}
    </div>` : ''}
    <div class="card">
      <h2>جمع‌های کلی خلاصه متره</h2>
      ${chaptersTotal !== 0n ? `<div class="total-line"><span>جمع فصل‌ها (${chapters.length} فصل)</span><span class="num">${money(chaptersTotal)}</span></div>` : ''}
      ${totals.equipmentTotal !== 0n ? `<div class="total-line"><span>تجهیز و برچیدن (فصل ۴۲/۹۹، جدا از جمع فصل‌ها)</span><span class="num">${money(totals.equipmentTotal)}</span></div>` : ''}
      ${totals.workshopTotal !== 0n ? `<div class="total-line"><span>تجهیز و برچیدن کارگاه</span><span class="num">${money(totals.workshopTotal)}</span></div>` : ''}
      <div class="total-line grand"><span>جمع کل خلاصه متره</span><span class="num">${money(totals.grandTotal)}</span></div>
      <div style="margin-top:10px"><button class="primary" data-action="view" data-view="financial">رفتن به برگه مالی</button></div>
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Financial sheet
// ---------------------------------------------------------------------------

/** One line per defined coefficient: name and value. Undefined coefficients are not shown. */
function coefficientsLinesHtml(project: Core.Project): string {
  const c = project.coefficients;
  const lines: [string, string][] = [];
  const defined = (value: string | undefined) => value !== undefined && value !== null && String(value).trim() !== '';
  // Undefined coefficients are left out of reports.
  const add = (label: string, value: string | undefined) => {
    if (defined(value)) lines.push([label, formatNumberInput(String(value))]);
  };
  add('ضریب منطقه (BR-02)', c.regionFactor);
  add('ضریب بالاسری', c.overhead);
  add('ضریب پیشنهادی / فهرست', c.listFactor);
  add('ضریب منطقی', c.logical);
  if (payaKarOn()) lines.push(['ضریب پای کار (BR-03)', defined(c.payaKarFactor) ? formatNumberInput(String(c.payaKarFactor)) : '0.70 (پیش‌فرض)']);
  // One line for the factor of each chapter used in the project.
  const chapterSet = new Set<string>();
  for (const r of project.rows) {
    const ch = Core.AppendixMatching.chapterFor(r, project.appendixChapterOverrides);
    if (!Core.EquipmentChapter.isEquipment(ch)) chapterSet.add(ch);
  }
  for (const k of Object.keys(c.chapterFactors ?? {})) if (defined(c.chapterFactors[k])) chapterSet.add(k);
  for (const k of Array.from(chapterSet).sort()) {
    add(`ضریب فصل ${k} — ${rowTitleShort(chapterTitle(k), 28)}`, c.chapterFactors[k]);
  }
  // One line for the factor of each pricing type used in the project.
  const typeSet = new Set<string>();
  for (const r of project.rows) typeSet.add(r.pricing);
  for (const k of Object.keys(c.itemTypeFactors ?? {})) if (defined(c.itemTypeFactors[k])) typeSet.add(k);
  for (const k of Array.from(typeSet).sort()) {
    const name = k === 'unit' ? 'عادی' : k === 'star' ? 'ستاره‌دار' : k === 'factorial' ? 'فاکتوری' : k;
    add(`ضریب نوع آیتم (${name})`, c.itemTypeFactors[k]);
  }
  if (project.contract.workshopEnabled) {
    lines.push(['ضریب تجهیز و برچیدن کارگاه', project.contract.workshopMode === 'percent' ? '4% (0.04)' : 'مبلغ دلخواه']);
  }
  if (lines.length === 0) lines.push(['همه ضرایب خالی است (پیش‌فرض ۱)', '—']);
  lines.push(['ضریب کل (حاصل‌ضرب همه ضرایب)', formatNumberInput(Core.decText(Core.totalFactor(c)))]);
  return lines
    .map(([label, value]) => `<div class="total-line"><span>${esc(label)}</span><span class="num">${esc(value)}</span></div>`)
    .join('');
}

function financialView(project: Core.Project): string {
  const est = estimateCopy(project);
  const chapters = Core.chapterTotals(est);
  const totals = Core.bookletsTotals(est);
  const chaptersTotal = Core.sum(chapters.map((c) => c.final));
  const gross = Core.grossTotal(est);
  return `
    <div class="card">
      <h2>برگه مالی <span class="spacer"></span> <span class="badge">${esc(project.name)}</span></h2>
      <div class="grid" style="margin-bottom:10px">
        <div>${field('نام پروژه', `<input data-project-field="name" value="${esc(project.name)}" />`)}</div>
        <div class="field"><label>جمع کل چند رشته‌ای (ریال)</label><div class="total-line grand" style="border:0;padding:6px 0"><span class="num">${money(totals.grandTotal)}</span></div></div>
      </div>
      ${chaptersTotal !== 0n ? `<div class="total-line"><span>جمع فصل‌ها (${chapters.length} فصل)</span><span class="num">${money(chaptersTotal)}</span></div>` : ''}
      ${totals.equipmentTotal !== 0n ? `<div class="total-line"><span>فصل‌های ۴۲/۹۹ فهرست (جدا از جمع فصل‌ها)</span><span class="num">${money(totals.equipmentTotal)}</span></div>` : ''}
      ${totals.adjustmentNet !== 0n ? `<div class="total-line"><span>تعدیل خالص (خطوط دستی)</span><span class="num">${money(totals.adjustmentNet)}</span></div>` : ''}
      ${gross !== 0n ? `<div class="total-line"><span>جمع ناخالص (بدون اعمال ضرایب)</span><span class="num">${money(gross)}</span></div>` : ''}
      ${project.contract.workshopEnabled && totals.workshopTotal !== 0n ? `<div class="total-line"><span>تجهیز و برچیدن کارگاه${project.contract.workshopMode === 'percent' ? ' (۴٪ جمع فصل‌ها با ضرایب)' : ''}</span><span class="num">${money(totals.workshopTotal)}</span></div>` : ''}
      <div class="total-line grand"><span>جمع کل (با اعمال همه ضرایب)</span><span class="num">${money(totals.grandTotal)}</span></div>
      <div class="alert note" style="margin-top:10px">در برگه مالی، ضریب منطقه‌ای و ضریب‌های فصل اعمال می‌شود و ردیف‌های پای کار با بهای کامل حساب می‌شوند. محاسبه مصالح پای کار ${payaKarOn() ? 'روشن است و در صورت‌وضعیت اعمال می‌شود.' : 'خاموش است.'}</div>
      <div style="margin-top:10px"><button class="primary" data-action="view" data-view="reports" data-report="financial">چاپ / خروجی PDF برگه مالی</button></div>
    </div>
    <div class="card">
      <h2>ضرایب پروژه</h2>
      ${coefficientsLinesHtml(est)}
    </div>
    <div class="card">
      <h2>جمع کل به تفکیک رشته</h2>
      ${branchTotalsHtml(est)}
    </div>
    <div class="card">
      <h2>یادآوری مقدارها</h2>
      <p class="muted" style="font-size:13px;margin:0">مقدار هر ردیف از جدول ابعاد «ریز متره» (طول × عرض × ارتفاع × تعداد) یا از خانه مقدار دستی حساب می‌شود. تا وقتی مقداری وارد نکنی، مبلغ آن ردیف صفر است.</p>
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Statement (صورت‌وضعیت)
// ---------------------------------------------------------------------------

function statementView(project: Core.Project): string {
  const st = statementCopy(project);
  const adj = project.adjustment;
  const endDate = project.contract.endDate;
  const factor = adj.enabled ? Core.adjustmentFactor(adj, endDate) : Core.ONE;
  const pctText = Core.decText(Core.statementPercentValue(project));
  const scale = (value: bigint) => Core.statementPercentAmount(project, value);
  const total = scale(Core.statementGrandTotal(st));
  const totalsSt = Core.bookletsTotals(st);
  const stChapters = Core.chapterTotals(st);
  const workTotal = scale(
    Core.sum(stChapters.map((c) => (c.isManual ? c.final : Core.mul(c.normal + c.plus + c.minus, Core.factorFor(st.coefficients, c.chapter, 'unit')) + c.payaKarFull + c.star + c.factorial))) +
      totalsSt.equipmentTotal
  );
  const payaKarFactor = Core.dec(st.coefficients.payaKarFactor || '0.70');
  const payaKarAmount = scale(Core.sum(stChapters.map((c) => c.payaKar)));
  const workshop = Core.workshopAmount(st);
  const versions = project.statementVersions ?? [];
  const versionRows = versions
    .map((v) => `<tr>
      <td>${esc(v.title)}</td>
      <td>${v.role === 'consultant' ? 'مشاور' : 'پیمانکار'}</td>
      <td class="num">${esc(v.percent)}٪</td>
      <td class="num">${money(Core.dec(v.amount || '0'))}</td>
      <td class="num">${esc(v.date)}</td>
      <td><button class="danger small" data-action="remove-statement-version" data-id="${esc(v.id)}">حذف</button></td>
    </tr>`)
    .join('');

  return `
    <div class="card">
      <h2>صورت‌وضعیت <span class="spacer"></span> <span class="badge">${esc(project.name)}</span></h2>
      <p class="muted" style="font-size:13px">این صفحه همیشه با بخش «صورت‌وضعیت» حساب می‌کند. ردیف‌های پیوست ۱ در فصل مقصد جمع می‌شوند (ADR-0015).</p>
      <div class="grid" style="margin-bottom:8px">
        ${field('درصد کارکرد صورت‌وضعیت', `<input id="stmt-work-percent" class="num" inputmode="decimal" data-project-field="statementPercent" value="${numVal(project.statementPercent ?? '100')}" />`)}
      </div>
      ${workTotal !== 0n ? `<div class="total-line"><span>جمع کارکرد با تعدیل (قبل از کاهش پای کار، به نسبت ${esc(pctText)}٪)</span><span class="num">${money(workTotal)}</span></div>` : ''}
      ${payaKarOn()
        ? (payaKarAmount !== 0n ? `<div class="total-line"><span>ردیف‌های پای کار با ضریب ${factorText(payaKarFactor)}</span><span class="num">${money(payaKarAmount)}</span></div>` : '')
        : '<div class="alert note" style="margin-top:6px">محاسبه مصالح پای کار خاموش است؛ صورت‌وضعیت برابر برآورد است (بدون کسر پای کار).</div>'}
      ${project.contract.workshopEnabled && workshop !== 0n ? `<div class="total-line"><span>تجهیز و برچیدن کارگاه (به نسبت کارکرد ${esc(pctText)}٪)</span><span class="num">${money(scale(workshop))}</span></div>` : ''}
      <div class="total-line grand"><span>جمع صورت‌وضعیت</span><span class="num">${money(total)}</span></div>
      <div class="total-line"><span>ضریب تعدیل فعلی</span><span class="num">${factorText(factor)}</span></div>
      ${!adj.enabled ? '<div class="alert note" style="margin-top:8px">تعدیل خاموش است؛ ضریب تعدیل هر ردیف ۱ است. برای تنظیم تعدیل به بخش «تعدیل» برو.</div>' : ''}
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="primary" data-action="view" data-view="adjustment">رفتن به تعدیل</button>
        <button data-action="view" data-view="reports" data-report="statement">چاپ / خروجی PDF صورت‌وضعیت</button>
      </div>
    </div>

    <div class="card">
      <h2>ضرایب صورت‌وضعیت</h2>
      ${coefficientsLinesHtml(st)}
    </div>

    <div class="card">
      <h2>ذخیره نسخه صورت‌وضعیت (پیمانکار / مشاور)</h2>
      <div class="grid cols-3">
        ${field('عنوان نسخه', `<input id="stmt-version-title" placeholder="مثلاً صورت‌وضعیت ۱" />`)}
        ${field('نقش', `<select id="stmt-version-role"><option value="contractor">پیمانکار</option><option value="consultant">مشاور</option></select>`)}
        ${field('درصد کارکرد', `<input id="stmt-percent" class="num" inputmode="decimal" value="100" />`)}
      </div>
      <div style="margin-top:10px"><button class="primary" data-action="save-statement-version">ذخیره نسخه صورت‌وضعیت</button></div>
      <div class="table-wrap" style="margin-top:10px">
        <table>
          <thead><tr><th>عنوان</th><th>نقش</th><th class="num">درصد</th><th class="num">مبلغ (ریال)</th><th class="num">تاریخ</th><th></th></tr></thead>
          <tbody>${versionRows || '<tr><td colspan="6" class="muted">هنوز نسخه‌ای ذخیره نشده است.</td></tr>'}</tbody>
        </table>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Adjustment (تعدیل — بخش مستقل)
// ---------------------------------------------------------------------------

function adjustmentView(project: Core.Project): string {
  const st = statementCopy(project);
  const adj = project.adjustment;
  const endDate = project.contract.endDate;
  const factor = adj.enabled ? Core.adjustmentFactor(adj, endDate) : Core.ONE;
  const base = Core.statementGrandTotal(st);
  const workBase = adj.enabled ? Core.statementWorkBase(project) : base;
  const lines = adj.enabled ? Core.periodLines(workBase, adj, endDate) : [];

  const periodRows = adj.periods
    .map((p, index) => {
      const days = Core.periodDays(p);
      return `<tr>
        <td><input class="num" data-date data-period-index="${index}" data-period-field="fromDate" value="${esc(p.fromDate)}" placeholder="1404/01/01" inputmode="numeric" style="width:105px" /></td>
        <td><input class="num" data-date data-period-index="${index}" data-period-field="toDate" value="${esc(p.toDate)}" placeholder="1404/03/31" inputmode="numeric" style="width:105px" /></td>
        <td class="num"><input class="num" data-period-index="${index}" data-period-field="indexValue" value="${numVal(p.indexValue)}" inputmode="decimal" style="width:80px" /></td>
        <td class="num"><input class="num" data-period-index="${index}" data-period-field="coefficient" value="${numVal(p.coefficient)}" inputmode="decimal" style="width:65px" /></td>
        <td class="num">${days || '—'}</td>
        <td><button class="danger small" data-action="remove-period" data-index="${index}">حذف</button></td>
      </tr>`;
    })
    .join('');

  const lineRows = lines
    .map((line) => `<tr>
      <td>${esc(line.label)}</td>
      <td class="num">${line.days}</td>
      <td class="num">${factorText(line.share)}</td>
      <td class="num">${factorText(line.indexValue)}</td>
      <td class="num">${factorText(line.coefficient)}</td>
      <td class="num">${money(line.workAmount)}</td>
      <td class="num">${money(line.adjustmentAmount)}</td>
    </tr>`)
    .join('');

  return `
    <div class="card">
      <h2>تعدیل <span class="spacer"></span> <span class="badge">${esc(project.name)}</span></h2>
      <p class="muted" style="font-size:13px">تعدیل بخش مستقل است و جدا از صورت‌وضعیت ذخیره می‌شود. مبنای کارکرد: ${money(base)} ریال. اعمال شاخص فصل مقصد روی ردیف‌های پای کار ${payaKarOn() ? 'فعال است' : 'غیرفعال است (کلید مصالح پای کار خاموش است)'}.</p>
      <label class="check" style="display:flex;align-items:center;gap:8px;margin-bottom:10px;color:var(--ink);font-size:13px">
        <input type="checkbox" data-adjustment-field="enabled" ${adj.enabled ? 'checked' : ''} /> تعدیل فعال است
      </label>
      <div class="grid cols-3">
        ${field('شاخص دوره مبنا (baseIndex)', `<input class="num" inputmode="decimal" data-adjustment-field="baseIndex" value="${numVal(adj.baseIndex)}" />`)}
        ${field('ضریب پیمان (بدون دوره)', `<input class="num" inputmode="decimal" data-adjustment-field="contractCoefficient" value="${numVal(adj.contractCoefficient)}" />`)}
        ${field('شاخص علی‌الحساب (BR-23)', `<input class="num" inputmode="decimal" data-adjustment-field="interimIndex" value="${numVal(adj.interimIndex)}" />`)}
        ${field('میانگین پس از خاتمه (BR-24)', `<input class="num" inputmode="decimal" data-adjustment-field="postCompletionAverage" value="${numVal(adj.postCompletionAverage)}" />`)}
        ${field('روش میانگین پس از خاتمه', `<select data-adjustment-field="postCompletionMethod"><option value="عادی" ${adj.postCompletionMethod === 'عادی' ? 'selected' : ''}>عادی</option><option value="وزنی" ${adj.postCompletionMethod === 'وزنی' ? 'selected' : ''}>وزنی</option></select>`)}
        ${field('تاریخ خاتمه مجاز (قرارداد)', `<input class="num" data-date inputmode="numeric" data-project-field="contract.endDate" value="${esc(endDate)}" placeholder="1404/12/29" />`)}
      </div>
      <h3 style="margin-top:14px">ساخت دوره‌های کارکرد (اینترپوله سه‌ماهه — BR-21)</h3>
      <div class="grid cols-3">
        ${field('تاریخ صورت‌وضعیت قبلی', `<input id="stmt-prev-date" class="num" data-date inputmode="numeric" placeholder="1404/01/01" />`)}
        ${field('تاریخ صورت‌وضعیت فعلی', `<input id="stmt-cur-date" class="num" data-date inputmode="numeric" placeholder="1404/06/31" />`)}
        <div class="field" style="display:flex;align-items:end"><button class="primary" data-action="make-periods" style="width:100%">ساخت دوره‌های کارکرد</button></div>
      </div>
      <div class="table-wrap" style="margin-top:10px">
        <table>
          <thead><tr><th>از تاریخ</th><th>تا تاریخ</th><th class="num">شاخص دوره</th><th class="num">وزن</th><th class="num">روز</th><th></th></tr></thead>
          <tbody>${periodRows || '<tr><td colspan="6" class="muted">دوره‌ای ثبت نشده. تاریخ‌ها را بزن و «ساخت دوره‌های کارکرد» را فشار بده، یا یک دوره دستی اضافه کن.</td></tr>'}</tbody>
        </table>
      </div>
      <div style="margin-top:8px"><button data-action="add-period">افزودن دوره دستی</button></div>
      <small>وزن = سهم روزهای کارکرد دوره از کل روزهای بازه؛ اگر تاریخ دوره‌ها خالی/نامعتبر باشد وزن از فیلد «وزن» می‌آید (ADR-0016).</small>
      <div class="total-line" style="margin-top:10px"><span>ضریب تعدیل فعلی</span><span class="num">${factorText(factor)}</span></div>
      ${adj.enabled ? `<div class="total-line"><span>جمع تعدیل (مابه‌التفاوت × ضریب)</span><span class="num">${money(Core.statementTotal(st) - Core.statementWorkBase(project))}</span></div>` : ''}
      ${lines.length > 0
        ? `<h3 style="margin-top:14px">خطوط تعدیل (مبنای کارکرد × سهم دوره × ضریب)</h3>
           <div class="table-wrap"><table>
             <thead><tr><th>دوره</th><th class="num">روز</th><th class="num">سهم</th><th class="num">شاخص مؤثر</th><th class="num">ضریب</th><th class="num">مبلغ کارکرد</th><th class="num">مبلغ تعدیل</th></tr></thead>
             <tbody>${lineRows}</tbody>
           </table></div>`
        : ''}
      <div style="margin-top:12px"><button class="primary" data-action="view" data-view="reports" data-report="adjustment">گزارش تعدیل و چاپ / PDF</button></div>
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Reports
// ---------------------------------------------------------------------------

function reportHead(project: Core.Project, title: string): string {
  return `<div class="report-head">
    <h1>${esc(title)}</h1>
    <div class="meta">${esc(project.name)} · ${esc(sectionLabel(project.section))} · سال ${project.baseYear} · فهرست‌ها: ${esc(pkgs.map((p) => branchLabel(p.branch)).join('، ') || 'ابنیه ۱۴۰۴')}</div>
    <div class="meta">نسخه اپ: <span class="ver" dir="ltr" lang="en">${esc(APP_VERSION)}</span> · تاریخ گزارش: <span class="num">${esc(jalaliToday())}</span></div>
    ${project.contract.title ? `<div class="meta">پیمان: ${esc(project.contract.title)} · کارفرما: ${esc(project.contract.employer)} · پیمانکار: ${esc(project.contract.contractor)}</div>` : ''}
  </div>`;
}

/** ریز متره report table: dimensions and quantity only, no prices and no amounts. */
function meterRowsTableHtml(project: Core.Project): string {
  const lines: string[] = [];
  let n = 0;
  for (const r of project.rows) {
    const useDims = r.quantityMode !== 'manual' && r.subrows && r.subrows.length > 0;
    const short = rowTitleShort(r.title, 80);
    if (useDims) {
      for (const s of r.subrows!) {
        n += 1;
        lines.push(`<tr>
          <td class="num">${n}</td>
          <td class="num">${esc(r.code)}</td>
          <td>${esc(short)}</td>
          <td class="num">${dimCell(s.length)}</td>
          <td class="num">${dimCell(s.width)}</td>
          <td class="num">${dimCell(s.height === '' ? '1' : s.height)}</td>
          <td class="num">${dimCell(s.count === '' ? '1' : s.count)}</td>
          <td class="num">${numText(Core.decText(Core.subrowAmount(s)))}</td>
          <td>${esc(r.unit)}</td>
        </tr>`);
      }
    } else {
      n += 1;
      lines.push(`<tr>
        <td class="num">${n}</td>
        <td class="num">${esc(r.code)}</td>
        <td>${esc(short)}</td>
        <td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>
        <td class="num">${numText(Core.decText(Core.rowQuantity(r)))}</td>
        <td>${esc(r.unit)}</td>
      </tr>`);
    }
  }
  return `<table><thead><tr><th>#</th><th>کد</th><th>شرح کوتاه</th><th class="num">طول</th><th class="num">عرض</th><th class="num">ارتفاع (عمق)</th><th class="num">تعداد</th><th class="num">مقدار</th><th>واحد</th></tr></thead><tbody>${lines.join('') || '<tr><td colspan="9" class="muted">ردیفی در پروژه نیست.</td></tr>'}</tbody></table>`;
}

function buildReportHtml(project: Core.Project, kind: string): string {
  const parts: string[] = [];
  const titles: Record<string, string> = {
    summary: 'خلاصه متره',
    financial: 'برگه مالی',
    statement: 'صورت‌وضعیت',
    adjustment: 'گزارش تعدیل',
    rows: 'ریز متره',
    full: 'گزارش کامل برآورد و صورت‌وضعیت',
  };
  const title = titles[kind] ?? titles.full;
  parts.push(reportHead(project, title));

  const stProject = statementCopy(project);
  const pctText = Core.decText(Core.statementPercentValue(project));
  const scaleStatement = (value: bigint) => Core.statementPercentAmount(project, value);
  if (kind === 'summary' || kind === 'financial' || kind === 'full' || kind === 'statement') {
    if (kind === 'statement') {
      parts.push('<h2>خلاصه صورت‌وضعیت</h2>');
      parts.push(chaptersTable(stProject));
      const stTotalsForReport = Core.bookletsTotals(stProject);
      const stChaptersForReport = Core.chapterTotals(stProject);
      const workForReport = Core.sum(stChaptersForReport.map((c) => (c.isManual ? c.final : Core.mul(c.normal + c.plus + c.minus, Core.factorFor(stProject.coefficients, c.chapter, 'unit')) + c.payaKarFull + c.star + c.factorial))) + stTotalsForReport.equipmentTotal;
      parts.push(`<div class="total-line"><span>جمع کارکرد (با تعدیل، قبل از کاهش پای کار، به نسبت ${esc(pctText)}٪)</span><span class="num">${money(scaleStatement(workForReport))}</span></div>`);
      if (payaKarOn()) {
        parts.push(`<div class="total-line"><span>مبلغ مصالح پای کار (پس از ضریب پای کار)</span><span class="num">${money(scaleStatement(Core.sum(stChaptersForReport.map((c) => c.payaKar))))}</span></div>`);
      } else {
        parts.push('<p>محاسبه مصالح پای کار خاموش است؛ صورت‌وضعیت برابر برآورد است.</p>');
      }
      if (project.contract.workshopEnabled && Core.workshopAmount(stProject) !== 0n) {
        parts.push(`<div class="total-line"><span>تجهیز و برچیدن کارگاه (به نسبت کارکرد ${esc(pctText)}٪)</span><span class="num">${money(scaleStatement(Core.workshopAmount(stProject)))}</span></div>`);
      }
      parts.push(`<div class="total-line"><span>جمع صورت‌وضعیت</span><span class="num">${money(scaleStatement(Core.statementGrandTotal(stProject)))}</span></div>`);
      parts.push('<h3>ضرایب (هر ضریب جداگانه)</h3>');
      parts.push(coefficientsLinesHtml(stProject));
      if (project.adjustment.enabled) {
        parts.push(`<p>ضریب تعدیل: ${factorText(Core.adjustmentFactor(project.adjustment, project.contract.endDate))}</p>`);
      }
    } else {
      parts.push(`<h2>خلاصه متره و برگه مالی (${esc(sectionLabel(project.section))})</h2>`);
      parts.push(chaptersTable(project));
      const totals = Core.bookletsTotals(project);
      const chaptersSum = Core.sum(Core.chapterTotals(project).map((c) => c.final));
      if (chaptersSum !== 0n) {
        parts.push(`<div class="total-line"><span>جمع فصل‌ها</span><span class="num">${money(chaptersSum)}</span></div>`);
      }
      if (totals.equipmentTotal !== 0n) {
        parts.push(`<div class="total-line"><span>فصل‌های ۴۲/۹۹ فهرست</span><span class="num">${money(totals.equipmentTotal)}</span></div>`);
      }
      if (totals.adjustmentNet !== 0n) {
        parts.push(`<div class="total-line"><span>تعدیل خالص</span><span class="num">${money(totals.adjustmentNet)}</span></div>`);
      }
      const grossSum = Core.grossTotal(project);
      if (grossSum !== 0n) {
        parts.push(`<div class="total-line"><span>جمع ناخالص (بدون اعمال ضرایب)</span><span class="num">${money(grossSum)}</span></div>`);
      }
      if (project.contract.workshopEnabled && totals.workshopTotal !== 0n) {
        parts.push(`<div class="total-line"><span>تجهیز و برچیدن کارگاه${project.contract.workshopMode === 'percent' ? ' (۴٪ جمع فصل‌ها با ضرایب)' : ''}</span><span class="num">${money(totals.workshopTotal)}</span></div>`);
      }
      parts.push(`<div class="total-line"><strong>جمع کل (با اعمال همه ضرایب)</strong><span class="num"><strong>${money(totals.grandTotal)}</strong></span></div>`);
      parts.push('<h3>ضرایب (هر ضریب جداگانه)</h3>');
      parts.push(coefficientsLinesHtml(project));
    }
  }
  if (kind === 'statement' || kind === 'full') {
    parts.push(`<h2>صورت‌وضعیت${payaKarOn() ? ' (با پای کار)' : ''}</h2>`);
    parts.push(chaptersTable(stProject));
    if (project.contract.workshopEnabled && Core.workshopAmount(stProject) !== 0n) {
      parts.push(`<div class="total-line"><span>تجهیز و برچیدن کارگاه (به نسبت کارکرد ${esc(pctText)}٪)</span><span class="num">${money(scaleStatement(Core.workshopAmount(stProject)))}</span></div>`);
    }
    parts.push(`<div class="total-line"><span>جمع صورت‌وضعیت (به نسبت ${esc(pctText)}٪)</span><span class="num">${money(scaleStatement(Core.statementGrandTotal(stProject)))}</span></div>`);
    if (project.adjustment.enabled) {
      parts.push(`<p>ضریب تعدیل: ${factorText(Core.adjustmentFactor(project.adjustment, project.contract.endDate))}</p>`);
    }
  }
  if (kind === 'adjustment') {
    const adj = project.adjustment;
    const adjBase = Core.statementGrandTotal(stProject);
    const workBase = adj.enabled ? Core.statementWorkBase(project) : adjBase;
    const adjLines = adj.enabled ? Core.periodLines(workBase, adj, project.contract.endDate) : [];
    parts.push('<h2>گزارش تعدیل</h2>');
    parts.push(`<div class="total-line"><span>مبنای کارکرد</span><span class="num">${money(workBase)}</span></div>`);
    parts.push(`<div class="total-line"><span>وضعیت تعدیل</span><span>${adj.enabled ? 'فعال' : 'خاموش'}</span></div>`);
    parts.push(`<div class="total-line"><span>شاخص مبنا</span><span class="num">${esc(adj.baseIndex)}</span></div>`);
    parts.push(`<div class="total-line"><span>روش پس از خاتمه</span><span>${esc(adj.postCompletionMethod)}</span></div>`);
    if (adj.enabled) {
      parts.push(`<div class="total-line"><span>ضریب تعدیل</span><span class="num">${factorText(Core.adjustmentFactor(adj, project.contract.endDate))}</span></div>`);
      parts.push(`<div class="total-line"><span>جمع تعدیل</span><span class="num">${money(Core.statementTotal(stProject) - workBase)}</span></div>`);
    }
    if (adj.periods.length > 0) {
      const pRows = adj.periods
        .map((p) => `<tr><td>${esc(p.fromDate)}</td><td>${esc(p.toDate)}</td><td class="num">${Core.periodDays(p)}</td><td class="num">${esc(p.indexValue)}</td></tr>`)
        .join('');
      parts.push(`<table><thead><tr><th>از تاریخ</th><th>تا تاریخ</th><th class="num">روز</th><th class="num">شاخص دوره</th></tr></thead><tbody>${pRows}</tbody></table>`);
    }
    if (adjLines.length > 0) {
      const lRows = adjLines
        .map((line) => `<tr><td>${esc(line.label)}</td><td class="num">${line.days}</td><td class="num">${factorText(line.share)}</td><td class="num">${factorText(line.indexValue)}</td><td class="num">${factorText(line.coefficient)}</td><td class="num">${money(line.workAmount)}</td><td class="num">${money(line.adjustmentAmount)}</td></tr>`)
        .join('');
      parts.push(`<h2>خطوط تعدیل</h2><table><thead><tr><th>دوره</th><th class="num">روز</th><th class="num">سهم</th><th class="num">شاخص مؤثر</th><th class="num">ضریب</th><th class="num">مبلغ کارکرد</th><th class="num">مبلغ تعدیل</th></tr></thead><tbody>${lRows}</tbody></table>`);
    }
    parts.push(`<p>اعمال شاخص فصل مقصد روی ردیف‌های پای کار: ${payaKarOn() ? 'فعال' : 'غیرفعال (کلید مصالح پای کار خاموش است)'}.</p>`);
  }
  if (kind === 'rows' || kind === 'full') {
    parts.push('<h2>ریز متره (بدون مبلغ)</h2>');
    parts.push(meterRowsTableHtml(project));
  }
  parts.push(`<div class="signatures"><div>مهر و امضای پیمانکار</div><div>مهر و امضای مشاور</div><div>مهر و امضای کارفرما</div></div>`);
  parts.push(`<div class="meta" style="margin-top:10pt;font-size:9pt">تولیدشده با نسخه وب آزمایشی تکسا موبایل (<span class="ver" dir="ltr" lang="en">${esc(APP_VERSION)}</span>) — داده ۱۴۰۴ ابنیه، تأسیسات مکانیکی و تأسیسات برقی (منبع غیررسمی imetre.ir). این خروجی جایگزین نسخه iOS یا اسناد رسمی نیست.</div>`);
  return parts.join('');
}

function reportsView(project: Core.Project): string {
  const kinds = [
    ['full', 'گزارش کامل'],
    ['summary', 'خلاصه متره'],
    ['financial', 'برگه مالی'],
    ['statement', 'صورت‌وضعیت'],
    ['adjustment', 'گزارش تعدیل'],
    ['rows', 'ریز متره'],
  ] as const;
  return `
    <div class="card">
      <h2>گزارش‌ها و خروجی PDF</h2>
      <div class="grid">
        ${field('نوع گزارش', `<select id="report-kind">${kinds.map(([k, label]) => `<option value="${k}" ${k === reportKind ? 'selected' : ''}>${label}</option>`).join('')}</select>`)}
        <div class="field" style="display:flex;align-items:end;gap:8px">
          <button class="primary" data-action="print-report" style="flex:1">چاپ / ذخیره PDF</button>
        </div>
      </div>
      <p class="muted" style="font-size:12px;margin-top:8px">در Safari دکمه «چاپ / ذخیره PDF» را بزن؛ سپس در پنجره چاپ، پایین صفحه «Share» یا «Save to Files» را انتخاب کن تا فایل PDF ذخیره شود. برای نمایش کامل جدول‌ها، گوشی را افقی بگیر یا اندازه کاغذ A4 را انتخاب کن.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button data-action="preview-report">پیش‌نمایش گزارش در صفحه</button></div>
    </div>
    <div class="card">
      <h2>پیش‌نمایش</h2>
      ${reportPreview === '' ? '<p class="muted">گزارش را انتخاب کن و «پیش‌نمایش گزارش در صفحه» را بزن.</p>' : `<div style="overflow-x:auto">${reportPreview}</div>`}
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Settings data
// ---------------------------------------------------------------------------

function packagesHtml(): string {
  if (pkgs.length === 0) {
    return `
    <div class="card">
      <h2>داده پایه</h2>
      <p class="muted">اطلاعات بسته‌ها بارگذاری نشد (برای اولین بار به اینترنت نیاز است).</p>
    </div>`;
  }
  const cards = pkgs
    .map((meta) => {
      const branchItems = rowsByBranch[meta.branch] ?? [];
      const starCount = branchItems.filter((i) => i.pricing === 'star').length;
      const minusCount = branchItems.filter((i) => i.rowKind === 'minus').length;
      const plusCount = branchItems.filter((i) => i.rowKind === 'plus').length;
      const appendixCount = branchItems.filter((i) => i.appendix).length;
      const chapterCounts = new Map<string, number>();
      for (const item of branchItems) chapterCounts.set(item.chapter, (chapterCounts.get(item.chapter) ?? 0) + 1);
      const chapterRows = meta.chapters
        .map((c) => `<tr><td>${esc(c.code)}</td><td>${esc(c.title)}</td><td class="num">${chapterCounts.get(c.code) ?? 0}</td></tr>`)
        .join('');
      const extra = meta.booklets.map((b) => `<li>دفترچه ${esc(b.code)}: ${esc(b.title)}</li>`).join('');
      return `
    <div class="card">
      <h2>داده پایه — ${esc(branchLabel(meta.branch))}</h2>
      <div class="total-line"><span>شناسه بسته</span><span class="num">${esc(meta.packageId)}</span></div>
      <div class="total-line"><span>سال / رشته</span><span>${esc(meta.baseYear)} / ${esc(branchName(meta.branch))}</span></div>
      <div class="total-line"><span>نسخه داده</span><span class="num">${esc(meta.dataVersion)}</span></div>
      <div class="total-line"><span>تاریخ انتشار</span><span class="num">${esc(meta.publishedAt)}</span></div>
      <div class="total-line"><span>منبع</span><span>${esc(meta.source?.name ?? 'ایمتره (غیررسمی)')}</span></div>
      <div class="total-line"><span>اعتماد</span><span>${esc(trustLabel(meta.source?.trust ?? 'unofficial'))}</span></div>
      <div class="total-line"><span>چک‌سام</span><span class="num" style="font-size:10px">${esc(meta.checksum ? meta.checksum.slice(0, 16) + '…' : '—')}</span></div>
      ${meta.attribution ? `<small>${esc(meta.attribution)}</small>` : ''}
      <div class="total-line" style="margin-top:8px"><span>همه ردیف‌های این فهرست</span><span class="num">${branchItems.length}</span></div>
      <div class="total-line"><span>ردیف‌های عادی (با بهای واحد)</span><span class="num">${branchItems.length - starCount}</span></div>
      <div class="total-line"><span>ردیف‌های ستاره‌دار (بدون بها)</span><span class="num">${starCount}</span></div>
      <div class="total-line"><span>اضافه‌بها / کسربها</span><span class="num">${plusCount} / ${minusCount}</span></div>
      ${appendixCount > 0 ? `<div class="total-line"><span>ردیف‌های پیوست ۱ (مصالح پای کار)</span><span class="num">${appendixCount}</span></div>` : ''}
      ${extra ? `<small>${extra}</small>` : ''}
      <h3 style="margin-top:12px">فصول این فهرست</h3>
      <div class="table-wrap"><table>
        <thead><tr><th>کد</th><th>عنوان</th><th class="num">تعداد ردیف</th></tr></thead>
        <tbody>${chapterRows || '<tr><td colspan="3" class="muted">اطلاعات فصل‌ها در دسترس نیست.</td></tr>'}</tbody>
      </table></div>
    </div>`;
    })
    .join('');
  return `
    <div class="card">
      <h2>داده پایه — فهرست‌های ۱۴۰۴</h2>
      <div class="alert note">این داده غیررسمی است (imetre.ir + اکسل ثالث برای ابنیه). صحت نهایی با منابع رسمی mporg.ir / faragamara.ir است.</div>
      <small>فصل‌های فهرست‌های مکانیکی و برقی با پیشوند M و E از فصل‌های ابنیه جدا شده‌اند تا شماره‌های یکسان قاطی نشوند. فصل ۴۱ (پیوست ۱) در جمع فصل‌ها به فصل مقصد تطبیق می‌شود؛ فصل‌های ۴۲ و ۹۹ (تجهیز و برچیدن) جدا از جمع فصل‌ها هستند.</small>
    </div>
    ${cards}`;
}

// ---------------------------------------------------------------------------
// View: Guide
// ---------------------------------------------------------------------------

function guideHtml(): string {
  return `
    <div class="card">
      <h2>راهنمای تست سریع</h2>
      <ol style="margin:0;padding-inline-start:18px">
        <li>از بخش <strong>خانه</strong> یا <strong>پروژه‌ها</strong> یک پروژه بساز، یا «بارگذاری پروژه نمونه ۱۴۰۴» را بزن. این کار ۱۵۶۵ ردیف بسته ۱۴۰۴ ابنیه را با جدول ابعاد خالی می‌سازد.</li>
        <li>به <strong>ریز متره</strong> برو. در خانه «فهرست بها» یکی از سه فهرست ۱۴۰۴ را انتخاب کن: ابنیه، تأسیسات مکانیکی، تأسیسات برقی. با شماره آیتم یا جستجو، ردیف را پیدا کن و به پروژه اضافه کن. بعد تعداد، طول، عرض و ارتفاع را پر کن.</li>
        <li>در <strong>فرم پیمان</strong>، ضریب‌های پایه (منطقه‌ای، بالاسری، پیشنهادی/فهرست و…) را دستی وارد کن. این بخش برای هر پروژه خالی و جدا است.</li>
        <li>به <strong>خلاصه متره</strong> و <strong>برگه مالی</strong> برو: جمع فصل‌ها به تفکیک رشته و جمع کل برآورد را ببین.</li>
        <li>در <strong>صورت‌وضعیت</strong> نسخه پیمانکار یا مشاور را ذخیره کن. در <strong>تعدیل</strong> دوره‌های کارکرد را اینترپوله کن تا ضریب تعدیل و خطوط تعدیل را ببینی.</li>
        <li>در <strong>گزارش‌ها و خروجی</strong> نوع گزارش را انتخاب کن و «چاپ / ذخیره PDF» را بزن؛ در پنجره چاپ Safari گزینه Share یا Save to Files را انتخاب کن.</li>
      </ol>
      <p class="muted" style="font-size:12px;margin-top:8px">محاسبه مصالح پای کار به‌صورت پیش‌فرض غیرفعال است تا از خطا جلوگیری شود. برای فعال‌سازی مطابق تکسا به تنظیمات بروید.</p>
      <p class="muted" style="font-size:12px;margin-top:8px">اگر تغییرات را نمی‌بینید، کش Safari را پاک کنید: Settings → Safari → Advanced → Website Data → حذف داده‌های این سایت → صفحه را دوباره باز کنید.</p>
      <p class="muted" style="font-size:12px;margin-top:4px">نسخه فعلی: ${APP_VERSION} (فایل‌ها: texamobile-web-${APP_VERSION})</p>
    </div>
    <div class="card">
      <h2>نصب روی صفحه اصلی (PWA) و کار آفلاین</h2>
      <ol style="margin:0;padding-inline-start:18px">
        <li>در Safari دکمه <strong>Share</strong> (مربع با فلش) را بزن.</li>
        <li><strong>Add to Home Screen</strong> را انتخاب کن.</li>
        <li>بعد از اولین باز شدن، همه فایل‌ها و داده در مرورگر ذخیره می‌شوند و اپ بدون اینترنت هم باز می‌شود.</li>
      </ol>
    </div>
    <div class="card">
      <h2>محدودیت‌های نسخه وب</h2>
      <ul style="margin:0;padding-inline-start:18px">
        <li>این نسخه فقط برای تست سریع و نمایش محاسبات است؛ نسخه اصلی iOS (TexaMobile) جدا باقی می‌ماند (ADR-0019).</li>
        <li>داده‌ها در حافظه مرورگر همین گوشی ذخیره می‌شوند. با پاک‌کردن داده‌های سایت یا استفاده از حالت خصوصی Safari پاک می‌شوند.</li>
        <li>کپی/مقایسه/مادر/آنالیز بها/پشتیبان‌گیری در این نسخه نیست.</li>
        <li>داده‌های ۱۴۰۴ (ابنیه، تأسیسات مکانیکی، تأسیسات برقی) غیررسمی هستند؛ اعتبار نهایی با منابع رسمی است.</li>
      </ul>
    </div>`;
}

// ---------------------------------------------------------------------------
// View: Settings & backup
// ---------------------------------------------------------------------------

function settingsView(): string {
  const backupCount = store.projects.length;
  return `
    <div class="card">
      <h2>تنظیمات <span class="spacer"></span> <span class="badge num">${APP_VERSION}</span></h2>
      <div class="total-line"><span>شماره نسخه اپ</span><span class="num">${APP_VERSION}</span></div>
      <div class="total-line"><span>نسخه فایل‌های ذخیره‌شده (Service Worker)</span><span class="num">texamobile-web-${APP_VERSION}</span></div>
      <label class="check" style="display:flex;align-items:center;gap:10px;color:var(--ink);font-size:14px;margin:6px 0">
        <input type="checkbox" id="setting-payakar" ${payaKarOn() ? 'checked' : ''} />
        <span><strong>اعمال مصالح پای کار</strong><br /><small>پیش‌فرض: خاموش. وقتی خاموش است، تیک «پای کار» در ریز متره و برگه مالی نیست، صورت‌وضعیت برابر برآورد است و گزارش‌ها ردیف پای کار ندارند.</small></span>
      </label>
      <div class="alert note" style="margin-top:8px">محاسبه مصالح پای کار به‌صورت پیش‌فرض غیرفعال است تا از خطا جلوگیری شود. برای فعال‌سازی مطابق تکسا به تنظیمات بروید.</div>
    </div>

    <div class="card">
      <h2>پشتیبان‌گیری و بازیابی</h2>
      <p class="muted" style="font-size:13px">همه ${backupCount} پروژه در یک فایل JSON ذخیره می‌شوند. این فایل را در Files یا iCloud نگه دار.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button class="primary" data-action="export-backup">دانلود فایل پشتیبان (JSON)</button>
        ${canShareFiles() ? '<button data-action="share-backup">ذخیره فایل در Files (اشتراک‌گذاری)</button>' : ''}
        <label style="display:inline-flex;align-items:center;gap:8px;margin:0;font-size:13px;color:var(--ink)">بازیابی از فایل:
          <input type="file" id="backup-file" accept=".json,application/json,text/plain" style="width:auto;font-size:13px" />
        </label>
      </div>
      <small>بازیابی، پروژه‌های فعلی را با محتوای فایل جایگزین می‌کند.</small>
      ${canShareFiles() ? '<br /><small>روی iPhone اگر دکمه دانلود فایل را ذخیره نکرد، از دکمه اشتراک‌گذاری استفاده کن و «Save to Files» را بزن.</small>' : ''}
      <h3 style="margin-top:12px">نسخه ساخت پروژه‌ها</h3>
      <div class="table-wrap"><table>
        <thead><tr><th>پروژه</th><th>ساخته‌شده با نسخه</th><th class="num">ردیف</th></tr></thead>
        <tbody>${
          store.projects.length === 0
            ? '<tr><td colspan="3" class="muted">پروژه‌ای نیست.</td></tr>'
            : store.projects
                .map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${esc(p.createdWithVersion || 'نامشخص (نسخه قدیمی)')}</td><td class="num">${p.rows.length}</td></tr>`)
                .join('')
        }</tbody>
      </table></div>
    </div>

    <div class="card">
      <h2>بررسی سلامت اپ</h2>
      <p class="muted" style="font-size:13px">اپ یک محاسبه آزمایشی روی داده ۱۴۰۴ انجام می‌دهد و نتیجه هر لایه را نشان می‌دهد.</p>
      <button class="primary" data-action="run-health-check">بررسی سلامت اپ</button>
      ${
        healthResults
          ? `<div style="margin-top:10px">${healthResults
              .map((r) => `<div class="total-line"><span>${r.ok ? '✅' : '❌'} ${esc(r.label)}</span><span class="num">${r.ok ? 'سالم' : 'خطا'}</span></div>`)
              .join('')}</div>`
          : ''
      }
    </div>

    <div class="card">
      <h2>دفترچه تغییرات (Changelog)</h2>
      ${CHANGELOG.map(
        (entry) => `<div style="margin-bottom:10px">
          <h3>${esc(entry.version)}${entry.version === APP_VERSION ? ' <span class="badge">فعلی</span>' : ''}</h3>
          <ul style="margin:0;padding-inline-start:18px;font-size:13px">${entry.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
        </div>`
      ).join('')}
    </div>

    <div class="card">
      <h2>نصب روی صفحه اصلی (PWA) و کار آفلاین</h2>
      <ol style="margin:0;padding-inline-start:18px">
        <li>در Safari دکمه <strong>Share</strong> (مربع با فلش) را بزن.</li>
        <li><strong>Add to Home Screen</strong> را انتخاب کن.</li>
        <li>بعد از اولین باز شدن، همه فایل‌ها و داده در مرورگر ذخیره می‌شوند و اپ بدون اینترنت هم باز می‌شود.</li>
      </ol>
    </div>

    ${guideHtml()}
    ${packagesHtml()}`;
}

// ---------------------------------------------------------------------------
// Calculator (helper tool; estimate and statement totals still come from core.ts)
// ---------------------------------------------------------------------------

const CALC_TABS = [
  ['simple', 'ماشین حساب ساده'],
  ['sum', 'جمع اندازه‌ها'],
] as const;

let calcTab: 'simple' | 'sum' = 'simple';
let calcSheetOpen = false;
let calcExpr = '';
let calcResult = '';
let calcResultRaw: number | null = null;
let calcError = '';
let calcJustEvaluated = false;
let calcMemory = 0;
let calcHistory: { expr: string; result: string }[] = [];
let calcValues: string[] = [];
let calcSumInput = '';
let calcSumError = '';

const CALC_ICON =
  '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h.01M16 18h.01"/>';

/** Calculator data is session-only (sessionStorage): it is gone when the tab or app closes. */
function loadCalc(): void {
  let state;
  try {
    state = loadCalcState(sessionStorage);
  } catch {
    state = { memory: 0, history: [], values: [] };
  }
  calcMemory = state.memory;
  calcHistory = state.history;
  calcValues = state.values;
}

function saveCalc(): void {
  try {
    saveCalcState(sessionStorage, { memory: calcMemory, history: calcHistory, values: calcValues });
  } catch {
    /* ignore quota or private-mode errors */
  }
}

/** Clear the calculation history only (keeps the expression, result, memory and sum list). */
function calcClearHistory(): void {
  if (calcHistory.length === 0) return;
  if (!window.confirm('تاریخچه محاسبات پاک شود؟')) return;
  calcHistory = [];
  saveCalc();
  refreshCalc();
}

/** Reset the whole calculator: expression, result, memory, history and the sum list. */
function calcResetAll(): void {
  if (!window.confirm('ماشین حساب کامل ریستارت شود؟ عبارت، نتیجه، حافظه، تاریخچه و لیست جمع اندازه‌ها پاک می‌شوند.')) return;
  calcExpr = '';
  calcResult = '';
  calcResultRaw = null;
  calcError = '';
  calcJustEvaluated = false;
  calcMemory = 0;
  calcHistory = [];
  calcValues = [];
  calcSumInput = '';
  calcSumError = '';
  try {
    clearCalcState(sessionStorage);
  } catch {
    /* ignore */
  }
  refreshCalc();
}

/** Display a number with thousands separators, 6 decimals and scientific notation for huge or tiny values. */
function formatCalcNumber(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e12 || abs < 1e-6) {
    return n.toExponential(6).replace(/\.?0+e/, 'e');
  }
  const rounded = Number(n.toFixed(6));
  if (Math.abs(rounded) >= 1e12) return rounded.toExponential(6).replace(/\.?0+e/, 'e');
  return groupDigits(String(rounded));
}

/** Plain number text for putting back into the expression field. */
function calcPlain(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (Math.abs(n) >= 1e12 || (n !== 0 && Math.abs(n) < 1e-6)) {
    return n.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(Number(n.toFixed(6)));
}

const CALC_KEY_TOKENS: Record<string, string> = {
  plus: '+',
  minus: '-',
  times: '×',
  divide: '÷',
  pct: '%',
  sq: '^2',
  cube: '^3',
  sqrt: '√(',
  cbrt: '∛(',
};

function calcEvaluate(): void {
  if (calcExpr.trim() === '') {
    calcError = 'یک عبارت وارد کن.';
    refreshCalc();
    return;
  }
  const value = evalCalc(calcExpr);
  if (value === null) {
    calcError = 'عبارت نامعتبر است.';
    calcResult = '';
    calcResultRaw = null;
    refreshCalc();
    return;
  }
  calcResultRaw = value;
  calcResult = formatCalcNumber(value);
  calcError = '';
  calcHistory.unshift({ expr: calcExpr.trim(), result: calcResult });
  calcHistory = calcHistory.slice(0, 5);
  calcJustEvaluated = true;
  saveCalc();
  refreshCalc();
}

function calcPressKey(key: string): void {
  calcError = '';
  if (key === 'C') {
    calcExpr = '';
    calcResult = '';
    calcResultRaw = null;
    calcJustEvaluated = false;
    refreshCalc();
    return;
  }
  if (key === 'eq') {
    calcEvaluate();
    return;
  }
  if (key === 'back') {
    calcExpr = calcExpr.slice(0, -1);
    calcJustEvaluated = false;
    refreshCalc();
    return;
  }
  const token = CALC_KEY_TOKENS[key] ?? key;
  const OPS = '+-×÷^';
  const isOperator = ['+', '-', '×', '÷', '^2', '^3', '%'].includes(token);
  if (calcJustEvaluated) {
    calcExpr = isOperator && calcResultRaw !== null ? calcPlain(calcResultRaw) : '';
    calcJustEvaluated = false;
  }
  const last = calcExpr.slice(-1);
  if (token === '^2' || token === '^3') {
    if (calcExpr === '' || OPS.includes(last) || last === '(') {
      refreshCalc();
      return;
    }
    calcExpr += token;
  } else if (token === '%') {
    if (calcExpr === '' || OPS.includes(last) || last === '(') {
      refreshCalc();
      return;
    }
    calcExpr += token;
  } else if (token.length === 1 && OPS.includes(token) && calcExpr.length > 0) {
    if (OPS.includes(last)) {
      // A minus after × or ÷ is a negative sign, not a replaceable operator.
      if (token === '-' && (last === '×' || last === '÷')) calcExpr += token;
      else calcExpr = calcExpr.slice(0, -1) + token;
    } else if (last === '(') {
      if (token === '-') calcExpr += token;
    } else {
      calcExpr += token;
    }
  } else if (calcExpr === '' && ['+', '×', '÷', ')'].includes(token)) {
    // Nothing to apply an operator to yet.
  } else {
    calcExpr += token;
  }
  refreshCalc();
}

function calcMemoryAction(kind: string): void {
  calcError = '';
  if (kind === 'clear') {
    calcMemory = 0;
    saveCalc();
    refreshCalc();
    return;
  }
  if (kind === 'recall') {
    if (calcMemory === 0) return;
    if (calcJustEvaluated) {
      calcExpr = '';
      calcJustEvaluated = false;
    }
    const last = calcExpr.slice(-1);
    if (calcExpr !== '' && (/[0-9.)%]/.test(last) || calcExpr.endsWith('^2') || calcExpr.endsWith('^3'))) calcExpr += '×';
    calcExpr += calcPlain(calcMemory);
    refreshCalc();
    return;
  }
  const value = evalCalc(calcExpr);
  if (value === null) {
    calcError = 'برای M+ یا M− اول یک عدد یا عبارت درست وارد کن.';
    refreshCalc();
    return;
  }
  calcMemory = kind === 'add' ? calcMemory + value : calcMemory - value;
  saveCalc();
  refreshCalc();
}

function calcAddSum(): void {
  const raw = Jalali.normalizeDigits(calcSumInput)
    .replace(/٫/g, '.')
    .replace(/[،,\s\u00a0]/g, '')
    .trim();
  const n = Number(raw);
  if (raw === '' || !Number.isFinite(n)) {
    calcSumError = 'یک عدد درست وارد کن.';
    refreshCalc();
    return;
  }
  calcSumError = '';
  calcValues.push(raw);
  calcSumInput = '';
  saveCalc();
  refreshCalc();
}

function calcSumTotal(): number {
  let total = 0;
  for (const v of calcValues) {
    const n = Number(v);
    if (Number.isFinite(n)) total += n;
  }
  return total;
}

async function copyCalcText(text: string): Promise<void> {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch {
      ok = false;
    }
  }
  const msg = ok ? 'کپی شد' : 'کپی نشد';
  document.querySelectorAll('[data-copied-holder]').forEach((el) => {
    el.textContent = msg;
  });
  window.setTimeout(() => {
    document.querySelectorAll('[data-copied-holder]').forEach((el) => {
      if (el.textContent === msg) el.textContent = '';
    });
  }, 1800);
}

function calcSimpleHtml(): string {
  const resultHtml = calcError
    ? `<div class="calc-result err" role="alert">${esc(calcError)}</div>`
    : `<div class="calc-result" data-calc-result>${calcResult === '' ? '0' : esc(calcResult)}</div>`;
  const key = (k: string, label: string, cls = '') =>
    `<button type="button" class="${cls}" data-action="calc-key" data-key="${esc(k)}">${label}</button>`;
  const mem = calcMemory === 0 ? 'حافظه خالی' : `حافظه: <span class="num">${esc(formatCalcNumber(calcMemory))}</span>`;
  return `
    ${resultHtml}
    <div class="calc-expr-row">
      <label for="calc-expr">عبارت</label>
      <input id="calc-expr" data-calc="expr" class="calc-expr" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" placeholder="مثلاً 12.5×(3+4)" value="${esc(calcExpr)}" />
    </div>
    <div class="calc-hint">درصد: 50+10%=55 · 100−20%=80 · 200×10%=20 · پرانتز باز خودش بسته می‌شود.</div>
    <div class="calc-keys" dir="ltr">
      ${key('C', 'C', 'fn')}${key('back', '⌫', 'fn')}${key('(', '(')}${key(')', ')')}
      ${key('sq', 'x²', 'fn')}${key('cube', 'x³', 'fn')}${key('sqrt', '√', 'fn')}${key('cbrt', '∛', 'fn')}
      <button type="button" class="fn" data-action="calc-mem" data-mem="add">M+</button>
      <button type="button" class="fn" data-action="calc-mem" data-mem="sub">M−</button>
      <button type="button" class="fn" data-action="calc-mem" data-mem="recall">MR</button>
      <button type="button" class="fn" data-action="calc-mem" data-mem="clear">MC</button>
      ${key('7', '7')}${key('8', '8')}${key('9', '9')}${key('divide', '÷', 'op')}
      ${key('4', '4')}${key('5', '5')}${key('6', '6')}${key('times', '×', 'op')}
      ${key('1', '1')}${key('2', '2')}${key('3', '3')}${key('minus', '−', 'op')}
      ${key('pct', '%', 'op')}${key('0', '0')}${key('.', '.')}${key('plus', '+', 'op')}
      ${key('eq', '=', 'eq')}
    </div>
    <div class="calc-actions">
      <button type="button" class="primary" data-action="calc-copy-result">کپی نتیجه</button>
      <button type="button" class="danger" data-action="calc-reset">ریستارت</button>
      <span class="calc-copied" data-copied-holder role="status" aria-live="polite"></span>
      <span class="calc-mem-text">${mem}</span>
    </div>
    <div class="calc-history">
      <div class="calc-hist-head">
        <h3>تاریخچه (۵ محاسبه آخر)</h3>
        <button type="button" class="small danger" data-action="calc-clear-history" ${calcHistory.length === 0 ? 'disabled' : ''}>پاک کردن تاریخچه</button>
      </div>
      ${
        calcHistory.length === 0
          ? '<p class="muted" style="font-size:12px">هنوز محاسبه‌ای انجام نشده.</p>'
          : calcHistory
              .map(
                (h, i) =>
                  `<button type="button" class="calc-hist-item" data-action="calc-use-history" data-index="${i}"><span class="expr" dir="ltr">${esc(h.expr)}</span><span class="num">${esc(h.result)}</span></button>`
              )
              .join('')
      }
    </div>`;
}

function calcSumHtml(): string {
  const totalText = calcValues.length === 0 ? '0' : formatCalcNumber(calcSumTotal());
  return `
    <div class="calc-sum-add">
      <div class="field" style="flex:1">
        <label for="calc-sum-input">عدد</label>
        <input id="calc-sum-input" data-calc="sum-input" type="text" inputmode="decimal" autocomplete="off" dir="ltr" placeholder="مثلاً 12.5" value="${esc(calcSumInput)}" />
      </div>
      <button type="button" class="primary" data-action="calc-sum-add">افزودن</button>
    </div>
    ${calcSumError ? `<div class="calc-sum-error" role="alert">${esc(calcSumError)}</div>` : ''}
    <div class="calc-sum-total"><span>جمع تا الان</span><span class="num" data-calc-total>${esc(totalText)}</span></div>
    <div class="calc-sum-list">
      ${
        calcValues.length === 0
          ? '<p class="muted" style="font-size:12px">هنوز عددی اضافه نشده. عدد را بنویس و «افزودن» را بزن.</p>'
          : calcValues
              .map(
                (v, i) =>
                  `<div class="calc-sum-row"><span class="num">${esc(groupDigits(v))}</span><button type="button" class="small danger" data-action="calc-sum-remove" data-index="${i}" aria-label="حذف عدد">✕</button></div>`
              )
              .join('')
      }
    </div>
    <div class="calc-actions">
      <button type="button" class="primary" data-action="calc-copy-sum">کپی جمع</button>
      <button type="button" class="danger" data-action="calc-sum-clear" ${calcValues.length === 0 ? 'disabled' : ''}>پاک کردن لیست</button>
      <button type="button" class="danger" data-action="calc-reset">ریستارت</button>
      <span class="calc-copied" data-copied-holder role="status" aria-live="polite"></span>
    </div>`;
}

function calcPanelHtml(): string {
  const tabs = `<div class="calc-tabs" role="tablist">${CALC_TABS.map(
    ([key, label]) =>
      `<button type="button" role="tab" aria-selected="${calcTab === key}" data-action="calc-tab" data-tab="${key}" class="${calcTab === key ? 'active' : ''}">${label}</button>`
  ).join('')}</div>`;
  return `${tabs}${calcTab === 'simple' ? calcSimpleHtml() : calcSumHtml()}`;
}

function calcView(): string {
  return `
    <div class="card">
      <h2>${tabIcon('calc')} ماشین حساب</h2>
      <p class="muted" style="font-size:12px">ماشین حساب یک ابزار کمکی است؛ محاسبات اصلی برآورد و صورت‌وضعیت از منطق core استفاده می‌کند.</p>
      <div data-calc-panel>${calcPanelHtml()}</div>
    </div>`;
}

function calcSheetHtml(): string {
  return `
    <div class="calc-backdrop" id="calc-sheet-backdrop" data-action="close-calc-sheet">
      <div class="calc-sheet" role="dialog" aria-modal="true" aria-label="ماشین حساب">
        <div class="sheet-head">
          <strong>${tabIcon('calc')} ماشین حساب</strong>
          <button type="button" class="sheet-close" data-action="close-calc-sheet" aria-label="بستن ماشین حساب">✕</button>
        </div>
        <div class="calc-sheet-body" data-calc-panel>${calcPanelHtml()}</div>
      </div>
    </div>`;
}

/** Redraw every calculator panel in place (view or bottom sheet) and keep the typed field focused. */
function refreshCalc(): void {
  const active = document.activeElement as HTMLElement | null;
  const focusCalc = active?.getAttribute('data-calc') ?? '';
  document.querySelectorAll('[data-calc-panel]').forEach((el) => {
    el.innerHTML = calcPanelHtml();
  });
  if (focusCalc) {
    const again = document.querySelector(`[data-calc="${focusCalc}"]`) as HTMLElement | null;
    if (again) {
      again.focus({ preventScroll: true });
      if (again instanceof HTMLInputElement) {
        try {
          again.setSelectionRange(again.value.length, again.value.length);
        } catch {
          /* some input types have no selection */
        }
      }
    }
  }
  if (calcSheetOpen) syncCalcViewport();
}

/** Keep the floating sheet inside the visible area so the phone keyboard never covers the input. */
function syncCalcViewport(): void {
  const backdrop = document.getElementById('calc-sheet-backdrop');
  if (!backdrop) return;
  const vv = window.visualViewport;
  const height = vv ? vv.height : window.innerHeight;
  const top = vv ? vv.offsetTop : 0;
  backdrop.style.top = `${Math.max(0, top)}px`;
  backdrop.style.height = `${Math.max(0, height)}px`;
  backdrop.style.bottom = 'auto';
  // Nearly full height so the calculator fits on a phone (390×844) without scrolling.
  backdrop.style.setProperty('--sheet-max', `${Math.max(220, Math.round(height - 8))}px`);
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

function render(): void {
  const root = document.getElementById('app');
  if (!root) return;
  const scrollY = window.scrollY;
  const project = activeProject();
  const activeView = view;
  const calcNotice = activeCalcNotice();

  const navButtons = VIEWS.map(([key, label]) => `<button data-action="view" data-view="${key}" class="${activeView === key ? 'active' : ''}">${tabIcon(key)}<span>${label}</span></button>`).join('');

  let body = '';
  if (activeView === 'home') body = homeView();
  else if (activeView === 'projects') body = projectsView();
  else if (activeView === 'settings') body = settingsView();
  else if (activeView === 'calc') body = calcView();
  else if (!project) {
    body = `<div class="card"><h2>پروژه‌ای انتخاب نشده</h2><p class="muted">از بخش «پروژه‌ها» یک پروژه بساز یا پروژه نمونه ۱۴۰۴ را بارگذاری کن.</p><button class="primary" data-action="view" data-view="projects">رفتن به پروژه‌ها</button></div>`;
  } else if (activeView === 'rows') body = rowsView(project);
  else if (activeView === 'summary') body = summaryView(project);
  else if (activeView === 'financial') body = financialView(project);
  else if (activeView === 'statement') body = statementView(project);
  else if (activeView === 'adjustment') body = adjustmentView(project);
  else if (activeView === 'reports') body = reportsView(project);
  else if (activeView === 'contract') body = projectView(project) + coefficientsView(project);

  const projectBar = project && ['rows', 'summary', 'financial', 'statement', 'adjustment', 'reports', 'contract'].includes(activeView)
    ? `<div class="project-bar">
        <select data-action="switch-project" aria-label="انتخاب پروژه">
          ${store.projects.map((p) => `<option value="${esc(p.id)}" ${p.id === store.activeId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
        </select>
        <span class="badge">${esc(project.name)}</span>
        <span class="name" style="font-size:12px">${project.rows.length} ردیف</span>
        <button class="primary small" data-action="view" data-view="summary">خلاصه</button>
      </div>`
    : '';

  root.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar" aria-label="منوی بخش‌ها">
        <div class="side-brand"><img class="logo" src="./icons/icon-192.png" alt="" /><span>تکسا موبایل</span></div>
        ${navButtons}
      </aside>
      <div class="content">
        <header class="topbar">
          <div class="topbar-row">
            <img class="logo" src="./icons/icon-192.png" alt="" />
            <div>
              <div class="brand">تکسا موبایل</div>
              <div class="sub">فهرست‌های ۱۴۰۴: ابنیه، مکانیکی، برقی (${allItemsCount() || 4199} ردیف)</div>
            </div>
            <span class="count">${APP_VERSION} · آفلاین ✓</span>
          </div>
        </header>
        <main class="wrap">
          ${
            calcNotice
              ? `<div class="alert note" style="display:flex;gap:8px;align-items:center;justify-content:space-between"><span>⚠️ ${esc(calcNotice.text)}</span><button class="small" data-action="dismiss-calc-notice">فهمیدم</button></div>`
              : ''
          }
          ${flash ? `<div class="alert ${flash.kind}">${esc(flash.text)}</div>` : ''}
          ${projectBar}
          ${body}
          <div class="app-footer">تکسا موبایل وب — نسخه ${APP_VERSION}</div>
        </main>
      </div>
      <nav class="bottomnav" aria-label="منوی بخش‌ها">${navButtons}</nav>
    </div>
    ${calcSheetOpen ? calcSheetHtml() : ''}
    ${
      activeView === 'rows' || activeView === 'statement'
        ? `<button type="button" class="calc-fab" data-action="open-calc-sheet" aria-label="باز کردن ماشین حساب" title="ماشین حساب"><svg viewBox="0 0 24 24" aria-hidden="true">${CALC_ICON}</svg></button>`
        : ''
    }`;
  flash = null;
  if (calcSheetOpen) syncCalcViewport();
  if (scrollY > 0) requestAnimationFrame(() => window.scrollTo(0, scrollY));
}

// ---------------------------------------------------------------------------
// Project actions
// ---------------------------------------------------------------------------

function ensureSample(): void {
  const abniehItems = rowsByBranch['abnieh'] ?? [];
  if (abniehItems.length === 0) {
    setFlash('err', 'داده فهرست ۱۴۰۴ ابنیه بارگذاری نشده است. یک بار با اینترنت صفحه را باز کن.');
    view = 'home';
    render();
    return;
  }
  const sample = Core.createSampleProject(abniehItems, false, APP_VERSION);
  store.projects.unshift(sample);
  store.activeId = sample.id;
  saveStore();
  view = 'summary';
  setFlash('ok', 'پروژه نمونه ۱۴۰۴ ساخته شد: ۱۵۶۵ ردیف با جدول ابعاد خالی. در «ریز متره» طول، عرض و ارتفاع هر ردیف را پر کن تا مقدار و مبلغ حساب شود.');
  render();
}

function createNewProject(): void {
  const input = document.getElementById('new-project-name') as HTMLInputElement | null;
  const name = input?.value?.trim() ?? '';
  if (!name) {
    setFlash('err', 'نام پروژه را بنویس.');
    render();
    return;
  }
  const project = Core.createProject(name, APP_VERSION);
  const chosen = Array.from(document.querySelectorAll('[data-new-branch]:checked'))
    .map((el) => (el as HTMLInputElement).value);
  if (chosen.length > 0) project.branches = BRANCHES.map((b) => b.id).filter((id) => chosen.includes(id));
  store.projects.unshift(project);
  store.activeId = project.id;
  saveStore();
  view = 'rows';
  setFlash('ok', 'پروژه ساخته شد. از ریز متره ردیف اضافه کن.');
  render();
}

function backupFileName(): string {
  return `texamobile-backup-${jalaliToday().replace(/\//g, '-')}.json`;
}

function backupPayload(): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), store, settings }, null, 2);
}

/** True when this browser can share a JSON file (iPhone Safari / standalone PWA: save to Files). */
function canShareFiles(): boolean {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    const test = new File(['{}'], 'test.json', { type: 'application/json' });
    return navigator.canShare({ files: [test] });
  } catch {
    return false;
  }
}

function exportBackup(): void {
  try {
    const payload = backupPayload();
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName();
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Keep the blob URL alive long enough for slow phones (iOS) to finish saving.
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setFlash('ok', 'فایل پشتیبان ساخته شد. آن را در Files یا iCloud ذخیره کن.');
    render();
  } catch {
    setFlash('err', 'ساخت فایل پشتیبان انجام نشد.');
    render();
  }
}

async function shareBackup(): Promise<void> {
  try {
    const file = new File([backupPayload()], backupFileName(), { type: 'application/json' });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) {
      setFlash('err', 'اشتراک‌گذاری فایل در این مرورگر پشتیبانی نمی‌شود. از دکمه دانلود استفاده کن.');
      render();
      return;
    }
    await navigator.share({ files: [file], title: 'پشتیبان تکسا موبایل' });
    setFlash('ok', 'فایل پشتیبان آماده شد. آن را در Files یا iCloud ذخیره کن.');
    render();
  } catch (err) {
    if (err && (err as Error).name === 'AbortError') return;
    setFlash('err', 'ساخت فایل پشتیبان انجام نشد.');
    render();
  }
}

function importBackup(input: HTMLInputElement): void {
  const file = input.files?.[0];
  if (!file) return;
  // Clear the input so choosing the same file again fires change (after cancel or after a restore).
  input.value = '';
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result ?? ''));
      if (!Array.isArray(parsed?.store?.projects) && !Array.isArray(parsed?.projects)) throw new Error('bad file');
      const next = normalizeStore(parsed?.store ?? parsed);
      if (!window.confirm(`بازیابی ${next.projects.length} پروژه از فایل؟ پروژه‌های فعلی جایگزین می‌شوند.`)) return;
      const previousStore = store;
      const previousSettings = settings;
      store = next;
      if (parsed?.settings && typeof parsed.settings.applyPayaKar === 'boolean') {
        settings = { ...settings, applyPayaKar: parsed.settings.applyPayaKar };
      }
      // Save first: if the browser storage is full, keep the old projects and say so.
      if (!saveStore()) {
        store = previousStore;
        settings = previousSettings;
        Core.setApplyPayaKar(settings.applyPayaKar);
        setFlash('err', 'حافظه مرورگر پر است. پشتیبان بازیابی نشد. چند پروژه را حذف کن و دوباره تلاش کن.');
        render();
        return;
      }
      saveSettings();
      setFlash('ok', `${next.projects.length} پروژه از فایل بازیابی شد.`);
      render();
    } catch {
      setFlash('err', 'فایل پشتیبان معتبر نیست.');
      render();
    }
  };
  reader.onerror = () => {
    setFlash('err', 'خواندن فایل پشتیبان انجام نشد.');
    render();
  };
  reader.readAsText(file);
}

function saveStatementVersion(): void {
  const project = activeProject();
  if (!project) return;
  const title = (document.getElementById('stmt-version-title') as HTMLInputElement | null)?.value.trim() ?? '';
  const role = ((document.getElementById('stmt-version-role') as HTMLSelectElement | null)?.value ?? 'contractor') as 'contractor' | 'consultant';
  const percentRaw = (document.getElementById('stmt-percent') as HTMLInputElement | null)?.value ?? '100';
  const percentText = Jalali.parseNumberText(percentRaw);
  if (percentText === null) {
    setFlash('err', 'درصد کارکرد باید عدد باشد.');
    render();
    return;
  }
  const st = statementCopy(project);
  const total = Core.statementGrandTotal(st);
  const amount = Core.mul(total, Core.div(Core.dec(percentText), Core.dec('100')));
  project.statementVersions = project.statementVersions ?? [];
  const version: Core.StatementVersion = {
    id: Core.newId(),
    title: title || `صورت‌وضعیت ${project.statementVersions.length + 1}`,
    role: role === 'consultant' ? 'consultant' : 'contractor',
    percent: percentText,
    amount: Core.decText(amount),
    date: jalaliToday(),
  };
  project.statementVersions.unshift(version);
  touch(project);
  setFlash('ok', `نسخه «${version.title}» ذخیره شد.`);
  render();
}

function addItem(code: string, kind: string): void {
  const project = activeProject();
  if (!project) return;
  const item = items.find((i) => i.code === code && i.rowKind === kind);
  if (!item) return;
  const key = rowKey(item.branch ?? 'abnieh', item.code, item.rowKind);
  if (project.rows.some((r) => rowKey(branchOfRow(r), r.code, r.rowKind) === key)) return;
  const row = Core.rowFromItem(item, project.rows.length, false);
  project.rows.push(row);
  touch(project);
  setFlash('ok', `ردیف ${item.code} اضافه شد.`);
  render();
}

function addItemByCode(code: string, kind: string, rawQty: string): void {
  const project = activeProject();
  if (!project) return;
  const item = items.find((i) => i.code === code && i.rowKind === kind);
  if (!item) return;
  const key = rowKey(item.branch ?? 'abnieh', item.code, item.rowKind);
  if (project.rows.some((r) => rowKey(branchOfRow(r), r.code, r.rowKind) === key)) {
    setFlash('err', `ردیف ${item.code} از قبل در پروژه هست.`);
    render();
    return;
  }
  const qtyText = rawQty.trim() === '' ? '0' : Jalali.parseNumberText(rawQty);
  if (qtyText === null) {
    setFlash('err', 'مقدار باید عدد باشد.');
    render();
    return;
  }
  if (Core.dec(qtyText) < 0n) {
    setFlash('err', 'مقدار نباید منفی باشد.');
    render();
    return;
  }
  const row = Core.rowFromItem(item, project.rows.length, false);
  row.quantity = qtyText;
  // Keep the empty dimension table: the typed quantity stays until the user fills dimensions.
  row.quantityMode = 'manual';
  project.rows.push(row);
  itemCodeQuery = '';
  touch(project);
  setFlash('ok', `ردیف ${item.code} با مقدار ${qtyText} به صورت‌وضعیت اضافه شد.`);
  render();
}

function addCustomRow(): void {
  const project = activeProject();
  if (!project) return;
  const value = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value ?? '';
  const codeRaw = value('custom-code');
  const title = value('custom-title').trim();
  const unit = value('custom-unit').trim();
  const pricing = value('custom-pricing') as Core.Pricing;
  const rowKind = value('custom-kind') as Core.RowKind;
  const priceText = Jalali.parseNumberText(value('custom-price'));
  const qtyText = Jalali.parseNumberText(value('custom-qty'));
  if (!Core.ItemCode.isValid(codeRaw)) {
    setFlash('err', 'کد نامعتبر است: فقط رقم و خط تیره، دست‌کم دو رقم، بدون خط تیره در ابتدا یا انتها (مثل 50-205).');
    render();
    return;
  }
  if (!title) {
    setFlash('err', 'شرح آیتم را بنویس.');
    render();
    return;
  }
  if (priceText === null || qtyText === null) {
    setFlash('err', 'بهای واحد و مقدار باید عدد باشند (مقدار منفی مجاز نیست).');
    render();
    return;
  }
  if (Core.dec(qtyText) < 0n) {
    setFlash('err', 'مقدار نباید منفی باشد.');
    render();
    return;
  }
  if (rowKind !== 'minus' && pricing === 'unit' && Core.dec(priceText) < 0n) {
    setFlash('err', 'بهای واحد منفی فقط برای ردیف کسربها مجاز است.');
    render();
    return;
  }
  const code = Core.ItemCode.normalize(codeRaw);
  const custom: Core.Row = {
    id: Core.newId(),
    code,
    title,
    unit,
    chapter: Core.ItemCode.chapter(code),
    group: Core.ItemCode.group(code),
    rowKind,
    pricing,
    unitPrice: pricing === 'star' ? priceText : priceText,
    appendix: false,
    quantity: qtyText,
    isPayaKar: Boolean((document.getElementById('custom-payakar') as HTMLInputElement | null)?.checked),
    noAdjustment: false,
    quantityMode: 'manual',
    subrows: [Core.newSubrow()],
  };
  project.rows.push(custom);
  touch(project);
  setFlash('ok', `ردیف دستی ${code} اضافه شد.`);
  render();
}

function makeStatement(): void {
  const project = activeProject();
  if (!project) return;
  project.section = 'statement';
  touch(project);
  setFlash('ok', 'بخش پروژه روی «صورت‌وضعیت» گذاشته شد؛ پای کار ۷۰٪ اعمال می‌شود.');
  render();
}

function makePeriods(): void {
  const project = activeProject();
  if (!project) return;
  const prevRaw = (document.getElementById('stmt-prev-date') as HTMLInputElement | null)?.value ?? '';
  const curRaw = (document.getElementById('stmt-cur-date') as HTMLInputElement | null)?.value ?? '';
  const prev = normalizeDateText(prevRaw);
  const cur = normalizeDateText(curRaw);
  if (prev === null || cur === null) {
    setFlash('err', 'هر دو تاریخ را درست وارد کن. نمونه: 1404/01/01');
    render();
    return;
  }
  const periods = Core.interpolatePeriods(prev, cur);
  if (periods.length === 0) {
    setFlash('err', 'بازه تاریخ معتبر نیست (تاریخ فعلی باید بعد از تاریخ قبلی باشد).');
    render();
    return;
  }
  project.adjustment.periods = periods.map((p) => ({
    fromDate: p.fromDate,
    toDate: p.toDate,
    coefficient: String(p.days),
    indexValue: project.adjustment.interimIndex || '1',
  }));
  project.adjustment.enabled = true;
  touch(project);
  setFlash('ok', `${periods.length} دوره سه‌ماهه از اینترپوله ساخته شد. شاخص هر دوره را وارد کن.`);
  render();
}

// ---------------------------------------------------------------------------
// Field updates
// ---------------------------------------------------------------------------

function setProjectPath(project: Core.Project, path: string, rawValue: string, isCheckbox: boolean): void {
  const value = rawValue.trim();
  if (path === 'details') {
    project.details = rawValue;
    return;
  }
  if (path === 'section') {
    project.section = value as Core.Project['section'];
    return;
  }
  if (path === 'name') {
    project.name = value || project.name;
    return;
  }
  if (path === 'statementPercent') {
    const n = Jalali.parseNumberText(rawValue);
    if (n === null || Core.dec(n) < 0n) {
      setFlash('err', 'درصد کارکرد باید عدد نامنفی باشد.');
      return;
    }
    project.statementPercent = n;
    return;
  }
  if (path.startsWith('contract.')) {
    const key = path.slice('contract.'.length) as keyof Core.ContractInfo;
    if (key === 'subjectToAdjustment') {
      project.contract.subjectToAdjustment = isCheckbox;
    } else if (key === 'durationDays') {
      const n = Jalali.parseIntegerText(value);
      project.contract.durationDays = n === null ? '0' : String(Math.max(0, n));
    } else if (key === 'amount') {
      const n = Jalali.parseNumberText(value);
      project.contract.amount = n === null ? '0' : n;
    } else if (key === 'startDate' || key === 'endDate') {
      if (value !== '') {
        const fixed = normalizeDateText(value);
        if (fixed === null) {
          setFlash('err', 'تاریخ نامعتبر است. نمونه درست: 1404/01/01');
          return;
        }
        (project.contract as any)[key] = fixed;
      } else {
        (project.contract as any)[key] = '';
      }
    } else if (key === 'workshopEnabled') {
      project.contract.workshopEnabled = isCheckbox;
    } else if (key === 'workshopMode') {
      project.contract.workshopMode = value === 'fixed' ? 'fixed' : 'percent';
    } else if (key === 'workshopAmount') {
      const n = Jalali.parseNumberText(value);
      project.contract.workshopAmount = n === null || Core.dec(n) < 0n ? '0' : n;
    } else {
      (project.contract as any)[key] = rawValue;
    }
    return;
  }
  if (path.startsWith('coefficients.')) {
    const rest = path.slice('coefficients.'.length);
    if (rest === 'roundingStep') {
      if (value === '') {
        project.coefficients.roundingStep = '';
        return;
      }
      const n = Jalali.parseIntegerText(value);
      if (n === null || n < 0 || n > 12) {
        setFlash('err', 'تعداد ارقام اعشار باید عدد صحیح بین ۰ تا ۱۲ باشد.');
        return;
      }
      project.coefficients.roundingStep = String(n);
      return;
    }
    if (rest.startsWith('chapterFactors.')) {
      const chapter = rest.slice('chapterFactors.'.length);
      if (value === '') delete project.coefficients.chapterFactors[chapter];
      else {
        const n = Jalali.parseNumberText(value);
        if (n === null) {
          setFlash('err', 'ضریب فصل باید عدد باشد.');
          return;
        }
        project.coefficients.chapterFactors[chapter] = n;
      }
      return;
    }
    if (rest.startsWith('itemTypeFactors.')) {
      const type = rest.slice('itemTypeFactors.'.length);
      if (value === '') delete project.coefficients.itemTypeFactors[type];
      else {
        const n = Jalali.parseNumberText(value);
        if (n === null) {
          setFlash('err', 'ضریب نوع آیتم باید عدد باشد.');
          return;
        }
        project.coefficients.itemTypeFactors[type] = n;
      }
      return;
    }
    const allowed: (keyof Core.Coefficients)[] = ['listFactor', 'overhead', 'logical', 'difficulty', 'tunnelDifficulty', 'payaKarFactor', 'regionFactor'];
    if (allowed.includes(rest as keyof Core.Coefficients)) {
      if (value === '') {
        (project.coefficients as any)[rest] = '';
        return;
      }
      const n = Jalali.parseNumberText(value);
      if (n === null) {
        setFlash('err', 'ضریب باید عدد باشد.');
        return;
      }
      (project.coefficients as any)[rest] = n;
    }
  }
}

function updateRow(row: Core.Row, field: string, rawValue: string, isCheckbox: boolean): boolean {
  if (field === 'quantity' || field === 'unitPrice') {
    const raw = rawValue.trim();
    if (field === 'quantity' && raw === '') {
      // Clearing the quantity makes the row manual and zero.
      row.quantity = '';
      row.quantityMode = 'manual';
      return true;
    }
    const n = raw === '' ? '0' : Jalali.parseNumberText(raw);
    if (n === null) {
      setFlash('err', 'مقدار و بهای واحد باید عدد باشند.');
      return false;
    }
    if (field === 'quantity') {
      if (Core.dec(n) < 0n) {
        setFlash('err', 'مقدار نباید منفی باشد.');
        return false;
      }
      // Direct quantity wins over the dimension table.
      row.quantity = n;
      row.quantityMode = 'manual';
      return true;
    }
    (row as any)[field] = n;
    return true;
  }
  if (field === 'isPayaKar' || field === 'noAdjustment') {
    (row as any)[field] = isCheckbox;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------

function handleClick(event: Event): void {
  const target = event.target as HTMLElement | null;
  if (!target) return;
  const button = target.closest('[data-action]') as HTMLElement | null;
  if (!button) return;
  const action = button.dataset.action;
  const project = activeProject();

  if (action === 'view') {
    const openId = button.dataset.open;
    if (openId) store.activeId = openId;
    const report = button.dataset.report;
    if (report) {
      reportKind = report;
      reportPreview = '';
    }
    view = button.dataset.view ?? 'home';
    saveStore();
    render();
    return;
  }
  if (action === 'open-calc-sheet') {
    calcSheetOpen = true;
    render();
    return;
  }
  if (action === 'close-calc-sheet') {
    // Only a direct tap on the dark backdrop or the X button closes the sheet.
    if (button.id === 'calc-sheet-backdrop' && event.target !== button) return;
    calcSheetOpen = false;
    render();
    return;
  }
  if (action === 'calc-tab') {
    const tab = button.dataset.tab === 'sum' ? 'sum' : 'simple';
    if (tab !== calcTab) {
      calcTab = tab;
      refreshCalc();
    }
    return;
  }
  if (action === 'calc-key') {
    calcPressKey(button.dataset.key ?? '');
    return;
  }
  if (action === 'calc-mem') {
    calcMemoryAction(button.dataset.mem ?? '');
    return;
  }
  if (action === 'calc-use-history') {
    const item = calcHistory[Number(button.dataset.index)];
    if (item) {
      calcExpr = item.result.replace(/,/g, '').replace(/−/g, '-');
      calcJustEvaluated = false;
      calcError = '';
      refreshCalc();
    }
    return;
  }
  if (action === 'calc-copy-result') {
    const value = evalCalc(calcExpr);
    const text = value !== null ? formatCalcNumber(value) : calcResult;
    if (text === '') {
      calcError = 'نتیجه‌ای برای کپی نیست.';
      refreshCalc();
      return;
    }
    void copyCalcText(text);
    return;
  }
  if (action === 'calc-sum-add') {
    calcAddSum();
    return;
  }
  if (action === 'calc-sum-remove') {
    const index = Number(button.dataset.index);
    if (Number.isInteger(index) && index >= 0 && index < calcValues.length) {
      calcValues.splice(index, 1);
      saveCalc();
      refreshCalc();
    }
    return;
  }
  if (action === 'calc-sum-clear') {
    calcValues = [];
    calcSumError = '';
    saveCalc();
    refreshCalc();
    return;
  }
  if (action === 'calc-clear-history') {
    calcClearHistory();
    return;
  }
  if (action === 'calc-reset') {
    calcResetAll();
    return;
  }
  if (action === 'calc-copy-sum') {
    void copyCalcText(formatCalcNumber(calcSumTotal()));
    return;
  }
  if (action === 'run-health-check') {
    healthResults = Core.healthChecks(rowsByBranch['abnieh'] ?? [], rowsByBranch['mechanic'] ?? [], rowsByBranch['barghi'] ?? []);
    render();
    return;
  }
  if (action === 'dismiss-calc-notice') {
    const notice = activeCalcNotice();
    if (notice) {
      settings.seenCalcNotice = notice.version;
      saveSettings();
    }
    render();
    return;
  }
  if (action === 'export-backup') {
    exportBackup();
    return;
  }
  if (action === 'share-backup') {
    void shareBackup();
    return;
  }
  if (action === 'load-sample') {
    ensureSample();
    return;
  }
  if (action === 'create-project') {
    createNewProject();
    return;
  }
  if (action === 'open-project') {
    store.activeId = button.dataset.id ?? store.activeId;
    saveStore();
    view = 'summary';
    render();
    return;
  }
  if (action === 'delete-project') {
    const id = button.dataset.id;
    const found = store.projects.find((p) => p.id === id);
    if (!found) return;
    if (!window.confirm(`پروژه «${found.name}» حذف شود؟`)) return;
    store.projects = store.projects.filter((p) => p.id !== id);
    if (store.activeId === id) store.activeId = store.projects[0]?.id ?? null;
    saveStore();
    setFlash('ok', 'پروژه حذف شد.');
    render();
    return;
  }
  if (!project) return;

  if (action === 'add-item') {
    addItem(button.dataset.code ?? '', button.dataset.kind ?? 'base');
    return;
  }
  if (action === 'add-by-code') {
    const wrap = button.closest('.lookup-item');
    const qtyInput = wrap?.querySelector('[data-lookup-qty]') as HTMLInputElement | null;
    addItemByCode(button.dataset.code ?? '', button.dataset.kind ?? 'base', qtyInput?.value ?? '');
    return;
  }
  if (action === 'remove-row') {
    const id = button.dataset.id;
    // Remove the row and its dependent plus/minus rows.
    project.rows = project.rows.filter((r) => r.id !== id && r.parentRowId !== id);
    touch(project);
    render();
    return;
  }
  if (action === 'add-custom') {
    addCustomRow();
    return;
  }
  if (action === 'confirm-rows') {
    for (const r of project.rows) {
      if (!r.subrows || r.subrows.length === 0) r.subrows = [Core.newSubrow()];
      Core.syncRowQuantity(r);
    }
    const incomplete = project.rows.filter((r) => Core.rowQuantity(r) === 0n);
    touch(project);
    if (incomplete.length > 0) {
      setFlash('err', `ابتدا مقدار یا ابعاد را کامل کنید. ${incomplete.length} ردیف هنوز مقدار ندارد.`);
    } else {
      const totals = Core.bookletsTotals(project);
      setFlash('ok', `ردیف‌ها تایید شد. جمع کل: ${money(totals.grandTotal)} ریال`);
    }
    render();
    return;
  }
  if (action === 'go-financial') {
    for (const r of project.rows) {
      if (!r.subrows || r.subrows.length === 0) r.subrows = [Core.newSubrow()];
      Core.syncRowQuantity(r);
    }
    touch(project);
    view = 'financial';
    render();
    return;
  }
  if (action === 'show-more-rows') {
    rowLimit += 60;
    render();
    return;
  }
  if (action === 'make-statement') {
    makeStatement();
    return;
  }
  if (action === 'make-periods') {
    makePeriods();
    return;
  }
  if (action === 'add-period') {
    project.adjustment.periods.push({ fromDate: '', toDate: '', coefficient: '1', indexValue: project.adjustment.interimIndex || '1' });
    touch(project);
    render();
    return;
  }
  if (action === 'remove-period') {
    const index = Number(button.dataset.index);
    project.adjustment.periods.splice(index, 1);
    touch(project);
    render();
    return;
  }
  if (action === 'save-statement-version') {
    saveStatementVersion();
    return;
  }
  if (action === 'remove-statement-version') {
    const id = button.dataset.id;
    project.statementVersions = (project.statementVersions ?? []).filter((v) => v.id !== id);
    touch(project);
    render();
    return;
  }
  if (action === 'preview-report') {
    reportPreview = buildReportHtml(project, reportKind);
    render();
    return;
  }
  if (action === 'print-report') {
    const kindSel = document.getElementById('report-kind') as HTMLSelectElement | null;
    if (kindSel) reportKind = kindSel.value;
    const printArea = document.getElementById('print-area');
    if (printArea) {
      printArea.innerHTML = buildReportHtml(project, reportKind);
    }
    window.print();
    return;
  }
}

function handleChange(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLSelectElement | null;
  if (!target) return;
  const isCheckbox = target instanceof HTMLInputElement && target.type === 'checkbox';
  const checked = isCheckbox ? (target as HTMLInputElement).checked : false;

  if (target.dataset.action === 'switch-project') {
    store.activeId = target.value;
    saveStore();
    render();
    return;
  }
  if (target.id === 'setting-payakar') {
    settings.applyPayaKar = checked;
    saveSettings();
    setFlash('ok', checked ? 'محاسبه مصالح پای کار روشن شد.' : 'محاسبه مصالح پای کار خاموش شد.');
    render();
    return;
  }
  if (target.dataset.branchToggle !== undefined) {
    const project = store.projects.find((p) => p.id === target.dataset.id);
    if (!project) return;
    const branch = target.dataset.branch ?? '';
    const set = new Set(projectBranches(project));
    if (checked) set.add(branch);
    else set.delete(branch);
    if (set.size === 0) {
      set.add('abnieh');
      setFlash('err', 'دست‌کم یک رشته باید روشن بماند.');
    }
    project.branches = BRANCHES.map((b) => b.id).filter((id) => set.has(id));
    touch(project);
    render();
    return;
  }
  if (target.id === 'backup-file') {
    importBackup(target as HTMLInputElement);
    return;
  }
  if (target.id === 'report-kind') {
    reportKind = target.value;
    reportPreview = '';
    render();
    return;
  }
  if (target.id === 'price-list') {
    selectedBranch = target.value;
    refreshSelectedItems();
    searchQuery = '';
    itemCodeQuery = '';
    rowLimit = 60;
    render();
    return;
  }
  if (target.id === 'row-chapter') {
    rowChapter = target.value;
    rowLimit = 60;
    render();
    return;
  }
  const project = activeProject();
  if (!project) return;

  if (target.dataset.relatedToggle !== undefined) {
    const parentId = target.dataset.parentId ?? '';
    const code = target.dataset.code ?? '';
    const kind = target.dataset.kind ?? '';
    const parent = project.rows.find((r) => r.id === parentId);
    if (!parent) return;
    if (checked) {
      const branchItems = rowsByBranch[branchOfRow(parent)] ?? [];
      const item = branchItems.find((i) => i.code === code && i.rowKind === kind);
      if (!item) return;
      const exists = project.rows.some((r) => r.parentRowId === parentId && r.code === code && r.rowKind === kind);
      if (exists) return;
      const row = Core.rowFromItem(item, project.rows.length, false);
      row.parentRowId = parentId;
      row.quantityMode = 'manual';
      row.quantity = Core.decText(Core.rowQuantity(parent));
      row.subrows = [Core.newSubrow()];
      // Place the dependent row right after the parent (and its other dependents).
      let insertAt = project.rows.findIndex((r) => r.id === parentId) + 1;
      for (let i = insertAt; i < project.rows.length; i += 1) {
        if (project.rows[i].parentRowId === parentId) insertAt = i + 1;
      }
      project.rows.splice(insertAt, 0, row);
      touch(project);
      setFlash('ok', `ردیف وابسته ${item.code} اضافه شد.`);
    } else {
      project.rows = project.rows.filter((r) => !(r.parentRowId === parentId && r.code === code && r.rowKind === kind));
      touch(project);
    }
    render();
    return;
  }

  if (target.dataset.projectField) {
    const pf = target.dataset.projectField;
    const isDate = target.hasAttribute('data-date');
    const invalidDate = isDate && target.value.trim() !== '' && normalizeDateText(target.value) === null;
    setProjectPath(project, pf, target.value, checked);
    touch(project);
    // Text and number fields are already saved live; re-rendering on blur would steal the next tap.
    if (isCheckbox || target.tagName === 'SELECT' || invalidDate) render();
    return;
  }
  if (target.dataset.rowId && target.dataset.subrowId && target.dataset.subrowField) {
    const row = project.rows.find((r) => r.id === target.dataset.rowId);
    const sub = row?.subrows?.find((s) => s.id === target.dataset.subrowId);
    if (!row || !sub) return;
    const field = target.dataset.subrowField as keyof Core.MeasurementSubrow;
    if (field === 'id') return;
    const raw = target.value.trim();
    const n = raw === '' ? '' : Jalali.parseNumberText(raw);
    if (n === null) {
      setFlash('err', 'تعداد، طول، عرض و ارتفاع باید عدد باشند.');
      render();
      return;
    }
    if (n !== '' && Core.dec(n) < 0n) {
      setFlash('err', 'تعداد، طول، عرض و ارتفاع نباید منفی باشند.');
      render();
      return;
    }
    (sub as any)[field] = n;
    row.quantityMode = 'dimensions';
    Core.syncRowQuantity(row);
    touch(project);
    syncRowDom(target as HTMLInputElement, row);
    return;
  }
  if (target.dataset.rowId && target.dataset.rowField) {
    const row = project.rows.find((r) => r.id === target.dataset.rowId);
    if (!row) return;
    const ok = updateRow(row, target.dataset.rowField, target.value, checked);
    if (ok) {
      touch(project);
      syncRowDom(target as HTMLInputElement, row);
    }
    // Only checkbox toggles need a redraw; number fields are already live.
    if (!ok || isCheckbox) render();
    return;
  }
  if (target.dataset.adjustmentField) {
    const field = target.dataset.adjustmentField;
    if (field === 'enabled') {
      project.adjustment.enabled = checked;
    } else if (field === 'postCompletionMethod') {
      project.adjustment.postCompletionMethod = target.value;
    } else {
      const n = Jalali.parseNumberText(target.value);
      if (n === null) {
        setFlash('err', 'مقدار تعدیل باید عدد باشد.');
        render();
        return;
      }
      (project.adjustment as any)[field] = n;
    }
    touch(project);
    if (isCheckbox || target.tagName === 'SELECT') render();
    return;
  }
  if (target.dataset.periodIndex !== undefined && target.dataset.periodField) {
    const index = Number(target.dataset.periodIndex);
    const period = project.adjustment.periods[index];
    if (!period) return;
    const field = target.dataset.periodField;
    if (field === 'fromDate' || field === 'toDate') {
      if (target.value !== '') {
        const fixed = normalizeDateText(target.value);
        if (fixed === null) {
          setFlash('err', 'تاریخ دوره نامعتبر است. نمونه درست: 1404/01/01');
          render();
          return;
        }
        (period as any)[field] = fixed;
      } else {
        (period as any)[field] = '';
      }
    } else {
      const n = Jalali.parseNumberText(target.value);
      if (n === null) {
        setFlash('err', 'شاخص و وزن باید عدد باشند.');
        render();
        return;
      }
      (period as any)[field] = n;
    }
    touch(project);
  }
}

/** Refresh the row line (quantity, amount, dimmed dimensions) without rebuilding the page. */
function syncRowDom(target: HTMLInputElement, row: Core.Row): void {
  const tr = target.closest('tr');
  if (!tr) return;
  const manual = row.quantityMode === 'manual';
  const qty = tr.querySelector('[data-row-field="quantity"]') as HTMLInputElement | null;
  if (qty && qty !== target && target.dataset.subrowField) {
    qty.value = numVal(row.quantity);
  } else if (qty && qty !== target && row.quantityMode !== 'manual') {
    qty.value = numVal(row.quantity);
  }
  const amountCell = tr.querySelector('.row-amount');
  if (amountCell) amountCell.textContent = money(Core.baseAmount(row));
  for (const el of tr.querySelectorAll('input.dim')) el.classList.toggle('dims-locked', manual);
  if (qty) qty.classList.toggle('manual', manual);
}

/** Save every edit immediately (localStorage), so moving between views never loses a value. */
function liveUpdate(target: HTMLInputElement): void {
  const project = activeProject();
  if (!project) return;
  if (target.type === 'checkbox' || target.tagName === 'SELECT') return;
  let dirty = false;
  const raw = target.value.trim();

  // Dates: live mask for the numeric keypad; 8 digits become 1404/01/01.
  if (target.hasAttribute('data-date')) {
    const masked = formatDateInput(target.value);
    if (masked !== target.value) target.value = masked;
    const fixed = normalizeDateText(masked);
    const pf = target.dataset.projectField;
    if (pf === 'contract.startDate' || pf === 'contract.endDate') {
      const key = pf === 'contract.startDate' ? 'startDate' : 'endDate';
      if (masked === '') {
        project.contract[key] = '';
        dirty = true;
      } else if (fixed) {
        project.contract[key] = fixed;
        dirty = true;
      }
    } else if (target.dataset.periodIndex !== undefined && (target.dataset.periodField === 'fromDate' || target.dataset.periodField === 'toDate')) {
      const period = project.adjustment.periods[Number(target.dataset.periodIndex)];
      if (period) {
        const field = target.dataset.periodField as 'fromDate' | 'toDate';
        if (masked === '') {
          period[field] = '';
          dirty = true;
        } else if (fixed) {
          period[field] = fixed;
          dirty = true;
        }
      }
    }
    if (dirty) touch(project);
    return;
  }

  const pf = target.dataset.projectField;
  if (pf) {
    if (pf === 'details' || pf === 'name' || pf.startsWith('contract.title') || (pf.startsWith('contract.') && !target.classList.contains('num'))) {
      const key = pf === 'details' || pf === 'name' ? pf : '';
      if (key) {
        (project as any)[key] = pf === 'details' ? target.value : target.value.trim() || project.name;
        touch(project);
      } else {
        const snap = JSON.stringify(project.contract);
        setProjectPath(project, pf, target.value, false);
        if (JSON.stringify(project.contract) !== snap) touch(project);
      }
      return;
    }
    if (pf === 'statementPercent' || pf.startsWith('contract.') || pf.startsWith('coefficients.')) {
      if (pf === 'statementPercent') {
        const snap = project.statementPercent;
        setProjectPath(project, pf, target.value, false);
        if (project.statementPercent !== snap) touch(project);
      } else if (pf.startsWith('contract.')) {
        const snap = JSON.stringify(project.contract);
        setProjectPath(project, pf, target.value, false);
        if (JSON.stringify(project.contract) !== snap) touch(project);
      } else {
        const snap = JSON.stringify(project.coefficients);
        setProjectPath(project, pf, target.value, false);
        if (JSON.stringify(project.coefficients) !== snap) touch(project);
      }
    }
    return;
  }

  if (target.dataset.rowId && target.dataset.subrowField) {
    const row = project.rows.find((r) => r.id === target.dataset.rowId);
    const sub = row?.subrows?.[0];
    if (!row || !sub) return;
    const field = target.dataset.subrowField as keyof Core.MeasurementSubrow;
    if (field === 'id') return;
    if (raw === '') {
      (sub as any)[field] = '';
    } else {
      const n = Jalali.parseNumberText(raw);
      if (n === null || Core.dec(n) < 0n) return;
      (sub as any)[field] = n;
    }
    // The last entry wins: typing a dimension switches the row back to the dimension formula.
    row.quantityMode = 'dimensions';
    Core.syncRowQuantity(row);
    touch(project);
    syncRowDom(target, row);
    return;
  }
  if (target.dataset.rowId && target.dataset.rowField) {
    const row = project.rows.find((r) => r.id === target.dataset.rowId);
    if (!row) return;
    const field = target.dataset.rowField;
    if (field === 'quantity') {
      if (raw === '') {
        row.quantity = '';
        row.quantityMode = 'manual';
      } else {
        const n = Jalali.parseNumberText(raw);
        if (n === null || Core.dec(n) < 0n) return;
        // Typing a quantity manually ignores the dimensions until a dimension is edited again.
        row.quantity = n;
        row.quantityMode = 'manual';
      }
    } else if (field === 'unitPrice') {
      if (raw === '') row.unitPrice = '0';
      else {
        const n = Jalali.parseNumberText(raw);
        if (n === null) return;
        row.unitPrice = n;
      }
    } else {
      return;
    }
    touch(project);
    syncRowDom(target, row);
    return;
  }
  if (target.dataset.adjustmentField) {
    const field = target.dataset.adjustmentField;
    if (field === 'baseIndex' || field === 'contractCoefficient' || field === 'interimIndex' || field === 'postCompletionAverage') {
      const n = Jalali.parseNumberText(raw);
      if (n === null) return;
      (project.adjustment as any)[field] = n;
      touch(project);
    }
    return;
  }
  if (target.dataset.periodIndex !== undefined && target.dataset.periodField) {
    const period = project.adjustment.periods[Number(target.dataset.periodIndex)];
    if (!period) return;
    const field = target.dataset.periodField;
    if (field === 'indexValue' || field === 'coefficient') {
      const n = Jalali.parseNumberText(raw);
      if (n === null) return;
      (period as any)[field] = n;
      touch(project);
    }
  }
}

function handleInput(event: Event): void {
  const target = event.target as HTMLInputElement | null;
  if (!target) return;
  const calcField = target.dataset.calc;
  if (calcField === 'expr') {
    calcExpr = target.value;
    calcJustEvaluated = false;
    calcError = '';
    return;
  }
  if (calcField === 'sum-input') {
    calcSumInput = target.value;
    calcSumError = '';
    return;
  }
  if (target.id === 'item-search') {
    searchQuery = target.value;
    const box = document.getElementById('search-results');
    if (box) box.innerHTML = searchResultsHtml();
    return;
  }
  if (target.id === 'item-code') {
    itemCodeQuery = target.value;
    const box = document.getElementById('item-lookup-result');
    if (box) box.innerHTML = itemLookupHtml();
    return;
  }
  if (target.id === 'row-query') {
    rowQuery = target.value;
    rowLimit = 60;
    const project = activeProject();
    const list = document.getElementById('row-list');
    if (project && list) list.innerHTML = projectRowsListHtml(project);
    return;
  }
  // Live thousands separators for every numeric field (dates, codes and rounding digits are skipped).
  if (target.classList.contains('num') && !target.hasAttribute('data-date') && !target.hasAttribute('data-code') && !target.hasAttribute('data-no-format')) {
    const formatted = formatNumberInput(target.value);
    if (formatted !== target.value) {
      target.value = formatted;
      try {
        target.setSelectionRange(formatted.length, formatted.length);
      } catch {
        /* some input types have no selection */
      }
    }
  }
  liveUpdate(target);
}

function handleKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null;
  if (event.key === 'Escape' && calcSheetOpen) {
    calcSheetOpen = false;
    render();
    return;
  }
  if (event.key === 'Enter') {
    if (target?.id === 'new-project-name') {
      createNewProject();
      return;
    }
    if (target?.dataset?.calc === 'expr') {
      event.preventDefault();
      calcEvaluate();
      return;
    }
    if (target?.dataset?.calc === 'sum-input') {
      event.preventDefault();
      calcAddSum();
    }
  }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function boot(): Promise<void> {
  loadSettings();
  loadStore();
  loadCalc();
  await loadData();
  document.addEventListener('click', handleClick);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleInput);
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', syncCalcViewport);
  // Session data for the calculator is cleared when the app or tab is closed (also on iOS force close).
  window.addEventListener('pagehide', () => {
    try {
      clearCalcState(sessionStorage);
      calcMemory = 0;
      calcHistory = [];
      calcValues = [];
    } catch {
      /* ignore */
    }
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncCalcViewport);
    window.visualViewport.addEventListener('scroll', syncCalcViewport);
  }
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

void boot();
