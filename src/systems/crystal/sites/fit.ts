import * as T from 'three';
import { habitatPlan } from '@/generation/world-study/rift-habitats';
import { groundHeight, trialCover } from '@/generation/world-study/rift-surface';
import { colour, type Pigment, type Place } from './stock';
import type { Cast } from './model';
import type { Assembly, Construction } from './placement';

const pigments = new WeakMap<Cast, Pigment>();
interface Point {
  x: number;
  z: number;
  s: number;
  t: number;
}
type Plane = 'x' | 'z' | 'diagonal';
const coordinate = (p: Point, plane: Plane) => (plane === 'diagonal' ? p.x + p.z : p[plane]);

/** Intersect a broad sill/road face with sample centres and then the
 * terrain diagonal. Barycentric coordinates retain UV continuity along a
 * cut. Cutting only at terrain changes avoids retessellating flat studies. */
function bisect(points: Point[], plane: Plane, unit: number): Point[][] {
  const origin = plane === 'diagonal' ? 0 : unit * 0.5;
  const values = points.map((p) => coordinate(p, plane));
  let edge = origin + (1 + Math.floor((Math.min(...values) - origin) / unit)) * unit;
  const far = Math.max(...values);
  const parts: Point[][] = [];
  for (; edge < far - 0.00001; edge += unit) {
    const below: Point[] = [],
      above: Point[] = [];
    let last = points[points.length - 1]!;
    for (const next of points) {
      const a = coordinate(last, plane) - edge,
        b = coordinate(next, plane) - edge;
      if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > 1e-6) {
        const f = a / (a - b);
        const p = {
          x: last.x + f * (next.x - last.x),
          z: last.z + f * (next.z - last.z),
          s: last.s + f * (next.s - last.s),
          t: last.t + f * (next.t - last.t),
        };
        below.push(p);
        above.push(p);
      }
      if (b <= 0.000001) below.push(next);
      if (b >= -0.000001) above.push(next);
      last = next;
    }
    if (below.length >= 3) parts.push(below);
    if (above.length < 3) return parts;
    points = above;
  }
  parts.push(points);
  return parts;
}

function isFlat(surface: Construction, assembly: Assembly) {
  const { unit, cols, rows, heights } = surface,
    { x, y, a, shape } = assembly;
  const layout = shape === 'habitat' && habitatPlan(surface.districts.archetype);
  const [w, d] = layout
    ? [layout.width, layout.depth]
    : typeof shape === 'object'
      ? [shape.roofLength, shape.depth]
      : shape === 'looseCover'
        ? [trialCover.sizeX, trialCover.sizeY]
        : shape === 'supply'
          ? [48, 16]
          : [288, 64];
  const halfX = (a ? w : d) * 0.5,
    halfY = (a ? d : w) * 0.5;
  const i0 = Math.max(0, Math.floor((x - halfX) / unit - 0.5)),
    i1 = Math.min(cols - 1, Math.ceil((x + halfX) / unit - 0.5));
  const j0 = Math.max(0, Math.floor((y - halfY) / unit - 0.5)),
    j1 = Math.min(rows - 1, Math.ceil((y + halfY) / unit - 0.5));
  const h = heights[j0 * cols + i0];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (heights[j * cols + i] !== h) return false;
  return true;
}

type Data = Float32Array | Uint8Array;
function extend<T extends Data>(head: T, extra: number[]) {
  if (!extra.length) return head;
  const out =
    head instanceof Uint8Array
      ? new Uint8Array(head.length + extra.length)
      : new Float32Array(head.length + extra.length);
  out.set(head);
  out.set(extra, head.length);
  return out;
}

/** Assemble only the selected pieces. On plan U points along (a,b),
 * V along (-b,a). Three uses Y-up, so the final axis swap reverses the
 * winding. The GLB at the desk uses this same convention on flat ground. */
export function fitTerrain(s: Construction, base: Assembly, parts: Cast[]) {
  const count = parts.reduce((n, p) => n + p.stock.length, 0);
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3),
    uv = new Float32Array(count * 2),
    treatment = new Uint8Array(count * 4);
  const fields = [positions, normals, colors, uv, treatment],
    strides = [3, 3, 3, 2, 4];
  const extra: number[][] = [[], [], [], [], []],
    indices: number[] = [];
  const flat = isFlat(s, base),
    floor = groundHeight(s, base.x, base.y);
  const { a, b } = base,
    place: Place = s.districts.archetype;
  // Hand-placed blocks can straddle an eave. The full roof still shelters
  // them even if the user is looking at a cutaway of the same room.
  const shelter = base.shape === 'looseCover' ? s.ceiling : undefined;
  let first = 0;
  for (const c of parts) {
    const pigment = pigments.get(c) ?? colour(c, place);
    pigments.set(c, pigment);
    colors.set(pigment.color, first * 3);
    uv.set(pigment.uv, first * 2);
    const bed = c.section === 'deck';
    for (let i = 0; i < c.stock.length; i++) {
      const j = 3 * i,
        k = 3 * (i + first),
        off = 4 * (i + first);
      const u = c.pos[j]!,
        v = c.pos[j + 1]!;
      const x = base.x + a * u - b * v,
        z = base.y + b * u + a * v;
      const g = flat ? floor : groundHeight(s, x, z);
      positions[k] = x;
      positions[k + 1] = c.pos[j + 2]! + g;
      positions[k + 2] = z;
      let nx = c.normal[j]! * a - c.normal[j + 1]! * b;
      const ny = c.normal[j + 2]!;
      let nz = c.normal[j]! * b + c.normal[j + 1]! * a;
      if (!flat && ny) {
        nx -= ny * (groundHeight(s, x + 0.25, z) - groundHeight(s, x - 0.25, z)) * 2;
        nz -= ny * (groundHeight(s, x, z + 0.25) - groundHeight(s, x, z - 0.25)) * 2;
      }
      const f = flat ? 1 : 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      normals[k] = nx * f;
      normals[k + 1] = ny * f;
      normals[k + 2] = nz * f;
      treatment[off] = c.stock[i]!;
      treatment[off + 1] = c.edge[i]!;
      const covered = shelter?.[Math.floor(z / s.unit) * s.cols + Math.floor(x / s.unit)];
      treatment[off + 2] = covered ? 0 : c.open[i]!;
      treatment[off + 3] = bed ? Math.round(255 * Math.max(0, Math.min(1, (23 - Math.abs(v)) / 16))) : 0;
    }
    function drape(i: number, j: number, k: number) {
      const x = positions[i * 3]!,
        z = positions[i * 3 + 2]!;
      const bx = positions[j * 3]!,
        bz = positions[j * 3 + 2]!,
        cx = positions[k * 3]!,
        cz = positions[k * 3 + 2]!;
      if (Math.abs((bx - x) * (cz - z) - (cx - x) * (bz - z)) < 1e-6) return false;
      const span = Math.max(Math.abs(x - bx), Math.abs(x - cx), Math.abs(z - bz), Math.abs(z - cz));
      if (!bed && span < 3.75) return false;
      const h0 = c.pos[(i - first) * 3 + 2]!,
        h1 = c.pos[(j - first) * 3 + 2]!,
        h2 = c.pos[(k - first) * 3 + 2]!;
      if (span < s.unit) {
        const g = groundHeight(s, (x + bx + cx) / 3, (z + bz + cz) / 3);
        const mid =
          (positions[i * 3 + 1]! + positions[j * 3 + 1]! + positions[k * 3 + 1]! - h0 - h1 - h2) / 3;
        if (Math.abs(g - mid) < 0.00004) return false;
      }
      const tri = [
        { x, z, s: 0, t: 0 },
        { x: bx, z: bz, s: 1, t: 0 },
        { x: cx, z: cz, s: 0, t: 1 },
      ];
      const cells = bisect(tri, 'x', s.unit)
        .flatMap((p) => bisect(p, 'z', s.unit))
        .flatMap((p) => bisect(p, 'diagonal', s.unit));
      if (cells.length === 1) return false;
      function insert(p: Point) {
        if (p.s === 0 && p.t === 0) return i;
        if (p.s === 1) return j;
        if (p.t === 1) return k;
        const id = count + extra[0]!.length / 3;
        const a = 1 - p.s - p.t;
        extra[0]!.push(p.x, groundHeight(s, p.x, p.z) + a * h0 + p.s * h1 + p.t * h2, p.z);
        for (let n = 1; n < fields.length; n++) {
          const w = strides[n]!,
            f = fields[n]!;
          for (let r = 0; r < w; r++) {
            const v = f[w * i + r]! * a + f[w * j + r]! * p.s + f[w * k + r]! * p.t;
            extra[n]!.push(n === 4 ? Math.round(v) : v);
          }
        }
        return id;
      }
      for (const polygon of cells) {
        const points = polygon.map(insert);
        for (let v = 2; v < points.length; v++) indices.push(points[0]!, points[v - 1]!, points[v]!);
      }
      return true;
    }
    for (let offset = 0; offset < c.index.length; offset += 3) {
      const i = first + c.index[offset]!,
        j = first + c.index[offset + 2]!,
        k = first + c.index[offset + 1]!;
      if (flat || !drape(i, j, k)) indices.push(i, j, k);
    }
    first += c.stock.length;
  }
  const geom = new T.BufferGeometry();
  const names = ['position', 'normal', 'color', 'uv', 'treatment'];
  for (let i = 0; i < fields.length; i++) {
    geom.setAttribute(names[i]!, new T.BufferAttribute(extend(fields[i]!, extra[i]!), strides[i]!, i === 4));
  }
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}
