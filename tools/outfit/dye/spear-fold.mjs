// A transverse section consists of surviving intervals of the original stock.
// When a slit closes the banks share a vertex. Both thickness faces are made
// from the same rows as the outer faces, including at the two ends of a cut.
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, Color } from 'three';
import { lerp, sin, pi, rand, sides } from '../sculpt.mjs';
import { clamp, bell, smooth } from '../arsenal/craft.mjs';

export const cuts = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
export const tear = (y, a, b, power = 0.68) => (y > a && y < b ? sin((pi * (y - a)) / (b - a)) ** power : 0);
export const samples = [0, 0.076, 0.16, 0.24, 0.36, 0.52, 0.67, 0.78, 0.86, 0.94, 1];

const ink = new Color(0x102124),
  lagoon = new Color(0x368781),
  oyster = new Color(0xf7deb1);
export function nacre(base, amount, wet, rim, seed) {
  const salt = rand(seed),
    c = new Color(base);
  const inner = ink.clone().lerp(lagoon, clamp(wet * (0.64 + 0.45 * salt)));
  inner.lerp(oyster, clamp(rim * (0.56 + 0.43 * salt)));
  return c.lerp(inner, clamp(amount)).getHex();
}

// Distance from a visible fracture, in local units. The narrow high side
// catches salt. The groove immediately behind it stays in shadow.
export function curl(r, t, w = 0.055) {
  const s = r / w + 0.042 * sin(77 * t);
  const lip = bell((s - 0.28) / 0.156),
    groove = bell((s - 0.62) / 0.17);
  const ridge = bell((s - 1.04) / 0.13);
  return {
    lift: 0.021 * lip - 0.011 * groove + 0.009 * ridge,
    wet: 0.84 * bell(s / 0.35) + 0.58 * bell((s - 0.81) / 0.24),
    rim: 0.86 * lip + 0.47 * ridge,
  };
}

export function parted(o, { material, rows, bands, at, reverse = false, cap = true }) {
  const pts = [],
    tex = [],
    tints = [],
    indices = [];
  const put = (p, c, u, v) => {
    pts.push(...p);
    tex.push(u, v);
    return tints.push(c) - 1;
  };
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const same = (a, b) =>
    a === b || (pts[3 * a] === pts[3 * b] && pts[3 * a + 1] === pts[3 * b + 1] && pts[3 * a + 2] === pts[3 * b + 2]);
  const tri = (a, b, c, flip) => {
    // A flaked edge can close to zero thickness at either end of a row.
    if (!same(a, b) && !same(b, c) && !same(c, a)) indices.push(a, ...(flip !== reverse ? [c, b] : [b, c]));
  };
  const join = (lo, hi, flip) => {
    for (let i = 1; i < lo.length; i++) {
      tri(lo[i - 1], lo[i], hi[i - 1], flip);
      tri(hi[i - 1], lo[i], hi[i], flip);
    }
  };
  const wall = (row, i, k) => {
    const [a, b] = row.map((face) => face[i].at(k));
    const pa = pts.slice(3 * a, 3 * a + 3),
      pb = pts.slice(3 * b, 3 * b + 3);
    // Unroll the reveal separately. Its width is the real distance between
    // the two banks, even for a nearly vertical or twisted inner face.
    const key = i + ',' + k,
      last = walls.get(key);
    const v = last ? last.v + distance(last.p, pa) : 0;
    const ids = [put(pa, tints[a], 0, v), put(pb, tints[b], distance(pa, pb), v)];
    walls.set(key, { v, p: pa, ids });
    return ids;
  };
  const walls = new Map();
  let prev;
  for (const y of rows) {
    const spans = bands(y);
    const row = sides.map((side) => {
      let last,
        u = 0;
      return spans.map(([a, b, s = samples], i) => {
        assert(b >= a, 'Overlapping split at ' + y + ' ' + a + ' ' + b);
        return s.map((f) => {
          const x = f === 1 ? b : lerp(a, b, f);
          if (last && last.x === x) return last.id;
          const [p, c] = at(y, x, side, i, f, spans);
          if (last) u += distance(last.p, p);
          const id = put(p, c, u, y);
          last = { x, p, id };
          return id;
        });
      });
    });
    for (let i = 0; i < spans.length; i++) {
      if (prev) {
        join(prev[0][i], row[0][i], true);
        join(prev[1][i], row[1][i], false);
      }
      for (const k of [0, -1]) {
        const j = k === 0 ? i - 1 : i + 1;
        const border = j < 0 || j === spans.length;
        if (border && !cap) continue;
        const closed = (r) => r[0][i].at(k) === r[0][j].at(-1 - k);
        if (!border && closed(row) && (!prev || closed(prev))) continue;
        const key = i + ',' + k;
        const previous = prev && (walls.get(key)?.row === prev ? walls.get(key).ids : wall(prev, i, k));
        const ids = wall(row, i, k);
        walls.get(key).row = row;
        if (previous) join(previous, ids, k === -1);
      }
      if (cap && (!prev || y === rows.at(-1))) {
        // End grain is measured on its own plane, just like a cut wall.
        const top = row.map((face, side) =>
          face[i].map((id, j) => {
            const point = pts.slice(id * 3, id * 3 + 3);
            const back = row[0][i][j];
            const depth = side ? distance(point, pts.slice(3 * back, 3 * back + 3)) : 0;
            return put(point, tints[id], tex[2 * back], depth);
          }),
        );
        join(top[0], top[1], !!prev);
      }
    }
    prev = row;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  g.setAttribute('uv', new Float32BufferAttribute(tex, 2));
  g.userData.grainUV = true;
  g.setIndex(indices);
  o.add(g, (_x, _y, _z, i) => tints[i], material);
}
