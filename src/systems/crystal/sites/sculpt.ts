import { stocks, type Normal, type SiteTool, type V, type P } from './design';

const plus = (a: V, b: V, t = 1): V => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const sub = (a: V, b: V) => plus(a, b, -1);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: V): V => {
  const k = 1 / (Math.sqrt(dot(a, a)) || 1);
  return [a[0] * k, a[1] * k, a[2] * k];
};
const zero: V = [0, 0, 0];
const X: V = [1, 0, 0],
  Y: V = [0, 1, 0],
  Z: V = [0, 0, 1];
const axes = [X, Y, Z] as const;
const signs = [-1, 1];
const tau = 2 * Math.PI;
const direction = (d: V) => (Math.abs(d[2]) < 0.98 ? unit(cross(Z, d)) : unit(cross(Y, d)));
const dist = (a: V) => Math.sqrt(dot(a, a));
const dominant = (n: V) =>
  Math.abs(n[2]) >= Math.max(Math.abs(n[0]), Math.abs(n[1])) ? 2 : Math.abs(n[0]) >= Math.abs(n[1]) ? 0 : 1;

/** Indexed drawing in U,V,H. Keep material assignments separate from the
 * sculpture. Arc length is in map units. A timber joint should not scale
 * its fibres up to the length of the beam or wrap them around a corner. */
export class Sculpt implements SiteTool {
  pos: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  indices: number[] = [];
  stock: number[] = [];
  tint: number[] = [];
  edge: number[] = [];
  private grain = 0;
  private vertex(a: V, n: V, p: P, u: number, v: number, edge = 0) {
    const id = this.stock.push(stocks.indexOf(p[0])) - 1;
    this.tint.push(p[1]);
    this.edge.push(edge);
    this.pos.push(a[0], a[1], a[2]);
    this.normal.push(n[0], n[1], n[2]);
    this.uv.push(u + this.grain, v + 2.71 * this.grain);
    return id;
  }
  private face(a: V, b: V, c: V, d: V | undefined, p: P) {
    let n = cross(sub(b, a), sub(c, a));
    if (dot(n, n) < 1e-14) {
      if (d) this.face(a, c, d, undefined, p);
      return;
    }
    if (d) {
      const m = cross(sub(c, a), sub(d, a));
      if (dot(m, m) < 1e-14) d = undefined;
      else if (dot(m, n) < 0) {
        this.face(a, b, c, undefined, p);
        this.face(a, c, d, undefined, p);
        return;
      } else n = plus(n, m);
    }
    n = unit(n);
    const axis = dominant(n),
      u = axis === 0 ? 1 : 0,
      v = axis === 2 ? 1 : 2;
    const add = (pt: V) => this.vertex(pt, n, p, pt[u], pt[v]);
    const i = add(a);
    this.indices.push(i, add(b), add(c));
    if (d) this.indices.push(i, i + 2, add(d));
  }
  tri(a: V, b: V, c: V, p: P) {
    this.face(a, b, c, undefined, p);
  }
  quad(a: V, b: V, c: V, d: V, p: P) {
    this.face(a, b, c, d, p);
  }

  box(centre: V, size: V, p: P, bevel = 0) {
    this.prism(centre, size, p, bevel, axes);
  }
  beam(a: V, b: V, width: number, depth: number, p: P, bevel = 0) {
    const d = sub(b, a),
      len = dist(d);
    if (len < 1e-6) return;
    const w = unit(d),
      u = direction(w);
    this.prism(plus(a, d, 0.5), [width, depth, len], p, bevel, [u, cross(w, u), w]);
  }
  /** Three inset planes meet at each corner. Bridge them with twelve
   * chamfers and eight mitres. Split normals keep the flats broad. */
  private prism(c: V, size: V, p: P, bevel: number, basis: readonly V[]) {
    const small = Math.min(...size);
    if (small <= 0) return;
    const r = Math.max(0, Math.min(0.455 * small, bevel));
    const point = (s: V, i: number): V => {
      let a = c;
      for (let j = 0; j < 3; j++) a = plus(a, basis[j]!, s[j]! * (size[j]! * 0.5 - (i === j ? 0 : r)));
      return a;
    };
    const n = (s: V, i: number, amount: number): V => {
      let a = zero;
      for (let j = 0; j < 3; j++) a = plus(a, basis[j]!, s[j]! * (i === j ? 1 : amount));
      return unit(a);
    };
    this.grain = (this.stock.length * 13.647) % 37;
    const corners = (s: V, axis: number): V => {
      const t: V = [...s];
      t[axis] = -s[axis]!;
      return t;
    };
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3,
        k = (i + 2) % 3;
      const long = size[j]! > size[k]! ? j : k,
        across = long === j ? k : j;
      for (const sign of signs) {
        const s: V = [1, 1, 1];
        s[i] = sign;
        const start = this.stock.length;
        for (const t of [s, corners(s, j), corners(corners(s, j), k), corners(s, k)]) {
          const a = point(t, i),
            local = sub(a, c);
          this.vertex(a, n(t, i, r ? 0.105 : 0), p, dot(local, basis[long]!), dot(local, basis[across]!));
        }
        this.order(start, sign > 0);
        if (!r) continue;
        for (const other of signs) {
          s[j] = other;
          const begin = this.stock.length;
          for (const [t, h] of [
            [s, i],
            [s, j],
            [corners(s, k), j],
            [corners(s, k), i],
          ] as const) {
            const a = point(t, h);
            const tangentFree: V = [...t];
            tangentFree[k] = 0;
            this.vertex(a, n(tangentFree, h, 0.47), p, dot(sub(a, c), basis[k]!), h === i ? 0 : r * 1.414, 1);
          }
          this.order(begin, sign * other < 0);
        }
      }
    }
    if (r)
      for (const u of signs)
        for (const v of signs)
          for (const h of signs) {
            const s: V = [u, v, h],
              start = this.stock.length;
            for (let i = 0; i < 3; i++)
              this.vertex(point(s, i), n(s, i, 0.73), p, i === 0 ? r : 0, i === 1 ? r : 0, 1);
            this.indices.push(start, start + (u * v * h > 0 ? 1 : 2), start + (u * v * h > 0 ? 2 : 1));
          }
    this.grain = 0;
  }
  private order(i: number, forward: boolean) {
    if (forward) this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    else this.indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  /** Parallel transport avoids twisting a bundle as a root turns upright.
   * Share the side normals but split the two ends at their cut planes. */
  tube(points: V[], radius: number | number[], p: P, sides = 8, capped = true) {
    const line: V[] = [],
      radii: number[] = [];
    for (const [i, a] of points.entries()) {
      if (line.length && dist(sub(a, line[line.length - 1]!)) < 1e-6) continue;
      line.push(a);
      radii.push(Math.max(0.0005, typeof radius === 'number' ? radius : radius[i]!));
    }
    if (line.length < 2) return;
    const last = line.length - 1;
    const loop = last > 2 && dist(sub(line[0]!, line[last]!)) < 1e-5;
    const step = sides + 1;
    let across: V | undefined,
      initial: V | undefined,
      arc = 0;
    const start = this.stock.length;
    const mean = radii.reduce((x, y) => x + y, 0) / radii.length;
    for (let i = 0; i <= last; i++) {
      const pt = line[i]!,
        r = radii[i]!;
      const prev = i === 0 ? (loop ? last - 1 : 0) : i - 1,
        next = i === last ? (loop ? 1 : last) : i + 1;
      const dir1 = sub(pt, line[prev]!),
        dir2 = sub(line[next]!, pt);
      if (i) arc += dist(dir1);
      let tangent = unit(plus(unit(dir1), unit(dir2)));
      if (!dot(tangent, tangent)) tangent = unit(dir2);
      if (across) across = unit(plus(across, tangent, -dot(across, tangent)));
      if (!across || dot(across, across) < 0.5) across = direction(tangent);
      if (i === 0) initial = across;
      if (loop && i === last) across = initial!;
      const up = cross(tangent, across);
      const taper = (radii[prev]! - radii[next]!) / (dist(dir1) + dist(dir2));
      for (let j = 0; j <= sides; j++) {
        const angle = (tau * j) / sides;
        const radial = plus(plus(zero, across, Math.cos(angle)), up, Math.sin(angle));
        const id = this.vertex(plus(pt, radial, r), unit(plus(radial, tangent, taper)), p, arc, angle * mean);
        if (i && j) this.indices.push(id - step - 1, id - step, id, id - step - 1, id, id - 1);
      }
    }
    if (loop || !capped) return;
    for (const i of [0, last]) {
      const centre = line[i]!,
        normal = unit(sub(centre, line[i === 0 ? 1 : last - 1]!)),
        k = this.stock.length;
      const r = radii[i]!;
      for (let j = 0; j < sides; j++) {
        const index = (start + i * step + j) * 3,
          a = (tau * j) / sides;
        this.vertex(
          [this.pos[index]!, this.pos[index + 1]!, this.pos[index + 2]!],
          normal,
          p,
          r * Math.cos(a),
          r * Math.sin(a),
          0.37,
        );
        if (j > 1) this.indices.push(k, k + (i ? j - 1 : j), k + (i ? j : j - 1));
      }
    }
  }
  ring(c: V, normal: Normal, radius: number, wire: number, p: P, count = 20, sides = 6) {
    const i = normal === 'u' ? 1 : normal === 'v' ? 2 : 0;
    const pts: V[] = [];
    for (let j = 0; j <= count; j++) {
      const a = (tau * j) / count;
      pts.push(plus(plus(c, axes[i], radius * Math.cos(a)), axes[(i + 1) % 3]!, radius * Math.sin(a)));
    }
    this.tube(pts, wire, p, sides, false);
  }
  oval(c: V, r: V, p: P, count = 8, bands = 5) {
    if (Math.min(...r) <= 0) return;
    const step = count + 1;
    for (let i = 0; i <= bands; i++) {
      const lat = (i / bands - 0.5) * Math.PI,
        k = Math.cos(lat),
        z = Math.sin(lat);
      for (let j = 0; j <= count; j++) {
        const angle = (tau * j) / count,
          u = k * Math.cos(angle),
          v = k * Math.sin(angle);
        const pt: V = [c[0] + u * r[0], c[1] + v * r[1], c[2] + z * r[2]];
        const n = unit([u / r[0], v / r[1], z / r[2]]);
        const id = this.vertex(pt, n, p, angle * (r[0] + r[1]) * 0.5, lat * r[2]);
        if (i && j) {
          if (i > 1) this.indices.push(id - step - 1, id - step, id);
          if (i < bands) this.indices.push(id - step - 1, id, id - 1);
        }
      }
    }
  }
}
