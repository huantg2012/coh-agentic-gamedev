/** Each independent series has a request that exhausted all content
 * retries on its original geometry. This diagnostic never enters production. Compare the old rules on
 * the eventual proposal, and check the unpaired revision-15 trip separately. */
import assert from 'node:assert/strict';
import { mix32 } from '@/generation/seed-fork';
import { createNativeAutoCandidate } from '@/generation/world-study/native-auto-generation';
import { nativeAutoInputForGeometrySeed } from '@/generation/world-study/native-auto-recipe';
import type { NativeSpatialAttemptTrace } from '@/generation/world-study/native-spatial-generation';
import type { WorldProductionRecipeV3 } from '@/generation/world-study/production-recipe';
import type { RiftGenerationWire } from '@/generation/rift-generation-protocol';
import { completeNativeSpatialCandidate } from '@/generation/world-study/r100-production-map';
import {
  preservesR100PatrolWindows,
  type R100PatrolWindow,
} from '@/generation/world-study/r100-patrol-windows';
import { TileGrid } from '@/systems/tile-grid';

export const differentLayout = (replication: boolean) =>
  replication ? 'cinder-ridge/severe/616303327' : 'crystal-fibre/severe/2435346600';

export function replayAcceptedProposal(
  prior: RiftGenerationWire,
  current: RiftGenerationWire,
  original: WorldProductionRecipeV3,
) {
  const { enemyAppearance, ...recipe } = original;
  const seed = recipe.requestedSeed;
  const old = prior.world,
    now = current.world;
  assert(old?.native?.surface && now?.native?.surface && recipe.nativeAuto);
  const ridge = seed === 616303327;
  const geometry = (i: number) => (i === 0 ? seed : mix32(seed, 'native-auto-geometry-v1:' + i));
  const content = (i: number, n: number) => mix32(seed, 'native-auto-content-v1:' + i + ':' + n);
  assert.equal(prior.identity.signature, ridge ? '4a89993d' : 'a01d0e6c');
  assert.equal(old.metadata.attempt, ridge ? 8 : 0);
  assert.equal(old.native.geometrySeed, geometry(ridge ? 2 : 0));
  assert.equal(old.metadata.effectiveSeed, ridge ? content(2, 3) : seed);
  const windows = (old.native.diagnostics.expedition as { patrolWindows: R100PatrolWindow[] }).patrolWindows;
  const pile = windows.find((w) => w.id === 'r100-kindling-deep-' + (ridge ? 2 : 1));
  assert(pile);
  const sight = new TileGrid(prior.layout.tileMap, old.native.surface);
  assert(prior.layout.enemySpawns.some((p) => !preservesR100PatrolWindows({ sight }, p, [pile])));
  assert.equal(now.metadata.attempt, ridge ? 12 : 5);
  assert.equal(now.metadata.effectiveSeed, seed);
  const { rejected } = now.metadata;
  assert.deepEqual(rejected.slice(0, old.metadata.attempt), old.metadata.rejected);
  const added = rejected.slice(old.metadata.attempt);
  assert.deepEqual(
    added.map((r) => r.seed),
    ridge
      ? [content(2, 3), ...[3, 4, 5].map(geometry)]
      : [seed, ...[1, 2, 3].map((i) => content(0, i)), geometry(1)],
  );
  assert.equal(
    added[0]!.reason,
    'candidate 0: No complete 2400ms search window after furnishing: ' + pile.id,
  );
  if (!ridge)
    for (const r of added.slice(1, 4)) assert.match(r.reason, /^candidate 0: No complete search window:/);
  for (const r of added.slice(ridge ? 1 : 4)) assert.match(r.reason, /^Automatic joint assignment rejected:/);
  const index = ridge ? 6 : 2;
  const geometrySeed = geometry(index);
  assert.equal(geometrySeed, now.native.geometrySeed);
  // Run the measured proposal once using the pre-weather recipe. Do not
  // feed it any geometry, deployed members, or fabricated rejection history.
  const trace: NativeSpatialAttemptTrace = {
    geometrySeed,
    proposalBudget: 1,
    layoutProposals: 0,
    geometryEvaluations: 0,
    fullCandidates: 0,
    feedbackBases: [],
    candidates: [],
    deploymentRejections: [],
    stopReason: 'searching',
  };
  const started = performance.now();
  const checkpoint = () => assert(performance.now() - started < 60000);
  const fit = nativeAutoInputForGeometrySeed(recipe.nativeAuto, recipe.nativeDefinition, geometrySeed, {
    index,
    count: 8,
    refitLand: false,
  });
  const policy = {
    ...fit.policy,
    maxPlacementStates: Math.floor(recipe.nativeAuto.policy.maxPlacementStates / 16),
  };
  const proposal = createNativeAutoCandidate(recipe, { ...fit, policy }, trace, checkpoint);
  const outcome = completeNativeSpatialCandidate(recipe, proposal, {
    attempt: 0,
    trace,
    attempts: [trace],
    rejected: [],
    checkpoint,
    retry: {},
    contentSeed: seed,
  });
  assert(outcome.accepted && outcome.map.native?.surface);
  return outcome.map;
}

/** Only the last attempt has an old-rule counterpart. Compare every
 * remaining native field, including all measurements on this proposal. */
export function lastAttemptOnly<T extends { diagnostics: { nativeSpatial?: unknown } }>(
  data: T,
  expected: number,
) {
  const spatial = data.diagnostics.nativeSpatial as {
    attempts: { geometrySeed: number; stopReason: string }[];
  };
  assert.equal(spatial.attempts.length, expected);
  assert.equal(spatial.attempts.at(-1)?.stopReason, 'selected');
  return {
    ...data,
    diagnostics: {
      ...data.diagnostics,
      nativeSpatial: { ...spatial, attempts: spatial.attempts.slice(-1) },
    },
  };
}
