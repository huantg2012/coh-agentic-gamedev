/** Structural and motion checks for the exact GLB consumed by Three. Run from the repo root. */
import { strict as assert } from 'node:assert';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

if(!process.argv[2])throw new Error('Supply the Blender export directory');
const out = resolve(process.argv[2]);
function container(stage) {
  const buffer = readFileSync(resolve(out, stage + '.glb'));
  assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
  assert.equal(buffer.readUInt32LE(4), 2);
  assert.equal(buffer.readUInt32LE(8), buffer.length);
  const json = JSON.parse(buffer.toString('utf8', 20, 20 + buffer.readUInt32LE(12)));
  assert.equal(json.scenes.length, 1);
  assert.equal(new Set(json.nodes.map((n) => n.name)).size, json.nodes.length);
  assert(json.buffers.every((b) => !b.uri));
  return { json, buffer };
}

const stages = ['body', 'rig', 'cloth', 'gear'];
const shapes = [];
for (const stage of stages) {
  const { json } = container(stage);
  assert.equal(json.meshes.length, 1);
  assert.equal(!!json.skins, stage !== 'body');
  assert.equal(!!json.animations, false);
  assert.equal(json.materials[0].name, 'BearerClay');
  const shape = json.meshes[0].primitives.reduce((sum, p) => sum + json.accessors[p.indices].count / 3, 0);
  shapes.push(shape);
}
assert(shapes[0] === shapes[1] && shapes[2] > shapes[1] && shapes[3] > shapes[2]);
assert(statSync(resolve(out, 'final.blend')).size > 1e6);
console.log('Process meshes', shapes);

const { json, buffer } = container('final');
assert.equal(json.meshes.length, 4);
assert.equal(json.images.length, 27);
for (const image of json.images) {
  assert(image.bufferView !== undefined && !image.uri);
  const view = json.bufferViews[image.bufferView];
  assert(view.byteLength > 1024);
}
for (const key of ['Skin', 'Helm', 'Skirt', 'Copper', 'Tank', 'Lens', 'Rope', 'Inlay']) {
  const material = json.materials.find((m) => m.name === 'Bearer' + key);
  assert(material.normalTexture);
  assert(material.pbrMetallicRoughness.baseColorTexture);
  assert(material.pbrMetallicRoughness.metallicRoughnessTexture);
}
const stagesByName = Object.fromEntries(json.nodes.map((node) => [node.name, node]));
for (const name of ['BearerBody', 'CrystalLow', 'CrystalMedium', 'CrystalSevere']) {
  const n = stagesByName[name];
  assert(n.skin != null && n.mesh != null);
  if (name.startsWith('Crystal')) {
    assert(!n.children?.length);
    assert.equal(n.extras.crystalCount, { CrystalLow: 2, CrystalMedium: 4, CrystalSevere: 17 }[name]);
  }
}
// The command-line test samples skinned geometry, not pixels. Real embedded image decode,
// tangents, shaders, materials and rendering are checked separately by plates.mjs.
globalThis.self = globalThis;
globalThis.createImageBitmap = async (blob) => ({ width: 1, height: 1, close() {}, bytes: blob.size });
const file = await new GLTFLoader().parseAsync(
  buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  '',
);
const model = clone(file.scene);
model.updateMatrixWorld(true);
const boneList = [],
  meshes = [];
model.traverse((o) => {
  if (o.isBone) boneList.push(o);
  if (!o.isMesh) return;
  meshes.push(o);
  assert(o.isSkinnedMesh);
  assert(o.skeleton.bones.every((b) => b && b !== file.scene.getObjectByName(b.name)));
  assert(o.geometry.attributes.color);
  const { position, skinIndex, skinWeight } = o.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    let sum = 0;
    for (let j = 0; j < 4; j++) {
      const w = skinWeight.getComponent(i, j);
      const g = skinIndex.getComponent(i, j);
      assert(g >= 0 && g < o.skeleton.bones.length);
      sum += w;
    }
    assert(Math.abs(sum - 1) < 0.00001);
  }
});
for (const name of [
  'Mask',
  'Eye',
  'FootL',
  'FootR',
  'Drum',
  'Wake',
  'Index3R',
  'BeltTail',
  'ForeL',
  'ApronL',
  'EdgeTrainR',
]) {
  assert(model.getObjectByName(name)?.isBone, name);
}
assert.equal(model.getObjectByName('Eye').parent.name, 'Mask');
const luminous = meshes.find((m) => m.material.name === 'BearerLumen');
assert(luminous?.material.emissiveIntensity > 1);
assert.deepEqual(file.animations.map((a) => a.name).sort(), ['Idle', 'Recover', 'Strike', 'Walk', 'Windup']);
const point = new T.Vector3();
const raw = new T.Vector3();
const heels = [],
  low = [];
function vertex(mesh, i) {
  return mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
}
for (const mesh of meshes) {
  const attr = mesh.geometry.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    raw.fromBufferAttribute(attr, i);
    if (raw.y < 0.47) low.push([mesh, i]);
    if (raw.y < 0.03 && ['BearerSkin', 'BearerNail'].includes(mesh.material.name))
      heels.push([mesh, i, raw.x > 0 ? 0 : 1]);
  }
}
assert(heels.length > 200);
let prior = 0;
for (const grade of ['Low', 'Medium', 'Severe']) {
  let y = -Infinity,
    triangles = 0,
    draws = 0;
  const selected = model.getObjectByName('Crystal' + grade);
  assert(selected.isSkinnedMesh);
  for (const mesh of meshes) {
    if (mesh.material.name === 'BearerInlay' && selected !== mesh) continue;
    draws++;
    triangles += mesh.geometry.index.count / 3;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      y = Math.max(y, vertex(mesh, i).y);
    }
  }
  assert(y > prior && y >= 2.135 && y <= 2.466, grade + ' height ' + y);
  assert(draws >= 10 && draws <= 30);
  prior = y;
  console.log(grade, { height: y, triangles, draws });
}
function matrices() {
  return boneList.flatMap((b) => b.matrixWorld.elements);
}
const ends = {};
let floorError = 0,
  travelError = 0;
let contactSamples = 0;
const support = 0.5555555555555556;
const expectedDistance = 0.69632;
for (const clip of file.animations) {
  const mixer = new T.AnimationMixer(model);
  const action = mixer.clipAction(clip);
  action.setLoop(T.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const count = Math.round(clip.duration * 60);
  if (clip.name === 'Walk') assert(Math.abs(clip.duration - 1.2) < 1e-5);
  const planted = [[], []];
  let worst = 0;
  for (let frame = 0; frame <= count; frame++) {
    const t = frame / count;
    mixer.setTime(t * clip.duration);
    model.updateMatrixWorld(true);
    if (frame === 0) ends[clip.name + '0'] = matrices();
    if (frame === count) ends[clip.name + '1'] = matrices();
    const contact = [Infinity, Infinity];
    for (const [mesh, i] of low) {
      const y = vertex(mesh, i).y;
      assert(Number.isFinite(y));
      worst = Math.min(y, worst);
    }
    for (const [mesh, i, index] of heels) {
      const y = vertex(mesh, i).y;
      contact[index] = Math.min(y, contact[index]);
    }
    for (let side = 0; side < 2; side++) {
      const phase = (t + side * 0.5) % 1;
      const swing = clip.name === 'Walk' && phase > support + 1e-6;
      if (swing) continue;
      contactSamples++;
      floorError = Math.max(floorError, Math.abs(contact[side]));
      if (clip.name === 'Walk') {
        const foot = model.getObjectByName(side ? 'FootR' : 'FootL');
        const z = foot.getWorldPosition(point).z;
        planted[side].push(z + phase * expectedDistance);
      }
    }
  }
  if (clip.name === 'Walk') {
    for (const samples of planted) travelError = Math.max(travelError, Math.max(...samples) - Math.min(...samples));
  }
  console.log(clip.name, { duration: clip.duration, count, worst });
  assert(worst > -0.0011, clip.name + ' sinking ' + worst);
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
}
assert(floorError < 0.00065, 'plant error ' + floorError);
assert(travelError < 0.00065, 'stance slip ' + travelError);
let mismatch = 0;
for (const [a, b] of [
  ['Idle0', 'Idle1'],
  ['Walk0', 'Walk1'],
  ['Idle0', 'Windup0'],
  ['Windup1', 'Strike0'],
  ['Strike1', 'Recover0'],
  ['Recover1', 'Idle0'],
]) {
  const error = Math.max(...ends[a].map((v, i) => Math.abs(v - ends[b][i])));
  assert(error < 0.000025, a + ' to ' + b + ' ' + error);
  mismatch = Math.max(mismatch, error);
}
console.log('PASS', { bones: boneList.length, contactSamples, floorError, travelError, mismatch });
