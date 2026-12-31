// Used by check-districts.ts --exit. Rebuild rule 2 at exactly the same
// request and weather as rule 3. Never infer a deployment change from a hash.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { sourceOf } from '@/dev/map-workshop/draft';
import { fromProduction } from '@/dev/map-workshop/model';
import { inspect } from '@/dev/map-workshop/terrain';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { createR100EnvironmentRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import type { WorldProductionRecipeV3 } from '@/generation/world-study/production-recipe';
import type { EnemySpawnData } from '@/types/map-types';
import { checkDirectExit } from '../map-workshop/check-direct-exit';
import { measureCrossing } from './traverse';

type Production = ReturnType<typeof createR100ProductionMap>;

function personnel({ spawn, watch, patrol, facing, ...enemy }: EnemySpawnData) {
  const { waypoints, ...rhythm } = patrol;
  const { duty, ...formation } = watch!;
  return { ...enemy, formation, rhythm };
}
function original({ layout, metadata }: Production) {
  const ledger = new Map(metadata.replacedPatrols?.map((p) => [p.id, p]));
  return layout.enemySpawns.map((p) => ledger.get(p.id) ?? p);
}

export function compareExit(world: string, recipe: WorldProductionRecipeV3, map: Production) {
  const source = sourceOf(world, recipe.gradeDefinition.id, recipe.requestedSeed);
  assert.equal(source.grade, 'severe');
  assert.equal(recipe.watchRule, 3);
  const previous = createR100EnvironmentRecipe(world, source.seed, source.grade, recipe.weather, 2);
  const old = createR100ProductionMap(previous);
  const { enemySpawns: before, walkableMask: oldMask, ...older } = old.layout;
  const { enemySpawns: after, walkableMask: newMask, ...newer } = map.layout;
  const same = (x: unknown, y: unknown, what: string) => assert(isDeepStrictEqual(x, y), what);
  same(
    [old.metadata.effectiveSeed, old.metadata.attempt],
    [map.metadata.effectiveSeed, map.metadata.attempt],
    'accepted request or retry count',
  );
  same(older, newer, 'terrain, spawn, exit or supplies');
  assert(old.native?.crystalSpace && map.native?.crystalSpace);
  const { packageHash: hash1, ...first } = old.native;
  const { packageHash: hash2, ...current } = map.native;
  same(first, current, 'native terrain, weather, structures, pollution, stations or routes');
  same(old.hostTileMap, map.hostTileMap, 'host map');
  same(before.map(personnel), after.map(personnel), 'guard identity, patrol speed or formation');
  same(original(old), original(map), 'original patrols');
  const changes = after.filter((p, i) => !isDeepStrictEqual(p, before[i]));
  const groups = [...new Set(changes.map((p) => p.watch!.group))].sort((a, b) => a - b);
  const seats = map.metadata.searchWindows!;
  const oldSeats = old.metadata.searchWindows!;
  assert.equal(seats.length, oldSeats.length);
  const field = fromProduction(source, recipe, map, 0);
  const now = checkDirectExit(field, inspect(field), map, recipe);
  const earlier = measureCrossing(old.layout, old.native.crystalSpace, previous.gradeDefinition);
  assert.equal(now.walkMs, earlier.walkMs, 'crossing duration');
  const members = changes.length;
  const prior = generatedRiftIdentity(old.layout, previous, old).signature;
  if (!members) {
    same(map.metadata.replacedPatrols, old.metadata.replacedPatrols, 'deployment ledger');
    same(seats, oldSeats, 'search windows');
    assert.equal(earlier.seen, now.seen);
    assert.equal(earlier.gapMs, now.gapMs);
    assert.equal(earlier.openingSight.seen, now.openingSight.seen);
    assert.equal(earlier.openingSight.gapMs, now.openingSight.gapMs);
  }
  return {
    rule2_identity: prior,
    changed_groups: groups.join('+') || '-',
    changed_members: members,
    changed_searches: seats.filter((s, i) => !isDeepStrictEqual(s, oldSeats[i])).length,
    rule2_reference_seen: earlier.seen,
    rule2_reference_gap_ms: earlier.gapMs,
    rule2_fog_seen: earlier.openingSight.seen,
    rule2_fog_gap_ms: earlier.openingSight.gapMs,
    reference_seen: now.seen,
    reference_gap_ms: now.gapMs,
    direct_walk_ms: now.walkMs,
  };
}
