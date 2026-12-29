import type { InventoryItem, InventoryState } from '@/types/inventory-types';
import { qualities } from '@/generated/arsenal-data';
import { gearOf, baseOf, catalog } from './catalog';
import { gearQuality } from './describe';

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
const gradeBlank = () => ({
  seen: 0, taken: 0, returned: 0, carried: 0, first: 0, lost: 0, spent: 0, recovered: 0, recoveryRuns: 0,
});
type GradeCount = ReturnType<typeof gradeBlank>;
type GradeRow = GradeCount & { lostAt?: number };
type BaseRow = Career & { byGrade?: Record<number, GradeRow> };
export interface GearHistory {
  runs: number;
  byBase: Record<string, BaseRow>;
  current: Record<string, { since: number; worn: boolean; fromReturn?: true }>;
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

/** Ranks are the public 1..4 identifiers. Old, undifferentiated totals stay
 * in byBase. Never count a starter or an existing stash item as a first trip
 * made with a graded return. An open loss has no recovery time yet. */
export function gradeStats(h: GearHistory | undefined, rank: number, baseId?: string) {
  const total = gradeBlank();
  const bases = baseId ? [h?.byBase[baseId]] : Object.values(h?.byBase ?? {});
  for (const base of bases) {
    const row = base?.byGrade?.[rank];
    if (row) for (const key of Object.keys(total) as (keyof GradeCount)[]) total[key] += row[key];
  }
  return {
    ...total,
    returnRate: total.seen ? total.returned / total.seen : undefined,
    firstRate: total.returned ? total.first / total.returned : undefined,
    recoveryAverage: total.recovered ? total.recoveryRuns / total.recovered : undefined,
  };
}
export function validHistory(h?: GearHistory) {
  const ok = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (h === undefined) return true;
  const validGrades = (rows: BaseRow['byGrade']) => rows === undefined || (
    !!rows && typeof rows === 'object' && !Array.isArray(rows) &&
    Object.entries(rows).every(([rank, row]) =>
      qualities.some(q => String(q.quality_rank) === rank) && !!row &&
      Object.keys(gradeBlank()).every(key => ok(row[key as keyof GradeCount])) &&
      row.first <= row.returned && row.recovered <= row.lost && row.recovered <= row.returned &&
      (row.lostAt === undefined || (ok(row.lostAt) && row.lostAt <= h.runs))
    )
  );
  return (
    !!(h && ok(h.runs) && h.byBase && h.last && h.current) &&
    Object.entries(h.current).every(
      ([id, row]) => !!id && !!row && ok(row.since) && row.since <= h.runs && typeof row.worn === 'boolean'
        && (row.fromReturn === undefined || row.fromReturn === true),
    ) &&
    Object.entries(h.byBase).every(
      ([k, row]) => catalog[k] && !!row && Object.keys(blank()).every((key) => ok(row[key as Metric])) && validGrades(row.byGrade),
    ) &&
    Object.entries(h.last).every(([k, n]) => Object.prototype.hasOwnProperty.call(blank(), k) && ok(n))
  );
}
export function count(s: InventoryState, item: InventoryItem, key: Metric | 'taken', n = 1) {
  const g = gearOf(item),
    b = g && baseOf(g);
  if (!g || !b) return;
  const h = historyFor(s),
    row: BaseRow = (h.byBase[b.id] ??= blank());
  if (key === 'seen' || key === 'taken' || key === 'returned' || key === 'lost' || key === 'spent'
    || key === 'carried' || (key === 'first' && h.current[item.id]?.fromReturn)) {
    const rank = gearQuality(g).quality_rank;
    const grades = (row.byGrade ??= {});
    const grade: GradeRow = (grades[rank] ??= gradeBlank());
    grade[key] += n;
    // Measure from the first loss to the next successful return of this
    // exact base and grade. Losing another copy cannot restart that clock.
    if (key === 'lost') grade.lostAt ??= h.runs;
    if (key === 'returned' && grade.lostAt !== undefined) {
      grade.recovered++;
      grade.recoveryRuns += h.runs - grade.lostAt;
      delete grade.lostAt;
    }
  }
  if (key === 'taken') return;
  row[key] += n;
  h.last[key] = (h.last[key] ?? 0) + n;
  if (key === 'lost' || key === 'spent') delete h.current[item.id];
  if (key === 'returned') h.current[item.id] = { since: h.runs, worn: false, fromReturn: true };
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
