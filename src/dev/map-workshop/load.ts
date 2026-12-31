import type { RiftGenerationClient } from '@/generation/rift-generation-client';
import { generationTiming } from './generation-timing';
import {
  hydrateRiftGeneration,
  type ReportGenerationStep,
  type RiftGenerationStep,
} from '@/generation/rift-generation-protocol';
import {
  createEarlyWorkshopRecipe,
  createR100AutomaticRecipe,
  createR100ProductionRecipe,
  createR100DistrictRecipe,
  createR100EnvironmentRecipe,
  createR100WeatherPreviewRecipe,
} from '@/generation/world-study/r100-package';
import { sameClimate, sampleClimate } from '@/generation/world-study/rift-climate';
import { currentClimate } from '@/generation/world-study/rift-weather';
import { earlyDraftClimate } from './early-climate';
import type { ArchiveRef } from './archive';
import type { readDraft } from './draft';
import { fromProduction, type Source } from './model';

/** Some early drafts omit the revision-15 site rule or revision-16 climate.
 * Only a mismatched base signature can trigger a second generation.
 * Never retry a failed edit, a cancelled request or a worker error. */
export async function loadWorkshopMap(
  client: Pick<RiftGenerationClient, 'generate'>,
  source: Source,
  signal: AbortSignal,
  imported?: ReturnType<typeof readDraft>,
  version?: 15 | 16,
  archive?: ArchiveRef,
  progress?: ReportGenerationStep,
) {
  const start = performance.now();
  let requests = 0;
  const { world, seed, grade } = source;
  const revision14 = () => createR100AutomaticRecipe(world, seed, grade, true, true);
  const district = () => createR100DistrictRecipe(world, seed, grade);
  const environment = () => {
    if (imported && !imported.watchRule)
      return createR100WeatherPreviewRecipe(world, seed, grade, imported.baseWeather);
    if (!imported && !archive) return createR100ProductionRecipe(world, seed, grade);
    return createR100EnvironmentRecipe(
      world, seed, grade, imported?.baseWeather ?? archive?.weather, imported?.watchRule ?? archive?.watchRule,
    );
  };
  const current = () => createR100ProductionRecipe(world, seed, grade);
  const preview = () => createEarlyWorkshopRecipe(world, seed, grade);
  const revision = imported?.revision ?? version;
  let candidates = [current];
  if (revision === 14) candidates = [revision14];
  else if (revision === 16) {
    candidates = [environment];
    if (imported && imported.watchRule === undefined && imported.baseWeather === undefined) {
      const original = earlyDraftClimate(world, grade);
      if (original && !sameClimate(original, currentClimate(world, grade)))
        candidates.push(() => createR100WeatherPreviewRecipe(world, seed, grade, sampleClimate(original, seed)));
    }
  } else if (revision === 15) {
    candidates = imported?.siteRule === 1 ? [preview] : [district];
    if (imported && imported.siteRule === undefined) candidates.push(preview);
  }

  for (const create of candidates) {
    signal.throwIfAborted();
    const generation = create();
    requests++;
    const steps: RiftGenerationStep[] = [];
    const wire = await client.generate({ kind: 'departure', generation }, signal, (step) => {
      steps.push(step);
      progress?.(step);
    });
    signal.throwIfAborted();
    if (archive && archive.identity !== wire.identity.signature)
      throw Error('验收时的天气已还原，但生成结果与图集不同。请先核对代码版本。');
    const data = hydrateRiftGeneration(wire);
    if (!data.world) throw new Error('缺少正式关卡数据。');
    if (imported && imported.signature !== data.world.metadata.signature) continue;
    const next = fromProduction(source, generation, data.world, wire.generationMs);
    const restored = imported ? imported.restore(next) : next;
    const timing = generationTiming(steps, wire.generationMs);
    return {
      wire,
      next,
      restored,
      load: { requests, elapsed: performance.now() - start, timing, identity: wire.identity.signature },
    };
  }
  throw new Error('正式生成结果与草案底图不一致，已停止导入。');
}
