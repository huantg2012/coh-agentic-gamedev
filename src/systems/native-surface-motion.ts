import { surfaceLayerStep, type RiftSurface } from '@/generation/world-study/rift-surface';
import type { NativeBodyMotion } from '@/generation/world-study/native-body-collision';
import type { PhysicalBodyQueries } from '@/systems/ai/physical-grid';
import type { Vector2 } from '@/types/game-types';

/** Arcade has already swept the native body against void, stones and walls.
 * Keep the longitudinal component along a rail, but re-sweep any changed
 * segment so sliding never opens a shortcut through a corner. */
export function resolveDeckMotion(surface: RiftSurface, from: Vector2, motion: NativeBodyMotion,
  layer: number, collision: Pick<PhysicalBodyQueries, 'displacementFraction'>, halfW: number, halfH: number): number {
  const next = surfaceLayerStep(surface, from, motion, layer);
  if (next >= 0) return next;
  const dx = motion.x - from.x, dy = motion.y - from.y;
  motion.collided = true;
  for (let i = 0; i < 2; i++) {
    const horizontal = (Math.abs(dx) >= Math.abs(dy)) === (i === 0);
    const x = horizontal ? dx : 0, y = horizontal ? 0 : dy;
    if (x === 0 && y === 0 || collision.displacementFraction(from, halfW, halfH, x, y) < 1) continue;
    motion.x = from.x + x;
    motion.y = from.y + y;
    const slide = surfaceLayerStep(surface, from, motion, layer);
    if (slide < 0) continue;
    if (horizontal) motion.velocityY = 0;
    else motion.velocityX = 0;
    return slide;
  }
  motion.x = from.x; motion.y = from.y;
  motion.velocityX = motion.velocityY = 0;
  return layer;
}
