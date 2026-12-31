/** TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --experimental-test-module-mocks --import tsx --import ./tools/recovery/register-css.mjs tools/recovery/check-cold-crystal.mjs
 * Real recipe and identity checks, with controlled model delivery and a
 * one-cell worker response. No map generation, storage, GPU or network. */
import assert from 'node:assert/strict';
import { EventEmitter, getEventListeners } from 'node:events';
import { mock } from 'node:test';
import Phaser from 'phaser';
import { createR100ProductionRecipe, createR100DistrictRecipe } from '@/generation/world-study/r100-package';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';

Phaser.Scenes = { Events: { SHUTDOWN: 'shutdown', DESTROY: 'destroy' } };
globalThis.window = new EventTarget();
globalThis.localStorage = { getItem: () => null };
const worlds = [], models = [], presentations = [], errors = [], starts = [];
globalThis.Worker = class {
  postMessage({ id, input }) {
    assert.equal(input.kind, 'recovery');
    this.reply = data => this.onmessage?.({ data: { id, ...data } });
    worlds.push(this);
  }
  terminate() { this.stopped = true; }
};
mock.module('@/systems/crystal/admission', { namedExports: {
  loadCrystalModels(signal, profile, progress, titan) {
    const pending = Promise.withResolvers();
    const bank = new Map();
    models.push({ ...pending, signal, profile, titan, bank });
    signal.addEventListener('abort', () => pending.reject(signal.reason), { once: true });
    return pending.promise;
  },
} });
mock.module('@/systems/r100-world-presentation', { namedExports: {
  async prepareR100Presentation(recipe, options) {
    options.signal.throwIfAborted();
    presentations.push(options);
  },
} });
const { loadExpedition } = await import('@/managers/session');
const { saveManager } = await import('@/managers/save-manager');
const { inventoryStore } = await import('@/systems/inventory-store');
const host = { events: new EventEmitter(), scene: { start: name => starts.push(name) } };
let wire, saved, loads = 0, replaced = false;
function record(seed, recipe = createR100ProductionRecipe) {
  const generation = recipe('cinder-ridge', seed, 'severe');
  const layout = { seed, recipeId: 'fixture', walkableMask: null, tileMap: { cols: 1, rows: 1, tileSize: 8, tiles: [[0]] } };
  const native = { definition: generation.nativeDefinition, diagnostics: { geometryFingerprint: 7 }, packageHash: generation.package.dependencyHash };
  const world = { layout, native, metadata: { signature: 'fixture' } };
  const identity = generatedRiftIdentity(layout, generation, world);
  wire = { layout, world, identity, generationMs: 1 };
  saved = { runStatus: 'active', departure: { identity: structuredClone(identity) } };
}
saveManager.captureLoadSnapshot = () => saved;
saveManager.matchesLoadSnapshot = snapshot => !replaced && snapshot === saved;
saveManager.load = () => { loads++; return true; };
inventoryStore.getRun = () => ({ status: 'active' });
mock.method(console, 'error', (_, error) => errors.push(error));
const start = () => loadExpedition(host, undefined, undefined, { onError() {} });
const complete = () => worlds.at(-1).reply({ result: structuredClone(wire) });

record(17);
saved.departure.identity.generation.contentDefinition.hunt.titan.kind = '../wrong';
assert.equal(await start(), 'failed');
assert.match(errors.pop().message, /Invalid saved world recipe/);
assert.equal(worlds.length + models.length, 0);

record(18, createR100DistrictRecipe);
let loading = start();
assert.equal(models.length, 0, 'R15 keeps its existing path');
complete();
assert.equal(await loading, 'entered');
assert.equal(presentations.pop().crystalModels, undefined);

record(19);
loading = start();
assert.equal(await start(), 'busy');
const early = models.at(-1);
assert.equal(early.profile, 'cinder-ridge');
assert.equal(early.titan, 'kiln');
early.reject(new Error('early model failure'));
await new Promise(resolve => setImmediate(resolve));
worlds.at(-1).reply({ error: 'map failure' });
assert.equal(await loading, 'failed');
assert.equal(errors.pop().message, 'map failure');
assert(early.signal.aborted);

record(20);
saved.departure.identity.signature = 'invalid';
loading = start();
models.at(-1).resolve(models.at(-1).bank);
await new Promise(resolve => setImmediate(resolve));
assert.equal(presentations.length, 0, 'models alone cannot publish a scene');
complete();
assert.equal(await loading, 'failed');
assert.match(errors.pop().message, /match/);

record(21);
loading = start();
models.at(-1).reject(new Error('asset failed'));
complete();
assert.equal(await loading, 'failed');
assert.equal(errors.pop().message, 'asset failed');

record(22);
loading = start();
window.dispatchEvent(new Event('blur'));
assert.equal(await loading, 'cancelled');
assert(models.at(-1).signal.aborted && worlds.at(-1).stopped);

record(25, (world, seed) => createR100ProductionRecipe(world, seed, 'low'));
loading = start();
assert.equal(models.at(-1).titan, undefined);
complete();
await new Promise(resolve => setImmediate(resolve));
assert(worlds.at(-1).stopped);
host.events.emit('shutdown');
assert.equal(await loading, 'cancelled');
assert(models.at(-1).signal.aborted);
assert.equal(presentations.length, 0);
assert.equal(loads, 1);

record(23);
loading = start();
const last = models.at(-1);
complete();
await new Promise(resolve => setImmediate(resolve));
assert.equal(presentations.length, 0);
last.resolve(last.bank);
assert.equal(await loading, 'entered');
assert.equal(presentations.pop().crystalModels, last.bank);
assert(!last.signal.aborted);
const calls = [models.length, worlds.length];
assert.equal(await start(), 'entered');
assert.deepEqual([models.length, worlds.length], calls, 'no cold prefetch on a cache hit');
assert.equal(presentations.pop().crystalModels, undefined);

record(24);
loading = start();
replaced = true;
models.at(-1).resolve(models.at(-1).bank);
complete();
assert.equal(await loading, 'failed');
assert(presentations.pop().signal.aborted);
assert.equal(loads, 3);
assert.deepEqual(starts, Array(3).fill('RiftScene'));
assert(worlds.every(w => w.stopped));
assert.equal(getEventListeners(window, 'blur').length, 0);
assert.equal(errors.length, 0);
console.log('冷续局模型与地图并行，校验、早失败、失焦、替换、旧局与缓存路径均通过。');
