// node --import tsx tools/arsenal/practice-contact.mjs
import assert from 'node:assert/strict';
import { Object3D, Raycaster, Vector3 } from 'three';
import { fieldContact, practiceContact } from '../../src/dev/weapon-motion/practice-contact.ts';
import { combos } from '../../src/generated/arsenal-data.ts';
import { catalog } from '../../src/systems/arsenal/catalog.ts';
import { describe, trial } from '../../src/systems/arsenal/describe.ts';
import { strikePad } from '../../src/dev/showroom/strike-pad.ts';
import { handScale } from '../../src/systems/crystal/gear-hand.ts';

const pad = strikePad();
pad.alignThrusts(new Vector3(0, 2.06, 0));
const contact = practiceContact(pad.root);
pad.root.scale.setScalar(1 / handScale);
pad.root.position.y = 1.6 - 2.06 / handScale;
const front = (x, y, z = 1) => new Vector3(x, y, z);
const head = front(0, 1.6), centre = front(0, 1.6, 0);
assert.equal(contact(head, centre).part, '头部');
assert.equal(contact(centre, centre).t, 0);
assert.equal(contact(head, front(0, 1.6, .2)), undefined);
assert.equal(contact(head, front(0, 1.6, 3)), undefined);
assert.equal(contact(front(.1, 1.6), front(.1, 1.6, -1), 0), undefined);
assert.equal(contact(front(.1, 1.6), front(.1, 1.6, -1)).part, '头部');
assert.equal(contact(front(.3, 1.3), front(.3, 1.3, -1)), undefined);
assert.equal(contact(front(0, .98), front(0, .98, -1)), undefined); // stand
assert.equal(contact(front(0, 1.33), front(0, 1.33, -1)).part, '躯干');
for (const x of [-.21, .21]) assert.equal(contact(front(x, 1.33), front(x, 1.33, -1)).part, '肩部');

// Calibrate a one-metre stance. Check the same aperture on every beat
// facing the pad from all four sides, and reject the stand and ceiling.
const player = new Object3D();
for (const { id } of combos) {
  const { a } = describe(trial(catalog[id], 0));
  const edge = a.mode === 'fan' ? a.width * Math.PI / 360 : Math.asin(a.width / (2 * a.reach));
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    function at(distance, angle = 0, pitch = 0) {
      player.position.set(Math.sin(yaw) * distance, 1.6, Math.cos(yaw) * distance);
      player.rotation.set(pitch, yaw + angle, 0, 'YXZ');
      return fieldContact(a, 1, player, contact);
    }
    for (const r of [.47, .9, .999, 1]) assert.equal(at(r)?.part, '头部', id);
    assert.equal(at(1.001), undefined);
    for (const sign of [-1, 1]) {
      assert.ok(at(1, sign * (edge - .0001)));
      assert.equal(at(1, sign * (edge + .0001)), undefined);
      assert.equal(at(.9, 0, sign * 1.2), undefined);
    }
    assert.equal(at(.9, Math.PI), undefined);
  }
}

// Zero-radius sweeps must match the visible surfaces from every side, even
// at the extremes of recoil. Both segment ends are outside the dummy.
const meshes = [];
pad.root.traverse(o => {
  if (o.parent !== pad.root && o.isMesh && ['CylinderGeometry', 'LatheGeometry'].includes(o.geometry.type)) meshes.push(o);
});
const ray = new Raycaster();
let seed = 1, hits = 0;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
for (const ms of [0, 40, 80, 120, 160]) {
  pad.sample(ms);
  pad.root.updateMatrixWorld(true);
  for (let i = 0; i < 1000; ++i) {
    const angle = random() * Math.PI * 2;
    const direction = new Vector3(Math.sin(angle), random() * 2 - 1, Math.cos(angle)).normalize();
    const aim = new Vector3(random() * .5 - .25, 1 + random() * .8, random() * .4 - .2);
    const start = aim.clone().sub(direction), end = aim.clone().add(direction);
    const test = contact(start, end, 0);
    ray.set(start, direction);
    const actual = ray.intersectObjects(meshes, false)[0];
    assert.equal(!!test, !!actual);
    if (actual) {
      ++hits;
      assert.ok(test.point.distanceTo(actual.point) < 1e-5);
    }
  }
}
assert.ok(hits > 0 && hits < 5000);
pad.dispose();
console.log('假人接触检查通过，5,000 条轨迹中有 ' + hits + ' 条触靶，交点与模型一致。');
