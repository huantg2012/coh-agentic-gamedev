import type { Vector2 } from '@/types/game-types';
import type { OccluderGrid, WalkGrid } from '@/types/map-types';

const BODY_CLEARANCE_EPSILON = 1e-6;

/** Optional exact body geometry for a scene whose navigation grid is conservative.
 * Navigation/Host grids keep their authored resolution; only actual bodies use
 * this contract. A phase exemption applies to solid matter, never missing floor. */
export interface PhysicalSolidExemption {
  readonly left: number; readonly top: number; readonly right: number; readonly bottom: number;
}
export interface PhysicalBodyQueries {
  supports(center: Readonly<Vector2>, halfWidth: number, halfHeight: number): boolean;
  displacementFraction(center: Readonly<Vector2>, halfWidth: number, halfHeight: number,
    dx: number, dy: number, exemption?: Readonly<PhysicalSolidExemption>): number;
}

/** Static counterpart of the displacement sweep, for admitting restored bodies.
 * Touching a tile boundary is legal; overlapping unsupported space is not. */
export function bodyHasSupport(walk: WalkGrid, center: Readonly<Vector2>, halfWidth: number, halfHeight: number): boolean {
  if (![center.x, center.y, halfWidth, halfHeight].every(Number.isFinite) || halfWidth < 0 || halfHeight < 0
    || center.x - halfWidth < 0 || center.y - halfHeight < 0
    || center.x + halfWidth > walk.cols * walk.tileSize || center.y + halfHeight > walk.rows * walk.tileSize) return false;
  const insetX = Math.min(halfWidth, BODY_CLEARANCE_EPSILON), insetY = Math.min(halfHeight, BODY_CLEARANCE_EPSILON);
  const firstCol = Math.floor((center.x - halfWidth + insetX) / walk.tileSize);
  const lastCol = Math.floor((center.x + halfWidth - insetX) / walk.tileSize);
  const firstRow = Math.floor((center.y - halfHeight + insetY) / walk.tileSize);
  const lastRow = Math.floor((center.y + halfHeight - insetY) / walk.tileSize);
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) if (!walk.isWalkable(col, row)) return false;
  }
  return true;
}

/** Ray-based body clearance must query physical support, never optical visibility. */
export function createMovementOccluders(walk: WalkGrid): OccluderGrid {
  return {
    get cols() { return walk.cols; },
    get rows() { return walk.rows; },
    get tileSize() { return walk.tileSize; },
    get version() { return walk.version; },
    isOpaque(col, row) {
      return col < 0 || row < 0 || col >= walk.cols || row >= walk.rows || !walk.isWalkable(col, row);
    },
  };
}

/**
 * Return the legal fraction of a direct displacement of the real physics AABB.
 * Sweeping its centre against expanded blocked tiles catches the full segment,
 * including a void between two legal endpoints. No allocation or body mutation.
 */
export function bodyDisplacementFraction(
  walk: WalkGrid,
  center: Readonly<Vector2>,
  halfWidth: number,
  halfHeight: number,
  dx: number,
  dy: number,
): number {
  return sweep(walk, center, halfWidth, halfHeight, dx, dy, false);
}

/** Layout queries only need a clear passage. Any collision, including
 * the first one in row order, disproves a complete crossing. Equivalent
 * to bodyDisplacementFraction(...) === 1 for the same input. Check the
 * start separately with bodyHasSupport (zero displacement isn't travel). */
export function bodyPathClear(
  walk: WalkGrid,
  center: Readonly<Vector2>,
  halfWidth: number,
  halfHeight: number,
  dx: number,
  dy: number,
): boolean {
  return sweep(walk, center, halfWidth, halfHeight, dx, dy, true) === 1;
}

function sweep(
  walk: WalkGrid,
  center: Readonly<Vector2>,
  halfWidth: number,
  halfHeight: number,
  dx: number,
  dy: number,
  fullPathOnly: boolean,
): number {
  if (!Number.isFinite(center.x) || !Number.isFinite(center.y) || !Number.isFinite(halfWidth)
    || !Number.isFinite(halfHeight) || !Number.isFinite(dx) || !Number.isFinite(dy)
    || halfWidth < 0 || halfHeight < 0) return 0;
  if (dx === 0 && dy === 0) return 0;
  const size = walk.tileSize, epsilon = BODY_CLEARANCE_EPSILON;
  const firstCol = Math.max(-1, Math.floor((Math.min(center.x, center.x + dx) - halfWidth) / size));
  const lastCol = Math.min(walk.cols, Math.floor((Math.max(center.x, center.x + dx) + halfWidth) / size));
  const firstRow = Math.max(-1, Math.floor((Math.min(center.y, center.y + dy) - halfHeight) / size));
  const lastRow = Math.min(walk.rows, Math.floor((Math.max(center.y, center.y + dy) + halfHeight) / size));
  let fraction = 1;
  // The long diagonals joining road bends have a large bounding rectangle.
  // Clip each row to the positions reached while the body touches its slab.
  // The extra column on either side is conservative for bounded map units.
  const narrow = fullPathOnly && Math.abs(dx) >= 10 * size && Math.abs(dy) >= 4 * size &&
    size >= 1 && Math.max(Math.abs(center.x), Math.abs(center.y), Math.abs(dx), Math.abs(dy), halfWidth, halfHeight) < 1e6;
  for (let row = firstRow; row <= lastRow; row++) {
    let first = firstCol, last = lastCol;
    if (narrow) {
      const u = (row * size - halfHeight - center.y) / dy;
      const v = ((row + 1) * size + halfHeight - center.y) / dy;
      const from = center.x + Math.max(0, Math.min(u, v)) * dx;
      const to = center.x + Math.min(1, Math.max(u, v)) * dx;
      first = Math.max(first, Math.floor((Math.min(from, to) - halfWidth) / size) - 1);
      last = Math.min(last, Math.floor((Math.max(from, to) + halfWidth) / size) + 1);
    }
    for (let col = first; col <= last; col++) {
      if (col >= 0 && row >= 0 && col < walk.cols && row < walk.rows && walk.isWalkable(col, row)) continue;
      const minX = col * size - halfWidth + epsilon, maxX = (col + 1) * size + halfWidth - epsilon;
      const minY = row * size - halfHeight + epsilon, maxY = (row + 1) * size + halfHeight - epsilon;
      let entry = 0, exit = fraction;
      if (dx === 0) {
        if (center.x <= minX || center.x >= maxX) continue;
      } else {
        const a = (minX - center.x) / dx, b = (maxX - center.x) / dx;
        entry = Math.max(entry, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
      }
      if (dy === 0) {
        if (center.y <= minY || center.y >= maxY) continue;
      } else {
        const a = (minY - center.y) / dy, b = (maxY - center.y) / dy;
        entry = Math.max(entry, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
      }
      if (entry < exit && exit > 0) {
        if (fullPathOnly) return 0;
        fraction = Math.min(fraction, entry);
      }
    }
  }
  return fraction < 1 ? Math.max(0, fraction - .0001 / Math.max(Math.abs(dx), Math.abs(dy))) : 1;
}
