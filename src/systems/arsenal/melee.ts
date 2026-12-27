import { combos } from '@/generated/arsenal-data';
import { strikeClocks } from '@/generated/strike-clocks';
import type { InventoryItem } from '@/types/inventory-types';
import { byId, catalog, isWeapon, type Base, type WeaponBase } from './catalog';

export type Beat = 0 | 1 | 2;
export type Link = 'rest' | 'miss' | 'hit';
export interface Passage {
  index: Beat;
  from: Link;
  to: Link;
  /** A menu interrupted the handoff. Preserve its pose through a cold resume. */
  cancelledAt?: number;
}
export type StrokePlan = Passage & { rate: number };
export const opening: Passage = { index: 0, from: 'rest', to: 'rest' };
export const styles = byId(combos);
export const inRotation = (b: Base) => !isWeapon(b) || !!styles[b.id];
// Replaying an already generated expedition must use its original loot pool.
export const inRun = (b: Base, version: 1 | 2) => inRotation(b) || (version === 1 && b.id === 'flail');
export function availableItem(item: InventoryItem, version: 1 | 2 = 2) {
  if (item.kind !== 'weapon') return true;
  const b = catalog[item.weapon.definitionId];
  return !b || inRun(b, version); // legacy crowbars have their own definition ids
}
export const following = (index: Beat): Beat => index === 2 ? 0 : index === 1 ? 2 : 1;

export function strokeStats(b: WeaponBase, index: Beat) {
  const style = styles[b.id]!;
  const power = index === 0 ? 100 : index === 1 ? style.return_power : style.finish_power;
  return { power, pace: style.pace };
}

export function strikeTiming(id: string, stroke: StrokePlan) {
  const { index, rate, to } = stroke;
  const c = strikeClocks[styles[id]!.id][index];
  return {
    contact: c.contact / rate,
    hold: c.hold / rate,
    interval: (to === 'rest' ? c.interval : c[to].end) / rate,
    hitCut: c.hit.cut / rate,
    missCut: c.miss.cut / rate,
  };
}

export function validStrokePlan(s: StrokePlan, b: WeaponBase) {
  const validLink = (l: Link) => l === 'hit' || l === 'miss' || l === 'rest';
  return !!s && !!styles[b.id] && [0, 1, 2].includes(s.index) && validLink(s.from) && validLink(s.to)
    && (s.cancelledAt === undefined || (s.to === 'rest' && Number.isFinite(s.cancelledAt) && s.cancelledAt > 0))
    && (s.index === 0 || s.from !== 'rest') && Number.isFinite(s.rate) && s.rate >= .5 && s.rate <= 2;
}
