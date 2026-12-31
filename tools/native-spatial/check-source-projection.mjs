/** node --import tsx tools/native-spatial/check-source-projection.mjs [--time]
 * The complete render mesh is the reference for construction footprints. */
import assert from 'node:assert/strict';
import { R100_NATIVE_WORLDS } from '../../src/generated/r100-native-worlds.ts';
import { nativeConstructionFootprints } from '../../src/generation/world-study/native-spatial-construction-shore.ts';
import { nativeFacePoints, nativePrimitive } from '../../src/generation/world-study/native-spatial-geometry.ts';
import {
  NATIVE_VOLUME_FAMILY_SEQUENCE, NATIVE_VOLUME_SHAPE_PROFILES, NATIVE_VOLUME_V4_PROFILES,
  buildNativeVolume, projectNativeVolume,
} from '../../src/generation/world-study/native-volume-geometry.ts';

function full(instances, family, seed) {
  const supportBounds = [], solidPrimitives = [], supportPrimitives = [];
  for (const { role, groundEdgeWidth, ...source } of instances) {
    const mesh = buildNativeVolume({ ...source, family: source.family ?? family,
      blocking: Number(role === 'solid'), seed: seed ^ Math.imul(source.id, 104729) });
    for (let i = 0; i < mesh.triangleCount; i++) {
      const p = nativeFacePoints(mesh, i);
      if (Math.abs((p[2] - p[0]) * (p[5] - p[1]) - (p[3] - p[1]) * (p[4] - p[0])) <= 1e-7) continue;
      const triangle = nativePrimitive(p, source.id);
      const { minX, minY, maxX, maxY } = triangle;
      supportBounds.push([minX, minY, maxX - minX, maxY - minY]);
      supportPrimitives.push(triangle);
      if (role === 'solid') solidPrimitives.push(triangle);
    }
  }
  return { supportBounds, solidPrimitives, supportPrimitives };
}

const base = { id: 1, x: 0, y: 0, rotation: 0, seed: 6, family: 'folded-slab', length: 160, width: 96,
  height: 51, thickness: 5, fold: .4, branches: 3, opening: .5, distortion: .3, blocking: 1 };
const shapes = [
  ...[1, 2].flatMap(constructionVersion => NATIVE_VOLUME_FAMILY_SEQUENCE.map(family => ({ constructionVersion, family }))),
  ...NATIVE_VOLUME_SHAPE_PROFILES.map(shapeProfile => ({ constructionVersion: 3, shapeProfile })),
  ...NATIVE_VOLUME_V4_PROFILES.map(shapeProfile => ({ constructionVersion: 4, shapeProfile,
    ...(shapeProfile.startsWith('settled-') ? { blocking: 0, height: 5 } : {}) })),
];
let faces = 0, plus = 0, minus = 0;
for (const shape of shapes) for (const pose of [
  { x: -1e-49, y: -1e-49 }, { x: 1e-49, y: 1e-49 }, { x: -294.35, y: 812.99, rotation: .77, seed: -1 },
]) {
  const spec = { ...base, ...shape, ...pose };
  const mesh = buildNativeVolume(spec);
  let count = 0;
  projectNativeVolume(spec, p => {
    assert.deepEqual(p, nativeFacePoints(mesh, count++));
    for (const v of p) {
      if (Object.is(v, -0)) minus++;
      if (Object.is(v, 0)) plus++;
    }
  });
  assert.equal(count, mesh.triangleCount);
  faces += count;
}
assert(plus && minus);
const shallow = { constructionVersion: 4, shapeProfile: 'settled-sheet', height: 5, groundEdgeWidth: 16 };
const invalid = [
  { id: 0 }, { length: 15 }, { y: NaN }, { constructionVersion: 4 }, { family: 'unknown' },
  { ...shallow, blocking: 0 },
];
for (const bad of invalid) {
  const spec = { ...base, ...bad };
  let failure;
  try { buildNativeVolume(spec); } catch (err) { failure = err; }
  assert(failure instanceof Error);
  assert.throws(() => projectNativeVolume(spec, () => assert.fail('unexpected face')), { message: failure.message });
}

// Terrain-dependent edges are omitted by the source compiler. Exercise both
// smoothed v4 profiles and a shallow relief with its own material override.
const { seed, blocking, ...solid } = base;
const mixed = [
  { ...solid, role: 'solid', constructionVersion: 4, shapeProfile: 'compressed-wedge' },
  { ...solid, id: 2, role: 'solid', constructionVersion: 4, shapeProfile: 'porous-break' },
  { ...solid, ...shallow, id: 3, role: 'relief', family: 'fibre-knot' },
];
assert.deepEqual(nativeConstructionFootprints(mixed, base.family, seed), full(mixed, base.family, seed));

const batch = [];
for (const id of ['crystal-fibre', 'cinder-ridge', 'ruptured-film']) {
  for (const { instances, family } of R100_NATIVE_WORLDS.find(w => w.id === id).definitions) {
    for (const seed of [6, 13, 77]) batch.push([instances, family, seed]);
  }
}
let projected = 0;
for (const args of batch) {
  const expected = full(...args);
  assert.deepEqual(nativeConstructionFootprints(...args), expected);
  projected += expected.supportPrimitives.length;
}
console.log({ shapes: shapes.length, faces, plus, minus, invalid: invalid.length, batches: batch.length, projected });

if (process.argv.includes('--time')) {
  function time(fn) {
    const start = performance.now();
    let count = 0;
    for (const args of batch) count += fn(...args).supportPrimitives.length;
    assert.equal(count, projected);
    return +(performance.now() - start).toFixed(2);
  }
  const pair = [full, nativeConstructionFootprints];
  for (let i = 0; i < 10; i++) {
    const [a, b] = pair.reverse().map(time);
    if (i >= 2) console.log(pair[0] === full ? { full: a, projected: b } : { projected: a, full: b });
  }
}
