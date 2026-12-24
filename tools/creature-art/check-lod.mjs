// No renderer or assets needed. Exercise projection, timers and shared streams.
import assert from 'node:assert/strict';
import * as T from 'three';
import { CreatureSelection, CreatureView, creatureBounds } from '@/systems/crystal/creature-screen';
import {
  creatureDetail,
  geometryAt,
  mergeLevels,
  pairLevels,
  prepareLevels,
} from '@/systems/crystal/creature-lod';
import { groveAspect, groveFieldOfView } from '@/systems/crystal/contact-effects';

const view = new CreatureView();
const camera = new T.PerspectiveCamera(groveFieldOfView, groveAspect, 0.55, 920);
view.begin(camera);
const matrix = new T.Matrix4();
const box = new T.Box3(new T.Vector3(-3, -20, 0), new T.Vector3(3, 20, 0));
const size = view.project(box, matrix.makeTranslation(0, 0, -130));
assert(Math.abs(size - 40 / (260 * Math.tan((groveFieldOfView * Math.PI) / 360))) < 1e-6);
assert.equal(view.project(box, matrix.makeTranslation(134, 0, -130)), size);
assert.equal(view.project(box, matrix.makeTranslation(158, 0, -130)), -1);
assert.equal(view.project(box, matrix.makeTranslation(0, 0, 12)), -1);
box.min.z = -1;
box.max.z = 1;
assert.equal(view.project(box, matrix.makeTranslation(0, 0, -0.9)), 1);
const { body, sweep } = creatureBounds('crystal-fibre/Bearer/severe');
assert(sweep.containsBox(body));

const near = new T.BoxGeometry(),
  far = new T.BoxGeometry();
const mesh = new T.Mesh(near);
pairLevels(near, far);
const ctrl = new CreatureSelection('human', mesh);
function step(now, fraction, level, combat = false, lock = false) {
  ctrl.follow(view, fraction, 140, now, combat, lock);
  assert.equal(ctrl.level, level, 't=' + now);
  assert.equal(mesh.geometry, level === 0 ? near : far);
}
const lower = ctrl.rule.exitPct / 100,
  upper = ctrl.rule.enterPct / 100;
step(0, lower, 0);
step(20, lower - 0.01, 0);
step(20, lower - 0.01, 0);
step(219, lower - 0.01, 0);
step(220, lower, 0);
step(300, lower - 0.01, 0);
step(500, lower - 0.01, 1);
step(510, upper - 0.001, 1);
step(520, upper, 0);
step(550, 0.08, 0, false, true);
step(1100, 0.08, 0, false, true);
step(1110, 0.08, 0);
step(1310, 0.08, 1);
step(1320, 0.08, 0, true);
step(1330, 0.08, 0);
step(1579, 0.08, 0);
step(1580, 0.08, 1);
step(50, lower, 0);
ctrl.reset();
step(60, 0.17, 1);
view.revision++;
step(70, lower, 0);
for (const [distance, level] of [
  [131, 1],
  [120, 1],
  [107.9, 0],
]) {
  ctrl.follow(undefined, undefined, distance, 100);
  assert.equal(ctrl.level, level);
}

const hound = new CreatureSelection('animal', mesh);
const predator = {
  id: 'ENM_INF_03',
  position: { x: 0, y: -90 },
  facing: Math.PI / 2,
  attack: { phase: 'idle' },
};
const tiny = new T.Box3(new T.Vector3(-2, 0, -2), new T.Vector3(2, 5, 2));
const player = { x: 0, y: 0 };
hound.patrol(view, tiny, predator, player, 0);
assert.equal(hound.level, 1);
for (const pounce of [0.01, 0.95, 1.4, 2.95]) {
  hound.patrol(view, tiny, { ...predator, pounce }, player, 1000 * pounce);
  assert.equal(hound.level, 0);
}

// A partial third stream must neither rewind unchanged parts to LOD 0 nor
// force other clones sharing the original geometry into the same level.
const g = new T.BoxGeometry();
g.userData = { cohFar: 7, cohFar2: 8 };
const a = new T.Mesh(g),
  b = a.clone();
await prepareLevels({
  scene: a,
  parser: {
    getDependency: async (_, n) =>
      new T.Uint16BufferAttribute([0, 1, 2, 2, 3, 0].slice(0, n === 7 ? 6 : 3), 1),
  },
});
const detail = creatureDetail([mesh, a]);
assert.equal(detail.maxLevel, 2);
detail.set(2);
assert.equal(a.geometry.index.count, 3);
assert.equal(a.geometry.attributes.position, g.attributes.position);
assert.equal(mesh.geometry, far);
assert.equal(b.geometry, g);
const merged = new T.BoxGeometry();
mergeLevels(merged, [near, g]);
assert.equal(geometryAt(merged, 2).index.count, far.index.count + 3);
// Check the shipped configuration, including the dead band on either
// side of the 1/2 boundary and the immediate return to combat detail.
for (const kind of ['human', 'animal', 'paint', 'volume', 'titan']) {
  const subject = new CreatureSelection(kind, a);
  const rule = subject.rule;
  const out = rule.distantExitPct / 100,
    back = rule.distantEnterPct / 100;
  const wait = rule.delayMs;
  const at = (time, size, want, hit = false, lock = false) => {
    subject.follow(view, size, 200, time, hit, lock);
    assert.equal(subject.level, want, kind + ' at ' + time);
    assert.equal(a.geometry, geometryAt(g, want));
  };
  at(0, out, 1);
  at(wait, out - 0.01, 1, false, true);
  at(2 * wait, out - 0.01, 1);
  at(3 * wait - 1, out - 0.01, 1);
  at(3 * wait, out - 0.01, 2);
  at(3 * wait + 1, back - 0.001, 2);
  at(3 * wait + 2, back, 1);
  at(4 * wait, out - 0.01, 1);
  at(5 * wait, out - 0.01, 2);
  at(5 * wait + 1, out - 0.01, 0, true);
}
console.log('LOD projection, protection, hysteresis and shared index streams OK');
