import type { InventoryItem, InventoryState, NewInventoryItem, RunInventoryLedger } from '@/types/inventory-types';
import { getEquipmentLifecycle } from '@/types/inventory-types';
import { qualities } from '@/generated/arsenal-data';
import { projectItemForPlayer } from '../contaminant-catalog';
import { gearName, gearOf, type GearItem } from './catalog';
import { gearQuality } from './describe';

/** Snapshotted before removal. Unknown shells only ever contribute their public appearance. */
export interface Belonging {
  id: string;
  name: string;
  /** Absent on contaminants and pre-grade receipts. Never guess a grade from a name. */
  qualityRank?: number;
  state: 'spent' | 'lost' | 'left' | 'kept';
  /** A player saw this ground drop but has never put it in the pack. */
  untouched?: true;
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
  const gear = gearOf(item);
  if (gear) {
    row.qualityRank = gearQuality(gear).quality_rank;
    if (state === 'left' && item.location.kind === 'ground') row.untouched = true;
  }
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
      (row.qualityRank !== undefined && !qualities.some(q => q.quality_rank === row.qualityRank)) ||
      (row.untouched !== undefined && (row.untouched !== true || !row.qualityRank || row.state !== 'left')) ||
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

export interface GearNotice {
  item: GearItem;
  rank: number;
  firstSight: boolean;
}

/** Compare committed ownership, never prospective pile contents. A ground
 * receipt survives a cold load and is removed on take. Dropping that same
 * object again produces a normal 'left' receipt, not a new discovery. */
export function gearNotice(before: Readonly<InventoryState>, after: Readonly<InventoryState>): GearNotice | undefined {
  const run = after.run;
  if (run?.arsenalVersion !== 8 || run.status !== 'active' || before.run?.id !== run.id) return;
  let best: GearNotice | undefined;
  for (const item of after.items) {
    if (item.kind === 'contaminant' || item.source?.runId !== run.id || run.carriedOutIds.includes(item.id)) continue;
    const prior = before.items.find(i => i.id === item.id);
    if (prior?.location.kind === 'carried') continue;
    const left = before.run.belongings?.find(b => b.id === item.id);
    if (left && !left.untouched) continue;
    if (item.location.kind === 'ground') {
      if (left || !run.belongings?.some(b => b.id === item.id && b.untouched)) continue;
    } else if (item.location.kind !== 'carried') continue;
    const rank = gearQuality(gearOf(item)!).quality_rank;
    const firstSight = !left;
    // A batch has one cue. A previously seen pickup cannot drown out a
    // simultaneous first reveal, even when the pickup has a higher rank.
    if (!best || (firstSight !== best.firstSight ? firstSight : rank > best.rank)) best = { item, rank, firstSight };
  }
  return best;
}
