import { groundHeight, maxSlope, type RiftSurface } from '@/generation/world-study/rift-surface';

export const roofDivisions = (length: number) => Math.ceil(length / 8);

/** The continuous sheet under the shingles, vent and hull planks. */
export function roofLift(profile: RiftSurface['districts']['archetype'], u: number, v: number, rx: number, rz: number) {
  const t = Math.abs(v) / rz;
  if (profile === 'grove') return 1.32 + 3.06 * (1 - t * t);
  if (profile === 'ridge') return 1.42 + 1.59 * (1 - t);
  return 1.14 + 1.63 * (1 - t * t) + 1.69 * (Math.abs(u) / rx) ** 3;
}

/** A streak can be clipped conservatively at a height discontinuity. A
 * rebound needs a surface at its endpoint. Never move it out past a lip. */
export function rainContact(
  s: RiftSurface, x: number, tailX: number, z: number, floor: number, tailFloor: number,
) {
  if (!Number.isFinite(tailFloor) || Math.abs(floor - tailFloor) > s.unit * maxSlope) return;
  const row = Math.floor(z / s.unit) * s.cols;
  const first = row + Math.floor(x / s.unit), last = row + Math.floor(tailX / s.unit);
  // Void still has an extended terrain height for clipping. It cannot
  // support a splash unless a deck or a roof actually stands above it.
  if (s.cover[first] === Infinity && floor <= groundHeight(s, x, z)) return;
  if (s.cover[last] === Infinity && tailFloor <= groundHeight(s, tailX, z)) return;
  const overhead = s.ceiling[last];
  if (overhead !== s.ceiling[first]) return;
  if (!overhead) return tailFloor;

  for (const b of s.structures) {
    if (b.kind !== 'roof') continue;
    const wide = !b.sideways && b.sizeX >= b.sizeY;
    const rx = Math.max(b.sizeX, b.sizeY) / 2, rz = Math.min(b.sizeX, b.sizeY) / 2;
    const u = wide ? tailX - b.x : z - b.y, v = wide ? z - b.y : b.x - tailX;
    const du = 2 * rx / roofDivisions(2 * rx), dv = 2 * rz / roofDivisions(2 * rz);
    // The outer course has a cut-back edge and projecting trim.
    if (Math.abs(u) >= rx - du || Math.abs(v) >= rz - dv) continue;
    const u0 = Math.floor((u + rx) / du) * du - rx;
    const v0 = Math.floor((v + rz) / dv) * dv - rz;
    const h = (i: number, j: number) => groundHeight(s, b.x + (wide ? i : -j), b.y + (wide ? j : i))
      + b.bottom + roofLift(s.districts.archetype, i, j, rx, rz);
    // Same diagonal as Parts.sheet. Only sample the three vertices of
    // this cell. The depth buffer hides impacts beneath raised fittings.
    const fx = (u - u0) / du, fz = (v - v0) / dv;
    const left = h(u0, v0 + dv), right = h(u0 + du, v0);
    return fx + fz <= 1
      ? h(u0, v0) * (1 - fx - fz) + right * fx + left * fz
      : h(u0 + du, v0 + dv) * (fx + fz - 1) + left * (1 - fx) + right * (1 - fz);
  }
}
