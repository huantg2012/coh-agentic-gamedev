// The same mount, GLBs, finger mixer, arm solver and grip controller used
// in the workshop. No test geometry and no dependency on a running server.
import assert from 'node:assert/strict';
import * as T from 'three';
import { gripModels } from './grip-models.mjs';
import { gripController } from '../../src/dev/showroom/grip/controller.ts';
import { bladeTake } from '../../src/dev/showroom/blade-take.ts';
import { bladeEdges } from '../../src/dev/showroom/blade-edges.ts';
import { bladeGrips, grips, hammerGrips } from '../../src/dev/showroom/grip/grasp-data.ts';
import { channels } from '../../src/dev/showroom/grip/pose.ts';
import { digits, mm, zones } from '../../src/dev/showroom/grip/contact.ts';
import { hammerDrafts } from '../../src/dev/showroom/hammer-take.ts';
import { hammerHeads } from '../../src/dev/showroom/hammer-heads.ts';
import { hammerCombo } from '../../src/dev/showroom/hammer-combo.ts';
import { hasMotionStudy } from '../../src/arsenal/motion-workshop.ts';
import { clubHeads } from '../../src/dev/showroom/club-heads.ts';
import { clubTake, crowbarTake } from '../../src/dev/showroom/crowbar-take.ts';
import { shortSpearTake, spearTake } from '../../src/dev/showroom/short-spear.ts';
import { spearHeads } from '../../src/dev/showroom/spear-heads.ts';
import { spearLift, spearPunch } from '../../src/dev/showroom/short-spear-follow.ts';
import { applyCut, applyTurn } from '../../src/dev/weapon-motion/impact-view.ts';
import { thrustLead } from '../../src/systems/motion/thrust.ts';
import { practiceContact, sweepEdge } from '../../src/dev/weapon-motion/practice-contact.ts';
import { handScale } from '../../src/systems/crystal/gear-hand.ts';
import { demonstratedStrokes } from '../../src/dev/showroom/crowbar-demonstration.ts';
import { strikePad } from '../../src/dev/showroom/strike-pad.ts';
import { measureSpeeds } from '../../src/dev/showroom/speed-series.ts';
import { poseAt } from '../../src/systems/arsenal/choreography.ts';
import { motions, deployment } from '../../src/systems/arsenal/motion.ts';
import { catalog } from '../../src/systems/arsenal/catalog.ts';
import { describe, trial } from '../../src/systems/arsenal/describe.ts';
import { weaponJoints } from '../../src/systems/arsenal/articulation.ts';
import { combos } from '../../src/generated/arsenal-data.ts';
import { gradedModelId } from '../../src/systems/outfit/catalog.ts';
import { landmarkPositions } from '../outfit/dye/landmarks.mjs';

// Pass one or more IDs to isolate a take while fitting its geometry.
const grade = Number(process.env.ARSENAL_DYE ?? 0);
assert([0,1,2,3,4].includes(grade));
const ids = process.argv.length > 2 ? process.argv.slice(2)
  : grade ? combos.map(b => b.id) : Object.keys(motions);
if (grade) for (const id of ids) assert.equal(gradedModelId(id, grade), id + '_d' + grade);
const models = await gripModels(grade);
const { hands, frame, bar, lantern, mount } = models;
// An approved point must still belong to the same material primitive.
// Index buffers are new for each sculpt. Re-bind by exact Float32 equality,
// without changing the source GLB, any contact point or any tolerance.
const source = new Map();
function vertexIndex(id, primitive, index) {
  if (!grade) return index;
  if (!source.has(id)) source.set(id, landmarkPositions(id));
  const { marks, count } = source.get(id);
  const [x, y, z] = marks.get(index % count);
  const { position } = primitive.geometry.attributes;
  for (const i of primitive.geometry.index.array) {
    if (position.getX(i) === x && position.getY(i) === y && position.getZ(i) === z) return i;
  }
  assert.fail(primitive.name + ' 缺少原触点 #' + index);
}
function spearSurface(id) {
  const head = spearHeads[id];
  if (!grade) return head;
  const mesh = head.mesh.replace(id, gradedModelId(id, grade));
  const primitive = bar.getObjectByName(mesh);
  const rebind = i => vertexIndex(id, primitive, i);
  return { ...head, mesh, vertex: rebind(head.vertex), edgeVertices: head.edgeVertices.map(rebind) };
}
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
const hammers = Object.keys(motions).filter(id => catalog[id].type === '锤' && id !== 'flail').sort();
const clubs = Object.keys(motions).filter(id => catalog[id].type === '棍' && hasMotionStudy(id));
const blades = Object.keys(motions).filter(id => catalog[id].type === '刀').sort();
assert.deepEqual(Object.keys(bladeEdges).sort(), blades);
assert.deepEqual(Object.keys(bladeGrips).sort(), blades);
const spears = Object.keys(motions).filter(id => catalog[id].type === '矛').sort();
assert.deepEqual(Object.keys(spearHeads).sort(), spears);
if (process.argv.length <= 2) assert.deepEqual(Object.keys(clubHeads).sort(), clubs.filter(id => id !== 'crowbar').sort());
assert.deepEqual(Object.keys(hammerHeads).sort(), hammers);
assert.deepEqual(Object.keys(hammerGrips).sort(), hammers.filter(id => id !== 'claw_hammer'));
for (const table of [...Object.values(grips), ...Object.values(hammerGrips), ...Object.values(bladeGrips)]) {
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

async function checkVersion(id, motion, version, edition = spears.includes(id) ? 'turn' : 'windup') {
  const articulate = weaponJoints(await mount(id, version >= 6 && !!hammerHeads[id]));
  const { hammer } = models;
  const grip = gripController(hands, id, shoulders, bar, lantern);
  const club = version >= 6 && clubs.includes(id)
    ? id === 'crowbar' ? crowbarTake(grip, bar, lantern, edition) : clubTake(grip, bar, lantern, id, edition)
    : undefined;
  const isSpear = spears.includes(id);
  const spear = version >= 6 && isSpear
    ? edition === 'impact' || edition === 'turn' ? spearTake(grip, bar, lantern, id, edition) : shortSpearTake(grip, bar, lantern, edition)
    : undefined;
  if (spear) assert.equal(!!spear.contact?.drive, edition === 'impact' || edition === 'turn', catalog[id].name + '版本错位');
  const blade = version >= 6 && blades.includes(id) ? bladeTake(grip, bar, lantern, id) : undefined;
  const rig = club ?? spear ?? blade;
  const preview = !!(hammer || rig);
  const plan = describe(trial(catalog[id], 0), false, true).a;
  const claw = id === 'claw_hammer';
  const variant = hammer && !claw;
  const stroke = version === 7 || version === 8;
  const timing = rig ? rig.clips[version] : hammer ? hammerDrafts[version] : plan;
  const name = preview ? catalog[id].name + ' V' + version : id;
  const { interval, contact } = timing;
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
    frame.elapsedMs = preview ? 0 : t + (second ? interval : 0);
    const attack = frame.player.attack = poseAt(plan, preview ? 0 : t, hit, second ? 2 : 1);
    hands.sample(frame, 0, 0);
    articulate?.(attack);
    if (rig) {
      rig.sample(draft, t, hit, transition);
    } else if (hammer) {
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
    } else if (!preview) assert.ok(aim.distanceTo(marker(second)) < tolerance, id + ' 攻击点发生偏移');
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
      const part = hand === R ? '右' : '左';
      assert.ok(bend < (preview || isSpear ? 23 : 46), name + part + '腕弯折 ' + bend + '° @ ' + t);
      if (isSpear || blade) {
        // The old hook spear passed the bend check at 7° with the hand
        // turned over 140° relative to the elbow. Check both freedoms in
        // the solved skeleton, including windups, misses and hand-offs.
        const turn = hand.forearmTurn();
        assert.ok(turn !== undefined && turn < 80, name + part + '前臂转角 ' + turn + '° @ ' + t);
      }
    }
    assert.ok(fingers.every((b, i) => Math.abs(b.position.length() - lengths[i]) < tolerance));
  }
  function checkContact(t, clip, take = name) {
    for (const hand of [R, L]) {
      hand.contacts(preview).forEach(({ gap, finger }, i) => {
        const kind = hand === L ? '左手' : '右手';
        const label = take + ' ' + kind + zones[i] + ' ' + gap.toFixed(2) + ' mm · ' + clip + ' @ ' + t;
        assert.ok(Number.isFinite(gap), label);
        // A buried contact can help sell a tight grip. Report the frame
        // for first-person review. Depth alone cannot tell if it is visible.
        if (!finger && -gap > deepest) {
          deepest = -gap;
          review = take + ' ' + kind + zones[i] + ' · ' + clip + ' ' + t + ' ms';
        }
        if (preview || hand === L || (i >= 1 && i <= 3)) assert.ok(gap < 2, label);
        checked++;
      });
    }
  }
  function walk(hit, visit) {
    let old;
    const step = version >= 6 || isSpear ? 1 : 2;
    for (let t = 0; t <= interval; t += step) {
      sample(t, hit);
      checkPose(t);
      if (old) assert.ok(R.e.distanceTo(old) / (mm * step) < 15, name + ' 肘部跳动 @ ' + t);
      if (hammer && version === 6 && t >= 287 && t <= 520) {
        assert.ok(R.e.y <= old.y + tolerance, name + ' 肘部回顶 @ ' + t);
      }
      old = R.e.clone();
      if (variant || rig) {
        if (t % 12 === 0 || t === contact || t === contact + timing.hold) checkContact(t, hit ? '命中' : '挥空');
      } else if (stroke || (version === 6 && t >= 350 && t <= 490)) checkContact(t, hit ? '命中' : '挥空');
      else if (!hit && t % (claw ? 6 : 32) === 0) checkContact(t, '挥空');
      visit?.(t);
    }
  }
  if (stroke || variant || rig) {
    if (blade) checkCut({ id, blade, sample, walk, R, signature, same, timing, version });
    else if (spear) checkThrust({ id, spear, sample, walk, R, signature, same, timing, version });
    else if (club) checkSweep({ id, club, sample, walk, R, signature, same, timing, version });
    else if (claw) checkStroke({ hammer, sample, walk, R, signature, same, timing, backhand: version === 8 });
    else for (const hit of [true, false]) walk(hit);
    if (version === 8) checkCombos({ id, hammer, rig, sample, R, L, signature, same, checkPose, checkContact });
    grip.restore();
    return;
  }
  sample(contact, true, false);
  const original = signature();
  if (isSpear) {
    for (const hit of [false, true]) {
      for (let t = 0; t <= interval; t++) {
        sample(t, hit, false);
        checkPose(t);
      }
    }
  }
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
    const face = hammer.front.position();
    const fixed = fingers.slice(15).map(b => b.quaternion.clone());
    for (let t = contact; t <= contact + timing.hold; t++) {
      sample(t, true);
      assert.ok(hammer.front.position().distanceTo(face) < tolerance);
      assert.ok(fixed.every((q, i) => q.angleTo(fingers[i + 15].quaternion) < tolerance));
    }
    let elbow;
    const series = measureSpeeds([0, contact, contact + timing.hold, interval], 1, mm * 1000, t => {
      sample(t, true, false);
      const head = hammer.front.position(), shoulder = R.s.clone();
      const normal = new T.Vector3(0, 0, 1).applyQuaternion(bar.quaternion);
      sample(t, true);
      assert.ok(head.distanceTo(hammer.front.position()) < tolerance && shoulder.distanceTo(R.s) < tolerance, name + ' 锤面或肩轨迹偏移');
      assert.ok(normal.distanceTo(new T.Vector3(0, 0, 1).applyQuaternion(bar.quaternion)) < tolerance, name + ' 锤面方向偏移');
      if (t >= 287 && t <= contact) {
        if (elbow) assert.ok(R.e.y <= elbow.y + tolerance && R.e.z <= elbow.z + tolerance, '命中前顶肘');
        elbow = R.e.clone();
      }
      return [R.s, R.e, world(R.arm.anchor), hammer.front.position()];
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

function clawContact(hammer, sample, from, tip) {
  const mesh = bar.getObjectByName(gradedModelId('claw_hammer', grade) + '_7');
  const vertex = i => mesh.localToWorld(mesh.getVertexPosition(vertexIndex('claw_hammer', mesh, i), new T.Vector3()));
  assert.ok(vertex(10371).distanceTo(tip) < tolerance && bar.localToWorld(hammer.back.mounted.clone()).distanceTo(tip) < tolerance,
    '羊角轨迹未跟踪实际叉尖');
  const other = vertex(12392), face = hammer.front.position();
  const pad = strikePad();
  sample(hammerDrafts[7].contact, true, true, false, 7);
  pad.align(hammer.front.position(), bar.quaternion, true);
  const hit = padContact(pad, from, tip);
  assert.ok(hit && hit.point.distanceTo(tip) < mm, '叉尖与靶面偏差超过 1 mm');
  const inward = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).negate();
  assert.ok(tip.clone().sub(other).dot(inward) > 8 * mm && tip.clone().sub(face).dot(inward) > 80 * mm,
    '另一叉尖或平锤面抢先触靶');
  console.log('羊角叉尖距靶面', (hit.point.distanceTo(tip) / mm).toFixed(2), 'mm');
  pad.dispose();
  return inward;
}

function checkStroke({ hammer, sample, walk, R, signature, same, timing, backhand }) {
  const { interval, contact, hold } = timing;
  const label = backhand ? '反手回击' : '正手斜砸';
  const point = backhand ? hammer.back.position : hammer.front.position;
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
  const normal = backhand ? clawContact(hammer, sample, path[contact - 1][3], head) : bar.getWorldDirection(new T.Vector3()).negate();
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

// A pad aligned to a wrong marker can still pass the contact check. Measure
// both ends against the mounted GLB independently, including bevels and tips.
function checkHead(id, hammer) {
  const model = bar.getObjectByName(id);
  model.updateWorldMatrix(true, true);
  const axis = new T.Vector3(1, 0, 0).transformDirection(model.matrixWorld);
  const tri = new T.Triangle(), near = new T.Vector3();
  const ends = [hammer.front.position(), hammer.back.position()];
  const gaps = [Infinity, Infinity];
  let left = Infinity, right = -Infinity;
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { index, attributes: { position } } = mesh.geometry;
    const vertex = (i, v) => {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      const x = v.dot(axis);
      left = Math.min(left, x);
      right = Math.max(right, x);
    };
    for (let i = 0, n = index?.count ?? position.count; i < n; i += 3) {
      vertex(i, tri.a);
      vertex(i + 1, tri.b);
      vertex(i + 2, tri.c);
      for (const [j, end] of ends.entries()) {
        const distance = tri.closestPointToPoint(end, near).distanceTo(end);
        if (distance < gaps[j]) gaps[j] = distance;
      }
    }
  });
  assert.ok(gaps.every(d => d < mm), id + ' 攻击点偏离模型表面 ' + gaps.map(d => (d / mm).toFixed(2)) + ' mm');
  // The rising stroke can catch the rim, up to 8.3 mm inboard on the mallet.
  assert.ok(ends[0].dot(axis) - left < 2 * mm && right - ends[1].dot(axis) < 10 * mm, id + ' 未跟踪锤头两端');
}

// Read a fixed point on the actual projecting butt, and verify that the
// published impact vertex is still the declared one in the mounted GLB.
function checkClubGeometry(id, version, point) {
  if (id === 'crowbar') return () => bar.localToWorld(new T.Vector3(0, -.606, 0));
  const spec = clubHeads[id].points[version];
  const model = bar.getObjectByName(id);
  bar.updateWorldMatrix(true, true);
  const inverse = bar.matrixWorld.clone().invert();
  const p = new T.Vector3(), back = new T.Vector3(0, Infinity, 0);
  let first = 0, found = false, original = 0;
  const size = grade ? landmarkPositions(id).count : 0;
  model.traverse(obj => {
    if (!obj.isMesh) return;
    const { position } = obj.geometry.attributes;
    const local = inverse.clone().multiply(obj.matrixWorld);
    const target = grade ? (spec.vertex >= original && spec.vertex < original + size
      ? vertexIndex(id, obj, spec.vertex) : -1) : spec.vertex - first;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(local);
      if (p.y < back.y) back.copy(p);
      if (i === target) {
        assert.ok(!obj.geometry.index || obj.geometry.index.array.includes(i), id + ' 跟踪点不属于已装配表面');
        assert.ok(p.distanceTo(new T.Vector3(...spec.point)) < .01 * mm &&
          p.clone().applyMatrix4(bar.matrixWorld).distanceTo(point()) < .01 * mm,
          id + ' 实体触点与已标注顶点不符 ' + spec.vertex);
        found = true;
      }
    }
    first += position.count;
    original += size;
  });
  assert.ok(found, id + ' 找不到已标注顶点 ' + spec.vertex);
  // Measure seam velocity at the actual butt. The coarse clearance line
  // follows the handle axis, not a diagonal from an offset crook to the
  // tip. club-contact.mjs tests those projecting surfaces independently.
  return (onAxis = false) => bar.localToWorld(onAxis ? new T.Vector3(0, back.y, 0) : back.clone());
}

function sweepClearance(R, back) {
  const glass = lantern.getObjectByName('Glass');
  const axis = new T.Line3(), closest = new T.Vector3();
  return ({ position, label }, t) => {
    // Include the projecting butt when the right fist folds across the bail.
    axis.set(back(true), position());
    const lamp = [world(lantern), world(glass)];
    for (const p of lamp) {
      assert.ok(axis.closestPointToPoint(p, true, closest).distanceTo(p) > 100 * mm, label + ' 侵入提灯范围 @ ' + t);
    }
    const visible = [axis.start, axis.end, world(R.arm.anchor), ...lamp].some(p => {
      const q = p.clone().project(hands.eye);
      return Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && Math.abs(q.z) <= 1;
    });
    assert.ok(visible, label + ' 双手、武器和灯同时出画 @ ' + t);
  };
}

// Carry the knuckle line along the forearm first, then measure the
// remaining rotation about it. Bending the elbow alone contributes zero.
function checkHandLead(R, path, sample, version, contact, label) {
  const joint = name => world(R.arm.rig.getObjectByName('R_' + name));
  let fore, knuckles, twist = 0;
  for (let t = contact - 60; t <= contact; t++) {
    sample(t, false);
    const across = joint('index1').sub(joint('little1')).projectOnPlane(R.fore).normalize();
    if (fore) {
      knuckles.applyQuaternion(new T.Quaternion().setFromUnitVectors(fore, R.fore));
      twist += T.MathUtils.radToDeg(knuckles.angleTo(across));
    }
    fore = R.fore.clone();
    knuckles = across;
  }
  assert.ok(twist < 27 && R.angles()[0] < 14, label + ' 临近触靶时翻手或折腕');
  const [, , grip, point] = path[contact];
  const palm = joint('thumb3').sub(joint('middle1')).normalize().dot(grip.clone().normalize().negate());
  assert.ok(version === 8 ? palm < -.15 : palm > .6, label + ' 掌面朝向不符');

  // Check both camera-space displacement and actual distance along the
  // moving grip. Depth alone must not reverse the apparent order.
  const screen = p => p.clone().project(hands.eye).setZ(0);
  const offset = screen(point).sub(screen(grip));
  if (version === 7) assert.ok(offset.x > .16 && offset.y > .42, '斜扫时触点应在右拳的右上方');
  if (version === 8) assert.ok(offset.x < -.34 && Math.abs(offset.y) < .08, '回扫时触点应横在右拳左侧');
  if (version === 6) assert.ok(Math.abs(offset.x) < .05 && offset.y > .56, '挥落时触点应在右拳正上方');
  let lead;
  for (const dt of [17, 34]) {
    const [, , start, end] = path[contact - dt];
    const motion = grip.clone().sub(start).normalize();
    lead = grip.clone().sub(point).dot(motion) / mm;
    assert.ok(lead > 100 && screen(grip).sub(screen(start)).dot(offset) < 0,
      label + ' 最后 ' + dt + ' ms 握点领先不足 ' + lead.toFixed(1) + ' mm');
    for (const chord of [motion, point.clone().sub(end).normalize()]) {
      if (version === 7) assert.ok(chord.x < -.5 && chord.y < -.4, '斜扫应同向左下');
      if (version === 8) assert.ok(chord.x > .7 && chord.y > .1, '反手应同向右上');
      if (version === 6) assert.ok(Math.abs(chord.x) < .3 && chord.y < -.7, '挥落应同向下行');
    }
  }
  console.log(label, '最后 34 ms 握点领先', lead.toFixed(1), 'mm，最后 60 ms 绕前臂转动', twist.toFixed(1) + '°');
}

// Compare the club with both raised rings, including faces whose corners
// are clear of the thread. Interpolate the same polygon used by TorusGeometry.
// The extra half-step covers the gaps between successive sample centres.
function crownStitches(target) {
  const pad = strikePad();
  pad.alignSweeps(target);
  const rings = pad.marks.map(mark => {
    const { radius, tube, tubularSegments } = mark.geometry.parameters;
    const step = 2 * Math.PI / tubularSegments;
    const vertex = i => mark.localToWorld(new T.Vector3(radius * Math.cos(step * i), radius * Math.sin(step * i), 0));
    const centers = [];
    const pieces = 8;
    for (let i = 0; i < tubularSegments; i++) {
      const a = vertex(i), b = vertex(i + 1);
      for (let j = 0; j < pieces; j++) centers.push(a.clone().lerp(b, j / pieces));
    }
    const bound = tube + centers[0].distanceTo(centers[1]) / 2;
    return { centers, bound, reach: centers[0].distanceTo(target) + bound };
  });
  pad.dispose();
  return rings;
}

function checkSweep({ id, club, sample, walk, R, signature, same, timing, version }) {
  const { contact, hold, interval } = timing;
  const heavy = club.edition === 'impact';
  const point = club.points[version];
  const { position } = point;
  const label = catalog[id].name + ' ' + point.label;
  sample(contact, true);
  const back = checkClubGeometry(id, version, position);
  const path = [], clearance = sweepClearance(R, back);
  const closest = new T.Vector3();
  const capture = () => [R.s.clone(), R.e.clone(), world(R.arm.anchor), position()];
  walk(false, t => {
    path.push(capture());
    clearance(point, t);
  });
  const rest = signature();
  sample(contact, false);
  const impact = signature();
  const locked = fingers.slice(15).map(joint => joint.quaternion.clone());
  walk(true, t => {
    clearance(point, t);
    if (t === contact) same(impact);
    if (t <= contact + hold) {
      const expected = path[Math.min(contact, t)];
      assert.ok(capture().every((p, i) => p.distanceTo(expected[i]) < tolerance), label + ' 提前变轨或承力滑动 @ ' + t);
      if (t >= contact) assert.ok(locked.every((q, i) => q.angleTo(fingers[i + 15].quaternion) < tolerance));
    }
  });
  same(rest, label + ' 收势不同');
  sample(0, false);
  const initial = signature();
  if (version === 7) same(rest);
  else {
    // A solo follow-up inherits both fists, forearms and lantern.
    const handoff = version === 8 ? (heavy ? 440 : 484) : (heavy ? 375 : 413);
    sample(handoff, true, true, false, version === 8 ? 7 : 8);
    same(initial, label + ' 起手没有继承上一击收势');
  }
  if (version === 8 && club.finish === 'sweep') {
    const hand = path[120][2];
    assert.ok(hand.x < -200 * mm && hand.y > path[0][2].y + 115 * mm, '回扫前没有在对侧收肘提手');
  } else if (version === 8) {
    assert.ok(path[100][2].x < -185 * mm && path[100][2].y < -190 * mm, '反手没有从左下方带出');
  }
  // The hook may travel beyond the crop during loading. Keep the fist
  // inside the player's view so the change of direction remains visible.
  for (let t = contact - 130; t <= contact - 100; t++) {
    const p = path[t][2].clone().project(hands.eye);
    assert.ok(Math.abs(p.x) < .9 && Math.abs(p.y) < .9, label + ' 蓄力时握点贴边 @ ' + t);
  }
  const series = measureSpeeds([0, contact], 1, mm * 1000, t => path[t]);
  series.peaks.forEach(({ ms, values }, i) => {
    if (!i) return;
    const prior = series.peaks[i - 1];
    assert.ok(ms > prior.ms && values[i] > prior.values[i - 1], label + ' 发力次序');
  });
  for (let t = contact - 69.5; t < contact; t++) {
    assert.ok(series.at(t)[3] > series.at(t - 1)[3], label + ' 接触前掉速 @ ' + t);
  }
  if (club.finish === 'drop') checkHandLead(R, path, sample, version, contact, label);
  if (club.edition === 'windup' || heavy) {
    const source = demonstratedStrokes[version];
    const expected = heavy ? { 7: [272, 56, 782], 8: [206, 48, 698], 6: [294, 84, 950] }[version]
      : [source.contact, source.hold, source.interval];
    assert.deepEqual([contact, hold, interval], expected);
    if (heavy) assert.ok(series.at(contact - .5)[3] > ({ 7: 16, 8: 16.5, 6: 19 })[version], label + ' 重击末速不足');
    for (const hit of [false, true]) {
      const pose = clip => clip.poseAt(clip.contact, hit, new Float64Array(13));
      const actual = pose(timing), reference = pose(source);
      if (id === 'crowbar') assert.deepEqual(actual, reference, label + ' 加大蓄势改变了触靶姿势');
      else {
        const { stance } = clubHeads[id].points[version];
        assert.ok(stance.every((v, i) => Math.abs(actual[i + 1] - reference[i + 1] - v) < tolerance),
          label + ' 触靶时肩肘位置与适配数据不符');
      }
    }
    // The miss must carry the faster incoming tangent through contact.
    const dt = heavy ? .01 : 1;
    sample(contact - dt, false);
    const before = path[contact][3].clone().sub(position()).divideScalar(dt);
    sample(contact + dt, false);
    const after = position().sub(path[contact][3]).divideScalar(dt);
    assert.ok(before.distanceTo(after) < (heavy ? .01 : .25) * mm, label + ' 挥空在触靶时刻跳速');
  }
  sample(contact, true);
  assert.ok(R.e.y < R.s.y && R.e.y + 35 * mm < R.w.y && sleeveRise(R) < .06, label + ' 命中时顶肘');
  const p = position(), inward = club.target.clone().sub(p).normalize();
  const travel = p.clone().sub(path[contact - 1][3]).normalize();
  const incidence = T.MathUtils.radToDeg(inward.angleTo(travel));
  if (club.finish === 'sweep') {
    assert.ok(incidence < 16 && (version === 8 ? travel.x > .9 : travel.x < -.78), label + ' 入射方向异常');
    assert.ok(version === 7 ? travel.y < -.4 : Math.abs(travel.y) < .3, label + ' 扫击平面异常');
  } else {
    assert.ok(incidence < 30 && travel.z < -.45, label + ' 攻击部位擦过靶面');
  }
  // The trailing butt can cross the infinite tangent plane well outside
  // the head. Test the closest point on every triangle against the crown,
  // including both prongs and the collar. Retain the old plane test too.
  const face = new T.Triangle();
  const radius = p.distanceTo(club.target);
  const stitches = club.finish === 'drop' ? crownStitches(club.target) : [];
  let gap = Infinity, depth = -Infinity, distance = Infinity;
  bar.updateWorldMatrix(true, true);
  bar.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { index, attributes: { position } } = mesh.geometry;
    const read = (v, i) => {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      gap = Math.min(gap, v.distanceTo(p));
      depth = Math.max(depth, closest.subVectors(v, p).dot(inward));
    };
    for (let i = 0, n = index?.count ?? position.count; i < n; i += 3) {
      read(face.a, i);
      read(face.b, i + 1);
      read(face.c, i + 2);
      // Some exported seams repeat a vertex and have no surface.
      if (!face.getArea()) continue;
      face.closestPointToPoint(club.target, closest);
      const d = closest.distanceTo(club.target);
      distance = Math.min(distance, d);
      for (const { centers, bound, reach } of stitches) {
        if (d > reach) continue;
        for (const center of centers) {
          face.closestPointToPoint(center, closest);
          assert.ok(closest.distanceTo(center) > bound, label + ' 触及靶环绣线');
        }
      }
    }
  });
  if (club.finish === 'sweep') assert.ok(depth < .01 * mm, label + ' 越过切平面');
  assert.ok(gap < .01 * mm && Math.abs(distance - radius) < .01 * mm, label + ' 跟踪点偏离最先接触的实体表面');
  sample(contact + hold + 20, true);
  assert.ok(position().sub(p).dot(inward) < -12 * mm, label + ' 命中后没有先脱离靶面');
  sample(interval, true);
  same(rest);
  console.log(label, '入射角', incidence.toFixed(1) + '°，肩、肘、握点、触点峰值',
    series.peaks.map((p, i) => p.ms + ' ms · ' + p.values[i].toFixed(2) + ' m/s'));
}

// Match what the player sees in a 900 × 600 viewport. Measure displacement
// from contact to braking, not total path length (a shake can inflate that).
function spearView(t, hit, moving, beat = 2) {
  const eye = hands.eye.clone();
  eye.aspect = 900 / 600;
  eye.updateProjectionMatrix();
  if (moving) applyTurn(eye, t, hit, beat);
  eye.updateMatrixWorld();
  return eye;
}

function checkSpearRest(t, hit, label, beat = 2) {
  const eye = spearView(t, hit, true, beat);
  assert.ok(eye.position.distanceTo(hands.eye.position) < tolerance &&
    eye.quaternion.angleTo(hands.eye.quaternion) < tolerance, label + ' 收招时镜头未复位');
}

function checkSpearView(positions, hit, stop, label, beat) {
  function measure(t, moving) {
    const camera = spearView(t, hit, moving, beat);
    const project = (p, part) => {
      const { x, y, z } = p.project(camera);
      assert.ok(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 1, label + ' ' + part + '出画 @ +' + t);
      return new T.Vector2(450 * (1 + x), 300 * (1 - y));
    };
    const [, , fist, tip] = positions(t);
    // The off hand swings away on the two lower thrusts. Its bail may
    // leave the left edge but must stay clear of the thrust line.
    if (beat === 2) project(world(lantern), '提梁');
    else assert.ok(world(lantern).project(camera).x < -.42, label + ' 提灯遮住刺击路线');
    return { eye: camera.position, fist: project(fist, '握点'), tip: project(tip, '矛尖') };
  }
  for (const moving of [false, true]) {
    const start = measure(0, moving), early = measure(34, moving), end = measure(stop, moving);
    const fist = end.fist.distanceTo(start.fist), tip = end.tip.distanceTo(start.tip);
    const view = label + (moving ? ' 跟随镜头' : ' 固定镜头');
    const minFist = beat === 2 ? (moving ? 160 : 130) : (moving ? 130 : 120);
    const minTip = beat === 2 ? (moving ? 85 : 60) : (moving ? 72 : 50);
    assert.ok(fist > minFist && tip > minTip, view + ' 触靶后前送不明显 ' + [fist, tip]);
    if (beat === 0) assert.ok(end.tip.x < start.tip.x - 49, view + ' 正刺没有贯向内侧');
    if (beat === 1) assert.ok(end.tip.y < start.tip.y - 52, view + ' 反手上刺被镜头抵消');
    assert.ok(end.fist.distanceTo(early.fist) > 35 && end.tip.distanceTo(early.tip) > 15,
      view + ' 触靶后两帧就已收住');
    if (moving) assert.ok(start.eye.z - end.eye.z > [55, 65, 75][beat] * mm, view + ' 缺少身体前冲');
    console.log(view + ' 过靶至制动，拳和矛尖位移（px）', fist.toFixed(1), tip.toFixed(1));
  }
}

function spearReach(distance, drive) {
  return drive ? distance > 250 * mm && distance < 300 * mm : distance > 52 * mm && distance < 57 * mm;
}

function spearButt(id) {
  return () => bar.localToWorld(new T.Vector3(0, spearHeads[id].tailY, 0));
}

function checkPracticeThrust(id, spear, version, mesh, sample, label, spec) {
  const arc = spear.sweep(version, spec);
  const indices = [spec.vertex, ...spec.edgeVertices];
  for (const i of indices) assert.ok(mesh.geometry.index.array.includes(i), label + ' 矛头顶点错位 ' + i);
  for (const [i, row] of arc.entries()) {
    sample(spear.clips[version].contact - 48 + 6 * i, false);
    assert.equal(row.length, indices.length);
    for (const [j, p] of row.entries()) {
      const vertex = mesh.localToWorld(mesh.getVertexPosition(indices[j], new T.Vector3()));
      assert.ok(p.distanceTo(vertex) < tolerance, label + ' 试打轨迹偏离矛头');
    }
  }
  const pad = strikePad(), player = new T.Object3D();
  pad.alignThrusts(spear.target, spear.contact);
  pad.root.scale.setScalar(1 / handScale);
  pad.root.position.divideScalar(handScale);
  const test = practiceContact(pad.root);
  const touch = (path = arc) => sweepEdge(path, player, test)?.part;
  assert.equal(touch(), version === 7 ? '躯干' : '头部', label + ' 起始距离');
  player.position.z = .45;
  assert.equal(touch(), undefined, label + ' 超出矛尖仍命中');
  if (version === 7) {
    player.position.set(.2, 0, -.34);
    assert.equal(touch(), undefined, label + ' 误把视点到矛尖的空隙算作命中');
  }
  if (id === 'trident' && version === 8) {
    for (const [x, z, tooth, part] of [[-.2, -.16, 1, '肩部'], [.1, 0, 2, '头部']]) {
      player.position.set(x, 0, z);
      assert.equal(touch(arc.map(row => [row[0]])), undefined, label + ' 中齿应擦空');
      assert.equal(touch(arc.map(row => [row[tooth]])), part, label + ' 侧齿漏判');
      assert.equal(touch(), part, label + ' 侧齿命中位置错误');
    }
  }
  player.rotation.y = Math.PI;
  assert.equal(touch(), undefined, label + ' 背对假人仍命中');
  pad.dispose();
}

function pushed(distance, rising) {
  const expected = rising ? 243.5 : 216.6;
  return Math.abs(distance / mm - expected) < 1;
}

function checkThrust({ id, spear, sample, walk, R, signature, same, timing, version }) {
  const { contact, hold } = timing;
  const turning = !!spear.contact?.lift, lift = turning && version === 8;
  const punch = turning && version === 7;
  const follow = lift ? spearLift : punch ? spearPunch : version === 6 && spear.follow;
  const point = spear.points[version];
  const driving = spear.contact?.drive;
  const label = catalog[id].name + ' ' + (turning ? '转体版 ' : driving ? '重刺版 ' : spear.follow ? '让位版 ' : '定格版 ') +
    (turning ? { 7: '引肘正刺', 8: '反手上刺', 6: '高位突击' } : { 7: '中线平刺', 8: '沉身低刺', 6: '提手重刺' })[version];
  const spec = spearSurface(id);
  const mesh = bar.getObjectByName(spec.mesh);
  if (turning) checkPracticeThrust(id, spear, version, mesh, sample, label, spec);
  const clearance = sweepClearance(R, spearButt(id));
  const approach = [];
  sample(0, false, true, false, 7);
  const rest = signature();
  const positions = () => [R.s.clone(), R.e.clone(), world(R.arm.anchor), point.position()];
  walk(false, ms => {
    clearance(point, ms);
    if (ms <= contact) approach.push(signature());
  });
  same(rest, label + ' 挥空后没有回到待机');
  sample(contact, false);
  const end = positions(), tip = point.position(), axis = R.shaft.clone();
  assert.ok(mesh?.geometry.index.array.includes(spec.vertex) &&
    mesh.localToWorld(mesh.getVertexPosition(spec.vertex, new T.Vector3())).distanceTo(tip) < tolerance,
    label + ' ' + spec.label + '顶点 ' + spec.vertex);
  // In mounted space the tines and guard span X. The hook projects
  // towards -X, so its back should be turned up during the thrust.
  const across = new T.Vector3(1, 0, 0).applyQuaternion(bar.quaternion);
  if (id === 'trident' || id === 'boar_spear') {
    assert.ok(lift ? across.x < -.88 && across.y > .33 : Math.abs(across.y) < .16, label + ' 叉齿或横挡与手掌朝向不符');
  }
  if (id === 'hook_spear') assert.ok(lift ? across.y > .65 : across.y < -.9, label + ' 倒钩方向错误');
  if (lift) {
    assert.ok(axis.x > .2 && axis.y > .6 && axis.z < -.7 && R.e.x > .1 && end[2].x < -.35, label + ' 肘、拳或杆尾方向错误');
    const a = world(R.arm.rig.getObjectByName('R_index1')), b = world(R.arm.rig.getObjectByName('R_little1'));
    assert.ok(a.y > b.y && a.x > b.x, label + ' 虎口没有随杆转向右上');
  }
  assert.ok(R.angles()[0] < 12 && R.e.y < R.w.y, label + ' 触靶时顶腕或顶肘');
  // A push must keep the point ahead of the knuckles along the actual
  // direction of travel. Compare vectors, not the four peak speeds.
  sample(contact - 34, false);
  const start = positions(), move = end.map((p, i) => p.clone().sub(start[i]));
  assert.ok(move.every(d => d.dot(axis) > 0) && move[2].angleTo(axis) < .001 &&
    move[2].distanceTo(move[3]) < tolerance && tip.clone().sub(end[2]).dot(axis) > 400 * mm, label + ' 临近接触时偏离矛轴');
  const lead = punch || lift ? thrustLead : 34;
  sample(contact - lead, false);
  let before = point.position(), last = 0;
  for (let ms = contact - lead + 1; ms <= contact; ms++) {
    sample(ms, false);
    const p = point.position(), speed = p.distanceTo(before) / mm;
    assert.ok(speed > last && R.shaft.angleTo(axis) < tolerance, label + ' 矛尖提前减速或转向 @ ' + ms);
    last = speed;
    before = p;
  }
  const dt = .001;
  sample(contact - dt, false);
  const incoming = tip.clone().sub(point.position());
  sample(contact + dt, false);
  assert.ok(point.position().sub(tip).distanceTo(incoming) / (dt * mm) < .001, label + ' 挥空在落点跳速');
  if (follow) {
    sample(contact - 100, false);
    const drive = tip.clone().sub(point.position()).dot(axis);
    assert.ok(move[3].dot(axis) < .7 * drive && last > 9.4, label + ' 发力再次挤到最后两帧或丢失末速');
    let previous = tip.clone(), speed = last + .2;
    for (let t = 1; t <= follow.missStop; t++) {
      sample(contact + t, false);
      const p = point.position(), delta = p.clone().sub(previous);
      assert.ok(delta.dot(axis) > 0 && delta.length() / mm < speed && R.shaft.angleTo(axis) < tolerance,
        label + ' 挥空没有沿轴连续减速 @ +' + t);
      if (driving) assert.ok(R.w.distanceTo(R.s) < 550 * mm, label + ' 挥空时肘已绷直 @ +' + t);
      speed = delta.length() / mm;
      previous = p;
    }
    const past = previous.distanceTo(tip) / mm;
    assert.ok((punch ? past > 270 && past < 290 : lift ? past > 300 && past < 320 : driving ? past > 310 && past < 355 : past > 155 && past < 175) &&
      R.w.distanceTo(R.s) < 550 * mm, label + ' 挥空缺少余势或肘已绷直');
    const shoulder = R.s.clone();
    sample(contact + follow.missStop + 8, false);
    assert.ok(R.s.clone().sub(shoulder).dot(axis) > mm, label + ' 挥空时肩与矛尖同时停住');
    sample(contact + follow.missStop + 18, false);
    assert.ok(point.position().distanceTo(tip) < previous.distanceTo(tip) - 5 * mm, label + ' 挥空后没有收回');
  }
  // A planted hand must not slip on the shaft. A moving target can
  // carry both the hand and the weapon while the shoulder keeps going.
  const hand = () => [R.arm.anchor, ...fingers.slice(15)].map(b => bar.worldToLocal(world(b)));
  sample(contact, true);
  const planted = hand();
  let release = tip, previous = tip, stopped, pressed, braking = last;
  const pad = strikePad();
  pad.alignThrusts(spear.target, spear.contact);
  const head = punch ? pad.marks[0].parent.parent : pad.marks[0].parent;
  const mark = head.worldToLocal(tip.clone());
  walk(true, ms => {
    if (ms <= contact) same(approach[ms], label + ' 命中提前变轨 @ ' + ms);
    const t = ms - contact;
    if (t < 0 || t > hold) return;
    assert.ok(hand().every((p, j) => p.distanceTo(planted[j]) < tolerance), label + ' 承力时手在柄上滑动 @ ' + ms);
    if (!follow) {
      const current = positions();
      assert.ok(current.every((p, j) => p.distanceTo(end[j]) < tolerance), label + ' 定格偏移 @ ' + ms);
      return;
    }
    pad.thrust(t, version, timing.interval - contact, hold);
    const p = point.position(), leather = head.localToWorld(mark.clone());
    const d = p.clone().sub(tip);
    assert.ok(d.clone().projectOnPlane(axis).length() < tolerance && R.shaft.angleTo(axis) < tolerance,
      label + ' 触靶后横拨 @ +' + t);
    if (t <= follow.separate) {
      assert.ok(p.distanceTo(leather) < tolerance, label + ' 贴靶时滑动 @ +' + t);
      if (t === follow.separate) {
        const travel = d.dot(axis) / mm;
        assert.ok(punch ? travel > 140 && travel < 145 : lift ? travel > 160 && travel < 165 : driving ? travel > 175 && travel < 210 : travel > 40 && travel < 45, label + ' 靶面让位距离');
      }
    } else assert.ok(leather.clone().sub(p).dot(axis) > 0, label + ' 假人没有先退开 @ +' + t);
    if (t > 0 && t <= follow.pointStop) {
      const speed = p.clone().sub(previous).dot(axis) / mm;
      assert.ok(speed > 0, label + ' 矛尖提前停住');
      if (punch || lift || driving) {
        if (t === 1) assert.ok(speed > 4 && speed < 5, label + ' 命中制动缺少冲击');
        assert.ok(speed < braking, label + ' 命中后重新加速 @ +' + t);
        braking = speed;
      }
    }
    if (t === follow.pointStop) {
      assert.ok(punch || lift ? pushed(d.dot(axis), lift) : spearReach(d.dot(axis), driving), label + ' 矛尖前送距离');
      stopped = R.w.distanceTo(R.s);
      release = p;
    }
    if (t > follow.pointStop) assert.ok(p.distanceTo(release) < tolerance, label + ' 矛尖没有收住');
    if (t === follow.shoulderStop) {
      pressed = R.s.clone();
      assert.ok(pressed.clone().sub(end[0]).dot(axis) > (punch ? 180 : lift ? 195 : driving ? 250 : 60) * mm &&
        stopped - R.w.distanceTo(R.s) > (punch || lift ? 8 : driving ? 6 : 9) * mm,
        label + ' 矛尖停下后肩肘未继续承力');
    }
    if (t > follow.shoulderStop) assert.ok(pressed.distanceTo(R.s) < tolerance, label + ' 肩部未收住');
    previous = p;
  });
  pad.dispose();
  same(rest, label + ' 命中后没有回到待机');
  if (punch || lift || (driving && version === 6)) {
    const beat = punch ? 0 : lift ? 1 : 2;
    assert.equal(hold, follow.draw, label + ' 回抽时刻错位');
    for (const t of [-100, 0, 17]) {
      const a = spearView(t, true, true, beat), b = spearView(t, false, true, beat);
      const angle = a.quaternion.angleTo(b.quaternion);
      assert.ok(t > 0 ? angle > .02 : angle < tolerance && a.position.distanceTo(b.position) < tolerance,
        label + ' 命中与挥空的镜头分岔时刻不对 @ ' + t);
    }
    for (const hit of [true, false]) {
      checkSpearRest(timing.interval - contact, hit, label, beat);
      checkSpearView(t => {
        sample(contact + t, hit);
        return positions();
      }, hit, hit ? follow.pointStop : follow.missStop, label + (hit ? '命中' : '挥空'), beat);
    }
  }
  sample(contact + hold + 24, true);
  const draw = release.clone().sub(point.position());
  assert.ok(draw.dot(axis) > 20 * mm && draw.angleTo(axis) < .12, label + ' 离靶时横拨矛尖');
  console.log(label, '接触前 34 ms 肩、肘、拳、尖沿矛轴前进（mm）', move.map(d => (d.dot(axis) / mm).toFixed(1)),
    '矛尖末速', last.toFixed(2), 'm/s');
}

// Read the pommel and verify the named cutting points against the
// mounted mesh, including the off-side vertex of the dagger.
function bladeButt(id) {
  bar.updateWorldMatrix(true, true);
  const inverse = bar.matrixWorld.clone().invert(), lowest = new T.Vector3(0, Infinity, 0);
  const points = Object.values(bladeEdges[id].strokes).map(edge => new T.Vector3(...edge.point));
  const outline = bladeEdges[id].edgeMm.map(([x, y]) => new T.Vector3(x * mm, y * mm, 0));
  const matched = new Set(), v = new T.Vector3();
  bar.traverse(mesh => {
    if (!mesh.isMesh) return;
    const m = inverse.clone().multiply(mesh.matrixWorld);
    const { index, attributes } = mesh.geometry;
    for (let i = 0; i < (index?.count ?? attributes.position.count); i++) {
      mesh.getVertexPosition(index ? index.getX(i) : i, v).applyMatrix4(m);
      if (v.y < lowest.y) lowest.copy(v);
      for (const point of points) if (point.distanceTo(v) < tolerance) matched.add(point);
      for (const knot of outline) if (knot.distanceTo(v) < .4 * mm) matched.add(knot);
    }
  });
  assert.equal(matched.size, points.length + outline.length, id + ' 刃口跟踪点或试打刃线偏离模型');
  return () => bar.localToWorld(lowest.clone());
}

function checkPracticeCut(id, blade, version, edge, contact, label) {
  const arc = blade.sweep(version), step = version === 6 ? 3 : 6;
  assert.equal(arc.length, 90 / step + 1);
  for (const [i, row] of arc.entries()) {
    assert.ok(row[0].distanceTo(edge[contact - 48 + step * i]) < tolerance, label + ' 试打路径与挥空不一致');
  }
  const pad = strikePad(), player = new T.Object3D();
  pad.alignCuts(blade.target, blade.cuts);
  pad.root.scale.setScalar(1 / handScale);
  pad.root.position.divideScalar(handScale);
  const test = practiceContact(pad.root);
  const touch = () => sweepEdge(arc, player, test);
  assert.equal(touch()?.part, '头部', label + ' 起始距离');
  player.position.z = .45;
  assert.equal(touch(), undefined, label + ' 超出刀尖仍命中');
  player.position.set(.1, 0, -.32);
  if (id === 'sabre' && version === 7) {
    assert.ok(touch(), label + ' 贴近后刃腹漏判');
    assert.equal(sweepEdge(arc.map(row => [row[0]]), player, test), undefined);
  }
  if (id === 'short_knife' && version === 6) {
    // The steeper cut catches the chest at the heel. Two centimetres
    // closer only the grip crosses the leather.
    assert.equal(touch()?.part, '躯干', label + ' 贴近后刃根漏判');
    assert.equal(sweepEdge(arc.map(row => [row.at(-1)]), player, test), undefined);
    player.position.z = -.34;
    assert.equal(touch(), undefined, label + ' 刃根以外误判');
  }
  player.rotation.y = Math.PI;
  assert.equal(touch(), undefined, label + ' 转身后仍命中');
  pad.dispose();
}

function checkCut({ id, blade, walk, sample, R, signature, same, timing, version }) {
  const { contact, hold, interval } = timing;
  const point = blade.points[version], back = version === 8, heavy = version === 6;
  const direction = back ? 1 : -1;
  const label = catalog[id].name + ' ' + ({ 7: '斜斩', 8: '回撩', 6: '高位重斩' })[version];
  const clear = sweepClearance(R, bladeButt(id));
  const side = blade.cuts.double && back ? 1 : -1;
  sample(0, false);
  const guard = signature(), incoming = [];
  let miss, open;
  for (const hit of [false, true]) {
    const edge = [], fist = [], shoulders = [];
    walk(hit, t => {
      if (t <= contact) {
        if (hit) same(incoming[t], label + ' 命中前提前分岔 @ ' + t);
        else incoming.push(signature());
      }
      if (t === interval) same(guard, label + ' 未收回起手位置');
      clear(point, t);
      edge.push(point.position());
      fist.push(world(R.arm.anchor));
      shoulders.push(R.s.clone());
      if (t < contact - 22 || t > contact) return;
      const step = edge[t].clone().sub(edge[t - 1]).normalize();
      const face = new T.Vector3(0, 0, 1).applyQuaternion(bar.quaternion);
      const across = new T.Vector3(side, 0, 0).applyQuaternion(bar.quaternion);
      assert.ok(Math.abs(step.dot(face)) < .19 && step.dot(across) > .55, label + ' 刀面拍靶或刀背先行 @ ' + t);
      assert.ok(R.angles()[0] < 12, label + ' 临近触靶折腕 @ ' + t);
      if (heavy && t === contact) {
        const bend = T.MathUtils.radToDeg(R.e.clone().sub(R.s).angleTo(R.fore));
        assert.ok(bend > 24 && bend < 40, label + ' 触靶时锁肘或过早收肘');
      }
    });
    const move = (path, a, b) => path[contact + b].clone().sub(path[contact + a]).divideScalar(mm);
    const drive = move(edge, -21, 0), hand = move(fist, -21, 0);
    const speed = move(edge, -1, 0).length(), first = move(edge, 0, 1).length();
    assert.ok(speed > (heavy ? 14 : 9) && first > 0 && (hit ? first < speed * .23 : first > speed * .94),
      label + ' 挥空减速或命中没有阻力');
    assert.ok(hand.angleTo(drive) < .5 && drive.x * direction > 125, label + ' 挥砍方向错位');
    if (heavy) {
      assert.ok(drive.y < -210 && -drive.y > Math.abs(drive.x) * 1.25, label + ' 重斩退回横扫');
    } else assert.ok(drive.y * direction > 50, label + ' 斜斩或回撩方向错位');
    const follow = move(edge, 0, 76);
    assert.ok(follow.x * direction > (heavy ? 225 : 190) && move(shoulders, 0, 42).length() > 32,
      label + ' 命中后肩或刃提前停住');
    if (heavy) {
      assert.ok(-follow.y > (hit ? 345 : 490) && -move(fist, 0, 76).y > 270, label + ' 过靶后未带动右臂继续下斩');
    }
    const eye = hands.eye.clone();
    eye.aspect = 1.5;
    eye.updateProjectionMatrix();
    const view = dt => {
      eye.position.copy(hands.eye.position);
      eye.quaternion.copy(hands.eye.quaternion);
      applyCut(eye, { version, rate: 1, strikes: [{ at: contact, backhand: back, hit }] }, contact + dt);
      return edge[contact + dt].clone().project(eye);
    };
    const displacement = view(76).sub(view(0));
    const travel = heavy ? -displacement.y * 320 : direction * displacement.x * 480;
    assert.ok(travel > (heavy && !hit ? 200 : 120), label + ' 镜头跟进抵消了随挥');
    if (!hit) {
      checkPracticeCut(id, blade, version, edge, contact, label);
      miss = move(edge, 0, hold);
      open = travel;
    } else {
      assert.ok(open > travel + 35, label + ' 挥空与命中的画面差异过小');
      const bite = move(edge, 0, hold);
      assert.ok(bite.length() > 26 && miss.length() > bite.length() * 2.1, label + ' 承力和挥空轨迹未分开');
      console.log(label, '触靶', speed.toFixed(2), 'm/s，承力', Math.round(bite.length()), 'mm，76 ms',
        heavy ? '下斩' : '横向随挥', Math.round(heavy ? -follow.y : Math.abs(follow.x)), 'mm');
    }
  }
}

function checkCombos({ id, hammer, rig, sample, R, L, signature, same, checkPose, checkContact }) {
  const name = catalog[id].name;
  const cut = rig?.finish === 'cut';
  const thrust = rig?.finish === 'thrust';
  const turning = !!rig?.contact?.lift;
  const comboFor = rig?.combo ?? hammerCombo;
  const drafts = rig?.clips ?? hammerDrafts;
  const front = rig ? rig.points[7].position : hammer.front.position;
  const back = cut ? bladeButt(id) : thrust ? spearButt(id) :
    rig ? checkClubGeometry(id, 7, front) : hammer.back.position;
  const glass = lantern.getObjectByName('Glass');
  const positions = () => [R.s.clone(), R.e.clone(), R.w.clone(), world(R.arm.anchor),
    L.s.clone(), L.e.clone(), L.w.clone(), world(L.arm.anchor),
    world(lantern), world(glass), front(), back()];
  const velocity = (a, b, dt) => b.map((p, i) => p.clone().sub(a[i]).divideScalar(dt * mm));
  sample(0, false, true, false, 7);
  const guard = signature(), rest = front();
  const pad = strikePad();
  if (cut) pad.alignCuts(rig.target, rig.cuts);
  else if (thrust) pad.alignThrusts(rig.target, rig.contact);
  else if (rig) pad.alignSweeps(rig.target, rig.edition === 'impact');
  else {
    sample(hammerDrafts[7].contact, true, true, false, 7);
    checkHead(id, hammer);
    pad.align(hammer.front.position(), bar.quaternion, true);
    sample(hammerDrafts[6].contact, true, true, false, 6);
    const settle = pad.overhead(hammer.front.position(), bar.quaternion);
    // The pad can follow a badly aimed strike far enough to leave its neck.
    assert.ok(Math.abs(settle.x) < 10 * mm && settle.length() < 55 * mm, name + ' 重砸时假人头部偏移过大');
  }
  const inspected = new Set();
  const clearance = rig && sweepClearance(R, back);
  const offsets = [0, 0, 0];

  function check(hits, loop = false) {
    const combo = comboFor(hits, loop);
    const { duration, strikes } = combo;
    const label = name + hits.map(hit => hit ? '中' : '空').join('') + (loop ? '循环' : '');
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
      const { version, hit, backhand, at, hold } = strike, clip = drafts[version];
      assert.equal(hit, hits[i]);
      assert.equal(backhand, version === 8);
      assert.equal(hold, hit ? clip.hold : 0);
      // Compare the moving take, including its last millisecond and
      // the result of hitting or missing, to the reviewed solo strike.
      const drive = cut ? [139, 78, 148][i] : clip.contact - (turning ? [96, 181, 234][i] : thrust ? [96, 65, 100][i] :
        (rig ? { 6: 126, 7: 95, 8: 112 } : { 6: 156, 7: 230, 8: 140 })[version]);
      const point = rig ? rig.points[version].position : backhand ? back : front;
      const heavy = rig?.edition === 'impact';
      if (cut && i === 2) {
        const draw = read(at - 256), roof = read(at - 148), lead = read(at - 87);
        const lift = roof[3].clone().sub(draw[3]);
        assert.ok(lift.y > 65 * mm && lift.z > 125 * mm && roof[1].y > roof[0].y + 80 * mm &&
          roof[1].x > roof[0].x + 200 * mm, label + ' 未向右后方同时提肘、收刀');
        assert.ok(lead[0].z < roof[0].z - 45 * mm && lead[3].y > roof[3].y + 25 * mm,
          label + ' 肩未先于拳头回转');
        const eye = hands.eye.clone();
        eye.aspect = 1.5;
        eye.updateProjectionMatrix();
        applyCut(eye, { strikes, rate: 1, version: 10 }, at - 148);
        const load = roof[3].clone().project(eye);
        assert.ok(load.x > .55 && load.x < .9 && load.y > .72 && load.y < .95, label + ' 右拳未在右上方入画');
      } else if (turning) {
        const eye = hands.eye.clone(), time = strike.start + [198, 248, 330][i];
        applyTurn(eye, time - at, hit, i);
        const pose = read(time), load = pose[3].clone().project(eye);
        if (i === 0) {
          assert.ok(load.x > 1.15 && pose[3].y > .23 && pose[1].z > 0 && pose[1].x - pose[0].x > 230 * mm,
            label + ' 蓄势时未向右后上方充分引肘');
          const initial = read(0), pull = read(100);
          if (!loop) {
            const shaft = initial[10].clone().sub(initial[11]).normalize();
            assert.ok(initial[1].y < initial[0].y - 225 * mm && initial[1].x < initial[0].x + 112 * mm &&
              initial[3].y < -1.1 && shaft.z < -.7 && shaft.y > .29 && initial[11].project(hands.eye).x > 1,
            label + ' 待机应沉肘，握拳靠身侧，配重尾自然出画');
          }
          if (!loop) for (const joint of [1, 3]) {
            const d = pull[joint].clone().sub(initial[joint]);
            assert.ok(d.x > (joint === 1 ? 92 : 53) * mm && d.z > 48 * mm && d.y > 87 * mm, label + ' 前六帧分开回拉和外展');
          }
        } else if (i === 1) {
          assert.ok(load.x < -.18 && load.y < -1.5 && pose[10].project(eye).y < -.8, label + ' 反手前未沉到画幅底部');
          const up = read(strike.start + 135), start = read(strike.start + 50);
          assert.ok(up[3].y < start[3].y - 135 * mm && up[10].y > start[10].y + 90 * mm, label + ' 未沉拳抬尖');
          const lead = read(at - 51);
          assert.ok(lead[1].x > 0 && lead[10].project(hands.eye).y > -.5 && lead[3].project(hands.eye).y < -1,
            label + ' 矛尖未先于右拳入画或右肘越过中线');
        } else assert.ok(load.x > .64 && load.y > .72 && load.y < 1 && load.x < 1, label + ' 高位引肘不足或右拳出画');
      } else if (thrust) {
        const load = read(strike.start + [150, 94, 224][i])[3].project(hands.eye);
        assert.ok(load.x > .73 && load.x < .9 && Math.abs(load.y) < .9, label + ' 蓄势时右拳出画');
        assert.ok([load.y > -.58 && load.y < -.32, load.y < -.78, load.y > .72][i], label + ' 蓄势层次不足');
      } else if (rig?.edition === 'windup' || heavy) {
        // Include the hand-off from the previous swing. On the backhand
        // this still falls inside the hit/miss transition, not the solo.
        const load = read(at - (heavy ? [88, 117, 109] : [124, 147, 157])[i])[3].project(hands.eye);
        assert.ok(Math.max(Math.abs(load.x), Math.abs(load.y)) < .9, label + ' 蓄势时看不清右拳');
        assert.ok([load.y > .52, load.x < -.67 && load.y < -.55, load.y > .84 && load.x < .5][i],
          label + ' 第' + (i + 1) + '击蓄势幅度不足');
      }
      // A free swing starts its handoff sooner than the longer impact lock.
      const through = cut ? 70 : thrust && !hit ? clip.brake : heavy && !hit ? demonstratedStrokes[version].hold : clip.hold;
      for (let dt = -drive; dt <= through; dt++) {
        const step = combo.sample(at + dt);
        assert.ok(step.version === version && step.elapsed === clip.contact + dt && step.hit === hit && !step.transition,
          label + ' 发力段被接续覆盖 @ ' + (at + dt));
      }
      let approach, loaded;
      const pushing = (version === 6 || turning) && thrust && rig.contact?.drive;
      const follow = version === 7 ? spearPunch : version === 8 ? spearLift : rig?.follow;
      const followFrames = !pushing ? [] : hit
        ? [34, follow.separate, follow.pointStop, follow.shoulderStop] : [34, 70];
      for (const dt of [-drive, -1, 0, ...followFrames, through]) {
        sample(clip.contact + dt, hit, true, false, version);
        const solo = signature();
        read(at + dt);
        if (dt === -drive) loaded = fingers.slice(15).map(b => b.quaternion.clone());
        if (dt === -1) approach = point();
        same(solo, label + ' 第' + (i + 1) + '击偏离单击 @ ' + (at + dt));
      }
      const after = point(), bail = world(lantern), light = world(glass);
      read(at);
      assert.ok(loaded.some((q, j) => q.angleTo(fingers[j + 15].quaternion) > .01), label + ' 出手时握姿未变 @ ' + at);
      const screen = point().project(hands.eye);
      if (thrust) {
        // Aim at the same three places on the dummy, accounting for the extra
        // reach of a longer shaft when projecting the expected heights.
        const goal = new T.Vector3(...[[.146, -.915, .4891], turning ? [.041, -.296, .322135] : [.022, -1.368, .4985], [.077, .047, .3532]][i])
          .add(rig.target);
        assert.ok(point().distanceTo(goal) < .25 * mm, label + ' 刺入位置偏离靶标 @ ' + at);
        const height = id === 'short_spear' ? [-.31, turning ? -.054 : -.50, .083][i] : goal.project(hands.eye).y;
        assert.ok(Math.abs(screen.x) < .05 && Math.abs(screen.y - height) < .015,
          label + ' ' + point.label + '偏离预定高度 @ ' + at);
      } else assert.ok(Math.abs(screen.x) < .25 && Math.abs(screen.y) < .25, label + ' 落点偏离正前方 @ ' + at);
      pad.sequence(at, strikes, duration, loop, rig?.finish ?? 'hammer');
      const surface = padContact(pad, approach, point());
      assert.ok(hit ? surface && surface.point.distanceTo(point()) < (rig ? .25 : 1) * mm :
        !surface || surface.distance > approach.distanceTo(point()) + 50 * mm, label + ' 靶面错位 @ ' + at);
      if (hit) offsets[i] = Math.max(offsets[i], surface.point.distanceTo(point()) / mm);
      const travel = after.distanceTo(point());
      if (cut) {
        assert.ok(travel > 185 * mm, label + ' 刃口没有切出');
      } else if (hit && version !== 6 && turning) {
        assert.ok(pushed(travel, version === 8), label + ' 前两击未随靶前送');
        const body = version === 7 ? pad.marks[0].parent.parent : pad.marks[0].parent;
        const mark = body.worldToLocal(point());
        for (const dt of [follow.separate, hold]) {
          read(at + dt);
          pad.sequence(at + dt, strikes, duration, loop, rig.finish);
          const gap = point().distanceTo(body.localToWorld(mark.clone()));
          assert.ok(dt === follow.separate ? gap < tolerance : gap > 12 * mm, label + ' 贴靶和离靶时刻错误');
        }
        read(at);
      } else if (hit && version === 6 && rig?.follow) {
        assert.ok(spearReach(travel, rig.contact.drive), label + ' 未随靶前送');
        const head = pad.marks[0].parent;
        const mark = head.worldToLocal(point());
        for (const dt of [rig.follow.separate, rig.follow.pointStop, hold]) {
          read(at + dt);
          pad.sequence(at + dt, strikes, duration, loop, rig.finish);
          const gap = point().distanceTo(head.localToWorld(mark.clone()));
          assert.ok(dt === rig.follow.separate ? gap < tolerance : gap > 8 * mm, label + ' 让位错帧 @ +' + dt);
        }
        read(at);
      } else {
        assert.ok(hit ? travel < tolerance : travel > (thrust ? 78 : 200) * mm, label + ' 命中停顿或挥空轨迹');
        if (!hit && version === 6 && rig?.follow && hits.some(Boolean)) {
          // A true miss can still look like contact in a foreshortened view.
          for (let dt = 0; dt <= through + 100; dt += 4) {
            read(at + dt);
            pad.sequence(at + dt, strikes, duration, loop, rig.finish);
            assert.ok(!padContact(pad, hands.eye.position, point()), label + ' 第一人称下矛尖与靶面重叠 @ +' + dt);
            if (rig.contact.drive) {
              const camera = spearView(dt, false, true);
              assert.ok(!padContact(pad, camera.position, point()), label + ' 跟随镜头下矛尖与靶面重叠 @ +' + dt);
            }
          }
          read(at);
        }
      }
      assert.ok(bail.distanceTo(world(lantern)) > 15 * mm && light.distanceTo(world(glass)) > 15 * mm,
        label + ' 提灯随命中冻结');
      if (pushing && loop && version === 6) checkSpearRest(duration - at, hit, label);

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
        if (rig) clearance(rig.points[combo.sample(t % duration).version], t);
        fingers.forEach((b, j) => {
          assert.ok(glove[j].angleTo(b.quaternion) < .01, label + ' ' + b.name + ' 握姿跳动 @ ' + t);
          glove[j].copy(b.quaternion);
        });
        if ((t - from) % 6 === 1) checkContact(t % duration, '衔接', label);
        assert.ok(front().distanceTo(rest) > 30 * mm, label + ' 接续回到待机 @ ' + t);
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
  console.log(name + '三击距靶面最大偏差（mm）', offsets.map(d => d.toFixed(3)));
  console.log(name + '两击 4 种、三击及循环各 8 种命中组合通过，逐毫秒检查 ' + inspected.size + ' 段接续。');
}

for (const id of ids) {
  const motion = motions[id];
  assert.ok(motion, '未知武器 ' + id);
  await checkVersion(id, motion, 5);
  if (hammerHeads[id] || clubs.includes(id) || spears.includes(id) || blades.includes(id)) {
    await checkVersion(id, motion, 6);
    await checkVersion(id, motion, 7);
    await checkVersion(id, motion, 8);
  }
  if (clubs.includes(id)) {
    for (const version of [6, 7, 8]) await checkVersion(id, motion, version, 'impact');
  }
  if (spears.includes(id)) {
    for (const version of [6, 7, 8]) await checkVersion(id, motion, version, 'impact');
  }
  if (id === 'short_spear') {
    for (const edition of ['yield', 'planted']) {
      for (const version of [6, 8]) await checkVersion(id, motion, version, edition);
    }
  }
  if (id === 'crowbar') {
    for (const edition of ['demonstration', 'original']) {
      for (const version of [6, 7, 8]) await checkVersion(id, motion, version, edition);
    }
  }
}
console.log(ids.length + ' 件武器与提灯通过检查。共检查 ' + checked + ' 处间距，最大估算嵌入 ' + deepest.toFixed(2) + ' mm。');
if (review) console.log('可在第一人称下复核最深处 · ' + review);
// The original full set peaks at 2.70 mm. Catch a new hard ridge under a
// finger before accepting a revised sculpt, even if the hand never floats.
if (grade) assert.ok(deepest < 3, review + ' 指下新增结构挤入握柄，请检查受染造型');
