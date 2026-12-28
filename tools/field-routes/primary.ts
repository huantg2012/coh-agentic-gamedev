import assert from 'node:assert/strict';
import { Player } from '@/entities/player';
import { RIFT_TITANS } from '@/generated/rift-field-pressure';
import { createHunt } from '@/generation/world-study/field-pressure';
import { POLLUTION_GRADES, pollutionExposureBetween } from '@/generation/world-study/pollution-grade';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { getAssimilationModulators, getPrimaryModulators, resolvePrimaryAssimilation } from '@/systems/assimilation-system';
import { ChaosSystem, validateChaosRuntimeState } from '@/systems/chaos-system';
import { caseRun } from '@/systems/arsenal/cases';
import { validFieldState } from '@/systems/arsenal/events';
import { FieldArsenal, type FieldBindings } from '@/systems/arsenal/field';
import { instruments } from '@/systems/arsenal/reading';
import { debts } from '@/systems/arsenal/catalog';
import { CombatSystem } from '@/systems/combat-system';
import { InventoryStore } from '@/systems/inventory-store';
import { forecastPrimarySight } from '@/systems/rift-sight';
import { TileGrid } from '@/systems/tile-grid';
import { TitanHunt, validTitanState } from '@/systems/titan-hunt';
import { VisibilitySystem } from '@/systems/visibility-system';
import { LIGHT_EATER_CLEAR_RADIUS } from '@/systems/vision-light-eater';
import { TileType } from '@/types/game-types';

const eq = (a: number, b: number) => assert(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const here = 'crystal-fibre';
const away = 'cinder-ridge';
function body(id: string, points: number) {
  return resolvePrimaryAssimilation({ version: 1, worlds: { [id]: points }, unattributed: 0 }, id, here);
}
const foreign = body(away, 100);
const home = body(here, 100);
const origin = { x: 0, y: 0 };

// Real field costs and receipts, with an isolated inventory and no browser save.
for (const grade of POLLUTION_GRADES) {
  const def = createR100ProductionRecipe(here, 2, grade).gradeDefinition;
  let source = away, amount = 100, resistance = 20;
  const player = new Player(), vision = new VisibilitySystem();
  const normal = player.getEffectiveSpeed();
  vision.setPresentation('light-eater');
  vision.setAbilityRadiusMultiplier(def.fieldSightPercent / 100);
  const arsenal = new FieldArsenal(new InventoryStore(), {
    p: () => c.getValue(), change: (s, n) => c.addChaos(s, n), pollutionFactor: () => c.getPollutionFactor(),
    wardBonus: () => resistance, chasing: () => c.isChased(), silenced: () => false,
  } as FieldBindings);
  const c: ChaosSystem = new ChaosSystem({
    arsenal, startingValue: 15, pollutionGrade: grade, pollutionDefinition: def, chasePercent: 160,
    assimilationMode: 'primary-v2', getPrimary: () => body(source, amount),
    getAssimilation: () => amount, setAssimilation: (n) => { amount = n; },
    getPollutionResistance: () => resistance,
    onModulate: (m) => player.setSpeedModifier('chaos', m.speedMult),
  });
  eq(c.getRate(), def.chaosStartRate * .8 * 1.8);
  c.update(100);
  eq(c.getValue(), 15 + pollutionExposureBetween(def, 0, .1) * .8 * 1.8);
  const before = c.getValue();
  c.addChaos('crystal_contact', 3);
  c.addChaos('detection', 3);
  c.addChaos('purge', -4);
  eq(c.getValue(), before + 6 * .8 * 1.8 - 4);
  const saved = JSON.parse(JSON.stringify(c.exportRuntimeState()));
  c.restoreRuntimeState(saved);
  assert(!validateChaosRuntimeState({ ...saved, assimilationMode: 'persistent-v1' }));
  assert(!validateChaosRuntimeState({ ...saved, primary: undefined }));
  assert(!validateChaosRuntimeState({ ...saved, primary: { ...saved.primary, points: 101 } }));
  for (const patch of [{ points: 99 }, { worldId: away }, { primary: here }])
    assert.throws(() => c.restoreRuntimeState({ ...saved, primary: { ...saved.primary, ...patch } }));

  const plan = caseRun(['speargun bloodprice'], { steps: ['attack'] }).initialAttack;
  const victims = [{ id: 'a', hp: 75, slow: 0, immobile: false }];
  for (const start of [75, 91, 99]) {
    c.reset(start);
    const hint = instruments(arsenal, false, { plan, victims, firstContact: 'body:a' }).aim!;
    const hit = arsenal.hit(plan, plan.low, victims, start, arsenal.ward, plan.hit,
      undefined, undefined, undefined, arsenal.pollutionFactor);
    assert.equal(hit.sacrificed, start === 75);
    assert.equal(hint.targets[0]!.low, hit.blows[0]!.damage);
    eq(hint.targets[0]!.alertRadius, plan.hit);
    eq(hit.due, (start === 75 ? 9 : 5) * .8 * 1.8);
    c.addChaos('gear-hit', hit.due);
    eq(c.getValue(), start + hit.paid);
    assert(hint.detail.includes('污染 +' + Number(hit.paid.toFixed(2))));
  }
  const debt = debts.sting!.value;
  c.reset(100 - debt);
  const charge = (arsenal as unknown as { charge(cost: string[]): { full: boolean } }).charge(['sting']);
  assert(!charge.full, 'A capped payment cannot trigger a full-price effect');
  eq(c.getValue(), 100);

  // Source changes propagate on the search frame, including a route to
  // friendliness after the last fraction of a point accrues at saturation.
  source = here;
  amount = 89.9999;
  resistance = 0;
  c.refreshAssimilation();
  c.syncPursuit(['a']);
  assert(c.isChased());
  c.update(100);
  assert(c.getPrimary()?.friendly && !c.isChased());
  c.syncPursuit(['a']);
  assert(!c.isChased());
  assert(c.validateRuntimeState(c.exportRuntimeState()));
  assert(!c.validateRuntimeState({ ...c.exportRuntimeState(), chasingEnemyIds: ['a'] }));
  eq(player.getEffectiveSpeed(), normal * getPrimaryModulators(100, body(here, amount)).speedMult);
  amount = 100;
  for (source of [here, away]) for (const p of [0, 100]) {
    c.reset(p);
    c.refreshAssimilation();
    const primary = c.getPrimary()!;
    const warm = LIGHT_EATER_CLEAR_RADIUS * getAssimilationModulators(p, 0).radiusScale;
    vision.setLightEaterState(p, source === here ? 100 : 0, origin,
      { warm, perception: LIGHT_EATER_CLEAR_RADIUS * c.getModulators().radiusScale });
    eq(vision.getForwardSight(), forecastPrimarySight(grade, p, primary));
    eq(vision.getLightEaterLampRadius(), warm * def.fieldSightPercent / 100);
    eq(player.getEffectiveSpeed(), normal * (source === here ? 1.2 : .56) * (p ? .9 : 1));
  }
  player.setSpeedModifier('attack', .35);
  player.setBurdenSpeedFactor(.84);
  eq(player.getEffectiveSpeed(), normal * .5 * .84);
  c.destroy();
}

// Production enemy damage and windup cancellation without a Phaser scene.
function battle(guard = 0) {
  const combat = new CombatSystem();
  const arsenal = new FieldArsenal(new InventoryStore(), { p: () => 0, chasing: () => false } as FieldBindings);
  const view = { getPatrolRules: () => createHunt(here, 'severe').patrol, getPosition: () => origin };
  const enemy = { id: 'a', view, alive: true, health: 40, attackPhase: 'windup', attackTimerMs: 5 };
  Object.assign(combat, {
    player: new Player(), ai: {}, hooks: { arsenal, getGuardPercent: () => guard },
    enemies: new Map([[enemy.id, enemy]]), attackTokensInUse: 1, spawnFx() {}, spawnImpact() {},
  });
  const attack = () => (combat as unknown as { applyEnemyHit(id: string): void }).applyEnemyHit(enemy.id);
  return { combat, enemy, attack, arsenal };
}
const lethal = battle();
lethal.combat.setPrimaryAssimilation(foreign);
lethal.attack();
assert(lethal.combat.getStats().isDead, 'A 21-point strike scales to 105 before armor');
eq(lethal.arsenal.report.actions[0]!.raw!, 105);
const protectedBody = battle(40);
protectedBody.combat.setPrimaryAssimilation(foreign);
protectedBody.attack();
eq(protectedBody.combat.getHealth(), 37);
const calm = battle();
calm.combat.setPrimaryAssimilation(home);
assert.equal(calm.enemy.attackPhase, 'idle');
assert.equal(calm.combat.getStats().attackTokensInUse, 0);
calm.attack();
assert(!calm.combat.applyTitanHit('titan', 50));
assert(calm.combat.applyToolDamage('a', 8));
eq(calm.enemy.health, 32);
for (const effect of [home, foreign]) {
  const { combat, arsenal } = battle();
  combat.setPrimaryAssimilation(effect);
  assert(combat.applyHazardHit('ground', 9, true));
  eq(combat.getHealth(), 91);
  eq(arsenal.report.hazards!.groundLoss, 9);
}

const grid = new TileGrid({ cols: 80, rows: 80, tileSize: 8,
  tiles: Array.from({ length: 80 }, () => Array(80).fill(TileType.FLOOR)) });
const point = { x: 260, y: 260 };
for (const rules of RIFT_TITANS) {
  const hunt = new TitanHunt(rules, grid);
  const fail = () => assert.fail('A friendly giant must cancel even a committed blow');
  hunt.advance(rules.firstMs, point, 0, fail);
  assert(hunt.marks.length);
  hunt.setFriendly(true);
  assert.equal(hunt.marks.length, 0);
  const impact = rules.firstMs + rules.windupMs;
  hunt.advance(impact, point, 0, fail);
  assert(validTitanState(hunt.exportState(), rules, impact, grid));
  const resumed = new TitanHunt(rules, grid, fail);
  resumed.setFriendly(true);
  resumed.restore(hunt.exportState(), impact);
  resumed.advance(impact + rules.intervalMs, point, 0, fail);
  const { combat, arsenal } = battle();
  combat.setPrimaryAssimilation(foreign);
  assert(combat.applyTitanHit(rules.kind, rules.damage) && combat.getStats().isDead);
  assert(validFieldState(arsenal.capture()));
  assert(arsenal.report.actions[0]!.line.includes('巨兽袭击'));
  eq(arsenal.totals.lostHp, 100);
  const old = battle();
  assert(old.combat.applyTitanHit(rules.kind, rules.damage));
  eq(old.arsenal.report.hazards!.otherLoss, rules.damage);
}
console.log('主源三档污染、实付、视距、移速、索敌、友好、敌人伤害和三种巨兽恢复通过');
