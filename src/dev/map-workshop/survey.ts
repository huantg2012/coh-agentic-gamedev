import {
  createLightEaterSample,
  LIGHT_EATER_CLEAR_RADIUS,
  resolveLightEaterExtent,
  sampleLightEater,
} from '@/systems/vision-light-eater';
import { getAssimilationModulators } from '@/systems/assimilation-system';
import { discernible } from '@/systems/crystal/field-focus';
import { metresText } from '@/config/rift-distance';
import type { DistrictLink, DistrictPlace } from '@/generation/world-study/rift-districts';
import { habitatPlan, habitatPoint, type HabitatPose } from '@/generation/world-study/rift-habitats';
import { broadRoute } from '@/generation/world-study/field-patrols';
import {
  deckLong,
  deckCross,
  deckPoint,
  floorHeight,
  groundHeight,
  surfaceLayerStep,
  surfaceRay,
  strikeHeight,
  validSurfaceLayer,
  type RiftSurface,
} from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { cell, center, distance, inside, type Field } from './model';
import { draftSurface, facilities, tilePlan, type Facility } from './facilities';

export interface Issue extends Vector2 {
  name: string;
  id: string;
}
export type TracePoint = Vector2 & { layer: number };

function proximity(f: Field, p: Vector2) {
  return f.pins.some((q) => q.kind === 'cover' && Math.abs(p.x - q.x) < 22 && Math.abs(p.y - q.y) < 22);
}

/** Distinct vertices exist at the same plan coordinates on and below a bridge.
 * Sweep the whole body on each terrain cell, and use the runtime's exact
 * transition rules only in the vicinity of the approaches and rails. */
export function accessibleSpace(f: Field) {
  const { land, heights, cols, pins } = f;
  const tiles = tilePlan(f);
  const surface = draftSurface(f, tiles);
  const count = land.length,
    walk = new Uint8Array(count),
    raised = new Uint8Array(count);
  const area = new Uint8Array(count);
  const prev = new Int32Array(surface?.decks.length ? 2 * count : count).fill(-1);
  const neighbours = [-cols - 1, -cols, -cols + 1, -1, 0, 1, cols - 1, cols, cols + 1];
  const dirs = [1, -1, cols, -cols];
  let min = Infinity,
    max = -Infinity;
  for (let i = 0; i < count; i++) {
    if (!land[i]) continue;
    min = Math.min(min, heights[i]!);
    max = Math.max(max, heights[i]!);
    if (f.solids[i] || i % cols === 0 || i % cols === cols - 1) continue;
    if (neighbours.some((delta) => !land[i + delta] || surface?.blocked[i + delta])) continue;
    if (
      !surface &&
      (dirs.some((d) => Math.abs(heights[i + d]! - heights[i]!) > 5) || proximity(f, center(f, i)))
    )
      continue;
    walk[i] = 1;
    if (!surface?.decks.length) continue;
    const p = center(f, i);
    for (const d of surface.decks) {
      if (
        Math.abs(deckLong(d, p.x, p.y)) > d.halfLength + 24 ||
        Math.abs(deckCross(d, p.x, p.y)) > d.halfWidth + 24
      )
        continue;
      area[i] = 1;
      walk[i] = Number(validSurfaceLayer(surface, p, 0));
      raised[i] = Number(validSurfaceLayer(surface, p, 1));
    }
  }
  const start = cell(f, pins.find((p) => p.kind === 'spawn')!),
    exit = cell(f, pins.find((p) => p.kind === 'exit')!);
  const queue: number[] = [];
  if (walk[start]) {
    prev[start] = start;
    queue.push(start);
  }
  for (let j = 0; j < queue.length; j++) {
    const item = queue[j]!,
      i = item % count,
      layer = Number(item >= count);
    for (const delta of dirs) {
      const n = i + delta;
      if (!walk[n] && !raised[n]) continue;
      if (!area[n] && !area[i] && prev[n] !== -1) continue;
      const toLayer =
        surface && (area[i] || area[n]) ? surfaceLayerStep(surface, center(f, i), center(f, n), layer) : 0;
      if (toLayer < 0 || !(toLayer ? raised[n] : walk[n])) continue;
      const next = n + toLayer * count;
      if (prev[next] !== -1) continue;
      prev[next] = item;
      queue.push(next);
    }
  }
  const route: number[] = [],
    path: TracePoint[] = [];
  if (prev[exit] !== -1)
    for (let i = exit; ; i = prev[i]!) {
      route.push(i % count);
      path.push({ ...center(f, i % count), layer: Number(i >= count) });
      if (i === start) break;
    }
  const accessible = (p: Vector2, layer = 0) => inside(f, p) && prev[cell(f, p) + layer * count]! >= 0;
  return {
    surface,
    tiles,
    walk,
    raised,
    prev,
    path,
    route,
    accessible,
    reachable: queue.length,
    upper: queue.filter((i) => i >= count).length,
    min: min === Infinity ? 0 : min,
    max: max === -Infinity ? 0 : max,
  };
}

type Survey = ReturnType<typeof accessibleSpace>;
/** The first and last points are on the ground outside the openings.
 * Keep the local bends when the workshop translates or turns a building. */
export function habitatPassages(pose: HabitatPose) {
  return habitatPlan(pose.site).paths.map(({ name, points }, i) => ({
    name,
    way: i ? ('alternate' as const) : ('through' as const),
    points: points.map((p) => habitatPoint(pose, p)),
  }));
}

/** From the broken stern, pointing at the footprint's centre would look
 * straight into a bulkhead. Enter along the first leg of the actual path. */
export function habitatAim(pose: HabitatPose, p: Vector2) {
  const at = (q: Vector2) => q.x === p.x && q.y === p.y;
  for(const { points } of habitatPassages(pose)) {
    if(at(points[0]!)) return points[1]!;
    if(at(points[points.length-1]!)) return points[points.length-2]!;
  }
  const seat=habitatPlan(pose.site).stations.find(s=>at(habitatPoint(pose,s.at)));
  return seat ? habitatPoint(pose,seat.look) : pose;
}

function standingRoom(f: Field, check: Survey, ground: TileGrid, q: Vector2) {
  return (
    check.accessible(q) &&
    bodyHasSupport(ground, q, 10, 10) &&
    f.collision.supports(q, 10, 10) &&
    (!check.surface || validSurfaceLayer(check.surface, q, 0))
  );
}

export function facilityIssues(f: Field, check: Survey): Issue[] {
  const { surface, accessible, tiles } = check;
  if (!surface) return [];
  const list = facilities(f).filter((p) => !p.hidden);
  // Does a full keeper fit, including the approach outside each doorway?
  // Ramps are traversable only on the explicit two-layer bridge crossing.
  const ground = new TileGrid(tiles, surface);
  const upper = new TileGrid(tiles, { ...surface, ramps: new Uint8Array(surface.ramps.length) });
  const clear = (a: Vector2, b: Vector2, grid = ground) => {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    return (
      bodyDisplacementFraction(grid, a, 10, 10, dx, dy) === 1 &&
      f.collision.displacementFraction(a, 10, 10, dx, dy) === 1
    );
  };
  const issues: Issue[] = [];
  const conflict = (p: Facility, reason: string, at: Vector2 = p) =>
    issues.push({ x: at.x, y: at.y, id: p.id, name: p.name + ' · ' + reason });
  // The empty corners of a ring and the open bank of a fork are not walls.
  // Keep the original rectangular test for legacy rooms and bridges.
  const footprints = list.map((p) => ({
    p,
    parts: p.habitat ? p.blocks : [{ x: p.x, y: p.y, sizeX: p.spanX, sizeY: p.spanY }],
  }));
  for (const { p, parts } of footprints) {
    const overlap = footprints.some((q) => q.p !== p && q.parts.some((b) =>
      parts.some((a) =>
        Math.abs(a.x - b.x) * 2 < a.sizeX + b.sizeX && Math.abs(a.y - b.y) * 2 < a.sizeY + b.sizeY,
      ),
    ));
    if (overlap) {
      conflict(p, '与另一处设施重叠');
      continue;
    }
    const outside = parts.some((b) =>
      b.x - b.sizeX / 2 < 0 || b.y - b.sizeY / 2 < 0 ||
      b.x + b.sizeX / 2 > f.cols * f.unit || b.y + b.sizeY / 2 > f.rows * f.unit,
    );
    if (outside) {
      conflict(p, '超出地图边界');
      continue;
    }
    const missing = parts.some((b) => {
      for (let x = b.x - b.sizeX / 2 + f.unit / 2; x < b.x + b.sizeX / 2; x += f.unit)
        for (let y = b.y - b.sizeY / 2 + f.unit / 2; y < b.y + b.sizeY / 2; y += f.unit) {
          const i = cell(f, { x, y });
          if (!f.land[i] || f.walls[i]) return true;
        }
      return false;
    });
    if (missing) {
      conflict(p, '底部悬空或与岩体重叠');
      continue;
    }
    if (p.deck) {
      const d = p.deck;
      if (!accessible(p, 1) || !accessible(p, 0)) {
        conflict(p, '桥面或桥下无法到达');
        continue;
      }
      const start = deckPoint(d, -d.halfLength - 16),
        end = deckPoint(d, d.halfLength + 16);
      const left = deckPoint(d, 0, -d.halfWidth - 16),
        right = deckPoint(d, 0, d.halfWidth + 16);
      if (
        !accessible(start) ||
        !accessible(end) ||
        !clear(start, end, upper) ||
        !clear(left, right) ||
        surfaceLayerStep(surface, start, p, 0) !== 1 ||
        surfaceLayerStep(surface, p, end, 1) !== 0 ||
        surfaceLayerStep(surface, left, right, 0) !== 0
      )
        conflict(p, '坡道或横穿通道受阻');
    } else if (p.habitat) {
      const pose = p.habitat;
      const stands = (q: Vector2) => standingRoom(f, check, ground, q);
      for (const path of habitatPassages(pose)) {
        const obstruction = path.points.find((b, i, points) => {
          const a = points[i - 1];
          return !stands(b) || (a && (!clear(a, b) || surfaceLayerStep(surface, a, b, 0) !== 0));
        });
        if (obstruction) conflict(p, path.name + '有一段无法通行', obstruction);
      }
      for (const station of habitatPlan(pose.site).stations) {
        const q = habitatPoint(pose, station.at);
        if (!stands(q)) conflict(p, station.name + '的站位无法到达', q);
      }
    } else if (p.type === 'building') {
      const k = Math.max(p.spanX, p.spanY) / 2 + 12;
      const a = p.spanX > p.spanY ? { x: p.x - k, y: p.y } : { x: p.x, y: p.y - k };
      const b = { x: 2 * p.x - a.x, y: 2 * p.y - a.y };
      if (
        !accessible(p) ||
        !accessible(a) ||
        !accessible(b) ||
        !clear(a, b) ||
        surfaceLayerStep(surface, a, b, 0) !== 0
      )
        conflict(p, '请留出两个可通行的开口');
    }
  }
  return issues;
}

/** Retain the production itinerary when unchanged. A moved pile or closed
 * passage triggers a new body-width path; a missing anchor breaks the leg. */
export function districtSurvey(f: Field, { surface, tiles }: Survey) {
  if (!surface) return;
  const grid = new TileGrid(tiles, surface),
    pins = f.pins;
  const places: DistrictPlace[] = [];
  for (const place of surface.districts.places) {
    const pin = place.nodeId
      ? pins.find((p) => p.id === place.nodeId && (p.kind === 'fuel' || p.kind === 'loot'))
      : pins.find((p) => p.kind === (place.role === 'arrival' ? 'spawn' : 'exit'));
    if (pin) places.push({ ...place, x: pin.x, y: pin.y });
  }
  const links: DistrictLink[] = surface.districts.links.map((link) => {
    const a = places.find((p) => p.id === link.from),
      b = places.find((p) => p.id === link.to);
    if (!a || !b) return { ...link, points: [] };
    const points = link.points;
    if (
      distance(a, points[0]!) < 0.01 &&
      distance(b, points[points.length - 1]!) < 0.01 &&
      points.every(
        (p, i) =>
          !i ||
          bodyDisplacementFraction(
            grid,
            points[i - 1]!,
            10,
            10,
            p.x - points[i - 1]!.x,
            p.y - points[i - 1]!.y,
          ) === 1,
      )
    )
      return link;
    return { ...link, points: broadRoute(grid, a, cell(f, b), (i) => center(f, i), undefined, 10) };
  });
  const traces = (kind: DistrictLink['route']) => {
    const parts = links.filter((l) => l.route === kind);
    if (parts.some((l) => l.points.length < 2)) return;
    let length = 0,
      climb = 0,
      highest = -Infinity,
      lowest = Infinity;
    const profile: { length: number; height: number }[] = [];
    for (const { points } of parts)
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1]!,
          b = points[j]!,
          d = distance(a, b),
          n = Math.max(1, Math.ceil(d / f.unit));
        for (let k = profile.length ? 1 : 0; k <= n; k++) {
          const x = a.x + ((b.x - a.x) * k) / n,
            y = a.y + ((b.y - a.y) * k) / n;
          const height = groundHeight(surface, x, y);
          climb += Math.max(0, height - (profile[profile.length - 1]?.height ?? height));
          highest = Math.max(highest, height);
          lowest = Math.min(lowest, height);
          profile.push({ length: length + (d * k) / n, height });
        }
        length += d;
      }
    return { length, climb, highest, lowest, profile };
  };
  return { ...surface.districts, places, links, main: traces('main'), detour: traces('detour') };
}

export function referenceLight(p: Vector2, rangeScale: number) {
  // Compare with the fixed, fresh-run baseline used by the pressure checks,
  // independent of a player's current saves, perks, time or inventory.
  const pollution = 15,
    assimilation = 0;
  const radius = LIGHT_EATER_CLEAR_RADIUS * getAssimilationModulators(pollution, assimilation).radiusScale;
  return {
    pollution,
    assimilation,
    elapsedMs: 0,
    lampX: p.x,
    lampY: p.y,
    bodyX: p.x,
    bodyY: p.y,
    warmRadius: radius,
    perceptionRadius: radius,
    rangeScale,
  };
}
export const sightRadius = (p: Vector2, f: Field) => resolveLightEaterExtent(referenceLight(p, f.sightScale));

export function traceSight(surface: RiftSurface, a: TracePoint, b: TracePoint, scale = 1) {
  const clear = (height: number) => surfaceRay(surface, a, b, a.layer, b.layer, height, height);
  const sight = surfaceRay(surface, a, b, a.layer, b.layer);
  const diff = floorHeight(surface, b.x, b.y, b.layer) - floorHeight(surface, a.x, a.y, a.layer);
  const waist = clear(strikeHeight.waist),
    high = clear(strikeHeight.shoulder);
  const transmission = sampleLightEater(
    createLightEaterSample(),
    b.x,
    b.y,
    referenceLight(a, scale),
  ).transmission;
  return {
    sight,
    waist,
    high,
    diff,
    visible: sight && discernible(transmission),
    text: metresText(distance(a, b)) + ' · 高差 ' + (diff > 0 ? '+' : '') + metresText(diff),
  };
}

/** Try each entrance in the same order for every visit. Do not overwrite
 * the designer's spawn pin when launching a local test. */
export function approachPoint(f: Field, check: Survey, p: Facility) {
  if (p.habitat) {
    const pose = p.habitat;
    const ground = new TileGrid(check.tiles, check.surface);
    const paths = habitatPassages(pose);
    const candidates = [
      ...paths.map(({ points }) => points[0]!),
      ...paths.map(({ points }) => points[points.length - 1]!),
      ...habitatPlan(pose.site).stations.map((station) => habitatPoint(pose, station.at)),
    ];
    return candidates.find((q) => standingRoom(f, check, ground, q));
  }
  const alongX = p.spanX >= p.spanY;
  const d = Math.max(p.spanX, p.spanY) / 2;
  const candidates: Vector2[] = [];
  for (const gap of [32, 24, 16, 48])
    for (const sign of [-1, 1]) {
      const offset = sign * (d + gap);
      candidates.push(alongX ? { x: p.x + offset, y: p.y } : { x: p.x, y: p.y + offset });
    }
  if (p.deck || p.type === 'building') candidates.push({ x: p.x, y: p.y });
  return candidates.find(
    (q) =>
      check.accessible(q) &&
      f.collision.supports(q, 10, 10) &&
      (!check.surface || validSurfaceLayer(check.surface, q, 0)),
  );
}
