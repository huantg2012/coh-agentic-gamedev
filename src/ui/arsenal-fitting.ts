import { apparelSlots, type BreachKind } from '@/types/inventory-types';
import type { InventoryStore } from '@/systems/inventory-store';
import { getCatalogRuntimeAbility, getContaminantSlot } from '@/systems/contaminant-catalog';
import { survivalWithGear } from '@/systems/survival-attributes';
import { groups, gearOf, mechanics, statDefs, weaponSpec, type Mechanism, type Stat } from '@/systems/arsenal/catalog';
import { opening } from '@/systems/arsenal/melee';
import { attackPlan, attackSeries, contributors, evaluate, meets } from '@/systems/arsenal/projection';
import { getAssimilationModulators, getPrimaryModulators, type PrimaryAssimilation } from '@/systems/assimilation-system';
import { singleTarget } from '@/systems/arsenal/benchmark';
import { FieldEffects, searchPlan, pct, round2 } from '@/systems/arsenal/events';
import { FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import { amountText, damageRange, price, seriesRows } from '@/systems/arsenal/describe';
import { distance, seconds, soundRange } from '@/systems/arsenal/wording';
import { GAME_CONSTANTS } from '@/config/constants';

export type ConditionPick = { high?: boolean; chase?: boolean; fire?: number; cargo?: number };
export type FitRequest = { slot?: string; id?: string | null; mode?: BreachKind; flip?: string } & ConditionPick;
export type Projection = ReturnType<typeof forecast>;
export const fitNumber = (n: number) => String(round2(n));
export const fitWeight = (n: number) => (n / 10).toFixed(1);
const rate = (n: number) => fitNumber(n) + '%';
const isApparel = (x: string): x is (typeof apparelSlots)[number] => apparelSlots.some((s) => s === x);

/** Rehearse on a detached copy. All slot and physical item rules come from InventoryStore. */
export function forecast(source: InventoryStore, r: FitRequest = {}, growth = 1, openingPollution = 0, effect?: PrimaryAssimilation) {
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
    pollution: r.high ? 75 : openingPollution,
    chase: !!r.chase,
    fire: kit.effects.sink || kit.effects.source ? (r.fire ?? 0) : 0,
  };
  const total = evaluate(kit, c);
  const { values: v, penalties: p, effects: f } = total;
  const survival = survivalWithGear(total, weight, capacity);
  // Multiplied bonuses can straddle a tenth of a metre. Keep the full
  // product for the preview and round only the final displayed value.
  const sight = (100 + survival.sightPercent) * sightTool - 100;
  const pollutionFactor = effect?.pollutionFactor ?? 1;
  const modifiers = effect ? getPrimaryModulators(c.pollution, effect) : getAssimilationModulators(c.pollution, 0);
  const speed =
    Math.max(0.5, (1 + v.move / 100) * pct(p.drag) * modifiers.speedMult) *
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
  const notes: { text: string; warn: boolean; block?: boolean }[] = [];
  const note = (text: string, warn = false, block = false) => notes.push({ text, warn, block });
  const linked = new Set<string>();
  const link = (fx?: Mechanism) => {
    const s = enabled.find((k) => k.on && k.fx === fx);
    if (s) linked.add(s.slot);
  };
  if (error) note(error, true, true);
  for (const conflict of total.conflicts) note(conflict + '。请在「整套效果」停用冲突项。', true, true);
  if (own > capacity) note('已超重 ' + fitWeight(own - capacity) + '，请卸下物品或提高负重上限。', true, true);
  if (own <= capacity && room < 0) note('带上这些收获会超重 ' + fitWeight(-room) + '。', true);
  if (!weapon) note('出发前请装备一把已完成供奉的武器。', true, true);
  // The payment decision belongs to assemble(). Keep the eligible input
  // visible separately from the capped total after exchange and conditions.
  const armor = apparelSlots.flatMap((slot) => {
    const id = eq()[`${slot}Id`];
    const worn = id && store.getItem(id);
    return worn && worn.kind === 'apparel' ? contributors(worn.apparel) : [];
  });
  const investment = (key: Stat) => Math.min(statDefs[key]!.cap, armor
    .filter((t) => t.when === 'always' && t.stat === key)
    .reduce((a, b) => a + b.amount, 0));
  const trade = f.trade && total.exchange ? {
    ...total.exchange, cost: f.trade.a, input: f.trade.stat.split('/')[0] as Stat, effect: f.trade,
  } : undefined;
  if (trade && !trade.paid) {
    const { name, unit } = statDefs[trade.input]!;
    const gap = trade.cost - investment(trade.input);
    const missing = unit === '%' ? `${gap} 个百分点` : amountText(trade.input, gap);
    const source = trade.input === 'sight' ? '常驻视距' : '防具常驻' + name;
    note(`${trade.name}未生效。${source}还差 ${missing}，需凑满 ${amountText(trade.input, trade.cost)}。`, true);
  }
  const incoming = FIELD_PRESSURE.map((level) => effect?.friendly ? 0 : round2(level.damage * (effect?.damageFactor ?? 1)));
  const blocked = incoming.map((n) => round2((n * v.guard) / 100));
  if (plan) {
    const a = plan,
      uses = weapon!.usesRemaining;
    const series = a.combo ? attackSeries(weapon!, total, growth) : [a];
    const solo = singleTarget(series, v.ward, c.pollution, c.fire, pollutionFactor);
    if (a.combo) {
      const scores = [series.reduce((n, x) => n + x.low + x.high + 2 * x.shapeDamage, 0),
        a.reach, a.width, -series.reduce((n, x) => n + x.interval, 0)];
      seriesRows(series).forEach(([label, value], i) => row(label, value, scores[i]));
    } else {
      row('常规伤害', damageRange(a), a.low + a.high + 2 * a.shapeDamage);
      row('攻击距离', distance(a.reach), a.reach);
      if (a.mode === 'fan') row('横扫角度', a.width + '°', a.width);
      else row('攻击宽度', distance(a.width), a.width);
    }
    row('每击最多命中', a.targets + ' 个目标', a.targets);
    if (!a.combo) row('出手到命中', seconds(a.contact), -a.contact);
    row('单击用时', seconds(a.interval), -a.interval);
    row('挥动声传出', soundRange(a.swing), -a.swing);
    row('命中声传出', soundRange(a.hit), -a.hit);
    row('击倒声传出', soundRange(a.kill), -a.kill);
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
      const hit = sim.hit(action, action.low, victims, poll, state.values.ward, action.hit, undefined, undefined, undefined, pollutionFactor);
      poll += hit.paid;
      sim.tick(action.interval - action.contact, { x: 0, y: 0 });
      return hit;
    });
    const first = attacks[0]!,
      second = attacks[1];
    row('首击最多增加的污染', '+' + fitNumber(first.paid), -first.paid);
    if (!second) note('再命中一次，武器就会损坏。' + (a.targets > 1 ? '最后一击仍能伤到多个敌人。' : ''), true);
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
    if (a.combo && uses === 2) note('武器再命中两次就会损坏，无法打完三连击。', true);
    if (a.combo || f.mark || f.wound || f.strike || f.source || f.sink || f.split || f.shape) {
      if (second) {
        const damage = attacks.map(x => x.blows[0]!.damage);
        row('首个目标最低伤害', damage.join(' / '), damage.reduce((sum, n) => sum + n, 0));
        note(
          `若连续 ${attacks.length} 击都打中同样的 ${a.targets} 个敌人，合计增加 ${fitNumber(poll - c.pollution)} 点污染，消耗 ${attacks.length} 点耐久。`,
        );
      }
      for (const fx of Object.values(f)) if (sim.report.mechanisms[fx.id]) link(fx);
      if (linked.size) linked.add('weapon');
    }
    for (const fx of [f.split, f.mark, f.source]) {
      if (fx?.fact === 'crowd' && a.targets < 2) note('「' + fx.name + '」需要一击伤到两个敌人。这把武器每次只能打中一个。', true);
    }
    if (f.mark?.id === 'nick' && a.hit > 96)
      note('命中声能传出 ' + distance(a.hit) + '，需降到 ' + distance(96) + ' 以内才能触发「暗伤」。', true);
    if ((f.strike?.fact === 'held' || f.mark?.fact === 'held') && !v.slow)
      note('武器不能让敌人减速。先用污染物减速、定住或绊停敌人。');
  }

  if (f.wound && !f.mark) note('「' + f.wound.name + '」需要裂伤，请搭配能留下裂伤的装备。', true);
  if (f.source?.id === 'extract' && !f.mark) note('「取火」需要先给敌人留下裂伤。', true);
  if (f.source?.id === 'harvest' && search.sound > 64)
    note('翻找声能传出 ' + distance(search.sound) + '，需降到 ' + distance(64) + ' 以内才能触发「拾火」。', true);
  if (f.source?.id === 'supply' && !search.full)
    note('负重再增加 ' + fitWeight(Math.floor(capacity * 0.75) + 1 - weight) + '，翻找成功就能触发「囤积」。');
  if (f.source?.id === 'brace' || f.mark?.id === 'retort') {
    note(
      '在低、中、重污染的裂隙，防具可分别挡下普通敌人一击中的 ' + blocked.join(' / ') + ' 点伤害。加上代伤，挡下至少 6 点才能触发效果。',
      blocked.every((n) => n < 6),
    );
  }
  if (f.sink && !f.source)
    note(
      '每次成功破封能获得 1 余火。' + (active.some((x) => x.mode) ? '' : '当前没有获取余火的途径，请选一件污染物用于破封。'),
      !active.some((x) => x.mode),
    );
  if (f.salve && !active.some((x) => x.mode === 'heal' || x.mode === 'purge'))
    note('「包扎」会把缝肉或析污多出的点数转为代伤。请先选一件污染物用于缝肉或析污。', true);
  if (total.inactive.length) note('当前条件下，' + total.inactive.join('、') + ' 暂不生效。');
  for (const [k, n] of Object.entries(total.excess))
    note(`${statDefs[k]!.name}已达上限，多出的 ${amountText(k as Stat, n)} 不会生效。`, true);
  per('承伤减免', v.guard);
  per('环境减伤', Math.min(50, v.guard + v.shell));
  per('污染抗性', v.ward);
  const natural = round2(pct(v.ward) * (100 + p.leak) * pollutionFactor - 100);
  row('污染自然增速变化', (natural > 0 ? '+' : '') + rate(natural), -natural);
  const ground = round2(100 * (pct(v.seal) * pct(v.ward) * pollutionFactor - 1));
  row('地面污染变化', (ground > 0 ? '+' : '') + rate(ground), -ground);
  const detection = effect?.friendly ? 0 : GAME_CONSTANTS.CHAOS.DETECTION_BONUS * pct(v.ward) * pct(v.hide) * pollutionFactor;
  row('被发现时增加污染', '+' + fitNumber(detection), -detection);
  row('翻找耗时', seconds(search.duration), -search.duration);
  row('翻找声传出', soundRange(search.sound), -search.sound);
  const summary = Object.values(statDefs).flatMap(({ id, name }) => {
    const from = total.properties
      .filter((t) => t.stat === id && meets(t.when, c))
      .map((t) => t.source + ' ' + (t.amount > 0 ? '+' : '') + amountText(id, t.amount));
    if (id === 'load' && c.fire) from.push('余火 +' + amountText(id, 10 * c.fire));
    if (id === 'move' && f.sink?.id === 'porter' && c.fire >= f.sink.a && weight * 2 > capacity)
      from.push(f.sink.name + ' +' + amountText(id, f.sink.b));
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
    condition: c,
    values: v,
    excess: total.excess,
    trade,
    investment,
    durability: weapon ? { remaining: weapon.usesRemaining, max: weaponSpec(weapon)!.maxUses } : undefined,
    pollution: c.pollution,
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
