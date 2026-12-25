import type { InventoryItem, NewInventoryItem, RunInventoryLedger } from '@/types/inventory-types';
import { getEquipmentLifecycle } from '@/types/inventory-types';
import { projectItemForPlayer } from '../contaminant-catalog';
import { gearName } from './catalog';

/** Snapshotted before removal. Unknown shells only ever contribute their public appearance. */
export interface Belonging {
  id: string;
  name: string;
  state: 'spent' | 'lost' | 'left' | 'kept';
  before?: number;
  remaining?: number;
}
export function publicItemName(item: InventoryItem | NewInventoryItem) {
  return item.kind === 'contaminant'
    ? projectItemForPlayer(item.contaminant).name
    : gearName(item.kind === 'weapon' ? item.weapon : item.apparel);
}
export function recordBelonging(
  run: RunInventoryLedger | null,
  item: InventoryItem,
  state: Belonging['state'],
  before?: number,
) {
  if (run?.arsenalVersion !== 8) return;
  const life = getEquipmentLifecycle(item);
  const name = publicItemName(item);
  const list = (run.belongings ??= []);
  const row: Belonging = { id: item.id, name, state };
  if (before !== undefined) row.before = before;
  if (life.stage === 'tool' && item.kind !== 'apparel') row.remaining = life.usesRemaining;
  const index = list.findIndex((v) => v.id === item.id);
  if (index < 0) list.push(row);
  else list[index] = row;
}
export function validBelongings(run: RunInventoryLedger) {
  const { belongings: list } = run;
  if (list === undefined) return true;
  if (run.arsenalVersion !== 8 || !Array.isArray(list)) return false;
  const seen = new Set<string>();
  return list.every((row) => {
    if (
      !row ||
      typeof row.name !== 'string' ||
      !row.name ||
      row.name.length > 120 ||
      typeof row.id !== 'string' ||
      !row.id ||
      seen.has(row.id) ||
      !['spent', 'lost', 'left', 'kept'].includes(row.state) ||
      [row.before, row.remaining].some((n) => n !== undefined && (!Number.isSafeInteger(n) || n < 0))
    )
      return false;
    seen.add(row.id);
    if (row.state === 'spent') return run.destroyedIds.includes(row.id) && row.remaining === 0;
    if (row.state === 'left') return true;
    return run.status === 'settled' && (row.state === 'lost' || run.carriedOutIds.includes(row.id));
  });
}
