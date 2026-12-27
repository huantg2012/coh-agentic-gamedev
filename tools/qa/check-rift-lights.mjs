import assert from 'node:assert/strict';
import * as T from 'three';
import { encounterLights } from '../../src/systems/crystal/encounter-lights.ts';
import { prepareEncounterShadows } from '../../src/systems/crystal/haze.ts';
import { watchLandmarks } from '../../src/systems/crystal/tide-relics.ts';

const eye = new T.Vector3();
function visibleLights(scene) {
  const lights = [];
  scene.traverseVisible((o) => {
    if (o.isPointLight && o.layers.isEnabled(0)) lights.push(o);
  });
  return lights;
}

const scene = new T.Scene();
const lamp = new T.PointLight(0xff8a17, 77, 100);
scene.add(lamp);
const empty = encounterLights(scene);
empty.update(eye);
assert.deepEqual(visibleLights(scene), [lamp]);
empty.dispose();

const beacon = new T.PointLight(0x80ffe6, 447, 86, 1.57);
const exit = new T.Group();
exit.name = 'exit';
exit.position.set(120, 0, -300);
exit.add(beacon);
scene.add(exit);
const solo = encounterLights(scene);
solo.update(eye);
assert.equal(visibleLights(scene).length, 2);
solo.dispose();
assert.deepEqual(visibleLights(scene), [lamp, beacon]);

const enemies = Array.from({ length: 30 }, (_, i) => {
  const actor = new T.Group(), head = new T.Group();
  const flash = new T.PointLight(0xff491c, 0, 48, 1.65);
  head.position.set(0, 1, 0);
  flash.position.set(0, 0, 1);
  actor.position.set(i + 1, 0, 0);
  actor.add(head);
  head.add(flash);
  scene.add(actor);
  return { actor, head, flash };
});
const pool = encounterLights(scene);
const active = () => {
  pool.update(eye);
  const submitted = visibleLights(scene);
  assert.equal(submitted.length, 5);
  assert.equal(lamp.intensity, 77);
  return submitted.filter((l) => l !== lamp && l.intensity > 0);
};
assert.equal(active().length, 1);
exit.visible = false;
for (const { actor, head, flash } of enemies) {
  actor.rotation.y = -.71;
  flash.intensity = 57;
  const [light] = active();
  assert(light.position.distanceTo(flash.getWorldPosition(new T.Vector3())) < 1e-6);
  assert(light.color.equals(flash.color));
  for (const k of ['intensity', 'distance', 'decay']) assert.equal(light[k], flash[k]);
  for (const parent of [actor, head, flash]) {
    parent.visible = false;
    assert.equal(active().length, 0);
    parent.visible = true;
  }
  actor.removeFromParent();
  assert.equal(active().length, 0);
  scene.add(actor);
  actor.rotation.y = 0;
  flash.intensity = 0;
  assert.equal(active().length, 0);
}
for (const { flash } of enemies) flash.intensity = 57;
const selected = () => active().map((l) => l.position.x).sort((a, b) => a - b);
assert.deepEqual(selected(), [1, 2, 3, 4]);
exit.visible = true;
assert.deepEqual(selected(), [1, 2, 3, 120]);
eye.x = 31;
assert.deepEqual(selected(), [28, 29, 30, 120]);
pool.dispose();
pool.dispose();
assert.equal(visibleLights(scene).length, 32);
assert(enemies.every(({ flash }) => flash.layers.mask === 1 && flash.intensity === 57));

// Hidden patrols still need their shader variants prepared. Match the
// light layout, keep the original materials and prepare one of each kind.
const sun = new T.DirectionalLight();
sun.castShadow = true;
const group = new T.Group();
group.visible = false;
const depthWorld = new T.Scene();
depthWorld.add(sun, group);
const geo = new T.BoxGeometry();
const surface = new T.MeshStandardMaterial();
const actors = Array.from({ length: 30 }, () => new T.SkinnedMesh(geo, surface));
const debris = new T.InstancedMesh(geo, surface, 1);
debris.setColorAt(0, new T.Color(0xffffff));
group.add(...actors, debris);
for (const object of group.children) object.castShadow = true;
const materials = new Set();
const shadows = prepareEncounterShadows({
  compile(variants, _, target) {
    assert.equal(variants.children.length, 2);
    assert(target.children.some((o) => o !== sun && o.isDirectionalLight && o.castShadow));
    assert(variants.children.some((o) => o.isInstancedMesh && o.instanceColor === debris.instanceColor));
    assert(variants.children.some((o) => o.isSkinnedMesh && o.geometry === geo));
    for (const caster of variants.children) materials.add(caster.material);
  },
  async compileAsync(variants) {
    assert.equal(variants.children.length, 1);
    const material = variants.children[0].material;
    assert(material.map && material.map !== surface.map);
    materials.add(material);
  },
}, depthWorld, new T.Camera());
assert.equal(materials.size, 2);
assert(group.children.every((o) => o.material === surface && o.parent === group));
assert(!group.visible);
surface.map = new T.Texture();
for (const morphs of [0, 1, 1, 3, 0]) {
  const item = new T.Group();
  const shape = geo.clone();
  if (morphs) shape.morphAttributes.position = Array(morphs).fill(geo.attributes.position);
  const copy = new T.Mesh(shape, surface);
  copy.castShadow = true;
  item.add(copy);
  await shadows.prepareDrop(item);
}
assert.equal(materials.size, 5);
let released = 0;
materials.forEach((m) => m.addEventListener('dispose', () => released++));
shadows.dispose();
shadows.dispose();
assert.equal(released, 5);

// A model belongs to one inventory ID for the whole time it remains on
// the ground. An unrelated pickup must not restart compilation or reveal
// the old contents of a hidden slot when the presentation array compacts.
const markers = [];
const update = watchLandmarks(scene, [], { update() {} }, () => {
  const drop = {
    root: new T.Group(), requests: 0, releases: 0, owner: null,
    prepare(fn) { this.prepareModel = fn; },
    place(item, _time, offset) {
      assert(this.owner === null || this.owner === item.id, 'Reassigned without releasing a model');
      this.owner = item.id;
      this.offset = offset;
      this.requests++;
      this.root.visible = item.visibility > 0;
    },
    release() { this.owner = null; this.releases++; },
    reveal() { this.root.visible = false; },
  };
  markers.push(drop);
  return drop;
});
const compile = async () => {};
update.prepareDrops(compile);
const frame = { exit: { position: { x: 0, y: 0 } }, groundItems: [] };
const tick = () => update(frame, 1, () => 0);
tick();
tick();
assert.equal(markers.length, 1);
assert(!markers[0].root.visible && !markers[0].requests && !markers[0].releases);
const item = (id, visibility = 1) => ({ id, visibility, position: { x: 1, y: 0 } });
frame.groundItems.push(item('a'), item('b'), item('c'));
tick();
assert.equal(markers.length, 3);
assert(markers.every((m) => m.root.visible && m.requests === 1 && m.prepareModel === compile));
assert.deepEqual(markers.map(m => m.offset), [0, 1, 2]);
// The scene reuses the same presentation objects, overwriting their IDs.
// Remove A while B is behind a wall and C is preparing its model.
Object.assign(frame.groundItems[0], item('b', 0));
Object.assign(frame.groundItems[1], item('c'));
frame.groundItems.length = 2;
tick();
tick();
assert.deepEqual(markers.map(m => m.releases), [1, 0, 0]);
assert.deepEqual(markers.map(m => m.owner), [null, 'b', 'c']);
assert.deepEqual(markers.map(m => m.root.visible), [false, false, true]);
assert.equal(markers[2].offset, 1);
// Reorder with no count change, then replace just C. D takes the spare
// slot. The two survivors keep their slots even as their display offsets move.
frame.groundItems[0].visibility = 1;
frame.groundItems.reverse();
tick();
assert.deepEqual(markers.map(m => m.owner), [null, 'b', 'c']);
assert(markers[1].root.visible && markers[1].offset === 1 && markers[2].offset === 0);
frame.groundItems.push(item('d'));
tick();
assert.equal(markers.length, 3);
assert.deepEqual(markers.map(m => m.owner), ['d', 'b', 'c']);
frame.groundItems[0] = item('e');
tick();
assert.equal(markers.length, 3);
assert.deepEqual(markers.map(m => m.owner), ['d', 'b', 'e']);
assert.deepEqual(markers.map(m => m.releases), [1, 0, 1]);
frame.groundItems.pop();
tick();
assert.deepEqual(markers.map(m => m.releases), [2, 0, 1]);
update.dispose();
update.dispose();
assert.deepEqual(markers.map(m => m.releases), [2, 1, 2]);
console.log('Rift light budget, occlusion, transforms, shadow layouts, disposal and marker reuse passed.');
