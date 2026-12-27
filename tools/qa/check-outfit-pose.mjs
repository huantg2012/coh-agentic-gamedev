/** node --import tsx tools/qa/check-outfit-pose.mjs
 * Exercise the fitting-room clone with the shipped skeleton and meshes.
 * Texture decoding and WebGL are unnecessary for these geometric checks. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MathUtils, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { catalog, isWeapon } from '../../src/systems/arsenal/catalog.ts';
import { alignWeapon, fitKeeperGrip, poseAt } from '../../src/systems/arsenal/choreography.ts';
import { describe, trial } from '../../src/systems/arsenal/describe.ts';
import { poseKeeper } from '../../src/systems/arsenal/display.ts';
import { inRotation } from '../../src/systems/arsenal/melee.ts';
import { rigidCopy } from '../../src/systems/outfit/assets.ts';
import { bindApparel } from '../../src/systems/outfit/bind.ts';

globalThis.self ??= globalThis;
const loader = new GLTFLoader().register(parser => {
  parser.loadMaterial = async i => new MeshBasicMaterial({ name: parser.json.materials[i].name });
  return { name: 'geometry-only' };
});
const load = async path => loader.parseAsync(Uint8Array.from(await readFile('public/' + path + '.glb')).buffer, '');
const { scene, animations } = await load('haven/keeper-v3');
const stage = poseKeeper(scene, animations, true);
const bone = name => scene.getObjectByName(name);
const world = node => node.getWorldPosition(new Vector3());
const rotation = node => node.getWorldQuaternion(new Quaternion());
const { socket } = stage;
const handle = socket.children[0];
const bail = bone('Lantern');
const fingers = ['index', 'middle', 'ring', 'little'];
const gloves = scene.getObjectsByProperty('isSkinnedMesh', true);
const weapons = Object.values(catalog).filter(b => isWeapon(b) && inRotation(b));
let samples = 0, maxBend = 0, maxGap = 0;

function sample(t, attack) {
  stage.sample(t, attack);
  scene.updateMatrixWorld(true);
  samples++;
  for (const side of ['L', 'R']) {
    if (side === 'R' && !handle.children.length) continue;
    const wrist = bone('hand' + side);
    const forearm = world(wrist).sub(world(bone('forearm' + side)));
    const palm = new Vector3(0, 1, 0).applyQuaternion(rotation(wrist));
    const bend = MathUtils.radToDeg(palm.angleTo(forearm));
    maxBend = Math.max(maxBend, bend);
    assert.ok(bend < 28, side + ' wrist at ' + t + 'ms: ' + bend);
    // Test the actual mounting point along the hand, independently of the
    // camera. At the old anchor the shaft passed beyond the index knuckle.
    const center = world(side === 'L' ? bail : socket);
    const depth = center.sub(world(wrist)).dot(palm);
    const roots = fingers.map(name => world(bone(name + '01' + side)).sub(world(wrist)).dot(palm));
    assert.ok(depth > 0.098 && depth < Math.max(...roots) - 0.008, side + ' grip depth ' + depth);
  }
  const hang = world(bail).sub(world(bone('Wick')));
  assert.ok(hang.y > 0.22 && hang.y / hang.length() > 0.94, 'Lamp swung over the hand');
}

// Compare actual skinned glove surfaces. A thumb that stops short or four
// straight fingers can pass a bone-anchor check while leaving a visible gap.
function contact(side) {
  const thumb = [], pads = [];
  const digit = /^(index|middle|ring)0[23]/;
  for (const mesh of gloves) {
    const skin = mesh.geometry.getAttribute('skinIndex');
    for (let i = 0; i < skin.count; i++) {
      const name = mesh.skeleton.bones[skin.getX(i)].name;
      if (!name.endsWith(side)) continue;
      const points = name === 'thumb03' + side ? thumb : digit.test(name) ? pads : null;
      if (points) points.push(mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld));
    }
  }
  let gap = Infinity;
  for (const a of thumb) for (const b of pads) gap = Math.min(gap, a.distanceTo(b));
  assert.ok(gap < 0.003, side + ' thumb gap ' + gap);
  maxGap = Math.max(maxGap, gap);
}

sample(0);
contact('L');
const low = world(bail), facing = rotation(bone('head'));
assert.ok(low.y > 1.18, 'Lamp sits below chest height');
sample(4000);
assert.ok(world(bail).y > low.y + 0.065, 'Lamp inspection has no lift');
assert.ok(rotation(bone('head')).angleTo(facing) > 0.18, 'Head stayed still');
sample(0);
assert.ok(low.distanceTo(world(bail)) < 1e-6, 'Seeking an idle pose accumulated drift');

for (const base of weapons) {
  const id = base.id;
  const weapon = alignWeapon(rigidCopy((await load('outfit/' + id)).scene), id);
  weapon.name = id;
  fitKeeperGrip(handle, id).add(weapon);
  const plan = describe(trial(base, 0), false, true).a;
  sample(0);
  contact('R');
  const start = world(socket);
  sample(9200);
  assert.ok(start.distanceTo(world(socket)) > 0.01, id + ' never moved in idle');
  for (const sequence of [1, 2]) {
    for (let i = 0; i <= 60; i++) {
      const elapsed = plan.interval * i / 60;
      sample(10000 + elapsed, poseAt(plan, elapsed, sequence === 1, sequence));
    }
  }
  handle.clear();
}
const unbind = bindApparel(scene, (await load('outfit/hand_suede')).scene, 'hand');
sample(0);
const worn = bone('Worn-hand').children[0];
assert.equal(worn.skeleton, gloves[0].skeleton);
assert.ok(low.distanceTo(world(bail)) < 1e-6, 'Gloves changed the hand pose');
unbind();
stage.dispose();
console.log(weapons.length + ' 把武器，' + samples + ' 帧。最大腕部偏转 ' + maxBend.toFixed(1) +
  '°，双手拇指与其余指节的最近顶点间距上限 ' + (maxGap * 1000).toFixed(2) + ' mm。');
