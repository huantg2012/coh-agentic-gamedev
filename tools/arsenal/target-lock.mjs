import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { contacts } from '../../src/systems/arsenal/projection.ts';
import { catalog } from '../../src/systems/arsenal/catalog.ts';
import { groveAspect, groveFieldOfView, keeperEyeHeight } from '../../src/systems/crystal/contact-effects.ts';
import { TargetLock } from '../../src/systems/crystal/target-lock.ts';
import { FieldFocus } from '../../src/systems/crystal/field-focus.ts';
import { shortestArc } from '../../src/utils/math.ts';

const origin = { x: 120, y: 208 };
{
  const hound = { id: 'hound', position: { x: 140, y: 208 }, hp: 50, visibility: .000007 };
  const focus = new FieldFocus({ player: { position: origin }, enemies: [hound] }, () => 50);
  const update = ms => focus.follow(0, -.13, ms);
  focus.register('hound', '巡猎兽', 21.82, true);
  focus.request('toggle');
  assert.equal(update(16), undefined);
  assert.equal(focus.lock.count, 0);
  hound.visibility = .8;
  focus.request('toggle');
  assert.equal(update(16).id, hound.id);
  hound.visibility = 0;
  assert.equal(update(120), undefined);
  assert.equal(focus.lock.id, hound.id);
  assert.equal(update(120), undefined);
  assert.equal(focus.lock.id, undefined);
  focus.request('toggle');
  focus.release();
  hound.visibility = 1;
  assert.equal(update(16), undefined);
}
function enemy(id, angle, distance = 54, height = keeperEyeHeight) {
  const position = { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance };
  return { id, position, height, visible: true };
}
const lock = new TargetLock();
const step = (list, action, ms = 16) => lock.update(origin, 0, 0, list, ms, action);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, [a, b].join(' / '));

// Compare the analytical screen test to the renderer, including the narrow
// vertical view of a hound at the player's feet and the yaw wrap at ±π.
const eye = new PerspectiveCamera(groveFieldOfView, groveAspect, .55, 920);
eye.position.set(origin.x, keeperEyeHeight, origin.y);
let tested = 0;
for (const yaw of [-3.11, -.85, 0, 1.45, 3.13]) {
  for (const pitch of [-1.34, -.7, -.13, 0, .12, 1.2]) {
    eye.rotation.set(pitch, -Math.PI / 2 - yaw, 0, 'YXZ');
    eye.updateMatrixWorld();
    for (const height of [12, 18, 29, 36]) {
      for (const d of [16, 35, 78, 200]) {
        for (let angle = -180; angle <= 180; angle += 5) {
          const target = enemy('only', yaw + angle * Math.PI / 180, d, height);
          const p = new Vector3(target.position.x, height, target.position.y).project(eye);
          const visible = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1;
          lock.clear();
          const result = lock.update(origin, yaw, pitch, [target], 16, 'toggle');
          assert.equal(!!result, visible);
          assert.equal(lock.count, Number(visible));
          tested++;
        }
      }
    }
  }
}
lock.clear();
const left = enemy('left', -.4), centre = enemy('centre', 0), right = enemy('right', .45);
const far = enemy('far', 0, 155);
const hidden = { ...centre, visible: false };
assert.equal(step([left, right, hidden]), undefined);
assert.equal(lock.count, 2);
assert.equal(step([hidden, enemy('back', Math.PI)], 'toggle'), undefined);
assert.equal(lock.count, 0);
assert.equal(step([far, enemy('near', .03, 35)], 'toggle').id, 'near');
assert.equal(step([far, left], 'toggle'), undefined);
assert.equal(lock.count, 2);
assert.equal(step([far, left], 'toggle').id, far.id);
assert.equal(step([left]), undefined); // Death removes the actor, never auto-transfers.
assert.equal(lock.id, undefined);
assert.equal(step([left], 'next'), undefined);

const party = [right, left, centre];
assert.equal(step(party, 'toggle').id, 'centre');
assert.equal(step([...party].reverse(), 'next').id, 'right');
const crossed = [enemy('left', .24), centre, enemy('right', -.23)];
assert.equal(step(crossed, 'next').id, 'left');
assert.equal(step(crossed, 'next').id, 'centre');
assert.equal(step(crossed, 'previous').id, 'left');
assert.equal(step([hidden, left, right], 'next').id, 'right');
assert.equal(step([right, enemy('new', -.2)], 'next').id, 'new');
assert.equal(step([centre, right], 'previous').id, 'right');
assert.equal(step([centre], 'next').id, 'centre');
assert.equal(step([hidden], undefined, 239), undefined);
assert.equal(lock.id, 'centre');
assert.equal(lock.count, 0);
assert.equal(step([centre]).id, 'centre');
assert.equal(step([hidden, left], undefined, 120), undefined);
assert.equal(step([hidden, left], undefined, 120), undefined);
assert.equal(lock.id, undefined);
assert.equal(lock.count, 1);
assert.equal(step([centre]), undefined);
step(party, 'toggle');
assert.equal(step([left, hidden, right], undefined, 75), undefined);
assert.equal(step([left, hidden, right], 'next').id, 'right');
lock.clear();

// The camera takes the shortest turn at a bounded rate; the weapon has
// the exact current bearing from the first frame, even before convergence.
const turn = lock.update(origin, 3.12, 0, [enemy('a', -3.1)], 16, 'toggle');
near(turn.aim, -3.1);
assert.ok(shortestArc(turn.yaw - 3.12) > 0 && shortestArc(turn.aim - turn.yaw) > 0);
const side = lock.update(origin, turn.yaw, 0, [enemy('a', -1.2)], 16);
near(side.aim, -1.2);
assert.ok(Math.abs(shortestArc(side.yaw - turn.yaw)) <= .15);
assert.equal(side.count, 0); // tracked outside view, ineligible as a new lock
const moving = lock.update({ x: origin.x, y: origin.y + 10 }, 0, 0, [enemy('a', 0, 40)], 16);
near(moving.aim, Math.atan2(-10, 40));
function follow(hz) {
  lock.clear();
  let pose = { yaw: 0, pitch: 0 };
  const subject = enemy('a', .78, 48, 18);
  const tilt = Math.atan2(subject.height - keeperEyeHeight, 48);
  for (let n = 0; n < hz / 5; n++) {
    const next = lock.update(origin, pose.yaw, pose.pitch, [subject], 1000 / hz, n === 0 ? 'toggle' : undefined);
    near(next.aim, .78);
    assert.ok(next.yaw > pose.yaw && next.yaw <= .78);
    assert.ok(next.pitch < pose.pitch && next.pitch >= tilt);
    pose = next;
  }
  assert.ok(.78 - pose.yaw < .01 && pose.pitch - tilt < .01);
  return pose;
}
const a = follow(30);
for (const hz of [60, 90, 120]) {
  const b = follow(hz);
  near(a.yaw, b.yaw);
  near(a.pitch, b.pitch);
}

// A lock only prioritises candidates already admitted by the attack.
{
  const group = new TargetLock();
  const pair = [enemy('left', -.47, 80), enemy('right', .49, 80)];
  assert.equal(group.update(origin, 0, 0, pair, 16, 'toggle').id, 'left');
  // Automatic centering moves the other flank outside the frame.
  const atLeft = [...pair, enemy('unseen', .60, 80)];
  assert.equal(group.update(origin, -.47, 0, atLeft, 16).count, 2);
  assert.equal(group.update(origin, -.47, 0, atLeft, 16, 'next').id, 'right');
  group.update(origin, .49, 0, [{ ...pair[0], visible: false }, pair[1]], 16);
  assert.equal(group.update(origin, .49, 0, pair, 16, 'previous').id, 'right');
}

const spear = catalog.long_spear;
const front = { id: 'front', distance: 40, angle: 1 };
const selected = { id: 'focus', distance: spear.reach, angle: 0 };
const hit = (points, preferred) => contacts(spear, points, preferred).map(p => p.id);
assert.deepEqual(hit([front, selected]), ['front']);
assert.deepEqual(hit([front, selected], 'focus'), ['focus']);
for (const change of [{ blocked: true }, { distance: spear.reach + .01 }, { angle: 12 }])
  assert.deepEqual(hit([front, { ...selected, ...change }], 'focus'), ['front']);
assert.deepEqual(hit([{ ...front, host: 'core' }, selected], 'focus'), ['front']);
assert.deepEqual(contacts(catalog.baseball_bat, [front, { ...front, id: 'b' }, { ...front, id: 'c' },
  { ...front, id: 'd', distance: 44 }], 'd').map(p => p.id), ['d', 'b', 'c']);
console.log(tested, '处相机投影、锁定与切换、失去视线、死亡、跟随帧率及命中边界通过');
