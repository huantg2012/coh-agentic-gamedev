import assert from 'node:assert/strict';
import { findAudioAsset } from '../../src/managers/audio-catalog';
import { checkPlayerCopy } from './check-player-copy';
import { checkStudy } from './study-check';
import { checkDye } from './dye-check';
import { checkGearReceipts } from './gear-receipts';
import { checkGearLifecycles } from './dye-lifecycle';
import {
  bases,
  affixes,
  isWeapon,
  mechanismPool,
  mechanics,
  catalog,
  debts,
  charms,
  statPool,
  category,
  gearOf,
  statDefs,
  gearWeight,
  legalRoll,
  validGear,
  directedRoll,
  rollGear,
  makeGear,
  rollStat,
  type Base,
} from '../../src/systems/arsenal/catalog';
import { singleTarget } from '../../src/systems/arsenal/benchmark';
import { EquipmentSignals } from '../../src/systems/arsenal/signals';
import { trial, describe } from '../../src/systems/arsenal/describe';
import {
  changeWish,
  validDiscoveryRun,
  account,
  kindOf,
  drawGear,
  missesBeforeLock,
  categoryPools,
  groupPool,
} from '../../src/systems/arsenal/loot';
import { motions, sampleGearPose, deployment } from '../../src/systems/arsenal/motion';
import { poseAt } from '../../src/systems/arsenal/choreography';
import { attackSeries, contacts, validPlan, meets, type AttackPlan } from '../../src/systems/arsenal/projection';
import { caseRun, example, experiments } from '../../src/systems/arsenal/cases';
import { breachPlan, doseFor, specialty, toolDebt } from '../../src/systems/arsenal/tools';
import { FieldEffects, validFieldState } from '../../src/systems/arsenal/events';
import { checkExamples, checkAlternatives } from './builds';
import { CATALOG_ITEMS } from '../../src/generated/contaminant-catalog-data';
import { createCatalogContaminant } from '../../src/systems/contaminant-catalog';
import { getContaminantMaxUses } from '../../src/systems/contaminant-quality';
import { breach } from '../../src/generated/arsenal-data';
import type { GearDiscovery, RunInventoryLedger } from '../../src/types/inventory-types';

function checkMotion(a: AttackPlan) {
  assert.ok(validPlan(a), a.base);
  const profile = motions[a.base]!;
  assert.ok(profile);
  const paths = [];
  for (const sequence of [1, 2]) {
    for (const contact of [true, false]) {
      const points = [];
      // Include the exact contact key even when the attack interval is not
      // divisible by the display frame duration. Channel 12 moves the lamp.
      for (let i = 0; i <= 120; i++) {
        const time = i <= 60 ? (i / 60) * a.contact : a.contact + ((i - 60) / 60) * (a.interval - a.contact);
        const p = poseAt(a, time, contact, sequence),
          out = new Float64Array(13);
        out.fill(NaN, 1);
        assert.equal(p.landed, contact && time >= a.contact);
        assert.ok(sampleGearPose(p, time, out));
        assert.ok(out.every(Number.isFinite));
        if (i === 60) {
          assert.equal(out[12], profile.tuck / 100, a.base + ' 提灯避让');
          assert.equal(deployment(p), a.mode === 'shot' ? 1 : 0, a.base + ' 发射时机');
        }
        points.push(out);
      }
      assert.notDeepEqual(points[0], points[60]);
      assert.deepEqual(points[120], points[0], a.base + ' 回收');
      paths.push(points);
    }
  }
  assert.deepEqual(paths[0]!.slice(0, 61), paths[1]!.slice(0, 61), a.base + ' 接触前不可预知结果');
  assert.notDeepEqual(paths[0], paths[1], a.base + ' 命中与落空');
  if (a.mode === 'fan') assert.notDeepEqual(paths[0], paths[2], a.base + ' 反向');
  return JSON.stringify(paths[0]);
}

function checkDiscovery(b: Base) {
  const group = category(b),
    kind = kindOf(b),
    d: GearDiscovery = { seen: [] };
  assert.equal(changeWish(d, kind, group, b.id), false);
  d.seen = groupPool(group).map((t) => t.id);
  assert.ok(changeWish(d, kind, group, b.id));
  const run: RunInventoryLedger = {
    id: 'proof',
    arsenalVersion: 8,
    status: 'active',
    firstAtStart: true,
    carriedOutIds: [],
    destroyedIds: [],
    revealedNodes: {},
    gearReveals: [],
    gearStart: structuredClone(d),
  };
  const max = 4 * (1 + missesBeforeLock(kind)),
    out = [];
  for (let i = 0; i < max; i++) {
    const key = 'pile-' + i;
    const item = drawGear(run, key, 'deep', kind, 5638),
      g = gearOf(item)!;
    const record = { key, base: g.definitionId, origin: g.roll!.origin };
    out.push(item);
    run.gearReveals!.push(record);
    account(d, record);
    run.revealedNodes[key] = [item.id];
    assert.ok(validDiscoveryRun(run, d));
  }
  assert.ok(out.some((item) => gearOf(item)!.definitionId === b.id));
  for (const [i, item] of out.entries()) assert.deepEqual(drawGear(run, 'pile-' + i, 'deep', kind, 5638), item);
  run.gearReveals!.push(run.gearReveals![0]!);
  assert.equal(validDiscoveryRun(run, d), false);
}

function checkCatalog() {
  const actions = ['club', 'spear', 'hammer', 'blade'].flatMap(family =>
    ['air', 'hit', 'finish'].map(part => 'sfx-melee-' + family + '-' + part));
  for (const key of [...actions, 'sfx-inspect-bail', 'sfx-inspect-glove']) {
    const sound = findAudioAsset(key);
    assert.ok(sound && !sound.loop && sound.group === 'SFX' && sound.dir === 'sfx/player', key);
    assert.equal(sound.spatial, /-(hit|finish)$/.test(key) ? 'enemy' : 'none');
  }
  const paths = new Set<string>(),
    seen = new Set<string>();
  let pairs = 0;
  assert.deepEqual(
    [
      bases.length,
      Object.keys(motions).length,
      Object.keys(affixes).length,
      Object.keys(mechanics).length,
      Object.keys(statDefs).length,
      Object.keys(debts).length,
      Object.keys(charms).length,
    ],
    [86, 30, 72, 27, 19, 11, 4],
  );
  assert.deepEqual(
    categoryPools('weapon').map((s) => groupPool(s).length),
    Array(6).fill(5),
  );
  assert.deepEqual(
    categoryPools('apparel').map((s) => groupPool(s).length),
    Array(8).fill(7),
  );
  for (const b of bases) {
    const g = trial(b, 0),
      view = describe(g);
    assert.ok(validGear(g, isWeapon(b) ? 'weapon' : 'apparel'));
    assert.ok(debts[b.cost] && view.kit.penalties[b.cost] > 0 && gearWeight(g) > 0);
    assert.equal(view.name, b.name);
    if (view.a) paths.add(checkMotion(view.a));
    const p = statPool(b, 'P'),
      s = statPool(b, 'S'),
      fx = mechanismPool(b);
    assert.ok(p.length && s.length && fx.length);
    for (const v of [...p, ...s, ...fx]) seen.add(v.id);
    for (const w of p) {
      const suffix = statPool(b, 'S', w);
      assert.ok(suffix.length);
      for (const t of [...suffix, ...fx]) {
        const r = trial(b, 3, w.id, t.id).roll!;
        assert.ok(legalRoll(b, r));
        assert.ok(!legalRoll(b, { ...r, prefix: { ...r.prefix!, amount: r.prefix!.amount + 1 } }));
        pairs++;
      }
    }
    for (const rank of [0, 1, 2, 3] as const) {
      for (let seed = 0; seed < 80; seed++) {
        const roll = rollGear(b, rank, seed);
        assert.ok(legalRoll(b, roll), b.id);
        assert.deepEqual(rollGear(b, rank, seed), roll);
        const item = makeGear(b, 'piece', roll, true);
        assert.ok(item.kind === 'weapon' || item.kind === 'apparel');
        assert.ok(validGear(gearOf(item)!, item.kind));
        assert.ok(gearWeight(gearOf(item)!) >= 1);
        if (seed === 0 && isWeapon(b)) assert.ok(validPlan(describe(gearOf(item)!).a));
      }
    }
    checkDiscovery(b);
  }
  assert.equal(paths.size, 30);
  assert.equal(seen.size, 99);
  console.log('86 件基础物品、99 条词缀、' + pairs + ' 对合法前后缀、30 把武器的正反向轨迹和定向掉落重放通过');
}

function checkConsumables() {
  let active = 0,
    inert = 0;
  for (const x of Object.values(CATALOG_ITEMS)) {
    if (!x.enabled) continue;
    if (x.class === 'inert') {
      assert.ok(charms[x.id]);
      inert++;
      continue;
    }
    const c = createCatalogContaminant({
      id: 'tool',
      definitionId: x.id,
      appearanceId: 'wax_parcel',
      offeringProfileId: 'resist_25',
      quality: 'ordinary',
      acquiredOrdinal: 1,
    });
    assert.equal(specialty(c), undefined);
    c.stage = 'tool';
    c.impactCharges = 3;
    c.catalog!.identification = 'revealed';
    c.usesRemaining = getContaminantMaxUses(c);
    const special = specialty(c);
    assert.ok(special && toolDebt(c), x.id);
    active++;
    for (const entry of breach) {
      const kind = entry.kind,
        can: boolean = kind === special || kind === 'heal' || kind === 'purge';
      assert.equal(!!breachPlan(c, kind), can, x.id + ' ' + kind);
      if (!can) continue;
      const max = c.usesRemaining;
      let prev = 0;
      for (let left = 1; left <= max; left++) {
        const p = breachPlan({ ...c, usesRemaining: left }, kind)!;
        assert.ok(
          p.time > 0 && p.amount > 0 && p.amount >= prev && p.charges.length > 0 && p.sound + p.pollution > 0,
        );
        prev = p.amount;
      }
      assert.equal(doseFor(kind, special, x.grade, 0, max), 0);
      assert.equal(doseFor(kind, special, x.grade, max + 1, max), 0);
    }
  }
  assert.deepEqual([active, inert], [44, 4]);
  console.log('44 件能力污染物、6 个破封用途、4 件灯饰的资格、余次、代价通过');
}

function edges() {
  let n = 0;
  const equal = (a: number, b: number) => {
    n++;
    assert.ok(Math.abs(a - b) < 1e-5, `${a} should equal ${b}`);
  };
  const rejects = (fn: () => unknown) => {
    n++;
    assert.throws(fn);
  };
  const yes = (v: unknown) => {
    n++;
    assert.ok(v);
  };
  type Options = Parameters<typeof caseRun>[1];
  const play = (gear: string[], steps: string[], params: Options = {}) => caseRun(gear, { steps, ...params });
  const run = (id: string, override: Options = {}) => {
    const { specs, scenario } = example(experiments.find((v) => v.id === id)!, 3);
    return caseRun(specs, { ...scenario, ...override });
  };
  const pair = [
      [30, -20],
      [32, 20],
    ],
    crowd = [...pair, [31, 0]];
  const single = play(['sickle reap'], ['attack'], { points: crowd });
  equal(single.fire, 1);
  equal(single.totals.wear, 1);
  equal(play(['sickle reap'], ['attack'], { points: crowd, durability: 1 }).fire, 0);
  const last = play(['sickle reap', 'head_hood cover'], ['attack', 'attack', 'hurt'], {
    points: crowd,
    durability: 1,
  });
  equal(last.totals.spent, 1);
  equal(last.totals.wear, 1);
  equal(last.metrics.hitP!, 15);
  equal(
    run('crowd', {
      points: [
        [30, 0, false, false, 1],
        [31, 0, false, false, 1],
      ],
    }).totals.fires,
    0,
  );
  equal(run('noise', { steps: ['wall'] }).fire, 0);
  equal(run('noise', { steps: ['attack', 'cancel'] }).fire, 1);
  equal(run('quiet', { steps: ['cancel'] }).fire, 0);
  equal(run('burden', { steps: ['search', 'search', 'search'] }).totals.fires, 2);
  equal(run('burden', { cargo: 69 }).fire, 0);
  equal(run('light').startWeight * 2, run('light').capacity);
  equal(run('light', { cargo: 51 }).metrics.interval!, 840 / 1.05);
  const guard = run('guard', { steps: ['hurt', 'wait 3000', 'hurt'] });
  equal(guard.fire, 0);
  equal(guard.metrics.hp!, 78.6);
  equal(run('guard', { steps: ['boss', 'floor'] }).fire, 0);
  equal(run('risk', { poll: 100, steps: ['attack'] }).report.mechanisms.bloodprice ?? 0, 0);
  equal(run('risk', { poll: 100, steps: ['attack'] }).fire, 0);
  equal(play(['dagger feed'], ['attack'], { poll: 98 }).fire, 0);
  const charge = ['short_spear bloodprice', 'mask_range feed'];
  const price = play(charge, ['attack'], { poll: 75 });
  const boundary =
    100 -
    price.metrics.hitP! -
    (price.initialAttack.contact / 1000) *
      1.10 * // The field atlas starts at 140 s, beyond the severe ramp.
      (1 - price.initial.values.ward / 100) *
      (1 + price.initial.penalties.leak / 100);
  const sacrifice = (poll: number) => play(charge, ['attack'], { poll }).report.mechanisms.bloodprice ?? 0;
  equal(sacrifice(boundary), 1);
  equal(sacrifice(boundary + 0.001), 0);
  equal(sacrifice(74), 0);

  equal(run('stitch', { hp: 100, steps: ['use'] }).totals.tools, 0);
  equal(run('stitch', { steps: ['cancelUse'] }).remainingWeight, run('stitch').startWeight);
  equal(run('stitch', { steps: ['use', 'wait 11999', 'hurt'] }).totals.marked, 1);
  equal(run('stitch', { steps: ['use', 'wait 12000', 'hurt'] }).totals.marked, 0);
  equal(run('stitch', { steps: ['use', 'boss'] }).shield, 6);
  equal(run('stitch', { steps: ['use', 'floor'] }).shield, 6);
  equal(run('stitch', { steps: ['use', 'use'] }).report.costs.blood!, 8);
  equal(run('stitch', { steps: ['use'], tools: [['amber_beetle', 0, 1]] }).shield, 0);
  equal(run('stitch', { steps: ['use'], tools: [['salted_vial', 1]], poll: 1 }).shield, 8);
  equal(play(['short_spear thrust', 'mask_watch feed'], ['use'], { tools: [['amber_beetle', 0]], hp: 80 }).fire, 1);
  equal(run('overlap').fire, 1);
  equal(run('overlap').metrics.damage!, 35);
  equal(run('hush', { steps: ['attack', 'attack', 'attack'], level: 2 }).totals.opened, 1);
  equal(run('hush', { steps: ['attack', 'leave', 'attack'], level: 2 }).totals.opened, 0);
  equal(run('hush', { charm: 'split_porcelain_spoon' }).totals.marked, 0);
  equal(
    play(['crowbar', 'wrist_band cut', 'hand_mesh rend'], ['attack', 'attack'], { points: pair }).totals.extra,
    24,
  );
  equal(
    play(['crowbar', 'wrist_band cut', 'waist_pouch clot'], ['attack', 'attack'], { points: pair }).totals.extra,
    6,
  );
  equal(play(['short_knife', 'hand_mesh pin'], ['use', 'attack'], { tools: [['amber_beetle']] }).totals.extra, 8);
  equal(
    play(['short_knife', 'hand_mesh pin'], ['use', 'wait 2500', 'attack'], { tools: [['amber_beetle']] }).totals
      .extra,
    0,
  );
  equal(play(['sabre w_always_slow_hammer', 'hand_mesh pin'], ['attack', 'attack']).totals.extra, 2);
  equal(play(['sabre w_always_slow_hammer', 'hand_mesh pin'], ['attack', 'wait 895', 'attack']).totals.extra, 2);
  equal(play(['sabre w_always_slow_hammer', 'hand_mesh pin'], ['attack', 'wait 896', 'attack']).totals.extra, 0);
  equal(run('barb').totals.extra, 8);
  equal(
    play(['short_knife', 'coat_diver', 'head_steel', 'wrist_bracer', 'waist_pouch unload'], ['hurt']).initial.values
      .guard,
    28,
  );
  equal(play(['short_knife', 'waist_pouch unload'], ['hurt']).capacity, 184);
  rejects(() => play(['sabre nick', 'hand_mesh cut'], ['attack']));
  rejects(() => play(['sabre nick', 'hand_mesh rend', 'waist_tools supply', 'wrist_band divide'], ['attack']));
  rejects(() => play(['short_spear cut'], ['attack']));
  rejects(() => play(['dagger save'], ['attack']));
  const r = rollStat(affixes.w_always_life!, 1);
  const g = gearOf(makeGear(catalog.long_spear!, 'test', { version: 8, rank: 1, prefix: r, origin: 'drop' }, false))!;
  const altered = directedRoll(g, 'spread')!;
  yes(altered.directed && !altered.prefix && altered.mechanism === 'spread');
  yes(!directedRoll({ ...g, impactCharges: 1 }, 'spread'));
  yes(!directedRoll({ ...g, roll: altered }, 'point'));
  const c = { pollution: 75, weight: 120, capacity: 160, chase: false, fire: 0 };
  yes(meets('high', c) && meets('calm', c) && !meets('chase', c) && !meets('full', c));
  yes(
    meets('full', { ...c, weight: 121 }) &&
      meets('light', { ...c, weight: 80 }) &&
      !meets('light', { ...c, weight: 81 }),
  );
  const sample = (mode: 'fan' | 'shot' | 'line', distance: number, angle: number, gap = false, blocked = false) =>
    contacts({ mode, targets: 1, reach: 50, width: 20 }, [{ id: 'x', distance, angle, blocked, gap }]).length;
  equal(sample('fan', 50, 10), 1);
  equal(sample('fan', 50.0001, 10), 0);
  equal(sample('line', 50, (Math.asin(0.2) * 180) / Math.PI), 1);
  equal(sample('line', 16, 90), 1);
  equal(sample('line', 16, 90.01), 0);
  equal(sample('shot', 16, 89), 0);
  equal(sample('shot', 30, 0, true), 0);
  equal(sample('line', 30, 0, true), 1);
  equal(sample('fan', 30, 0, false, true), 0);
  const field = new FieldEffects();
  for (let i = 0; i < 600; i++) {
    field.tick(80, { x: i, y: 0 });
    field.note(String(i));
  }
  equal(field.report.actions.length, 64);
  equal(field.report.log.length, 24);
  yes(validFieldState(field.capture()));
  const s = field.capture();
  s.fire = 4;
  yes(!validFieldState(s));
  s.fire = 0;
  s.report.actions[1]!.serial = 0;
  yes(!validFieldState(s));
  console.log(n + ' 项命中、门槛、上限、冲突、破封、状态、到期与末击边界通过');
}
// Count all surviving integer rolls by total damage. This does not use
// combat events, their clocks, or the estimator's HP/probability accumulator.
function checkSeries(plans: AttackPlan[]) {
  for (const row of singleTarget(plans, 0)) {
    let alive = [1], denominator = 1, clock = 0, cost = 0, resolved = 0;
    for (let i = 0; alive.some(Boolean); i++) {
      const a = plans[i % plans.length]!;
      const next = Array<number>(row.health).fill(0);
      let killed = 0;
      denominator *= a.high - a.low + 1;
      alive.forEach((count, damage) => {
        for (let d = damage + a.low; d <= damage + a.high; d++) {
          if (d >= row.health) killed += count;
          else next[d] = next[d]! + count;
        }
      });
      cost = Math.min(100, cost + 5 * (1 - a.clean / 100) + a.hunger);
      if (killed) {
        const outcome = row.outcomes[resolved++]!;
        assert.equal(outcome.hits, i + 1);
        assert.ok(Math.abs(outcome.probability - killed / denominator) < 1e-9);
        assert.ok(Math.abs(outcome.ms - clock - a.contact) < 1e-6);
        assert.ok(Math.abs(outcome.cost - cost) < 1e-6);
      }
      alive = next;
      clock += a.interval;
    }
    assert.equal(resolved, row.outcomes.length);
  }
}
function checkBench() {
  // Independent exact convolution of every possible base hit. No expected-
  // damage approximation: every integer roll contributes its own survivor.
  let count = 0;
  for (const b of bases) {
    if (!isWeapon(b)) continue;
    for (const rank of [0, 1, 2, 3] as const) {
      const gear = trial(b, rank);
      const { a, kit, z } = describe(gear);
      assert.ok(a);
      if (a.combo) {
        const plans = attackSeries(gear, z);
        assert.deepEqual(plans.map(p => p.combo?.index), [0, 1, 2]);
        checkSeries(plans);
        for (const p of plans) {
          assert.deepEqual([p.reach, p.width, p.mode, p.targets], [b.reach, b.width, b.mode, b.targets], b.id);
        }
        const boosted = attackSeries(gear, { ...z, values: { ...z.values, force: 4 } });
        plans.forEach((p, i) => {
          const buff = boosted[i]!;
          assert.ok(validPlan(p) && validPlan(buff));
          assert.deepEqual([buff.low - p.low, buff.high - p.high], [4, 4]);
          const at = (distance: number, angle: number) => contacts(p, [{ id: 'test', distance, angle }]).length;
          const edge = p.mode === 'fan' ? p.width / 2 : Math.asin(p.width / 2 / p.reach) * 180 / Math.PI;
          assert.equal(at(p.reach, edge - .001), 1);
          assert.equal(at(p.reach, -edge - .001), 0);
          assert.equal(at(p.reach + .001, 0), 0);
        });
      }
      const [lo, hi] = [a.low, a.high],
        choices = hi - lo + 1;
      for (const row of singleTarget(a, 0)) {
        const { health, outcomes } = row;
        assert.equal(row.best, Math.ceil(health / hi));
        assert.equal(row.worst, Math.ceil(health / lo));
        let mass = 0;
        for (const { hits, ms, cost, probability } of outcomes) {
          let survival = 0;
          // Bounded composition count by inclusion/exclusion.
          const choose = (n: number, k: number) => {
            if (n < k) return 0;
            let v = 1;
            for (let i = 1; i <= k; i++) v = (v * (n - i + 1)) / i;
            return v;
          };
          for (let j = 0; j <= hits; j++)
            survival += (-1) ** j * choose(hits, j) * choose(health - 1 - hits * lo - j * choices + hits, hits);
          assert.ok(Math.abs(1 - survival / choices ** hits - mass - probability) < 1e-9, b.name);
          assert.ok(Math.abs(ms - a.contact - (hits - 1) * a.interval) < 1e-6);
          assert.ok(Math.abs(cost - Math.min(100, hits * (5 * (1 - a.clean / 100) + kit.penalties.hunger))) < 1e-6);
          mass += probability;
        }
        assert.ok(Math.abs(1 - mass) < 1e-9);
        if (b.id === 'pick_hammer' && rank === 1 && health === 75)
          assert.ok(Math.abs(outcomes[1]!.probability - 1 / 81) < 1e-9);
        count++;
      }
    }
  }
  const z = describe(trial(catalog.trident!, 0)).z;
  const fx = new EquipmentSignals();
  z.properties.push({ stat: 'force', amount: 1, when: 'high', source: '试验' });
  fx.update(z, 0);
  assert.equal(fx.read(0).gate, undefined);
  z.condition.pollution = 75;
  fx.update(z, 1);
  assert.equal(fx.read(1).gate, '试验 已生效');
  fx.update(z, 3000);
  assert.equal(fx.read(3000).gate, undefined);
  z.condition.pollution = 74.9;
  fx.update(z, 3010);
  assert.equal(fx.read(3010).gate, '试验 暂时失效');
  fx.action(3010, 'strike', '命中');
  fx.action(3050, 'hurt', '受伤');
  assert.equal(fx.read(3050).strike?.text, '命中');
  assert.equal(fx.read(3050).cue?.text, '受伤');
  assert.equal(fx.read(4660).strike, undefined);
  assert.equal(fx.read(4660).cue?.text, '受伤');
  const h = new FieldEffects();
  h.state.shield = 8;
  h.state.protectionMs = 1200;
  h.hazard(12, 6, 3, true);
  assert.deepEqual([h.state.shield, h.report.hazards?.groundGuard, h.report.hazards?.groundLoss], [8, 6, 3]);
  assert.ok(validFieldState(h.capture()));
  console.log(count + ' 组实际武器与三档目标击数分布、污染、接触时间独立复算通过');
}
checkCatalog();
checkDye();
checkGearReceipts();
checkGearLifecycles();
checkPlayerCopy();
checkBench();
checkConsumables();
edges();
checkExamples();
checkAlternatives();
checkStudy();
