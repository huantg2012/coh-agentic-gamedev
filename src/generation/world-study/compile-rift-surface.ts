import type { R100PatrolWindow } from './r100-patrol-windows';
import { planFacilities, type Landmark } from './rift-facilities';
import type { GeneratedRiftLayout } from '@/generation/types';
import { buildDistrictPlan, type RiftDistrictPolicy } from './rift-districts';
import { makeRelief, type RiftReliefPolicy } from './rift-relief';
import { packSurface, type RiftSurface } from './rift-surface';

export function compileRiftSurface(
  layout: GeneratedRiftLayout,
  districts: RiftDistrictPolicy,
  relief: RiftReliefPolicy,
  seed: number,
  rockHeights: Float32Array,
  margin: Float32Array,
  stations: readonly R100PatrolWindow[],
  sightPercent = 100,
  weather?: RiftSurface['weather'],
  site?: Landmark,
): RiftSurface {
  const plan = site?.plan ?? buildDistrictPlan(districts, layout, seed);
  const { structures, decks } = planFacilities(layout, plan, relief, margin, stations, sightPercent, site);
  if (!decks.length) throw Error(`地形 ${seed} 的${plan.name}缺少两端都可上桥的${relief.deckName}。`);
  if (!structures.some((p) => p.kind === 'roof'))
    throw Error(`地形 ${seed} 的${plan.name}无法安放${relief.building}。`);
  const heights = makeRelief(layout.tileMap, plan, relief, seed, decks, structures.find(p=>p.habitat)?.habitat);
  return packSurface(layout, plan, heights, rockHeights, structures, decks, weather);
}

/** Hash the quantized terrain without converting the typed arrays to
 * hundreds of thousands of JSON properties for the checkpoint. */
export function surfaceReceipt(s: RiftSurface) {
  let heights = 2166136261;
  for (const h of s.heights) heights = Math.imul(heights ^ Math.round(h * 1024), 16777619);
  return { heights: heights >>> 0, districts: s.districts, structures: s.structures, decks: s.decks, ...(s.weather ? { weather: s.weather } : {}) };
}
