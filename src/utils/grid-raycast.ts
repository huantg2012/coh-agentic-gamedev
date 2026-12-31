/**
 * Grid raycasting on a tile occluder grid (DDA / Amanatides-Woo traversal).
 *
 * Stateless helpers, not a system: the player's visibility system and the enemy AI both
 * import them so that "can A see B" is answered by exactly one piece of code. If the AI
 * had its own occlusion test, "I can't see it, so it can't see me" would stop being true,
 * and that inference is the basis of stealth (system-enemy-ai rule P3).
 *
 * Deviation from the spec signature: results are written into a caller-owned `RayHit`
 * instead of being returned fresh, because these run up to 60 times per frame and the
 * game loop must not allocate.
 */

import { surfaceRay } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import type { OccluderGrid, WalkGrid } from '@/types/map-types';
import type { Vector2 } from '@/types/game-types';

export interface RayHit {
  /** Impact point, or the ray's end point when nothing was hit. */
  x: number;
  y: number;
  /** Distance travelled (px). Equals the distance limit when nothing was hit. */
  dist: number;
  hit: boolean;
}

export function createRayHit(): RayHit {
  return { x: 0, y: 0, dist: 0, hit: false };
}

/**
 * How close (px) a ray must pass to a shared tile vertex to be treated as passing
 * exactly through it. Rays threading the zero-width gap between two diagonally
 * adjacent walls are blocked (system-movement-vision rule 14) - otherwise players
 * could peek around corners through a seam that visibly has no opening.
 */
const CORNER_MARGIN = 1;

const losScratch: RayHit = createRayHit();

/** Casts a ray at `angleRad` (radians, 0 = +x) and writes the result into `out`. */
export function castRay(
  grid: OccluderGrid,
  origin: Vector2,
  angleRad: number,
  maxDist: number,
  out: RayHit
): RayHit {
  return castRayDirection(
    grid,
    origin.x,
    origin.y,
    Math.cos(angleRad),
    Math.sin(angleRad),
    maxDist,
    out
  );
}

/**
 * Casts a ray along a unit direction. Stops at the first opaque tile or at `maxDist`.
 * `dirX`/`dirY` must be normalised.
 */
export function castRayDirection(
  grid: OccluderGrid,
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  maxDist: number,
  out: RayHit
): RayHit {
  const tileSize = grid.tileSize;
  let col = Math.floor(originX / tileSize);
  let row = Math.floor(originY / tileSize);

  // Origin inside a wall: degenerate, report a zero-length hit and let the caller decide.
  if (grid.isOpaque(col, row)) {
    out.x = originX;
    out.y = originY;
    out.dist = 0;
    out.hit = true;
    return out;
  }

  const stepCol = dirX > 0 ? 1 : dirX < 0 ? -1 : 0;
  const stepRow = dirY > 0 ? 1 : dirY < 0 ? -1 : 0;

  const invX = stepCol !== 0 ? 1 / Math.abs(dirX) : Infinity;
  const invY = stepRow !== 0 ? 1 / Math.abs(dirY) : Infinity;
  const deltaX = tileSize * invX;
  const deltaY = tileSize * invY;

  let nextX =
    stepCol > 0
      ? ((col + 1) * tileSize - originX) * invX
      : stepCol < 0
        ? (originX - col * tileSize) * invX
        : Infinity;
  let nextY =
    stepRow > 0
      ? ((row + 1) * tileSize - originY) * invY
      : stepRow < 0
        ? (originY - row * tileSize) * invY
        : Infinity;

  // A ray can cross at most cols+rows grid lines before leaving the map.
  const maxSteps = grid.cols + grid.rows + 2;

  for (let step = 0; step < maxSteps; step++) {
    const throughVertex =
      stepCol !== 0 && stepRow !== 0 && Math.abs(nextX - nextY) <= CORNER_MARGIN;

    if (throughVertex) {
      const dist = nextX < nextY ? nextX : nextY;
      if (dist > maxDist) break;
      // Both flanking tiles solid => the seam has no opening.
      if (grid.isOpaque(col + stepCol, row) && grid.isOpaque(col, row + stepRow)) {
        return writeHit(out, originX, originY, dirX, dirY, dist, true);
      }
      col += stepCol;
      row += stepRow;
      nextX += deltaX;
      nextY += deltaY;
      if (grid.isOpaque(col, row)) {
        return writeHit(out, originX, originY, dirX, dirY, dist, true);
      }
      continue;
    }

    let dist: number;
    if (nextX < nextY) {
      dist = nextX;
      if (dist > maxDist) break;
      col += stepCol;
      nextX += deltaX;
    } else {
      dist = nextY;
      if (dist > maxDist) break;
      row += stepRow;
      nextY += deltaY;
    }

    if (grid.isOpaque(col, row)) {
      return writeHit(out, originX, originY, dirX, dirY, dist, true);
    }
  }

  return writeHit(out, originX, originY, dirX, dirY, maxDist, false);
}

/**
 * True when nothing opaque sits between the two points. Uses the exact segment
 * direction rather than an angle round-trip, so long sight lines stay accurate.
 */
export function hasLineOfSight(
  grid: OccluderGrid,
  from: Vector2,
  to: Vector2,
  maxDist?: number
): boolean {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
  if (grid.surface) return (maxDist === undefined || length <= maxDist) &&
    surfaceRay(grid.surface, from, to, grid.sightLayer?.() ?? 0);

  if (length < 1e-6) {
    return !grid.isOpaque(Math.floor(from.x / grid.tileSize), Math.floor(from.y / grid.tileSize));
  }
  if (maxDist !== undefined && length > maxDist) return false;

  castRayDirection(grid, from.x, from.y, deltaX / length, deltaY / length, length, losScratch);
  return !losScratch.hit || losScratch.dist >= length - 0.001;
}

// Movement callers supply the inverse of WalkGrid through the historical ray API.
// Cache the adapter, never the tile contents. Edits remain visible on the next query.
const supportViews = new WeakMap<OccluderGrid, WalkGrid>();
const sweepOrigin: Vector2 = { x: 0, y: 0 };

/** Sweep the same axis-aligned square as the physics body (N4/N7). Three parallel
 * rays miss contact at the front and back corners, especially on the 8 px grid. */
export function hasClearPath(
  grid: OccluderGrid,
  from: Vector2,
  to: Vector2,
  width: number,
  maxDist?: number
): boolean {
  if (width <= 0) return hasLineOfSight(grid, from, to, maxDist);
  const dx = to.x - from.x, dy = to.y - from.y;
  if (maxDist !== undefined && Math.hypot(dx, dy) > maxDist) return false;

  let walk = supportViews.get(grid);
  if (!walk) {
    walk = {
      cols: grid.cols, rows: grid.rows, tileSize: grid.tileSize,
      get version() { return grid.version; },
      isWalkable: (col, row) => !grid.isOpaque(col, row),
    };
    supportViews.set(grid, walk);
  }
  const half = width / 2;
  if (!bodyHasSupport(walk, from, half, half)) return false;
  if (dx === 0 && dy === 0) return true;
  if (!bodyHasSupport(walk, to, half, half)) return false;

  // The shared sweep tests all tiles in its bounding box. Partition long diagonals
  // into contiguous sweeps so their cost stays linear in the distance travelled.
  const parts = Math.ceil(Math.min(Math.abs(dx), Math.abs(dy)) / (8 * walk.tileSize));
  if (parts <= 1) return bodyDisplacementFraction(walk, from, half, half, dx, dy) === 1;
  sweepOrigin.x = from.x;
  sweepOrigin.y = from.y;
  for (let i = 1; i <= parts; i++) {
    const x = i === parts ? to.x : from.x + dx * i / parts;
    const y = i === parts ? to.y : from.y + dy * i / parts;
    if (bodyDisplacementFraction(walk, sweepOrigin, half, half, x - sweepOrigin.x, y - sweepOrigin.y) < 1) return false;
    sweepOrigin.x = x;
    sweepOrigin.y = y;
  }
  return true;
}

/** Exact historical smoothing for patrol routes embedded in recovery signatures. */
export function hasLegacyPatrolPath(grid: OccluderGrid, from: Vector2, to: Vector2, width: number): boolean {
  if (!hasLineOfSight(grid, from, to)) return false;
  if (width <= 0) return true;

  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
  if (length < 1e-6) return true;

  const half = width / 2;
  const offsetX = (-deltaY / length) * half;
  const offsetY = (deltaX / length) * half;

  for (const side of [1, -1]) {
    flankFrom.x = from.x + offsetX * side;
    flankFrom.y = from.y + offsetY * side;
    flankTo.x = to.x + offsetX * side;
    flankTo.y = to.y + offsetY * side;
    if (!hasLineOfSight(grid, flankFrom, flankTo)) return false;
  }

  return true;
}

const flankFrom: Vector2 = { x: 0, y: 0 };
const flankTo: Vector2 = { x: 0, y: 0 };

function writeHit(
  out: RayHit,
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  dist: number,
  hit: boolean
): RayHit {
  out.x = originX + dirX * dist;
  out.y = originY + dirY * dist;
  out.dist = dist;
  out.hit = hit;
  return out;
}
