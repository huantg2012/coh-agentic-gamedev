/** Runs SaveManager against an isolated in-memory backend, never a player's storage. */
import assert from 'node:assert/strict';
import { GAME_CONSTANTS } from '../../src/config/constants';
import { gameState } from '../../src/managers/game-state';
import { saveManager } from '../../src/managers/save-manager';
import { contaminantSystem } from '../../src/systems/contaminant-system';
import { growthSystem } from '../../src/systems/growth-system';
import { tideSystem } from '../../src/systems/tide-system';
import { stabilityTracker } from '../../src/systems/stability-tracker';
import { impactSystem } from '../../src/systems/impact-system';
import { createFamilySnapshot, emptyVector, assertSnapshot } from '../../src/systems/assimilation-family/contract';
import { applyHealingPlan, planHealing, resolveAssimilationContext, freezeControl } from '../../src/systems/assimilation-family/rules';
import type { FamilySnapshot } from '../../src/systems/assimilation-family/types';
import type { SaveDataV2 } from '../../src/types/game-types';

const records = new Map<string, string>(); let refused = false;
const key = GAME_CONSTANTS.SAVE.KEY;
saveManager.setStorage({ getItem: k => records.get(k) ?? null, removeItem: k => { records.delete(k); },
  setItem: (k, bytes) => { if (refused) throw Error('B1 deliberate write refusal'); records.set(k, bytes); } });
function reset() {
  saveManager.deleteSave(); gameState.reset(); growthSystem.reset(); tideSystem.reset(); stabilityTracker.reset(); contaminantSystem.reset(); impactSystem.resetForecastState();
}
reset(); gameState.initializeFamilyAssimilation(731);
assert(saveManager.trySave());
let record = JSON.parse(records.get(key)!) as SaveDataV2;
assert.equal(record.physiologyVersion, 2); assert.equal(record.familyAssimilation!.route.rng, 731);
assert(!('assimilation' in record)); assert(!('assimilationSources' in record));
assert.equal(gameState.getAssimilation(), 0);
assert.throws(() => gameState.setAssimilation(20), 'scalar writes cannot override a vector');
assert.throws(() => gameState.initializeFamilyAssimilation(), 'initialization cannot clear existing family state');
gameState.reset(); assert(saveManager.load()); assert.equal(gameState.getFamilyAssimilation()!.protocol, 'family-v2');
const blank = gameState.getFamilyAssimilation()!;
const vector = { ...emptyVector(), 'fibre-knot': 600000, 'membrane-rim': 200000 };
const populated: FamilySnapshot = { ...blank, revision: 1, vector, peakUnits: 800000,
  sources: [ { exposureWorldId: 'crystal-fibre', expressionFamily: 'fibre-knot', units: 600000 },
    { exposureWorldId: 'ruptured-film', expressionFamily: 'membrane-rim', units: 200000 } ],
  levels: { healing: 3, targeted: 3, uptake: 2, anchor: 2, bridge: 3 }, naturalContacts: ['fibre-knot', 'membrane-rim'],
  returnedFamilies: ['fibre-knot', 'membrane-rim'], successfulReturns: 2,
  targets: { uptake: 'fibre-knot', anchor: 'fibre-knot', bridge: ['fibre-knot', 'membrane-rim'] },
  route: { directedCount: 3, rng: 9128, card: { id: 'card-17', family: 'gel-flow', pool: ['gel-flow', 'fibre-knot', 'membrane-rim'], mandatory: true } } };
assertSnapshot(populated); gameState.setFamilyAssimilation(populated); gameState.addKindling(11); assert(saveManager.trySave());
const before = records.get(key)!;
const preview = planHealing(populated, 'fibre-knot', 25);
assert.equal(preview.removedUnits, 72000);
let executions = 0; refused = true;
assert.equal(saveManager.commitWorldTransaction(() => {
  executions++; gameState.setFamilyAssimilation(applyHealingPlan(populated, preview, 25, 'heal-17'));
  gameState.incrementCycle(); gameState.incrementHealingCycles(); gameState.spendKindling(3);
}), false);
assert.equal(records.get(key), before, 'refusal keeps the previous complete record');
assert.equal(saveManager.commitWorldTransaction(() => { executions++; }), false);
assert.equal(saveManager.load(), false, 'cannot interleave a load with pending settlement');
refused = false; assert(saveManager.trySave()); assert.equal(executions, 1);
const committed = records.get(key)!;
record = JSON.parse(committed); assert.equal(record.kindlingReserve, 8); assert.equal(record.cycle, 1); assert.equal(record.healingCycles, 1);
assert.equal(record.familyAssimilation!.vector['fibre-knot'], 528000);
assert.equal(record.familyAssimilation!.vector['membrane-rim'], 200000);
assert.equal(record.familyAssimilation!.lastHealing!.id, 'heal-17');
gameState.reset(); assert(saveManager.load()); assert.equal(gameState.getAssimilation(), 72.8);
assert.deepEqual(gameState.getFamilyAssimilation(), record.familyAssimilation);
assert.throws(() => { gameState.getFamilyAssimilation()!.vector['fibre-knot'] = 0; }, 'borrowed state is deeply immutable');
assert.deepEqual(applyHealingPlan(gameState.getFamilyAssimilation()!, preview, 25, 'heal-17'), gameState.getFamilyAssimilation());
const stable = structuredClone(gameState.getState());
for (const mutate of [
  (r: any) => { r.assimilation = 72.8; },
  (r: any) => { delete r.familyAssimilation; },
  (r: any) => { r.familyAssimilation.vector['gel-flow'] = 1; },
  (r: any) => { r.familyAssimilation.sources[0].units++; },
  (r: any) => { r.familyAssimilation.levels.bridge = 4; },
  (r: any) => { r.familyAssimilation.ruleset.worldFamilies['crystal-fibre'] = 'unknown'; },
  (r: any) => { r.familyAssimilation.route.card.family = 'broken-shell'; },
  (r: any) => { r.familyAssimilation.sources[0].exposureWorldId = 'unregistered-world'; },
  (r: any) => { r.familyAssimilation.vector['fibre-knot'] = null; },
]) {
  const broken = JSON.parse(committed); mutate(broken); records.set(key, JSON.stringify(broken));
  assert.equal(saveManager.load(), false); assert.deepEqual(gameState.getState(), stable);
}
records.set(key, committed);
// Frozen parameters survive a cold reload without consulting the current generated defaults.
reset(); const custom = structuredClone(createFamilySnapshot().ruleset); custom.rules.foreign_pollution_gain = .42;
const frozen = createFamilySnapshot(4, custom);
gameState.loadState({ ...gameState.getState(), familyAssimilation: frozen }); assert(saveManager.trySave());
gameState.reset(); assert(saveManager.load()); assert.equal(gameState.getFamilyAssimilation()!.ruleset.rules.foreign_pollution_gain, .42);
assert.equal(createFamilySnapshot().ruleset.rules.foreign_pollution_gain, .5);
const c = freezeControl(gameState.getFamilyAssimilation()!);
assert.equal(resolveAssimilationContext({ ...emptyVector(), 'gel-flow': 1000000 }, 'fibre-knot', c, gameState.getFamilyAssimilation()!.ruleset, 100).pollutionScale, 1.42);
// Default new records remain v1. No conversion or new-game UI switch was introduced by B1.
reset(); assert.equal(gameState.getFamilyAssimilation(), undefined); assert(saveManager.trySave());
assert.equal((JSON.parse(records.get(key)!) as SaveDataV2).physiologyVersion, 1);
console.log('PASS family-v2 persistence: vector-only save, cold restore, frozen rules/targets/history/card, rejected writes, idempotent retry and malformed records');
