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
  blade as forge,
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

import { splitBlade } from '../dye/knives.mjs';

function blade(o, grade, rows, options) {
  if (grade) splitBlade(o, grade, rows, options);
  else forge(o, rows, options);
}

const ivory = dye(0xe1c397, 0xffedd8, 0.71),
  chalk = 0xf4e9d6,
  navy = 0x234558;
const damascus = dye(0x201f24, 0x7a8088, 0.34),
  weather = dye(0x807565, 0xb0a490, 0.61);
export function short_knife(o, grade) {
  const rows = [
    [-0.362, 0.006, 0.008],
    [-0.348, 0.064, 0.042],
    [-0.291, 0.104, 0.073],
    [-0.216, 0.111, 0.081],
    [-0.133, 0.096, 0.072],
    [0.131, 0.078, 0.063],
    [0.213, 0.089, 0.07],
    [0.243, 0.08, 0.064],
    [0.261, 0.064, 0.053],
  ];
  fluted(o, rows, 4, ivory, 0.015, 'shell');
  blade(
    o,
    grade,
    [
      [0.232, -0.108, 0.113, 0.091, 0.029],
      [0.295, -0.124, 0.106, 0.093, 0.031],
      [0.634, -0.119, 0.111, 0.085, 0.026],
      [0.748, -0.097, 0.113, 0.084, 0.021],
      [0.832, -0.037, 0.112, 0.082, 0.018],
      [0.897, 0.041, 0.111, 0.097, 0.011],
      [0.948, 0.103, 0.11, 0.106, 0.002],
    ],
    {
      edge: silver,
      field: weather,
      ridge: tempered,
      fuller: false,
      back: true,
      bevel: 0.241,
      samples: 32,
      chips: [
        [0.644, 0.011, 0.006],
        [0.818, 0.004, 0.003],
      ],
    },
  );
  for (const z of sides)
    o.scope([0, 0, 0], straight, [1, 1, z], () => {
      rivet(o, [0, 0.105, 0.061], 0.029, brassWear);
      rivet(o, [0, -0.096, 0.067], 0.026, gold);
      o.disc([0, -0.274, 0.075], 0.029, 0.016, deep, 'rawhide');
      o.ring([0, -0.274, 0.082], 0.034, 0.006, bronze, 'bronzed', straight, 16);
      for (let j = 0; j < 3; j++) {
        const k = j % 2 ? -0.029 : 0.016;
        for (const s of sides) {
          const sign = 1 - j * 0.146;
          crook(
            o,
            [
              [k, 0.566 - j * 0.108, 0.026],
              [k + s * 0.027 * sign, 0.538 - j * 0.108, 0.028],
              [k + s * 0.048 * sign, 0.533 - j * 0.108 - 0.012 * s, 0.027],
              [k + s * 0.073 * sign, 0.518 - j * 0.108 - 0.012 * s, 0.024],
            ],
            [0.007, 0.005, 0.001],
            gun,
            'cast',
            8,
          );
        }
        crook(
          o,
          [
            [k - 0.013, 0.559 - j * 0.108, 0.028],
            [k + 0.012, 0.575 - j * 0.108, 0.026],
          ],
          [0.005, 0.0004],
          lead,
          'steel',
          4,
        );
      }
      for (let i = 0; i < 4; i++) {
        const path = (t) => {
          const y = -0.204 + i * 0.015 + 0.016 * sin(t * 7 + i * 0.154),
            [r, d] = profile(rows, y);
          return [r * sin(2.7 * t - 1.35), y, 0.001 + d * cos(2.7 * t - 1.35)];
        };
        edge(o, path, [0.001, 0.0027, 0.001, 0.002, 0.0002], navy, 'steel', 14);
      }
    });
  const loop = [
    [0, -0.273, 0.051],
    [0.015, -0.323, 0.097],
    [0.024, -0.405, 0.032],
    [0.081, -0.557, 0.002],
    [0.073, -0.647, 0],
    [0.023, -0.688, -0.004],
    [-0.029, -0.669, -0.012],
    [-0.048, -0.576, -0.019],
    [0.011, -0.401, -0.034],
    [0, -0.329, -0.094],
    [0, -0.271, -0.06],
  ];
  crook(o, loop, 0.014, leather, 'rawhide', 43, 7);
  for (let j = 0; j < 3; j++)
    o.ring([0.012, -0.394 - 0.011 * j, 0], 0.039, 0.009, tar, 'rawhide', [1.71, -0.071, 0.08], 17);
}
export function dagger(o, grade) {
  const rows = [
    [0.291, -0.089, 0.089, 0, 0.041],
    [0.356, -0.134, 0.134, 0, 0.056],
    [0.463, -0.107, 0.107, 0, 0.051],
    [0.703, -0.09, 0.09, 0, 0.047],
    [0.917, -0.069, 0.069, 0, 0.043],
    [1.118, -0.047, 0.047, 0, 0.031],
    [1.39, -0.001, 0.001, 0, 0.001],
  ];
  blade(o, grade, rows, {
    field: damascus,
    edge: silver,
    ridge: pewter,
    gutter: 0x11161b,
    bevel: 0.097,
    hollow: 0.744,
    samples: 35,
  });
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      for (const d of sides) {
        // The fork on the right opens first. A beaten vein must never span a cut.
        if (grade === 4 || (grade >= 2 && d < 0)) continue;
        // Thin beaten silver tendrils follow each plane of the fuller.
        for (let j = 0; j < 2; j++) {
          const path = (t) => {
            const y = 0.365 + 0.616 * t + 0.117 * j;
            const [l, , , h] = profile(rows, y);
            const v = (0.8 - 0.704 * t) * (0.81 + 0.19 * sin(t * 23 + j * 3));
            return [v * l * d, y, h * (0.895 - 0.517 * v) + 0.0015];
          };
          edge(o, path, [0.001, 0.004, 0.003, 0.002, 0.0004], j ? pewter : silver, 'keen', 27);
        }
      }
    });
  tube(o, -0.189, 0.307, 0.061, tar, 'rawhide');
  twirl(o, -0.194, 0.276, 0.06, 10.41, 0.023, 0x15181e, 'rawhide');
  crossLace(o, -0.185, 0.251, 0.081, 0x392f29, 0x998f80, 1.31, 0.006);
  for (const y of [-0.186, 0.233]) collar(o, y, 0.091, 0.053, tempered, silver, 'steel', 13);
  crook(
    o,
    [
      [0, -0.176, 0],
      [0, -0.255, 0],
      [-0.059, -0.298, 0],
      [-0.089, -0.367, 0],
      [-0.031, -0.435, 0],
      [0.057, -0.425, 0],
      [0.077, -0.375, 0],
      [0.043, -0.359, 0],
    ],
    [0.064, 0.057, 0.052, 0.042, 0.029, 0.021, 0.008, 0.0002],
    pewter,
    'steel',
    31,
    13,
  );
  // Ribbed bat-ray guard. The thin webs are pinched inwards between the radial bones.
  for (const s of sides)
    o.scope([0, 0.333, 0], straight, [s, 1, 1], () => {
      // Map each membrane between a curled shoulder and a scalloped leading edge.
      const sail = (u, v, d = 0) => {
        const a = 0.17 + u * 1.29;
        const h = 0.124 - 0.033 * Math.abs(sin(3 * pi * u));
        const low = [0.103 + 0.324 * sin(a), -0.021 - 0.123 * cos(a)];
        const high = [0.108 + 0.324 * sin(a), -0.021 - 0.123 * cos(a) + h];
        const span = (0.94 + 0.08 * cos(3 * pi * u)) * (1 - 0.99 * u ** 7);
        return [
          lerp(low[0], high[0], v),
          lerp(low[1], high[1], v * span) + 0.154 * u ** 2,
          0.015 * (1 - u) + 0.018 * sin(v * pi) + d,
        ];
      };
      for (const z of sides)
        o.scope([0, 0, 0], straight, [1, 1, z], () => {
          o.patch(30, 6, (u, v) => sail(u, v), pewter, 'steel');
          for (const t of [0, 1]) edge(o, (u) => sail(u, t, 0.001), [0.012, 0.007, 0.005, 0.001], silver, 'keen', 28);
          for (let i = 0; i < 9; i++) {
            const j = i / 9;
            edge(o, (t) => sail(j, t, 0.002), i % 3 === 0 ? 0.005 : 0.0021, i % 3 ? tempered : silver, 'steel', 8);
          }
          crook(
            o,
            [
              [0.103, 0.028, 0.033],
              [0.155, -0.002, 0.025],
              [0.199, -0.092, 0.021],
              [0.144, -0.157, 0.022],
              [0.098, -0.148, 0.034],
              [0.104, -0.112, 0.042],
            ],
            [0.024, 0.023, 0.015, 0.012, 0.008, 0.0002],
            pewter,
            'steel',
            20,
          );
        });
    });
  for (const v of sides)
    o.scope([0, 0.333, 0], straight, [v, 1, 1], () => {
      crook(
        o,
        [
          [0.072, 0.012, 0],
          [0.123, 0.012, 0],
          [0.16, -0.032, 0],
          [0.205, -0.079, 0],
        ],
        [0.049, 0.031, 0.018, 0.006],
        pewter,
        'bronzed',
      );
    });
  o.poly(
    [
      [0, 0.502],
      [-0.069, 0.417],
      [-0.169, 0.359],
      [-0.099, 0.298],
      [-0.037, 0.203],
      [0.055, 0.215],
      [0.109, 0.298],
      [0.169, 0.359],
      [0.069, 0.417],
    ],
    0.083,
    lead,
    'steel',
    0,
    0.016,
  );
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      star(o, [0, 0.334, 0.063], 0.163, silver, 8, 0, 0.016);
      cabochon(o, [0, 0.334, 0.084], 0.083, 0xac8bc9, false, polished);
      o.pin([-0.018, 0.354, 0.126], 0.014, pearl, 'shell');
    });
}

/** Narrow pierced heel of the boning knife, with full-depth tang between the two scales. */
export function boning_knife(o, grade) {
  const ruby = dye(0x321316, 0x811925, 0.584);
  const rows = [
    [-0.341, 0.069, 0.057, 0],
    [-0.297, 0.091, 0.067, -0.006],
    [-0.231, 0.092, 0.071, 0],
    [-0.162, 0.08, 0.067, -0.003],
    [-0.094, 0.091, 0.077, 0.004],
    [-0.022, 0.071, 0.061, 0.006],
    [0.069, 0.086, 0.069, 0],
    [0.154, 0.071, 0.063, 0.01],
    [0.221, 0.084, 0.068, 0.012],
    [0.242, 0.096, 0.064, 0.005],
  ];
  const grip = (t, a, d = 0) => {
    const y = lerp(-0.341, 0.242, t),
      [r, h, x] = profile(rows, y);
    return [x + (r + d) * signPow(sin(a), 0.74), y, (h + d) * signPow(cos(a), 0.72)];
  };
  o.patch(28, 47, (u, t) => grip(t, tau * u), ruby, 'lacquer', false, true);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    edge(
      o,
      (t) => grip(t, a + 0.077 * cos(t * 17) + 0.105 * sin(t * 26 + i), 0.0004),
      [0.0002, 0.0027, 0.001, 0.0015, 0.0002],
      i % 3 ? 0x801a15 : 0xa13924,
      'lacquer',
      26,
    );
  }
  collar(o, -0.326, 0.099, 0.076, tempered, silver, 'steel', 12);
  o.oval([0, -0.363, 0], [0.087, 0.024, 0.065], pewter, 'steel', straight, 13);
  // A graded heel and the rest of the blade are forged in one piece.
  const slot = ellipse([0.006, 0.341], [0.031, 0.059], 22).slice(0, -1);
  if (!grade)
    o.poly(
      [
        [-0.107, 0.247],
        [-0.069, 0.219],
        [0.073, 0.22],
        [0.097, 0.236],
        [0.076, 0.471],
        [-0.053, 0.475],
      ],
      0.041,
      weather,
      'steel',
      0,
      0.006,
      [slot],
    );
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      for (const y of [-0.199, -0.059]) {
        star(o, [0, y, 0.071], 0.058, ivory, 8, pi / 4, 0.009);
        o.pin([0, y, 0.083], 0.014, bronze, 'bronzed');
      }
      if (grade) return;
      crook(
        o,
        [...slot, slot[0]].map((p) => [...p, 0.024]),
        0.006,
        silver,
        'keen',
        24,
      );
      crook(
        o,
        [
          [-0.098, 0.247, 0.023],
          [-0.074, 0.347, 0.026],
          [-0.052, 0.493, 0.02],
        ],
        0.0048,
        silver,
        'keen',
      );
    });
  blade(
    o,
    grade,
    [
      [0.434, -0.061, 0.084, 0.053, 0.026],
      [0.538, -0.039, 0.073, 0.047, 0.023],
      [0.704, -0.026, 0.079, 0.052, 0.019],
      [0.883, 0.027, 0.102, 0.077, 0.016],
      [1.022, 0.091, 0.132, 0.117, 0.008],
      [1.143, 0.167, 0.169, 0.168, 0.002],
    ],
    { edge: silver, field: pewter, gutter: lead, ridge: tempered, bevel: 0.43, hollow: 0.71, samples: 23, back: true },
  );
}
export function machete(o, grade) {
  const rows = [
    [0.215, -0.151, 0.157, 0.101, 0.031],
    [0.413, -0.163, 0.169, 0.101, 0.032],
    [0.73, -0.204, 0.219, 0.127, 0.032],
    [1.021, -0.218, 0.289, 0.161, 0.031],
    [1.258, -0.157, 0.312, 0.198, 0.029],
    [1.428, -0.053, 0.31, 0.23, 0.024],
    [1.583, 0.139, 0.326, 0.252, 0.017],
    [1.672, 0.302, 0.335, 0.321, 0.006],
    [1.689, 0.336, 0.337, 0.336, 0.0008],
  ];
  const steel = dye(0x34495a, 0x9a8871, 0.162);
  blade(o, grade, rows, {
    field: steel,
    ridge: weather,
    edge: silver,
    bevel: 0.095,
    back: true,
    fuller: false,
    samples: 107,
    chips: [
      [0.854, 0.025, -0.024],
      [0.942, 0.016, 0.019],
      [1.273, 0.026, 0.025],
      [1.305, 0.011, 0.015],
      [1.402, 0.026, 0.022],
      [1.525, 0.015, 0.019],
    ],
  });
  const handle = (a, t, d = 0) => {
    const f = sin(t * pi) ** 2;
    return [sin(a) * (0.082 + 0.011 * f + d), -0.249 + 0.51 * t, cos(a) * (0.057 + 0.011 * f + d)];
  };
  o.patch(24, 22, (u, v) => handle(tau * u, v), dye(0x924521, 0xae704c, 0.247), 'wood', false, true);
  for (const s of sides)
    for (let j = 0; j < 14; j++) {
      edge(o, (t) => handle(s * t * 6.71 + (j * tau) / 14, t, 0.0004), 0.0019, tar, 'wood', 19);
    }
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      for (const y of [-0.103, 0.105]) rivet(o, [0, y, 0.064], 0.025, brassWear);
      const radius = 0.086,
        axis = 0.467;
      const front = (x, y, d = 0) => {
        const [a, b, q, h] = profile(rows, y);
        return [x, y, h * (1 - 0.592 * Math.abs((x - q) / ((x < q ? a : b) - q))) + d];
      };
      o.disc([0, axis, 0.021], radius, 0.017, damascus, 'steel');
      o.ring([0, axis, 0.03], radius, 0.009, gold, 'bronzed');
      for (let i = 0; i < 26; i++) {
        const a = (tau * i) / 26;
        edge(
          o,
          (t) => {
            const r = radius + t * (0.044 + 0.028 * rand(i * 12));
            return front(sin(a) * r, axis + cos(a) * r, 0.004);
          },
          [0.007, 0.004, 0.0002],
          gold,
          'bronzed',
          5,
        );
      }
      for (let j = -2; j <= 2; j++) {
        if (grade === 4 || (grade >= 2 && j >= 0)) continue;
        const length = [0.39, 0.665, 1.013, 0.795, 0.526][j + 2];
        edge(
          o,
          (t) => {
            const y = axis + 0.078 + t * length,
              x =
                0.026 * j +
                t * 0.046 * j +
                t * t * (j === 2 ? 0.114 : j === 1 ? 0.167 : j === 0 ? 0.222 : j === -1 ? 0.064 : 0);
            return front(x, y, 0.0031);
          },
          [0.007, 0.005, 0.0028, 0.0002],
          gold,
          'keen',
          19,
        );
      }
    });
  // Hammered brass D guard extends beyond the four closing fingers.
  for (const y of [-0.25, 0.251]) o.box([-0.03, y, 0], [0.324, 0.058, 0.153], brassWear, 'bronzed', 0.019);
  crook(
    o,
    [
      [-0.065, -0.247, 0],
      [-0.259, -0.232, 0],
      [-0.322, -0.138, 0],
      [-0.327, 0.11, 0],
      [-0.276, 0.22, 0],
      [-0.134, 0.254, 0],
    ],
    [0.033, 0.028, 0.023, 0.025, 0.032, 0.043],
    brassWear,
    'bronzed',
    24,
    10,
  );
  crook(
    o,
    [
      [0, -0.248, 0],
      [-0.01, -0.305, 0],
      [-0.078, -0.327, 0],
      [-0.103, -0.306, 0],
    ],
    [0.037, 0.022, 0.019, 0.009],
    gold,
    'bronzed',
  );
}

export function sabre(o, grade) {
  const rows = [
    [0.191, -0.095, 0.093, 0, 0.034],
    [0.44, -0.103, 0.09, 0, 0.031],
    [0.69, -0.098, 0.082, -0.005, 0.031],
    [1.011, -0.069, 0.096, 0.036, 0.027],
    [1.236, -0.021, 0.137, 0.068, 0.026],
    [1.51, 0.085, 0.212, 0.148, 0.019],
    [1.711, 0.231, 0.313, 0.282, 0.013],
    [1.881, 0.416, 0.42, 0.418, 0.002],
  ];
  blade(o, grade, rows, {
    field: dye(0x243959, 0xaea070, 0.36),
    edge: silver,
    ridge: polished,
    gutter: oil,
    bevel: 0.403,
    hollow: 0.738,
    samples: 46,
  });
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      const ray = (u, y, d = 0) => {
        const [a, b, q, h] = profile(rows, y),
          x = u < 0 ? lerp(q, a, -u) : lerp(q, b, u);
        return [x, y, h * (0.94 - 0.79 * Math.abs(u)) + d];
      };
      for (const t of [-0.527, 0.532])
        edge(
          o,
          (u) => ray(t, 0.264 + u * (grade >= 2 ? 0.233 : 1.523), 0.003),
          [0.005, 0.003, 0.004, 0.001],
          gold,
          'bronzed',
          37,
        );
      for (let j = 0; j < (grade >= 2 ? 1 : 4); j++) {
        const a = 0.34 + j * 0.151;
        edge(
          o,
          (t) => ray(0.416 * sin(t * 6.438) * (0.838 - 0.561 * t), a + 0.186 * t, 0.007),
          [0.002, 0.014, 0.009, 0.0004],
          gold,
          'bronzed',
          17,
        );
      }
    });
  fluted(
    o,
    [
      [-0.269, 0.062],
      [-0.194, 0.074],
      [0.056, 0.084],
      [0.23, 0.067],
    ],
    8,
    ivory,
    0.037,
    'shell',
  );
  twirl(o, -0.26, 0.226, 0.078, 3.977, 0.0066, brassWear, 'bronzed');
  twirl(o, -0.233, 0.228, 0.076, 3.75, 0.0032, gold, 'keen', 0.071);
  for (const y of [-0.253, 0.218]) collar(o, y, 0.094, 0.067, brassWear, gold);
  o.scope([0, -0.261, 0], [0, 0, pi], 1, () => {
    o.oval([0, 0.088, 0], [0.145, 0.081, 0.067], bronze, 'bronzed');
    for (const s of sides)
      o.scope([0, 0, 0], straight, [1, 1, s], () => shell(o, [0, 0.004, 0.044], 0.128, brassWear, gold));
  });
  crook(
    o,
    [
      [0.241, 0.263, 0.003],
      [0.213, 0.299, 0],
      [0.107, 0.264, 0],
      [-0.099, 0.248, 0],
      [-0.233, 0.228, 0],
      [-0.361, 0.176, 0],
      [-0.407, 0.039, 0],
      [-0.312, -0.082, 0],
    ],
    [0.011, 0.018, 0.023, 0.046, 0.037, 0.019, 0.012, 0.002],
    brassWear,
    'bronzed',
    35,
    9,
  );
  o.oval([0.238, 0.259, 0], [0.026, 0.024, 0.024], gold, 'bronzed');
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      crook(
        o,
        [
          [-0.079, 0.248, 0.018],
          [-0.176, 0.166, 0.052],
          [-0.211, 0.203, 0.056],
          [-0.178, 0.235, 0.058],
          [-0.14, 0.201, 0.055],
        ],
        0.009,
        gold,
        'keen',
      );
      crook(
        o,
        [
          [-0.267, 0.193, 0.031],
          [-0.347, 0.104, 0.03],
          [-0.306, 0.056, 0.02],
          [-0.278, 0.108, 0.012],
        ],
        [0.021, 0.016, 0.013, 0.0005],
        gold,
        'bronzed',
      );
      crook(
        o,
        [
          [-0.398, 0.081, 0.01],
          [-0.356, 0.021, 0.027],
          [-0.318, 0.013, 0.031],
          [-0.314, 0.054, 0.031],
        ],
        [0.002, 0.018, 0.011, 0.0004],
        polished,
        'bronzed',
      );
    });
  // Seahorse hilt. Its curled tail forms the inner knuckle bow.
  const neck = [
    [-0.113, 0.257, 0],
    [-0.266, 0.194, 0],
    [-0.289, 0.079, 0],
    [-0.231, -0.027, 0],
    [-0.175, -0.113, 0],
    [-0.197, -0.186, 0],
    [-0.263, -0.212, 0],
  ];
  crook(o, neck, [0.021, 0.027, 0.035, 0.052, 0.06, 0.059, 0.041], brassWear, 'bronzed', 32, 13);
  for (let j = 0; j < 9; j++) {
    const v = j / 8,
      x = -0.284 + 0.11 * (v * v * (3 - 2 * v)),
      y = 0.136 - 0.29 * v,
      r = 0.033 + 0.024 * v;
    crook(
      o,
      [
        [x - r * 0.8, y - 0.026, 0.021],
        [x, y, r],
        [x + r * 0.91, y + 0.017, 0.024],
      ],
      [0.006, 0.009, 0.004],
      polished,
      'keen',
      6,
    );
  }
  o.oval([-0.255, -0.203, 0], [0.083, 0.062, 0.062], brassWear, 'bronzed');
  crook(
    o,
    [
      [-0.276, -0.181, 0],
      [-0.316, -0.145, 0],
      [-0.389, -0.108, 0],
    ],
    [0.044, 0.022, 0.016],
    gold,
    'bronzed',
  );
  o.oval([-0.386, -0.109, 0], [0.017, 0.024, 0.025], polished, 'bronzed');
  for (let i = 0; i < 6; i++) {
    const a = i * 0.475;
    crook(
      o,
      [
        [-0.249 + 0.062 * sin(a), -0.206 - 0.043 * cos(a), 0],
        [-0.244 + 0.091 * sin(a), -0.211 - 0.069 * cos(a), 0],
        [-0.223 + 0.094 * sin(a), -0.216 - 0.091 * cos(a), 0],
      ],
      [0.02, 0.017, 0.001],
      gold,
      'bronzed',
      8,
    );
  }
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      cabochon(o, [-0.283, -0.199, 0.058], 0.023, 0x107858, false, polished);
      o.pin([-0.287, -0.193, 0.069], 0.006, pearl, 'light');
    });
}
