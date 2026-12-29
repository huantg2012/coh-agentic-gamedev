/**
 * A section goes across the head, from the heel to the poll. At each
 * station split the elevation into uninterrupted strips of the stock.
 * A split has a centre and a half-width. At zero width the two edges use
 * the very same vertex again. No original cheeks remain behind the cut.
 */
import assert from 'node:assert/strict';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { sin, cos, lerp, rand, sides, pi } from '../sculpt.mjs';
import { profile, clamp, bell, smooth } from '../arsenal/craft.mjs';

const brine = new Color(0x254641),
  salt = new Color(0xd3c19a),
  nacre = new Color(0x75b5aa);
const outer = [0, 0.041, 0.106, 0.188, 0.286, 0.41, 0.54, 0.68, 0.797, 0.884, 0.95, 1];
const lining = [0, 0.24, 0.55, 0.79, 1];

export function hammerStock(
  o,
  grade,
  { material, tint, rows, flow, flaw, shape = 4, wood = false, fork = false, depth = 0.045, check },
) {
  const points = [],
    faces = [],
    uv = [],
    cols = [],
    rings = [];
  function put(p, colour, u, v) {
    points.push(...p);
    uv.push(u, v);
    return cols.push(colour) - 1;
  }
  const dist = (i, j) => Math.hypot(...[0, 1, 2].map((k) => points[i * 3 + k] - points[j * 3 + k]));
  function quad(a, b, c, d, back) {
    if (back) {
      [a, b] = [b, a];
      [c, d] = [d, c];
    }
    if (a !== b && b !== c && a !== c) faces.push(a, b, c);
    if (c !== b && b !== d && d !== c) faces.push(c, b, d);
  }
  function strip(a, b, back) {
    for (let k = 1; k < a.length; k++) quad(a[k - 1], b[k - 1], a[k], b[k], back);
  }
  const stations = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1][0],
      b = rows[i][0],
      n = Math.ceil((b - a) / 0.018);
    for (let k = 0; k < n; k++) stations.push(lerp(a, b, k / n));
  }
  stations.push(rows.at(-1)[0]);
  let prior;
  for (const x of stations) {
    // The two outlines, half depth and the turns of each fissure, bottom up.
    const [lo, hi, r, ...cuts] = profile(rows, x);
    const h = (hi - lo) / 2,
      mid = lo + h,
      zone = flow(x);
    const weld = new Map(),
      bands = [];
    for (let i = 0; i <= cuts.length / 2; i++) {
      const a = i ? cuts[2 * i - 2] + cuts[2 * i - 1] : -1;
      const b = i * 2 < cuts.length ? cuts[2 * i] - cuts[2 * i + 1] : 1;
      assert(a < b, '锤身裂口重叠 ' + [material, x, a, b]);
      bands.push([a, b]);
    }
    const sections = sides.map((side) =>
      bands.map(([a, b], i) => {
        const face = (inside, samples) => {
          const indexes = samples.map((t) => {
            const join = t === 0 ? i : t === 1 ? i + 1 : -1;
            const rim = join === 0 || join === bands.length;
            const seam = join >= 0 && (rim || cuts[join * 2 - 1] === 0);
            const key = [rim && fork ? 0 : inside, join, rim && !fork ? 0 : side].join(',');
            if (seam && weld.has(key)) return weld.get(key);
            const q = lerp(a, b, t),
              u = wood ? sin(q * pi * 0.5) : q;
            const scale = wood ? cos(q * pi * 0.5) : Math.max(0, 1 - Math.abs(q) ** shape) ** (1 / shape);
            const y = mid + h * u;
            const edge = Math.min(t, 1 - t);
            const wave = sin(20 * x + 3.7 * i + side * 0.37);
            // Cut lips turn back into the inner surface. A second crease is
            // deliberately shallower and changes direction with the strip.
            const along = t < 0.5 ? i : bands.length - i - 1;
            const lip = (along ? 1 : 0.34) * bell((edge - 0.146) / 0.073);
            const seamShade = bell(edge / 0.107);
            const line = bell((t - 0.66 - 0.059 * wave) / 0.069);
            const swell = sin(pi * t) * (0.84 + 0.37 * wave);
            const spot = side === 1 ? bell((x - flaw[0]) / 0.033) * bell((y - flaw[1] - 0.27 * (x - flaw[0])) / 0.021) : 0;
            const lift = grade === 2 ? bell((q - cuts[0]) / (wood ? 0.51 : 0.39)) : 1;
            const age = grade === 1 ? spot : zone * lift;
            const strength = grade === 1 ? 0.022 : fork ? 0.024 : wood ? 0.069 : 0.053;
            const profileLift = grade === 1 ? 1 : 0.64 * swell + 0.83 * lip - 0.36 * line - 0.32 * seamShade;
            const curve = age * strength * (inside ? 0.26 : 1) * profileLift;
            const wall = Math.min(depth, 0.46 * r);
            // Only the two claw prongs have separate inside faces in plan.
            const gap = fork ? 0.041 * smooth(0.224, 0.57, x) : 0;
            const z = fork ? gap + r + scale * (inside ? -r : r + curve) : scale * (r - (inside ? wall : 0) + curve);
            const narrow = inside && !fork ? Math.min(wood ? 0.063 : 0.022, wood ? 0.22 * h : 0.126 * h) : 0;
            const py = y - u * narrow;
            const field = clamp(0.35 + 0.67 * seamShade + 0.68 * line + 0.11 * wave);
            const c = new Color(tint(x, y, z * side));
            const tinting = grade === 1 ? spot : clamp(age * (0.63 + 0.42 * swell + 0.22 * line + 0.4 * seamShade));
            c.lerp(brine, tinting * field);
            c.lerp(nacre, tinting * (grade === 1 ? 0.95 : 0.51 * line + 0.34 * seamShade));
            c.lerp(salt, tinting * (grade === 1 ? 0.72 : clamp(lip * (0.6 + 0.29 * wave))));
            if (inside) c.lerp(brine, 0.96).lerp(nacre, age * (0.19 + 0.11 * wave));
            c.multiplyScalar(0.82 + 0.25 * rand(139 * x + 29 * q));
            const endInset =
              inside && !fork
                ? 0.018 * (smooth(stations[0] + 0.065, stations[0], x) - smooth(stations.at(-1) - 0.065, stations.at(-1), x))
                : 0;
            const id = put([x + endInset, py, side * z], c.getHex(), 0, x);
            if (seam) weld.set(key, id);
            return id;
          });
          return indexes;
        };
        return [face(0, outer), face(1, lining)];
      }),
    );
    for (const [hand, run] of sections.entries()) {
      const back = hand === 0;
      for (const [i, skins] of run.entries()) {
        const before = prior?.[hand][i];
        if (before) {
          strip(before[0], skins[0], back);
          strip(before[1], skins[1], !back);
          for (const j of [0, -1]) {
            const neighbor = j === 0 ? i - 1 : i + 1;
            const wall = (section) => section[hand][i].map((s) => s.at(j));
            const open = (section) => section[hand][neighbor]?.[0].at(j === 0 ? -1 : 0) !== section[hand][i][0].at(j);
            if (run[neighbor] && (open(prior) || open(sections))) strip(wall(prior), wall(sections), j === 0 ? !back : back);
          }
        }
      }
      if (!prior || x === stations.at(-1)) {
        const end = Boolean(prior);
        for (const inside of [0, 1]) {
          const key = 'cap-' + (fork ? hand : inside);
          const endX = points[run[0][inside][0] * 3];
          if (!weld.has(key))
            weld.set(key, put([endX, mid, fork ? sides[hand] * (r + 0.041 * smooth(0.224, 0.57, x)) : 0], tint(x, mid, 0), 0, x));
          const hub = weld.get(key);
          for (const skins of run) {
            const ids = skins[inside];
            for (let j = 1; j < ids.length; j++) {
              const a = ids[j - 1],
                b = ids[j];
              if ((end === back) !== Boolean(inside)) faces.push(hub, a, b);
              else faces.push(hub, b, a);
            }
          }
        }
      }
    }
    rings.push(...sections);
    prior = sections;
  }
  // Relax just the exposed folds. The peened caps and the neck of
  // each head remain at their original positions. Emphasise the turn
  // along X, without flattening the grooves across the grain.
  const adjacent = cols.map(() => new Set());
  for (let i = 0; i < faces.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = faces[i + j],
        b = faces[i + ((j + 1) % 3)];
      adjacent[a].add(b);
      adjacent[b].add(a);
    }
  if (grade > 1)
    for (let step = 0; step < 5; step++) {
      const before = points.slice();
      for (const [i, links] of adjacent.entries()) {
        const weight = flow(before[3 * i]);
        if (!weight) continue;
        for (let k = 0; k < 3; k++) {
          let sum = 0;
          for (const j of links) sum += before[3 * j + k];
          const index = 3 * i + k;
          points[index] = lerp(before[index], sum / links.size, weight * [0.33, 0.41, 0.185][k]);
        }
      }
    }
  for (const run of rings) {
    // Measure arc length across the shell as a whole. A fissure
    // consumes only its actual width. It must never reset the U origin.
    // Roll the two margins into the cut according to the reveal depth.
    for (const wall of [0, 1]) {
      const ring = run.flatMap((layers) => layers[wall]);
      let arc = 0;
      for (const [j, k] of ring.entries()) {
        if (j) arc += dist(k, ring[j - 1]);
        uv[k * 2] = arc;
      }
      for (const k of new Set(ring)) uv[k * 2] = (uv[k * 2] - 0.5 * arc) * 1.22;
    }
    for (let k = 1; k < run.length; k++) {
      if (run[k - 1][0].at(-1) === run[k][0][0]) continue;
      for (const [layers, j] of [
        [run[k - 1], -1],
        [run[k], 0],
      ]) {
        const [a, b] = layers.map((layer) => layer.at(j));
        uv[2 * b] = uv[2 * a] + (j === 0 ? -1 : 1) * dist(a, b) * 1.22;
      }
    }

    for (const id of run.flat(2)) uv[2 * id + 1] = points[3 * id];
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  g.userData.grainUV = true;
  o.add(g, (_x, _y, _z, k) => cols[k], material);
  o.carving = { frame: o.matrix.clone(), materials: [material], ...check };
}
