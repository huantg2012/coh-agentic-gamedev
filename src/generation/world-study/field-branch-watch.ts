import { GAME_CONSTANTS } from '@/config/constants';
import type { Vector2 as Point } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import type { GeneratedRiftLayout } from '../types';
import type { TileGrid } from '@/systems/tile-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import type { MasterWorld } from './r100-master-world';
import type { PatrolRules, EncounterRules } from './field-pressure';
import type { supplyRoads, SupplyRoad } from './field-watch-lanes';
import { surfaceLayerStep } from './rift-surface';
import { gap, apart, type Leg } from './field-watch-clearance';

type Post = Leg & { actor: EnemySpawnData };
type Team = { id: number; members: Post[]; assigned: boolean };
type Context = {
  layout: GeneratedRiftLayout;
  world: MasterWorld;
  grid: TileGrid;
  plan: NonNullable<ReturnType<typeof supplyRoads>>;
  rules: PatrolRules;
  e: EncounterRules;
  core: TileGrid;
  occupied: Post[];
  reserve: Map<number, Post[]>;
  remote: { members: Post[] }[];
  result: Map<string, EnemySpawnData>;
  moved: number;
  safeToLeave: (posts: Post[]) => boolean;
  canCall: (actor: EnemySpawnData) => boolean;
  clear: (l: Leg) => boolean;
  keepsStations: (actor: EnemySpawnData, l: Leg) => boolean;
};
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const group = (l: Post) => l.actor.watch!.group;

function approach(road: SupplyRoad) {
  const samples = [];
  for (let s = 112; s <= road.length - 128; s += 16) {
    const p = road.at(s),
      q = road.at(s + 32);
    samples.push({ p, dx: q.x - p.x, dy: q.y - p.y, length: dist(p, q), s });
  }
  return samples;
}

// A route can brush a patrol from behind, or on the other side of a
// wall. Count consecutive forward views at the start, middle and turn.
// These are placement estimates. Only a real traveller can earn a sighting.
function viewFrom(grid: TileGrid, path: ReturnType<typeof approach>, { a, b }: Leg) {
  let count = 0,
    score = 0,
    distance = Infinity,
    far = 0,
    at = 0;
  for (const point of [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b]) {
    let best = 0,
      run = 0,
      nearest = Infinity,
      along = 0;
    for (const { p, dx, dy, length, s } of path) {
      const x = point.x - p.x,
        y = point.y - p.y;
      if (x * x + y * y > 144 * 144 || !hasLineOfSight(grid, point, p, 144)) {
        run = 0;
        continue;
      }
      const d = Math.hypot(x, y);
      if (d < nearest) {
        nearest = d;
        along = s;
      }
      if (x * dx + y * dy > 0.57 * length * d) best = Math.max(best, ++run);
      else run = 0;
    }
    if (best >= 2 && nearest <= 103) {
      if (!count) at = along;
      count++;
    }
    score += Math.min(4, best);
    distance = Math.min(distance, nearest);
    far = Math.max(far, nearest);
  }
  return { count, score, distance, far, at };
}

type View = ReturnType<typeof viewFrom>;
type Lane = {
  road: SupplyRoad;
  path: ReturnType<typeof approach>;
  weight: number;
  visible: { id: number; at: number }[];
};
function lanesFor({ grid, occupied, plan, world, rules }: Context) {
  const first = plan.roads[0]!,
    direct = approach(first);
  const lanes: Lane[] = [];
  function include(road: SupplyRoad, weight: number) {
    const path = road === first ? direct : approach(road);
    const visible: Lane['visible'] = [];
    for (const post of occupied) {
      const id = group(post);
      if (id < 2 || post.actor.watch!.duty === 'listener' || visible.some((v) => v.id === id)) continue;
      const { count, at } = viewFrom(grid, path, post);
      if (count >= 2 && at >= 155 && at < road.length - 170) visible.push({ id, at });
    }
    const lane = { road, path, visible, weight };
    // Compare the existing coverage even when a bypass only cuts a corner.
    // Such small variations should not compete for a second patrol.
    let separate = 0;
    if (path !== direct && road.length < first.length * 1.27) {
      for (const q of path) {
        if (direct.every((r) => dist(q.p, r.p) > rules.spacing * 0.78) && ++separate >= 4) break;
      }
    }
    if (path === direct || separate >= 4) lanes.push(lane);
    return lane;
  }
  const main = include(first, 6);
  const release = include(plan.afterRelease(world.pollution.volumes), 4);
  const detour = include(plan.roads[3]!, 3);
  const stable = [main, release, detour].every((l) => l.visible.length === 1 && l.visible[0]!.id === 3);
  const bank = plan.oppositeBank(world.pollution);
  const fork = include(bank, 1.35);
  return {
    lanes,
    main,
    stable,
    split: lanes.includes(fork) && !fork.visible.length && bank.length < first.length * 1.19,
  };
}

type Candidate = {
  leg: Leg;
  partner: Leg;
  view: View;
  views: View[];
  rank: number;
  excludes: number[];
  gaps: Map<number, number>;
};
type Posting = Candidate & { team: Team; legs: Leg[]; isolation: number; baseline: number; quality: number };

function findPostings(ctx: Context, lanes: Lane[], teams: Team[]) {
  const { layout, grid, occupied, e, rules, clear, core, canCall, keepsStations } = ctx;
  const { tileSize: t } = grid;
  const timber = layout.kindlingNodes.find((n) => n.tier === 'contested')!.position;
  const supply = layout.kindlingNodes.find((n) => n.tier === 'safe')!.position;
  const relic = layout.contaminantNodes.find((n) => n.tier === 'contested')!.position;
  const snap = (v: number) => (Math.round((v / t - 0.5) / 2) * 2 + 0.5) * t;
  const seen = new Set<string>(),
    candidates: Candidate[] = [];
  function minimum(l: Leg, post: Post, pair: boolean) {
    const w = post.actor.watch!;
    if (w.duty === 'listener') return rules.hearing + rules.sight;
    if (w.group === 0) return e.entryGap;
    if (w.duty === 'return' && gap(relic, l) <= rules.callPx + GAME_CONSTANTS.LOOT.SEARCH_RADIUS)
      return rules.callPx + GAME_CONSTANTS.PLAYER.BODY_SIZE;
    return pair || canCall(post.actor) ? Math.max(rules.callPx, rules.spacing) : rules.spacing;
  }
  function consider(lane: Lane, o: Point, leg: Leg, dx: number, dy: number) {
    const { a, b } = leg;
    const key = [a.x, a.y, b.x, b.y].join(',');
    if (seen.has(key)) return;
    seen.add(key);
    if (
      dist(a, b) < 48 ||
      gap(supply, leg) < 142 ||
      gap(timber, leg) < 186 ||
      surfaceLayerStep(grid.surface!, o, a, 0) !== 0 ||
      bodyDisplacementFraction(grid, o, 10, 10, a.x - o.x, a.y - o.y) < 1
    )
      return;
    const excludes: number[] = [],
      gaps = new Map<number, number>();
    for (const post of occupied) {
      const id = group(post),
        distance = apart(leg, post);
      if (distance < minimum(leg, post, false) && !excludes.includes(id)) {
        if (excludes.length >= 2 || !teams.some((m) => m.id === id)) return;
        excludes.push(id);
      }
      gaps.set(id, Math.min(gaps.get(id) ?? 420, distance));
    }
    if (!clear(leg)) return;
    const view = viewFrom(grid, lane.path, leg);
    if (view.count < 2 || view.score < 6 || view.distance < 32) return;
    const views = lanes.map((r) => (r === lane ? view : viewFrom(grid, r.path, leg)));
    const rank = views.reduce(
      (n, v, i) =>
        n +
        lanes[i]!.weight *
          (v.count < 2
            ? 0
            : Math.max(
                0,
                4 * v.score +
                  10 * v.count -
                  Math.abs(v.distance - 76) * 0.66 -
                  Math.max(0, v.far - 102) * 0.4,
              )),
      0,
    );
    const x = Math.round((dx * e.laneOffset) / 16) * 16,
      y = Math.round((dy * e.laneOffset) / 16) * 16;
    const shift = (p: Point) => ({ x: p.x + x, y: p.y + y });
    candidates.push({ leg, partner: { a: shift(a), b: shift(b) }, view, views, rank, gaps, excludes });
  }
  for (const lane of lanes) {
    const path = lane.road;
    for (let s = 160; s < path.length - 166; s += 24) {
      const o = path.at(s),
        p = path.at(s + 64),
        d = dist(o, p);
      if (d < 38 || dist(o, layout.spawnPoint) < 288) continue;
      const tx = (p.x - o.x) / d,
        ty = (p.y - o.y) / d;
      const at = (x: number, y: number) => ({
        x: snap(o.x + tx * x - ty * y),
        y: snap(o.y + ty * x + tx * y),
      });
      for (const side of [-1, 1])
        for (const offset of [80, 96, 64, 48, 112])
          for (const slope of [0, 24, -16])
            consider(
              lane,
              o,
              { a: at(-24, side * offset), b: at(32, side * (offset + slope)) },
              -ty * side,
              tx * side,
            );
    }
  }

  // Exclude only the teams that this proposal actually replaces. A second
  // guard must fit abreast over the complete walk and retain mutual sight.
  return (team: Team, removed: number[]) => {
    const list: Posting[] = [];
    for (const c of candidates) {
      if (c.excludes.some((id) => !removed.includes(id))) continue;
      let isolation = 390,
        baseline = 390;
      const measure = (id: number, d: number) => {
        isolation = Math.min(isolation, d);
        if (id <= 2) baseline = Math.min(baseline, d);
      };
      for (const [id, d] of c.gaps) if (!removed.includes(id)) measure(id, d);
      if (baseline < rules.callPx || (isolation < rules.callPx && team.members.some((m) => canCall(m.actor))))
        continue;
      const legs = [c.leg];
      if (team.members.length === 2) {
        const { leg, partner } = c;
        if (
          apart(leg, partner) < 24 ||
          ![grid, core].every(
            (g) => hasLineOfSight(g, leg.a, partner.a, 88) && hasLineOfSight(g, leg.b, partner.b, 88),
          ) ||
          !clear(partner)
        )
          continue;
        for (const p of occupied)
          if (!removed.includes(group(p))) {
            const d = apart(partner, p);
            if (d < minimum(partner, p, true)) {
              isolation = 0;
              break;
            }
            measure(group(p), d);
          }
        if (!isolation || baseline < rules.callPx) continue;
        legs.push(partner);
      }
      if (!team.members.every((m, i) => keepsStations(m.actor, legs[i]!))) continue;
      const quality =
        c.rank / 12 + Math.min(125, isolation - 212) * 0.2 + Math.min(155, baseline - 212) * 0.13;
      list.push({ ...c, team, legs, isolation, baseline, quality });
    }
    return list.sort((a, b) => b.quality - a.quality);
  };
}

type Choice = { score: number; members: Post[]; legs: Leg[] };

/** One crossing and at most one free reserve can change together. A useful
 * proposal covers a blind bank or offers two separated views on the long
 * approach. Neither one can be the last sentry on a deeper resource. */
export function postBranch(ctx: Context): Choice | undefined {
  const { grid, occupied, reserve, remote, result, plan, rules, moved, safeToLeave } = ctx;
  const old = reserve.get(3)?.[0];
  if (!old || plan.roads[0]!.length < 565) return;
  const { lanes, main, stable, split } = lanesFor(ctx);
  const independent = main.visible.filter((q) => q.id !== 3);
  const vacant = lanes.some((l) => !l.visible.length);
  if (independent.length >= 2 && !vacant) return;
  const anchor = viewFrom(grid, main.path, old);
  const close = occupied.some((p) => group(p) !== 3 && apart(old, p) < rules.callPx + 32);
  const poor = anchor.distance < 34 || anchor.distance > 94 || anchor.score < 6 || anchor.count < 2 || close;

  const onward = plan.roads.slice(1, 3).flatMap(approach);
  const teams: Team[] = [];
  for (const [id, members] of reserve) {
    if (id === 4 || members.length > 2) continue;
    const assigned = result.has(members[0]!.actor.id);
    if (!assigned && (moved >= 2 || (id !== 3 && !remote.some((r) => r.members === members)))) continue;
    if (
      id > 4 &&
      (members.some((m) => viewFrom(grid, onward, m).count >= 2) ||
        lanes.some((l) => l.visible.length === 1 && l.visible[0]!.id === id))
    )
      continue;
    teams.push({ id, members, assigned });
  }
  const cross = teams.find((t) => t.id === 3);
  const free = teams
    .filter((t) => t.id !== 3)
    .sort((a, b) => a.members.length - b.members.length || Number(b.assigned) - Number(a.assigned));
  if (!free.length && (!cross || (!poor && !vacant))) return;

  const collect = findPostings(ctx, lanes, teams);
  let best: Choice | undefined;
  const offer = (score: number, ...posts: Posting[]) => {
    // Resolve equal geometry in catalogue order, independent of the engine.
    score = Math.round(score * 1e6);
    if (!Number.isFinite(score) || (best && best.score >= score)) return;
    best = { score, members: posts.flatMap((p) => p.team.members), legs: posts.flatMap((p) => p.legs) };
  };
  const covers = (p: Posting, i: number) => p.views[i]!.count >= 2;
  const gain = (a: Posting, b?: Posting) =>
    lanes.reduce(
      (sum, l, i) => (!l.visible.length && (covers(a, i) || (b && covers(b, i))) ? sum + l.weight : sum),
      0,
    );
  const loses = (a: Posting, b?: Posting) =>
    lanes.some(
      (l, i) => l.visible.length === 1 && l.visible[0]!.id === 3 && !covers(a, i) && !(b && covers(b, i)),
    );

  if (cross && (poor || vacant) && safeToLeave(cross.members)) {
    for (const c of collect(cross, [3])) {
      if (c.baseline < 238 || loses(c)) continue;
      const extra = gain(c);
      if (!covers(c, 0) && (!independent.length || (anchor.count >= 2 && !extra))) continue;
      if (!anchor.count && anchor.distance > 135 && !moved) continue;
      const view = c.views[0]!;
      if (
        !extra &&
        (stable || !poor || view.count < 2 || view.score < 8 || view.distance < 46 || view.distance > 85)
      )
        continue;
      offer(c.quality + extra * 23, c);
    }
  }
  for (const team of free) {
    if (!safeToLeave(team.members)) continue;
    for (const c of collect(team, [team.id])) {
      const extra = gain(c);
      const separated =
        main.visible.length === 1 &&
        main.visible[0]!.id !== team.id &&
        covers(c, 0) &&
        Math.abs(c.views[0]!.at - main.visible[0]!.at) >= 231;
      if (
        (!extra && !separated) ||
        c.baseline < 222 ||
        c.view.distance < (separated ? 63 : 51) ||
        c.isolation < rules.callPx
      )
        continue;
      offer(c.quality + extra * 20 + Number(separated) * 90 - 15 * team.members.length, c);
    }
    if (
      !cross ||
      independent.some((q) => q.id !== team.id) ||
      (independent.length && !split) ||
      moved + Number(!cross.assigned) + Number(!team.assigned) > 2 ||
      !safeToLeave([...team.members, ...cross.members])
    )
      continue;
    const removed = [3, team.id];
    const first = collect(cross, removed),
      second = collect(team, removed);
    const spacing = (a: Posting, b: Posting) =>
      Math.min(...a.legs.flatMap((l) => b.legs.map((k) => apart(l, k))));
    // A jointly solved pair must not take over both sides of the same bypass.
    const blocked = (a: Posting, b: Posting) =>
      loses(a, b) || lanes.some((_, i) => i > 0 && covers(a, i) && covers(b, i));
    if (independent.length) {
      // Keep one team on the direct approach when freeing the other for
      // a comparable unguarded branch.
      const matches = (c: Posting, i: number) =>
        covers(c, i) && c.views[i]!.distance >= 53 && c.baseline >= 222;
      for (const [i, lane] of lanes.entries()) {
        if (!i || lane.visible.length) continue;
        const useful = (c: Posting) => matches(c, 0) || matches(c, i);
        const partners = second.filter(useful);
        for (const a of first.filter(useful))
          for (const b of partners) {
            if (!((matches(a, 0) && matches(b, i)) || (matches(a, i) && matches(b, 0))) || blocked(a, b))
              continue;
            const distance = Math.min(360, spacing(a, b));
            if (distance < rules.callPx) continue;
            const count =
              Number(matches(a, 0)) + Number(matches(b, 0)) + Number(matches(a, i)) + Number(matches(b, i));
            const exposed = Math.max(a.views[i]!.score, b.views[i]!.score);
            offer(94 + count * 43 + distance * 0.13 + exposed * 3 + (a.quality + b.quality) * 0.18, a, b);
          }
      }
      continue;
    }
    const shoulder = (c: Posting) => covers(c, 0) && c.views[0]!.distance >= 55 && c.baseline >= 216;
    const partners = second.filter(shoulder);
    for (const a of first.filter(shoulder))
      for (const b of partners) {
        if (Math.abs(a.views[0]!.at - b.views[0]!.at) < 218 || blocked(a, b)) continue;
        const distance = spacing(a, b);
        if (distance < Math.max(212, rules.callPx)) continue;
        offer(
          (a.quality + b.quality) / 2 +
            gain(a, b) * 20 +
            92 +
            Math.min(80, distance - 210) * 0.22 -
            team.members.length * 12,
          a,
          b,
        );
      }
  }
  return best;
}
