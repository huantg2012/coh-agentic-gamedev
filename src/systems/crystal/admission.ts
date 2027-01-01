import type { TitanRules } from '@/generation/world-study/field-pressure';
import type { ModelBank } from './models';
import type { GeneratedRiftLayout } from '@/generation/types';
import { hydrateR100MasterWorld, type R100NativeWorldData } from '@/generation/world-study/r100-native-data';
import { createContaminantSourceRegions } from '@/generation/contaminant-source-regions';
import { TileGrid } from '../tile-grid';
import { createRiftHostManifest } from '../rift-host-manifest';
import { installR100PreparedGameplay, r100NativePreparationIdentity } from '../r100-world/prepared-gameplay';
import { selectMasterSourceCells } from '../r100-world/source-cells';
import type { R100WorldPresentation } from '../r100-world-presentation';

const ready = new WeakMap<GeneratedRiftLayout, R100WorldPresentation>();

export function discardCrystal(layout: GeneratedRiftLayout) {
  ready.get(layout)?.disposeUnconsumed();
}

export async function loadCrystalModels(
  signal?: AbortSignal,
  world = 'crystal-fibre',
  onProgress?: (fraction: number) => void,
  titan?: TitanRules['kind'],
): Promise<ModelBank> {
  signal?.throwIfAborted();
  const [{ loadRemnants, prepareKeeper }, { prepareSiteTextures }] = await Promise.all([
    import('./runtime'),
    import('./rift-structures'),
  ]);
  signal?.throwIfAborted();
  // Normally this reuses the boot promise. If boot fell back to the older
  // figure after a timeout, recover the full skeleton alongside the hands.
  const [models] = await Promise.all([
    loadRemnants(signal, world, onProgress, titan),
    prepareKeeper(),
    prepareSiteTextures(),
  ]);
  signal?.throwIfAborted();
  return models;
}

export async function prepareCrystal(
  native: R100NativeWorldData, layout: GeneratedRiftLayout, signal?: AbortSignal, prepared?: ModelBank,
  titan?: TitanRules['kind'],
) {
  // Fresh trips and cold R16 recovery may already have loaded the models.
  // Presentation and gameplay still bind only to the admitted layout.
  const models = prepared ?? await loadCrystalModels(signal, native.definition.profile, undefined, titan);
  const { CrystalRuntime } = await import('./runtime');
  signal?.throwIfAborted();
  discardCrystal(layout);
  const world = hydrateR100MasterWorld(native, layout);
  const sourceCells = selectMasterSourceCells(world);
  const sourceRegions = createContaminantSourceRegions({
    grid: new TileGrid(layout.tileMap),
    spawn: layout.spawnPoint,
    nodes: [...layout.kindlingNodes, ...layout.contaminantNodes],
    seed: layout.seed,
  });
  const release = installR100PreparedGameplay(layout, native, {
    identity: r100NativePreparationIdentity(native),
    sourceCells,
    sourceRegions,
    hostManifest: createRiftHostManifest(layout, native.hostTileMap, undefined, true),
  });
  function detach() {
    signal?.removeEventListener('abort', cancel);
    ready.delete(layout);
  }
  function cancel() {
    if (ready.get(layout) !== presentation) return;
    detach();
    release();
  }
  const presentation: R100WorldPresentation = {
    world,
    sourceRegions,
    disposeUnconsumed: cancel,
    takePaintGenome() {
      throw new Error('Crystal colonies use spatial contact, not pixel masks');
    },
    createRuntime(context) {
      if (ready.get(layout) !== presentation || context.layout !== layout) throw new Error('Stale crystal layout');
      detach();
      try {
        return new CrystalRuntime(context, world, sourceCells, models);
      } catch (error) {
        release();
        throw error;
      }
    },
  };
  ready.set(layout, presentation);
  signal?.addEventListener('abort', cancel, { once: true });
}

export function crystalPresentation(layout: GeneratedRiftLayout) {
  const presentation = ready.get(layout);
  if (!presentation) throw new Error('Crystal layout was not prepared');
  return presentation;
}
