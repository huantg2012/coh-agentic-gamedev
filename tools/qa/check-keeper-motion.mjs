// Run with node --import tsx tools/qa/check-keeper-motion.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GAME_CONSTANTS } from '../../src/config/constants.ts';
import { BenchRest, seatedDepth, benchCarry } from '../../src/systems/haven/bench-rest.ts';
import { inRotation } from '../../src/systems/arsenal/melee.ts';
import { catalog, isWeapon } from '../../src/systems/arsenal/catalog.ts';
import { rigidCopy } from '../../src/systems/outfit/assets.ts';
import { backCarry, dressKeeper } from '../../src/systems/outfit/dressing.ts';
import { keeperDirection } from '../../src/systems/haven/keeper-motion.ts';
import { keeperPlayback } from '../../src/systems/haven/keeper-playback.ts';
import {
  REST_POSITION, REST_YAW, LAST_LIGHT_WORLD_WALK_SPEED, LAST_LIGHT_WORLD_RUN_SPEED,
} from '../../src/systems/last-light-layout.ts';
import {
  canStandLastLight, createLastLightMovementState, getLastLightInteractionDistance, LastLightLocomotion, stepLastLightMovement,
} from '../../src/systems/last-light-locomotion.ts';

// Sample the current bench's entire usable frontage, including both side
// approaches. The interaction range alone does not guarantee a clear path.
const c = Math.cos(REST_YAW), s = Math.sin(REST_YAW);
let entries = 0;
for (let i = -27; i <= 31; i++) {
  for (let j = -1; j <= 17; j++) {
    const body = {
      x: REST_POSITION.x + (i * c + j * s) / 10,
      z: REST_POSITION.z + (j * c - i * s) / 10,
      y: 0, route: 'main', facing: i * 0.381 + j * 1.1,
    };
    if (!canStandLastLight(body, 'main') || !Number.isFinite(getLastLightInteractionDistance(body, 'rest'))) continue;
    const dt = 1 / [10, 30, 60, 14, 24, 120][(i + j + 60) % 6];
    const rest = new BenchRest();
    rest.begin(body);
    for (let t = 0; !rest.settled && rest.active && t < 6; t += dt) {
      const { x, z } = body;
      rest.update(body, dt, stepLastLightMovement);
      assert.ok(canStandLastLight(body, 'main'), 'Lost support or crossed a prop');
      assert.ok(Math.hypot(body.x - x, body.z - z) <= 1.5 * dt, 'Teleported to seat');
    }
    assert.ok(rest.settled && seatedDepth(rest.phase) === 1, 'Unreachable seat from ' + [i, j]);
    assert.equal(body.facing, REST_YAW);
    entries++;
  }
}
assert.ok(entries > 600);

// Cancel on approach, during descent, at contact and after settling. No
// late completion may steal input or reset the character to the old origin.
const dt = 1 / 60;
for (const interrupt of [0, 0.12, 0.25, 0.42, 0.45]) {
  const rest = new BenchRest(), body = createLastLightMovementState();
  rest.begin(body);
  for (let f = 0; f < 360 && rest.phase < interrupt; f++) rest.update(body, dt, stepLastLightMovement);
  assert.ok(rest.phase >= interrupt);
  const stop = { ...body };
  rest.leave();
  for (let f = 0; f < 100; f++) {
    const depth = seatedDepth(rest.phase);
    rest.update(body, dt, stepLastLightMovement);
    assert.ok(Math.abs(depth - seatedDepth(rest.phase)) < 0.06, 'Pose discontinuity');
  }
  assert.deepEqual(body, stop);
  assert.ok(!rest.active && rest.phase === 0 && rest.framing === 0);
}

globalThis.self ??= globalThis;
const loader = new GLTFLoader().register((parser) => {
  parser.loadMaterial = async () => new T.MeshBasicMaterial();
  return { name: 'geometry-only' };
});
const bytes = await readFile(new URL('../../public/haven/keeper-v3.glb', import.meta.url));
const { scene, animations } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');

// Interrupt the highest part of the inspection take. The first stride used
// to drop the wick by 27 cm at 60 Hz when approaching the bench.
function interruptInspection(hz, intent) {
  const dt = 1 / hz;
  const actor = clone(scene), root = new T.Group().add(actor);
  const playback = keeperPlayback(actor, animations, 'haven');
  const director = keeperDirection(root, playback.pose);
  const input = { x: 0, y: 0 };
  const motion = new LastLightLocomotion({
    getMovementInput: () => input,
    getEffectiveSpeed: () => GAME_CONSTANTS.PLAYER.SPEED,
    isMovementInputEnabled: () => true,
    applyConstrainedMovement() {},
  });
  root.rotation.y = motion.getWorldFacing();
  root.position.copy(motion.getWorldPosition());
  const yaw = root.rotation.y - Math.PI;
  const wick = actor.getObjectByName('Wick');
  const head = actor.getObjectByName('head');
  const p = new T.Vector3(), q = new T.Quaternion();
  let time = 0;
  function step() {
    motion.update(1000 / hz, yaw, intent === 'run');
    const dest = motion.getWorldPosition();
    const distance = root.position.distanceTo(dest);
    root.position.copy(dest);
    // Haven eases the visible heading towards the physical bearing.
    const turn = motion.getWorldFacing() - root.rotation.y;
    const arc = Math.atan2(Math.sin(turn), Math.cos(turn));
    root.rotation.y += T.MathUtils.clamp(arc * (1 - Math.exp(-14 * dt)), -6 * dt, 6 * dt);
    return director.update(time += dt, dt, distance, motion.rest.phase);
  }
  for (let i = 0; i < hz * 5.5; i++) step();
  assert.ok(wick.getWorldPosition(p).y > 1, 'Inspection did not raise the lamp');
  if (intent === 'rest') motion.beginRest();
  else input.y = -1;
  let peak = 0, gait;
  for (let i = 0; i < hz * 1.2; i++) {
    // Stop before the push has finished, then restart during the brake.
    if (intent === 'tap') input.y = i * dt < 0.08 || (i * dt > 0.42 && i * dt < 0.55) ? -1 : 0;
    const y = wick.getWorldPosition(p).y;
    const previous = head.getWorldQuaternion(q).clone();
    gait = step();
    peak = Math.max(peak, Math.abs(wick.getWorldPosition(p).y - y));
    const turn = head.getWorldQuaternion(q).angleTo(previous);
    assert.ok(turn < (intent === 'rest' ? 15 : 5) * dt, 'Head snapped at ' + [intent, hz, i]);
  }
  assert.ok(peak < 2.5 * dt, 'Lamp jumped at ' + [intent, hz, peak]);
  assert.ok(p.y < 0.75, 'Lamp failed to lower');
  if (intent === 'tap') assert.equal(gait.stride, 0, 'Short taps failed to settle');
  else assert.ok(gait.stride > 0.99, 'Failed to resume a full stride');
  if (intent === 'rest') {
    for (let i = 0; i < hz * 4 && !motion.rest.settled; i++) step();
    assert.ok(motion.rest.settled && actor.getObjectByName('pelvis').getWorldPosition(p).y < 0.55);
  } else assert.equal(gait.running, Number(intent === 'run'));
  playback.dispose();
  return +(peak * 100).toFixed(2);
}
for (const hz of [30, 60, 120]) {
  const peaks = ['walk', 'run', 'rest', 'tap'].map(intent => [intent, interruptInspection(hz, intent)]);
  console.log({ hz, maxWickStepCm: Object.fromEntries(peaks) });
}

const root = new T.Group().add(scene);
const player = keeperPlayback(scene, animations, 'haven');
const director = keeperDirection(root, player.pose);
const at = (name) => scene.getObjectByName(name).getWorldPosition(new T.Vector3());
const delta = (a, b) => at(a).sub(at(b));
let time = 0;
for (const speed of [LAST_LIGHT_WORLD_WALK_SPEED, LAST_LIGHT_WORLD_RUN_SPEED]) {
  const run = speed === LAST_LIGHT_WORLD_RUN_SPEED;
  let span = 0;
  for (let f = 0; f < 180; f++) {
    const gait = director.update(time += dt, dt, speed * dt, 0);
    if (f < 30) continue;
    assert.equal(gait.running, Number(run));
    const across = delta('upper_armL', 'upper_armR').normalize();
    span = Math.max(span, delta('forearmL', 'forearmR').dot(across));
    assert.ok(at('Wick').y > 0.4);
  }
  assert.ok(span > 0.45 && span < 0.54, 'Elbow spread ' + span);
  console.log({ speed, elbowSpan: span });
}
// Exercise the shipped props on the live chest socket. Each holder has its
// own slide state, so all weapons see exactly the same frame of the clip.
const dressing = dressKeeper(scene);
const straps = [];
// A single box around a curved blade also encloses the empty space between
// the guard and tip. Split it along its axis, conservatively including every
// triangle in each slice it touches.
function sections(mesh) {
  const boxes = new Map(), tri = new T.Box3(), vertex = new T.Vector3();
  for (const part of mesh.children) {
    const { index, attributes: { position } } = part.geometry;
    part.updateMatrix();
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      tri.makeEmpty();
      for (let n = i; n < i + 3; n++)
        tri.expandByPoint(vertex.fromBufferAttribute(position, index?.getX(n) ?? n).applyMatrix4(part.matrix).multiply(mesh.scale));
      for (let k = Math.floor(tri.min.y * 25); k <= Math.floor(tri.max.y * 25); k++) {
        if (!boxes.has(k)) boxes.set(k, new T.Box3());
        const box = boxes.get(k).union(tri);
        box.min.y = Math.max(k / 25, box.min.y);
        box.max.y = Math.min((k + 1) / 25, box.max.y);
      }
    }
  }
  return [...boxes.values()];
}
for (const { id } of Object.values(catalog).filter(b => isWeapon(b) && inRotation(b))) {
  const file = await readFile(new URL('../../public/outfit/' + id + '.glb', import.meta.url));
  const source = await loader.parseAsync(Uint8Array.from(file).buffer, '');
  const mesh = rigidCopy(source.scene);
  backCarry(mesh, id);
  const parts = sections(mesh);
  const hull = parts.reduce((box, part) => box.union(part), new T.Box3());
  const strap = new T.Group().add(mesh);
  dressing.sling.add(strap);
  straps.push({ id, mesh, hull, parts, pitch: mesh.rotation.x, last: undefined, settle: benchCarry(strap) });
}
const skins = [];
scene.traverse(mesh => {
  if (!mesh.isSkinnedMesh) return;
  const skin = mesh.geometry.attributes.skinIndex;
  const points = [];
  for (let i = 0; i < skin.count; i++) {
    const name = mesh.skeleton.bones[skin.getX(i)].name;
    if (/^(head|hand|thumb|index|middle|ring|little)/.test(name))
      points.push({ i, point: new T.Vector3() });
  }
  if (points.length) skins.push({ mesh, points });
});
const axis = new T.Matrix4(), v = new T.Vector3(), bounds = new T.Box3();
let clearance = Infinity, peak = 0, slip = 0, gap = Infinity;
function checkBackCarry(sampleSkin) {
  root.updateMatrixWorld(true);
  if (sampleSkin) for (const { mesh, points } of skins) {
    for (const { i, point } of points) mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
  }
  for (const strap of straps) {
    const { id, mesh, settle, hull, last } = strap;
    settle();
    mesh.updateMatrixWorld(true);
    axis.extractRotation(mesh.matrixWorld).copyPosition(mesh.matrixWorld);
    for (const part of strap.parts) {
      bounds.copy(part).applyMatrix4(axis);
      if (bounds.min.y <= 0.46) assert.fail(id + ' clipped bench at ' + rest.phase);
      clearance = Math.min(clearance, bounds.min.y - 0.46);
      peak = Math.max(peak, bounds.max.y);
    }
    const shift = mesh.position.length();
    if (last !== undefined) slip = Math.max(slip, Math.abs(shift - last));
    strap.last = shift;
    assert.ok(v.set(0, 1, 0).applyQuaternion(mesh.quaternion).cross(mesh.position).length() < 1e-6);
    if (!sampleSkin) continue;
    axis.invert();
    for (const { points } of skins) {
      for (const { point } of points) {
        let separation = hull.distanceToPoint(v.copy(point).applyMatrix4(axis));
        if (separation < 0.012) {
          separation = Infinity;
          for (const part of strap.parts) separation = Math.min(separation, part.distanceToPoint(v));
        }
        if (separation <= 0.002) assert.fail(id + ' hit hood or gloves at ' + rest.phase);
        gap = Math.min(gap, separation);
      }
    }
  }
}
const rest = new BenchRest(), body = createLastLightMovementState();
rest.begin(body);
let feet, drift = 0;
for (let f = 0; f < 480; f++) {
  const { x, z } = body;
  if (f === 360) rest.leave();
  rest.update(body, dt, stepLastLightMovement);
  root.position.copy(body);
  root.rotation.y = body.facing;
  director.update(time += dt, dt, Math.hypot(body.x - x, body.z - z), rest.phase);
  if (rest.phase || f >= 360) checkBackCarry(f % 9 === 0);
  if (rest.phase > 0.13 && rest.phase < 0.87) {
    const point = (name) => at(name).setY(0);
    feet ??= [point('footL'), point('footR')];
    drift = Math.max(drift, feet[0].distanceTo(point('footL')), feet[1].distanceTo(point('footR')));
  }
  if (f === 350) assert.ok(rest.settled && at('pelvis').y < 0.55);
}
assert.ok(!rest.active && at('pelvis').y > 0.9);
assert.ok(feet && drift < 0.006, 'Boot drift ' + drift);
// Sit back down and change our mind half-way, while the pole is sliding.
rest.begin(body);
let cancelled = false;
for (let f = 0; f < 180 && rest.active; f++) {
  if (rest.phase >= 0.28 && rest.requested) {
    rest.leave();
    cancelled = true;
  }
  rest.update(body, dt, stepLastLightMovement);
  director.update(time += dt, dt, 0, rest.phase);
  checkBackCarry(f % 9 === 0);
}
assert.ok(cancelled && !rest.active);
assert.ok(peak < 2.4 && slip < 0.049 && Number.isFinite(gap), 'Lift or step too large: ' + [peak, slip]);
// Move the same pose past the edge of the planks. No frame may snap back.
for (let f = 0; f < 100; f++) {
  root.translateZ(0.02);
  for (const { mesh, settle } of straps) {
    const angle = mesh.rotation.x, slide = mesh.position.length();
    settle();
    assert.ok(Math.abs(angle - mesh.rotation.x) < 0.006);
    assert.ok(Math.abs(slide - mesh.position.length()) < 0.01);
  }
}
for (const { mesh, settle, pitch } of straps) {
  settle();
  assert.equal(mesh.position.length(), 0);
  assert.equal(mesh.rotation.x, pitch);
}
dressing.dispose();
console.log({ weapons: straps.length, clearance, peak, slip, gap });
player.dispose();
console.log('PASS', { entries, drift });
