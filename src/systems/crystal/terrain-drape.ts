import * as T from 'three';
import { groundHeight, type RiftSurface } from '@/generation/world-study/rift-surface';

/** The native grid ends at the map rectangle. Fade only beyond that rectangle
 * so the outer scenery can meet the original distant silhouette. */
export function terrainLift(surface: RiftSurface | undefined, x: number, z: number) {
  if (!surface) return 0;
  const beyond = Math.max(-x, -z, x - surface.cols * surface.unit, z - surface.rows * surface.unit);
  if (beyond >= 240) return 0;
  const h = groundHeight(surface, x, z);
  return beyond > 0 ? h * (1 - T.MathUtils.smoothstep(beyond, 0, 240)) : h;
}

/** One vertex per cell centre, on exactly the two interpolation triangles
 * used by the body. Retain world-specific relief on the non-playable apron
 * and sample the distant margin less densely than the walking surface. */
export function terrainBed(surface: RiftSurface, pad: number, apron: (x: number, z: number) => number) {
  const { unit, cols, rows } = surface;
  const skirt = Math.ceil(pad / (2 * unit)) + 1;
  const width = cols + skirt * 2, height = rows + skirt * 2;
  const vertices = new Float32Array(3 * width * height);
  const levels = new Float32Array(width * height);
  const triangles = new Uint32Array((width - 1) * (height - 1) * 6);
  const coordinate = (n: number, count: number) => {
    const i = n - skirt;
    return (i + 0.5 + Math.min(0, i) + Math.max(0, i - count + 1)) * unit;
  };
  let face = 0;
  for (let j = 0; j < height; j++) {
    const z = coordinate(j, rows);
    for (let i = 0; i < width; i++) {
      const x = coordinate(i, cols), k = j * width + i;
      levels[k] = apron(x, z);
      vertices[3 * k] = x;
      vertices[3 * k + 1] = terrainLift(surface, x, z) + levels[k]!;
      vertices[3 * k + 2] = z;
      if (!i || !j) continue;
      triangles[face++] = k - width - 1;
      triangles[face++] = k - 1;
      triangles[face++] = k - width;
      triangles[face++] = k - width;
      triangles[face++] = k - 1;
      triangles[face++] = k;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(vertices, 3));
  g.setAttribute('reliefHeight', new T.BufferAttribute(levels, 1));
  g.setIndex(new T.BufferAttribute(triangles, 1));
  g.computeVertexNormals();
  return g;
}

/** Call only on a freshly generated geometry, never a shared model. The
 * extra attribute lets shaders distinguish high ground from a rock face. */
export function drapeGeometry<TGeometry extends T.BufferGeometry>(
  geometry: TGeometry,
  surface: RiftSurface | undefined,
  x = 0,
  z = 0,
  retainRelief = false,
) {
  if (!surface) return geometry;
  const p = geometry.getAttribute('position');
  const relief = retainRelief ? new Float32Array(p.count) : null;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (relief) relief[i] = y;
    p.setY(i, y + terrainLift(surface, p.getX(i) + x, p.getZ(i) + z));
  }
  if (relief) geometry.setAttribute('reliefHeight', new T.BufferAttribute(relief, 1));
  p.needsUpdate = true;
  geometry.computeVertexNormals();
  if (geometry.boundingBox) geometry.computeBoundingBox();
  if (geometry.boundingSphere) geometry.computeBoundingSphere();
  return geometry;
}

/** Set the root before FieldBatch records bounds and culling tiles. Only
 * low, spread-out pieces (steps, chips, sediment) follow the local tangent.
 * Trees, stalks and spires remain upright. */
export function drapeInstance(m: T.Matrix4, surface: RiftSurface, followSlope: boolean) {
  const e = m.elements, x = e[12], z = e[14];
  e[13] += terrainLift(surface, x, z);
  if (!followSlope) return;
  const r = surface.unit * 0.5;
  const dx = (terrainLift(surface, x + r, z) - terrainLift(surface, x - r, z)) / (2 * r);
  const dz = (terrainLift(surface, x, z + r) - terrainLift(surface, x, z - r)) / (2 * r);
  e[1] += dx * e[0] + dz * e[2];
  e[9] += dx * e[8] + dz * e[10];
}

/** Wide overhangs grow out of the solid crests. A root-only translation
 * would leave their far edge in the eye band as the floor climbs. Applies
 * to a uniquely owned geometry after setting yaw and vertical stretch. */
export function drapeCrest(mesh: T.Mesh, surface: RiftSurface, rootLift: number, transform = mesh.matrix) {
  const g = mesh.geometry, p = g.getAttribute('position'), m = transform.elements;
  for (let i = 0; i < p.count; i++) {
    const x = m[12] + m[0] * p.getX(i) + m[8] * p.getZ(i);
    const z = m[14] + m[2] * p.getX(i) + m[10] * p.getZ(i);
    p.setY(i, p.getY(i) + (terrainLift(surface,x,z) - rootLift) / m[5]);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  if (g.boundingBox) g.computeBoundingBox();
  if (g.boundingSphere) g.computeBoundingSphere();
}
