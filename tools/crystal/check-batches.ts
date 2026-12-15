// node --import tsx tools/crystal/check-batches.ts
import assert from 'node:assert/strict';
import * as T from 'three';
import { FieldBatch, fieldBounds } from '../../src/systems/crystal/forest-batch';
import { flushParticles } from '../../src/systems/crystal/instances';

// Place alternate colours in non-adjacent cells. Pan away, return from the
// other side and widen the view. Re-exposure must restore the original order.
const geo = new T.BoxGeometry(2, 2, 2);
const grass = fieldBounds('grass', geo)!;
const batch = new FieldBatch(geo, new T.MeshBasicMaterial(), 16);
batch.enableTiles();
for (let i = 0; i < batch.count; i++) {
  const matrix = new T.Matrix4().makeTranslation(16 + 32 * (i % 8), 0, -10 - (i >> 3));
  batch.setMatrixAt(i, matrix);
  batch.setColorAt(i, new T.Color(i / 16, 0.5, 1));
  batch.include(i, grass.clone().applyMatrix4(matrix), matrix);
}
const original = batch.instanceMatrix.array.slice(), colours = batch.instanceColor!.array.slice();

function pan(left: number, right: number, expected: number[]) {
  const camera = new T.OrthographicCamera(left, right, 5, -5, 0.1, 20);
  const frustum = new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  assert.equal(batch.intersectsFrustum(frustum), expected.length > 0);
  if (!expected.length) return;
  assert.equal(batch.count, expected.length);
  expected.forEach((id, index) => {
    assert.equal(batch.instanceMatrix.array[index * 16 + 12], original[id * 16 + 12]);
    assert.equal(batch.instanceColor!.getX(index), colours[id * 3]);
  });
}
pan(0, 64, [0, 1, 8, 9]);
const version = batch.instanceMatrix.version;
pan(0, 64, [0, 1, 8, 9]);
assert.equal(batch.instanceMatrix.version, version);
pan(320, 400, []);
pan(192, 256, [6, 7, 14, 15]);
pan(17.5, 19, [0, 8]); // swaying tips extend past x=17
pan(0, 256, Array.from({ length: 16 }, (_, i) => i));
assert.deepEqual(batch.instanceMatrix.array, original);
assert.deepEqual(batch.instanceColor!.array, colours);
batch.position.x = 256;
batch.updateMatrixWorld();
pan(256, 320, [0, 1, 8, 9]);

const before = batch.instanceMatrix.version;
batch.count = 0;
flushParticles(batch);
assert(!batch.visible);
assert.equal(batch.instanceMatrix.version, before);
batch.count = 2;
flushParticles(batch);
assert(batch.visible);
assert.deepEqual(batch.instanceMatrix.updateRanges, [{ start: 0, count: 32 }]);
assert.deepEqual(batch.instanceColor!.updateRanges, [{ start: 0, count: 6 }]);
console.log('Forest re-entry, moving foliage bounds and particle upload ranges passed.');
