/** Re-run the same unalerted walk as the pre-change baseline. A figure in
 * this sample is *never* counted as a decision in the playable route test. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createR100ProductionRecipe, validR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { bodyHasSupport, bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';
import type { Vector2, TileCoord } from '@/types/game-types';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import { measureCrossing } from '../field-pressure/traverse';

const before: { id: string; seed: number; grade: PollutionGrade }[] = JSON.parse(
  readFileSync(new URL('before.json', import.meta.url), 'utf8'),
);
assert.equal(new Set(before.map((x) => [x.id, x.grade, x.seed].join('/'))).size, 90);
const d = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);
const point = (t: TileCoord) => ({ x: (t.col + 0.5) * 8, y: (t.row + 0.5) * 8 });
const full = process.argv.includes('--all'),
  holdout = process.argv.includes('--holdout');
// Different requests, including both ends of the accepted seed range.
// These are generation checks only. They cannot add to a playable cohort.
const otherSeeds = [0, 1, 41, 1024, 32768, 65537, 70421, 749579, 987654321, 0xffffffff];
const jobs = holdout
  ? before
      .filter((x) => x.seed === 156)
      .flatMap(({ id, grade }) => otherSeeds.map((seed) => ({ id, grade, seed })))
  : before.filter((x) => full || x.seed === (x.id === 'cinder-ridge' ? 92 : 156));
assert.equal(jobs.length, holdout || full ? 90 : 9);
if (holdout) assert(!before.some((x) => otherSeeds.includes(x.seed)));
for (const { id, grade, seed } of jobs) {
  const recipe = createR100ProductionRecipe(id, seed, grade);
  assert(validR100ProductionRecipe(JSON.parse(JSON.stringify(recipe))));
  const h = recipe.contentDefinition.hunt;
  assert(h?.version === 2);
  const { encounters, patrol } = h;
  const result = createR100ProductionMap(recipe);
  const { layout, native, metadata } = result,
    grid = new TileGrid(layout.tileMap, native?.surface);
  assert(native?.crystalSpace);
  const groups = new Map<number, (typeof layout.enemySpawns)[number][]>();
  for (const actor of layout.enemySpawns) {
    assert(actor.watch);
    assert.equal(actor.facing, Math.round(actor.facing * 1e6) / 1e6);
    const [a, b] = actor.patrol.waypoints.map(point);
    assert(a && b && bodyHasSupport(grid, a, 10, 10) && bodyHasSupport(grid, b, 10, 10));
    assert.equal(bodyDisplacementFraction(grid, a, 10, 10, b.x - a.x, b.y - a.y), 1);
    assert.deepEqual(actor.patrolRules, patrol);
    const group = actor.watch.group;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(actor);
  }
  const patrols = [...groups.values()];
  assert.equal(layout.enemySpawns.length, patrol.patrols);
  assert.equal(groups.get(0)?.[0]?.watch?.duty, 'sentry');
  assert.equal(groups.get(1)?.[0]?.watch?.duty, 'cache');
  assert.equal(groups.get(1)?.length, 2);
  if (grade !== 'low') assert.equal(groups.get(2)?.[0]?.watch?.duty, 'return');
  assert.equal(patrols.at(-1)?.[0]?.watch?.duty, 'listener');
  assert.equal(patrols.filter((g) => g.length === 2).length, encounters.pairs);
  assert.equal(patrols.filter((g) => g.length === 3).length, encounters.trios);
  for (const squad of patrols) {
    const [leader, ...rest] = squad;
    assert(leader);
    for (const e of rest) {
      assert.deepEqual(e.watch, leader.watch);
      const offsets = e.patrol.waypoints.map((p, i) => {
        const q = leader.patrol.waypoints[i]!;
        const x = (p.col - q.col) * 8,
          y = (p.row - q.row) * 8;
        assert(Math.hypot(x, y) >= 24 && Math.hypot(x, y) <= 72);
        return [x, y];
      });
      assert.deepEqual(offsets[0], offsets[1]);
    }
  }
  const windows = (native.diagnostics.expedition as { patrolWindows: { durationMs: number; seat: Vector2 }[] })
    .patrolWindows;
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes].filter((x) => x.tier !== 'safe');
  assert.equal(windows.length, nodes.length);
  for (const w of windows) assert(w.durationMs >= 2400 && bodyHasSupport(grid, w.seat, 10, 10));
  let ms = 0,
    peak = 0,
    near = 0,
    frames = 0,
    escorts = 0,
    loud = 0,
    close = 0,
    unsafe = 0;
  const pairs = new Set<string>(),
    watch = new Set<number>(),
    clusters = new Set<string>();
  const route = measureCrossing(layout, native.crystalSpace, recipe.gradeDefinition, (p, _yaw, mobs, inside) => {
    const distances = mobs.map((q) => d(p, q));
    const alert = distances.filter((v, i) => v <= patrol.sight && hasLineOfSight(grid, p, mobs[i]!)).length;
    if (ms <= 3000) {
      const opening = mobs[0]!;
      loud = Math.max(loud, mobs.slice(1).filter((q) => d(opening, q) <= 216).length);
      escorts = Math.max(
        escorts,
        mobs.slice(1).filter((q) => d(opening, q) <= patrol.callPx && hasLineOfSight(grid, opening, q)).length,
      );
    }
    if (ms >= 2000) {
      frames++;
      peak = Math.max(alert, peak);
      if (alert >= 2) near++;
      if (alert > 0) unsafe++;
      if (distances.filter((x) => x <= 52).length >= 2) close++;
      for (const i of inside)
        if (distances[i]! <= 140) {
          watch.add(i);
          for (const j of inside) if (i < j && d(mobs[j]!, mobs[i]!) <= 60) pairs.add(i + '-' + j);
        }
    }
    if (ms % 500 === 0)
      for (const n of nodes)
        if (mobs.filter((q) => hasLineOfSight(grid, n.position, q, 120)).length >= 2) clusters.add(n.id);
    ms += 100;
  });
  assert.equal(escorts, 0);
  assert.equal(loud, 0);
  // This is the historical placement check only. The actual opening
  // envelope can exclude even the nearest patrol in a severe field.
  assert(route.referenceRadiusPx === 205 && route.front && route.firstMs === 0);
  const opening = route.openingSight;
  assert.equal(opening.firstMs === 0, opening.initialCount > 0);
  assert.equal(opening.firstMs === null, opening.seen === 0);
  if (route.nearest - 0.5 > opening.radiusPx) assert.equal(opening.initialCount, 0);
  console.log(
    JSON.stringify({
      id,
      seed,
      grade,
      actual: layout.seed,
      attempt: metadata.attempt,
      hash: generatedRiftIdentity(layout, recipe, result).signature,
      revision: native.algorithmRevision,
      crossingBasis: 'unalerted ground patrol probe',
      area: metadata.reachableBodySeats * 64,
      watch: watch.size,
      near: +(near / frames).toFixed(2),
      unsafe: +(unsafe / frames).toFixed(2),
      crowd: pairs.size,
      peak,
      close: close / 10,
      escorts,
      loud,
      clusters: clusters.size,
      targets: nodes.length,
      groups: groups.size,
      windows: windows.length,
      ...route,
    }),
  );
}
