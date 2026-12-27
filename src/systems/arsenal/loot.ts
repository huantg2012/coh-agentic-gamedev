import { WEAPON_FIRST_DISCOVERY, WEAPON_LOOT_PROFILES } from '@/generated/weapon-data';
import { OUTFIT_LOOT } from '@/generated/outfit-data';
import { mix32 } from '@/generation/seed-fork';
import type { GearRank, GearDiscovery, Wish, RunInventoryLedger, NewInventoryItem } from '@/types/inventory-types';
import { inRotation, inRun } from './melee';
import { bases, catalog, category, isWeapon, makeGear, rollGear, weightedIndex, type Base } from './catalog';

export type GearKind = 'weapon' | 'apparel';
type Tier = keyof typeof OUTFIT_LOOT;
type Revelation = NonNullable<RunInventoryLedger['gearReveals']>[number];
export const kindOf = (b: Base): GearKind => (isWeapon(b) ? 'weapon' : 'apparel');
const active = bases.filter(inRotation);
const previous = bases.filter(b => inRun(b, 1));
type Rotation = boolean | NonNullable<RunInventoryLedger['meleeVersion']>;
const roster = (version: Rotation) => version === 1 ? previous : version ? active : bases;
export const categoryPools = (kind: GearKind, version: Rotation = false) =>
  [...new Set(roster(version).filter((b) => kindOf(b) === kind).map(category))];
export const groupPool = (group: string, version: Rotation = false) =>
  roster(version).filter((b) => category(b) === group).sort((a, b) => (a.id < b.id ? -1 : 1));
export const knownGroup = (d: GearDiscovery, group: string, current = false) => {
  const pool = groupPool(group, current);
  return pool.length > 0 && pool.every((b) => d.seen.includes(b.id));
};
export function liveWish(group: string, base?: string, version: Rotation = true) {
  const pool = groupPool(group, version);
  return pool.length > 0 && (!base || pool.some(b => b.id === base));
}
// Preserve discoveries and the group's streak if only the selected item is suspended.
export function applyRotation(d: GearDiscovery) {
  const w = d.weapon;
  if (!w || liveWish(w.group, w.base)) return;
  if (!liveWish(w.group)) delete d.weapon;
  else {
    delete w.base;
    w.missedInGroup = 0;
  }
}
export const missesBeforeLock = (kind: GearKind) => (kind === 'weapon' ? 2 : 3);
export function validDiscovery(d: GearDiscovery): boolean {
  if (
    !Array.isArray(d?.seen) ||
    new Set(d.seen).size !== d.seen.length ||
    d.seen.some((id) => typeof id !== 'string' || !catalog[id])
  )
    return false;
  for (const kind of ['weapon', 'apparel'] as const) {
    const w = d[kind];
    if (w === undefined) continue;
    if (
      !w ||
      !categoryPools(kind).some((g) => g === w.group) ||
      !Number.isInteger(w.missed) ||
      w.missed < 0 ||
      w.missed > 3 ||
      !Number.isInteger(w.missedInGroup) ||
      w.missedInGroup < 0 ||
      w.missedInGroup > missesBeforeLock(kind)
    )
      return false;
    if (w.base !== undefined && (!knownGroup(d, w.group, liveWish(w.group, w.base)) || !groupPool(w.group).some((b) => b.id === w.base)))
      return false;
    if (!w.base && w.missedInGroup) return false;
  }
  return true;
}
export function changeWish(d: GearDiscovery, kind: GearKind, group: string | null, base?: string): boolean {
  if (!group) {
    delete d[kind];
    return true;
  }
  const prev = d[kind];
  const w: Wish = {
    group,
    base,
    missed: prev?.group === group ? prev.missed : 0,
    missedInGroup: prev?.group === group && prev.base === base ? prev.missedInGroup : 0,
  };
  if (!validDiscovery({ ...d, [kind]: w })) return false;
  d[kind] = w;
  return true;
}
export function account(d: GearDiscovery, r: Revelation) {
  const b = catalog[r.base];
  if (!b || r.origin !== 'drop') return;
  if (!d.seen.includes(b.id)) d.seen.push(b.id);
  const kind = kindOf(b),
    w = d[kind];
  if (!w) return;
  if (category(b) !== w.group) {
    w.missed = Math.min(3, w.missed + 1);
    return;
  }
  w.missed = 0;
  if (w.base) w.missedInGroup = b.id === w.base ? 0 : Math.min(missesBeforeLock(kind), w.missedInGroup + 1);
}
export function validDiscoveryRun(run: RunInventoryLedger, d?: GearDiscovery) {
  if (run.meleeVersion !== undefined && ((run.meleeVersion !== 1 && run.meleeVersion !== 2) || run.arsenalVersion !== 8)) return false;
  if (run.arsenalVersion === undefined) return !run.gearStart && !run.gearReveals;
  if (
    run.arsenalVersion !== 8 ||
    !run.gearStart ||
    !validDiscovery(run.gearStart) ||
    (run.meleeVersion && run.gearStart.weapon && !liveWish(run.gearStart.weapon.group, run.gearStart.weapon.base, run.meleeVersion)) ||
    !Array.isArray(run.gearReveals) ||
    typeof run.firstAtStart !== 'boolean'
  )
    return false;
  const past = structuredClone(run.gearStart),
    ids = new Set<string>();
  let first = run.firstAtStart;
  for (const r of run.gearReveals) {
    if (
      !r ||
      typeof r.key !== 'string' ||
      !r.key ||
      ids.has(r.key) ||
      typeof r.base !== 'string' ||
      !catalog[r.base] || (run.meleeVersion && !inRun(catalog[r.base]!, run.meleeVersion)) ||
      !run.revealedNodes[r.key]?.length ||
      !(r.origin === 'drop' || (r.origin === 'first' && r.base === 'crowbar' && !first))
    )
      return false;
    if (isWeapon(catalog[r.base]!)) first = true;
    ids.add(r.key);
    account(past, r);
  }
  return run.status !== 'active' || JSON.stringify(past) === JSON.stringify(d);
}
function before(run: Readonly<RunInventoryLedger>, key: string) {
  const progress = structuredClone(run.gearStart ?? { seen: [] });
  let first = run.firstAtStart;
  for (const entry of run.gearReveals ?? []) {
    if (entry.key === key) break;
    account(progress, entry);
    if (isWeapon(catalog[entry.base]!)) first = true;
  }
  return { progress, first };
}
/** No reservation exists until the first public revelation. Replay the same prefix for recovery. */
export function drawGear(
  run: Readonly<RunInventoryLedger>,
  key: string,
  tier: Tier,
  kind: GearKind,
  seed: number,
  teaching = false,
): NewInventoryItem {
  const id = (kind === 'weapon' ? 'WPN_' : 'GAR_') + run.id + '_' + key;
  if (teaching) return makeGear(catalog.crowbar!, id, { version: 8, rank: 1, origin: 'first' });
  const w = before(run, key).progress[kind],
    groups = categoryPools(kind, run.meleeVersion);
  const rng = mix32(seed, 'drop:gear8:' + key);
  const sample = (part: string) => (mix32(rng, part) >>> 0) / 4294967296;
  const group = w?.missed === 3 ? w.group : groups[Math.floor(sample('group') * groups.length)]!;
  const pool = groupPool(group, run.meleeVersion);
  const b =
    w?.group === group && w.base && w.missedInGroup >= missesBeforeLock(kind)
      ? catalog[w.base]!
      : pool[Math.floor(sample('base') * pool.length)]!;
  const rank = weightedIndex(
    kind === 'weapon' ? WEAPON_LOOT_PROFILES[tier].qualityWeights : OUTFIT_LOOT[tier].ranks,
    sample('quality'),
  ) as GearRank;
  return makeGear(b, id, rollGear(b, rank, rng));
}
export function pileGear(
  run: Readonly<RunInventoryLedger>,
  key: string,
  tier: Tier,
  seed: number,
  allowWeapon = true,
  allowApparel = true,
) {
  const tiers = ['safe', 'contested', 'deep'];
  const teaching =
    allowWeapon &&
    !before(run, key).first &&
    tiers.indexOf(tier) >= tiers.indexOf(WEAPON_FIRST_DISCOVERY.minimumTier);
  const hit =
    allowWeapon &&
    ((mix32(seed, 'weapon-pile:' + key) >>> 0) / 4294967296) * 100 < WEAPON_LOOT_PROFILES[tier].chancePercent;
  if (teaching || hit) return drawGear(run, key, tier, 'weapon', seed, teaching);
  if (
    allowApparel &&
    ((mix32(seed, 'salvage:' + key + ':search') >>> 0) / 4294967296) * 100 < OUTFIT_LOOT[tier].search
  )
    return drawGear(run, key, tier, 'apparel', seed);
  return null;
}
