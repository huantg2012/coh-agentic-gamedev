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
import { hammerCombo } from '../../src/dev/showroom/hammer-combo.ts';
import { strikePad } from '../../src/dev/showroom/strike-pad.ts';
import { measureSpeeds } from '../../src/dev/showroom/speed-series.ts';
import { poseAt } from '../../src/systems/arsenal/choreography.ts';
import { motions, deployment } from '../../src/systems/arsenal/motion.ts';
import { catalog } from '../../src/systems/arsenal/catalog.ts';
import { describe, trial } from '../../src/systems/arsenal/describe.ts';
import { weaponJoints } from '../../src/systems/arsenal/articulation.ts';

const { hands, frame, bar, lantern, hammer, mount } = await gripModels();
const cage = lantern.getObjectByName('Cage');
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
  const stroke = claw && (version === 7 || version === 8);
  const timing = claw ? hammerDrafts[version] : plan;
  const name = stroke ? (version === 7 ? '羊角锤第一击' : '羊角锤第二击') : claw ? '羊角锤 V' + version : id;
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
  function sample(t, hit, dynamic = true, pair = false, draft = version, transition) {
    const second = pair && hit;
    grip.restore();
    frame.elapsedMs = claw ? 0 : t + (second ? interval : 0);
    const attack = frame.player.attack = poseAt(plan, claw ? 0 : t, hit, second ? 2 : 1);
    hands.sample(frame, 0, 0);
    articulate?.(attack);
    if (claw) {
      hammer.sample(hammerDrafts[dynamic ? draft : 4], t, hit, pair, transition);
      grip.sample(dynamic, t, hit, 0, 0, second, draft, transition);
    } else {
      const hold = hit ? Math.min(motion.hold, (interval - contact) * .16) : 0;
      const phase = t < contact ? t / contact : 1 + Math.max(0, t - contact - hold) / (interval - contact - hold);
      aim.copy(marker(second));
      grip.sample(dynamic, t, hit, phase, deployment(attack), second, draft);
    }
    R.readArm();
    L.readArm();
    if (plan.mode === 'shot') {
      assert.ok(target.subVectors(aim, bar.position).normalize().distanceTo(R.shaft) < tolerance, id + ' 瞄准点发生偏移');
    } else if (!claw) assert.ok(aim.distanceTo(marker(second)) < tolerance, id + ' 攻击点发生偏移');
  }
  const joints = [...fingers, ...shoulders.map(s => s.parent), R.arm.anchor, L.arm.anchor, bar, lantern, cage];
  const signature = () => joints.flatMap(b => [
    ...b.position.toArray(), ...b.quaternion.toArray(),
  ]);
  function same(expected, label = id + ' 拖帧改变姿势') {
    const current = signature();
    assert.ok(expected.every((v, i) => Math.abs(v - current[i]) < tolerance), label);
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
  function checkContact(t, clip, take = name) {
    for (const hand of [R, L]) {
      hand.contacts(claw).forEach(({ gap, finger }, i) => {
        const kind = hand === L ? '提灯' : id;
        const label = kind + ' ' + zones[i] + ' ' + gap.toFixed(2) + ' mm @ ' + t;
        assert.ok(Number.isFinite(gap), label);
        // A buried contact can help sell a tight grip. Report the frame
        // for first-person review. Depth alone cannot tell if it is visible.
        if (!finger && -gap > deepest) {
          deepest = -gap;
          review = take + (hand === L ? ' 左手' : ' 右手') + zones[i] + ' · ' + clip + ' ' + t + ' ms';
        }
        if (claw || hand === L || (i >= 1 && i <= 3)) assert.ok(gap < 2, label);
        checked++;
      });
    }
  }
  function walk(hit, visit) {
    let old;
    const step = version >= 6 ? 1 : 2;
    for (let t = 0; t <= interval; t += step) {
      sample(t, hit);
      checkPose(t);
      if (old) assert.ok(R.e.distanceTo(old) / (mm * step) < 15, name + ' 肘部跳动 @ ' + t);
      if (version === 6 && t >= 287 && t <= 520) {
        assert.ok(R.e.y <= old.y + tolerance, name + ' 肘部回顶 @ ' + t);
      }
      old = R.e.clone();
      if (stroke || (version === 6 && t >= 350 && t <= 490)) checkContact(t, hit ? '命中' : '挥空');
      else if (!hit && t % (claw ? 6 : 32) === 0) checkContact(t, '挥空');
      visit?.(t);
    }
  }
  if (stroke) {
    checkStroke({ sample, walk, R, signature, same, timing, backhand: version === 8 });
    if (version === 8) checkCombos({ sample, R, L, signature, same, checkPose, checkContact });
    grip.restore();
    return;
  }
  sample(contact, true, false);
  const original = signature();
  sample(contact, true);
  const impact = signature();
  for (const hit of [false, true]) walk(hit);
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

// Raycast the last millisecond against the actual leather triangles,
// including the tapered lower half.
function padContact(pad, from, point) {
  pad.root.updateMatrixWorld(true);
  const ray = new T.Raycaster(from, point.clone().sub(from).normalize());
  return ray.intersectObject(pad.root)[0];
}

function clawContact(sample, from, tip) {
  const mesh = bar.getObjectByName('claw_hammer_7');
  const vertex = i => mesh.localToWorld(mesh.getVertexPosition(i, new T.Vector3()));
  assert.ok(vertex(10371).distanceTo(tip) < tolerance && bar.localToWorld(hammer.claw.clone()).distanceTo(tip) < tolerance,
    '羊角轨迹未跟踪实际叉尖');
  const other = vertex(12392), face = hammer.facePosition();
  const pad = strikePad();
  sample(hammerDrafts[7].contact, true, true, false, 7);
  pad.align(hammer.facePosition(), bar.quaternion, true);
  const hit = padContact(pad, from, tip);
  assert.ok(hit && hit.point.distanceTo(tip) < mm, '叉尖与靶面偏差超过 1 mm');
  const inward = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).negate();
  assert.ok(tip.clone().sub(other).dot(inward) > 8 * mm && tip.clone().sub(face).dot(inward) > 80 * mm,
    '另一叉尖或平锤面抢先触靶');
  console.log('羊角叉尖距靶面', (hit.point.distanceTo(tip) / mm).toFixed(2), 'mm');
  pad.dispose();
  return inward;
}

function checkStroke({ sample, walk, R, signature, same, timing, backhand }) {
  const { interval, contact, hold } = timing;
  const label = backhand ? '反手回击' : '正手斜砸';
  const point = backhand ? hammer.clawPosition : hammer.facePosition;
  sample(0, true, true, false, 6);
  const guard = signature(), shoulder = R.s.clone();
  if (backhand) sample(hammerDrafts[7].low[0], true, true, false, 7);
  const start = signature();
  sample(contact, true);
  const impact = signature(), head = point(), orientation = bar.quaternion.clone();
  const [bend, angle] = R.angles();
  const rise = sleeveRise(R);
  const glove = fingers.map(b => b.quaternion.clone());
  const travel = glove.map(() => 0);
  assert.ok(bend < 8 && angle > 50 && angle < 70, label + '命中时右腕或掌柄角异常');
  assert.ok(R.e.y + 30 * mm < Math.min(R.s.y, R.w.y) && rise < .06, label + '命中时顶肘');
  const screen = head.clone().project(hands.eye);
  assert.ok(Math.abs(screen.x) < .12 && Math.abs(screen.y) < .1, label + '偏离正前方');
  const glass = lantern.getObjectByName('Glass');
  const light = world(glass), bail = world(lantern), swing = cage.rotation.x;

  // Reuse the solved bones from the contact sweep, including the exact
  // prong/face position for both the speed trace and the impact direction.
  const path = [];
  const release = backhand ? 140 : 230;
  for (const hit of [true, false]) {
    let farthest = head, grip;
    walk(hit, t => {
      const p = point();
      if (!t) same(start);
      if (t === interval) same(guard);
      if (t === contact) same(impact);
      if (t >= contact && (backhand ? p.x > farthest.x : p.x < farthest.x)) {
        farthest = p;
        grip = world(R.arm.anchor);
      }
      if (!hit) {
        if (t < contact) [R.s, R.e, world(R.arm.anchor), p].forEach((v, i) =>
          assert.ok(v.distanceTo(path[t][i]) < tolerance, '命中前两条轨迹不同'));
        if (t === contact + hold) {
          const clear = backhand ? p.x > head.x + 200 * mm && p.y > head.y + 80 * mm : p.x < head.x - 200 * mm;
          assert.ok(clear && R.angles()[1] < angle, '挥空在接触点刹车');
        }
        return;
      }
      path.push([R.s.clone(), R.e.clone(), world(R.arm.anchor), p]);
      fingers.forEach((b, i) => { travel[i] = Math.max(travel[i], glove[i].angleTo(b.quaternion)); });
      if (t > contact && t <= contact + hold) {
        assert.ok(p.distanceTo(head) < tolerance && orientation.angleTo(bar.quaternion) < tolerance);
        assert.ok(fingers.slice(15).every((b, i) => b.quaternion.angleTo(glove[15 + i]) < tolerance));
        if (t === contact + hold) {
          assert.ok(light.distanceTo(world(glass)) > 15 * mm && bail.distanceTo(world(lantern)) > 15 * mm &&
            Math.abs(cage.rotation.x - swing) > .01, '提灯随命中冻结');
        }
      }
      if (backhand) {
        if (t === 90) assert.ok(R.angles()[1] > angle + 14, '反手翻掌不足');
        if (t === release) assert.ok(p.x < -280 * mm && p.y < -200 * mm, '左下回蓄不足');
        if (t > release && t <= contact) assert.ok(R.e.y + 30 * mm < R.w.y, '反手回击时顶肘');
        if (t === contact + hold + 18) assert.ok(p.z > head.z + 12 * mm && p.x < head.x, '羊角未先抽离靶面');
      } else {
        if (t === 130) assert.ok(R.s.z > shoulder.z + 50 * mm, '右肩未后撤');
        if (t === release) assert.ok(p.x > 450 * mm && p.y > 220 * mm, '右上蓄力不足');
      }
    });
    if (backhand) assert.ok(farthest.x > 350 * mm && farthest.y > 130 * mm && grip.x > 0, '反手未收向右上');
    else assert.ok(farthest.x < -250 * mm && farthest.y < -200 * mm && grip.x < 0, '右臂未横过身体收向左下');
  }
  travel.forEach((v, i) => assert.ok(v > .001, fingers[i].name + ' 未随握姿变化'));
  sample(contact, true);
  same(impact);
  const normal = backhand ? clawContact(sample, path[contact - 1][3], head) : bar.getWorldDirection(new T.Vector3()).negate();
  const series = measureSpeeds([0, contact, contact + hold, interval], 1, mm * 1000, t => path[t]);
  const { peaks } = series;
  for (let i = 1; i < peaks.length; i++) {
    assert.ok(peaks[i].ms > peaks[i - 1].ms && peaks[i].values[i] > peaks[i - 1].values[i - 1], label + '发力次序');
  }
  for (let t = backhand ? 100.5 : 202.5; t < contact; t++) {
    assert.ok(series.at(t)[3] > series.at(t - 1)[3], label + '命中前掉速');
  }
  let incidence, contribution;
  for (let t = release + 1; t <= contact; t++) {
    const [s, e, hand, tip] = path[t], previous = path[t - 1];
    const direction = tip.clone().sub(previous[3]).normalize();
    if (backhand) {
      assert.ok(e.x > previous[1].x && s.x > previous[0].x, '反手出击时肩肘回缩');
      assert.ok(direction.x > 0 && direction.y > 0 && direction.z < 0, '羊角未挥向右前上方');
    } else {
      assert.ok(e.y < previous[1].y && s.z < previous[0].z, '出手时顶肘或反向转肩');
      assert.ok(direction.x < 0 && direction.y < 0, '锤面未斜向左下');
    }
    // Both speeds are along the striking point's instantaneous tangent.
    const grip = hand.clone().sub(previous[2]).dot(direction) / mm;
    const speed = series.at(t - .5)[3];
    const relative = speed - grip;
    if (t === contact - 20) contribution = relative;
    if (t === contact) {
      assert.ok(grip > 5 && relative > contribution + 1, label + '末段未释放锤头');
      if (backhand) assert.ok(speed > 10 && peaks[3].ms === contact - .5, '叉尖未在触靶时达峰');
      incidence = T.MathUtils.radToDeg(direction.angleTo(normal));
      assert.ok(incidence < (backhand ? 30 : 12), label + '入射角异常');
    }
  }
  console.log(label + ' · 腕角、掌柄角、入射角', [bend, angle, incidence].map(v => v.toFixed(1) + '°'));
  console.log('肩、肘、握点、' + (backhand ? '叉尖' : '平锤面') + '峰值',
    peaks.map((p, i) => p.ms + ' ms · ' + p.values[i].toFixed(2) + ' m/s'));
}

function checkCombos({ sample, R, L, signature, same, checkPose, checkContact }) {
  const glass = lantern.getObjectByName('Glass');
  const positions = () => [R.s.clone(), R.e.clone(), R.w.clone(), world(R.arm.anchor),
    L.s.clone(), L.e.clone(), L.w.clone(), world(L.arm.anchor),
    world(lantern), world(glass), hammer.facePosition(), hammer.clawPosition()];
  const velocity = (a, b, dt) => b.map((p, i) => p.clone().sub(a[i]).divideScalar(dt * mm));
  sample(0, false, true, false, 7);
  const guard = signature(), rest = hammer.facePosition();
  const pad = strikePad();
  sample(hammerDrafts[7].contact, true, true, false, 7);
  pad.align(hammer.facePosition(), bar.quaternion, true);
  sample(hammerDrafts[6].contact, true, true, false, 6);
  pad.overhead(hammer.facePosition(), bar.quaternion);
  const inspected = new Set();

  function check(hits, loop = false) {
    const combo = hammerCombo(hits, loop);
    const { duration, strikes } = combo;
    const label = '羊角锤' + hits.map(hit => hit ? '中' : '空').join('') + (loop ? '循环' : '');
    assert.deepEqual(strikes.map(s => s.version), [7, 8, 6].slice(0, hits.length));
    function read(t) {
      const step = combo.sample(t > duration ? t - duration : t);
      sample(step.elapsed, step.hit, true, false, step.version, step.transition);
      return positions();
    }
    read(0);
    const start = signature();
    if (!loop) same(guard, label + ' 起手');
    const last = read(duration - 1), end = read(duration);
    same(loop ? start : guard, label + ' 末帧');
    if (loop) assert.ok(last[3].distanceTo(end[3]) > 2 * mm, label + ' 循环握点失速');
    else assert.ok(velocity(last, end, 1).every(v => v.length() < .06), label + ' 收势未停稳');

    for (const [i, strike] of strikes.entries()) {
      const { version, hit, claw, at, hold } = strike, clip = hammerDrafts[version];
      assert.equal(hit, hits[i]);
      assert.equal(claw, version === 8);
      assert.equal(hold, hit ? clip.hold : 0);
      // Compare the moving take, including its last millisecond and
      // the result of hitting or missing, to the reviewed solo strike.
      const drive = clip.contact - ({ 6: 156, 7: 230, 8: 140 })[version];
      const point = claw ? hammer.clawPosition : hammer.facePosition;
      for (let dt = -drive; dt <= clip.hold; dt++) {
        const step = combo.sample(at + dt);
        assert.ok(step.version === version && step.elapsed === clip.contact + dt && step.hit === hit && !step.transition,
          label + ' 发力段被接续覆盖 @ ' + (at + dt));
      }
      let approach;
      for (const dt of [-drive, -1, 0, clip.hold]) {
        sample(clip.contact + dt, hit, true, false, version);
        const solo = signature();
        read(at + dt);
        if (dt === -1) approach = point();
        same(solo, label + ' 第' + (i + 1) + '击偏离单击 @ ' + (at + dt));
      }
      const after = point(), bail = world(lantern), light = world(glass);
      read(at);
      pad.sequence(at, strikes, duration, loop);
      const surface = padContact(pad, approach, point());
      assert.ok(hit ? surface && surface.point.distanceTo(point()) < mm :
        !surface || surface.distance > approach.distanceTo(point()) + 50 * mm, label + ' 靶面错位 @ ' + at);
      const travel = after.distanceTo(point());
      assert.ok(hit ? travel < tolerance : travel > 200 * mm, label + ' 命中停顿或挥空轨迹');
      assert.ok(bail.distanceTo(world(lantern)) > 15 * mm && light.distanceTo(world(glass)) > 15 * mm,
        label + ' 提灯随命中冻结');

      const next = strikes[i + 1];
      if (!next && !loop) break;
      let from, to;
      for (let t = at + hold; t < (next?.at ?? duration + strikes[0].at); t++) {
        if (!combo.sample(t % duration).transition) continue;
        from ??= t - 1;
        to = t + 1;
      }
      assert.ok(to > from, label + ' 缺少接续段');
      // Compare one-sided 3D velocities across both spline boundaries
      // and the clock change, including the wrap to the next cycle.
      for (const cut of [from, next?.start ?? duration, to]) {
        const dt = .01;
        const a = read(cut - dt), b = read(cut), c = read(cut + dt);
        const incoming = velocity(a, b, dt), outgoing = velocity(b, c, dt);
        assert.ok(incoming.every((v, j) => v.distanceTo(outgoing[j]) < .01), label + ' 接缝跳速 @ ' + cut);
      }
      // Each outgoing hit/miss has one distinct transition. Inspect
      // its solved arms every ms and the glove surfaces every 6 ms.
      const turn = version + ':' + hit;
      if (inspected.has(turn)) continue;
      inspected.add(turn);
      let previous = read(from), speed;
      const glove = fingers.map(b => b.quaternion.clone());
      for (let t = from + 1; t <= to; t++) {
        const current = read(t);
        checkPose(t);
        fingers.forEach((b, j) => {
          assert.ok(glove[j].angleTo(b.quaternion) < .01, label + ' ' + b.name + ' 握姿跳动 @ ' + t);
          glove[j].copy(b.quaternion);
        });
        if ((t - from) % 6 === 1) checkContact(t % duration, '衔接', label);
        assert.ok(hammer.facePosition().distanceTo(rest) > 30 * mm, label + ' 接续回到待机 @ ' + t);
        const delta = velocity(previous, current, 1);
        assert.ok(delta.every((v, j) => v.length() < 12 && (!speed || v.distanceTo(speed[j]) < .5)),
          label + ' 接续速度突变 @ ' + t);
        speed = delta;
        previous = current;
      }
    }
  }
  for (let mask = 0; mask < 8; mask++) {
    const hits = [1, 2, 4].map(bit => !!(mask & bit));
    if (mask < 4) check(hits.slice(0, 2));
    check(hits);
    check(hits, true);
  }
  pad.dispose();
  console.log('羊角锤两击 4 种、三击及循环各 8 种命中组合通过，逐毫秒检查 ' + inspected.size + ' 段接续。');
}

for (const [id, motion] of Object.entries(motions)) {
  await checkVersion(id, motion, 5);
  if (id === 'claw_hammer') {
    await checkVersion(id, motion, 6);
    await checkVersion(id, motion, 7);
    await checkVersion(id, motion, 8);
  }
}
console.log(Object.keys(motions).length + ' 件武器与提灯通过检查。共检查 ' + checked + ' 处间距，最大估算嵌入 ' + deepest.toFixed(2) + ' mm。');
if (review) console.log('可在第一人称下复核最深处 · ' + review);
