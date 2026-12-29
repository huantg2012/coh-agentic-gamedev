// Run with node tools/qa/check-rift-afterimage.mjs. Load the real rig and
// attachments in memory, without a browser, network listener or saved game.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { WebGLMorphtargets } from 'three/src/renderers/webgl/WebGLMorphtargets.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false, resolve: { alias: { '@': resolve('src') } },
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
globalThis.self ??= globalThis;
const original = GLTFLoader.prototype.parseAsync;
const loads = [];
globalThis.fetch = async path => {
  if (path.startsWith('/outfit/')) loads.push(path.slice('/outfit/'.length, -4));
  return new Response(await readFile('public' + path));
};
GLTFLoader.prototype.parseAsync = function (...args) {
  this.register(parser => {
    parser.loadMaterial = async i => new T.MeshBasicMaterial({ name: parser.json.materials[i].name });
    return { name: 'geometry-only' };
  });
  return original.apply(this, args);
};

try {
  const { prepareKeeper, keeperMotionSource } = await vite.ssrLoadModule('/src/systems/haven/keeper-model.ts');
  const { FieldPowers } = await vite.ssrLoadModule('/src/systems/outfit/field-powers.ts');
  const { ModelSlot, releaseUnusedOutfitResources, warmOutfits } = await vite.ssrLoadModule('/src/systems/outfit/assets.ts');
  const { inventoryStore: store } = await vite.ssrLoadModule('/src/systems/inventory-store.ts');
  const { readWornModels } = await vite.ssrLoadModule('/src/systems/outfit/dressing.ts');
  await prepareKeeper();
  const scene = new T.Scene();
  const view = new FieldPowers(scene, () => 1);
  const find = () => scene.getObjectByName('留影');
  view.prepare(readWornModels());
  assert(!find());
  const model = 'silver_back_hand_mirror';
  for (const id of [model, 'crowbar', 'head_steel', 'waist_sash', 'leg_cargo'])
    assert(store.grantForDebug({ id, rank: 0, quantity: 1, dest: 'equip' }).ok);
  const tool = store.getEquipment().toolIds[0];
  assert(store.prepareTool(tool, 0, 'shield').ok);
  view.prepare(readWornModels());
  assert(!find(), 'A broken seal has no decoy');
  assert(store.prepareTool(tool, 0).ok);
  const effect = { id: 'first', model, family: 'image_lure', point: { x: 30, y: 40 },
    durationMs: 5000, remainingMs: 3600 };
  const frame = { player: { position: { x: 0, y: 0 }, facing: .7 }, tools: { powers: [] } };
  view.prepare(readWornModels());
  const actor = find();
  assert(actor && !actor.visible);
  const body = actor.getObjectByProperty('isSkinnedMesh', true);
  assert(actor.children.some(n => n.isMesh && !n.isSkinnedMesh && n.material === body.material));
  const samples = actor.children.filter(n => n.isMesh && !n.geometry.attributes.position.count);
  assert.deepEqual(samples.map(n => n.geometry.morphAttributes.position?.length ?? 0), [0, 1, 3]);
  let dropped = 0;
  for (const mesh of samples) {
    assert(!mesh.visible && mesh.material === body.material);
    if (mesh.isSkinnedMesh) assert.equal(mesh.skeleton, body.skeleton);
    mesh.geometry.addEventListener('dispose', () => dropped++);
  }
  let released = 0;
  body.material.addEventListener('dispose', () => released++);
  view.update(frame);
  assert(!find());
  assert.equal(dropped, 3);
  const requests = [...loads];
  await warmOutfits(requests, new AbortController().signal);
  assert.deepEqual(loads, requests, 'A second consumer must reuse the pending models');
  await new Promise(resolve => setImmediate(resolve));
  assert(actor.getObjectByName('Worn-head') && actor.getObjectByName('crowbar'));
  const detach = view.primeAfterimage();
  assert(detach && actor.visible && !body.material.depthWrite);
  assert.equal(body.material.uniforms.alpha.value, 0);
  detach();
  assert(!find() && !actor.visible && !view.primeAfterimage());
  actor.traverse(node => {
    if (node.isMesh) assert(!node.castShadow && node.material === body.material);
  });
  frame.tools.powers.push(effect);
  view.update(frame);
  assert(find() === actor && actor.visible);
  assert(actor.getObjectByProperty('isLight', true), 'Exercise the real lamp in the keeper GLB');
  actor.traverseVisible(node => assert(!node.isLight, 'A decoy must never change the world light count'));
  assert(Math.abs(body.material.uniforms.age.value - 1.4) < 1e-8);
  assert.deepEqual(actor.position.toArray(), [30, 0, 40]);
  frame.player.facing = -.9;
  view.update(frame);
  assert.equal(actor.rotation.y, Math.PI / 2 - .7);
  frame.tools.powers = [];
  view.update(frame);
  assert(!find() && !actor.visible && released === 0);
  assert(store.prepareApparel('head', null).ok && store.prepareTool(null, 0).ok);
  frame.tools.powers.push({ ...effect, id: 'last', remainingMs: 4700 });
  view.update(frame);
  assert(find() === actor && actor.visible && !actor.getObjectByName('Worn-head'));
  assert.equal(actor.rotation.y, Math.PI / 2 + .9);
  assert.equal(body.material.uniforms.age.value, .3);
  frame.tools.powers = [];
  view.update(frame);
  assert(!find() && released === 1);
  // On resume, the last committed lure can still be active with no item left.
  view.prepare(readWornModels(), [], true);
  assert(find() && !find().visible);
  view.dispose();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(scene.children.length, 0);

  // The final durability point can remove the inventory item at contact.
  // Both a live swing and a resume must still cast the near hand's weapon.
  const { Hands } = await vite.ssrLoadModule('/src/systems/crystal/equipment.ts');
  const { keeperShadow } = await vite.ssrLoadModule('/src/systems/crystal/keeper-shadow.ts');
  const { createPresentationFrame } = await vite.ssrLoadModule('/src/dev/spatial-study/stage/bridge.ts');
  const { poseAt } = await vite.ssrLoadModule('/src/systems/arsenal/choreography.ts');
  const { describe } = await vite.ssrLoadModule('/src/systems/arsenal/describe.ts');
  const bank = new Map();
  for (const key of ['crystal/arms.glb', 'crystal/lantern.glb']) {
    const bytes = await readFile('public/' + key);
    const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    bank.set(key, { root: gltf.scene, clips: gltf.animations });
  }
  assert(store.grantForDebug({ id: 'long_spear', rank: 3, quantity: 1, dest: 'equip' }).ok);
  const weapon = store.getItem(store.getEquipment().weaponId).weapon;
  const plan = { ...describe(weapon).a, start: { weapon } };
  assert.equal(readWornModels().weapon, 'long_spear_d4');
  for (const resumed of [false, true]) {
    assert.equal(readWornModels().weapon, resumed ? null : 'long_spear_d4');
    const hands = new Hands(bank, { ...readWornModels(), weapon: 'long_spear_d4' });
    const shadow = keeperShadow(scene, hands, new T.Frustum());
    await hands.ready;
    const grip = scene.getObjectByName('keeper-shadow-grip');
    const near = hands.scene.getObjectByName('long_spear');
    const cast = grip.getObjectByName('long_spear');
    assert(near && cast);
    assert.equal(cast.getObjectByProperty('isMesh', true).geometry, near.getObjectByProperty('isMesh', true).geometry);
    const live = createPresentationFrame();
    live.player.melee = true;
    live.player.weaponDefinitionId = 'long_spear';
    live.player.attack = poseAt(plan, plan.contact + 1);
    if (!resumed) assert(store.prepareWeapon(null).ok);
    hands.update(live, 0, 0);
    shadow.update(live);
    assert(grip.visible && grip.getObjectByName('long_spear') === cast);
    live.player.weaponDefinitionId = null;
    live.player.attack = createPresentationFrame().player.attack;
    hands.update(live, 0, 0);
    shadow.update(live);
    assert(!hands.scene.getObjectByName('long_spear') && !grip.getObjectByName('long_spear'));
    shadow.dispose();
    hands.disposeKit();
    hands.scene.environment.dispose();
    assert.equal(scene.children.length, 0);
  }
  assert.equal(loads.filter(id => id === 'long_spear_d4').length, 1);
  assert(!loads.includes('long_spear'));
  // Renderer-specific morph textures must not survive every trip. Two live
  // viewers can, however, share the same decoded template.
  let releases = 0, geometry;
  const lease = () => new ModelSlot(source => {
    const mesh = source.getObjectByProperty('isSkinnedMesh', true);
    if (geometry) assert.equal(mesh.geometry, geometry);
    else {
      geometry = mesh.geometry;
      geometry.addEventListener('dispose', () => releases++);
    }
    return () => {};
  });
  const a = lease(), b = lease();
  await Promise.all([a.set('leg_cargo'), b.set('leg_cargo')]);
  assert(geometry?.attributes.position.count);
  // Keep the haven's garment lease across three new preview contexts.
  // Three attaches morph cleanup to the geometry, not to the renderer.
  const { poseKeeper } = await vite.ssrLoadModule('/src/systems/arsenal/display.ts');
  const keeper = keeperMotionSource();
  const live = keeper.scene.getObjectByProperty('isSkinnedMesh', true);
  const texture = live.material.map = new T.Texture();
  const listeners = value => value._listeners?.dispose?.length ?? 0;
  const baseline = [live.geometry, live.material, texture, geometry].map(listeners);
  for (let i = 0; i < 3; i++) {
    const stage = poseKeeper(clone(keeper.scene), keeper.animations, true);
    await stage.appearance.set({ leg: 'leg_cargo', weapon: 'crowbar', tools: [] });
    const preview = stage.model.getObjectByProperty('isSkinnedMesh', true);
    assert.notEqual(preview.geometry, live.geometry);
    assert.equal(preview.geometry.attributes.position, live.geometry.attributes.position);
    assert.notEqual(preview.material, live.material);
    assert.notEqual(preview.material.map, texture);
    assert.equal(preview.material.map.image, texture.image);
    let mapsReleased = 0;
    preview.material.map.addEventListener('dispose', () => mapsReleased++);
    const morph = WebGLMorphtargets({}, { maxTextureSize: 16384 }, {});
    const garment = stage.model.getObjectByName('Worn-leg');
    const meshes = garment.getObjectsByProperty('isSkinnedMesh', true);
    assert.notEqual(meshes[0].geometry, geometry);
    const attached = new Set(), freed = new Set();
    const uniforms = { setValue(_, key, value) {
      if (key !== 'morphTargetsTexture') return;
      attached.add(value);
      value.addEventListener('dispose', () => freed.add(value));
    } };
    for (const mesh of meshes) morph.update(mesh, mesh.geometry, { getUniforms: () => uniforms });
    assert(attached.size > 0);
    stage.dispose();
    releaseUnusedOutfitResources();
    assert.equal(mapsReleased, 1);
    assert.equal(freed.size, attached.size);
    assert.equal(releases, 0, 'Preview released the still-worn garment');
    assert.deepEqual([live.geometry, live.material, texture, geometry].map(listeners), baseline);
  }
  texture.dispose();
  live.material.map = null;
  a.clear();
  releaseUnusedOutfitResources();
  assert.equal(releases, 0);
  b.clear();
  releaseUnusedOutfitResources();
  releaseUnusedOutfitResources();
  assert.equal(releases, 1);
  await a.set('leg_cargo');
  a.clear();
  releaseUnusedOutfitResources();
  assert.equal(releases, 2);
  console.log('Afterimage prewarm, reuse, outfit swap, last charge, live and resumed weapon shadows, three fitting contexts and disposal passed.');
} finally {
  await vite.close();
}
