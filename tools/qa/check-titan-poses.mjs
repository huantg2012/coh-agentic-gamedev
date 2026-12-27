// node --import tsx tools/qa/check-titan-poses.mjs
// Exercise the shipped skins and the live view without a GPU. For a denser
// skin check, FULL_SKIN=1 visits every vertex instead of one in nineteen.
import assert from 'node:assert/strict';
import * as T from 'three';
import { RIFT_TITANS } from '@/generated/rift-field-pressure';
import { measure as countWorkshop } from '@/dev/showroom/studio';
import { creatureDetail } from '@/systems/crystal/creature-lod';
import { creatureBounds, CreatureView } from '@/systems/crystal/creature-screen';
import { titanFile } from '@/systems/crystal/models';
import { titanActor, titanView } from '@/systems/rift-sky/titan-view';
import { TitanHunt } from '@/systems/titan-hunt';
import { checkFaces } from '../creature-art/budget.mjs';
import { readModels } from '../crystal/read-models.mjs';

const bank = await readModels(RIFT_TITANS.map((r) => titanFile(r.kind)));
const round = (x) => Number(x.toFixed(2));
const stride = process.env.FULL_SKIN ? 1 : 19;
const capture = (root) => {
  root.updateMatrixWorld(true);
  const result = [];
  root.traverse((node) => {
    if (node.isBone) result.push(...node.matrixWorld.toArray());
  });
  const wake = root.getObjectByName('巨兽 · 余流');
  assert.equal(wake.geometry.instanceCount, 185);
  for (const prop of ['origin', 'flight', 'flow']) result.push(...wake.geometry.attributes[prop].array);
  result.push(...wake.material.uniforms.inversePass.value.elements);
  assert(result.every(Number.isFinite));
  return result;
};

function measure(r) {
  const { group, perform, passage, phaseAt } = titanActor(r, bank, true);
  const body = group.children[0];
  const bones = [],
    skins = [];
  body.traverse((node) => {
    if (node.isBone) bones.push(node);
    if (node.isSkinnedMesh) skins.push(node);
  });
  const wind = r.windupMs / 1000,
    spacing = r.spacingMs / 1000;
  const sweep = creatureBounds('titan/' + r.kind).sweep;
  const pose = (time, attack, reduced = false) => {
    const elapsed = attack ? time + wind : undefined;
    const cover = passage.pose(group, phaseAt(elapsed ?? time, attack), attack, reduced);
    perform(time + (attack ? r.firstMs / 1000 + wind : 0), 0, 0, elapsed, reduced);
    group.updateMatrixWorld(true);
    return cover;
  };
  const v = new T.Vector3(),
    p = new T.Vector3();
  const height = (name) => v.setFromMatrixPosition(body.getObjectByName(name).matrixWorld).y;
  let low = Infinity,
    maxJump = 0,
    maxAngle = 0;
  const local = new T.Box3();
  const prev = bones.map(() => new T.Quaternion());
  const lengths = bones.map((b) => b.position.length());
  const reducedRoll = [0, 0];
  for (const reduced of [false, true])
    for (const attack of [false, true]) {
      const begin = attack ? -r.windupMs : 0;
      const end = attack ? 2 * r.spacingMs + 4880 : 10800;
      let distance = 0,
        ascent = 0;
      for (let ms = begin; ms <= end; ms += 10) {
        const cover = pose(ms / 1000, attack, reduced);
        if (ms === end) assert.equal(cover, 0);
        if (ms === 0) assert.equal(cover, 1);
        if (ms !== begin) {
          maxJump = Math.max(maxJump, p.distanceTo(group.position));
          if (ms >= end - 3800) {
            distance += Math.hypot(p.x - group.position.x, p.z - group.position.z);
            ascent += Math.abs(p.y - group.position.y);
          }
          for (let i = 0; i < bones.length; i++) {
            const b = bones[i];
            maxAngle = Math.max(maxAngle, prev[i].angleTo(b.quaternion));
            assert(b.scale.distanceToSquared(unit) < 1e-8, b.name);
            if (b.name !== 'Root' && b.name !== 'Firebox')
              assert(Math.abs(b.position.length() - lengths[i]) < 0.001, b.name);
          }
        }
        p.copy(group.position);
        reducedRoll[+reduced] = Math.max(reducedRoll[+reduced], Math.abs(group.rotation.z));
        bones.forEach((b, i) => prev[i].copy(b.quaternion));
        if (ms % 100 && ms !== r.spacingMs && ms !== r.spacingMs * 2) continue;
        for (const mesh of skins) {
          const count = mesh.geometry.attributes.position.count;
          for (let i = 0; i < count; i += stride) {
            mesh.getVertexPosition(i, v);
            local.expandByPoint(v);
            v.applyMatrix4(mesh.matrixWorld);
            low = Math.min(low, v.y);
          }
        }
      }
      assert(distance > 1.3 * ascent && distance > 115, 'vertical exit');
    }
  assert(maxJump < 1.6 && maxAngle < 0.1, 'discontinuous body or rig');
  assert(sweep.containsBox(local), 'skin exceeds culling bounds');
  assert(low > 3, 'skin below floor');
  assert(reducedRoll[1] < 0.55 * reducedRoll[0], 'undamped bank');
  // The body and wake must agree on repeated visits, out-of-order samples,
  // and a cold return after the culler skipped a second and a half.
  for (const time of [-1.1, -0.15, 0, 0.11, 0.64, 1.28, 2.23]) {
    pose(time, true);
    const at = capture(group);
    pose(time, true);
    assert.deepEqual(capture(group), at, 'pause');
    pose(7, false);
    pose(time, true);
    assert.deepEqual(capture(group), at, 'scrub');
    for (let i = 68; i >= 0; i--) pose(time - i / 30, true);
    assert.deepEqual(capture(group), at, 'sampled playback');
  }
  const landmarks = (t, ...names) => {
    pose(t, true);
    return names.map(height);
  };
  const key = r.kind === 'whale' ? 'Flukes' : r.kind === 'stag' ? 'Visor' : 'PalmL';
  const drop = landmarks(-0.4, key)[0] - landmarks(0.1, key)[0];
  assert(drop > (r.kind === 'whale' ? 85 : 30), 'unreadable strike');
  if (r.kind === 'kiln') {
    const [left, right] = landmarks(0, 'PalmL', 'PalmR');
    const [nextLeft, nextRight] = landmarks(spacing, 'PalmL', 'PalmR');
    assert(right - left > 12 && nextLeft - nextRight > 12, 'alternating arms');
    assert(landmarks(2 * spacing, 'PalmL', 'PalmR').every((y) => y < 50));
  }
  const start = performance.now();
  for (let i = 0; i < 3000; i++) pose((i % 470) / 100 - 2.3, true);
  console.log(r.kind, {
    drop: round(drop),
    minHeight: round(low),
    max10ms: round(maxJump),
    maxDeg10ms: round((maxAngle * 180) / Math.PI),
    bankDeg: reducedRoll.map((x) => round((x * 180) / Math.PI)),
    meanPoseUs: round((performance.now() - start) / 3),
  });
}

// Only mock the warning's DOM sink. Use TitanHunt, view projection, actor,
// world-space marks and stored timings unchanged.
const unit = new T.Vector3(1, 1, 1);
const grid = { rows: 256, cols: 256, tileSize: 8, isOpaque: () => false };
const home = { x: 1024, y: 1024 };
globalThis.document = { createElement: () => ({ append() {}, style: {}, dataset: {} }) };

function checkWorkshop(r) {
  const { group, perform } = titanActor(r, bank);
  const lod = creatureDetail([group]);
  const wake = group.getObjectByName('巨兽 · 余流');
  perform(1.7, 1, 0, 1.1);
  assert.equal(countWorkshop([wake]).faces, 370);
  for (const prop of ['origin', 'flight', 'flow']) {
    const attr = wake.geometry.attributes[prop];
    assert.equal(attr.count, 185 * 6);
    for (let i = 0; i < attr.count; i++) {
      assert(Number.isFinite(attr.getX(i)) && Number.isFinite(attr.getW(i)));
      if (i % 6) assert.equal(attr.getW(i), attr.getW(i - 1));
    }
  }
  const faces = [0, 1, 2].map((level) => {
    lod.set(level);
    return countWorkshop([group]).faces;
  });
  checkFaces('titan/' + r.kind, ...faces);
  console.log(r.kind, 'workshop faces including wake', faces);
}

function checkView(r) {
  const camera = new T.PerspectiveCamera(69, 1.5, 0.55, 920);
  const view = new CreatureView();
  camera.position.set(home.x, 31.375, home.y);
  function look(sign) {
    camera.lookAt(home.x + sign * 250, 61, home.y);
    view.begin(camera);
  }
  const cues = [],
    hits = [];
  function make() {
    const scene = new T.Scene(),
      hunt = new TitanHunt(r, grid, (cue) => cues.push(cue));
    let banner;
    const draw = titanView(scene, hunt, home, bank, {
      append(node) {
        banner = node;
      },
    });
    return {
      hunt,
      draw,
      banner,
      root: scene.getObjectByName(r.name),
      mark: scene.getObjectByName('巨兽 · 落点 0'),
    };
  }
  const { hunt, draw, root, mark, banner } = make();
  const advance = (time) => hunt.advance(time, home, 0, (_key, amount) => hits.push(amount));
  look(1);
  assert.equal(draw(3500, home, false, view), true);
  assert(root.visible && banner.dataset.risk === 'intro');
  assert(!draw(10800, home, false, view) && !root.visible);
  const at = r.firstMs + r.windupMs - 280;
  advance(at);
  look(-1);
  assert(draw(at, home, false, view));
  assert(!root.visible && mark.visible && banner.dataset.risk === 'danger');
  look(1);
  assert(draw(at, home, false, view) && root.visible);
  const restored = make();
  restored.hunt.restore(hunt.exportState(), at);
  restored.draw(at, home, false, view);
  assert.deepEqual(capture(restored.root), capture(root));
  const before = capture(root);
  draw(at, { x: 910, y: 805 }, false, view);
  assert.deepEqual(capture(root), before, 'body cannot follow the player after a lock');
  assert.equal(banner.dataset.risk, 'safe');
  for (const strike of hunt.marks) {
    advance(strike.dueMs);
    draw(strike.dueMs, home, false, view);
    advance(strike.dueMs);
  }
  assert.deepEqual(hits, [r.damage]);
  assert.deepEqual(cues, ['call', ...hunt.marks.map(() => 'impact')]);
  assert(!draw(hunt.marks.at(-1).dueMs + 4880, home, false, view) && !root.visible);
}

for (const r of RIFT_TITANS) {
  measure(r);
  checkWorkshop(r);
  checkView(r);
  checkView({ ...r, windupMs: r.windupMs + 877, spacingMs: r.kind === 'kiln' ? 920 : 0 });
}
