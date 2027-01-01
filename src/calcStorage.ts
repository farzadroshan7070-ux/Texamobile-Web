// Calculator session storage (helper module, no DOM code).
// History, sum list and memory live in sessionStorage only: they disappear when the tab or app closes.
// Project data and settings live in localStorage and are never touched here.

export const CALC_KEY = 'texamobile-web-calc-v1';

export interface CalcHistoryItem {
  expr: string;
  result: string;
}

export interface CalcState {
  memory: number;
  history: CalcHistoryItem[];
  values: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear?(): void;
}

export function emptyCalcState(): CalcState {
  return { memory: 0, history: [], values: [] };
}

export function loadCalcState(storage: StorageLike): CalcState {
  const empty = emptyCalcState();
  try {
    const raw = storage.getItem(CALC_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    const mem = Number(parsed?.memory);
    const memory = Number.isFinite(mem) ? mem : 0;
    const history: CalcHistoryItem[] = Array.isArray(parsed?.history)
      ? parsed.history
          .filter((h: any) => h && typeof h.expr === 'string' && typeof h.result === 'string')
          .slice(0, 5)
          .map((h: any) => ({ expr: h.expr, result: h.result }))
      : [];
    const values: string[] = Array.isArray(parsed?.values)
      ? parsed.values.filter((v: any) => typeof v === 'string' && v.trim() !== '').slice(0, 500)
      : [];
    return { memory, history, values };
  } catch {
    return empty;
  }
}

export function saveCalcState(storage: StorageLike, state: CalcState): void {
  try {
    storage.setItem(
      CALC_KEY,
      JSON.stringify({ memory: String(state.memory), history: state.history.slice(0, 5), values: state.values.slice(0, 500) })
    );
  } catch {
    /* ignore quota or private-mode errors */
  }
}

/** Remove the calculator session data (history, sum list, memory). Other storage keys stay as they are. */
export function clearCalcState(storage: StorageLike): void {
  try {
    storage.removeItem(CALC_KEY);
  } catch {
    /* ignore */
  }
}
