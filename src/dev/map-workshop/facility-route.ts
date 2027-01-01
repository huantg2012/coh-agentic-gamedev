import { deckPoint, floorHeight, surfaceLayerStep } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { cell, center, distance, inside, type Field } from './model';
import { facilities, type Facility } from './facilities';
import { habitatPassages, type TracePoint } from './survey';
import type { Inspection } from './terrain';

export interface FacilityRoute {
  route: 'main' | 'detour';
  way: 'over' | 'under' | 'through' | 'alternate';
  /** Arc length from the start to a bend unique to the chosen branch.
   * Another leg can revisit the same XY much earlier or later. */
  passage?: { name: string; walked: number };
  baseline: number;
  length: number;
  climb: number;
  points: TracePoint[];
}

type Way = FacilityRoute['way'];
const cache = new WeakMap<Inspection, Map<string, FacilityRoute[]>>();

// An inspection owns a single generation of terrain, anchors and obstacles.
// Camera moves and panel refreshes reuse the finished lines. The temporary
// entrance trees are released as soon as the selected comparison is solved.
export function facilityRoutes(f: Field, c: Inspection, p: Facility): FacilityRoute[] {
  if (!c.surface || !c.districts || p.hidden || p.type === 'supply' || c.issues.some((q) => q.id === p.id))
    return [];
  // The editor can retain a selection while replacing the draft.
  const current = facilities(f).find((q) => q.id === p.id);
  if (!current || current.hidden || current.turns !== p.turns || current.x !== p.x || current.y !== p.y)
    return [];
  const results = cache.get(c) ?? new Map<string, FacilityRoute[]>();
  cache.set(c, results);
  const key = [p.id, p.x, p.y, p.turns].join('/');
  const found = results.get(key);
  if (found) return found;
  const routes = solve(f, c, current);
  results.set(key, routes);
  return routes;
}

function solve(f: Field, c: Inspection, p: Facility) {
  const s = c.surface!,
    plan = c.districts!,
    d = p.deck;
  const { unit, cols } = f;
  const lane = new TileGrid(c.tiles, s);
  // Only the explicit uphill crossing may ignore the ground-only ramp mask.
  // Cover, cliffs, painted voids and the original rock solids still apply.
  const upper = d && new TileGrid(c.tiles, { ...s, ramps: new Uint8Array(s.ramps.length) });
  const usable = c.walk.slice();
  const neighbours = [1, -1, cols, -cols];
  const queue = new Int32Array(usable.length),
    prev = new Int32Array(usable.length);
  for (let i = 0; i < usable.length; i++) {
    if (!f.walls[i] && !s.ramps[i]) continue;
    // A body centred on the 8-unit grid touches exactly these nine cells.
    for (let j = i - cols; j <= i + cols; j += cols) usable[j - 1] = usable[j] = usable[j + 1] = 0;
  }

  const clear = (a: Vector2, b: Vector2, grid = lane) => {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    return (
      (!dx && !dy) ||
      (bodyDisplacementFraction(grid, a, 10, 10, dx, dy) === 1 &&
        f.collision.displacementFraction(a, 10, 10, dx, dy) === 1)
    );
  };
  const ground = (a: Vector2, b: Vector2) => clear(a, b) && surfaceLayerStep(s, a, b, 0) === 0;
  const trees = new Map<string, Map<string, Vector2[]>>();
  function approaches(portal: Vector2) {
    // Branches can share an entrance or even both portals, as in the kiln.
    const key = portal.x + '/' + portal.y;
    const cached = trees.get(key);
    if (cached) return cached;
    const paths = new Map<string, Vector2[]>();
    trees.set(key, paths);
    const root = cell(f, portal);
    if (!inside(f, portal) || !usable[root]) return paths;
    // One four-neighbour flood from an entrance supplies every itinerary.
    // Adjacent body footprints overlap and contain the cardinal sweep.
    prev.fill(-1);
    queue[0] = root;
    prev[root] = root;
    let end = 1;
    for (let head = 0; head < end; head++) {
      const i = queue[head]!;
      for (const delta of neighbours) {
        const next = i + delta;
        if (!usable[next] || prev[next] !== -1) continue;
        prev[next] = i;
        queue[end++] = next;
      }
    }
    for (const anchor of plan.places) {
      if (!inside(f, anchor)) continue;
      const start = cell(f, anchor);
      if (prev[start] === -1) continue;
      const raw: Vector2[] = [anchor];
      for (let i = start; i !== root; i = prev[i]!) raw.push(center(f, i));
      raw.push(center(f, root), portal);
      // Collapse the stair steps, bounding each sweep so a long diagonal
      // never scans the entire map. Keep exact portal and anchor coordinates.
      const path: Vector2[] = [anchor];
      for (let i = 0; i < raw.length - 1; ) {
        let j = Math.min(i + 28, raw.length - 1);
        while (j > i && !ground(raw[i]!, raw[j]!)) j = i + Math.floor((j - i) / 2);
        if (i === j) break;
        i = j;
        path.push(raw[i]!);
      }
      if (path[path.length - 1] === portal) paths.set(anchor.id, path);
    }
    return paths;
  }

  function trace(path: Vector2[], way: Way) {
    const points: TracePoint[] = [{ x: path[0]!.x, y: path[0]!.y, layer: 0 }];
    let length = 0,
      climb = 0,
      layer = 0;
    let height = floorHeight(s, path[0]!.x, path[0]!.y);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!,
        b = path[i]!,
        span = distance(a, b);
      if (!span) continue;
      if (!clear(a, b, way === 'over' ? upper : lane)) return;
      const steps = Math.ceil(span / unit);
      for (let j = 1; j <= steps; j++) {
        const x = a.x + ((b.x - a.x) * j) / steps,
          y = a.y + ((b.y - a.y) * j) / steps;
        const q = { x, y, layer: 0 };
        layer = surfaceLayerStep(s, points[points.length - 1]!, q, layer);
        if (layer < 0 || (layer && way !== 'over')) return;
        q.layer = layer;
        const level = floorHeight(s, x, y, layer);
        climb += Math.max(0, level - height);
        height = level;
        points.push(q);
      }
      if (layer && b !== p) return;
      if (b === p && layer !== Number(way === 'over')) return;
      length += span;
    }
    if (layer) return;
    return { length, climb, points };
  }

  const results: FacilityRoute[] = [];
  function compare(way: Way, passage: Vector2[], name?: string) {
    const crossingLayer = Number(way === 'over');
    if (!passage.every((q) => c.accessible(q, q === p ? crossingLayer : 0))) return;
    const first = approaches(passage[0]!),
      last = approaches(passage[passage.length - 1]!);
    const bends = passage.slice(1, -1);
    const focus = passage[Math.floor(passage.length / 2)]!;
    for (const route of ['main', 'detour'] as const) {
      const base = plan[route];
      if (!base) continue;
      const links = plan.links.filter((q) => q.route === route);
      const legs: Vector2[][] = [];
      for (const [i, l] of links.entries()) {
        const from = plan.places.find((q) => q.id === l.from),
          to = plan.places.find((q) => q.id === l.to);
        if (
          !from ||
          !to ||
          !c.accessible(from) ||
          !c.accessible(to) ||
          l.points.length < 2 ||
          (i && l.from !== links[i - 1]!.to)
        )
          break;
        const leg = [from, ...l.points.slice(1, -1), to];
        if (!leg.every((q, j) => !j || ground(leg[j - 1]!, q))) break;
        legs.push(leg);
      }
      if (legs.length !== links.length) continue;
      let best: FacilityRoute | undefined;
      for (const [i, l] of links.entries()) {
        for (const [start, end, middle] of [
          [first, last, bends],
          [last, first, bends.slice().reverse()],
        ] as const) {
          const enter = start.get(l.from),
            leave = end.get(l.to);
          if (!enter || !leave) continue;
          const through = [...enter, ...middle, ...leave.slice().reverse()];
          const path = legs.flatMap((leg, k) => (k === i ? through : leg));
          let length = 0,
            walked = 0;
          for (let j = 1; j < path.length; j++) {
            length += distance(path[j - 1]!, path[j]!);
            if (path[j] === focus) walked = length;
          }
          if (best && length >= best.length) continue;
          const value = trace(path, way);
          if (!value) continue;
          best = { route, way, baseline: base.length, ...value };
          if (name) best.passage = { name, walked };
        }
      }
      if (best) results.push(best);
    }
  }
  if (d) {
    compare('over', [deckPoint(d, -d.halfLength - 16), p, deckPoint(d, d.halfLength + 16)]);
    compare('under', [deckPoint(d, 0, -d.halfWidth - 16), p, deckPoint(d, 0, d.halfWidth + 16)]);
  } else if (p.habitat) {
    for (const path of habitatPassages(p.habitat)) compare(path.way, path.points, path.name);
  } else {
    const portal = (sign: number) =>
      p.spanX > p.spanY
        ? { x: p.x + sign * (p.spanX / 2 + 12), y: p.y }
        : { x: p.x, y: p.y + sign * (p.spanY / 2 + 12) };
    compare('through', [portal(-1), p, portal(1)]);
  }
  return results;
}
