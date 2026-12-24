import * as T from 'three';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import { pairLevels } from './creature-lod';
import { inlayGeometry, inlayMaterial } from './inlay';

export type Point = [number, number, number];
type PushVertex = (p: T.Vector3, u: number, v: number, r: number, g: number, b: number) => void;

// Keep the same cut on hide, silk, submerged growths and the stone in the
// forest. These templates are read on the CPU and never submitted to the GPU.
const seeds = [3, 11, 26];
const cuts = seeds.map((seed) => inlayGeometry(seed));
const distantCuts = seeds.map((seed) => inlayGeometry(seed, true));
const up = new T.Vector3(0, 1, 0);
export function writeInlay(
  foot: Point,
  tip: Point,
  radius: number,
  seed: number,
  push: PushVertex,
  horizontal = 1,
  simple = false,
) {
  const geometry = (simple ? distantCuts : cuts)[seed % cuts.length]!;
  const positions = geometry.getAttribute('position');
  const tint = geometry.getAttribute('color');
  const uv = geometry.getAttribute('uv');
  // Airborne shells have normalized XZ coordinates and heights in world units.
  const scale = new T.Vector3(horizontal, 1, horizontal);
  const start = new T.Vector3(...foot).multiply(scale);
  const direction = new T.Vector3(...tip).multiply(scale).sub(start);
  const height = direction.length();
  const rotation = new T.Quaternion().setFromUnitVectors(up, direction.normalize());
  rotation.multiply(new T.Quaternion().setFromAxisAngle(up, seed * 2.39996));
  const size = new T.Vector3(radius, height, radius * (0.91 + 0.19 * Math.sin(seed)));
  const point = new T.Vector3();
  const count = geometry.index?.count ?? positions.count;
  for (let i = 0; i < count; i++) {
    const j = geometry.index?.getX(i) ?? i;
    point.fromBufferAttribute(positions, j).multiply(size).applyQuaternion(rotation).add(start).divide(scale);
    push(point, uv.getX(j), uv.getY(j), tint.getX(j), tint.getY(j), tint.getZ(j));
  }
}

type Grow = (joint: string, start: Point, end: Point, radius: number) => void;

function hound(grow: Grow, medium: boolean, severe: boolean) {
  // Lead with the slope of the shoulder. The small parallel growths are
  // split away from it, with untouched fur between the root and the rump.
  grow(
    'Crest',
    [0, 17.62, 4.21],
    severe ? [1.03, 29.41, -6.4] : medium ? [0.81, 25.69, -3.88] : [0.41, 22.81, 0.3],
    severe ? 2.24 : medium ? 1.69 : 0.98,
  );
  grow(
    'Crest',
    [-0.91, 18.38, 5.63],
    [-1.76, medium ? 23.19 : 21.46, medium ? 0.78 : 2.68],
    medium ? 0.84 : 0.57,
  );
  grow('Crest', [0.72, 18.27, 3.72], [2.2, medium ? 22.73 : 20.72, medium ? -1.86 : 1.21], 0.57);
  if (!medium) return;
  grow('Crest', [-1.25, 17.83, 3.32], [-1.71, 22.68, -1.87], 1.03);
  grow('Crest', [-1.83, 18.07, 3.51], [-2.34, 21.04, -0.47], 0.44);
  grow('Crest', [1.01, 17.88, 5.62], [1.39, 22.93, 1.86], 0.75);
  grow('Crest', [0.13, 17.54, 1.24], [1.1, 21.39, -2.56], 0.52);
  for (const s of [-1, 1]) {
    grow('Mask', [1.32 * s, 13.96, 15.91], [3.34 * s, 15.12, 12.83], 0.58);
    grow('Mask', [0.68 * s, 14.41, 15.62], [3.27 * s, 14.31, 13.21], 0.39);
  }
  if (!severe) return;
  grow('Crest', [-0.72, 17.59, 3.41], [-4.27, 26.62, -3.48], 1.47);
  grow('Crest', [1.06, 17.64, 4.24], [5.16, 24.77, -2.58], 1.2);
  grow('Crest', [1.49, 17.46, 3.79], [4.18, 22.32, -1.81], 0.8);
  grow('Crest', [-1.08, 17.63, 5.65], [-2.54, 24.75, 2.25], 0.99);
  grow('Mask', [-1.46, 15.47, 13.72], [-4.41, 18.46, 9.48], 1.11);
  grow('Mask', [-1.41, 14.91, 14.13], [-4.11, 17.08, 10.71], 0.58);
  grow('Leg1', [2.21, 13.09, 5.24], [5.79, 17.56, 1.39], 1.24);
  grow('Leg1', [2.31, 12.93, 5.61], [5.27, 15.87, 2.02], 0.69);
  grow('Leg2', [-2.35, 14.11, -7.63], [-4.7, 18.13, -11.97], 1.03);
  grow('Leg2', [-2.18, 13.47, -7.54], [-4.24, 16.18, -11.71], 0.72);
  grow('Tail', [0.22, 14.91, -12.22], [0.04, 17.37, -17.93], 0.73);
}

function loom(grow: Grow, medium: boolean, severe: boolean) {
  // The hard dorsal plates split down the middle, then along their ribs.
  grow(
    'Bloom',
    [-0.63, 19.72, -8.43],
    severe ? [-4.64, 35.41, -17.47] : medium ? [-3.46, 31.73, -14.38] : [-2.19, 27.39, -11.42],
    medium ? 2.89 : 1.76,
  );
  grow('Bloom', [1.37, 20.19, -8.48], [3.78, medium ? 29.47 : 26.23, -12.82], 1.63);
  grow('Bloom', [-1.24, 20.66, -7.57], [-2.23, medium ? 28.03 : 25.82, -8.14], 1.17);
  if (!medium) return;
  grow('Bloom', [0.67, 20.87, -11.43], [1.1, 28.19, -18.76], 1.64);
  grow('Bloom', [-1.28, 21.68, -10.81], [-4.78, 26.91, -15.39], 0.97);
  for (const s of [-1, 1]) {
    grow('Mask', [s * 2.51, 16.41, 6.92], [s * 5.22, 21.47, 3.76], 1.13);
    grow('Mask', [s * 3.43, 15.97, 6.76], [s * 6.19, 19.31, 5.49], 0.81);
    if (!severe) continue;
    grow('Bloom', [s * 4.46, 18.83, -10.42], [s * 11.67, 29.86, -15.84], 2.21);
    grow('Bloom', [s * 3.91, 19.68, -8.66], [s * 8.53, 30.27, -11.22], 1.56);
    grow('Bloom', [s * 5.84, 18.82, -10.54], [s * 12.73, 23.19, -16.58], 1.51);
    const shin = s > 0 ? 'Shin1' : 'Shin0';
    grow(shin, [s * 12.12, 18.36, 11.37], [s * 16.32, 24.24, 8.37], 1.37);
    grow(shin, [s * 12.53, 17.51, 11.63], [s * 16.88, 21.23, 10.37], 1.01);
    grow(shin, [s * 13.31, 16.54, 11.94], [s * 17.47, 18.37, 13.43], 0.87);
  }
}

type InlayBuffer = { xyz: number[]; rgb: number[]; uv: number[] };
function newInlayBuffer(): InlayBuffer {
  return { xyz: [], rgb: [], uv: [] };
}
function inlayMesh(buffer: InlayBuffer) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(buffer.xyz, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(buffer.rgb, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(buffer.uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}
export function dressRemnant(root: T.Object3D, grade: MasterGrade): T.MeshStandardMaterial {
  const surface = inlayMaterial();
  const joints = new Map<T.Object3D, InlayBuffer[]>();
  root.updateMatrixWorld(true);
  let seed = 0;
  const grow: Grow = (jointName, start, end, radius) => {
    const joint = root.getObjectByName(root.name + jointName)!;
    const base = joint.getWorldPosition(new T.Vector3());
    const buffers = joints.get(joint) ?? [newInlayBuffer(), newInlayBuffer()];
    joints.set(joint, buffers);
    // The crystals in the drawings break the back line but leave the hide
    // and plates readable. Keep all grade-specific roots and blade directions.
    const length = grade === 'severe' ? 0.82 : grade === 'medium' ? 0.66 : 0.56;
    const tip: Point = [
      start[0] + (end[0] - start[0]) * length,
      start[1] + (end[1] - start[1]) * length,
      start[2] + (end[2] - start[2]) * length,
    ];
    buffers.forEach((buffer, i) =>
      writeInlay(
        start,
        tip,
        radius * (grade === 'severe' ? 0.84 : 0.71),
        seed,
        (p, u, v, r, g, b) => {
          buffer.xyz.push(p.x - base.x, p.y - base.y, p.z - base.z);
          buffer.rgb.push(r, g, b);
          buffer.uv.push(u, v);
        },
        1,
        i === 1,
      ),
    );
    seed++;
  };
  const sculpt = root.name === 'Hound' ? hound : loom;
  sculpt(grow, grade !== 'low', grade === 'severe');
  // One draw per affected joint. The fragments are rigid in joint space and
  // use the host's depth, shadow and visibility pass, including when hidden.
  for (const [joint, buffers] of joints) {
    const geometry = inlayMesh(buffers[0]!);
    pairLevels(geometry, geometry, inlayMesh(buffers[1]!));
    const mesh = new T.Mesh(geometry, surface);
    mesh.name = joint.name + '-inlay';
    mesh.castShadow = mesh.receiveShadow = true;
    joint.add(mesh);
  }
  return surface;
}
