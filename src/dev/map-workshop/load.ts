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
import { earlyDraftWeather } from './early-climate';
import type { ArchiveRef } from './archive';
import type { readDraft } from './draft';
import { fromProduction, type Source } from './model';

/** Some revision-15 drafts predate the site rule. Only a mismatched base
 * signature can trigger a second generation. Early revision-16 drafts
 * without base weather have a known table, independent of the live rolls. */
export async function loadWorkshopMap(
  client: Pick<RiftGenerationClient, 'generate'>,
  source: Source,
  signal: AbortSignal,
  imported?: ReturnType<typeof readDraft>,
  version?: 15 | 16,
  archive?: ArchiveRef,
  progress?: ReportGenerationStep,
  weatherSeed?: number,
) {
  const start = performance.now();
  let requests = 0;
  const { world, seed, grade } = source;
  const revision14 = () => createR100AutomaticRecipe(world, seed, grade, true, true);
  const district = () => createR100DistrictRecipe(world, seed, grade);
  const current = () => createR100ProductionRecipe(world, seed, grade, weatherSeed);
  const environment = () => {
    if (imported && !imported.watchRule)
      return createR100WeatherPreviewRecipe(world, seed, grade, imported.baseWeather ?? earlyDraftWeather(world, grade, seed));
    if (!imported && !archive) return current();
    return createR100EnvironmentRecipe(
      world, seed, grade, imported?.baseWeather ?? archive?.weather, imported?.watchRule ?? archive?.watchRule,
      imported?.siteRule === 3 ? 3 : 2,
    );
  };
  const preview = () => createEarlyWorkshopRecipe(world, seed, grade);
  const revision = imported?.revision ?? version;
  let candidates = [current];
  if (revision === 14) candidates = [revision14];
  else if (revision === 16) {
    candidates = [environment];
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
