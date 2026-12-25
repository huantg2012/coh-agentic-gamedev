import { pi, tau, sin, cos, lerp, arc, rand, sides, ellipse, signPow } from '../sculpt.mjs';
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
  cord,
  stitch,
  rivet,
  grain,
  tar,
  thread,
  gun,
  verdigris,
  salt,
  black,
  brass,
  leather,
  pearl,
  iron,
  soot,
  amber,
} from './craft.mjs';
import {
  chain,
  blade,
  scales,
  cabochon,
  star,
  tube,
  collar,
  crook,
  hoop,
  binding,
  twirl,
  fluted,
  crossLace,
  ivy,
  shell,
  tassel,
  alga,
  bronze,
  brassWear,
  edgeGold as gold,
  polished,
  blue,
  oil,
  tempered,
  deep,
  straight,
  across,
  toRight,
  pewter,
  silver,
  blood,
  oak,
  rope,
  metal,
  blued,
  lead,
} from './forge.mjs';

const damask = dye(0x20212a, 0x665744, 0.39),
  bone = dye(0xf1d4a5, 0xa17a45, 0.56);
/** The crest and inside edge meet at a genuinely sharp point. Decorations
 * and teeth read the same curved blade surface, even on reversed arcs. */
function crescent(o, c, r, w, from, to, field, inner = silver, trim = polished, thick = 0.046, bevel = 0.36) {
  const path = (t, u, z = 0) => {
    const a = lerp(from, to, t),
      h = w * (1 - t ** 2.18) * (0.71 + 0.42 * sin(t * 0.92 * pi));
    const d = r + h * (u - 0.54) + 0.056 * w * sin(4 * a) - 0.31 * w * bell(t / 0.233);
    return [c[0] + d * cos(a), c[1] + d * sin(a), z];
  };
  const height = (u, t) =>
    thick *
    Math.max(0.014, 1 - t ** 2.951) *
    (u < bevel ? 0.052 + (0.828 * u) / bevel : u < 0.926 ? 1 - 0.521 * (u - bevel) : 0.64 - (u - 0.926) * 7.42);
  const surface = (t, u, d = 0) => path(t, u, height(u, t) + d);
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      for (const [a, b, c, m] of [
        [0, bevel, inner, 'keen'],
        [bevel, 0.934, field, 'steel'],
        [0.934, 1, trim, 'keen'],
      ])
        o.patch(46, 5, (t, v) => surface(t, lerp(a, b, v)), c, m, to > from);
      edge(o, (t) => surface(t, bevel, 0.0007), [0.0045, 0.004, 0.003, 0.0002], trim, 'keen', 43);
      edge(o, (t) => surface(t, 0.943), [0.003, 0.004, 0.001, 0.0001], trim, 'keen', 41);
      o.patch(8, 1, (u, t) => path(0, u, t * height(u, 0)), field, 'steel');
    });
  for (const u of [0, 1]) o.patch(45, 1, (t, v) => path(t, u, height(u, t) * (v * 2 - 1)), u === 0 ? inner : trim, 'keen', u === 0);
  return { path, surface, angle: (t) => lerp(from, to, t) };
}

export function sickle(o) {
  const copper = dye(0xb5693f, 0x539881, 0.58);
  crook(
    o,
    [
      [0, -0.398, 0],
      [-0.003, -0.241, 0],
      [0.004, 0.098, 0],
      [0.021, 0.321, 0],
      [0.054, 0.496, 0],
    ],
    [0.056, 0.059, 0.072, 0.068, 0.057],
    damask,
    'lacquer',
    34,
    17,
  );
  for (const [x, y, r] of [
    [0, -0.361, 0.079],
    [0.001, 0.044, 0.079],
    [0.041, 0.406, 0.071],
    [0.051, 0.473, 0.074],
  ])
    o.scope([x, y, 0], [0, 0, -Math.max(0, y) * 0.397], 1, () => collar(o, 0, r, 0.054, copper, brassWear));
  tassel(o, [0, -0.42, 0], 0.359, 0.098, blood, bronze);
  crook(
    o,
    [
      [0.045, 0.472, 0],
      [0.102, 0.555, 0],
      [0.191, 0.654, 0],
      [0.185, 0.763, 0],
      [0.071, 0.802, 0],
    ],
    [0.05, 0.045, 0.039, 0.052, 0.072],
    brassWear,
    'bronzed',
    21,
    13,
  );
  const c = crescent(o, [-0.344, 0.566], 0.484, 0.201, 0.401, 3.562, alga, silver, polished, 0.046, 0.471);
  const p = c.path(0, 0.53);
  o.disc(p, 0.123, 0.123, bronze, 'bronzed', across, 24, 0.124);
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      cabochon(o, add(p, 0, 0, 0.069), 0.086, 0xdcd2ae, false, gold);
      o.pin(add(p, -0.032, 0.022, 0.112), 0.014, pearl, 'shell');
      for (let i = -2; i <= 2; i++) {
        const t = 0.379 + 0.084 * i,
          r = 0.044 * (1 - 0.169 * Math.abs(i)),
          point = c.surface(t, 0.705, 0.0031);
        o.scope(point, [0, 0, c.angle(t) - pi / 2], 1, () => {
          if (!i) o.disc([0, 0, 0], r, 0.012, polished, 'bronzed', across, 24);
          else {
            const shape = arc(13, (x) => {
              const a = lerp(-pi / 2, pi / 2, x);
              return [Math.sign(i) * cos(a) * r, sin(a) * r];
            });
            shape.push(
              ...arc(12, (x) => {
                const a = lerp(pi * 0.5, -pi * 0.5, x);
                return [Math.sign(i) * cos(a) * r * (Math.abs(i) === 1 ? -0.27 : 0.516), sin(a) * r * 0.97];
              }),
            );
            o.poly(shape, 0.009, gold, 'bronzed', 0, 0.001);
          }
        });
      }
    });
}

export function serrated_sickle(o) {
  fluted(
    o,
    [
      [-0.348, 0.095],
      [-0.221, 0.089],
      [0.04, 0.076],
      [0.236, 0.07],
      [0.394, 0.078],
    ],
    6,
    bone,
    0.012,
    'shell',
  );
  collar(o, -0.344, 0.11, 0.107, tempered, pewter, 'cast', 9);
  o.disc([0, -0.39, 0], 0.09, 0.011, weathered, 'steel', straight, 18);
  const path = (t) => {
    const r = 0.095 - 0.018 * sin(2.582 * t);
    return [r * sin(16 * t), lerp(-0.288, 0.321, t), r * cos(16 * t)];
  };
  edge(o, path, 0.012, tar, 'rawhide', 51);
  for (const s of sides)
    edge(o, (t) => add(path(t), 0.008 * sin(237 * t) * s, 0.008 * cos(237 * t) * s, 0.003 * s), 0.0046, rope, 'twine', 142);
  collar(o, 0.323, 0.093, 0.051, bronze, gold);
  const blade = crescent(o, [-0.392, 0.583], 0.449, 0.241, -0.051, 3.35, dye(0x992018, 0xc48f6f, 0.48), tempered, pewter, 0.053, 0.179);
  // Curved ivory teeth are separate from the much thinner edge. Alternate
  // their depth exactly as on a real double row of incisors.
  for (let j = 0; j < 25; j++) {
    const t = 0.121 + 0.0337 * j,
      a = blade.angle(t),
      p = blade.path(t, 0.032);
    const r = (0.096 + 0.018 * rand(j)) * (1 - 0.51 * t) * (1 - 0.91 * smooth(0.676, 0.97, t));
    o.scope(p, [0, 0, a + pi / 2 + 0.18 * sin(j * 19)], 1 - 0.672 * smooth(0.69, 0.97, t), () => {
      o.lathe(
        [
          [-0.008, 0.014, 0.017],
          [0.004, 0.023, 0.027],
          [r * 0.33, 0.017, 0.019, 0.006],
          [r * 0.84, 0.006, 0.007, 0.009],
          [r, 0.0004, 0.0004, 0.016],
        ],
        bone,
        'shell',
        8,
      );
    });
  }
  o.poly(
    [
      [-0.194, 0.506],
      [-0.091, 0.56],
      [-0.062, 0.64],
      [0.027, 0.779],
      [0.073, 0.711],
      [0.118, 0.593],
      [0.126, 0.477],
      [0.073, 0.354],
      [-0.063, 0.348],
      [-0.102, 0.412],
      [-0.191, 0.439],
    ],
    0.102,
    damask,
    'cast',
    0,
    0.021,
  );
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      for (let j = 0; j < 5; j++) {
        const a = 0.149 + 0.243 * j;
        const root = [0.089, 0.504, 0];
        const fin = (t, v) => [
          root[0] + t * (0.219 - 0.033 * sin(v * pi)) * cos(a + v * 0.276 - 0.327),
          root[1] + t * (0.216 - 0.033 * sin(v * pi)) * sin(a + v * 0.276 - 0.327),
          0.023 + 0.032 * sin(t * pi) * sin(pi * v),
        ];
        o.patch(8, 6, fin, tempered, 'steel');
        edge(o, (t) => fin(t, 0), [0.013, 0.009, 0.0004], brassWear, 'bronzed', 10);
      }
      crook(
        o,
        [
          [-0.189, 0.453, 0.063],
          [-0.157, 0.447, 0.081],
          [-0.099, 0.424, 0.085],
          [-0.054, 0.361, 0.073],
        ],
        [0.021, 0.019, 0.015, 0.008],
        weathered,
        'steel',
      );
      crook(
        o,
        [
          [0.016, 0.411, 0.068],
          [0.064, 0.466, 0.087],
          [0.071, 0.59, 0.09],
          [0.049, 0.674, 0.074],
          [0.041, 0.78, 0.033],
        ],
        [0.003, 0.011, 0.009, 0.006, 0.0001],
        pewter,
        'bronzed',
      );
      crook(
        o,
        [
          [-0.188, 0.503, 0.062],
          [-0.154, 0.537, 0.076],
          [-0.106, 0.541, 0.085],
        ],
        [0.008, 0.025, 0.019],
        weathered,
        'steel',
      );
      o.oval([-0.052, 0.499, 0.07], [0.116, 0.094, 0.034], weathered, 'cast', straight, 13);
      o.disc([-0.065, 0.524, 0.109], 0.065, 0.021, deep, 'cast');
      cabochon(o, [-0.066, 0.523, 0.118], 0.049, amber, false, polished);
      crook(
        o,
        [
          [-0.146, 0.525, 0.085],
          [-0.054, 0.602, 0.096],
          [0.011, 0.671, 0.09],
          [0.028, 0.767, 0.017],
        ],
        [0.007, 0.018, 0.013, 0.002],
        pewter,
        'steel',
      );
      crook(
        o,
        [
          [0.013, 0.631, 0.09],
          [0.053, 0.532, 0.097],
          [0.013, 0.448, 0.097],
          [-0.05, 0.416, 0.078],
        ],
        0.0084,
        pewter,
        'steel',
      );
      crook(
        o,
        [
          [-0.186, 0.475, 0.073],
          [-0.137, 0.46, 0.092],
          [-0.043, 0.43, 0.095],
        ],
        [0.016, 0.011, 0.0001],
        deep,
        'cast',
      );
      for (let k = 0; k < 4; k++) {
        const a = -0.165 + 0.023 * k;
        crook(
          o,
          [
            [a, 0.461 - k * 0.006, 0.102],
            [a - 0.012, 0.504 - k * 0.012, 0.121],
          ],
          [0.009, 0.00028],
          salt,
          'shell',
          4,
        );
      }
      for (let j = 0; j < 3; j++) {
        const x = 0.052 + 0.042 * j;
        rivet(o, [x, 0.671 - 0.083 * j, 0.079], 0.014, gold);
      }
    });
}
const weathered = dye(0x49403a, 0x8e623c, 0.53);
export function long_sickle(o) {
  tube(o, -0.736, 1.689, 0.061, oak, 'wood', 0.059, 22, 9);
  collar(o, -0.675, 0.094, 0.206, tempered, brassWear, 'cast', 10);
  tube(o, -0.791, -0.72, 0.092, tempered, 'cast');
  binding(o, -0.114, 0.163, 0.069, weathered, 6, thread, false);
  for (const [y, a] of [
    [-0.225, -0.362],
    [0.641, 0.319],
  ]) {
    collar(o, y, 0.093, 0.103, bronze, gold, 'bronzed', 7);
    o.scope([0, y, 0], [0, 0, a - pi / 2], 1, () => {
      tube(o, 0.048, 0.374, 0.046, oak, 'wood');
      binding(o, 0.109, 0.346, 0.061, dye(0x3e2216, 0x936138, 0.43), 5, thread, false);
      collar(o, 0.366, 0.063, 0.042, bronze, gold);
      o.oval([0, 0.389, 0], [0.055, 0.016, 0.055], bronze, 'cast');
    });
  }
  const c = crescent(o, [-0.44, 0.263], 1.316, 0.318, 1.197, 2.753, damask, silver, pewter, 0.05, 0.271);
  o.poly(
    [
      [-0.136, 1.609],
      [-0.089, 1.677],
      [-0.046, 1.685],
      [0.084, 1.68],
      [0.151, 1.596],
      [0.121, 1.422],
      [0.095, 1.339],
      [0.021, 1.277],
      [-0.058, 1.325],
      [-0.105, 1.436],
    ],
    0.089,
    bronze,
    'cast',
    0,
    0.026,
  );
  collar(o, 1.264, 0.096, 0.087, bronze, gold);
  o.disc([0, 1.514, 0], 0.148, 0.201, bronze, 'bronzed');
  for (const side of sides)
    o.scope([0, 0, 0], straight, [1, 1, side], () => {
      for (let j = 0; j < 3; j++) {
        const t = 0.423 + 0.199 * j;
        const path = (u) => c.surface(0.099 + u * (0.246 + 0.023 * j), t, 0.005);
        edge(o, path, [0.018, 0.021, 0.013, 0.003], deep, 'cast', 23);
        edge(o, (u) => add(path(u), 0, 0, 0.01), [0.009, 0.015, 0.009, 0.001], blood, 'inlay', 23);
      }
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5;
        rivet(o, [sin(a) * 0.128, 1.514 + cos(a) * 0.128, 0.099], 0.019, polished);
      }
      for (const d of sides) {
        crook(
          o,
          [
            [0.027 * d, 1.29, 0.057],
            [0.053 * d, 1.348, 0.083],
            [0.139 * d, 1.42, 0.069],
            [0.158 * d, 1.548, 0.035],
            [0.101 * d, 1.646, 0.079],
          ],
          [0.021, 0.026, 0.017, 0.014, 0.007],
          weathered,
          'cast',
        );
        crook(
          o,
          [
            [0.029 * d, 1.301, 0.08],
            [0.067 * d, 1.359, 0.097],
            [0.135 * d, 1.425, 0.091],
          ],
          [0.005, 0.009, 0.003],
          gold,
          'keen',
        );
      }
      if (side === 1) {
        cabochon(o, [0, 1.514, 0.101], 0.108, 0x99160b, false, brassWear);
        o.pin([0.009, 1.524, 0.145], 0.029, 0xe9560c, 'light');
      } else {
        o.disc([0, 1.514, 0.107], 0.094, 0.026, weathered, 'cast', across, 12);
        o.ring([0, 1.514, 0.119], 0.089, 0.007, gold, 'bronzed');
        star(o, [0, 1.514, 0.123], 0.081, polished, 8, 0.237, 0.007);
      }
    });
}

export function double_sickle(o) {
  tube(o, -0.314, 0.33, 0.071, tar, 'rawhide');
  twirl(o, -0.281, 0.298, 0.057, 1.48, 0.043, leather, 'rawhide', 0.3);
  twirl(o, -0.281, 0.298, 0.055, 1.48, 0.043, bronze, 'bronzed', pi + 0.3);
  for (const j of [-1, 1]) twirl(o, -0.28, 0.298, 0.095, 1.48, 0.0037, gold, 'keen', pi + 0.3 + 0.271 * j);
  for (const y of [-0.314, 0.316]) collar(o, y, 0.118, 0.071, bronze, gold);
  o.oval([0, -0.357, 0], [0.106, 0.047, 0.106], brassWear, 'bronzed');
  // Opposed half moons offset by a half turn about the mounting boss.
  for (const s of sides)
    o.scope([0, 0.543, 0], [0, 0, s < 0 ? pi : 0], 1, () => {
      crescent(
        o,
        [0.196, 0.309],
        0.309,
        0.16,
        -pi * 0.5,
        s > 0 ? 2.248 : 1.302,
        s > 0 ? pewter : damask,
        s > 0 ? silver : tempered,
        brassWear,
        0.036,
        0.176,
      );
      o.scope([0.218, 0.016, 0], [0, 0, 0.238], 1, () => {
        o.box([0, 0, 0], [0.093, 0.201, 0.119], bronze, 'bronzed', 0.017);
        for (const d of sides)
          for (const z of sides) o.scope([0, 0.045 * d, 0.063 * z], [0, z < 0 ? pi : 0, 0], 1, () => rivet(o, [0, 0, 0], 0.018, polished));
      });
    });
  o.oval([0, 0.511, 0], [0.186, 0.204, 0.118], bronze, 'bronzed', straight, 23);
  for (const s of sides)
    o.scope([0, 0.548, 0], straight, [1, 1, s], () => {
      const coil = (t, d = 0, k = 0) => {
        const a = 0.43 + t * tau * 1.628,
          r = 0.013 + 0.144 * t ** 1.607 + d;
        return [sin(a) * r, cos(a) * r, 0.125 - 0.044 * t + k];
      };
      edge(
        o,
        (t) => coil(t),
        (t) => 0.016 + 0.073 * t * t,
        brassWear,
        'bronzed',
        47,
      );
      for (let i = 0; i < 23; i++) {
        const t = 0.29 + i * 0.032,
          r = 0.016 + 0.074 * t * t;
        for (const d of [0, 0.011])
          edge(o, (v) => coil(t + 0.014 * sin(pi * v) + d, r * cos(pi * v), r * sin(pi * v)), 0.0036, d ? gold : deep, 'bronzed', 9);
      }
    });
}
export function chain_sickle(o) {
  tube(o, -0.279, 0.528, 0.087, dye(0x2c5142, 0x9eb397, 0.35), 'rawhide');
  for (let j = 0; j < 26; j++)
    for (let i = 0; i < 19; i++) {
      const a = ((i + 0.5 * (j % 2)) * tau) / 19,
        y = -0.244 + j * 0.0283;
      o.oval([0.086 * sin(a), y, 0.086 * cos(a)], [0.011, 0.012, 0.004], i % 3 ? 0x56624f : 0x224436, 'inlay', [0, a, 0], 6);
    }
  crossLace(o, -0.26, 0.493, 0.092, salt, brassWear, 1.992, 0.012);
  for (const y of [-0.302, 0.513]) collar(o, y, 0.119, 0.138, tempered, pewter, 'steel', 8);
  o.lathe(
    [
      [-0.587, 0.006],
      [-0.458, 0.06],
      [-0.407, 0.101],
      [-0.364, 0.098],
      [-0.338, 0.073],
    ],
    brassWear,
    'bronzed',
    11,
  );
  hoop(o, -0.379, 0.097, 0.007, polished);
  o.ring([0, 0.587, 0], 0.054, 0.021, tempered, 'steel', [0, 1.537, 0], 20);
  chain(
    o,
    [
      [0, 0.635],
      [-0.066, 0.759],
      [-0.204, 0.809],
      [-0.359, 0.796],
      [-0.496, 0.742],
      [-0.626, 0.652],
      [-0.722, 0.529],
    ],
    0.026,
    weathered,
    () => {
      o.ring([0, -0.026, 0], 0.059, 0.023, tempered, 'steel', [0, 1.582, 0], 18);
      const c = crescent(o, [0.191, -0.476], 0.414, 0.208, 1.932, 4.833, damask, silver, pewter, 0.047, 0.454);
      for (let i = 0; i < 4; i++) {
        const t = 0.09 + 0.126 * i,
          a = c.angle(t);
        o.scope(c.path(t, 0.91), [0, 0, a - pi / 2], 1, () => {
          blade(
            o,
            [
              [-0.026, -0.094, 0.064, 0, 0.032],
              [0.024, -0.058, 0.031, -0.013, 0.024],
              [0.073, -0.057, -0.023, -0.036, 0.017],
              [0.105, -0.082, -0.079, -0.081, 0.001],
            ],
            { field: tempered, edge: pewter, fuller: false, bevel: 0.3, samples: 9 },
          );
        });
      }
      const p = c.path(0.119, 0.494);
      o.disc(p, 0.109, 0.105, weathered, 'cast', across, 10);
      for (const s of sides)
        o.scope([0, 0, 0], straight, [1, 1, s], () => {
          cabochon(o, add(p, 0, 0, 0.063), 0.064, 0x206444, false, bronze);
          o.pin(add(p, -0.017, 0.009, 0.095), 0.009, pearl, 'shell');
        });
    },
  );
}
