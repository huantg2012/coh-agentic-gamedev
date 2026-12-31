/** TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-early-draft.ts */
import assert from 'node:assert/strict';
import type { RiftGenerationClient } from '@/generation/rift-generation-client';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { hydrateRiftGeneration } from '@/generation/rift-generation-protocol';
import { createEarlyWorkshopRecipe } from '@/generation/world-study/r100-package';
import { earlyPreview, readDraft, serialize, sourceOf } from '@/dev/map-workshop/draft';
import { editFacility } from '@/dev/map-workshop/facilities';
import { loadWorkshopMap } from '@/dev/map-workshop/load';
import { fromProduction } from '@/dev/map-workshop/model';
import { compileTrial } from '@/dev/map-workshop/trial-map';

// Historical and current records of crystal-fibre/low/2 from rift-space-r15.csv
// on either side of 196daeb92. Freeze both signatures, not just the geometry.
const source = sourceOf('crystal-fibre', 'low', 2);
const earlier = createEarlyWorkshopRecipe(source.world, source.seed, source.grade);
const old = executeRiftGeneration({ kind: 'departure', generation: earlier });
assert.equal(old.identity.signature, '649b652f');
assert.equal(old.world!.metadata.signature, 'a9d9aa24');
const base = fromProduction(source, earlier, hydrateRiftGeneration(old).world!, 0);
const edited = editFacility(base, 'bridge', 'toggle');
edited.weather = { ...base.weather, sky: 'snow' };
const { siteRule, ...original } = serialize(edited);
assert.equal(siteRule, 1);
const attempts: number[] = [];
let current: typeof old | undefined;
const client: Pick<RiftGenerationClient, 'generate'> = {
  async generate(input) {
    assert(input.kind === 'departure' && input.generation.version === 3);
    const rule = input.generation.relief?.siteRule ?? 1;
    attempts.push(rule);
    const wire = rule === 1 ? old : (current ??= executeRiftGeneration(input));
    assert.deepEqual(input.generation, wire.identity.generation);
    return wire;
  },
};
const open = (data?: unknown) => {
  attempts.length = 0;
  return loadWorkshopMap(
    client,
    source,
    new AbortController().signal,
    data ? readDraft(JSON.stringify(data)) : undefined,
    15,
  );
};
const fresh = await open();
assert.equal(fresh.load.requests, 1);
assert(fresh.load.elapsed >= 0);
assert.deepEqual(attempts, [2]);
assert.equal(fresh.wire.identity.signature, '8f96f1e3');
assert.equal(fresh.next.record.meta.signature, '587a8e25');
assert(!earlyPreview(fresh.next));
const imported = await open(original);
assert.deepEqual(attempts, [2, 1]);
assert(earlyPreview(imported.next));
assert.equal(imported.load.requests, 2);
assert.equal(imported.wire, old);
assert.deepEqual(serialize(imported.restored), serialize(edited));
const exported = serialize(imported.restored);
const trial = compileTrial(imported.wire, JSON.stringify(exported));
assert.equal(trial.map.native.surface.decks.length, 0);
assert.equal(trial.map.native.surface.weather!.sky, 'snow');
assert.equal((await open(exported)).wire, old);
assert.deepEqual(attempts, [1]);
await assert.rejects(open({ ...original, signature: '00000000' }), /不一致/);
assert.deepEqual(attempts, [2, 1]);
await assert.rejects(open({ ...original, siteRule: 2 }), /不一致/);
assert.deepEqual(attempts, [2]);
await assert.rejects(open({ ...serialize(fresh.next), siteRule: undefined, locks: '' }), /格式/);
assert.deepEqual(attempts, [2]);
assert.throws(() => compileTrial(fresh.wire, JSON.stringify(exported)), /不一致/);
if (process.argv.includes('--fixture')) console.log(JSON.stringify(original));
else console.log('修订 15 的两种底图签名、旧草案恢复、导出与试玩均通过，错配和损坏文件均被拒绝。');
