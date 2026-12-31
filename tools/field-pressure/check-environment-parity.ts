/** Compare complete v15/v16 records, except the explicitly versioned fields.
 * Generate both without a browser. The costs below are diagnostic, not a
 * benchmark. A change to a different seat never authorizes a reroll. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { archivedWeather } from '@/dev/map-workshop/archive';
import { sourceOf } from '@/dev/map-workshop/draft';
import { generationTiming } from '@/dev/map-workshop/generation-timing';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { createR100DistrictRecipe, createR100EnvironmentRecipe } from '@/generation/world-study/r100-package';
import type { RiftGenerationStep } from '@/generation/rift-generation-protocol';
import type { EnemySpawnData } from '@/types/map-types';

const all = process.argv.includes('--all');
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
const original = new Map(csv('rift-space-r15').map((read) => [key(read), read('identity')]));
const independent = process.argv.includes('--independent');
const list = all
  ? csv('rift-space-r16' + (independent ? '-independent' : ''))
  : csv('rift-space-r15').filter((r) => r('seed') === '156');
const output = [
  'world,grade,seed,revision15,revision16,teams,patrols,changed_teams,changed_members,old_posts,new_posts,windows',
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
  const prior = executeRiftGeneration({
    kind: 'departure',
    generation: createR100DistrictRecipe(world, seed, grade),
  });
  const recipe = createR100EnvironmentRecipe(world, seed, grade, all ? archivedWeather(col) : undefined);
  const steps: RiftGenerationStep[] = [];
  const now = executeRiftGeneration({ kind: 'departure', generation: recipe }, (step) => steps.push(step));
  assert(prior.world?.native?.surface && now.world?.native?.surface);
  if (!independent) assert.equal(prior.identity.signature, original.get(id), id + ' r15');
  if (all) assert.equal(now.identity.signature, col('identity'), id + ' r16');
  const timeline = generationTiming(steps, now.generationMs);
  assert(timeline && timeline.attempts.length === now.world.metadata.attempt + 1, id);
  assert(Math.abs(timeline.phases.reduce((sum, p) => sum + p.ms, 0) - now.generationMs) < 0.001);
  const { enemySpawns: then, ...layoutA } = prior.layout;
  const { enemySpawns: after, ...layoutB } = now.layout;
  equal(layoutA, layoutB, 'world layout and pickups');
  const { signature: a, ...metaA } = prior.world.metadata;
  const { signature: b, ...metaB } = now.world.metadata;
  equal(metaA, metaB, 'accepted/rejected seeds and extraction');
  equal(prior.world.hostTileMap, now.world.hostTileMap, 'host tile map');
  const { algorithmRevision: oldRev, packageHash: oldHash, surface: before, ...nativeA } = prior.world.native;
  const { algorithmRevision: rev, packageHash: hash, surface: current, ...nativeB } = now.world.native;
  assert.equal(oldRev, 15);
  assert.equal(rev, 16);
  assert.notEqual(oldHash, hash);
  const { weather: oldWeather, ...modelA } = before;
  const { weather, ...modelB } = current;
  assert(!oldWeather);
  assert.deepEqual(weather, recipe.weather);
  equal(modelA, modelB, 'surface and facilities');
  equal(nativeA, nativeB, 'physical field, pollution, patrol windows, supply and route checks');
  const windows = (nativeB.diagnostics.expedition as { patrolWindows: { seat: { x: number; y: number } }[] })
    .patrolWindows;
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
    assert.equal(grade, 'severe', id);
    equal(stable(post), stable(old), 'patrol budget, type or movement');
    changed.add(watch.group);
    from.push(old.watch!.duty);
    to.push(watch.duty);
    const [a, b] = post.patrol.waypoints.map((v) => ({ x: (v.col + 0.5) * 8, y: (v.row + 0.5) * 8 }));
    assert(a && b && post.patrolRules);
    const dx = b.x - a.x,
      dy = b.y - a.y;
    assert(dx * dx + dy * dy > 0);
    for (const { seat } of windows) {
      const t = Math.max(0, Math.min(1, ((seat.x - a.x) * dx + (seat.y - a.y) * dy) / (dx * dx + dy * dy)));
      assert(
        Math.hypot(seat.x - a.x - t * dx, seat.y - a.y - t * dy) > post.patrolRules.sight + 8,
        id + ' obstructs an earlier search',
      );
    }
  }
  output.push(
    [
      world,
      grade,
      seed,
      prior.identity.signature,
      now.identity.signature,
      groups.size,
      after.length,
      changed.size,
      from.length,
      from.join('+') || '-',
      to.join('+') || '-',
      windows.length,
    ].join(','),
  );
}
assert.equal(list.length, all ? (independent ? 30 : 90) : 9);
console.log(output.join('\n'));
