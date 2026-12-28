import assert from 'node:assert/strict';
import { ChaosSystem } from '../../src/systems/chaos-system';
import { resolvePrimaryAssimilation } from '../../src/systems/assimilation-system';
import { AIState } from '../../src/types/game-types';
import { inventoryStore } from '../../src/systems/inventory-store';
import { audioManager } from '../../src/managers/audio-manager';

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => 'zh-CN' } });
const { validateRiftRecoveryState } = await import('../../src/systems/rift-recovery-state');
const { createNativeRecoveryFixture } = await import('../recovery/native-fixture');
audioManager.playSFX = () => {}; audioManager.stopLoop = () => {};
const native = createNativeRecoveryFixture();
const original = native.capture();
const modernChaos = new ChaosSystem({ assimilationMode: 'persistent-v1', startingValue: 50,
  getAssimilation: () => 40, setAssimilation: () => {} });
const modern = { ...original, chaos: modernChaos.exportRuntimeState(), player: { ...original.player,
  speedModifiers: [...original.player.speedModifiers.filter(([source]) => source !== 'chaos'), ['chaos', .95] as [string, number]] } };
const inventory = inventoryStore.getState();
assert(validateRiftRecoveryState(modern, inventory, 0), 'New-mode slowdown participates in whole-frame validation');
const reducedVision = { ...modern, conditions: { ...modern.conditions, visionMultiplier: .85 } };
assert(validateRiftRecoveryState(reducedVision, inventory, 0), 'Real defense vision multiplier survives a modern checkpoint');
assert(validateRiftRecoveryState(JSON.parse(JSON.stringify(reducedVision)), inventory, 0), 'Cold JSON recovery preserves vision reduction');
assert.equal(JSON.parse(JSON.stringify(reducedVision)).conditions.visionMultiplier, .85);
assert.equal(modern.conditions.visionMultiplier ?? 1, 1, 'Earlier records default to neutral vision');
for (const multiplier of [0, .39, 1.01, NaN, Infinity, '0.85', null]) {
  assert(!validateRiftRecoveryState({ ...modern, conditions: { ...modern.conditions, visionMultiplier: multiplier } }, inventory, 0),
    `Invalid defense vision multiplier rejected: ${multiplier}`);
}
assert(!validateRiftRecoveryState({ ...modern, player: { ...modern.player,
  speedModifiers: [['chaos', 1]] } }, inventory, 0), 'Legacy slowdown cannot be substituted into a modern frame');
const { assimilationMode: _mode, assimilationValue: _value, growthResistance: _growth, ...legacyChaos } = modern.chaos;
assert(!validateRiftRecoveryState({ ...modern, chaos: legacyChaos }, inventory, 0), 'Dropping the mode cannot silently reinterpret movement');
assert(validateRiftRecoveryState(original, inventory, 0), 'Original frame remains valid without migration');
const worlds = { 'crystal-fibre': 90, 'ruptured-film': 10 };
for (const worldId of Object.keys(worlds)) {
  const p = resolvePrimaryAssimilation({ version: 1, worlds, unattributed: 0 }, 'crystal-fibre', worldId);
  const system = new ChaosSystem({ assimilationMode: 'primary-v2', startingValue: 50, getAssimilation: () => 100,
    setAssimilation: () => {}, getPrimary: () => p });
  const frame = { ...modern, chaos: system.exportRuntimeState(), player: { ...modern.player,
    speedModifiers: [['chaos', system.getModulators().speedMult]] } };
  const cold = JSON.parse(JSON.stringify(frame));
  assert(validateRiftRecoveryState(cold, inventory, 0), 'Only the selected primary projects movement');
  assert(!validateRiftRecoveryState({ ...cold, player: modern.player }, inventory, 0), 'Legacy speed cannot replace primary speed');
  assert(!validateRiftRecoveryState({ ...cold, player: { ...modern.player, speedModifiers: [] } }, inventory, 0));
  for (const state of [{ pendingDamage: true }, { state: AIState.CHASE }, { engaged: true }]) {
    const enemy = cold.ai.enemies[0]!;
    const altered = { ...cold, ai: { ...cold.ai, enemies: [
      { ...enemy, state: { ...enemy.state, ...state } }, ...cold.ai.enemies.slice(1),
    ] } };
    assert.equal(validateRiftRecoveryState(altered, inventory, 0), !p.friendly,
      'A friendly checkpoint cannot restore pending retaliation or an active chase');
  }
  system.destroy();
}
modernChaos.destroy(); native.destroy();
console.log('PASS assimilation checkpoint: primary and legacy speeds, friendly recovery, vision multiplier and mode isolation');
