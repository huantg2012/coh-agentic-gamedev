// Sample the production Hands rig against the same GLBs a player loads.
// This also catches discontinuities that never occur in isolated workshop clips.
import assert from 'node:assert/strict';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { combos } from '../../src/generated/arsenal-data.ts';
import { strikeClocks } from '../../src/generated/strike-clocks.ts';
import { bladeEdges } from '../../src/dev/showroom/blade-edges.ts';
import { spearHeads } from '../../src/dev/showroom/spear-heads.ts';
import { hammerHeads } from '../../src/dev/showroom/hammer-heads.ts';
import { clubHeads } from '../../src/dev/showroom/club-heads.ts';
import { catalog } from '../../src/systems/arsenal/catalog.ts';
import { poseAt } from '../../src/systems/arsenal/choreography.ts';
import { describe, trial } from '../../src/systems/arsenal/describe.ts';
import { inspectionClock } from '../../src/systems/crystal/inspection.ts';
import { meleeEye, strikeDisplay } from '../../src/systems/crystal/melee-eye.ts';
import { handScale } from '../../src/systems/crystal/gear-hand.ts';
import { meleeImpact } from '../../src/systems/crystal/contact-effects.ts';
import { reaction } from '../../src/systems/crystal/cast-motion.ts';
import { thrustLead, thrusts } from '../../src/systems/motion/thrust.ts';
import { gripModels } from './grip-models.mjs';

const clock = inspectionClock();
const tick = (t, safe = true, hit = false, yaw = 0) => clock.update(t, yaw, 0, safe, hit);
for (let t = 0; t < 11600; t += 100) assert.equal(tick(t), undefined);
assert.equal(tick(11600).alternate, false);
assert.ok(tick(11650, true, true));
assert.equal(tick(11720, false, true), undefined);
for (let t = 11820; t < 45920; t += 100) assert.equal(tick(t), undefined);
assert.equal(tick(45920).alternate, true);
assert.ok(tick(45940, true, false, .2));
assert.equal(tick(46100, true, false, .2), undefined);
for (let t = 46300; t < 96000; t += 100) assert.equal(tick(t, false), undefined);

for (const stop of [false, true]) {
  const foley = [];
  const inspection = inspectionClock((key, pan) => foley.push([key, Math.sign(pan)]));
  for (let t = 0; t <= 16500; t += 50) {
    const attacking = stop && t >= 12100;
    inspection.update(t, 0, 0, true, attacking);
    inspection.update(t, 0, 0, true, attacking); // two draws of the same frame
  }
  assert.deepEqual(foley, stop ? [['glove', 1]] :
    [['glove', 1], ['bail', -1], ['glove', 1], ['bail', -1]]);
}

const bundle = await gripModels();
const { hands, frame, bar, lantern, mount } = bundle;
const world = new PerspectiveCamera();
const pos = node => node.getWorldPosition(new Vector3());
const elbow = hands.rightArm.rig.getObjectByName('R_Upper');
const wrist = hands.rightArm.palm;
const lamp = lantern.getObjectByName('Glass');
const crowbar = [
  [.01657759, 1.2667886, -.02052711], [-.27167071, 1.21075356, -.0497294], [.0122524, 1.26416779, -.02576416],
];
const idle = { phase: 'idle', elapsedMs: 0, windupMs: 0, activeMs: 0, recoveryMs: 0,
  contactHoldMs: 0, contactRemainingMs: 0, facing: 0 };
const player = frame.player;
player.hp = player.maxHp = 100;
let marks = 0, seams = 0, maxBend = 0, maxInspect = 0;
function bend() {
  const palm = new Vector3(0, 1, 0).transformDirection(wrist.matrixWorld);
  return pos(wrist).sub(pos(elbow)).angleTo(palm) * 180 / Math.PI;
}
function snapshot() {
  hands.scene.updateMatrixWorld(true);
  return [pos(wrist), pos(elbow), bar.position.clone(), bar.quaternion.clone(),
    lantern.position.clone(), hands.eye.position.clone(), hands.eye.quaternion.clone()];
}
function join(label, a, b) {
  for (const [i, x] of a.entries()) {
    const delta = x.isQuaternion ? x.angleTo(b[i]) : x.distanceTo(b[i]);
    assert.ok(delta < .0001, [label, i, delta].join(' '));
  }
  seams++;
}
for (const { id } of combos) {
  player.melee = false;
  player.attack = idle;
  frame.elapsedMs = 0;
  const weapon = await mount(id);
  bundle.hammer?.restore();
  player.melee = true;
  const { a } = describe(trial(catalog[id], 0));
  assert.ok(a);
  function sample(i, time, landed, from, to = 'rest', cancelledAt) {
    const c = strikeClocks[id][i];
    const plan = { ...a, contact: c.contact, interval: to === 'rest' ? c.interval : c[to].end,
      combo: { index: i, rate: 1, from, to, cancelledAt } };
    player.attack = poseAt(plan, time, landed, i + 1);
    hands.update(frame, 0, 0);
    world.position.setScalar(0);
    world.quaternion.identity();
    meleeEye(hands.eye, world, player.attack, false);
    return snapshot();
  }
  let contactZ;
  for (const [i, c] of (strikeClocks[id] ?? []).entries()) {
    const version = [7, 8, 6][i];
    const hammer = hammerHeads[id];
    const point = hammer ? (i === 1 ? hammer.back : hammer.front).point :
      bladeEdges[id]?.strokes[version].point ?? spearHeads[id]?.tip ?? clubHeads[id]?.points[version].point ?? crowbar[i];
    const from = i ? 'miss' : 'rest';
    sample(i, c.contact, true, from);
    const mark = (hammer ? bar.children[0] : bar).localToWorld(new Vector3(...point));
    assert.ok(mark.z < -.35 && Math.hypot(mark.x, mark.y) < .001, id + ' ' + mark.toArray());
    contactZ ??= mark.z;
    assert.ok(Math.abs(mark.z - contactZ) < .001, id + ' unequal contact depth ' + i);
    if (spearHeads[id]) {
      // Measure the real, aimed mesh in metres, independent of camera
      // travel. A hit brakes along the shaft and a miss coasts farther.
      const { pointStop, missStop, draw } = thrusts[i];
      const axis = new Vector3(0, 1, 0).applyQuaternion(bar.quaternion);
      const depth = hands.eye.position.z;
      const impact = meleeImpact(player.attack.plan, 1, 0, 0);
      assert.equal(impact.pressMs, pointStop);
      const response = age => reaction({ ...impact, age: age / 1000, side: 0, fatal: false });
      assert.equal(response(0).kick, 0);
      assert.ok(response(24).kick < response(pointStop).kick && response(pointStop).kick > 1);
      assert.equal(Math.sign(response(pointStop).lift), i === 1 ? 1 : -1);
      assert.equal(response(pointStop + 400).kick, 0);
      function travel(age, hit = true) {
        sample(i, c.contact + age, hit && age >= 0, from);
        const d = bar.localToWorld(new Vector3(...point)).sub(mark).divideScalar(handScale);
        assert.ok(d.clone().cross(axis).length() < .00025, id + ' deflection ' + [i, age]);
        return d.dot(axis);
      }
      if (i !== 2) {
        assert.ok(travel(-thrustLead) < -.31 && travel(-1) < -.009);
        for (let dt = 5; dt < thrustLead; dt += 5) assert.ok(travel(-dt) < 0);
      }
      // A sensible studio camera can still cancel out the rising thrust
      // after aim correction and reduced eye travel in the Rift.
      function screen() {
        const eye = hands.eye.clone();
        eye.aspect = 1.5;
        eye.updateProjectionMatrix();
        eye.updateMatrixWorld();
        const pixel = p => p.project(eye).multiply(new Vector3(450, -300, 0));
        return { fist: pixel(pos(hands.rightArm.anchor)), tip: pixel(bar.localToWorld(new Vector3(...point))) };
      }
      travel(0);
      const touch = screen();
      travel(34);
      const early = screen();
      const stop = travel(pointStop);
      const end = screen();
      assert.ok(
        end.fist.distanceTo(touch.fist) > [130, 135, 165][i] &&
        end.tip.distanceTo(touch.tip) > [64, 70, 80][i] && end.tip.distanceTo(early.tip) > 20,
        id + ' 镜头抵消了第 ' + (i + 1) + ' 刺的随动',
      );
      assert.ok(stop > [.21, .24, .27][i] && stop < .29, id + ' press ' + stop);
      assert.ok((depth - hands.eye.position.z) / handScale > .047);
      assert.ok(Math.abs(travel(draw) - stop) < .00025);
      assert.ok(travel(missStop, false) > stop + .04);
      sample(i, c.contact, true, from);
    }
    marks++;
    // A preference change mid-strike clears the near view's residual
    // tilt but must never reset the player's world-space position or aim.
    world.position.set(3, 1.6, -2);
    world.rotation.set(.12, -.65, .03);
    const originalAim = world.quaternion.clone();
    meleeEye(hands.eye, world, player.attack, true);
    assert.ok(hands.eye.position.lengthSq() === 0 && hands.eye.quaternion.equals(new Quaternion()));
    assert.ok(world.position.equals(new Vector3(3, 1.6, -2)) && world.quaternion.equals(originalAim));
    for (const landed of [true, false]) {
      const to = landed ? 'hit' : 'miss';
      const { cut, end } = c[to];
      const eps = 1e-6;
      join(id + ' contact', sample(i, c.contact - eps, false, from), sample(i, c.contact, landed, from));
      join(id + ' cut', sample(i, cut, landed, from), sample(i, cut + eps, landed, from, to));
      join(id + ' link', sample(i, end - eps, landed, from, to), sample((i + 1) % 3, 0, false, to));
      join(id + ' rest', sample(i, c.interval - eps, landed, from), sample(0, 0, false, 'rest'));
      for (const stop of [(cut + end) / 2, end - .01]) {
        const cancelled = time => sample(i, time, landed, from, 'rest', stop);
        join(id + ' interrupt', sample(i, stop, landed, from, to), cancelled(stop));
        for (let t = stop; t < Math.min(c.interval, stop + 150); t += 10) {
          cancelled(t);
          maxBend = Math.max(maxBend, bend());
        }
        join(id + ' resume', cancelled(c.interval - eps), sample(0, 0, false, 'rest'));
      }
      for (let t = 0; t <= c.interval; t += 15) {
        sample(i, t, landed, from);
        maxBend = Math.max(maxBend, bend());
      }
    }
    for (const hz of [10, 30, 60, 120]) {
      const show = strikeDisplay(), dt = 1000 / hz;
      const plan = { ...a, contact: c.contact, interval: c.interval, combo: { index: i, rate: 1, from, to: 'rest' } };
      const step = t => ({ ...poseAt(plan, t, true, 1), contactHoldMs: c.hold });
      show(step(c.contact - .1));
      const landed = step(c.contact + dt - .1);
      const freeze = show(landed);
      assert.ok(freeze.elapsedMs >= c.contact && freeze.elapsedMs <= c.contact + c.hold);
      assert.equal(landed.elapsedMs, c.contact + dt - .1);
      assert.equal(strikeDisplay()(landed), landed); // a checkpoint is not a new impact
      assert.equal(show(step(c.interval)).elapsedMs, c.interval);
    }
  }
  player.attack = idle;
  hands.update(frame, 0, 0);
  const rest = snapshot();
  frame.search = { channelId: 'test', progress: 0 };
  hands.update(frame, 0, 0);
  join(id + ' stow', rest, snapshot());
  frame.search = undefined;
  const pieces = [];
  weapon.traverse(node => {
    if (!node.isMesh) return;
    // The GLB shares its position buffer between moving links. Only
    // indices referenced by this primitive follow this joint's transform.
    const points = node.geometry.attributes.position, index = node.geometry.index;
    const count = index?.count ?? points.count;
    for (let i = 0; i < count; i += Math.ceil(count / 180)) {
      pieces.push([node, new Vector3().fromBufferAttribute(points, index ? index.getX(i) : i)]);
    }
  });
  const v = new Vector3();
  for (const alternate of [true, false]) {
    let last, framed = false;
    for (let ms = 0; ms <= 3880; ms += 40) {
      frame.elapsedMs = ms + 200;
      hands.update(frame, 0, 0, 0, { ms, weight: 1, alternate });
      hands.scene.updateMatrixWorld(true);
      const light = pos(lamp), left = pos(hands.leftArm.palm);
      maxInspect = Math.max(maxInspect, bend());
      if (last) assert.ok(last.angleTo(bar.quaternion) < .16, id + ' roll ' + ms);
      if (ms === 1080 || ms === 2400) assert.ok(bar.position.distanceTo(rest[2]) > .18, id + ' inspection');
      last = bar.quaternion.clone();
      let inside = ms === 1080 || ms === 2400;
      for (const [node, vertex] of pieces) {
        v.copy(vertex).applyMatrix4(node.matrixWorld);
        assert.ok(v.z < -.2 && v.distanceTo(light) > .31 && v.distanceTo(left) > .28, id + ' clearance ' + ms);
        if (inside) {
          v.project(hands.eye);
          inside = Math.max(Math.abs(v.x), Math.abs(v.y)) < 1;
        }
      }
      framed ||= inside;
    }
    assert.ok(framed, id + ' must fit on screen during inspection');
  }
}
assert.equal(marks, 54);
assert.ok(maxBend < 21 && maxInspect < 16, [maxBend, maxInspect].join('/'));
assert.ok(hands.eye.quaternion.angleTo(new Quaternion()) < .0001);
console.log('实战骨架通过', marks, '个落点，', seams, '处接续，18 件双向检视，攻击与检视最大腕偏角',
  maxBend.toFixed(2), maxInspect.toFixed(2));
