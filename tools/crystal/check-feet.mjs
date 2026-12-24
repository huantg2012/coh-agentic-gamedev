import { writeFileSync } from 'node:fs';
import { readModels } from './read-models.mjs';
import assert from 'node:assert/strict';
import * as T from 'three';
import { contactPositions } from '@/systems/crystal/leg-batches';
import { remnant, glowTexture } from '@/systems/crystal/actors';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { CINDER_FAUNA } from '@/generated/cinder-fauna';
import { BASIN_FAUNA } from '@/generated/basin-fauna';
const basin = process.argv.includes('--basin');
const d = process.env.CAPTURE_DIR;
const kilns = process.argv.includes('--kilns');
const models = await readModels(
  ['bearer', 'choir', 'remnants'],
  basin ? 'ruptured-film' : kilns ? 'cinder-ridge' : 'crystal-fibre',
);
const tex = glowTexture();
const rows = (basin ? BASIN_FAUNA : kilns ? CINDER_FAUNA : CRYSTAL_FAUNA)
  .filter((row) => row.kind === 'animal' || row.kind === 'human')
  .map((r) => [r.id, r.name, r.kind, r.substrate, r.crystal]);
const samples = [];
const stance = ([id, name, kind, substrate, color]) => {
  const a = remnant(models, id, tex, parseInt(color, 16), 'severe');
  const human = kind === 'human';
  const footVertices = [];
  // Each human is one connected, weighted skin. Identify soles by their bone
  // weights, independent of which direction the mesh is currently facing.
  a.root.traverse((m) => {
    if (!human || !m.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    const list = [];
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > 0.32) continue;
      let side = -1;
      for (let j = 0; j < 4; j++) {
        if (skinWeight.getComponent(i, j) < 0.13) continue;
        const bone = m.skeleton.bones[skinIndex.getComponent(i, j)].name;
        if (/^(Foot|Toe)[LR]$/.test(bone)) side = bone.endsWith('L') ? 0 : 1;
      }
      list.push([i, side]);
    }
    if (list.length) footVertices.push([m, list]);
  });
  function soles() {
    const result = [Infinity, Infinity, Infinity];
    for (const [m, vertices] of footVertices)
      for (const [i, side] of vertices) {
        const y = m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y;
        result[2] = Math.min(result[2], y);
        if (side >= 0) result[side] = Math.min(result[side], y);
      }
    assert(result.every(Number.isFinite));
    return result;
  }
  const limbs = [];
  a.root.traverse((m) => {
    if (m.name.match(new RegExp('^' + (human ? '' : id) + 'Foot([LR]|[0-9]+)$'))) limbs.push(m);
  });
  assert.equal(limbs.length, id === 'Hound' ? 4 : id === 'Loom' ? 8 : 2);
  const v = new T.Vector3(),
    entries = [];
  function minY(obj) {
    let y = 500;
    obj.traverse((m) => {
      const p = contactPositions(m);
      if (p) {
        for (let i = 0; i < p.count; i++)
          y = Math.min(y, v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).y);
      }
    });
    return y;
  }
  let now = 0,
    distance = 0;
  for (const phase of ['idle', 'gait', 'windup', 'strike', 'recover', 'still']) {
    const minima = [],
      front = [],
      behind = [];
    let worst;
    for (let j = 0; j < 120; j++) {
      now += 1 / 60;
      if (phase === 'gait') distance += 35 / 60;
      a.pose(
        {
          position: { x: 0, y: distance },
          velocity: { x: 0, y: phase === 'gait' ? 35 : 0 },
          attack: {
            facingAngle: Math.PI / 2,
            phase: ['gait', 'still'].includes(phase) ? 'idle' : phase,
            progress: j / 119,
          },
          activity: { phase: phase === 'still' ? 'dormant' : 'active' },
          state: 'chase',
        },
        now,
        false,
        1,
      );
      a.root.updateMatrixWorld(true);
      const floor = human ? soles() : null;
      const heights = human ? floor.slice(0, 2) : limbs.map((m) => minY(id === 'Loom' ? m.parent : m));
      samples.push({ id, phase, j, heights });
      const min = Math.min(...heights);
      if (min === Infinity || !Number.isFinite(min)) throw Error('invalid feet: ' + id);
      assert(
        min <= 0.05 && min >= (human ? -0.006 : 0),
        id + ' lost contact during ' + phase + ' ' + j + ' min=' + min,
      );
      minima.push(min);
      front.push(...heights.slice(0, 2));
      behind.push(...heights.slice(2));
      const y = human ? floor[2] : minY(a.root);
      assert(y >= (human ? -0.006 : -0.001), id + ' floor penetration during ' + phase + ' ' + j + ' y=' + y);
      if (!worst || y < worst.y) worst = { y, j };
    }
    const range = (l) => (l.length ? [+Math.min(...l).toFixed(3), +Math.max(...l).toFixed(3)] : null);
    entries.push({ phase, plant: range(minima), front: range(front), rear: range(behind), worst });
  }
  return [id, entries];
};
const report = {};
for (const row of rows) {
  const [id, phases] = stance(row);
  console.log(
    id,
    phases.map((p) => p.phase + ' ' + p.plant.join('/') + ' global ' + p.worst.y.toFixed(3)),
  );
  report[id] = phases;
}
if (d) writeFileSync(d + '/feet.json', JSON.stringify(report, null, 2));
if (d) writeFileSync(d + '/samples.json', JSON.stringify(samples));
