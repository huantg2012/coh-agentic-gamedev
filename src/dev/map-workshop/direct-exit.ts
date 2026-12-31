import { editedMargin } from '@/generation/world-study/crystal-space';
import { bodyHasSupport, bodyPathClear } from '@/systems/ai/physical-grid';
import { surfaceLayerStep, validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { TileGrid } from '@/systems/tile-grid';
import { GAME_CONSTANTS } from '@/config/constants';
import { computeStartingChaos } from '@/managers/game-state';
import { CrossingBlockedError, probeCrossing, type CrossingSample } from './crossing-probe';
import { draftPatrols } from './draft-patrols';
import type { Field } from './model';
import type { Inspection } from './terrain';

export interface DirectSample {
  x: number;
  y: number;
  elapsed: number;
  walked: number;
  yaw: number;
  waiting: boolean;
  reference: readonly number[];
  identified: readonly number[];
  xyAngle: Float32Array;
}

const frame = (r: CrossingSample): DirectSample => {
  const xyAngle = new Float32Array(r.actors.length * 3);
  for (const [i, p] of r.actors.entries()) {
    xyAngle[i * 3] = p.x;
    xyAngle[i * 3 + 1] = p.y;
    xyAngle[i * 3 + 2] = r.facings[i]!;
  }
  return {
    x: r.position.x,
    y: r.position.y,
    walked: r.walked,
    elapsed: r.elapsed,
    yaw: r.yaw,
    xyAngle,
    waiting: r.waiting,
    reference: r.reference,
    identified: r.identified,
  };
};

// Left endpoint samples. An actor first appearing at the end of the
// route does not count. Keep the first gap on tied lengths.
function longest(frames: readonly DirectSample[], key: 'reference' | 'identified') {
  let since = 0,
    first = 0,
    length = 0;
  for (let i = 0; i < frames.length - 1; i++) {
    if (frames[i]![key].length) since = i + 1;
    else if (i - since + 1 > length) {
      first = since;
      length = i - since + 1;
    }
  }
  return { first, length };
}

export type DirectExit = NonNullable<ReturnType<typeof directExit>>;
export function directExit(f: Field, c: Inspection) {
  if (!c.surface || c.invalid.size || c.issues.length || c.floating) return;
  const start = f.pins.find((p) => p.kind === 'spawn');
  const exit = f.pins.find((p) => p.kind === 'exit');
  if (!start || !exit) return;
  const { MODULE_INITIAL_HP, MODULE_BASE_MAX_HP } = GAME_CONSTANTS.PURIFICATION;
  const { originalLand, margin } = f.record;
  const current = f.land.some((v, i) => v !== originalLand[i]) ? editedMargin(c.tiles) : margin;
  if (!current.every(Number.isFinite)) return;
  const grid = new TileGrid(c.tiles, c.surface);
  const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
  // Imported coordinates need not be cell centres. Verify support at the
  // exact endpoints, including structures and the native solid meshes.
  for (const p of [start, exit]) {
    if (
      !bodyHasSupport(grid, p, half, half) ||
      !f.collision.supports(p, half, half) ||
      !validSurfaceLayer(c.surface, p, 0)
    )
      return;
  }
  const frames: DirectSample[] = [];
  const push = (row: CrossingSample) => frames.push(frame(row));
  try {
    const result = probeCrossing(
      {
        grid,
        margin: current,
        start,
        exit,
        guards: draftPatrols(f),
        pollution: computeStartingChaos(MODULE_INITIAL_HP, MODULE_BASE_MAX_HP),
        sightScale: f.sightScale,
      },
      push,
      push,
    );
    // The baseline is a ground walk. Don't offer a guidance line or a
    // first-person camera where a draft ramp would force another layer.
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]!,
        b = frames[i]!;
      const dx = b.x - a.x,
        dy = b.y - a.y;
      if (!dx && !dy) continue;
      if (
        surfaceLayerStep(c.surface, a, b, 0) !== 0 ||
        !bodyPathClear(grid, a, half, half, dx, dy) ||
        f.collision.displacementFraction(a, half, half, dx, dy) < 1
      )
        return;
    }
    return {
      frames,
      result,
      reference: longest(frames, 'reference'),
      identified: longest(frames, 'identified'),
    };
  } catch (error) {
    if (error instanceof CrossingBlockedError) return;
    throw error;
  }
}
