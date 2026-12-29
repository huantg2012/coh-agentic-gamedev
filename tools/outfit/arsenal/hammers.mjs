import { splitBlock, splitClaws, splitBarrel, splitBrow } from '../dye/hammers.mjs';
import { anchorHammer } from '../dye/anchor-hammer.mjs';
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
const ironSkin = dye(0x2b2829, 0x8a6e51, 0.28),
  ash = dye(0xdaa978, 0x8d5b2f, 0.41),
  saltSteel = dye(0xbeb2a4, 0x503c2b, 0.521);
function chipped(o, p, extents, r, grade) {
  const [x, y, z] = extents.map((x) => x / 2);
  const contour = [
    [-x + r, -y],
    [x - r, -y],
    [x, -y + r],
    [x, y - r],
    [x - r, y],
    [-x + r, y],
    [-x, y - r],
    [-x, -y + r],
  ];
  if (grade) splitBlock(o, grade, ironSkin);
  o.scope(p, straight, 1, () => {
    // Forged square face and uneven bright hammer marks at the perimeter.
    if (!grade) o.poly(contour, z * 2, ironSkin, 'cast', 0, r * 0.383);
    for (const s of sides)
      o.scope([0, 0, 0], straight, [1, 1, s], () => {
        if (!grade)
          for (let i = 0; i < contour.length; i++) {
            const [ax, ay] = contour[i],
              [bx, by] = contour[(i + 1) % contour.length];
            const n = Math.max(4, Math.floor(Math.hypot(ax - bx, ay - by) / 0.014));
            o.patch(
              n,
              2,
              (u, t, j) => {
                const f = 0.988 - 0.043 * rand(i * 86 + j * 188 + s) - (j % 13 === 2 ? 0.051 : 0);
                const w = lerp(f, 1.011, t);
                return [lerp(ax, bx, u) * w, lerp(ay, by, u) * w, z + r * (0.413 - 0.217 * t)];
              },
              saltSteel,
              'steel',
            );
          }
        for (let i = 0; i < 35; i++) {
          const a = i % 4 === 0 ? x * 0.91 * (i % 8 === 0 ? 1 : -1) : x * (rand(18 * i) - 0.5) * 1.81;
          const b = i % 4 === 0 ? y * (rand(i * 16) - 0.5) * 1.68 : y * (0.756 + 0.193 * rand(i)) * (i % 2 ? 1 : -1);
          if (grade && (Math.abs(a) > 0.336 || Math.abs(b) > 0.176 || (grade >= 2 && (grade === 4 ? Math.abs(a) : -a) > 0.105)))
            continue;
          const h = 0.002 + 0.006 * rand(117 * i);
          crook(
            o,
            [
              [a, b, z + r * 0.393],
              [a + h * 0.66, b + h * 2.1, z + r * 0.391],
            ],
            [h, h * 0.2],
            i % 5 ? lead : pewter,
            'steel',
            2,
            4,
          );
        }
      });
    for (const s of sides)
      o.scope([s * (x + r * 0.382), 0, 0], [0, pi * 0.5 * s, 0], 1, () => {
        o.poly(
          [
            [-z + 0.022, -y],
            [z - 0.022, -y],
            [z, -y + 0.025],
            [z, y - 0.025],
            [z - 0.023, y],
            [-z + 0.017, y],
            [-z, y - 0.026],
            [-z, -y + 0.026],
          ],
          0.007,
          saltSteel,
          'steel',
          0,
          0.006,
        );
        for (let i = 0; i < 39; i++) {
          const a = rand(i * 213) * 1.72 - 0.86,
            b = rand(i * 183) * 1.72 - 0.86;
          crook(
            o,
            [
              [a * z, b * y, 0.01],
              [a * z + 0.013, b * y + 0.021, 0.01],
            ],
            [rand(i * 61) * 0.006, 0.0002],
            i % 4 ? tempered : silver,
            'steel',
            2,
            4,
          );
        }
      });
  });
}
function anchor(o, grade) {
  for (const s of sides) {
    for (let j = 0; j < 15; j++) {
      const a = -1.129 + (2.19 * j) / 14,
        r = (j % 2 ? 0.203 : 0.271) * (1 - 0.15 * cos(5 * a));
      const torn = grade === 4 || (s < 0 && (grade === 3 || (grade === 2 && a > 0)));
      const ray = torn ? 0.084 + 0.014 * cos(7 * a) : Math.min(0.127 / Math.max(0.001, Math.abs(sin(a))), r);
      crook(
        o,
        [
          [s * 0.062 * cos(a), 0.074 * sin(a), 0],
          [s * ray * cos(a), ray * sin(a), 0],
        ],
        [0.0037, 0.00065],
        j % 2 ? brassWear : gold,
        'bronzed',
        3,
        4,
      );
    }
    crook(
      o,
      [
        [0, -0.106, 0.021],
        [s * 0.07, -0.071, 0.021],
        [s * 0.098, -0.019, 0.022],
      ],
      [0.016, 0.012, 0.004],
      gold,
      'keen',
      11,
    );
    o.poly(
      [
        [0.077 * s, -0.051],
        [0.098 * s, -0.005],
        [0.112 * s, -0.068],
      ],
      0.008,
      gold,
      'bronzed',
      0.021,
      0.002,
    );
  }
  o.ring([0, 0.098, 0.027], 0.023, 0.008, gold, 'bronzed', straight, 16);
  crook(
    o,
    [
      [0, 0.077, 0.024],
      [0, -0.114, 0.021],
    ],
    [0.008, 0.014],
    gold,
    'keen',
    5,
    7,
  );
  o.box([0, 0.049, 0.022], [0.125, 0.016, 0.021], gold, 'bronzed', 0.006);
  for (const s of sides) o.pin([0.064 * s, 0.049, 0.025], 0.013, polished);
}
function thong(o, p, h, w, c = tar) {
  const path = (t) => [
    p[0] + 0.068 * t + 0.335 * h * sin(t * pi) ** 2 + w * sin(t * tau),
    p[1] - h * sin(t * pi) ** 1.57,
    p[2] + w * cos(t * pi),
  ];
  edge(o, path, 0.012, c, 'rawhide', 36);
  for (let i = 0; i < 2; i++)
    edge(
      o,
      (t) =>
        add(path(t), 0.009 * sin(tau * 23 * t + i * pi), 0.006 * cos(tau * 23 * t + i * pi), 0.009 * cos(tau * 23 * t + i * pi)),
      0.0043,
      leather,
      'twine',
      122,
    );
  for (let i = 0; i < 3; i++) o.ring(add(p, 0.019, 0.013 - i * 0.016, 0), 0.037, 0.012, c, 'rawhide', [1.47, 0.41, -0.27], 16);
}
export function iron_hammer(o, grade, artStudy) {
  if (artStudy && grade) return anchorHammer(o, grade);
  fluted(
    o,
    [
      [-0.397, 0.003],
      [-0.392, 0.078],
      [-0.362, 0.091],
      [-0.116, 0.074],
      [0.252, 0.072],
      [0.524, 0.093],
      [0.603, 0.113],
      [1.06, 0.092],
      [1.097, 0.063],
    ],
    6,
    ash,
    0.036,
    'wood',
    true,
  );
  for (let j = 0; j < 20; j++) {
    const a = j * 2.371,
      y = 0.299 + 0.341 * rand(89 * j);
    edge(
      o,
      (t) => [
        (0.083 + (y - 0.29) * 0.039) * sin(a + t * 0.864),
        y + 0.004 * sin(t * 7),
        (0.083 + (y - 0.29) * 0.039) * cos(a + t * 0.864),
      ],
      [0.002, 0.0055, 0.001],
      j % 3 ? 0x784424 : salt,
      'wood',
      7,
    );
  }
  binding(o, -0.274, 0.257, 0.084, blood, 7, salt, false);
  for (let i = 0; i < 9; i++)
    for (const s of sides) {
      const y = -0.265 + 0.057 * i;
      crook(
        o,
        [
          [s * 0.018, y, 0.088],
          [0, y + 0.017, 0.092 + 0.002 * s],
          [-s * 0.019, y + 0.038, 0.088],
        ],
        0.0038,
        salt,
        'twine',
        5,
        5,
      );
    }
  thong(o, [0.074, 0.233, 0], 0.477, 0.053);
  collar(o, 0.594, 0.113, 0.154, tempered, silver, 'steel', 7);
  for (const s of sides)
    o.scope([s * 0.137, 0.617, 0], [0, 0, (-s * pi) / 2], 1, () => {
      o.lathe(
        [
          [-0.066, 0.114],
          [0, 0.132],
          [0.036, 0.117],
          [0.052, 0.084],
          [0.059, 0.006],
        ],
        bronze,
        'bronzed',
        20,
        0.754,
      );
      hoop(o, 0.017, 0.123, 0.009, polished);
      o.disc([0, 0.06, 0], 0.052, 0.021, tempered, 'steel', straight, 7);
    });
  chipped(o, [0, 0.874, 0], [0.793, 0.386, 0.339], 0.044, grade);
  o.scope([0, 0.877, 0.19], straight, 1.153, () => anchor(o, grade));
  tube(o, 1.069, 1.116, 0.105, tempered, 'steel', 0.088, 8);
  o.disc([0, 1.117, 0], 0.059, 0.017, ash, 'wood', straight, 8);
}
export function mallet(o, grade) {
  const burl = dye(0x64351f, 0x936338, 0.419);
  fluted(
    o,
    [
      [-0.301, 0.086],
      [-0.214, 0.089],
      [0.097, 0.065],
      [0.431, 0.079],
      [0.586, 0.097],
      [0.872, 0.128],
    ],
    9,
    burl,
    0.059,
  );
  o.oval([0, -0.361, 0], [0.093, 0.045, 0.093], brassWear, 'bronzed');
  tube(o, -0.356, -0.274, 0.105, salt, 'shell', 0.112);
  hoop(o, -0.274, 0.099, 0.025, gold);
  twirl(o, -0.232, 0.149, 0.079, 9, 0.021, dye(0x40241a, 0x996638, 0.49));
  o.scope([0, 0.391, 0.084], straight, 0.52, () => nautilus(o, pearl, 0x875426));
  const honey = dye(0xba7838, 0xffd57c, 0.37);
  if (grade) splitBarrel(o, grade, honey);
  o.scope([0, 0.899, 0], toRight, 1, () => {
    if (!grade)
      o.lathe(
        [
          [-0.483, 0.014],
          [-0.482, 0.214],
          [-0.465, 0.246],
          [-0.443, 0.26],
          [-0.267, 0.263],
          [0, 0.268],
          [0.298, 0.263],
          [0.432, 0.26],
          [0.467, 0.245],
          [0.482, 0.214],
          [0.482, 0.004],
        ],
        honey,
        'wood',
        37,
        1,
        ([x, y, z], a, t) => {
          const f = 0.997 + 0.007 * sin(18 * a);
          return [x * f, y, z * f];
        },
      );
    for (let j = 0; j < 28; j++) {
      const a = (j * tau) / 28;
      if (grade) {
        // Never carry the straight incisions across a lifted stave.
        const cuts =
          grade === 4
            ? [
                [-0.437, -0.363],
                [0.363, 0.437],
              ]
            : [
                [-0.437, 0.02],
                [grade === 1 ? 0.121 : 0.363, 0.437],
              ];
        for (const [start, end] of cuts) {
          edge(
            o,
            (t) => {
              const x = lerp(start, end, t),
                r = 0.267 - (0.007 * Math.abs(x)) / 0.437;
              return [r * sin(a), x, r * cos(a)];
            },
            j % 3 ? 0.0024 : 0.0039,
            0x653615,
            'wood',
            5,
          );
        }
        continue;
      }
      edge(
        o,
        (t) => {
          const w = 0.26 + 0.008 * sin(t * pi),
            v = a + 0.013 * sin(t * 9 + 4 * a);
          return [w * sin(v), -0.437 + t * 0.874, w * cos(v)];
        },
        j % 3 ? 0.0024 : 0.0045,
        0x653615,
        'wood',
        21,
      );
    }
    for (const s of sides)
      o.scope([0, 0.481 * s, 0], [(-s * pi) / 2, 0, 0], 1, () => {
        o.disc([0, 0, 0], 0.218, 0.008, ash, 'wood');
        for (let i = 0; i < 14; i++) {
          edge(
            o,
            (t) => {
              const a = tau * t,
                w = 0.013 + i * 0.015 + (0.005 * sin(3 * a) * i) / 14 + 0.003 * cos(7 * a) + 0.002 * cos(a * 17);
              return [w * sin(a), w * cos(a), 0.0047];
            },
            0.0014 + 0.0012 * rand(i),
            0x633614,
            'wood',
            32,
          );
        }
        for (let i = 0; i < 6; i++) {
          const a = i * 2.427 + 0.312,
            at = (b, w) => [sin(a + b) * w, cos(a + b) * w, 0.007];
          crook(o, [at(0, 0.221), at(0.037, 0.186), at(-0.019, 0.114 + rand(i) * 0.071)], [0.006, 0.003, 0.0002], tar, 'wood', 6);
        }
      });
    for (const y of [-0.334, 0, 0.334]) {
      const r = y ? 0.275 : 0.279;
      tube(o, y - 0.047, y + 0.047, r, ironSkin, 'cast', r, 32);
      for (const i of sides) hoop(o, y + 0.044 * i, r, 0.0042, pewter, 'steel', 32);
      for (let j = 0; j < 11; j++) {
        const a = (tau * j) / 11;
        o.scope([sin(a) * r, y, cos(a) * r], [0, a, 0], 1, () => {
          o.disc([0, 0, 0.001], 0.029, 0.009, deep, 'cast', across, 9);
          o.pin([0, 0, 0.009], 0.023, gold, 'bronzed');
        });
      }
    }
  });
}
function nautilus(o, c, e) {
  const spiral = (t, d = 0) => {
    const a = -1.71 + tau * t * 1.547,
      r = 0.012 + 0.139 * t * t + d;
    return [r * cos(a), r * sin(a), 0.069 * t];
  };
  o.disc([0, 0, 0], 0.152, 0.041, e, 'bronzed');
  edge(
    o,
    (t) => spiral(t),
    (t) => 0.014 + 0.072 * t * t,
    c,
    'shell',
    59,
  );
  for (let i = 3; i <= 19; i++) {
    const p = i / 19;
    edge(
      o,
      (t) => {
        const r = 0.014 + 0.072 * p * p;
        return add(spiral(p + 0.026 * sin(pi * t), r * (t * 2 - 1)), 0, 0, r * sin(t * pi) + 0.006);
      },
      0.0039,
      e,
      'bronzed',
      8,
    );
  }
}

export function claw_hammer(o, grade) {
  const fluke = dye(0x142439, 0x5f665f, 0.418);
  fluted(
    o,
    [
      [-0.326, 0.084],
      [-0.216, 0.077],
      [0.089, 0.096],
      [0.304, 0.085],
      [0.506, 0.073],
      [0.647, 0.091],
    ],
    14,
    fluke,
    0.183,
    'lacquer',
  );
  for (const y of [-0.14, 0.343])
    for (const s of sides) o.scope([0, y, 0.087 * s], [0, s < 0 ? pi : 0, 0], 1, () => rivet(o, [0, 0, 0], 0.024, gold));
  cabochon(o, [0, -0.37, 0], 0.09, 0x186b79, false, gold);
  o.oval([0, -0.37, 0], [0.081, 0.085, 0.077], 0x4ca5a5, 'resin');
  for (const y of [-0.275, 0.493]) {
    ivy(o, y - 0.062, y + 0.057, 0.113, tempered, silver, 5);
    for (const s of sides)
      for (let j = 0; j < 2; j++) {
        const d = 0.016 * j;
        crook(
          o,
          [
            [-0.111, y - 0.029 + d, 0.067 * s],
            [-0.064, y - 0.039 + d, 0.097 * s],
            [0.025, y + 0.023 + d, 0.114 * s],
            [0.069, y + 0.017 + d, 0.091 * s],
            [0.046, y + 0.003 + d, 0.107 * s],
          ],
          [0.001, 0.005, 0.012, 0.009, 0.001],
          silver,
          'keen',
          17,
        );
      }
  }
  const crown = [
    [-0.308, 0.672],
    [-0.242, 0.683],
    [-0.169, 0.657],
    [-0.111, 0.608],
    [-0.087, 0.512],
    [0.091, 0.512],
    [0.126, 0.649],
    [0.227, 0.777],
    [0.262, 0.847],
    [0.124, 0.922],
    [-0.067, 0.916],
    [-0.203, 0.844],
    [-0.301, 0.838],
  ];
  o.poly(crown, 0.169, fluke, 'steel', 0, 0.024);
  o.scope([-0.348, 0.754, 0], [0, 0, pi / 2], 1, () => {
    o.lathe(
      [
        [-0.073, 0.081],
        [-0.044, 0.105],
        [-0.039, 0.131],
        [0.039, 0.135],
        [0.057, 0.122],
        [0.061, 0.11],
        [0.061, 0.001],
      ],
      saltSteel,
      'steel',
      26,
    );
    hoop(o, 0.043, 0.13, 0.006, silver);
  });
  if (grade) splitClaws(o, grade, fluke);
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      // Split claws taper both in elevation and in plan. Keep daylight through the fork.
      const fork = (u, t, d = 0) => [
        0.142 + t * 0.451,
        0.798 + 0.144 * t - 0.328 * t * t + (0.104 - 0.084 * t) * cos(tau * u) + d,
        0.052 + 0.017 * t + (0.054 - 0.026 * t) * sin(tau * u),
      ];
      if (!grade) o.patch(16, 23, (u, v) => fork(u, v), fluke, 'steel', true, true);
      if (!grade)
        for (const u of [0.114, 0.263, 0.366])
          edge(o, (t) => fork(u, t, 0.001), [0.0035, 0.0045, 0.0035, 0.001], u === 0.263 ? saltSteel : silver, 'keen', 19);
      crook(
        o,
        [
          [0.572, 0.638, 0.067],
          [0.59, 0.614, 0.067],
          [0.613, 0.577, 0.071],
        ],
        [0.029, 0.021, 0.001],
        pewter,
        'steel',
        10,
      );
      crook(
        o,
        [
          [-0.301, 0.842, 0.062],
          [-0.18, 0.858, 0.105],
          [-0.05, 0.922, 0.094],
          [0.108, 0.923, 0.093],
          [0.174, 0.887, 0.082],
        ],
        [0.003, 0.007, 0.008, 0.006, 0.001],
        pewter,
        'keen',
      );
      // Tiny raised serpent on the cheek.
      const p = (t) => [-0.066 + 0.231 * t + 0.014 * sin(t * pi * 2.3), 0.774 + 0.062 * cos(t * 6.5) + 0.034 * t, 0.119];
      edge(o, p, (t) => 0.028 * (1 - 0.894 * t), saltSteel, 'bronzed', 32);
      crook(
        o,
        [
          [0.171, 0.864, 0.118],
          [0.149, 0.885, 0.116],
          [0.116, 0.878, 0.116],
          [0.118, 0.856, 0.116],
          [0.132, 0.853, 0.116],
        ],
        [0.005, 0.009, 0.006, 0.004, 0.001],
        silver,
        'keen',
        11,
      );
      for (let j = 0; j < 16; j++) {
        const t = j * 0.039,
          x = p(t);
        crook(
          o,
          [add(x, -0.01, -0.012, 0.014), add(x, 0.003, 0, 0.018), add(x, 0.01, 0.013, 0.009)],
          0.0029,
          gold,
          'bronzed',
          3,
          4,
        );
      }
      crook(
        o,
        [p(0), [-0.109, 0.849, 0.117], [-0.189, 0.799, 0.117], [-0.208, 0.781, 0.115]],
        [0.024, 0.039, 0.02, 0.009],
        saltSteel,
        'steel',
        15,
      );
      crook(
        o,
        [
          [-0.161, 0.815, 0.117],
          [-0.158, 0.782, 0.118],
          [-0.173, 0.757, 0.112],
        ],
        [0.017, 0.011, 0.004],
        silver,
        'keen',
      );
      crook(
        o,
        [
          [-0.139, 0.852, 0.117],
          [-0.099, 0.894, 0.12],
          [-0.066, 0.907, 0.112],
        ],
        [0.016, 0.01, 0.0003],
        silver,
        'keen',
      );
      o.pin([-0.138, 0.846, 0.149], 0.009, deep, 'glass');
    });
}
export function pick_hammer(o, grade) {
  const grey = dye(0x51473c, 0xa19c88, 0.52);
  const handle = (t, u, d = 0) => {
    const a = u * tau,
      r = 0.084 + 0.016 * sin(t * 5.813) ** 2 + d;
    return [0.101 * sin((t - 0.167) * pi * 1.18) + r * sin(a) - 0.022, lerp(-0.259, 0.788, t), r * cos(a)];
  };
  o.patch(22, 37, (u, t) => handle(t, u), grey, 'rawhide', false, true);
  for (const s of [0, 0.5]) {
    edge(o, (t) => handle(t, s, 0.003), 0.0048, deep, 'rawhide', 24);
    for (let j = 0; j < 8; j++) {
      const y = 0.061 + 0.108 * j;
      const wing = (u, t) => handle(y + 0.052 * t + 0.031 * Math.abs(u * 2 - 1), s + (u - 0.5) * 0.144, 0.005);
      o.patch(6, 1, (u, t) => wing(u, t), brassWear, 'bronzed');
      edge(o, (t) => wing(t, 0.95), 0.0028, polished, 'keen', 6);
    }
  }
  stitch(o, (t) => handle(t, 0.741 + 0.033 * sin(t * 53), 0.001), 32, thread, 0.0028);
  o.scope([-0.071, -0.252, 0], [0, 0, -0.315], 1, () => {
    o.oval([0, -0.022, 0], [0.108, 0.084, 0.104], bronze, 'bronzed');
    hoop(o, 0.003, 0.105, 0.012, gold);
  });
  o.scope([-0.022, 0.755, 0], [0, 0, 0.21], 1, () => collar(o, 0, 0.129, 0.13, brassWear, gold));
  o.scope([-0.051, 0.976, 0], straight, 1, () => {
    if (grade) splitBrow(o, grade, ironSkin);
    o.scope([0, 0, 0], toRight, 1, () => {
      if (!grade)
        o.lathe(
          [
            [-0.455, 0.042, 0.044, 0.011],
            [-0.431, 0.098, 0.091, 0.012],
            [-0.378, 0.137, 0.126, 0],
            [-0.222, 0.174, 0.155, 0],
            [-0.121, 0.178, 0.151, 0],
            [0.024, 0.171, 0.144, 0.028],
            [0.151, 0.087, 0.103, 0.016],
            [0.27, 0.081, 0.084, 0.007],
            [0.385, 0.133, 0.118, 0],
            [0.414, 0.124, 0.111, 0],
            [0.414, 0.001],
          ],
          ironSkin,
          'coal',
          14,
          0.61,
        );
      o.disc([0, 0.414, 0], 0.118, 0.006, tempered, 'steel', straight, 8);
    });
    o.oval([-0.229, -0.095, 0], [0.197, 0.097, 0.158], pewter, 'metal', straight, 19);
    for (const s of sides)
      o.scope([0, 0, 0], straight, [1, 1, s], () => {
        for (let j = 0; j < 8; j++) {
          const t = j / 7;
          crook(
            o,
            [
              [-0.419 + 0.21 * t, -0.063, 0.097 + 0.062 * t],
              [-0.347 + 0.228 * t, -0.086 - 0.041 * t, 0.155 - 0.012 * t],
              [-0.224 + 0.106 * t, -0.178, 0.075 - 0.013 * t],
            ],
            [0.004, 0.012, 0.005],
            deep,
            'bronzed',
            9,
          );
        }
        crook(
          o,
          [
            [-0.437, 0.024, 0.085],
            [-0.247, 0.081, 0.155],
            [-0.153, 0.086, 0.16],
            [-0.062, 0.029, 0.16],
            grade >= 3 ? [-0.047, 0.026, 0.145] : [0.086, 0.05, 0.113],
          ],
          [0.006, 0.014, 0.023, 0.007, 0.003],
          tempered,
          'steel',
          19,
        );
        crook(
          o,
          [
            [-0.413, -0.039, 0.094],
            [-0.271, -0.026, 0.161],
            [-0.132, -0.067, 0.155],
            [-0.034, -0.091, 0.146],
          ],
          [0.005, 0.013, 0.008, 0.0002],
          deep,
          'cast',
        );
        cabochon(o, [-0.171, 0.021, 0.154], 0.046, 0x42a6c1, false, pewter);
        o.pin([-0.179, 0.03, 0.178], 0.008, pearl, 'light');
        o.pin([-0.388, 0.046, 0.117], 0.015, black, 'rawhide');
        if (!grade || grade < 2) {
          const x = -0.031,
            z = 0.151;
          crook(
            o,
            [
              [x, 0.114, z * 0.884],
              [x + 0.031, 0.056, z],
              [x + 0.094, 0.014, z],
              [x + 0.062, -0.063, z],
            ],
            [0.002, 0.004, 0.002, 0.001],
            pewter,
            'steel',
            5,
          );
        }
      });
    o.scope([-0.409, -0.003, 0], [0, 0, pi / 2 + 0.08], 1, () => {
      collar(o, 0.022, 0.067, 0.061, tempered, brassWear);
      o.lathe(
        [
          [0.031, 0.062],
          [0.114, 0.051],
          [0.317, 0.029],
          [0.518, 0.002],
        ],
        salt,
        'shell',
        16,
      );
      twirl(o, 0.036, 0.122, 0.056, 1.86, 0.0019, polished, 'keen');
      edge(
        o,
        (t) => {
          const a = t * tau * 6.8,
            r = 0.056 * (1 - t);
          return [sin(a) * r, 0.064 + 0.427 * t, cos(a) * r];
        },
        0.0023,
        polished,
        'shell',
        91,
      );
    });
  });
}

export function flail(o) {
  const rust = dye(0x734026, 0x44a992, 0.31);
  tube(o, -0.293, 0.579, 0.077, dye(0x702517, 0xbc603b, 0.38), 'wood', 0.078, 26, 8);
  collar(o, -0.306, 0.116, 0.127, brassWear, gold, 'bronzed', 9);
  o.oval([0, -0.356, 0], [0.113, 0.054, 0.114], brassWear, 'bronzed');
  collar(o, 0.574, 0.107, 0.129, bronze, gold, 'bronzed', 13);
  crossLace(o, -0.26, 0.53, 0.082, 0x291517, 0x7e563e, 1.641, 0.02);
  o.ring([0, 0.644, 0], 0.051, 0.02, gold, 'bronzed', [0, 1.381, 0], 22);
  const links = [
    [0, 0.68],
    [-0.038, 0.803],
    [-0.145, 0.886],
    [-0.279, 0.908],
    [-0.413, 0.883],
    [-0.523, 0.807],
    [-0.611, 0.704],
    [-0.674, 0.582],
    [-0.692, 0.448],
    [-0.683, 0.314],
  ];
  chain(o, links, 0.023, brassWear, () => {
    o.ring([0, -0.04, 0], 0.054, 0.025, rust, 'cast', [0, 1.476, 0], 21);
    collar(o, -0.112, 0.084, 0.097, tempered, pewter, 'steel');
    const r = 0.293;
    o.scope([0, -0.396, 0], straight, 1, () => {
      o.oval([0, 0, 0], [r, r, r], ironSkin, 'cast', straight, 36);
      tube(o, -0.049, 0.05, r + 0.009, rust, 'bronzed', r + 0.009, 40);
      for (const s of sides) hoop(o, s * 0.047, r + 0.009, 0.0067, pewter);
      const axis = (a, y, draw) => o.scope([0, 0, 0], [0, a, 0], 1, () => o.scope([0, 0, 0], [-y, 0, 0], 1, draw));
      for (let i = 0; i < 15; i++) axis((tau * i) / 15, 0, () => rivet(o, [0, 0, r + 0.009], 0.0177, brassWear));
      for (let i = 0; i < 10; i++) {
        const a = (tau * i) / 10;
        edge(
          o,
          (t) => {
            const y = -1.454 + 2.87 * t;
            return [sin(a) * r * cos(y), sin(y) * r, cos(a) * r * cos(y)];
          },
          0.0038,
          tempered,
          'steel',
          18,
        );
      }
      for (const [n, lat] of [
        [7, 0.643],
        [8, -0.567],
        [4, -1.226],
        [1, -pi / 2],
      ])
        for (let i = 0; i < n; i++) {
          if (lat > 0 && i === 0) continue;
          const a = (tau * (i + (lat < 0 ? 0.46 : 0))) / n;
          axis(a, lat, () =>
            o.scope([0, 0, r - 0.011], across, 1, () => {
              o.lathe(
                [
                  [0, 0.061],
                  [0.015, 0.054],
                  [0.023, 0.042],
                ],
                rust,
                'cast',
                10,
              );
              o.lathe(
                [
                  [0.019, 0.044],
                  [0.033, 0.042],
                  [0.102, 0.016],
                  [0.126, 0.0006],
                ],
                salt,
                'shell',
                9,
              );
            }),
          );
        }
      axis(0, 0.462, () => {
        const z = r - 0.019;
        o.disc([0, 0, z], 0.149, 0.042, rust, 'bronzed', across, 26, 0.135);
        o.ring([0, 0, z + 0.026], 0.114, 0.016, pewter, 'steel');
        o.oval([0, 0, z + 0.028], [0.109, 0.109, 0.054], 0xe42d06, 'resin', straight, 22);
        o.oval([0, 0, z + 0.055], [0.074, 0.075, 0.029], 0xed3813, 'light', straight, 16);
        for (const a of [0, pi / 2])
          o.scope([0, 0, z], [0, 0, a], 1, () =>
            crook(
              o,
              [
                [-0.132, 0, 0.03],
                [0, 0, 0.094],
                [0.132, 0, 0.03],
              ],
              0.009,
              tempered,
              'cast',
              16,
              7,
            ),
          );
        for (let j = 0; j < 7; j++) {
          const t = (j * tau) / 7;
          o.pin([0.128 * sin(t), 0.128 * cos(t), z + 0.033], 0.0088, gold, 'bronzed');
        }
      });
      for (let j = 0; j < 25; j++) {
        const a = (j % 2 ? 1.995 : 3.814) + rand(j) * 0.71;
        axis(a, 0.19 + 0.441 * rand(j * 23), () => {
          const d = 0.005 + 0.021 * rand(47 * j);
          o.disc([0, 0, r], d * 1.44, 0.023, pewter, 'shell', across, 7, d);
          o.pin([0, 0, r + 0.011], d * 0.491, deep, 'cast');
        });
      }
    });
  });
}
