import { bodyPathClear, bodyHasSupport } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import type { EnemySpawnData, KindlingTier } from '@/types/map-types';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { mix32 } from '../seed-fork';
import { INFILTRATOR_FORM, REWRITER_FORM } from '../contamination-draw';
import type { EncounterRules, PatrolRules } from './field-pressure';
import { planWatches } from './field-watches';
import type { MasterWorld } from './r100-master-world';

interface Seat {
  cell: number;
  position: Vector2;
  pollutionDistance: number;
}
interface Site {
  tier: KindlingTier;
  seat: Seat;
  kind: 'kindling' | 'contaminant';
}
const dist = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);
const clearance = (p: Vector2, a: Vector2, b: Vector2) => {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - dx * f, p.y - a.y - dy * f);
};

/** An unobstructed lane with room to pass another body is a much more
 * likely path than the tile chain skimming a crevice. Pull a string tight
 * between bends so a wide meadow gets crossings through its middle. */
export function broadRoute(
  grid: TileGrid,
  origin: Vector2,
  exit: number,
  point: (cell: number) => Vector2,
  margin?: Float32Array,
  half = grid.tileSize * 3,
  outer = grid.tileSize * 5,
): Vector2[] {
  const start = Math.floor(origin.y / grid.tileSize) * grid.cols + Math.floor(origin.x / grid.tileSize);
  const clear = (a: Vector2, b: Vector2) => {
    if (!bodyPathClear(grid, a, half, half, b.x - a.x, b.y - a.y)) return false;
    if (!margin) return true;
    const steps = Math.ceil(dist(a, b) / grid.tileSize);
    for (let i = 1; i < steps; i++) {
      const x = Math.floor((a.x + ((b.x - a.x) * i) / steps) / grid.tileSize);
      const y = Math.floor((a.y + ((b.y - a.y) * i) / steps) / grid.tileSize);
      if (margin[y * grid.cols + x]! < outer) return false;
    }
    return true;
  };
  const parent = new Int32Array(grid.cols * grid.rows).fill(-1);
  const cells = [start];
  parent[start] = start;
  for (let k = 0; k < cells.length && parent[exit] === -1; k++) {
    const cell = cells[k]!;
    for (const next of [cell + 1, cell - 1, cell + grid.cols, cell - grid.cols]) {
      if (parent[next] !== -1) continue;
      if ((margin && margin[next]! < outer) || !bodyHasSupport(grid, point(next), half, half)) {
        parent[next] = -2;
        continue;
      }
      parent[next] = cell;
      cells.push(next);
    }
  }
  if (parent[exit]! < 0) return [];
  const bends: Vector2[] = [];
  for (let i = exit; i !== start; i = parent[i]!) bends.push(point(i));
  // A support test on the start matters when it is near the very edge.
  if (!bodyHasSupport(grid, origin, half, half)) return [];
  const lane = [origin];
  for (let i = bends.length - 1; i >= 0; ) {
    const a = lane[lane.length - 1]!;
    let j = 0;
    while (j < i && !clear(a, bends[j]!)) j++;
    lane.push(bends[j]!);
    i = j - 1;
  }
  return lane;
}

/** Share a body-supported reference road between the resource solver and
 * the patrol solver. This never restricts where a player may actually walk. */
export function expeditionRoad(grid: TileGrid, layout: MasterWorld['layout'],
  perimeter?: ReturnType<typeof import('./crystal-space').growCrystalSpace>, landmarkGrid?: TileGrid) {
  const { spawnPoint: from, extractionPoint: { position: to } } = layout;
  const point = (cell: number) => ({
    x: ((cell % grid.cols) + .5) * grid.tileSize,
    y: (Math.floor(cell / grid.cols) + .5) * grid.tileSize,
  });
  const end = Math.floor(to.y / grid.tileSize) * grid.cols + Math.floor(to.x / grid.tileSize);
  if (perimeter) {
    // Once a landmark is sited, keep its walls on both the broad approach
    // and the single-body fallback. Earlier recipes use the bare perimeter.
    const walk = landmarkGrid ?? new TileGrid(perimeter.layout.tileMap);
    for (const half of [22, 17, 13]) {
      const path = broadRoute(walk, from, end, point, perimeter.space.margin, half, 42);
      if (path.length > 1) return path;
    }
  }
  return broadRoute(landmarkGrid ?? grid, from, end, point, undefined, 10);
}

/** The first beat belongs to the player. After that cover a walked route,
 * exposed searches and finally the least patrolled stretches of open ground.
 * Only legal, unobstructed 20px-body sweeps can become a patrol leg. */
export function fieldPatrols(
  world: MasterWorld,
  grid: TileGrid,
  candidates: Seat[],
  sites: Site[],
  parent: Int32Array,
  exit: number,
  rules: PatrolRules,
  perimeter?: ReturnType<typeof import('./crystal-space').growCrystalSpace>,
  encounters?: EncounterRules,
  reference?: Vector2[],
  entrySeats?: Seat[],
): EnemySpawnData[] {
  const { spawnPoint: origin, extractionPoint, seed } = world.layout;
  const point = (cell: number) => ({
    x: ((cell % grid.cols) + 0.5) * grid.tileSize,
    y: (Math.floor(cell / grid.cols) + 0.5) * grid.tileSize,
  });
  const tile = (cell: number) => ({ col: cell % grid.cols, row: Math.floor(cell / grid.cols) });
  const safe = sites.filter((s) => s.tier === 'safe').map((s) => s.seat.position);
  const line: Vector2[] = [];
  for (let i = exit; i >= 0 && i !== parent[i]; i = parent[i]!) line.push(point(i));
  line.reverse();
  // Cover the protected dry corridor as well as the shortest path.
  // They often run on opposite sides of a hollow. The pollution planner
  // traces back from extraction before it traces the starter cache.
  const dry: Vector2[] = [];
  for (const p of world.pollution.safeRoute) {
    dry.push(p);
    if (dist(p, origin) <= grid.tileSize) break;
  }
  dry.reverse();
  const road: Vector2[] = [];
  const quota = Math.floor(rules.patrols * 0.6);
  const wide = reference ?? (perimeter
    ? broadRoute(new TileGrid(perimeter.layout.tileMap), origin, exit, point, perimeter.space.margin)
    : []);
  for (const path of encounters ? [] : [wide, broadRoute(grid, origin, exit, point), dry, line]) {
    const length = path.reduce((sum, p, i) => (i ? sum + dist(path[i - 1]!, p) : 0), 0);
    if (length < 440) continue;
    const count = Math.min(quota, Math.max(1, Math.round((length - 236) / rules.roadStep)));
    const step = (length - 236) / count;
    let next = 188 + step * 0.5,
      travelled = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!,
        b = path[i]!,
        leg = dist(a, b);
      while (next <= travelled + leg && next < length - 95) {
        const t = (next - travelled) / leg;
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        next += step;
        if (dist(p, extractionPoint.position) < 117 || dist(p, origin) < 244) continue;
        if (!road.some((q) => dist(p, q) < rules.roadStep * 0.61 && hasLineOfSight(grid, p, q))) road.push(p);
      }
      travelled += leg;
    }
  }
  const focus = sites.filter((s) => s.tier !== 'safe').map((s) => s.seat.position);
  const entryRadius = 190, maxLeg = 195;
  // A starts within entryRadius and B must be within maxLeg of A. Allow
  // a pixel of round-off slack in the cheap box test, then run both exact
  // tests below. The encounter planner needs distant seats only on success.
  const openingLimit = entryRadius + maxLeg + 1;
  const available = (seats: Seat[], openingOnly = false) => {
    const eligible: (Seat & { near: number; home: number; rank: number })[] = [];
    for (const s of seats) {
      if (openingOnly && (Math.abs(s.position.x - origin.x) > openingLimit ||
          Math.abs(s.position.y - origin.y) > openingLimit)) continue;
      if (!(s.pollutionDistance >= 12)) continue;
      const home = dist(s.position, origin);
      if (home >= 104 && dist(s.position, extractionPoint.position) >= 80 &&
          sites.every((x) => dist(s.position, x.seat.position) >= 40))
        eligible.push({ ...s, near: Infinity, home, rank: mix32(seed, 'post' + s.cell) / 4294967296 });
    }
    return eligible;
  };
  const pool = available(candidates, !!encounters);
  const extra = entrySeats ? available(entrySeats, !!encounters) : [];
  const posts = encounters ? [] : pool.filter((s) => s.home >= 256 && safe.every((p) => dist(p, s.position) >= 104));
  // Preserve the entry silhouette even on a narrow initial view. The player
  // always faces east on a new trip. A blocked or off-camera spawn is
  // grounds to try another deployment, even if its later crossing is good.
  const entry = pool.concat(extra).filter(
    (s) =>
      s.home <= entryRadius &&
      s.position.x - origin.x > 0.714 * s.home &&
      hasLineOfSight(grid, origin, s.position, entryRadius),
  );
  const covered = new Set<Vector2>();
  const result: EnemySpawnData[] = [];
  const directions = Array.from(
    { length: 24 },
    (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)] as const,
  );
  const byCell = new Map(pool.concat(extra).map((p) => [p.cell, p]));
  const side = mix32(seed, 'entry-crossing') % 2 ? -1 : 1;
  const opening = { x: origin.x + rules.openingDistance, y: origin.y + side * 42 };
  for (let slot = 0; slot < rules.patrols; slot++) {
    const first = slot === 0;
    const crossing = slot > 0 && slot <= quota ? road.find((x) => !covered.has(x)) : undefined;
    const target = first ? opening : (crossing ?? focus.find((x) => !covered.has(x)));
    const ranked = (first ? entry : posts)
      .filter((s) => s.near >= rules.spacing)
      .map((s) => {
        const p = s.position;
        let cost = s.rank * 8;
        if (first) {
          cost +=
            dist(p, opening) + (entrySeats && ((s.cell % grid.cols) % 2 || Math.floor(s.cell/grid.cols) % 2) ? 40 : 0) +
            (p.x - origin.x >= Math.abs(p.y - origin.y) * 1.55 ? 0 : 255) +
            (safe.every((x) => dist(x, p) >= 68) ? 0 : 54);
        } else if (crossing) {
          cost += Math.abs(dist(p, crossing) - 67) + (hasLineOfSight(grid, crossing, p, 153) ? 0 : 152);
        } else if (target) {
          cost +=
            Math.abs(dist(p, target) - 106) +
            (hasLineOfSight(grid, target, p, 180) ? 0 : 176) -
            Math.min(310, s.near) * 0.14;
        } else cost -= s.near;
        return { s, cost };
      })
      .sort((a, b) => a.cost - b.cost);
    let pick: { a: Seat; b: Seat; cost: number } | undefined;
    // Prefer a crossing, not an enemy which walks toward the spawn. Both
    // endpoints are dry, and the whole segment stays off the starter cache.
    for (const { s, cost } of ranked) {
      if (pick && cost > pick.cost) break;
      const a = s.position,
        ta = target ?? point(s.cell);
      const desired = first
        ? ((a.y >= origin.y ? -1 : 1) * Math.PI) / 2
        : Math.atan2(ta.y - a.y, ta.x - a.x) + (s.rank > 0.5 ? 1 : -1) * (crossing ? 0.27 : 1.23);
      for (const [ux, uy] of directions) {
        const alignment = 1 - (ux * Math.cos(desired) + uy * Math.sin(desired));
        for (const length of first ? [144, 112, 176, 80, 64] : [144, 112, 176, 80]) {
          const penalty = alignment * (first ? 80 : 28) + Math.abs(length - 144) * 0.35;
          if (pick && cost + penalty >= pick.cost) continue;
          const b = byCell.get(
            s.cell + Math.round((uy * length) / 16) * 2 * grid.cols + Math.round((ux * length) / 16) * 2,
          );
          if (!b || b.near < 65 || dist(a, b.position) > maxLeg) continue;
          const q = b.position;
          if (
            clearance(origin, a, q) < (first ? 103 : 211) ||
            clearance(extractionPoint.position, a, q) < 70 ||
            safe.some((p) => clearance(p, a, q) < (first ? 43 : 86))
          )
            continue;
          let framing = 0;
          if (first) {
            // A cross behind the crowbar or the lantern can be in the
            // mathematical frustum yet never register with the player.
            const t = Math.min(1, (rules.patrolSpeed * 1.4) / dist(a, q));
            const mid = { x: a.x + (q.x - a.x) * t, y: a.y + (q.y - a.y) * t };
            const inFrame = Math.abs(mid.y - origin.y) < 0.38 * (mid.x - origin.x);
            // The furnished generation keeps a real opening across the path.
            // A diagonal heading away from the viewport is not a crossing.
            if (entrySeats) {
              if (!inFrame || !hasLineOfSight(grid, origin, mid, 190)) continue;
              // Heavy mist admits about 164 units at departure. The sentry
              // must cross *inside* the visible band, with room for its fade.
              if (rules.grade === 'severe' && dist(origin,mid) > rules.openingDistance) continue;
            }
            framing =
              Math.abs(mid.y - origin.y) * 1.62 +
              (inFrame ? 0 : 220) +
              (hasLineOfSight(grid, origin, mid, 185) ? 0 : 240) +
              Math.abs(q.x - a.x) * 1.42 +
              Math.max(0, Math.abs(q.y - origin.y) - (q.x - origin.x) * 0.58);
            if (pick && cost + penalty + framing >= pick.cost) continue;
            const approach = ((origin.x - a.x) * (q.x - a.x) + (origin.y - a.y) * (q.y - a.y)) / dist(a, q);
            if (Math.abs(approach) > dist(origin, a) * 0.45) continue;
          } else if (crossing) {
            // Patrol across this lane, keeping the guard in sight along
            // both halves of its walk. Do not simply orbit nearby loot.
            framing = clearance(crossing, a, q) * 0.67 + (hasLineOfSight(grid, crossing, q, 148) ? 0 : 43);
            if (pick && cost + penalty + framing >= pick.cost) continue;
          }
          if (!bodyPathClear(grid, a, 10, 10, q.x - a.x, q.y - a.y)) continue;
          pick = { a: s, b, cost: cost + penalty + framing };
          break;
        }
      }
    }
    if (!pick) throw new Error('No full-body patrol crossing for post ' + slot);
    const { a, b } = pick;
    const hearing = slot === rules.patrols - 1;
    result.push({
      id: hearing ? 'ENM_RWR_01' : 'ENM_INF_' + String(slot + 1).padStart(2, '0'),
      type: hearing ? 'rewriter' : 'infiltrator',
      spawn: tile(a.cell),
      facing: (Math.atan2(b.position.y - a.position.y, b.position.x - a.position.x) * 180) / Math.PI,
      patrol: { mode: 'pingpong', waypoints: [tile(a.cell), tile(b.cell)], pauseMs: rules.pauseMs },
      form: hearing
        ? (world.enemyDeployment?.rewriter ?? REWRITER_FORM)
        : (world.enemyDeployment?.infiltrator ?? INFILTRATOR_FORM),
      patrolRules: rules,
    });
    if (first && encounters) {
      const cache = sites.find(s => s.kind === 'kindling' && s.tier === 'contested')?.seat;
      if (!cache) throw Error('Missing contested supply for patrols');
      const path = (from: Vector2, to: number) => {
        const broad = broadRoute(grid, from, to, point);
        return broad.length ? broad : broadRoute(grid, from, to, point, undefined, 10);
      };
      const there = path(origin, cache.cell), onward = path(cache.position, exit);
      if (!there.length || !onward.length) throw Error('No supported route through the contested supply');
      // Restore the original lattice order for ties. Entry-only seats never
      // participate in the full watch assignment.
      return planWatches(grid, world.layout, rules, encounters, result[0]!, world.enemyDeployment?.rewriter ?? REWRITER_FORM, available(candidates), sites,
        there.concat(onward.slice(1)), there.length - 1, wide);
    }
    for (const p of posts) p.near = Math.min(p.near, clearance(p.position, a.position, b.position));
    for (const p of road)
      if (
        clearance(p, a.position, b.position) < rules.roadStep * 0.35 &&
        hasLineOfSight(grid, p, a.position, 168) &&
        hasLineOfSight(grid, p, b.position, 168)
      )
        covered.add(p);
    for (const p of focus)
      if (hasLineOfSight(grid, p, a.position, 172) || hasLineOfSight(grid, p, b.position, 155))
        covered.add(p);
    if (target) covered.add(target);
  }
  return result;
}
