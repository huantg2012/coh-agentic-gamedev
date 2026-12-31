/** Compare complete v15/v16 records, except the explicitly versioned fields.
 * Generate both without a browser. The costs below are diagnostic, not a
 * benchmark. If the furnished map has no valid station, the bounded
 * generation can reject a proposal. Only explicitly recorded rejections
 * may be replayed separately from the same-layout checks. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { keeperEyeHeight, searchTargetHeight } from '@/config/rift-distance';
import { GAME_CONSTANTS } from '@/config/constants';
import { archivedWeather, archivedWatchRule } from '@/dev/map-workshop/archive';
import { sourceOf } from '@/dev/map-workshop/draft';
import { generationTiming } from '@/dev/map-workshop/generation-timing';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import {
  createR100DistrictRecipe,
  createR100EnvironmentRecipe,
  createR100WeatherPreviewRecipe,
} from '@/generation/world-study/r100-package';
import { compileNativeTerrain } from '@/generation/world-study/native-terrain';
import {
  preservesR100PatrolWindows,
  type R100PatrolWindow,
} from '@/generation/world-study/r100-patrol-windows';
import { TileGrid } from '@/systems/tile-grid';
import { bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { surfaceLayerStep, surfaceRay } from '@/generation/world-study/rift-surface';
import type { RiftGenerationStep } from '@/generation/rift-generation-protocol';
import type { EnemySpawnData } from '@/types/map-types';
import { differentLayout, lastAttemptOnly, replayAcceptedProposal } from './replay-rejected-layout';

const extensions = process.argv.includes('--extensions');
const retryOnly = process.argv.includes('--rerolled');
const replication = process.argv.includes('--replication');
assert(!replication || !process.argv.includes('--independent'));
const independent = process.argv.includes('--independent') || retryOnly || replication;
const all = process.argv.includes('--all') || independent || extensions;
assert(!(extensions && independent));
const csv = (file: string) => {
  const [header, ...lines] = readFileSync('docs/qa/' + file + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/);
  const names = header!.split(',');
  return lines.map((line) => {
    const values = line.split(',');
    assert.equal(values.length, names.length);
    return (key: string) => values[names.indexOf(key)]!;
  });
};
const key = (read: (name: string) => string) => ['world', 'grade', 'seed'].map(read).join('/');
const extras = (v: string) => [...csv('rift-space-' + v + '-extra'), ...csv('rift-space-' + v + '-holdout')];
const original = new Map([ ...csv('rift-space-r15'), ...extras('r15') ].map((read) => [key(read), read('identity')]));
const issues = process.argv.includes('--issues');
// The six gaps found by the first pass over the 90 fixed, furnished maps.
// Only this test knows the IDs. Production selection never inspects seeds.
const repairs: Record<string, [string, number, number, number][]> = {
  'ruptured-film/low/20261225': [['kindling-contested-1', 780, 548, 800]],
  'crystal-fibre/medium/77': [['contaminant-deep-1', 1668, 1468, 3100]],
  'ruptured-film/severe/13': [
    ['contaminant-contested-2', 876, 1052, 400],
    ['contaminant-deep-2', 2500, 1180, 0],
  ],
  'ruptured-film/severe/77': [['contaminant-deep-1', 1796, 1100, 1800]],
  'ruptured-film/severe/20261225': [['kindling-contested-5', 292, 668, 2400]],
};
assert(!issues || !(all || independent));
const list = extensions ? extras('r16') : all
  ? csv('rift-space-r16' + (replication ? '-replication' : independent ? '-independent' : '')).filter((r) => !retryOnly || key(r) === differentLayout(replication))
  : csv('rift-space-r15').filter((r) => issues ? !!repairs[key(r)] : r('seed') === '156');
if (issues) assert.equal(list.length, Object.keys(repairs).length);
const output = [
  'world,grade,seed,revision15,weather_only,revision16,teams,patrols,changed_teams,changed_members,old_posts,new_posts,windows,blocked_before,changed_time,changed_seat,missed_target,patrol_before,patrol_after_reposting,turned_groups' + (independent ? ',same_layout' : ''),
];
function stable({ spawn, facing, patrol, watch, ...rest }: EnemySpawnData) {
  const { waypoints, ...movement } = patrol;
  const { duty, ...membership } = watch!;
  return { ...rest, movement, membership };
}

for (const col of list) {
  const { world, grade, seed } = sourceOf(col('world'), col('grade'), +col('seed'));
  const id = key(col);
  const equal = (a: unknown, b: unknown, label: string) =>
    assert(isDeepStrictEqual(a, b), id + ' changed ' + label);
  const oldRecipe = createR100DistrictRecipe(world, seed, grade);
  const prior = executeRiftGeneration({ kind: 'departure', generation: oldRecipe });
  const rule = all ? archivedWatchRule(col, grade) : grade === 'severe' ? 3 : 1;
  const recipe = createR100EnvironmentRecipe(world, seed, grade, all ? archivedWeather(col) : undefined, rule);
  const steps: RiftGenerationStep[] = [];
  const now = executeRiftGeneration({ kind: 'departure', generation: recipe }, (step) => steps.push(step));
  assert(prior.world?.native?.surface && now.world?.native?.surface);
  if (!independent) assert.equal(prior.identity.signature, original.get(id), id + ' r15');
  if (all) assert.equal(now.identity.signature, col('identity'), id + ' r16');
  const timeline = generationTiming(steps, now.generationMs);
  assert(timeline && timeline.attempts.length === now.world.metadata.attempt + 1, id);
  assert(Math.abs(timeline.phases.reduce((sum, p) => sum + p.ms, 0) - now.generationMs) < 0.001);
  const rerolled = independent && id === differentLayout(replication);
  const beforePosts = rerolled ? replayAcceptedProposal(prior, now, oldRecipe) : prior.world;
  assert(beforePosts.native?.surface);
  const { enemySpawns: then, ...layoutA } = { ...beforePosts.layout, walkableMask: null };
  const { enemySpawns: after, ...layoutB } = now.layout;
  equal(layoutA, layoutB, 'world layout and pickups');
  const { signature: a, ...metaA } = beforePosts.metadata;
  const { signature: b, replacedPatrols, searchWindows, searchCoverage, searchTurns, ...metaB } = now.world.metadata;
  equal(
    replacedPatrols ?? [],
    then.filter((g, i) => !isDeepStrictEqual(g, after[i])),
    'before/after ledger',
  );
  if (rerolled) {
    const { attempt: ai, rejected: ar, ...candidateA } = metaA;
    const { attempt: bi, rejected: br, ...candidateB } = metaB;
    equal(candidateA, candidateB, 'accepted candidate and extraction');
  } else equal(metaA, metaB, 'accepted/rejected seeds and extraction');
  equal(beforePosts.hostTileMap, now.world.hostTileMap, 'host tile map');
  const { algorithmRevision: oldRev, packageHash: oldHash, surface: before, ...nativeA } = beforePosts.native;
  const { algorithmRevision: rev, packageHash: hash, surface: current, ...nativeB } = now.world.native;
  assert.equal(oldRev, 15);
  assert.equal(rev, 16);
  assert.notEqual(oldHash, hash);
  const { weather: oldWeather, ...modelA } = before;
  const { weather, ...modelB } = current;
  assert(!oldWeather);
  assert.deepEqual(weather, recipe.weather);
  equal(modelA, modelB, 'surface and facilities');
  equal(rerolled ? lastAttemptOnly(nativeA, 1) : nativeA,
    rerolled ? lastAttemptOnly(nativeB, now.world.metadata.attempt + 1) : nativeB, 'physical field, pollution, patrol windows, supply and route checks');
  const windows = (nativeB.diagnostics.expedition as { patrolWindows: R100PatrolWindow[] }).patrolWindows;
  const finished = new TileGrid(now.layout.tileMap, current);
  const originalGrid = compileNativeTerrain(nativeB.definition, nativeB.geometrySeed ?? now.layout.seed).grid;
  assert.equal(recipe.watchRule, rule, id);
  assert(searchWindows && windows.length === searchWindows.length);
  const blockedBefore = windows.filter((w) =>
    then.some((p) => !preservesR100PatrolWindows({ sight: finished }, p, [w])),
  );
  // A whole group may already have left the old lane before station
  // repairs. Only outposts can receive a final endpoint correction, so
  // reconstruct the lane pass by undoing those turns and nothing else.
  const turned = new Set(searchTurns?.map((entry) => entry.group));
  const atForks = after.map((p, i) => {
    if (!turned.has(p.watch!.group)) return p;
    assert.equal(p.watch?.duty, 'outpost');
    assert.deepEqual(p.spawn, then[i]!.spawn);
    return then[i]!;
  });
  const afterPost = windows.filter((w) =>
    atForks.some((p) => !preservesR100PatrolWindows({ sight: finished }, p, [w])),
  );
  assert(afterPost.every((w) => blockedBefore.includes(w)), id + ' new post obstructs a station');
  const piles = [...layoutA.kindlingNodes, ...layoutA.contaminantNodes];
  const exit = layoutA.extractionPoint;
  const missed = windows.filter((w) => {
    const dist = (p: typeof w.seat) => Math.hypot(p.x - w.seat.x, p.y - w.seat.y);
    const nearest = piles.reduce((a, b) => dist(b.position) <= dist(a.position) ? b : a);
    return nearest.id !== w.id || dist(nearest.position) > GAME_CONSTANTS.LOOT.SEARCH_RADIUS ||
      dist(exit.position) <= Math.min(exit.triggerRadius, dist(nearest.position)) ||
      !surfaceRay(current, w.seat, nearest.position, 0, 0, keeperEyeHeight, searchTargetHeight);
  });
  const failures = new Set([...missed, ...afterPost]);
  if (failures.size) console.error(id, JSON.stringify({
    prior: blockedBefore.map((w) => w.id), after: afterPost.map((w) => w.id),
    missed: missed.map((w) => w.id), turns: searchTurns,
  }));
  const moved = searchWindows.filter((w, i) => !isDeepStrictEqual(w.seat, windows[i]!.seat));
  const retimed = searchWindows.filter((w, i) => w.startMs !== windows[i]!.startMs);
  assert.equal(!!searchCoverage, !!moved.length, id);
  assert(searchWindows.every((w, i) => w.id === windows[i]!.id && w.durationMs >= 2400 &&
    w.startMs >= 0 && w.startMs + w.durationMs <= 60000));
  for (const change of [...moved, ...retimed])
    assert([...failures].some((w) => w.id === change.id), id + ' changed a clear station');
  for (const post of after) for (const sight of [originalGrid, finished])
    assert(preservesR100PatrolWindows({ sight }, post, searchWindows), id + ' unsafe final search: ' + post.id);
  if (id === 'ruptured-film/severe/20261225') {
    const pile = 'r100-kindling-contested-1';
    assert(missed.some((w) => w.id === pile));
    assert.deepEqual(searchWindows.find((w) => w.id === pile)?.seat, { x: 1212, y: 1492 });
  }
  if (id === 'cinder-ridge/severe/426618553') {
    const station = 'r100-kindling-deep-2';
    assert.deepEqual(searchTurns, [{ node: station, group: 7 }]);
    assert.deepEqual(searchWindows.find((w) => w.id === station), {
      id: station, seat: { x: 2644, y: 1188 }, startMs: 0, durationMs: 2400,
    });
    assert(searchCoverage);
    assert.equal(prior.world.metadata.attempt, 5);
  }
  if (!independent && !extensions) {
    const expected = repairs[id] ?? [];
    assert.equal(afterPost.length, expected.length, id + ' pre-repair count');
    for (const [suffix, x, y, startMs] of expected) {
      const station = 'r100-' + suffix;
      assert(afterPost.some((w) => w.id === station), id + ' ' + station);
      assert.deepEqual(searchWindows.find((w) => w.id === station), {
        id: station, seat: { x, y }, startMs, durationMs: 2400,
      }, id);
    }
    if (id === 'ruptured-film/severe/13') {
      assert.deepEqual(searchTurns, [{ node: 'r100-contaminant-deep-2', group: 10 }]);
      // The shortcut pair also moves from rule 2 onwards, independently from the
      // two outpost turns that rescue the original search window.
      assert.deepEqual(replacedPatrols?.map(p => p.watch?.group), rule !== 1 ? [4,4,10,10] : [10,10]);
      for (const old of replacedPatrols!.filter(p => p.watch!.group === 10)) {
        const current = after.find((p) => p.id === old.id)!;
        const last = old.patrol.waypoints[1]!;
        assert.equal(old.watch?.group, 10);
        assert.deepEqual(current.spawn, old.spawn);
        assert.deepEqual(current.patrol.waypoints[1], { col: last.col, row: last.row + 2 });
      }
    }
  }
  let previewHash = '-';
  if (grade === 'severe') {
    if (!independent && !extensions) {
      const preview = executeRiftGeneration({
        kind: 'departure',
        generation: createR100WeatherPreviewRecipe(world, seed, grade, weather),
      });
      assert(preview.world?.native);
      previewHash = preview.identity.signature;
      assert.notEqual(previewHash, now.identity.signature, id);
      equal(preview.layout, prior.layout, 'weather-only layout and original watches');
      equal(preview.world.native.surface, current, 'weather-only surface');
    }
  }
  const changed = new Set<number>(),
    groups = new Set<number>();
  const from: string[] = [],
    to: string[] = [];
  assert.equal(then.length, after.length);
  for (const [index, post] of after.entries()) {
    const old = then[index]!;
    const watch = post.watch!;
    groups.add(watch.group);
    if (isDeepStrictEqual(post, old)) continue;
    if (grade !== 'severe') assert.deepEqual(post.spawn, old.spawn, id);
    equal(stable(post), stable(old), 'patrol budget, type or movement');
    changed.add(watch.group);
    from.push(old.watch!.duty);
    to.push(watch.duty);
    const [a, b] = post.patrol.waypoints.map((v) => ({ x: (v.col + 0.5) * 8, y: (v.row + 0.5) * 8 }));
    assert(a && b && post.patrol.waypoints.length === 2 && post.patrolRules);
    assert.deepEqual(post.spawn, post.patrol.waypoints[0], id);
    const dx = b.x - a.x,
      dy = b.y - a.y;
    assert(dx * dx + dy * dy > 0);
    assert.equal(surfaceLayerStep(current, a, b, 0), 0, id);
    assert.equal(surfaceLayerStep(current, b, a, 0), 0, id);
    assert.equal(bodyDisplacementFraction(finished, a, 10, 10, dx, dy), 1, id);
    assert.equal(bodyDisplacementFraction(finished, b, 10, 10, -dx, -dy), 1, id);
    // Recreate the core before expansion. The original expedition gate used
    // its body grid, including solid rocks. A post must also clear the
    // furnished surface, including the openings and both levels of the bridge.
    assert(windows.length && windows.every((w) => w.durationMs >= 2400), id);
    // The moved guard must leave every previously valid gap open. A guard
    // repairing an existing obstruction may also require a different time.
    // The resulting intervals have already been tested on both grids above.
    const repaired = searchTurns?.some((t) => t.group === watch.group);
    const protectedWindows = repaired
      ? windows.filter((w) => !failures.has(w) || preservesR100PatrolWindows({ sight: finished }, old, [w]))
      : windows;
    for (const sight of [originalGrid, finished])
      assert(preservesR100PatrolWindows({ sight }, post, protectedWindows), id + ' obstructs an earlier search');
  }
  output.push(
    [
      world,
      grade,
      seed,
      prior.identity.signature,
      previewHash,
      now.identity.signature,
      groups.size,
      after.length,
      changed.size,
      from.length,
      from.join('+') || '-',
      to.join('+') || '-',
      windows.length,
      failures.size,
      retimed.length,
      moved.length,
      missed.length,
      blockedBefore.length,
      afterPost.length,
      turned.size,
      ...(independent ? [Number(!rerolled)] : []),
    ].join(','),
  );
}
assert.equal(list.length, retryOnly ? 1 : extensions ? 54 : all ? (independent ? 30 : 90) : issues ? Object.keys(repairs).length : 9);
console.log(output.join('\n'));
