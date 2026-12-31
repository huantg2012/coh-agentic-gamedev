import { GAME_CONSTANTS } from '@/config/constants';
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
import { supplyRoads, type RouteParents, type SupplyRoad } from './field-watch-lanes';
import { surfaceLayerStep } from './rift-surface';

type Leg = { a: Point; b: Point };
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function gap(p: Point, { a, b }: Leg) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
function apart(l: Leg, r: Leg) {
  return Math.min(gap(l.a, r), gap(l.b, r), gap(r.a, l), gap(r.b, l));
}

function groundFrom(grid: TileGrid, seats: Uint8Array, start: number) {
  const { cols, tileSize: t } = grid;
  const point = (i: number) => ({ x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t });
  const open = new Uint8Array(seats.length), queue = [start];
  open[start] = 1;
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!, p = point(at);
    for (const next of [at - 1, at + 1, at - cols, at + cols]) {
      if (!seats[next] || open[next] || surfaceLayerStep(grid.surface!, p, point(next), 0) !== 0) continue;
      open[next] = 1;
      queue.push(next);
    }
  }
  return open;
}

// Compare several positions as the traveller approaches a bend. A post
// that disappears at either end of its walk is a poor place to observe.
function preview(grid: TileGrid, road: SupplyRoad, s: number, { a, b }: Leg) {
  const checks = [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b];
  let score = 0;
  for (const q of checks) {
    let continuous = 0, longest = 0;
    for (let step = s - 144; step <= s; step += 16) {
      const p = road.at(step), f = road.at(step + 24), d = dist(p, q);
      const forward = ((q.x - p.x) * (f.x - p.x) + (q.y - p.y) * (f.y - p.y));
      if (d < 138 && forward > dist(p, f) * d * 0.62 && hasLineOfSight(grid, p, q, 138)) {
        longest = Math.max(longest, ++continuous);
      } else continuous = 0;
    }
    if (!longest) return 0;
    score += Math.min(longest, 4);
  }
  return score;
}

/** Long legs follow the bank. In a bottleneck a pair can patrol a short
 * alcove outside the travel line, with either member on its inner edge. */
function* shapes(road: SupplyRoad, home: Point, tile: number, offset: number, short: boolean) {
  const snap = (v: number) => (Math.round((v / tile - 0.5) / 2) * 2 + 0.5) * tile;
  for (let s = short ? 144 : 180; s < road.length - 160; s += short ? 16 : 24) {
    const p = road.at(s), ahead = road.at(s + 80), length = dist(p, ahead);
    if (dist(p, home) < (short ? 232 : 360) || length < 40) continue;
    const ux = (ahead.x - p.x) / length, uy = (ahead.y - p.y) / length;
    const at = (x: number, y: number) => ({ x: snap(p.x + x * ux - y * uy), y: snap(p.y + x * uy + y * ux) });
    for (const side of [-1, 1]) {
      if (!short) {
        for (const setback of [96, 80, 64, 48]) {
          const lead = { a: at(-24, side * setback), b: at(48, side * setback) };
          const x = Math.round(-uy * side * offset / 16) * 16;
          const y = Math.round(ux * side * offset / 16) * 16;
          yield { lead, x, y, p, s, setback };
        }
        continue;
      }
      const stride = Math.round(offset / 16) * 16;
      for (const setback of [16, 32, 48, 64, 80, 96]) for (const forward of [-16, 0, 16, 32]) {
        const a = at(forward, side * setback);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const lead = { a, b: { x: a.x + dx * 48, y: a.y + dy * 48 } };
          for (const sign of offset ? [1, -1] : [1]) {
            yield { lead, x: -dy * sign * stride, y: dx * sign * stride, p, s, setback };
          }
        }
      }
    }
  }
}

function shoulderWidth(road: SupplyRoad, s: number, legs: Leg[]) {
  let width = 80;
  for (let step = s - 112; step <= s + 112; step += 8) {
    const p = road.at(step);
    for (const leg of legs) width = Math.min(width, gap(p, leg));
  }
  return width;
}

/** Select up to two remote patrols after all searches, exits, floors and
 * structures are final. Leave the admitted roster intact at a tight fork. */
export function placeSideWatches(
  layout: GeneratedRiftLayout, world: MasterWorld, rules: PatrolRules, e: EncounterRules,
  windows: readonly R100PatrolWindow[], margin: Float32Array | undefined,
  pollutionDistance: (point: Point) => number, parents: RouteParents,
  coreDistance: Float64Array,
): GeneratedRiftLayout {
  const grid = layout.walkableMask;
  if (!(grid instanceof TileGrid) || !grid.surface) return layout;
  const { surface, cols, tileSize: t } = grid;
  const plan = supplyRoads(grid, layout, margin, pollutionDistance, parents);
  if (!plan) return layout;
  const { roads, seats, afterRelease } = plan;
  const foot = (tile: TileCoord) => ({ x: (tile.col + 0.5) * t, y: (tile.row + 0.5) * t });
  const tile = (p: Point) => ({ col: Math.floor(p.x / t), row: Math.floor(p.y / t) });
  const cell = (p: Point) => Math.floor(p.y / t) * cols + Math.floor(p.x / t);
  const ground = groundFrom(grid, seats, cell(layout.spawnPoint));
  const body = new NativeBodyCollision({ ...world, surface }, layout.tileMap);
  const original = { sight: new TileGrid(world.layout.tileMap) };
  const furnished = { sight: grid };
  const occupied = layout.enemySpawns.map((actor) => ({
    a: foot(actor.spawn), b: foot(actor.patrol.waypoints[1]!), actor,
  }));
  const prizes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  const guardedRelic = layout.contaminantNodes.find((n) => n.tier === 'contested')?.position;
  const deep = prizes.filter((p) => p.tier === 'deep');
  const samples = roads.slice(0, 3).flatMap((road) =>
    Array.from({ length: Math.ceil(road.length / 32) }, (_, i) => road.at(i * 32)));
  const phases = ({ a, b }: Leg) => [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b];
  const canCall = (actor: EnemySpawnData) =>
    actor.type === 'infiltrator' && actor.form?.substrate === 'human_remnant';
  function visits(leg: Leg, points: readonly Point[]) {
    return phases(leg).filter((q) => points.some((p) => hasLineOfSight(furnished.sight, p, q, 122))).length;
  }
  // A lane is already covered when two separate reserves patrol within
  // sight. Keep the remaining guards in the interior in that case.
  const present = new Set<number>();
  for (const leg of occupied) {
    const { group, duty } = leg.actor.watch!;
    if (group >= 5 && duty !== 'listener' && visits(leg, samples) >= 2) present.add(group);
    if (present.size >= 2) return layout;
  }
  const approach = (road: SupplyRoad) => {
    const points = [];
    for (let s = 16; s < road.length; s += 16) points.push(road.at(s));
    return points;
  };
  // The shortcut should not connect both sides of a search to the
  // same alarm. Check the caller's real sight lines at both ends and
  // halfway through the walk. A witness may only call one listener.
  const shortcutCallsBothWays = occupied.some((l) => l.actor.watch!.group === 4 &&
    l.actor.watch!.duty === 'crossing' && canCall(l.actor) &&
    phases(l).some((p) => [1, 3].every((group) =>
      occupied.some((q) => q.actor.watch!.group === group &&
        phases(q).some((target) => hasLineOfSight(grid, p, target, rules.callPx))))));
  const outbound = approach(roads[0]!);
  const missing = (group: number) =>
    occupied.filter((l) => l.actor.watch!.group === group).every((l) => visits(l, outbound) < 2);
  // Two hidden posts on the same side of a choke give no warning at
  // the fork. Space them out only when the rear one crowds the cache.
  const hidden = !shortcutCallsBothWays && missing(3) && missing(4) &&
    occupied.some((a) => a.actor.watch!.group === 4 && a.actor.watch!.duty === 'crossing' &&
      occupied.some((b) => b.actor.watch!.group === 1 && apart(a, b) < rules.callPx));
  const moveShortcut = hidden || shortcutCallsBothWays;
  // Leave the entry, both prizes and rear listener untouched. Only
  // singles and pairs with room to walk abreast can change their post.
  const reserve = new Map<number, typeof occupied>();
  for (const l of occupied) {
    const w = l.actor.watch!;
    if ((w.group < 5 && w.group !== 3 && !(moveShortcut && w.group === 4)) ||
        w.duty === 'listener' || (w.formation !== 'single' && w.formation !== 'abreast')) continue;
    if (!reserve.has(w.group)) reserve.set(w.group, []);
    reserve.get(w.group)!.push(l);
  }
  const remote = Array.from(reserve.values()).map((members) => {
    let away = Infinity;
    for (const leg of members) {
      for (const p of samples) away = Math.min(away, gap(p, leg));
    }
    // A displaced crossing may face the dry fork from the far bank. Only
    // move it when multiple stages of its walk are outside the approach.
    const crossing = members[0]!.actor.watch!.group === 3;
    if (members[0]!.actor.watch!.group === 4) away = Infinity;
    if (crossing) away = visits(members[0]!, outbound) < 2 ? Infinity : 0;
    return { members, away, crossing };
  }).filter((team) => team.away > rules.spacing)
    .sort((a, b) => a.members.length - b.members.length || b.away - a.away);

  function* candidates() {
    for (const team of remote) {
      // Relieve the cluster first. Never replace the departing pair
      // with another squad on the same crowded approach.
      if (moveShortcut && team.members[0]!.actor.watch!.group > 4) continue;
      yield { ...team, paths: roads };
    }
    // A release may force a traveller onto a different bank. A crossing
    // can watch that leg if its entire walk is hidden there and the
    // alternate road separates by at least one normal patrol interval.
    const members = reserve.get(3);
    if (!members || remote.some((p) => p.crossing)) return;
    const fork = afterRelease(world.pollution.volumes);
    if (visits(members[0]!, approach(fork)) > 0) return;
    const first = roads[0]!;
    if (!first.length) return;
    const primary = Array.from({ length: Math.ceil(first.length / 24) + 1 }, (_, i) => first.at(i * 24));
    for (let s = 144; s < fork.length - 144; s += 24) {
      const p = fork.at(s);
      if (primary.every((q) => dist(p, q) > rules.spacing)) {
        yield { members, crossing: true, paths: [fork] };
        return;
      }
    }
  }

  // Both ends and the full sweep must agree with the *furnished* terrain.
  const clear = (leg: Leg) => {
    const { a, b } = leg;
    const dx = b.x - a.x, dy = b.y - a.y;
    // Keep both feet on the original reachable, dry post lattice. A
    // change to the perimeter cannot admit a new spawn in the fringe.
    return ground[cell(a)] && ground[cell(b)] &&
      Number.isFinite(coreDistance[cell(a)]) && Number.isFinite(coreDistance[cell(b)]) &&
      pollutionDistance(a) >= 12 && pollutionDistance(b) >= 12 &&
      gap(layout.spawnPoint, leg) >= 320 && gap(layout.extractionPoint.position, leg) >= e.exitGap &&
      prizes.every((n) => gap(n.position, leg) >= (n.tier === 'safe' ? 128 : n.tier === 'contested' ? rules.spacing : 62)) &&
      surfaceLayerStep(surface, a, b, 0) === 0 && surfaceLayerStep(surface, b, a, 0) === 0 &&
      bodyDisplacementFraction(original.sight, a, 10, 10, dx, dy) === 1 &&
      bodyDisplacementFraction(original.sight, b, 10, 10, -dx, -dy) === 1 &&
      bodyDisplacementFraction(grid, a, 10, 10, dx, dy) === 1 &&
      bodyDisplacementFraction(grid, b, 10, 10, -dx, -dy) === 1 &&
      body.supports(a, 10, 10) && body.supports(b, 10, 10) &&
      body.displacementFraction(a, 10, 10, dx, dy) === 1 &&
      body.displacementFraction(b, 10, 10, -dx, -dy) === 1;
  };
  const assign = (actor: EnemySpawnData, { a, b }: Leg): EnemySpawnData => {
    const spawn = tile(a);
    return {
      ...actor, spawn, facing: Math.round(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI * 1e6) / 1e6,
      watch: { ...actor.watch!, duty: 'crossing' },
      patrol: { ...actor.patrol, waypoints: [spawn, tile(b)] },
    };
  };
  const keepsStations = (actor: EnemySpawnData, leg: Leg) => {
    const affected = windows.filter((w) => gap(w.seat, leg) <= rules.sight + 8);
    if (!affected.length) return true;
    const spawn = assign(actor, leg);
    return preservesR100PatrolWindows(original, spawn, affected) &&
      preservesR100PatrolWindows(furnished, spawn, affected);
  };
  const result = new Map<string, EnemySpawnData>();
  let moved = 0;
  // Prefer the outside shoulder of a bend. The patrol moves along the
  // bank, leaving the inside open for a player who wants to pass.
  for (const { members, crossing, paths } of candidates()) {
    // Recheck after each relocation: two squads cannot both assume the
    // other one will stay behind to cover the same deep prize.
    if (deep.some((n) => members.some((l) => gap(n.position, l) <= 180) &&
        !occupied.some((other) => !members.includes(other) && [other.a, other.b].some((p) =>
          hasLineOfSight(original.sight, p, n.position, 180) && hasLineOfSight(grid, p, n.position, 180))))) continue;
    let best: { legs: Leg[]; score: number } | undefined;
    for (const [index, road] of paths.entries()) {
      if ((crossing || hidden) && index > 0) break;
      if (index === 3 && best) break;
      const nearBank = crossing && !visits(members[0]!, outbound) && !hidden;
      for (const short of nearBank ? [false, true] : [hidden]) {
        if (short && best) break;
        const offset = members.length === 2 ? e.laneOffset : 0;
        for (const { lead, x, y, p, s, setback } of shapes(road, layout.spawnPoint, t, offset, short)) {
          if (bodyDisplacementFraction(grid, p, 10, 10, lead.a.x - p.x, lead.a.y - p.y) < 1 ||
              surfaceLayerStep(surface, p, lead.a, 0) !== 0) continue;
          const legs = [lead];
          if (members.length === 2) {
            const shift = (q: Point) => ({ x: q.x + x, y: q.y + y });
            const pair = { a: shift(lead.a), b: shift(lead.b) };
            if (apart(lead, pair) < 24 || !hasLineOfSight(grid, lead.a, pair.a, 88) || !hasLineOfSight(grid, lead.b, pair.b, 88)) continue;
            legs.push(pair);
          }
          if (!legs.every(clear)) continue;
          let isolation = 360;
          for (const [i, leg] of legs.entries()) for (const other of occupied) {
            if (members.includes(other)) continue;
            const d = apart(leg, other);
            const calls = canCall(other.actor) || canCall(members[i]!.actor);
            // A retreat away from a side post should not immediately
            // enter the listener's hearing range on the other bank.
            // A return guard needs an extra body width when the new
            // patrol's call radius overlaps the relic's search area.
            const watch = other.actor.watch!;
            const coversSearch = watch.duty === 'return' && guardedRelic &&
              gap(guardedRelic, leg) <= rules.callPx + GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
            const min = watch.duty === 'listener' ? rules.hearing + rules.sight :
              watch.group === 0 ? e.entryGap : coversSearch ? rules.callPx + GAME_CONSTANTS.PLAYER.BODY_SIZE :
              calls ? rules.callPx : rules.spacing;
            isolation = Math.min(isolation, d < min ? 0 : d);
          }
          if (!isolation) continue;
          const visibility = preview(grid, road, s, lead);
          if (!visibility) continue;
          const width = short ? shoulderWidth(road, s, legs) : 0;
          if (short && width < 24) continue;
          // Favour an early first post to leave room for the second
          // and let the traveller step around either patrol.
          const stagger = hidden && crossing ? s * 0.32 : 0;
          const score = visibility * 8 + width * 0.9 - stagger - (isolation < rules.callPx ? 200 : 0) +
            (isolation - rules.callPx) / 5 - Math.abs(setback - 64) + (index ? 0 : 18);
          if ((!best || score > best.score) &&
              members.every((m, i) => keepsStations(m.actor, legs[i]!))) best = { legs, score };
        }
      }
    }
    if (!best) continue;
    for (const [i, patrol] of members.entries()) {
      const { a, b } = best.legs[i]!, { actor } = patrol;
      patrol.a = a;
      patrol.b = b;
      result.set(actor.id, assign(actor, { a, b }));
    }
    if (++moved >= 2) break;
  }
  return result.size ? { ...layout, enemySpawns: layout.enemySpawns.map((e) => result.get(e.id) ?? e) } : layout;
}
