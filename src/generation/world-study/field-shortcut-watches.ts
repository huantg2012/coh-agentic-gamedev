import { GAME_CONSTANTS } from '@/config/constants';
import type { TileGrid } from '@/systems/tile-grid';
import type { Vector2 as Point } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import { hasLineOfSight } from '@/utils/grid-raycast';
import type { GeneratedRiftLayout } from '../types';
import type { PatrolRules, EncounterRules } from './field-pressure';
import { apart, gap, supportsWatchSweep, type Leg } from './field-watch-clearance';
import type { supplyRoads, RouteParents } from './field-watch-lanes';
import type { NativeBodyCollision } from './native-body-collision';
import { bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { approach as sampleApproach, viewFrom } from './field-watch-view';
import { surfaceLayerStep } from './rift-surface';

type Post = Leg & { actor: EnemySpawnData };
const distance = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
function nearest(p: Point, posts: Leg[]) {
  let d = Infinity;
  for (const leg of posts) d = Math.min(d, gap(p, leg));
  return d;
}

/** Where a shortcut pair overlaps the preceding search guard's pursuit,
 * translate the whole formation a short distance onto the same bank.
 * Trim the far turns together if the outer edge is too narrow. */
export function placeShortcutWatches(
  layout: GeneratedRiftLayout,
  grid: TileGrid,
  rules: PatrolRules,
  e: EncounterRules,
  plan: NonNullable<ReturnType<typeof supplyRoads>>,
  parents: RouteParents,
  occupied: Post[],
  core: TileGrid,
  body: NativeBodyCollision,
  safeToLeave: (posts: Post[]) => boolean,
  clear: (leg: Leg) => boolean,
  keepsStations: (actor: EnemySpawnData, leg: Leg) => boolean,
  shortOnly: boolean,
) {
  const { cols, tileSize: t, surface } = grid;
  const cell = (p: Point) => Math.floor(p.y / t) * cols + Math.floor(p.x / t);
  const pair = occupied.filter((l) => l.actor.watch!.group === 4);
  const others = occupied.filter((l) => l.actor.watch!.group !== 4);
  if (
    !surface ||
    pair.length !== 2 ||
    !pair.every(
      ({ actor }) =>
        actor.type === 'infiltrator' &&
        actor.watch!.duty === 'crossing' &&
        actor.watch!.formation === 'abreast' &&
        actor.patrol.mode === 'pingpong',
    )
  )
    return;
  const cache = layout.kindlingNodes.find((n) => n.tier === 'contested')?.position;
  const relic = layout.contaminantNodes.find((n) => n.tier === 'contested')?.position;
  const exit = layout.extractionPoint.position;
  const reach = rules.chaseSight ?? rules.sight;
  const pace = GAME_CONSTANTS.PLAYER.SPEED;
  const guard = rules.guardRange ?? rules.sight;
  const shoulder = guard - GAME_CONSTANTS.PLAYER.BODY_SIZE;
  if (!cache || !relic) return;
  if (!safeToLeave(pair)) return;
  const clearPost = (leg: Leg) =>
    clear(leg) &&
    others.every((other) => {
      const w = other.actor.watch!;
      const covers =
        w.duty === 'return' && gap(relic, leg) <= rules.callPx + GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
      const min =
        w.duty === 'listener'
          ? rules.hearing + rules.sight
          : w.group === 0
            ? e.entryGap
            : covers
              ? rules.callPx + GAME_CONSTANTS.PLAYER.BODY_SIZE
              : Math.max(rules.spacing, rules.callPx);
      return apart(leg, other) >= min;
    });

  const translate = () => {
    if (Math.min(nearest(cache, pair), nearest(relic, pair)) > reach + pace + rules.sight) return;
    // One dry ground tree gives the approaches to and from the relic.
    // Ignore the current watches here: their detour would hide the overlap.
    const { seats, ground } = plan;
    const root = cell(relic);
    if (!seats[root]) return;
    const field = parents(grid, seats, root, ground, [cell(cache), cell(exit)]);
    function approach(goal: Point, returning: boolean) {
      const path: Point[] = [];
      for (let i = cell(goal); i !== root; i = field[i]!) {
        if (!seats[i] || field[i]! < 0 || path.length >= field.length) return [];
        path.push({ x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t });
      }
      path.push(relic!);
      if (returning) path.reverse();
      const road: { p: Point; s: number }[] = [];
      let s = 0;
      for (const [index, p] of path.entries()) {
        if (index) {
          const prev = path[index - 1]!;
          if (surfaceLayerStep(surface!, prev, p, 0) !== 0) return [];
          s += distance(prev, p);
        }
        if (s > reach + pace + rules.sight * 2) break;
        road.push({ p, s });
      }
      return road;
    }
    const lanes = [approach(cache, false), approach(exit, true)].map((road, index) => {
      const guards = others.filter((l) => l.actor.watch!.group === index + 1);
      let clear = reach;
      for (const { p, s } of road) {
        if (s <= reach + pace && nearest(p, guards) <= reach) clear = Math.max(s, clear);
      }
      // Aim for a second of walking between the pursuit envelope and
      // the next patrol's guard radius. Live detection still depends on
      // phase, cover, alertness, weather and the traveller's chosen path.
      const contact = (posts: Leg[]) => road.find(({ p }) => nearest(p, posts) <= guard)?.s ?? Infinity;
      return { road, clear, contact, before: contact(pair) };
    });
    const conflicts = lanes.filter((l) => l.before < l.clear + pace);
    if (!conflicts.length) return;
    const preview = (legs: Leg[], lane: (typeof lanes)[number]) => {
      const phases = legs.flatMap(({ a, b }) => [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b]);
      let best = 0;
      const run = phases.map(() => 0);
      for (const [i, { p, s }] of lane.road.entries()) {
        if (s < lane.clear || s > lane.clear + pace * 2) continue;
        const ahead = lane.road[i + 3]?.p;
        if (!ahead || nearest(p, legs) < shoulder) break;
        let count = 0;
        for (const [j, q] of phases.entries()) {
          const d = distance(p, q);
          const dot = (ahead.x - p.x) * (q.x - p.x) + (ahead.y - p.y) * (q.y - p.y);
          if (
            d <= guard + GAME_CONSTANTS.PLAYER.BODY_SIZE &&
            dot > distance(p, ahead) * d * 0.7 &&
            hasLineOfSight(grid, p, q)
          ) {
            if (++run[j]! >= 3) count++;
          } else run[j] = 0;
        }
        best = Math.max(best, count);
      }
      return best;
    };
    let best: { score: number; legs: Leg[]; members: Post[] } | undefined;
    // Move at most a second's walk on the original 16px lattice. Retain
    // the spacing and direction between partners even if their legs shorten.
    const step = 2 * t,
      limit = Math.floor(pace / step);
    for (const scale of [1, 0.75, 0.5])
      for (let x = -limit; x <= limit; x++)
        for (let y = -limit; y <= limit; y++) {
          const shift = Math.hypot(x, y) * step;
          if (shift > pace || (!shift && scale === 1)) continue;
          const legs = pair.map(({ a, b }) => {
            const p = { x: a.x + x * step, y: a.y + y * step };
            return {
              a: p,
              b: {
                x: p.x + Math.round(((b.x - a.x) * scale) / step) * step,
                y: p.y + Math.round(((b.y - a.y) * scale) / step) * step,
              },
            };
          });
          if (
            legs.some((l) => distance(l.a, l.b) < 48 || distance(l.a, l.b) > 160 || !clearPost(l)) ||
            lanes.some((l) => l.contact(legs) < l.clear + pace)
          )
            continue;
          let score = -shift - (1 - scale) * pace;
          for (const lane of conflicts) {
            const contact = lane.contact(legs);
            if (!Number.isFinite(contact)) {
              score = -Infinity;
              break;
            }
            const view = preview(legs, lane);
            if (!view) {
              score = -Infinity;
              break;
            }
            const miss = Math.min(...lane.road.map(({ p }) => nearest(p, legs)));
            score += view * step - Math.abs(miss - shoulder) - Math.abs(contact - lane.clear - pace) / 4;
          }
          // Treat sub-pixel numerical differences as ties across engines.
          score = Math.round(score * 1e6);
          if (!Number.isFinite(score) || (best && best.score >= score)) continue;
          const [a, b] = legs;
          if (
            apart(a!, b!) < 24 ||
            [core, grid].some(
              (walk) => !hasLineOfSight(walk, a!.a, b!.a, 88) || !hasLineOfSight(walk, a!.b, b!.b, 88),
            )
          )
            continue;
          if (
            legs.every(
              (leg, i) =>
                supportsWatchSweep(core, grid, body, { a: pair[i]!.a, b: leg.a }) &&
                keepsStations(pair[i]!.actor, leg),
            )
          )
            best = { score, legs, members: pair };
        }
    return best;
  };
  const adjusted = translate();
  if (adjusted) return adjusted;

  // On a longer arm the entire pair may still be hidden around a bend.
  // Try a walk along the outside of that bend. Reserve the main crossing
  // if it already has a clear view. With both moves spent only small
  // adjustments of this formation are allowed.
  const first = plan.roads[0]!;
  const current = viewFrom(grid, sampleApproach(first), pair[0]!);
  if (current.count >= 2 && current.distance <= 80 && current.at < first.length - 288) return;
  const arms = plan.roads.slice(1, 3).map((road, index) => {
    const guards = others.filter((l) => l.actor.watch!.group === index + 1);
    const samples = sampleApproach(road, true);
    let release = reach;
    for (const { p, s } of samples) {
      if (s >= reach + 100) break;
      if (nearest(p, guards) < reach) release = Math.max(release, s);
    }
    return { road, samples, release, old: viewFrom(grid, samples, pair[0]!) };
  });
  if (arms.some(({ old, release }) => old.count >= 2 && old.distance >= 42 && old.at - release >= 164))
    return;
  const snap = (v: number) => (Math.round((v / t - 0.5) / 2) * 2 + 0.5) * t;
  let best: { score: number; legs: Leg[]; members: Post[] } | undefined;
  for (const { road, samples, release } of arms) {
    if (road.length < 500) continue;
    for (let s = release + 156; s <= Math.min(road.length - 160, release + 292); s += 16) {
      const p = road.at(s),
        q = road.at(s + 52),
        length = distance(p, q);
      if (length < 32 || nearest(p, pair) > rules.roadStep) continue;
      const dx = (q.x - p.x) / length,
        dy = (q.y - p.y) / length;
      const at = (x: number, y: number) => ({
        x: snap(p.x + x * dx - y * dy),
        y: snap(p.y + x * dy + y * dx),
      });
      for (const side of [-1, 1])
        for (const offset of [80, 64, 96])
          for (const slope of [8, 24, -12]) {
            const a = at(-16, side * offset),
              b = at(40, side * (offset + slope));
            const x = Math.round((-side * dy * e.laneOffset) / 16) * 16,
              y = Math.round((side * dx * e.laneOffset) / 16) * 16;
            const shift = (u: Point) => ({ x: u.x + x, y: u.y + y });
            const lead = { a, b },
              partner = { a: shift(a), b: shift(b) },
              legs = [lead, partner];
            const change = Math.max(
              ...legs.map((l, i) => Math.max(distance(l.a, pair[i]!.a), distance(l.b, pair[i]!.b))),
            );
            if (
              change > (shortOnly ? pace : rules.roadStep) ||
              distance(a, b) < 48 ||
              apart(lead, partner) < 24 ||
              surfaceLayerStep(surface, p, a, 0) !== 0 ||
              bodyDisplacementFraction(grid, p, 10, 10, a.x - p.x, a.y - p.y) < 1 ||
              ![grid, core].every(
                (g) => hasLineOfSight(g, a, partner.a, 88) && hasLineOfSight(g, b, partner.b, 88),
              ) ||
              !legs.every(clearPost)
            )
              continue;
            const sight = viewFrom(grid, samples, lead);
            if (sight.count < 2 || sight.distance < 55 || sight.score < 7) continue;
            const contact = samples.find((q) => nearest(q.p, legs) <= guard)?.s;
            if (contact === undefined || contact < release + 86) continue;
            const isolation = Math.min(360, ...others.flatMap((o) => legs.map((l) => apart(l, o))));
            const quality =
              5 * sight.score -
              0.98 * Math.abs(sight.distance - 75) +
              Math.min(90, isolation - rules.callPx) * 0.27 -
              Math.abs(contact - release - 136) * 0.18 -
              change * 0.06;
            const score = Math.round(quality * 1e6);
            if ((!best || score > best.score) && legs.every((l, i) => keepsStations(pair[i]!.actor, l)))
              best = { legs, members: pair, score };
          }
    }
  }
  return best;
}
