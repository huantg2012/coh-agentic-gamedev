/** Headwear from boards head1 and head2. Positive Z is the lamp keeper's line of sight.
 * All brims reference his eye line at 1.656 m. Leave clearance for a second mask. */
import { tau, pi, cos, sin, abs, arc, lerp, sides, rand, signPow, buckle } from '../sculpt.mjs';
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
} from './craft.mjs';

const felt = dye(0x524941, 0xbaa885, 0.28),
  enamel = dye(0x1b3449, 0xbd9573, 0.29),
  canvas = dye(0xd3922c, 0xf6de94, 0.32);
const hoodCloth = dye(0x20383b, 0x887966, 0.18),
  wool = dye(0x333721, 0xbaa57a, 0.19),
  lampMetal = dye(0x312820, 0xc0925b, 0.35);
const axis = [pi / 2, 0, 0];
const at = (p, a, b, fn) => p.scope(a, b, 1, fn);
export default function sculpt(o, id) {
  o.scope(
    [0, 1.711, 0],
    [0, 0, 0],
    1,
    () => {
      if (id === 'head_hood') return hood(o);
      const d = id.slice(5);
      const tape = d === 'felt',
        hard = d === 'steel',
        rain = d === 'brim',
        lamp = d === 'lamp',
        cap = d === 'leather',
        net = d === 'net';
      const c = { felt, steel: enamel, brim: canvas, lamp: lampMetal, leather: wornHide, net: wool }[d];
      const m = hard || lamp ? 'metal' : cap ? 'hide' : 'linen';
      const H = tape ? 0.158 : rain ? 0.135 : lamp ? 0.163 : net ? 0.137 : cap ? 0.151 : 0.17;
      const r = hard ? 0.152 : net ? 0.15 : 0.145;
      // A hand-blocked, pinched crown for the felt hat, dished steel and seamed canvas elsewhere.
      const crown = (a, t, extra = 0) => {
        const u = cos(a),
          v = sin(a),
          b = (t * pi) / 2,
          sinB = sin(b);
        const p = tape ? cos(b ** 3 / (pi * 0.5) ** 2) : cos(b);
        const gather = rain
          ? 0.007 * sin(a * 9.2 + sinB * 3) + 0.004 * sin(17 * a + t * 3)
          : cap
            ? 0.0022 * cos(7 * a + sinB * 2)
            : 0.001 * cos(6 * a);
        const radius = p * (1 + gather / r) * (1 - (tape ? 0.12 : 0.01) * t);
        const tilt = tape ? -0.017 * u * p ** 2 : rain ? u * 0.015 * p : 0;
        const crease = tape
          ? -0.045 * bell((v * p) / 0.27) * smooth(0.37, 0.91, t) - 0.012 * bell((u * p - 0.57) / 0.19) * smooth(0.21, 0.69, t)
          : 0;
        const depth = tape ? -0.019 * bell((t - 0.62) / 0.16) * bell((u - 0.65) / 0.19) : 0;
        return [
          v * ((r + depth) * radius + extra * p),
          H * (tape ? signPow(sinB, 0.98) : sinB) + crease + tilt + extra * sinB,
          (r + 0.026 + depth) * radius * u + u * extra * p - 0.006 * t + 0.006,
        ];
      };
      o.patch(64, 30, (u, t) => crown(tau * u, t), c, m, false, true);
      if (!tape)
        for (let i = 0; i < (cap ? 4 : net ? 0 : rain ? 6 : 10); i++) {
          const a = (tau * i) / (cap ? 4 : rain ? 6 : 10);
          const fn = (t) => crown(a, t, 1e-3);
          edge(o, fn, cap ? 0.0035 : 0.0025, hard || lamp ? gun : cap ? leather : 0x966125, m, 28);
          if (cap || rain) stitch(o, (t) => crown(a + 0.032, t, 1.7e-3), 22, cap ? flax : tar);
          if (hard) edge(o, (t) => crown(a + 0.017, t, 0.0016), 0.0007, ironRim, 'metal', 18);
        }
      edge(o, (t) => crown(t * tau, 0), 0.005, cap ? tar : leather, 'hide', 68);

      if (!cap && !net) {
        const brim = (a, t) => {
          const side = sin(a),
            u = cos(a),
            v = abs(side);
          const p = crown(a, 0),
            q = rain ? 0.066 + 0.029 * (1 - u) : lamp ? 0.022 + 0.064 * Math.max(0, u) ** 3 : tape ? 0.049 + 0.009 * u : 0.026;
          const droop = rain ? 0.125 - 0.09 * u + 0.012 * sin(7 * a) : tape ? 0.019 * u + 0.005 : lamp ? 0.018 + 0.009 * u : 0.031;
          const curl = tape ? 0.043 * v ** 3 * t ** 2 : rain ? 0.009 * sin(a * 5 + t * 2) : 0;
          return add(p, t * side * q, -droop * t + curl, u * t * q);
        };
        o.patch(76, 11, (u, v) => brim(u * tau, 1 - v), c, m, false, true);
        const trim = rain ? 0x596039 : tape ? felt : hard ? 0x786250 : ironRim;
        edge(o, (t) => brim(tau * t, 1), rain ? 0.0063 : tape ? 0.0048 : 0.0036, trim, m, 84);
        if (rain || tape) {
          edge(o, (t) => brim(tau * t, 0.86), 0.0014, 0x695335, 'hide', 90);
          stitch(o, (t) => add(brim(tau * t, 0.919), 0, 0.001, 0), 99, salt);
        }
      }
      if (tape || lamp) {
        const belt = tape ? 0x472621 : leather;
        const band = (u, t) => crown(tau * u, 0.008 + 0.138 * t, 0.004);
        o.patch(58, 6, (u, v) => band(u, v), belt, 'hide', false, true);
        for (const v of [0, 1]) {
          edge(o, (t) => band(t, v), 0.00176, 0x281612, 'hide', 58);
          stitch(o, (t) => crown(t * tau, 0.023 + v * 0.11, 0.0054), 88, tape ? 0x926043 : thread, 0.00056);
        }
      }
      if (tape) {
        at(o, crown(0.86, 0.072, 0.007), [-0.15, 0.83, 0.49], () => {
          o.oval([0, 0, 0.004], [0.021, 0.012, 0.004], 0x247577, 'lens');
          edge(o, (t) => [0.021 * cos(t * tau), 0.012 * sin(t * tau), 0.006], 0.002, brass, 'gild', 27);
          for (let j = -1; j <= 1; j++)
            edge(o, (t) => [(t - 0.5) * 0.027, 0.004 * j + 0.002 * sin(5 * t), 0.008], 0.0008, j ? 0x76b4b1 : honey, 'gild', 9);
          for (const s of sides) {
            const p = [0.02 + 0.008 * s, 0.041, 0.002];
            o.line([[0.01 * s, 0, -0.001], p], 0.00131, brass, 'metal', 2);
            o.oval(p, [0.004, 0.0041, 0.004], honey, 'gild', [0, 0, 0], 8);
          }
        });
        edge(o, (t) => crown(1.22 + t * 0.77, 0.232 + 0.29 * t, 0.001), 0.0022, black, 'hide', 20);
        for (let j = 0; j < 6; j++)
          for (const s of sides)
            edge(
              o,
              (t) => crown(1.22 + j * 0.117 + t * 0.1, 0.23 + j * 0.049 + 0.028 + s * (t - 0.5) * 0.094, 0.003),
              0.00098,
              flax,
              'linen',
              5,
            );
      }
      if (hard) helmet(o, crown);
      if (rain) {
        cord(o, (t) => crown(tau * t, 0.033, 0.005), 0.0061, 0x46371d, 64);
        for (const s of sides) {
          o.oval(crown(s * 0.91, 0.037, 0.01), [0.011, 0.011, 0.011], 0x493517, 'hide');
          cord(
            o,
            (t) => [
              s * (0.143 * (1 - t) + 0.015 + 0.034 * sin(pi * t) - 0.016 * bell((t - 0.867) / 0.148)),
              -0.012 - 0.317 * t,
              0.027 + 0.187 * sin(t * 1.68),
            ],
            0.00465,
            oldCord,
            26,
          );
          o.oval([s * 0.019, -0.324, 0.214], [0.01, 0.009, 0.009], brown, 'hide');
        }
        o.line(
          [
            [-0.046, -0.284, 0.214],
            [0, -0.287, 0.213],
            [0.046, -0.284, 0.214],
          ],
          [0.009, 0.012, 0.009],
          salt,
          'glaze',
          12,
          12,
        );
      }
      if (lamp) miner(o, crown);
      if (cap) pilot(o, crown);
      if (net) knots(o, crown);
    },
    'head',
  );
}
const ironRim = 0x927657;
function helmet(o, crown) {
  // Eight iron flutes terminate in vents and two rolled leather tabs.
  const nape = (a, t) => {
    const p = crown(a, 0);
    return add(p, 0.027 * sin(a) * t, -t * (0.167 - 0.049 * (1 + cos(a))), 0.032 * cos(a) * t + 0.017 * t);
  };
  const u0 = 1.19,
    u1 = tau - u0;
  for (let i = 0; i < 7; i++) {
    const panel = (u, v) => nape(lerp(u0, u1, (i + u) / 7), v * (1 - 0.05 * abs(2 * u - 1)));
    o.patch(10, 10, panel, dye(i % 2 ? 0x452a19 : 0x351c10, thread, 0.14), 'hide', true);
    edge(o, (t) => panel(t, 1), 0.0036, brown, 'hide', 12);
    stitch(o, (t) => panel(t, 0.931), 9, thread);
    edge(o, (t) => panel(0, t), 0.0024, tar, 'hide', 13);
  }
  for (const s of sides) {
    at(o, crown(1.61 * s, 0.196, 0.006), [-0.22, 1.615 * s, 0.06], () => {
      o.disc([0, 0, 0], 0.029, 0.015, brass, 'metal', axis);
      o.disc([0, 0, 0.008], 0.024, 0.002, tar, 'soot', axis);
      o.ring([0, 0, 0.011], 0.025, 0.002, brass, 'gild');
      for (let i = 0; i <= 8; i++)
        o.ring([0.014 * cos((tau * i) / 8) * !!i, 0.014 * sin((tau * i) / 8), 0.011], 0.006, 0.00117, brass, 'metal', [0, 0, 0], 8);
    });
    const tab = (u, t) => crown(s * (0.837 + 0.112 * u), 0.109 - 0.2 * t, t * t * 0.031 + 0.002);
    o.patch(4, 10, tab, wornHide, 'hide');
    rivet(o, tab(0.5, 0.22), 0.008, brass, [0, s * 0.892, 0]);
  }
  at(o, crown(0, 0.23, 0.008), [-0.36, 0, 0], () => {
    o.poly(
      [
        [-0.014, -0.034],
        [0.014, -0.034],
        [0.008, 0.01],
        [-0.008, 0.01],
      ],
      0.005,
      brass,
      'gild',
      0,
      0.001,
    );
    o.box([0, 0.017, 0], [0.017, 0.015, 0.008], 0xd09032, 'glaze', 0.001);
    o.poly(
      [
        [-0.014, 0.024],
        [0, 0.036],
        [0.014, 0.024],
      ],
      0.005,
      honey,
      'gild',
      0,
      0.001,
    );
    for (const y of [-0.033, 0.008, 0.023]) o.box([0, y, 0.004], [0.034, 0.004, 0.002], honey, 'gild', 0.001);
    o.box([0, -0.013, 0.004], [0.004, 0.012, 0.002], black, 'hide', 0.001);
  });
}
function miner(o, crown) {
  const p = crown(0, 0.24, 0.004);
  at(o, p, [-0.12, 0, 0], () => {
    o.box([0, -0.008, 0.011], [0.092, 0.079, 0.032], leather, 'hide', 0.008);
    o.disc([0, 0, 0.025], 0.052, 0.038, verdigris, 'metal', axis, 42, 0.061);
    // Reflector facets deepen towards the bulb.
    o.patch(
      64,
      12,
      (u, t) => {
        const d = (0.009 + 0.048 * t) * (1 + 0.025 * cos(24 * tau * u));
        return [d * cos(u * tau), d * sin(u * tau), 0.045 + 0.021 * t * t];
      },
      dye(0xd59843, honey),
      'gild',
      true,
      true,
    );
    for (const z of [0.041, 0.053, 0.064]) o.ring([0, 0, z], 0.059, 0.003, brass, 'metal', [0, 0, 0], 46);
    o.oval([0, 0, 0.048], [0.019, 0.021, 0.023], 0xffda75, 'light');
    o.oval([0, 0, 0.061], [0.054, 0.054, 0.011], 0xffcd75, 'glass', [0, 0, 0], 24);
    for (const s of sides) rivet(o, [s * 0.039, -0.031, 0.029], 0.005, brass);
  });
  at(o, crown(pi, 0.18, 0.011), [0, pi, 0], () => {
    o.disc([0, 0, 0], 0.032, 0.073, verdigris, 'metal', [0, 0, 0], 25);
    for (const y of [-0.035, 0.016, 0.035]) o.ring([0, y, 0], 0.031, 0.003, brass, 'gild', axis);
    o.disc([0, 0.045, 0], 0.014, 0.021, brass, 'metal', [0, 0, 0], 16);
  });
  edge(o, (t) => crown(t < 0.5 ? 0.15 : pi - 0.15, 0.23 + 0.77 * sin(pi * t), 0.014), 0.006, tar, 'hide', 48);
  at(o, crown(0.86, 0.094, 0.009), [-0.15, 0.86, 0], () => buckle(o, 0, 0, 0, 0.042, 0.046));
}

function pilot(o, crown) {
  const ear = (u, v) => {
    const a = lerp(0.78, tau - 0.78, u);
    const bottom = 0.087 + 0.075 * bell((cos(a) - 0.13) / 0.4);
    const p = crown(a, 0);
    return add(p, 0.014 * sin(a) * v, -v * bottom, 0.007 * cos(a) * v + 0.048 * v ** 2 * bell((cos(a) - 0.68) / 0.16));
  };
  o.patch(54, 13, (u, v) => ear(u, v), wornHide, 'hide', true);
  edge(o, (t) => ear(t, 1), 0.009, tar, 'hide', 60);
  for (const s of sides) {
    edge(o, (t) => ear(s > 0 ? 0 : 1, t), 0.009, tar, 'hide', 23);
    const seam = (t) => crown(lerp(s * 0.78, pi * s, t), 0.54 * sin(t * pi), 0.0027);
    edge(o, seam, 0.0024, tar, 'hide', 31);
    stitch(o, (t) => add(seam(t), 0.001 * s, 0.002, 0.001), 34, thread);
    const p = [s * 0.147, -0.063, 0.029];
    at(o, p, [0, s * 1.36, 0], () => {
      o.oval([0, 0, 0], [0.087, 0.087, 0.036], leather, 'hide', [0, 0, 0], 32);
      o.ring([0, 0, 0.022], 0.063, 0.009, wornHide, 'hide');
      o.disc([0, 0, 0.03], 0.056, 0.017, brass, 'metal', axis, 35);
      o.disc([0, 0, 0.04], 0.049, 0.006, tar, 'soot', axis, 35);
      for (let j = 0; j < 16; j++)
        o.line(
          [
            [0, 0, 0.051],
            [0.048 * cos((tau * j) / 16), 0.048 * sin((tau * j) / 16), 0.043],
          ],
          0.0021,
          brass,
          'gild',
          2,
        );
      o.ring([0, 0, 0.044], 0.049, 0.003, honey, 'gild');
      rivet(o, [0, 0, 0.05], 0.009, brass);
    });
  }
  const chin = (u, v) => [
    0.145 * cos(u * pi),
    -0.117 - 0.124 * sin(pi * u) + 0.032 * (v - 0.5),
    0.055 + 0.146 * sin(pi * u) + 0.008 * (v - 0.5),
  ];
  o.patch(36, 7, chin, leather, 'hide');
  stitch(o, (t) => chin(t, 0.18), 36, thread);
  edge(o, (t) => chin(t, 1), 0.00167, brown, 'hide');
  buckle(o, 0.013, -0.239, 0.205, 0.036, 0.028);
}
function knots(o, crown) {
  const rib = (t) => crown(t * tau, 0.054, 0.009);
  edge(o, rib, 0.024, wool, 'linen', 90);
  for (let j = 0; j < 114; j++)
    edge(o, (t) => crown((j * tau) / 114, 0.162 * t - 0.021, 0.022 + 0.009 * sin(t * pi)), 0.0019, wool, 'linen', 7);
  const n = 8;
  for (let i = 0; i < n; i++)
    for (const s of sides) {
      const span = (t) => crown((tau * (i + s * t * 2)) / n, 0.149 + 0.851 * t, 0.011);
      cord(o, span, 0.0052, oldCord, 20);
      for (let k = 0; k < 4 && s === 1; k++) {
        const a = (tau * (i + (s * k) / 2)) / n;
        for (const j of [-1, 1]) o.ring(span(k / 4), 0.008, 0.003, flax, 'linen', [-0.31 * k, a, j * 0.27], 11);
      }
    }
  at(o, crown(0.92, 0.228, 0.016), [-0.37, 0.92, -0.46], () => {
    o.oval([0, 0.008, 0], [0.03, 0.032, 0.006], brass, 'metal');
    for (let j = -5; j <= 5; j++) {
      const f = j * 0.137;
      o.line(
        [
          [0, -0.023, 0],
          [0.019 * sin(f), 0.003, 0.008],
          [0.046 * sin(f), -0.02 + 0.062 * cos(f), 0.003],
        ],
        [0.0024, 0.0039, 0.003],
        j % 2 ? brass : verdigris,
        'metal',
        7,
        6,
      );
    }
  });
  for (let j = 0; j < 7; j++) {
    const a = j < 4 ? 1.36 + 0.089 * j : 0.615 + 0.128 * (j - 4);
    const b = j < 4 ? 0.45 + 0.046 * sin(j * 2) : 0.196;
    at(o, crown(a, b, 0.012), [-b * 1.61, a, 0], () => {
      o.disc([0, 0, 0.005], 0.012, 0.013, flax, 'stone', axis, 7, 0.009);
      o.disc([0, 0, 0.012], 0.006, 0.002, black, 'hide', axis, 7);
    });
  }
  for (const s of sides) {
    const p = crown(pi, 0.061, 0.036);
    cord(o, (t) => add(p, s * 0.024 * t, -0.119 * t, -0.023 * t * t), 0.0055, oldCord, 9);
    for (let j = 0; j < 5; j++)
      o.line(
        [add(p, s * 0.024, -0.113, -0.02), add(p, s * 0.024 + 0.004 * (j - 2), -0.137, -0.021 + 0.005 * cos(j))],
        0.0016,
        thread,
        'linen',
        3,
      );
  }
}
function hood(o) {
  // Radial cross sections around the empty face opening, moving to the drooping tail.
  const shape = (u, v) => {
    const a = tau * u,
      p = sin(a),
      q = cos(a);
    const dims = [
      [0.12, 0.15, -0.074, 0.184],
      [0.147, 0.181, -0.06, 0.105],
      [0.169, 0.188, -0.059, 0.013],
      [0.164, 0.188, -0.049, -0.108],
      [0.105, 0.135, 0.009, -0.169],
      [0.071, 0.095, 0.051, -0.215],
      [0.046, 0.068, 0.039, -0.277],
      [0.027, 0.04, -0.013, -0.321],
      [0.002, 0.002, -0.071, -0.341],
    ];
    const k = v * (dims.length - 1),
      idx = Math.min(Math.floor(k), dims.length - 2);
    const [rx, ry, y, z] = mix(dims[idx], dims[idx + 1], k - idx);
    const fold = (0.009 * sin(7 * a + v * 6) + 0.006 * cos(11 * a - 2 * v) + 0.004 * sin(19 * a + 4 * v)) * (0.14 + 0.86 * smooth(0, 0.22, v));
    const flared = 1 - 0.18 * Math.max(0, -q) * (1 - v);
    return [
      p * (rx + fold * (1 - v)) * flared,
      y + q * (ry + fold * (1 - v)),
      z - 0.066 * bell((q + 0.3) / 0.59) * smooth(0.32, 0, v) + 0.039 * q * smooth(0.35, 0, v),
    ];
  };
  o.patch(78, 51, shape, hoodCloth, 'linen', true, true);
  for (const v of [0, 0.017]) edge(o, (t) => shape(t, v), 0.0093, v ? 0xa3732d : thread, 'linen', 80);
  stitch(o, (t) => shape(t, 0.035), 74, salt);
  for (const u of [0, 0.25, 0.75]) {
    edge(o, (t) => shape(u, t), 0.0019, tar, 'hide', 37);
    stitch(o, (t) => shape(u + 0.005, t), 29, 0x947e50);
  }
  // The capelet is carried by the neck and upper chest, independently of head turns.
  o.joint = (x, y) => {
    const q = smooth(1.48, 1.57, y);
    return { chest: 1 - q, neck: q };
  };
  const hem = (u, t) => {
    const a = tau * u,
      wrinkle = 0.014 * cos(13 * a + 0.73 * t) * (0.56 + t * 0.44);
    const relief = bell((a - 1.44) / 0.68);
    return [
      sin(a) * (0.129 + wrinkle + 0.103 * t - 0.063 * t * relief),
      -0.17 - 0.119 * t + 0.01 * cos(a * 2) + t * (0.006 * sin(12 * a) + 0.052 * relief),
      cos(a) * (0.151 + 0.099 * t + wrinkle - 0.022 * relief),
    ];
  };
  o.patch(101, 19, hem, hoodCloth, 'linen', true, true);
  edge(o, (t) => hem(t, 1), 0.0038, 0x533923, 'hide', 89);
  stitch(o, (t) => hem(t, 0.95), 97, thread);
  edge(o, (t) => hem(t, 0.21), 0.009, hoodCloth, 'linen', 78);
  at(o, [0, -0.221, 0.207], [0.091, 0, 0], () => {
    o.disc([0, 0, 0], 0.032, 0.021, brass, 'metal', axis);
    o.oval([0, 0, 0.009], [0.027, 0.027, 0.009], 0x286864, 'glaze');
    for (let i = 0; i < 13; i++)
      strand(
        o,
        (t) => [0.029 * t * sin((i * tau) / 13 + t), 0.029 * t * cos((i * tau) / 13 + t), 0.019 - 0.007 * t * t],
        0.0018,
        honey,
        'metal',
        8,
      );
    rivet(o, [0, 0, 0.02], 0.0068, brass);
  });
}
