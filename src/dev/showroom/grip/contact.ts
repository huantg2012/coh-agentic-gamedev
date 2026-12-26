import * as T from 'three';
import { handScale, type ViewArm } from '@/systems/crystal/gear-hand';
import { hammerHeads } from '../hammer-heads';

// All contact measurements use physical mm in the grip frame. +Y follows
// the handle towards the head, or the tangent to the lantern's leather wrap.
export const mm = handScale / 1000;
export const digits = ['index', 'middle', 'ring', 'little', 'thumb'] as const;
export const zones = ['食指', '中指', '无名指', '小指', '拇指', '掌心'] as const;

// Profiles only describe the loaded stem. Exclude guards, nearby parallel
// bars, loose chain links and the projectile. Read the actual mounted mesh,
// including the near-view non-uniform scale and the crook/side-grip mount.
const rays = 64, extent = 96;
const cos = Array.from({ length: rays }, (_, i) => Math.cos(i * 2 * Math.PI / rays));
const sin = Array.from({ length: rays }, (_, i) => Math.sin(i * 2 * Math.PI / rays));

export function handleSurface(object: T.Object3D, frame: T.Object3D, id: string, indexed = false) {
  const lamp = id === 'lantern';
  const limit = lamp ? 11 : id === 'baton' ? 13 : id === 'whaling_harpoon' ? 14 : 18;
  // The combo mount already places the crook's tangent along +Y.
  const grip = !indexed && hammerHeads[id]?.grip;
  const xAt = (y: number) => lamp ? 4.14 * (y / 52) ** 2 : grip ? grip.slope * y + grip.offsetMm : 0;
  const rings = new Float32Array((2 * extent + 1) * rays);
  const inv = new T.Matrix4(), toLocal = new T.Matrix4();
  frame.updateWorldMatrix(true, false);
  inv.copy(frame.matrixWorld).invert();
  object.updateWorldMatrix(true, true);
  const tri = [new T.Vector3(), new T.Vector3(), new T.Vector3()] as const;
  const a = new T.Vector3(), b = new T.Vector3();
  function segment(y: number) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const x = a.x - xAt(y), z = a.z;
    const det = x * dz - z * dx;
    const start = (y + extent) * rays;
    for (let j = 0; j < rays; j++) {
      const u = cos[j]!, v = sin[j]!;
      const d = u * dz - v * dx;
      if (Math.abs(d) < 1e-9) continue;
      const t = (v * x - u * z) / d;
      if (t < -1e-6 || t > 1.000001) continue;
      const r = det / d;
      if (r <= limit && r > rings[start + j]!) rings[start + j] = r;
    }
  }
  object.traverse(o => {
    if (!(o instanceof T.Mesh) || o.userData.weaponPart) return;
    const { index, attributes } = o.geometry;
    toLocal.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0, n = index?.count ?? attributes.position.count; i < n; i += 3) {
      for (let j = 0; j < 3; j++) {
        tri[j]!.fromBufferAttribute(attributes.position, index ? index.getX(i + j) : i + j)
          .applyMatrix4(toLocal).multiplyScalar(1 / mm);
      }
      const lo = Math.max(-extent, Math.ceil(Math.min(tri[0].y, tri[1].y, tri[2].y)));
      const hi = Math.min(extent, Math.floor(Math.max(tri[0].y, tri[1].y, tri[2].y)));
      for (let y = lo; y <= hi; y++) {
        let count = 0;
        for (let j = 0; j < 3; j++) {
          const p = tri[j]!, q = tri[(j + 1) % 3]!;
          if ((p.y > y) === (q.y > y)) continue;
          (count++ ? b : a).lerpVectors(p, q, (y - p.y) / (q.y - p.y));
        }
        if (count === 2) segment(y);
      }
    }
  });
  // Signed radial clearance of the deformed skin from the measured section.
  // An open / absent section cannot be used to assert contact.
  function gap(x: number, y: number, z: number) {
    if (Math.abs(y) >= extent) return Infinity;
    x -= xAt(y);
    const theta = Math.atan2(z, x) * (rays / (2 * Math.PI)) + rays;
    const k = Math.floor(theta), u = theta - k;
    const l = Math.floor(y), v = y - l, row = (l + extent) * rays;
    const i = row + k % rays, j = row + (k + 1) % rays;
    const r1 = rings[i]! * (1 - u) + rings[j]! * u;
    const r2 = rings[i + rays]! * (1 - u) + rings[j + rays]! * u;
    return r1 && r2 ? Math.sqrt(x * x + z * z) - r1 * (1 - v) - r2 * v : Infinity;
  }
  return { gap };
}

// The thumb can rest against the other fingers instead of the stem. This
// unsigned vertex distance is only meaningful near contact (within 3 mm).
export function fingerPads() {
  const grid = new Map<number, T.Vector3[]>();
  function cell(v: T.Vector3) {
    return Math.floor(v.x / 3) * 65536 + Math.floor(v.y / 3) * 256 + Math.floor(v.z / 3);
  }
  function add(v: T.Vector3) {
    const id = cell(v);
    if (!grid.has(id)) grid.set(id, []);
    grid.get(id)!.push(v);
  }
  function gap(v: T.Vector3) {
    const id = cell(v);
    let nearest = Infinity;
    for (let i = -65536; i <= 65536; i += 65536) {
      for (let j = -256; j <= 256; j += 256) {
        for (let k = -1; k <= 1; k++) {
          const others = grid.get(id + i + j + k);
          if (others) for (const q of others) nearest = Math.min(nearest, v.distanceToSquared(q));
        }
      }
    }
    return nearest <= 9 ? Math.sqrt(nearest) : Infinity;
  }
  return { add, gap, clear: () => grid.clear() };
}

// The glove's continuous leather shell contains the palm and all five pads.
// Sample skinning, not joint centres.
export function handSurface(arm: ViewArm) {
  let shell: T.SkinnedMesh | undefined;
  arm.glove.traverse(o => {
    if (o instanceof T.SkinnedMesh && (!shell || o.geometry.attributes.position!.count > shell.geometry.attributes.position!.count)) shell = o;
  });
  if (!shell) throw Error('缺少手套蒙皮');
  const { skeleton, geometry, bindMatrix } = shell;
  const names = skeleton.bones.map(b => b.name.replace(/^[LR]_/, ''));
  const group = names.map(name => name === 'Palm' ? 5 : digits.findIndex(d => name.startsWith(d)));
  const transforms = skeleton.bones.map(() => new T.Matrix4());
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const samples: { region: number; bone: number; p: T.Vector3; indices: number[]; weights: number[] }[] = [];
  for (let i = 0; i < position!.count; i++) {
    const bone = skinIndex!.getX(i), region = group[bone]!;
    if (region < 0) continue;
    const p = new T.Vector3().fromBufferAttribute(position!, i).applyMatrix4(bindMatrix);
    const indices: number[] = [], weights: number[] = [];
    for (let j = 0; j < 4; j++) {
      const w = skinWeight!.getComponent(i, j);
      if (w <= 0) continue;
      indices.push(skinIndex!.getComponent(i, j));
      weights.push(w);
    }
    samples.push({ p, region, bone, indices, weights });
  }
  const inv = new T.Matrix4(), temp = new T.Vector3(), v = new T.Vector3();
  const minima = zones.map(() => ({ gap: Infinity, point: new T.Vector3(), finger: false }));
  const pads = fingerPads(), points: T.Vector3[] = [], thumb: T.Vector3[] = [];
  const thumbTip = names.indexOf('thumb3');
  const tips = names.map((name, i) => group[i]! <= 2 && !name.endsWith('1'));
  function read(frame: T.Object3D, surface: ReturnType<typeof handleSurface>, opposition = false) {
    arm.anchor.updateWorldMatrix(true, true);
    frame.updateWorldMatrix(true, false);
    inv.copy(frame.matrixWorld).invert();
    for (let i = 0; i < transforms.length; i++) {
      transforms[i]!.multiplyMatrices(inv, skeleton.bones[i]!.matrixWorld).multiply(skeleton.boneInverses[i]!);
    }
    for (const m of minima) { m.gap = Infinity; m.finger = false; }
    let count = 0;
    pads.clear();
    thumb.length = 0;
    for (const { region, bone, p, indices, weights } of samples) {
      v.set(0, 0, 0);
      for (let j = 0; j < indices.length; j++) {
        v.addScaledVector(temp.copy(p).applyMatrix4(transforms[indices[j]!]!), weights[j]!);
      }
      v.multiplyScalar(1 / mm);
      if (opposition && (tips[bone] || bone === thumbTip)) {
        const pad = (points[count++] ??= new T.Vector3()).copy(v);
        if (bone === thumbTip) thumb.push(pad);
        else pads.add(pad);
      }
      if (Math.abs(v.z) > 40 || Math.abs(v.x) > 42) continue;
      const gap = surface.gap(v.x, v.y, v.z);
      const m = minima[region]!;
      if (gap < m.gap) {
        m.gap = gap;
        m.point.copy(v);
      }
    }
    const tip = minima[4]!;
    for (const p of thumb) {
      const d = pads.gap(p);
      if (d >= tip.gap) continue;
      tip.gap = d;
      tip.point.copy(p);
      tip.finger = true;
    }
    for (const m of minima) if (Number.isFinite(m.gap)) m.point.multiplyScalar(mm).applyMatrix4(frame.matrixWorld);
    return minima;
  }
  return { read, samples, skeleton, names };
}
