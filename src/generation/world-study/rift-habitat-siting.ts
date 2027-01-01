import type { GeneratedRiftLayout } from '@/generation/types';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';
import { broadRoute } from './field-patrols';
import { distanceFromRoad, type DistrictPlan } from './rift-districts';
import { habitatPlan, habitatBlocks, habitatPoint, type HabitatPose, type UV } from './rift-habitats';
import { surfaceBlockCells } from './rift-surface';

type Rect = Vector2 & { sizeX: number; sizeY: number };
type Query = (r: Rect, pad?: number) => number;
interface Candidate {
  pose: HabitatPose;
  score: number;
}

/** Place one working landmark. Only actors, interaction seats, inescapable
 * obstacles and essential sight lines are fixed at this point. Streets,
 * supply approaches, bridges and loose cover can still respond to the plan. */
export function siteHabitat(
  layout: GeneratedRiftLayout,
  plan: DistrictPlan,
  floor: Query,
  occupied: Query,
  accept: (grid: TileGrid, portals: Vector2[]) => boolean,
) {
  const site = plan.archetype;
  const { width, depth, paths, berths } = habitatPlan(site);
  const { cols, rows, tileSize: unit } = layout.tileMap;
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes].filter((n) => n.tier !== 'safe');
  const destinations = plan.places.filter((p) => p.nodeId);
  const candidates: Candidate[] = [];
  const ends: UV[] = [paths[0].points[0]!, ...paths.map((p) => p.points[p.points.length - 1]!)];
  // Both directions round the kiln have the same exit.
  const portals = ends.filter(([u, v], i) => ends.findIndex((p) => p[0] === u && p[1] === v) === i);
  for (let turn = 0; turn < 4; turn++) {
    const origin = { x: 0, y: 0, turn, site };
    const walls = habitatBlocks(origin, '').filter((b) => !b.bottom);
    const sizeX = turn % 2 ? depth : width,
      sizeY = turn % 2 ? width : depth;
    const gates = portals.map((uv) => habitatPoint(origin, uv));
    const shelves = berths.map((uv) => habitatPoint(origin, uv));
    const opening = gates[0]!;
    // A rank is evaluated only after the whole floor and the individual
    // entrances have a landing. Empty corners never reserve a route.
    const r: Rect = { x: 0, y: 0, sizeX: 0, sizeY: 0 };
    const touches = (x: number, y: number, b: Rect) => {
      r.x = x + b.x;
      r.y = y + b.y;
      r.sizeX = b.sizeX;
      r.sizeY = b.sizeY;
      return occupied(r) > 0;
    };
    for (let y = sizeY / 2 + 8; y < rows * unit - sizeY / 2; y += 8) {
      locations: for (let x = sizeX / 2 + 8; x < cols * unit - sizeX / 2; x += 8) {
        r.x = x;
        r.y = y;
        r.sizeX = sizeX;
        r.sizeY = sizeY;
        if (floor(r)) continue;
        for (const w of walls) if (touches(x, y, w)) continue locations;
        r.sizeX = r.sizeY = 40;
        for (const p of gates) {
          r.x = x + p.x;
          r.y = y + p.y;
          if (floor(r)) continue locations;
        }
        let nearest = Infinity;
        for (const node of nodes) {
          const u = node.position.x - x,
            v = node.position.y - y;
          // Align a real prize with a working bay. A doorway that overlooks a
          // guarded prize is useful even when the guard track cannot move.
          const named = destinations.some((p) => p.nodeId === node.id);
          for (const [index, slot] of shelves.entries()) {
            const d = Math.hypot(u - slot.x, v - slot.y);
            // The centre hold, western tunnel and back of the kiln cost a detour.
            // Prefer a reason to commit to them over picking up at the threshold.
            const interior = index < (site === 'ridge' ? 4 : 3);
            nearest = Math.min(nearest, d + (named ? 0 : 10) + (interior ? 0 : 54));
          }
        }
        let door = Infinity,
          other = Infinity;
        for (const link of plan.links) {
          door = Math.min(door, distanceFromRoad({ x: x + opening.x, y: y + opening.y }, link.points));
          for (let k = 1; k < gates.length; k++) {
            const p = gates[k]!;
            other = Math.min(other, distanceFromRoad({ x: x + p.x, y: y + p.y }, link.points));
          }
        }
        const score = nearest * 2.5 + 0.58 * door + 0.28 * other - (nearest <= 24 ? 260 : 0);
        candidates.push({ pose: { x, y, turn, site }, score });
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  for (const { pose } of candidates) {
    const blocks = habitatBlocks(pose, 'habitat');
    const grid = new TileGrid(layout.tileMap);
    for (const part of blocks)
      if (!part.bottom)
        surfaceBlockCells({ cols, rows, unit }, part, (i) =>
          grid.setTile(i % cols, Math.floor(i / cols), TileType.WALL),
        );
    const landings = portals.map((uv) => habitatPoint(pose, uv));
    if (!accept(grid, landings)) continue;
    const frame = {
      x: pose.x,
      y: pose.y,
      sizeX: pose.turn % 2 ? depth : width,
      sizeY: pose.turn % 2 ? width : depth,
    };
    return { grid, blocks, frame, landings };
  }
  throw Error('缺少能接通所有出入口的地域建筑用地。');
}

/** The route belongs to the final place, not to an empty pre-construction
 * plot. Reconnect each link with the keeper's swept body on the new grid. */
export function connectHabitat(plan: DistrictPlan, grid: TileGrid) {
  const { cols, tileSize } = grid;
  for (const link of plan.links) {
    const from = plan.places.find((p) => p.id === link.from)!;
    const to = plan.places.find((p) => p.id === link.to)!;
    const end = Math.floor(to.y / tileSize) * cols + Math.floor(to.x / tileSize);
    const path = broadRoute(
      grid,
      { x: from.x, y: from.y },
      end,
      (i) => ({
        x: ((i % cols) + 0.5) * tileSize,
        y: (Math.floor(i / cols) + 0.5) * tileSize,
      }),
      undefined,
      10,
    );
    if (path.length < 2) throw Error('建筑切断了地区通路 ' + link.from + '–' + link.to);
    link.points = path;
  }
}
