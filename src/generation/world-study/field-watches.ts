/** A watch is a set of real ping-pong legs on an admitted map. Nobody waits
 * offstage for an encounter trigger. After deployment the ordinary sight,
 * noise, movement and alert rules own every actor (including the rear one). */
import type { GeneratedRiftLayout } from '../types';
import type { EncounterRules, PatrolRules } from './field-pressure';
import type { TileGrid } from '@/systems/tile-grid';
import type { Vector2 as Point, TileCoord } from '@/types/game-types';
import type { EnemySpawnData, KindlingTier } from '@/types/map-types';
import { bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';

type Watch = NonNullable<EnemySpawnData['watch']>;
type Leg = { a: Point; b: Point };
interface Place {
  cell: number;
  position: Point;
  rank: number;
  home: number;
}
interface Site {
  kind: 'kindling' | 'contaminant';
  tier: KindlingTier;
  seat: { position: Point; pollutionDistance: number };
}
const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const bearing = (p: Point, q: Point) => Math.atan2(q.y - p.y, q.x - p.x);
function gap(p: Point, { a, b }: Leg) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
  return Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t);
}
function roadSamples(points: Point[]) {
  const samples: { p: Point; yaw: number }[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!,
      n = Math.ceil(distance(a, b) / 24);
    for (let j = 0; j < n; j++)
      samples.push({
        p: { x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n },
        yaw: bearing(a, b),
      });
  }
  return samples;
}

export function planWatches(
  grid: TileGrid,
  layout: GeneratedRiftLayout,
  rules: PatrolRules,
  e: EncounterRules,
  sentry: EnemySpawnData,
  rewriter: NonNullable<EnemySpawnData['form']>,
  candidates: Place[],
  sites: Site[],
  route: Point[],
  cacheIndex: number,
  shortcut: Point[],
): EnemySpawnData[] {
  const origin = layout.spawnPoint,
    exit = layout.extractionPoint.position;
  const tile = (p: Point) => ({ col: Math.floor(p.x / grid.tileSize), row: Math.floor(p.y / grid.tileSize) });
  const point = (p: TileCoord) => ({ x: (p.col + 0.5) * grid.tileSize, y: (p.row + 0.5) * grid.tileSize });
  const opening = { a: point(sentry.spawn), b: point(sentry.patrol.waypoints[1]!) };
  const result: EnemySpawnData[] = [{ ...sentry, watch: { group: 0, duty: 'sentry', formation: 'single' } }];
  const cache = route[cacheIndex]!;
  const homeward = e.returnPercent
    ? sites.find((s) => s.kind === 'contaminant' && s.tier === 'contested')?.seat.position
    : undefined;
  const road = roadSamples(route),
    direct = roadSamples(shortcut);
  // On a short map a cache tucked behind a bend can take most of the
  // double patrol out of play. Favour its road-facing edge, leaving the
  // far side of the prize open for someone who chooses the longer approach.
  const shortRoad =
    shortcut.slice(1).reduce((n, p, i) => n + distance(p, shortcut[i]!), 0) < rules.roadStep * 3;
  const frontage =
    shortRoad && direct.length
      ? direct.reduce((a, b) => (distance(a.p, cache) < distance(b.p, cache) ? a : b)).p
      : undefined;
  const outbound = roadSamples(route.slice(0, cacheIndex + 1));
  // Walking around a bend with a broad body can give a different approach
  // from cutting the corner on the way to the prize. Where the two share
  // open ground, put the single crossing between those lanes. Don't pull
  // it through a wall or onto the other bank of a gap.
  const across = (p: Point) => {
    const dx = cache.x - origin.x,
      dy = cache.y - origin.y;
    const k = Math.max(
      0,
      Math.min(1, ((p.x - origin.x) * dx + (p.y - origin.y) * dy) / (dx * dx + dy * dy || 1)),
    );
    const x = origin.x + dx * k - p.x,
      y = origin.y + dy * k - p.y;
    const d = Math.hypot(x, y);
    if (d < 48 || d > 210 || bodyDisplacementFraction(grid, p, 10, 10, x, y) < 1) return p;
    return { x: p.x + x * 0.72, y: p.y + y * 0.72 };
  };
  const crossings = direct.map((s, i) => ({
    ...s,
    shared: road.some((t) => distance(t.p, s.p) < 80),
    // A bend hiding both approaches leaves little time to change course.
    preview: hasLineOfSight(grid, direct[Math.max(0, i - 6)]!.p, s.p, 166),
  }));
  const safe = sites.filter((s) => s.tier === 'safe').map((s) => s.seat.position);
  const prizes = sites
    .filter((s) => s.tier !== 'safe')
    .sort(
      (a, b) =>
        Number(b.tier === 'deep' && b.seat.pollutionDistance > 100) -
        Number(a.tier === 'deep' && a.seat.pollutionDistance > 100),
    );
  const legs = [opening];
  const visits = (p: Point, leg: Leg) =>
    hasLineOfSight(grid, leg.a, p, 180) || hasLineOfSight(grid, leg.b, p, 180);
  const samples = road.concat(direct);
  let closest: Point | undefined;
  // Neighbouring seats often share the nearest road sample. Its distance
  // from the new seat bounds the search, even when the lattice has gaps.
  const nearRoad = (p: Point) => {
    const hint = closest;
    let d = hint ? distance(p, hint) : Infinity;
    for (const { p: q } of samples) {
      // Allow a pixel for rounding in the box test. Keep the exact distance for scoring.
      if (q === hint || Math.abs(p.x - q.x) > d + 1 || Math.abs(p.y - q.y) > d + 1) continue;
      const r = distance(p, q);
      if (r < d) closest = q;
      d = Math.min(d, r);
    }
    return d;
  };
  type Post = Pick<Place, 'position' | 'cell' | 'rank'> & { near: number; road: number };
  const posts: Post[] = [],
    byCell = new Map<number, Post>();
  for (const { cell, position, rank, home } of candidates) {
    if (!(home >= 240)) continue;
    const near = gap(position, opening);
    if (
      near >= e.entryGap &&
      distance(position, exit) >= e.exitGap &&
      safe.every((p) => distance(p, position) >= 100)
    ) {
      const post = { cell, position, rank, near, road: nearRoad(position) };
      posts.push(post);
      byCell.set(cell, post);
    }
  }
  // Both feet of every member, not just the leading actor, must be on a
  // legal 16 px candidate lattice. Offsetting a whole leg preserves phase.
  const offset = (p: Point, x: number, y: number) => {
    const { col, row } = tile(p);
    const i = col + Math.round(x / 16) * 2,
      j = row + Math.round(y / 16) * 2;
    if (i < 0 || i >= grid.cols || j < 0 || j >= grid.rows) return;
    return byCell.get(j * grid.cols + i);
  };
  const clearLeg = (leg: Leg) => {
    const { a, b } = leg;
    return (
      gap(origin, leg) >= 211 &&
      gap(exit, leg) >= e.exitGap &&
      safe.every((p) => gap(p, leg) >= 86) &&
      gap(opening.a, leg) >= e.entryGap &&
      gap(opening.b, leg) >= e.entryGap &&
      gap(a, opening) >= e.entryGap &&
      gap(b, opening) >= e.entryGap &&
      bodyDisplacementFraction(grid, a, 10, 10, b.x - a.x, b.y - a.y) === 1
    );
  };
  const formationCount = rules.patrols - e.pairs - e.trios * 2;
  let pairs = e.pairs,
    trios = e.trios;
  for (let group = 1; group < formationCount; group++) {
    const last = group === formationCount - 1;
    const remaining = formationCount - 1 - group; // includes this post, excludes listener
    const uncovered = prizes.find((s) => !legs.some((l) => visits(s.seat.position, l)));
    // Reserve the most isolated places for a fresh choice, not another
    // copy of the preceding patrol. Favour sections also on the direct road.
    let crossing: (typeof road)[number] | undefined,
      best = -Infinity;
    const returning = group === 2 ? homeward : undefined;
    const approach = group === 3 && !!homeward;
    const shortcutGuard = group === 4 && !!homeward;
    if (group > 1 && !returning && group < e.roadGroups && !last) {
      for (const s of approach ? outbound : crossings) {
        if (distance(s.p, exit) < e.exitGap + 36 || distance(s.p, origin) < 295) continue;
        let d = Infinity;
        for (const leg of legs) d = Math.min(d, gap(s.p, leg));
        const value =
          Math.min(d, distance(s.p, exit) * 1.75) -
          (shortcutGuard ? Math.max(0, distance(s.p, exit) - rules.roadStep) * 0.82 : 0) +
          ('shared' in s && s.shared ? 24 : 0) +
          ('preview' in s && s.preview ? 36 : 0);
        if (value > best) {
          crossing = s;
          best = value;
        }
      }
    }
    // The first crossing is a single patrol before the cache. Don't put
    // another squad straight into its escape lane just to fill a quota.
    // When the shortcut is short, send the extra patrol to a side prize.
    const spaceForCrossing =
      crossing &&
      (shortcutGuard ||
        (best > rules.roadStep * 0.62 &&
          (!homeward || approach || legs.every((l) => gap(crossing!.p, l) >= rules.roadStep * 0.81))));
    const duty: Watch['duty'] = last
      ? 'listener'
      : group === 1
        ? 'cache'
        : returning
          ? 'return'
          : spaceForCrossing
            ? 'crossing'
            : 'outpost';
    const target =
      group === 1
        ? cache
        : returning ||
          (duty === 'crossing' ? (approach ? across(crossing!.p) : crossing!.p) : uncovered?.seat.position);
    const direction = group === 1 ? bearing(route[cacheIndex - 1]!, cache) : crossing?.yaw;
    const formation: Watch['formation'] = last
      ? 'single'
      : group === 1
        ? 'abreast'
        : approach && pairs + trios < remaining
          ? 'single'
          : trios && (group >= e.roadGroups || trios >= remaining)
            ? 'wedge'
            : pairs && (shortcutGuard || group % 2 === 1 || pairs + trios >= remaining)
              ? pairs % 2
                ? 'file'
                : 'abreast'
              : 'single';
    const team = formation === 'single' ? 1 : formation === 'wedge' ? 3 : 2;
    if (team === 3) trios--;
    if (team === 2) pairs--;
    const trunk = duty === 'cache' || duty === 'return' || duty === 'crossing';
    const radius = duty === 'cache' || duty === 'return' ? 80 : duty === 'crossing' ? 61 : 108;
    const ranked = posts
      .filter((s) => s.near >= 90)
      .map((s) => {
        const p = s.position;
        let score = s.rank * 7 + Math.max(0, rules.spacing - s.near) * 1.6;
        if (target) {
          const dist = distance(p, target);
          score += Math.abs(dist - radius) + (dist <= 180 && hasLineOfSight(grid, p, target, 180) ? 0 : 185);
          if (duty === 'cache' && frontage) score += Math.max(0, distance(p, frontage) - 82);
        } else score -= Math.min(s.near, 460) * 0.7;
        if (!trunk) score += Math.max(0, (last ? 148 : rules.sight + 60) - s.road) * 1.35;
        if (last) score += Math.abs(s.near - 175) * 0.6;
        return { s, score };
      })
      .sort((a, b) => a.score - b.score);
    let pick: { legs: Leg[]; score: number } | undefined;
    for (const { s, score } of ranked) {
      if (pick && score >= pick.score) break;
      const a = s.position;
      const desired = target
        ? bearing(a, target) + (duty === 'crossing' ? 0 : (s.rank < 0.5 ? 1 : -1) * 1.14)
        : s.rank * 2 * Math.PI;
      const yaw = direction ?? desired;
      // Try small angular repairs at the edge of solids. Never teleport a
      // partner to the far side of an obstacle to fill the roster.
      for (const step of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
        const angle = desired + (step * Math.PI) / 6;
        for (const length of [112, 80, 144, 64]) {
          let price = score + Math.abs(step) * 9 + Math.abs(length - 112) * 0.27;
          if (pick && price >= pick.score) continue;
          const b = offset(a, Math.cos(angle) * length, Math.sin(angle) * length);
          if (!b || b.near < 82) continue;
          const lead = { a, b: b.position };
          price += Math.max(0, rules.spacing - b.near) * 0.68;
          if (target)
            price += Math.abs(gap(target, lead) - (trunk ? (duty === 'crossing' ? 12 : 62) : 79)) * 0.86;
          if (group > 2) {
            // Keep follow-up groups off the two search stations. A loud
            // finish can still draw them in, but they must cover ground.
            price += Math.max(0, rules.spacing - gap(cache, lead)) * 2;
            if (homeward) price += Math.max(0, rules.spacing - gap(homeward, lead)) * 2;
          }
          if (!trunk) price += Math.max(0, rules.sight + 30 - b.road);
          if ((pick && price >= pick.score) || !clearLeg(lead)) continue;
          const groupLegs = [lead];
          for (const side of [1, -1]) {
            if (groupLegs.length === team) break;
            const across = formation === 'file' ? 0 : side * e.laneOffset;
            const back = formation === 'file' ? side * e.laneOffset : formation === 'wedge' ? 32 : 0;
            const x = Math.cos(yaw) * back - Math.sin(yaw) * across;
            const y = Math.sin(yaw) * back + Math.cos(yaw) * across;
            const c = offset(a, x, y),
              d = offset(lead.b, x, y);
            if (!c || !d || c.near < 76 || d.near < 76) continue;
            const follow = { a: c.position, b: d.position };
            // Faster substrates can overtake a partner. Require separate
            // lanes even when they are at opposite points of the cycle.
            if (
              groupLegs.some(
                (l) => Math.min(gap(follow.a, l), gap(follow.b, l), gap(l.a, follow), gap(l.b, follow)) < 24,
              )
            )
              continue;
            if (
              !clearLeg(follow) ||
              !hasLineOfSight(grid, a, follow.a, 88) ||
              !hasLineOfSight(grid, lead.b, follow.b, 88)
            )
              continue;
            groupLegs.push(follow);
          }
          if (groupLegs.length === team) pick = { legs: groupLegs, score: price };
        }
      }
    }
    if (!pick) throw Error('No supported patrol for group ' + group);
    for (const l of pick.legs) {
      result.push({
        id: last ? 'ENM_RWR_01' : 'ENM_INF_' + String(result.length + 1).padStart(2, '0'),
        type: last ? 'rewriter' : 'infiltrator',
        spawn: tile(l.a),
        facing: (bearing(l.a, l.b) * 180) / Math.PI,
        patrol: { mode: 'pingpong', waypoints: [tile(l.a), tile(l.b)], pauseMs: rules.pauseMs },
        patrolRules: rules,
        watch: { group, duty, formation },
        form: last ? rewriter : sentry.form,
      });
      legs.push(l);
      for (const p of posts) p.near = Math.min(p.near, gap(p.position, l));
    }
  }
  if (result.length !== rules.patrols || pairs || trios) throw Error('Incomplete patrol formation budget');
  // A few atan2 values differ in the last bit between Chrome and Node.
  // Match the expedition's microdegree precision for every new patrol,
  // including the opening guard. Version 1 keeps its original angles.
  return result.map((spawn) => ({ ...spawn, facing: Math.round(spawn.facing * 1e6) / 1e6 }));
}
