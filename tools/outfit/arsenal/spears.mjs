import { splitFlint, pennon, wave, cheek, beak, crestProof } from '../dye/spears.mjs';
import { Vector3 } from 'three';
import { pi, tau, sin, cos, lerp, arc, rand, sides } from '../sculpt.mjs';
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
  pewter,
  silver,
  blood,
  oak,
  rope,
} from './forge.mjs';

const corroded = dye(0x473621, 0x53a096, 0.61);
const agedBronze = dye(0x153238, 0x428e82, 0.66);
function lobes(o, y, r, h, n, c, e) {
  const frame = (u, v, d = 0) => {
    const a = u * tau,
      f = sin(pi * v) ** 0.68,
      s = f * (r - 0.014 * Math.pow(0.5 + 0.5 * cos(a * n), 4)) + d;
    return [s * sin(a), y + (v - 0.5) * h, s * cos(a)];
  };
  o.patch(n * 6, 12, (u, v) => frame(u, v), c, 'cast', false, true);
  for (let i = 0; i < n; i++) edge(o, (t) => frame(i / n, 0.12 + 0.76 * t, 0.007), [0.002, 0.0045, 0.006, 0.002], e, 'bronzed', 9);
}
export function trident(o, grade = 0) {
  // Raised diamond scales lap toward the butt. The gilt edge remains exposed under the next row.
  scales(o, -0.415, 0.465, 0.059, dye(0x235366, 0x76aeac, 0.54), polished, 10, 5);
  collar(o, -0.431, 0.091, 0.074, bronze, gold, 'bronzed', 10);
  lobes(o, -0.529, 0.104, 0.173, 9, alga, brassWear);
  hoop(o, -0.531, 0.098, 0.017, gold);
  hoop(o, -0.559, 0.094, 0.006, brassWear);
  o.lathe(
    [
      [-0.66, 0.002],
      [-0.632, 0.025],
      [-0.615, 0.029],
      [-0.608, 0.047],
      [-0.597, 0.05],
      [-0.58, 0.039],
    ],
    brassWear,
    'bronzed',
    14,
  );
  o.lathe(
    [
      [0.395, 0.053],
      [0.412, 0.088],
      [0.485, 0.093],
      [0.515, 0.081],
      [0.578, 0.085],
      [0.63, 0.103],
      [0.688, 0.098],
      [0.783, 0.056],
    ],
    corroded,
    'cast',
  );
  collar(o, 0.452, 0.104, 0.079, bronze, gold);
  twirl(o, 0.407, 0.515, 0.099, 2.55, 0.009, gold, 'bronzed');
  hoop(o, 0.59, 0.102, 0.014, gold);
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    edge(
      o,
      (t) => {
        const r = 0.088 + 0.012 * t;
        return [r * sin(a + 0.12 * t), 0.49 + 0.092 * t, r * cos(a + 0.12 * t)];
      },
      [0.005, 0.009, 0.004],
      i % 2 ? bronze : polished,
      'bronzed',
      5,
    );
  }
  // The middle tine is almost square in section. The ridge becomes the point of the crown.
  blade(
    o,
    [
      [0.965, -0.107, 0.107, 0, 0.046],
      [1.076, -0.054, 0.054, 0, 0.05],
      [1.161, -0.031, 0.031, 0, 0.032],
      [1.433, -0.029, 0.029, 0, 0.026],
      [1.46, -0.06, 0.06, 0, 0.039],
      [1.504, -0.047, 0.047, 0, 0.036],
      [1.693, -0.012, 0.012, 0, 0.013],
      [1.753, -0.0004, 0.0004, 0, 0.0005],
    ],
    { field: corroded, edge: gold, ridge: polished, gutter: deep, hollow: 0.56, bevel: 0.207, samples: 39 },
  );
  for (let i = 0; i < 4; i++) hoop(o, 1.16 + i * 0.061, 0.033 - i * 0.00086, 0.0046, gold, 'bronzed', 15);
  const crown = [
    [0, 0.573],
    [0.047, 0.62],
    [0.04, 0.744],
    [0.084, 0.818],
    [0.205, 0.855],
    [0.297, 0.824],
    [0.32, 0.862],
    [0.292, 0.905],
    [0.188, 0.916],
    [0.023, 1.064],
    [0, 1.096],
  ];
  if (grade) crestProof(o, grade);
  const outline = [
    ...crown,
    ...crown
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
  o.poly(outline, 0.068, corroded, 'cast', 0, 0.012);
  for (const s of sides)
    o.scope([0, 0, 0], straight, [s, 1, 1], () => {
      const affected = grade && (s === -1 || grade === 4);
      const swell = grade < 2 || !affected ? 0 : ((grade - 1) / 3) * (s < 0 ? 1 : 0.46);
      // Lower arches frame the pair of actual openings below the eye.
      crook(
        o,
        [
          [0.053, 0.617],
          [0.126 + swell * 0.052, 0.697 - swell * 0.088],
          [0.211 + swell * 0.08, 0.758 - swell * 0.094],
          [0.283 + swell * 0.086, 0.804 - swell * 0.046],
          [0.327 + swell * 0.057, 0.88],
          [0.347, 0.923],
        ],
        [0.063, 0.04 + swell * 0.018, 0.023 + swell * 0.027, 0.036 + swell * 0.03, 0.041 + swell * 0.027, 0.024],
        swell > 0.5 ? agedBronze : bronze,
        'cast',
        27,
        12,
      );
      crook(
        o,
        [
          [0.273, 0.847],
          [0.319, 0.843],
          [0.327, 0.802],
          [0.307, 0.774],
        ],
        [0.036, 0.031, 0.02, 0.0008],
        brassWear,
        'bronzed',
      );
      crook(
        o,
        [
          [0.211, 0.931],
          [0.31, 0.893],
          [0.37, 0.935],
          [0.359, 1.004],
          [0.306, 1.015],
          [0.251, 0.982],
          [0.193, 0.944],
        ],
        [0.045, 0.038, 0.044, 0.034, 0.027, 0.022, 0.022],
        corroded,
        'cast',
        30,
        12,
      );
      // Recurved swept outer tine, sharpened on both sides. The throat curls back over the arch.
      const tine = [
        [0.881, 0.323, 0.337, 0.33, 0.007],
        [0.946, 0.352, 0.424, 0.396, 0.04],
        [1.04, 0.277, 0.463, 0.392, 0.055],
        [1.137, 0.288, 0.447, 0.373, 0.048],
        [1.254, 0.242, 0.379, 0.29, 0.043],
        [1.347, 0.209, 0.307, 0.237, 0.038],
        [1.428, 0.225, 0.266, 0.243, 0.029],
        [1.525, 0.284, 0.293, 0.289, 0.009],
        [1.556, 0.328, 0.329, 0.3285, 0.0008],
      ];
      if (affected) wave(o, grade, s, tine);
      else
        blade(o, tine, {
          field: alga,
          edge: polished,
          ridge: brassWear,
          gutter: deep,
          bevel: 0.142,
          hollow: 0.723,
          samples: 48,
          chips: [
            [1.219, 0.011, -0.0065],
            [1.234, 0.005, -0.004],
            [1.112, 0.009, 0.0045],
          ],
        });
      crook(
        o,
        [
          [0.332, 1.058],
          [0.241, 0.964],
          [0.169, 0.955],
          [0.079, 0.981],
          [0.023, 1.055],
        ],
        [0.067, 0.037, 0.035, 0.03, 0.049],
        corroded,
        'cast',
        22,
        9,
      );
      crook(
        o,
        [
          [0.236, 0.966],
          [0.186, 1.015],
          [0.203, 1.064],
        ],
        [0.027, 0.018, 0.0005],
        brassWear,
        'bronzed',
      );
      for (const z of sides)
        o.scope([0, 0, 0], straight, [1, 1, z], () => {
          const trim = (path, w, c = gold, m = 'bronzed', n = 18) => crook(o, path, w, c, m, n);
          trim(
            [
              [0.051, 0.586, 0.071],
              [0.126 + swell * 0.052, 0.694 - swell * 0.088, 0.04],
              [0.211 + swell * 0.08, 0.758 - swell * 0.094, 0.022],
              [0.311 + swell * 0.073, 0.821 - swell * 0.038, 0.034],
              [0.33 + swell * 0.057, 0.887, 0.044],
            ],
            [0.014, 0.009, 0.009, 0.012, 0.006],
          );
          trim(
            [
              [0.012, 0.583, 0.081],
              [0.019, 0.74, 0.056],
              [0.083, 0.821, 0.054],
              [0.168, 0.857, 0.054],
              [0.235, 0.878, 0.053],
              [0.32, 0.857, 0.041],
            ],
            [0.011, 0.015, 0.016, 0.011, 0.005],
          );
          trim(
            [
              [0.013, 0.72, 0.057],
              [0.033, 0.76, 0.052],
              [0.062, 0.821, 0.057],
              [0.057, 0.846, 0.062],
              [0.027, 0.816, 0.06],
              [0.041, 0.806, 0.059],
            ],
            [0.003, 0.011, 0.012, 0.009, 0.006, 0.0015],
            alga,
          );
          if (!affected || grade < 3)
            trim(
              [
                [0.018, 1.087, 0.051],
                [0.076, 1.002, 0.047],
                [0.166, 0.964, 0.035],
                [0.23, 0.978, 0.037],
                [0.316, 1.064, 0.055],
                [0.359, 1.126, 0.053],
              ],
              [0.008, 0.009, 0.013, 0.006, 0.011, 0.001],
            );
          trim(
            [
              [0.211, 0.92, 0.046],
              [0.301, 0.897, 0.046],
              [0.361, 0.937, 0.048],
              [0.348, 0.996, 0.044],
              [0.301, 1.005, 0.034],
              [0.219, 0.95, 0.029],
            ],
            [0.011, 0.017, 0.013, 0.012, 0.011, 0.005],
            polished,
          );
          trim(
            [
              [0.373, 0.94, 0.038],
              [0.433, 1.03, 0.025],
              [0.418, 1.139, 0.033],
              [0.321, 1.278, 0.029],
              [0.279, 1.355, 0.022],
              [0.276, 1.483, 0.01],
            ],
            [0.011, 0.008, 0.011, 0.009, 0.005, 0.0005],
            gold,
            'keen',
            32,
          );
          if (affected && grade >= 3) {
            // The cutting rail follows the outer crest, retaining its
            // calibrated upper end. Leave the opening completely clear.
            const g = o.parts.at(-1).g,
              p = g.attributes.position;
            const inverse = o.matrix.clone().invert();
            const point = new Vector3();
            for (let k = 0; k < p.count; k++) {
              point.fromBufferAttribute(p, k).applyMatrix4(inverse);
              const y = point.y,
                follow = smooth(1.43, 1.389, y);
              if (!follow) continue;
              const [, rim] = profile(tine, y);
              const turn = Math.sin(Math.PI * clamp((y - 0.897) / 0.56));
              const band = (s < 0 ? (grade === 3 ? 0.052 : 0.072) : 0.047) * turn;
              point.x = lerp(point.x, rim + band + 0.13 * (point.x - rim), follow);
              point.z = lerp(point.z, 0.008 + 0.43 * point.z, follow);
              p.setXYZ(k, ...point.applyMatrix4(o.matrix).toArray());
            }
            g.computeVertexNormals();
          }
          if (!affected || grade < 3)
            trim(
              [
                [0.421, 1.055, 0.041],
                [0.372, 1.082, 0.062],
                [0.343, 1.156, 0.052],
                [0.31, 1.206, 0.049],
              ],
              [0.002, 0.013, 0.008, 0.0005],
              gold,
            );
          for (let i = 0; i < 4; i++)
            o.pin(
              [0.139 + 0.037 * i + swell * (0.052 + 0.011 * i), 0.709 - swell * 0.087 + 0.034 * i - 0.004 * i * i, 0.035 - i * 0.003],
              0.0073 - i * 0.0007,
              polished,
              'keen',
            );
          const upper = [
            [0, 1.021, 0.055],
            [0.08, 0.988, 0.064],
            [0.197, 0.918, 0.064],
            [0.261, 0.9, 0.051],
            [0.31, 0.883, 0.043],
          ];
          trim(upper, [0.034, 0.031, 0.024, 0.019, 0.008], deep, 'cast');
          trim(
            upper.map((p) => add(p, 0, 0.01, 0.024)),
            [0.023, 0.017, 0.018, 0.01, 0.0012],
            gold,
          );
          trim(
            [
              [0, 0.798, 0.057],
              [0.074, 0.822, 0.066],
              [0.171, 0.894, 0.065],
              [0.24, 0.9, 0.062],
            ],
            [0.022, 0.021, 0.013, 0.004],
            polished,
          );
        });
    });
  cabochon(o, [0, 0.909, 0.052], 0.102, 0x009666, true, bronze, 0.99);
  // The back carries a chased leaf and maker's compass, never a second eye.
  o.scope([0, 0.909, -0.05], [0, pi, 0], 1, () => {
    o.poly(
      [
        [0, 0.112],
        [0.156, 0],
        [0, -0.114],
        [-0.156, 0],
      ],
      0.025,
      alga,
      'cast',
      0,
      0.008,
    );
    star(o, [0, 0, 0.022], 0.092, gold, 8, 0, 0.008);
    o.pin([0, 0, 0.03], 0.025, salt, 'shell');
    for (const s of sides)
      crook(
        o,
        [
          [0, 0.089, 0.024],
          [0.133 * s, 0, 0.025],
          [0, -0.089, 0.024],
        ],
        [0.001, 0.007, 0.0005],
        polished,
      );
  });
}

/** Knapped blade. Flake scars resolve to actual planes on both faces. */
function flint(o, rows, flintColor, grade, boar = false) {
  const ny = 17,
    nx = 8;
  const stone = (side, i, j) => {
    const u = i / nx,
      t = j / ny;
    const v = Math.min(1, Math.max(0, t + (i > 0 && i < nx && j > 0 && j < ny ? (rand(i * 57 + j) - 0.5) * 0.041 : 0)));
    const y = lerp(rows[0][0], rows.at(-1)[0], v),
      [r, d] = profile(rows, y);
    const off = rand(i * 53 + j * 995);
    const a = 2 * u - 1 + (i && i < nx ? (off - 0.5) * 0.153 : 0),
      fine = 1 - 0.08 * Math.abs(a) * Math.abs(a) * off;
    return [
      r * a * fine,
      y,
      (i === 0 || i === nx ? 0 : 1) * side * d * (1 - 0.65 * Math.abs(a)) * (0.8 + 0.2 * off + 0.21 * sin(i * 5 + j * 148)),
    ];
  };
  if (grade) return splitFlint(o, grade, boar, stone, flintColor, rows[0][0], rows.at(-1)[0]);
  for (const side of sides) {
    const g = o.patch(nx, ny, (_u, _t, i, j) => stone(side, i, j), flintColor, 'coal', side < 0);
    const surface = g.toNonIndexed();
    surface.computeVertexNormals();
    const index = Array.from({ length: surface.attributes.position.count }, (_, i) => i);
    surface.setIndex(index);
    surface.userData = {};
    o.parts.at(-1).g = surface;
    for (let j = 0; j < ny - 1; j++) {
      for (const s of sides) {
        const i = s < 0 ? 0 : nx,
          k = j * (nx + 1) + i,
          pos = g.attributes.position;
        const local = o.matrix.clone().invert();
        const read = (p) => new Vector3().fromBufferAttribute(pos, p).applyMatrix4(local).toArray();
        const point = read(k);
        crook(o, [point, read(k - s), read(k - s * 2 + nx + 1)], [0.001, 0.0024, 0.0002], j % 3 === 0 ? pewter : 0x837a6b, 'steel', 4, 4);
      }
    }
  }
}
function knotted(o, y, r, c, size = 1) {
  o.scope([0, y, 0], straight, size, () => {
    for (let i = 0; i < 3; i++) {
      const a = i * pi * 0.55;
      o.scope([0, (i - 1) * 0.027, 0], [0.22 * cos(a), 0, 0.29 * sin(a)], 1, () => {
        twirl(o, -0.015, 0.014, r + 0.007 * i, 1.086, 0.019, c, 'twine', a);
      });
    }
    for (const s of sides)
      crook(
        o,
        [
          [s * 0.061, 0.044, r * 0.93],
          [s * 0.087, 0.016, r * 1.102],
          [s * 0.065, -0.046, r * 1.083],
          [0, 0, r * 1.301],
          [-s * 0.057, 0.024, r * 1.056],
          [-s * 0.089, -0.103, r * 0.796],
          [-s * 0.072, -0.179, r * 0.69],
        ],
        [0.012, 0.024, 0.021, 0.017, 0.003],
        c,
        'twine',
        21,
        7,
      );
  });
}
export function short_spear(o, grade = 0) {
  const bone = dye(0xd6b585, 0x805937, 0.45),
    raw = dye(0x362c28, 0x908571, 0.48);
  o.lathe(
    [
      [-0.458, 0.001],
      [-0.454, 0.062],
      [-0.39, 0.074],
      [-0.281, 0.063],
      [0.04, 0.059],
      [0.27, 0.065],
      [0.429, 0.059],
      [0.736, 0.077],
      [0.796, 0.058],
    ],
    bone,
    'wood',
    26,
    0.88,
  );
  collar(o, -0.408, 0.079, 0.109, bronze, polished, 'cast');
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18 + rand(j) * 0.14;
    edge(
      o,
      (t) => {
        const y = 0.54 * t - 0.311,
          r = 0.064 + 0.002 * cos(7 * t + a);
        return [r * sin(a + 0.04 * t), y, r * cos(a + 0.04 * t)];
      },
      [0.0003, 0.00174, 0.0001],
      j % 3 ? 0x98764e : 0x794c2b,
      'wood',
      8,
    );
  }
  twirl(o, -0.121, 0.096, 0.068, 6.31, 0.015, rope);
  twirl(o, 0.091, 0.137, 0.07, 1.46, 0.014, rope);
  flint(
    o,
    [
      [0.69, 0.035, 0.021],
      [0.78, 0.116, 0.061],
      [0.937, 0.205, 0.086],
      [1.098, 0.181, 0.083],
      [1.335, 0.11, 0.061],
      [1.568, 0.002, 0.002],
    ],
    raw,
    grade,
  );
  const lozenge = [
    [0, 0.787],
    [-0.089, 0.964],
    [0, 1.21],
    [0.089, 0.964],
  ];
  for (const [k, c, m] of [
    [1.14, deep, 'cast'],
    [1.063, gold, 'bronzed'],
    [0.86, 0xebdcc4, 'shell'],
  ])
    o.poly(
      lozenge.map(([x, y]) => [k * x, 0.971 + (y - 0.971) * k]),
      0.008,
      c,
      m,
      (1.14 - k) * 0.091 + 0.081,
      0.005,
    );
  o.oval([-0.021, 0.983, 0.115], [0.015, 0.088, 0.007], pearl, 'glaze', [0, 0, -0.074], 13);
  // The pearl is a separate object inside a knotted diamond fishing net.
  o.oval([0, 0.52, 0.073], [0.074, 0.102, 0.061], 0xf9ebd6, 'shell', straight, 20);
  o.ring([0, 0.521, 0.092], 0.094, 0.007, bronze, 'bronzed', [0, 0, 0], 24);
  for (const sign of sides)
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6;
      const run = (t) => {
        const theta = a + t * 2.362 * sign,
          r = 0.079 + 0.036 * sin(t * pi) + 0.052 * bell((theta % tau) / 0.68) * sin(pi * t) + 0.003 * sin(14 * t + sign);
        return [r * sin(theta), 0.724 - 0.401 * t + 0.009 * cos(14 * t + a), r * cos(theta)];
      };
      edge(o, run, [0.009, 0.006, 0.006, 0.003], brassWear, 'bronzed', 14);
      for (let j = 1; j < 4; j++) o.oval(run(j * 0.222), [0.009, 0.012, 0.009], gold, 'bronzed', straight, 7);
      if (sign < 0) {
        const p = run(1),
          q = add(p, 0.014 * cos(a), -0.045 - rand(i) * 0.112, 0.025 * sin(a));
        crook(o, [p, add(mix(p, q, 0.61), -0.011, 0.007, 0.008), q], [0.004, 0.003, 0.002], brassWear, 'bronzed');
        o.oval(q, [0.009, 0.019, 0.009], gold, 'bronzed', straight, 8);
      }
    }
  knotted(o, 0.722, 0.117, blood);
}
export function long_spear(o, grade = 0) {
  // Fluted balance weight with a split lip. The tattered pennon has two faces
  // sharing a wind field so that gold stitches stay seated in the folds.
  o.lathe(
    [
      [-0.875, 0.044],
      [-0.761, 0.055],
      [-0.39, 0.059],
      [0.004, 0.054],
      [0.328, 0.051],
      [1.46, 0.042],
      [1.809, 0.053],
    ],
    oil,
    'wood',
    24,
  );
  lobes(o, -0.992, 0.15, 0.326, 12, pewter, silver);
  for (const [y, r, d] of [
    [-0.778, 0.085, 0.083],
    [-0.849, 0.101, 0.062],
    [-1.142, 0.094, 0.071],
    [-1.198, 0.063, 0.045],
    [1.426, 0.068, 0.054],
    [1.815, 0.076, 0.078],
  ])
    collar(o, y, r, d, tempered, silver, 'steel');
  o.lathe(
    [
      [-1.299, 0.001],
      [-1.25, 0.039],
      [-1.226, 0.034],
      [-1.202, 0.052],
      [-1.181, 0.047],
    ],
    pewter,
    'steel',
    10,
  );
  binding(o, -0.246, 0.214, 0.061, 0x231b1d, 9, 0x755f42, false);
  for (const y of [-0.277, 0.246]) hoop(o, y, 0.058, 0.009, pewter);
  o.lathe(
    [
      [1.784, 0.054],
      [1.86, 0.062],
      [1.91, 0.044],
      [1.981, 0.072],
    ],
    pewter,
    'steel',
    10,
  );
  blade(
    o,
    [
      [1.899, -0.039, 0.039, 0, 0.044],
      [1.974, -0.101, 0.101, 0, 0.078],
      [2.051, -0.078, 0.078, 0, 0.053],
      [2.246, -0.003, 0.003, 0, 0.003],
    ],
    { edge: silver, field: pewter, ridge: polished, fuller: false, bevel: 0.31, samples: 12 },
  );
  if (grade) return pennon(o, grade);
  const flight = (u, v, d = 0) => {
    const notch = (k, w) => bell((v - k) / w);
    const tail =
      1 -
      0.208 * notch(0.581, 0.041) -
      0.295 * notch(0.273, 0.032) -
      0.203 * notch(0.823, 0.044) -
      0.024 * sin(43 * v) -
      0.013 * cos(141 * v);
    const x = u * tail + 0.071 * sin(v * 7) * u * u;
    const wave = 0.029 * sin(x * 9 + 0.77 * v) + 0.022 * sin(x * 18 - 1.03 * v) * x;
    return [
      0.039 + 0.71 * x,
      1.408 + 0.377 * v - 0.211 * x ** 1.52 + 0.034 * sin(6 * x + 1.66 * v) + 0.029 * sin(19 * x + 3 * v) * x,
      wave - 0.074 * sin(4 * x - 0.37 * v) * Math.sqrt(u) + d,
    ];
  };
  o.patch(39, 58, (u, v) => flight(u, v), dye(0x233750, 0x8d9483, 0.38), 'linen');
  for (const v of [0.034, 0.957]) {
    edge(o, (t) => flight(t, v, 0.001), 0.0038, salt, 'twine', 42);
    for (let i = 0; i < 9; i++) {
      const p = flight(0.72 + 0.03 * i, v);
      crook(
        o,
        [p, add(p, 0.022, -0.016, -0.013), add(p, 0.039 + rand(i) * 0.052, -0.034 - rand(i + 19) * 0.027, 0.011)],
        [0.0028, 0.002, 0.0003],
        i % 2 ? salt : 0x584537,
        'linen',
        5,
        4,
      );
    }
  }
  for (const side of sides) {
    for (let i = 0; i < 8; i++) {
      const a = (i * pi) / 4,
        r = i % 2 ? 0.64 : 1;
      const ray = (t, v) =>
        flight(
          0.367 + (sin(a) * t * r + 0.138 * v * (1 - t) * cos(a)) * 0.224,
          0.507 + (cos(a) * t * r - 0.138 * v * (1 - t) * sin(a)) * 0.413,
          0.004 * side,
        );
      o.patch(2, 11, (u, v) => ray(v, 2 * u - 1), pearl, 'linen');
    }
    const p = flight(0.367, 0.507, 0.006 * side);
    o.pin(p, 0.024, gold, 'gild');
  }
  for (const v of [0, 0.38, 0.94]) {
    const y = flight(0, v)[1];
    hoop(o, y, 0.053, 0.009, gold);
    hoop(o, y + 0.019, 0.053, 0.004, bronze);
  }
}

function boar(o) {
  // A cast guard in the shape of a boar, muzzles facing out.
  const acorn = dye(0xa36b2e, 0x544323, 0.34);
  o.scope([0, 0, 0], [0, 0, -pi / 2], 1, () => {
    o.lathe(
      [
        [0.009, 0.061, 0.061],
        [0.101, 0.108, 0.108],
        [0.153, 0.106, 0.089],
        [0.218, 0.126, 0.118, -0.011],
        [0.285, 0.114, 0.101, -0.011],
        [0.327, 0.083, 0.072, -0.016],
        [0.397, 0.057, 0.066, -0.027],
        [0.444, 0.044, 0.062, -0.033],
        [0.469, 0.039, 0.049, -0.039],
      ],
      acorn,
      'bronzed',
      26,
      0.717,
    );
    collar(o, 0.115, 0.119, 0.074, bronze, polished, 'bronzed', 12);
  });
  o.oval([0.442, 0.046, 0], [0.039, 0.062, 0.082], brassWear, 'bronzed', [0, 0, 0.4], 15);
  o.oval([0.322, -0.043, 0], [0.108, 0.04, 0.074], deep, 'rawhide');
  o.oval([0.333, -0.084, 0], [0.097, 0.034, 0.065], brassWear, 'bronzed', [0, 0, -0.27]);
  for (const z of sides)
    o.scope([0, 0, 0], straight, [1, 1, z], () => {
      const eye = [0.303, 0.037, 0.097];
      o.oval(eye, [0.036, 0.017, 0.014], black, 'inlay', [0, 0, -0.461], 11);
      o.pin([0.312, 0.037, 0.112], 0.009, pearl, 'keen');
      crook(
        o,
        [
          [0.234, 0.075, 0.096],
          [0.294, 0.072, 0.113],
          [0.35, 0.029, 0.089],
        ],
        [0.004, 0.015, 0.006],
        gold,
        'bronzed',
      );
      o.poly(
        [
          [0.179, 0.087],
          [0.189, 0.171],
          [0.25, 0.133],
          [0.269, 0.091],
        ],
        0.025,
        brassWear,
        'bronzed',
        0.067,
        0.008,
      );
      o.poly(
        [
          [0.195, 0.117],
          [0.194, 0.158],
          [0.243, 0.115],
        ],
        0.008,
        deep,
        'cast',
        0.089,
        0.003,
      );
      o.oval([0.465, 0.049, 0.039], [0.021, 0.017, 0.013], deep, 'cast', straight, 10);
      for (let i = 0; i < 4; i++) {
        const x = 0.153 + 0.018 * i;
        crook(
          o,
          [
            [x + 0.012, 0.039, 0.107],
            [x, 0.003, 0.116],
            [x - 0.006, -0.077, 0.093],
          ],
          [0.002, 0.009, 0.0003],
          gold,
          'bronzed',
          6,
        );
      }
      crook(
        o,
        [
          [0.332, -0.082, 0.053],
          [0.368, -0.052, 0.081],
          [0.377, -0.007, 0.099],
          [0.347, 0.034, 0.095],
        ],
        [0.015, 0.022, 0.012, 0.0005],
        salt,
        'shell',
        14,
        8,
      );
      crook(
        o,
        [
          [0.401, -0.007, 0.051],
          [0.405, -0.05, 0.058],
        ],
        [0.013, 0.0005],
        pearl,
        'shell',
        4,
      );
      crook(
        o,
        [
          [0.255, -0.019, 0.093],
          [0.302, -0.044, 0.096],
          [0.315, -0.091, 0.07],
        ],
        [0.005, 0.011, 0.001],
        gold,
        'bronzed',
        8,
      );
    });
}
export function boar_spear(o, grade = 0) {
  tube(o, -0.571, 0.842, 0.077, oak, 'wood', 0.07, 24, 6);
  collar(o, -0.51, 0.105, 0.188, brassWear, gold, 'bronzed', 9);
  o.disc([0, -0.606, 0], 0.097, 0.024, brassWear, 'bronzed', straight, 20, 0.108);
  binding(o, -0.384, -0.259, 0.081, blood, 3, 0x984529, false);
  binding(o, 0.362, 0.816, 0.081, blood, 6, 0xb3633d, false);
  flint(
    o,
    [
      [0.8, 0.086, 0.042],
      [0.92, 0.107, 0.053],
      [1.115, 0.229, 0.103],
      [1.267, 0.206, 0.089],
      [1.524, 0.13, 0.066],
      [1.819, 0.003, 0.003],
    ],
    dye(0x443934, 0x91704e, 0.31),
    grade,
    true,
  );
  for (const z of sides)
    o.scope([0, 0, 0], straight, [1, 1, z], () => {
      if (!grade || z === 1)
        crook(
          o,
          [
            [0, 0.834, 0.061],
            [0, 1.115, 0.101],
            [0, 1.31, 0.083],
            [0, 1.808, 0.004],
          ],
          [0.029, 0.024, 0.022, 0.001],
          gold,
          'keen',
          19,
          5,
        );
      for (const s of sides)
        crook(
          o,
          [
            [0.068 * s, 0.452, 0.061],
            [0, 0.524, 0.094],
            [-0.078 * s, 0.596, 0.049],
            [-0.028 * s, 0.659, -0.067],
          ],
          [0.009, 0.013, 0.011, 0.004],
          blood,
          'rawhide',
          10,
        );
    });
  for (const s of sides) o.scope([0, 0.827, 0], straight, [s, 1, 1], () => boar(o));
  // Cross the two bindings round the guard.
  for (const s of sides)
    o.scope([0, 0.818, 0], [0.337 * s, 0, s * 0.747], [1.215, 1, 1.24], () => binding(o, -0.048, 0.054, 0.097, blood, 2, 0xb4583c, false));
}
function rollers(o) {
  // Bone inlay on the curved shaft follows the cylindrical surface, including the back.
  for (let side = 0; side < 2; side++) {
    const point = (x, y, r = 0.069) => [r * sin(x + side * pi), y, r * cos(x + side * pi)];
    for (let j = 0; j < 3; j++) {
      const y = j * 0.247 - 0.363;
      const path = (t) => {
        const a = t * 4.58,
          x = -1.452 + 1.751 * Math.min(1, t * 1.784);
        const r = (1 - t) * 0.642 + 0.105;
        return point(x + r * cos(a - 2), y + 0.153 * t + r * 0.096 * sin(a - 2));
      };
      edge(o, path, [0.003, 0.009, 0.022, 0.013, 0.004], salt, 'shell', 23);
      edge(o, (t) => add(path(t), 0, -0.031), [0.002, 0.003, 0.004, 0.002], polished, 'inlay', 15);
      for (let i = 0; i < 3; i++)
        o.oval(point(0.43 + 0.347 * i, y + 0.149 + 0.021 * cos(5 * i)), [0.007, 0.01, 0.006], pearl, 'shell', straight, 6);
    }
  }
}
export function hook_spear(o, grade = 0) {
  tube(o, -0.563, 0.609, 0.066, 0x113550, 'lacquer', 0.067);
  collar(o, -0.497, 0.097, 0.153, pewter, silver, 'steel', 10);
  tube(o, 0.091, 0.204, 0.07, salt, 'shell');
  for (const y of [0.087, 0.211]) hoop(o, y, 0.069, 0.004, polished);
  rollers(o);
  scales(o, 0.375, 0.837, 0.068, dye(0xc67752, 0xffc494, 0.58), 0x70412d, 6, 6);
  twirl(o, 0.396, 0.832, 0.096, 1.298, 0.012, rope, 'twine');
  collar(o, 0.839, 0.108, 0.084, bronze, polished);
  const socket = [
    [0.859, 0.066],
    [0.89, 0.117],
    [0.939, 0.081],
    [1.044, 0.083],
    [1.119, 0.106],
    [1.252, 0.137],
    [1.292, 0.131],
  ];
  if (grade) cheek(o, grade, socket);
  else o.lathe(socket, tempered, 'steel');
  blade(
    o,
    [
      grade ? [1.104, -0.071, 0.026, 0, 0.066] : [1.104, -0.112, 0.109, 0, 0.105],
      [1.257, -0.174, 0.145, 0, 0.117],
      [1.358, -0.136, 0.108, 0, 0.091],
      [1.478, -0.049, 0.063, 0.009, 0.054],
      [1.766, 0.016, 0.017, 0.0165, 0.001],
    ],
    { edge: silver, ridge: silver, gutter: 0x45352d, field: pewter, samples: 33, bevel: 0.184 },
  );
  // The hook is an open arc with a separate keen lower edge, not a painted motif.
  o.scope([-0.038, 1.304, 0], [0, 0, pi / 2], 1, () => {
    const bill = [
      [-0.087, -0.177, 0.019, -0.042, 0.077],
      [0.102, -0.193, 0.027, -0.035, 0.077],
      [0.175, -0.159, -0.014, -0.054, 0.052],
      [0.291, -0.188, -0.089, -0.132, 0.038],
      [0.408, -0.278, -0.222, -0.248, 0.026],
      [0.459, -0.424, -0.309, -0.36, 0.018],
      [0.482, -0.432, -0.397, -0.413, 0.009],
    ];
    if (grade) beak(o, grade, bill);
    else blade(o, bill, { edge: silver, ridge: pewter, gutter: deep, field: tempered, bevel: 0.236 });
    blade(
      o,
      [
        [0.421, -0.584, -0.577, -0.58, 0.0007],
        [0.452, -0.535, -0.47, -0.487, 0.009],
        [0.465, -0.497, -0.388, -0.414, 0.012],
        [0.477, -0.454, -0.398, -0.427, 0.011],
        [0.484, -0.423, -0.408, -0.411, 0.007],
      ],
      { field: pewter, edge: silver, fuller: false, bevel: 0.34, samples: 15 },
    );
  });
  for (const z of sides)
    o.scope([0, 0, 0], straight, [1, 1, z], () => {
      o.disc([-0.014, 1.233, 0.097], 0.116, 0.063, deep, 'cast', across, 26, 0.121);
      o.ring([-0.014, 1.233, 0.137], 0.11, 0.012, silver, 'keen');
      if (!grade || z === 1) cabochon(o, [-0.014, 1.233, 0.143], 0.085, 0xbd650d, true, polished);
      else o.oval([-0.014, 1.233, 0.123], [0.103, 0.103, 0.037], silver, 'steel', straight, 22);
      for (let i = 0; i < 3; i++) {
        const dx = i * 0.023;
        crook(
          o,
          [
            [-0.436, 1.055, 0.022],
            [-0.294, 1.192 - dx, 0.057],
            [-0.149, 1.278 - dx, 0.093],
            [0.011, 1.401 - dx, 0.081],
            [0.016, 1.67, 0.016],
          ],
          [0.001, 0.009, 0.013, 0.011, 0.0003],
          i % 2 ? silver : pewter,
          'steel',
          22,
        );
        if (grade < 2)
          crook(
            o,
            [
              [-0.044 + dx, 0.877, 0.077],
              [-0.036 + dx, 1.019, 0.086],
              [0.083 + dx, 1.159, 0.095],
              [0.126, 1.298, 0.068],
            ],
            [0.003, 0.007, 0.01, 0.0008],
            i % 2 ? tempered : silver,
            'keen',
            16,
          );
      }
      crook(
        o,
        [
          [-0.073, 0.882, 0.057],
          [-0.077, 1.038, 0.066],
          [-0.172, 1.132, 0.056],
          [-0.279, 1.123, 0.049],
        ],
        [0.007, 0.012, 0.017, 0.0007],
        pewter,
        'bronzed',
        16,
      );
    });
}
