import { project } from '../../../docs/art/demos/purification-last-light/render';
import { ASSIMILATION_MODEL_CAMERA } from './geometry';
import type { AssimilationModelPoint } from './protocol';

/** Tiny hard-edge footprint mask, built once with the frame, never per tick. */
export function jointContactPixels(feet: readonly AssimilationModelPoint[]): Uint8ClampedArray<ArrayBuffer> {
  const data = new Uint8ClampedArray(64 * 80 * 4);
  for (const foot of feet) {
    const [cx, cy] = project([foot[0], 0, foot[2]], ASSIMILATION_MODEL_CAMERA);
    const alpha = Math.round(100 * Math.max(0, 1 - foot[1] / .18));
    for (let y = Math.max(0, Math.floor(cy - 2)); y <= Math.min(79, Math.ceil(cy + 2)); y++)
      for (let x = Math.max(0, Math.floor(cx - 4)); x <= Math.min(63, Math.ceil(cx + 4)); x++) {
        const d = ((x + .5 - cx) / 4) ** 2 + ((y + .5 - cy) / 2) ** 2;
        if (d < 1) data[(y * 64 + x) * 4 + 3] = Math.max(data[(y * 64 + x) * 4 + 3]!, Math.round(alpha * (1 - d)));
      }
  }
  return data;
}
