import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inlayGeometry } from './inlay';
import type { Point } from './fittings';

/** Keep the cut faces, UVs and root-to-tip colours of the forest mineral.
 * The dark end of each crystal starts inside the broken host surface. */
export function growth(parent: T.Group, material: T.Material, cuts: [Point, Point, number][]) {
  const up = new T.Vector3(0, 1, 0);
  const shards = cuts.map(([base, tip, radius], i) => {
    const axis = new T.Vector3(...tip).sub(new T.Vector3(...base));
    const shape = inlayGeometry(i + 2).scale(radius, axis.length(), radius);
    const turn = new T.Quaternion().setFromUnitVectors(up, axis.normalize());
    return shape
      .rotateY(i * 2.4)
      .applyQuaternion(turn)
      .translate(...base);
  });
  const mesh = new T.Mesh(mergeGeometries(shards), material);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
