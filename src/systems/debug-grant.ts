import { qualities } from '@/generated/arsenal-data';
import { CATALOG_ITEMS, type CatalogItemDefinition } from '@/generated/contaminant-catalog-data';
import type { GearRank, GearRoll, NewInventoryItem } from '@/types/inventory-types';
import {
  affixes,
  bases,
  category,
  isWeapon,
  legalRoll,
  makeGear,
  mechanismPool,
  rollGear,
  rollStat,
  statPool,
  type Base,
} from './arsenal/catalog';
import { inRotation } from './arsenal/melee';
import { createCatalogContaminant, getContaminantLifecycleRules } from './contaminant-catalog';

export interface GrantEntry {
  id: string;
  name: string;
  group: '武器' | '防具' | '污染物' | '灯饰';
  kind: string;
  base?: Base;
  relic?: CatalogItemDefinition;
}
export type GrantDestination = 'stash' | 'equip' | 'bag';
export interface GrantRequest {
  id: string;
  rank: GearRank;
  quantity: number;
  dest: GrantDestination;
  prefix?: string;
  suffix?: string;
}

// Only the live rotation, never the archive of retired models.
export const grantEntries: GrantEntry[] = [
  ...bases.filter(inRotation).map(
    (base): GrantEntry => ({
      id: base.id,
      name: base.name,
      base,
      group: isWeapon(base) ? '武器' : '防具',
      kind: category(base),
    }),
  ),
  ...Object.values(CATALOG_ITEMS)
    .filter((r) => r.enabled)
    .map(
      (relic): GrantEntry => ({
        id: relic.id,
        name: relic.name,
        relic,
        group: relic.class === 'inert' ? '灯饰' : '污染物',
        kind: relic.class === 'inert' ? '提灯' : relic.slot === 'active' ? '主动' : '被动',
      }),
    ),
];
export const byGrantId = new Map(grantEntries.map((e) => [e.id, e]));
export const maxBatch = 20;
export function grantOptions(base: Base, rank: GearRank, prefix?: string) {
  const first = rank ? statPool(base, 'P') : [];
  const prior = first.find((a) => a.id === prefix);
  const second = rank && !(rank === 1 && prior) ? [...statPool(base, 'S', prior), ...mechanismPool(base)] : [];
  return { first, second };
}

// A selected affix uses its strongest legal tier. Any unpinned slot is rolled
// independently of the expedition seed, discovery counters and loot sequence.
function makeRoll(base: Base, req: GrantRequest): GearRoll | undefined {
  const { rank, prefix, suffix } = req;
  const { first, second } = grantOptions(base, rank, prefix);
  const p = first.find((a) => a.id === prefix),
    s = second.find((a) => a.id === suffix);
  if ((prefix && !p) || (suffix && !s)) return;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
  const random = rollGear(base, rank, seed);
  if (!rank || (!p && !s)) return random;
  const result: GearRoll = { version: 8, rank, origin: 'drop' };
  if (p) result.prefix = rollStat(p, rank);
  else if (rank > 1) {
    const pool = first.filter((a) => !s || !('side' in s) || a.stat !== s.stat);
    if (!pool.length) return;
    result.prefix = rollStat(pool[seed % pool.length]!, random.prefix!.tier);
  }
  if (s) {
    if ('side' in s) result.suffix = rollStat(s, rank);
    else result.mechanism = s.id;
  } else if (rank > 1) {
    if (random.mechanism) result.mechanism = random.mechanism;
    else {
      const pool = statPool(base, 'S', affixes[result.prefix!.id]);
      result.suffix = rollStat(pool[seed % pool.length]!, random.suffix!.tier);
    }
  }
  return legalRoll(base, result) ? result : undefined;
}

export function makeGrant(req: GrantRequest, ordinal: number): NewInventoryItem[] | undefined {
  const entry = byGrantId.get(req.id);
  if (
    !entry ||
    !Number.isInteger(req.rank) ||
    !qualities[req.rank] ||
    !Number.isSafeInteger(req.quantity) ||
    req.quantity < 1 ||
    req.quantity > maxBatch ||
    !['stash', 'equip', 'bag'].includes(req.dest) ||
    (req.dest === 'equip' && req.quantity !== 1) ||
    (!entry.base && (req.prefix || req.suffix))
  )
    return;
  const items: NewInventoryItem[] = [];
  for (let i = 0; i < req.quantity; i++) {
    const id = 'DBG_' + crypto.randomUUID();
    if (entry.base) {
      const roll = makeRoll(entry.base, req);
      if (!roll) return;
      items.push(makeGear(entry.base, id, roll, true));
    } else {
      const c = createCatalogContaminant({
        id,
        definitionId: entry.id,
        appearanceId: 'wax_parcel',
        offeringProfileId: 'resist_25',
        acquiredOrdinal: ordinal + i,
        quality: qualities[req.rank].id,
      });
      const rules = getContaminantLifecycleRules(c);
      c.stage = entry.group === '灯饰' ? 'inert' : 'tool';
      c.impactCharges = rules.offeringCharges;
      c.usesRemaining = rules.maxUses;
      Object.assign(c.catalog!, { identification: 'revealed', revealedAt: Date.now(), revealReceiptId: 'debug:' + id });
      items.push({ id, kind: 'contaminant', contaminant: c });
    }
  }
  return items;
}
