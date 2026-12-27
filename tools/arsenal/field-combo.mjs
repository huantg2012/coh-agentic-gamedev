// The real input queue, field rules, payment ledger and save validator.
// Only the graphics, a stationary test target and the AI are headless.
import assert from 'node:assert/strict';
import { CombatSystem, validateCombatRuntimeState } from '../../src/systems/combat-system.ts';
import { InventoryStore } from '../../src/systems/inventory-store.ts';
import { FieldArsenal } from '../../src/systems/arsenal/field.ts';
import { specimen } from '../../src/systems/arsenal/cases.ts';
import { validArsenalRecovery } from '../../src/systems/arsenal/recovery.ts';
import { upgradeStrike } from '../../src/systems/arsenal/upgrade-strike.ts';
import { combos } from '../../src/generated/arsenal-data.ts';
import { strikeTiming } from '../../src/systems/arsenal/melee.ts';
import { drawGear, groupPool } from '../../src/systems/arsenal/loot.ts';
import { WEAPON_DATA } from '../../src/generated/weapon-data.ts';

const versions = { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1, combatRulesVersion: 2, arsenalVersion: 8 };
const prior = { ...versions, meleeVersion: 1 };
const current = { ...versions, meleeVersion: 2 };
const pos = { x: 80, y: 80 };
function inventory(name, life, rules = current) {
  const store = new InventoryStore();
  store.configure({ weaponDefinition: id => WEAPON_DATA[id], starterDefinitionId: 'crowbar_plain' });
  if (name) {
    const state = store.getState(), gear = specimen(name);
    if (life) gear.weapon.usesRemaining = life;
    state.items.push(gear);
    state.equipment.weaponId = gear.id;
    assert.ok(store.loadState(state), name);
  } else assert.ok(store.ensureStarter().ok);
  assert.ok(store.beginRun('field', rules).ok);
  return store;
}

function fixture(id, mask, { step = 1000 / 60, growth = 1, life, rules, blocked = false, count = 1, fixed } = {}) {
  const combat = new CombatSystem(), store = inventory(id, life, rules);
  const hits = [], cues = [], starts = [], noises = [];
  let slow = false, pollution = 0;
  const input = { growth };
  const field = new FieldArsenal(store, {
    chasing: () => false, p: () => pollution, wardBonus: () => 0, silenced: () => false,
    change: (_, amount) => { pollution += amount; }, growth: () => input.growth,
    noise: (_, r, level) => noises.push([level, r]), changed() {}, message: assert.fail,
    position: () => pos, grounded: () => true, shotBlocked: () => false,
  });
  const targets = Array.from({ length: count }, (_, i) => ({
    id: 'fixture-' + i,
    getPosition: () => fixed ?? ({ x: pos.x + (mask & (1 << (field.totals.swings - 1)) ? 26 + i * 3 : 104), y: pos.y }),
    isAlive: () => true, applyHit: damage => hits.push([field.totals.swings, damage, i]),
  }));
  Object.assign(combat, {
    player: {
      getPosition: () => pos, getFacingAngle: () => 0,
      setSpeedModifier: () => { slow = true; }, clearSpeedModifier: () => { slow = false; },
      setWeaponAttackPose: ({ sequence, plan }) => {
        if (plan && sequence > starts.length) starts.push({ ...plan });
      },
    },
    occluders: { cols: 30, rows: 30, tileSize: 8, version: 0, isOpaque: x => blocked && x === 12 },
    ai: { getEnemies: () => [] },
    hooks: { arsenal: field, firstPersonStrokes: true, externalHitEffects: true, onCue: id => cues.push(id) },
    stepFx() {}, drawVisuals() {}, spawnImpact() {}, clearAllFx() {},
  });
  combat.configureWeapon(field.weapon.definitionId, 7);
  combat.registerMeleeTargets({ collectMeleeTargets: out => out.push(...targets) });
  combat.enableRuntimeRecovery({ signature: 'series', runSeed: 7, externalTargetIds: targets.map(t => t.id) });
  const check = () => {
    const save = JSON.parse(JSON.stringify(combat.exportRuntimeState()));
    if (save.plan?.combo) assert.equal(slow, save.swingElapsedMs < .8 * save.plan.interval, id + ' 移动减速时段');
    const valid = s => validArsenalRecovery({ combat: s, search: { nodes: [] }, tools: {} }, store.getState());
    assert.ok(valid(save), JSON.stringify([id, save.phase, save.attackSequence, save.swingElapsedMs, save.plan?.combo]));
    if (save.plan?.combo) {
      const altered = structuredClone(save);
      altered.plan.low++;
      assert.ok(!valid(altered));
    }
    return save;
  };
  function advance(ms = Infinity, trace = false) {
    for (let frames = 0; ms > 1e-8 && combat.getAttackState().phase !== 'idle'; frames++) {
      assert.ok(frames < 1400, id + ' blocked');
      const dt = Math.min(ms, step);
      field.tick(dt, pos);
      combat.update(dt);
      if (trace) check();
      ms -= dt;
    }
    return check();
  }
  function tap(n = 1) {
    for (let i = 0; i < n; i++) combat.requestPlayerAttack();
  }
  return { combat, advance, field, store, hits, starts, cues, noises, tap, input, slow: () => slow };
}

let count = 0;
for (const { id } of combos) {
  for (const taps of [1, 2, 3]) {
    for (let mask = 0; mask < 1 << taps; mask++) {
      const trial = (step, growth = 1) => {
        const f = fixture(id, mask, { step, growth });
        f.tap(taps);
        const save = f.advance(Infinity, mask === 5 && step === 100);
        const blows = Array.from({ length: taps }, (_, j) => j + 1).filter(i => mask & (1 << (i - 1)));
        assert.deepEqual(f.hits.map(([i]) => i), blows, id);
        assert.equal(save.attackSequence, taps, id);
        assert.equal(f.slow(), false);
        assert.equal(f.field.weapon.usesRemaining, 60 - blows.length);
        assert.equal(f.cues.filter(c => c === 'combat.cue.swing').length, taps, id);
        assert.equal(f.cues.filter(c => c === 'combat.cue.hit').length, blows.length);
        assert.equal(f.noises.filter(([level]) => level === 'suspicious').length, taps);
        assert.deepEqual(f.starts.map(a => a.combo.index), [0, 1, 2].slice(0, taps));
        for (const [i, a] of f.starts.entries()) {
          const link = i === 0 ? 'rest' : mask & (1 << (i - 1)) ? 'hit' : 'miss';
          assert.equal(a.combo.from, link);
          assert.equal(a.combo.to, i === taps - 1 ? 'rest' : mask & (1 << i) ? 'hit' : 'miss');
        }
        count++;
        return f.hits;
      };
      assert.deepEqual(trial(1000 / 60), trial(100));
      assert.deepEqual(trial(33.7), trial(100, 2));
    }
  }
  const f = fixture(id, 0b110101, { step: 100 });
  f.combat.requestPlayerAttack(true);
  while (f.starts.length < 6) f.advance(75);
  f.combat.releasePlayerAttack();
  f.advance();
  assert.deepEqual(f.starts.map(a => a.combo.index), [0, 1, 2, 0, 1, 2]);
  const last = fixture(id, 7, { life: 2 });
  last.tap(3);
  last.advance(Infinity, true);
  assert.equal(last.field.weapon, undefined);
  assert.equal(last.hits.length, 2);
  assert.equal(last.starts.length, 2);
}
console.log(count + ' 组单击、二连、三连的命中与挥空组合，18 把武器跨轮连击和末次损坏通过。');

// Exercise the actual contact filter with the same unmoving target on
// each beat. At full range a third thrust must not rescue two misses.
for (const id of [...combos.map(c => c.id), 'long_spear spread', 'machete spread']) {
  const { mode, reach, width } = fixture(id, 0).field.plan();
  if (id === 'long_spear') assert.deepEqual([reach, width], [78, 14]);
  function fixed(x, y, expected, held = false) {
    const f = fixture(id, 0, { fixed: { x: pos.x + x, y: pos.y + y }, step: 100 });
    const before = f.field.weapon.usesRemaining;
    if (held) {
      f.combat.requestPlayerAttack(true);
      while (f.starts.length < 3) f.advance(60);
      f.combat.releasePlayerAttack();
    } else f.tap(3);
    f.advance();
    assert.deepEqual(f.starts.map(a => [a.reach, a.width]), Array(3).fill([reach, width]), id);
    assert.deepEqual(f.hits.map(([i]) => i), expected ? [1, 2, 3] : [], id + ' @ ' + x + ', ' + y);
    assert.equal(f.field.weapon.usesRemaining, before - (expected ? 3 : 0));
  }
  for (const held of [true, false]) {
    fixed(reach - .01, 0, true, held);
    fixed(reach, 0, true, held);
    fixed(reach + .01, 0, false, held);
  }
  if (id === 'long_spear') {
    fixed(70, 0, true);
    fixed(85, 0, false);
  }
  for (const sign of [-1, 1]) for (const delta of [-.01, .01]) {
    const edge = width / 2 + delta, r = reach * .86;
    const angle = mode === 'fan' ? edge * Math.PI / 180 : Math.asin(edge / r);
    fixed(r * Math.cos(angle), sign * r * Math.sin(angle), delta < 0);
  }
}
console.log('18 把武器及扩面词缀的三击同距、左右边缘、按住与点按边界通过。');

// A v1 checkpoint taken just before or on a paid contact must resume
// on the same side of the event, even though both reach and time changed.
const oldLong = [[78, 14, 238, 48, 658], [67, 18, 372, 44, 922], [89, 13, 420, 146, 982]];
for (const [index, [reach, width, contact, hold, interval]] of oldLong.entries()) {
  for (const paid of [false, true]) {
    const f = fixture('long_spear', 7, { rules: prior });
    f.tap(index + 1);
    while (f.starts.length <= index) f.advance(23);
    const pose = f.combat.getWeaponVisualState();
    const c = f.advance(pose.plan.contact - pose.elapsedMs - (paid ? 0 : 1));
    const rate = c.plan.combo.rate;
    Object.assign(c.plan, { reach, width, contact: contact / rate, interval: interval / rate });
    c.swingElapsedMs = c.plan.contact - (paid ? 0 : 1);
    c.cooldownRemainingMs = c.plan.interval - c.swingElapsedMs;
    c.contactElapsedMs = paid ? c.plan.contact : 0;
    c.contactRemainingMs = paid ? hold / rate : 0;
    const old = { state: { phase: 'active', combat: c, player: { speedModifiers: [['attack', .35]] },
      search: { nodes: [] }, tools: {} } };
    assert.equal(upgradeStrike(old, 2), old);
    const restored = upgradeStrike(old, 1);
    assert.equal(upgradeStrike(restored, 1), restored);
    const next = restored.state.combat;
    assert.deepEqual([next.plan.reach, next.plan.width], [78, 14]);
    assert.equal(next.swingElapsedMs >= next.plan.contact, paid);
    assert.equal(next.weaponUseCommitted, paid);
    assert.ok(validateCombatRuntimeState(next) && validArsenalRecovery(restored.state, f.store.getState()));
    assert.deepEqual([c.plan.reach, c.plan.width, c.plan.contact], [reach, width, contact / rate]);
    f.combat.restoreRuntimeState(next);
    f.advance();
    assert.equal(f.field.totals.wear, index + 1);
    old.state.player.speedModifiers.push(['attack', 99]);
    if (!index) assert.equal(upgradeStrike(old, 1), old);
  }
}

// Four targets in the forward lane exceed every single-stroke budget.
// Contact costs, audio and alerts belong to the stroke, never each target.
for (const [id, cap] of [
  ['baseball_bat', 3], ['crowbar', 2], ['trident', 2], ['mallet', 2], ['machete', 2],
  ['long_spear', 1], ['long_spear spread', 2], ['machete spread', 3],
]) {
  const f = fixture(id, 7, { count: 4, step: 40 });
  const before = f.field.weapon.usesRemaining;
  f.tap(3);
  f.advance(Infinity, true);
  const order = Array.from({ length: cap }, (_, i) => i);
  for (const n of [1, 2, 3]) {
    assert.deepEqual(f.hits.filter(([s]) => s === n).map(h => h[2]), order, id);
  }
  assert.equal(f.field.weapon.usesRemaining, before - 3, id);
  assert.equal(f.cues.filter(c => c === 'combat.cue.hit').length, 3);
  assert.equal(f.noises.filter(([level]) => level === 'alert').length, 3);
}
console.log('多人覆盖、分击词缀和每击一次的扣费、命中声与警报通过。');

// Reload either side of contact and on the two sides of a handoff.
// A committed bridge survives the checkpoint, a held input never does.
for (const id of ['crowbar', 'short_spear', 'iron_hammer', 'short_knife']) {
  for (const index of [0, 1, 2]) for (const outcome of ['hit', 'miss']) {
    const initial = fixture(id, outcome === 'hit' ? 15 : 0);
    const { combat, advance, field } = initial;
    combat.requestPlayerAttack(true);
    while (initial.starts.length <= index) advance(23);
    const p = combat.getWeaponVisualState();
    const duration = strikeTiming(id, p.plan.combo);
    const before = advance(p.plan.contact - p.elapsedMs - .5);
    const wear = field.totals.wear;
    combat.restoreRuntimeState(before);
    assert.equal(field.totals.wear, wear);
    const at = advance(.5);
    assert.equal(field.totals.wear, wear + Number(outcome === 'hit'));
    assert.equal(at.swingElapsedMs, at.plan.contact);
    combat.restoreRuntimeState(at);
    initial.tap();
    const cut = outcome === 'hit' ? duration.hitCut : duration.missCut;
    const bridge = advance(cut - at.plan.contact);
    assert.equal(bridge.plan.combo.to, outcome);
    combat.restoreRuntimeState(bridge);
    const next = advance(bridge.plan.interval - bridge.swingElapsedMs);
    assert.equal(next.plan.combo.index, (index + 1) % 3);
    assert.equal(next.plan.combo.from, outcome);
    assert.equal(field.totals.wear, at.field.report.totals.wear);
    advance();
    assert.equal(initial.starts.length, index + 2);
    assert.equal(field.totals.wear, outcome === 'hit' ? index + 2 : 0);

    // A pause inside the handoff preserves the current pose but does
    // not restore the unstarted attack, even at the third-to-first seam.
    const paused = fixture(id, outcome === 'hit' ? 15 : 0);
    paused.combat.requestPlayerAttack(true);
    while (paused.starts.length <= index) paused.advance(11);
    const step = paused.combat.getWeaponVisualState();
    const stop = (cut + bridge.plan.interval) / 2;
    paused.advance(stop - step.elapsedMs);
    paused.combat.clearAttackBuffer();
    const frozen = paused.advance(0);
    const link = frozen.plan.combo;
    assert.equal(link.to, 'rest');
    assert.ok(Math.abs(link.cancelledAt - stop) < .001);
    for (const bad of [0, cut - 1, stop + 1, Infinity]) {
      const invalid = structuredClone(frozen);
      invalid.plan.combo.cancelledAt = bad;
      assert.ok(!paused.combat.validateRuntimeState(invalid));
    }
    paused.combat.restoreRuntimeState(frozen);
    paused.advance(Infinity, true);
    assert.equal(paused.starts.length, index + 1);
    assert.equal(paused.field.totals.wear, frozen.field.report.totals.wear);
  }
  const f = fixture(id, 3);
  f.tap(2);
  const a = f.starts[0], timing = strikeTiming(id, a.combo);
  f.advance(timing.hitCut);
  f.combat.clearAttackBuffer();
  f.advance();
  assert.equal(f.hits.length, 1);
  assert.ok(!f.slow());
  const late = fixture(id, 3);
  late.tap();
  late.advance(timing.hitCut + 1);
  late.tap();
  late.advance();
  assert.deepEqual(late.starts.map(a => a.combo.index), [0, 0]);
  const fast = fixture(id, 7);
  fast.tap(3);
  fast.input.growth = 2;
  fast.advance();
  const rates = fast.starts.map(p => p.combo.rate);
  assert.deepEqual(rates, [a.combo.rate, Math.min(2, 2 * a.combo.rate), Math.min(2, 2 * a.combo.rate)]);
  const wall = fixture(id, 7, { blocked: true });
  wall.tap(3);
  wall.advance();
  assert.equal(wall.hits.length, 0);
  assert.equal(wall.field.weapon.usesRemaining, 60);
}

for (const id of [null, 'flail', 'crowbar', 'sickle', 'harpoon']) {
  const f = fixture(id, 1, { rules: versions });
  f.tap();
  f.advance(Infinity, true);
  assert.equal(f.starts[0].combo, undefined);
}
const relief = fixture(null, 7);
relief.tap(3);
relief.advance(Infinity, true);
assert.equal(relief.hits.length, 3);
// A saved flail run can finish, but new departures cannot equip one.
const flail = fixture('flail', 7, { rules: prior });
flail.combat.requestPlayerAttack(true);
flail.advance(2400);
flail.combat.releasePlayerAttack();
flail.advance();
assert.equal(flail.starts.length, 3);
assert.ok(flail.starts.every(a => !a.combo));

const released = new Set(combos.map(c => c.id));
for (const [rules, count] of [[current, 18], [prior, 19], [versions, 30]]) {
  const run = inventory('crowbar', 60, rules).getRun();
  const drops = new Set();
  for (let i = 0; i < 2000; i++) drops.add(drawGear(run, 'box', 'safe', 'weapon', i).weapon.definitionId);
  assert.equal(drops.size, count);
  if (rules === current) assert.deepEqual(drops, released);
}
for (const [id, group] of [['sickle', '镰刀'], ['speargun', '鱼叉'], ['baton', '棍'], ['flail', '锤']]) {
  const store = new InventoryStore(), piece = specimen(id);
  store.configure({ weaponDefinition: key => WEAPON_DATA[key], starterDefinitionId: 'crowbar' });
  const state = store.getState();
  state.items.push(piece);
  state.equipment.weaponId = piece.id;
  assert.ok(store.loadState(state));
  assert.ok(!store.beginRun('field', current).ok);
  assert.ok(store.ensureStarter('test-relief').ok);
  assert.deepEqual(store.getItem(piece.id).weapon, piece.weapon);
  assert.equal(store.getItem(piece.id).location.kind, 'stash');
  assert.ok(!store.prepareWeapon(piece.id).ok);
  assert.ok(!store.preferGear('weapon', group, id).ok);
  assert.ok(store.beginRun('field', current).ok);

  // An older save can have the item in an offering slot as well as
  // a pending pity counter. The hub clears the slot, never the charge.
  const hub = new InventoryStore(), waiting = specimen(id);
  hub.configure({ weaponDefinition: key => WEAPON_DATA[key], starterDefinitionId: 'crowbar' });
  const old = hub.getState();
  Object.assign(waiting.weapon, { stage: 'defense', usesRemaining: 0, impactCharges: 1 });
  waiting.location = { kind: 'defense', slot: 0 };
  old.items.push(waiting);
  old.equipment.defenseIds[0] = waiting.id;
  const seen = groupPool(group).map(b => b.id);
  old.arsenal = { seen, weapon: { group, base: id, missed: 3, missedInGroup: 1 } };
  assert.ok(hub.loadState(old), id);
  const wish = ['baton', 'flail'].includes(id) ? { group, missed: 3, missedInGroup: 0 } : undefined;
  assert.deepEqual(hub.getGearDiscovery().weapon, wish);
  assert.deepEqual(hub.getState().arsenal, old.arsenal);
  assert.ok(hub.ensureStarter('new-starter').ok);
  assert.equal(hub.getOfferingItems()[0], null);
  assert.equal(hub.getItem(waiting.id).location.kind, 'stash');
  assert.deepEqual(hub.getItem(waiting.id).weapon, waiting.weapon);
  assert.ok(!hub.slotOffering(waiting.id, 0).ok);
  assert.ok(hub.beginRun('new', current).ok);
  assert.deepEqual(hub.getRun().gearStart.weapon, wish);
  assert.deepEqual(hub.getRun().gearStart.seen, seen);
  assert.ok(hub.loadState(structuredClone(hub.getState())));
}
{
  const hub = new InventoryStore(), state = hub.getState();
  state.arsenal = { seen: groupPool('棍', true).map(b => b.id) };
  assert.equal(state.arsenal.seen.length, 4);
  assert.ok(hub.loadState(state));
  assert.ok(hub.preferGear('weapon', '棍', 'crowbar').ok);
  assert.ok(!hub.preferGear('weapon', '棍', 'baton').ok);
  assert.equal(hub.getGearDiscovery().weapon.base, 'crowbar');
}
console.log('分段恢复、中断、延迟输入、攻速重算、墙体、链锤、补发、旧行程与新旧掉落池通过。');
