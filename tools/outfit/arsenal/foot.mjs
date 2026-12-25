/** Footwear. Measurements from plates foot1 and foot2. The side outline controls the
 * heel counter, vamp and rise. Front/back views control girth, heel pinch and facing.
 * The last is asymmetric. Left and right are mirrored before the skin transfer. */
import { tau, pi, cos, sin, abs, signPow, arc, lerp, sides, rand } from '../sculpt.mjs';
import {
  bell,
  smooth,
  clamp,
  dye,
  profile,
  mm,
  mix,
  add,
  brass,
  gun,
  ironEdge,
  honey,
  leather,
  brown,
  black,
  tar,
  flax,
  salt,
  thread,
  wax,
  steel,
  verdigris,
  oldCord,
  rivet,
  edge,
  stitch,
  strand,
} from './craft.mjs';

const patterns = {
  // Rise above the welt, welt elevation, ankle radius, cuff radius, palette.
  rain: [324, 34, 54, 78, 0x202921, 0x584e32, 0x141310],
  boot: [228, 25, 59, 66, 0x703616, 0x9f5827, 0x331c11],
  iron: [205, 28, 60, 68, 0x382116, 0x5e3e28, 0x1e1711],
  spike: [301, 37, 60, 70, 0x481f1d, 0x7f3926, 0x312016],
  lace: [332, 19, 51, 61, 0x172537, 0x4b4640, 0x311a0f],
  cloth: [80, 18, 52, 54, 0x2c3043, 0x686358, 0xd2b181],
  soft: [182, 14, 67, 73, 0x93521f, 0xb98648, 0x7c4626],
};
export default function sculpt(o, id) {
  const type = id.slice(5);
  for (const s of sides) {
    const side = s === 1 ? 'L' : 'R';
    o.scope(
      [0.148 * s, 0, -0.003],
      [0, 0.046 * s, 0],
      [s, type === 'rain' ? 0.944 : 1, 1],
      () => shoe(o, type),
      (_, y, z) => {
        const shin = smooth(0.104, 0.194, y + 0.007 * clamp(z / 0.15));
        const toe = (1 - shin) * smooth(0.08, 0.157, z) * 0.96;
        return { ['foot.' + side]: 1 - shin - toe, ['shin.' + side]: shin, ['toe.' + side]: toe };
      },
    );
  }
}

function shoe(o, type) {
  const [h, H, ankle, cuff, base, light, sole] = patterns[type];
  const rain = type === 'rain',
    cloth = type === 'cloth',
    soft = type === 'soft',
    spike = type === 'spike';
  const fur = soft || cloth,
    lug = rain || spike,
    iron = type === 'iron';
  const skin = dye(base, light, rain ? 0.14 : 0.37),
    hide = cloth ? 'linen' : 'hide',
    rubber = dye(sole, fur ? 0xe0cb8f : 0x765339, fur ? 0.27 : 0.13);
  const fore = rain ? 210 : 214,
    heel = -90;
  const girth = cloth ? 66 : rain ? 70 : 73;
  const arch = (z) =>
    (fur ? 4 : type === 'lace' ? 15 : rain ? 31 : 22) * bell((z - 6) / (z < 6 ? 41 : 51)) +
    (rain ? 12 : 15) * smooth(134, 211, z) +
    (fur ? 0 : 3) * smooth(-44, -92, z);
  // Tip of the toe, ball of the foot and heel, in mm. The heel is narrower than the toe.
  const last = (u, expand = 0) => {
    const v = signPow(cos(u), 0.79),
      z = (fore + heel) * 0.5 + ((fore - heel) * 0.5 + expand) * v;
    const width = girth + expand - 14 * smooth(122, -55, z) - 9 * bell((z - 9) / 50) + (u > 0 ? 2 : -3) * bell((z - 58) / 56);
    const x = signPow(sin(u), 0.72) * width - 4 * smooth(84, 178, z);
    return [x, z];
  };
  const foot = (a, dy, expansion) => {
    const [x, z] = last(a, expansion);
    return mm([x, H + dy + arch(z), z]);
  };
  function welt(lo, hi, outer, c, mat = 'hide') {
    const row = [
      [lo, outer - 1.2],
      [lo + 0.9, outer],
      [hi - 0.7, outer],
      [hi, outer - 1],
      [hi, outer - 5],
    ];
    o.patch(48, 4, (u, v, i, j) => foot(u * tau - pi, ...row[j]), c, mat, false, true);
  }
  // Arched welt. Independent heel stack and tread leave open air under the waist.
  const baseH = fur ? H : rain ? 21 : spike ? 28 : 16;
  welt(-baseH, -3, 7, rubber, fur ? 'linen' : 'hide');
  welt(-4, 1.5, 6, cloth ? flax : 0x443127);
  welt(0, 3, 4, cloth ? 0xdcc195 : 0x27170f);
  if (cloth) for (const d of [-14, -9, -4]) welt(d, d + 1.9, 7.72, dye(0x93764c, flax));
  for (const d of rain ? [-10, -8, -4, 1] : [-5, 1])
    edge(o, (t) => foot(t * tau - pi, d, 6.3), 0.0011, rain ? (d === -8 ? 0xe3a326 : 0x70522b) : cloth ? flax : 0x8c603b, 'hide', 56);
  stitch(o, (t) => foot(t * tau - pi, 1.9, 4.7), 63, cloth ? 0x66462d : rain ? 0xe3a933 : 0xd7a358, 0.00092);
  // Cupped insole and fully closed sculpted underside.
  o.patch(
    48,
    6,
    (u, t) => {
      const [x, z] = last(u * tau - pi, 6);
      return mm([x * t, H + arch(z * t + 53 * (1 - t)) - baseH, z * t + 53 * (1 - t)]);
    },
    rubber,
    'hide',
    false,
    true,
  );
  if (!fur) {
    const depth = H - baseH;
    const back = (u, t, extra = 0) => {
      const z = -46 + 48.5 * signPow(cos(u), 0.54),
        x = (55 + extra + 4 * smooth(-21, -74, z)) * signPow(sin(u), 0.68);
      return mm([x * (0.94 + 0.06 * t), lerp(spike ? 9 : rain ? 10 : 0, H + arch(z) - 2, t), z]);
    };
    o.patch(32, 5, (u, v) => back(u * tau, v), rubber, 'hide', false, true);
    o.patch(32, 1, (u, v) => mix([0, (rain ? 10 : spike ? 9 : 0) / 1000, -0.046], back(u * tau, 0), v), rubber, 'hide', false, true);
    for (const v of [0.16, 0.34, 0.6, 0.84])
      edge(o, (u) => back(u * tau, v), 0.001, rain ? 0x211d19 : type === 'boot' ? 0x784a26 : 0x503121, 'hide', 32);
    if (!lug) {
      const s = type === 'lace' ? 3 : 2;
      o.patch(
        40,
        3,
        (u, v) => {
          const z = 134 + 84 * signPow(cos(u * tau), 0.66),
            x = signPow(sin(u * tau), 0.78) * (69 - 8 * smooth(92, 51, z));
          const bottom = arch(z) - arch(125) + s - 2;
          return mm([x, lerp(bottom, depth + arch(z) + 3, v), z]);
        },
        rubber,
        'hide',
        false,
        true,
      );
      o.patch(
        40,
        4,
        (u, t) => {
          const z = 134 + 84 * signPow(cos(u * tau), 0.66) * t,
            x = signPow(sin(u * tau), 0.78) * (69 - 8 * smooth(92, 51, z)) * t;
          return mm([x, arch(z) - arch(125) + s - 2, z]);
        },
        rubber,
        'hide',
        false,
        true,
      );
    } else
      for (const z of [-79, -50, -21, 60, 89, 118, 147, 175, 200]) {
        const hg = (z < 0 ? 11 : depth) + 4,
          dist = z > 178 ? 38 : z < 0 ? 44 : z < 92 ? 53 : 60;
        for (const sign of sides) {
          const y = hg * 0.5 - 1 + (z < 0 ? 0 : arch(z) - arch(120));
          o.box(mm([sign * dist * 0.63, y, z]), mm([dist * 0.98, hg, 18]), rubber, 'hide', 0.0026, [z > 148 ? -0.17 : 0, sign * 0.12, 0]);
          if (spike)
            o.oval(
              mm([sign * dist * (z < 0 ? 1.27 : 1.18), 10 + (z < 0 ? 0 : arch(z)), z]),
              [0.01, 0.009, 0.009],
              brass,
              'metal',
              [0, 0, 0],
              10,
            );
        }
        o.box(mm([0, hg * 0.5 + (z < 0 ? 0 : arch(z) - arch(120)), z + 6]), mm([21, hg, 14]), rubber, 'hide', 0.0024);
      }
  }

  // Horizontal sections from the three-view plate. A split at the inner lining keeps the mouth open.
  const cuts = [
    [0, fore, heel, girth],
    [10, fore - 0.4, -88, girth],
    [29, fore - 10, -86, 68],
    [43, fore - 36, -83, 65],
    [53, 132, -79, 62],
    [74, 94, -77, ankle + 4],
    [95, 72, -74, ankle + 1],
    [131, 56, -68, ankle],
    [166, 55, -71, ankle + 2],
    [Math.max(181, h * 0.82), cuff - 3, -cuff - 4, cuff - 5],
    [Math.max(187, h), cuff + 4, -cuff - 7, cuff],
  ];
  if (cloth) cuts.splice(4, cuts.length, [54, 117, -82, 59], [68, 69, -79, 56], [80, 47, -80, 52]);
  if (soft) cuts.splice(-2, 2, [182, 77, -76, 72]);
  function boot(u, v, d = 0) {
    const t = clamp(v),
      height = t * h;
    const [front, back, r] = profile(cuts, height);
    const th = sin(u),
      ct = cos(u),
      [x0, z0] = last(u);
    const leg = smooth(44, 145, height);
    const ripple = fur || iron ? 1 : rain ? 2.7 : spike ? 6 : 3.4;
    const folds =
      ripple *
      (0.61 * sin(height * 0.23 + 2.4 * th - ct * 4) + 0.38 * sin(height * 0.367 + th * 6 + ct * 1.2)) *
      smooth(24, 66, height) *
      (1 - smooth(rain ? 0.3 : 0.56, rain ? 0.51 : 0.94, t)) *
      (rain ? 0.03 + 0.99 * smooth(0.14, 1, ct) : 1);
    const vamps = rain ? [58, 70, 84, 98, 114].reduce((n, q) => n + 8.7 * bell((height - q + th * 6) / 4.4), 0) * smooth(0.21, 0.78, ct) : 0;
    const extra = d + folds + vamps;
    const shift = -11 * smooth(100, 348, height);
    const x = lerp(x0, signPow(th, lerp(0.71, 0.9, leg)) * r, smooth(9, 90, height)) + extra * th + shift;
    const depth = (front + back) * 0.5 + (front - back) * 0.5 * signPow(ct, lerp(0.79, 1, leg));
    const z = depth + extra * ct;
    const y =
      H +
      height +
      vamps * 0.64 +
      arch(z0) * (1 - smooth(0, 81, height)) +
      smooth(0.55, 1, t) * ((rain ? -12 : cloth ? -10 : soft ? -21 : -6) * ct + 2.7 * sin(3 * u + 0.5));
    return mm([x, y, z]);
  }
  const around = (u, v, d = 0) => boot(u * tau - pi, v, d);
  o.patch(52, Math.max(21, Math.ceil(h / (rain ? 3.15 : 5))), aroundSafe, skin, hide, false, true);
  function aroundSafe(u, v) {
    return around(u, v);
  }
  o.patch(44, 7, (u, t) => around(u, lerp(0.48, 1, t), -5), dye(fur ? 0x765336 : rain ? 0x7c673e : 0x462d1b, salt, 0.19), 'linen', true, true);
  o.patch(44, 3, (u, t) => around(u, 1, -5 * t), light, hide, false, true);
  o.patch(44, 2, (u, t) => mix(mm([0, H + h * 0.45, 0]), around(u, 0.48, -5), t), 0x1f160f, 'soot', true, true);
  edge(o, (t) => around(t, 1, -2), 0.0036, fur ? flax : light, hide, 48);
  edge(o, (t) => around(t, 1, -2), 0.001, thread, 'linen', 48);
  stitch(o, (t) => around(t, 1 - 5 / h, 1.36), 39, flax, 0.00064);

  const panel = (from, to, lower, upper, d, c, m = 'hide', n = 24, k = 10) => {
    const fn = (u, v, more = 0) => {
      const a = lerp(from, to, u);
      return boot(a, lerp(lower(a, u), upper(a, u), v), d + more);
    };
    o.patch(n, k, (u, v) => fn(u, v), c, m);
    edge(o, (t) => fn(t, 1), 0.0018, m === 'metal' ? ironEdge : light, m, n);
    return fn;
  };
  const rearSeam = (c, m = 'hide') => {
    const fn = panel(
      pi - 0.112,
      pi + 0.112,
      () => 0.02,
      () => 0.985,
      2,
      c,
      m,
      5,
      20,
    );
    for (const a of [0.12, 0.88]) stitch(o, (t) => fn(a, t, 0.88), 24, thread, 0.00068);
  };
  function tab(angle, span, length, c, m = 'hide') {
    const a = angle,
      prob = (t, s) => boot(a + s * span, 1 + (length * Math.sin(t * pi)) / h, -3 + 13 * cos(t * pi));
    function path(t, s) {
      const q = prob(t, s);
      q[1] += (length * Math.sin(t * pi) - 12) * 0.001;
      return q;
    }
    o.patch(5, 16, (u, v) => path(v, 2 * u - 1), c, m);
    for (const sign of sides) edge(o, (t) => path(t, sign), 0.0013, thread, m, 16);
    rivet(o, path(0.03, 0), 0.0037, brass, [0, a, 0]);
  }
  if (rain) {
    // Moulded toe shield, raised rim and an almond eye growing out of the lateral tendon.
    rearSeam(0x39351f);
    const cap = panel(
      -1.05,
      1.05,
      () => 0.012,
      (a) => (49 - 47 * (a / 1.05) ** 2) / h,
      3,
      dye(0x46452a, 0x95825a),
      'hide',
      30,
      10,
    );
    for (const t of [0.65, 0.92]) edge(o, (u) => cap(u, t, 1), 0.0017, 0x877448, 'hide', 30);
    const rim = panel(
      -pi,
      pi,
      () => 0.943,
      () => 0.996,
      4,
      dye(0x3e3c2b, 0xada172),
      'hide',
      48,
      5,
    );
    edge(o, (u) => rim(u, 0), 0.0024, 0x786137, 'hide', 48);
    for (const a of sides) tab((pi / 2) * a, 0.19, 39, dye(0x414126, flax));
    for (const s of sides) {
      for (let j = 0; j < 5; j++) {
        const curve = (t) => boot(s * (1.05 + 0.193 * j + 0.32 * smooth(0.15, 0.75, t) - 0.13 * sin(t * tau + 0.25)), 0.4 + 0.55 * t, 1.3);
        strand(o, curve, (t) => 0.00067 + 0.00344 * Math.pow(sin(t * pi), 0.51), dye(0x424532, 0x91805a), 'hide', 24, 7);
      }
    }
    const eye = boot(1.5, 0.361, 4);
    o.scope(eye, [0, 1.5, -0.07], 1, () => {
      o.oval([0, 0, 0], [0.024, 0.018, 0.005], black, 'hide');
      for (const a of sides) {
        edge(o, (t) => [(t - 0.5) * 0.052, a * 0.016 * sin(t * pi), 0.005], 0.003, verdigris, 'metal', 18);
        edge(o, (t) => [(t - 0.5) * 0.044, a * 0.013 * sin(t * pi), 0.006], 0.00093, honey, 'gild', 18);
      }
      o.oval([0, 0, 0.005], [0.0118, 0.012, 0.005], 0xd09c36, 'gild');
      o.oval([0, 0, 0.0093], [0.0046, 0.008, 0.003], 0x130f0a, 'lens');
      o.oval([-0.003, 0.004, 0.012], [0.002, 0.002, 0.001], 0xffdf8a, 'glaze');
      for (let i = 0; i < 3; i++)
        o.line(
          [
            [0.005 * i - 0.005, -0.015, 0.003],
            [(i - 1) * 0.005, -0.024, 0.004],
            [(i - 1) * 0.004, -0.04 + (i % 2) * 0.009, 0.005],
          ],
          [0.0022, 0.0017, 0.00034],
          0x446453,
          'hide',
          6,
        );
    });
    return;
  }
  return detail({ o, type, boot, around, h, H, base, light, panel, rearSeam, tab, skin, foot });
}

function detail({ o, type, boot, around, h, base, light, panel, rearSeam, tab, skin }) {
  const lace = type === 'lace',
    iron = type === 'iron',
    spike = type === 'spike';
  const metal = lace ? dye(0xac5e2d, 0xd89147, 0.4) : spike ? dye(0x775128, 0x519681, 0.43) : steel;
  const edgeTone = iron ? ironEdge : lace ? 0xe29c61 : spike ? 0xc0a267 : 0x9a5e2d;
  if (type === 'cloth') {
    // Scalloped toe insets and two embroidered breaking waves on the outer quarter.
    for (let i = 0; i < 5; i++) edge(o, (t) => boot((i + t - 2.5) * 0.38, 0.035 + 0.36 * sin(t * pi), 0.87), 0.00095, flax, 'linen', 10);
    for (const s of sides)
      for (let j = 0; j < 2; j++) {
        const u = 1.63 + j * 0.75;
        for (let f = 0; f < 3; f++) {
          const stroke = (t) =>
            boot(s * (u + 0.79 * t + 0.12 * sin(pi * t)), 0.08 + (0.16 + f * 0.04 + j * 0.09) * sin(t * pi * 0.81) ** 2, 0.84);
          strand(o, stroke, 0.0012, flax, 'linen', 18);
        }
        strand(
          o,
          (t) => boot(s * (u + 0.62 + 0.16 * cos(1.68 * pi * t)), 0.325 + j * 0.092 + 0.12 * sin(1.68 * pi * t), 1.7),
          (t) => 0.0039 - 0.0035 * t,
          flax,
          'linen',
          15,
        );
      }
    for (const s of sides)
      for (const k of [0, 1]) {
        const lacePath = (t) => boot(-1.3 + 2.73 * t, 0.553 + 0.081 * s * cos(pi * t) + 0.031 * k, 1.32 + (s + 1) * 0.92);
        edge(o, lacePath, 0.0025, 0x7b3028, 'linen', 34);
        edge(o, (t) => boot(s * 1.44 + 0.054 * k, 0.04 + t * 0.515, 1.8), 0.0025, 0x692121, 'linen', 12);
      }
    for (const j of [0, 1, 2]) o.ring(boot(1.42, 0.554, 3 + j * 0.95), 0.006, 0.0026, 0x742628, 'linen', [0, 1.17, j * 0.27], 12);
    rearSeam(base);
    return;
  }
  if (type === 'soft') {
    rearSeam(wax);
    const path = (t) => boot((2 * t - 1) * 1.47, 0.21 + 0.36 * abs(2 * t - 1) ** 3, 3);
    edge(o, path, 0.0037, wax, 'hide', 36);
    for (let j = 0; j < 24; j++) {
      const p = path((j + 0.5) / 24),
        v = (j - 12) * 0.118,
        x = sin(v),
        z = cos(v);
      o.line(
        [add(p, -0.004 * x, -0.009, -0.004 * z), add(p, 0.004 * x, 0, 0.004 * z), add(p, -0.004 * x, 0.006, -0.007 * z)],
        0.0016,
        salt,
        'linen',
        5,
        5,
      );
    }
    for (const i of [-1, 1]) edge(o, (t) => around(t, 0.65 + i * 0.017, 5), 0.0037, oldCord, 'linen', 48);
    for (const s of sides) {
      const p = boot(1.33, 0.65, 6);
      const q = add(p, 0.012, -0.028, s * 0.012);
      o.line([p, add(p, 0.014, -0.007, s * 0.006), q], 0.0029, thread, 'linen', 12);
      o.oval(q, [0.006, 0.006, 0.006], wax, 'hide', [0, 0, 0], 8);
      o.line(
        [q, add(q, 0.007, -0.018, -0.001), add(q, 0.004, -0.036, 0.002), add(q, -0.002, -0.05, 0.009)],
        [0.005, 0.008, 0.004, 0.00025],
        0xf7d69e,
        'glaze',
        13,
        8,
      );
    }
    // Downturned sheepskin rolls into the mouth. Vary tuft size around the cut edge.
    const wool = dye(0xdcba82, 0xffebbe, 0.43);
    function fleece(u, v) {
      const t = tau * v;
      const delta =
        0.68 * sin(24 * u + 3 * cos(t)) +
        0.87 * cos(u * 37 + t) +
        0.67 * cos(u * 86 - t * 2) +
        0.46 * sin(u * 126 + t * 6) +
        0.55 * cos(378 * u + t * 4);
      const p = around(u, clamp(0.88 + (0.169 + 0.019 * delta) * sin(t)), 4 + (15 + 2.4 * delta) * cos(t));
      p[1] += Math.max(0, 0.88 + (0.169 + 0.019 * delta) * sin(t) - 1) * h * 0.001;
      return p;
    }
    o.patch(116, 23, fleece, wool, 'linen', false, true);
    for (let j = 0; j < 128; j++) {
      const u = j / 128,
        t = (rand(j + 17) - 0.5) * 0.49;
      strand(o, (v) => fleece(u + 0.012 * sin(tau * v), t + 0.044 * cos(tau * v)), 0.00174, wool, 'linen', 7, 4);
    }
    o.disc(boot(1.51, 0.9, 28), 0.012, 0.004, tar, 'hide', [pi / 2, 1.5, 0], 14);
    o.ring(boot(1.51, 0.9, 29), 0.013, 0.003, 0x844b25, 'metal', [0, 1.5, 0], 20);
    return;
  }
  const copper = 0xb67a3b;
  rearSeam(base);
  function strap(v, width, angle, tilt = 0, studs = false) {
    const path = (a) => v + tilt * cos(a);
    const face = panel(
      -pi,
      pi,
      (a) => path(a) - (width * 0.5) / h,
      (a) => path(a) + (width * 0.5) / h,
      5,
      skin,
      'hide',
      44,
      5,
    );
    edge(o, (t) => face(t, 0), 0.00142, light, 'hide', 44);
    for (const k of [0.1, 0.9]) stitch(o, (t) => face(t, k, 1.4), 36, 0xa67647, 0.00064);
    if (studs) {
      for (const s of sides) for (const a of [1.06, 1.44]) rivet(o, boot(s * a, path(a), 6), 0.008, copper, [0, a * s, 0]);
    } else {
      const p = boot(angle, path(angle), 8);
      o.scope(p, [0, angle, -tilt], 1, () => {
        const w = 0.02,
          l = 0.000572 * width;
        const corners = [
          [-w + 0.004, l],
          [w - 0.004, l],
          [w, l - 0.004],
          [w, -l + 0.004],
          [w - 0.004, -l],
          [-w + 0.004, -l],
          [-w, -l + 0.004],
          [-w, l - 0.004],
          [-w + 0.004, l],
        ];
        o.line(
          corners.map(([x, y]) => [x, y, 0.003]),
          0.0028,
          copper,
          'gild',
          28,
        );
        o.line(
          [
            [-w, 0, 0.003],
            [0.003, 0, 0.005],
            [0.012, 0, 0.002],
          ],
          0.00165,
          copper,
          'gild',
          4,
        );
      });
      for (let i = 0; i < 3; i++)
        o.oval(boot(angle - 0.47 - 0.16 * i, path(angle - 0.47 - 0.16 * i), 6.4), [0.0028, 0.0028, 0.0028], tar, 'soot', [0, 0, 0], 7);
    }
  }
  const cap = (color, m, q, theta) => {
    const f = panel(
      -theta,
      theta,
      () => 0.009,
      (a) => (q - (q - 6) * (a / theta) ** 2) / h,
      3,
      color,
      m,
      26,
      11,
    );
    edge(o, (t) => f(t, 0.91, 1), 0.0011, edgeTone, m, 26);
    if (m === 'hide') stitch(o, (t) => f(t, 0.81, 1.34), 21, thread, 0.00071);
    else for (const s of sides) rivet(o, f(s > 0 ? 0.9 : 0.1, 0.51, 1.64), 0.0047, copper, [0, s * 0.98, 0]);
  };
  const heel = (color, m) => {
    const theta = 1.26;
    const f = panel(
      pi - theta,
      pi + theta,
      () => 0.009,
      (a) => (84 - 55 * ((a - pi) / theta) ** 2) / h,
      4,
      color,
      m,
      26,
      9,
    );
    for (const t of [0.086, 0.34, 0.66, 0.914]) {
      const v = t > 0.3 && t < 0.7 ? 0.82 : 0.32;
      rivet(o, f(t, v, 1.49), 0.00497, edgeTone, [0, pi - theta + t * theta * 2, 0]);
    }
    if (m === 'hide') stitch(o, (t) => f(t, 0.87, 1.21), 24, flax, 0.00073);
    else edge(o, (t) => f(t, 0.94, 1), 0.001, edgeTone, m);
  };
  if (iron) {
    cap(metal, 'metal', 54, 1.086);
    heel(metal, 'metal');
    for (let i = 0; i < 5; i++) {
      const w = 1.22 + 0.103 * i;
      const mid = (a) => 51 + 17 * i - 37 * (a / w) ** 2;
      const f = panel(
        -w,
        w,
        (a) => mid(a) / h,
        (a) => (mid(a) + 25) / h,
        6 + i * 1.66,
        metal,
        'metal',
        26,
        6,
      );
      edge(o, (t) => f(t, 0), 0.0026, 0xa1947c, 'metal', 26);
      edge(o, (t) => f(t, 0.12, 1), 0.00098, tar, 'metal', 26);
      for (const side of sides) rivet(o, f(side > 0 ? 0.963 : 0.037, 0.52, 2.11), 0.0053, brass, [0, side * w * 0.89, 0]);
    }
    strap(0.692, 21, 1.238, 0.002);
    strap(0.882, 24, 1.16, -0.01);
  } else if (spike) {
    cap(metal, 'metal', 47, 0.92);
    heel(metal, 'metal');
    strap(0.36, 25, 1.41, 0.012, true);
    strap(0.602, 26, 1.41, 0.01, true);
    strap(0.856, 27, 1.41, -0.009, true);
    edge(o, (t) => boot(0, 0.14 + 0.85 * t, 2), 0.002, brown, 'hide', 40);
  } else {
    heel(lace ? metal : skin, lace ? 'metal' : 'hide');
    if (!lace) {
      cap(dye(0x603116, 0xb17439), 'hide', 52, 1.19);
      strap(0.608, 25, 1.54, -0.034);
      tab(pi, 0.19, 44, skin);
    }
    const n = lace ? 8 : 6,
      first = lace ? 0.157 : 0.286,
      last = lace ? 0.92 : 0.867;
    for (const s of sides) {
      const panelPath = (u, v, extra = 0) =>
        boot(s * (0.45 + 0.74 * u + 0.097 * sin(pi * v)), first - 0.044 + 0.12 * u + (1.036 - first - 0.12 * u) * v, 4 + extra);
      o.patch(9, 30, (u, t) => panelPath(u, t), lace ? base : skin, 'hide', s < 0);
      for (const u of [0, 1]) {
        edge(o, (t) => panelPath(u, t), 0.0023, light, 'hide', 32);
        stitch(o, (t) => panelPath(u * 0.91 + 0.04, t, 1.26), 26, thread, 0.00072);
      }
      edge(o, (t) => panelPath(t, 0), 0.0022, light, 'hide', 12);
    }
    const throat = (s, i, r = 8) => boot(s * 0.57, lerp(first, last, i / (n - 1)), r);
    for (const s of sides)
      for (let j = 0; j < n; j++) {
        const p = throat(s, j);
        o.oval(p, [0.007, 0.007, 0.003], 0x160e0b, 'hide', [-0.45, 0.57 * s, 0], 9);
        o.ring(p, 0.0073, 0.0018, lace ? ironEdge : brass, 'metal', [-0.46, 0.57 * s, 0], 14);
        if (j >= n - 1) continue;
        const line = (t) => boot(lerp(s * 0.57, -s * 0.57, t), lerp(first, last, (j + t) / (n - 1)), 9 + (s > 0 ? 10 : 4) * sin(t * pi));
        edge(o, line, 0.0036, lace ? 0xc69042 : 0x956239, 'linen', 14);
        edge(o, (t) => add(line(t), 0, 0.0018, 0.0026), 0.00083, lace ? honey : salt, 'linen', 14);
      }
    if (lace) {
      const p = throat(1, n - 1, 9);
      const c = add(p, 0.05, -0.095, 0.004);
      for (let i = 0; i <= 1; i++)
        o.line(
          [p, add(p, 0.027, 0.004, 0.008 * i), add(p, 0.045, -0.04, 0.004 * i), c, add(c, 0.004, -0.038, 0.006 * i)],
          0.00266,
          thread,
          'linen',
          18,
        );
      o.oval(c, [0.01, 0.011, 0.01], 0x99241a, 'glaze');
      rivet(o, add(c, 0, -0.021, 0), 0.004, brass);
    } else {
      const tongue = (u, v) => {
        const a = (u - 0.5) * 0.966;
        return add(boot(a, 0.78 + 0.22 * v, 2.1 + v * 1.8), 0, v ** 3 * (0.024 - 0.047 * a * a), v ** 2 * 0.001);
      };
      o.patch(18, 12, tongue, skin, 'hide');
      edge(o, (t) => tongue(t, 1), 0.0022, light);
      stitch(o, (t) => tongue(t, 0.949), 10, flax, 0.00073);
    }
  }
}
