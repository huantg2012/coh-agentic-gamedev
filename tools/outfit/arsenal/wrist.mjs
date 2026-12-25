// Boards wrist1 + wrist2. All hardware is authored in the forearm frame shared with
// the first-person cuff. The watch and winch are left- and right-handed respectively.
import { pi, tau, abs, cos, sin, arc, lerp, sides, buckle } from '../sculpt.mjs';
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
const front = [pi / 2, 0, 0],
  cloth = dye(0x202e42, 0xaa9c75, 0.18),
  rope = dye(0xbb8d4e, 0xf4e2be, 0.33),
  trim = 0xc6b28e;
export default function sculpt(o, id) {
  for (const s of id === 'wrist_dial' ? [1] : id === 'wrist_spool' ? [-1] : sides) {
    const suffix = s === 1 ? 'L' : 'R';
    o.scope(
      [0.50124 * s, 1.03595, 0.00706],
      [-0.08, 0, 0.796 * s],
      [s, 1, 1],
      () => {
        if (id === 'wrist_elbow') elbow(o, suffix);
        else cuff(o, id.slice(6));
      },
      'forearm.' + suffix,
    );
  }
}
function cuff(o, d) {
  const dial = d === 'dial',
    spool = d === 'spool',
    band = d === 'band',
    steelCase = d === 'bracer',
    sleeve = d === 'sleeve';
  const bottom = dial ? -0.053 : -0.066;
  const h = dial ? 0.101 : band ? 0.144 : sleeve ? 0.245 : spool ? 0.216 : 0.224;
  const c = band
    ? cloth
    : steelCase
      ? tar
      : sleeve
        ? dye(0x183a37, 0xc6b38c, 0.26)
        : spool
          ? dye(0x171825, 0x745641)
          : dye(0x522719, 0xa06c44, 0.38);
  const angled = dial ? 0.754 : spool ? 0.523 : 0.268;
  const f = (a, t, e = 0) => {
    const theta = a + angled;
    const y = bottom + t * h;
    const phi = sin(theta),
      q = cos(theta);
    const crease = band
      ? 0.004 * sin(21 * t + 4 * a)
      : sleeve
        ? 0.012 * sin(6 * a + 3 * cos(t * 4)) * (0.4 + 0.55 * sin(t * pi)) + 0.0038 * cos(19 * a + 3 * t)
        : 0;
    const wave = sleeve ? 0.009 * sin(21 * t + 3 * phi) * sin(t * pi) : 0.001 * sin(a * 7 + t);
    const quilt = d === 'leather' ? 0.0036 * abs(sin(a * 6 + t * 9) * sin(a * 6 - t * 9)) : 0;
    const r = 0.075 + 0.034 * smooth(-0.026, 0.156, y) + crease + wave + quilt + e + (sleeve ? 0.019 * sin(t * pi) : 0);
    return [r * phi, y + 0.0035 * sin(a * 2 + t), r * q - 0.012 * t];
  };
  const shell = (u, t) => f((u - 0.5) * (d === 'leather' ? 5.87 : tau), t);
  o.patch(74, 33, shell, c, band ? 'linen' : sleeve ? 'glaze' : 'hide');
  o.patch(48, 6, (u, t) => f((u - 0.5) * (d === 'leather' ? 5.87 : tau), t, sleeve ? -0.023 : -0.008), 0x211916, 'linen', true);
  for (const t of [0, 1]) {
    edge(o, (u) => shell(u, t), 0.0053, sleeve ? 0xc99427 : steelCase ? black : band ? cloth : brown, band ? 'linen' : 'hide', 70);
    stitch(o, (u) => f((u - 0.5) * 5.86, t ? 0.951 : 0.045, 0.0014), 46, thread, 0.00084);
  }
  const bandAt = (v, width, c, slope = 0, base = 0.004) => {
    const b = (u, t) => f((u - 0.5) * tau, v + (t - 0.5) * width + slope * sin(u * tau), base);
    o.patch(66, 6, b, c, band ? 'linen' : 'hide', false, true);
    for (const t of [0, 1]) edge(o, (u) => b(u, t), 0.00156, band ? c : 0x8c582b, 'hide', 66);
    return b;
  };
  if (d === 'leather' || steelCase || spool) {
    for (const t of [0.311, 0.766]) {
      const b = bandAt(t, 0.13, d === 'leather' ? leather : spool ? 0x292028 : wornHide);
      for (const u of [steelCase ? 0.967 : 0.733]) {
        const p = b(u, 0.5);
        o.scope(p, [0, (u - 0.5) * tau + angled, 0.05], 1, () => {
          buckle(o, 0, 0, 0.003, 0.041, 0.035);
          rivet(o, [-0.034, 0, -0.003], 0.0044, brass);
        });
      }
    }
    if (!steelCase) {
      const eye = (s, k, r) => f(s * 2.778, 0.075 + k * 0.141, r);
      for (const s of sides) {
        edge(o, (t) => f(s * 2.93, t, 0.001), 0.0026, brown, 'hide', 23);
        for (let j = 0; j < 7; j++) {
          o.ring(eye(s, j, 0.003), 0.0058, 0.00143, brass, 'metal', [0, s * 2.778 + angled, 0], 13);
          if (j < 6)
            edge(
              o,
              (t) => f(s * (2.778 + 0.728 * t), 0.075 + (j + t) * 0.141, 0.005 + 0.005 * sin(pi * t) * (s > 0 ? 1 : 0.24)),
              0.0024,
              rope,
              'linen',
              10,
            );
        }
      }
    }
  }
  if (dial) {
    const b = bandAt(0.5, 0.336, leather);
    o.scope(b(0, 0.5), [0, pi + angled, 0], 1, () => buckle(o, 0, 0, 0.004, 0.05, 0.042));
    o.scope(f(0, 0.497, 0.006), [-0.152, angled, 0], 1, () => watch(o));
  } else if (steelCase) plates(o, f);
  else if (spool) o.scope(f(0, 0.59, 0.01), [-0.16, angled, 0], 1, () => winch(o));
  else if (band) {
    for (let j = 0; j < 4; j++) {
      const r = bandAt(0.225 + 0.18 * j, 0.208, j % 3 ? cloth : 0xd9b981, j % 2 ? 0.167 : -0.186, 0.0037 + j * 0.004);
      stitch(o, (t) => r(t, 0.92), 53, thread, 0.00071);
    }
    const path = (t) => f(t * tau, 0.662 + 0.038 * cos(t * tau), 0.023);
    cord(o, path, 0.0047, 0x8e301a, 55);
    for (const s of sides) {
      const p = f(0.811, 0.68, 0.026);
      o.ring(p, 0.0068, 0.0032, 0x8e301a, 'linen', [0, 0.9, s * 0.48], 13);
      o.line([p, add(p, 0.017, -0.014, s * 0.008), add(p, 0.012, -0.084, s * 0.023)], 0.0036, 0x8e301a, 'linen', 12);
      if (s === 1) {
        const q = add(p, 0.013, -0.069, 0.022);
        o.scope(q, [0, 0.85, 0], 1, () => {
          o.ring([0, 0, 0], 0.01, 0.005, salt, 'stone');
          for (let i = 0; i < 3; i++)
            o.line(
              [
                [0.01 * sin((i * tau) / 3), 0.01 * cos((i * tau) / 3), 0],
                [0.022 * sin((i * tau) / 3), 0.022 * cos((i * tau) / 3), 0],
              ],
              [0.006, 0.0019],
              salt,
              'stone',
              4,
              6,
            );
        });
      }
    }
    for (let i = 0; i < 2; i++)
      edge(o, (t) => f(0.26 * cos(4.6 * t) * t - 0.17, 0.486 + 0.122 * t * sin(4.6 * t) + i * 0.029, 0.022), 0.0016, salt, 'linen', 21);
  } else if (sleeve) {
    for (const v of [0.047, 0.918]) {
      bandAt(v, 0.085, 0xc58b22);
      for (let i = 0; i < 21; i++) edge(o, (t) => f((i * tau) / 21 + t * 0.024, v + (t - 0.5) * 0.07, 0.006), 0.00166, 0xd9a132, 'linen', 5);
    }
    for (let i = 0; i < 3; i++) edge(o, (t) => f(t * tau, 0.118 + 0.051 * i, 0.002), 0.0029, 0x465443, 'glaze', 70);
    cord(o, (t) => f(t * tau, 0.896, 0.009), 0.0043, rope, 68);
    for (let i = 0; i < 10; i++) o.ring(f((i * tau) / 10, 0.909, 0.006), 0.0063, 0.002, brass, 'metal', [0, (i * tau) / 10 + angled, 0], 14);
    const patch = (u, t) => f((u - 0.5) * 0.51, 0.56 + 0.22 * t, 0.005);
    o.patch(15, 17, patch, oldCord, 'linen');
    for (const v of [0, 1]) {
      stitch(o, (u) => patch(u, v), 9, flax, 0.0013);
      stitch(o, (u) => patch(v, u), 9, flax, 0.0013);
    }
    for (let i = -1; i < 2; i++) {
      o.oval(f(0.079 * i, 0.695, 0.007), [0.008, i ? 0.008 : 0.012, 0.005], gun, 'linen');
      edge(o, (t) => f(0.086 * i - 0.034 * t, 0.651 - 0.053 * t, 0.009), 0.0015, black, 'linen', 6);
    }
  } else {
    for (let i = -8; i <= 8; i++)
      for (const s of sides) {
        const a = (t) => (i * pi) / 6 + s * t * 1.5;
        const first = clamp((-2.9 * s - (i * pi) / 6) / s / 1.5),
          end = clamp((2.9 * s - (i * pi) / 6) / s / 1.5);
        if (end <= first) continue;
        stitch(
          o,
          (t) => {
            const k = lerp(first, end, t);
            return f(a(k), k, 0.001);
          },
          20,
          thread,
          0.0008,
        );
      }
    const tentacle = (t) => {
      if (t < 0.62) return f(-0.48 - 0.39 * sin(t * 7.7), 0.046 + t, 0.0097);
      const u = (t - 0.62) / 0.38;
      return f(-0.429 + 0.342 * (1 - u) * cos(tau * u), 0.667 + 0.158 * u + 0.141 * (1 - u) * sin(tau * u), 0.0097);
    };
    strand(o, tentacle, (t) => 0.0168 - 0.013 * t, wornHide, 'hide', 64, 11);
    for (let i = 0; i < 20; i++) {
      let t = i / 20;
      const p = tentacle(t);
      const dx = p[0],
        theta = Math.asin(clamp(dx / 0.113, -0.91, 0.91));
      o.ring(
        add(p, 0.009 * sin(theta), 0, 0.014 * (1 - 0.63 * t) * cos(theta)),
        0.0063 - 0.0041 * t,
        0.00168,
        0xb47847,
        'hide',
        [0, theta, 0],
        12,
      );
    }
  }
}
function plates(o, f) {
  const iron = dye(0x3a424a, 0xac9471, 0.32);
  for (let i = 0; i < 4; i++) {
    const face = (t, v) => {
      const a = (t - 0.5) * 3.35,
        y = lerp([0, 0.162, 0.328, 0.494][i], [0.27, 0.472, 0.693, 0.986][i], v);
      return f(a, y + 0.095 * abs(sin(a)) * (0.84 - 0.86 * v), 0.007 + i * 0.004 + (i === 0 ? 0.011 : 0) * (1 - v) + 0.0023 * cos(10 * a));
    };
    o.patch(43, 11, face, iron, 'metal');
    for (const v of [0, 1]) edge(o, (t) => face(t, v), 0.0024, trim, 'metal', 42);
    for (let j = 0; j < 7; j++) {
      const u = 0.035 + j * 0.155;
      rivet(o, face(u, 0.085), 0.0049, brass, [0, (u - 0.5) * 3.35 + 0.268, 0]);
    }
  }
  o.scope(f(0, 0.75, 0.027), [-0.087, 0.268, 0], 1, () => {
    o.poly(
      [
        [0, 0.049],
        [0.039, 0],
        [0, -0.049],
        [-0.039, 0],
      ],
      0.004,
      0x3e3830,
      'metal',
      0,
      0.001,
    );
    for (const s of sides)
      o.line(
        [
          [0, -0.045, 0.003],
          [0.036 * s, 0, 0.003],
          [0, 0.045, 0.003],
        ],
        0.00161,
        brass,
        'gild',
        2,
      );
    o.line(
      [
        [0, 0.023, 0.004],
        [0, -0.034, 0.004],
      ],
      0.0028,
      honey,
      'metal',
      3,
    );
    o.line(
      [
        [-0.02, 0.011, 0.004],
        [0.02, 0.011, 0.004],
      ],
      0.0024,
      brass,
      'gild',
      3,
    );
    o.ring([0, 0.028, 0.005], 0.005, 0.0019, honey, 'gild');
    o.line(
      [
        [-0.02, -0.009, 0.004],
        [-0.013, -0.023, 0.004],
        [0, -0.03, 0.004],
        [0.013, -0.023, 0.004],
        [0.02, -0.009, 0.004],
      ],
      [0.001, 0.004, 0.004, 0.001],
      honey,
      'metal',
      14,
    );
  });
}

function watch(o) {
  for (const sign of sides) {
    o.box([0, 0.039 * sign, 0], [0.065, 0.014, 0.019], brass, 'metal', 0.003);
    rivet(o, [sign * 0.062, 0, -0.009], 0.0043, honey);
  }
  o.disc([0, 0, 0.004], 0.0475, 0.024, brass, 'metal', front, 52);
  o.disc([0, 0, 0.017], 0.039, 0.002, dye(0xe9cf99, 0xb99960), 'linen', front, 48);
  for (const r of [0.038, 0.042, 0.046]) o.ring([0, 0, 0.018], r, 0.0024, r === 0.042 ? 0x9a622e : honey, 'gild', [0, 0, 0], 47);
  for (let j = 0; j < 60; j++) {
    const a = (tau * j) / 60,
      b = j % 5 ? 0.0329 : 0.029;
    o.line(
      [
        [b * sin(a), b * cos(a), 0.0184],
        [0.0356 * sin(a), 0.0356 * cos(a), 0.0184],
      ],
      j % 5 ? 0.0004 : 0.00084,
      black,
      'soot',
      1,
      4,
    );
    if (j % 5 === 0) o.box([0.045 * sin(a), 0.045 * cos(a), 0.019], [0.006, 0.006, 0.005], honey, 'gild', 0.0008, [0, 0, -a]);
  }
  o.ring([0, -0.021, 0.019], 0.009, 0.00058, tar, 'soot');
  o.line(
    [
      [-0.005, -0.027, 0.019],
      [0.006, -0.018, 0.019],
    ],
    0.00055,
    tar,
    'soot',
    2,
  );
  for (const [a, r, c] of [
    [-0.99, 0.023, black],
    [0.87, 0.031, black],
    [-2.42, 0.036, 0x992413],
  ]) {
    o.line(
      [
        [-0.005 * sin(a), -0.005 * cos(a), 0.02],
        [r * 0.74 * sin(a), r * 0.74 * cos(a), 0.02],
        [r * sin(a), r * cos(a), 0.02],
      ],
      [0.00096, c === black ? 0.00176 : 0.00068, 0.00035],
      c,
      'soot',
      6,
    );
  }
  o.oval([0, 0, 0.021], [0.0024, 0.0024, 0.0011], brass, 'metal');
  o.oval([0, 0, 0.021], [0.038, 0.038, 0.0052], 0xdecda7, 'glass', [0, 0, 0], 28);
  o.disc([0.052, 0, 0.008], 0.0086, 0.012, trim, 'metal', [0, 0, pi / 2], 16);
  for (let k = -2; k <= 2; k++) o.ring([0.053 + 0.002 * k, 0, 0.008], 0.0084, 0.0007, steel, 'metal', [0, pi / 2, 0], 16);
}
function winch(o) {
  o.box([0, 0, 0], [0.105, 0.112, 0.019], verdigris, 'metal', 0.009);
  for (const s of sides) for (const t of sides) rivet(o, [0.044 * s, 0.049 * t, 0.009], 0.0043, brass);
  o.disc([0, 0.014, 0.032], 0.032, 0.057, leather, 'hide', front, 30);
  edge(o, (t) => [0.036 * cos(tau * t * 7), 0.013 + 0.036 * sin(tau * t * 7), 0.013 + 0.047 * t], 0.0039, rope, 'linen', 142);
  for (const z of [0.009, 0.063]) {
    o.ring([0, 0.013, z], 0.046, 0.0044, brass, 'metal');
    for (let k = 0; k < 3; k++)
      o.line(
        [
          [0, 0.013, z],
          [0.046 * sin((tau * k) / 3), 0.013 + 0.046 * cos((tau * k) / 3), z],
        ],
        0.0045,
        honey,
        'metal',
        3,
      );
  }
  o.disc([0, 0.013, 0.066], 0.01, 0.023, brass, 'metal', front);
  o.line(
    [
      [0, 0.013, 0.077],
      [-0.042, -0.012, 0.077],
      [-0.047, -0.011, 0.085],
    ],
    0.0036,
    brass,
    'metal',
    8,
  );
  o.line(
    [
      [-0.047, -0.011, 0.083],
      [-0.075, -0.011, 0.091],
      [-0.084, -0.011, 0.094],
    ],
    [0.006, 0.009, 0.004],
    brown,
    'hide',
    9,
    9,
  );
  o.line(
    [
      [0.029, 0.009, 0.034],
      [0.016, -0.046, 0.022],
      [0, -0.076, 0.009],
      [0, -0.096, 0.006],
    ],
    0.0035,
    rope,
    'linen',
    18,
  );
  o.ring([0, -0.079, 0.009], 0.012, 0.003, brass, 'metal', front);
  o.line(
    [
      [0, -0.093, 0.006],
      [0.005, -0.11, 0.004],
      [-0.008, -0.113, 0.004],
      [-0.011, -0.101, 0.004],
    ],
    [0.003, 0.0027, 0.0024, 0.0002],
    steel,
    'metal',
    15,
  );
}
function elbow(o, suffix) {
  const joint = (t) => ({ ['forearm.' + suffix]: 1 - t, ['upper_arm.' + suffix]: t });
  o.joint = (x, y) => joint(smooth(1.14, 1.23, y));
  const sleeve = (u, v, r = 0) => {
    const a = (u - 0.5) * (pi + 0.9 - 1.3 * sin(pi * v)),
      radius = 0.113 + r + 0.005 * cos(9 * a);
    return [cos(a) * radius, 0.088 + v * 0.222, sin(a) * radius - 0.013];
  };
  o.patch(36, 19, (u, v) => sleeve(u, v), wornHide, 'hide');
  o.patch(36, 19, (u, v) => sleeve(u, v, -0.006), tar, 'hide', true);
  for (const k of [0, 1]) {
    edge(o, (t) => sleeve(k, t), 0.0046, brown, 'hide', 25);
    stitch(o, (t) => sleeve(k ? 0.978 : 0.022, t, 0.002), 25, flax);
  }
  for (const side of [0, 1]) {
    edge(o, (t) => sleeve(t, side), 0.0041, tar, 'hide');
    stitch(o, (t) => sleeve(t, 0.021 + side * 0.964, 0.004), 44, flax);
    o.joint = joint(side);
    const strap = (t, u) => [cos(tau * t) * 0.113, side * 0.15 + 0.113 + 0.029 * u, 0.113 * sin(tau * t) - 0.013];
    o.patch(52, 5, strap, leather, 'hide');
    edge(o, (t) => strap(t, 0), 0.002, thread, 'hide', 52);
    o.scope(strap(0.292, 0.5), [0, -0.268, 0], 1, () => buckle(o, 0, 0, 0.005, 0.033, 0.038));
  }
  o.joint = joint(0.47);
  o.scope([0.1, 0.2, -0.022], [0, 1.43, 0.08], 1, () => {
    for (const s of sides)
      for (let i = -3; i <= 3; i++) {
        o.line(
          [
            [0, 0.038 * s, 0.026],
            [0.032 * sin(i * 0.35), 0.065 * s, 0.019],
            [0.065 * sin(i * 0.35), (0.075 + 0.029 * cos(i * 0.41)) * s, 0],
          ],
          [0.015, 0.019, 0.008],
          i % 2 ? brass : verdigris,
          'metal',
          11,
          8,
        );
      }
    o.oval([0, 0, 0], [0.081, 0.081, 0.063], dye(0x26615e, 0x97804c, 0.38), 'metal', [0, 0, 0], 36);
    o.ring([0, 0, 0.011], 0.081, 0.0064, verdigris, 'metal');
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16;
      rivet(o, [0.081 * sin(a), 0.081 * cos(a), 0.016], 0.0046, honey);
      if (i % 2 === 0)
        edge(
          o,
          (t) => [0.081 * sin(a + t) * sin(t * pi * 0.46), 0.081 * cos(a + t) * sin(t * pi * 0.46), 0.063 * cos(t * pi * 0.46)],
          0.00161,
          brass,
          'metal',
          19,
        );
    }
    rivet(o, [0, 0, 0.063], 0.006, honey);
  });
}
