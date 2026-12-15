import type * as T from 'three';

// All live instances are rewritten from slot zero. Send only that prefix,
// including when a batch shrinks or becomes visible again after several frames.
export function uploadInstances(attribute: T.BufferAttribute, count: number) {
  if (!count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

export function flushParticles(batch: T.InstancedMesh) {
  batch.visible = batch.count > 0;
  uploadInstances(batch.instanceMatrix, batch.count);
  if (batch.instanceColor) uploadInstances(batch.instanceColor, batch.count);
}
