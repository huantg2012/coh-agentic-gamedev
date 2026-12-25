// Leg plates 1 and 2. Radii are transverse and sagittal; the centre follows
// the keeper's bent leg in its rest pose. +X is the actor's left, mirrored last.
import { mat, pi, tau, abs, cos, sin, arc, lerp, sides, rand, ellipse, signPow, buckle } from '../sculpt.mjs';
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
mat.oilcloth = [0.514, 0.022, 0];
const front = [pi / 2, 0, 0],
  oxide = dye(0x344248, 0xb88442, 0.369),
  wine = dye(0x932814, 0xe2b88e, 0.39);
const boots = dye(0x392118, 0xaf764a, 0.21),
  bronze = dye(0xab7132, 0x629181, 0.41);
const canvas = dye(0xac7339, 0xe7c485, 0.213),
  blue = dye(0x1e1c22, 0x806950, 0.109);
const centre = (y) => 0.148 - 0.064 * (y - 0.108),
  mid = (y) => 0.023 * smooth(0.189, 0.441, y);
const fit = [
  [0.189, 0.063, 0.064],
  [0.24, 0.068, 0.07],
  [0.272, 0.082, 0.081],
  [0.348, 0.097, 0.098],
  [0.423, 0.102, 0.101],
  [0.512, 0.097, 0.103],
  [0.595, 0.091, 0.094],
  [0.776, 0.087, 0.094],
  [0.931, 0.082, 0.089],
];
const radius = (a, y, d = 0) => {
  const [x, z] = profile(fit, y);
  return [centre(y) + (x + d) * sin(a), y, mid(y) + (z + d) * cos(a)];
};
function joint(tag) {
  return (x, y, z) => {
    const hip = smooth(0.735, 0.898, y),
      shin = smooth(0.607, 0.426, y - 0.02 * z);
    return { ['thigh.' + tag]: 1 - hip - shin, ['shin.' + tag]: shin, pelvis: hip };
  };
}
// Reduce the inner radius before a high cuff. Only the ankle changes length
// with cloth shoes. The knee centre and both thigh joints remain fixed.
function fitLeg(x, y, z, amount, length, level) {
  const factor = smooth(level + 0.129, level, y),
    dy = length * factor;
  const cx = Math.sign(x) * centre(y),
    dz = mid(y + dy) - mid(y);
  return [-(x - cx) * amount * factor - 0.064 * dy * Math.sign(x), dy, dz - (z - mid(y)) * amount * factor];
}
export default function sculpt(o, id) {
  const k = id.slice(4),
    pair = ['wrap', 'knee', 'greaves'].includes(k);
  if (k !== 'knee')
    o.fittings = pair
      ? { tallBoot: (x, y, z) => fitLeg(x, y, z, 0.094, 0.062, 0.289) }
      : {
          underSkirt: (x, y, z) => {
            const t = smooth(0.624, 0.829, y),
              p = k === 'cargo' ? smooth(0.519, 0.615, y) : 0;
            return [-x * (t * 0.198 + p * 0.263), 0, -(z - 0.013) * (t * 0.306 + p * 0.287)];
          },
          tallBoot: (x, y, z) => fitLeg(x, y, z, k === 'wader' ? 0.513 : 0.448, 0.079, 0.309),
          lowShoe: (x, y, z) => fitLeg(x, y, z, 0.151, -0.134, 0.219),
        };
  for (const s of sides) {
    const tag = s === 1 ? 'L' : 'R';
    o.scope(
      [0, 0, 0],
      [0, 0, 0],
      [s, 1, 1],
      () => {
        if (k === 'wrap') wrap(o);
        else if (k === 'knee') knee(o);
        else if (k === 'greaves') greaves(o);
        else trousers(o, k, s);
      },
      joint(tag),
    );
  }
}
function strap(o, path, w = 0.022, color = wornHide, metal = true, n = 44) {
  const f = (t, u, offset = 0) => {
    const [a, y, d] = path(t);
    return radius(a, y + w * (u - 0.5), d + offset);
  };
  o.patch(n, 6, (u, v) => f(u, v), color, 'hide');
  for (const j of [0, 1]) {
    edge(o, (t) => f(t, j), 0.0025, tar, 'hide', n);
    edge(o, (t) => f(t, 0.107 + 0.786 * j, 0.0008), 0.00085, thread, 'linen', n);
  }
  if (metal) {
    const t = typeof metal === 'number' ? metal : 0.19,
      [a, y, d] = path(t);
    o.scope(radius(a, y, d + 0.004), [0, a, 0.187], 1, () => buckle(o, 0, 0, 0.001, 0.039, w * 1.27, brass));
  }
}
function patch(o, p, w, h, c, n = 14) {
  o.patch(17, 16, (u, v) => p(u, v), c, 'linen');
  for (const k of [0, 1]) {
    stitch(o, (t) => p(k, t, 0.002), n, flax, 0.00128);
    stitch(o, (t) => p(t, k, 0.002), n, flax, 0.00128);
    for (let i = 0; i < n; i++) {
      const a = (i + 0.22 * rand(i)) / n,
        r = k - 0.5,
        l = 0.083 + 0.054 * rand(i * 6.34);
      edge(o, (t) => p(a + 0.021 * t, k + t * r * l, 0.003), w, thread, 'linen', 4);
      edge(o, (t) => p(k + t * r * l, a + 0.023 * t, 0.003), h, thread, 'linen', 4);
    }
  }
}
function wrap(o) {
  const cloth = dye(0x212831, 0xb69f76, 0.39),
    trim = 0x907c56;
  const f = (a, t, d = 0) => radius(a, 0.238 + 0.297 * t + 0.004 * cos(7 * a), 0.004 + d + 0.003 * sin(9 * a + 30 * t));
  o.patch(42, 21, (u, v) => f(tau * u, v), cloth, 'linen', false, true);
  for (const j of [0, 1]) {
    o.patch(42, 1, (u, v) => f(tau * u, j, -0.012 * v), cloth, 'linen');
    edge(o, (t) => f(t * tau, j), 0.0023, trim, 'linen', 52);
  }
  for (let i = 0; i < 6; i++) {
    const sheet = (u, t, e = 0) => {
      const a = u * tau + 0.019 * i;
      return f(
        a,
        (i + 0.417 + 0.669 * (t - 0.5) + 0.327 * sin(a - 0.631 * i) + 0.037 * cos(6 * a)) / 6,
        0.003 + 0.0078 * (1 - t) + 0.003 * sin(3 * a + 9 * t) + e,
      );
    };
    o.patch(47, 9, (u, v) => sheet(u, v), cloth, 'linen', false, true);
    edge(o, (t) => sheet(t, 0), 0.00167, trim, 'linen', 57);
    for (let j = 0; j < 32; j++) {
      const q = (j + 0.73 * rand(j * i)) / 32;
      edge(
        o,
        (t) => add(sheet(q + 0.006 * t, 0), 0.003 * cos(j * t * 7), -t * (0.002 + 0.008 * rand(i * 37 + j)), 0.002 * t),
        [0.00098, 0.00048],
        trim,
        'linen',
        4,
      );
    }
  }
  for (const s of sides)
    strap(o, (t) => [t * tau, 0.448 + 0.036 * s * sin(t * tau - 0.15), 0.016 + s * 0.003], 0.026, wornHide, s > 0 ? 0.144 : 0.151, 66);
  for (const s of sides) {
    const p = radius(-0.067, 0.445, 0.028);
    cord(o, (t) => add(p, 0.015 * s * sin(9 * t) + s * t * 0.014, -t * (0.111 + 0.017 * s), 0.015 * t), 0.0048, wine, 9);
    for (const j of [0, 1]) o.ring(add(p, 0.009 * s, 0.004 * s, 0.002), 0.011, 0.005, wine, 'linen', [0.487 + j * 0.677, 1.21, 0.762], 16);
    o.oval(add(p, 0.021 * s, -0.109 - 0.017 * s, 0.014), [0.008, 0.011, 0.009], wine, 'linen', [0, 0.19, 0.254]);
  }
  patch(
    o,
    (u, v, d = 0) => radius(0.568 + 0.627 * u, 0.284 + 0.037 * v + 0.016 * u, 0.024 + d + 0.0025 * sin(u * 11 + v * 2)),
    0.0015,
    0.00138,
    0xb89865,
    6,
  );
}
function quilt(x, y, s) {
  const a = Math.abs(sin(29 * (x + y)) * sin(29 * (x - y)));
  return s * a ** 0.387;
}
function knee(o) {
  const hide = dye(0x311b17, 0x93704e, 0.422),
    gild = dye(0xb1793b, 0xd9c69d, 0.683);
  const f = (u, t, d = 0) => {
    const a = (2 * u - 1) * (1.64 - 0.293 * cos(t * tau * 2));
    const y = 0.503 + (t - 0.5) * (0.271 - 0.052 * (2 * u - 1) ** 4);
    return radius(a, y, 0.006 + quilt(0.419 * u, y + 0.01, 0.0087) + d);
  };
  o.patch(73, 50, (u, v) => f(u, v), hide, 'hide');
  o.patch(36, 15, (u, v) => f(u, v, -0.015), boots, 'hide', true);
  for (const i of [0, 1]) {
    o.patch(35, 2, (u, v) => f(u, i, -0.015 * v), boots, 'hide');
    o.patch(2, 20, (u, t) => f(i, t, -0.015 * u), boots, 'hide');
    edge(o, (t) => f(t, i), 0.0048, boots, 'hide', 53);
    edge(o, (t) => f(i, t), 0.004, boots, 'hide', 35);
    stitch(o, (t) => f(t, 0.034 + i * 0.932, 0.001), 24, flax, 0.00084);
  }
  for (const s of sides) {
    strap(o, (t) => [1.284 + t * (tau - 2.568), 0.503 + 0.139 * s * (t - 0.5), 0.015 + s * 0.004], 0.031, wornHide, s > 0 ? 0.308 : 0.824, 47);
    for (const k of sides) o.scope(radius(1.302 * k, 0.503 + 0.067 * s, 0.017), [0, 1.302 * k, 0], 1, () => rivet(o, [0, 0, 0], 0.0083, trim));
  }
  function shell(u, t, d = 0) {
    const k = 2 * u - 1,
      a = k * (0.254 + 0.674 * sin(2.561 * t)),
      y = 0.387 + 0.158 * t - 0.024 * k * k * t + 0.028 * k * k * (1 - t);
    const h = (1 - k * k) * sin(t * pi),
      l = 0.019 + 0.028 * h + 0.021 * Math.pow(0.5 + 0.5 * cos(6 * pi * u * 2), 0.526) * (0.112 + 0.888 * t) * sin(t * pi);
    return radius(a, y, l + d);
  }
  o.patch(89, 23, (u, v) => shell(u, v), gild, 'metal');
  for (const k of [0, 1]) {
    edge(o, (t) => shell(t, k), 0.0047, honey, 'metal', 31);
    edge(o, (t) => shell(k, t), 0.0047, honey, 'metal', 24);
    o.patch(1, 22, (u, t) => shell(k, t, -0.019 * u), bronze, 'metal');
    o.patch(51, 1, (u, t) => shell(u, k, -0.019 * t), bronze, 'metal');
  }
  for (const u of [0.183, 0.5, 0.821])
    o.scope(shell(u, 0.915, 0.007), [-0.461, 1.66 * (u - 0.5), 0], 1, () => rivet(o, [0, 0, 0], 0.009, honey));
}
const trim = 0xbc914d;

function greaves(o) {
  const brassEdge = dye(0x997043, 0xc7b182, 0.571),
    peel = dye(0x302820, 0x916d41, 0.24);
  for (const y of [0.287, 0.434]) strap(o, (t) => [1.062 + t * (tau - 2.124), y + 0.005 * cos(t * tau), 0.007], 0.032, wornHide, 0.256, 42);
  const leather = (u, t, d = 0) => radius((2 * u - 1) * 1.328, 0.211 + 0.293 * t + 0.004 * sin(t * pi), 0.0074 + d);
  for (const z of [0.003, -0.013]) o.patch(31, 22, (u, v) => leather(u, v, z), peel, 'hide', z < 0);
  for (const k of [0, 1]) {
    o.patch(1, 25, (u, v) => leather(k, v, 0.002 - 0.016 * u), peel, 'hide');
    o.patch(38, 1, (u, v) => leather(u, k, 0.002 - 0.016 * v), peel, 'hide');
    edge(o, (t) => leather(k, t, 0.003), 0.0048, boots, 'hide', 26);
    stitch(o, (t) => leather(k ? 0.953 : 0.047, t, 0.005), 21, thread, 0.00106);
  }
  // The projecting ridge is offset towards the outside of each leg.
  for (let j = 0; j < 3; j++) {
    const back = j < 2,
      range = [
        [0.216, 0.334],
        [0.273, 0.393],
        [0.337, 0.532],
      ][j];
    const lamella = (u, t, d = 0) => {
      const a = (u - 0.5) * 2.486,
        k = (u - 0.5) * 2;
      const y = lerp(...range, t) + 0.034 * k * k * (1 - t) * (j === 0 ? -0.273 : 1) - 0.031 * t * k * k;
      const relief = 0.015 + 0.006 * j + 0.014 * (1 - t) + 0.013 * bell((u - 0.694) * 23) + 0.004 * bell((u - 0.032) * 23);
      return radius(a, y, relief + d);
    };
    o.patch(45, 23, (u, v) => lamella(u, v), oxide, 'metal');
    for (const k of [0, 1]) {
      o.patch(44, 1, (u, v) => lamella(u, k, -0.013 * v), boots, 'metal');
      o.patch(1, 18, (u, v) => lamella(k, v, -0.018 * u), boots, 'metal');
      edge(o, (t) => lamella(t, k), k && !back ? 0.0053 : 0.00246, brassEdge, 'metal', 41);
      edge(o, (t) => lamella(k, t), 0.00236, trim, 'metal', 19);
      o.scope(lamella(k ? 0.91 : 0.09, 0.095), [0, (k - 0.5) * 1.87, 0], 1, () => rivet(o, [0, 0, 0], 0.0059, honey));
    }
    edge(o, (t) => lamella(0.694, t), 0.00165, 0xc8b99f, 'metal', 21);
    if (!j || !back) edge(o, (t) => lamella(t, j ? 0.95 : 0.046), 0.0041, brassEdge, 'gild', 46);
    if (back) continue;
    // Lighthouse relief and narrow engraved light beams conform to the plate.
    const q = (u, v, d = 0) => lamella(0.446 + u, v + 0.006, 0.002 + d);
    const gold = 0xe7c081;
    o.patch(7, 6, (u, v) => q((u - 0.5) * (0.094 - 0.046 * v), 0.302 + 0.294 * v), gold, 'metal');
    for (const v of [0.353, 0.474]) edge(o, (u) => q(-0.017 + 0.034 * u, v, 0.00064), 0.00149, boots, 'metal', 4);
    for (const v of [0.293, 0.606, 0.681]) edge(o, (u) => q(-0.059 + 0.118 * u, v, 0.0009), 0.0027, honey, 'metal', 8);
    for (const s of [-1, 0, 1]) edge(o, (t) => q(s * 0.032, 0.606 + 0.081 * t), 0.0019, gold, 'metal', 4);
    for (const s of sides) {
      edge(o, (t) => q(t * 0.058 * s, 0.745 - 0.061 * t), 0.00235, gold, 'metal', 5);
      for (let k = 0; k < 6; k++)
        edge(
          o,
          (t) => q((0.073 + t * (k % 2 ? 0.094 : 0.116)) * s, 0.644 + t * (k - 2.5) * 0.082),
          [0.00195, 0.00101, 0.00018],
          gold,
          'gild',
          10,
        );
    }
    for (let i = 0; i < 3; i++)
      edge(
        o,
        (t) => q((t - 0.5) * 0.412, 0.142 + 0.041 * i + 0.017 * sin(t * 13 + 1.56 * i) + 0.034 * sin(t * pi)),
        [0.0003, 0.0024, 0.0018, 0.00048],
        trim,
        'gild',
        23,
      );
    rivet(o, lamella(0.442, 0.07, 0.0008), 0.005, trim);
  }
}

// The two half-waist seams meet at the centre line. Below the fork each
// section becomes a closed leg, with extra material at the calf and knee.
function trousers(o, k, s) {
  const naval = k === 'trousers',
    wax = k === 'wader',
    cargo = k === 'cargo',
    hide = k === 'hide';
  const c = naval ? blue : wax ? dye(0x263933, 0x786b43, 0.196) : cargo ? canvas : dye(0x5d2f20, 0xa36d47, 0.394);
  const trim = naval ? 0x8d7253 : wax ? 0xac9c73 : cargo ? 0x825120 : 0x9a5226;
  const m = naval || cargo ? 'linen' : wax ? 'oilcloth' : 'hide';
  const sizes = [
    [0.197, wax ? 0.107 : 0.063],
    [0.227, wax ? 0.105 : 0.064],
    [0.256, wax ? 0.106 : cargo ? 0.072 : 0.068],
    [0.299, wax ? 0.111 : cargo ? 0.098 : 0.083],
    [0.371, wax ? 0.117 : 0.093],
    [0.446, hide ? 0.083 : wax ? 0.112 : 0.098],
    [0.493, hide ? 0.085 : wax ? 0.109 : 0.088],
    [0.547, hide ? 0.091 : wax ? 0.103 : 0.096],
    [0.642, cargo ? 0.108 : wax ? 0.106 : 0.102],
    [0.719, 0.104],
    [0.781, 0.097],
    [0.931, 0.084],
  ];
  const f = (a, y, d = 0) => {
    const u = (a + pi / 2) / tau;
    const [r] = profile(sizes, y),
      hip = smooth(0.739, 0.867, y);
    const knee = bell((y - 0.509) / 0.076),
      low = smooth(0.217, 0.29, y),
      slack = wax ? 1.017 : hide ? 0.658 : naval ? 0.799 : 0.903;
    const wrinkle =
      (0.004 * cos(11 * a + 7 * y + 0.911 * sin(31 * y)) +
        0.0037 * sin(5 * a + 3 * cos(18 * y)) +
        (cargo || hide ? 0.0026 : 0.0091) * knee * sin(81 * y + 3.42 * cos(2 * a) + sin(7 * a) + s) +
        0.0057 * sin(61 * y - 2.8 * sin(3 * a) + 1.42 * cos(11 * y))) *
      slack *
      low;
    const w = r + wrinkle + d;
    const x = centre(y) + w * sin(a),
      z = mid(y) + w * cos(a);
    const crease = 0.0041 * sin(11 * a + 0.861 * cos(y * 37)) * smooth(0.988, 0.847, y);
    const taper = 0.015 * bell((y - 0.896) / 0.069),
      rad = 0.157 + taper + crease + d;
    return [
      lerp(x, (0.033 + rad) * sin(pi * u), hip),
      y + 0.003 * cos(a * 4) * low * (1 - hip),
      lerp(z, 0.011 + 0.884 * rad * cos(pi * u), hip),
    ];
  };
  o.patch(51, 79, (u, t) => f(u * tau - pi / 2, lerp(0.197, 1.009, t)), c, m);
  for (const y of [0.197, 1.009]) {
    o.patch(48, 3, (u, t) => f(u * tau - pi / 2, y, -0.014 * t), c, m, y > 0.4);
    o.patch(48, 4, (u, t) => f(u * tau - pi / 2, y + (y > 0.4 ? -0.054 : 0.042) * t, -0.014), boots, 'hide', true);
  }
  // Pressed seams beside the outside leg and fly.
  for (const a of naval ? [0.13, 1.58, 3.19] : [1.526]) {
    edge(o, (t) => f(a, 0.201 + 0.782 * t, 0.002), naval ? 0.00187 : 0.00381, trim, 'hide', 85);
    if (!naval) stitch(o, (t) => f(a + 0.052, 0.219 + 0.742 * t, 0.0027), 73, thread, 0.00093);
  }
  const band = (u, t, d = 0) => {
    const y = lerp(wax ? 0.925 : 0.967, 1.011, t);
    return f(u * tau - pi / 2, y, 0.006 + d + (wax ? 0.014 * t + 0.004 * sin(39 * u) : 0));
  };
  o.patch(51, 8, (u, t) => band(u, t), c, m);
  for (const j of [0, 1]) {
    o.patch(52, 3, (u, t) => band(u, j, -t * (wax ? 0.027 : 0.012)), boots, 'hide', j === 0);
    edge(o, (t) => band(t, j), 0.00387, wax ? trim : boots, 'hide', 47);
    stitch(o, (t) => band(t, j ? 0.904 : 0.086, 0.001), 41, trim, 0.00091);
  }
  if (!wax) {
    for (const a of [0.173, 0.497, 0.847]) {
      const loop = (t, v) => band(a + 0.034 * (2 * t - 1), v, 0.006 + 0.0037 * sin(pi * v));
      o.patch(5, 9, loop, c, 'hide');
      for (const t of [0, 1]) edge(o, (v) => loop(t, v), 0.00191, trim, 'hide', 13);
    }
    edge(o, (t) => f(1.469 - 1.204 * t, 0.838 + 0.131 * t, 0.006), 0.005, boots, 'hide', 23);
    edge(o, (t) => f(1.401 - 1.204 * t, 0.838 + 0.131 * t, 0.007), 0.002, trim, 'hide', 23);
    edge(o, (t) => f(2.61 + 1.194 * t, 0.916 + 0.008 * sin(pi * t), 0.006), 0.0049, boots, 'hide', 24);
  } else {
    const y = 0.889;
    o.patch(22, 4, (u, t) => f(0.82 + u * 1.494, y + 0.041 * (t - 0.5), 0.007), boots, 'hide');
    edge(o, (t) => f(0.817 + t * 1.494, y + 0.016, 0.008), 0.0019, flax, 'linen', 11);
    o.scope(f(1.438, y, 0.014), [0, 1.41, 0], 1, () => buckle(o, 0, 0, 0, 0.052, 0.043, brass));
  }
  edge(o, (t) => f(-pi / 2 + 0.26 * smooth(0.783, 0.894, 0.795 + 0.171 * t), 0.796 + 0.173 * t, 0.004), 0.00247, trim, 'linen', 29);
  if (s > 0 && !wax) {
    const n = naval ? 4 : 1;
    for (let j = 0; j < n; j++) {
      const p = f(-pi / 2, 0.991 - 0.041 * j, 0.012);
      o.disc(p, 0.012, 0.006, bronze, 'metal', front, 15);
      for (const g of sides) o.pin(add(p, g * 0.004, 0, 0.004), 0.00178, tar);
      o.ring(add(p, 0, 0, 0.002), 0.0098, 0.0017, trim, 'metal', [0, 0, 0], 16);
      edge(o, (u) => add(p, -0.004 + u * 0.008, 0, 0.005), 0.00132, thread, 'linen', 4);
    }
  }
  const cuff = (u, v, d = 0) => f(tau * u - pi / 2, wax ? 0.196 + 0.043 * v : 0.223 + 0.026 * v, 0.007 + d);
  o.patch(36, 4, (u, t) => cuff(u, t), wax ? wine : c, 'hide');
  for (const v of [0, 1]) edge(o, (t) => cuff(t, v), 0.0036, wax ? flax : trim, 'hide', 49);
  if (wax) {
    for (const [a, y] of s > 0
      ? [
          [0.163, 0.578],
          [2.01, 0.259],
        ]
      : [[-0.602, 0.347]]) {
      const p = (u, t, d = 0) => f(a - 0.46 + u * 0.963, y + t * 0.133 + 0.011 * u, 0.006 + d);
      o.patch(21, 17, (u, t) => p(u, t), dye(0x3b412f, 0x998359, 0.179), 'oilcloth');
      for (const v of [0, 1]) {
        edge(o, (t) => p(t, v), 0.0021, trim, 'hide', 18);
        edge(o, (t) => p(v, t), 0.0021, trim, 'hide', 18);
        edge(o, (t) => p(t, v ? 1 - t : t, 0.0017), 0.0017, 0x534732, 'hide', 23);
      }
    }
  }
  if (hide) o.scope(f(1.027, 0.236, 0.015), [0, 1.013, 0], 1, () => buckle(o, 0, 0, 0.004, 0.054, 0.042, trim));
  if (cargo) {
    edge(o, (t) => f(t * tau - pi / 2, 0.247, 0.008), 0.0047, boots, 'linen', 41);
    o.scope(f(1.071, 0.249, 0.007), [0, 1.071, 0.511], 1, () => {
      for (const z of sides) {
        edge(o, (t) => [0.019 * sin(t * tau) * z - 0.013 * t * z, -0.062 * t * t, 0.006 + 0.007 * t], 0.0044, wornHide, 'hide', 22);
        edge(o, (t) => [0.011 * z * sin(pi * t), -0.046 * sin(pi * t), 0.013 * t], 0.0036, boots, 'hide', 24);
      }
      o.oval([0, 0, 0], [0.012, 0.011, 0.008], brown, 'hide');
    });
    pocket(o, f);
  }
  if (naval) {
    const [a, y] = s === 1 ? [0.703, 0.686] : [0.164, 0.47];
    patch(
      o,
      (u, t, d = 0) => f(a + 0.626 * u - 0.341, y + 0.044 * t - 0.007 * u + 0.002 * sin(t * 31), 0.005 + d),
      0.00148,
      0.00154,
      dye(0x46382d, 0x897059),
      8,
    );
  }
  if (hide || cargo) padding(o, f, hide);
  if (hide) laces(o, f);
}

function pocket(o, f) {
  const pocket = dye(0x90602e, 0xd09651, 0.412),
    shade = 0x563319;
  const p = (u, v, d = 0) => {
    const k = 2 * u - 1,
      a = 0.994 + (0.629 - 0.093 * Math.abs(k) ** 6) * k;
    const y = 0.601 + 0.201 * v + 0.019 * k * k * (1 - v) - 0.007 * cos(u * 6) * v;
    const pleat = 0.009 * sin(2.3 * tau * u) - 0.016 * bell((u - 0.349) / 0.041) - 0.016 * bell((u - 0.668) / 0.044);
    return f(a, y, 0.023 + 0.028 * sin(pi * v) + pleat * 0.786 + d);
  };
  o.patch(42, 17, (u, v) => p(u, v), pocket, 'linen');
  for (const k of [0, 1]) {
    o.patch(3, 24, (u, v) => p(k, v, -u * (0.028 + 0.032 * sin(pi * v))), pocket, 'linen', k === 0);
    o.patch(37, 2, (u, v) => p(u, k, -0.043 * v), pocket, 'linen');
    edge(o, (t) => p(k, t), 0.0048, shade, 'hide', 27);
    edge(o, (t) => p(t, k), 0.0039, shade, 'hide', 36);
    stitch(o, (t) => p(k ? 0.946 : 0.054, t, 0.0019), 15, trim, 0.0014);
    edge(o, (t) => p(k ? 0.624 : 0.296, t, 0.002), 0.0028, trim, 'linen', 27);
  }
  stitch(o, (t) => p(t, 0.053, 0.002), 14, trim, 0.00119);
  const cover = (u, v, d = 0) => {
    const k = u * 2 - 1;
    const y = 0.824 - 0.094 * v + 0.014 * k ** 6 - 0.01 * sin(u * pi);
    return f(1.07 + 0.683 * k, y, 0.014 + 0.078 * Math.pow(v, 0.462) + d);
  };
  o.patch(28, 18, (u, v) => cover(u, v), canvas, 'linen');
  edge(o, (t) => cover(t, 1), 0.0042, shade, 'linen', 32);
  for (const k of [0, 1]) {
    edge(o, (t) => cover(k, t), 0.0029, shade, 'hide', 19);
    const t = k ? 0.782 : 0.217;
    o.scope(cover(t, 0.766, 0.005), [0, 1.07 + 0.683 * (t * 2 - 1), 0], 1, () => rivet(o, [0, 0, 0], 0.012, trim));
  }
  stitch(o, (t) => cover(t, 0.91, 0.002), 25, honey, 0.00104);
}
function padding(o, f, hide) {
  const hideTone = dye(hide ? 0x38231a : 0x382e27, 0x85583c, 0.354);
  const cell = (u, t, d = 0) => {
    const a = tau * u,
      k = t * sin(a),
      y = 0.49 + 0.108 * t * cos(a);
    const stitch = hide ? 0.011 * Math.pow(0.5 + 0.5 * cos(7 * t * cos(a) * pi), 0.516) : quilt(k * 0.213 + 0.025, y * 2.073, 0.011);
    return f(0.104 + k * 0.971, y, 0.01 + 0.017 * (1 - t * t) + stitch + d);
  };
  o.patch(98, 23, (u, v) => cell(u, v), hideTone, 'hide', false, true);
  o.patch(98, 1, (u, v) => cell(u, 1, -0.027 * v), boots, 'hide');
  edge(o, (t) => cell(t, 1), 0.0047, boots, 'hide', 83);
  stitch(o, (t) => cell(t, 0.945, 0.0017), 58, trim, 0.00091);
}
function laces(o, f) {
  const p = (u, t, d = 0) => f(1.587 + (u - 0.5) * 1.118 * (0.64 + 0.36 * t), 0.581 + 0.364 * t, 0.006 + d);
  o.patch(17, 37, (u, v) => p(u, v), dye(0x905125, 0xbc8550, 0.37), 'hide');
  for (const u of [0, 1]) {
    edge(o, (t) => p(u, t), 0.0033, boots, 'hide', 38);
    stitch(o, (t) => p(u ? 0.972 : 0.028, t, 0.002), 29, thread, 0.00093);
    const r = u ? 0.789 : 0.211;
    for (let i = 0; i < 7; i++) {
      const t = 0.05 + 0.145 * i;
      o.scope(p(r, t, 0.0018), [0, 1.587 + (r - 0.5) * 1.117, 0], 1, () => {
        o.disc([0, 0, 0], 0.0096, 0.003, black, 'hide', front, 13);
        o.ring([0, 0, 0.0017], 0.0086, 0.0025, honey, 'metal', [0, 0, 0], 14);
      });
      if (!i) continue;
      edge(o, (k) => p(lerp(r, 1 - r, k), t - 0.145 * k, 0.004 + (0.012 + 0.005 * u) * sin(k * pi)), 0.0046, boots, 'hide', 14);
    }
  }
}
