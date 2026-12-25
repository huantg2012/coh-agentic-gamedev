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
import { compass } from './clubs.mjs';
const rust = dye(0x643822, 0x3d7876, 0.481),
  blubber = dye(0x322622, 0x8b6741, 0.292);
function articulated(o, id, fn, pivot) {
  const old = o.segment;
  o.segment = { id, ...(pivot ? { pivot: add(pivot, -0.08, 0, 0) } : {}) };
  fn();
  o.segment = old;
}
function shoot(o, fn) {
  articulated(o, 'shoot', fn);
}
function line(o, c = rope, off = 0, z = 0) {
  articulated(o, 'tether', () => {
    edge(o, (t) => [off, t * 0.22, z], 0.0087, c, 'twine', 6);
    edge(o, (t) => [off + 0.007 * sin(t * 27), t * 0.22, z + 0.007 * cos(t * 27)], 0.0024, salt, 'twine', 28);
  });
}
function butt(o) {
  o.ring([0, -0.304, 0], 0.057, 0.014, bronze, 'bronzed', straight, 18);
  for (let i = 0; i < 2; i++)
    edge(
      o,
      (t) => {
        const a = t * tau;
        return [
          0.067 * sin(a) + 0.007 * sin(18 * a),
          -0.443 + 0.131 * cos(a) + 0.007 * cos(18 * a),
          0.022 * cos(a) + 0.006 * cos(17 * a + pi * i),
        ];
      },
      0.011,
      i ? gold : rope,
      'twine',
      91,
    );
}
export function harpoon(o) {
  const honey = dye(0xf6af27, 0xa9561c, 0.43),
    bluePaint = dye(0x154775, 0x965b33, 0.446);
  tube(o, -0.272, 0.212, 0.069, blubber, 'wood');
  twirl(o, -0.225, 0.212, 0.067, 15, 0.0149, dye(0xc8ae86, 0x857053, 0.32), 'twine');
  for (const y of [-0.251, 0.227]) collar(o, y, 0.085, 0.05, bronze, gold);
  butt(o);
  tube(o, 0.194, 0.674, 0.053, bluePaint, 'lacquer');
  collar(o, 0.644, 0.087, 0.061, brassWear, gold);
  o.disc([0, 0.448, 0.069], 0.192, 0.066, bronze, 'bronzed');
  for (const s of sides)
    crook(
      o,
      [
        [0.036 * s, 0.215, 0.051],
        [0.143 * s, 0.292, 0.072],
        [0.182 * s, 0.437, 0.087],
        [0.137 * s, 0.594, 0.081],
        [0.052 * s, 0.648, 0.059],
      ],
      [0.011, 0.012, 0.007, 0.013],
      brassWear,
      'bronzed',
      15,
    );
  articulated(
    o,
    'reel',
    () => {
      o.scope([0, 0.448, 0.104], across, 1, () => {
        tube(o, 0, 0.14, 0.109, deep, 'wood');
        twirl(o, 0.003, 0.113, 0.136, 5.11, 0.014, honey, 'twine');
      });
      const holes = Array.from({ length: 8 }, (_, i) => {
        const a = (tau * i) / 8;
        return ellipse([0.123 * sin(a), 0.448 + 0.123 * cos(a)], [0.031, 0.031], 14).slice(0, -1);
      });
      o.poly(ellipse([0, 0.448], [0.184, 0.184], 36).slice(0, -1), 0.018, bronze, 'bronzed', 0.223, 0.0042, holes);
      o.ring([0, 0.448, 0.229], 0.183, 0.009, polished, 'keen');
      o.disc([0, 0.448, 0.247], 0.059, 0.041, brassWear, 'bronzed', across, 14, 0.049);
      o.disc([0, 0.448, 0.268], 0.041, 0.009, pewter, 'steel', across, 7);
      o.disc([0.036, 0.528, 0.261], 0.017, 0.077, bronze, 'bronzed', across, 10);
      o.oval([0.036, 0.528, 0.309], [0.026, 0.026, 0.022], gold, 'keen');
    },
    [0, 0.448, 0.141],
  );
  line(o, honey, 0, 0.061);
  shoot(o, () => {
    tube(o, 0.188, 1.244, 0.049, bluePaint, 'lacquer', 0.057, 13, 3);
    for (const y of [0.963, 1.07]) tube(o, y - 0.026, y + 0.026, 0.059, salt, 'lacquer', 0.059);
    collar(o, 1.223, 0.076, 0.078, bronze, polished);
    tube(o, 1.24, 1.432, 0.055, tempered, 'steel', 0.039, 10);
    blade(
      o,
      [
        [1.401, -0.078, 0.078, 0, 0.041],
        [1.485, -0.112, 0.112, 0, 0.043],
        [1.666, -0.036, 0.039, 0, 0.023],
        [1.751, -0.001, 0.001, 0, 0.001],
      ],
      { edge: silver, field: pewter, ridge: silver, fuller: false },
    );
    for (const s of sides)
      o.scope([0, 0, 0], straight, [s, 1, 1], () => {
        blade(
          o,
          [
            [1.239 + 0.06 * s, 0.194, 0.197, 0.195, 0.001],
            [1.399, 0.067, 0.146, 0.111, 0.026],
            [1.487, 0.039, 0.114, 0.069, 0.026],
          ],
          { edge: silver, field: pewter, fuller: false, bevel: 0.356 },
        );
      });
    for (const s of sides)
      o.scope([0, 1.434, 0.049 * s], straight, [1, 1, s], () => {
        o.disc([0, 0, 0], 0.054, 0.031, bronze, 'bronzed');
        o.pin([0, 0, 0.018], 0.034, polished);
        o.box([0, 0, 0.045], [0.032, 0.005, 0.008], deep, 'cast', 0.001, [0, 0, 0.73]);
      });
  });
}
export function gig(o) {
  fluted(
    o,
    [
      [-0.293, 0.052],
      [0.032, 0.068],
      [0.299, 0.061],
    ],
    8,
    damask,
    0.116,
  );
  crossLace(o, -0.208, 0.195, 0.069, salt, pearl, 1.994, 0.017);
  for (const y of [-0.237, 0.196]) collar(o, y, 0.087, 0.074, bronze, polished);
  o.lathe(
    [
      [-0.38, 0.024],
      [-0.347, 0.108],
      [-0.324, 0.096],
      [-0.281, 0.059],
      [-0.241, 0.06],
    ],
    brassWear,
    'bronzed',
    20,
  );
  o.oval([0, -0.454, 0], [0.112, 0.113, 0.112], rope, 'twine');
  for (let j = 0; j < 3; j++)
    o.scope([0, -0.455, 0], [(pi * j) / 3, (pi * j) / 3, 0.726], 1, () => {
      for (let i = -1; i <= 1; i++) o.ring([0, 0, 0.036 * i], 0.112 - 0.006 * Math.abs(i), 0.016, salt, 'twine', straight, 21);
    });
  line(o, salt);
  shoot(o, () => {
    fluted(
      o,
      [
        [0.211, 0.052],
        [0.33, 0.057],
        [0.749, 0.069],
      ],
      11,
      damask,
      0.159,
      'steel',
    );
    collar(o, 0.717, 0.094, 0.097, brassWear, gold, 'bronzed', 9);
    // Five tapered tines are inclined outwards by progressively wider angles.
    for (let i = -2; i <= 2; i++)
      o.scope([0.116 * i, 1.069 - 0.037 * Math.abs(i), 0], [0, 0, -i * 0.068], 1, () => {
        const a = 0.641 + 0.017 * Math.abs(i);
        o.lathe(
          [
            [-0.142, 0.022],
            [-0.043, 0.024],
            [0.129, 0.021],
            [0.399, 0.013],
            [0.453, 0.018],
            [a, 0.0004],
          ],
          pewter,
          'steel',
          8,
        );
        collar(o, 0.076, 0.027, 0.036, brassWear, polished);
        blade(
          o,
          [
            [0.41, -0.026, 0.019, 0, 0.011],
            [0.51, -0.017, 0.014, 0, 0.013],
            [a, -0.0005, 0.0005, 0, 0.0005],
          ],
          { edge: silver, field: tempered, fuller: false, samples: 8 },
        );
      });
    for (const s of sides)
      o.scope([0, 0, 0], straight, [1, 1, s], () => {
        const p = (u, v, d = 0) => {
          const a = lerp(-1.315, 1.315, u),
            ridge = 0.5 + 0.5 * cos(7 * tau * u);
          return [
            (0.076 + 0.242 * v) * sin(a),
            0.744 + v * (0.176 + 0.281 * cos(a) + 0.026 * (1 - ridge)),
            0.015 + 0.053 * (1 - v * 0.822) + 0.064 * v * ridge + d,
          ];
        };
        o.patch(56, 12, (u, v) => p(u, v), alga, 'inlay');
        for (let j = 0; j <= 7; j++) edge(o, (t) => p(j / 7, t), [0.011, 0.009, 0.007], polished, 'bronzed', 13);
        edge(o, (t) => p(t, 1), 0.014, brassWear, 'bronzed', 59);
        if (s > 0)
          for (const edge of [0, 1])
            o.patch(
              56,
              1,
              (u, v) => {
                const [x, y, z] = p(u, edge);
                return [x, y, z * (2 * v - 1)];
              },
              bronze,
              'bronzed',
            );
        if (s > 0)
          for (const side of [0, 1])
            o.patch(
              10,
              1,
              (u, v) => {
                const [x, y, z] = p(side, u);
                return [x, y, z * (2 * v - 1)];
              },
              bronze,
              'bronzed',
            );
        if (s > 0) cabochon(o, [0, 0.931, 0.086], 0.078, pearl, false, polished);
      });
  });
}
const damask = dye(0x282322, 0x817a6c, 0.435);

/** The hooks turn on two different pins. The spine and matching cast sockets
 * travel with the dart. The crank, wound end and handle stay in the fist. */
export function barbed_harpoon(o) {
  const patina = dye(0x282328, 0xbe7642, 0.38),
    red = dye(0x731518, 0xc24225, 0.39);
  tube(o, -0.426, 0.261, 0.055, patina, 'cast', 0.059, 16, 5);
  for (const y of [-0.393, -0.15, 0.216]) collar(o, y, 0.083, 0.067, bronze, gold);
  binding(o, -0.145, 0.197, 0.078, red, 10, 0xdc8051, false);
  twirl(o, -0.092, 0.109, 0.077, 4.2, 0.006, blood, 'rawhide');
  o.ring([0, -0.486, 0], 0.079, 0.021, red, 'rawhide');
  twirl(o, -0.589, -0.396, 0.103, 5.266, 0.022, red, 'twine');
  o.ring([0, -0.626, 0], 0.069, 0.022, red, 'twine', straight, 17);
  line(o, red);
  shoot(o, () => {
    fluted(
      o,
      [
        [0.203, 0.055],
        [0.625, 0.057],
        [0.711, 0.076],
        [1.168, 0.069],
      ],
      7,
      patina,
      0.165,
      'steel',
    );
    binding(o, 0.257, 0.612, 0.066, red, 7, blood, false);
    for (const y of [0.267, 0.626]) collar(o, y, 0.079, 0.071, brassWear, gold);
    for (let i = 0; i < 4; i++) {
      const y = 0.743 + i * 0.097,
        w = 0.111 + i * 0.032,
        h = 0.064 + i * 0.018;
      for (const s of sides)
        crook(
          o,
          [
            [0.035 * s, y, 0.005],
            [0.085 * s, y - 0.007, 0.003],
            [w * 0.805 * s, y - 0.343 * h, 0],
            [s * w, y - h, 0],
          ],
          [0.041, 0.03, 0.017, 0.00062],
          patina,
          'steel',
          12,
          7,
        );
      collar(o, y - 0.031, 0.063, 0.026, patina, pewter, 'cast');
    }
    blade(
      o,
      [
        [1.019, -0.069, 0.069, 0, 0.037],
        [1.181, -0.117, 0.117, 0, 0.059],
        [1.339, -0.076, 0.076, 0, 0.041],
        [1.626, -0.001, 0.001, 0, 0.002],
      ],
      { edge: pewter, ridge: silver, field: patina, samples: 31, gutter: tar, bevel: 0.083 },
    );
    for (const s of sides) {
      o.disc([0.098 * s, 1.133, 0.009], 0.058, 0.151, bronze, 'bronzed');
      o.disc([0.098 * s, 1.133, 0.092], 0.05, 0.018, patina, 'steel');
      o.pin([0.098 * s, 1.133, 0.101], 0.028, gold);
    }
  });
  for (const s of sides)
    articulated(
      o,
      s > 0 ? 'barbR' : 'barbL',
      () => {
        o.scope([0, 0, 0], straight, [s, 1, 1], () => {
          const stain = (x, y, z) =>
            grain(x * 1.07, y * 0.69, z * 0.744) + rand(113 * x + 196 * y) * 0.3 > 0.68 ? red(x, y, z) : pewter(x, y, z);
          blade(
            o,
            [
              [0.663, 0.541, 0.543, 0.542, 0.002],
              [0.794, 0.498, 0.534, 0.522, 0.011],
              [0.932, 0.416, 0.493, 0.455, 0.021],
              [1.015, 0.309, 0.445, 0.395, 0.027],
              [1.066, 0.072, 0.403, 0.342, 0.032],
              [1.147, 0.067, 0.344, 0.277, 0.032],
              [1.185, 0.196, 0.31, 0.243, 0.031],
              [1.231, 0.229, 0.266, 0.245, 0.018],
              [1.313, 0.169, 0.172, 0.17, 0.001],
            ],
            {
              edge: silver,
              field: stain,
              gutter: blood,
              ridge: patina,
              bevel: 0.182,
              samples: 51,
              chips: [
                [0.972, 0.012, 0.015],
                [1.024, 0.009, 0.023],
              ],
            },
          );
          crook(
            o,
            [
              [0.108, 1.119, 0.022],
              [0.251, 1.086, 0.018],
              [0.411, 0.947, 0.023],
              [0.531, 0.694, 0.004],
            ],
            [0.009, 0.013, 0.012, 0.002],
            bronze,
            'bronzed',
            18,
          );
        });
      },
      [0.098 * s, 1.133, 0],
    );
}

function pennant(o) {
  const ochre = dye(0xdeaa46, 0x95662e, 0.56),
    flag = dye(0x201d1f, 0x75664f, 0.38);
  // Hanging selvedge. Embroidery follows the actual folds and the frayed
  // outline is cut into the hem, without a transparency or decal.
  const xy = (x, y, s = 0) => [
    x,
    y,
    0.083 + 0.014 * cos(44 * x - 1.9 * y) + 0.014 * sin(x * 27 + 1 - 4 * y) + 0.018 * (1.47 - y) * sin(47 * x + 6 * y) + s,
  ];
  const cut = (u) =>
    0.538 +
    0.153 * u +
    0.082 * Math.abs(2 * u - 1) -
    0.139 * bell((u - 0.172) / 0.051) -
    0.102 * bell((u - 0.661) / 0.061) +
    0.039 * sin(u * 16 * pi) +
    0.022 * cos(57 * u) +
    0.039 * rand(Math.round(64 * u));
  const f = (u, v, s = 0) =>
    xy((u - 0.5) * (0.594 + 0.091 * (1 - v)) + 0.031 * (v - 1) + 0.013 * sin(8 * v) * (1 - v), lerp(cut(u), 1.451, v), s);
  o.patch(64, 30, (u, v) => f(u, v), flag, 'linen');
  for (const i of [0, 1]) {
    edge(o, (v) => f(i, v), [0.0012, 0.0063, 0.0054], rope, 'twine', 35);
    stitch(o, (t) => f(0.028 + 0.944 * i, t, 0.003), 61, thread, 0.00172);
    o.patch(8, 19, (u, t) => add(f(i, t), (0.071 * u - 0.012 * sin(16 * t)) * (i - 0.5), -0.142 * u * (1 - t), -0.061 * u), flag, 'linen');
  }
  for (let i = 0; i < 61; i += 3)
    edge(
      o,
      (t) => add(f(i / 64, 0), -0.016 * t, -t * (0.046 + 0.043 * rand(i)), 0.016 * sin(t * 5 + i)),
      [0.004, 0.002, 0.00024],
      i % 2 === 0 ? rope : flag,
      'twine',
      6,
    );
  const gilt = (fn, w, c = ochre, n = 22) => edge(o, (t) => xy(...fn(t), 0.005), w, c, 'bronzed', n);
  gilt((t) => [0.192 * sin(tau * t), 1.195 + 0.192 * cos(tau * t)], 0.0048, ochre, 57);
  for (let i = 0; i < 33; i++) {
    const a = (i * tau) / 33,
      rad = 0.204 + (i % 3 === 0 ? 0.061 : 0);
    gilt(
      (t) => [(0.042 + t * (rad - 0.042)) * sin(a), 1.195 + (0.042 + t * (rad - 0.042)) * cos(a)],
      i % 3 === 0 ? [0.0018, 0.0037, 0.001] : 0.00157,
      polished,
      6,
    );
  }
  const hump = (t) => [-0.094 + 0.309 * t, 0.811 + 0.412 * t + 0.031 * sin(pi * t)];
  for (let j = -4; j <= 4; j++)
    gilt(
      (t) => {
        const [x, y] = hump(t),
          d = (0.071 * Math.pow(sin(pi * t), 0.812) * j) / 4;
        return [x - d * 0.79, y + d * 0.61];
      },
      [0.003, 0.011, 0.01, 0.003],
      j % 3 === 2 ? polished : ochre,
    );
  for (const s of sides)
    gilt((t) => [0.078 + s * 0.144 * t - 0.078 * t * t, 1.043 - 0.108 * t + 0.032 * s * sin(t * pi)], [0.014, 0.021, 0.014, 0.00074], gold);
  gilt((t) => [0.134 + 0.058 * t, 1.114 + 0.102 * t], 0.0029, tar, 6);
  o.oval(xy(0.129, 1.138, 0.019), [0.006, 0.006, 0.006], tar, 'cast');
  for (let i = -1; i <= 1; i++) {
    const wave = (t) => 0.742 + 0.069 * t + 0.029 * sin(8 * t + i * 0.84);
    gilt((t) => [(t - 0.5) * (0.412 + 0.071 * i), wave(t) + 0.045 * i], [0.002, 0.0076, 0.005, 0.001]);
    for (const s of sides)
      gilt(
        (t) => {
          const a = (t * 1.633 - 0.519) * pi,
            r = 0.066 * (1 - t);
          return [(0.135 + r * sin(a)) * s, 0.857 + 0.017 * i + r * cos(a) + 0.027 * s];
        },
        [0.0018, 0.007, 0.003, 0.0008],
      );
  }
}
export function whaling_harpoon(o) {
  const grained = dye(0x54311d, 0x9f673f, 0.344),
    twine = dye(0x523319, 0xab8a61, 0.42);
  tube(o, -0.563, 0.234, 0.064, grained, 'wood', 0.069, 13, 3);
  for (const y of [-0.496, 0.142, 0.244]) collar(o, y, 0.079, 0.062, bronze, polished);
  o.oval([0, -0.568, 0], [0.059, 0.037, 0.06], brassWear, 'bronzed');
  twirl(o, 0.104, 0.207, 0.101, 3.11, 0.027, twine, 'twine');
  o.scope([0, 0.141, 0], [0.27, 0.14, 0.41], 1, () => twirl(o, -0.031, 0.018, 0.117, 1.669, 0.019, twine, 'twine'));
  crook(
    o,
    [
      [0.078, 0.131, 0.073],
      [0.153, 0.036, 0.087],
      [0.183, -0.098, 0.092],
    ],
    0.011,
    twine,
    'twine',
  );
  tassel(o, [-0.136, 0.059, 0.053], 0.187, 0.024, twine, bronze);
  for (const s of sides)
    crook(
      o,
      [
        [0.183, -0.083, 0.092],
        [0.187 + s * 0.033, -0.146, 0.095],
        [0.186 + s * 0.087, -0.177, 0.088],
        [0.187 + s * 0.104, -0.224, 0.085],
      ],
      [0.014, 0.04, 0.021, 0.0011],
      pearl,
      'shell',
      15,
      11,
    );
  line(o, twine, 0, 0.062);
  shoot(o, () => {
    fluted(
      o,
      [
        [0.211, 0.061],
        [0.488, 0.052],
        [1.46, 0.058],
        [1.613, 0.016],
      ],
      8,
      grained,
      0.09,
    );
    for (const y of [0.349, 0.441, 1.417]) collar(o, y, 0.072, 0.051, bronze, polished);
    o.scope([0, 1.461, 0.043], toRight, 1, () => tube(o, -0.349, 0.349, 0.022, bronze, 'bronzed'));
    pennant(o);
    for (const s of sides)
      o.scope([0, 1.456, 0.011], straight, [s, 1, 1], () => {
        // The leading edge curls upwards. Joined tip and scalloped trailing edge.
        const face = (u, v, d) => {
          const y = 0.156 * u * u * u * u + sin(pi * u) * 0.039 - 0.045 * u;
          const span = 0.036 + 0.138 * (1 - u ** 5) + 0.097 * sin(u * pi);
          return [
            0.018 + 0.602 * u,
            y +
              (v - 0.278) * span +
              0.044 * v * Math.cos(u * 6.8) +
              0.049 * bell((u - 0.426) / 0.049) * (v - 1) +
              0.032 * bell((u - 0.739) / 0.026) * (v - 1) +
              0.19 * u ** 12,
            0.087 - 0.052 * u + 0.046 * sin(pi * u) + 0.031 * sin(pi * v) * d * (1 - 0.588 * u),
          ];
        };
        for (const d of sides) o.patch(39, 9, (u, v) => face(u, v, d), pewter, 'steel', d < 0);
        for (const v of [0, 1]) edge(o, (u) => face(u, v, 0), [0.018, 0.013, 0.009, 0.004], brassWear, 'keen', 47);
        for (let j = 0; j < 4; j++) {
          const t = 0.381 + j * 0.149;
          crook(o, [face(t, 0.67, 1), face(t, 1, 0), add(face(t, 1, 0), -0.018, 0.051, 0)], [0.002, 0.012, 0.0004], bronze, 'bronzed', 8);
        }
        crook(
          o,
          [
            [0.015, -0.013, 0.099],
            [0.197, 0.071, 0.139],
            [0.449, 0.073, 0.102],
            [0.609, 0.241, 0.041],
          ],
          [0.008, 0.022, 0.011, 0.001],
          polished,
          'keen',
          19,
        );
      });
    o.scope([0, 1.439, 0.138], straight, 1, () => {
      o.lathe(
        [
          [-0.097, 0.015],
          [-0.061, 0.033],
          [0.085, 0.032],
          [0.106, 0.04],
          [0.127, 0.021],
          [0.198, 0.001],
        ],
        brassWear,
        'bronzed',
        12,
      );
      for (const y of [-0.051, 0.065]) o.pin([0, y, 0.029], 0.018, gold);
    });
    for (const x of [-0.216, 0.227]) o.scope([x, 1.43, 0.078], toRight, 1, () => collar(o, 0, 0.056, 0.056, brassWear, gold));
  });
}

function volute(o, x, y, z, r, angle = 0) {
  o.scope([x, y, z], [0, 0, angle], r, () => {
    const spiral = (t) => {
      const a = 1.3 + (1 - t) * tau * 1.46,
        h = 0.132 + 0.834 * t;
      return [h * sin(a), h * cos(a), 0.081 + 0.075 * sin(t * pi)];
    };
    edge(o, spiral, [0.033, 0.096, 0.142, 0.135], brassWear, 'bronzed', 37);
    edge(o, (t) => add(spiral(t), 0, 0, 0.109), [0.01, 0.019, 0.061, 0.044], gold, 'keen', 41);
    o.pin([0, 0, 0.109], 0.14, polished);
  });
}
function escapement(o) {
  o.disc([0, 0.811, 0.009], 0.173, 0.228, bronze, 'bronzed', across, 40);
  for (const s of sides) {
    o.disc([0, 0.811, s * 0.113], 0.163, 0.038, blued, 'inlay');
    o.ring([0, 0.811, 0.119 * s], 0.161, 0.011, polished, 'keen');
  }
  compass(o, [0, 0.811, 0.143], 0.155, true);
  o.scope([0, 0.811, -0.129], [0, pi, 0], 1, () => {
    for (const d of [0.049, 0.083, 0.131]) o.ring([0, 0, 0.01], d, 0.006, brassWear, 'bronzed');
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * tau;
      o.box([0.127 * sin(a), 0.127 * cos(a), 0.009], [0.009, 0.021, 0.019], polished, 'bronzed', 0.0013, [0, 0, -a]);
      if (i % 3 === 0)
        crook(
          o,
          [
            [0, 0, 0.013],
            [0.129 * sin(a), 0.129 * cos(a), 0.017],
          ],
          0.0063,
          metal,
          'bronzed',
          4,
        );
    }
    o.disc([0, 0, 0.013], 0.038, 0.031, bronze, 'bronzed', across, 9);
    o.pin([0, 0, 0.037], 0.019, polished);
  });
}
export function speargun(o) {
  const walnut = dye(0x702f17, 0xdda968, 0.317),
    slate = dye(0x212430, 0x705846, 0.511);
  const grip = [
    [-0.292, 0.047, 0.001],
    [-0.191, 0.052, 0.004],
    [-0.069, 0.089, -0.009],
    [0.04, 0.087, -0.016],
    [0.164, 0.067, 0.004],
    [0.284, 0.099, 0.013],
    [0.328, 0.108, 0.008],
  ];
  const h = (t) => lerp(-0.292, 0.328, t);
  const base = (a, t, d = 0) => {
    const [r, x] = profile(grip, h(t));
    return [x + (r + d) * (1 + 0.047 * cos(8 * a)) * sin(a), h(t), (0.836 * r + d) * cos(a)];
  };
  o.patch(41, 31, (u, t) => base(u * tau, t), walnut, 'wood', false, true);
  for (const s of sides) {
    for (let j = 0; j < 2; j++)
      edge(
        o,
        (t) => base(s * (0.361 + j * 0.343 + 0.289 * cos(5 * t - 1)), t, 0.004),
        [0.0033, 0.0059, 0.0033, 0.013],
        j ? brassWear : gold,
        'keen',
        27,
      );
    o.scope([-0.009, -0.068, s * 0.077], straight, [1, 1, s], () => {
      shell(o, [0, 0, 0], 0.048, pearl, brassWear);
      star(o, [0, -0.023, 0], 0.023, gold, 4, 0.015, 0.005);
    });
  }
  collar(o, -0.274, 0.075, 0.063, brassWear, gold, 'bronzed', 9);
  o.lathe(
    [
      [-0.39, 0.001],
      [-0.369, 0.013],
      [-0.361, 0.013],
      [-0.315, 0.047],
      [-0.29, 0.068],
    ],
    brassWear,
    'bronzed',
    10,
  );
  o.ring([0.162, 0.142, 0.003], 0.092, 0.013, gold, 'keen', straight, 32);
  crook(
    o,
    [
      [0.136, 0.241, 0.005],
      [0.102, 0.173, 0.003],
      [0.121, 0.109, 0.01],
    ],
    [0.016, 0.013, 0.003],
    bronze,
    'bronzed',
    12,
  );
  o.scope([0, 0.295, 0], [0, 0, 0.306], 1, () => collar(o, 0, 0.121, 0.055, bronze, gold));
  fluted(
    o,
    [
      [0.295, 0.09],
      [0.401, 0.106],
      [0.618, 0.137],
      [0.871, 0.116],
      [1.112, 0.101],
      [1.204, 0.056],
    ],
    10,
    slate,
    0.086,
    'cast',
  );
  for (const s of sides) {
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      for (const x of sides)
        crook(
          o,
          [
            [x * 0.093, 0.301, 0.012],
            [x * 0.079, 0.401, 0.057],
            [x * 0.112, 0.571, 0.064],
            [x * 0.176, 0.791, 0.053],
            [x * 0.103, 1.027, 0.056],
            [x * 0.061, 1.232, 0.042],
          ],
          [0.009, 0.018, 0.021, 0.011, 0.019, 0.006],
          brassWear,
          'bronzed',
          27,
        );
      volute(o, 0, 0.527, 0.131, 0.082, 0.513);
      volute(o, 0, 1.034, 0.107, 0.073, 0.17);
      volute(o, 0, 1.155, 0.082, 0.05, 1.49);
      crook(
        o,
        [
          [-0.119, 0.264, 0.032],
          [0.02, 0.318, 0.107],
          [0.069, 0.409, 0.097],
          [0.003, 0.45, 0.121],
        ],
        [0.012, 0.021, 0.017, 0.005],
        gold,
        'bronzed',
      );
    });
  }
  escapement(o);
  for (const s of sides)
    o.scope([0, 0, 0], straight, [s, 1, 1], () => {
      // Cutwater fins, with curved finger bones and a ribbed enamel gill cover.
      blade(
        o,
        [
          [0.454, 0.514, 0.516, 0.515, 0.001],
          [0.584, 0.449, 0.487, 0.479, 0.017],
          [0.707, 0.296, 0.437, 0.419, 0.024],
          [0.783, 0.163, 0.389, 0.33, 0.027],
          [0.91, 0.089, 0.311, 0.247, 0.039],
          [1.044, 0.042, 0.209, 0.155, 0.024],
          [1.149, 0.073, 0.082, 0.077, 0.001],
        ],
        { edge: brassWear, field: slate, bevel: 0.052, gutter: lead, ridge: bronze, fuller: false, samples: 36 },
      );
      for (let j = 0; j < 4; j++) {
        const y = 0.802 - 0.059 * j,
          x = 0.207 + 0.067 * j;
        crook(
          o,
          [
            [0.105, 1.064, 0.021],
            [x * 0.829, 0.917 - 0.039 * j, 0.025],
            [x, y, 0.013],
            [x + 0.018, y - 0.018, 0.004],
          ],
          [0.006, 0.009, 0.007, 0.00052],
          j % 2 ? bronze : pewter,
          'cast',
          13,
        );
      }
      const cover = (u, v, d = 0) => {
        const w = 0.206 * Math.pow(sin(pi * v), 0.69);
        return [
          0.105 - 0.063 * v + u * w,
          0.616 + 0.579 * v + 0.102 * (u - 1) * sin(pi * v),
          0.018 + (0.01 + 0.103 * sin(pi * v)) * (1 - 0.889 * u * u) + d,
        ];
      };
      o.patch(12, 23, (u, v) => cover(u, v), alga, 'inlay');
      for (const k of [0, 1]) edge(o, (t) => cover(k, t), [0.007, 0.017, 0.011, 0.008], brassWear, 'bronzed', 28);
      for (let i = 0; i < 6; i++) edge(o, (t) => cover(t, 0.203 + 0.112 * i - 0.189 * t * t, 0.002), [0.006, 0.0071, 0.003], gold, 'keen', 10);
      // Rails and sliding brass stops behind the rotating gear.
      o.scope([0.068, 0, -0.163], straight, 1, () => {
        tube(o, 0.397, 1.264, 0.019, pewter, 'steel', 0.019, 9);
        for (const y of [0.547, 0.842, 1.179]) collar(o, y, 0.028, 0.041, brassWear, polished);
      });
      for (const y of [0.488, 1.146])
        crook(
          o,
          [
            [0.045, y, -0.031],
            [0.117, y, -0.119],
            [0.073, y, -0.163],
          ],
          [0.018, 0.024, 0.013],
          bronze,
          'bronzed',
        );
    });
  articulated(
    o,
    'spring',
    () => {
      o.scope([0, 0, -0.18], straight, 1, () => twirl(o, 0.479, 1.156, 0.044, 14.47, 0.009, polished, 'keen'));
    },
    [0, 0.479, -0.18],
  );
  line(o, rope, 0, -0.175);
  shoot(o, () => {
    o.scope([0, 0, -0.18], straight, 1, () => tube(o, 0.201, 1.233, 0.019, tempered, 'steel', 0.022, 12));
    crook(
      o,
      [
        [0, 1.209, -0.18],
        [0, 1.267, -0.096],
        [0, 1.314, 0.003],
      ],
      [0.027, 0.048, 0.051],
      bronze,
      'bronzed',
    );
    o.lathe(
      [
        [1.189, 0.051],
        [1.224, 0.124],
        [1.241, 0.134],
        [1.31, 0.066],
        [1.423, 0.046],
        [1.879, 0.001],
      ],
      brassWear,
      'keen',
      12,
    );
    for (const s of sides) {
      crook(
        o,
        [
          [s * 0.137, 1.216, 0.019],
          [s * 0.056, 1.278, 0.079],
          [s * 0.017, 1.366, 0.059],
          [0, 1.757, 0.013],
        ],
        [0.017, 0.013, 0.01, 0.0007],
        gold,
        'keen',
        19,
      );
      o.scope([s * 0.068, 1.319, 0.031], [0, s * 0.97, 0], 1, () => cabochon(o, [0, 0, 0], 0.038, blue, false, gold));
    }
  });
}
