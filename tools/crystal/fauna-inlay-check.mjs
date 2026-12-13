// TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/crystal/fauna-inlay-check.mjs
import assert from 'node:assert/strict';
import { readModels } from './read-models.mjs';
import * as T from 'three';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import faunaInlay from '@/dev/showroom/fauna-inlay.models';
import { Fractures } from '@/systems/crystal/fracture';
import { Actors, glowTexture } from '@/systems/crystal/actors';

const assets = await readModels(['bearer', 'choir', 'remnants']);
const entries = new Map();
faunaInlay({
  assets,
  add(e) {
    assert(!entries.has(e.id), 'Duplicate display ' + e.id);
    entries.set(e.id, e);
  },
  warn: assert.fail,
});
assert.equal(entries.size, 3 * CRYSTAL_FAUNA.length);

// Construct the production renderer with distinct spawn keys. Its grade must
// reach both ordinary actors and instanced colonies exactly as in the studio.
const mobile = (row) => row.kind === 'animal' || row.kind === 'human';
const key = (row) => 'resident-' + row.id;
const population = Object.fromEntries(CRYSTAL_FAUNA.map((row) => [key(row), row]));
const enemies = CRYSTAL_FAUNA.filter(mobile).map((row) => ({ id: key(row) }));
const hosts = {
  getCrystalExposure: () => ({ population }),
  getSubjects: () => CRYSTAL_FAUNA.filter((row) => !mobile(row)).map((row) => ({ id: key(row) })),
};
const context = { crystal: { hosts }, readPresentationFrame: () => ({ enemies }) };
const scenes = new Map();
const texture = glowTexture();
for (const grade of ['low', 'medium', 'severe']) {
  const scene = new T.Scene();
  new Actors(context, scene, assets, texture, grade);
  scenes.set(grade, scene);
}

// Split the merged, flat-shaded triangles into connected solids. This checks
// the actual rendered cut, independently of its authoring coordinates.
function prisms(mesh) {
  const { position, uv } = mesh.geometry.attributes;
  const parents = Array.from({ length: position.count }, (_, i) => i);
  const points = new Map();
  const find = (i) => (parents[i] === i ? i : (parents[i] = find(parents[i])));
  for (let i = 0; i < position.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(position, i);
    const key = v.toArray().join(',');
    if (points.has(key)) parents[find(i)] = find(points.get(key));
    else points.set(key, i);
    if (i % 3) parents[find(i)] = find(i - 1);
  }
  const result = new Map();
  for (const i of points.values()) {
    const group = find(i);
    if (!result.has(group)) result.set(group, { foot: [], crown: [] });
    const end = uv.getY(i) < 0.001 ? 'foot' : 'crown';
    result
      .get(group)
      [end].push(new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
  }
  return [...result.values()];
}
const mean = (vs) => vs.reduce((sum, v) => sum.add(v), new T.Vector3()).divideScalar(vs.length);

function inspectRig(entry) {
  const host = [],
    pieces = [];
  const [actor] = entry.roots;
  actor.traverse((m) => {
    if (m.isMesh) (m.name.endsWith('-inlay') ? pieces : host).push(m);
    if (m.material?.name === 'Wet pelt') assert(m.geometry.hasAttribute('uv'), 'Missing coat coordinates');
  });
  assert(host.length && pieces.length, entry.name);
  const ray = new T.Raycaster();
  const touches = (a, b) => {
    ray.set(a, b.clone().sub(a).normalize());
    ray.far = a.distanceTo(b);
    return ray.intersectObjects(host, false).length > 0;
  };
  const mask = actor.getObjectByName(actor.name + 'Mask');
  const start = mask.quaternion.clone();
  let count = 0;
  for (const t of [0, 2.2, 4.2, 4.47]) {
    entry.tick(t, 1 / 60);
    actor.updateMatrixWorld(true);
    if (t === 4.2) assert(mask.quaternion.angleTo(start) > 0.1, entry.name + ' static head');
    count = 0;
    for (const mesh of pieces) {
      for (const { foot, crown } of prisms(mesh)) {
        const base = mean(foot),
          tip = mean(crown);
        assert(foot.length >= 3 && crown.length >= 3);
        assert(
          touches(base, tip) || foot.some((p) => touches(p, tip) || touches(p, base)),
          entry.id + ' loose crystal on ' + mesh.name + ' at ' + t,
        );
        count++;
      }
    }
  }
  return count;
}

const previousShell = new Map();
function inspectHuman(entry, grade, id) {
  const [actor] = entry.roots;
  const live = scenes.get(grade).getObjectByName(id);
  assert(live && actor.name === id && actor !== live, id);
  const shellName = { low: 'CrystalLow', medium: 'CrystalMedium', severe: 'CrystalSevere' }[grade];
  let meshCount = 0;
  actor.traverse((m) => {
    if (!m.isMesh || m.isSprite) return;
    meshCount++;
    assert(m.isSkinnedMesh && m.skeleton.bones.length >= 60 && m.visible);
    if (m.name.startsWith('Crystal')) assert.equal(m.name, shellName);
    const instance = live.getObjectByName(m.name);
    assert(instance?.isSkinnedMesh && instance.geometry === m.geometry && instance.material !== m.material);
    assert(instance.skeleton !== m.skeleton && instance.skeleton.bones[0] !== m.skeleton.bones[0]);
  });
  assert(meshCount >= 16);
  const shell = actor.getObjectByName(shellName);
  assert(shell?.isSkinnedMesh && shell.userData.crystalCount > 0);
  assert(shell.geometry !== previousShell.get(id));
  previousShell.set(id, shell.geometry);
  const snap = (t) => {
    entry.tick(t, 0);
    actor.updateMatrixWorld(true);
    const pose = ['Eye', 'PalmL', 'PalmR', 'FootL', 'FootR'].map((key) => {
      const bone = actor.getObjectByName(key);
      assert(bone?.isBone);
      return bone.getWorldPosition(new T.Vector3());
    });
    pose.push(shell.getVertexPosition(0, new T.Vector3()).applyMatrix4(shell.matrixWorld));
    assert(pose.every((p) => p.toArray().every(Number.isFinite)));
    return pose;
  };
  const initial = snap(0.33);
  const samples = [1.84, 2.14, 2.44, 4.16, 4.315, 4.42, 4.75].map(snap);
  for (const [i, p] of initial.entries()) {
    assert(
      samples.some((q) => p.distanceTo(q[i]) > 0.26),
      entry.id + ' static joint / surface ' + i,
    );
  }
  const after = snap(0.33);
  assert(
    initial.every((p, i) => p.distanceTo(after[i]) < 1e-5),
    entry.id + ' nonlinear seek',
  );
  return shell.userData.crystalCount;
}

function inspectColony(entry) {
  const body = entry.roots.find((r) => r.name.startsWith('tissue-'));
  assert(body && body.isInstancedMesh, entry.name);
  const { position, anchor, layers } = body.geometry.attributes;
  assert.equal(anchor.count, position.count);
  assert.equal(layers.count, position.count);
  const solids = new Map();
  const skin = new T.BufferGeometry();
  skin.setAttribute('position', position);
  skin.setIndex([...body.geometry.index.array].filter((i) => anchor.getW(i) <= 0));
  const host = new T.Mesh(skin, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const ray = new T.Raycaster();
  const touches = (a, b) => {
    ray.set(a, b.clone().sub(a).normalize());
    ray.far = a.distanceTo(b);
    return ray.intersectObject(host, false).length > 0;
  };
  for (let i = 0; i < anchor.count; i++) {
    const k = anchor.getW(i);
    if (k <= 0) continue;
    if (!solids.has(k))
      solids.set(k, { foot: new T.Vector3().fromBufferAttribute(anchor, i), rim: [], crown: [] });
    const side = body.geometry.attributes.uv.getY(i) < 0.01 ? 'rim' : 'crown';
    solids.get(k)[side].push(new T.Vector3().fromBufferAttribute(position, i));
  }
  for (const { foot, rim, crown } of solids.values()) {
    const tip = mean(crown);
    assert(
      touches(foot, tip) ||
        rim.some((p) => touches(p, tip) || touches(p, foot)) ||
        crown.some((p) => touches(foot, p)),
      entry.id + ' loose crystal on tissue',
    );
  }
  for (const t of [0, 1.37, 5.8, 63]) {
    entry.tick(t, 1 / 60);
    assert(body.visible && body.count > 0, entry.id + ' invisible tissue');
    assert(body.count <= body.instanceMatrix.count);
    assert(body.instanceMatrix.array.every(Number.isFinite));
    assert.equal(body.material.uniforms.t.value, t);
    if (body.material.uniforms.field) assert(body.material.uniforms.field.value.image.data.some(Boolean));
  }
  return solids.size;
}

for (const row of CRYSTAL_FAUNA) {
  const counts = [];
  for (const [grade, label] of [
    ['low', '低污染'],
    ['medium', '中污染'],
    ['severe', '重污染'],
  ]) {
    const id = grade === 'medium' ? row.id : 'fauna/' + row.id + '/' + grade;
    const entry = entries.get(id);
    assert(entry && entry.name.includes(label) && entry.context.includes('晶化林床'), id);
    for (const node of entry.roots)
      node.traverse((m) => {
        if (!m.isMesh) return;
        for (const a of Object.values(m.geometry.attributes)) assert(a.array.every(Number.isFinite), id);
        if (m.name.endsWith('-inlay') || m.name.startsWith('tissue-')) {
          const live = scenes.get(grade).getObjectByName(m.name);
          assert(live?.isMesh, id + ' missing in production');
          for (const name of ['position', 'color', 'anchor', 'layers']) {
            assert.deepEqual(
              live.geometry.getAttribute(name)?.array,
              m.geometry.getAttribute(name)?.array,
              id + ' differs from production ' + m.name + ' ' + name,
            );
          }
        }
      });
    const n =
      row.kind === 'human'
        ? inspectHuman(entry, grade, row.id)
        : mobile(row)
          ? inspectRig(entry)
          : inspectColony(entry);
    assert(n > (counts.at(-1) ?? 0), id + ' missing physical progression');
    counts.push(n);
  }
  console.log(row.id, 'inlaid solids per body', counts.join('/'));
}

const scene = new T.Scene();
const fragments = new Fractures(scene, { one: CRYSTAL_FAUNA[0] }, 1);
// Subtracting this fractional timestamp from its deadline yields 6999.999999999999.
const death = { kind: 'enemy-death', id: 'one', sequence: 1, elapsedMs: 3500.3, position: { x: 0, y: 0 } };
for (const [ms, light, expected] of [
  [0, 1, 72],
  [100, 0, 0],
  [1100, 1, 72],
  [6999, 1, 72],
  [7000, 1, 0],
]) {
  fragments.update({ elapsedMs: death.elapsedMs + ms, events: ms === 0 ? [death] : [] }, () => light);
  const [batch] = scene.children;
  assert.equal(batch.count, expected);
  assert(batch.instanceMatrix.array.every(Number.isFinite));
  assert(batch.geometry.attributes.color.array.every(Number.isFinite));
}
console.log(entries.size, 'live exhibits, articulated anchors, density fields and fragment lifetime passed');
