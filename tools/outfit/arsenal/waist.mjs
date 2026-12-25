// Waist plates 1 and 2. Belt space follows the rib and hip eases in the keeper's coat.
import { pi, tau, abs, cos, sin, arc, lerp, sides, rand, ellipse, signPow } from '../sculpt.mjs';
import {
  clamp,
  smooth,
  bell,
  dye,
  add,
  mix,
  thread,
  honey,
  brass,
  leather,
  brown,
  black,
  tar,
  salt,
  flax,
  gun,
  oldCord,
  verdigris,
  steel,
  wornHide,
  edge,
  stitch,
  rivet,
  strand,
  cord,
  profile,
} from './craft.mjs';
const front = [pi / 2, 0, 0],
  base = 1.091,
  trim = 0xd1984d,
  red = dye(0x89231c, 0xdc8c42, 0.44),
  shadow = 0x2e1b10;
const saddle = dye(0x703416, 0xb9804e, 0.58),
  umber = dye(0x462319, 0x9d7039, 0.33),
  khaki = dye(0x413c22, 0x95875e, 0.45);
const hessian = dye(0x9d6023, 0xd4ae75, 0.57),
  pewter = dye(0x756454, 0xe1cca2, 0.49);
function hip(a, y = 0, d = 0) {
  const k = smooth(0.022, -0.215, y),
    c = cos(a),
    h = sin(a);
  const ease = 0.018 * k + 0.009 * smooth(0.031, 0.129, y);
  return [(0.19 + 0.079 * k + d) * h, base + y + 0.006 * cos(a * 2 + 0.754) - 0.011 * c, 0.019 + (0.157 + ease + d) * c + 0.014 * k * c * c];
}
const anchor = (o, a, y, d, fn, joint) => o.scope(hip(a, y, d), [0, a, 0], 1, fn, joint);
function hinge(x, y, z) {
  const s = smooth(0.994, 1.147, y) * 0.77;
  return { pelvis: 1 - s, spine: s };
}
function underCoat(x, y, z) {
  const w = 0.76 + 0.24 * smooth(0.683, 1.017, y),
    f = Math.max(0, z);
  return [
    w * 0.061 * clamp(5.01 * x, -1, 1),
    0,
    w * clamp((z - 0.017) * 6.5, -1, 1) * (0.057 + 0.02 * smooth(0.052, 0.201, f) + 0.021 * smooth(0.877, 1.135, y)),
  ];
}
export default function sculpt(o, id) {
  o.joint = hinge;
  o.fittings = { overCoat: underCoat };
  const name = id.slice(6);
  if (name === 'brace') brace(o);
  else if (name === 'rope') rope(o);
  else if (name === 'sash') sash(o);
  else {
    belt(o, name);
    if (name === 'tools') tools(o);
    if (name === 'pouch') bags(o);
    if (name === 'apron') apron(o);
  }
}
function clasp(o, w, h, n, c = trim) {
  const r = Math.min(w, h) * 0.116,
    rad = Math.min(w, h) * 0.065;
  const corners = [];
  for (let i = 0; i < 4; i++) {
    const x = (i === 0 || i === 3 ? 1 : -1) * (w / 2 - r),
      y = (i <= 1 ? 1 : -1) * (h / 2 - r);
    corners.push(...arc(5, (t) => [x + r * cos(((i + t) * pi) / 2), y + r * sin(((i + t) * pi) / 2), 0.0]));
  }
  for (let i = 0; i < corners.length; i++) o.line([corners[i], corners[(i + 1) % corners.length]], rad, c, 'gild', 1, 9);
  for (let i = 0; i < n; i++) {
    const y = (i - (n - 1) / 2) * h * 0.321;
    o.line(
      [
        [-w * 0.531, y, 0.002],
        [-w * 0.391, y, 0.005],
        [-w * 0.116, y, 0.006],
        [-w * 0.052, y, 0.003],
      ],
      rad * 0.698,
      honey,
      'metal',
      11,
    );
    o.scope([-w * 0.49, y, 0.001], [0, 0, 0], 1, () => o.disc([0, 0, 0], rad * 1.34, rad * 2.4, c, 'metal', [0, 0, 0], 12));
  }
}
function loop(o, a, y, h, w, c = umber, d = 0.019, n = 2) {
  // Wrap the tab over both rolled edges. Its tongue sits against the inner lining.
  const form = [
    [-0.474, -0.021],
    [-0.535, -0.016],
    [-0.556, -0.004],
    [-0.49, 0.004],
    [0.493, 0.004],
    [0.548, -0.004],
    [0.538, -0.021],
    [0.478, -0.023],
  ];
  const f = (u, v, s = 0) => {
    const [t, q] = profile(
      form.map(([x, z], i) => [i / 7, x, z]),
      v,
    );
    return hip(a + (u - 0.5) * w * 4.95, y + t * h, d + q + s);
  };
  o.patch(6, 18, (u, v) => f(u, v), c, 'hide');
  for (const u of [0, 1]) edge(o, (t) => f(u, t), 0.0028, shadow, 'hide', 26);
  for (let i = 0; i < n; i++)
    anchor(o, a, (i - 0.5 * (n - 1)) * 0.366 * h + y, d + 0.005, () => rivet(o, [0, 0, 0], Math.min(0.007, w * 0.226), trim));
}
function belt(o, type) {
  const plain = type === 'belt',
    kit = type === 'tools',
    bag = type === 'pouch';
  const h = plain ? 0.111 : kit ? 0.146 : bag ? 0.075 : 0.068,
    c = plain ? saddle : kit ? khaki : umber,
    row = plain ? 2 : 1;
  const rows = [
    [-0.5, -0.005],
    [-0.488, 0.001],
    [-0.461, 0.006],
    [-0.41, 0.006],
    [0.452, 0.006],
    [0.493, 0.003],
    [0.5, -0.007],
    [0.434, -0.013],
    [-0.438, -0.013],
    [-0.5, -0.005],
  ];
  // Perforate the tongue on the flat, then curve the vertices around the hip.
  const half = plain ? 0.893 : 0.682;
  const b = (u, j) => hip(lerp(half, tau - half, u), h * rows[j][0], rows[j][1]);
  o.patch(88, rows.length - 1, (u, t, i, j) => b(u, j), c, kit ? 'linen' : 'hide', false);
  for (const s of sides) {
    const y = h * s * 0.467;
    edge(o, (t) => hip(t * tau, y, 0.005), 0.0027, kit ? khaki : shadow, kit ? 'linen' : 'hide', 102);
    stitch(o, (t) => hip(t * tau, h * 0.399 * s, 0.008), 129, thread, 0.00092);
  }
  if (kit) o.patch(34, rows.length - 1, (u, t, i, j) => hip(lerp(-half, half, u), h * rows[j][0], rows[j][1]), c, 'linen');
  else {
    // The grid follows the hole walls all the way to the edge of a cell.
    // That avoids the long diagonals of a triangulated, bent belt blank.
    const columns = plain ? 8 : 5,
      step = (2 * half) / columns;
    for (let j = 0; j < row; j++)
      for (let i = 0; i < columns; i++) {
        const a = (i + 0.5) * step - half,
          y = 0.934 * h * ((j + 0.5) / row - 0.5);
        const pt = (u, v, z) => {
          const b = u * tau + pi / 4,
            s = sin(b),
            k = cos(b),
            m = Math.max(Math.abs(s), Math.abs(k));
          return hip(a + k * lerp(0.00834 / 0.19, (step * 0.5) / m, v), y + s * lerp(0.00834, (h * 0.467) / (row * m), v), z);
        };
        o.patch(16, 5, (u, v) => pt(u, v, 0.006), c, 'hide', true, true);
        o.patch(16, 3, (u, v) => pt(u, v, -0.013), umber, 'hide', false, true);
        o.patch(16, 1, (u, v) => pt(u, 0, 0.006 - 0.019 * v), shadow, 'hide', false, true);
        edge(o, (t) => pt(t, 0, 0.006), 0.00142, 0xbc7641, 'hide', 21);
      }
    for (const s of sides) o.patch(44, 2, (u, t) => hip((u * 2 - 1) * half, 0.467 * h * s, 0.006 - 0.019 * t), umber, 'hide', s < 0);
  }
  if (!kit) {
    const w = plain ? 0.119 : 0.074;
    anchor(o, -0.067, 0, 0.015, () => clasp(o, w, h * 1.114, row));
    for (const a of plain ? [0.389, 0.624, pi] : bag ? [1.541, -1.663, 2.446] : [0.26, 0.448, -1.61])
      loop(o, a, 0, h, 0.034, umber, 0.017, plain ? 2 : 1);
  }
  if (plain)
    for (const s of sides) {
      for (const [k, c] of [
        [-0.004, shadow],
        [0.0018, 0xb46b32],
      ])
        edge(o, (t) => hip(s * (1.016 + t * 1.971), 0.01 * sin(t * 22) + k, 0.011), 0.0027, c, 'hide', 89);
    }
}
// Accordion gusset, welt, seat and folded flap. Width is measured along the belt.
function satchel(o, w, h, d, c, round, kit = false) {
  const half = w / 2,
    a = kit ? 0.443 : 0.241;
  const surface = (u, t, z = 0) => {
    const k = u * 2 - 1,
      r = round ? 0.147 : 0.079;
    return [
      k * half * (1 - 0.019 * cos(7 * t + k) - r * 0.74 * cos(t * pi) - r * 0.724 * Math.abs(k) ** 5),
      h * (t - a - 1 + Math.pow(Math.abs(k), round ? 2.58 : 7) * r * (1 - t)),
      z + 0.0027 * sin(t * 9 + k * 4) + d * (1 + 0.054 * cos(k * 3.05) - 0.097 * t),
    ];
  };
  for (let i = 0; i < 2; i++) {
    const f = (u, t, e = 0) => surface(u, t, -i * d + e);
    o.patch(19, 12, (u, t) => f(u, t), c, kit ? 'linen' : 'hide', i === 1);
    for (const u of [0, 1]) edge(o, (t) => f(u, t), 0.0039, umber, 'hide', 18);
    for (const v of [0, 1]) edge(o, (t) => f(t, v), 0.0034, umber, 'hide', 22);
  }
  const bottom = (u, v) => add(surface(u, 0, -d * v), 0, -0.007 * sin(v * pi), 0);
  o.patch(18, 7, bottom, c, 'hide');
  for (const side of [0, 1]) {
    const wall = (u, t) => add(surface(side, t, -d * u), (2 * side - 1) * (0.009 * sin(pi * u * 3.72) - 0.003), 0.003 * sin(pi * u), 0);
    o.patch(17, 12, wall, c, 'hide', side === 0);
    for (const u of [0.214, 0.671]) edge(o, (t) => wall(u, t), 0.0035, umber, 'hide', 15);
    stitch(o, (t) => surface(side ? 0.961 : 0.039, t, 0.0024), 16, flax, 0.00078);
  }
  stitch(o, (u) => surface(u, 0.061, 0.002), 23, flax, 0.00082);
  // A broad curved top folds into the key tab on the face of the bag.
  const flap = (u, t, q = 0) => {
    const k = 2 * u - 1,
      bell = Math.abs(k) ** (round ? 2 : 5);
    const [y, z] = profile(
      [
        [0, -0.079, -0.009],
        [0.16, 0.113, 0.001],
        [0.376, 0.147, 0.85],
        [0.519, 0.015, 1.115],
        [0.661, -0.223, 1.156],
        [1, -0.54 + bell * 0.181, 1.188],
      ],
      t,
    );
    return [k * half * (0.96 - 0.064 * t ** 6 * bell), h * (y - a), z * d + q + 0.0024 * cos(5 * k + t)];
  };
  o.patch(23, 18, (u, v) => flap(u, v), c, kit ? 'linen' : 'hide');
  for (const u of [0, 1]) edge(o, (t) => flap(u, t), 0.0046, umber, 'hide', 29);
  edge(o, (t) => flap(t, 1), 0.0043, umber, 'hide', 27);
  stitch(o, (u) => flap(0.026 + 0.948 * u, 0.955, 0.0022), 21, salt, 0.00079);
  rivet(o, flap(0.5, 0.844, 0.0028), Math.min(0.014, w * 0.088), trim);
}
function bags(o) {
  for (const s of sides) {
    const small = s > 0,
      angle = small ? 1.083 : -0.874;
    anchor(
      o,
      angle,
      0.041,
      -0.013,
      () => satchel(o, small ? 0.137 : 0.194, small ? 0.123 : 0.181, small ? 0.077 : 0.09, hessian, small),
      'pelvis',
    );
    for (const k of sides) loop(o, angle + k * 0.257, 0, 0.086, 0.024, saddle, 0.021, 1);
  }
}

function tools(o) {
  anchor(o, 0, 0, 0.011, () => {
    for (const y of [0, 0.041]) o.box([0, y, y ? 0.012 : 0], [0.061, y ? 0.036 : 0.126, 0.014], pewter, 'metal', 0.005);
    o.box([0, 0.004, 0.016], [0.024, 0.061, 0.017], steel, 'metal', 0.004);
    o.box([0, 0.021, 0.028], [0.028, 0.011, 0.009], trim, 'metal', 0.003);
    for (const s of sides) for (const t of sides) rivet(o, [0.022 * s, t * 0.056, 0.009], 0.0038, honey);
  });
  for (let i = 0; i < 7; i++) {
    const angle = -0.3 - 0.197 * i,
      h = i < 3 ? 0.039 : 0.074,
      y = i < 3 ? -0.032 : 0.004;
    anchor(o, angle, y, 0.017, () => {
      o.lathe(
        [
          [-h / 2, 0.013],
          [-h / 2, 0.018],
          [h / 2, 0.018],
          [h / 2, 0.013],
          [-h / 2, 0.013],
        ],
        saddle,
        'hide',
        14,
      );
      for (const s of sides) o.ring([0, s * h * 0.492, 0], 0.017, 0.0018, thread, 'hide', front, 14);
      if (i === 3) {
        o.box([0, 0.014, 0], [0.017, 0.164, 0.008], trim, 'metal', 0.003);
        o.poly(
          [
            [-0.006, -0.014],
            [-0.017, -0.009],
            [-0.021, 0.005],
            [-0.017, 0.011],
            [-0.011, 0.016],
            [-0.011, 0],
            [0, -0.006],
            [0.01, 0],
            [0.01, 0.015],
            [0.017, 0.011],
            [0.019, 0],
            [0.014, -0.013],
            [0, -0.018],
          ].map(([x, y]) => [x, y + 0.109]),
          0.006,
          trim,
          'metal',
          0,
          0.00168,
        );
      } else if (i === 5) {
        for (const k of sides)
          o.scope([0.006 * k, 0, 0.004 * k], [0, 0, 0.074 * k], 1, () => {
            o.box([0, 0.018, 0], [0.016, 0.209, 0.005], honey, 'hide', 0.0017);
            for (let j = 0; j < 15; j++)
              o.box([-0.003, 0.045 + 0.005 * j, 0.003], [j % 5 === 0 ? 0.008 : 0.005, 0.001, 0.001], tar, 'linen', 0.00025);
            for (const s of sides) rivet(o, [0, 0.018 + 0.096 * s, 0.0028], 0.0029, brass);
          });
      }
    });
  }
  for (const a of [0.533, 0.899])
    anchor(o, a, -0.039, 0.019, () => {
      o.box([0, 0, 0], [0.033, 0.024, 0.013], pewter, 'metal', 0.003);
      o.ring([0, -0.066, 0.009], 0.028, 0.0056, steel, 'metal');
      o.box([0, -0.017, 0.003], [0.021, 0.047, 0.016], umber, 'hide', 0.006);
      rivet(o, [0, -0.006, 0.014], 0.0054, trim);
    });
  for (const s of sides) {
    const a = 0.681;
    edge(o, (t) => hip(a + s * 0.088 * (2 * t - 1), 0.064 + 0.021 * (2 * t - 1), 0.01), 0.0036, red, 'linen', 9);
  }
  for (const [a, w] of [
    [1.733, 0.111],
    [2.457, 0.108],
    [pi, 0.158],
    [3.934, 0.113],
  ]) {
    anchor(o, a, 0.105, -0.009, () => satchel(o, w, 0.141, 0.053, khaki, false, true), 'pelvis');
  }
}
function brace(o) {
  const c = dye(0x524627, 0x878463, 0.41),
    brocade = dye(0xaba277, 0x876230, 0.37);
  const b = (a, v, d = 0) => {
    const t = 2 * v - 1,
      height = 0.132 + 0.046 * bell((a - pi) / 0.681) - 0.037 * bell(Math.min(a, tau - a) / 0.283);
    const y = height * t - 0.007;
    const tuck = 0.0043 * sin(6 * tau * v) + 0.007 * t * t;
    return hip(a, y, d + tuck);
  };
  const f = (u, v, d = 0) => b(lerp(0.176, tau - 0.176, u), v, d);
  o.patch(101, 49, (u, v) => f(u, v), c, 'linen');
  o.patch(78, 10, (u, v) => f(u, v, -0.02), khaki, 'linen', true);
  for (const v of [0, 1]) {
    o.patch(86, 2, (u, t) => f(u, v, -0.02 * t), c, 'linen');
    edge(o, (t) => f(t, v), 0.0063, brocade, 'linen', 111);
    stitch(o, (t) => f(t, 0.045 + 0.91 * v, 0.001), 116, flax, 0.00093);
    edge(o, (t) => f(v, t), 0.006, khaki, 'linen', 29);
    o.patch(1, 18, (u, t) => f(v, t, -0.02 * u), khaki, 'linen');
  }
  for (const s of sides)
    for (let i = 0; i < 5; i++) {
      const a = pi + (i * 0.399 - 2.319) * s;
      const stay = (t, v, d = 0) => b(a + 0.128 * (t - 0.5), 0.072 + 0.844 * v, 0.015 + d - 0.0043 * sin(6 * tau * (0.072 + 0.844 * v)));
      o.patch(6, 31, (u, t) => stay(u, t), verdigris, 'metal');
      for (const j of [0, 1]) {
        edge(o, (t) => stay(j, t), 0.0028, trim, 'gild', 41);
        anchor(o, a, 0.221 * (j - 0.5) - 0.007, 0.018, () => rivet(o, [0, 0, 0], 0.0055, honey));
      }
    }
  const back = (u, t) => b(pi + (u - 0.5) * (0.246 + 0.381 * (2 * t - 1) ** 4), 0.044 + 0.913 * t, 0.017);
  o.patch(16, 33, back, pewter, 'metal');
  for (const j of [0, 1]) {
    edge(o, (t) => back(j, t), 0.003, steel, 'metal', 34);
    for (const a of [-0.214, 0, 0.214]) anchor(o, pi + a, 0.279 * (j - 0.5) - 0.009, 0.023, () => rivet(o, [0, 0, 0], 0.0067, trim));
  }
  for (const s of sides) {
    const y = 0.049 * s - 0.007;
    const wrap = (u, t, d = 0) => hip((u - 0.5) * 1.361, y + 0.055 * (t - 0.5), 0.02 + d);
    o.patch(29, 7, (u, v) => wrap(u, v), umber, 'hide');
    for (const j of [0, 1]) {
      edge(o, (t) => wrap(t, j), 0.0031, shadow, 'hide', 27);
      stitch(o, (t) => wrap(t, 0.09 + 0.82 * j, 0.0009), 27, thread, 0.00081);
    }
    anchor(o, 0, y, 0.028, () => clasp(o, 0.074, 0.074, 1, trim));
    for (const a of [-0.492, -0.271, 0.338, 0.526]) anchor(o, a, y, 0.022, () => o.disc([0, 0, 0], 0.0056, 0.0017, black, 'hide', front, 12));
  }
}

// Use laid strands for the rope belt. The two free tails follow the front
// skirt joints while the shackle on the hip stays on the belt.
function fringe(o, p, n, w, h, c) {
  for (let j = 0; j < n; j++) {
    const a = tau * rand(j),
      r = w * (0.14 + 0.915 * rand(52 + j)),
      l = h * (0.76 + 0.31 * rand(j * 14.29));
    edge(
      o,
      (t) =>
        add(p, r * sin(a) * (0.346 + 0.871 * t) + 0.002 * sin(9 * t + j), -t * l, r * cos(a) * (0.51 + 0.61 * t) + 0.002 * sin(5 * t + j * 4)),
      [0.0028, 0.0021, 0.00064],
      c,
      'linen',
      8,
    );
  }
}
function rope(o) {
  const hemp = dye(0xbe844a, 0xf5dd9d, 0.571),
    wax = dye(0x75411e, 0xc59548, 0.433);
  for (const s of sides)
    for (let i = 0; i < 3; i++) {
      const path = (t, d = 0) => {
        const a = tau * t,
          b = (i * tau) / 3 + 18 * a,
          r = 0.0108 + d;
        return hip(a, 0.023 * s + r * sin(b) + 0.003 * sin(a * 5), r * cos(b));
      };
      edge(o, (t) => path(t), 0.0132, i === 0 ? oldCord : hemp, 'linen', 303);
      edge(o, (t) => path(t, 0.012), 0.00138, flax, 'linen', 309);
    }
  anchor(
    o,
    0,
    -0.002,
    0.032,
    () => {
      const knot = (t, d = 0, i = 0) => {
        const a = t * tau,
          r = 0.044 + 0.018 * cos(3 * a),
          u = a * 13 + i * pi;
        return [(r + d * sin(u)) * sin(a * 2), 0.879 * (r + d * sin(u)) * cos(a * 2), 0.029 * sin(a * 3) + d * cos(u)];
      };
      edge(o, (t) => knot(t), 0.0167, hemp, 'linen', 128);
      for (const i of [0, 1]) edge(o, (t) => knot(t, 0.014, i), 0.00418, i ? thread : salt, 'linen', 206);
      for (const s of sides) {
        const tail = (t) => [s * (0.019 + 0.024 * t) + 0.011 * sin(t * pi), -0.021 - 0.107 * t, 0.009 + 0.011 * t * t];
        for (let i = 0; i < 3; i++)
          edge(
            o,
            (t) => add(tail(t), 0.0065 * sin(t * 16 + (i * tau) / 3), 0, 0.0065 * cos(t * 16 + (i * tau) / 3)),
            0.0098,
            hemp,
            'linen',
            31,
          );
        for (let j = 0; j < 5; j++) o.ring(add(tail(1), 0, j * 0.0048, 0), 0.015, 0.0033, tar, 'linen', front, 16);
        fringe(o, tail(1), 25, 0.021, 0.041, hemp);
      }
    },
    'pelvis',
  );
  anchor(o, 0.555, 0, 0.023, () => {
    o.lathe(
      [
        [-0.058, 0.008],
        [-0.051, 0.015],
        [-0.038, 0.012],
        [0.011, 0.009],
        [0.052, 0.013],
        [0.059, 0.006],
      ],
      salt,
      'stone',
      14,
      1,
      ([x, y, z]) => [x + 0.006 * sin(y * 53), y, z + 0.004 * sin(y * 43)],
    );
    for (let i = -1; i <= 1; i++) o.ring([0, 0.006 * i, -0.013], 0.028, 0.0049, tar, 'linen', [pi * 0.5 + 0.102 * i, 0, 0.125], 21);
  });
  anchor(
    o,
    1.05,
    -0.006,
    0.022,
    () => {
      for (const s of sides) edge(o, (t) => [s * 0.005, -0.04 - 0.024 * t, -0.018 + 0.058 * t], 0.004, red, 'linen', 9);
      for (let i = 0; i < 5; i++) {
        const alpha = (t) => t * tau + 0.19 * i;
        const f = (t) => [
          sin(alpha(t)) * (0.041 + 0.0016 * i) + 0.005 * sin(0.7 * i + tau * t),
          (0.068 + 0.006 * i) * (cos(alpha(t)) - 1) - 0.052,
          0.016 + 0.011 * sin(i + alpha(t)) + 0.022 * t,
        ];
        cord(o, f, 0.00478, wax, 24);
      }
      for (let i = -1; i <= 1; i++) {
        edge(
          o,
          (t) => [0.006 * i + 0.003 * cos(t * tau), 0.049 * cos(t * tau) - 0.009, 0.047 * sin(t * tau) - 0.024],
          0.0044,
          red,
          'linen',
          27,
        );
        o.ring([0, -0.058 + 0.005 * i, 0.027], 0.021, 0.0046, red, 'linen', front, 13);
      }
    },
    'pelvis',
  );
}
function apron(o) {
  const face = dye(0x512f19, 0xc49960, 0.196),
    patch = dye(0x9f734b, 0xc8ab77, 0.44);
  for (const s of sides)
    for (const z of sides) {
      const tag = s === 1 ? 'L' : 'R',
        front = z > 0;
      o.joint = (x, y) => {
        const a = smooth(1.059, 0.765, y),
          b = smooth(0.746, 0.57, y) * 0.763;
        return {
          pelvis: 1 - a,
          ['skirt.' + (front ? 'front.' : 'back.') + tag]: a * (1 - b),
          [front ? 'hem.' + tag : 'skirt.side.' + tag]: a * b,
        };
      };
      const f = (u, v, d = 0) => {
        const a = 0.256 * smooth(0.348, 1, v) + 0.008 + u * (1.72 - 0.18 * v - 0.256 * smooth(0.348, 1, v));
        const tuck = 0.014 * v * sin(11 * u + v * 1.234) + d;
        return [
          (0.175 + 0.159 * v + tuck) * sin(a) * s,
          1.09 - (front ? 0.571 : 0.523) * v + 0.021 * v * sin(3 * u + 2.3 * s) + 0.009 * cos(11 * u) * v * v,
          0.016 + z * ((front ? 0.146 : 0.136) + 0.075 * v + 0.03 * smooth(0.015, 0.141, v) + tuck) * cos(a),
        ];
      };
      o.patch(34, 21, (u, v) => f(u, v), face, 'hide', s * z > 0);
      for (const k of [0, 1]) {
        edge(o, (t) => f(k, t), 0.0056, umber, 'hide', 35);
        stitch(o, (t) => f(0.027 + 0.946 * k, t, 0.002), 47, salt, 0.00141);
        if (!k) continue;
        edge(o, (t) => f(t, k), 0.0051, shadow, 'hide', 32);
        stitch(o, (t) => f(t, 0.973, 0.003), 34, flax, 0.00126);
      }
      if (front)
        for (const t of [0.124, 0.312]) {
          const a = front ? 1.301 : 1.178;
          o.scope(f(0.768, t, 0.0007), [0, s * (front ? a : pi - a), 0], 1, () => rivet(o, [0, 0, 0], 0.0097, trim));
        }
      if (s > 0 && front) {
        const h = (u, t, d = 0) => f(0.192 + 0.364 * u, 0.845 + 0.125 * t - 0.056 * u + 0.005 * sin(17 * u + 4 * t), 0.006 + d);
        o.patch(16, 12, (u, t) => h(u, t), patch, 'linen', true);
        for (const k of [0, 1]) {
          stitch(o, (u) => h(k, u, 0.001), 9, thread, 0.0022);
          stitch(o, (u) => h(u, k, 0.001), 13, thread, 0.0022);
          for (let j = 0; j < 11; j++) {
            const u = j / 11;
            edge(o, (t) => h(u + 0.019 * t, k + (k - 0.5) * t * (0.157 + 0.142 * rand(j)), 0.002), 0.00149, flax, 'linen', 3);
          }
        }
      }
    }
  o.joint = 'pelvis';
  for (const s of sides) {
    const p = (u, v) => {
      const t = 0.225 + s * (u - 0.5) * 0.188 + (v - 0.5) * 0.056,
        a = (u - 0.5) * 2.284;
      const e = Math.pow(2 * u - 1, 8),
        tuck = 0.014 * t * sin((11 * Math.abs(a)) / (1.72 - 0.18 * t) + t * 1.234);
      return [
        (0.191 + 0.162 * t + e * (-0.013 + tuck)) * sin(a),
        1.09 - t * 0.522,
        0.014 - (0.181 + t * 0.084 + s * 0.005 + e * (-0.011 + tuck)) * cos(a),
      ];
    };
    o.patch(36, 4, p, umber, 'hide');
    for (const k of [0, 1]) {
      edge(o, (t) => p(t, k), 0.0025, brown, 'hide', 39);
      o.scope(p(k, 0.5), [0, pi - (k - 0.5) * 2.284, 0], 1, () => {
        o.box([0, 0, -0.009], [0.022, 0.024, 0.018], umber, 'hide', 0.004);
        rivet(o, [0, 0, 0.002], 0.009, honey);
      });
    }
  }
}

function sash(o) {
  const ink = dye(0x1c1d2a, 0x786052, 0.373),
    dyed = dye(0x751b1b, 0xbd6841, 0.446);
  const ochre = dye(0xab7034, 0xe3d19d, 0.479);
  o.patch(83, 12, (u, v) => hip(tau * u, 0.156 * (v - 0.5) - 0.019, -0.004), dyed, 'linen', false, true);
  const c = (x, y, z) => {
    const a = Math.atan2(x, z - 0.019),
      f = 0.5 + 0.5 * sin(32 * a + 2 * sin(y * 62));
    return f > 0.946 ? 0x9b5132 : dyed(x, y, z);
  };
  for (let i = 0; i < 4; i++) {
    const f = (a, t, d = 0) => {
      const y = (i - 1.5) * 0.043 - 0.019 + 0.01 * sin(a * 2 + i * 3) + 0.008 * cos(a * 5 + i * 0.96);
      return hip(a, y + 0.037 * sin(tau * t), 0.014 * cos(tau * t) + 0.0028 * cos(3 * a + t * 6) + d);
    };
    o.patch(104, 12, (u, v) => f(u * tau, v), c, 'linen', false, true);
    if (i === 0) stitch(o, (t) => f(t * tau, 0.812, 0.003), 151, 0xb17751, 0.0011);
  }
  const drape = (u, d = 0) => hip(u * 1.831 - 0.984, 0.028 - 0.086 * sin(u * pi) + 0.028 * u, 0.017 + d);
  for (let i = -1; i <= 1; i++)
    edge(o, (t) => add(drape(t, 0.006 * i), 0.002 * i, 0.009 * i + 0.005 * sin(11 * t + i), 0), 0.009, ink, 'linen', 46);
  for (const a of [0.471, 0.589, 0.716, 0.831]) {
    o.scope(add(drape(a, 0.011), 0, -0.033, 0), [0, a * 1.831 - 0.984, 0.28 * cos(a * 7)], 1, () => {
      o.ring([0, 0.021, 0], 0.007, 0.0025, trim, 'metal', [0, 1.518, 0], 15);
      o.disc([0, 0, 0], 0.018, 0.0043, ochre, 'metal', front, 23);
      o.ring([0, 0, 0.002], 0.015, 0.00118, honey, 'gild');
      for (let j = 0; j < 7; j++)
        o.line(
          [
            [0, 0, 0.002],
            [0.011 * sin((tau * j) / 7), 0.011 * cos((tau * j) / 7), 0.002],
          ],
          0.0017,
          brass,
          'metal',
          2,
          5,
        );
      rivet(o, [0, 0, 0.003], 0.0039, trim);
    });
  }
  anchor(o, 0.923, 0.058, 0.011, () => {
    o.oval([0, 0, 0.017], [0.058, 0.054, 0.041], ink, 'linen');
    for (let i = -1; i <= 1; i++)
      o.scope([0, 0.016 * i, 0.015], [0.369, 0.34, -0.781], 1, () => {
        o.ring([0, 0, 0], 0.041, 0.013, ink, 'linen', front, 22);
        o.ring([0, 0.004, 0], 0.051, 0.0022, thread, 'linen', front, 21);
      });
  });
  o.joint = (x, y) => ({ pelvis: smooth(0.734, 1.026, y), 'skirt.front.L': 1 - smooth(0.734, 1.026, y) });
  for (const j of [0, 1]) {
    const p = (u, t, q = 0) => {
      const k = u * 2 - 1;
      const a = 0.844 + (0.156 + 0.226 * t) * k + 0.052 * j + 0.021 * cos(12 * t + 0.843 * k);
      const y = 0.052 - (0.346 + j * 0.046) * t + 0.036 * k * t + 0.006 * sin(19 * u) * t;
      return hip(a, y, 0.036 + 0.041 * j + 0.011 * t * sin(17 * u + t) + 0.008 * cos(8 * t + k) + q);
    };
    o.patch(33, 32, (u, t) => p(u, t), j ? c : ink, 'linen', true);
    edge(o, (t) => p(t, 1), 0.004, honey, 'linen', 39);
    for (let i = 0; i < 31; i++) fringe(o, p(i / 31, 1), 4, 0.0058, 0.062, ochre);
    for (const s of [0, 1]) {
      for (let i = 0; i < 15; i++)
        edge(o, (t) => add(p(s, i / 16 + 0.051 * t), 0.008 * t * sin(i), -0.024 * t, 0.005 * t), [0.002, 0.00076], j ? red : ink, 'linen', 5);
    }
    if (!j) continue;
    for (let i = 0; i < 4; i++) edge(o, (t) => p(t, 0.931 - 0.031 * i + 0.032 * sin(t * 9 + 0.59 * i), 0.002), 0.0023, honey, 'linen', 36);
    for (const [x, y] of [
      [0.292, 0.784],
      [0.646, 0.691],
    ]) {
      edge(
        o,
        (t) => p(x + 0.214 * (1 - t) * sin(7 * t + 2), y + 0.112 * (1 - t) * cos(7 * t + 2), 0.003),
        [0.0051, 0.0039, 0.00144],
        salt,
        'linen',
        26,
      );
      for (let i = 0; i < 3; i++)
        edge(
          o,
          (t) => p(x + 0.139 * cos(t * 2 + i * 0.631), y + 0.101 * t - 0.094 + 0.013 * i, 0.003),
          [0.003, 0.0024, 0.001],
          honey,
          'linen',
          11,
        );
    }
  }
}
