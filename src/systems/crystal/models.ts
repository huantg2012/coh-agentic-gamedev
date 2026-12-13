import type * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// The first-person pass, the forest and the showroom share the exact same
// imports. Never render these neutral sources directly or move their bones.
export type ForestModel = { root: T.Object3D; clips: T.AnimationClip[] };
export type ModelBank = ReadonlyMap<string, ForestModel>;
export const modelFiles = ['remnants', 'arms', 'lantern', 'bearer', 'choir'] as const;

export function source(models: ModelBank, file: (typeof modelFiles)[number]) {
  const asset = models.get('crystal/' + file + '.glb');
  if (!asset) throw new Error('晶化林床缺少模型 ' + file);
  return asset;
}

export function part(parent: T.Object3D, name: string) {
  const node = parent.getObjectByName(name);
  if (!node) throw new Error('晶化林床缺少部件 ' + name);
  return node;
}

export async function loadRemnants(signal?: AbortSignal): Promise<ModelBank> {
  const loader = new GLTFLoader();
  const models = new Map<string, ForestModel>();
  await Promise.all(
    modelFiles.map(async (id) => {
      const path = 'crystal/' + id + '.glb';
      const response = await fetch(import.meta.env.BASE_URL + path, { signal });
      if (!response.ok) throw new Error('未能读取晶化林床的模型 ' + id);
      const { scene, animations } = await loader.parseAsync(await response.arrayBuffer(), '');
      signal?.throwIfAborted();
      models.set(path, { root: scene, clips: animations });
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
  for (const node of ['ArmL', 'ArmR', 'GloveL', 'GloveR', 'SleeveL', 'SleeveR'])
    part(source(models, 'arms').root, node);
  for (const node of ['Bail', 'Cage', 'Grip', 'Glass', 'Wick']) part(source(models, 'lantern').root, node);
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
