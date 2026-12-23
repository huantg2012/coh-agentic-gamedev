import * as T from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

type Levels = readonly [T.BufferGeometry, T.BufferGeometry];
const levels = new WeakMap<T.BufferGeometry, Levels>();

// Keep the lookup off Object3D.userData. SkeletonUtils.clone copies the pose
// and reuses the two geometries. Different actors can select different levels.
export function pairLevels(near: T.BufferGeometry, far: T.BufferGeometry) {
  const pair: Levels = [near, far];
  levels.set(near, pair);
  levels.set(far, pair);
}

export function geometryLevels(geometry: T.BufferGeometry) {
  return levels.get(geometry);
}

function pairIndices(near: T.BufferGeometry, index: T.BufferAttribute) {
  const far = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(near.attributes)) far.setAttribute(name, attribute);
  far.setIndex(index);
  far.boundingBox = near.boundingBox;
  far.boundingSphere = near.boundingSphere;
  pairLevels(near, far);
}

// glTF extras point to a second index accessor. The GLB stays readable by
// standard viewers and loading another LOD needs no request, rig or texture.
export async function prepareLevels({ scene, parser }: GLTF) {
  const jobs: Promise<void>[] = [];
  const seen = new Set<T.BufferGeometry>();
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh) || seen.has(o.geometry)) return;
    const geometry: T.BufferGeometry = o.geometry;
    seen.add(geometry);
    const index = geometry.userData.cohFar;
    if (Number.isInteger(index)) {
      jobs.push(
        parser
          .getDependency('accessor', index)
          .then((data: T.BufferAttribute) => pairIndices(geometry, data)),
      );
    }
  });
  await Promise.all(jobs);
}

// Parts on a single joint can be batched without losing their second index
// stream. The joint-local vertex order is the same in both batches.
export function mergeLevels(geometry: T.BufferGeometry, parts: T.BufferGeometry[]) {
  if (!parts.some((p) => levels.has(p))) return;
  const index: number[] = [];
  let offset = 0;
  for (const part of parts) {
    const local = (levels.get(part)?.[1] ?? part).index!;
    for (let i = 0; i < local.count; i++) index.push(offset + local.getX(i));
    offset += part.getAttribute('position').count;
  }
  pairIndices(
    geometry,
    geometry.getAttribute('position').count < 65535
      ? new T.Uint16BufferAttribute(index, 1)
      : new T.Uint32BufferAttribute(index, 1),
  );
}

export type CreatureLevel = 0 | 1;
export function creatureDetail(roots: T.Object3D[]) {
  const entries: { mesh: T.Mesh; pair: Levels }[] = [];
  for (const root of roots)
    root.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const pair = levels.get(mesh.geometry);
      if (pair) entries.push({ mesh, pair });
    });
  let current: CreatureLevel | undefined;
  function set(value: CreatureLevel) {
    if (current === value) return;
    for (const { mesh, pair } of entries) mesh.geometry = pair[value];
    current = value;
  }
  return {
    available: entries.length > 0,
    set,
    // A return threshold inside the departure threshold prevents flicker
    // while the camera, feet or a colony's centre rock back and forth.
    follow(distance: number, limit: number) {
      set(distance > limit * (current === 1 ? 0.83 : 1) ? 1 : 0);
    },
  };
}
