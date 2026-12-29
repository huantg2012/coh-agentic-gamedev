import * as T from 'three';
import type { ViewArm } from '../crystal/gear-hand';

/** Rebind the workshop glove to the near hand. Its sewn, open lining was cut
 * for the keeper's full-body hand. The near arm keeps its own continuous
 * lining and flex clip. Only the rigid pieces from the original glove travel
 * with the palm and each individual phalanx. All vertex buffers are shared. */
type Joint = { bone: T.Bone; inverse: T.Matrix4 };
const origin = (m: T.Matrix4) => new T.Vector3().setFromMatrixPosition(m);
function frame(start: T.Vector3, end: T.Vector3, back: T.Vector3) {
  const axis = end.clone().sub(start).normalize();
  const x = back.cross(axis).normalize();
  return new T.Matrix4().makeBasis(x, axis, axis.clone().cross(x)).setPosition(start);
}
function match(skeleton: T.Skeleton, arm: ViewArm, side: 'L' | 'R') {
  const sign = side === 'L' ? 1 : -1;
  const palm = arm.handRest.get(side + '_Palm')!;
  const onGlove = new Map(
    skeleton.bones.map((bone, i) => [bone.name, origin(skeleton.boneInverses[i]!.clone().invert())]),
  );
  const wrist = onGlove.get('hand' + side)!;
  const palmFit = new T.Matrix4()
    .set(
      -0.547 * 0.784,
      -0.053 * sign,
      0.837 * 0.784 * sign,
      -0.001 * sign,
      0.837 * 0.842 * sign,
      0.479,
      0.547 * 0.842,
      -0.006,
      0.072 * 0.837 * sign,
      1.191,
      0.072 * 0.547,
      0,
      0,
      0,
      0,
      1,
    )
    .multiply(new T.Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z));
  return skeleton.bones.map((source): Joint | undefined => {
    const name = source.name;
    if (name === 'hand' + side) return { bone: arm.palm as T.Bone, inverse: palm.clone().invert().multiply(palmFit) };
    const hit = /^(index|middle|ring|little|thumb)0([123])([LR])$/.exec(name);
    if (!hit || hit[3] !== side) return;
    const digit = hit[1]!,
      joint = Number(hit[2]),
      index = joint === 3 ? 2 : joint + 1;
    const tag = side + '_' + digit + joint;
    const bind = arm.handRest.get(tag),
      next = arm.handRest.get(side + '_' + digit + index);
    const bone = arm.palm.getObjectByName(tag);
    if (!(bone instanceof T.Bone) || !bind || !next) throw Error('近景指节不全 ' + tag);
    const a = onGlove.get(name)!,
      b = onGlove.get(digit + '0' + index + side)!.clone();
    const c = origin(bind),
      d = origin(next);
    const thumb = digit === 'thumb';
    if (joint === 3) {
      b.sub(a)
        .normalize()
        .multiplyScalar(thumb ? 0.024 : digit === 'little' ? 0.017 : 0.02)
        .negate()
        .add(a);
      d.sub(c)
        .normalize()
        .multiplyScalar(thumb ? 0.023 : digit === 'little' ? 0.018 : 0.021)
        .negate()
        .add(c);
    }
    const from = frame(a, b, thumb ? new T.Vector3(-sign, 0.1, 0.4) : new T.Vector3(0.84 * sign, 0.34, 0.54));
    const to = frame(c, d, thumb ? new T.Vector3(sign * 0.76, -0.55, 0.25) : new T.Vector3(0, 1, 0.15));
    const scale = thumb ? 1.01 : 0.976;
    to.scale(new T.Vector3(scale, d.distanceTo(c) / b.distanceTo(a), scale));
    const inverse = bind.clone().invert().multiply(to).multiply(from.invert());
    return { bone, inverse };
  });
}
/** The workshop writes lining, then the cuff and the back of each hand,
 * then its phalanges. Find the inside end of the seam in the authored rest
 * frame. A cuff faces the elbow. The first knuckle seam faces away from it. */
function splitGlove(mesh: T.SkinnedMesh, side: 'L' | 'R') {
  const { geometry: g, skeleton } = mesh;
  // New workshop meshes carry exact boundaries in their reduced vertex
  // buffer. Only the unrevised original gloves need the geometric probe.
  const panel = mesh.userData.glovePanels?.[side] as { first: number; seam: number } | undefined;
  if (panel) return panel;
  const skin = g.getAttribute('skinIndex'),
    weight = g.getAttribute('skinWeight'),
    p = g.getAttribute('position');
  const palm = skeleton.bones.findIndex((b) => b.name === 'hand' + side);
  const end = p.count;
  let first = 0;
  for (let i = 0; i < end; i++) {
    if (skin.getX(i) !== palm || weight.getX(i) < 0.99999) {
      first = i + 1;
      continue;
    }
    if (i - first < 400) continue;
    const length = -0.714 * (Math.abs(p.getX(i)) - 0.564) + 0.697 * (p.getY(i) - 0.974) - 0.056 * (p.getZ(i) - 0.013);
    if (length < -0.066) return { first, seam: i };
  }
  throw Error('没有找到工坊手套的袖口缝线');
}
function section(source: T.BufferGeometry, indices: number[]) {
  const part = new T.BufferGeometry();
  for (const [key, buffer] of Object.entries(source.attributes)) part.setAttribute(key, buffer);
  part.setIndex(indices);
  return part;
}
export function fitGlove(arm: ViewArm, template: T.Group, side: 'L' | 'R') {
  const details = new T.Group();
  details.name = '工坊 · 手套 ' + side;
  let skin: T.Skeleton | undefined, links: ReturnType<typeof match> | undefined;
  const sections: T.BufferGeometry[] = [];
  const cuff = new T.Group(),
    sign = side === 'L' ? 1 : -1;
  const local = new T.Quaternion().setFromEuler(new T.Euler(-0.08, 0, 0.796 * sign)).invert();
  const center = new T.Vector3(0.564 * sign, 0.974, 0.013);
  cuff.rotation.set(Math.PI / 2, 0, 1.061 * sign, 'ZXY');
  cuff.scale.set(0.796, 0.917, 0.804);
  cuff.position.set(0, 0, -0.01);
  let split: ReturnType<typeof splitGlove> | undefined;
  template.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return;
    links ??= match(node.skeleton, arm, side);
    const source: T.BufferGeometry = node.geometry,
      faces = source.index;
    const joint = source.getAttribute('skinIndex'),
      weight = source.getAttribute('skinWeight');
    if (!faces) return;
    split ??= splitGlove(node, side);
    const selected: number[] = [],
      rim: number[] = [];
    for (let i = 0; i < faces.count; i += 3) {
      const a = faces.getX(i),
        b = faces.getX(i + 1),
        c = faces.getX(i + 2);
      const j = joint.getX(a);
      if (
        a < split.first ||
        !links[j] ||
        j !== joint.getX(b) ||
        j !== joint.getX(c) ||
        Math.min(weight.getX(a), weight.getX(b), weight.getX(c)) < 0.99999
      )
        continue;
      (a < split.seam ? rim : selected).push(a, b, c);
    }
    if (rim.length) {
      const g = section(source, rim);
      sections.push(g);
      const mesh = new T.Mesh(g, node.material);
      mesh.quaternion.copy(local);
      mesh.position.copy(center).negate().applyQuaternion(local);
      mesh.frustumCulled = false;
      cuff.add(mesh);
    }
    if (!selected.length) return;
    skin ??= new T.Skeleton(
      links.map((v) => v?.bone ?? (arm.palm as T.Bone)),
      links.map((v) => v?.inverse ?? new T.Matrix4()),
    );
    const part = section(source, selected);
    sections.push(part);
    const mesh = new T.SkinnedMesh(part, node.material);
    mesh.name = '手套 · ' + node.name + ' ' + side;
    mesh.bind(skin, new T.Matrix4());
    mesh.frustumCulled = false;
    details.add(mesh);
  });
  if (!skin || !details.children.length) throw Error('工坊手套缺少近景绑定');
  arm.rig.add(details);
  arm.brace.add(cuff);
  return () => {
    details.removeFromParent();
    cuff.removeFromParent();
    for (const g of sections) g.dispose();
    skin?.dispose();
  };
}
