import type { Vector2 } from '@/types/game-types';
import type { WalkGrid } from '@/types/map-types';
import type { PhysicalBodyQueries } from '@/systems/ai/physical-grid';
import { deckCross, deckLong, deckPoint, surfaceLayerStep, surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { physicalGrid } from '@/systems/ai/surface-navigation';

export interface VisibleTargetPolicy<T> {
  readonly getPosition: (target: T) => Readonly<Vector2>;
  readonly isAlive: (target: T) => boolean;
  readonly isVisible: (target: T) => boolean;
  readonly hasLineOfSight: (from: Readonly<Vector2>, to: Readonly<Vector2>) => boolean;
  readonly maxDistance?: number;
}

/** Read-only selection; equal-distance candidates retain the caller's stable order. */
export function selectNearestVisibleTarget<T>(
  origin: Readonly<Vector2>,
  targets: readonly T[],
  policy: VisibleTargetPolicy<T>,
): T | null {
  if (!finitePoint(origin)) return null;
  const limit = policy.maxDistance ?? Infinity;
  if (Number.isNaN(limit) || limit < 0) return null;
  let distanceSquared = limit * limit;
  let selected: T | null = null;
  for (const target of targets) {
    if (!policy.isAlive(target) || !policy.isVisible(target)) continue;
    const position = policy.getPosition(target);
    if (!finitePoint(position)) continue;
    const dx = position.x - origin.x;
    const dy = position.y - origin.y;
    const candidateDistance = dx * dx + dy * dy;
    if (candidateDistance > distanceSquared || (selected !== null && candidateDistance === distanceSquared)) continue;
    if (!policy.hasLineOfSight(origin, position)) continue;
    distanceSquared = candidateDistance;
    selected = target;
  }
  return selected;
}

export type ToolWalkGrid = Pick<WalkGrid, 'cols' | 'rows' | 'tileSize' | 'isWalkable' | 'surface'>;

export interface SingleWallLandingInput {
  /** Physics body centre, not the visual sprite's feet or texture origin. */
  readonly origin: Readonly<Vector2>;
  readonly direction: Readonly<Vector2>;
  readonly maxDistance: number;
  readonly bodyHalfWidth: number;
  readonly bodyHalfHeight: number;
  readonly grid: ToolWalkGrid;
  /** Must distinguish a real phaseable wall from VOID. Never called out of bounds. */
  readonly isPhaseableWall: (col: number, row: number) => boolean;
  readonly bodyQueries?: PhysicalBodyQueries;
}

interface RayInterval { enter: number; exit: number }

/**
 * Finds the first safe body-centre position beyond one tile of wall thickness.
 * Uses continuous swept AABB checks, so shallow angles cannot tunnel through a
 * second wall/VOID between sampling steps. Only intended for activation/preview,
 * not for every entity's movement update. No physics state or charges are changed.
 */
export function findSingleWallLanding(input: SingleWallLandingInput): Vector2 | null {
  const { origin, direction, grid, bodyHalfWidth: halfW, bodyHalfHeight: halfH, maxDistance } = input;
  if (!finitePoint(origin) || !finitePoint(direction)
    || !Number.isFinite(maxDistance) || maxDistance <= 0
    || !Number.isFinite(halfW) || halfW <= 0 || !Number.isFinite(halfH) || halfH <= 0
    || !Number.isFinite(grid.tileSize) || grid.tileSize <= 0
    || !Number.isSafeInteger(grid.cols) || grid.cols <= 0
    || !Number.isSafeInteger(grid.rows) || grid.rows <= 0) return null;
  const length = Math.hypot(direction.x, direction.y);
  if (!Number.isFinite(length) || length === 0) return null;
  const dx = direction.x / length;
  const dy = direction.y / length;
  const size = grid.tileSize;
  const epsilon = size * 1e-7; // Numerical separation, not a gameplay clearance parameter.
  if (!(input.bodyQueries?.supports(origin, halfW, halfH) ?? bodyFits(grid, origin.x, origin.y, halfW, halfH, epsilon))) return null;

  const endX = origin.x + dx * maxDistance;
  const endY = origin.y + dy * maxDistance;
  const minCol = Math.max(0, Math.floor(Math.min(origin.x, endX) / size));
  const maxCol = Math.min(grid.cols - 1, Math.floor(Math.max(origin.x, endX) / size));
  const minRow = Math.max(0, Math.floor(Math.min(origin.y, endY) / size));
  const maxRow = Math.min(grid.rows - 1, Math.floor(Math.max(origin.y, endY) / size));
  const interval: RayInterval = { enter: 0, exit: 0 };
  let wallCol = -1;
  let wallRow = -1;
  let firstDistance = Infinity;
  // The coarse cell containing a legal sparse corner is not itself a wall to
  // phase through. Select the first real point contact, then retain its 8px plane.
  const nativeContact = input.bodyQueries
    ? input.bodyQueries.displacementFraction(origin, .001, .001, dx * maxDistance, dy * maxDistance) * maxDistance : null;
  if (nativeContact === maxDistance) return null;
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (grid.isWalkable(col, row)) continue;
      if (!intersectRayBox(origin, dx, dy, col * size, row * size,
        (col + 1) * size, (row + 1) * size, interval)) continue;
      if (interval.exit - interval.enter <= epsilon || interval.enter > maxDistance
        || interval.enter >= firstDistance) continue;
      if (nativeContact !== null && (interval.enter > nativeContact + .003 || interval.exit < nativeContact + .003)) continue;
      firstDistance = interval.enter;
      wallCol = col;
      wallRow = row;
    }
  }
  if (wallCol < 0 || !input.isPhaseableWall(wallCol, wallRow)) return null;

  // Expand the crossed tile by the real collider: exiting this rectangle means
  // the complete body, including its trailing edge, has reached the far side.
  if (!intersectRayBox(origin, dx, dy, wallCol * size - halfW, wallRow * size - halfH,
    (wallCol + 1) * size + halfW, (wallRow + 1) * size + halfH, interval)) return null;
  const travel = interval.exit + epsilon;
  if (travel > maxDistance) return null;
  const x = origin.x + dx * travel;
  const y = origin.y + dy * travel;
  if (!(input.bodyQueries?.supports({ x, y }, halfW, halfH) ?? bodyFits(grid, x, y, halfW, halfH, epsilon))) return null;
  if (input.bodyQueries) {
    // Preserve one original 8px wall plane. Only its solid matter is exempt:
    // missing floor and the rest of a thick/slanted object still stop passage.
    const horizontal = Math.abs(dy) < 1e-10, vertical = Math.abs(dx) < 1e-10;
    const exemption = { left: vertical ? 0 : wallCol * size, right: vertical ? grid.cols * size : (wallCol + 1) * size,
      top: horizontal ? 0 : wallRow * size, bottom: horizontal ? grid.rows * size : (wallRow + 1) * size };
    return input.bodyQueries.displacementFraction(origin, halfW, halfH, x - origin.x, y - origin.y, exemption) === 1 ? { x, y } : null;
  }

  // A valid endpoint alone is insufficient: the body must not clip another
  // obstacle on the way, including diagonal corners beside the selected tile.
  const sweepMinCol = Math.max(0, Math.floor((Math.min(origin.x, x) - halfW) / size));
  const sweepMaxCol = Math.min(grid.cols - 1, Math.floor((Math.max(origin.x, x) + halfW) / size));
  const sweepMinRow = Math.max(0, Math.floor((Math.min(origin.y, y) - halfH) / size));
  const sweepMaxRow = Math.min(grid.rows - 1, Math.floor((Math.max(origin.y, y) + halfH) / size));
  for (let row = sweepMinRow; row <= sweepMaxRow; row++) {
    for (let col = sweepMinCol; col <= sweepMaxCol; col++) {
      if ((col === wallCol && row === wallRow) || grid.isWalkable(col, row)) continue;
      // Orthogonal passage crosses a wall plane, not an individual brick. The
      // body may straddle a mortar seam without adding a second wall thickness.
      const samePlane = (Math.abs(dy) < 1e-10 && col === wallCol)
        || (Math.abs(dx) < 1e-10 && row === wallRow);
      if (samePlane && input.isPhaseableWall(col, row)) continue;
      if (intersectRayBox(origin, dx, dy, col * size - halfW + epsilon, row * size - halfH + epsilon,
        (col + 1) * size + halfW - epsilon, (row + 1) * size + halfH - epsilon, interval)
        && interval.enter < travel && interval.exit > 0) return null;
    }
  }
  return { x, y };
}

function finitePoint(point: Readonly<Vector2>): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function bodyFits(grid: ToolWalkGrid, x: number, y: number, halfW: number, halfH: number, epsilon: number): boolean {
  const left = x - halfW;
  const right = x + halfW;
  const top = y - halfH;
  const bottom = y + halfH;
  if (left < 0 || top < 0 || right > grid.cols * grid.tileSize || bottom > grid.rows * grid.tileSize) return false;
  for (let row = Math.floor((top + epsilon) / grid.tileSize); row <= Math.floor((bottom - epsilon) / grid.tileSize); row++) {
    for (let col = Math.floor((left + epsilon) / grid.tileSize); col <= Math.floor((right - epsilon) / grid.tileSize); col++) {
      if (!grid.isWalkable(col, row)) return false;
    }
  }
  return true;
}

function intersectRayBox(
  origin: Readonly<Vector2>, dx: number, dy: number,
  left: number, top: number, right: number, bottom: number, out: RayInterval,
): boolean {
  if ((dx === 0 && (origin.x < left || origin.x > right))
    || (dy === 0 && (origin.y < top || origin.y > bottom))) return false;
  const tx1 = dx === 0 ? -Infinity : (left - origin.x) / dx;
  const tx2 = dx === 0 ? Infinity : (right - origin.x) / dx;
  const ty1 = dy === 0 ? -Infinity : (top - origin.y) / dy;
  const ty2 = dy === 0 ? Infinity : (bottom - origin.y) / dy;
  out.enter = Math.max(0, Math.min(tx1, tx2), Math.min(ty1, ty2));
  out.exit = Math.min(Math.max(tx1, tx2), Math.max(ty1, ty2));
  return out.exit >= out.enter;
}

/** Furthest unobstructed floor point along a throw; never crosses walls or VOID. */
export function findSoundLureLanding(
  origin: Readonly<Vector2>, direction: Readonly<Vector2>, maxDistance: number,
  grid: ToolWalkGrid, minDistance: number, bodyQueries?: PhysicalBodyQueries,
): Vector2 | null {
  if (!finitePoint(origin) || !finitePoint(direction) || !Number.isFinite(maxDistance)
    || maxDistance <= 0 || !Number.isFinite(minDistance) || minDistance < 0
    || grid.tileSize <= 0) return null;
  const length = Math.hypot(direction.x, direction.y);
  if (!length || !Number.isFinite(length)) return null;
  const dx = direction.x / length, dy = direction.y / length;
  if (bodyQueries) {
    const travel = maxDistance * bodyQueries.displacementFraction(origin, .001, .001, dx * maxDistance, dy * maxDistance);
    const safeTravel = travel < maxDistance ? Math.max(0, travel - 1) : travel;
    return safeTravel >= minDistance && safeTravel > 0 ? { x: origin.x + dx * safeTravel, y: origin.y + dy * safeTravel } : null;
  }
  const col = Math.floor(origin.x / grid.tileSize), row = Math.floor(origin.y / grid.tileSize);
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows || !grid.isWalkable(col, row)) return null;
  let travel = maxDistance;
  const interval = { enter: 0, exit: 0 };
  const size = grid.tileSize;
  // The surrounding VOID ring also clips throws at the map boundary.
  const x2 = origin.x + dx * travel, y2 = origin.y + dy * travel;
  for (let r = Math.max(-1, Math.floor(Math.min(origin.y, y2) / size)); r <= Math.min(grid.rows, Math.floor(Math.max(origin.y, y2) / size)); r++) {
    for (let c = Math.max(-1, Math.floor(Math.min(origin.x, x2) / size)); c <= Math.min(grid.cols, Math.floor(Math.max(origin.x, x2) / size)); c++) {
      if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && grid.isWalkable(c, r)) continue;
      if (intersectRayBox(origin, dx, dy, c * size, r * size, (c + 1) * size, (r + 1) * size, interval)) {
        travel = Math.min(travel, interval.enter - 1); // One world pixel keeps the source off the wall face.
      }
    }
  }
  return travel >= minDistance && travel > 0 ? { x: origin.x + dx * travel, y: origin.y + dy * travel } : null;
}

export interface ToolLine { readonly pointA: Vector2; readonly pointB: Vector2 }

export interface GroundDashSweepInput {
  readonly origin: Readonly<Vector2>;
  readonly destination: Readonly<Vector2>;
  readonly grid: ToolWalkGrid;
  readonly bodyHalfWidth?: number;
  readonly bodyHalfHeight?: number;
  readonly bodyQueries?: PhysicalBodyQueries;
  readonly bodies?: readonly { readonly position: Readonly<Vector2>; readonly halfWidth: number; readonly halfHeight: number }[];
  readonly isVisible?: (point: Readonly<Vector2>) => boolean;
}

/** Continuous Minkowski sweep: the complete body stops before walls, void and actors. */
export function sweepGroundDash(input: GroundDashSweepInput): Vector2 {
  const { origin, destination, grid } = input;
  const halfW = input.bodyHalfWidth ?? 10, halfH = input.bodyHalfHeight ?? 10;
  const distance = Math.hypot(destination.x - origin.x, destination.y - origin.y);
  if (!finitePoint(origin) || !finitePoint(destination) || !Number.isFinite(distance)
    || distance === 0 || halfW <= 0 || halfH <= 0 || grid.tileSize <= 0
    || !(input.bodyQueries?.supports(origin, halfW, halfH) ?? bodyFits(grid, origin.x, origin.y, halfW, halfH, 1e-6))) return { ...origin };
  const dx = (destination.x - origin.x) / distance, dy = (destination.y - origin.y) / distance;
  const interval: RayInterval = { enter: 0, exit: 0 };
  let travel = input.bodyQueries ? distance * input.bodyQueries.displacementFraction(origin, halfW, halfH, destination.x - origin.x, destination.y - origin.y) : distance;
  const hitBox = (left: number, top: number, right: number, bottom: number): void => {
    if (intersectRayBox(origin, dx, dy, left - halfW + 1e-6, top - halfH + 1e-6,
      right + halfW - 1e-6, bottom + halfH - 1e-6, interval) && interval.exit > 1e-6) {
      travel = Math.min(travel, Math.max(0, interval.enter - 1e-5));
    }
  };
  const size = grid.tileSize;
  if (!input.bodyQueries) for (let r = Math.max(-1, Math.floor((Math.min(origin.y, destination.y) - halfH) / size)); r <= Math.min(grid.rows, Math.floor((Math.max(origin.y, destination.y) + halfH) / size)); r++) {
    for (let c = Math.max(-1, Math.floor((Math.min(origin.x, destination.x) - halfW) / size)); c <= Math.min(grid.cols, Math.floor((Math.max(origin.x, destination.x) + halfW) / size)); c++) {
      if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && grid.isWalkable(c, r)) continue;
      hitBox(c * size, r * size, (c + 1) * size, (r + 1) * size);
    }
  }
  for (const body of input.bodies ?? []) hitBox(body.position.x - body.halfWidth, body.position.y - body.halfHeight,
    body.position.x + body.halfWidth, body.position.y + body.halfHeight);
  // Optical admission cannot skip an unseen gap, even when the endpoint is visible.
  if (input.isVisible) for (let step = 0; step <= Math.ceil(travel); step++) {
    const d = Math.min(step, travel);
    if (!input.isVisible({ x: origin.x + dx * d, y: origin.y + dy * d })) { travel = Math.max(0, d - 1); break; }
  }
  return { x: origin.x + dx * travel, y: origin.y + dy * travel };
}
export interface ToolRevealSnapshot { readonly enemyPositions: Vector2[]; readonly nodePositions: Vector2[]; readonly corePositions?: Vector2[] }

/** Entire physical seam must lie on floor and be visible from its owner at placement. */
export function findStitchPlacement(
  origin: Readonly<Vector2>, direction: Readonly<Vector2>, distance: number, length: number,
  grid: ToolWalkGrid, hasLineOfSight: (from: Readonly<Vector2>, to: Readonly<Vector2>) => boolean,
): ToolLine | null {
  const magnitude = Math.hypot(direction.x, direction.y);
  if (!finitePoint(origin) || !finitePoint(direction) || !Number.isFinite(magnitude) || magnitude === 0
    || !Number.isFinite(distance) || distance < 0 || !Number.isFinite(length) || length <= 0) return null;
  const dx = direction.x / magnitude, dy = direction.y / magnitude;
  const centre = { x: origin.x + dx * distance, y: origin.y + dy * distance };
  const a = { x: centre.x - dy * length / 2, y: centre.y + dx * length / 2 };
  const b = { x: centre.x + dy * length / 2, y: centre.y - dx * length / 2 };
  // Exact segment/tile intersections catch sub-pixel corner cuts between samples.
  const interval: RayInterval = { enter: 0, exit: 0 };
  const rayX = (b.x - a.x) / length, rayY = (b.y - a.y) / length;
  for (let r = Math.floor(Math.min(a.y, b.y) / grid.tileSize); r <= Math.floor(Math.max(a.y, b.y) / grid.tileSize); r++) {
    for (let c = Math.floor(Math.min(a.x, b.x) / grid.tileSize); c <= Math.floor(Math.max(a.x, b.x) / grid.tileSize); c++) {
      if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && grid.isWalkable(c, r)) continue;
      if (intersectRayBox(a, rayX, rayY, c * grid.tileSize, r * grid.tileSize,
        (c + 1) * grid.tileSize, (r + 1) * grid.tileSize, interval)
        && interval.enter <= length && interval.exit >= 0) return null;
    }
  }
  // One-pixel samples include both endpoints; world tiles are much larger. LOS is
  // tested for the whole seam, so a pillar cannot hide only its middle section.
  const samples = Math.ceil(length);
  for (let i = 0; i <= samples; i++) {
    const p = { x: a.x + (b.x - a.x) * i / samples, y: a.y + (b.y - a.y) * i / samples };
    const col = Math.floor(p.x / grid.tileSize), row = Math.floor(p.y / grid.tileSize);
    if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows || !grid.isWalkable(col, row)
      || !hasLineOfSight(origin, p)) return null;
  }
  return { pointA: a, pointB: b };
}

/** A tripwire attaches to the rails, not to the last legal centre point
 * of a character. At a bridge-width span, snap a nearly longitudinal cast
 * square to the rails while keeping the authored line length and reach.
 * Every point must still clear the physical grid and be visible to its owner. */
export function findSurfaceStitch(
  origin: Readonly<Vector2>, direction: Readonly<Vector2>, reach: number, length: number,
  grid: WalkGrid, layer: number, flatSight: (a: Readonly<Vector2>, b: Readonly<Vector2>) => boolean,
): ToolLine | null {
  const surface = grid.surface;
  if (!surface) return layer ? null : findStitchPlacement(origin, direction, reach, length, grid, flatSight);
  if (!validSurfaceLayer(surface, origin, layer)) return null;
  const visible = (_: Readonly<Vector2>, to: Readonly<Vector2>) => surfaceRay(surface, origin, to, layer, layer);
  if (layer) {
    for (const deck of surface.decks) {
      const along = deckLong(deck, origin.x, origin.y), cross = deckCross(deck, origin.x, origin.y);
      if (Math.abs(along) >= deck.halfLength || Math.abs(cross) > deck.halfWidth) continue;
      if (length !== 2 * deck.halfWidth) break;
      const magnitude = Math.hypot(direction.x, direction.y);
      const forward = deck.axis === 'x' ? direction.x : direction.y;
      if (!Number.isFinite(magnitude) || !magnitude || Math.abs(forward) < magnitude * Math.cos(Math.PI / 8)
        || !Number.isFinite(reach) || reach <= Math.abs(cross)) return null;
      const sign = Math.sign(forward), advance = Math.sqrt(reach * reach - cross * cross);
      if (Math.abs(along + sign * advance) >= deck.halfLength) return null;
      const axis = deck.axis === 'x' ? { x: sign, y: 0 } : { x: 0, y: sign };
      return findStitchPlacement(deckPoint(deck, along), axis, advance, length, physicalGrid(grid), visible);
    }
  }
  const line = findStitchPlacement(origin, direction, reach, length, layer ? physicalGrid(grid) : grid, visible);
  return line && validSurfaceLayer(surface, line.pointA, layer)
    && surfaceLayerStep(surface, line.pointA, line.pointB, layer) === layer ? line : null;
}

/** Swept point motion crossing a finite seam; proximity, standing on it and parallel motion do not count. */
export function crossesToolLine(previous: Readonly<Vector2>, current: Readonly<Vector2>, line: ToolLine): boolean {
  const { pointA: a, pointB: b } = line;
  const lx = b.x - a.x, ly = b.y - a.y;
  const before = lx * (previous.y - a.y) - ly * (previous.x - a.x);
  const after = lx * (current.y - a.y) - ly * (current.x - a.x);
  if (before === 0 || (before > 0 && after > 0) || (before < 0 && after < 0)) return false;
  const moveX = current.x - previous.x, moveY = current.y - previous.y;
  const denominator = moveX * ly - moveY * lx;
  if (Math.abs(denominator) < 1e-9) return false;
  const t = ((a.x - previous.x) * ly - (a.y - previous.y) * lx) / denominator;
  const u = ((a.x - previous.x) * moveY - (a.y - previous.y) * moveX) / denominator;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

type ProbePoint = Readonly<Vector2 & { layer?: number }>;

/** Survey and area effects share a four-neighbour walking budget. The same
 * XY may have two costs. Only a physical step through an end can change floors. */
export function collectToolRevealSnapshot(
  origin: ProbePoint, range: number, grid: ToolWalkGrid,
  enemyPositions: readonly ProbePoint[], nodePositions: readonly ProbePoint[],
  corePositions?: readonly ProbePoint[], bodyQueries?: PhysicalBodyQueries,
): ToolRevealSnapshot {
  const empty: ToolRevealSnapshot = { enemyPositions: [], nodePositions: [] };
  if (!finitePoint(origin) || !Number.isFinite(range) || range <= 0 || grid.tileSize <= 0) return empty;
  const col = Math.floor(origin.x / grid.tileSize), row = Math.floor(origin.y / grid.tileSize);
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return empty;
  const { surface, cols, rows, tileSize } = grid, size = cols * rows;
  const startLayer = surface ? origin.layer ?? 0 : 0;
  if (surface && !validSurfaceLayer(surface, origin, startLayer)) return empty;
  // A slow zone checks each live actor. Avoid a flood for distant candidates.
  const inRange = (p: ProbePoint) => finitePoint(p) && Math.hypot(p.x - origin.x, p.y - origin.y) <= range;
  if (surface && !enemyPositions.some(inRange) && !nodePositions.some(inRange) && !corePositions?.some(inRange))
    return corePositions ? { ...empty, corePositions: [] } : empty;
  const id = (x: number, y: number, layer: number) => layer * size + y * cols + x;
  const centre = (x: number, y: number) => ({ x: (x + .5) * tileSize, y: (y + .5) * tileSize });
  const floor = (x: number, y: number) => grid.isWalkable(x, y)
    || (surface && surface.ramps[y * cols + x] && !surface.blocked[y * cols + x]);
  const costs = new Map<number, number>();
  const queue: number[] = [];
  const first = id(col, row, startLayer);
  if (floor(col, row)) { queue.push(first); costs.set(first, 0); }
  else if (bodyQueries?.supports(origin, 10, 10)) {
    // A legal corner of a conservative wall cell connects only to nearby floor
    // through an unobstructed physical segment. The remaining range/BFS is unchanged.
    for (let y = Math.max(0, row - 1); y <= Math.min(grid.rows - 1, row + 1); y++) for (let x = Math.max(0, col - 1); x <= Math.min(grid.cols - 1, col + 1); x++) {
      if (!floor(x, y)) continue;
      const dx = (x + .5) * grid.tileSize - origin.x, dy = (y + .5) * grid.tileSize - origin.y, cost = Math.hypot(dx, dy);
      if (cost > range || bodyQueries.displacementFraction(origin, .001, .001, dx, dy) !== 1) continue;
      const layer = surface ? surfaceLayerStep(surface, origin, centre(x, y), startLayer) : 0;
      if (layer < 0) continue;
      const next = id(x, y, layer);
      costs.set(next, cost);
      queue.push(next);
    }
  } else return empty;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!, cost = costs.get(cell)!;
    if (cost + grid.tileSize > range) continue;
    const x = cell % cols, y = Math.floor((cell % size) / cols), layer = cell >= size ? 1 : 0;
    const from = surface && cell !== first ? centre(x, y) : origin;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx! < 0 || ny! < 0 || nx! >= cols || ny! >= rows || !floor(nx!, ny!)) continue;
      const nextLayer = surface ? surfaceLayerStep(surface, from, centre(nx!, ny!), layer) : 0;
      if (nextLayer < 0) continue;
      const next = id(nx!, ny!, nextLayer);
      if (!costs.has(next)) { costs.set(next, cost + grid.tileSize); queue.push(next); }
    }
  }
  const filter = (positions: readonly ProbePoint[]): Vector2[] => positions.filter(p => {
    if (!inRange(p) || (surface && !validSurfaceLayer(surface, p, p.layer ?? 0))) return false;
    const x = Math.floor(p.x / grid.tileSize), y = Math.floor(p.y / grid.tileSize);
    return x >= 0 && y >= 0 && x < cols && y < rows && costs.has(id(x, y, surface ? p.layer ?? 0 : 0));
  }).map(p => ({ x: p.x, y: p.y }));
  return { enemyPositions: filter(enemyPositions), nodePositions: filter(nodePositions),
    ...(corePositions ? { corePositions: filter(corePositions) } : {}) };
}
