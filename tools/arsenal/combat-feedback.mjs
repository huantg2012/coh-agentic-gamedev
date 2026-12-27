// Exercise reticle prediction and live contact with the same inventory, combat,
// damage and payment code used by the scene. Only rendering and AI are stubbed.
import assert from 'node:assert/strict';
import { eventBus } from '../../src/core/event-bus.ts';
import { GameEvent } from '../../src/types/events.ts';
import { CombatSystem } from '../../src/systems/combat-system.ts';
import { InventoryStore } from '../../src/systems/inventory-store.ts';
import { FieldArsenal } from '../../src/systems/arsenal/field.ts';
import { specimen } from '../../src/systems/arsenal/cases.ts';

const origin = { x: 80, y: 80 };
const lock = { id: 'far', aim: 0 };
const pair = () => [{ id: 'near', x: 102, y: 80 }, { id: 'far', x: 114, y: 80 }];

function fixture(name, bodies, options = {}) {
  const combat = new CombatSystem(), store = new InventoryStore(), feedback = [];
  const state = store.getState(), item = specimen(name);
  if (options.lastUse) item.weapon.usesRemaining = 1;
  state.items.push(item);
  state.equipment.weaponId = item.id;
  assert.ok(store.loadState(state));
  assert.ok(store.beginRun('trial', {
    catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1, combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2,
  }).ok);
  let pollution = options.pollution ?? 0;
  const field = new FieldArsenal(store, {
    chasing: () => false, p: () => pollution, wardBonus: () => 0, silenced: () => false,
    change: (_, delta) => { pollution += delta; }, growth: () => 1,
    noise() {}, changed() {}, message: options.message ?? assert.fail,
    position: () => origin, grounded: () => true, shotBlocked: () => false,
  });
  const views = bodies.map(b => ({
    getId: () => b.id, getPosition: () => b, getFacingAngle: () => 0, isEngaged: () => false,
    getPatrolRules: () => ({ health: b.hp ?? 300, windupPercent: 100, cooldownPercent: 100 }),
  }));
  Object.assign(combat, {
    player: {
      getPosition: () => origin, getFacingAngle: () => options.yaw ?? 0,
      setSpeedModifier() {}, clearSpeedModifier() {},
    },
    occluders: { cols: 30, rows: 30, tileSize: 8, version: 0, isOpaque: x => options.blocked && x === 12 },
    ai: { getEnemies: () => views, getEnemyById: id => views.find(v => v.getId() === id) },
    hooks: {
      arsenal: field, firstPersonStrokes: true, externalHitEffects: true, onNoise() {},
      lockedTarget: () => options.lock, onCombatFeedback: event => feedback.push(event),
    },
    stepFx() {}, drawVisuals() {}, spawnImpact() {}, spawnFx() {}, clearAllFx() {},
  });
  combat.noteRosterChanged();
  combat.configureWeapon(field.weapon.definitionId, 7);
  function advance(ms = Infinity) {
    for (let i = 0; ms > 1e-8 && combat.getAttackState().phase !== 'idle'; i++) {
      assert.ok(i < 1500);
      const dt = Math.min(ms, options.step ?? 16);
      field.tick(dt, origin);
      combat.update(dt);
      ms -= dt;
    }
  }
  function tap(count = 1) {
    for (let i = 0; i < count; i++) combat.requestPlayerAttack();
  }
  return { combat, field, feedback, views, tap, advance, preview: () => combat.visibleStrike(() => true) };
}

// Lock affects priority and aim. Camera yaw can still be catching up.
{
  const bodies = pair(), options = { yaw: Math.PI, lock };
  const f = fixture('long_spear', bodies, options);
  assert.equal(f.preview().firstContact, 'body:far');
  assert.equal(f.combat.visibleStrike(p => p.x < 110).firstContact, 'body:near');
  assert.equal(f.feedback.length, 0);
  f.tap();
  f.advance(40);
  Object.assign(bodies[1], { x: 80, y: 158 });
  options.lock = { id: 'far', aim: Math.PI / 2 };
  assert.equal(f.preview().firstContact, 'body:far');
  f.advance();
  assert.equal(f.feedback.length, 1);
  assert.equal(f.feedback[0].enemyId, 'far');
  assert.equal(f.combat.getEnemyHealth('far'), 300 - f.feedback[0].damage);
  assert.equal(f.combat.getEnemyMaxHealth('far'), 300);
  assert.equal(f.combat.getEnemyHealth('near'), 300);
  bodies[1].y = 0;
  assert.deepEqual(f.feedback[0].position, { x: 80, y: 158 });
}
{
  const options = {};
  const f = fixture('long_spear', pair(), options);
  assert.equal(f.preview().firstContact, 'body:near');
  f.tap(3);
  f.advance(40);
  options.lock = lock;
  assert.equal(f.preview().firstContact, 'body:far');
  f.advance(f.preview().plan.contact);
  options.lock = { id: 'near', aim: 0 };
  f.advance();
  assert.deepEqual(f.feedback.map(e => e.enemyId), ['far', 'near', 'near']);
}

// The lock cannot bypass range, width or a wall. One whiff per actual beat.
for (const [x, y, blocked, step] of [[158.01, 80, false, 8], [130, 87.01, false, 33], [130, 80, true, 100]]) {
  const f = fixture('long_spear', [{ id: 'far', x, y }], { lock, blocked, step });
  const before = f.field.weapon.usesRemaining;
  assert.equal(f.preview().firstContact, undefined);
  f.tap(3);
  f.advance();
  assert.deepEqual(f.feedback, [0, 1, 2].map(beat => ({ kind: 'miss', beat, sequence: beat + 1, base: 'long_spear' })));
  assert.equal(f.field.weapon.usesRemaining, before);
}
{
  const bodies = pair();
  bodies[1].x = 159;
  const f = fixture('long_spear', bodies, { lock });
  assert.equal(f.preview().firstContact, 'body:near');
  f.tap();
  f.advance();
  assert.deepEqual(f.feedback.map(e => e.enemyId), ['near']);
}

// Cores intercept a single-target attack, even with a lock. Destroying one
// nucleus does not count as killing the entire host.
{
  const f = fixture('long_spear', pair(), { lock });
  const received = [];
  const cores = [108, 110].map((x, i) => ({
    id: 'core:host:' + i, hostId: 'host', getPosition: () => ({ x, y: 80 }),
    isAlive: () => !received[i], applyHit: damage => { received[i] = damage; },
  }));
  f.combat.registerMeleeTargets({ collectMeleeTargets: out => out.push(...cores) });
  assert.equal(f.preview().intercept.enemy, 'far');
  f.tap(2);
  f.advance();
  assert.ok(received[0] > 0 && received[1] > 0);
  assert.deepEqual(f.feedback.map(e => [e.enemyId, e.core, e.damage, e.killed]),
    [['host', true, received[0], false], ['host', true, received[1], true]]);
}

// Only the actual primary recipient gets a one-target damage effect.
for (const [affix, key] of [['thrust', 'thrust'], ['bloodprice', 'sacrificed']]) {
  const f = fixture('trident ' + affix, pair(), { lock, pollution: 75, lastUse: true });
  if (affix === 'thrust') f.field.state.fire = 1;
  f.tap();
  f.advance();
  assert.deepEqual(f.feedback.map(e => [e.enemyId, e[key], e.bonus]), [['far', true, 10], ['near', false, 0]]);
  for (const e of f.feedback) assert.equal(e.damage, 300 - f.combat.getEnemyHealth(e.enemyId));
}
{
  const f = fixture('crowbar save', pair());
  f.field.state.fire = 1;
  f.tap();
  f.advance();
  assert.equal(f.field.state.fire, 0);
  assert.ok(f.feedback.length && f.feedback.every(e => !e.thrust));
}
for (const [name, first, next, bonus] of [['crowbar cut', 'mark', 'wound', 6], ['trident pin', undefined, 'held', 4]]) {
  const f = fixture(name, pair());
  f.tap(2);
  f.advance();
  assert.equal(f.feedback.length, 4);
  for (const e of f.feedback.slice(0, 2)) assert.ok(!e[next] && (!first || e[first]));
  for (const e of f.feedback.slice(2)) assert.ok(e[next] && !e.mark && e.bonus === bonus);
}

// Lethal hits survive despawn. Cancellations, failed payment and recovery
// after contact must never create a phantom hit or miss.
for (const source of ['weapon', 'tool']) {
  const f = fixture('long_spear', [{ id: 'near', x: 101, y: 80, hp: 1 }]);
  let amount;
  eventBus.once(GameEvent.ENEMY_KILLED, () => f.views.pop());
  eventBus.once(GameEvent.ENEMY_DAMAGED, event => { amount = event.amount; });
  if (source === 'tool') assert.ok(f.combat.applyToolDamage('near', 5));
  else { f.tap(); f.advance(); }
  assert.ok(!f.combat.applyToolDamage('near', 5));
  assert.equal(f.feedback[0].damage, amount);
  assert.deepEqual(f.feedback.map(e => [e.kind, e.source, e.enemyId, e.killed]), [['hit', source, 'near', true]]);
}
{
  let refused = false;
  const f = fixture('long_spear', pair(), { message: () => { refused = true; } });
  f.field.store.consumeEquipmentUse = () => ({ ok: false });
  f.tap();
  f.advance();
  assert.ok(refused);
  f.tap();
  f.combat.setEnabled(false);
  f.advance(100);
  assert.equal(f.feedback.length, 0);
}
{
  const f = fixture('long_spear', []);
  f.combat.enableRuntimeRecovery({ signature: 'feedback', runSeed: 7, externalTargetIds: [] });
  f.tap();
  f.advance(f.preview().plan.contact);
  f.combat.restoreRuntimeState(structuredClone(f.combat.exportRuntimeState()));
  f.advance();
  assert.equal(f.feedback.length, 1);
}
console.log('Combat feedback: lock aim and priority, geometry, cores, per-victim effects, misses and recovery passed.');
