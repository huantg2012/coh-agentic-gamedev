// The same mount, GLBs, finger mixer, arm solver and grip controller used
// in the workshop. No test geometry and no dependency on a running server.
import assert from 'node:assert/strict';
import * as T from 'three';
import { gripModels } from './grip-models.mjs';
import { gripController } from '../../src/dev/showroom/grip/controller.ts';
import { grips } from '../../src/dev/showroom/grip/grasp-data.ts';
import { channels } from '../../src/dev/showroom/grip/pose.ts';
import { digits, mm, zones } from '../../src/dev/showroom/grip/contact.ts';
import { hammerDrafts } from '../../src/dev/showroom/hammer-take.ts';
import { measureSpeeds } from '../../src/dev/showroom/speed-series.ts';
import { poseAt } from '../../src/systems/arsenal/choreography.ts';
import { motions, deployment } from '../../src/systems/arsenal/motion.ts';
import { catalog } from '../../src/systems/arsenal/catalog.ts';
import { describe, trial } from '../../src/systems/arsenal/describe.ts';
import { weaponJoints } from '../../src/systems/arsenal/articulation.ts';

const { hands, frame, bar, lantern, hammer, mount } = await gripModels();
const arms = [hands.leftArm, hands.rightArm];
const shoulders = arms.map((arm, i) => {
  const s = new T.Object3D();
  s.position.y = arm.rig.userData.upper_mm / 1000;
  arm.rig.getObjectByName(i ? 'R_Upper' : 'L_Upper').add(s);
  return s;
});
const fingers = arms.flatMap((arm, i) => digits.flatMap(digit =>
  [1, 2, 3].map(n => arm.rig.getObjectByName((i ? 'R_' : 'L_') + digit + n))));
const lengths = fingers.map(b => b.position.length());
const world = node => node.getWorldPosition(new T.Vector3());
const tolerance = 1e-6;
let checked = 0, deepest = 0, review = '';

assert.deepEqual(Object.keys(grips).sort(), [...Object.keys(motions), 'lantern'].sort());
for (const table of Object.values(grips)) {
  for (const [i, key] of table.entries()) {
    assert.ok(key.length === channels && key.every(Number.isFinite));
    if (i) assert.ok(key[0] > table[i - 1][0]);
  }
}

// Check the silhouette the reviewer sees, including the folds which stand
// above the elbow joint. Measure in viewport heights, independent of DPR.
function sleeveRise(hand) {
  const camera = hands.eye.clone();
  const target = new T.Vector3(0, 0, -1.97);
  camera.position.setFromSphericalCoords(1.97, Math.PI / 2 + .109, .075).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const x = hand.e.clone().project(camera).x;
  const y = hand.w.clone().project(camera).y;
  const p = new T.Vector3();
  let top = -Infinity;
  hand.arm.anchor.updateMatrixWorld(true);
  hand.arm.sleeve.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).project(camera);
      if (Math.abs(p.z) < 1 && Math.abs(p.x - x) * camera.aspect < .26) top = Math.max(top, p.y);
    }
  });
  assert.ok(Number.isFinite(top));
  return (top - y) / 2;
}

async function checkVersion(id, motion, version) {
  const articulate = weaponJoints(await mount(id));
  const plan = describe(trial(catalog[id], 0)).a;
  const claw = id === 'claw_hammer';
  const timing = claw ? hammerDrafts[version] : plan;
  const name = claw ? '羊角锤 V' + version : id;
  const { interval, contact } = timing;
  const grip = gripController(hands, id, shoulders, bar, lantern);
  const { R, L } = grip;
  const aim = new T.Vector3(), target = new T.Vector3();
  function marker(second) {
    if (plan.mode === 'shot') {
      const range = target.set(0, 0, -6.76).distanceTo(bar.position);
      return target.set(0, range, 0).applyQuaternion(bar.quaternion).add(bar.position);
    }
    const direction = motion.track === 'chain' && second ? -1 : 1;
    return target.set(direction * motion.edge_x / 1000, motion.edge_y / 1000, 0)
      .applyQuaternion(bar.quaternion).add(bar.position);
  }
  function sample(t, hit, dynamic = true, pair = false) {
    const second = pair && hit;
    grip.restore();
    frame.elapsedMs = claw ? 0 : t + (second ? interval : 0);
    const attack = frame.player.attack = poseAt(plan, claw ? 0 : t, hit, second ? 2 : 1);
    hands.sample(frame, 0, 0);
    articulate?.(attack);
    if (claw) hammer.sample(dynamic ? timing : hammerDrafts[4], t, hit, pair);
    const hold = hit ? Math.min(motion.hold, (interval - contact) * .16) : 0;
    const phase = t < contact ? t / contact : 1 + Math.max(0, t - contact - hold) / (interval - contact - hold);
    aim.copy(marker(second));
    grip.sample(dynamic, t, hit, phase, deployment(attack), second, dynamic && version === 6);
    R.readArm();
    L.readArm();
    if (plan.mode === 'shot') {
      assert.ok(target.subVectors(aim, bar.position).normalize().distanceTo(R.shaft) < tolerance, id + ' 瞄准点发生偏移');
    } else if (!claw) assert.ok(aim.distanceTo(marker(second)) < tolerance, id + ' 攻击点发生偏移');
  }
  const signature = () => [...fingers, R.arm.anchor, L.arm.anchor, bar, lantern].flatMap(b => [
    ...b.position.toArray(), ...b.quaternion.toArray(),
  ]);
  function same(expected) {
    const current = signature();
    assert.ok(expected.every((v, i) => Math.abs(v - current[i]) < tolerance), id + ' 拖帧改变姿势');
  }
  function checkPose(t) {
    for (const hand of [R, L]) {
      const data = hand.arm.rig.userData;
      assert.ok(Math.abs(hand.e.distanceTo(hand.w) / mm - data.elbow_mm) < .01, id + ' 前臂长度');
      assert.ok(Math.abs(hand.e.distanceTo(hand.s) / mm - data.upper_mm) < .01, id + ' 上臂长度');
      const [bend] = hand.angles();
      assert.ok(bend < (claw ? 23 : 46), id + ' 腕角 ' + bend + '° @ ' + t);
    }
    assert.ok(fingers.every((b, i) => Math.abs(b.position.length() - lengths[i]) < tolerance));
  }
  function checkContact(t, clip) {
    for (const hand of [R, L]) {
      hand.contacts(claw).forEach(({ gap, finger }, i) => {
        const kind = hand === L ? '提灯' : id;
        const label = kind + ' ' + zones[i] + ' ' + gap.toFixed(2) + ' mm @ ' + t;
        assert.ok(Number.isFinite(gap), label);
        // A buried contact can help sell a tight grip. Report the frame
        // for first-person review. Depth alone cannot tell if it is visible.
        if (!finger && -gap > deepest) {
          deepest = -gap;
          review = name + (hand === L ? ' 左手' : ' 右手') + zones[i] + ' · ' + clip + ' ' + t + ' ms';
        }
        if (claw || hand === L || (i >= 1 && i <= 3)) assert.ok(gap < 2, label);
        checked++;
      });
    }
  }
  sample(contact, true, false);
  const original = signature();
  sample(contact, true);
  const impact = signature();
  for (const hit of [false, true]) {
    let old;
    const step = version === 6 ? 1 : 2;
    for (let t = 0; t <= interval; t += step) {
      sample(t, hit);
      checkPose(t);
      if (old) assert.ok(R.e.distanceTo(old) / (mm * step) < 15, name + ' 肘部跳动 @ ' + t);
      if (version === 6 && t >= 287 && t <= 520) {
        assert.ok(R.e.y <= old.y + tolerance, name + ' 肘部回顶 @ ' + t);
      }
      old = R.e.clone();
      if (version === 6 && t >= 350 && t <= 490) checkContact(t, hit ? '命中' : '挥空');
      else if (!hit && t % (claw ? 6 : 32) === 0) checkContact(t, '挥空');
    }
  }
  sample(contact, true);
  same(impact);
  checkContact(contact, '命中');
  for (const t of [0, contact / 2, contact, (contact + interval) / 2, interval]) {
    sample(t, true, true, true);
    checkPose(interval + t);
    checkContact(interval + t, '连击');
  }
  sample(contact, true);
  same(impact);
  if (claw) {
    const angles = R.angles(), light = L.angles();
    const lift = (R.e.y - R.s.y) / mm, rise = sleeveRise(R);
    console.log(name, '肘相对肩高', lift.toFixed(1), 'mm · 袖子上缘相对腕高', (rise * 100).toFixed(1) + '% 画面高度');
    if (version === 6) {
      assert.ok(angles[1] < 60 && lift < 0 && R.e.y < R.w.y, '命中时肘位偏高或锤柄偏直');
      assert.ok(rise < .06, '命中时右肘袖子仍在手腕上方突出');
      sample(contact, false);
      same(impact);
    }
    const atImpact = fingers.map(b => b.quaternion.clone());
    const travel = fingers.map(() => 0);
    for (const t of [0, 228, 355, 462, 715, 308]) {
      sample(t, true);
      fingers.forEach((b, i) => { travel[i] = Math.max(travel[i], b.quaternion.angleTo(atImpact[i])); });
    }
    if (version === 5) assert.ok(R.angles()[1] > 91 && Math.abs(angles[1] - 70) < .1 && angles[0] < 16);
    else {
      // The elbow begins to descend before the release. The shaft must
      // settle into the palm continuously, not snap into the impact pose.
      let last = R.angles()[1];
      assert.ok(last - angles[1] > 30 && angles[0] < 10);
      for (let t = 309; t <= contact; t++) {
        sample(t, true);
        const current = R.angles()[1];
        assert.ok(current <= last + tolerance && last - current < 1.5, '掌柄角发生跳变 @ ' + t);
        last = current;
      }
    }
    travel.forEach((v, i) => assert.ok(v > .001, fingers[i].name + ' 未随握姿变化'));
    sample(0, true);
    const initial = signature();
    sample(interval, true);
    same(initial);
    sample(contact, true, true, true);
    assert.ok(Math.abs(angles[1] - R.angles()[1]) < tolerance);
    const face = hammer.facePosition();
    const fixed = fingers.slice(15).map(b => b.quaternion.clone());
    for (let t = contact; t <= contact + timing.hold; t++) {
      sample(t, true);
      assert.ok(hammer.facePosition().distanceTo(face) < tolerance);
      assert.ok(fixed.every((q, i) => q.angleTo(fingers[i + 15].quaternion) < tolerance));
    }
    let elbow;
    const series = measureSpeeds([0, contact, contact + timing.hold, interval], 1, mm * 1000, t => {
      sample(t, true, false);
      const head = hammer.facePosition(), shoulder = R.s.clone();
      const normal = new T.Vector3(0, 0, 1).applyQuaternion(bar.quaternion);
      sample(t, true);
      assert.ok(head.distanceTo(hammer.facePosition()) < tolerance && shoulder.distanceTo(R.s) < tolerance, name + ' 锤面或肩轨迹偏移');
      assert.ok(normal.distanceTo(new T.Vector3(0, 0, 1).applyQuaternion(bar.quaternion)) < tolerance, name + ' 锤面方向偏移');
      if (t >= 287 && t <= contact) {
        if (elbow) assert.ok(R.e.y <= elbow.y + tolerance && R.e.z <= elbow.z + tolerance, '命中前顶肘');
        elbow = R.e.clone();
      }
      return [R.s, R.e, world(R.arm.anchor), hammer.facePosition()];
    });
    series.peaks.forEach(({ ms, values }, i) => {
      if (!i) return;
      const prev = series.peaks[i - 1];
      assert.ok(ms > prev.ms && values[i] > prev.values[i - 1], '发力次序');
    });
    for (let t = 331.5; t < contact; t++) assert.ok(series.at(t)[3] > series.at(t - 1)[3]);
    console.log(name + ' 命中帧 · 右腕、掌柄、左腕、掌梁', [...angles, ...light].map(x => x.toFixed(1) + '°'));
    console.log('肩、肘、握点、锤面峰值', series.peaks.map((p, i) => p.ms + ' ms · ' + p.values[i].toFixed(2) + ' m/s'));
  }
  sample(contact, true, false);
  same(original);
  grip.restore();
}
for (const [id, motion] of Object.entries(motions)) {
  await checkVersion(id, motion, 5);
  if (id === 'claw_hammer') await checkVersion(id, motion, 6);
}
console.log(Object.keys(motions).length + ' 件武器与提灯通过检查。共检查 ' + checked + ' 处间距，最大估算嵌入 ' + deepest.toFixed(2) + ' mm。');
if (review) console.log('可在第一人称下复核最深处 · ' + review);
