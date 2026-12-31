import { terrainLift } from '../crystal/terrain-drape';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import * as T from 'three';
import { Clay, type Point, mix } from '../cinder/craft';
import { randomStream } from '../crystal/forest';
import type { Hollow } from '@/generation/world-study/crystal-space';
import { rope, valve } from './calcium';
import { berth } from './nacre';
import { lattice, span, veil } from './silk';

export function moorings(
  scene: T.Scene,
  time: T.Uniform<number>,
  x: number,
  z: number,
  ship: T.Group,
  seed: number,
  porcelain: T.Material,
  timber: T.Material,
  holes: Hollow[],
  margin: (x: number, z: number) => number,
  flood=.5,
  terrain?: RiftSurface,
) {
  const rng = randomStream(seed ^ 0x771993);
  const hang = new Clay(),
    tie = new Clay(),
    tears = new Clay();
  const main = veil(time,false,flood),
    strands = veil(time, true,flood);
  const port: Point = [x + 498, 273, z - 502],
    starboard: Point = [x + 697, 166, z - 46];
  const roots = new Set<Hollow>();
  function anchor(tip: Point, sign: number, large: boolean) {
    const [tx, ty, tz] = tip;
    const aimX = tx + (large ? 37 : 55),
      aimZ = tz - (large ? 159 : 99) * sign;
    let bx = aimX,
      bz = aimZ;
    for (let i = 0; i < 60 && margin(bx, bz) > -81; i++) bz -= sign * 28;
    const distance = (h: Hollow) => Math.hypot(h.x - aimX, h.z - aimZ);
    const h = holes
      .filter((h) => !roots.has(h) && h.x > x + 542)
      .sort((a, b) => distance(a) - distance(b))[0];
    let by = 0;
    if (h && distance(h) + 42 < Math.hypot(bx - aimX, bz - aimZ)) {
      roots.add(h);
      bx = h.x;
      bz = h.z;
      by = 36;
    }
    const geo = valve(large ? 93 : 2001, true);
    const p = geo.getAttribute('position');
    let i0 = 0;
    for (let k = 0; k < p.count; k++) if (p.getZ(k) > p.getZ(i0)) i0 = k;
    const height = p.getY(i0),
      nose = p.getZ(i0);
    const size = (ty - by) / height;
    const dx = tx - bx,
      dz = tz - bz,
      run = Math.hypot(dx, dz) || 1,
      fx = dx / run,
      fz = dz / run;
    for (let i = 0; i < p.count; i++) {
      // A crest seated on a closed inlet must not extend down into
      // the eye strip. Pull its skirt into the cap before it flares.
      const v = (by ? Math.max(-0.35, p.getY(i)) : p.getY(i)) / height;
      const y = by + v * (ty - by);
      const flare = by
        ? 0.14 + 0.86 * T.MathUtils.smoothstep(v, 0, 0.56)
        : 0.48 + 0.52 * T.MathUtils.smoothstep(y, 0, 74);
      const u = p.getX(i) * size * 0.81 * flare;
      const offset =
        p.getZ(i) * size +
        (run - nose * size) * Math.min(1, Math.max(0, v)) * 0.89 +
        ((run - nose * size) * 0.11 * p.getZ(i)) / nose;
      const forward = offset * flare;
      const x = bx + fx * forward + fz * u, z = bz + fz * forward - fx * u;
      // Keep the end of the rope at its authored height.
      const foot = (1 - T.MathUtils.smoothstep(v,0,1)) * terrainLift(terrain,x,z);
      p.setXYZ(i, x, y + foot, z);
    }
    geo.computeVertexNormals();
    berth(scene, geo, porcelain, 'mooring');
  }
  anchor(port, 1, true);
  anchor(starboard, 1, false);
  span(hang, tie, rng, port, starboard, -14, 96+60*flood, 39+48*flood, true);
  ship.updateMatrixWorld();
  const onDeck = (p: Point) => new T.Vector3(...p).applyMatrix4(ship.matrixWorld).toArray() as Point;
  const stem = onDeck([-117, 38, 0]),
    stern = onDeck([78, 17, 14]),
    mast = onDeck([-1, 88, 0]);
  for (const [a, b] of [
    [port, stem],
    [starboard, stern],
    [mast, port],
    [starboard, mast],
  ] as const) {
    rope(tie, a, b, 7.4, 0.48, 0x8a4743, 25);
    rope(tie, a, b, 16.4, 0.21, 0xb06957, 20);
  }
  lattice(tears, rng, port, stem, onDeck([-71, -8, 0]), 9);
  lattice(tears, rng, starboard, stern, onDeck([57, -14, 0]), 8);
  for (let i = 0; i < 14; i++) {
    const u = (i + 1) / 17;
    const bottom = mix(port, starboard, u);
    const q = 4 * u * (1 - u);
    bottom[0] -= q * 70;
    bottom[2] += q * 32;
    bottom[1] -= q * (84+60*flood);
    const hull = onDeck([-91 + u * 187, -13 + rng() * 9, 11]);
    rope(tie, hull, bottom, rng() * 9, 0.18 + rng() * 0.34, 0xa35954, 10);
  }
  const far: Point = [x + 714, 253, z + 474];
  anchor(far, -1, true);
  span(hang, tie, rng, starboard, far, 29, 59, -38);
  const g = berth(scene, hang.geometry(), main, 'canopy', [0, 0, 0], 1, 0, false);
  const m = berth(scene, tears.geometry(), strands, 'clew', [0, 0, 0], 1, 0, false);
  berth(scene, tie.geometry(), timber, 'stays', [0, 0, 0], 1, 0, false);
  g.renderOrder = -4;
  m.renderOrder = -3;
  return { roots, main, strands };
}
