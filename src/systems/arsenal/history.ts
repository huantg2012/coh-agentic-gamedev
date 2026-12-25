import type { InventoryItem, InventoryState } from '@/types/inventory-types';
import { gearOf, baseOf, catalog } from './catalog';

export interface Career {
  seen: number;
  returned: number;
  matured: number;
  first: number;
  carried: number;
  replaced: number;
  lost: number;
  spent: number;
  hits: number;
  wait: number;
  storage: number;
  toFirst: number;
}
export type Metric = keyof Career;
export interface GearHistory {
  runs: number;
  byBase: Record<string, Career>;
  current: Record<string, { since: number; worn: boolean }>;
  last: Partial<Career>;
}
const blank = (): Career => ({
  seen: 0,
  returned: 0,
  matured: 0,
  first: 0,
  carried: 0,
  replaced: 0,
  lost: 0,
  spent: 0,
  hits: 0,
  wait: 0,
  storage: 0,
  toFirst: 0,
});
export const historyFor = (s: InventoryState): GearHistory =>
  (s.gearHistory ??= { runs: 0, byBase: {}, current: {}, last: {} });
export function validHistory(h?: GearHistory) {
  const ok = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (h === undefined) return true;
  return (
    !!(h && ok(h.runs) && h.byBase && h.last && h.current) &&
    Object.entries(h.current).every(
      ([id, row]) => !!id && !!row && ok(row.since) && row.since <= h.runs && typeof row.worn === 'boolean',
    ) &&
    Object.entries(h.byBase).every(
      ([k, row]) => catalog[k] && !!row && Object.keys(blank()).every((key) => ok(row[key as Metric])),
    ) &&
    Object.entries(h.last).every(([k, n]) => Object.prototype.hasOwnProperty.call(blank(), k) && ok(n))
  );
}
export function count(s: InventoryState, item: InventoryItem, key: Metric, n = 1) {
  const g = gearOf(item),
    b = g && baseOf(g);
  if (!b) return;
  const h = historyFor(s),
    row = (h.byBase[b.id] ??= blank());
  row[key] += n;
  h.last[key] = (h.last[key] ?? 0) + n;
  if (key === 'lost' || key === 'spent') delete h.current[item.id];
  if (key === 'returned') h.current[item.id] = { since: h.runs, worn: false };
}
export function depart(s: InventoryState) {
  const h = historyFor(s);
  h.last = {};
  h.runs++;
  for (const i of s.items) {
    const g = gearOf(i);
    if (!g) continue;
    const info = (h.current[i.id] ??= { since: h.runs, worn: false });
    if (i.location.kind === 'carried') {
      count(s, i, 'carried');
      if (!info.worn) {
        info.worn = true;
        count(s, i, 'first');
        count(s, i, 'toFirst', h.runs - info.since);
      }
    } else if (g.stage === 'defense') count(s, i, 'wait');
    else count(s, i, 'storage');
  }
}
