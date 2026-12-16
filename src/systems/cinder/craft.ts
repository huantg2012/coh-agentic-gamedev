import * as T from 'three';

/** Local space for the works is Y up, +Z towards the kiln mouth. Shapes are
 * assembled in one buffer per finish, so a course of bricks is not a draw call. */
export type Point = [number, number, number];
export type Ink = T.Color | number;
export const TAU = 2 * Math.PI;
export const { cos, sin } = Math;
export const paint = (ink: Ink, light = 1) => new T.Color(ink).multiplyScalar(light);
export const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const polar = (x: number, y: number, z: number, r: number, a: number): Point => [
  x + sin(a) * r,
  y,
  z + cos(a) * r,
];

export class Clay {
  private xyz: number[] = [];
  private rgb: number[] = [];
  private indices: number[] = [];
  private uv: number[] = [];

  point(p: Point, ink: Ink, u = 0, v = 0) {
    const color = typeof ink === 'number' ? new T.Color(ink) : ink;
    this.xyz.push(...p);
    this.rgb.push(color.r, color.g, color.b);
    this.uv.push(u, v);
    return this.xyz.length / 3 - 1;
  }
  face(a: number, b: number, c: number, d?: number) {
    this.indices.push(a, b, c);
    if (d !== undefined) this.indices.push(c, d, a);
  }
  quad(a: Point, b: Point, c: Point, d: Point, ink: Ink, rim: Ink = ink) {
    this.face(
      this.point(a, ink, 0, 0),
      this.point(b, ink, 1, 0),
      this.point(c, rim, 1, 1),
      this.point(d, rim, 0, 1),
    );
  }
  block(a: Point, b: Point, c: Point, d: Point, e: Point, f: Point, g: Point, h: Point, ink: Ink) {
    this.quad(a, b, c, d, ink);
    this.quad(h, g, f, e, ink);
    this.quad(b, a, e, f, paint(ink, 0.62));
    this.quad(c, b, f, g, paint(ink, 0.86));
    this.quad(d, c, g, h, paint(ink, 1.12));
    this.quad(a, d, h, e, paint(ink, 0.91));
  }
  slab(x: number, y: number, z: number, w: number, h: number, d: number, ink: Ink, yaw = 0) {
    const p = (i: number, j: number, k: number): Point => [
      x + (i * w * cos(yaw) + k * d * sin(yaw)) * 0.5,
      y + h * j * 0.5,
      z + (-i * w * sin(yaw) + k * d * cos(yaw)) * 0.5,
    ];
    this.block(
      p(-1, -1, 1),
      p(1, -1, 1),
      p(1, 1, 1),
      p(-1, 1, 1),
      p(-1, -1, -1),
      p(1, -1, -1),
      p(1, 1, -1),
      p(-1, 1, -1),
      ink,
    );
  }
  /** Tapered beam or round section. The ring frame remains perpendicular
   * to the line even when the cable is almost vertical. */
  rod(a: Point, b: Point, radius: number, ink: Ink, sides = 5, end = radius, cap = true) {
    const axis = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    if (!axis.lengthSq()) return;
    const u = new T.Vector3(0, 1, 0);
    if (Math.abs(axis.y) > 0.93) u.set(1, 0, 0);
    u.cross(axis).normalize();
    const v = axis.clone().cross(u);
    const p = (center: Point, i: number, r: number): Point => {
      const t = (TAU * (i + 0.5)) / sides;
      return new T.Vector3()
        .fromArray(center)
        .addScaledVector(u, cos(t) * r)
        .addScaledVector(v, sin(t) * r)
        .toArray();
    };
    const bottom = [],
      top = [];
    for (let i = 0; i < sides; i++) {
      bottom.push(this.point(p(a, i, radius), ink, i / sides));
      top.push(this.point(p(b, i, end), ink, i / sides, 1));
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.face(bottom[i]!, bottom[j]!, top[j]!, top[i]!);
      if (cap && i > 0 && i < sides - 1) {
        this.face(bottom[0]!, bottom[j]!, bottom[i]!);
        this.face(top[0]!, top[i]!, top[j]!);
      }
    }
  }
  /** Voussoir with different radii at the foot and head. */
  brick(
    a: number,
    b: number,
    bottom: number,
    top: number,
    r: number,
    outer: number,
    depth: number,
    ink: Ink,
  ) {
    const p = (t: number, y: number, l: number) => polar(0, y, 0, l, t);
    this.block(
      p(a, bottom, r),
      p(b, bottom, r),
      p(b, top, outer),
      p(a, top, outer),
      p(a, bottom, r - depth),
      p(b, bottom, r - depth),
      p(b, top, outer - depth),
      p(a, top, outer - depth),
      ink,
    );
  }
  band(y: number, h: number, r: number, depth: number, ink: Ink, n = 32, a = 0, b = TAU) {
    for (let i = 0; i < n; i++)
      this.brick(a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n, y, y + h, r, r, depth, ink);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return g;
  }
}

/** Asset transforms stay static; moving pieces use their own local frame. */
export function seat(
  parent: T.Object3D,
  g: T.BufferGeometry,
  mat: T.Material,
  id: string,
  x = 0,
  y = 0,
  z = 0,
  scale = 1,
  angle = 0,
  shadow = true,
) {
  const m = new T.Mesh(g, mat);
  m.name = 'kilns/' + id;
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.position.set(x, y, z);
  m.rotation.y = angle;
  m.scale.setScalar(scale);
  m.updateMatrix();
  m.matrixAutoUpdate = false;
  parent.add(m);
  return m;
}
