import type { RiftGenerationClient } from '@/generation/rift-generation-client';
import { hydrateRiftGeneration } from '@/generation/rift-generation-protocol';
import {
  createEarlyWorkshopRecipe,
  createR100AutomaticRecipe,
  createR100ProductionRecipe,
} from '@/generation/world-study/r100-package';
import type { readDraft } from './draft';
import { fromProduction, type Source } from './model';

/** Older v2 drafts did not identify which of the two revision-15 site rules
 * they used. Only a mismatched base signature can trigger a second generation.
 * Never retry a failed edit, a cancelled request or a worker error. */
export async function loadWorkshopMap(
  client: Pick<RiftGenerationClient, 'generate'>,
  source: Source,
  signal: AbortSignal,
  imported?: ReturnType<typeof readDraft>,
) {
  const start = performance.now();
  let requests = 0;
  const { world, seed, grade } = source;
  const revision14 = () => createR100AutomaticRecipe(world, seed, grade, true, true);
  const current = () => createR100ProductionRecipe(world, seed, grade);
  const preview = () => createEarlyWorkshopRecipe(world, seed, grade);
  let candidates = [current];
  if (imported?.revision === 14) candidates = [revision14];
  else if (imported?.siteRule === 1) candidates = [preview];
  else if (imported && imported.siteRule === undefined) candidates.push(preview);

  for (const create of candidates) {
    signal.throwIfAborted();
    const generation = create();
    requests++;
    const wire = await client.generate({ kind: 'departure', generation }, signal);
    signal.throwIfAborted();
    const data = hydrateRiftGeneration(wire);
    if (!data.world) throw new Error('缺少正式关卡数据。');
    if (imported && imported.signature !== data.world.metadata.signature) continue;
    const next = fromProduction(source, generation, data.world, wire.generationMs);
    const restored = imported ? imported.restore(next) : next;
    return { wire, next, restored, load: { requests, elapsed: performance.now() - start } };
  }
  throw new Error('正式生成结果与草案底图不一致，已停止导入。');
}
