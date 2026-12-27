/** Sample the published keeper after the same idle accents as the workshop.
 * Mesh positions are measured in metres, with the soles on Y = 0. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { armor, slots } from '../../src/generated/arsenal-data.ts';
import { keeperAccents, studioBeat } from '../../src/systems/haven/keeper-motion.ts';
import { bindApparel } from '../../src/systems/outfit/bind.ts';
import { proportions } from './proportions.mjs';

globalThis.self ??= globalThis;
const loader = new GLTFLoader().register((parser) => {
  parser.loadMaterial = async (i) => new T.MeshBasicMaterial({ name: parser.json.materials[i].name });
  return { name: 'geometry-only' };
});
async function load(file) {
  const bytes = await readFile(new URL('../../' + file, import.meta.url));
  return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
}

const { scene, animations } = await load('public/haven/keeper-v3.glb');
const before = proportions(await load('docs/art/workshop/keeper-review-02/keeper.glb'));
const after = proportions({ scene, animations });
console.log('Standing profile, mm except percentages · 02 / current');
for (const [key, value] of Object.entries(after)) console.log(key, before[key].toFixed(1), value.toFixed(1));
for (const side of ['L', 'R']) {
  assert.ok(after['ankleToCalfPct' + side] < 64, 'ankle should taper below the trouser');
  assert.ok(after['strap' + side] < after['sole' + side] * 0.84, 'strap obscures the instep');
  assert.ok(after['ankleDepth' + side] > after['ankle' + side], 'flattened boot shaft');
}
const skins = scene.getObjectsByProperty('isSkinnedMesh', true);
const skeleton = skins[0].skeleton;
const baseline = await load('docs/art/workshop/keeper-review-01/keeper.glb');
const original = baseline.scene.getObjectByProperty('isSkinnedMesh', true).skeleton;
assert.deepEqual(
  skeleton.bones.map((b) => b.name),
  original.bones.map((b) => b.name),
);
assert.deepEqual(skeleton.boneInverses, original.boneInverses);
const bone = (name) => scene.getObjectByName(name).getWorldPosition(new T.Vector3());
function points(name) {
  const mesh = skins.find((m) => m.material.name === name);
  const p = new T.Vector3(),
    result = [];
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
    result.push(p.clone());
  }
  return result;
}
const clip = T.AnimationClip.findByName(animations, '持灯待机');
const mixer = new T.AnimationMixer(scene);
const action = mixer.clipAction(clip).play();
action.paused = true;
action.setLoop(T.LoopOnce, 0);
action.clampWhenFinished = true;
const layer = keeperAccents(scene);
const pelvis = [];
const elbows = [];
const armReach = { L: [], R: [] };
let bend = 0,
  shoulderTilt = 0;
for (let i = 0; i <= 156; i++) {
  layer.restore();
  const phase = i / 156;
  action.time = clip.duration * phase;
  mixer.update(0);
  layer.pose(studioBeat(clip.name, phase));
  scene.updateMatrixWorld(true);
  pelvis.push(bone('pelvis').y);
  elbows.push(bone('forearmL').x - bone('forearmR').x);
  shoulderTilt = Math.max(shoulderTilt, Math.abs(bone('upper_armL').y - bone('upper_armR').y));
  for (const side of ['R', 'L']) {
    const upper = bone('forearm' + side).sub(bone('upper_arm' + side));
    armReach[side].push(Math.abs(upper.x) / upper.length());
    const a = bone('thigh' + side),
      b = bone('shin' + side),
      c = bone('foot' + side);
    bend = Math.max(bend, T.MathUtils.radToDeg(b.clone().sub(a).angleTo(c.sub(b))));
  }
  if (i % 13 !== 0) continue;
  const coat = points('cloth'),
    cape = points('cape');
  const hem = Math.min(...coat.map((p) => p.y));
  const height = Math.max(...coat.map((p) => p.y));
  const front = Math.min(...cape.filter((p) => Math.abs(p.x) < 0.1 && p.z > 0).map((p) => p.y));
  const lift = [1, -1].map((s) => {
    const outer = Math.max(...cape.map((p) => s * p.x));
    return Math.min(...cape.filter((p) => s * p.x > outer - 0.012).map((p) => p.y)) - front;
  });
  const span = (joint) => Math.abs(bone(joint + 'L').x - bone(joint + 'R').x);
  if (!i)
    console.log('Front, mm', {
      height: height * 1000,
      hem: hem * 1000,
      edgeRise: lift.map((x) => x * 1000),
      ankles: span('foot') * 1000,
      elbows: span('forearm') * 1000,
    });
  assert.ok(hem / height > 0.28 && hem / height < 0.32, 'coat should still cover the upper leg and free the knee');
  assert.ok(
    lift.every((x) => x > 0.06),
    'mantle points should stand above the split front',
  );
  assert.ok(span('foot') > 0.29, 'standing feet too close');
}
// Keep the upper arms near the ribs through the entire breath, even when
// the lamp swings. The grip itself needs more space than the elbow.
console.log('Elbows, mm', Math.min(...elbows) * 1000, Math.max(...elbows) * 1000);
assert.ok(Math.min(...elbows) > 0.46 && Math.max(...elbows) < 0.56);
for (const side of ['L', 'R']) {
  const peak = T.MathUtils.radToDeg(Math.asin(Math.max(...armReach[side])));
  console.log(side, 'upper arm, peak angle out of sagittal plane', peak);
  assert.ok(peak < 21, 'upper arm flared at rest');
}
const bounce = Math.max(...pelvis) - Math.min(...pelvis);
console.log('Standing, 157 samples', { bend, shoulderTiltMm: shoulderTilt * 1000, bounceMm: bounce * 1000 });
assert.ok(bend < 20 && shoulderTilt < 0.02 && bounce < 0.006);
layer.restore();
mixer.stopAllAction();
const initial = skins.map((m) => [m.geometry, m.visible]);
for (const piece of armor) {
  const { scene: garment } = await load('public/outfit/' + piece.id + '.glb');
  const unbind = bindApparel(scene, garment, slots[piece.slot]);
  const worn = scene.getObjectByName('Worn-' + slots[piece.slot]);
  assert.ok(worn.children.length && worn.children.every((m) => m.skeleton === skeleton), piece.id);
  unbind();
  skins.forEach((m, i) => {
    assert.equal(m.geometry, initial[i][0], piece.id);
    assert.equal(m.visible, initial[i][1], piece.id);
  });
}
console.log('PASS retained rest skeleton and equip/remove for ' + armor.length + ' armor pieces.');
