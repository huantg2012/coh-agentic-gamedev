import type { CreatureKind } from '@/systems/crystal/creature-screen';
import { prepareLevels } from '@/systems/crystal/creature-lod';
import { outfitModels } from '@/systems/outfit/catalog';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { practiceFile } from '@/systems/crystal/keeper-gear';
import { prepareKeeperTakes } from './keeper-takes';

export const categories = ['角色', '怪物', '装备', '装置', '环境', '地貌', '源文件'] as const;
export type Category = (typeof categories)[number];

// Preserve existing inspection URLs and history without registering copies of
// a retired mesh alongside its replacement.
export function resolveModelId(id: string) {
  switch (id) {
    case 'landmark/pile':
      return 'landmark/fractured-fibres';
    case 'landmark/ground-item':
      return 'landmark/flake';
    case 'landmark/bundle':
      return 'landmark/splinter';
    default:
      return id;
  }
}
export interface PoseTake {
  name: string;
  seconds: number;
  sample: (seconds: number) => void;
}
export interface Exhibit {
  id: string;
  name: string;
  group: Category;
  source: string;
  context: string;
  roots: T.Object3D[];
  /** World-scale body used even when inspecting a metre-scale GLB in the workshop. */
  lod?: { kind: CreatureKind; key?: string };
  thumbnail?: string;
  load?: () => Promise<void>;
  workshopKind?: 'weapon' | 'apparel';
  /** References remain addressable by ID, outside the workshop's working list. */
  workshopType?: '武器' | '在研武器' | '防具' | '污染物' | '母型' | '已归档';
  workshopSection?: string;
  tryOn?: () => void;
  tick?: (time: number, dt: number) => void;
  /** Seekable, time-based pose sample, in seconds. It is not a baked GLB clip. */
  previewSeconds?: number;
  /** Named, seekable performances using the same joint solvers as the game. */
  takes?: PoseTake[];
  pivots?: T.Object3D[];
  motion?: { root: T.Object3D; clips: T.AnimationClip[] };
  /** Live held props can open directly at the player’s viewpoint. */
  nearCamera?: T.PerspectiveCamera;
  pitch?: number;
  yaw?: number;
}

export function modelKeywords({ name, id, source, group, context }: Exhibit) {
  const basin = context.startsWith('破膜盆地') || id.startsWith('basin/');
  const kilns = context.startsWith('余烬脊') || id.startsWith('cinder/');
  const rift = context.startsWith('晶化林床') || id.startsWith('terrain/') || id.startsWith('crystal/');
  return [
    name,
    id,
    group,
    context,
    source,
    basin ? '裂隙 悬潮船墓 破膜盆地' : kilns ? '裂隙 倒灰窑场 余烬脊' : rift ? '裂隙 失声潮林 晶化林床' : '',
  ]
    .join(' ')
    .toLowerCase();
}

export function findModel(entries: Exhibit[], query: string) {
  const id = resolveModelId(query.trim().toLowerCase());
  if (!id) return undefined;
  // Preserve the pre-grade bookmarks by localized species name, too.
  return (
    entries.find((e) => e.id.toLowerCase() === id) ??
    entries.find((e) => e.name.toLowerCase() === id) ??
    entries.find((e) => e.group === '怪物' && e.name === id + ' · 中污染')
  );
}
export type Asset = { root: T.Object3D; clips: T.AnimationClip[] };
export interface Registry {
  add: (entry: Exhibit) => void;
  assets: Map<string, Asset>;
  outfitAssets: Map<string, () => Promise<Asset>>;
  warn: (message: string) => void;
}

async function read(path: string, version: number): Promise<Asset> {
  const url = import.meta.env.BASE_URL + path.split('/').map(encodeURIComponent).join('/') + '?v=' + version;
  const ext = path.split('.').pop()?.toLowerCase();
  if (ext === 'glb' || ext === 'gltf') {
    const gltf = await new GLTFLoader().loadAsync(url);
    await prepareLevels(gltf);
    return { root: gltf.scene, clips: gltf.animations };
  }
  if (ext === 'fbx') {
    const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
    const root = await new FBXLoader().loadAsync(url);
    return { root, clips: root.animations };
  }
  if (ext === 'obj') {
    const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
    return { root: await new OBJLoader().loadAsync(url), clips: [] };
  }
  const loader =
    ext === 'ply'
      ? new (await import('three/examples/jsm/loaders/PLYLoader.js')).PLYLoader()
      : new (await import('three/examples/jsm/loaders/STLLoader.js')).STLLoader();
  const geometry = await loader.loadAsync(url);
  if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
  return {
    root: new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: geometry.hasAttribute('color') })),
    clips: [],
  };
}

export function meshes(roots: T.Object3D[]) {
  const list: T.Mesh[] = [];
  for (const root of roots)
    root.traverseVisible((o) => {
      if (o instanceof T.Mesh && (!(o instanceof T.InstancedMesh) || o.count)) list.push(o);
    });
  return list;
}

export async function collect() {
  const entries: Exhibit[] = [],
    errors: string[] = [];
  const registry: Registry = {
    assets: new Map(),
    outfitAssets: new Map(),
    warn: (message) => errors.push(message),
    add(entry) {
      if (entries.some((other) => other.id === entry.id)) throw new Error('重复的模型编号 ' + entry.id);
      // Environmental previews are evaluated at absolute time. Give them a
      // seekable inspection window even where the motion has no natural loop.
      if (entry.tick && entry.context.startsWith('晶化林床')) entry.previewSeconds ??= 30;
      entries.push(entry);
    },
  };
  const files: { path: string; version: number }[] = await (
    await fetch(import.meta.env.BASE_URL + 'showroom-models.json', { cache: 'no-store' })
  ).json();
  for (const { path, version } of files) {
    // Load the inventory on demand. The supplied thumbnail is a studio render of this GLB.
    const id = path.match(/^outfit\/([a-z0-9_]+)\.glb$/)?.[1];
    if (id && outfitModels.has(id)) {
      registry.outfitAssets.set(id, () => read(path, version));
      continue;
    }
    try {
      registry.assets.set(path, await read(path, version));
    } catch (e) {
      registry.warn(path + ' · ' + e);
    }
  }
  // These synchronous providers share one workshop prop. Let the existing
  // outfit provider own its exhibit and the remaining catalogue stay lazy.
  const practice = await registry.outfitAssets.get('crowbar_plain')?.();
  if (practice) registry.assets.set(practiceFile, practice);
  const sources = import.meta.glob<{ default: (r: Registry) => void }>('/src/**/*.models.ts', {
    eager: true,
  });
  for (const [path, provider] of Object.entries(sources)) {
    try {
      provider.default(registry);
    } catch (e) {
      registry.warn(path + ' · ' + e);
      console.error(e);
    }
  }
  const keeper = entries.find((entry) => entry.id === 'keeper');
  const dressed = registry.assets.get('haven/keeper-v3.glb');
  if (keeper && dressed && practice) prepareKeeperTakes(keeper, dressed, practice);
  registry.assets.delete(practiceFile);
  for (const [path, asset] of registry.assets) {
    // A raw crystal file contains mutually exclusive inlays or two separate
    // hands. Never animate the neutral rig from which the exhibits clone.
    const human = /^(crystal\/(bearer|choir)|cinder\/(stoker|reader)|basin\/(diver|cantor))\.glb$/.test(path);
    const beasts = path === 'cinder/beasts.glb' || path === 'basin/beasts.glb';
    const arms = path === 'crystal/arms.glb';
    const root = human || arms ? cloneRig(asset.root) : beasts ? asset.root.clone() : asset.root;
    if (beasts) {
      for (const part of root.getObjectsByProperty('isMesh', true)) {
        const grade = part.userData.ashGrade ?? part.userData.basinGrade;
        if (grade && grade !== 'medium') part.removeFromParent();
      }
      root.getObjectByName('Loom')!.position.x = 25;
      root.getObjectByName('Hound')!.position.x = -23;
    }
    if (human) {
      for (const grade of ['Low', 'Severe']) root.getObjectByName('Crystal' + grade)?.removeFromParent();
    }
    const parts = root.children.filter((child) => meshes([child]).length);
    const items = parts.length > 1 ? [root, ...parts] : [root];
    const used = new Set<string>();
    items.forEach((part, i) => {
      const label = i ? part.name || '分组 ' + i : path.split('/').pop()!;
      const key = path + (i ? '/' + label : '');
      const id = used.has(key) ? key + '-' + i : key;
      used.add(id);
      const clips =
        arms && i ? asset.clips.filter((clip) => clip.name === 'Flex' + part.name.slice(-1)) : asset.clips;
      const mixer = new T.AnimationMixer(root);
      if (clips[0]) mixer.clipAction(clips[0]).play();
      registry.add({
        id,
        name: label,
        group: '源文件',
        pitch: arms ? 1.23 : undefined,
        context: human ? '原始资产 · 中污染' : i ? '独立节点' : '原始资产',
        source: 'public/' + path,
        roots: [part],
        motion: clips.length ? { root, clips } : undefined,
        tick: clips.length ? (t) => mixer.setTime(t) : undefined,
      });
    });
  }
  entries.sort((a, b) => categories.indexOf(a.group) - categories.indexOf(b.group));
  return { entries, errors, assets: registry.assets };
}
