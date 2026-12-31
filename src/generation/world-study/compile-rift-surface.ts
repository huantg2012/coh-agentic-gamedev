import type { GeneratedRiftLayout } from '@/generation/types';
import { buildDistrictPlan, type RiftDistrictPolicy } from './rift-districts';
import { makeRelief, type RiftReliefPolicy } from './rift-relief';
import { packSurface, type RiftSurface } from './rift-surface';

export function compileRiftSurface(layout: GeneratedRiftLayout, districts: RiftDistrictPolicy, relief: RiftReliefPolicy,
  seed: number, rockHeights: Float32Array): RiftSurface {
  const plan = buildDistrictPlan(districts, layout, seed);
  const heights = makeRelief(layout.tileMap, plan, relief, seed, []);
  return packSurface(layout,plan,heights,rockHeights,[],[]);
}

/** Hash the quantized terrain without converting the typed arrays to
 * hundreds of thousands of JSON properties for the checkpoint. */
export function surfaceReceipt(s: RiftSurface) {
  let heights = 2166136261;
  for (const h of s.heights) heights = Math.imul(heights ^ Math.round(h * 1024), 16777619);
  return { heights:heights >>> 0, districts:s.districts, structures:s.structures, decks:s.decks };
}
