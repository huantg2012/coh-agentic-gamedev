/** Official body, settlement and storage boundaries. No browser or player record. */
import assert from 'node:assert/strict';
import { GAME_CONSTANTS } from '../../src/config/constants';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package';
import { gameState } from '../../src/managers/game-state';
import { destinationAllowed, getDestination, selectDestination } from '../../src/managers/assimilation-destination';
import { purchaseGrowth } from '../../src/managers/growth-purchases';
import { saveManager } from '../../src/managers/save-manager';
import { getAssimilationAdjustment, getHealingPreview, performAssimilationAdjustment, performHealingCycle } from '../../src/managers/healing-cycle';
import { emptyAssimilationProgress, resolvePrimary } from '../../src/managers/assimilation-progress';
import { inventoryStore } from '../../src/systems/inventory-store';
import { contaminantSystem } from '../../src/systems/contaminant-system';
import { growthSystem } from '../../src/systems/growth-system';
import { tideSystem } from '../../src/systems/tide-system';
import { stabilityTracker } from '../../src/systems/stability-tracker';
import { impactSystem, isImpactExempt } from '../../src/systems/impact-system';
import { catalog, makeGear } from '../../src/systems/arsenal/catalog';
import { checkpointChecksum } from '../../src/types/rift-checkpoint';
import type { SaveDataV2 } from '../../src/types/game-types';

const A = 'crystal-fibre', B = 'cinder-ridge', C = 'ruptured-film';
const records = new Map<string, string>();
const key = GAME_CONSTANTS.SAVE.KEY;
let rejected: string | null = null, deny = false;
saveManager.setStorage({
  getItem: k => records.get(k) ?? null,
  removeItem: k => { records.delete(k); },
  setItem: (k, value) => {
    if (deny) { rejected = value; throw Error('simulated quota failure'); }
    records.set(k, value);
  },
});
// Leave only the manager-level cross-checks under test. Runtime DTO validation
// has its own native world fixture in check-assimilation-checkpoint.
saveManager.setRiftDepartureValidator(() => true);
saveManager.setRiftStateValidator(() => true);
function read(): SaveDataV2 { return JSON.parse(records.get(key)!); }
function reset(): void {
  saveManager.deleteSave(); gameState.reset(); growthSystem.reset(); tideSystem.reset();
  stabilityTracker.reset(); contaminantSystem.reset(); impactSystem.resetForecastState();
}
function reload(): void { gameState.reset(); assert(saveManager.load()); }
function reject(save: SaveDataV2): void {
  const before = gameState.getState(), previous = records.get(key)!;
  if (save.checkpointChecksum) {
    delete save.checkpointChecksum;
    save.checkpointChecksum = checkpointChecksum(save);
  }
  records.set(key, JSON.stringify(save));
  assert(!saveManager.load(), 'reject an inconsistent record even when its checksum matches');
  assert.deepEqual(gameState.getState(), before);
  records.set(key, previous);
}
function begin(worldId: string, mode: 'primary-v2' | 'persistent-v1' = 'primary-v2') {
  const seed = gameState.getCycle() + 1, runId = 'test-' + seed;
  const versions = { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1, combatRulesVersion: 2 } as const;
  const identity = { ...versions, worldId: 'procedural-rift', layoutId: 'procedural-rift', seed, signature: 'test',
    generation: createR100ProductionRecipe(worldId, seed, 'low') } as const;
  const saved = saveManager.commitWorldTransaction(() => {
    assert(inventoryStore.ensureStarter('starter-' + runId).ok);
    assert(inventoryStore.beginRun(runId, { ...versions, arsenalVersion: 8, meleeVersion: 2 }, { worldId, grade: 'low' }).ok);
    gameState.incrementCycle();
    saveManager.recordRiftDeparture({ runId, version: 1, identity, conditions: {
      modifiers: gameState.getSortieModifiers(), cycle: seed, assimilationMode: mode } });
  });
  if (deny) {
    assert(!saved && saveManager.hasPendingSave());
    assert(!saveManager.load());
    deny = false;
    assert(saveManager.trySave());
    assert.equal(records.get(key), rejected);
    reload();
  } else assert(saved);
  assert.equal(gameState.getAssimilationOpportunity(), null);
  assert.equal(getAssimilationAdjustment('target', A).reason, 'run-active');
  return { version: 1, identity, runId, sequence: 1, elapsedMs: 12 } as const;
}
function finish(kindling = 1, outcome: 'extract' | 'death' | 'abandon' = 'extract'): void {
  assert(saveManager.commitWorldTransaction(() => {
    assert(inventoryStore.settleRun(inventoryStore.getRun()!.id, outcome, kindling).ok);
    assert.equal(getAssimilationAdjustment('target', A).reason, 'return-pending');
    const run = inventoryStore.getRun()!;
    gameState.addKindling(run.kindlingGained ?? 0);
    gameState.settleAssimilationTrip(run, !isImpactExempt(gameState.getCycle(), 'return'));
    assert(inventoryStore.markBaseSettled().ok);
  }));
  reload();
  assert.equal(gameState.getAssimilationTrip(), null);
}

// A fixed seed corpus exercises every candidate, including the third one.
const clean = { version: 1, worlds: {}, unattributed: 0 } as const;
const tied = { ...clean, worlds: { [A]: 6, [B]: 6, [C]: 6 } };
const frequency = new Map<string, number>();
for (let seed = 0; seed < 3000; seed++) {
  const { primary } = resolvePrimary(emptyAssimilationProgress(seed), clean, tied);
  frequency.set(primary!, (frequency.get(primary!) ?? 0) + 1);
}
for (const id of [A, B, C]) assert(Math.abs(frequency.get(id)! - 1000) < 100);

// This saturated source used to round above 100 after proportional healing,
// disagreeing with the exact primary points quoted by a Rift checkpoint.
reset();
gameState.setAssimilation(37.370099155906935, A);
gameState.setAssimilation(gameState.getAssimilation() - 15);
assert.equal(gameState.getAssimilationSources().worlds[A], gameState.getAssimilation());
gameState.setAssimilation(100, A);
assert.equal(gameState.getAssimilationSources().worlds[A], 100);

reset();
const trip = begin(A);
reload();
assert.equal(gameState.getAssimilationTrip()?.before, 0);
assert.equal(gameState.recordAssimilationSearch(A, 1, 0, 0), 0);
assert.equal(gameState.recordAssimilationSearch(A, 1, 0, 0), 0);
assert.equal(gameState.recordAssimilationSearch(B, 2, 0, 0), 0);
assert.throws(() => gameState.setAssimilation(3, B), /current rift/);
assert.equal(gameState.getAssimilation(), 0);
assert(Math.abs(gameState.recordAssimilationSearch(A, 2, 1, 1) - 1.92) < 1e-10);
assert.equal(gameState.recordAssimilationSearch(A, 2, 0, 0), 0);
assert.equal(gameState.getAssimilationPrimary(), A);
const points = gameState.getAssimilation();
const frame = { ...trip, state: {
  phase: 'active', conditions: { maxHealth: GAME_CONSTANTS.PLAYER.MAX_HEALTH, kindlingAffinity: 0 },
  chaos: { assimilationMode: 'primary-v2', assimilationValue: points, primary: { primary: A, points, worldId: A } },
  search: { nodes: [{ collected: true }, { collected: true }, { collected: false }] },
} };
const commitFrame = saveManager.prepareRiftCommit(frame);
deny = true;
assert.throws(commitFrame);
deny = false;
commitFrame();
assert.equal(records.get(key), rejected);
reload();
assert.equal(gameState.getAssimilationTrip()?.searches, 2);
assert.equal(gameState.recordAssimilationSearch(A, 2, 0, 0), 0);
for (const delta of [{ primary: B }, { points: 6 }, { worldId: B }]) {
  const save = read();
  save.riftCheckpoint!.state = { ...frame.state, chaos: { ...frame.state.chaos,
    primary: { ...frame.state.chaos.primary, ...delta } } };
  reject(save);
}
const mismatched = read();
mismatched.riftCheckpoint!.state = { ...frame.state, search: { nodes: [] } };
reject(mismatched);
finish();
assert.equal(getAssimilationAdjustment('target', A).reason, 'impact-skipped');
// Old calls and forged return receipts cannot turn a return into growth.
assert.equal(performAssimilationAdjustment('deepen' as never, A).ok, false);
assert.equal(gameState.getAssimilation(), points);

for (const outcome of ['death', 'abandon', 'extract'] as const) {
  reset();
  begin(A);
  assert.equal(gameState.recordAssimilationSearch(A, 2, 0, 0), 6);
  finish(0, outcome);
  assert.equal(gameState.getAssimilation(), 6);
  assert.equal(getAssimilationAdjustment('target', A).reason, 'no-opportunity');
  begin(A);
  assert.equal(gameState.recordAssimilationSearch(A, 2, 0, 0), 0);
  finish();
  assert.equal(getAssimilationAdjustment('target', A).after, 0);
  assert(performAssimilationAdjustment('target', A).ok);
  reload();
  assert.equal(gameState.getAssimilationPrimary(), null);
  begin(A);
  assert.equal(gameState.recordAssimilationSearch(A, 2, 0, 0), 0);
  finish();
}

reset();
begin(A);
finish(0);
gameState.setAssimilation(18, A);
gameState.setAssimilation(24, B);
begin(B);
assert.equal(gameState.recordAssimilationSearch(B, 2, 0, 0), 6);
finish();
const opportunity = gameState.getAssimilationOpportunity()!;
for (const delta of [{ worldId: A }, { runId: 'other' }, { impactOccurred: false }, { searches: 0 }]) {
  const save = read();
  save.assimilationProgress = { ...save.assimilationProgress!, opportunity: { ...opportunity, ...delta } };
  reject(save);
}
const before = gameState.getState();
assert.throws(() => gameState.applyAssimilationAdjustment(opportunity.runId, B, before.assimilation + 1));
assert.equal(performAssimilationAdjustment('deepen' as never, B).ok, false);
const preview = getAssimilationAdjustment('target', A);
assert.deepEqual(preview.candidates, [A, B]);
assert.equal(preview.primary, null);
assert.deepEqual(getAssimilationAdjustment('target', A), preview);
assert.deepEqual(gameState.getState(), before);
deny = true;
const failed = performAssimilationAdjustment('target', A);
assert(!failed.ok && failed.reason === 'storage-failed');
const winner = failed.pendingResult.primary;
assert(winner === A || winner === B);
const tieSeed = gameState.getState().assimilationProgress.tieSeed;
assert.notEqual(tieSeed, before.assimilationProgress.tieSeed);
assert.equal(getHealingPreview().reason, 'pending-save');
assert.equal(getAssimilationAdjustment('target', A).reason, 'pending-save');
assert.equal(read().assimilation, 30);
deny = false;
assert(saveManager.trySave());
assert.equal(records.get(key), rejected);
reload();
assert.equal(gameState.getAssimilationPrimary(), winner);
assert.equal(gameState.getAssimilationOpportunity(), null);
assert.equal(gameState.getKindlingReserve(), before.kindlingReserve);
assert.equal(gameState.getHealingCycles(), 0);
// An unrelated source, a new departure, a proportional decrease and a reload
// cannot refresh the winner of the same top group.
gameState.setAssimilation(25, C);
begin(B);
gameState.recordAssimilationSearch(B, 1, 0, 0);
finish();
assert.equal(getAssimilationAdjustment('target', A).after, 22);
assert.equal(getAssimilationAdjustment('target', A).primary, B);
assert.equal(getHealingPreview().primary, winner);
assert(performHealingCycle().ok);
reload();
assert.equal(gameState.getAssimilation(), 10);
assert.equal(gameState.getAssimilationPrimary(), winner);
assert.equal(gameState.getState().assimilationProgress.tieSeed, tieSeed);
assert.equal(gameState.getAssimilationOpportunity(), null);

// Replaying the same pre-choice record cannot reroll a new tie, even when
// targeted healing created the tie. A third equal top source does reroll.
reset();
gameState.setAssimilation(15, A);
gameState.setAssimilation(27, B);
begin(B);
finish(0);
begin(B);
gameState.recordAssimilationSearch(B, 1, 0, 0);
finish();
const priorChoice = records.get(key)!;
assert.equal(getAssimilationAdjustment('target', A).primary, null);
assert(performAssimilationAdjustment('target', A).ok);
const tiedChoice = gameState.getState().assimilationProgress;
assert(tiedChoice.primary === A || tiedChoice.primary === B);
records.set(key, priorChoice);
reload();
assert(performAssimilationAdjustment('target', A).ok);
assert.deepEqual(gameState.getState().assimilationProgress, tiedChoice);
gameState.setAssimilation(36, C);
assert.notEqual(gameState.getState().assimilationProgress.tieSeed, tiedChoice.tieSeed);

reset();
gameState.setAssimilation(14);
gameState.setAssimilation(19, A);
begin(A);
gameState.recordAssimilationSearch(A, 2, 0, 0);
finish();
begin(B); // expires the old opportunity
gameState.recordAssimilationSearch(B, 1, 0, 0);
finish();
const purifier = gameState.getModule('PURIFIER')!;
purifier.hp = 24;
assert.equal(getAssimilationAdjustment('target', A).reason, 'purifier-damaged');
purifier.hp = 25;
assert.equal(getAssimilationAdjustment('target', C).reason, 'unaffected');
const tide = tideSystem.getState(), reserve = gameState.getKindlingReserve();
assert(performAssimilationAdjustment('target', 'unattributed').ok);
reload();
assert.deepEqual(gameState.getAssimilationSources(), { version: 1, worlds: { [A]: 11 }, unattributed: 11 });
assert.deepEqual(tideSystem.getState(), tide);
assert.equal(gameState.getKindlingReserve(), reserve);
assert.equal(gameState.getHealingCycles(), 0);
assert(!performAssimilationAdjustment('target', A).ok);

reset();
gameState.setAssimilation(99, A);
begin(B);
assert.equal(gameState.recordAssimilationSearch(B, 2, 0, 0), 1);
finish();
assert.equal(gameState.getAssimilation(), 100);
begin(C);
assert.equal(gameState.recordAssimilationSearch(C, 2, 0, 0), 0);
finish();
assert(gameState.hasAssimilationContact(C));
assert.equal(getAssimilationAdjustment('target', B).after, 99);
assert(performAssimilationAdjustment('target', B).ok);
reload();
assert.deepEqual(gameState.getAssimilationSources().worlds, { [A]: 99 });

// Three directed trips lock a draw. Extraction without anything new cannot
// discharge it, even if a carried object has been dropped and picked up again.
reset();
for (let i = 0; i < 3; i++) {
  begin(B);
  finish(0, 'abandon');
}
const locked = gameState.getAssimilationRoute();
assert.equal(locked.remaining, 0);
const home = locked.worldId !== A ? A : B;
gameState.setAssimilation(95, home);
gameState.getModule('PURIFIER')!.hp = 0;
assert.equal(gameState.getKindlingReserve(), 0);
assert(destinationAllowed(home) && destinationAllowed(locked.worldId));
assert(selectDestination(home));
assert.equal(getDestination(), home);
gameState.addKindling(6);
assert.equal(getDestination(), home);
gameState.addKindling(1);
assert.equal(getDestination(), locked.worldId, '7 kindling can repair 28 HP');
assert(!selectDestination(home));
assert(gameState.spendKindling(7));
assert(selectDestination(home));
deny = true;
begin(home);
gameState.recordAssimilationSearch(home, 1, 0, 0);
finish();
assert.deepEqual(gameState.getAssimilationRoute(), locked, 'repair trip cannot replace the draw');
gameState.getModule('PURIFIER')!.hp = 100;
begin(locked.worldId);
const carried = inventoryStore.grantForDebug({ id: 'crowbar', rank: 0, quantity: 1, dest: 'bag' });
assert(carried.ok && inventoryStore.getRun()!.carriedOutIds.includes(carried.value[0]!));
assert(inventoryStore.drop(carried.value, { x: 10, y: 10 }, () => true).ok);
assert(inventoryStore.take(carried.value, () => true).ok);
finish(0);
assert.deepEqual(inventoryStore.getRun()!.returnedIds, []);
assert.deepEqual(gameState.getAssimilationRoute(), locked);
const emptyReturn = records.get(key)!;
begin(locked.worldId);
gameState.recordAssimilationSearch(locked.worldId, 1, 0, 0);
finish();
assert.equal(gameState.getAssimilationRoute().remaining, 3);
assert(getAssimilationAdjustment('target', home).available);
assert(getHealingPreview().available);
records.set(key, emptyReturn);
reload();
begin(locked.worldId);
const drop = makeGear(catalog.mask_watch!, 'watch', { version: 8, rank: 0, origin: 'drop' });
assert(inventoryStore.revealBatch('loot', [drop], { x: 5, y: 5 }).ok);
gameState.recordAssimilationSearch(locked.worldId, 1, 0, 0);
finish(0);
assert.deepEqual(inventoryStore.getRun()!.returnedIds, ['watch']);
assert.equal(gameState.getAssimilationRoute().remaining, 3);
assert.equal(gameState.getAssimilationOpportunity(), null, 'new equipment alone never grants a treatment');

// A rejected in-flight world can still be explicitly abandoned. A second
// interruption between that ledger and the base settlement must not lose
// first contact or consume two directed trips.
reset();
const interrupted = begin(A);
gameState.recordAssimilationSearch(A, 2, 1, 1);
saveManager.prepareRiftCommit({ ...frame, ...interrupted })();
assert(saveManager.canAbandonInterruptedRun());
assert(saveManager.load('abandon-active'));
deny = true;
assert(!inventoryStore.settleRun(interrupted.runId, 'abandon').ok);
assert.equal(inventoryStore.getRun()?.status, 'active');
deny = false;
assert(saveManager.load('abandon-active'));
assert(inventoryStore.settleRun(interrupted.runId, 'abandon').ok);
reload();
assert.equal(gameState.getAssimilationTrip()?.searches, 2);
assert.equal(gameState.getAssimilation(), points);
const abandoned = inventoryStore.getRun()!;
assert(saveManager.commitWorldTransaction(() => {
  gameState.settleAssimilationTrip(abandoned, false);
  assert(inventoryStore.markBaseSettled().ok);
}));
reload();
gameState.settleAssimilationTrip(abandoned, false);
assert.equal(gameState.getAssimilationRoute().remaining, 2);
assert.equal(gameState.getAssimilationOpportunity(), null);
begin(A);
assert.equal(gameState.recordAssimilationSearch(A, 2, 0, 0), 0);
finish();

// This is the actual ordering of an extraction. First save the settled Rift
// frame, then apply the base settlement once, even on a failed third return.
const last = begin(A);
gameState.recordAssimilationSearch(A, 2, 0, 0);
inventoryStore.beginFrameTransaction();
assert(inventoryStore.settleRun(last.runId, 'extract', 4).ok);
assert(inventoryStore.commitFrameTransaction(saveManager.prepareRiftCommit({ ...last, state: {
  phase: 'settled', conditions: frame.state.conditions } })));
reload();
assert.equal(getAssimilationAdjustment('target', A).reason, 'return-pending');
const extracted = inventoryStore.getRun()!;
const credit = gameState.getKindlingReserve();
deny = true;
assert(!saveManager.commitWorldTransaction(() => {
  gameState.addKindling(extracted.kindlingGained!);
  gameState.settleAssimilationTrip(extracted, true);
  assert(inventoryStore.markBaseSettled().ok);
}));
const draw = gameState.getAssimilationRoute();
assert.equal(draw.remaining, 0);
assert(!saveManager.commitWorldTransaction(() => assert.fail('pending transaction cannot replay')));
assert(!saveManager.load());
deny = false;
assert(saveManager.trySave());
assert.equal(records.get(key), rejected);
reload();
assert.deepEqual(gameState.getAssimilationRoute(), draw);
assert.equal(gameState.getKindlingReserve(), credit + 4);
assert(performAssimilationAdjustment('target', A).ok);
gameState.settleAssimilationTrip(extracted, true);
assert.equal(gameState.getAssimilationOpportunity(), null);
assert.deepEqual(gameState.getAssimilationRoute(), draw);

// A refused purchase or repair returns to the same open base, including its
// chosen destination. Returning to the fallback would silently change risk.
reset();
const fallback = getDestination(), preferred = fallback !== A ? A : B;
gameState.setAssimilation(95, preferred);
gameState.addKindling(100);
gameState.applyDamage('PURIFIER', 50);
assert(saveManager.trySave() && selectDestination(preferred));
deny = true;
assert.equal(saveManager.allocateToModule('PURIFIER', 1), 0);
assert.equal(getDestination(), preferred);
assert.deepEqual(purchaseGrowth(growthSystem.getNextStep()!.id), { ok: false, reason: 'storage-failed' });
assert.equal(getDestination(), preferred);
deny = false;

reset();
gameState.setAssimilation(20, A);
gameState.setAssimilation(40, B);
gameState.setAssimilation(80, 'retired-world');
assert(saveManager.trySave());
const legacy = read();
delete legacy.assimilationProgress;
records.set(key, JSON.stringify(legacy));
deny = true;
reload();
const migration = gameState.getState().assimilationProgress;
deny = false;
reload();
assert.deepEqual(read().assimilationProgress, migration);
assert.deepEqual(gameState.getAssimilationSources(), legacy.assimilationSources);
assert(migration.primary === A || migration.primary === B);
const oldDeparture = begin(C, 'persistent-v1');
reload();
assert.equal(gameState.getAssimilationTrip(), null);
assert.equal(gameState.recordAssimilationSearch(C, 2, 0, 0), 0);
saveManager.prepareRiftCommit({ ...oldDeparture, state: { ...frame.state,
  chaos: { assimilationMode: 'persistent-v1', assimilationValue: 80 } } })();
reload();
finish();
assert.equal(gameState.getAssimilationOpportunity(), null);
inventoryStore.setPersistence(null);
console.log('PASS primary body: first contact, receipts, tie migration, exact retries, cold resume, targeted and broad healing');
