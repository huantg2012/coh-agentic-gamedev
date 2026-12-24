import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeLevels } from './creature-lod';

type Part = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
type Positions = T.BufferAttribute | T.InterleavedBufferAttribute;
const rest = new T.Matrix4();
const shared = new WeakMap<T.BufferGeometry, { sources: T.BufferGeometry[]; geometry: T.BufferGeometry }>();
const rigid = new WeakMap<T.Bone, Positions>();

// The floor solver still needs the rigid vertices in each joint's own space
// when the creature collapses. Never test a combined bind pose against the floor.
export function contactPositions(part: T.Object3D): Positions | undefined {
  if (part instanceof T.Bone) return rigid.get(part);
  if (part instanceof T.Mesh && !(part instanceof T.SkinnedMesh))
    return part.geometry.getAttribute('position');
}

function skin(parts: Part[]) {
  const sources = parts.map((p) => p.geometry);
  const first = sources[0]!;
  const cached = shared.get(first);
  if (cached && cached.sources.length === sources.length && sources.every((g, i) => cached.sources[i] === g))
    return cached.geometry;
  const geometry = mergeGeometries(sources);
  const count = geometry.getAttribute('position').count;
  // One joint per rigid segment. Identity inverse bind matrices let the shader
  // use the original local positions, normals, tangents and pigment coordinates.
  const weights = new Uint8Array(count * 4),
    indices = new Uint8Array(count * 4);
  let vertex = 0;
  for (const [i, source] of sources.entries()) {
    const end = vertex + source.getAttribute('position').count;
    for (; vertex < end; vertex++) {
      indices[vertex * 4] = i;
      weights[vertex * 4] = 255;
    }
  }
  geometry.setAttribute('skinIndex', new T.Uint8BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new T.Uint8BufferAttribute(weights, 4, true));
  mergeLevels(geometry, sources);
  shared.set(first, { sources, geometry });
  return geometry;
}

// Only the eight-legged rigs. Claws, mouth, eyes and reactive inlays keep
// their own draws. Each animal has its own skeleton, even on a shared mesh.
export function batchLegs(root: T.Object3D, sweep: T.Box3) {
  const groups = new Map<T.MeshStandardMaterial, Part[]>();
  root.traverse((part) => {
    if (
      !(part instanceof T.Mesh) ||
      part.children.length ||
      !part.geometry.index ||
      !part.matrix.equals(rest) ||
      !/^Loom(Leg|Shin|Foot)\d$/.test(part.parent?.name ?? '') ||
      !(part.material instanceof T.MeshStandardMaterial) ||
      part.material.transparent
    )
      return;
    const group = groups.get(part.material) ?? [];
    groups.set(part.material, group);
    group.push(part);
  });
  for (const [material, parts] of groups) {
    if (parts.length < 2) continue;
    const mesh = new T.SkinnedMesh(skin(parts), material);
    const bones = parts.map((part) => {
      const bone = new T.Bone();
      bone.name = part.name;
      rigid.set(bone, part.geometry.getAttribute('position'));
      part.parent!.add(bone);
      part.removeFromParent();
      return bone;
    });
    mesh.bind(
      new T.Skeleton(
        bones,
        bones.map(() => new T.Matrix4()),
      ),
      rest,
    );
    mesh.name = 'Loom-legs-' + material.name;
    mesh.castShadow = true;
    mesh.boundingSphere = sweep.getBoundingSphere(new T.Sphere());
    root.add(mesh);
  }
}
