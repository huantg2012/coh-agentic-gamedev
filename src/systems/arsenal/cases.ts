/** The atlas and automated checks share these fixed encounters. Random loot never calls this adapter. */
import { seconds } from './wording';
import { builds, routes, breach } from '@/generated/arsenal-data';
import { FIELD_CURVES, FIELD_ENCOUNTERS, FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import { POLLUTION_GRADE_DEFINITIONS } from '@/generated/rift-pollution-grade-data';
import { CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { pollutionExposureBetween } from '@/generation/world-study/pollution-grade';
import type { GearInstance, GearRank, GearRoll, InventoryEquipment, InventoryItem } from '@/types/inventory-types';
import {
  armorSlot,
  legalRoll,
  catalog,
  affixes,
  rollStat,
  mechanics,
  isWeapon,
  makeGear,
  gearOf,
  gearName,
  gearWeight,
  weaponSpec,
} from './catalog';
import { following, opening, strikeTiming, type Passage } from './melee';
import { attackPlan, contacts, assemble, evaluate } from './projection';
import { FieldEffects, pct, round2 } from './events';
import { useOf, doseFor } from './tools';

type Scenario = {
  points?: readonly (readonly (number | boolean)[])[];
  durability?: number;
  level?: number;
  cargo?: number;
  poll?: number;
  hp?: number;
  terrain?: number;
  chase?: boolean;
  tools?: readonly (readonly (string | number)[])[];
  charm?: string;
  steps?: readonly string[];
};
export interface Experiment {
  id: string;
  name: string;
  branch: string;
  ask: string;
  goal: string;
  lesson: string;
  fail: string;
  alt: string;
  pairs: readonly (readonly string[])[];
  fixed: readonly string[];
  steps: readonly string[];
  bad: Scenario;
  scene: Scenario;
  plan: { swap?: Record<string, string>; patch?: Scenario };
}
export const experiments: readonly Experiment[] = builds;
export const outfits = routes.filter((x) => x.kind === 'kit');
export const encounters = routes.filter((x) => x.kind === 'scene');
export const variants = ['对照', '只换甲', '只换乙', '两件合用', '不利局面', '另一种穿法'];
export const metricNames: Record<string, string> = {
  hp: '剩余生命',
  damage: '攻击伤害',
  kills: '击倒',
  interval: '出手间隔',
  hitP: '命中污染',
  speed: '步速',
  search: '翻找耗时',
};
export function specimen(spec: string | GearInstance): InventoryItem {
  // A live atlas preview can have rank III values and two different tiers.
  // The abbreviated case strings only encode the number of affixes.
  if (typeof spec !== 'string') {
    const base = catalog[spec.definitionId];
    if (!base || !spec.roll || !legalRoll(base, spec.roll)) throw Error('试配词缀不合法 ' + spec.definitionId);
    return { ...makeGear(base, 'sample-' + base.id, spec.roll, true), location: { kind: 'carried' } };
  }
  const [id, ...mods] = spec.split(' '),
    base = catalog[id!]!;
  const r: GearRoll = { version: 8, rank: mods.length as GearRank, origin: 'drop' };
  for (const part of mods) {
    const [name, tier] = part.split('.');
    if (mechanics[name!]) r.mechanism = name;
    else {
      const w = affixes[name!]!;
      r[w.side === 'P' ? 'prefix' : 'suffix'] = rollStat(w, Number(tier ?? 1) as 1 | 2 | 3);
    }
  }
  if (!legalRoll(base, r)) throw Error('样例词缀不合法 ' + spec);
  return { ...makeGear(base, 'sample-' + id, r, true), location: { kind: 'carried' } };
}
export function example(b: Experiment, variant: number) {
  const mask = Math.min(3, variant),
    swap = variant === 5 ? b.plan.swap : undefined;
  const specs = [...b.pairs.map((pair, i) => pair[mask & (1 << i) ? 0 : 1]!), ...b.fixed];
  if (swap) for (const [i, item] of Object.entries(swap)) specs[Number(i)] = item;
  return {
    specs: specs.filter(Boolean),
    scenario: { ...b.scene, steps: b.steps, ...(variant === 4 ? b.bad : variant === 5 ? b.plan.patch : {}) },
  };
}
/** The comparison UI can recover from an invalid outfit without parsing translated copy. */
export class FittingError extends Error {
  constructor(readonly reason: 'conflict' | 'weight', message: string) {
    super(message);
  }
}

export function caseRun(
  specs: readonly (string | GearInstance)[],
  scenario: Scenario,
  sequence: readonly number[] = [],
) {
  const items = specs.map(specimen),
    equipment: InventoryEquipment = { weaponId: null, toolIds: [], defenseIds: [], lanternCharm: scenario.charm };
  const level = scenario.level ?? 2,
    enemy = FIELD_PRESSURE[level]!,
    pressure = { ...POLLUTION_GRADE_DEFINITIONS[level]!, ...FIELD_CURVES[enemy.grade] };
  for (const item of items) {
    const base = catalog[gearOf(item)!.definitionId]!;
    const key = isWeapon(base) ? 'weaponId' : (`${armorSlot(base)}Id` as const);
    if (equipment[key]) throw Error('构筑重复穿戴 ' + base.name);
    equipment[key] = item.id;
  }
  let kit = assemble({ items, equipment });
  if (kit.conflicts.length) throw new FittingError('conflict', kit.conflicts.join('。'));
  const f = new FieldEffects();
  let fx = kit.effects;
  const tools = (scenario.tools ?? []).map(([id, mode = -1, left]) => {
    const d = CATALOG_ITEMS[String(id)]!;
    return { d, mode: Number(mode), spent: false, left: Number(left ?? d.baseUses) };
  });
  const w = items.find((i) => i.kind === 'weapon');
  if (w?.kind !== 'weapon') throw Error('样例缺少武器');
  const weapon = w.weapon;
  let p = scenario.poll ?? 40,
    hp = scenario.hp ?? 100,
    search = 0,
    damage = 0,
    hitP = 0,
    interval = 0,
    idx = 0,
    silent = 0;
  let durability = scenario.durability ?? weaponSpec(weapon)!.maxUses;
  const actors = (scenario.points ?? [[30, 0]]).map(([distance, angle, wall, gap, host], i) => ({
    id: String(i),
    hp: Number(enemy.health),
    distance: Number(distance),
    angle: Number(angle),
    blocked: !!wall,
    gap: !!gap,
    host: host ? String(host) : undefined,
    immobile: 0,
  }));
  const capacity = 160 + kit.capacityBonus;
  let fixedWeight = items.reduce((n, i) => n + gearWeight(gearOf(i)!), scenario.cargo ?? 0);
  const weight = () => fixedWeight + tools.reduce((n, t) => n + (t.spent ? 0 : t.d.weight), 0);
  const now = () =>
    evaluate(kit, { capacity, weight: weight(), pollution: p, chase: !!scenario.chase, fire: f.state.fire });
  const initial = now(),
    startWeight = weight();
  if (startWeight > capacity) throw new FittingError('weight', '换装后超过负重上限');
  function advance(ms: number) {
    const z = now(),
      before = 140 + f.state.clock / 1000;
    const natural =
      pollutionExposureBetween(pressure, before, before + ms / 1000) *
      pct(z.values.ward) *
      (1 + z.penalties.leak / 100) *
      (scenario.chase ? FIELD_ENCOUNTERS[level]!.chasePercent / 100 : 1);
    p = Math.min(100, p + natural);
    f.tick(ms, { x: 0, y: 0 });
  }
  const timeline: { step: string; hp: number; p: number; fire: number; shield: number; text: string }[] = [];
  const label: Record<string, string> = {
    attack: '攻击',
    search: '翻找',
    cancel: '取消翻找',
    hurt: '受击',
    wait: '等待',
    floor: '地面伤害',
    wall: '隔墙挥击',
    boss: '巨兽攻击',
    use: '使用物件',
    cancelUse: '取消破封',
    leave: '脱战',
  };
  // Adjacent attacks are buffered. Waiting, using a tool or taking a
  // scripted hit gives the previous attack its independent recovery.
  let passage: Passage = opening;
  const steps = scenario.steps ?? [];
  for (const [i, cmd] of steps.entries()) {
    if (hp <= 0) break;
    const [action, param] = cmd.split(' '),
      k = Number(param ?? 0),
      z = now();
    let text = '';
    if (action === 'leave') {
      for (const e of actors) {
        f.patrol(e.id, true, false);
        f.patrol(e.id, false, true);
      }
      text = '敌人回归巡逻，裂伤消退';
    } else if (action === 'cancelUse') {
      f.totals.cancelled++;
      text = '破封中断，物品未消耗';
    } else if (!durability && (action === 'attack' || action === 'wall')) text = '武器已损坏';
    else if (action === 'attack' || action === 'wall') {
      const a = attackPlan(weapon, z, 1, passage);
      interval = a.interval;
      f.totals.swings++;
      const hit = Math.min(a.high, a.low + Math.floor((sequence[idx++] ?? 0) * (a.high - a.low + 1)));
      advance(a.contact);
      const live =
        action === 'wall'
          ? []
          : contacts(
              a,
              actors.filter((e) => e.hp > 0),
            );
      if (live.length) {
        const result = f.hit(
          a,
          hit,
          live.map((e) => ({ id: e.id, hp: e.hp, slow: 0, immobile: e.immobile > f.state.clock })),
          p,
          now().values.ward,
          silent > f.state.clock ? a.clang : a.hit,
        );
        for (const b of result.blows) {
          const e = actors[+b.id]!;
          e.hp -= b.damage;
          e.immobile = 0;
          damage += b.damage;
        }
        p = Math.min(100, p + result.due);
        hitP += result.due;
        text = f.report.log[0]!;
        if (!--durability) {
          fixedWeight -= gearWeight(weapon);
          equipment.weaponId = null;
          kit = assemble({ items, equipment });
          fx = kit.effects;
          f.sync(fx);
          text += ' · 末击后损坏';
        }
      } else text = '挥空，未消耗耐久';
      const next = steps[i + 1]?.split(' ')[0];
      passage = opening;
      if (a.combo && durability && (next === 'attack' || next === 'wall')) {
        const to = live.length ? 'hit' : 'miss';
        interval = strikeTiming(a.base, { ...a.combo, to }).interval;
        passage = { index: following(a.combo.index), from: to, to: 'rest' };
      }
      advance(interval - a.contact);
    } else if (action === 'hurt' || action === 'floor' || action === 'boss') {
      const raw = enemy.damage,
        guard = action === 'floor' ? Math.min(50, z.values.guard + z.values.shell) : z.values.guard;
      const loss = round2(raw * pct(guard));
      if (action !== 'hurt') {
        hp = Math.max(0, round2(hp - loss));
        text = '生命 −' + loss;
        if (action === 'floor') {
          const old = p;
          p = Math.min(100, p + (k || 5) * pct(z.values.seal) * pct(z.values.ward));
          text += ' · 接触污染 +' + round2(p - old);
        }
      } else if (actors[k] && actors[k]!.hp > 0) {
        hp = Math.max(0, round2(hp - f.hurt(fx, String(k), raw, loss, hp)));
        text = f.report.log[0]!;
      } else text = '敌人已被击倒';
    } else if (action === 'search' || action === 'cancel') {
      const lock = f.lock('node', z, weight(), capacity, silent > f.state.clock);
      const elapsed = lock.duration * (action === 'cancel' ? 0.5 : 1);
      search += elapsed;
      advance(elapsed);
      f.finishSearch(fx, action === 'search');
      text = action === 'cancel' ? '翻找中断，未消耗余火' : f.report.log[0]!;
    } else if (action === 'use') {
      const t = tools[k]!;
      if (t && !t.spent) {
        const item = t.d,
          use = useOf(item.familyId!)!,
          special = breach.find((b) => b.name === use.open)!,
          open = breach[t.mode];
        const charges = open ? (open.extra === '-' ? [open.debt] : [open.debt, open.extra]) : [use.debt];
        let dose = 0,
          delta = 0;
        if (
          open &&
          ((open.kind === 'heal' && hp >= 100) ||
            (open.kind === 'purge' && !p) ||
            (open.kind === 'shield' && f.state.shield))
        ) {
          timeline.push({
            step: label[action]!,
            hp,
            p,
            fire: f.state.fire,
            shield: f.state.shield,
            text: '未满足使用条件，物品未消耗',
          });
          continue;
        }
        if (open) {
          dose = doseFor(open.kind, special.kind, item.grade, t.left, item.baseUses);
          if (!dose) throw Error('该物件不能改作此用途');
          advance(open.time);
          if (open.kind === 'heal') {
            delta = Math.min(dose, 100 - hp);
            hp += delta;
          }
          if (open.kind === 'purge') {
            delta = Math.min(dose, p);
            p -= delta;
          }
          t.spent = true;
        } else {
          if (!--t.left) t.spent = true;
          if (item.familyId === 'solidify') actors[0]!.immobile = f.state.clock + item.paramValue;
          if (item.familyId === 'silence') silent = f.state.clock + item.paramValue;
        }
        const due = charges.reduce((v, c) => v + (c === 'blood' ? 8 : c === 'sting' ? 2 : 0), 0) * pct(z.values.ward);
        f.use(fx, charges, p + due <= 100, open?.kind, dose, delta);
        p = Math.min(100, p + due);
        text = item.name + ' · ' + f.report.log[0];
      }
    } else if (action === 'wait') {
      advance(k);
      text = seconds(k);
    } else throw Error('未知验证步骤 ' + cmd);
    timeline.push({ step: label[action!]!, hp, p, fire: f.state.fire, shield: f.state.shield, text });
  }
  const final = now(),
    v = final.values;
  const speed =
    80 *
    Math.max(
      0.5,
      (1 - p / 1000) * (1 + v.move / 100) * pct(final.penalties.drag) * pct((scenario.terrain ?? 0) * pct(v.tread)),
    ) *
    (1 - 0.16 * Math.min(1, Math.max(0, (2 * weight()) / capacity - 1)) * pct(v.load));
  const metrics: Record<string, number> = { hp, damage, hitP, kills: f.totals.kills, interval, search, speed };
  return {
    metrics,
    timeline,
    durability,
    fire: f.state.fire,
    shield: f.state.shield,
    remainingWeight: weight(),
    initial,
    final,
    items,
    kit,
    totals: f.totals,
    report: f.report,
    capacity,
    startWeight,
    tools,
    p,
    names: items.map((i) => gearName(gearOf(i)!)),
    weapon: weaponSpec(weapon)!,
    clock: f.state.clock,
    initialAttack: attackPlan(weapon, initial, 1, opening),
  };
}
