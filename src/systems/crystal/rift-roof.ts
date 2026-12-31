import { groundHeight, maxSlope, type RiftSurface } from '@/generation/world-study/rift-surface';

export const roofDivisions = (length: number) => Math.ceil(length / 8);

/** The continuous sheet under the shingles, vent and hull planks. */
export function roofLift(profile: RiftSurface['districts']['archetype'], u: number, v: number, rx: number, rz: number) {
  const t = Math.abs(v) / rz;
  if (profile === 'grove') return 1.32 + 3.06 * (1 - t * t);
  if (profile === 'ridge') return 1.42 + 1.59 * (1 - t);
  return 1.14 + 1.63 * (1 - t * t) + 1.69 * (Math.abs(u) / rx) ** 3;
}

// These are the actual panels built by rift-structures. The cover grid
// records the maximum height, including posts, straps and loose cargo.
export const crateLids = { centres: [-12, -2], width: 9.8, depth: 9.6, drop: 0.43 } as const;
export const cargoPlanks = { centres: [-4, 0, 4], trim: 3.77, depth: 3.88, drop: 0.95 } as const;

function cargoContact(s: RiftSurface, x: number, z: number, fallback: number) {
  for (const b of s.structures) {
    if (b.kind !== 'supply' || Math.abs(x - b.x) > b.sizeX / 2 || Math.abs(z - b.y) > b.sizeY / 2) continue;
    const profile = s.districts.archetype;
    if (profile === 'ridge') return; // Loose coal has no continuous top.
    const wide = b.sizeX >= b.sizeY;
    const sign = 'reversed' in b && b.reversed ? -1 : 1;
    const u = sign * (wide ? x - b.x : z - b.y);
    const v = sign * (wide ? z - b.y : b.x - x);
    const crate = profile === 'grove';
    const panel = crate ? crateLids : cargoPlanks;
    const w = crate ? crateLids.width : Math.max(b.sizeX, b.sizeY) - cargoPlanks.trim;
    const d = panel.depth;
    for (const centre of panel.centres) {
      const u0 = (crate ? centre : 0) - w / 2, v0 = (crate ? 0 : centre) - d / 2;
      const fu = (u - u0) / w, fv = (v - v0) / d;
      if (fu < 0 || fu > 1 || fv < 0 || fv > 1) continue;
      // Parts.panel drapes the four corners, not the centre. Sample only
      // the triangle that supports the hit, including after a half turn.
      const h = (i: number, j: number) =>
        groundHeight(s, b.x + sign * (wide ? i : -j), b.y + sign * (wide ? j : i));
      const left = h(u0, v0 + d), right = h(u0 + w, v0);
      const rise = fu + fv <= 1
        ? h(u0, v0) * (1 - fu - fv) + right * fu + left * fv
        : h(u0 + w, v0 + d) * (fu + fv - 1) + left * (1 - fu) + right * (1 - fv);
      return b.height - panel.drop + rise;
    }
    return; // Gaps, sacks and the narrow frame have no flat cargo panel.
  }
  return fallback;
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
  if (!overhead) return s.cover[last]! > 0 ? cargoContact(s, tailX, z, tailFloor) : tailFloor;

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
