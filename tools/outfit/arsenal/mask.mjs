/** Board mask. Open-back facepieces. Measure all hardware relative to the plane
 * of the keeper's lenses. The leather and the rims are separate shells. */
import { tau, pi, sin, cos, abs, arc, lerp, sides, buckle } from '../sculpt.mjs';
import {
  smooth,
  bell,
  clamp,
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
} from './craft.mjs';
const axis = [pi / 2, 0, 0],
  ebony = 0x141411,
  rim = 0xa69a7c;
export default function sculpt(o, id) {
  const ear = id === 'mask_ear',
    range = id === 'mask_range';
  o.scope(
    [0, 1.66, 0],
    [0, 0, 0],
    1,
    () => {
      const base = ear ? dye(0x17231f, 0x3c5340) : range ? dye(0x552b1b, 0xb77540) : dye(0x303a32, 0x857456, 0.27);
      // Left/right seams bow in at the temples. Spline ends cover the original respirator.
      const shell = (a, v, e = 0) => {
        const jaw = (1 - v) ** 1.3,
          tip = bell(a / 0.51),
          w = sin(a * 1.31);
        const x = (0.141 - 0.049 * jaw + 0.006 * sin(v * 13)) * w;
        const y = lerp(-0.099 - 0.054 * tip, 0.053 + 0.014 * tip, v) - 0.007 * abs(w) + 0.003 * cos(a * 11) * (1 - v) ** 4;
        const z =
          0.045 + (0.129 + 0.036 * jaw + 0.018 * tip * (1 - v)) * cos(a * 1.433) + 0.008 * sin(12 * a) * bell((v - 0.49) / 0.32) * (a * a);
        return [x + e * w, y, z + e * cos(a)];
      };
      o.patch(46, 26, (u, v) => shell(2 * u - 1, v), base, 'hide');
      for (const v of [0, 1]) {
        edge(o, (t) => shell(2 * t - 1, v), 0.0049, range ? brown : gun, 'hide', 40);
        stitch(o, (t) => shell(2 * t - 1, v ? 0.95 : 0.05, 0.0023), 33, thread);
      }
      for (const s of sides) {
        edge(o, (t) => shell(s, t), 0.0035, leather, 'hide', 22);
        for (const f of [-1, 1]) {
          const band = (u, v) => {
            const a = lerp(1.0, pi, u);
            return [
              (s * 0.151 + 0.009 * s * sin(a) - s * 0.016 * (1 - smooth(0, 0.18, u))) * sin(a),
              0.026 * (v - 0.5) +
                (range ? lerp(-0.027 + 0.048 * f, -0.031, u) + 0.022 * f * sin(pi * u) : lerp(-0.027 + 0.048 * f, -0.033 + 0.063 * f, u)),
              0.175 * cos(a) - 0.006,
            ];
          };
          o.patch(31, 5, band, wornHide, 'hide', s < 0);
          for (const v of [0, 1]) edge(o, (t) => band(t, v), 0.0018, 0x401d0b, 'hide', 30);
          stitch(o, (t) => band(t, 0.81), 33, thread);
          const q = range ? 0.62 : 0.88;
          o.scope(band(q, 0.5), [0, s * lerp(1, pi, q), range ? s * f * 0.31 : 0], 1, () => buckle(o, 0, 0, 0.005, 0.035, 0.034));
          rivet(o, band(0, 0.5), 0.0068, brass, [0, s * 1.05, 0]);
        }
      }
      if (!range) {
        const crown = (u, v) => [(v - 0.5) * 0.033, 0.032 + 0.15 * sin(pi * u), 0.179 * cos(u * pi)];
        o.patch(44, 5, crown, ear ? steel : leather, ear ? 'metal' : 'hide');
        for (const v of [0, 1]) edge(o, (t) => crown(t, v), 0.0014, ear ? rim : brown, 'hide', 38);
        rivet(o, [0, 0.048, 0.179], 0.0077, brass);
      } else {
        o.box([0, -0.032, -0.182], [0.047, 0.045, 0.012], leather, 'hide', 0.008);
        for (const s of sides) for (const t of sides) rivet(o, [s * 0.015, -0.032 + 0.015 * t, -0.188], 0.0042, brass, [0, pi, 0]);
      }
      if (ear) {
        const visor = (u, t, e = 0) => {
          const a = (u - 0.5) * 2.27;
          return [(0.131 + e) * sin(a), 0.043 * t - 0.024 + 0.011 * bell(a / 0.26) + 0.005 * cos(a * 1.8), (0.145 + e) * cos(a) + 0.044];
        };
        o.patch(56, 10, (u, v) => visor(u, v), dye(0xa1500f, 0xf7a642), 'lens');
        for (const v of [0, 1]) {
          edge(o, (t) => visor(t, v), 0.0068, steel, 'metal', 42);
          edge(o, (t) => visor(t, v, 0.005), 0.0016, 0xe4ca92, 'gild', 42);
        }
        o.patch(42, 6, (u, t) => add(visor(u, 1, 0.004), 0, 0.036 * t, -0.007 * t), dye(0xa99c82, 0x6d4d38, 0.46), 'metal');
        for (const s of sides) {
          rivet(o, [0.108 * s, 0.036, 0.134], 0.007, brass, [0, 0.92 * s, 0]);
          o.scope([s * 0.144, -0.031, 0.035], [0, s * 1.345, 0], 1, () => {
            o.oval([0, 0, 0], [0.078, 0.09, 0.038], 0x291915, 'hide', [0, 0, 0], 28);
            for (let k = 0; k < 5; k++) {
              const r = 0.069 - 0.012 * k;
              o.disc([0, 0, 0.024 + 0.008 * k], r, 0.013, verdigris, 'metal', axis, 36, r - 0.0045);
              o.ring([0, 0, 0.031 + 0.008 * k], r - 0.004, 0.00161, honey, 'gild');
            }
            cord(o, (t) => [0.073 * cos(tau * t), 0.083 * sin(tau * t), 0.015], 0.0041, oldCord, 54);
          });
        }
      } else
        for (const s of sides) {
          const main = range && s === -1;
          const r = range && !main ? 0.038 : 0.049,
            len = main ? 0.095 : range ? 0.041 : 0.026;
          o.scope([0.056 * s, 0.004, 0.152], [0, 0.215 * s, 0], 1, () => {
            const lip = range ? brass : 0x231e1a;
            o.disc([0, 0, len / 2], r, 0.021 + len, range ? verdigris : ebony, 'metal', axis, 42, r * 0.92);
            for (let k = 0; k < 4; k++) o.ring([0, 0, 0.005 + (len / 3) * k], r - 0.002 * k, 0.0036, lip, 'metal', [0, 0, 0], 40);
            o.oval([0, 0, len + 0.011], [r * 0.8, r * 0.8, 0.006], range ? 0x061b28 : 0x4d7063, 'lens', [0, 0, 0], 26);
            o.ring([0, 0, len + 0.013], r * 0.81, 0.0031, range ? honey : gun, 'gild');
            if (range) {
              for (let j = 0; j < 44; j++) {
                const a = (j * tau) / 44;
                o.line(
                  [
                    [0.84 * r * cos(a), 0.84 * r * sin(a), len + 0.0155],
                    [r * 0.92 * cos(a), r * 0.92 * sin(a), len + 0.0155],
                  ],
                  0.00077,
                  black,
                  'hide',
                  1,
                  4,
                );
              }
              for (let k = 0; k < 2; k++) {
                const c = cos((k * pi) / 2),
                  t = sin((k * pi) / 2);
                o.line(
                  [
                    [-r * 0.76 * c, -r * 0.76 * t, len + 0.017],
                    [r * 0.76 * c, r * 0.76 * t, len + 0.017],
                  ],
                  0.00043,
                  salt,
                  'gild',
                  2,
                );
                for (let j = -2; j <= 2; j++)
                  o.line(
                    [
                      [j * 0.009 * c - 0.003 * t, j * 0.009 * t - 0.003 * c, len + 0.017],
                      [j * 0.009 * c + 0.003 * t, j * 0.009 * t + 0.003 * c, len + 0.017],
                    ],
                    0.00056,
                    salt,
                    'gild',
                    2,
                  );
              }
            }
            if (main) {
              o.line(
                [
                  [0, 0.038, len * 0.18],
                  [0, 0.047, len * 0.25],
                  [0, 0.047, len * 0.65],
                ],
                0.007,
                brass,
                'metal',
                5,
                8,
              );
              o.scope([0, 0.049, len * 0.57], [0.35, 0, 0], 1, () => {
                o.ring([0, 0.035, 0], 0.034, 0.0036, brass, 'gild');
                o.oval([0, 0.035, 0], [0.033, 0.033, 0.002], 0x99a4a0, 'glass');
                o.line(
                  [
                    [-0.012, 0, 0],
                    [0.012, 0, 0],
                  ],
                  0.0054,
                  honey,
                  'metal',
                  3,
                );
              });
            }
          });
        }
      if (ear || range) {
        const n = ear ? 7 : 3,
          half = ear ? 0.056 : 0.041;
        const grille = (u, v) => {
          const x = 2 * u - 1,
            q = abs(x);
          return [half * x, lerp(-0.137 + q * 0.036, -0.018 - 0.031 * q, v), 0.233 - 0.031 * (v - 0.29) ** 2 - 0.022 * x * x];
        };
        for (const f of [0, 1]) {
          for (const side of [false, true])
            o.patch(
              25,
              4,
              (u, v) => {
                const p = side ? grille(u, f) : grille(f, u);
                return add(p, 0, 0, -0.047 * v);
              },
              0x564837,
              'metal',
            );
        }
        o.patch(26, 9, grille, ear ? tar : dye(0x887964, 0x3f2e1c), 'metal');
        for (const v of [0, 1]) {
          edge(o, (t) => grille(t, v), 0.0047, rim, 'metal', 18);
          edge(o, (t) => grille(v, t), 0.0035, steel, 'metal', 10);
          rivet(o, grille(v ? 0.937 : 0.063, 0.137), 0.0045, brass);
        }
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n;
          if (ear) edge(o, (t) => grille(i / n, t), 0.0032, rim, 'metal', 11);
          else edge(o, (t) => add(grille(0.23 + u * 0.54, 0.17 + t * 0.612), 0, 0, 0.0012), 0.0037, black, 'soot', 11);
        }
        rivet(o, grille(0.5, 0.908), 0.0038, brass);
      } else respirator(o);
    },
    'head',
  );
}
function respirator(o) {
  for (const s of sides) {
    o.scope([0.076 * s, -0.071, 0.149], [0.31, s * 0.53, 0], 1, () => {
      o.disc([0, 0, 0.012], 0.023, 0.028, verdigris, 'metal', axis);
      o.ring([0, 0, 0.025], 0.021, 0.0028, brass, 'gild');
      for (let j = 0; j < 5; j++) o.disc([0.012 * cos((tau * j) / 5), 0.012 * sin((tau * j) / 5), 0.027], 0.0043, 0.002, tar, 'hide', axis, 10);
    });
  }
  o.scope([0, -0.093, 0.183], [0.739, 0, 0], 1, () => {
    o.disc([0, 0, 0.034], 0.043, 0.083, brass, 'metal', axis);
    o.disc([0, 0, 0.075], 0.051, 0.096, dye(0x993416, 0x674227), 'metal', axis, 38);
    for (let i = 0; i < 20; i++) {
      const a = (i * tau) / 20;
      o.line(
        [
          [0.05 * cos(a), 0.05 * sin(a), 0.043],
          [0.05 * cos(a), 0.05 * sin(a), 0.11],
        ],
        0.00341,
        0xb7632b,
        'metal',
        2,
      );
    }
    for (const z of [0.012, 0.025, 0.038, 0.113, 0.123]) o.ring([0, 0, z], 0.05, 0.0032, z < 0.02 ? tar : brass, 'metal');
    for (let i = 0; i < 7; i++)
      o.disc([i ? 0.025 * cos((i * tau) / 6) : 0, i ? 0.025 * sin((i * tau) / 6) : 0, 0.124], 0.009, 0.002, black, 'hide', axis, 14);
  });
  const tube = (t) => [0.067 + 0.116 * sin(t * 1.966), -0.106 - 0.049 * sin(t * pi) + 0.082 * t, 0.161 - 0.241 * t * t];
  o.line(arc(47, tube), (t) => 0.0163 + 0.0022 * cos(t * tau * 28), 0x271e19, 'hide', 129, 12);
  o.scope(tube(0.675), [0.458, 0.189, 0], 1, () => {
    o.oval([0, 0, 0], [0.039, 0.043, 0.078], wornHide, 'hide', [0, 0, 0], 25);
    edge(o, (t) => [0.039 * cos(t * tau), 0, 0.078 * sin(t * tau)], 0.0014, thread, 'linen', 27);
    for (const s of sides) o.ring([0, 0, 0.061 * s], 0.024, 0.004, brass, 'gild');
  });
  o.box([0, -0.036, -0.181], [0.078, 0.171, 0.012], 0x293228, 'hide', 0.008);
  o.line([tube(1), [0.139, -0.036, -0.125], [0.039, -0.051, -0.18]], 0.014, leather, 'hide', 12);
  o.ring(tube(1), 0.017, 0.003, brass, 'gild');
  o.line([tube(0), [0.063, -0.106, 0.174], [0.031, -0.089, 0.187]], 0.016, ebony, 'hide', 12);
  for (const s of sides) {
    o.line(
      [
        [0.084 * s, -0.088, 0.124],
        [0.148 * s, -0.1, 0.011],
        [0.12 * s, -0.102, -0.098],
        [0.016 * s, -0.11, -0.173],
      ],
      0.011,
      wornHide,
      'hide',
      22,
    );
    rivet(o, [s * 0.024, -0.107, -0.185], 0.006, brass, [0, pi, 0]);
  }
}
