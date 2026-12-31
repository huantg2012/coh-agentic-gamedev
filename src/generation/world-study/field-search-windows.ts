import { GAME_CONSTANTS } from '@/config/constants';
import { keeperEyeHeight, searchTargetHeight } from '@/config/rift-distance';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { hasLineOfSight } from '@/utils/grid-raycast';
import type { GeneratedRiftLayout } from '../types';
import type { MasterWorld } from './r100-master-world';
import {
  findR100PatrolWindows,
  preservesR100PatrolWindows,
  type R100PatrolWindow,
} from './r100-patrol-windows';
import { NativeBodyCollision } from './native-body-collision';
import { surfaceRay } from './rift-surface';
import type { EncounterRules, PatrolRules } from './field-pressure';
import { supportsWatchSweep, turnAlternatives } from './field-watch-clearance';

export interface FurnishedDeployment {
  layout: GeneratedRiftLayout;
  searchWindows: readonly R100PatrolWindow[];
  searchCoverage?: Readonly<Record<string, unknown>>;
  searchTurns?: { node: string; group: number }[];
}

const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
const same = (a: Vector2, b: Vector2) => a.x === b.x && a.y === b.y;

/** Expanding a shore can open a line of sight through a former void.
 * Rock height can also reveal a player who was hidden in the solid grid.
 * Keep the original supply receipt intact. Check every guard on the final
 * island and, only where necessary, re-prove a whole interaction interval. */
export function finalizeSearchWindows(
  layout: GeneratedRiftLayout,
  world: MasterWorld,
  original: TileGrid,
  windows: readonly R100PatrolWindow[],
  coreDistance: Float64Array,
  pollutionDistance: (p: Vector2) => number,
  rules: PatrolRules,
  encounters: EncounterRules,
  coverage: (windows: readonly R100PatrolWindow[]) => FurnishedDeployment['searchCoverage'],
): FurnishedDeployment {
  const grid = layout.walkableMask;
  if (!(grid instanceof TileGrid) || !grid.surface) throw Error('Missing finished map for station checks');
  const surface = grid.surface;
  const occupied = { sight: grid };
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  // At an uncollected station the closest searchable target wins, with
  // later pickups winning ties. An equally close exit takes precedence.
  const inReach = (node: (typeof nodes)[number], seat: Vector2) => {
    const distance = (p: Vector2) => (p.x - seat.x) ** 2 + (p.y - seat.y) ** 2;
    const d = distance(node.position);
    const exit = layout.extractionPoint;
    if (d > radius ** 2 || distance(exit.position) <= Math.min(exit.triggerRadius ** 2, d)) return false;
    const index = nodes.indexOf(node);
    for (const [i, other] of nodes.entries()) {
      const rival = distance(other.position);
      if (rival < d || (rival === d && i > index)) return false;
    }
    return surfaceRay(surface, seat, node.position, 0, 0, keeperEyeHeight, searchTargetHeight);
  };
  const inaccessible = new Set(
    windows.filter((w) => !inReach(nodes.find((n) => n.id === w.id)!, w.seat)),
  );
  const blocked = layout.enemySpawns.filter((post) => !preservesR100PatrolWindows(occupied, post, windows));
  if (!blocked.length && !inaccessible.size) return { layout, searchWindows: windows };

  const core = { ...world, sight: original };
  const result: FurnishedDeployment = { layout, searchWindows: windows };
  let body: NativeBodyCollision | undefined;
  const resolved: R100PatrolWindow[] = [];
  for (const w of windows) {
    const affected = blocked.filter((p) => !preservesR100PatrolWindows(occupied, p, [w]));
    if (!affected.length && !inaccessible.has(w)) {
      resolved.push(w);
      continue;
    }
    const node = nodes.find((n) => n.id === w.id)!;
    const id = new Set(affected.map((p) => p.id));
    const at = (p: Vector2) => Math.floor(p.y / grid.tileSize) * grid.cols + Math.floor(p.x / grid.tileSize);
    const connected = (p: Vector2) => {
      // Adjacent seats inherit reachability only via an actual, reversible
      // step from the original protected station. Keep both feet on ground.
      if (
        same(p, w.seat) ||
        !Number.isFinite(coreDistance[at(p)]) ||
        !hasLineOfSight(world.sight, p, node.position, radius + 0.001) ||
        !inReach(node, p)
      )
        return false;
      body ??= new NativeBodyCollision({ ...world, surface }, layout.tileMap);
      return supportsWatchSweep(original, grid, body, { a: w.seat, b: p });
    };
    const gap = (candidate: GeneratedRiftLayout, seat: (p: Vector2) => boolean) =>
      findR100PatrolWindows(core, candidate.enemySpawns, [node], seat, true, occupied)[0];

    // Prefer waiting at the same interaction point. A different legal seat
    // needs its own measured travel coverage before it can be accepted.
    let next = inaccessible.has(w) ? undefined : gap(result.layout, (p) => same(p, w.seat));
    const moveSeat = (candidate: GeneratedRiftLayout) => {
      const other = gap(candidate, connected);
      if (!other) return;
      const amended = [...resolved, other, ...windows.slice(resolved.length + 1)];
      try {
        const receipt = coverage(amended);
        if (!receipt) return;
        result.searchCoverage = receipt;
        return other;
      } catch (error) {
        // Exhausted work budgets, invalid inputs and programming errors
        // must propagate through the normal generation failure path.
        if (error instanceof Error && error.message === 'Automatic supply rejected: final-coverage-mismatch')
          return;
        throw error;
      }
    };
    if (!next) next = moveSeat(result.layout);
    if (!next && !inaccessible.has(w)) {
      // Only a guard closing the gap can move. Require every other station
      // and every already repaired time interval to survive the new walk.
      const others = [...resolved, ...windows.slice(resolved.length + 1)];
      const candidates: { layout: GeneratedRiftLayout; group: number }[] = [];
      for (const alternate of turnAlternatives(
        result.layout,
        world,
        id,
        windows,
        rules,
        encounters,
        coreDistance,
        pollutionDistance,
      )) {
        const changed = alternate.enemySpawns.filter((post, i) => post !== result.layout.enemySpawns[i]);
        if (
          !changed.length ||
          !changed.every(
            (p) =>
              preservesR100PatrolWindows(core, p, others) && preservesR100PatrolWindows(occupied, p, others),
          )
        )
          continue;
        const originalGap =
          changed.every((p) => preservesR100PatrolWindows(core, p, [w])) &&
          alternate.enemySpawns.every((p) => preservesR100PatrolWindows(occupied, p, [w]));
        next = originalGap ? w : gap(alternate, (p) => same(p, w.seat));
        const group = changed[0]!.watch!.group;
        if (!next) {
          candidates.push({ layout: alternate, group });
          continue;
        }
        (result.searchTurns ??= []).push({ node: w.id, group });
        result.layout = alternate;
        break;
      }
      // Only after every one-turn repair at the original station has
      // failed, revisit those same validated walks with a different seat.
      // Recheck coverage with all earlier corrections at the same time.
      if (!next) {
        for (const candidate of candidates) {
          next = moveSeat(candidate.layout);
          if (!next) continue;
          (result.searchTurns ??= []).push({ node: w.id, group: candidate.group });
          result.layout = candidate.layout;
          break;
        }
      }
    }
    if (!next) throw Error('No complete 2400ms search window after furnishing: ' + w.id);
    resolved.push(next);
  }
  for (const post of result.layout.enemySpawns) {
    if (
      !preservesR100PatrolWindows(core, post, resolved) ||
      !preservesR100PatrolWindows(occupied, post, resolved)
    )
      throw Error('Conflicting patrol windows after furnishing: ' + post.id);
  }
  result.searchWindows = resolved;
  return result;
}
