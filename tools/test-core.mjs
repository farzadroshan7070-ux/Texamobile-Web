// Regression test for the web calculation core (run: node tools/test-core.mjs from web/).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createProject, createSampleProject, chapterTotals, bookletsTotals, statementTotal,
  statementWorkBase, statementGrandTotal, projectGrandTotal,
  baseAmount, decText, validateProject, factorFor,
  newSubrow, subrowAmount, rowQuantity, rowFromItem, chapterKeyFor,
  Settings, setApplyPayaKar, grossTotal, workshopAmount, referencedCodes,
  statementPercentAmount, totalFactor,
} from '../src/core.ts';
import * as Jalali from '../src/jalali.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const rows = JSON.parse(fs.readFileSync(path.join(here, '..', 'public/data/rows-1404.abnieh.json'), 'utf8'));
const items = rows.map((r) => ({
  code: r[0], title: r[1], unit: r[2], chapter: r[3], group: r[4],
  rowKind: r[5], pricing: r[6], unitPrice: String(r[7]), appendix: r[8] === 1,
}));

let failed = 0;
function check(name, actual, expected) {
  const ok = String(actual) === String(expected);
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' => ' + actual + (ok ? '' : ' (expected ' + expected + ')'));
}

check('items', items.length, 1565);
const project = createSampleProject(items, true);
const chapters = chapterTotals(project);
const totals = bookletsTotals(project);
check('estimate chapters total', decText(totals.chaptersTotal), '216839406070');
check('estimate chapter 01', decText(chapters.find((c) => c.chapter === '01').final), '27462331900');
check('estimate chapter 08', decText(chapters.find((c) => c.chapter === '08').final), '10530354000');
check('estimate chapter 27', decText(chapters.find((c) => c.chapter === '27').final), '10836542000');
check('estimate chapter 19', decText(chapters.find((c) => c.chapter === '19').final), '31038434050');
check('estimate grand total', decText(totals.grandTotal), '216839406070');
check('equipment total', decText(totals.equipmentTotal), '0');

// PayaKar switch is off by default: statement equals estimate (no payaKar deduction).
check('payaKar default off', Settings.applyPayaKar, 'false');
project.section = 'statement';
check('statement total with payaKar off', decText(statementGrandTotal(project)), '216839406070');
check('statement chapters with payaKar off', decText(bookletsTotals(project).chaptersTotal), '216839406070');

// Turn payaKar on: the old behaviour (70% reduction on appendix-1 rows in statement).
setApplyPayaKar(true);
const stChapters = chapterTotals(project);
const stTotals = bookletsTotals(project);
check('statement chapters total', decText(stTotals.chaptersTotal), '210736675270');
check('statement row total', decText(statementTotal(project)), '210736675270');
check('statement grand total', decText(stTotals.grandTotal), '210736675270');
const ch08 = stChapters.find((c) => c.chapter === '08');
check('statement chapter 08', decText(ch08.final), '9752769000');
check('statement chapter 04', decText(stChapters.find((c) => c.chapter === '04').final), '8339725000');
check('statement chapter 19', decText(stChapters.find((c) => c.chapter === '19').final), '26284496050');
const ch41 = stChapters.find((c) => c.chapter === '41');
check('no chapter 41 in statement totals', ch41 === undefined || ch41.final === 0n, 'true');
const ch99 = chapters.find((c) => c.chapter === '99');
check('chapter 99 excluded from chapters', ch99 === undefined, 'true');

// minus row sample: 270320 qty 30, price -1,037,000 -> -31,110,000
const minusRow = project.rows.find((r) => r.code === '270320');
minusRow.quantity = '30';
minusRow.unitPrice = '-1037000';
check('minus row amount', decText(baseAmount(minusRow)), '-31110000');

// rounding & region factor: 1.23456 * 1.1 with roundingStep 3
const p2 = createProject('t');
p2.coefficients.roundingStep = '3';
p2.coefficients.regionFactor = '1.1';
p2.coefficients.listFactor = '1.23456';

// adjustment sample (ADR-0018): work 100 factor 1.35 + payaKar 200 factor 1.35 * 0.70 = 324
const p3 = createProject('adj');
p3.section = 'statement';
p3.contract.endDate = '1404/12/29';
p3.adjustment.enabled = true;
p3.adjustment.baseIndex = '100';
p3.adjustment.periods = [{ fromDate: '1404/01/01', toDate: '1404/03/31', coefficient: '1', indexValue: '135' }];
p3.rows = [
  { id: 'a', code: '080101', title: 'کار', unit: 'مترمکعب', chapter: '08', group: '01', rowKind: 'base', pricing: 'unit', unitPrice: '1', appendix: false, quantity: '100', isPayaKar: false, noAdjustment: false },
  { id: 'b', code: '410202', title: 'پای کار', unit: 'مترمکعب', chapter: '41', group: '02', rowKind: 'base', pricing: 'unit', unitPrice: '2', appendix: true, quantity: '100', isPayaKar: false, noAdjustment: false },
];
check('adjusted statement total', decText(statementTotal(p3)), '324');
check('statement work base before adjustment', decText(statementWorkBase(p3)), '240');
check('statement grand total with adjustment', decText(statementGrandTotal(p3)), '324');
check('project grand total with adjustment', decText(projectGrandTotal(p3)), '324');
check('estimate grand total unchanged', decText(projectGrandTotal({ ...p3, section: 'estimate' })), '300');
// With payaKar off the appendix row keeps its full price and gets the normal adjustment factor.
setApplyPayaKar(false);
check('adjusted statement total with payaKar off', decText(statementTotal(p3)), '405');
check('statement grand total with payaKar off', decText(statementGrandTotal(p3)), '405');
check('estimate grand total with payaKar off', decText(projectGrandTotal({ ...p3, section: 'estimate' })), '300');
setApplyPayaKar(true);

// dimension subrows (ریز متره): count × length × width × height, quantity = sum of subrows
const emptySub = newSubrow();
check('empty subrow amount', decText(subrowAmount(emptySub)), '0');
check('subrow amount 2x5x3x1', decText(subrowAmount({ id: 's', count: '2', length: '5', width: '3', height: '1' })), '30');
check('subrow amount defaults (empty dims = 1)', decText(subrowAmount({ id: 's', count: '', length: '4', width: '2.5', height: '' })), '10');
check('subrow empty length = 1', decText(subrowAmount({ id: 's', count: '', length: '', width: '3', height: '' })), '3');
check('subrow old defaults count=1 height=1 stay blank', decText(subrowAmount({ id: 's', count: '1', length: '', width: '', height: '1' })), '0');
const dimRow = rowFromItem(items[0], 0, false);
check('new row has one empty subrow', dimRow.subrows.length, 1);
check('new row quantity starts at 0', decText(rowQuantity(dimRow)), '0');
dimRow.subrows[0].length = '5';
dimRow.subrows[0].width = '3';
dimRow.subrows.push({ id: 's2', count: '2', length: '2', width: '2', height: '1' });
const p4 = createProject('dims');
p4.coefficients.roundingStep = '3';
p4.rows = [{ ...dimRow, unitPrice: '10' }];
check('row quantity from subrows', decText(rowQuantity(dimRow)), '23');
check('base amount from subrows', decText(baseAmount(p4.rows[0])), '230');
check('sample rows keep plain quantity', rowFromItem(items[0], 0, true).subrows, 'undefined');
const emptySample = createSampleProject(items);
check('ui sample project starts empty', decText(rowQuantity(emptySample.rows[0])) + '|' + emptySample.rows[0].quantity + '|' + emptySample.rows[0].subrows.length, '0||1');
check('ui sample project total is zero', decText(projectGrandTotal(emptySample)), '0');

// coefficients start empty for every new project; calculation falls back to 1 / 0.70 / 3 digits
const emptyP = createProject('empty coefficients');
check(
  'new project coefficients empty',
  [emptyP.coefficients.listFactor, emptyP.coefficients.regionFactor, emptyP.coefficients.payaKarFactor, emptyP.coefficients.overhead, emptyP.coefficients.logical, emptyP.coefficients.roundingStep].join('|'),
  '|||||'
);
check('empty coefficients factor is 1', decText(factorFor(emptyP.coefficients, '08', 'unit')), '1');
const p5 = createProject('manual coefficients');
p5.rows = [{ id: 'c', code: '080101', title: 'کار', unit: 'مترمکعب', chapter: '08', group: '01', rowKind: 'base', pricing: 'unit', unitPrice: '100', appendix: false, quantity: '2', isPayaKar: false, noAdjustment: false }];
check('empty coefficients keep base amount', decText(chapterTotals(p5)[0].final), '200');
p5.coefficients.listFactor = '1.25';
p5.coefficients.regionFactor = '1.1';
check('manual list and region factor applied', decText(chapterTotals(p5)[0].final), '275');
p5.coefficients.listFactor = '';
p5.coefficients.regionFactor = '';
check('clearing coefficients returns to 1', decText(chapterTotals(p5)[0].final), '200');

// empty project is valid
check('validate empty', validateProject(createProject('x')), 'null');

// Branch packages: mechanical (M chapters) and electrical (E chapters) stay separate from abnieh chapters.
function loadBranch(branch) {
  const raw = JSON.parse(fs.readFileSync(path.join(here, '..', `public/data/rows-1404.${branch}.json`), 'utf8'));
  return raw.map((r) => ({
    code: r[0], title: r[1], unit: r[2], chapter: chapterKeyFor(branch, r[3]), group: r[4],
    rowKind: r[5], pricing: r[6], unitPrice: String(r[7]), appendix: r[8] === 1, branch,
  }));
}
const mechanicItems = loadBranch('mechanic');
const barghiItems = loadBranch('barghi');
check('mechanic items', mechanicItems.length, 1113);
check('barghi items', barghiItems.length, 1521);
check('all items total', items.length + mechanicItems.length + barghiItems.length, 4199);
check('mechanic chapter key', chapterKeyFor('mechanic', '01'), 'M01');
check('barghi chapter key', chapterKeyFor('barghi', '12'), 'E12');
check('abnieh chapter key unchanged', chapterKeyFor('abnieh', '01'), '01');
check('mechanic units clean', mechanicItems.filter((i) => /[0-9۰-۹]/.test(i.unit)).length, 0);
const mechRow = rowFromItem(mechanicItems.find((i) => i.code === '010101'), 0, false);
mechRow.quantity = '2';
delete mechRow.subrows;
const elecRow = rowFromItem(barghiItems.find((i) => i.code === '120101'), 1, false);
elecRow.quantity = '3';
delete elecRow.subrows;
const mix = createProject('mixed booklets');
mix.rows = [mechRow, elecRow];
const mixChapters = chapterTotals(mix);
check('mixed chapter keys', mixChapters.map((c) => c.chapter).join('|'), 'E12|M01');
check('mixed estimate total', decText(bookletsTotals(mix).grandTotal), '6620000');
check('mechanic row keeps branch', bookletsTotals(mix).chaptersTotal, 6620000000000000000n);
check('row branch copied', mechRow.branch, 'mechanic');

// --- new features (v13) ---
// Manual quantity wins over dimensions when typed directly.
const manualRow = { ...dimRow, quantity: '100', quantityMode: 'manual' };
check('manual quantity overrides dimensions', decText(rowQuantity(manualRow)), '100');
const dimsRow = { ...dimRow, quantityMode: 'dimensions' };
check('dimensions quantity still calculated', decText(rowQuantity(dimsRow)), '23');

// Gross total (no coefficients) vs grand total (with coefficients).
const p6 = createProject('gross');
p6.coefficients.listFactor = '1.25';
p6.coefficients.regionFactor = '1.1';
p6.rows = [
  { id: 'g1', code: '080101', title: 'کار', unit: 'مترمکعب', chapter: '08', group: '01', rowKind: 'base', pricing: 'unit', unitPrice: '100', appendix: false, quantity: '2', isPayaKar: false, noAdjustment: false },
  { id: 'g2', code: '080102', title: 'اضافه‌بها', unit: 'مترمکعب', chapter: '08', group: '01', rowKind: 'plus', pricing: 'unit', unitPrice: '10', appendix: false, quantity: '2', isPayaKar: false, noAdjustment: false },
];
check('gross total without coefficients', decText(grossTotal(p6)), '220');
const gTotals = bookletsTotals(p6);
check('grand total with coefficients', decText(gTotals.grandTotal), '302.5');
check('workshop off by default', decText(workshopAmount(p6)) + '|' + decText(gTotals.workshopTotal), '0|0');
check('default contract workshop off', p6.contract.workshopEnabled, 'false');

// Workshop 4% mode: 4% of the grand total after coefficients.
const p7 = createProject('workshop');
p7.coefficients.listFactor = '1.25';
p7.coefficients.regionFactor = '1.1';
p7.rows = p6.rows;
p7.contract.workshopEnabled = true;
p7.contract.workshopMode = 'percent';
check('workshop 4 percent rounded to rial', decText(workshopAmount(p7)), '12');
check('grand total includes workshop', decText(bookletsTotals(p7).grandTotal), '314.5');
// Fixed amount mode.
p7.contract.workshopMode = 'fixed';
p7.contract.workshopAmount = '50';
check('workshop fixed amount', decText(workshopAmount(p7)), '50');
check('grand total includes fixed workshop', decText(bookletsTotals(p7).grandTotal), '352.5');
// Statement: workshop is applied in proportion to the work percent.
p7.section = 'statement';
setApplyPayaKar(false);
const p7st = { ...p7, section: 'statement' };
check('statement total with workshop', decText(statementGrandTotal(p7st)), '352.5');
const p7half = { ...p7st, statementPercent: '50' };
check('statement total at 50 percent', decText(statementPercentAmount(p7half, statementGrandTotal(p7half))), '176.25');
check('statement workshop at 50 percent', decText(statementPercentAmount(p7half, workshopAmount(p7half))), '25');

// Overhead factor is part of the product: region 1.16 × overhead 1.30 × list 1.50 = 2.262.
const p8 = createProject('overhead');
p8.coefficients.regionFactor = '1.16';
p8.coefficients.overhead = '1.30';
p8.coefficients.listFactor = '1.50';
p8.rows = [
  { id: 'o1', code: '080101', title: 'کار', unit: 'مترمکعب', chapter: '08', group: '01', rowKind: 'base', pricing: 'unit', unitPrice: '1000', appendix: false, quantity: '100', isPayaKar: false, noAdjustment: false },
];
check('total factor 1.16*1.30*1.50', decText(totalFactor(p8.coefficients)), '2.262');
check('chapter total includes overhead', decText(chapterTotals(p8)[0].final), '226200');
check('gross total without coefficients unchanged', decText(grossTotal(p8)), '100000');
p8.contract.workshopEnabled = true;
p8.contract.workshopMode = 'percent';
check('workshop 4 percent of coeff grand', decText(workshopAmount(p8)), '9048');
check('grand total with overhead and workshop', decText(bookletsTotals(p8).grandTotal), '235248');
const p8st = { ...p8, section: 'statement' };
setApplyPayaKar(false);
check('statement 100 percent equals estimate grand total', decText(statementGrandTotal(p8st)), decText(bookletsTotals(p8).grandTotal));

// Jalali date conversion (print date bug: 1406/10/11 -> 1405/10/11).
check('jalali roundtrip 1405/10/11', Jalali.format(Jalali.d2j(Jalali.j2d(1405, 10, 11))), '1405/10/11');
check('jalali 1405/10/11 valid', Jalali.isValid('1405/10/11'), 'true');
check('jalali 1404/12/29 valid', Jalali.isValid('1404/12/29'), 'true');
check('jalali 1405/13/01 invalid', Jalali.isValid('1405/13/01'), 'false');

// Related plus/minus codes parsed from titles.
check('referenced codes from title', referencedCodes('کسربها به ردیف های۰۱۰۵۰۲، ۰۱۰۵۰۳ و۰۱۰۵۰۵').join('|'), '010502|010503|010505');
check('referenced codes skip self', referencedCodes('اضافه بها به ردیف 010121', '010121').join('|'), '');

process.exit(failed ? 1 : 0);
