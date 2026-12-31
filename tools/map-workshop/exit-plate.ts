/** Offline illustration of the same measured walk as the editor. Only the
 * display coordinates are rounded. All visibility and timing comes from
 * the full precision run. The endpoint can be selected but is not scored. */
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { directExit } from '@/dev/map-workshop/direct-exit';
import { fromProduction, type Source } from '@/dev/map-workshop/model';
import { inspect } from '@/dev/map-workshop/terrain';
import { draftPatrols } from '@/dev/map-workshop/draft-patrols';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { createR100EnvironmentRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';

type Recipe = ReturnType<typeof createR100EnvironmentRecipe>;
type Region = ReturnType<typeof createR100ProductionMap>;

function record(source: Source, recipe: Recipe, map: Region) {
  const field = fromProduction(source, recipe, map, 0);
  const route = directExit(field, inspect(field));
  assert(route);
  const { frames, result, identified, reference } = route;
  const guards = draftPatrols(field).map((p, i) => {
    const buffer = Buffer.alloc(frames.length * 4);
    for (const [f, frame] of frames.entries()) {
      buffer.writeUInt16LE(Math.round(frame.xyAngle[i * 3]! * 10), f * 4);
      buffer.writeUInt16LE(Math.round(frame.xyAngle[i * 3 + 1]! * 10), f * 4 + 2);
    }
    return { id: p.id, group: p.watch!.group, path: buffer.toString('base64') };
  });
  const round = (p: number) => Number(p.toFixed(2));
  const road = frames.map((s) => [round(s.x), round(s.y), Number(s.yaw.toFixed(4))]);
  const scene = {
    guards,
    identified,
    reference,
    front: frames.map((f) => f.identified),
    wide: frames.map((f) => f.reference),
  };
  return { result, road, scene };
}

export function exitPlate(source: Source, recipe: Recipe, map: Region, col: (k: string) => string) {
  assert.equal(source.grade, 'severe');
  assert.equal(recipe.watchRule, 3);
  const now = record(source, recipe, map);
  const { openingSight, referenceRadiusPx, walkMs } = now.result;
  assert.equal(walkMs, +col('direct_walk_ms'));
  assert.equal(now.result.seen, +col('reference_seen'));
  assert.equal(now.result.gapMs, +col('reference_gap_ms'));
  assert.equal(openingSight.seen, +col('fog_seen'));
  assert.equal(openingSight.gapMs, +col('fog_gap_ms'));
  const targets = ['r100-kindling-safe-1', col('cache'), 'r100-contaminant-contested-1'].map((id) => {
    const p = [...map.layout.kindlingNodes, ...map.layout.contaminantNodes].find((n) => n.id === id);
    assert(p, id);
    return [p.position.x, p.position.y];
  });
  let before;
  if (+col('changed_members')) {
    const recipe2 = createR100EnvironmentRecipe(source.world, source.seed, source.grade, recipe.weather, 2);
    const old = createR100ProductionMap(recipe2);
    assert.equal(generatedRiftIdentity(old.layout, recipe2, old).signature, col('rule2_identity'));
    const prior = record(source, recipe2, old);
    assert.deepEqual(prior.road, now.road);
    assert.equal(prior.result.openingSight.gapMs, +col('rule2_fog_gap_ms'));
    assert.equal(prior.result.openingSight.seen, +col('rule2_fog_seen'));
    const moved = old.layout.enemySpawns.filter((p, i) => !isDeepStrictEqual(map.layout.enemySpawns[i], p));
    assert.equal(moved.length, +col('changed_members'));
    // Only transmit the tracks that changed. An unchanged track can still
    // be obscured by terrain, so retain both complete visibility timelines.
    const guards = prior.scene.guards.filter((p, i) => !isDeepStrictEqual(p, now.scene.guards[i]));
    before = { ...prior.scene, guards };
  }
  return {
    road: now.road,
    current: now.scene,
    before,
    radii: [openingSight.radiusPx, referenceRadiusPx],
    targets,
  };
}
