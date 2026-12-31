import { GAME_CONSTANTS } from '@/config/constants';
import { metresText } from '@/config/rift-distance';
import { probeCrossing } from '@/dev/map-workshop/crossing-probe';
import type { GeneratedRiftLayout } from '@/generation/types';
import type { CrystalSpace } from '@/generation/world-study/crystal-space';
import type { PollutionGradeDefinition } from '@/generation/world-study/pollution-grade';
import { computeStartingChaos } from '@/managers/game-state';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { hasLineOfSight } from '@/utils/grid-raycast';

export function measureCrossing(
  layout: GeneratedRiftLayout,
  space: CrystalSpace,
  grade: Pick<PollutionGradeDefinition, 'fieldSightPercent'>,
  record?: (p: Vector2, yaw: number, actors: readonly Vector2[], visible: readonly number[]) => void,
) {
  const surface = layout.walkableMask instanceof TileGrid ? layout.walkableMask.surface : undefined;
  const grid = new TileGrid(layout.tileMap, surface);
  const { MODULE_INITIAL_HP, MODULE_BASE_MAX_HP } = GAME_CONSTANTS.PURIFICATION;
  const start = layout.spawnPoint;
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  if (!layout.enemySpawns.length) throw Error('直达撤离基准缺少入口守卫');
  let nearest = 0, guarded = 0, front = false, centred = false;
  const probe = probeCrossing({
    grid, margin: space.margin, start, exit: layout.extractionPoint.position,
    guards: layout.enemySpawns,
    pollution: computeStartingChaos(MODULE_INITIAL_HP, MODULE_BASE_MAX_HP),
    sightScale: (grade.fieldSightPercent ?? 100) / 100,
  }, ({ elapsed, position, yaw, actors, reference }) => {
    if (elapsed === 0) {
      nearest = Math.min(...actors.map((e) => Math.hypot(start.x - e.x, start.y - e.y)));
      guarded = nodes.filter((n) => actors.some((e) => hasLineOfSight(grid, n.position, e, 200))).length;
      front = reference.includes(0);
    } else if (elapsed === 1400) {
      const after = actors[0]!;
      centred = reference.includes(0) && Math.abs(after.y - start.y) < 0.38 * (after.x - start.x);
    }
    record?.(position, yaw, actors, reference);
  });
  const { referenceRadiusPx, openingSight, firstMs, seen, gapMs, walkMs } = probe;
  const { pollution, radiusPx, initialCount } = openingSight;
  return {
    nearest: Math.round(nearest),
    nearestDistance: metresText(nearest),
    referenceRadiusPx,
    referenceDistance: metresText(referenceRadiusPx),
    openingSight: {
      pollution, radiusPx, distance: metresText(radiusPx),
      initialCount, firstMs: openingSight.firstMs, seen: openingSight.seen, gapMs: openingSight.gapMs,
    },
    firstMs, front, centred, seen, gapMs, walkMs, nodes: nodes.length, guarded,
  };
}
