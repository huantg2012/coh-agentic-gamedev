import { prepareLevels } from './creature-lod';
import type * as T from 'three';
import type { TitanRules } from '@/generation/world-study/field-pressure';
import { currentView } from '@/generation/world-study/first-person';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// The first-person pass, the forest and the showroom share the exact same
// imports. Never render these neutral sources directly or move their bones.
export type ForestModel = { root: T.Object3D; clips: T.AnimationClip[] };
export type ModelBank = ReadonlyMap<string, ForestModel>;
export const modelFiles = ['remnants', 'arms', 'lantern', 'bearer', 'choir'] as const;

export const titanFile = (kind: TitanRules['kind']) => 'titans/' + kind + '.glb';

type FileId = (typeof modelFiles)[number];
const basinFiles = { bearer: 'diver', choir: 'cantor', remnants: 'beasts' } as const;
const kilnFiles = { bearer: 'stoker', choir: 'reader', remnants: 'beasts' } as const;

export function fieldFile(file: FileId, world = 'crystal-fibre') {
  if (world === 'ruptured-film' && file !== 'arms' && file !== 'lantern')
    return 'basin/' + basinFiles[file] + '.glb';
  if (world === 'cinder-ridge' && file !== 'arms' && file !== 'lantern')
    return 'cinder/' + kilnFiles[file] + '.glb';
  return 'crystal/' + file + '.glb';
}

/** The showroom opens several banks. Each cast must see the same five slots
 * as a single expedition. In particular, only the keeper is shared. */
export function fieldModels(models: ModelBank, world: string) {
  const selected = new Map<string, ForestModel>();
  for (const id of modelFiles) {
    const path = fieldFile(id, world);
    const entry = models.get(path);
    if (!entry) throw new Error('缺少裂隙模型 ' + path);
    selected.set(path, entry);
  }
  return selected;
}

const worlds = Object.keys(currentView);

export function modelWorld(models: ModelBank, file: FileId) {
  const world = worlds.find((id) => models.has(fieldFile(file, id)));
  if (!world) throw new Error('裂隙缺少模型 ' + file);
  return world;
}

export function source(models: ModelBank, file: FileId) {
  return models.get(fieldFile(file, modelWorld(models, file)))!;
}

export function part(parent: T.Object3D, name: string) {
  const node = parent.getObjectByName(name);
  if (!node) throw new Error('裂隙缺少部件 ' + name);
  return node;
}

export function loadRemnants(
  signal?: AbortSignal,
  world = 'crystal-fibre',
  onProgress?: (fraction: number) => void,
  titan?: TitanRules['kind'],
): Promise<ModelBank> {
  return loadBank(modelFiles, world, signal, onProgress, titan);
}

/** A route inspection needs the patrols, without a keeper or a titan. */
export function loadPatrolModels(world: string, signal: AbortSignal): Promise<ModelBank> {
  return loadBank(['remnants', 'bearer', 'choir'], world, signal);
}

async function loadBank(
  files: readonly FileId[],
  world: string,
  signal?: AbortSignal,
  onProgress?: (fraction: number) => void,
  titan?: TitanRules['kind'],
): Promise<ModelBank> {
  const loader = new GLTFLoader();
  const models = new Map<string, ForestModel>();
  const paths = files.map((id) => fieldFile(id, world));
  // Old expeditions and the two lighter grades carry no giant in their recipe.
  if (titan) paths.push(titanFile(titan));
  await Promise.all(
    paths.map(async (path) => {
      const response = await fetch(import.meta.env.BASE_URL + path, { signal });
      if (!response.ok) throw new Error('未能读取裂隙模型 ' + path);
      const gltf = await loader.parseAsync(await response.arrayBuffer(), '');
      await prepareLevels(gltf);
      const { scene, animations } = gltf;
      signal?.throwIfAborted();
      models.set(path, { root: scene, clips: animations });
      onProgress?.(models.size / paths.length);
    }),
  );
  const animals = source(models, 'remnants').root;
  for (const [id, n] of [
    ['Hound', 4],
    ['Loom', 8],
  ] as const) {
    const rig = part(animals, id);
    for (let i = 0; i < n; i++) {
      part(rig, id + 'Leg' + i);
      part(rig, id + 'Shin' + i);
    }
    for (const joint of ['Mask', ...(id === 'Hound' ? ['Tail', 'Jaw', 'EarL', 'EarR'] : ['Spinner'])])
      part(rig, id + joint);
  }
  if (files.includes('arms')) {
    for (const node of ['ArmL', 'ArmR', 'GloveL', 'GloveR', 'SleeveL', 'SleeveR'])
      part(source(models, 'arms').root, node);
    for (const node of ['Bail', 'Cage', 'Grip', 'Glass', 'Wick']) part(source(models, 'lantern').root, node);
  }
  for (const file of ['bearer', 'choir'] as const) {
    const { root, clips } = source(models, file);
    for (const node of ['Eye', 'Mask', 'FootL', 'FootR', 'CrystalLow', 'CrystalMedium', 'CrystalSevere'])
      part(root, node);
    for (const action of ['Idle', 'Walk', 'Windup', 'Strike', 'Recover']) {
      if (!clips.some((c) => c.name === action && c.duration > 0))
        throw new Error(file + ' 缺少动作 ' + action);
    }
  }
  return models;
}
