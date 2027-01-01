import type { Sculpt } from './sculpt';
import type { V } from './design';

/** Bake broad occlusion and exposure to precipitation on the assembled
 * standard pieces. The coefficients travel with the sculpture, including
 * when the showroom lifts the roof off or a map rotates a building. */
export interface Exposure {
  light: Float32Array;
  open: Uint8Array;
}

interface Projection {
  x: Float32Array;
  y: Float32Array;
  depth: Float32Array;
  sky: Float32Array;
  inside: Float32Array;
  front: Float32Array;
  back: Float32Array;
}
function raster(q: Projection, idx: number[], stride: number, plane: Float32Array) {
  const { x, y, depth } = q;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]!,
      b = idx[i + 1]!,
      c = idx[i + 2]!;
    const u = x[a]!,
      v = y[a]!,
      bx = x[b]!,
      by = y[b]!,
      cx = x[c]!,
      cy = y[c]!;
    const x0 = Math.ceil(Math.min(u, bx, cx)),
      x1 = Math.floor(Math.max(u, bx, cx));
    const y0 = Math.ceil(Math.min(v, by, cy)),
      y1 = Math.floor(Math.max(v, by, cy));
    if (x0 > x1 || y0 > y1) continue;
    const du = bx - u,
      dv = by - v,
      eu = cx - u,
      ev = cy - v,
      area = du * ev - dv * eu;
    if (Math.abs(area) < 1e-7) continue;
    const h = depth[a]!,
      dh = depth[b]! - h,
      eh = depth[c]! - h;
    for (let row = y0; row <= y1; row++) {
      for (let col = x0; col <= x1; col++) {
        const f = ((col - u) * ev - (row - v) * eu) / area;
        if (f < 0 || f > 1) continue;
        const g = ((row - v) * du - (col - u) * dv) / area;
        if (g < 0 || f + g > 1) continue;
        const k = row * stride + col;
        plane[k] = Math.max(plane[k]!, h + f * dh + g * eh);
      }
    }
  }
}

export function illuminate(groups: Sculpt[], size: number, samples = 14) {
  // Centred geometry, room fully assembled. A fixed stencil makes the
  // pattern independent of the map seed, camera and hardware.
  const scale = Math.min(6, 460 / size),
    width = Math.ceil(size * scale) + 8;
  const plane = new Float32Array(width * width);
  const work: Projection[] = groups.map((s) => {
    const f = () => new Float32Array(s.stock.length);
    return { x: f(), y: f(), depth: f(), sky: f(), inside: f(), front: f(), back: f() };
  });
  const result: Exposure[] = groups.map((s) => ({
    light: new Float32Array(s.stock.length),
    open: new Uint8Array(s.stock.length),
  }));
  for (let l = 0; l <= samples; l++) {
    const h = l === 0 ? 1 : 1 - (2 * (l - 0.5)) / samples,
      a = l * 2.39996322972865,
      r = Math.sqrt(1 - h * h);
    const u = Math.cos(a),
      v = Math.sin(a),
      n: V = [r * u, r * v, h];
    plane.fill(-Infinity);
    for (let m = 0; m < groups.length; m++) {
      const s = groups[m]!,
        q = work[m]!,
        p = s.pos;
      for (let j = 0; j < s.stock.length; j++) {
        const i = j * 3,
          x = p[i]!,
          y = p[i + 1]!,
          z = p[i + 2]!;
        q.x[j] = 0.5 * width + (y * u - x * v) * scale;
        q.y[j] = 0.5 * width + (r * z - h * (x * u + y * v)) * scale;
        q.depth[j] = x * n[0] + y * n[1] + z * n[2];
      }
      raster(q, s.indices, width, plane);
    }
    for (let m = 0; m < groups.length; m++) {
      const s = groups[m]!,
        q = work[m]!,
        o = result[m]!,
        norms = s.normal;
      for (let j = 0; j < s.stock.length; j++) {
        const upper = plane[Math.round(q.y[j]!) * width + Math.round(q.x[j]!)]!;
        const delta = upper - q.depth[j]!;
        if (l === 0) {
          o.open[j] = delta < 0.28 ? 255 : delta < 1.4 ? 110 : 0;
          continue;
        }
        const d = n[0] * norms[j * 3]! + n[1] * norms[j * 3 + 1]! + n[2] * norms[j * 3 + 2]!;
        const w = Math.abs(d);
        const visible = delta * w < 0.48 / scale + 0.045 ? 1 : Math.min(0.41, delta * 0.012);
        if (d >= 0) {
          q.front[j]! += w;
          q.sky[j]! += w * visible;
        } else {
          q.back[j]! += w;
          q.inside[j]! += w * visible;
        }
      }
    }
  }
  for (let m = 0; m < groups.length; m++) {
    const q = work[m]!,
      o = result[m]!;
    for (let j = 0; j < o.light.length; j++) {
      const visible = Math.max(q.sky[j]! / q.front[j]!, q.inside[j]! / q.back[j]!);
      o.light[j] = 0.34 + 0.66 * Math.sqrt(visible);
    }
  }
  return result;
}
