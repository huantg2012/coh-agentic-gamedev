// node --import tsx tools/qa/check-outfit-mantle.mjs
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bindApparel } from '../../src/systems/outfit/bind.ts';

globalThis.self ??= globalThis;
const loader = new GLTFLoader().register(parser => {
  parser.loadMaterial = async i => new MeshBasicMaterial({ name: parser.json.materials[i].name });
  return { name: 'geometry-only' };
});
async function model(path) {
  const bytes = await readFile('public/' + path);
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
}

const keeper = clone(await model('haven/keeper-v3.glb'));
const body = keeper.getObjectsByProperty('isSkinnedMesh', true);
const surfaces = Object.fromEntries(body.map(mesh => [mesh.material.name, mesh]));
const original = body.map(mesh => mesh.geometry);
// Independently identify every vertex influenced by an arm, including minor
// weights. Compare the surviving indices, so an equal-size hole elsewhere fails.
function withoutMantle(mesh, triangles) {
  const { index, attributes: { skinIndex, skinWeight } } = mesh.geometry;
  const arm = mesh.skeleton.bones.map(bone => /^upper_arm[LR]$/.test(bone.name));
  const keep = index.array.filter(v => {
    for (let i = 0; i < 4; i++)
      if (skinWeight.getComponent(v, i) > 0 && arm[skinIndex.getComponent(v, i)]) return false;
    return true;
  });
  assert.equal(index.count - keep.length, triangles * 3, mesh.material.name);
  return keep;
}
assert.equal(withoutMantle(surfaces.stitch, 376).length, 0);
const { thread, rubber } = surfaces;
const belt = await model('outfit/waist_belt.glb'), boots = await model('outfit/foot_boot.glb');
const coats = (await readdir('public/outfit')).filter(name => /^coat_.*\.glb$/.test(name));
assert.ok(coats.length);
for (const [i, file] of coats.entries()) {
  const coat = await model('outfit/' + file);
  const wearOther = () => [bindApparel(keeper, belt, 'waist'), bindApparel(keeper, boots, 'foot')];
  const others = i % 2 ? wearOther() : [];
  const before = [thread.geometry.index.array, rubber.geometry.index.array];
  const expected = [withoutMantle(thread, 228), withoutMantle(rubber, 206)];
  const remove = bindApparel(keeper, coat, 'coat');
  for (const key of ['cape', 'rust', 'stitch']) assert.equal(surfaces[key].visible, false, file);
  assert.ok(thread.visible && rubber.visible);
  assert.deepEqual([thread.geometry.index.array, rubber.geometry.index.array], expected, file);
  if (!others.length) {
    wearOther().forEach(undo => undo());
    assert.deepEqual([thread.geometry.index.array, rubber.geometry.index.array], expected, file);
  }
  remove();
  assert.deepEqual([thread.geometry.index.array, rubber.geometry.index.array], before, file);
  others.forEach(undo => undo());
  body.forEach((mesh, j) => {
    assert.equal(mesh.geometry, original[j], file);
    assert.equal(mesh.visible, true, file);
  });
}
console.log(coats.length + ' 件外衣通过披肩缝线、腰带和鞋靴交叉穿脱检查。');
