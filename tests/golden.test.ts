// Golden tests for the TexaMobile web calculation core (run: node tests/golden.test.ts from web/).
// These numbers are fixed reference values. If one fails, the deploy must stop.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createProject, createSampleProject, chapterTotals, bookletsTotals, statementGrandTotal,
  statementPercentAmount, workshopAmount, totalFactor, decText, healthChecks,
  setApplyPayaKar, Settings,
} from '../src/core.ts';
import * as Jalali from '../src/jalali.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
function loadItems(file: string, branch?: string) {
  const raw = JSON.parse(fs.readFileSync(path.join(here, '..', 'public/data', file), 'utf8'));
  return raw.map((r: any[]) => ({
    code: r[0], title: r[1], unit: r[2], chapter: r[3], group: r[4],
    rowKind: r[5], pricing: r[6], unitPrice: String(r[7]), appendix: r[8] === 1,
    ...(branch ? { branch } : {}),
  }));
}
const abnieh = loadItems('rows-1404.abnieh.json');
const mechanic = loadItems('rows-1404.mechanic.json', 'mechanic');
const barghi = loadItems('rows-1404.barghi.json', 'barghi');

let failed = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' => ' + actual + (ok ? '' : ' (expected ' + expected + ')'));
}

// --- Golden 1404 sample project -------------------------------------------------
// Estimate sample 1404: payaKar off, no coefficients.
setApplyPayaKar(false);
const sample = createSampleProject(abnieh, true);
check('golden: estimate sample 1404 (payaKar off, no coefficients)', decText(bookletsTotals(sample).grandTotal), '216839406070');

// Statement sample 1404: payaKar on.
sample.section = 'statement';
setApplyPayaKar(true);
check('golden: statement sample 1404 (payaKar on)', decText(statementGrandTotal(sample)), '210736675270');

// Statement 100% with payaKar off equals the estimate total.
setApplyPayaKar(false);
check('golden: statement sample 1404 at 100% equals estimate', decText(statementGrandTotal(sample)), '216839406070');

// --- Golden overhead / workshop project ----------------------------------------
// Row 100,000 with region 1.16 × overhead 1.30 × list 1.50 = 2.262.
const p = createProject('golden overhead');
p.coefficients.regionFactor = '1.16';
p.coefficients.overhead = '1.30';
p.coefficients.listFactor = '1.50';
p.rows = [
  { id: 'g1', code: '080101', title: 'کار', unit: 'مترمکعب', chapter: '08', group: '01', rowKind: 'base', pricing: 'unit', unitPrice: '1000', appendix: false, quantity: '100', quantityMode: 'manual', isPayaKar: false, noAdjustment: false },
];
check('golden: total factor 1.16 × 1.30 × 1.50', decText(totalFactor(p.coefficients)), '2.262');
check('golden: chapter total with factor 2.262 for 100,000', decText(chapterTotals(p)[0].final), '226200');

p.contract.workshopEnabled = true;
p.contract.workshopMode = 'percent';
check('golden: workshop 4% = 9,048', decText(workshopAmount(p)), '9048');
check('golden: grand total with 4% = 235,248', decText(bookletsTotals(p).grandTotal), '235248');

const pSt = { ...p, section: 'statement' as const };
check('golden: statement 100% equals grand total = 235,248', decText(statementGrandTotal(pSt)), '235248');
const pSt50 = { ...pSt, statementPercent: '50' };
check(
  'golden: statement 50% = 117,624',
  decText(statementPercentAmount(pSt50, statementGrandTotal(pSt50))),
  '117624'
);

// --- Golden Jalali dates -------------------------------------------------------
// 1404/01/01 (Nowruz 1404) = 2025-03-21 = JDN 2460756.
check('golden: jalali 1404/01/01 roundtrip', Jalali.format(Jalali.d2j(Jalali.j2d(1404, 1, 1))), '1404/01/01');
check('golden: jalali 1404/01/01 is 2025-03-21 (JDN 2460756)', Jalali.j2d(1404, 1, 1), '2460756');
// 1405/10/11 (Dey 1405) = 2027-01-01 = JDN 2461407; the old bug returned 1406/10/11.
check('golden: jalali 1405/10/11 roundtrip', Jalali.format(Jalali.d2j(Jalali.j2d(1405, 10, 11))), '1405/10/11');
check('golden: jalali 1405/10/11 is 2027-01-01 (JDN 2461407)', Jalali.j2d(1405, 10, 11), '2461407');
check('golden: jalali 2027-01-01 is 1405/10/11 (not 1406)', Jalali.format(Jalali.d2j(2461407)), '1405/10/11');
check('golden: jalali 1404/01/01 valid', Jalali.isValid('1404/01/01'), 'true');
check('golden: jalali 1405/10/11 valid', Jalali.isValid('1405/10/11'), 'true');

// --- App health checks (same list as the settings button) ----------------------
setApplyPayaKar(true);
const checks = healthChecks(abnieh, mechanic, barghi);
check('golden: health checks count', checks.length, '7');
for (const c of checks) check('golden: health ' + c.label, c.ok, 'true');
check('golden: health checks restore payaKar setting', Settings.applyPayaKar, 'true');
setApplyPayaKar(false);

process.exit(failed ? 1 : 0);
