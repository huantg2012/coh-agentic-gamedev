import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inlayGeometry } from './inlay';

const { sin, cos, PI } = Math;
const V = T.Vector3;
type Point = [number, number, number];
type Path = (t: number) => T.Vector3;

// A shell grows in courses. Keep the cross section in a transported frame so
// neither the flutes nor the texture jump when a rib turns past the vertical.
class Shell {
  private points: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private triangles: number[] = [];
  private drift: number[] = [];
  sweep(
    center: Path,
    width: (t: number) => number,
    depth: number,
    steps: number,
    sides: number,
    tint: number,
    twist = 0,
    ribs = 0,
    wind?: (t: number) => number,
  ) {
    const base = this.points.length / 3,
      c = new T.Color(tint);
    let binormal = new V(0, 0, 1),
      distance = 0;
    const spine = Array.from({ length: steps + 1 }, (_, i) => center(i / steps));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        p = spine[i]!,
        r = width(t);
      const tangent = spine[Math.min(i + 1, steps)]!.clone()
        .sub(spine[Math.max(0, i - 1)]!)
        .normalize();
      if (i) distance += p.distanceTo(spine[i - 1]!);
      if (Math.abs(binormal.dot(tangent)) > 0.998) binormal.set(1, 0, 0);
      const n = new V().crossVectors(tangent, binormal).normalize();
      binormal.crossVectors(n, tangent).normalize();
      for (let j = 0; j <= sides; j++) {
        const a = (2 * PI * j) / sides,
          angle = a + twist * t;
        const crest = ribs ? Math.pow(0.5 + 0.5 * cos(a * ribs), 2) : 0;
        const w = r * (1 + 0.21 * crest + 0.055 * sin(a * 3 + 7 * t));
        const q = p
          .clone()
          .addScaledVector(n, w * cos(angle))
          .addScaledVector(binormal, w * sin(angle) * depth);
        const light =
          (0.34 + 0.43 * t + 0.51 * crest + 0.17 * sin(4 * a - t * 5)) * (0.88 + 0.12 * cos(a + 6 * t));
        this.points.push(q.x, q.y, q.z);
        this.colors.push(c.r * light, c.g * light, c.b * light * (1 - 0.25 * crest));
        this.uv.push(j / sides, distance);
        if (wind) this.drift.push(wind(t));
        if (!i || !j) continue;
        const k = base + i * (sides + 1) + j;
        this.triangles.push(k - sides - 2, k - 1, k, k - sides - 2, k, k - sides - 1);
      }
    }
  }
  geo() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    if (this.drift.length) g.setAttribute('drift', new T.Float32BufferAttribute(this.drift, 1));
    g.setIndex(this.triangles);
    g.computeVertexNormals();
    return g;
  }
}
function curve(...points: Point[]): Path {
  const spline = new T.CatmullRomCurve3(points.map((p) => new V(...p)));
  return (t) => spline.getPoint(t);
}

// Smaller shells peel off the outside of the primary arch. All branches
// and fibres share the same parent curves, including at reduced detail.
export function arch(variant: number, random: () => number) {
  const trunk = new Shell(),
    tendrils = new Shell(),
    lights = new Shell();
  const hook = variant === 0 ? 1.04 : variant === 1 ? 0.27 : 1.18;
  const bend = variant === 1 ? 0.16 : variant === 2 ? -0.073 : 0.11;
  const spine = curve(
    [0, -0.16, 0],
    [-0.012, 0.08, 0],
    [-bend, 0.37, 0.03],
    [0.04, 0.71, -0.05],
    [hook * 0.41, variant === 1 ? 1.02 : 0.88, 0.01],
    [hook * 0.78, variant === 2 ? 0.73 : 1.06, 0.06],
    [hook, variant === 1 ? 1.36 : variant === 0 ? 0.93 : 0.704, 0],
  );
  const radius = (t: number) =>
    (0.147 - 0.104 * t + 0.027 * cos(12 * t - 0.9)) * (1 - t ** 5) * T.MathUtils.smoothstep(t, 0, 0.14);
  trunk.sweep(spine, radius, 0.83, 35, 26, variant === 2 ? 0x796353 : 0x625653, 2.89, 8);
  // The high fork and its outstretched partner split at the same knot. On the
  // other bank only a weathered stump remains where this fork used to grow.
  if (variant !== 0) {
    const branch = curve(
      spine(0.35).toArray(),
      [-0.19, 0.74, 0.08],
      [-0.32, 0.87, 0.23],
      variant === 1 ? [-0.54, 1.13, 0.29] : [-0.48, 0.89, 0.36],
      variant === 1 ? [-0.61, 1.3, 0.26] : [-0.87, 1.06, 0.42],
    );
    trunk.sweep(branch, (t) => 0.103 * (1 - t) ** 0.76, 0.69, 19, 14, 0x94775f, 2.86, 5);
    for (let j = 0; j < 5; j++) {
      const begin = branch(0.33 + 0.118 * j),
        d = j % 2 === 0 ? 1 : -1;
      const twig = curve(
        begin.toArray(),
        begin
          .clone()
          .add(new V(-0.12, 0.08, -d * 0.137))
          .toArray(),
        begin
          .clone()
          .add(new V(-0.24, 0.18 + 0.09 * Math.sin(j * 5), -d * 0.25))
          .toArray(),
      );
      trunk.sweep(twig, (t) => 0.034 * (1 - t), 0.76, 8, 7, j % 2 ? 0x776b54 : 0xb9a486, 1.9, 4);
    }
  }
  for (let k = 0; k < 11; k++) {
    const a = (k * 2 * PI) / 11;
    const dz = sin(a),
      dx = cos(a);
    const end = 0.34 + 0.58 * random(),
      swell = 0.13 + random() * 0.13;
    const buttress: Path = (t) => {
      const f = 0.12 + (end - 0.12) * t,
        p = spine(f),
        phi = a + f * 3.9;
      // Flared feet converge, then split again into backwards-facing scales.
      const lip = 0.055 * t ** 8,
        r = radius(f) * 0.95 + swell * (1 - t) ** 5 + lip;
      const slope = T.MathUtils.smoothstep(f, 0.29, 0.72);
      return p.add(
        new V(
          r * cos(phi) * (1 - 0.78 * slope) + lip - swell * dx * (1 - t) ** 9,
          -0.18 * (1 - t) ** 3 - r * cos(phi) * slope + lip,
          r * sin(phi) * 0.85 + swell * dz * 0.3 * (1 - t) ** 3,
        ),
      );
    };
    const w = (t: number) =>
      (0.052 + 0.043 * (1 - t) ** 3) * Math.pow(1 - t, 0.65) * T.MathUtils.smoothstep(t, 0, 0.21);
    trunk.sweep(buttress, w, 0.61, 21, 12, k % 3 === 0 ? 0xd6c69f : 0x92816a, -1.6, 3);
    if (k % 2 === 0)
      trunk.sweep(
        (t) => buttress(t).add(new V(0.013 * dx, 0.02 * t, 0.026 * dz * (1 - t))),
        (t) => w(t) * 0.35,
        0.59,
        19,
        6,
        0xc5c2ab,
        1.5,
      );
  }
  // The split fans carry ragged beards. Leave spans of open air between knots.
  for (let k = 0; k < 7; k++) {
    const f = 0.31 + k * 0.081,
      a = k * 2.4 + variant;
    const p = spine(f),
      l = 0.28 + random() * 0.32;
    const dx = l * cos(a),
      dz = l * sin(a);
    const limb = curve(
      p.toArray(),
      [p.x + dx * 0.4, p.y + 0.117, p.z + dz * 0.29],
      [p.x + dx * 0.76 + 0.101, p.y + 0.145, p.z + dz * 0.76],
      [p.x + dx + 0.23, p.y + 0.185 + random() * 0.19, p.z + dz],
    );
    trunk.sweep(limb, (t) => 0.079 * (1 - t) ** 1.36, 0.81, 13, 12, k % 2 ? 0x66554c : 0x9a8263, 2.1, 3);
    for (let j = 0; j < 5; j++) {
      const u = 0.12 + 0.12 * j,
        b = limb(u),
        v = 0.088 + random() * 0.12;
      const vane = curve(
        b.toArray(),
        [b.x + 0.024 + dx * 0.14, b.y + v * 0.55, b.z + dz * 0.13],
        [b.x + 0.094 + dx * 0.31, b.y + v, b.z + dz * 0.28],
      );
      trunk.sweep(vane, (t) => 0.039 * (1 - u) * (1 - t * t), 0.32, 5, 6, j % 2 ? 0x88918b : 0xc8ba98, 1.3);
    }
    const knots = 3 + Math.floor(random() * 3);
    for (let j = 0; j < knots; j++) {
      const u = 0.23 + random() * 0.64;
      const drop = Math.min(limb(u).y - 0.43, 0.056 + random() ** 2 * 0.37);
      for (let s = 0; s < 4; s++) {
        const b = limb(u + 0.028 * s),
          len = drop * (0.43 + random() * 0.55),
          wav = random() * 0.012;
        const cord: Path = (t) =>
          new V(b.x + 0.041 * t * t + wav * sin(t * 7), b.y - len * t, b.z + t * wav * sin(t * 6 + k));
        tendrils.sweep(
          cord,
          (t) => (s === 0 ? 0.014 : 0.0047) * (1 - t ** 0.67),
          0.64,
          6,
          4,
          s === 0 ? 0x587071 : 0xb8b09b,
          0,
          0,
          (t) => len * t * t,
        );
        if (s === 1 && j % 2 === 0) {
          const tint = k % 3 === 2 ? 0xf1b179 : 0x92ded1;
          lights.sweep(
            (t) => cord(0.51 + 0.47 * t),
            (t) => 0.0015 * Math.sin(PI * t),
            1,
            5,
            4,
            tint,
            0,
            0,
            (t) => len * (0.51 + 0.47 * t) ** 2,
          );
          lights.sweep(
            (t) => cord(0.93 + 0.085 * t),
            (t) => 0.0061 * sin(PI * t),
            1,
            4,
            5,
            tint,
            0,
            0,
            (t) => len * (0.93 + 0.085 * t) ** 2,
          );
        }
      }
    }
  }
  // Splayed roots carry the trunk across the eroded banks. On a hollow the
  // same root fan sinks into the crown but never into the player's eye band.
  for (let j = 0; j < 8; j++) {
    const a = variant * 0.88 + j * PI * 0.25;
    const reach = 0.245 + 0.084 * cos(5.89 * j + variant);
    const root = curve(
      spine(0.19 + 0.052 * sin(j * 6.97)).toArray(),
      [cos(a + 0.21) * 0.113, 0.111, 0.124 * sin(a + 0.21)],
      [cos(a) * 0.164, 0.074 + 0.031 * cos(j), 0.156 * sin(a)],
      [cos(a - 0.09) * reach, -0.01, sin(a - 0.09) * reach],
      [cos(a - 0.2) * (reach + 0.054), -0.151, sin(a - 0.2) * (reach + 0.054)],
    );
    trunk.sweep(
      root,
      (t) => (0.064 + 0.014 * sin(j * 4.27)) * (1 - t * t),
      0.56,
      13,
      8,
      j % 3 ? 0x675f52 : 0x938376,
      1.97,
      3,
    );
    if (j % 2 === 0) {
      const spur = curve(
        root(0.38).toArray(),
        [cos(a + 0.23) * 0.227, 0.028, 0.233 * sin(a + 0.23)],
        [cos(a + 0.27) * reach, -0.086, reach * sin(a + 0.27)],
      );
      trunk.sweep(spur, (t) => 0.027 * (1 - t), 0.68, 6, 6, 0x988973, 0.9, 2);
    }
  }
  const crystal = trunk.geo();
  const pos = crystal.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const y = Math.max(-0.16, pos.getY(i)),
      root = 0.9 + 0.1 * T.MathUtils.smoothstep(y, -0.16, 0.12);
    pos.setXYZ(i, pos.getX(i) * root, y, pos.getZ(i) * root);
  }
  crystal.computeVertexNormals();
  const splinters: T.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const side = variant * 1.32 + 2.49 * i;
    const axis = new V(cos(side), 0.91 + variant * 0.32, sin(side)).normalize();
    const origin = spine(0.255 + i * 0.193);
    const size = [0.329, 0.251, 0.178][i]!;
    for (let j = 0; j < 5; j++) {
      const v = axis
        .clone()
        .add(new V(0.19 * sin(j * 5), 0.16 * cos(j * 4), 0.1 * sin(4 * j)))
        .normalize();
      const start = origin
        .clone()
        .add(new V(0.032 * sin(2.4 * j), 0.026 * cos(j * 2.4), -0.023 * j * sin(side)));
      const h = size * (j === 0 ? 1 : 0.38 + 0.34 * Math.abs(sin(j * 2.23)));
      const shape = inlayGeometry(variant * 31 + i * 5 + j);
      const quaternion = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), v);
      shape.applyMatrix4(new T.Matrix4().compose(start, quaternion, new V(h * 0.17, h, h * 0.13)));
      splinters.push(shape);
    }
  }
  const graft = mergeGeometries(splinters);
  for (const g of splinters) g.dispose();
  return { crystal, graft, cords: tendrils.geo(), silk: lights.geo() };
}

// A midrib with a shallow crease, swept in four sections. Both sides
// receive light. The foot is dark and the last few millimetres bleach out.
function blade() {
  const p: number[] = [],
    c: number[] = [],
    uv: number[] = [],
    faces: number[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i * 0.2,
      x = t * (0.22 + 1.14 * t),
      y = t * (1.57 - 0.83 * t),
      z = t * t * 0.12;
    const w = (0.162 + 0.15 * sin(t * PI)) * (1 - t ** 4);
    for (let j = -1; j <= 1; j++) {
      const f = 0.27 + 0.73 * t + (j === 0 ? 0.27 : 0);
      p.push(x + w * j * sin(t * 1.43), y + (j === 0 ? w * 0.14 : 0), z + w * j * cos(t * 1.43));
      c.push(f, f * (0.62 + 0.26 * t), f * (0.31 + 0.46 * t));
      uv.push((j + 1) / 2, t);
      if (i === 0 || j === -1) continue;
      const k = 3 * i + j + 1;
      faces.push(k - 4, k - 3, k);
      if (i !== 5) faces.push(k - 4, k, k - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}
export function rush(seed: boolean) {
  if (!seed) return blade();
  const shell = new Shell();
  const stem: Path = (t) => new V(0.19 * t + 1.13 * t * t, t * (1.56 - 0.68 * t), 0.1 * t * t);
  shell.sweep(stem, (t) => 0.045 * (1 - t * 0.77), 0.9, 5, 3, 0xdbc6a1, -1);
  for (let i = 0; i < 6; i++) {
    const u = 0.56 + i * 0.063,
      p = stem(u),
      d = i % 2 ? -1 : 1;
    shell.sweep(
      (t) => new V(p.x + 0.46 * t, p.y + t * (0.19 - u * 0.096), p.z + 0.178 * t * d),
      (t) => 0.081 * sin(PI * t),
      0.77,
      2,
      3,
      i < 3 ? 0xc29e72 : 0xffddae,
    );
  }
  return shell.geo();
}

function shale() {
  const bottom: Point[] = [
    [1, 0.13, 0],
    [0.47, 0.08, 0.68],
    [-0.66, 0.18, 0.54],
    [-0.93, 0.07, -0.24],
    [-0.17, 0.02, -0.61],
    [0.83, 0.15, -0.49],
  ];
  const top: Point[] = bottom.map(([x, , z], i) => [
    x * (0.81 + 0.15 * cos(i)) + 0.13,
    0.83 - 0.12 * x + 0.07 * z + 0.051 * sin(2.77 * i),
    z * 0.89,
  ]);
  const lip: Point[] = top.map(([x, y, z], i) => [
    x * (0.82 + 0.11 * cos(2.2 * i)),
    y + 0.041 + 0.071 * sin(i * 1.95 + 0.39),
    z * 0.86,
  ]);
  const p: number[] = [],
    c: number[] = [],
    uv: number[] = [];
  const face = (a: Point, b: Point, d: Point, v: number) => {
    for (const point of [a, b, d]) {
      p.push(...point);
      const light = v * (0.23 + 0.81 * point[1]);
      c.push(0.6 * light, 0.64 * light, 0.7 * light);
      uv.push(point[0], point[2]);
    }
  };
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    face(bottom[i]!, top[i]!, top[j]!, 0.53 + 0.19 * cos(i));
    face(bottom[i]!, top[j]!, bottom[j]!, 0.52 + 0.17 * sin(i * 3.08));
    face(top[i]!, lip[i]!, top[j]!, 1.07 + 0.27 * cos(i * 0.97));
    face(lip[i]!, lip[j]!, top[j]!, 0.91 + 0.29 * sin(i * 1.76));
    face(lip[i]!, [0.14, 1, 0.02], lip[j]!, 0.86 + 0.22 * sin(i * 1.8));
    face(bottom[i]!, bottom[j]!, [0, 0.04, 0], 0.18);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
// Broken quartz has one blunt, asymmetric tip, a translucent band and a
// much darker foot. The same specimen is used for small outcrops and chips.
export function shard(chip = false) {
  if (chip) return shale();
  const shell = new Shell();
  const radii = [0.86, 0.98, 0.94, 0.79, 0];
  const y = [0, 0.52, 0.76, 0.83, 1];
  shell.sweep(
    (t) => new V(0.27 * t * t, y[Math.round(t * 4)]!, 0.16 * t),
    (t) => radii[Math.round(t * 4)]!,
    0.84,
    4,
    7,
    0xccf2f4,
    0.19,
  );
  const g = shell.geo(),
    p = g.attributes.position!,
    c = g.attributes.color!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      h = p.getY(i);
    p.setY(i, h * (1 - 0.17 * x + 0.09 * z));
    const v = h < 0.6 ? 0.6 : h < 0.8 ? 0.93 : h < 1 ? 1.42 : 2.3;
    c.setXYZ(i, c.getX(i) * v, c.getY(i) * v, c.getZ(i) * v);
  }
  const facets = g.toNonIndexed();
  facets.computeVertexNormals();
  return facets;
}
