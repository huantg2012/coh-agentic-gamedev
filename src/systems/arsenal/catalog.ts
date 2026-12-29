import * as data from '@/generated/arsenal-data';
import { WEAPON_DATA, type WeaponDefinition } from '@/generated/weapon-data';
import { APPAREL_DATA, type ApparelDefinition, type ApparelSlot } from '@/generated/outfit-data';
import type {
  GearInstance,
  GearRank,
  GearRoll,
  InventoryItem,
  NewInventoryItem,
  RolledStat,
} from '@/types/inventory-types';
import { mix32 } from '@/generation/seed-fork';

export type Stat = (typeof data.stats)[number]['id'];
export type Cost = (typeof data.costs)[number]['id'];
export type Mechanism = (typeof data.effects)[number];
export type Affix = (typeof data.wp)[number] | (typeof data.ap)[number];
export type Gate = Affix['when'];
export type WeaponBase = (typeof data.weapons)[number];
export type ArmorBase = (typeof data.armor)[number];
export type Base = WeaponBase | ArmorBase;
export type GearItem = Exclude<InventoryItem, { kind: 'contaminant' }>;
export const byId = <T extends { id: string }>(xs: readonly T[]): Readonly<Record<string, T>> =>
  Object.assign(Object.create(null), Object.fromEntries(xs.map((x) => [x.id, x])));
export const bases: readonly Base[] = [...data.weapons, ...data.armor];
export const catalog = byId(bases);
export const mechanics = byId(data.effects);
export const affixes = byId<Affix>([...data.wp, ...data.ap]);
export const statDefs = byId(data.stats);
export const debts = byId(data.costs);
export const charms = byId(data.charms);
export const armorSlot = (b: ArmorBase): ApparelSlot => data.slots[b.slot];
export const isWeapon = (b: Base): b is WeaponBase => 'type' in b;
export const category = (b: Base) => (isWeapon(b) ? b.type : b.slot);
export const gates: Record<Gate, string> = {
  always: '常驻',
  calm: '未被追击',
  chase: '被追击',
  light: '半载及以下',
  full: '超过四分之三载重',
  high: '污染达到 75',
};
export const slotNames = Object.fromEntries(Object.entries(data.slots).map(([name, slot]) => [slot, name])) as Record<
  ApparelSlot,
  string
>;
export const groups: Record<Mechanism['group'], string> = {
  shape: '攻击范围',
  trade: '属性交换',
  mark: '造成裂伤',
  wound: '撕开裂伤',
  strike: '强击',
  split: '分摊',
  salve: '多余恢复',
  source: '取火',
  sink: '用火',
};
export const attackModes = { fan: '扇扫', line: '直击', shot: '投射' };
export const tempos = { fast: 0.32, even: 0.38, heavy: 0.44 };
export const gearOf = (item: InventoryItem | NewInventoryItem) =>
  item.kind === 'weapon' ? item.weapon : item.kind === 'apparel' ? item.apparel : undefined;
export const baseOf = (g: GearInstance) =>
  catalog[g.definitionId] ?? (WEAPON_DATA[g.definitionId] ? catalog.crowbar : undefined);
export const rawStats = (b: Base): [Stat, number][] => {
  const items: [Stat, number][] = [];
  if (b.stat !== '-') items.push([b.stat, b.value]);
  if ('stat2' in b && b.stat2 !== '-') items.push([b.stat2, b.value2]);
  return items;
};
export const valueOf = (w: Affix, tier: number) => statDefs[w.stat]!.per * (tier + Number(w.side === 'S'));
const weaponIds = new Set<string>(data.wp.map((w) => w.id));
const fits = (s: string, b: Base) => s === '*' || s.split('/').includes(category(b));

export function exclusion(b: Base, w: Affix, prefix?: Affix): string {
  if (weaponIds.has(w.id) !== isWeapon(b) || !fits(w.scope, b)) return '类型或部位不适用';
  if (debts[b.cost]!.ban === w.stat) return '会抵消本件异化';
  if (prefix?.stat === w.stat) return '与前缀同属性';
  const limit = w.stat === 'light' ? b.weight_tenths - 1 : statDefs[w.stat]!.cap;
  const own = rawStats(b).find(([stat]) => stat === w.stat)?.[1] ?? 0;
  return own + valueOf(w, 3) > limit ? '最高档会超出属性上限' : '';
}

export function mechanismExclusion(b: Base, f: Mechanism): string {
  if (!fits(isWeapon(b) ? f.weapons : f.armor, b)) return '类型或部位不适用';
  if (isWeapon(b) && ((f.requires === 'n_lt3' && b.targets === 3) || (f.requires === 'n_gt1' && b.targets === 1)))
    return '这把武器原本能击中的目标数不符合要求';
  if (f.ban !== '-' && f.ban.split('/').includes(debts[b.cost]!.ban)) return '会抵消本件异化';
  return '';
}

const sortById = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id === b.id ? 0 : 1);
const normalPools = new Map<string, Affix[]>(),
  specialPools = new Map<string, Mechanism[]>();
export function statPool(b: Base, side: 'P' | 'S', prefix?: Affix): readonly Affix[] {
  const key = b.id + ':' + side + ':' + (prefix?.stat ?? '');
  if (!normalPools.has(key))
    normalPools.set(
      key,
      Object.values(affixes)
        .filter((w) => w.side === side && !exclusion(b, w, prefix))
        .sort(sortById),
    );
  return normalPools.get(key)!;
}
export function mechanismPool(b: Base): readonly Mechanism[] {
  if (!specialPools.has(b.id))
    specialPools.set(b.id, data.effects.filter((f) => !mechanismExclusion(b, f)).sort(sortById));
  return specialPools.get(b.id)!;
}

export const mechanismRates = [0, 0.25, 0.35, 0.4] as const;
/** A single floor for drops, fitting, directed changes and verification. */
export function minStatTier(b: Base, rank: GearRank, side: 'P' | 'S'): RolledStat['tier'] {
  if (rank < 3) return 1;
  return !isWeapon(b) && side === 'P' ? 3 : 2;
}
export function rollStat(w: Affix, tier: RolledStat['tier']): RolledStat {
  return { id: w.id, tier, amount: valueOf(w, tier) };
}
export function weightedIndex(weights: readonly number[], sample: number) {
  let left = sample * weights.reduce((s, v) => s + v, 0);
  for (let i = 0; i < weights.length; i++) if ((left -= weights[i]!) < 0) return i;
  throw Error('装备候选池为空或权重错误');
}
/** Every decision has a stable purpose, even when other fields have been filtered out. */
export function rollGear(b: Base, rank: GearRank, seed: number): GearRoll {
  const sample = (key: string) => (mix32(seed, 'gear8:' + key) >>> 0) / 4294967296;
  const out: GearRoll = { version: 8, rank, origin: 'drop' };
  if (!rank) return out;
  const special = sample('mechanism') < mechanismRates[rank];
  const prefix = rank > 1 || (!special && sample('side') < 0.5);
  const roll = (side: 'P' | 'S', prior?: Affix) => {
    const pool = statPool(b, side, prior);
    const w =
      pool[
        weightedIndex(
          pool.map((x) => x.weight),
          sample(side),
        )
      ]!;
    const floor = minStatTier(b, rank, side);
    return rollStat(w, rank === floor || sample(side + 'tier') < (rank === 2 ? 0.3 : 0.4) ? floor : rank);
  };
  if (prefix) out.prefix = roll('P');
  if (special) {
    const pool = mechanismPool(b);
    out.mechanism = pool[Math.floor(sample('mechanism-id') * pool.length)]!.id;
  } else if (!prefix || rank > 1) out.suffix = roll('S', out.prefix && affixes[out.prefix.id]);
  return out;
}

export function legalRoll(b: Base, r: GearRoll): boolean {
  if (!r || r.version !== 8 || ![0, 1, 2, 3].includes(r.rank) || (r.directed !== undefined && r.directed !== true))
    return false;
  const count = [r.prefix, r.suffix, r.mechanism].filter((x) => x !== undefined).length;
  if (r.origin !== 'drop')
    return (
      count === 0 &&
      !r.directed &&
      b.id === 'crowbar' &&
      ((r.origin === 'first' && r.rank === 1) || (r.origin === 'relief' && r.rank === 0))
    );
  if (
    count !== Math.min(2, r.rank) ||
    (r.rank >= 2 && !r.prefix) ||
    (r.suffix && r.mechanism) ||
    (r.directed && !r.mechanism)
  )
    return false;
  if (r.mechanism !== undefined && (!mechanics[r.mechanism] || mechanismExclusion(b, mechanics[r.mechanism]!)))
    return false;
  for (const [side, stat] of [
    ['P', r.prefix],
    ['S', r.suffix],
  ] as const) {
    if (stat === undefined) continue;
    if (
      !stat ||
      typeof stat.id !== 'string' ||
      !Number.isInteger(stat.tier) ||
      stat.tier < minStatTier(b, r.rank, side) ||
      stat.tier > r.rank
    )
      return false;
    const w = affixes[stat.id];
    if (
      !w ||
      w.side !== side ||
      stat.amount !== valueOf(w, stat.tier) ||
      exclusion(b, w, side === 'S' && r.prefix ? affixes[r.prefix.id] : undefined)
    )
      return false;
  }
  return true;
}

export function gearName(g: GearInstance): string {
  const b = baseOf(g),
    r = g.roll;
  if (!b) return g.definitionId;
  if (!r) {
    const old = WEAPON_DATA[g.definitionId];
    // The frozen catalog embeds the old grade in ten historical names.
    // Keep the variant, but present its grade separately like any new piece.
    return old?.name.startsWith(old.qualityName) ? old.name.slice(old.qualityName.length) : old?.name ?? b.name;
  }
  const end = r.mechanism ? mechanics[r.mechanism]?.name : r.suffix ? affixes[r.suffix.id]?.name : undefined;
  return (r.prefix ? affixes[r.prefix.id]!.name : '') + b.name + (end ? '·' + end : '');
}
export const offeringNeed = (g: GearInstance) => (g.roll?.directed ? 4 : 3);
export const gearWeight = (g: GearInstance) => {
  if (!g.roll) return WEAPON_DATA[g.definitionId]?.weight ?? APPAREL_DATA[g.definitionId]?.weight ?? Infinity;
  const b = catalog[g.definitionId];
  if (!b) return Infinity;
  return b.weight_tenths - (g.roll.prefix && affixes[g.roll.prefix.id]?.stat === 'light' ? g.roll.prefix.amount : 0);
};
export function weaponSpec(g: GearInstance): WeaponDefinition | undefined {
  if (!g.roll) {
    const old = WEAPON_DATA[g.definitionId];
    return old && { ...old, name: gearName(g), qualityName: data.qualities[old.qualityRank - 1]!.display_name };
  }
  const b = catalog[g.definitionId],
    q = data.qualities[g.roll.rank];
  if (!b || !isWeapon(b) || !q) return;
  const [lo, hi] = data.power[b.power - 1]![g.roll.rank];
  const prefix = g.roll.prefix;
  return {
    id: b.id,
    name: gearName(g),
    type: b.type,
    profileId: 'crowbar',
    quality: q.id,
    qualityName: q.display_name,
    qualityRank: q.quality_rank,
    variant: 'standard',
    weight: gearWeight(g),
    damageMin: lo,
    damageMax: hi,
    damage: (lo + hi) / 2,
    pollutionResistance: prefix && affixes[prefix.id]?.stat === 'ward' ? prefix.amount : 0,
    visualKey: b.id,
    offeringCharges: offeringNeed(g),
    maxUses: q.max_uses + (prefix && affixes[prefix.id]?.stat === 'life' ? prefix.amount : 0),
  };
}
export function garmentSpec(g: GearInstance): ApparelDefinition | undefined {
  const old = APPAREL_DATA[g.definitionId];
  if (!g.roll) return old;
  const b = catalog[g.definitionId];
  if (!b || isWeapon(b)) return;
  const amount = (stat: Stat) => rawStats(b).find(([k]) => k === stat)?.[1] ?? 0;
  return {
    id: b.id,
    name: gearName(g),
    slot: armorSlot(b),
    rank: g.roll.rank + 1,
    weight: gearWeight(g),
    offeringCharges: offeringNeed(g),
    effect: old?.effect ?? b.id,
    detail: b.warning,
    resistance: amount('ward'),
    sight: amount('sight'),
    guard: amount('guard'),
    capacity: amount('carry'),
  };
}
export function makeGear(base: Base, id: string, roll: GearRoll, ready = false): NewInventoryItem {
  if (!legalRoll(base, roll)) throw Error('装备生成失败 ' + base.id);
  const g: GearInstance = {
    definitionId: base.id,
    id,
    stage: ready ? 'tool' : 'defense',
    impactCharges: 0,
    usesRemaining: 0,
    roll,
  };
  if (ready) {
    g.impactCharges = offeringNeed(g);
    g.usesRemaining = isWeapon(base) ? weaponSpec(g)!.maxUses : 1;
  }
  return isWeapon(base) ? { id, kind: 'weapon', weapon: g } : { id, kind: 'apparel', apparel: g };
}
export function validGear(g: GearInstance, kind: 'weapon' | 'apparel') {
  const b = catalog[g?.definitionId];
  if (
    !b ||
    isWeapon(b) !== (kind === 'weapon') ||
    !g.roll ||
    !legalRoll(b, g.roll) ||
    !Number.isSafeInteger(g.impactCharges) ||
    g.impactCharges < 0
  )
    return false;
  return g.stage === 'defense'
    ? g.usesRemaining === 0 && g.impactCharges < offeringNeed(g)
    : g.stage === 'tool' &&
        g.impactCharges >= offeringNeed(g) &&
        Number.isSafeInteger(g.usesRemaining) &&
        g.usesRemaining > 0 &&
        g.usesRemaining <= (isWeapon(b) ? weaponSpec(g)!.maxUses : 1);
}
export function directionBlock(g: GearInstance): string {
  const r = g.roll;
  if (!r) return '旧藏不能定向改造。';
  if (r.origin !== 'drop') return '首次保障和补发的装备不能改造。';
  if (r.directed) return '已定向改造，不能再次替换。';
  if (!r.rank || !(r.prefix || r.suffix || r.mechanism)) return '没有可替换的词缀。';
  if (g.stage !== 'defense') return '供奉完成后不能改造。';
  if (g.impactCharges !== 0) return '已积累供奉点，不能改造。';
  return '';
}
export const directedRoll = (g: GearInstance, id: string): GearRoll | undefined => {
  const old = g.roll,
    b = catalog[g.definitionId];
  if (!old || !b || directionBlock(g) || old.mechanism === id || !legalRoll(b, old)) return;
  const r: GearRoll = { version: 8, origin: 'drop', rank: old.rank, mechanism: id, directed: true };
  if (old.rank > 1 && old.prefix) r.prefix = old.prefix;
  return legalRoll(b, r) ? r : undefined;
};
