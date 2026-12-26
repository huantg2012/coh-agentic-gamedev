// node --import tsx tools/arsenal/practice-contact.mjs
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
import { practiceContact } from '../../src/dev/weapon-motion/practice-contact.ts';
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
