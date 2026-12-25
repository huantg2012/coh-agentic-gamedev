// Three separate short outer layers, pattern measured over the approved oilskin.
// Hardware is attached to rigid zones. Upper arms do not borrow vertices from the skirt.
import { tau, pi, sin, cos, abs, arc, lerp, sides, rand, buckle } from '../sculpt.mjs';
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

const canvas = dye(0xd6b785, 0x97643b, 0.34),
  ink = 0x1c2838,
  shell = 0xb9582e;
const storm = dye(0x202e3d, 0x968065, 0.18),
  plate = dye(0x4c5c63, 0xa48560, 0.27),
  green = dye(0x213632, 0x816947, 0.22);
const rim = 0xa86d3b,
  stain = 0x744529;
export default function coat(o, id) {
  const short = id === 'coat_canvas',
    armor = id === 'coat_shoulder';
  const material = short ? canvas : armor ? storm : green;
  const stitchColor = short ? 0x95775c : thread;
  const hem = short ? 1.016 : armor ? 0.889 : 0.93;
  const section = [
    [0.86, 0.253, 0.221, 0.022],
    [0.96, 0.224, 0.197, 0.021],
    [1.095, 0.203, 0.175, 0.025],
    [1.195, 0.211, 0.184, 0.016],
    [1.298, 0.228, 0.193, 0.013],
    [1.391, 0.232, 0.178, 0.009],
    [1.444, 0.212, 0.156, 0.009],
    [1.485, 0.144, 0.134, 0.003],
  ];
  const cloth = (a, v, r = 0) => {
    const phi = cos(a),
      w = sin(a),
      y = lerp(hem, 1.478, v);
    const [x, z, offset] = profile(section, y);
    const raw = 0.009 * cos(a * 9 + 2 * v) + 0.004 * sin(19 * a + 4 * v) + 0.004 * cos(16 * v + 2 * a);
    const waves =
      (1 - v) ** 5 * ((armor ? 0.008 : 0.0034) * sin(22 * a) + (armor ? 0.013 * sin(9 * a) + 0.008 * sin(77 * a) + 0.005 * sin(197 * a) : 0));
    const extra = r + raw * (0.83 + 0.1 * phi);
    return [
      (x + extra) * w,
      y + waves - 0.024 * v ** 5 * w * w,
      offset + (z + extra) * phi + 0.03 * bell((a - 0.72) / 0.39) * bell((v - 0.23) / 0.173),
    ];
  };
  o.joint = 'torso';
  const shift = armor ? -0.25 : 0;
  for (const s of sides) {
    const panel = (u, v, r = 0) => cloth(s * (0.009 + (1 - v) ** 8 * 0.045 + u * (pi - 0.009)) + shift * (1 - 0.4 * v), v, r);
    if (short || armor) {
      o.patch(68, 31, (u, v) => panel(u, v), material, 'linen', s < 0);
    } else {
      // Reserve the armscye in both panels. Keep a narrow, stitched shoulder bridge.
      const limit = (v) => 0.5 - 0.2 * Math.sqrt(Math.max(0, 1 - ((v - 0.765) / 0.206) ** 2));
      for (const k of [0, 1]) {
        const pieced = (t, v) => panel(k ? 1 - (1 - t) * limit(v) : t * limit(v), v);
        o.patch(37, 58, pieced, material, 'linen', s < 0);
        const border = (t) => pieced(k ? 0 : 1, 0.559 + 0.412 * t);
        edge(o, border, 0.0068, 0x162322, 'hide', 35);
        stitch(o, border, 35, thread, 0.001);
      }
    }
    edge(o, (t) => panel(0, t), 0.005, short ? ink : leather, 'hide');
    for (const u of [0.015, 0.686, 0.99]) stitch(o, (t) => panel(u, t, 0.0028), 36, stitchColor, 0.00097);
    edge(o, (t) => panel(t, 0), short ? 0.006 : 0.003, short ? ink : stain, 'linen', 93);
    stitch(o, (t) => panel(t, 0.023, 0.0018), 65, stitchColor, 0.001);
  }
  if (!short) {
    const collar = (u, v) => {
      const a = lerp(0.29, 2 * pi - 0.29, u);
      return [(0.137 + 0.009 * v) * sin(a), 1.444 + 0.062 * v - 0.027 * cos(a), (0.155 + 0.014 * v) * cos(a)];
    };
    o.patch(62, 8, collar, material, 'linen');
    for (const v of [0, 1]) {
      edge(o, (t) => collar(t, v), 0.004, brown, 'hide', 46);
      edge(o, (t) => collar(v, t), 0.004, brown, 'hide', 14);
    }
    stitch(o, (t) => collar(t, 0.89), 63, thread, 0.00096);
  }
  if (armor || short) {
    const n = short ? 5 : 4;
    for (let i = 0; i < n; i++) {
      const v = lerp(0.124, 0.816, i / (n - 1));
      const tab = (u, t) => cloth(shift * (1 - 0.4 * v) + lerp(-0.28, 0.28, u), v + (t - 0.5) * 0.055, 0.012);
      if (!short) o.patch(16, 3, tab, wornHide, 'hide');
      for (const k of [0, 1]) rivet(o, tab(k, 0.5), 0.0071, brass);
      const q = tab(0.5, 0.5);
      if (armor)
        o.scope(q, [-0.025, shift, -0.021], 1, () => {
          buckle(o, 0, 0, 0.003, 0.044, 0.034);
          o.line(
            [
              [-0.038, 0, 0.005],
              [0.029, 0, 0.01],
              [0.039, 0, 0.007],
            ],
            0.004,
            honey,
            'metal',
            4,
          );
        });
      else {
        cord(o, (t) => tab(t, 0.5 + 0.19 * sin(t * tau * 2)), 0.0057, oldCord, 11);
        o.line(
          [add(q, -0.008, -0.017, 0.006), add(q, 0, 0, 0.008), add(q, 0.003, 0.018, 0.007)],
          [0.007, 0.012, 0.006],
          0x775221,
          'hide',
          6,
          8,
        );
      }
    }
    for (const s of sides) sleeve(o, s, material, short);
    o.joint = 'torso';
    if (short) sailor(o, cloth);
    else
      for (const s of sides) {
        const strap = (u, v) => cloth(pi + s * (lerp(-0.981, 0.982, u) + 0.088 * (v - 0.5)), lerp(0.23, 0.91, u), s === 1 ? 0.027 : 0.011);
        o.patch(46, 3, strap, wornHide, 'hide');
        for (const t of [0.13, 0.88]) stitch(o, (u) => add(strap(u, t), 0, 0, -0.002), 52, flax, 0.00095);
        o.scope(strap(0.284, 0.5), [0, pi - 0.41 * s, 0.82 * s], 1, () => buckle(o, 0, 0, 0.001, 0.044, 0.038));
      }
  } else frame(o, cloth);
}
function sleeve(o, s, c, short) {
  const j = s > 0 ? 'L' : 'R';
  // Local Y follows the humerus in rest pose.
  o.scope(
    [0.189 * s, 1.4, 0],
    [0, 0, s * 0.661],
    1,
    () => {
      const len = short ? 0.161 : 0.255;
      const fn = (u, v, extra = 0) => {
        const a = u * tau;
        const fold = short ? 0.009 * sin(12 * a + v * 1.8) + 0.006 * sin(8 * a + v) : 0.004 * sin(9 * a - v) + 0.003 * cos(14 * v + 3 * a);
        const r = 0.105 + (0.011 + fold) * sin(pi * v) + (short ? 0.014 * sin(pi * v) : 0) - 0.012 * v + extra;
        return [r * sin(a), 0.022 - len * v + (0.006 * cos(6 * a) + fold) * v * v, r * cos(a)];
      };
      o.patch(46, 19, (u, v) => fn(u, 1 - v), c, 'linen', false, true);
      // Shoulder closure. Rounded cap smoothly descends over the upper sleeve.
      o.patch(
        46,
        12,
        (u, v) => [0.105 * sin(tau * u) * cos((v * pi) / 2), 0.022 + 0.074 * sin((v * pi) / 2), 0.105 * cos(tau * u) * cos((v * pi) / 2)],
        c,
        'linen',
        false,
        true,
      );
      const band = (u, v) => fn(u, 1 - 0.17 * v, 0.003);
      o.patch(48, 5, band, short ? canvas : leather, 'hide', false, true);
      for (const t of [0, 1]) {
        edge(o, (u) => band(u, t), short ? 0.0038 : 0.003, short ? ink : rim, 'hide', 45);
        stitch(o, (u) => add(band(u, t ? 0.85 : 0.15), 0.002 * sin(tau * u), 0, 0.002 * cos(tau * u)), 43, flax, 0.00089);
      }
      if (short) {
        for (const sign of sides) {
          const p = band(0.25 * s, 0.8);
          o.line([p, add(p, 0.021 * s, 0.001, 0.017 * sign), add(p, 0.026 * s, -0.074, 0.032 * sign)], 0.0036, ink, 'linen', 12, 6);
        }
      } else {
        for (let i = 0; i < 3; i++) {
          const panel = (u, v) => {
            const a = lerp(-0.016, pi + 0.016, u);
            const y = 0.077 - 0.074 * i - 0.096 * v + 0.041 * cos(a) * 0.34;
            const r = (0.138 + 0.011 * (2 - i) + 0.014 * v - 0.028 * (1 - v) ** 3) * (0.96 + 0.04 * sin(5 * a));
            return [s * r * sin(a), y + 0.018 * abs(cos(a)) ** 8, r * cos(a)];
          };
          o.patch(41, 15, panel, plate, 'metal', s > 0);
          for (const a of [0, 1]) {
            edge(o, (t) => panel(t, a), 0.0056, rim, 'metal', 39);
            edge(o, (t) => panel(a, t), 0.0056, rim, 'metal', 12);
            edge(o, (t) => panel(t, a ? 0.95 : 0.05), 0.0016, honey, 'gild', 33);
          }
          for (const a of [0.052, 0.5, 0.948]) rivet(o, panel(a, 0.821), 0.006, brass, [0, s * pi * a, 0]);
        }
      }
    },
    'upper_arm.' + j,
  );
}
function sailor(o, cloth) {
  const flap = (u, v) => cloth(u * tau, 0.578 + 0.416 * v, 0.012 + 0.008 * cos(u * tau * 16 + v * 1.56));
  o.patch(84, 19, flap, canvas, 'linen', false, true);
  edge(o, (t) => flap(t, 0), 0.0033, 0xc19d6b, 'linen', 74);
  for (const s of sides) {
    const lapel = (u, v) => {
      const a = 0.007 + u * 1.305;
      return cloth(s * a, lerp(0.681 + 0.233 * u, 1.001 - 0.015 * u, v), 0.034 + v * 0.024);
    };
    o.patch(32, 9, lapel, dye(0xe0c49b, 0xa68654), 'linen', s < 0);
    for (const v of [0.083, 0.29]) edge(o, (t) => lapel(t, v), 0.0039, ink, 'linen', 34);
  }
  const yoke = (u, v) => cloth(lerp(2.22, 4.06, u), 0.638 + 0.35 * v, 0.036);
  o.patch(37, 9, yoke, canvas, 'linen');
  for (const v of [0.063, 0.14]) edge(o, (u) => yoke(u, v), 0.0035, ink, 'linen', 40);
  for (const [a, v] of [
    [-0.911, 0.377],
    [0.722, 0.166],
    [2.45, 0.266],
  ]) {
    const repair = (x, y) => cloth(a + (x - 0.5) * 0.339, v + (y - 0.5) * 0.135, 0.0085);
    o.patch(10, 6, repair, dye(0x464340, 0xbda783), 'linen');
    for (const k of [0, 1]) {
      stitch(o, (t) => repair(t, k), 10, tar, 0.0016);
      stitch(o, (t) => repair(k, t), 8, tar, 0.0012);
    }
  }
  const p = cloth(0.739, 0.751, 0.044);
  o.scope(p, [0, 0.739, 0.2], 1, () => {
    for (let k = -5; k <= 5; k++)
      o.line(
        [
          [0, 0.027, 0],
          [0.024 * sin(k * 0.161), -0.003, 0.012],
          [0.045 * sin(k * 0.157), 0.011 - 0.048 * cos(k * 0.157), 0],
        ],
        [0.002, 0.006, 0.0055],
        k % 2 ? shell : 0xe9975e,
        'glaze',
        7,
        6,
      );
  });
}
function frame(o, cloth) {
  o.joint = 'torso';
  for (const v of [0.204, 0.548, 0.779]) {
    const belt = (u, t) => cloth(v < 0.4 ? tau * u : lerp(-0.86, 0.86, u), v + (t - 0.5) * (v < 0.4 ? 0.111 : 0.063), 0.012);
    o.patch(73, 5, belt, wornHide, 'hide', false, true);
    for (const t of [0.09, 0.91]) stitch(o, (u) => belt(u, t), 80, thread, 0.0011);
    const p = belt(v < 0.4 ? 0 : 0.5, 0.5);
    buckle(o, ...add(p, 0, 0, 0.006), 0.057, v < 0.4 ? 0.074 : 0.044);
    for (const s of sides) rivet(o, belt(v < 0.4 ? 0.064 * s : 0.5 + 0.221 * s, 0.5), 0.0058, brass);
  }
  for (const s of sides) {
    const h = (u, v) => {
      const a = s * (0.632 + 0.202 * (v - 0.5) + 0.139 * cos(u * 4));
      if (u < 0.75) return cloth(a, 0.189 + u * 1.01, 0.033);
      const t = (u - 0.75) * 4;
      return add(mix(cloth(a, 0.947, 0.033), [0.151 * s + 0.046 * s * (v - 0.5), 1.425, -0.226], t), 0, 0.055 * sin(t * pi), 0);
    };
    o.patch(40, 7, h, wornHide, 'hide');
    for (const v of [0.07, 0.93]) stitch(o, (t) => h(t, v), 53, thread, 0.001);
    o.scope(h(0.531, 0.5), [0, s * 0.505, 0], 1, () => buckle(o, 0, 0, 0.002, 0.046, 0.047));
  }
  o.joint = 'chest';
  const corners = [
    [-0.139, 1.027],
    [-0.174, 1.059],
    [-0.174, 1.381],
    [-0.139, 1.412],
    [0.139, 1.412],
    [0.174, 1.381],
    [0.174, 1.059],
    [0.139, 1.027],
    [-0.139, 1.027],
    [-0.174, 1.059],
  ];
  o.line(
    corners.map(([x, y]) => [x, y, -0.225]),
    0.014,
    verdigris,
    'metal',
    71,
    12,
  );
  // A single tank shroud follows the silhouette of the keeper's existing breathing assembly.
  o.scope([0, 1.107, -0.215], [0, 0, 0], 1, () => {
    o.lathe(
      [
        [0, 0.008],
        [0.009, 0.052],
        [0.027, 0.079],
        [0.057, 0.087],
        [0.26, 0.087],
        [0.297, 0.077],
        [0.308, 0.04],
        [0.339, 0.018],
        [0.342, 0.008],
      ],
      dye(0x975e2d, 0xcead68),
      'metal',
      37,
    );
    for (const y of [0.032, 0.245, 0.273]) o.ring([0, y, 0], 0.086, 0.0045, brass, 'metal', [pi / 2, 0, 0]);
  });
  for (const y of [1.132, 1.31]) {
    o.box([0, y, -0.313], [0.367, 0.041, 0.018], dye(0x876044, flax), 'hide', 0.006);
    for (const s of sides) {
      o.box([0.172 * s, y, -0.261], [0.035, 0.046, 0.123], brass, 'metal', 0.004);
      rivet(o, [0.172 * s, y, -0.325], 0.009, honey, [0, pi, 0]);
      o.box([0.172 * s, y, -0.166], [0.032, 0.032, 0.127], leather, 'hide', 0.008);
    }
  }
}
