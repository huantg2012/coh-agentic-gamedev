// node --import tsx tools/native-spatial/check-structure-distance.ts
import assert from 'node:assert/strict';
import { createR100DistrictRecipe } from '@/generation/world-study/r100-package';
import { nativeAutoInputForGeometrySeed } from '@/generation/world-study/native-auto-recipe';
import { createNativeAutoCandidate } from '@/generation/world-study/native-auto-generation';
import { evaluateNativeSpatialGeometry, type NativeSpatialGeometryDiagnostic } from '@/generation/world-study/native-spatial-measure';

const seed = 156, recipe = createR100DistrictRecipe('crystal-fibre', seed, 'severe');
const input = nativeAutoInputForGeometrySeed(recipe.nativeAuto!, recipe.nativeDefinition, seed, { index: 0, count: 8, refitLand: false });
const { geometry, groups } = createNativeAutoCandidate(recipe, input, {
  geometrySeed: seed, proposalBudget: 1, layoutProposals: 0, geometryEvaluations: 0, fullCandidates: 0,
  candidates: [], feedbackBases: [], deploymentRejections: [], stopReason: 'searching',
}, () => {});
assert.equal(groups.rejected.length, 0);
assert(groups.structures.some(s => s.kind === 'hole') && groups.exteriorVoidCells > 0);
const solid = groups.structures.find(s => s.kind === 'solid')!;
assert(solid.boundary.length > 0);

function measure(selection: typeof groups, reuse: boolean, expectedQueries: number) {
  let calls = 0, masks: NativeSpatialGeometryDiagnostic | undefined;
  const gate = evaluateNativeSpatialGeometry({
    ...geometry, solidDistance(p) { calls++; return geometry.solidDistance(p); },
  }, selection, input.nativeSpatial.policy, input.nativeSpatial.world,
  undefined, undefined, observation => { masks = observation; }, true, reuse ? 'qualified-native-auto' : undefined);
  assert.equal(calls, expectedQueries);
  assert(masks);
  return { gate, masks };
}
const all = geometry.supportedCount;
assert.deepEqual(measure(groups, true, 0), measure(groups, false, all));
// An omitted solid is still physically present even if its structure failed
// qualification. Both an explicit rejection and partial groups must fall back.
const partial = { ...groups, structures: groups.structures.filter(s => s !== solid) };
const rejected = { ...groups, rejected: [{ id: solid.id, reasons: ['solid-effective-area-too-small'] }] };
for (const other of [partial, rejected]) assert.deepEqual(measure(other, true, all), measure(other, false, all));
console.log('Physical and structural distances agree on all masks and metrics for', all, 'body centres');
