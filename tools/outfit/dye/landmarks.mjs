// Coordinates of the approved strike surfaces before re-topology. Never copy
// triangles from an exported model. Keep each marked vertex in the new sculpt
// at the exact same Float32 position, even when apertures re-index the stock.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { archive } from '../archive.mjs';

await import('tsx/esm');
const { spearHeads } = await import('../../../src/dev/showroom/spear-heads.ts');
const { clubHeads } = await import('../../../src/dev/showroom/club-heads.ts');

// Workshop vertex numbers. The knives include both the complete sharpened
// outline from blade-edges.ts and the separate contacts of all three strokes.
// The hook includes both the historical horizontal take and the vertical take.
const pinned = {
  short_knife: [1299, 1301, 900, 1265, 1297, 1307, 906],
  dagger: [411, 865, 437, 1277, 1285, 1321, 448],
  machete: [1899, 1901, 650, 535, 553, 575, 583, 597, 605, 613, 633, 654],
  sabre: [537, 1713, 569, 1677, 1703, 1715, 547, 555, 581],
  boning_knife: [11165, 11167, 10715, 10687, 10699, 10727],
  claw_hammer: [10371, 12392],
  crowbar: [11439, 12169, 12994, 12896, 13382, 11022],
};

export function landmarkPositions(id) {
  const spear = spearHeads[id], club = clubHeads[id];
  if (!spear && !club && !pinned[id]) return;
  const bytes = readFileSync(join(archive(id, 'review', '01'), 'review.glb'));
  const n = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, 20 + n));
  const index = doc.meshes[0].primitives[0].attributes.POSITION;
  const a = doc.accessors[index], v = doc.bufferViews[a.bufferView];
  assert(a.type === 'VEC3' && a.componentType === 5126 && !v.byteStride);
  const p = new Float32Array(bytes.buffer, bytes.byteOffset + n + 28 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * 3);
  const ids = spear ? [spear.vertex, ...spear.edgeVertices]
    : club ? Object.values(club.points).map(c => c.vertex % a.count) : pinned[id];
  const marks = new Map(ids.map(i => [i, p.slice(i * 3, i * 3 + 3)]));
  return { count: a.count, marks };
}

export function holdLandmarks(id, pos) {
  const source = landmarkPositions(id);
  if (!source) return null;
  const lock = new Uint8Array(pos.length / 3);
  for (const [i, [x, y, z]] of source.marks) {
    let found = false;
    for (let j = 0; j < pos.length; j += 3) {
      if (pos[j] === x && pos[j + 1] === y && pos[j + 2] === z) {
        lock[j / 3] = 1;
        found = true;
      }
    }
    assert(found, id + ' 造型移动了标定触点 #' + i);
  }
  return lock;
}
