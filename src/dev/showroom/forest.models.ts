import * as T from 'three';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import type { GeneratedRiftLayout } from '@/generation/types';
import { growCrystalSpace } from '@/generation/world-study/crystal-space';
import {
  buildNativeVolume,
  NATIVE_VOLUME_FAMILY_SEQUENCE,
  NATIVE_VOLUME_SHAPE_PROFILES,
  NATIVE_VOLUME_V4_PROFILES,
  type NativeVolumeSpec,
} from '@/generation/world-study/native-volume-geometry';
import { TileType } from '@/types/game-types';
import { growForest, forestRock } from '@/systems/crystal/forest';
import type { Registry } from './catalog';

const names: Record<string, string> = {
  sky: '日蚀天幕',
  bed: '起伏林床',
  crystal: '晶林主簇',
  grass: '晶草',
  silk: '发光细丝',
  stone: '碎石',
  cords: '垂须',
  absence: '空间空洞',
  'folded-slab': '折叠岩片',
  'fibre-knot': '纤维结',
  'broken-shell': '碎壳',
  'granular-ridge': '颗粒岩脊',
  'membrane-rim': '膜缘',
  'gel-flow': '凝胶流',
  'rib-vault': '肋拱',
  'pleated-sheet': '褶片',
  'cellular-shell': '胞壳',
  'lobed-cushion': '瓣垫',
  'monolith-buttress': '岩柱',
  'terrace-shelf': '阶台',
  'pleated-tear': '撕裂褶片',
  'fracture-fan': '裂扇',
  'fallen-bundle': '倒伏束',
  'clamp-bank': '钳形岸',
  'torn-sheet': '破片',
  'compressed-wedge': '压缩楔',
  'porous-break': '多孔断层',
  'settled-sheet': '沉积片',
  'settled-fan': '沉积扇',
  'settled-bundle': '沉积束',
  'settled-clamp': '沉积钳',
};
export default function forest({ add }: Registry) {
  const cols = 22,
    rows = 22,
    tileSize = 32;
  const tiles = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) => {
      const d = Math.hypot(x - 10, y - 10);
      return d < 2.25 || d > 9 ? TileType.VOID : TileType.FLOOR;
    }),
  );
  const { layout, space } = growCrystalSpace(
    { seed: 763, tileMap: { cols, rows, tileSize, tiles } } as unknown as GeneratedRiftLayout,
    false,
  );
  const scene = new T.Scene(),
    context = '晶化林床';
  const source = 'src/systems/crystal/forest.ts';
  const forest = growForest(scene, { layout, crystalSpace: space, meshes: [] } as unknown as MasterWorld);
  const tick = (t: number) => forest.update(160, 160, t);
  forest.dome.name = 'sky';
  const groups = new Map<string, T.Object3D[]>();
  const hollow = new Set(forest.hollowParts);
  for (const root of scene.children) {
    const key = hollow.has(root) ? 'absence' : root === forest.bed ? 'bed' : root.name || 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(root);
  }
  for (const [id, roots] of groups) {
    add({
      id: 'forest/' + id,
      group: '环境',
      name: names[id] ?? id,
      source: id === 'absence' ? 'src/systems/crystal/absences.ts' : source,
      context,
      roots,
      tick,
      pitch: 0.42,
    });
  }
  // Include native topology variants, even reliefs skipped by the blocking-only forest pass.
  const variants: Partial<NativeVolumeSpec>[] = [
    ...NATIVE_VOLUME_FAMILY_SEQUENCE.map((family) => ({ family })),
    ...NATIVE_VOLUME_SHAPE_PROFILES.map((shapeProfile) => ({
      constructionVersion: 3 as const,
      shapeProfile,
    })),
    ...NATIVE_VOLUME_V4_PROFILES.map((shapeProfile) => ({ constructionVersion: 4 as const, shapeProfile })),
  ];
  variants.forEach((variant, i) => {
    const low = variant.shapeProfile?.startsWith('settled-');
    const mesh = buildNativeVolume({
      family: 'folded-slab',
      id: i + 1,
      seed: 129,
      x: 0,
      y: 0,
      rotation: 0,
      length: 105,
      width: 66,
      height: low ? 5 : 37,
      thickness: 4,
      fold: 0.58,
      branches: 5,
      opening: 0.48,
      distortion: 0.48,
      blocking: low ? 0 : 1,
      ...variant,
    });
    const key = mesh.spec.shapeProfile ?? mesh.spec.family;
    const root = new T.Mesh(forestRock(mesh), forest.bed.material);
    add({
      id: 'terrain/' + key,
      name: names[key] ?? key,
      group: '地貌',
      source: 'src/generation/world-study/native-volume-geometry.ts',
      context: '地形生成器 · 样本',
      roots: [root],
      pitch: 0.55,
    });
  });
}
