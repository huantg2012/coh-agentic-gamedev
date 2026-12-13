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
import { growForest, forestRock, mineralVein, randomStream } from '@/systems/crystal/forest';
import { saltDrift } from '@/systems/crystal/drift';
import type { Registry } from './catalog';

const names: Record<string, string> = {
  sky: '云隙天幕',
  bed: '潮湿林床与水纹',
  crystal: '鲸肋晶树 · 树身',
  grass: '盐穗晶草',
  silk: '发光细丝',
  stone: '剥落的页岩',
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
    if (root === forest.drift.cloud) continue;
    const key = hollow.has(root) ? 'absence' : root === forest.bed ? 'bed' : root.name || 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(root);
  }
  // One hollow with its actual tree and neighbours makes a legible turntable
  // exhibit. The study link uses the production map instead of this sampler.
  const eye = space.hollows[0]!;
  const island = new T.Mesh(new T.CylinderGeometry(172, 147, 23, 54, 2), forest.bed.material);
  island.position.set(eye.x, -11.6, eye.z);
  const cutaway: T.Object3D[] = [island, ...forest.hollowParts];
  const m = new T.Matrix4(),
    ink = new T.Color(),
    pos = new T.Vector3();
  for (const obj of scene.children) {
    if (!(obj instanceof T.InstancedMesh) || hollow.has(obj) || obj === forest.drift.cloud) continue;
    const within: number[] = [];
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      pos.setFromMatrixPosition(m);
      if (Math.hypot(pos.x - eye.x, pos.z - eye.z) < 167) within.push(i);
    }
    if (!within.length) continue;
    const sample = new T.InstancedMesh(obj.geometry, obj.material, within.length);
    within.forEach((index, i) => {
      obj.getMatrixAt(index, m);
      obj.getColorAt(index, ink);
      sample.setMatrixAt(i, m);
      sample.setColorAt(i, ink);
    });
    cutaway.push(sample);
  }
  add({
    id: 'grove',
    name: '裂隙 · 失声潮林',
    group: '环境',
    source,
    context,
    roots: cutaway,
    tick,
    pitch: 0.25,
  });
  for (const model of Object.values(forest.models)) {
    add({
      id: 'ford/' + model.id,
      name: model.label,
      group: '环境',
      source: 'src/systems/crystal/ford.ts',
      context: context + (model.distant ? ' · 林界之外' : ' · 林间'),
      roots: model.parts.map(({ geometry, material }) => new T.Mesh(geometry, material)),
      pitch: model.distant ? 0.09 : ['shelf', 'steps', 'seam'].includes(model.id) ? 0.61 : 0.23,
      tick: model.animated ? tick : undefined,
    });
  }
  // The full 384-unit field would reduce each grain to a subpixel. Keep
  // actual grain size, wind, rotation and fade in a smaller viewing volume.
  const sampleDrift = saltDrift(randomStream(725), 52, 22, 96);
  add({
    id: 'air/salt',
    name: '潮风浮盐',
    group: '环境',
    source: 'src/systems/crystal/drift.ts',
    context: context + ' · 局部风场',
    roots: [sampleDrift.cloud],
    tick: (time) => sampleDrift.update(0, 0, time, 0.58),
  });
  const variantsByTree = [
    ['hook', '垂钩'],
    ['fork', '分杈'],
    ['lean', '横生'],
  ] as const;
  for (const { tree, materials, variant } of forest.canopy) {
    const [id, label] = variantsByTree[variant]!;
    const roots = [tree.crystal, tree.cords, tree.silk, tree.graft].map(
      (geo, i) => new T.Mesh(geo, materials[i]!),
    );
    add({
      id: 'canopy/' + id,
      name: '鲸肋林 · ' + label,
      group: '环境',
      source: 'src/systems/crystal/nacre.ts',
      context,
      roots,
      tick,
      pitch: 0.08,
    });
    if (variant === 0)
      add({
        id: 'canopy/graft',
        name: '树脊嵌晶',
        group: '环境',
        source: 'src/systems/crystal/inlay.ts',
        context,
        roots: [roots[3]!],
      });
  }
  const pieces = [
    ['wall', '吞光壁', 'crystal-absence'],
    ['drift', '空洞浮屑', 'absence-drift'],
    ['crown', '空洞冠岩', 'absence-crown'],
    ['wake', '牵丝与断晶', 'absence-wake'],
  ] as const;
  for (const [id, name, key] of pieces) {
    const roots = forest.hollowParts.filter((o) => o.name === key);
    if (!roots.length) throw new Error('缺少空洞部件 ' + key);
    add({
      id: 'absence/' + id,
      name,
      group: '环境',
      context,
      source: 'src/systems/crystal/absences.ts',
      roots,
      tick,
    });
  }
  const splinters = groups
    .get('crystal')!
    .find((o) => o instanceof T.InstancedMesh && !o.geometry.index) as T.InstancedMesh;
  const geode = new T.InstancedMesh(splinters.geometry, splinters.material, 5);
  const core = new T.Object3D();
  for (let i = 0; i < geode.count; i++) {
    const a = 2.4 * i;
    core.position.set(0.61 * Math.cos(a), 0, -0.64 * Math.sin(a));
    core.rotation.set(0, 0.29 * Math.sin(a), -0.49 - 0.067 * i, 'YXZ');
    core.scale.set(0.62 - 0.05 * i, 3.94 - 0.55 * i, 0.59);
    core.updateMatrix();
    geode.setMatrixAt(i, core.matrix);
    geode.setColorAt(i, new T.Color(i % 3 ? 0xdbe4e3 : 0xf8f5ea));
  }
  add({
    id: 'forest/quartz',
    name: '断生晶簇',
    group: '环境',
    source: 'src/systems/crystal/inlay.ts',
    context,
    roots: [geode],
  });
  for (const [id, batch] of groups) {
    if (id === 'graft' || id.startsWith('ford/')) continue;
    let roots = batch;
    if (['crystal', 'cords', 'silk', 'grass', 'stone'].includes(id)) {
      roots = [];
      const kinds = new Set<T.BufferGeometry>();
      // Pull the cluster from a populated cell. Boundary cells can contain
      // just one instance or several unrelated tufts at opposite corners.
      for (const obj of [...batch].sort(
        (a, b) => (b instanceof T.InstancedMesh ? b.count : 0) - (a instanceof T.InstancedMesh ? a.count : 0),
      )) {
        if (!(obj instanceof T.InstancedMesh) || kinds.has(obj.geometry)) continue;
        const isTree = ['crystal', 'cords', 'silk'].includes(id);
        if (id === 'crystal' && !obj.geometry.index) continue;
        kinds.add(obj.geometry);
        const limit = isTree
          ? 1
          : Math.min(id === 'grass' ? (obj.geometry.attributes.position!.count > 24 ? 1 : 6) : 3, obj.count);
        const origin = new T.Vector3(),
          m = new T.Matrix4(),
          c = new T.Color();
        const p = new T.Vector3();
        let first = 0,
          n = 1;
        for (let i = 0; i < obj.count && n < limit; i++) {
          obj.getMatrixAt(i, m);
          origin.setFromMatrixPosition(m);
          let run = 1;
          while (run < limit && i + run < obj.count) {
            obj.getMatrixAt(i + run, m);
            if (p.setFromMatrixPosition(m).distanceTo(origin) > (id === 'grass' ? 2.2 : 5.1)) break;
            run++;
          }
          if (run > n) {
            first = i;
            n = run;
          }
        }
        const single = new T.InstancedMesh(obj.geometry, obj.material, n);
        for (let i = 0; i < n; i++) {
          obj.getMatrixAt(first + i, m);
          if (i === 0) origin.setFromMatrixPosition(m);
          if (isTree) m.identity();
          else m.setPosition(new T.Vector3().setFromMatrixPosition(m).sub(origin));
          single.setMatrixAt(i, m);
          obj.getColorAt(first + i, c);
          single.setColorAt(i, c);
        }
        single.computeBoundingSphere();
        roots.push(single);
        if (isTree) break;
      }
    }
    if (id === 'bed') {
      const patch = new T.PlaneGeometry(131, 95, 38, 31).rotateX(-Math.PI / 2);
      roots = [new T.Mesh(patch, forest.bed.material)];
    }

    add({
      id: 'forest/' + id,
      group: '环境',
      name: names[id] ?? id,
      source:
        id === 'sky'
          ? 'src/systems/crystal/cloud-break.ts'
          : id === 'absence'
            ? 'src/systems/crystal/absences.ts'
            : id === 'bed'
              ? source
              : 'src/systems/crystal/nacre.ts',
      context,
      roots,
      tick: ['sky', 'absence', 'grass', 'silk', 'cords', 'bed'].includes(id) ? tick : undefined,
      pitch: id === 'bed' ? 0.74 : id === 'sky' ? -0.32 : 0.29,
      yaw: id === 'sky' ? Math.atan2(-1, -0.46) : undefined,
    });
  }
  // Show the whole native shape library. The production recipe selects a subset.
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
      // Sample separate outcrops, or the same crack repeats at the
      // centre of every plate in the world-space ground material.
      x: 96 + (i % 5) * 176,
      y: 96 + Math.floor(i / 5) * 147,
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
    if (!low)
      mineralVein(mesh, root.geometry, 1, (x, y, z, w, h, lean, yaw, tint, d = w) => {
        const point = new T.InstancedMesh(splinters.geometry, splinters.material, 1);
        core.position.set(x, y, z);
        core.rotation.set(0, yaw, lean, 'YXZ');
        core.scale.set(w, h, d);
        core.updateMatrix();
        point.setMatrixAt(0, core.matrix);
        point.setColorAt(0, new T.Color(tint));
        root.add(point);
      });
    add({
      id: 'terrain/' + key,
      name: names[key] ?? key,
      group: '地貌',
      source: 'src/generation/world-study/native-volume-geometry.ts',
      context: '地形生成器 · 样本',
      roots: [root],
      pitch: low ? 0.84 : 0.39,
      yaw: low ? -0.27 : -0.59,
    });
  });
}
