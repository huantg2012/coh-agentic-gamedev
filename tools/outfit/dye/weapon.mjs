/** Weapon grades are shaped while the stock is being built. The common
 * clothing appliqué pass has no weapon fallback. This file is offline only. */
import assert from 'node:assert/strict';
import { Box3, Ray, Vector3 } from 'three';
import { digest } from '../archive.mjs';
import { Sculpt } from '../sculpt.mjs';

const originals = new Map();
const fingerprint = ({ g }) => digest(g.attributes.position.array) + digest(g.index.array);

// Compare the actual workpiece with the source before simplification:
// the same stock with extra parts would also have a different GLB hash.
export function requireCarving(shape, { id, patternId, grade }, make) {
  const cut = shape.carving;
  assert(cut, id + ' 受染武器须在制作母型时处理母材并标记结构检查点');
  const { materials, openings = [], boxes = [], rays = [] } = cut;
  assert(materials.length && cut.frame?.isMatrix4, id + ' 缺少母材或坐标系');
  if (grade >= 3)
    assert(
      openings.length || (rays.some((r) => r[2] === false) && rays.some((r) => r[2] === true)),
      id + ' 缺少贯通和实边检查',
    );
  else assert(boxes.length || rays.some((r) => r[2] === true), id + ' 缺少局部形变检查');
  if (!originals.has(patternId)) {
    const pattern = new Sculpt(patternId);
    make(pattern, patternId);
    originals.set(
      patternId,
      pattern.parts.map((p) => [p.m, fingerprint(p)]),
    );
  }
  const inherited = new Set(shape.parts.filter((p) => materials.includes(p.m)).map(fingerprint));
  assert(
    originals.get(patternId).some(([m, hash]) => materials.includes(m) && !inherited.has(hash)),
    id + ' 母材保持完整，只增加了外附零件',
  );
  return cut;
}

// Reuse the source coordinates to verify the fully packed asset in
// dye/check. This also catches a stale release after a design edit.
export function checkWeapon(item, { p, tris, binding }, make) {
  const shape = new Sculpt(item.patternId);
  make(shape, item.patternId, item);
  const parts = new Map(binding.materials.map(({ name }, i) => [name, tris[i]]));
  verifyCarving({ id: item.id, p, parts }, requireCarving(shape, item, make));
}

// A projected gap beside a solid body looks convincing at one angle.
// Probe both walls of the carved part after simplification, including paint.
export function verifyCarving(model, { frame, materials, openings = [], boxes = [], rays = [] }) {
  const { id } = model;
  assert(openings.length + boxes.length + rays.length && materials.length, id + ' 缺少母材和结构检查点');
  const inverse = frame.clone().invert();
  const vertices = Array.from({ length: model.p.length / 3 }, (_, i) =>
    new Vector3().fromArray(model.p, 3 * i).applyMatrix4(inverse),
  );
  const faces = materials.map((key) => {
    assert(model.parts.has(key), id + ' 缺少 ' + key);
    return model.parts.get(key);
  });
  const ray = new Ray(),
    hit = new Vector3();
  // Local coordinates are independent of the weapon's grip transform.
  const blocked = (point, direction, checkAll = false) => {
    assert(
      point.length === 3 && direction.length === 3 && [...point, ...direction].every(Number.isFinite),
      id + ' 检查坐标无效',
    );
    ray.direction.fromArray(direction).normalize();
    assert(ray.direction.lengthSq() > 0, id + ' 缺少检查方向');
    ray.origin.fromArray(point).addScaledVector(ray.direction, -8);
    for (const ix of checkAll ? model.parts.values() : faces)
      for (let k = 0; k < ix.length; k += 3) {
        const a = vertices[ix[k]],
          b = vertices[ix[k + 1]],
          c = vertices[ix[k + 2]];
        if (ray.intersectTriangle(a, b, c, false, hit)) return true;
      }
    return false;
  };
  for (const [x, y, z, u, v, w] of boxes) {
    const box = new Box3(new Vector3(x, y, z), new Vector3(u, v, w));
    assert(
      faces.some((ix) => ix.some((i) => box.containsPoint(vertices[i]))),
      id + ' 缺少局部形变 ' + [x, y, z, u, v, w],
    );
  }
  for (const [point, dir, solid] of rays)
    assert.equal(blocked(point, dir, !solid), solid, id + (solid ? ' 缺实体 ' : ' 孔被封住 ') + point);
  for (const [axis, height, left, start, end, right] of openings) {
    assert(['x', 'z'].includes(axis) && left < start && start < end && end < right, id + ' 孔位检查范围错误');
    const solid = (at, all) =>
      axis === 'x' ? blocked([0, height, at], [1, 0, 0], all) : blocked([at, height, 0], [0, 0, 1], all);
    const label = id + ' ' + axis + ' ' + height + ' ';
    assert(solid(left) && solid(right), label + '开孔两侧缺少实体');
    for (const t of [start, (start + end) / 2, end]) assert(!solid(t, true), label + '孔洞被封住 ' + t);
  }
}
