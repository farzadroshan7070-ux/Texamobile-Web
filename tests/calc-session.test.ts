// Tests for calculator session storage (run: node tests/calc-session.test.ts from web/).
// History, sum list and memory are session-only. Project data stays in localStorage.
import {
  CALC_KEY,
  emptyCalcState,
  loadCalcState,
  saveCalcState,
  clearCalcState,
  type StorageLike,
} from '../src/calcStorage.ts';

let failed = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = String(actual) === String(expected);
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' => ' + actual + (ok ? '' : ' (expected ' + expected + ')'));
}

// Minimal in-memory Storage that behaves like the browser Storage API.
function makeStorage() {
  const data = new Map<string, string>();
  const storage: StorageLike & { data: Map<string, string> } = {
    data,
    getItem: (k) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
  };
  return storage;
}

const session = makeStorage();
const local = makeStorage();

// --- Session save and load -----------------------------------------------------
saveCalcState(session, {
  memory: 70,
  history: [{ expr: '50+10%', result: '55' }],
  values: ['12.5', '34.2'],
});
const loaded = loadCalcState(session);
check('session: memory loaded', loaded.memory, '70');
check('session: history loaded', loaded.history.length, '1');
check('session: history item', loaded.history[0].expr + '=' + loaded.history[0].result, '50+10%=55');
check('session: sum list loaded', loaded.values.join('+'), '12.5+34.2');
check('session: uses session storage key', session.getItem(CALC_KEY) !== null, 'true');
check('session: localStorage calc key stays empty', local.getItem(CALC_KEY), 'null');

// --- Simulated tab close: sessionStorage.clear() --------------------------------
// Project data is saved in localStorage like the app does.
local.setItem('texamobile-web-v1', JSON.stringify({ projects: [{ name: 'پروژه تست', rows: [{ code: '010101' }] }], activeId: 'p1' }));
local.setItem('texamobile-web-settings-v1', JSON.stringify({ applyPayaKar: false }));

session.clear!();
const afterClose = loadCalcState(session);
check('tab close: calculator memory is zero', afterClose.memory, '0');
check('tab close: calculator history is empty', afterClose.history.length, '0');
check('tab close: calculator sum list is empty', afterClose.values.length, '0');
check('tab close: empty state matches fresh start', JSON.stringify(afterClose), JSON.stringify(emptyCalcState()));

// Project data is still in localStorage after the tab closes.
const projectRaw = local.getItem('texamobile-web-v1');
const project = projectRaw ? JSON.parse(projectRaw) : null;
check('tab close: project rows remain', project?.projects?.[0]?.rows?.length, '1');
check('tab close: project name remains', project?.projects?.[0]?.name, 'پروژه تست');
check('tab close: settings remain', local.getItem('texamobile-web-settings-v1'), '{"applyPayaKar":false}');

// --- Simulated iOS app close: pagehide clears the calculator key -----------------
saveCalcState(session, { memory: 12, history: [{ expr: '1+1', result: '2' }], values: ['1'] });
const pagehideProjectBefore = local.getItem('texamobile-web-v1');
clearCalcState(session);
check('pagehide: calc key removed from session', session.getItem(CALC_KEY), 'null');
check('pagehide: calculator reloads empty', JSON.stringify(loadCalcState(session)), JSON.stringify(emptyCalcState()));
check('pagehide: project data untouched', local.getItem('texamobile-web-v1'), pagehideProjectBefore);
check('pagehide: settings untouched', local.getItem('texamobile-web-settings-v1'), '{"applyPayaKar":false}');

// --- Bad data falls back to empty ------------------------------------------------
session.setItem(CALC_KEY, 'not-json');
check('bad data: falls back to empty', JSON.stringify(loadCalcState(session)), JSON.stringify(emptyCalcState()));

process.exit(failed ? 1 : 0);
