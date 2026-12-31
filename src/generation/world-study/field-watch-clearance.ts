import type { Vector2 as Point, TileCoord } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import type { GeneratedRiftLayout } from '../types';
import { TileGrid } from '@/systems/tile-grid';
import { bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { NativeBodyCollision } from './native-body-collision';
import type { MasterWorld } from './r100-master-world';
import { preservesR100PatrolWindows, type R100PatrolWindow } from './r100-patrol-windows';
import type { PatrolRules, EncounterRules } from './field-pressure';
import { surfaceLayerStep } from './rift-surface';

export type Leg = { a: Point; b: Point };
export function gap(p: Point, { a, b }: Leg) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
export function apart(l: Leg, r: Leg) {
  return Math.min(gap(l.a, r), gap(l.b, r), gap(r.a, l), gap(r.b, l));
}

/** Test the whole patrol in both directions on the admission grid,
 * furnished surface and the native collision mesh used in play. */
export function supportsWatchSweep(
  core: TileGrid, grid: TileGrid, body: NativeBodyCollision, { a, b }: Leg,
): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, surface = grid.surface;
  return !!surface && surfaceLayerStep(surface, a, b, 0) === 0 && surfaceLayerStep(surface, b, a, 0) === 0 &&
    bodyDisplacementFraction(core, a, 10, 10, dx, dy) === 1 &&
    bodyDisplacementFraction(core, b, 10, 10, -dx, -dy) === 1 &&
    bodyDisplacementFraction(grid, a, 10, 10, dx, dy) === 1 &&
    bodyDisplacementFraction(grid, b, 10, 10, -dx, -dy) === 1 &&
    body.supports(a, 10, 10) && body.supports(b, 10, 10) &&
    body.displacementFraction(a, 10, 10, dx, dy) === 1 &&
    body.displacementFraction(b, 10, 10, -dx, -dy) === 1;
}

// One neighbouring post on the original 16px lattice. Try the four
// shortest translations first, then the four diagonals.
const shifts = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]] as const;

type Post = Leg & { actor: EnemySpawnData };

/** Only the far turn may move. Preserve the outpost's spawn, neighbours,
 * guarded prizes and complete formation. The caller verifies the chosen
 * search window against the entire resulting roster before accepting it. */
export function* turnAlternatives(
  layout: GeneratedRiftLayout, world: MasterWorld, blockers: ReadonlySet<string>,
  windows: readonly R100PatrolWindow[], rules: PatrolRules, e: EncounterRules,
  coreDistance: Float64Array, pollutionDistance: (p: Point) => number,
): Generator<GeneratedRiftLayout> {
  const grid = layout.walkableMask;
  if (!(grid instanceof TileGrid) || !grid.surface || !blockers.size) return;
  const { cols, rows, tileSize: t, surface } = grid;
  const point = (p: TileCoord) => ({ x: (p.col + 0.5) * t, y: (p.row + 0.5) * t });
  const posts: Post[] = [];
  const groups = new Set<number>();
  for (const actor of layout.enemySpawns) {
    const [start, end] = actor.patrol.waypoints;
    if (!actor.watch || !start || !end || actor.patrol.waypoints.length !== 2 ||
        start.col !== actor.spawn.col || start.row !== actor.spawn.row) return;
    posts.push({ a: point(start), b: point(end), actor });
    if (actor.watch.duty === 'outpost' && blockers.has(actor.id)) groups.add(actor.watch.group);
  }
  if (!groups.size) return;
  const core = new TileGrid(world.layout.tileMap);
  const body = new NativeBodyCollision({ ...world, surface }, layout.tileMap);
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  const grids = [core, grid];
  const seesPrize = (sight: TileGrid, team: Post[], p: Point) => team.some(({ a, b }) =>
    hasLineOfSight(sight, a, p, 180) || hasLineOfSight(sight, b, p, 180));
  const keeps = (team: Post[], checks: readonly R100PatrolWindow[]) => team.every(({ actor }) =>
    grids.every((sight) => preservesR100PatrolWindows({ sight }, actor, checks)));

  for (const group of groups) {
    const members = posts.filter((p) => p.actor.watch!.group === group);
    if (!members.every(({ actor }) => actor.watch!.duty === 'outpost' && actor.patrol.mode === 'pingpong')) continue;
    const others = posts.filter((p) => p.actor.watch!.group !== group);
    const protectedWindows = windows.filter((w) => keeps(members, [w]));
    for (const [x, y] of shifts) {
      const team: Post[] = [];
      for (const { a, actor } of members) {
        const [start, end] = actor.patrol.waypoints;
        const col = end!.col + 2 * x, row = end!.row + 2 * y;
        if (col < 0 || row < 0 || col >= cols || row >= rows || !Number.isFinite(coreDistance[row * cols + col])) break;
        const turn = { col, row }, b = point(turn), leg = { a, b };
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < 48 || length > 160 || pollutionDistance(b) < 12 ||
            gap(layout.spawnPoint, leg) < 240 || gap(layout.extractionPoint.position, leg) < e.exitGap ||
            nodes.some((n) => gap(n.position, leg) < (n.tier === 'safe' ? 100 : 40)) ||
            !supportsWatchSweep(core, grid, body, leg)) break;
        if (others.some((p) => apart(p, leg) < (p.actor.watch!.group === 0 ? e.entryGap :
            Math.max(rules.spacing, rules.callPx)))) break;
        if (team.some((p) => apart(p, leg) < 24 || grids.some((sight) =>
            !hasLineOfSight(sight, p.a, a, 88) || !hasLineOfSight(sight, p.b, b, 88)))) break;
        const facing = Math.round(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI * 1e6) / 1e6;
        team.push({ ...leg, actor: { ...actor, facing, patrol: { ...actor.patrol, waypoints: [start!, turn] } } });
      }
      if (team.length !== members.length || !keeps(team, protectedWindows)) continue;
      if (nodes.some((n) => n.tier !== 'safe' && grids.some((sight) =>
          seesPrize(sight, members, n.position) && !seesPrize(sight, team, n.position)))) continue;
      const replacements = new Map(team.map((p) => [p.actor.id, p.actor]));
      yield { ...layout, enemySpawns: layout.enemySpawns.map((p) => replacements.get(p.id) ?? p) };
    }
  }
}
