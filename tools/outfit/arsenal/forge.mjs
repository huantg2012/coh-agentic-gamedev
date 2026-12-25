/** The scale is that of the keeper's close-up right hand. Grip axis is the local Y.
 * Blade rows are measured from the archived elevations, in [y,left,right,ridge,thickness]. */
import { Color } from 'three';
import { pi, tau, sin, cos, lerp, arc, rand, sides, mat } from '../sculpt.mjs';
import {
  dye,
  profile,
  clamp,
  bell,
  smooth,
  mix,
  strand,
  add,
  edge,
  tar,
  thread,
  gun,
  verdigris,
  salt,
  black,
  brass,
  leather,
  pearl,
} from './craft.mjs';

Object.assign(mat, {
  keen: [0.223, 0.8, 0],
  steel: [0.341, 0.79, 0],
  inlay: [0.23, 0.52, 0],
  cast: [0.53, 0.61, 0],
  bronzed: [0.39, 0.72, 0],
  wood: [0.658, 0.031, 0],
  lacquer: [0.32, 0.113, 0],
  resin: [0.18, 0.032, 0.125],
  shell: [0.261, 0.28, 0],
  twine: [0.863, 0.021, 0],
  rawhide: [0.61, 0.042, 0],
  coal: [0.536, 0.38, 0],
});
export const polished = 0xd2b377,
  metal = 0xac7738,
  edgeGold = 0xe6b86a,
  deep = 0x3b2416,
  silver = 0xe3dbcb,
  lead = 0x403d3a,
  blue = 0x182937,
  blued = 0x29445a,
  bronze = dye(0xa16b35, 0x76baa2, 0.62),
  brassWear = dye(0xc59047, 0x26544f, 0.49),
  alga = dye(0x25605b, 0xcd9b5a, 0.4),
  pewter = dye(0x9b9181, 0xdcd4b0, 0.39),
  tempered = dye(0x646467, 0xaca282, 0.45),
  oil = dye(0x1f2d35, 0x778287, 0.25),
  blood = dye(0x87271c, 0xb86238, 0.49),
  oak = dye(0x94532b, 0xb17a48, 0.28),
  rope = dye(0x936839, 0xe6c98a, 0.47);
export const straight = [0, 0, 0],
  across = [pi / 2, 0, 0],
  toRight = [0, 0, -pi / 2];
export function hoop(o, y, r, w = 0.007, c = metal, m = 'bronzed', n = 28) {
  o.ring([0, y, 0], r, w, c, m, across, n);
}
export function tube(o, a, b, r, c, m = 'metal', end = r, n = 24, flute = 0) {
  const rows = [
    [a, 0],
    [a, r * 0.965],
    [lerp(a, b, 0.018), r],
    [lerp(a, b, 0.982), end],
    [b, end * 0.968],
    [b, 0],
  ];
  o.lathe(rows, c, m, n, 1, flute ? ([x, y, z], u) => [x * (1 - 0.029 * cos(flute * u)), y, z * (1 - 0.029 * cos(flute * u))] : null);
}
export function collar(o, y, r, h, c = brassWear, e = edgeGold, material = 'bronzed', flute = 0) {
  const k = [
    [-0.5, 0.8],
    [-0.5, 0.973],
    [-0.44, 1],
    [-0.344, 0.987],
    [-0.302, 0.92],
    [-0.235, 0.94],
    [0.217, 0.946],
    [0.325, 0.921],
    [0.358, 0.995],
    [0.446, 1],
    [0.5, 0.962],
    [0.5, 0.8],
  ];
  o.lathe(
    k.map(([v, w]) => [y + h * v, r * w]),
    c,
    material,
    flute ? 48 : 24,
    1,
    flute
      ? ([x, y, z], u, v, j) => {
          const s = j === 5 || j === 6 ? 1 + 0.031 * cos(flute * u) : 1;
          return [x * s, y, z * s];
        }
      : null,
  );
  for (const s of sides) hoop(o, y + s * h * 0.39, r * 0.98, Math.min(0.005, h * 0.057), e, 'keen', 24);
}
export function crook(o, points, w, c = brassWear, m = 'bronzed', n = 14, l = 6) {
  o.line(
    points.map((p) => [p[0], p[1], p[2] ?? 0]),
    w,
    c,
    m,
    n,
    l,
  );
}
export function twirl(o, y, end, r, n, w, c = rope, m = 'twine', phase = 0) {
  const turns = (t) => phase + n * t * tau;
  const run = (t) => [r * sin(turns(t)), lerp(y, end, t) + 0.13 * w * sin(turns(t) * 3), r * cos(turns(t))];
  strand(o, run, w, c, m, Math.ceil(Math.abs(n) * 17), 7);
  if (m === 'twine') {
    for (let i = 0; i < 3; i++)
      strand(
        o,
        (t) => {
          const a = tau * (i / 3 + Math.round(Math.abs(n) * 7) * t),
            b = turns(t),
            s = w * 0.891 * cos(a);
          return add(run(t), s * sin(b), w * 0.828 * sin(a), s * cos(b));
        },
        w * 0.218,
        i === 0 ? thread : c,
        m,
        Math.ceil(Math.abs(n) * 39),
        4,
      );
  }
}
export function binding(o, y0, y1, r, c = leather, n = 8, e = 0xc88f59, laced = true) {
  tube(o, y0, y1, r - 0.006, tar, 'rawhide');
  const width = (y1 - y0) / n;
  const path = (a, t, h) => [sin(a) * (r + h), y0 + width * t + 0.011 * cos(a - 0.52) + 0.002 * sin(a * 2 + 0.87 * t), cos(a) * (r + h)];
  for (let j = 0; j < n; j++) {
    const rows = [
      [-0.038, -0.007],
      [0.064, 0.001],
      [0.159, 0.003],
      [0.89, 0.0015],
      [0.973, -0.0005],
      [1, -0.006],
    ];
    o.patch(20, 5, (u, v, i, k) => path(u * tau, j + rows[k][0], rows[k][1]), c, 'rawhide', false, true);
    if (j === 0 || j === n - 1) edge(o, (t) => path(t * tau, j + 0.157, 0.003), 0.00145, e, 'linen', 24);
    if (laced)
      for (const s of sides) {
        o.line(
          [path(0.54 + 0.205 * s, j + 0.11, 0.003), path(0.54, j + 0.51, 0.005 - s * 0.0019), path(0.54 - 0.205 * s, j + 0.956, 0.001)],
          0.00254,
          e,
          'twine',
          5,
          5,
        );
      }
  }
}
export function scales(o, a, b, r, c = alga, e = polished, rows = 9, col = 6) {
  tube(o, a, b, r, 0x13232a, 'rawhide');
  const h = (b - a) / (rows + 0.8),
    w = tau / col;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < col; i++) {
      const angle = w * (i + (j % 2) * 0.5);
      const sc = (u, v, d = 0) => {
        const k = 2 * u - 1,
          t = angle + w * 0.529 * k;
        const y = a + h * (j + v * 1.026 + 0.75 * (1 - v * 0.27) * Math.pow(Math.abs(k), 1.13)) + sin(angle * 2 + j * 0.51) * 0.002;
        const radius = r + 0.0009 + 0.015 * (1 - v) + 0.003 * (1 - k * k) + d;
        return [sin(t) * radius, y, cos(t) * radius];
      };
      o.patch(6, 4, (u, v) => sc(u, v), c, 'inlay');
      o.patch(6, 1, (u, v) => sc(u, 0, -v * 0.019), deep, 'bronzed', true);
      edge(o, (u) => sc(u, 0.04, 0.0002), 0.00296, e, 'bronzed', 6);
      if ((i + j) % 3 === 1) edge(o, (t) => sc(0.5, 0.29 + t * 0.39, 0.00056), [0.0005, 0.00198, 0.0005], e, 'keen', 4);
    }
}
/** A full thickness forged blade. The convex bevel, spine and fuller are distinct ribbons
 * with separate normals, so a narrow highlight travels down the edge as the weapon turns. */
export function blade(
  o,
  rows,
  {
    edge: s = silver,
    field = tempered,
    ridge = s,
    gutter = lead,
    bevel = 0.19,
    hollow = 0.63,
    samples: count = 26,
    fuller = true,
    back = false,
    metallic = 'steel',
    chips = [],
  } = {},
) {
  const first = rows[0][0],
    last = rows.at(-1)[0],
    cuts = arc(count, (t) => {
      const y = lerp(first, last, t),
        [l, r, x, d] = profile(rows, y);
      let a = l,
        b = r;
      for (const [ctr, w, depth] of chips) {
        const n = Math.max(0, 1 - Math.abs(ctr - y) / w);
        if (depth > 0) a += n * depth;
        else b += n * depth;
      }
      return [y, a, b, x, d];
    });
  const point = ([y, l, r, x, d], u, v, side) => [lerp(x, u < 0 ? l : r, Math.abs(u)), y, d * v * side];
  for (const side of sides) {
    for (const half of sides) {
      const bands = fuller
        ? [
            [0, 1.033, ridge, 'keen'],
            [0.106, 1, field, metallic],
            [0.193, 0.812, gutter, metallic],
            [0.292, hollow, field, metallic],
            [1 - bevel, 0.48, s, 'keen'],
            [1, 0.039],
          ]
        : [
            [0, 1, field, metallic],
            [1 - bevel, 0.46, s, 'keen'],
            [1, 0.041],
          ];
      if (back && half === 1) bands.splice(1, bands.length - 1, [0.894, 0.798, ridge, 'keen'], [1, 0.676]);
      for (let j = 1; j < bands.length; j++) {
        const [a, v, c, m] = bands[j - 1],
          [b, w] = bands[j];
        o.patch(
          j === bands.length - 2 ? 3 : 1,
          count,
          (u, t, i, k) => point(cuts[k], lerp(a, b, u) * half, lerp(v, w, u), side),
          c,
          m,
          side * half < 0,
        );
      }
      const end = bands.at(-1)[1];
      if (side > 0) o.patch(1, count, (u, t, i, k) => point(cuts[k], half, end, 1 - 2 * u), s, 'keen', half < 0);
      for (const row of [cuts[0], cuts.at(-1)]) {
        o.patch(
          bands.length - 1,
          1,
          (u, v, i) => point(row, bands[i][0] * half, bands[i][1] * v, side),
          field,
          metallic,
          (row === cuts[0]) !== side * half > 0,
        );
      }
    }
  }
}
export function cabochon(o, p, r, c = 0x168b73, pupil = true, rim = polished, q = 1) {
  o.scope(p, [0, 0, 0], [r, r * q, r], () => {
    o.disc([0, 0, -0.114], 1.053, 0.21, deep, 'cast', across, 24, 1.12);
    o.ring([0, 0, 0.039], 1, 0.096, rim, 'keen');
    o.oval([0, 0, 0.015], [0.966, 0.966, 0.523], c, 'resin', straight, 28);
    if (pupil) {
      const ink = 0x031412;
      for (let i = 0; i < 25; i++) {
        const a = (tau * i) / 25;
        strand(
          o,
          (t) => {
            const k = 0.368 + 0.451 * t;
            return [k * sin(a), k * cos(a), 0.019 + 0.526 * Math.sqrt(1 - k * k)];
          },
          [0.018, 0.007, 0.001],
          i % 4 === 1 ? 0xa3c995 : 0x176858,
          'inlay',
          3,
          4,
        );
      }
      o.oval([0, 0, 0.438], [0.274, 0.619, 0.117], ink, 'glaze', straight, 16);
      o.oval([-0.3, 0.34, 0.498], [0.165, 0.122, 0.057], pearl, 'light', straight, 12);
      o.oval([0.515, -0.32, 0.408], [0.043, 0.09, 0.042], 0xd8ffc5, 'resin', straight, 8);
    }
  });
}
export function star(o, p, r, c = polished, n = 4, rot = 0, z = 0.003) {
  const a = arc(2 * n, (u, i) => {
    const l = i % 2 ? 0.256 : i % 4 ? 0.756 : 1;
    return [p[0] + r * l * sin(u * tau + rot), p[1] + r * l * cos(u * tau + rot)];
  });
  o.poly(a.slice(0, -1), z, c, 'keen', p[2], z * 0.24);
}

export function tassel(o, p, h, r, c, e = metal) {
  o.scope(p, straight, 1, () => {
    o.ring([0, 0, 0], r * 0.527, r * 0.104, e, 'bronzed', straight, 15);
    o.oval([0, -h * 0.111, 0], [r * 0.596, h * 0.096, r * 0.596], e, 'bronzed', straight, 12);
    for (let i = 0; i < 29; i++) {
      const a = (tau * i) / 29,
        f = 0.56 + 0.44 * rand(i * 0.526),
        d = 1 - 0.075 * rand(i * 0.97);
      edge(
        o,
        (t) => {
          const v = a + 0.267 * t + 0.027 * sin(t * 14 + i),
            w = r * (0.274 + (f + 0.107) * Math.sqrt(t));
          return [sin(v) * w + 0.143 * t * t * r, -h * (0.158 + 0.842 * t * d), cos(v) * w + 0.2 * r * t];
        },
        [r * 0.131, r * 0.141, r * 0.098, r * 0.022],
        c,
        'twine',
        10,
      );
    }
    o.lathe(
      [
        [-h * 0.23, r * 0.64],
        [-h * 0.212, r * 0.65],
        [-h * 0.135, r * 0.39],
        [-h * 0.126, r * 0.001],
      ],
      e,
      'bronzed',
      18,
    );
    hoop(o, -h * 0.216, r * 0.64, r * 0.081, polished);
  });
}
export function fluted(o, rows, n, c, d = 0.12, m = 'wood', smoothEnds = false) {
  const a = rows[0][0],
    b = rows.at(-1)[0];
  const cuts = arc(Math.max(19, rows.length * 3), (t) => [lerp(a, b, t), ...profile(rows, lerp(a, b, t))]);
  o.lathe(cuts, c, m, n * 6, 1, ([x, y, z], u, t) => {
    const ends = smoothEnds ? smooth(0, 0.106, t) * smooth(1, 0.9, t) : 1;
    const k = 1 - ends * d * (0.5 + 0.5 * cos(n * u)) ** 2;
    return [x * k, y, z * k];
  });
}
export function ivy(o, a, b, r, field = tempered, accent = silver, n = 5) {
  collar(o, (a + b) / 2, r, b - a, field, accent, 'steel');
  for (let i = 0; i < n; i++) {
    const f = (x, y, k = 1) => [sin((tau * i) / n + x / n) * r * k, lerp(a, b, y), r * k * cos((tau * i) / n + x / n)];
    for (const s of sides) {
      crook(
        o,
        [f(0, 0.17), f(s * 0.49, 0.35), f(s * 1.692, 0.491), f(s * 1.963, 0.674)],
        [0.001, r * 0.054, r * 0.119, 0.0004],
        accent,
        'keen',
        9,
      );
      crook(o, [f(0, 0.303), f(s * 0.39, 0.497), f(s * 0.315, 0.681), f(0, 0.811)], [0.0012, r * 0.071, r * 0.091, 0.0008], accent, 'keen', 8);
    }
  }
}
export function crossLace(o, a, b, r, c = leather, e = thread, turns = 2, w = 0.01) {
  for (const s of sides) {
    const p = (u, t, d = 0) => {
      const angle = tau * t * turns * s + 0.33,
        rad = r + 0.0028 * (s * cos(tau * t * turns * 2) + 1) + d;
      return [sin(angle) * rad, lerp(a, b, t) + w * (u * 2 - 1), cos(angle) * rad];
    };
    const n = Math.ceil(turns * 36);
    o.patch(3, n, (u, t) => p(u, t, 0.0007 * sin(pi * u)), c, 'rawhide', s > 0);
    for (const u of [0, 1]) edge(o, (t) => p(u, t), 0.0019, e, 'rawhide', n);
  }
}
export function shell(o, p, r, c = pearl, e = metal) {
  o.scope(p, straight, r, () => {
    for (const s of sides) {
      crook(
        o,
        [
          [0, 0, -0.01],
          [s * 0.45, 0.233, 0],
          [s * 0.946, 0.68, 0],
          [s * 0.65, 1.36, 0.008],
          [0, 1.57, 0],
        ],
        [0.145, 0.108, 0.062, 0.07, 0.05],
        e,
        'bronzed',
      );
    }
    for (let j = -4; j <= 4; j++) {
      const a = j * 0.26;
      crook(
        o,
        [
          [0, 0.028, 0],
          [0.767 * sin(a), 0.792 * cos(a), 0.148],
          [1.462 * sin(a * 0.746), 1.448 * cos(a * 0.79), 0],
        ],
        [0.046, 0.146, 0.19, 0.126, 0.001],
        c,
        'shell',
        10,
        7,
      );
    }
  });
}

/** Flexion is evaluated from pivots stored in the GLB. Each link owns an
 * independent node and has a turned oval section, with alternating link planes. */
export function chain(o, points, w, c, hang) {
  const at = (p) => [p[0] - 0.08, p[1], 0];
  function tag(i, p, q) {
    o.segment = { id: 'L' + i, from: at(p), to: at(q) };
  }
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1],
      q = points[i],
      a = Math.atan2(p[0] - q[0], q[1] - p[1]);
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    tag(i - 1, p, q);
    o.scope([...mix(p, q, 0.5), 0], [0, 0, a], 1, () =>
      o.scope([0, 0, 0], [0, i % 2 ? 0.157 : 1.47, 0], 1, () => {
        const radius = length / 2 + w * 0.907;
        edge(o, (t) => [sin(t * tau) * w * 2.26, cos(t * tau) * radius, 0], w, c, 'bronzed', 24);
        crook(
          o,
          [
            [2.26 * w, -w * 0.52, 0],
            [2.26 * w, w * 0.52, 0],
          ],
          1.081 * w,
          c,
          'cast',
          3,
          7,
        );
      }),
    );
  }
  const p = points.at(-1);
  tag(points.length - 1, p, [p[0], p[1] - 0.1]);
  o.scope([...p, 0], straight, 1, () => hang(o));
  o.segment = undefined;
}
