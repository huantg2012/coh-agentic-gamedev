import { drawGear } from './arsenal/loot';
import { APPAREL_DATA, OUTFIT_LOOT, type ApparelSlot } from '@/generated/outfit-data';
import { WEAPON_DATA, WEAPON_LOOT_PROFILES } from '@/generated/weapon-data';
import { mix32 } from '@/generation/seed-fork';
import { createContaminantDropPlan } from './contaminant-drop-plan';
import { createApparelInstance, createWeaponInstance } from './equipment-lifecycle';
import type { InventoryItem, NewInventoryItem, RunInventoryLedger } from '@/types/inventory-types';

export type SalvageTier = keyof typeof OUTFIT_LOOT;
const apparel = Object.values(APPAREL_DATA);
const weapons = Object.values(WEAPON_DATA);
const sample = (seed: number, id: string, part: string) =>
  (mix32(seed, `salvage:${id}:${part}`) >>> 0) / 4294967296;

function pick(weights: readonly number[], roll: number): number {
  let left = roll * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    left -= weights[i]!;
    if (left < 0) return i;
  }
  throw Error('Empty salvage pool');
}

function garment(seed: number, key: string, tier: SalvageTier, slot: ApparelSlot) {
  const rank = 1 + pick(OUTFIT_LOOT[tier].ranks, sample(seed, key, 'rank'));
  return apparel.find(d => d.rank === rank && d.slot === slot)!;
}

/** Independent draw after the guaranteed first weapon and regular weapon roll both miss. */
export function searchApparel(seed: number, key: string, tier: SalvageTier) {
  const rule = OUTFIT_LOOT[tier];
  if (sample(seed, key, 'search') * 100 >= rule.search) return null;
  const index = pick(rule.kinds.slice(0, 2), sample(seed, key, 'slot'));
  return garment(seed, key, tier, index ? 'coat' : 'mask').id;
}

export function killKey(tier: SalvageTier, ordinal: number, enemyId: string): string {
  return `salvage:${tier}:${ordinal}:${enemyId}`;
}

/** The initial recovery belongs to this sortie. Every roll, including the sealed shell,
 * is repeatable from the checkpoint and independent of the order of searched piles. */
export function killDrop(run: Readonly<RunInventoryLedger>, key: string): NewInventoryItem | null {
  const match = /^salvage:(safe|contested|deep):([1-9]\d*):(.+)$/.exec(key);
  if (!run.dropPlan || !match) return null;
  const tier = match[1] as SalvageTier, seed = run.dropPlan.runSeed;
  const first = match[2] === '1', rule = OUTFIT_LOOT[tier];
  if (!first && sample(seed, key, 'drop') * 100 >= rule.kill) return null;
  const index = pick(first ? rule.kinds.slice(0, 2) : rule.kinds, sample(seed, key, 'kind'));
  if (run.arsenalVersion === 8 && index <= 2)
    return drawGear(run, key, tier, index === 2 ? 'weapon' : 'apparel', seed);
  if (index < 2) {
    const id = `GAR_${run.id}_${key}`;
    const def = garment(seed, key, tier, index ? 'coat' : 'mask');
    return { id, kind: 'apparel', apparel: createApparelInstance(def.id, id) };
  }
  if (index === 2) {
    const pool = WEAPON_LOOT_PROFILES[tier];
    const rank = 1 + pick(pool.qualityWeights, sample(seed, key, 'rank'));
    const variant = rank === 1 ? 'standard' : ['standard','light','resistant'][pick(pool.variantWeights, sample(seed, key, 'variant'))];
    const def = weapons.find(w => w.qualityRank === rank && w.variant === variant)!;
    const id = `WPN_${run.id}_${key}`;
    return { id, kind: 'weapon', weapon: createWeaponInstance(def.id, false, id) };
  }
  const plan = createContaminantDropPlan({ runId: run.id, runSeed: seed, nodes: [{ id: key, tier }] });
  const contaminant = plan.entries[0]!.contaminant;
  return { id: contaminant.id, kind: 'contaminant', contaminant };
}

/** Non-map ledger entries must point back to the same sealed item, never a rolled replacement. */
export function matchesKillDrop(run: Readonly<RunInventoryLedger>, key: string, item?: InventoryItem): boolean {
  const expected = killDrop(run, key);
  if (!expected || item?.id !== expected.id || item.source?.runId !== run.id || item.source.nodeId !== key ||
      !(item.location.kind === 'carried' || (item.location.kind === 'ground' && item.location.runId === run.id))) return false;
  if (item.kind === 'apparel' && expected.kind === 'apparel')
    return (
      JSON.stringify(item.apparel?.roll) === JSON.stringify(expected.apparel.roll) &&
      item.apparel?.definitionId === expected.apparel.definitionId &&
      item.apparel.stage === 'defense'
    );
  if (item.kind === 'weapon' && expected.kind === 'weapon')
    return (
      JSON.stringify(item.weapon?.roll) === JSON.stringify(expected.weapon.roll) &&
      item.weapon?.definitionId === expected.weapon.definitionId &&
      item.weapon.stage === 'defense'
    );
  if (item.kind !== 'contaminant' || expected.kind !== 'contaminant') return false;
  const meta = item.contaminant?.catalog, plan = expected.contaminant.catalog!;
  return item.contaminant?.stage === 'defense' && meta?.definitionId === plan.definitionId &&
    meta.appearanceId === plan.appearanceId && meta.offeringProfileId === plan.offeringProfileId &&
    item.contaminant.quality === expected.contaminant.quality;
}
