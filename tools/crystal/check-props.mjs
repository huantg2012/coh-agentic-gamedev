import assert from 'node:assert/strict';
import * as T from 'three';
import { Hands, landmarks } from '@/systems/crystal/equipment';
import { glowTexture } from '@/systems/crystal/actors';
import { GAME_CONSTANTS } from '@/config/constants';
import { WEAPON_DATA, WEAPON_ATTACK_PROFILES } from '@/generated/weapon-data';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import gearInlay from '@/dev/showroom/gear-inlay.models';
import crystal from '@/dev/showroom/crystal.models';
import { readModels } from './read-models.mjs';
const assets = await readModels(['arms', 'lantern']);
const frame = createPresentationFrame(),
  tex = glowTexture(),
  h = new Hands(assets),
  scene = new T.Scene();
const position = { x: 0, y: 0 },
  pile = { id: 'pile', position, visibility: 1, progress: 0, collected: false };
frame.piles.push(pile);
frame.groundItems.push({ kind: 'weapon', position, visibility: 1 });
const update = landmarks(scene, frame, tex);
update(frame, 0, () => 1);
const g = scene.getObjectByName('pile'),
  [seam, rind, bed] = g.children,
  [upper, lower] = rind.children,
  drop = scene.getObjectByName('ground-item'),
  exit = scene.getObjectByName('exit');
assert.deepEqual(
  scene.children.map((o) => o.name),
  ['pile', 'exit', 'ground-item'],
);
assert.deepEqual(
  g.children.map((o) => o.userData.gear),
  ['fibre-seam', 'fibre-rind', 'fibre-bed'],
);
assert(seam.visible && upper.rotation.z === 0 && rind.scale.y === 1 && drop.visible && exit.visible);
// Without a public workshop ID there is only one environmental marker.
// A missing model must never be replaced by an improvised weapon silhouette.
const slot = drop.getObjectByName('workshop-slot');
assert.ok(slot && slot.children.length === 0);
const bareMarker = () =>
  drop
    .getObjectsByProperty('isMesh', true)
    .filter((o) => o.visible)
    .map((o) => o.uuid);
const original = bareMarker();
assert.ok(original.length);
assert(g.getObjectsByProperty('isLight', true).length === 0);
assert(g.getObjectsByProperty('isSprite', true).length === 0);
const chip = seam.children.at(-2),
  start = chip.position.clone();
const wheel = exit.children.find((o) => o.userData.gear === 'dial');
const spin = wheel.rotation.z;
pile.progress = 0.61;
update(frame, 1, () => 1);
assert(upper.rotation.z > 0 && lower.rotation.z < 0 && chip.position.distanceTo(start) > 0.1);
assert(wheel.rotation.z !== spin && bed.visible && seam.visible);
// Releasing the channel must restore both the shell and the residue.
pile.progress = 0;
update(frame, 1.05, () => 1);
assert(upper.rotation.z === 0 && lower.rotation.z === 0 && seam.visible);
assert(chip.position.equals(start));
pile.collected = true;
update(frame, 1.1, () => 0);
assert(!seam.visible && rind.scale.y < 0.6 && bed.visible && !exit.visible);
frame.groundItems[0].kind = 'contaminant';
update(frame, 1.2, () => 0);
assert.equal(slot.children.length, 0);
assert.deepEqual(bareMarker(), original);
frame.groundItems.length = 0;
pile.visibility = 0;
update(frame, 1.3, () => 0);
assert(!drop.visible && !g.visible);
g.traverse((o) => {
  if (o.isMesh) assert(!o.castShadow);
});
frame.groundItems.push({ kind: 'weapon', position, visibility: 1 });
update(frame, 1.7, () => 1);
assert.equal(scene.getObjectByName('ground-item'), drop);
assert.ok(drop.visible && !slot.children.length);
assert.deepEqual(bareMarker(), original);
const right = h.rightArm.anchor;
const left = h.leftArm.anchor;
const names = h.scene.children.map((o) => o.name).filter(Boolean);
assert.deepEqual(names.sort(), ['bar', 'lantern', 'left', 'right']);
const limbs = [h.leftArm, h.rightArm];
for (const arm of limbs) {
  const skin = arm.glove.getObjectByProperty('isSkinnedMesh', true);
  assert(skin && skin.skeleton.bones.length === 19);
  for (const panel of [arm.cuff, arm.glove, arm.sleeve]) {
    panel.traverse((m) => {
      if (m.isMesh) assert(m.isSkinnedMesh && m.skeleton.bones[0] === skin.skeleton.bones[0]);
    });
  }
  assert.equal(arm.anchor.getObjectsByProperty('name', arm.glove.name).length, 1);
}
for (const id of Object.keys(WEAPON_DATA)) {
  frame.player.weaponDefinitionId = id;
  h.update(frame, 0, 0);
  assert(h.bar.visible);
}
const digitBones = (arm) =>
  arm.glove
    .getObjectByProperty('isSkinnedMesh', true)
    .skeleton.bones.filter((j) => /_(?:little|index|ring|middle|thumb)[1-3]$/.test(j.name));
for (const arm of limbs) {
  const fingers = digitBones(arm);
  assert.equal(fingers.length, 15);
  arm.flex(0);
  const spread = fingers.map((j) => j.quaternion.clone());
  arm.flex(1);
  for (const [i, j] of fingers.entries()) assert(j.quaternion.angleTo(spread[i]) > 0.03, j.name + ' immobile');
}
frame.player.weaponDefinitionId = null;
h.update(frame, 0, 0);
assert(!h.bar.visible);
const rightSkin = h.rightArm.glove.getObjectByProperty('isSkinnedMesh', true);
const joints = digitBones(h.rightArm);
const initial = joints[1].quaternion.clone();
frame.player.weaponDefinitionId = Object.keys(WEAPON_DATA)[0];
frame.search.channelId = 'pile';
frame.search.progress = 0.48;
frame.elapsedMs = 481;
h.update(frame, 0, 0);
assert(!h.bar.visible && joints[1].quaternion.angleTo(initial) > 0.01);
frame.search.channelId = null;
frame.elapsedMs = 681;
h.update(frame, 0, 0);
assert(h.bar.visible && rightSkin.visible);
const rest = right.position.clone();
frame.events.push({ kind: 'player-hit', elapsedMs: 628 });
h.update(frame, 0, 0);
assert(right.position.distanceTo(rest) > 0.1);
frame.events.length = 0;
h.update(frame, 0, 0);
assert(right.position.equals(rest));

const lamp = h.lamp.root.getObjectByName('Lantern');
const socket = new T.Vector3(lamp.userData.hold_x_mm, lamp.userData.hold_y_mm, 0).multiplyScalar(0.001);
const anchor = new T.Vector3(),
  axis = new T.Vector3(),
  bow = new T.Vector3();
function continuity() {
  h.scene.updateMatrixWorld(true);
  // Measure the actual authored grip in world coordinates, not the container.
  anchor.copy(socket).applyMatrix4(lamp.matrixWorld);
  assert(anchor.distanceTo(left.position) < 1e-6);
  axis.set(1, 0, 0).applyQuaternion(left.quaternion);
  bow
    .set(Math.cos(lamp.userData.hold_angle), Math.sin(lamp.userData.hold_angle), 0)
    .transformDirection(lamp.matrixWorld);
  assert(axis.dot(bow) > 0.99999);
  assert(h.rightArm.glove.getObjectByProperty('isSkinnedMesh', true) === rightSkin && rightSkin.visible);
  for (const arm of limbs) {
    const wrist = arm.rig.getWorldPosition(new T.Vector3());
    const elbow = arm.upper.node.getWorldPosition(new T.Vector3());
    assert(Math.abs(wrist.distanceTo(elbow) - arm.foreLength) < 1e-5);
    arm.rig.traverse((o) => assert(o.matrixWorld.elements.every(Number.isFinite)));
  }
  if (h.bar.visible) assert(h.bar.position.distanceTo(right.position) < 1e-6);
}
function outside() {
  // Switching the carried object cannot expose even its far end at the rim.
  const p = new T.Vector3();
  h.bar.traverse((o) => {
    if (!o.isMesh) return;
    const attr = o.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      p.fromBufferAttribute(attr, i).applyMatrix4(o.matrixWorld);
      if (p.z >= -h.eye.near) continue;
      p.project(h.eye);
      assert(
        Math.abs(p.y) > 1 || Math.abs(p.x) > 1,
        'Visible handoff ' + p.toArray() + ' progress ' + frame.search.progress,
      );
    }
  });
}
const duration = GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS;
frame.search.channelId = 'pile';
const travel = joints.map(() => 0),
  spread = joints.map((j) => j.quaternion.clone());
let swaps = 0;
for (let t = 0; t <= duration; t += 5) {
  const previous = h.bar.visible;
  const old = right.quaternion.clone();
  frame.elapsedMs = 800 + t;
  frame.search.progress = t / duration;
  h.update(frame, 0, 0);
  continuity();
  assert(old.angleTo(right.quaternion) < 0.39, 'wrist flip at ' + t);
  if (previous !== h.bar.visible) {
    swaps++;
    outside();
  }
  joints.forEach((bone, i) => (travel[i] = Math.max(travel[i], bone.quaternion.angleTo(spread[i]))));
}
assert.equal(swaps, 2);
assert(
  travel.every((a) => a > 0.04),
  JSON.stringify(travel),
);
for (const progress of [0.07, 0.15, 0.16, 0.22, 0.46, 0.63, 0.82, 0.856, 0.91]) {
  frame.search.channelId = 'pile';
  frame.search.progress = progress;
  frame.elapsedMs += duration;
  h.update(frame, 0, 0);
  frame.search.channelId = null;
  for (let dt = 0; dt <= 200; dt += 3) {
    const shown = h.bar.visible,
      angle = right.quaternion.clone();
    frame.elapsedMs += 3;
    h.update(frame, 0, 0);
    continuity();
    if (h.bar.visible !== shown) outside();
    assert(angle.angleTo(right.quaternion) < 0.42, 'interrupted at ' + progress + ' dt ' + dt);
  }
  assert(h.bar.visible);
}
const cage = h.lamp.cage.quaternion.clone();
h.update(frame, 3, 1);
assert(h.lamp.cage.quaternion.angleTo(cage) > 0.01);

const profile = WEAPON_ATTACK_PROFILES[WEAPON_DATA[frame.player.weaponDefinitionId].profileId];
const { windupMs, activeMs, recoveryMs, contactHoldMs } = profile;
const total = windupMs + activeMs + recoveryMs;
const midpoint = windupMs + 0.5 * activeMs;
const attack = frame.player.attack;
Object.assign(attack, { windupMs, activeMs, recoveryMs, contactHoldMs });
function pose(ms, hold = 0, step = 0, walking = 0) {
  attack.phase = ms < windupMs ? 'windup' : ms < windupMs + activeMs ? 'active' : 'recovery';
  attack.elapsedMs = ms;
  attack.contactRemainingMs = hold;
  attack.contactElapsedMs = midpoint;
  h.update(frame, step, walking);
  return { rotation: right.quaternion.clone(), position: right.position.clone() };
}
const idle = pose(0);
for (const boundary of [windupMs, windupMs + activeMs, total]) {
  const a = pose(boundary - 1),
    b = pose(boundary);
  assert(a.rotation.angleTo(b.rotation) < 0.1 && a.position.distanceTo(b.position) < 0.05);
}
assert(pose(total).position.distanceTo(idle.position) < 1e-6);
const pinned = pose(midpoint, contactHoldMs),
  held = pose(midpoint + contactHoldMs * 0.5, contactHoldMs * 0.5);
assert(pinned.rotation.angleTo(held.rotation) < 1e-5 && pinned.position.distanceTo(held.position) < 1e-6);
assert(pose(total).rotation.angleTo(idle.rotation) < 1e-5);
const walkingStart = pose(midpoint, contactHoldMs, 0.12, 1);
const lampAtContact = h.lamp.cage.quaternion.clone();
const startMs = frame.elapsedMs;
frame.elapsedMs += 0.82 * contactHoldMs;
const walkingHold = pose(midpoint + contactHoldMs * 0.82, contactHoldMs * 0.18, 0.64, 1);
assert(walkingStart.rotation.angleTo(walkingHold.rotation) < 1e-5);
assert(walkingStart.position.distanceTo(walkingHold.position) < 1e-6);
assert(h.lamp.cage.quaternion.angleTo(lampAtContact) > 1e-5);
frame.elapsedMs = startMs;

const ids = new Set();
const registry = {
  assets,
  add(entry) {
    assert(!ids.has(entry.id));
    ids.add(entry.id);
    if (entry.id === 'hands/fingers') assert.equal(entry.pivots.length, 16);
    if (entry.id.startsWith('hands/cuff-')) assert.equal(entry.pivots.length, 4);
    if (entry.id === 'hands/reach') {
      const samplePreview = (t) => {
        entry.tick(t, 0);
        const result = [];
        for (const root of entry.roots) root.traverse((o) => result.push(o.visible, ...o.matrixWorld.elements));
        return result;
      };
      // Seek past the release from two different points in the motion.
      const channel = GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS / 1000;
      samplePreview(0);
      const end = samplePreview(channel + 0.012);
      samplePreview(channel * 0.945);
      assert.deepEqual(samplePreview(channel + 0.012), end, 'Preview pose depends on seek history');
    }
    entry.tick?.(0.7, 0);
    let visible = 0;
    for (const root of entry.roots)
      root.traverseVisible((o) => {
        if (o.isMesh) visible++;
      });
    assert(visible > 0, entry.id + ' should contain a visible mesh');
  },
};
crystal(registry);
gearInlay(registry);
for (const name of [
  'hands',
  'hands/left',
  'hands/right',
  'hands/bar',
  'hands/lantern',
  'landmark/fractured-fibres',
  'landmark/exit',
  'landmark/flake',
  'landmark/splinter',
  'hands/reach',
  'hands/fingers',
  'hands/impact',
  'hands/empty',
  'hands/cuff-l',
  'hands/cuff-r',
  'landmark/fibre-bed',
  'landmark/fibre-rind',
  'landmark/fibre-seam',
  'landmark/fibre-spent',
  'landmark/fibre-split',
  'landmark/fibre-flat',
  'landmark/fibre-split-spent',
  'landmark/fibre-flat-spent',
  'landmark/winch',
  'landmark/dial',
  'landmark/crown',
])
  assert(ids.has(name));
for (const [k, group] of Object.entries({ hands: h.scene, fibres: g, exit, drop })) {
  let draws = 0,
    triangles = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    draws++;
    const v = o.geometry.attributes.position;
    triangles += (o.geometry.index?.count ?? v.count) / 3;
    assert(v.array.every(Number.isFinite));
  });
  console.log(k, draws, triangles);
}
console.log(
  'PASS',
  Object.keys(WEAPON_DATA).length,
  'variants, visibility, empty grip, finger motion, recoil, pose timing, interrupted search, collapsing fibres, drop pooling and',
  ids.size,
  'showroom entries',
);
