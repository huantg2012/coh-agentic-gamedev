import { Box3, Vector3, type Group, Mesh, type Quaternion } from 'three';

/** Bound thin horizontal slices of the released mesh once. Projecting the
 * corners costs a few hundred points even on a fully linked chain. A single
 * box leaves huge empty corners next to a shaft or clips the hooked end. */
export function outline(model: Group) {
  const slices = Array.from({ length: 52 }, () => new Box3()),
    v = new Vector3();
  model.updateMatrixWorld(true);
  for (const node of model.children) {
    if (!(node instanceof Mesh)) continue;
    const attribute = node.geometry.getAttribute('position');
    const index = node.geometry.index;
    const n = index?.count ?? attribute.count;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(attribute, index ? index.getX(i) : i).applyMatrix4(node.matrixWorld);
      const row = Math.min(slices.length - 1, Math.max(0, Math.floor((v.y + 0.5) * slices.length)));
      slices[row]!.expandByPoint(v);
    }
  }
  const corners: Vector3[] = [];
  for (const b of slices)
    if (!b.isEmpty()) {
      for (const x of [b.min.x, b.max.x])
        for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) corners.push(new Vector3(x, y, z));
    }
  return (pivot: Vector3, spin: Quaternion, elevation: number, aspect: number, wide: boolean) => {
    let left = Infinity,
      right = -Infinity,
      top = -Infinity,
      bottom = Infinity;
    const c = Math.cos(elevation),
      s = Math.sin(elevation);
    for (const p of corners) {
      v.copy(p).applyQuaternion(spin);
      const y = v.y * c - v.z * s;
      left = Math.min(left, v.x);
      right = Math.max(right, v.x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
    const cx = (left + right) / 2,
      cy = (top + bottom) / 2;
    const height = Math.max(0.31, (top - bottom) / 0.87, (right - left) / aspect / (wide ? 0.81 : 0.89));
    // Reserve the small left-side sibling selector only on the large layout.
    pivot.set(cx - (wide ? 0.031 * height * aspect : 0), cy * c, -cy * s);
    return height * Math.min(1, aspect);
  };
}
