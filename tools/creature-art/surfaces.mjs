// Work in glTF bind space (+Y up, +Z forward) before packing for the game.
import { Vector3, Matrix4 } from 'three';
import assert from 'node:assert/strict';
export const { sin, cos, abs, pow, PI, max, min, hypot } = Math;
export const tau = 2 * PI;
export const clamp = (x) => max(0, min(1, x));
export const smooth = (l, r, x) => {
  const t = clamp((x - l) / (r - l));
  return t * t * (3 - 2 * t);
};
export const mix = (x, y, f) => x + (y - x) * f;
export const tone = (color, k) => color.map((c) => c * k);
export function pigment(hex, k = 1) {
  return [16, 8, 0].map((shift) => k * pow(((hex >> shift) & 255) / 255, 2.2));
}
export const scale = (a, b) => a.map((c, i) => c * b[i]);
export function blend(a, b, f) {
  return a.map((v, i) => mix(v, b[i], f));
}

export function rest(doc, skin = 0) {
  const sk = doc.g.skins?.[skin];
  if (!sk) return {};
  const matrices = doc.get(sk.inverseBindMatrices);
  return Object.fromEntries(
    sk.joints.map((id, j) => {
      const bind = new Matrix4().fromArray(matrices, j * 16).invert();
      return [doc.g.nodes[id].name, { j, at: new Vector3().setFromMatrixPosition(bind).toArray() }];
    }),
  );
}

// Transport the tangent frame with the sculpt. Rebuilding normals from
// adjacent triangles alone would expose every UV boundary as a hard crease.
export function sculpt(a, shape, paint, names) {
  const p = a.POSITION,
    n = a.NORMAL,
    t = a.TANGENT,
    c = a.COLOR_0;
  const normal = new Vector3(),
    u = new Vector3(),
    v = new Vector3(),
    base = new Vector3(),
    s = new Vector3(),
    b = new Vector3();
  for (let i = 0; i < p.length / 3; i++) {
    const x = p[i * 3],
      y = p[i * 3 + 1],
      z = p[i * 3 + 2];
    const bone = a.JOINTS_0 ? names[a.JOINTS_0[i * 4]] : '';
    if (paint && c) {
      const rgb = paint(x, y, z, bone, [c[i * 4] / 65535, c[i * 4 + 1] / 65535, c[i * 4 + 2] / 65535], i);
      for (let j = 0; j < 3; j++) c[i * 4 + j] = Math.round(clamp(rgb[j]) * 65535);
    }
    if (!shape) continue;
    const target = shape(x, y, z, bone, i);
    if (!target) continue;
    base.fromArray(target);
    base.toArray(p, i * 3);
    normal.fromArray(n, i * 3);
    if (t) u.fromArray(t, i * 4);
    else
      u.set(0, abs(normal.y) > 0.8 ? 0 : 1, abs(normal.y) > 0.8 ? 1 : 0)
        .cross(normal)
        .normalize();
    v.crossVectors(normal, u);
    const h = 0.00012;
    function pushed(out, dir) {
      const xi = x + h * dir.x,
        yi = y + h * dir.y,
        zi = z + h * dir.z;
      out
        .fromArray(shape(xi, yi, zi, bone, i) ?? [xi, yi, zi])
        .sub(base)
        .normalize();
    }
    pushed(s, u);
    pushed(b, v);
    normal.crossVectors(s, b);
    if (normal.lengthSq() > 0.0001) {
      normal.normalize().toArray(n, i * 3);
      if (t) s.toArray(t, i * 4);
    }
  }
}

// New sculpted pieces reuse the receiving primitive, fabric map and joint
// indices. They are already sparse strips, so add them after body reduction.
export function relief(rig) {
  const p = [],
    n = [],
    t = [],
    uv = [],
    colors = [],
    joints = [],
    influence = [],
    faces = [];
  function grid(nx, ny, sample, flip = false) {
    const from = p.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          v = j / ny;
        const [point, pigment, bones, tex = [u, v]] = sample(u, v, i, j);
        p.push(...point);
        uv.push(...tex);
        colors.push(...pigment.map((x) => Math.round(clamp(x) * 65535)), 65535);
        if (bones) {
          const group = typeof bones === 'string' ? { [bones]: 1 } : bones;
          const w = Object.entries(group)
            .filter(([, w]) => w > 0)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4);
          const total = w.reduce((sum, [, weight]) => sum + weight, 0);
          assert(total > 0 && w.every(([name]) => rig[name]), JSON.stringify(group));
          for (let k = 0; k < 4; k++) {
            joints.push(w[k] ? rig[w[k][0]].j : 0);
            influence.push(w[k] ? w[k][1] / total : 0);
          }
        }
        if (i && j) {
          const d = p.length / 3 - 1;
          if (flip) faces.push(d - nx - 2, d, d - nx - 1, d - nx - 2, d - 1, d);
          else faces.push(d - nx - 2, d - nx - 1, d, d - nx - 2, d, d - 1);
        }
      }
    const x = new Vector3(),
      y = new Vector3(),
      scratch = new Vector3(),
      z = new Vector3();
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const at = from + j * (nx + 1) + i;
        x.fromArray(p, (at + Number(i < nx)) * 3)
          .sub(scratch.fromArray(p, (at - Number(i > 0)) * 3))
          .normalize();
        y.fromArray(p, (at + Number(j < ny) * (nx + 1)) * 3)
          .sub(scratch.fromArray(p, (at - Number(j > 0) * (nx + 1)) * 3))
          .normalize();
        z.crossVectors(x, y).normalize();
        if (z.lengthSq() < 0.5) z.set(0, 0, 1);
        if (x.lengthSq() < 0.5) x.set(1, 0, 0);
        if (flip) z.negate();
        n.push(z.x, z.y, z.z);
        t.push(x.x, x.y, x.z, flip ? -1 : 1);
      }
  }
  // A curved horn, thread or rolled edge. Parallel transport keeps seams
  // aligned even when the centre line turns through the vertical.
  function cord(rows, cols, path) {
    const axis = new Vector3(),
      normal = new Vector3(),
      side = new Vector3(),
      scratch = new Vector3();
    const slices = Array.from({ length: rows + 1 }, (_, j) => path(j / rows));
    grid(cols, rows, (u, v, i, j) => {
      const [pos, r, color, bone, aspect = 1] = slices[j];
      if (i === 0) {
        axis
          .fromArray(slices[min(rows, j + 1)][0])
          .sub(scratch.fromArray(slices[max(j - 1, 0)][0]))
          .normalize();
        if (!j) normal.set(1, 0, 0);
        if (abs(normal.dot(axis)) > 0.96) normal.set(0, 0, 1);
        side.crossVectors(axis, normal).normalize();
        normal.crossVectors(side, axis).normalize();
      }
      const q = scratch
        .fromArray(pos)
        .addScaledVector(normal, cos(u * tau) * r)
        .addScaledVector(side, sin(u * tau) * r * aspect);
      return [q.toArray(), color, bone, [u * 0.48, v * 1.65]];
    });
  }
  function append(a, source) {
    const start = a.POSITION.length / 3;
    if (!p.length) return source;
    const attrs = {
      POSITION: p,
      NORMAL: n,
      TANGENT: t,
      TEXCOORD_0: uv,
      COLOR_0: colors,
      JOINTS_0: joints,
      WEIGHTS_0: influence,
    };
    for (const [name, old] of Object.entries(a)) {
      const extra = attrs[name];
      assert(extra && old.length / start === extra.length / (p.length / 3), name);
      const result = new old.constructor(old.length + extra.length);
      result.set(old);
      result.set(extra, old.length);
      a[name] = result;
    }
    const indices = new Uint32Array(source.length + faces.length);
    indices.set(source);
    indices.set(
      faces.map((i) => i + start),
      source.length,
    );
    return indices;
  }
  return { grid, cord, append };
}
