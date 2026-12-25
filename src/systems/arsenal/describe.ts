import { qualities } from '@/generated/arsenal-data';
import type { GearInstance, GearRank, GearRoll } from '@/types/inventory-types';
import {
  catalog,
  affixes,
  statDefs,
  mechanics,
  debts,
  rawStats,
  gates,
  isWeapon,
  gearName,
  gearWeight,
  weaponSpec,
  garmentSpec,
  offeringNeed,
  attackModes,
  rollStat,
  type Cost,
  type Stat,
  type Affix,
  type Base,
  baseOf,
} from './catalog';
import { assemble, evaluate, attackPlan } from './projection';
import { armorSlot } from './catalog';

export const amountText = (id: Stat, n: number) => {
  const unit = statDefs[id]!.unit;
  return unit === '份' ? (n / 10).toFixed(1) + ' 重' : n + (unit === '%' ? '%' : ' ' + unit);
};
export const statText = (id: Stat, n: number) =>
  statDefs[id]!.name + (id === 'light' ? ' ' : ' +') + amountText(id, n);
const costText = (id: Cost) => {
  const d = debts[id]!;
  const suffix = {
    clang: '',
    mutter: '',
    hunger: ' 点 / 敌',
    stiff: ' 毫秒',
    leak: '%',
    veil: ' 点',
    drag: ' 点',
    pulse: '',
    burst: '',
    sting: ' 点',
    blood: ' 点',
  }[id];
  return (
    d.name +
    ' · ' +
    (
      { stiff: '翻找时间', leak: '自然污染', drag: '步速', veil: '视距', hunger: '命中污染' } as Record<
        string,
        string
      >
    )[id]?.concat(id === 'veil' || id === 'drag' ? ' −' : ' +') +
    d.value +
    suffix
  );
};
export function price(id: Cost) {
  if (['hunger', 'stiff', 'leak', 'drag', 'veil'].includes(id)) return costText(id);
  const d = debts[id]!;
  return d.name + ' · ' + d.channel + (id === 'pulse' || id === 'burst' ? ' ' : ' +') + d.value;
}
export function affixText(w: Affix, tier: 1 | 2 | 3) {
  return gates[w.when] + ' · ' + statText(w.stat, rollStat(w, tier).amount);
}
export function gearQuality(g: GearInstance) {
  const b = baseOf(g);
  const rank =
    g.roll?.rank ?? (b && isWeapon(b) ? (weaponSpec(g)?.qualityRank ?? 1) : (garmentSpec(g)?.rank ?? 1)) - 1;
  return qualities[rank]!;
}
export const origin = (g: GearInstance) =>
  !g.roll
    ? '旧藏'
    : g.roll.directed
      ? '定向改造'
      : { drop: '自然获得', relief: '补发', first: '教学' }[g.roll.origin];
/** Neutral, single-piece projection. The fitting room separately shows conditional whole-kit totals. */
export function describe(g: GearInstance, disabled = false) {
  const b = baseOf(g)!,
    rank = gearQuality(g),
    id = g.id;
  const state = {
    equipment: {
      weaponId: isWeapon(b) ? id : null,
      toolIds: [],
      defenseIds: [],
      disabled: disabled ? [id] : [],
      ...(!isWeapon(b) ? { [`${armorSlot(b)}Id`]: id } : {}),
    },
    items: [
      {
        id,
        location: { kind: 'carried' as const },
        ...(isWeapon(b)
          ? { kind: 'weapon' as const, weapon: { ...g, stage: 'tool' as const } }
          : { kind: 'apparel' as const, apparel: { ...g, stage: 'tool' as const } }),
      },
    ],
  };
  const kit = assemble(state),
    z = evaluate(kit, {
      weight: gearWeight(g),
      capacity: 160 + kit.capacityBonus,
      pollution: 0,
      chase: false,
      fire: 0,
    });
  const a = isWeapon(b) ? attackPlan(g, z) : null;
  const r = g.roll;
  const f = r?.mechanism ? mechanics[r.mechanism] : undefined;
  const fixed = r
    ? rawStats(b).map(([k, n]) => statText(k, n))
    : kit.properties.map((v) => statText(v.stat, v.amount));
  const words = [r?.prefix, r?.suffix].flatMap((x) =>
    x
      ? [{ label: affixes[x.id]!.name + ' ' + ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'][x.tier], text: affixText(affixes[x.id]!, x.tier) }]
      : [],
  );
  const costs = { label: price(b.cost), text: b.warning + '。' + debts[b.cost]!.response + '。' };
  if (f) words.push({ label: f.name + (disabled ? ' · 已停用' : ' · 机制'), text: f.text });
  const rows = a
    ? [
        ['伤害', `${a.low + a.shapeDamage}–${a.high + a.shapeDamage}`],
        ['出手', attackModes[a.mode] + ' · ' + a.targets + ' 人'],
        ['射程 / 宽度', a.reach + ' / ' + a.width + (a.mode === 'fan' ? '°' : '')],
        ['首次接触 / 间隔', Math.round(a.contact) + ' / ' + Math.round(a.interval) + ' 毫秒'],
        ['声半径', a.swing + ' / ' + a.hit + ' / ' + a.kill],
        ['耐久上限', String(weaponSpec(g)!.maxUses)],
      ]
    : [];
  return {
    b,
    a,
    z,
    kit,
    f,
    fixed,
    words,
    costs,
    rows,
    name: gearName(g),
    rank,
    origin: origin(g),
    weight: gearWeight(g),
    need: offeringNeed(g),
  };
}
export function trial(base: Base, rank: GearRank, prefix = '', end = '', tier?: 1 | 2 | 3): GearInstance {
  const roll: GearRoll = { version: 8, origin: 'drop', rank };
  const t = (tier ?? Math.max(1, rank)) as 1 | 2 | 3;
  if (prefix) roll.prefix = rollStat(affixes[prefix]!, t);
  if (mechanics[end]) roll.mechanism = end;
  else if (end) roll.suffix = rollStat(affixes[end]!, t);
  if (!catalog[base.id]) throw Error('基础物品不存在');
  return { id: 'trial', definitionId: base.id, roll, stage: 'tool', usesRemaining: 1, impactCharges: 3 };
}
