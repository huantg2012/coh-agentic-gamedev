// Offline samples of the native renderer contract, without a scene, controller or save.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { CRYSTAL_SWINGS } from '@/generated/crystal-swings';
import { Actors, glowTexture } from '@/systems/crystal/actors';
import { collapse } from '@/systems/crystal/cast-motion';
import { Hands } from '@/systems/crystal/equipment';
import { keeperShadow } from '@/systems/crystal/keeper-shadow';
import { keeperAsset } from '@/systems/haven/keeper-model';
import { startStroke } from '@/systems/motion/crystal-contact';
import { handTakes } from '@/dev/showroom/cast-takes';
import { enemyRelease } from '@/systems/motion/attack-clock';
import { readModels } from './read-models.mjs';

const models = await readModels(['bearer', 'choir', 'remnants', 'arms', 'lantern']);
const frame = createPresentationFrame();
const scene = new T.Scene();
const population = {};
for (const row of CRYSTAL_FAUNA) {
  if (row.kind !== 'human' && row.kind !== 'animal') continue;
  population[row.id] = row;
  frame.enemies.push({
    id: row.id,
    position: { x: 0, y: 0 },
    velocity: { x: 0, y: 0 },
    hp: 1,
    visibility: 1,
    attack: { phase: 'idle', progress: 0 },
    activity: { phase: 'active', progress: 1 },
    facing: Math.PI / 2,
  });
}
const hosts = {
  getSubjects: () => [],
  getCrystalExposure: () => ({ population }),
  collectMeleeTargets: () => {},
};
let light = 1;
const troupe = new Actors(
  {
    crystal: { hosts, controls: {} },
    readPresentationFrame: () => frame,
    visibilityAt: () => light,
  },
  scene,
  models,
  glowTexture(),
);
const sample = (ms, seconds = ms * 0.001) => {
  frame.elapsedMs = ms;
  troupe.update(frame, seconds);
  scene.updateMatrixWorld(true);
};
const ids = Object.keys(population);
const signatures = new Map(ids.map((id) => [id, new Set()]));
const matrix = (id) => scene.getObjectByName(id).matrixWorld.toArray();
const shape = (id) => {
  const vector = [];
  scene.getObjectByName(id).traverse((o) => {
    if (!o.isMesh && !o.isLight && !o.isSprite) vector.push(...o.matrixWorld.elements);
  });
  assert(vector.length && vector.every(Number.isFinite));
  return vector.map((x) => x.toFixed(3)).join('/');
};
for (let i = 0; i < 3; i++) {
  for (const e of frame.enemies) e.attack = { phase: 'windup', progress: 0.54, facingAngle: e.facing };
  // Freeze breath and idle offsets to compare only the committed attack.
  sample(1500 * i + 100, 0.1);
  for (const id of ids) signatures.get(id).add(shape(id));
  for (const e of frame.enemies) e.attack = enemyRelease(0, e.facing);
  sample(1500 * i + 300, 0.1);
  for (const e of frame.enemies) e.attack = enemyRelease(325, e.facing);
  sample(1500 * i + 625, 0.1);
}
for (const [id, poses] of signatures) assert.equal(poses.size, 3, id + ' windups');

const event = (id, kind, ms) => ({
  sequence: frame.events.length + 1,
  elapsedMs: ms,
  id,
  kind,
  position: { x: 0, y: 0 },
  direction: { x: 1, y: 0 },
});
for (const id of ids) frame.events.push(event(id, 'enemy-hit', 3700));
sample(3800);
const before = ids.map(shape);
for (const id of ids) frame.events.push(event(id, 'enemy-death', 3900));
// The bridge reuses the old array slots immediately. Shatter only after
// balance has been lost. Continue the motion when the event history rolls.
for (const e of frame.enemies) e.position.x = 900;
frame.enemies.length = 0;
sample(3990);
assert.equal(scene.getObjectByName('fractured-lamellae').count, 0);
frame.events.length = 0;
sample(4210);
for (const [i, id] of ids.entries()) {
  assert(scene.getObjectByName(id).visible && Math.abs(matrix(id)[12]) < 30, id + ' retained pose');
  assert.notEqual(shape(id), before[i]);
}
light = 0;
sample(4250);
for (const id of ids) assert(!scene.getObjectByName(id).visible, id + ' occluded');
light = 1;
sample(4660);
assert(scene.getObjectByName('fractured-lamellae').count > 0);
for (const id of ids) assert.equal(scene.getObjectByName(id).visible, collapse(id) > 0.76, id + ' release');
sample(10900);
assert.equal(scene.getObjectByName('fractured-lamellae').count, 0);
troupe.dispose();

const hands = new Hands(models);
const { takes } = handTakes(hands);
const tool = hands.scene.getObjectByName('bar');
const grips = new Set();
for (const action of takes.filter((take) => take.name.startsWith('攻击 · '))) {
  action.sample(0.412);
  const a = tool.matrixWorld.clone();
  grips.add(a.toArray().join('/'));
  takes.at(-1).sample(0.65);
  action.sample(0.412);
  assert(a.equals(tool.matrixWorld), action.name + ' seek');
}
assert.equal(grips.size, 4);

// Feed the live near pass and the shadow the same frame, without a workshop
// mixer. Terminal frames clear the equipment while the last grip is visible.
const raw = await readFile('public/' + keeperAsset);
const asset = await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), '');
const sun = new T.DirectionalLight();
const shadow = keeperShadow(scene, hands, sun.shadow.getFrustum(), asset);
const root = scene.getObjectByName('keeper-shadow');
sun.shadow.updateMatrices(sun);
root.traverse(node => {
  if (!node.isMesh) return;
  assert(node.frustumCulled && node.castShadow);
  assert(node.intersectsFrustum(sun.shadow.getFrustum()));
  assert(!node.intersectsFrustum(new T.Frustum()));
});
const wrist = root.getObjectByName('handR');
const head = root.getObjectByName('head');
const grip = root.getObjectByName('keeper-shadow-grip');
const live = createPresentationFrame();
live.player.weaponDefinitionId = 'crowbar_plain';
function draw(death = 0) {
  live.elapsedMs += 33;
  hands.update(live, 0, 0, death);
  shadow.update(live, death);
  root.updateMatrixWorld(true);
  assert(wrist.matrixWorld.elements.every(Number.isFinite));
  return wrist.matrixWorld.toArray().map((v) => v.toFixed(3)).join('/');
}
draw();
const height = head.matrixWorld.elements[13];
const reaches = new Set();
const attack = live.player.attack;
for (let i = 1; i <= 4; ++i) {
  const stroke = startStroke(attack.stroke);
  const { windupMs, activeMs, recoveryMs } = CRYSTAL_SWINGS[stroke.id];
  Object.assign(attack, { stroke, sequence: i, windupMs, activeMs, recoveryMs, phase: 'active',
    elapsedMs: windupMs + 0.5 * activeMs });
  reaches.add(draw());
}
assert.equal(reaches.size, 4, 'full-body swings');
Object.assign(attack, { phase: 'idle', elapsedMs: 0, stroke: undefined });
Object.assign(live.search, { channelId: 'fibres', progress: 0.5 });
draw();
assert.equal(grip.visible, false, 'stowed while searching');
Object.assign(live.search, { channelId: null, progress: null });
live.elapsedMs += 800;
draw();
assert.equal(grip.visible, true);
live.player.weaponDefinitionId = null;
draw(0.001);
assert.equal(grip.visible, true, 'keep the last grip during the fall');
draw(1);
assert(head.matrixWorld.elements[13] < height * 0.75, 'fall');
shadow.dispose();
assert.equal(root.parent, null);
console.log(
  '4 species × 3 windups, death after removal, occlusion, 7 s expiry, 4 grips and the keeper shadow passed.',
);
