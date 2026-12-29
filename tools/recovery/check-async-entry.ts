/** Real session/save/scene transactions with a controlled Worker delivery.
 * Rendering is adapted; browser timing and visual approval are separate gates. */
import assert from 'node:assert/strict';
import { EventEmitter, getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import Phaser from 'phaser';
import sharp from 'sharp';
import type { WorldProductionMap } from '../../src/generation/world-study/production-map';
import { fieldFile, modelFiles } from '../../src/systems/crystal/models';
import { GAME_CONSTANTS } from '../../src/config/constants';
import { executeRiftGeneration } from '../../src/generation/rift-generation-execute';
import type { RiftGenerationRequest, RiftGenerationResponse } from '../../src/generation/rift-generation-protocol';
import type { RiftGenerationWorkerPort } from '../../src/generation/rift-generation-client';
import type { SaveDataV2 } from '../../src/types/game-types';
import { checkpointChecksum } from '../../src/types/rift-checkpoint';
import { executeR100SurfacePreparation, type R100SurfacePreparationRequest, type R100SurfacePreparationResponse } from '../../src/systems/r100-world/surface-preparation';

Object.assign(Phaser, { Scenes: { Events: { SHUTDOWN: 'shutdown', DESTROY: 'destroy' } } });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
const windowTarget = new EventTarget();
Object.defineProperty(globalThis, 'window', { configurable: true, value: windowTarget });
// The real asynchronous material-preparation path still runs. Only browser image
// decode/canvas rasterization is adapted; native pixel/GL quality has separate gates.
class PreparedImage {
  src = ''; decoding = ''; naturalWidth = 512; naturalHeight = 512;
  async decode(): Promise<void> {}
  removeAttribute(): void {}
}
Object.defineProperty(globalThis, 'Image', { configurable: true, value: PreparedImage });
Object.defineProperty(globalThis, 'ImageData', { configurable: true, value: class {
  constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
} });
// Both the earlier painted checkpoint and today's GLBs use real file bytes.
// GLTFLoader uses blob URLs for the embedded textures.
Object.defineProperty(globalThis, 'self', { configurable: true, value: globalThis });
Object.defineProperty(globalThis, 'ProgressEvent', { configurable: true, value: Event });
const nativeFetch = globalThis.fetch;
const fieldPaths = new Set(['crystal-fibre','ruptured-film','cinder-ridge'].flatMap(world =>
  modelFiles.map(file => '/' + fieldFile(file, world))));
const modelRequests: string[] = [];
const outfitRequests: string[] = [];
let onModelRequests: (() => void) | undefined;
let onOutfitRequest: ((signal: AbortSignal) => Promise<Response>) | undefined;
Object.defineProperty(globalThis, 'fetch', { configurable: true, value: async (input: string | Request, options?: RequestInit) => {
  options?.signal?.throwIfAborted();
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('blob:')) return nativeFetch(url, options);
  if (url.startsWith('/outfit/')) {
    outfitRequests.push(url);
    if (onOutfitRequest) return onOutfitRequest(options!.signal!);
  } else if (fieldPaths.has(url)) {
    modelRequests.push(url);
    if (modelRequests.length === modelFiles.length) onModelRequests?.();
  } else assert(url.startsWith('/assets/player-last-light-a/') || url === '/haven/keeper-v3.glb',
    `Unexpected fixture asset request: ${url}`);
  return new Response(readFileSync(`public${url}`));
} });
Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, value: async (blob: Blob) => {
  const { width, height } = await sharp(Buffer.from(await blob.arrayBuffer())).metadata();
  return { width, height, close() {} };
} });
const surfaceHandles = new Set<object>();
let afterSurfaceAllocation: (() => void) | undefined;
const allocateSurfaceHandle = (): object => { const handle = {}; surfaceHandles.add(handle); return handle; };
const freeSurfaceHandle = (handle: object): void => { assert(surfaceHandles.delete(handle), 'prepared GL resource must release exactly once'); };
const surfaceGl = new Proxy({
  getShaderParameter: () => true, getProgramParameter: () => true,
  createShader: allocateSurfaceHandle, createProgram: allocateSurfaceHandle, createBuffer: allocateSurfaceHandle, createTexture: allocateSurfaceHandle,
  deleteShader: freeSurfaceHandle, deleteProgram: freeSurfaceHandle, deleteBuffer: freeSurfaceHandle, deleteTexture: freeSurfaceHandle,
  getAttribLocation: () => 0, getUniformLocation: () => ({}), isContextLost: () => false,
  getExtension: () => ({ loseContext() {} }),
}, { get(target, name) { return name in target ? Reflect.get(target, name) : /^[A-Z0-9_]+$/.test(String(name)) ? 0 : () => {}; } });
Object.defineProperty(globalThis, 'document', { configurable: true, value: {
  body: { append() {} }, hidden: false, hasFocus: () => true,
  createElement(kind: string) {
    if (kind === 'div') return Object.assign(new EventTarget(), {
      style: { setProperty() {} }, dataset: {}, querySelector() { return {setAttribute() {}}; }, remove() {},
    });
    assert.equal(kind, 'canvas');
    const canvas = { width: 0, height: 0, getContext: (type: string) => type === 'webgl2' ? (() => {
      const hook = afterSurfaceAllocation; afterSurfaceAllocation = undefined; if (hook) queueMicrotask(hook); return surfaceGl;
    })() : ({
      drawImage() {}, getImageData: () => ({ width: canvas.width, height: canvas.height, data: new Uint8ClampedArray(canvas.width * canvas.height * 4) }),
    }) }; return canvas;
  },
} });
class ControlledWorker implements RiftGenerationWorkerPort {
  static all: ControlledWorker[] = [];
  onmessage: ((event: MessageEvent<RiftGenerationResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  request!: RiftGenerationRequest;
  terminated = false;
  constructor(_url?: string | URL, options?: WorkerOptions) {
    assert(options?.name !== 'r100-surface-preparation', 'surface requests use their own worker adapter');
    ControlledWorker.all.push(this);
  }
  postMessage(request: RiftGenerationRequest): void {
    this.request = structuredClone(request);
    // Match the production worker acknowledgement. Failure scenarios here test
    // an accepted request, not the separately tested one-time startup retry.
    this.onmessage?.({ data: { id: request.id, started: true } } as MessageEvent<RiftGenerationResponse>);
  }
  terminate(): void { this.terminated = true; }
  complete(): void {
    let response: RiftGenerationResponse;
    try { response = { id: this.request.id, result: executeRiftGeneration(this.request.input) }; }
    catch (error) { response = { id: this.request.id, error: error instanceof Error ? error.message : String(error) }; }
    this.onmessage?.({ data: response } as MessageEvent<RiftGenerationResponse>);
  }
  fail(): void { this.onerror?.({ message: 'Injected generation failure' } as ErrorEvent); }
}
class SurfaceWorker {
  static all: SurfaceWorker[] = [];
  onmessage: ((event: MessageEvent<R100SurfacePreparationResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  terminated = false;
  constructor() { SurfaceWorker.all.push(this); }
  postMessage(request: R100SurfacePreparationRequest): void {
    const copy = structuredClone(request);
    queueMicrotask(() => {
      if (this.terminated) return;
      let response: R100SurfacePreparationResponse;
      try { response = { id: copy.id, result: executeR100SurfacePreparation(copy.input) }; }
      catch (error) { response = { id: copy.id, error: error instanceof Error ? error.message : String(error) }; }
      this.onmessage?.({ data: structuredClone(response) } as MessageEvent<R100SurfacePreparationResponse>);
    });
  }
  terminate(): void { this.terminated = true; }
}
// Both worker protocols execute the real pure code. Only generation delivery
// is held by each transaction scenario; surface messages finish asynchronously.
Object.defineProperty(globalThis, 'Worker', { configurable: true, value: class {
  constructor(url: string | URL, options?: WorkerOptions) {
    return options?.name === 'r100-surface-preparation' ? new SurfaceWorker() : new ControlledWorker(url, options);
  }
} });
const { saveManager } = await import('../../src/managers/save-manager');
const { inventoryStore } = await import('../../src/systems/inventory-store');
const { gameState } = await import('../../src/managers/game-state');
const { loadExpedition, beginNewExpedition } = await import('../../src/managers/session');
const { PurificationScene } = await import('../../src/scenes/purification-scene');
const { inventoryPanel } = await import('../../src/ui/dom/inventory-panel');
const { withPreparedProceduralRecovery, restoreProceduralLayout, restoreProceduralWorld } = await import('../../src/managers/rift-recovery');
const { crystalPresentation } = await import('../../src/systems/crystal/admission');
const { discardPreparedR100Presentation } = await import('../../src/systems/r100-world-presentation');
const records = new Map<string, string>();
let failWrites = false;
saveManager.setStorage({ getItem: key => records.get(key) ?? null, removeItem: key => { records.delete(key); },
  setItem: (key, value) => { if (failWrites) throw new Error('Injected storage failure'); records.set(key, value); } });
const key = GAME_CONSTANTS.SAVE.KEY;
const base = (JSON.parse(readFileSync('tools/recovery/fixtures/prepared-base.json', 'utf8')) as { record: SaveDataV2 }).record;
// Keep genuine active checkpoint admission coverage, but use an enabled native
// world: the old procedural legacy outing now intentionally auto-abandons.
const active = (JSON.parse(readFileSync('tools/recovery/fixtures/open-native-active.json', 'utf8')) as { record: SaveDataV2 }).record;
const original = JSON.stringify(active);
const host = { events: new EventEmitter(), scene: { start: (...args: unknown[]) => { routes.push(args); } } } as unknown as Phaser.Scene;
const routes: unknown[][] = [], errors: string[] = [];
const options = { onError: (message: string) => { errors.push(message); } };
const facts = () => structuredClone({ inventory: inventoryStore.getState(), game: gameState.getState() });
const lastWorker = (): ControlledWorker => ControlledWorker.all.at(-1)!;
let count = 0;
async function check(name: string, run: () => void | Promise<void>): Promise<void> {
  await run(); count++; console.log(`PASS ${name}`);
}

records.set(key, JSON.stringify(base)); assert(saveManager.load());
const before = facts();
records.set(key, original);
await check('cancel/repeated confirmation leave the entire live state and exact saved bytes unchanged', async () => {
  const controller = new AbortController();
  const pending = loadExpedition(host, undefined, undefined, { ...options, signal: controller.signal });
  assert.equal(ControlledWorker.all.length, 1);
  assert.equal(await loadExpedition(host, undefined, undefined, options), 'busy');
  assert.equal(beginNewExpedition(host, undefined, true), false);
  controller.abort();
  assert.equal(await pending, 'cancelled'); assert(lastWorker().terminated);
  assert.deepEqual(facts(), before); assert.equal(records.get(key), original); assert.equal(routes.length, 0);
});

for (const event of ['shutdown', 'destroy', 'blur']) await check(`${event} aborts cold load without a scene handoff`, async () => {
  const pending = loadExpedition(host, undefined, undefined, options), worker = lastWorker();
  if (event === 'blur') windowTarget.dispatchEvent(new Event('blur')); else host.events.emit(event);
  assert.equal(await pending, 'cancelled'); assert(worker.terminated);
  assert.deepEqual(facts(), before); assert.equal(records.get(key), original); assert.equal(routes.length, 0);
});

await check('worker failure preserves the live base and record and unlocks retry', async () => {
  const pending = loadExpedition(host, undefined, undefined, options);
  lastWorker().fail(); assert.equal(await pending, 'failed');
  assert.deepEqual(facts(), before); assert.equal(records.get(key), original);
});

await check('bad outing identity retains an explicit base-rescue choice; it never abandons automatically', async () => {
  const invalid = structuredClone(active);
  invalid.riftCheckpoint!.identity.signature = 'bad-saved-identity';
  delete invalid.checkpointChecksum; invalid.checkpointChecksum = checkpointChecksum(invalid);
  const bytes = JSON.stringify(invalid); records.set(key, bytes);
  let offered = 0;
  const pending = loadExpedition(host, undefined, () => { offered++; }, options);
  lastWorker().complete();
  assert.equal(await pending, 'interrupted'); assert.equal(offered, 1);
  assert.deepEqual(facts(), before); assert.equal(records.get(key), bytes); assert.equal(routes.length, 0);
  records.set(key, original);
});

await check('a changed record is never offered the old outing rescue after Worker failure', async () => {
  let offered = 0;
  const pending = loadExpedition(host, undefined, () => { offered++; }, options);
  records.set(key, JSON.stringify(base)); lastWorker().fail();
  assert.equal(await pending, 'failed'); assert.equal(offered, 0); assert.deepEqual(facts(), before);
  records.set(key, original);
});

await check('changed bytes during preparation are rejected before admission mutates state', async () => {
  const pending = loadExpedition(host, undefined, undefined, options);
  const newer = JSON.stringify(base);
  records.set(key, newer); lastWorker().complete();
  assert.equal(await pending, 'failed'); assert.deepEqual(facts(), before);
  assert.equal(records.get(key), newer); assert.equal(routes.length, 0);
  records.set(key, original);
});

await check('prepared-only scope never generates an unprepared foreign identity', () => {
  withPreparedProceduralRecovery(active.riftCheckpoint!.identity, () => {
    assert.throws(() => restoreProceduralLayout({ ...active.riftCheckpoint!.identity, seed: 987 }), /cannot synchronously generate/);
  });
});

await check('admitted original checkpoint routes the saved world without rewriting it', async () => {
  const workers = ControlledWorker.all.length;
  assert.equal(await loadExpedition(host, undefined, undefined, options), 'entered');
  assert.equal(ControlledWorker.all.length, workers, 'already prepared exact identity is reused');
  assert.equal(routes.at(-1)?.[0], 'RiftScene');
  assert.deepEqual((routes.at(-1)?.[1] as { recovery: { checkpoint: unknown } }).recovery.checkpoint, active.riftCheckpoint);
  assert.equal(records.get(key), original);
  assert.deepEqual(inventoryStore.getRiftWorldHistory(), { version: 1, visits: [] }, 'old active identity does not invent a historical visit');
  // This harness records scene.start but does not create/destroy RiftScene.
  // Complete that successful handoff's ownership before probing later cancels.
  discardPreparedR100Presentation(restoreProceduralWorld(active.riftCheckpoint!.identity)!);
  assert.equal(surfaceHandles.size, 0, 'completed checkpoint scene releases its own prepared surface');
});

// The earlier checkpoint allocates the painted GL surface during preparation.
const paintedBytes = records.get(key)!;
const paintedHistory = inventoryStore.getRiftWorldHistory();
await check('record replacement after native GPU allocation rejects handoff and releases the abandoned scene', async () => {
  const atStart = facts(), routeCount = routes.length, replacement = JSON.stringify(base);
  afterSurfaceAllocation = () => records.set(key, replacement);
  assert.equal(await loadExpedition(host, undefined, undefined, options), 'failed');
  assert.deepEqual(facts(), atStart); assert.equal(records.get(key), replacement);
  assert.equal(routes.length, routeCount); assert.equal(surfaceHandles.size, 0);
  assert.equal(afterSurfaceAllocation, undefined, 'race occurs after real surface allocation');
  records.set(key, paintedBytes);
});

await check('scene-start failure retains the checkpoint but releases its unconsumed GPU resources', async () => {
  const brokenHost = { events: new EventEmitter(), scene: { start() { throw new Error('Injected scene handoff failure'); } } } as unknown as Phaser.Scene;
  afterSurfaceAllocation = () => {};
  assert.equal(await loadExpedition(brokenHost, undefined, undefined, options), 'failed');
  assert.equal(records.get(key), paintedBytes); assert.equal(surfaceHandles.size, 0);
  assert.equal(afterSurfaceAllocation, undefined);
  assert.deepEqual(inventoryStore.getRiftWorldHistory(), paintedHistory, 'admitted checkpoint never recounts the visit');
  assert.equal(brokenHost.events.listenerCount('shutdown'), 0); assert.equal(brokenHost.events.listenerCount('destroy'), 0);
});

await check('blur after GPU allocation cancels without retaining an unconsumed renderer', async () => {
  const atStart = facts(), routeCount = routes.length;
  afterSurfaceAllocation = () => windowTarget.dispatchEvent(new Event('blur'));
  assert.equal(await loadExpedition(host, undefined, undefined, options), 'cancelled');
  assert.deepEqual(facts(), atStart); assert.equal(records.get(key), paintedBytes);
  assert.equal(routes.length, routeCount); assert.equal(surfaceHandles.size, 0);
  assert.equal(afterSurfaceAllocation, undefined);
});

await check('SaveManager expected snapshot rejects replacement even at the final synchronous boundary', () => {
  const snapshot = saveManager.captureLoadSnapshot()!;
  records.set(key, JSON.stringify(base));
  const loadedFacts = facts();
  assert.equal(saveManager.load(undefined, snapshot), false);
  assert.deepEqual(facts(), loadedFacts);
});

// The actual departure method is exercised through its persistence boundary;
// waiting DOM and final transition rendering belong to the browser smoke test.
assert(saveManager.load());
const departureBefore = facts(), departureBytes = records.get(key);
inventoryPanel.close = () => {};
const scene = new PurificationScene();
let finished = 0, retry: (() => void) | undefined;
Object.assign(scene, { scene: {pause() {}, resume() {}}, input: {}, events: new EventEmitter(), requestSaveRetry: (afterSaved: () => void) => {
  retry = () => { assert(saveManager.trySave()); afterSaved(); };
}, finishRiftDeparture: () => { finished++; } });
const gate = scene as unknown as { transitionToRift(): void; prepareRiftDeparture(): Promise<void>; departureAbort: AbortController | null; preparedDepartureWorld: WorldProductionMap | null };

await check('blur and duplicate confirm leave the same worker running until lifecycle abort', async () => {
  const pending = gate.prepareRiftDeparture(), workers = ControlledWorker.all.length;
  gate.transitionToRift(); assert.equal(ControlledWorker.all.length, workers);
  windowTarget.dispatchEvent(new Event('blur'));
  assert(!lastWorker().terminated);
  gate.departureAbort!.abort(); await pending;
  assert.deepEqual(facts(), departureBefore); assert.equal(records.get(key), departureBytes);
  assert.equal(finished, 0); assert.equal(gate.departureAbort, null);
});

await check('actual departure retains one frozen transaction and identity across a failed save and retry', async () => {
  const fetching = new Promise<void>(resolve => { onModelRequests = resolve; });
  const pending = gate.prepareRiftDeparture(), worker = lastWorker();
  assert.equal(worker.request.input.kind, 'departure');
  assert(worker.request.input.generation.version === 3 && worker.request.input.generation.crystalView);
  // Hold generation until all five reads have started. Serial loading would stall.
  await Promise.race([fetching, pending]);
  onModelRequests = undefined;
  const worldId = worker.request.input.generation.profile.id;
  assert.deepEqual([...modelRequests].sort(), modelFiles.map(file => '/' + fieldFile(file, worldId)).sort());
  assert(!worker.terminated);
  assert.deepEqual(facts(), departureBefore, 'waiting consumes no gear or cycle');
  failWrites = true; worker.complete(); await pending;
  assert(saveManager.hasPendingSave()); assert(retry); assert.equal(finished, 0);
  const world = gate.preparedDepartureWorld;
  assert(world, 'failed write retains the already prepared scene for exact retry');
  const presentation = crystalPresentation(world.layout);
  assert.equal(records.get(key), departureBytes, 'failed setItem retains the old record');
  const runId = inventoryStore.getRun()!.id, cycle = gameState.getCycle(), workers = ControlledWorker.all.length;
  const history = inventoryStore.getRiftWorldHistory();
  assert.equal(history.visits.length, 1, 'beginRun stages the selected world exactly once');
  assert.deepEqual(history.visits[0], {
    worldId: worker.request.input.kind === 'departure' && worker.request.input.generation.version === 3
      ? worker.request.input.generation.package.id.slice('r100-'.length) : null,
    grade: worker.request.input.kind === 'departure' && worker.request.input.generation.version === 3
      ? worker.request.input.generation.package.grade : null,
  });
  gate.transitionToRift(); assert.equal(ControlledWorker.all.length, workers);
  assert.equal(inventoryStore.getRun()!.id, runId);
  failWrites = false; retry();
  assert.equal(finished, 1); assert.equal(inventoryStore.getRun()!.id, runId); assert.equal(gameState.getCycle(), cycle);
  assert.equal(saveManager.peekRiftDeparture()?.runId, runId);
  assert.deepEqual(inventoryStore.getRiftWorldHistory(), history, 'retry never appends a second history visit');
  assert.deepEqual((JSON.parse(records.get(key)!) as SaveDataV2).inventory.riftWorldHistory, history);
  assert.equal(crystalPresentation(world.layout), presentation, 'retry retains the same models until handoff');
  assert.equal(modelRequests.length, modelFiles.length, 'no second model fetch');
  discardPreparedR100Presentation(world);
  assert.throws(() => crystalPresentation(world.layout), /not prepared/);
});

// The following loads use the freshly committed departure. Hold just the
// equipped GLB, so a stuck cosmetic is distinguishable from a stuck world.
const { outfitAsset, outfitModelId } = await import('../../src/systems/outfit/catalog');
const { ModelSlot, warmOutfits } = await import('../../src/systems/outfit/assets');
const worn = outfitModelId(inventoryStore.getItem(inventoryStore.getEquipment().weaponId!)!);
const wornPath = '/' + outfitAsset(worn);
const coldWorld = restoreProceduralWorld(saveManager.peekRiftDeparture()!.identity)!;
const stalled = (signal: AbortSignal) => new Promise<Response>((_, reject) => {
  signal.addEventListener('abort', () => reject(signal.reason), { once: true });
});
await check('blur cancels a pending grip without changing the new trip or stranding its load lock', async () => {
  const saved = records.get(key), atStart = facts(), routeCount = routes.length;
  let request: AbortSignal | undefined;
  onOutfitRequest = signal => {
    request = signal;
    queueMicrotask(() => windowTarget.dispatchEvent(new Event('blur')));
    return stalled(signal);
  };
  assert.equal(await loadExpedition(host, undefined, undefined, options), 'cancelled');
  assert(request?.aborted);
  assert.deepEqual(outfitRequests.splice(0), [wornPath]);
  assert.equal(records.get(key), saved);
  assert.deepEqual(facts(), atStart);
  assert.equal(routes.length, routeCount);
  assert.throws(() => crystalPresentation(coldWorld.layout), /not prepared/);
});

for (const fault of ['stalled', 'missing']) await check(fault + ' grip cannot block the active trip or the next cold read', async () => {
  const saved = records.get(key);
  let request: AbortSignal | undefined;
  onOutfitRequest = signal => {
    request = signal;
    return fault === 'stalled' ? stalled(signal) : Promise.resolve(new Response(null, { status: 404 }));
  };
  assert.equal(await loadExpedition(host, undefined, undefined, options), 'entered');
  assert.equal(routes.at(-1)?.[0], 'RiftScene');
  assert.deepEqual(outfitRequests.splice(0), [wornPath]);
  if (fault === 'stalled') assert(request?.aborted);
  assert.equal(records.get(key), saved);
  discardPreparedR100Presentation(coldWorld);
});
onOutfitRequest = undefined;

await check('cold 3D handoff failure releases unconsumed models and preserves the departure', async () => {
  const saved = records.get(key), history = inventoryStore.getRiftWorldHistory();
  const world = restoreProceduralWorld(saveManager.peekRiftDeparture()!.identity)!;
  let reachedHandoff = false;
  const brokenHost = { events: new EventEmitter(), scene: { start() {
    assert(crystalPresentation(world.layout));
    reachedHandoff = true;
    throw new Error('Injected scene handoff failure');
  } } } as unknown as Phaser.Scene;
  assert.equal(await loadExpedition(brokenHost, undefined, undefined, options), 'failed');
  assert(reachedHandoff);
  assert.deepEqual(outfitRequests.splice(0), [wornPath], 'only the worn item is preloaded');
  assert.throws(() => crystalPresentation(world.layout), /not prepared/);
  assert.equal(records.get(key), saved);
  assert.deepEqual(inventoryStore.getRiftWorldHistory(), history);
});

await check('cancelling a warmup leaves a simultaneous viewer on the same request', async () => {
  let request: AbortSignal | undefined;
  let finish!: (response: Response) => void;
  onOutfitRequest = signal => {
    request = signal;
    return new Promise(resolve => { finish = resolve; });
  };
  const controller = new AbortController();
  const model = 'long_spear_d4';
  const waiting = warmOutfits([model, model], controller.signal);
  let mounted = false;
  const slot = new ModelSlot((_, base) => {
    assert.equal(base, 'long_spear');
    mounted = true;
    return () => { mounted = false; };
  });
  const selected = slot.set(model);
  controller.abort();
  const nextTurn = new Promise<boolean>(resolve => setImmediate(() => resolve(false)));
  assert(await Promise.race([waiting.then(() => true), nextTurn]), 'Cancellation must not wait for the model timeout');
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  assert(request && !request.aborted);
  assert.deepEqual(outfitRequests.splice(0), ['/' + outfitAsset(model)]);
  finish(new Response(readFileSync('public/' + outfitAsset(model))));
  await selected;
  assert(mounted);
  slot.clear();
  assert(!mounted);
  onOutfitRequest = undefined;
});

await check('closing the last viewer aborts its transfer and a late failure cannot evict the retry', async () => {
  const requests: AbortSignal[] = [];
  onOutfitRequest = signal => { requests.push(signal); return stalled(signal); };
  const slot = new ModelSlot(() => assert.fail('An abandoned transfer mounted'));
  const first = slot.set('head_brim_d3');
  slot.clear();
  const retry = slot.set('head_brim_d3');
  await first;
  assert(requests[0]?.aborted && !requests[1]?.aborted);
  const other = new ModelSlot(() => assert.fail('A shared abandoned transfer mounted'));
  const shared = other.set('head_brim_d3');
  slot.clear();
  assert.equal(requests.length, 2);
  assert(!requests[1]!.aborted);
  other.clear();
  assert(requests[1]!.aborted);
  await Promise.all([retry, shared]);
  assert.deepEqual(outfitRequests.splice(0), Array(2).fill('/outfit/head_brim_d3.glb'));
  onOutfitRequest = undefined;
});

await check('new game remains available after cancelling entry and does not fetch the previous outfit', () => {
  let entered = false;
  assert(beginNewExpedition(host, mode => { entered = mode === 'new'; }, true));
  assert(entered);
  assert.deepEqual(outfitRequests, []);
});

assert.equal(host.events.listenerCount('shutdown'), 0); assert.equal(host.events.listenerCount('destroy'), 0);
assert(ControlledWorker.all.every(worker => worker.terminated));
assert(SurfaceWorker.all.length > 0 && SurfaceWorker.all.every(worker => worker.terminated));
inventoryStore.setPersistence(null);
console.log(`Async entry: ${count} checks passed; actual persistence/session paths, adapted rendering and controlled delivery.`);
