import { mix32 } from '@/generation/seed-fork';
import { nativeRectUnionArea } from './native-spatial-land';
import type { NativeAutoRect as Rect, NativeAutoRuntimeInput } from './native-auto-types';
import type { RiftDistrictPolicy } from './rift-districts';

const snap = (v: number) => Math.round(v / 8) * 8;

/** Lay the functional arms out before placing blockers. Each arm overlaps
 * the first plate, so its adjoining passage is protected from shore cuts. */
export function districtLand(input: NativeAutoRuntimeInput, district: RiftDistrictPolicy) {
  const rand = (key: string) => mix32(input.geometrySeed, 'district:' + key) / 4294967296;
  const branch = district.branchPercent / 100;
  const offset = rand('offset') * .08;
  const low = input.grade === 'low';
  const flip = rand('bank') < .5;
  let plates: Rect[], aspect: number;
  switch (district.archetype) {
    case 'grove': {
      // A tall central stand. One broad approach and two separate clearings
      // on the opposite bank have independent depths and a gap between them.
      const trunk = .24 + offset, clearing = .89 + rand('clearing') * .11;
      plates = [
        [trunk, 0, .48, 1],
        [0, .07 + offset, .53, .49 + rand('trail') * .1],
        [.49, 0, clearing - .49, branch + offset],
        [.50, .58 + offset, .50, .41 - offset],
        [.08 + offset, .75, .44, .25],
      ];
      aspect = 1.14 + rand('aspect') * .22;
      break;
    }
    case 'ridge': {
      // A continuous haul road with staggered kiln aprons on opposite sides.
      const spur = branch + offset;
      const gutter = low ? .14 : .19;
      plates = [
        [0, gutter + offset / 2, 1, 1 - 2 * gutter],
        [.04, 0, spur, .51],
        [.33 + offset, .51, spur, .49],
        [.69 - offset, .04, .29 + offset, .49],
      ];
      aspect = (low ? 2.03 : 2.06) + rand('aspect') * .18;
      break;
    }
    case 'inlet': {
      // Two parallel berths joined at the dry end of the inlet. Their
      // unequal lengths and the depth of the water between them vary.
      const bay = branch * (low ? .56 : .83) + offset, pier = .39 + rand('pier') * .03;
      plates = [
        [bay, 0, 1 - bay, 1],
        [0, 0, .77, pier],
        [.02 + offset, .58 + offset / 2, .72 - offset, .42 - offset / 2],
      ];
      aspect = (low ? 1.34 : 1.45) + rand('aspect') * .18;
      break;
    }
  }
  // Fit the *union*, not the sum of the plate areas, to the original
  // source, erosion and 20-unit-body allowance of this exact proposal.
  const gross = input.intent.estimatedGrossAreaPx2 * (low && district.archetype === 'grove' ? 1.024 : 1) / nativeRectUnionArea(plates);
  const width = Math.min(2944, snap(Math.sqrt(gross * aspect)));
  const height = snap(gross / width);
  const frameWidthPx = Math.max(1024, Math.ceil((width + 128) / 32) * 32);
  const frameHeightPx = Math.max(1024, Math.ceil((height + 128) / 32) * 32);
  if (frameHeightPx > 2304 || frameWidthPx * frameHeightPx > 8388608)
    throw Error('District exceeds the native terrain budget');
  const land = plates.map(([x, y, w, h]): Rect => [
    snap((frameWidthPx - width) / 2 + x * width),
    snap((frameHeightPx - height) / 2 + (flip ? 1 - y - h : y) * height),
    snap(w * width), snap(h * height),
  ]);
  const entry = land[district.archetype === 'ridge' ? 0 : 1]!;
  const spawn = {
    x: entry[0] + input.policy.edgeClearancePx + snap(rand('inset') * 72),
    y: entry[1] + snap(entry[3] * (.32 + .36 * rand('entry'))),
  };
  const [x,y,w,h] = land[0]!;
  const centre = { x: snap(x + w * (.46 + rand('anchor-x') * .08)), y: snap(y + h * (.46 + rand('anchor-y') * .08)) };
  const world = {
    ...input.nativeSpatial.world, frameWidthPx, frameHeightPx,
    landRectMinCount: land.length, landRectMaxCount: land.length,
    landShoulderMinCount: land.length - 1, landShoulderMaxCount: land.length - 1,
    landRectMinOverlapPx: 192,
  };
  return { land, spawn, centre, world };
}
