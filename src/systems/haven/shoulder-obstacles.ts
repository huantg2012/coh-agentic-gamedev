import * as T from 'three';

// The foundry welds distant pieces of masonry together by material. A single
// bounding sphere then covers most of the station, even for a 1.6 m camera arm.
// Keep the index order (neighbouring triangles usually belong to one piece).
const chunkSize = 3 * 64;

function partition(source: T.Mesh<T.BufferGeometry, T.Material>) {
  const { index, attributes, drawRange } = source.geometry;
  const position = attributes.position!;
  const count = index?.count ?? position.count;
  const point = new T.Vector3();
  const ranges = [];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setIndex(index);
  geometry.setDrawRange(drawRange.start, drawRange.count);
  geometry.computeBoundingBox();
  for (let start = 0; start < count; start += chunkSize) {
    const end = Math.min(count, start + chunkSize);
    const box = new T.Box3();
    for (let i = start; i < end; i++)
      box.expandByPoint(point.fromBufferAttribute(position, index ? index.getX(i) : i));
    ranges.push({ start, count: end - start, materialIndex: 0, box });
  }
  // This CPU-only mesh borrows the positions and indices. Its groups can be
  // filtered per query without touching the renderer's geometry or draw range.
  const probe: T.Mesh = source.clone(false);
  const surface = [source.material];
  probe.geometry = geometry;
  probe.material = surface;
  return { source, probe, surface, ranges };
}

export class ShoulderObstacles {
  private readonly surfaces: ReturnType<typeof partition>[] = [];
  private readonly other: T.Object3D[] = [];
  private readonly inverse = new T.Matrix4();
  private readonly segment = new T.Box3();
  private readonly origin = new T.Vector3();
  private readonly end = new T.Vector3();
  private readonly hits: T.Intersection[] = [];

  constructor(roots: T.Object3D[]) {
    for (const root of roots)
      root.traverse((node) => {
        if (
          node instanceof T.Mesh && node.raycast === T.Mesh.prototype.raycast &&
          !Array.isArray(node.material) && !node.morphTargetInfluences
        ) this.surfaces.push(partition(node));
        else if (node.raycast !== T.Object3D.prototype.raycast) this.other.push(node);
      });
  }

  nearest(cast: T.Raycaster) {
    const { hits, segment, origin, end, inverse } = this;
    hits.length = 0;
    cast.intersectObjects(this.other, false, hits);
    for (const { source, probe, surface, ranges } of this.surfaces) {
      if (!source.layers.test(cast.layers)) continue;
      inverse.copy(source.matrixWorld).invert();
      origin.copy(cast.ray.origin).applyMatrix4(inverse);
      cast.ray.at(cast.far, end).applyMatrix4(inverse);
      // Both endpoints are in mesh space, including non-uniformly scaled stairs.
      const bounds = probe.geometry.boundingBox!;
      segment.set(origin, origin).expandByPoint(end).expandByScalar(1e-7);
      if (!segment.intersectsBox(bounds)) continue;
      const groups = probe.geometry.groups;
      groups.length = 0;
      for (const part of ranges) if (segment.intersectsBox(part.box)) groups.push(part);
      if (!groups.length) continue;
      probe.matrixWorld.copy(source.matrixWorld);
      surface[0] = source.material;
      probe.raycast(cast, hits);
    }
    let nearest = Infinity;
    for (const hit of hits) nearest = Math.min(nearest, hit.distance);
    return nearest;
  }
}
