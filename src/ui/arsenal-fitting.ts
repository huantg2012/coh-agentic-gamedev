import { apparelSlots, type BreachKind } from '@/types/inventory-types';
import type { InventoryStore } from '@/systems/inventory-store';
import { getCatalogRuntimeAbility, getContaminantSlot } from '@/systems/contaminant-catalog';
import { survivalWithGear } from '@/systems/survival-attributes';
import { groups, gearOf, mechanics, statDefs, type Mechanism, type Stat } from '@/systems/arsenal/catalog';
import { opening } from '@/systems/arsenal/melee';
import { attackPlan, attackSeries, evaluate, meets } from '@/systems/arsenal/projection';
import { getAssimilationModulators } from '@/systems/assimilation-system';
import { singleTarget } from '@/systems/arsenal/benchmark';
import { FieldEffects, searchPlan, pct, round2 } from '@/systems/arsenal/events';
import { FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import { amountText, damageRange, price, seriesRows } from '@/systems/arsenal/describe';

export type ConditionPick = { high?: boolean; chase?: boolean; fire?: number; cargo?: number };
export type FitRequest = { slot?: string; id?: string | null; mode?: BreachKind; flip?: string } & ConditionPick;
export type Projection = ReturnType<typeof forecast>;
export const fitNumber = (n: number) => String(round2(n));
export const fitWeight = (n: number) => (n / 10).toFixed(1);
const rate = (n: number) => fitNumber(n) + '%';
const isApparel = (x: string): x is (typeof apparelSlots)[number] => apparelSlots.some((s) => s === x);

/** Rehearse on a detached copy. All slot and physical item rules come from InventoryStore. */
export function forecast(source: InventoryStore, r: FitRequest = {}, growth = 1) {
  const store = r.slot || r.flip ? source.fittingCopy() : source;
  let error = '';
  if (r.slot && r.id !== undefined) {
    const result =
      r.slot === 'weapon'
        ? store.prepareWeapon(r.id)
        : r.slot === 'charm'
          ? store.prepareCharm(r.id)
          : isApparel(r.slot)
            ? store.prepareApparel(r.slot, r.id)
            : store.prepareTool(r.id, Number(r.slot), r.mode);
    if (!result.ok)
      error = r.mode ? '这项破封已占用一个主动位。先卸下原件或选择别的用法。' : '这件物品目前不能装在这里。';
  }
  const eq = () => store.getEquipment();
  if (!error && r.flip && !store.enableMechanism(r.flip, !!eq().disabled?.includes(r.flip)).ok)
    error = '请先装配这件物品。';
  const { weaponId, toolIds, breach, disabled } = eq();
  const weapons = weaponId ? store.getItem(weaponId) : null;
  const weapon = weapons?.kind === 'weapon' ? weapons.weapon : null;
  const active = toolIds.flatMap((id) => {
    const x = id && store.getItem(id);
    return x && x.kind === 'contaminant'
      ? [
          {
            id: x.id,
            ability: getCatalogRuntimeAbility(x.contaminant),
            passive: !breach?.[x.id] && getContaminantSlot(x.contaminant) === 'passive',
            mode: breach?.[x.id],
          },
        ]
      : [];
  });
  const sightTool = active.find((x) => x.passive && x.ability?.familyId === 'sight')?.ability?.paramValue ?? 1;
  const enabled = [['weapon', weaponId], ...apparelSlots.map((s) => [s, eq()[`${s}Id`]])].flatMap(([slot, id]) => {
    if (!id || !slot) return [];
    const g = gearOf(store.getItem(id)!);
    const fx = g?.roll?.mechanism && mechanics[g.roll.mechanism];
    return fx ? [{ slot, id, fx, on: !disabled?.includes(id) }] : [];
  });
  const capacity = store.getCapacity(),
    own = store.getCarryWeight();
  const weight = own + (r.cargo ?? 0);
  const kit = store.getAssembly();
  const c = {
    weight,
    capacity,
    pollution: r.high ? 75 : 0,
    chase: !!r.chase,
    fire: kit.effects.sink || kit.effects.source ? (r.fire ?? 0) : 0,
  };
  const total = evaluate(kit, c);
  const { values: v, penalties: p, effects: f } = total;
  const survival = survivalWithGear(total, weight, capacity);
  const sight = round2((100 + survival.sightPercent) * sightTool - 100);
  const speed =
    Math.max(0.5, (1 + v.move / 100) * pct(p.drag) * getAssimilationModulators(c.pollution, 0).speedMult) *
    survival.burdenSpeedFactor;
  const legacy = store.getRun()?.status === 'active' && !store.getRun()?.meleeVersion;
  const plan = weapon ? attackPlan(weapon, total, growth, legacy ? undefined : opening) : undefined;
  const search = searchPlan(total, weight, capacity, false, c.fire);
  const rows: Record<string, { value: string; score: number }> = {};
  const row = (label: string, value: string, score = 0) => {
    rows[label] = { value, score };
  };
  const per = (label: string, n: number) => row(label, rate(n), n);
  const room = capacity - weight;
  row('负重', fitWeight(weight) + ' / ' + fitWeight(capacity), room);
  per('平地步速', speed * 100);
  const notes: { text: string; warn?: boolean }[] = [];
  const note = (text: string, warn = false) => notes.push({ text, warn });
  const linked = new Set<string>();
  const link = (fx?: Mechanism) => {
    const s = enabled.find((k) => k.on && k.fx === fx);
    if (s) linked.add(s.slot);
  };
  if (error) note(error, true);
  for (const conflict of total.conflicts) note(conflict + '。请停用一条再出发。', true);
  if (own > capacity) note('超出 ' + fitWeight(own - capacity) + ' 重，需要卸下物品。', true);
  if (own <= capacity && room < 0) note('计划收获超过空余负重 ' + fitWeight(-room) + ' 重。', true);
  if (!weapon) note('出发还需要一把成熟武器。', true);
  if (total.exchange && !total.exchange.paid && f.trade) {
    const k = f.trade.stat.split('/')[0] as Stat;
    const available = total.properties
      .filter((t) => t.when === 'always' && t.stat === k)
      .reduce((a, b) => a + b.amount, 0);
    note(`${f.trade.name}未生效。需交出 ${f.trade.a} 点防具常驻${statDefs[k]!.name}，现有 ${available} 点。`, true);
  }
  const incoming = FIELD_PRESSURE.map((level) => level.damage);
  const blocked = incoming.map((n) => round2((n * v.guard) / 100));
  if (plan) {
    const a = plan,
      uses = weapon!.usesRemaining;
    const series = a.combo ? attackSeries(weapon!, total, growth) : [a];
    const solo = singleTarget(series, v.ward, c.pollution, c.fire);
    if (a.combo) {
      const scores = [series.reduce((n, x) => n + x.low + x.high + 2 * x.shapeDamage, 0),
        a.reach, a.width, -series.reduce((n, x) => n + x.interval, 0)];
      seriesRows(series).forEach(([label, value], i) => row(label, value, scores[i]));
      row('每击人数', String(a.targets), a.targets);
    } else {
      row('常规伤害', damageRange(a), a.low + a.high + 2 * a.shapeDamage);
      row('射程 / 人数', a.reach + ' / ' + a.targets, a.targets);
      row('覆盖', a.mode === 'fan' ? a.width + '°' : '宽 ' + a.width, a.width);
    }
    row(a.combo ? '单击接触 / 收势' : '触及 / 间隔', Math.round(a.contact) + ' / ' + Math.round(a.interval) + ' 毫秒', -a.interval);
    row('出手声', String(a.swing), -a.swing);
    row('命中 / 击杀声', a.hit + ' / ' + a.kill, -a.hit - a.kill);
    // Consecutive attacks against surviving targets, at minimum rolls. Use the field event order for marks, fire and payments.
    const sim = new FieldEffects();
    sim.state.fire = c.fire;
    let poll = c.pollution;
    const attacks = Array.from({ length: Math.min(a.combo ? 3 : 2, uses) }, (_, step) => {
      const state = evaluate(kit, { ...c, pollution: poll, fire: sim.state.fire });
      const action = attackPlan(weapon!, state, growth, series[step]?.combo);
      sim.tick(action.contact, { x: 0, y: 0 });
      const victims = Array.from({ length: a.targets }, (_, i) => ({
        id: String(i),
        hp: 999,
        slow: 0,
        immobile: false,
      }));
      const hit = sim.hit(action, action.low, victims, poll, state.values.ward, action.hit);
      poll += hit.paid;
      sim.tick(action.interval - action.contact, { x: 0, y: 0 });
      return hit;
    });
    const first = attacks[0]!,
      second = attacks[1];
    row('命中满员污染', '+' + fitNumber(first.paid), -first.paid);
    if (second) row('次击首敌', String(second.blows[0]!.damage), second.blows[0]!.damage);
    else note('仅剩一次命中。最后一击仍结算所有目标，之后武器损坏。', true);
    row('击倒所需击数', solo.map((s) => s.range).join(' / '), -solo.reduce((n, s) => n + s.expectedHits, 0));
    if (solo.some((r) => r.worst > uses))
      note(
        '面对生命 ' +
          solo
            .filter((r) => r.worst > uses)
            .map((r) => r.health)
            .join('、') +
          ' 的敌人，剩余耐久可能不足。',
        true,
      );
    if (attacks[2]) row('重击首敌', String(attacks[2].blows[0]!.damage), attacks[2].blows[0]!.damage);
    if (a.combo && uses === 2) note('仅剩两次命中，连续打中两次后会损坏。', true);
    if (a.combo || f.mark || f.wound || f.strike || f.source || f.sink || f.split || f.shape) {
      if (second)
        note(
          `若连击每次都打满 ${a.targets} 名存活敌人，首敌最低受伤 ${attacks.map(x => x.blows[0]!.damage).join(' → ')}。合计污染 +${fitNumber(poll - c.pollution)}，耗 ${attacks.length} 耐久。`,
        );
      for (const fx of Object.values(f)) if (sim.report.mechanisms[fx.id]) link(fx);
      if (linked.size) linked.add('weapon');
    }
    for (const fx of [f.split, f.mark, f.source]) {
      if (fx?.fact === 'crowd' && a.targets < 2) note(fx.name + '需要一击伤到两敌。这把武器只能命中一人。', true);
    }
    if (f.mark?.id === 'nick' && a.hit > 96) note('命中声 ' + a.hit + ' 超过 96，暗伤需要消声。', true);
    if ((f.strike?.fact === 'held' || f.mark?.fact === 'held') && !v.slow)
      note('武器没有缓速，需先用工具或地形限制敌人。');
  }

  if (f.wound && !f.mark) note(f.wound.name + '缺少留下裂伤的装备，无法消耗旧伤。', true);
  if (f.source?.id === 'extract' && !f.mark) note('取火需要先给敌人留下裂伤。', true);
  if (f.source?.id === 'harvest' && search.sound > 64)
    note('翻找声 ' + search.sound + ' 超过 64，拾火需要消声。', true);
  if (f.source?.id === 'supply' && !search.full)
    note('再带 ' + fitWeight(Math.floor(capacity * 0.75) + 1 - weight) + ' 重，翻找就能触发囤积。');
  if (f.source?.id === 'brace' || f.mark?.id === 'retort') {
    note(
      '低、中、重污染的普通一击分别可挡 ' + blocked.join(' / ') + ' 点。挡下 6 点才触发，代伤也算。',
      blocked.every((n) => n < 6),
    );
  }
  if (f.sink && !f.source)
    note(
      '每次成功破封能得 1 余火。' + (active.some((x) => x.mode) ? '' : '未带破封物，当前组合没有取火途径。'),
      !active.some((x) => x.mode),
    );
  if (f.salve && !active.some((x) => x.mode === 'heal' || x.mode === 'purge')) note('包扎需要缝肉或析污溢出。', true);
  if (total.inactive.length) note('未满足条件　' + total.inactive.join('、'));
  for (const [k, n] of Object.entries(total.excess))
    note(`${statDefs[k]!.name}超过上限 ${amountText(k as Stat, n)}。`, true);
  per('承伤减免', v.guard);
  per('环境减伤', Math.min(50, v.guard + v.shell));
  per('污染抗性', v.ward);
  row('自然渗透', rate(pct(v.ward) * (100 + p.leak)), -pct(v.ward) * (100 + p.leak));
  row('接触污染', '+' + fitNumber(5 * pct(v.seal) * pct(v.ward)), -5 * pct(v.seal) * pct(v.ward));
  row('被发现污染', '+' + fitNumber(3 * pct(v.ward) * pct(v.hide)), -3 * pct(v.ward) * pct(v.hide));
  row('翻找 / 声', search.duration + ' / ' + search.sound, -search.duration);
  per('视距变化', sight);
  const summary = Object.values(statDefs).flatMap(({ id, name }) => {
    const from = total.properties
      .filter((t) => t.stat === id && meets(t.when, c))
      .map((t) => t.source + ' ' + (t.amount > 0 ? '+' : '') + t.amount);
    if (!v[id] && !from.length) return [];
    const final = id === 'light' ? from.join('、') : amountText(id, v[id]) + '　' + from.join('、');
    return [name + '　' + final];
  });
  const costs = total.costs.map((x) => x.name + '　' + price(x.id));
  const modes = enabled.map(({ fx, on, id, slot }) => ({
    name: groups[fx.group] + ' · ' + fx.name,
    id,
    slot,
    on,
    detail: fx.text,
  }));
  return {
    ...survival,
    sight,
    speed,
    own,
    error,
    notes,
    rows,
    linked,
    costs,
    summary,
    modes,
    room,
    attack: plan,
    search,
    full: search.full,
    light: weight * 2 <= capacity,
    free: Math.max(0, room),
    conflicts: total.conflicts,
  };
}
