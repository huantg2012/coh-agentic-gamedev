/** Walk-in shelters, crossings and cover. Each placement is anchored to an
 * actual destination or route. Never put a wall across an accepted patrol,
 * interaction or district path. Coordinates here are multiples of one tile. */
import type { Vector2 } from '@/types/game-types';
import { TileType } from '@/types/game-types';
import { TileGrid } from '@/systems/tile-grid';
import { bodyHasSupport } from '@/systems/ai/physical-grid';
import type { R100PatrolWindow } from './r100-patrol-windows';
import type { GeneratedRiftLayout } from '@/generation/types';
import { connectHabitat, siteHabitat } from './rift-habitat-siting';
import {
  buildDistrictPlan,
  type DistrictPlan,
  type DistrictPlace,
  type RiftDistrictPolicy,
} from './rift-districts';
import { broadRoute } from './field-patrols';
import type { RiftReliefPolicy } from './rift-relief';
import {
  deckCross,
  deckLong,
  deckPoint,
  lintelThickness,
  type RiftBlock,
  type RiftDeck,
} from './rift-surface';

type Axis = RiftDeck['axis'];
type Rect = { x: number; y: number; sizeX: number; sizeY: number };
const snap = (v: number) => Math.round(v / 8) * 8;
const box = (x: number, y: number, sizeX: number, sizeY: number): Rect => ({ x, y, sizeX, sizeY });
const overlap = (a: Rect, b: Rect, pad: number) =>
  Math.abs(a.x - b.x) * 2 < a.sizeX + b.sizeX + pad * 2 &&
  Math.abs(a.y - b.y) * 2 < a.sizeY + b.sizeY + pad * 2;
const rect = (origin: Vector2, axis: Axis, along: number, cross: number, length: number, width: number) =>
  axis === 'x'
    ? box(origin.x + along, origin.y + cross, length, width)
    : box(origin.x + cross, origin.y + along, width, length);
const axes: Axis[] = ['x', 'y'];

/** A clear interaction circle can still be stranded behind cover at the
 * mouth of a narrow inlet. Keep one ground approach to every occupied
 * cell, sharing the parent tree and reserving each common trunk once.
 * Cardinal neighbours with full support sweep only their two footprints. */
function reserveApproaches(
  layout: GeneratedRiftLayout,
  goals: readonly Vector2[],
  reserve: (p: Vector2) => void,
  grid = new TileGrid(layout.tileMap),
) {
  const { cols, rows, tileSize } = grid;
  const index = (p: Vector2) => {
    const x = Math.floor(p.x / tileSize),
      y = Math.floor(p.y / tileSize);
    if (!(x >= 0 && x < cols && y >= 0 && y < rows)) throw Error('Facility approach outside terrain');
    return y * cols + x;
  };
  const centre = (cell: number) => ({
    x: ((cell % cols) + 0.5) * tileSize,
    y: (Math.floor(cell / cols) + 0.5) * tileSize,
  });
  const start = index(layout.spawnPoint),
    parent = new Int32Array(cols * rows).fill(-1);
  const queue = [start];
  if (!bodyHasSupport(grid, layout.spawnPoint, 10, 10)) throw Error('Unsupported facility approach origin');
  parent[start] = start;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!;
    for (const next of [cell + 1, cell - 1, cell + cols, cell - cols]) {
      if (parent[next] !== -1) continue;
      if (!bodyHasSupport(grid, centre(next), 10, 10)) {
        parent[next] = -2;
        continue;
      }
      parent[next] = cell;
      queue.push(next);
    }
  }
  if (goals.some((p) => parent[index(p)]! < 0)) return false;
  const kept = new Uint8Array(parent.length);
  kept[start] = 1;
  for (const p of goals) {
    let cell = index(p);
    while (!kept[cell]) {
      kept[cell] = 1;
      reserve(centre(cell));
      cell = parent[cell]!;
    }
  }
  return true;
}

/** Integral image lets candidate frames and swept route reservations be
 * checked in constant time without a second search over the entire level. */
function summedArea(cols: number, rows: number, mask: Uint8Array) {
  const stride = cols + 1,
    data = new Uint32Array((rows + 1) * stride);
  for (let row = 0; row < rows; row++) {
    let total = 0;
    for (let col = 0; col < cols; col++) {
      total += mask[row * cols + col]!;
      const i = (row + 1) * stride + col + 1;
      data[i] = data[i - stride]! + total;
    }
  }
  return (r: Rect, pad = 0) => {
    const x0 = Math.floor((r.x - r.sizeX / 2 - pad) / 8),
      x1 = Math.ceil((r.x + r.sizeX / 2 + pad) / 8);
    const y0 = Math.floor((r.y - r.sizeY / 2 - pad) / 8),
      y1 = Math.ceil((r.y + r.sizeY / 2 + pad) / 8);
    if (x0 < 0 || y0 < 0 || x1 > cols || y1 > rows) return Infinity;
    return (
      data[y1 * stride + x1]! - data[y0 * stride + x1]! - data[y1 * stride + x0]! + data[y0 * stride + x0]!
    );
  };
}

/** The showroom samples these same dimensions on flat ground. Keep placement
 * scoring and clearance tests in the actual planner. */
export function facilityParts(policy: RiftReliefPolicy, archetype: DistrictPlan['archetype']) {
  const crossing = (x: number, y: number, axis: Axis): RiftDeck => ({
    x,
    y,
    axis,
    halfLength: 144,
    span: 48,
    halfWidth: 32,
    rise: 46,
    thickness: 5,
    name: policy.deckName,
  });
  const walls = (centre: Vector2, axis: Axis, id: string, gap: number, length: number) => {
    const parts: RiftBlock[] = [];
    const add = (along: number, cross: number, len: number, height: number, kind: RiftBlock['kind']) =>
      parts.push({ ...rect(centre, axis, along, cross, len, 16), height, bottom: 0, kind, place: id });
    add(0, -gap, length, policy.wallHeight, 'wall');
    add(0, gap, length - 48, policy.coverHeight, 'cover');
    for (const end of [-1, 1]) add(end * (length / 2 - 12), gap, 24, policy.wallHeight, 'post');
    return parts;
  };
  const roof = (centre: Vector2, axis: Axis, id: string, width: number, length: number): RiftBlock => ({
    ...rect(centre, axis, 0, 0, length, width),
    height: lintelThickness,
    bottom: policy.wallHeight,
    kind: 'roof',
    place: id,
  });

  const supply = (p: Rect, place: string): RiftBlock => ({
    ...p,
    height: policy.coverHeight,
    bottom: 0,
    kind: 'supply',
    place,
  });
  return { crossing, walls, roof, supply, wallLength: archetype === 'grove' ? 96 : 112 };
}

function pollutionAnchors(layout: GeneratedRiftLayout) {
  return [
    ...layout.contaminationPins.paintFloors.map((p) => ({
      x: (p.floorCol + 0.5) * 32,
      y: (p.floorRow + 0.5) * 32,
    })),
    ...layout.contaminationPins.corridorAabbs.map((p) => ({
      x: (p.coreCol + 0.5) * 32,
      y: (p.coreRow + 0.5) * 32,
    })),
  ];
}

function marker(cols: number, rows: number, reserved: Uint8Array) {
  return (p: Vector2, radius: number, target = reserved) => {
    const x1 = Math.max(0, Math.floor((p.x - radius) / 8)),
      x2 = Math.min(cols, Math.ceil((p.x + radius) / 8));
    for (
      let j = Math.max(0, Math.floor((p.y - radius) / 8));
      j < Math.min(rows, Math.ceil((p.y + radius) / 8));
      j++
    )
      target.fill(1, j * cols + x1, j * cols + x2);
  };
}

/** Compute the footprint after the real supply seats are known, before
 * enemies choose their first patrol. No change to the rolled loot or grade. */
export function reserveLandmark(layout: GeneratedRiftLayout, policy: RiftDistrictPolicy, seed: number) {
  const { cols, rows, tiles } = layout.tileMap;
  const occupied = new Uint8Array(rows * cols);
  const keep = marker(cols, rows, occupied);
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  const anchors = pollutionAnchors(layout);
  keep(layout.spawnPoint, 150);
  keep(layout.extractionPoint.position, 62);
  for (const node of nodes) keep(node.position, node.tier === 'safe' ? 46 : 20);
  for (const p of anchors) keep(p, 22);
  const plan = buildDistrictPlan(policy, layout, seed);
  const floor = summedArea(
    cols,
    rows,
    Uint8Array.from(tiles.flat(), (t) => Number(t !== TileType.FLOOR)),
  );
  const goals = [...nodes.map((n) => n.position), ...anchors, layout.extractionPoint.position];
  const site = siteHabitat(layout, plan, floor, summedArea(cols, rows, occupied), (test, doors) =>
    reserveApproaches(layout, [...goals, ...doors], () => {}, test),
  );
  connectHabitat(plan, site.grid);
  return { plan, ...site };
}

export type Landmark = ReturnType<typeof reserveLandmark>;

export function planFacilities(
  layout: GeneratedRiftLayout,
  plan: DistrictPlan,
  policy: RiftReliefPolicy,
  margin: Float32Array,
  stations: readonly R100PatrolWindow[],
  sightPercent = 100,
  landmarkSite?: Landmark,
) {
  const { crossing, walls, roof, supply, wallLength } = facilityParts(policy, plan.archetype);
  const { cols, rows, tiles } = layout.tileMap;
  const land = new Uint8Array(rows * cols),
    reserved = new Uint8Array(rows * cols),
    objects = new Uint8Array(rows * cols);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      land[y * cols + x] = Number(tiles[y]![x] !== TileType.FLOOR || margin[y * cols + x]! < 10);
  const mark = marker(cols, rows, reserved);
  const keep = (p: Vector2, r: number) => {
    mark(p, r);
    mark(p, r, objects);
  };
  const route = (points: Vector2[], radius: number) => {
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1]!,
        b = points[j]!,
        n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
      for (let k = 0; k <= n; k++)
        mark({ x: a.x + ((b.x - a.x) * k) / (n || 1), y: a.y + ((b.y - a.y) * k) / (n || 1) }, radius);
    }
  };
  const toPoint = ({ col, row }: { col: number; row: number }) => ({
    x: (col + 0.5) * 8,
    y: (row + 0.5) * 8,
  });
  keep(layout.spawnPoint, 118);
  keep(layout.extractionPoint.position, 62);
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  for (const site of nodes) keep(site.position, site.tier === 'safe' ? 46 : 23);
  for (const { id, seat } of stations) {
    const node = nodes.find((n) => n.id === id);
    keep(seat, 14);
    if (node) route([seat, node.position], 12);
  }
  for (const e of layout.enemySpawns) {
    route([e.spawn, ...e.patrol.waypoints].map(toPoint), 18);
    keep(toPoint(e.spawn), 22);
  }
  // Keep both the initial view and the first sideward movement in frame.
  // A roof can contain a guarded resource but must not mask the sentry.
  const first = layout.enemySpawns[0];
  if (first) {
    route([layout.spawnPoint, toPoint(first.spawn)], 8);
    const [a, b] = first.patrol.waypoints.map(toPoint);
    if (a && b && first.patrolRules) {
      const t = Math.min(1, (1.4 * first.patrolRules.patrolSpeed) / Math.hypot(a.x - b.x, a.y - b.y));
      route([layout.spawnPoint, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }], 8);
    }
  }
  // Preserve the wide walking line used for encounter placement as well as
  // the single-body resource forks. A gate can still open onto this lane.
  const entry = layout.spawnPoint,
    end = layout.extractionPoint.position;
  const exitIndex = Math.floor(end.y / 8) * cols + Math.floor(end.x / 8);
  const walkway = (grid: TileGrid) =>
    broadRoute(
      grid,
      entry,
      exitIndex,
      (i) => toPoint({ col: i % cols, row: Math.floor(i / cols) }),
      margin,
      22,
      42,
    );
  // The living volume extends through its envelope, but its core must
  // remain accessible. In particular a ramp cannot bury the striking point.
  const anchors = pollutionAnchors(layout);
  for (const p of anchors) keep(p, 22);
  const goals = [
    ...nodes.map((n) => n.position),
    ...stations.map((w) => w.seat),
    ...layout.enemySpawns.map((e) => toPoint(e.spawn)),
    ...anchors,
  ];
  const frames: Rect[] = [],
    structures: RiftBlock[] = [],
    decks: RiftDeck[] = [];
  const sheltered = new Set<string>();
  const reserve = (p: Vector2) => mark(p, 12);
  const terrain = summedArea(cols, rows, land);
  let grid: TileGrid;
  if (policy.siteRule === 3) {
    if (!landmarkSite) throw Error('巡逻布置前缺少地域建筑用地。');
    const site = landmarkSite;
    grid = site.grid;
    if (!reserveApproaches(layout, [...goals, end, ...site.landings], reserve, grid))
      throw Error('地区建筑挡住了巡逻或物资操作位。');
    structures.push(...site.blocks);
    frames.push(site.frame, ...site.landings.map((p) => box(p.x, p.y, 40, 40)));
    for (const n of nodes)
      if (overlap(site.frame, box(n.position.x, n.position.y, 1, 1), 0)) sheltered.add(n.id);
  } else {
    grid = new TileGrid(layout.tileMap);
    if (!reserveApproaches(layout, goals, reserve, grid)) throw Error('Unreachable facility approach');
  }
  route(walkway(grid), 22);
  for (const link of plan.links) route(link.points, 16);
  const busy = summedArea(cols, rows, reserved),
    occupied = summedArea(cols, rows, objects);
  const clear = (r: Rect, extra = 8) => !terrain(r, extra) && !frames.some((f) => overlap(f, r, extra));
  const place = (role: DistrictPlace['role']) => plan.places.find((p) => p.role === role)!;
  const cache = place('cache'),
    landmark = place('landmark'),
    depth = place('depth');
  const dist = (p: Vector2, q: Vector2) => Math.hypot(p.x - q.x, p.y - q.y);

  // Prefer a usable observation point to an isolated open patch. Evaluate
  // both ways through the ramps; never make the overpass mandatory. This
  // estimate only ranks candidates. Final eye rays include the finished land.
  const posts = layout.enemySpawns.map((e) => toPoint(e.spawn));
  const joins = plan.links.map((link) => ({
    a: link.points[0]!,
    b: link.points[link.points.length - 1]!,
    weight: link.route === 'main' ? 1 : 0.72,
  }));
  const crossings = new Uint8Array(cols * rows);
  for (const link of plan.links)
    for (let i = 1; i < link.points.length; i++) {
      const a = link.points[i - 1]!,
        b = link.points[i]!,
        n = Math.ceil(dist(a, b) / 8);
      for (let j = 0; j <= n; j++) {
        const x = Math.floor((a.x + ((b.x - a.x) * j) / n) / 8),
          y = Math.floor((a.y + ((b.y - a.y) * j) / n) / 8);
        crossings[y * cols + x] = 1;
      }
    }
  const crossed = summedArea(cols, rows, crossings);
  const rankBridge = (d: RiftDeck) => {
    const start = deckPoint(d, -160),
      end = deckPoint(d, 160);
    let added = Infinity;
    for (const { a, b, weight } of joins) {
      const length = Math.min(dist(a, start) + dist(b, end), dist(a, end) + dist(b, start)) + 320;
      added = Math.min(added, (length - dist(a, b)) / weight);
    }
    let overlook = 0;
    const reach = Math.max(96, 2.12 * sightPercent);
    for (const p of posts) {
      const distance = dist(p, d);
      if (distance > reach || distance < 64) continue;
      const n = Math.ceil(distance / 8);
      let open = true;
      for (let i = 1; i < n; i++) {
        const col = Math.floor((d.x + ((p.x - d.x) * i) / n) / 8),
          row = Math.floor((d.y + ((p.y - d.y) * i) / n) / 8);
        if (tiles[row]![col] !== TileType.FLOOR) {
          open = false;
          break;
        }
      }
      if (!open) continue;
      const blocks = Math.abs(deckLong(d, p.x, p.y)) > Math.abs(deckCross(d, p.x, p.y)) * 1.6;
      overlook = Math.max(overlook, (blocks ? 280 : 100) * (1.15 - (0.35 * distance) / reach));
    }
    const lower = crossed(rect(d, d.axis, 0, 0, 32, 48));
    return added * 1.3 - overlook - Math.min(1, lower / 5) * 380;
  };

  // The transverse path remains on the ground; the ends admit two 20-wide
  // bodies. A complete landing is needed at BOTH ends for AI to turn around.
  let best: RiftDeck | undefined,
    score = Infinity;
  for (const axis of axes)
    for (let y = 64; y < rows * 8 - 64; y += 16)
      for (let x = 64; x < cols * 8 - 64; x += 16) {
        const d = crossing(x, y, axis);
        const envelope = rect(d, axis, 0, 0, 384, 112);
        if (frames.some((f) => overlap(f, envelope, 8))) continue;
        if (terrain(envelope) || occupied(rect(d, axis, 0, 0, 320, 80))) continue;
        if (busy(rect(d, axis, -96, 0, 96, 64)) || busy(rect(d, axis, 96, 0, 96, 64))) continue;
        const cross = rect(d, axis, 0, 0, 48, 144);
        if (terrain(cross) || frames.some((f) => overlap(f, cross, 8))) continue;
        const access = Math.min(1, busy(cross) / 25);
        const focus = dist(d, cache) * 0.63 + dist(d, landmark) * 0.25 + dist(d, depth) * 0.12;
        const cost =
          (policy.siteRule ? 0.38 * focus + rankBridge(d) - 120 * access : focus - 195 * access) +
          (axis === 'y' && plan.archetype === 'ridge' ? 60 : 0);
        if (cost < score) {
          score = cost;
          best = d;
        }
      }
  if (best) {
    decks.push(best);
    frames.push(rect(best, best.axis, 0, 0, 368, 104));
    // A roof may not cut off the transverse entrance.
    for (const side of [-1, 1]) {
      const p = deckPoint(best, 0, side * 52);
      frames.push(rect(p, best.axis, 0, 0, 64, 48));
    }
  }

  if (policy.siteRule !== 3) {
    // Reconstruct the paired portals and low sill only for historical departures.
    // Two open ends and a low window. The roof spans the room, never its
    // approach. Try to shelter a cache; if a patrol crosses at an angle, turn
    // the building or move it just off the shortest route instead.
    const shelter = (target: DistrictPlace, range: number) => {
      let pieces: RiftBlock[] | undefined,
        frame: Rect | undefined,
        bestScore = Infinity;
      for (const axis of axes)
        for (let iy = -range; iy <= range; iy++)
          for (let ix = -range; ix <= range; ix++) {
            const centre = { x: snap(target.x) + ix * 16, y: snap(target.y) + iy * 16 };
            const bounds = rect(centre, axis, 0, 0, 176, 112);
            if (!clear(bounds, 12)) continue;
            const length = wallLength;
            const cost = dist(target, centre) + (axis === 'y' && plan.archetype === 'ridge' ? 12 : 0);
            if (cost >= bestScore) continue;
            const parts = walls(centre, axis, target.id, 40, length);
            if (parts.some((part) => busy(part))) continue;
            // Entry/exit clearance, including both turn-in pads, is required.
            if (terrain(rect(centre, axis, 0, 0, length + 64, 48))) continue;
            parts.push(roof(centre, axis, target.id, 96, length + 16));
            pieces = parts;
            frame = bounds;
            bestScore = cost;
          }
      if (!pieces || !frame) return false;
      structures.push(...pieces);
      frames.push(frame);
      return true;
    };
    const destinations = [landmark, depth, cache];
    const halls = new Set<string>();
    if (policy.siteRule === 2) {
      const floor = summedArea(
        cols,
        rows,
        Uint8Array.from(tiles.flat(), (t) => Number(t !== TileType.FLOOR)),
      );
      const fuel = new Set(layout.kindlingNodes.map((n) => n.id));
      const shelves = nodes
        .filter((n) => n.tier !== 'safe')
        .sort((a, b) => {
          const rank = (id: string) =>
            id === cache.nodeId ? 0 : id === landmark.nodeId ? 1 : id === depth.nodeId ? 2 : 3;
          return rank(a.id) - rank(b.id);
        });
      for (const node of shelves) {
        const place = destinations.find((p) => p.nodeId === node.id);
        if (halls.size >= 3) break;
        // Keep one shelter available for a named destination. A second
        // store should house different cargo, not repeat the first stop.
        if (!place && (halls.size >= 2 || [...sheltered].some((id) => fuel.has(id) === fuel.has(node.id))))
          continue;
        const id = place?.id ?? node.id;
        let hall: { parts: RiftBlock[]; bounds: Rect; weight: number } | undefined;
        for (const gap of [40, 48, 56])
          for (const axis of axes) {
            const length = Math.max(gap * 2 + 16, wallLength);
            for (let a = -length / 2; a <= length / 2; a += 8)
              for (let c = -16; c <= 16; c += 8) {
                const centre = rect({ x: snap(node.position.x), y: snap(node.position.y) }, axis, a, c, 0, 0);
                const weight = dist(centre, node.position) + 2 * (gap - 40);
                if (hall && weight >= hall.weight) continue;
                const roofLength = length + (Math.abs(a) === length / 2 ? 32 : 16);
                const bounds = rect(centre, axis, 0, 0, roofLength + 48, 2 * gap + 16);
                if (
                  frames.some((r) => overlap(r, bounds, 8)) ||
                  floor(rect(centre, axis, 0, 0, roofLength, 2 * gap + 16))
                )
                  continue;
                if (terrain(rect(centre, axis, 0, 0, roofLength + 48, 40))) continue;
                // An open porch can clear an oblique path into an existing
                // supply. Both wall variants keep the long sight wall, low sill,
                // two posts and the same usable through lane under the eaves.
                let parts = walls(centre, axis, id, gap, length);
                if (parts.some((part) => busy(part))) parts = walls(centre, axis, id, gap, length - 32);
                if (parts.some((part) => busy(part))) continue;
                parts.push(roof(centre, axis, id, 2 * gap + 16, roofLength));
                hall = { parts, bounds, weight };
              }
          }
        if (hall) {
          halls.add(id);
          sheltered.add(node.id);
          structures.push(...hall.parts);
          frames.push(hall.bounds);
        }
      }
    }
    let remaining = 3 - halls.size;
    for (const target of destinations)
      if (remaining && !halls.has(target.id) && shelter(target, 11)) remaining--;
    // A crowded cluster may have no usable room within 176 units of its
    // centre. Seek a nearby approach with the same two clear openings.
    if (!structures.length) destinations.some((target) => shelter(target, 36));
  }

  // A broken line of low cover near real supplies, never a random fill pass.
  for (const site of nodes) {
    if (site.tier === 'safe' || sheltered.has(site.id)) continue;
    const x = snap(site.position.x),
      y = snap(site.position.y);
    for (const side of [-1, 1]) {
      let placed = false;
      for (const axis of axes) {
        const p = rect({ x, y }, axis, 0, side * 56, 48, 16);
        if (busy(p) || !clear(p, 16)) continue;
        structures.push(supply(p, site.id));
        frames.push(p);
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  return { decks, structures };
}
