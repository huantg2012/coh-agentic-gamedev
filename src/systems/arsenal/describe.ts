import { qualities } from '@/generated/arsenal-data';
import { INVENTORY_RULES } from '@/generated/contaminant-catalog-data';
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
  minStatTier,
  rollStat,
  type Cost,
  type Stat,
  type Affix,
  type Base,
  baseOf,
} from './catalog';
import { assemble, evaluate, attackPlan, attackSeries, type AttackPlan } from './projection';
import { opening } from './melee';
import { armorSlot } from './catalog';
import { distance, seconds, soundRange } from './wording';

export const amountText = (id: Stat, n: number) => {
  const unit = statDefs[id]!.unit;
  if (id === 'focus') return seconds(n);
  if (unit === '份') return (n / 10).toFixed(1);
  return n + (unit === '%' ? '%' : ' ' + unit);
};
export const statText = (id: Stat, n: number) =>
  id === 'focus' ? '翻找节省 ' + seconds(n) : statDefs[id]!.name + (id === 'light' ? ' ' : ' +') + amountText(id, n);
export function price(id: Cost) {
  const { name, value } = debts[id]!;
  const effect = {
    clang: '武器声更响，能惊动更远的敌人（多传 ' + distance(value) + '）',
    mutter: '翻找声更响，能惊动更远的敌人（多传 ' + distance(value) + '）',
    hunger: '每伤到一个敌人，污染 +' + value,
    stiff: '翻找多用 ' + seconds(value),
    leak: '污染自然增长加快 ' + value + '%',
    veil: '视距 −' + value + '%',
    drag: '移速 −' + value + '%',
    pulse: '可能引起附近敌人怀疑（传出 ' + distance(value) + '）',
    burst: '可能引来敌人搜查（传出 ' + distance(value) + '）',
    sting: '使用后污染 +' + value,
    blood: '缝肉后污染 +' + value,
  }[id];
  return name + ' · ' + effect;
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
      : { drop: '裂隙拾获', relief: '补发', first: '首次发现' }[g.roll.origin];
export const damageRange = (a: AttackPlan) => (a.low + a.shapeDamage) + '–' + (a.high + a.shapeDamage);

const attackDescription = (a: AttackPlan) => attackModes[a.mode] + ' · 最多 ' + a.targets + ' 个目标';
const seriesDamage = (plans: readonly AttackPlan[]) => plans.map(damageRange).join(' / ');

export function seriesRows(plans: readonly AttackPlan[]): [string, string][] {
  if (plans.length < 2) return [];
  let elapsed = 0;
  const times = plans.map(p => {
    const contact = elapsed + p.contact;
    elapsed += p.interval;
    return Math.round(contact) / 1000;
  });
  const { reach, width, mode } = plans[0]!;
  return [
    ['三击伤害', seriesDamage(plans)],
    ['攻击距离', distance(reach)],
    mode === 'fan' ? ['横扫角度', width + '°'] : ['攻击宽度', distance(width)],
    ['出手后第几秒命中', times.join(' / ') + ' 秒'],
  ];
}

/** Neutral, single-piece projection. The fitting room separately shows conditional whole-kit totals. */
export function describe(g: GearInstance, disabled = false, legacy = false) {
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
      capacity: INVENTORY_RULES.carry_capacity_tenths + kit.capacityBonus,
      pollution: 0,
      chase: false,
      fire: 0,
    });
  const a = isWeapon(b) ? attackPlan(g, z, 1, legacy ? undefined : opening) : null;
  const series = a?.combo ? attackSeries(g, z) : [];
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
  if (f) words.push({ label: f.name + (disabled ? ' · 已停用' : ' · 特殊效果'), text: f.text + '。' });
  const rows = a
    ? [
        ['攻击方式', attackDescription(a)],
        ...(a.combo ? seriesRows(series) : [
          ['伤害', damageRange(a)],
          ['攻击距离', distance(a.reach)],
          a.mode === 'fan' ? ['横扫角度', a.width + '°'] : ['攻击宽度', distance(a.width)],
          ['出手到命中', seconds(a.contact)],
        ]),
        ['单击用时', seconds(a.interval)],
        ['挥动声传出', soundRange(a.swing)],
        ['命中声传出', soundRange(a.hit)],
        ['击倒声传出', soundRange(a.kill)],
        ['耐久上限', String(weaponSpec(g)!.maxUses)],
      ]
    : [];
  return {
    b,
    a,
    series,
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
/** Offering results use the attack plan, independently of the order of detail rows. */
export function offeringSummary(g: GearInstance) {
  const { b, fixed, a, series, f, costs } = describe(g);
  // The heading already identifies both affixes. Combine unconditional
  // contributions before exchanges, and explain what the mechanism does.
  const stats = new Map(rawStats(b));
  const prefix = g.roll?.prefix;
  if (prefix) {
    const key = affixes[prefix.id]!.stat;
    stats.set(key, (stats.get(key) ?? 0) + prefix.amount);
  }
  const lines = g.roll ? Array.from(stats, ([key, amount]) =>
    key === 'light' || (a && (key === 'life' || key === 'force')) ? '' : statText(key, amount)) : [...fixed];
  if (a) {
    lines.push(attackDescription(a), a.combo ? '三击伤害 ' + seriesDamage(series) : '伤害 ' + damageRange(a),
      '耐久上限 ' + weaponSpec(g)!.maxUses);
  }
  const suffix = g.roll?.suffix;
  if (suffix) lines.push(affixText(affixes[suffix.id]!, suffix.tier));
  if (f) lines.push(f.text);
  lines.push(costs.label);
  return lines.filter(Boolean).join(' · ');
}

export function trial(base: Base, rank: GearRank, prefix = '', end = '', tier?: 1 | 2 | 3): GearInstance {
  const roll: GearRoll = { version: 8, origin: 'drop', rank };
  const t = (tier ?? Math.max(1, rank)) as 1 | 2 | 3;
  if (prefix) {
    const floor = minStatTier(base, rank, 'P');
    roll.prefix = rollStat(affixes[prefix]!, t < floor ? floor : t);
  }
  if (mechanics[end]) roll.mechanism = end;
  else if (end) roll.suffix = rollStat(affixes[end]!, t);
  if (!catalog[base.id]) throw Error('基础物品不存在');
  return { id: 'trial', definitionId: base.id, roll, stage: 'tool', usesRemaining: 1, impactCharges: 3 };
}
