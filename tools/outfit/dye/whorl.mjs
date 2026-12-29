/** Extended staff. One pierced, rolled tube between the grip and the ball.
 * Angles are measured towards +X from the front. The mouths on the back
 * lag behind the front ones. Only the exposed arcs of the old ferrules
 * remain, sharing the exact surface of the dress metal. */
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { cos, sin, pi, tau, lerp } from '../sculpt.mjs';
import { bell, clamp, smooth, profile } from '../arsenal/craft.mjs';

// Height, mean radius, rise of the advancing lip, wall thickness.
const form = [
  [0.274, 0.076, 0, 0.013],
  [0.298, 0.081, 0.002, 0.014],
  [0.352, 0.105, 0.022, 0.019],
  [0.436, 0.115, 0.033, 0.024],
  [0.553, 0.12, 0.041, 0.023],
  [0.617, 0.102, 0.037, 0.023],
  [0.695, 0.092, 0.031, 0.021],
  [0.814, 0.086, 0.031, 0.019],
  [0.928, 0.076, 0.026, 0.018],
  [1.046, 0.064, 0.022, 0.016],
  [1.148, 0.056, 0.018, 0.013],
  [1.223, 0.048, 0.014, 0.012],
  [1.292, 0.038, 0.008, 0.01],
  [1.35, 0.034, 0, 0.01],
  [1.388, 0.035, 0, 0.01],
];
// Lower and upper cusp, azimuth at each cusp and half-width at the belly.
// No window cuts the tip or the lower brass socket.
const mouths = [
  [
    [0.312, 0.562, -0.48, 0.62, 0.845],
    [0.645, 0.842, -0.63, 0.38, 0.585],
    [0.941, 1.066, -0.42, 0.32, 0.45],
  ],
  [
    [0.413, 0.638, 1.26, 1.96, 0.5],
    [0.747, 0.944, 1.32, 1.97, 0.545],
    [1.055, 1.167, 1.53, 1.86, 0.34],
  ],
  [
    [0.346, 0.596, 2.69, 3.39, 0.665],
    [0.693, 0.903, 2.97, 3.57, 0.44],
    [0.963, 1.155, 3.17, 3.52, 0.33],
  ],
  [
    [0.385, 0.593, 4.21, 4.98, 0.54],
    [0.678, 0.849, 4.33, 5.09, 0.44],
    [0.962, 1.104, 4.58, 4.95, 0.36],
  ],
];
function edges(i, y) {
  const cuts = mouths[i % 4];
  const w = cuts.find(([lo, hi]) => lo <= y && y <= hi);
  const turn = i === 4 ? tau : 0;
  if (!w) {
    const before = cuts.filter(([, hi]) => hi < y).at(-1);
    const after = cuts.find(([lo]) => lo > y);
    const f = smooth(before?.[1] ?? 0.274, after?.[0] ?? 1.388, y);
    const a = lerp(before?.[3] ?? ((i % 4) * pi) / 2, after?.[2] ?? ((i % 4) * pi) / 2, f);
    return [turn + a, 0];
  }
  const [lo, hi, a, b, width] = w,
    t = (y - lo) / (hi - lo);
  return [
    turn + lerp(a, b, t) + 0.044 * sin(tau * t),
    t === 0 || t === 1 ? 0 : width * Math.pow(sin(t * pi), 0.57) * (1.06 - 0.12 * t),
  ];
}

export function whorl(o, ends) {
  const pos = [],
    uv = [],
    colours = [],
    masks = [],
    triangles = { steel: [], bronzed: [], cast: [] };
  const levels = new Set(Array.from({ length: 171 }, (_, k) => lerp(0.274, 1.388, k / 170)));
  for (const [lo, hi] of mouths.flat()) {
    levels.add(lo);
    levels.add(hi);
  }
  for (const y of ends.slice(1, 4)) for (const offset of [-0.012, 0, 0.012]) levels.add(y + offset);
  for (const y of [1.299, 1.305, 1.31, 1.315, 1.318, 1.321, 1.325]) levels.add(y);
  const cuts = [...levels].sort((a, b) => a - b);
  const rad = (a, y, swell, thick, r, lip) => {
    const t = (y - 0.286) / 1.066;
    const f = tau * (2.65 * t + 1.43 * t * t + 0.13) - a + 0.088 * sin(2 * a + y * 9) + 0.065 * cos(3 * a - y * 17);
    const d = Math.atan2(sin(f), cos(f));
    const arch = bell((d + 0.06) / 0.73),
      edge = bell((d - 0.38) / 0.27);
    const rib = bell((d - 0.88) / 0.255),
      hollow = bell((d + 0.87) / 0.339);
    const scale = smooth(0.28, 0.38, y) * smooth(1.335, 1.17, y);
    const stria = 0.5 + 0.5 * cos(5 * f + a * 2 + 0.5 * sin(a * 3 + 3 * y));
    const rise =
      swell *
      (1.07 * arch +
        0.32 * edge +
        0.178 * rib -
        0.275 * hollow +
        0.024 * stria +
        0.109 * sin(3 * a - 7 * y) +
        0.052 * cos(6 * a + 4 * y) +
        0.016 * cos(a * 13 + 21 * y));
    const groove = 0.88 * bell((y - 1.31) / 0.007) + 0.55 * bell((y - 1.321) / 0.003);
    const skin = r + rise + lip * thick * 0.28 + groove * 0.005;
    const inner = r + rise * 0.47 - thick - lip * thick * 0.16;
    const x = scale * (0.01 * cos(y * 10) + 0.005 * sin(17 * y));
    const z = scale * 0.009 * cos(15 * y);
    const point = (radius) => [x + sin(a) * radius, y, z + cos(a) * radius];
    const ivory = clamp(0.89 * edge + 0.22 * arch + 0.72 * lip + 0.27 * rib);
    const pigment = new Color(0x392d27)
      .lerp(new Color(0x252221), clamp(hollow + 0.11 * stria))
      .lerp(new Color(0xc1ab8a), clamp(0.034 + 0.41 * arch + 0.15 * rib + 0.09 * stria + 0.045 * sin(f * 8)))
      .lerp(new Color(0xf2ce88), ivory * 0.73);
    const innerColour = new Color(0x132727).lerp(new Color(0x428884), 0.28 + 0.25 * stria + 0.25 * arch);
    const at = ends.slice(1, 4).findIndex((mid) => Math.abs(mid - y) <= 0.013);
    const brass = at >= 0 && sin(a * 2 + at * 1.73 - 0.36) > 0.2 && arch < 0.62;
    pigment.lerp(new Color(0xd4a557), groove);
    if (brass) pigment.lerp(new Color(0xb57d35), clamp(0.44 + 0.42 * sin(a * 2 + at * 1.73 - 0.36)));
    return { point, skin, inner, pigment, innerColour, brass };
  };
  const vertex = (p, c, u, v, mask) => {
    pos.push(...p);
    uv.push(u, v);
    masks.push(mask);
    return colours.push(c.getHex()) - 1;
  };
  const quad = (i, j, k, l, mat = 'steel') => triangles[mat].push(i, j, k, k, j, l);
  const div = 16;
  let previous;
  for (const y of cuts) {
    const [r, swell, thick] = profile(form, y);
    const section = [];
    for (let part = 0; part < 4; part++) {
      const [left, u] = edges(part, y),
        [right, v] = edges(part + 1, y);
      const ring = [],
        width = right - v - left - u;
      if (width <= 0) throw Error('螺壳孔边相交 ' + [y, part, width]);
      for (let j = 0; j <= div; j++) {
        const t = j / div;
        const a = lerp(left + u, right - v, t);
        const lip =
          bell((t * width) / 0.146) * smooth(0, 0.2, u) + bell(((1 - t) * width) / 0.156) * smooth(0, 0.2, v);
        const { point, skin, inner, pigment, innerColour, brass } = rad(a, y, swell, thick, r, lip);
        const outer = vertex(point(skin), pigment, a * 0.088, y, 0.13);
        const lining = vertex(point(inner), innerColour, a * 0.075, y, 0.86);
        const wall = [outer];
        if (j === 0 || j === div) {
          for (const w of [0.18, 0.43, 0.76]) {
            const fold = point(lerp(skin, inner, w));
            const amount = (j === 0 ? -1 : 1) * sin(pi * w) * Math.min(0.003, (j === 0 ? u : v) * r * 0.4);
            fold[0] += amount * cos(a);
            fold[2] -= amount * sin(a);
            const c = pigment
              .clone()
              .lerp(new Color(0xffda92), 0.24)
              .lerp(innerColour, smooth(0.08, 0.72, w));
            wall.push(vertex(fold, c, lerp(0.088, 0.075, w) * a, y, 0.42));
          }
        }
        wall.push(lining);
        ring.push({ outer, lining, wall, brass });
      }
      const prev = previous?.[part];
      if (prev) {
        for (let j = 1; j <= div; j++) {
          const l = prev.ring[j - 1],
            h = prev.ring[j],
            a = ring[j - 1],
            b = ring[j];
          quad(l.outer, h.outer, a.outer, b.outer, l.brass && h.brass && a.brass && b.brass ? 'bronzed' : 'steel');
          quad(h.lining, l.lining, b.lining, a.lining, 'cast');
        }
        for (const j of [0, div]) {
          if (!(j === 0 ? u || prev.u : v || prev.v)) continue;
          const a = prev.ring[j].wall,
            b = ring[j].wall;
          for (let i = 1; i < a.length; i++) {
            if (j === 0) quad(a[i - 1], b[i - 1], a[i], b[i]);
            else quad(b[i - 1], a[i - 1], b[i], a[i]);
          }
        }
      }
      section.push({ ring, u, v });
    }
    previous = section;
  }
  // Weld adjacent banks up to the cusps. Only duplicate vertices at the
  // longitudinal UV seam and at real changes of material.
  const merged = new Map();
  const ids = colours.map((_, i) => {
    const key =
      pos
        .slice(i * 3, i * 3 + 3)
        .map((x) => Math.round(x * 1e6))
        .join(',') +
      ',' +
      Math.round(uv[i * 2] * 1e5);
    if (!merged.has(key)) merged.set(key, i);
    return merged.get(key);
  });
  for (const [material, ix] of Object.entries(triangles)) {
    const mapping = new Map();
    const indices = ix.map((i) => {
      const k = ids[i];
      if (!mapping.has(k)) mapping.set(k, mapping.size);
      return mapping.get(k);
    });
    const keys = [...mapping.keys()];
    const g = new BufferGeometry();
    g.setAttribute(
      'position',
      new Float32BufferAttribute(
        keys.flatMap((k) => pos.slice(k * 3, k * 3 + 3)),
        3,
      ),
    );
    g.setAttribute(
      'uv',
      new Float32BufferAttribute(
        keys.flatMap((k) => uv.slice(k * 2, k * 2 + 2)),
        2,
      ),
    );
    g.setIndex(indices);
    g.userData.grainUV = true;
    g.userData.dyeMask = (_x, _y, _z, i) => masks[keys[i]];
    o.add(g, (_x, _y, _z, i) => colours[keys[i]], material);
  }
  o.carving = {
    frame: o.matrix.clone(),
    materials: ['steel', 'cast', 'bronzed'],
    lockBorder: true,
    openings: [
      ['z', 0.442, -0.084, -0.022, 0.022, 0.092],
      ['z', 0.753, -0.068, -0.012, 0.012, 0.065],
    ],
  };
}
