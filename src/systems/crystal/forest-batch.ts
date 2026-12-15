import * as T from 'three';
import { uploadInstances } from './instances';

export const fieldCellSize = 256;
const tileSize = fieldCellSize / 8;
const identity = new T.Matrix4();

// Instances with high aspect ratios (blades, ledges and trunks) make a very
// loose sphere. Both the eye and the shadow camera can reject a tighter box.
// Expand in *model* space before applying the individual scales and rotations.
export function fieldBounds(name: string, geometry: T.BufferGeometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!.clone();
  if (name === 'grass') {
    const sway = 0.62 * Math.max(box.min.y ** 2, box.max.y ** 2);
    box.expandByVector(new T.Vector3(sway, 0, 0));
  } else if (name === 'ford/fern') {
    box.expandByVector(new T.Vector3(1.17, 0, 1.17 * 0.24));
  } else if (name === 'cords' || name === 'silk') {
    const drift = geometry.getAttribute('drift');
    let amplitude = 0;
    for (let i = 0; i < drift.count; i++) amplitude = Math.max(amplitude, Math.abs(drift.getX(i)));
    box.expandByVector(new T.Vector3(0.087, 0, 0.033).multiplyScalar(amplitude));
  } else if (name === 'ford/pump') {
    // The wheel turns around an offset hub. Keep its original sphere test.
    return null;
  }
  return box;
}

// Keep one draw per original 256-unit cell. Only the non-shadowed batches
// may compact their instance list: the sun needs a different set from the eye.
class Tiles {
  private readonly boxes = new Map<number, T.Box3>();
  private readonly visible = new Uint8Array(64).fill(1);
  private readonly tileOf: Uint8Array;
  private matrices?: T.BufferAttribute;
  private colors?: T.BufferAttribute;

  constructor(size: number) {
    this.tileOf = new Uint8Array(size);
  }

  include(index: number, extent: T.Box3, matrix: T.Matrix4) {
    const x = Math.floor(matrix.elements[12] / tileSize) & 7;
    const z = Math.floor(matrix.elements[14] / tileSize) & 7;
    const id = x + z * 8;
    this.tileOf[index] = id;
    const box = this.boxes.get(id);
    if (box) box.union(extent);
    else this.boxes.set(id, extent.clone());
  }

  select(batch: T.InstancedMesh, frustum: T.Frustum, scratch?: T.Box3) {
    let changed = false;
    let any = false;
    for (const [id, box] of this.boxes) {
      const inside = frustum.intersectsBox(scratch ? scratch.copy(box).applyMatrix4(batch.matrixWorld) : box);
      if (inside !== !!this.visible[id]) {
        this.visible[id] = Number(inside);
        changed = true;
      }
      if (inside) any = true;
    }
    if (!changed || !any) return any;

    // Retain the full arrays only for cells that actually cross a frustum
    // plane. Preserve placement order, tint and the existing distance cutoff.
    const matrices = (this.matrices ??= batch.instanceMatrix.clone());
    const colors = (this.colors ??= batch.instanceColor!.clone());
    let count = 0;
    for (let i = 0; i < this.tileOf.length; i++) {
      if (!this.visible[this.tileOf[i]!]) continue;
      batch.instanceMatrix.copyAt(count, matrices, i);
      batch.instanceColor!.copyAt(count, colors, i);
      count++;
    }
    batch.count = count;
    uploadInstances(batch.instanceMatrix, count);
    uploadInstances(batch.instanceColor!, count);
    return true;
  }
}

export class FieldBatch extends T.InstancedMesh {
  private readonly extent = new T.Box3();
  private readonly worldExtent = new T.Box3();
  private tiles?: Tiles;

  enableTiles() {
    this.tiles = new Tiles(this.count);
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.setColorAt(0, new T.Color());
    this.instanceColor!.setUsage(T.DynamicDrawUsage);
  }

  include(index: number, box: T.Box3, matrix: T.Matrix4) {
    this.extent.union(box);
    this.tiles?.include(index, box, matrix);
  }

  // Three calls this before uploading instance attributes. Compute its sphere
  // on the full population first; never derive it from the compacted subset.
  intersectsFrustum(frustum: T.Frustum) {
    if (!frustum.intersectsObject(this)) return false;
    if (this.extent.isEmpty()) return true;
    const scratch = this.matrixWorld.equals(identity) ? undefined : this.worldExtent;
    if (!frustum.intersectsBox(scratch ? scratch.copy(this.extent).applyMatrix4(this.matrixWorld) : this.extent))
      return false;
    return this.tiles?.select(this, frustum, scratch) ?? true;
  }
}
