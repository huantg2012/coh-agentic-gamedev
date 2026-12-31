import {
  deckCross, deckLong, deckSideClearance, surfaceLayerStep, type RiftSurface,
} from '@/generation/world-study/rift-surface';
import type { Vector2 } from '@/types/game-types';
import type { WalkGrid } from '@/types/map-types';
import { bodyDisplacementFraction } from './physical-grid';

// The ground search deliberately treats the two ramps as solid. For actual motion
// the shared surface step decides whether the body enters a ramp from its end.
const physicalGrids = new WeakMap<WalkGrid, WalkGrid>();
export function physicalGrid(walk: WalkGrid): WalkGrid {
  const surface = walk.surface;
  if (!surface) return walk;
  let grid = physicalGrids.get(walk);
  if (!grid) {
    grid = {
      cols: walk.cols, rows: walk.rows, tileSize: walk.tileSize,
      get version() { return walk.version; },
      isWalkable(col, row) {
        if (col < 0 || row < 0 || col >= walk.cols || row >= walk.rows) return false;
        const index = row * walk.cols + col;
        return walk.isWalkable(col, row) || (!!surface.ramps[index] && !surface.blocked[index]);
      },
    };
    physicalGrids.set(walk, grid);
  }
  return grid;
}

/** A legal step must clear both floor matter and the deck edges, including
 * during contact correction. A negative layer rejects the entire move. */
export function surfaceBodyStep(walk: WalkGrid, from: Vector2, to: Vector2, layer: number, half: number): number {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (dx === 0 && dy === 0) return layer;
  if (bodyDisplacementFraction(physicalGrid(walk), from, half, half, dx, dy) < 1) return -1;
  return walk.surface ? surfaceLayerStep(walk.surface, from, to, layer) : 0;
}

/** The current surface has one unobstructed deck. Ground A* reaches an approach
 * outside the ramp. At the entrance, centre the body before moving onto the deck.
 * Return true for direct steering, false for the usual ground navigation. */
export function guideSurfaceMove(surface: RiftSurface, from: Vector2, layer: number, target: Vector2, targetLayer: number): boolean {
  const deck = surface.decks[0];
  if (!deck) return false;
  if (layer && targetLayer) return true;
  const along = deckLong(deck, from.x, from.y);
  const across = Math.abs(deckCross(deck, from.x, from.y));
  const distance = Math.abs(along) - deck.halfLength;
  const lane = distance >= 0 && distance <= 4 * deckSideClearance && across <= deck.halfWidth - deckSideClearance;
  // Complete a descent before the ground grid takes over. Its expanded ramp
  // would otherwise reject the first few steps outside the end of the slope.
  if (!layer && !targetLayer && (!lane || distance >= 2 * deckSideClearance)) return false;
  const side = Math.sign(layer ? deckLong(deck, target.x, target.y) || along : along) || 1;
  const entering = !layer && targetLayer && lane;
  const goal = side * (deck.halfLength + (entering ? -2 : 3) * deckSideClearance);
  target.x = deck.x + (deck.axis === 'x' ? goal : 0);
  target.y = deck.y + (deck.axis === 'y' ? goal : 0);
  return !!layer || lane;
}
