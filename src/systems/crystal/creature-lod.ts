import * as T from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type CreatureLevel = 0 | 1 | 2;
type Levels =
  | readonly [T.BufferGeometry, T.BufferGeometry]
  | readonly [T.BufferGeometry, T.BufferGeometry, T.BufferGeometry];
const levels = new WeakMap<T.BufferGeometry, Levels>();

// SkeletonUtils.clone shares the immutable vertex streams, but each clone
// selects its own index stream. Don't copy any of this into Object3D.userData.
export function pairLevels(near: T.BufferGeometry, far: T.BufferGeometry, distant?: T.BufferGeometry) {
  const all: Levels = distant ? [near, far, distant] : [near, far];
  for (const geometry of all) levels.set(geometry, all);
}

export function geometryLevels(geometry: T.BufferGeometry) {
  return levels.get(geometry);
}

// An unsimplified part, e.g. a small eye, retains its last available mesh.
export function geometryAt(geometry: T.BufferGeometry, level: CreatureLevel) {
  const all = levels.get(geometry);
  return all ? (all[level] ?? all[1]) : geometry;
}

function withIndex(near: T.BufferGeometry, index: T.BufferAttribute) {
  const far = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(near.attributes)) far.setAttribute(name, attribute);
  far.setIndex(index);
  far.boundingBox = near.boundingBox;
  far.boundingSphere = near.boundingSphere;
  return far;
}

// Extras name additional accessors in the same GLB. Loading them once keeps
// level changes off the network and leaves the rig and materials in place.
export async function prepareLevels({ scene, parser }: GLTF) {
  const jobs: Promise<void>[] = [];
  const seen = new Set<T.BufferGeometry>();
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh) || seen.has(o.geometry)) return;
    const geometry: T.BufferGeometry = o.geometry;
    seen.add(geometry);
    const { cohFar, cohFar2 } = geometry.userData;
    if (!Number.isInteger(cohFar)) return;
    const read = async (id: number) => withIndex(geometry, await parser.getDependency('accessor', id));
    jobs.push(
      Promise.all([read(cohFar), Number.isInteger(cohFar2) ? read(cohFar2) : undefined]).then(
        ([far, distant]) => pairLevels(geometry, far, distant),
      ),
    );
  });
  await Promise.all(jobs);
}

// Joint-local vertex order stays identical across all index streams.
export function mergeLevels(geometry: T.BufferGeometry, parts: T.BufferGeometry[]) {
  if (!parts.some((p) => levels.has(p))) return;
  function merged(level: CreatureLevel) {
    const index: number[] = [];
    let offset = 0;
    for (const part of parts) {
      const local = geometryAt(part, level).index!;
      for (let i = 0; i < local.count; i++) index.push(offset + local.getX(i));
      offset += part.getAttribute('position').count;
    }
    return withIndex(
      geometry,
      offset < 65535 ? new T.Uint16BufferAttribute(index, 1) : new T.Uint32BufferAttribute(index, 1),
    );
  }
  pairLevels(geometry, merged(1), parts.some((p) => levels.get(p)?.[2]) ? merged(2) : undefined);
}

export function creatureDetail(roots: T.Object3D[]) {
  const entries: { mesh: T.Mesh; pair: Levels }[] = [];
  for (const root of roots)
    root.traverseVisible((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const pair = levels.get(mesh.geometry);
      if (pair) entries.push({ mesh, pair });
    });
  const maxLevel: CreatureLevel = entries.some((e) => e.pair[2]) ? 2 : entries.length ? 1 : 0;
  let current: CreatureLevel | undefined;
  function set(value: CreatureLevel) {
    if (current === value) return;
    for (const { mesh, pair } of entries) mesh.geometry = pair[value] ?? pair[1];
    current = value;
  }
  return {
    available: entries.length > 0,
    maxLevel,
    set,
  };
}
