import { opening, strikeTiming, strokeStats, styles, validStrokePlan, type Passage, type StrokePlan } from './melee';
import { oldSpeed, power, noise, qualities } from '@/generated/arsenal-data';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { APPAREL_DATA } from '@/generated/outfit-data';
import {
  apparelSlots,
  type GearInstance,
  type InventoryEquipment,
  type InventoryItem,
} from '@/types/inventory-types';
import { getContaminantSlot } from '../contaminant-catalog';
import { toolDebt } from './tools';
import {
  type Stat,
  type Cost,
  type Gate,
  type Mechanism,
  type WeaponBase,
  baseOf,
  statDefs,
  affixes,
  mechanics,
  debts,
  charms,
  rawStats,
  gearOf,
  gearName,
  isWeapon,
  tempos,
} from './catalog';

export interface Contribution {
  stat: Stat;
  amount: number;
  when: Gate;
  source: string;
}
export interface LoadoutInput {
  items: readonly InventoryItem[];
  equipment: InventoryEquipment;
}
export interface Condition {
  weight: number;
  capacity: number;
  pollution: number;
  chase: boolean;
  fire: number;
}
export type ActiveEffects = Partial<Record<Mechanism['group'], Mechanism>>;
export type Attributes = Record<Stat, number>;
export type Penalties = Record<Cost, number>;
export interface GearTotal {
  condition: Condition;
  values: Attributes;
  excess: Partial<Attributes>;
  penalties: Penalties;
  effects: ActiveEffects;
  inactive: string[];
  costs: { name: string; id: Cost }[];
  conflicts: string[];
  exchange?: { name: string; paid: boolean };
  capacityBonus: number;
  properties: Contribution[];
}
export function contributors(g: GearInstance): Contribution[] {
  const b = baseOf(g);
  if (!b) return [];
  const source = b.name;
  if (!g.roll) {
    const def = APPAREL_DATA[g.definitionId];
    const fields: [Stat, number][] = def
      ? [
          ['guard', def.guard],
          ['sight', def.sight],
          ['carry', def.capacity],
          ['ward', def.resistance],
        ]
      : [['ward', WEAPON_DATA[g.definitionId]?.pollutionResistance ?? 0]];
    return fields.filter(([, x]) => x > 0).map(([stat, amount]) => ({ stat, amount, when: 'always', source }));
  }
  const list: Contribution[] = rawStats(b).map(([stat, amount]) => ({ stat, amount, when: 'always', source }));
  for (const item of [g.roll.prefix, g.roll.suffix]) {
    if (!item) continue;
    const affix = affixes[item.id]!;
    const label = item === g.roll.prefix ? affix.name + source : source + '·' + affix.name;
    list.push({ stat: affix.stat, amount: item.amount, when: affix.when, source: label });
  }
  return list;
}
const allZero = <T extends string>(keys: T[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<T, number>;
export const meets = (g: Gate, c: Condition) =>
  g === 'always' ||
  (g === 'calm'
    ? !c.chase
    : g === 'chase'
      ? c.chase
      : g === 'high'
        ? c.pollution >= 75
        : g === 'full'
          ? c.weight * 4 > c.capacity * 3
          : c.weight * 2 <= c.capacity);
export function assemble(state: LoadoutInput) {
  const { equipment: eq, items } = state;
  const effects: ActiveEffects = {},
    conflicts: string[] = [],
    properties: Contribution[] = [],
    costs: GearTotal['costs'] = [];
  const armor = allZero(Object.values(statDefs).map((s) => s.id));
  const penalties = allZero(Object.values(debts).map((s) => s.id));
  const debt = (id: Cost, name: string) => {
    penalties[id] += debts[id]!.value;
    costs.push({ name, id });
  };
  const gear = [eq.weaponId, ...apparelSlots.map((s) => eq[`${s}Id`])];
  for (const id of gear) {
    if (!id) continue;
    const i = items.find((x) => x.id === id);
    if (!i || i.location.kind !== 'carried') continue;
    const g = gearOf(i);
    if (!g || g.stage !== 'tool') continue;
    const b = baseOf(g);
    if (!b) continue;
    debt(b.cost, gearName(g));
    for (const p of contributors(g)) {
      properties.push(p);
      if (i.kind === 'apparel' && p.when === 'always') armor[p.stat] += p.amount;
    }
    const f = g.roll?.mechanism && mechanics[g.roll.mechanism];
    if (!f || eq.disabled?.includes(g.id)) continue;
    const other = effects[f.group];
    if (other) {
      conflicts.push(other.name === f.name
        ? '两件装备都启用了「' + f.name + '」，只能保留一件的效果'
        : '「' + other.name + '」和「' + f.name + '」不能同时启用');
      continue;
    }
    effects[f.group] = f;
  }
  if (Object.keys(effects).length > 3) conflicts.push('每趟最多启用 3 种特殊效果');
  const charm = eq.lanternCharm && charms[eq.lanternCharm];
  if (charm) {
    properties.push({ stat: charm.stat, amount: charm.value, when: 'always', source: charm.name });
    debt(charm.debt, charm.name);
  }
  for (const id of eq.toolIds) {
    if (!id || eq.breach?.[id]) continue;
    const i = items.find((x) => x.id === id);
    if (i?.kind === 'contaminant' && getContaminantSlot(i.contaminant) === 'passive') {
      const cost = toolDebt(i.contaminant);
      if (cost) debt(cost, '被动工具');
    }
  }
  let exchange: GearTotal['exchange'];
  const f = effects.trade;
  if (f) {
    const [key, to, extra] = f.stat.split('/') as [Stat, Stat, Stat?];
    const paid = Math.min(armor[key], statDefs[key]!.cap) >= f.a;
    exchange = { name: f.name, paid };
    if (paid) {
      properties.push({
        stat: key,
        amount: -f.a - Math.max(0, armor[key] - statDefs[key]!.cap),
        source: f.name,
        when: 'always',
      });
      properties.push({ stat: to, amount: f.b, source: f.name, when: 'always' });
      if (extra) properties.push({ stat: extra, amount: f.c, source: f.name, when: 'always' });
    }
  }
  const capacityBonus = Math.min(
    statDefs.carry!.cap,
    properties.reduce((s, x) => s + (x.stat === 'carry' ? x.amount : 0), 0),
  );
  return { effects, properties, conflicts, penalties, costs, capacityBonus, exchange };
}
export function evaluate(kit: ReturnType<typeof assemble>, c: Condition): GearTotal {
  const { effects, properties } = kit;
  const values = allZero(Object.values(statDefs).map((s) => s.id)),
    inactive: string[] = [],
    excess: Partial<Attributes> = {};
  for (const { stat, when, amount, source } of properties) {
    if (!meets(when, c)) {
      inactive.push(source);
      continue;
    }
    if (stat !== 'light') values[stat] += amount;
  }
  if (effects.source || effects.sink) values.load += 10 * c.fire;
  if (effects.sink?.op === 'reserve' && c.fire >= effects.sink.a && c.weight * 2 > c.capacity)
    values.move += effects.sink.b;
  for (const { id, cap } of Object.values(statDefs)) {
    if (values[id] > cap) {
      excess[id] = values[id] - cap;
      values[id] = cap;
    }
  }
  return { ...kit, values, excess, inactive, condition: c };
}

/** Apply the veil to the entire boosted radius. A bonus and a veil of
 * the same size do not cancel each other. */
export function gearSightPercent(z: GearTotal): number {
  return (100 + z.values.sight) * (1 - z.penalties.veil / 100) - 100;
}

// Omitting passage preserves the timing contract of expeditions already in progress.
export function attackPlan(g: GearInstance, z: GearTotal, growth = 1, passage?: Passage) {
  const b = baseOf(g);
  if (!b || !isWeapon(b)) throw Error('武器定义失效');
  const f = z.effects.shape;
  const old = g.roll ? undefined : WEAPON_DATA[g.definitionId];
  const rank = g.roll?.rank ?? (old?.qualityRank ?? 1) - 1;
  const [lo, hi] = power[b.power - 1]![rank]!;
  const before = old ? ((oldSpeed as Record<string, number>)[g.definitionId] ?? 1) : 1;
  const stats = passage && styles[b.id] ? strokeStats(b, passage.index) : undefined;
  const speed = (1 + z.values.haste / 100) * growth * before;
  const rate = Math.max(.5, Math.min(2, speed * ((stats?.pace ?? 100) / 100)));
  const combo: StrokePlan | undefined = stats && passage
    ? { index: passage.index, from: passage.from, to: passage.to, rate } : undefined;
  if (combo && passage?.cancelledAt !== undefined) combo.cancelledAt = passage.cancelledAt;
  const clock = combo && strikeTiming(b.id, combo);
  const interval = clock?.interval ?? b.interval_ms / rate;
  // Scale the base roll only. Flat damage, shape, wounds and fire still pay exactly once.
  const damage = (n: number) => Math.round(n * (stats?.power ?? 100) / 100) + z.values.force;
  const targets = Math.min(3, Math.max(1, b.targets + (f?.a ?? 0)));
  const width = b.width + (f?.b ?? 0) / (b.mode === 'fan' ? 1 : 2);
  const sound = noise[b.sound - 1]!;
  const adjusted = (n: number) => Math.round(n * (1 - z.values.quiet / 100)) + z.penalties.clang;
  return {
    id: g.id,
    base: b.id,
    rank: qualities[rank]!.quality_rank,
    mode: b.mode,
    reach: b.reach as number,
    width,
    targets,
    interval,
    contact: clock?.contact ?? interval * tempos[b.tempo],
    ...(combo && { combo }),
    low: damage(lo),
    high: damage(hi),
    shapeDamage: f?.c ?? 0,
    slow: z.values.slow,
    clean: z.values.clean,
    hunger: z.penalties.hunger,
    clang: z.penalties.clang,
    swing: adjusted(sound.swing),
    hit: adjusted(sound.hit),
    kill: adjusted(sound.kill),
    effects: z.effects,
  };
}
/** Only an in-flight strike needs its source, including a weapon that just broke.
 * Lists, the sight and practice views never put a second weapon in the inventory. */
export interface StrikeStart {
  weapon: GearInstance;
  condition: Condition;
  disabled: boolean;
  growth: number;
}
export type AttackPlan = ReturnType<typeof attackPlan> & { start?: StrikeStart };
export function attackSeries(g: GearInstance, z: GearTotal, growth = 1) {
  const first = attackPlan(g, z, growth, opening);
  if (!first.combo) return [first];
  return ([0, 1, 2] as const).map(index => attackPlan(g, z, growth, {
    index, from: index === 0 ? 'rest' : 'hit', to: 'hit',
  }));
}
export interface TargetPoint {
  id: string;
  distance: number;
  angle: number;
  blocked?: boolean;
  gap?: boolean;
  host?: string;
}
export function contacts<T extends TargetPoint>(
  a: { mode: WeaponBase['mode']; reach: number; width: number; targets: number },
  points: readonly T[],
  preferred?: string,
): T[] {
  const kept = new Set<string>();
  const hits = points
    .filter((p) => {
      const ang = Math.abs(p.angle);
      if (p.blocked || p.distance < 0 || p.distance > a.reach || (a.mode === 'shot' && p.gap)) return false;
      if (a.mode !== 'shot' && p.distance <= 16 && (ang <= 90 || !p.distance)) return true;
      return a.mode === 'fan'
        ? ang <= a.width / 2
        : ang <= 90 && p.distance * Math.sin((ang * Math.PI) / 180) <= a.width / 2 + 1e-8;
    })
    .sort(
      (p, q) =>
        p.distance - q.distance ||
        Math.abs(p.angle) - Math.abs(q.angle) ||
        (p.id < q.id ? -1 : p.id === q.id ? 0 : 1),
    );
  const unique = hits.filter((p) => {
    const id = p.host ?? p.id;
    if (kept.has(id)) return false;
    kept.add(id);
    return true;
  });
  // A lock changes only which eligible body receives the first blow.
  // Intervening cores still consume the same shared target budget.
  const focus = preferred ? unique.findIndex(p => p.id === preferred) : -1;
  if (focus > 0) {
    const nearer = unique.slice(0, focus);
    unique.splice(0, focus + 1, ...nearer.filter(p => p.host), unique[focus]!, ...nearer.filter(p => !p.host));
  }
  return unique.slice(0, a.targets);
}

export const actionTiming = (a: AttackPlan) => {
  const activeMs = a.combo
    ? Math.min(a.interval - a.contact, strikeTiming(a.base, a.combo).hold)
    : Math.min(55, a.interval * 0.1);
  return { windupMs: a.contact, activeMs, recoveryMs: a.interval - a.contact - activeMs };
};
export function validPlan(value: unknown): value is AttackPlan {
  const a = value as AttackPlan;
  if (
    !a ||
    typeof a.id !== 'string' ||
    !a.id ||
    typeof a.base !== 'string' ||
    !a.effects ||
    typeof a.effects !== 'object' ||
    Array.isArray(a.effects) ||
    Object.keys(a.effects).length > 3
  )
    return false;
  const b = baseOf({ definitionId: a.base } as GearInstance);
  if (
    !b ||
    b.id !== a.base ||
    !isWeapon(b) ||
    a.mode !== b.mode ||
    (a.combo !== undefined && !validStrokePlan(a.combo, b)) ||
    !Number.isInteger(a.rank) ||
    a.rank < 1 ||
    a.rank > 4
  )
    return false;
  for (const [key, e] of Object.entries(a.effects)) {
    if (!e || e.group !== key || typeof e.id !== 'string' || JSON.stringify(e) !== JSON.stringify(mechanics[e.id]))
      return false;
  }
  const stats = a.combo && strokeStats(b, a.combo.index);
  const clock = a.combo && strikeTiming(b.id, a.combo);
  const damage = (n: number) => Math.round(n * (stats?.power ?? 100) / 100);
  const f = a.effects.shape;
  const [lo, hi] = power[b.power - 1]![a.rank - 1]!;
  const between = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
  return (
    a.targets === Math.max(1, Math.min(3, b.targets + (f?.a ?? 0))) &&
    a.shapeDamage === (f?.c ?? 0) &&
    a.reach === b.reach &&
    a.width === b.width + (f?.b ?? 0) / (b.mode === 'fan' ? 1 : 2) &&
    (clock ? a.contact === clock.contact && a.interval === clock.interval :
      a.contact === a.interval * tempos[b.tempo] && a.interval >= 0.5 * b.interval_ms && a.interval <= 2 * b.interval_ms) &&
    between(a.low - damage(lo), 4) &&
    a.high - damage(hi) === a.low - damage(lo) &&
    between(a.slow, 30) &&
    between(a.clean, 40) &&
    between(a.hunger, 12) &&
    between(a.clang, 288) &&
    [a.swing, a.hit, a.kill].every((v) => between(v, 600))
  );
}
