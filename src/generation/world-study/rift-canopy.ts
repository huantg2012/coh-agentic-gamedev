import { habitatPlan, habitatLocal, rootCanal } from './rift-habitats';
import type { RiftBlock, RiftSurface } from './rift-surface';
type Site = RiftSurface['districts']['archetype'];

/** A framing bound, including the vane, calcified spine or suspended sail.
 * These appendages are not continuous barriers to an elevated sightline. */
export function roofCrown(site: Site, roof: RiftBlock) {
  if (roof.habitat) return habitatPlan(roof.habitat.site).crown;
  return roof.bottom + (site === 'grove' ? 39 : site === 'ridge' ? 46 : 30);
}

export function slateHeight(u: number, v: number, R: number, F: number, H: number) {
  const ridge = -0.31 * F;
  const eave = 3.52 + 0.47 * Math.sin(u * 0.12) + 0.00134 * Math.max(0, u) ** 2;
  const profile = 14.9 + 19.76 * ((u + R) / (2 * R)) ** 5 - 4.95 * Math.min(0, u / R) ** 2;
  const k = 1 - (v < ridge ? (ridge - v) / (F + ridge) : (v - ridge) / (F - ridge));
  return H + eave + (profile - eave) * (k * 0.82 + 0.18 * k * k);
}

export function hullHeight(v: number, depth: number, height: number) {
  const radius = depth / 2 - 3.2;
  return height + 3.1 + 11.6 * Math.sqrt(Math.max(0, 1 - (v / radius) ** 2));
}

export const flueHeight = (t: number, h: number) => h + 26.25 - 22.8 * Math.pow(t, 0.78);

/** Only the continuous shell above a lintel affects shots from a raised deck.
 * Use the same profiles as the sculptors, without a renderer or a packed
 * mesh. Low windows and indoor paths retain the original floor clearance. */
export function shellBlocksRay(s: RiftSurface, x: number, z: number, h: number) {
  const site = s.districts.archetype;
  for (const roof of s.structures) {
    if (roof.kind !== 'roof') continue;
    const dx = x - roof.x,
      dz = z - roof.y;
    if (
      Math.abs(dx) > roof.sizeX / 2 ||
      Math.abs(dz) > roof.sizeY / 2 ||
      h < roof.bottom ||
      h > roofCrown(site, roof)
    )
      continue;
    if (roof.habitat) {
      const [u, v] = habitatLocal(roof.habitat, x, z);
      // Strips above walkable space already delimit the gallery. The crest,
      // broken mast, vane and single ribs are silhouettes, not solid walls.
      if (site === 'ridge') {
        const r = Math.hypot(u, v);
        if (r <= 27 ? h <= 138 : h <= Math.min(134, 68 + 0.94 * (88 - r))) return true;
      } else if (site === 'grove') {
        const lateral = Math.abs(v - rootCanal(u));
        if (h <= 54 + 25 * Math.sqrt(Math.max(0, 1 - (lateral / 43) ** 2))) return true;
      } else if (h <= 53 + 23 * Math.max(0, 1 - Math.hypot(u + 32, v - 48) / 108)) return true;
      continue;
    }
    const R = Math.max(roof.sizeX, roof.sizeY) / 2,
      F = Math.min(roof.sizeX, roof.sizeY) / 2;
    if (site === 'ridge') {
      const r = Math.hypot(dx, dz),
        k = Math.max(Math.abs((2 * dx) / roof.sizeX), Math.abs((2 * dz) / roof.sizeY));
      const t = r <= 17 ? 0 : (r - 17) / (r / k - 17);
      if (h <= flueHeight(t, roof.bottom)) return true;
      // The splayed brick throat is open at the top.
      const y = h - roof.bottom;
      if (
        y <= 44.5 &&
        r >= 10.54 + 0.202 * Math.max(0, y - 30) &&
        r <= 15.07 + (y < 30 ? 0.59 * (30 - y) : 0.289 * (y - 30))
      )
        return true;
      continue;
    }
    const sill = s.structures.find((b) => b.place === roof.place && b.kind === 'cover');
    const a = sill ? Math.sign(sill.y - roof.y) : Number(roof.sizeX >= roof.sizeY);
    const b = sill ? -Math.sign(sill.x - roof.x) : 1 - a;
    const u = dx * a + dz * b,
      v = dz * a - dx * b;
    if (h <= (site === 'grove' ? slateHeight(u, v, R, F, roof.bottom) : hullHeight(v, F * 2, roof.bottom)))
      return true;
  }
  return false;
}
