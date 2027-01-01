import type * as T from 'three';
import {
  deckRise,
  groundHeight,
  lintelThickness,
  maxSlope,
  surfaceBlockCells,
  type RiftSurface,
} from '@/generation/world-study/rift-surface';
import { weatherFloor } from '@/generation/world-study/rift-weather';

type Surface = Pick<RiftSurface, 'unit' | 'cols' | 'rows' | 'structures' | 'decks'>;
type Facet = {
  x: number;
  y: number;
  z: number;
  top: number;
  // Horizontal inverse basis and the rise along the two triangle edges.
  ux: number;
  uz: number;
  uy: number;
  vx: number;
  vz: number;
  vy: number;
};
type Cell = { cover: number; roof: boolean; faces: Facet[] };
const canopies = new WeakMap<Surface, Map<number, Cell>>();

/** Structure builders bake slope, orientation and translation into the
 * vertices. Index those positions once, without touching the packed map.
 * A cutaway has its own surface identity and cannot uncover the full room. */
export function registerCanopy(s: Surface, meshes: readonly T.Mesh[]): void {
  if (!meshes.length) {
    canopies.delete(s);
    return;
  }
  const grid = new Map<number, Cell>();
  function cell(i: number) {
    let entry = grid.get(i);
    if (!entry) {
      entry = { cover: 0, roof: false, faces: [] };
      grid.set(i, entry);
    }
    return entry;
  }
  // Replace only a structure's optical proxy. Keep rocks and deck ramps.
  for (const part of s.structures)
    surfaceBlockCells(s, part, (i) => {
      const entry = cell(i);
      if (part.bottom > 0) entry.roof = true;
      else entry.cover = Math.max(entry.cover, Math.fround(part.height));
    });
  for (const { geometry } of meshes) {
    const pos = geometry.getAttribute('position');
    const index = geometry.index;
    const count = index?.count ?? pos.count;
    for (let i = 0; i < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      const x = pos.getX(a),
        y = pos.getY(a),
        z = pos.getZ(a);
      const bx = pos.getX(b),
        by = pos.getY(b),
        bz = pos.getZ(b);
      const cx = pos.getX(c),
        cy = pos.getY(c),
        cz = pos.getZ(c);
      const det = (bx - x) * (cz - z) - (cx - x) * (bz - z);
      if (Math.abs(det) < 1e-7) continue; // Vertical or degenerate in plan.
      const face: Facet = {
        x,
        y,
        z,
        top: Math.max(y, by, cy),
        ux: (cz - z) / det,
        uz: (x - cx) / det,
        uy: by - y,
        vx: (z - bz) / det,
        vz: (bx - x) / det,
        vy: cy - y,
      };
      const left = Math.max(0, Math.floor(Math.min(x, bx, cx) / s.unit));
      const right = Math.min(s.cols - 1, Math.floor(Math.max(x, bx, cx) / s.unit));
      const near = Math.max(0, Math.floor(Math.min(z, bz, cz) / s.unit));
      const far = Math.min(s.rows - 1, Math.floor(Math.max(z, bz, cz) / s.unit));
      for (let row = near; row <= far; row++)
        for (let col = left; col <= right; col++) cell(row * s.cols + col).faces.push(face);
    }
  }
  for (const entry of grid.values()) entry.faces.sort((a, b) => b.top - a.top);
  canopies.set(s, grid);
}

export function precipitationFloor(s: RiftSurface, x: number, z: number) {
  const grid = canopies.get(s);
  if (!grid) return weatherFloor(s, x, z);
  const col = Math.floor(x / s.unit),
    row = Math.floor(z / s.unit);
  if (col < 0 || row < 0 || col >= s.cols || row >= s.rows) return -Infinity;
  const i = row * s.cols + col;
  const cell = grid.get(i);
  if (!cell) return weatherFloor(s, x, z);
  const cover = s.cover[i]!;
  let base = Number.isFinite(cover) && cover > cell.cover ? cover : 0;
  if (!cell.roof && s.ceiling[i]) base = Math.max(base, s.ceiling[i]! + lintelThickness);
  for (const deck of s.decks) base = Math.max(base, deckRise(deck, x, z));
  let height = groundHeight(s, x, z) + base;
  for (const f of cell.faces) {
    if (f.top <= height) break;
    const dx = x - f.x,
      dz = z - f.z;
    const u = f.ux * dx + f.uz * dz;
    const v = f.vx * dx + f.vz * dz;
    if (u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001) height = Math.max(height, f.y + u * f.uy + v * f.vy);
  }
  return height;
}

/** A thin crest or a cable can lie between both tested ends in crosswind.
 * Clip the segment in the triangle's horizontal projection. The vertical
 * gap is linear there, so only the lower of the two end gaps matters. */
export function crossesCanopy(
  s: RiftSurface,
  x: number,
  y: number,
  z: number,
  tx: number,
  ty: number,
  tz: number,
) {
  const grid = canopies.get(s);
  if (!grid || (x === tx && z === tz)) return false;
  const left = Math.max(0, Math.floor(Math.min(x, tx) / s.unit));
  const right = Math.min(s.cols - 1, Math.floor(Math.max(x, tx) / s.unit));
  const near = Math.max(0, Math.floor(Math.min(z, tz) / s.unit));
  const far = Math.min(s.rows - 1, Math.floor(Math.max(z, tz) / s.unit));
  for (let row = near; row <= far; row++)
    for (let col = left; col <= right; col++) {
      const cell = grid.get(row * s.cols + col);
      if (!cell) continue;
      for (const f of cell.faces) {
        if (f.top <= Math.min(y, ty)) break;
        const u = f.ux * (x - f.x) + f.uz * (z - f.z);
        const v = f.vx * (x - f.x) + f.vz * (z - f.z);
        const a = f.ux * (tx - f.x) + f.uz * (tz - f.z);
        const b = f.vx * (tx - f.x) + f.vz * (tz - f.z);
        const w = 1 - u - v,
          c = 1 - a - b;
        if ((u < 0 && a < 0) || (v < 0 && b < 0) || (w < 0 && c < 0)) continue;
        const enter = Math.max(u < 0 ? u / (u - a) : 0, v < 0 ? v / (v - b) : 0, w < 0 ? w / (w - c) : 0);
        const exit = Math.min(a < 0 ? u / (u - a) : 1, b < 0 ? v / (v - b) : 1, c < 0 ? w / (w - c) : 1);
        if (enter > exit) continue;
        const start = y - f.y - u * f.uy - v * f.vy;
        const end = ty - f.y - a * f.uy - b * f.vy;
        if (start + (end - start) * (start < end ? enter : exit) < 0) return true;
      }
    }
  return false;
}

/** The floor passed here is already the highest support under each end,
 * whether it came from a registered mesh, the deck or the terrain grid. */
export function rainContact(
  s: RiftSurface,
  x: number,
  tailX: number,
  z: number,
  floor: number,
  tailFloor: number,
) {
  if (
    !Number.isFinite(floor) ||
    !Number.isFinite(tailFloor) ||
    Math.abs(floor - tailFloor) > s.unit * maxSlope
  )
    return;
  const row = Math.floor(z / s.unit) * s.cols;
  const first = row + Math.floor(x / s.unit),
    last = row + Math.floor(tailX / s.unit);
  // Void extends the terrain for clipping but supports no rebound.
  if (s.cover[first] === Infinity && floor <= groundHeight(s, x, z)) return;
  if (s.cover[last] === Infinity && tailFloor <= groundHeight(s, tailX, z)) return;
  return tailFloor;
}
