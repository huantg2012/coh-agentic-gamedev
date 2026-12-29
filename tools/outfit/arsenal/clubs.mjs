import { ebony, sleeve, bruise, hook } from '../dye/split-stock.mjs';
import { cleftBar, returningHook } from '../dye/crowbar-shell.mjs';
import { splitAsh } from '../dye/ash.mjs';
import { ivoryCane } from '../dye/ivory-cane.mjs';
import { whorl } from '../dye/whorl.mjs';
import { Color, Vector3, CatmullRomCurve3 } from 'three';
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

const walnut = dye(0x5c2013, 0xa4532e, 0.339),
  gilt = dye(0xb08851, 0x81a193, 0.54);
function emblem(o) {
  // The keeper's brass seal is mounted through the side of the baton, with
  // the lantern on the obverse and the shell on the reverse.
  for (const s of sides)
    o.scope([0, 0.656, 0.107 * s], [0, s < 0 ? pi : 0, 0], 1, () => {
      o.disc([0, 0, 0], 0.184, 0.093, bronze, 'bronzed', across, 32, 0.176);
      o.disc([0, 0, 0.047], 0.168, 0.021, 0x1d3834, 'inlay');
      o.ring([0, 0, 0.054], 0.161, 0.009, polished, 'keen');
      if (s > 0) {
        for (let j = 0; j < 24; j++) {
          const a = (tau * j) / 24;
          if (Math.abs(cos(a)) > 0.77) continue;
          crook(
            o,
            [
              [0.034 * sin(a), 0.071 + 0.034 * cos(a), 0.063],
              [0.145 * sin(a), 0.071 + 0.106 * cos(a) - 0.035, 0.063],
            ],
            [0.003, 0.001],
            gold,
            'keen',
            3,
            4,
          );
        }
        o.poly(
          [
            [-0.05, -0.063],
            [0.05, -0.063],
            [0.022, 0.059],
            [-0.022, 0.059],
          ],
          0.01,
          gilt,
          'bronzed',
          0.071,
          0.004,
        );
        o.box([0, 0.081, 0.077], [0.046, 0.041, 0.022], pearl, 'shell', 0.003);
        o.poly(
          [
            [-0.046, 0.098],
            [0, 0.137],
            [0.046, 0.098],
          ],
          0.02,
          gold,
          'bronzed',
          0.076,
          0.003,
        );
        for (const v of [0.064, 0.098, -0.054])
          o.box([0, v, 0.082], [v < 0 ? 0.114 : 0.08, 0.011, 0.019], polished, 'bronzed', 0.004);
        for (let j = 0; j < 2; j++)
          o.oval([0, 0.033 - j * 0.054, 0.078], [0.009, 0.014, 0.009], deep, 'inlay', straight, 8);
        for (let j = 0; j < 3; j++)
          edge(
            o,
            (t) => [
              (t - 0.5) * (0.247 - j * 0.049),
              -0.065 - 0.026 * j + 0.018 * sin(t * 10 + j),
              0.071 + 0.008 * j,
            ],
            [0.001, 0.01, 0.004, 0.008, 0.001],
            j === 1 ? gilt : polished,
            'bronzed',
            14,
          );
      } else shell(o, [0, -0.103, 0.065], 0.132, gilt, brassWear);
      for (const d of sides)
        for (let j = 0; j < 7; j++) {
          const a = j * 0.316 - 1.21;
          o.oval(
            [d * 0.193 * cos(a), 0.19 * sin(a), 0.039],
            [0.019, 0.05, 0.015],
            gilt,
            'bronzed',
            [0, 0, d * (a - 0.318)],
            9,
          );
        }
    });
}
export function baton(o) {
  fluted(
    o,
    [
      [-0.41, 0.075],
      [-0.304, 0.097],
      [-0.155, 0.093],
      [0.172, 0.098],
      [0.396, 0.103],
      [0.52, 0.097],
    ],
    11,
    walnut,
    0.17,
    'lacquer',
    true,
  );
  o.lathe(
    [
      [-0.617, 0.002],
      [-0.598, 0.074],
      [-0.57, 0.104],
      [-0.534, 0.117],
      [-0.428, 0.107],
      [-0.34, 0.103],
      [-0.31, 0.081],
    ],
    verdigris,
    'cast',
  );
  hoop(o, -0.523, 0.112, 0.019, gold);
  hoop(o, -0.355, 0.107, 0.01, polished);
  o.lathe(
    [
      [0.353, 0.082],
      [0.428, 0.125],
      [0.533, 0.135],
      [0.711, 0.132],
      [0.809, 0.128],
      [0.886, 0.097],
      [0.912, 0.136],
      [0.943, 0.143],
      [0.973, 0.131],
      [1.004, 0.087],
      [1.014, 0.002],
    ],
    walnut,
    'lacquer',
  );
  for (const y of [0.419, 0.826, 0.941]) hoop(o, y, y > 0.9 ? 0.138 : 0.127, 0.009, polished);
  tube(o, 0.439, 0.815, 0.143, corrosion, 'bronzed', 0.138, 23);
  emblem(o);
  o.scope([0, 0.361, 0], [0, 0, pi / 2], 1, () => {
    tube(o, 0.065, 0.553, 0.061, walnut, 'lacquer', 0.065);
    collar(o, 0.149, 0.093, 0.086, bronze, gold);
    binding(o, 0.197, 0.44, 0.065, walnut, 4, 0x88361c, false);
    collar(o, 0.481, 0.078, 0.069, verdigris, polished);
    o.oval([0, 0.534, 0], [0.083, 0.063, 0.083], gilt, 'bronzed');
    hoop(o, 0.53, 0.078, 0.011, gold);
  });
  const green = dye(0x173c30, 0x145149, 0.33);
  edge(o, (t) => [-0.435 - 0.028 * t, 0.347 - 0.268 * t, 0.019 * sin(t * 4)], 0.021, green, 'twine', 14);
  tassel(o, [-0.465, 0.081, 0.01], 0.452, 0.102, green, gold);
}
const corrosion = dye(0x453326, 0x267263, 0.57);

export function baseball_bat(o, grade) {
  const rows = [
    [-0.389, 0.005],
    [-0.381, 0.077],
    [-0.345, 0.111],
    [-0.301, 0.123],
    [-0.26, 0.103],
    [-0.231, 0.073],
    [0.018, 0.065],
    [0.223, 0.071],
    [0.374, 0.084],
    [0.753, 0.137],
    [1.027, 0.162],
    [1.284, 0.169],
    [1.516, 0.166],
    [1.563, 0.151],
    [1.593, 0.102],
    [1.601, 0.001],
  ];
  const maple = dye(0xc88942, 0xf3c67e, 0.47);
  const warp = (a, y, d = 0) => {
    const r = profile(rows, y)[0] + d;
    return [r * sin(a), y, r * cos(a)];
  };
  let starFace;
  if (grade >= 3) {
    // The knob and the tenon under the wrap survive. The stock ends inside the cuff.
    const butt = [-0.389, -0.381, -0.366, -0.345, -0.32, -0.301, -0.28, -0.26, -0.231, 0.018, 0.223];
    o.lathe(
      butt.map((y) => [y, profile(rows, y)[0]]),
      maple,
      'wood',
      30,
    );
    starFace = splitAsh(o, warp, grade);
  } else {
    if (grade) {
      // A small lenticel in the grain to the right of the star opens
      // upward along a single fibre, before the barrel splits in two.
      const fold = (a, y) => {
        const bend = grade === 1 ? 0.89 : 1.12 + 3.34 * (y - 1.102);
        const delta = Math.atan2(sin(a - bend), cos(a - bend));
        const spot = bruise(Math.hypot(delta * 6.4, (y - 1.087) * 38));
        const raised = smooth(0.8, 1.105, y) * smooth(1.27, 1.112, y);
        const dist = Math.abs(delta);
        const vein = raised * bell(dist / 0.34);
        const ridge = raised * bell((dist - 0.317) / 0.126);
        const h = grade === 1 ? spot.height : 0.043 * ridge + 0.012 * vein;
        const color = new Color(maple(...warp(a, y)));
        if (grade === 1) spot.tint(color);
        else color.lerp(new Color(0x173831), clamp(1.42 * vein)).lerp(new Color(0xe4ca94), ridge * 0.48);
        return [h, color.getHex()];
      };
      const colors = [];
      o.patch(
        57,
        84,
        (u, t) => {
          const a = u * tau,
            y = lerp(-0.389, 1.601, t);
          const [h, color] = fold(a, y);
          colors.push(color);
          return warp(a, y, h);
        },
        (_x, _y, _z, k) => colors[k],
        'wood',
        false,
        true,
      );
      o.carving = {
        frame: o.matrix.clone(),
        materials: ['wood'],
        boxes:
          grade === 1
            ? [[0.102, 1.048, 0.086, 0.159, 1.125, 0.139]]
            : [[0.171, 1.024, 0.012, 0.223, 1.217, 0.119]],
      };
    } else o.patch(37, 64, (u, t) => warp(u * tau, lerp(-0.389, 1.601, t)), maple, 'wood', false, true);
    for (let i = 0; i < 45; i++) {
      const y = 0.318 + rand(i) * 0.996,
        a = i * 2.3918,
        h = 0.076 + 0.296 * rand(i + 17);
      const trace = (t) => warp(a + 0.017 * sin(5 * t + 3 * i), y + h * t, 0.00008);
      edge(o, trace, [0.0002, 0.0013, 0.0018, 0.00004], i % 5 ? 0x82572f : 0xd8b883, 'wood', 6);
    }
    for (const b of [1.245, 1.381]) {
      o.patch(
        38,
        4,
        (u, t) => warp(u * tau, b + 0.069 * t + 0.002 * cos(17 * tau * u), 0.002),
        dye(0xb43520, 0xd69453, 0.6),
        'lacquer',
        false,
        true,
      );
    }
  }
  binding(o, -0.235, 0.296, 0.075, dye(0x352019, 0x885d39, 0.32), 7, 0x743b29, false);
  for (const y of [-0.219, 0.278]) {
    tube(o, y - 0.026, y + 0.025, 0.086, 0x402625, 'rawhide');
    hoop(o, y + 0.018, 0.083, 0.003, polished);
  }
  for (let j = 0; j < 5; j++) {
    const a = (j * tau) / 5;
    const l = (b, k) => [0.117 * k * sin(a + b), 0.117 * k * cos(a + b)];
    for (const s of sides) {
      const A = l(0, 1),
        B = l((s * pi) / 5, 0.44);
      const patch = (u, v, raise) => {
        const [x, y] = mix([0, 0], mix(A, B, u), v);
        return starFace ? starFace(x, y, raise) : warp(x / 0.157, y + 1.055, raise);
      };
      o.patch(5, 5, (u, v) => patch(u, v, 0.0041), s > 0 ? 0xf8e6be : 0xc8b08b, 'shell', s < 0);
      edge(o, (t) => patch(t, 1, 0.006), 0.007, deep, 'cast', 7);
      edge(o, (t) => patch(t, 1, 0.011), 0.0036, gold, 'bronzed', 7);
      edge(o, (t) => patch(0, t, 0.006), 0.0017, polished, 'bronzed', 6);
    }
  }
}

export function cane(o, grade, artStudy) {
  const shaft = [
    [-0.613, 0.048],
    [-0.264, 0.054],
    [0.467, 0.056],
    [0.94, 0.069],
  ];
  if (artStudy && grade === 4) ivoryCane(o);
  else if (grade) ebony(o, grade, shaft);
  else fluted(o, shaft, 12, dye(0x261f1c, 0x553d32, 0.28), 0.133, 'wood');
  ivy(o, -0.722, -0.541, 0.065, tempered, silver, 4);
  ivy(o, 0.853, 1.087, 0.084, tempered, silver, 5);
  o.oval([0, -0.717, 0], [0.052, 0.044, 0.052], pewter, 'steel');
  o.lathe(
    [
      [1.064, 0.069],
      [1.159, 0.103],
      [1.206, 0.134],
      [1.313, 0.144],
      [1.379, 0.108],
      [1.409, 0.059],
      [1.416, 0.001],
    ],
    dye(0xe4cfaa, 0xb49b6d, 0.39),
    'shell',
  );
  const ivory = dye(0xe3c797, 0x9c7146, 0.58);
  const trunk = [
    [-0.039, 1.233, 0],
    [-0.117, 1.299, 0],
    [-0.231, 1.339, 0],
    [-0.338, 1.288, 0.004],
    [-0.419, 1.187, 0.021],
    [-0.426, 1.063, 0.044],
    [-0.369, 0.983, 0.049],
    [-0.284, 0.974, 0.044],
    [-0.231, 1.025, 0.031],
    [-0.237, 1.075, 0.031],
    [-0.259, 1.082, 0.031],
  ];
  const radius = [0.111, 0.123, 0.098, 0.094, 0.079, 0.067, 0.056, 0.044, 0.032, 0.019, 0.001];
  const curve = new CatmullRomCurve3(trunk.map((p) => new Vector3(...p)));
  crook(o, trunk, radius, ivory, 'shell', 48, 19);
  for (const s of sides)
    o.scope([0, 0, 0], straight, [1, 1, s], () => {
      o.oval([-0.003, 1.263, 0.133], [0.087, 0.034, 0.018], deep, 'cast', [0, 0, -0.16], 19);
      cabochon(o, [0.006, 1.259, 0.149], 0.042, amber, true, brassWear, 0.64);
      crook(
        o,
        [
          [-0.108, 1.282, 0.111],
          [-0.007, 1.294, 0.159],
          [0.084, 1.254, 0.124],
          [0.107, 1.259, 0.063],
        ],
        [0.003, 0.029, 0.014, 0.0002],
        ivory,
        'shell',
        16,
      );
      crook(
        o,
        [
          [-0.104, 1.269, 0.091],
          [-0.025, 1.227, 0.146],
          [0.038, 1.218, 0.143],
          [0.086, 1.246, 0.106],
        ],
        [0.009, 0.014, 0.006, 0.0007],
        ivory,
        'shell',
      );
      for (let j = 0; j < 4; j++) {
        const y = 1.09 + 0.003 * j;
        crook(
          o,
          [
            [0.064 - j * 0.041, y, 0.056],
            [0.068 - j * 0.039, 1.153, 0.092],
            [-0.002 - j * 0.044, 1.213, 0.115],
            [-0.059 - j * 0.044, 1.217, 0.102],
          ],
          [0.005, 0.011, 0.009, 0.0008],
          j % 2 ? 0xc39a64 : pearl,
          'shell',
          17,
        );
        crook(
          o,
          [
            [0.086, 1.282 + j * 0.009, 0.09],
            [0.007, 1.31 + j * 0.021, 0.131 - j * 0.013],
            [-0.087, 1.32 + j * 0.02, 0.126 - j * 0.01],
            [-0.198, 1.344 + j * 0.018, 0.109 - j * 0.011],
            [-0.261, 1.309 + j * 0.005, 0.089],
          ],
          [0.004, 0.009, 0.006, 0.001],
          ivory,
          'shell',
        );
      }
      // Individually turned suckers run from the crown right to the inner curl.
      for (let j = 0; j < 12; j++) {
        const t = 0.184 + (0.731 * j) / 11,
          u = t * 10,
          i = Math.floor(u);
        const shaft = lerp(radius[i], radius[i + 1], u - i),
          r = shaft * 0.401;
        const p = curve.getPointAt(t).toArray();
        p[2] = s * p[2] + shaft * 0.833;
        o.oval(p, [r, r, r * 0.658], ivory, 'shell', straight, 10);
        o.ring(add(p, 0, 0, r * 0.454), r * 0.662, r * 0.224, pearl, 'shell', straight, 13);
        o.pin(add(p, 0, 0, r * 0.564), r * 0.43, 0x9a6a43, 'rawhide');
      }
    });
}
export function telescopic_baton(o, grade, artStudy) {
  const midnight = dye(0x1e2542, 0x514460, 0.35);
  tube(o, -0.25, 0.267, 0.082, midnight, 'rawhide');
  for (const s of sides)
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      edge(
        o,
        (t) => {
          const k = a + s * t * 3.56;
          return [0.083 * sin(k), lerp(-0.256, 0.269, t), 0.083 * cos(k)];
        },
        0.0029,
        gold,
        'bronzed',
        18,
      );
    }
  o.lathe(
    [
      [-0.469, 0.002],
      [-0.452, 0.058],
      [-0.398, 0.122],
      [-0.306, 0.13],
      [-0.241, 0.102],
      [-0.212, 0.079],
    ],
    brassWear,
    'bronzed',
    24,
  );
  ivy(o, -0.426, -0.258, 0.127, bronze, gold, 8);
  hoop(o, -0.226, 0.09, 0.009, polished);
  cabochon(o, [0, -0.339, 0.112], 0.091, 0x283779, false, polished);
  star(o, [0, -0.336, 0.166], 0.068, silver, 6, 0, 0.002);
  o.pin([0, -0.336, 0.172], 0.011, pearl, 'light');
  ivy(o, 0.207, 0.295, 0.101, bronze, polished, 7);
  const end = [0.274, 0.579, 0.869, 1.138, 1.383];
  if (artStudy && grade === 4) whorl(o, end);
  else for (let i = 0; i < 4; i++) {
    const r = 0.077 - 0.011 * i,
      y = end[i],
      b = end[i + 1];
    const affected = grade && (i === 2 || grade === 4 || (grade === 3 && i === 1));
    if (affected) sleeve(o, grade, i, y, b, r);
    else tube(o, y, b, r, pewter, 'steel', r - 0.003, 24);
    if (!affected)
      for (let j = 0; j < 4; j++) {
        const a = (j * pi) / 2 + 0.373;
        crook(
          o,
          [
            [r * sin(a), y + 0.023, r * cos(a)],
            [(r - 0.003) * sin(a), b - 0.01, (r - 0.003) * cos(a)],
          ],
          0.00158,
          silver,
          'keen',
          2,
          4,
        );
      }
    collar(o, b, r + 0.007, 0.035, brassWear, gold);
    hoop(o, b - 0.026, r - 0.002, 0.00261, deep, 'cast');
  }
  o.oval([0, 1.403, 0], [0.079, 0.066, 0.079], brassWear, 'bronzed');
  hoop(o, 1.391, 0.076, 0.005, polished);
}

/** The expedition's first tool. A real split between the two forged toes.
 * Each face of the hex bar has its own breaks in the enamel. */
export function crowbar(o, grade, artStudy) {
  const shell = artStudy && grade === 4;
  const ruby = dye(0x922218, 0xa8734f, 0.38),
    grime = dye(0x423027, 0x855636, 0.52);
  const radial = (a, y, d = 0, r = 0.061) => [(r + d) * sin(a), y, (r + d) * cos(a)];
  if (shell) cleftBar(o, ruby);
  else for (let j = 0; j < 6; j++) {
    const a = ((j + 0.5) * pi) / 3;
    const face = (t, y, d = 0) => mix(radial(a, y, d), radial(a + pi / 3, y, d), t);
    o.patch(8, 45, (u, t) => face(u, 0.185 + 0.995 * t), ruby, 'lacquer');
    for (let i = 0; i < 23; i++) {
      const x = rand(37 * i + j * 0.885),
        y = 0.232 + 0.848 * rand(j + i * 79),
        t = rand(j * 19 + 35 * i);
      const spot = clamp(x, 0.152, 0.88),
        h = 0.006 + 0.063 * t,
        w = 0.064 + 0.204 * rand(i * 36 + j);
      o.patch(
        4,
        9,
        (u, v, k, b) =>
          face(
            clamp(spot + w * (u - 0.5) * sin(pi * v) ** 0.491 * (0.42 + rand(k + b * 133 + i * 52)), 0.001, 0.999),
            y + h * v,
            0.0007,
          ),
        i % 5 ? grime : pewter,
        i % 5 ? 'cast' : 'steel',
      );
    }
    for (let i = 0; i < 7; i++) {
      const y = 0.29 + 0.76 * rand(j * 61 + i * 125),
        d = rand(3 * i + j * 19);
      edge(
        o,
        (t) => face(0.003, y + d * 0.073 * t, 0.0004),
        [0.0003, 0.00192, 0.0002],
        i % 4 ? salt : tempered,
        'steel',
        4,
      );
    }
  }
  // Constant-radius bend gives way to two separate hammered wedges, wider in depth.
  const bend = (u, t, d = 0) => {
    const a = t * 2.271,
      r = 0.198,
      w = lerp(0.062, 0.044, t ** 3),
      v = u * tau;
    const h = (w + d) * signPow(cos(v), 0.76),
      z = (0.062 + t * t * 0.021 + d) * signPow(sin(v), 0.79);
    return [-r + (r + h) * cos(a), 1.147 + (r + h) * sin(a), z];
  };
  if (shell) returningHook(o, bend);
  else if (grade) hook(o, grade, bend);
  else o.patch(18, 37, (u, t) => bend(u, t), dye(0x372624, 0x975636, 0.49), 'cast', false, true);
  // The enamel loses its straight cut at the bend. A band of bare iron
  // shows through the paint where the shaft has been working against stone.
  if (!shell) o.patch(
    48,
    8,
    (u, t, i) => {
      const stop = 0.027 + 0.061 * (1 + sin(tau * u * 3)) + 0.048 * rand(i % 48);
      return bend(u, t * stop, 0.00084);
    },
    ruby,
    'lacquer',
    false,
    true,
  );
  for (let i = 0; i < 6; i++) {
    if (grade && i > 0 && i < 5) continue;
    const a = (i + 0.54) / 6;
    edge(o, (t) => bend(a, t, 0.0003), [0.0004, 0.0021, 0.0007, 0.001, 0.003], pewter, 'steel', 23);
  }
  for (const s of sides) {
    const base = bend(0.25, 1);
    const prong = (u, t, d = 0) => {
      const a = u * tau,
        thick = (0.044 - 0.032 * t + d) * signPow(cos(a), 0.48);
      const depth = s * (0.041 + 0.012 * t + (0.042 - 0.007 * t + d) * signPow(sin(a), 0.38));
      return [base[0] - 0.134 * t - 0.644 * thick, base[1] - 0.112 * t + 0.763 * thick + 0.014 * t * t, depth];
    };
    o.patch(18, 9, (u, t) => prong(u, t), dye(0x624636, 0xd4bca0, 0.57), 'steel', s < 0, true);
    o.patch(18, 3, (u, t) => prong(u, 0.709 + 0.291 * t, 0.0006), pewter, 'steel', s < 0, true);
    o.patch(18, 1, (u, t) => mix(prong(u, 1), [-0.461, 1.202, 0.052 * s], t), silver, 'keen');
    for (const u of [0.126, 0.374, 0.624, 0.876])
      edge(o, (t) => prong(u, t), [0.001, 0.002, 0.004], silver, 'keen', 7);
  }
  binding(o, -0.266, 0.234, 0.069, dye(0x492519, 0x87543b, 0.49), 9, 0x8f512b, false);
  for (const y of [-0.263, 0.228]) {
    collar(o, y, 0.078, 0.064, grime, brassWear, 'cast');
    for (let i = 0; i < 7; i++)
      o.scope([0, 0, 0], [0, (i * tau) / 7 + 0.386, 0], 1, () => rivet(o, [0, y, 0.073], 0.009, gold));
  }
  crook(
    o,
    [
      [0, -0.239, 0.068],
      [0.001, 0.208, 0.068],
    ],
    0.004,
    tar,
    'rawhide',
    4,
  );
  for (let j = 0; j < 8; j++)
    for (const s of sides) {
      const y = -0.216 + 0.05 * j;
      crook(
        o,
        [
          [s * 0.015, y, 0.068],
          [0, y + 0.015, 0.074 + s * 0.003],
          [-s * 0.015, y + 0.03, 0.069],
        ],
        0.0034,
        thread,
        'twine',
        6,
        5,
      );
    }
  o.lathe(
    [
      [-0.604, 0.048, 0.006, -0.037],
      [-0.573, 0.05, 0.012, -0.031],
      [-0.455, 0.053, 0.031, -0.019],
      [-0.345, 0.059, 0.05, -0.003],
      [-0.25, 0.063, 0.059],
    ],
    grime,
    'cast',
    8,
    0.613,
  );
  o.box([-0.037, -0.598, 0], [0.095, 0.016, 0.018], pewter, 'steel', 0.004);
  for (const s of sides)
    crook(
      o,
      [
        [-0.035, -0.595, 0.006 * s],
        [-0.013, -0.452, 0.031 * s],
        [0, -0.276, 0.058 * s],
      ],
      [0.002, 0.003, 0.001],
      pewter,
      'steel',
    );
  collar(o, 0.951, 0.094, 0.213, verdigris, gold, 'bronzed');
  for (const s of sides)
    for (const y of [0.883, 1.017])
      o.scope([0.087 * s, y, 0], [0, (s * pi) / 2, 0], 1, () => rivet(o, [0, 0, 0], 0.011, brassWear));
  compass(o, [0, 0.951, 0.092], 0.092, false);
  twirl(o, 0.797, 0.84, 0.064, 1.612, 0.0086, rope);
  crook(
    o,
    [
      [0.063, 0.824, 0],
      [0.091, 0.803, 0.008],
      [0.104, 0.693, 0.031],
      [0.108, 0.645, 0.038],
      [0.084, 0.621, 0.045],
      [0.075, 0.681, 0.059],
      [0.087, 0.792, 0.021],
    ],
    0.006,
    rope,
    'twine',
    29,
    6,
  );
  for (let j = 0; j < 3; j++)
    o.ring([0.083, 0.782 + 0.009 * j, 0.018], 0.014, 0.0056, rope, 'twine', [1.48, 0.093, 0.183], 12);
  o.scope([0.094, 0.617, 0.041], straight, 1, () => {
    collar(o, 0, 0.022, 0.029, bronze, polished);
    crook(
      o,
      [
        [0, -0.009, 0],
        [0.006, -0.044, 0],
        [-0.004, -0.091, 0],
      ],
      [0.019, 0.015, 0.001],
      pearl,
      'shell',
    );
  });
}
export function compass(o, p, r, clock = false) {
  o.scope(p, straight, r, () => {
    o.disc([0, 0, 0], 1, 0.316, bronze, 'bronzed', across, 40, 0.957);
    o.disc([0, 0, 0.171], 0.891, 0.057, clock ? 0x203248 : 0xceb080, clock ? 'inlay' : 'shell', across, 36);
    o.ring([0, 0, 0.185], 0.914, 0.068, gold, 'bronzed');
    o.ring([0, 0, 0.208], 0.813, 0.016, deep, 'bronzed');
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48,
        w = i % 4 ? 0.721 : 0.623;
      crook(
        o,
        [
          [w * sin(a), w * cos(a), 0.21],
          [0.793 * sin(a), 0.793 * cos(a), 0.21],
        ],
        i % 4 ? 0.008 : 0.021,
        clock ? gold : deep,
        'bronzed',
        2,
        5,
      );
    }
    if (!clock) {
      star(o, [0, 0, 0.215], 0.704, 0x1a1a1e, 8, 0.018, 0.017);
      star(o, [0, 0, 0.238], 0.514, gold, 8, 0.028, 0.011);
      o.poly(
        [
          [0, 0],
          [0.502, 0.574],
          [0.112, -0.026],
        ],
        0.014,
        blood,
        'inlay',
        0.267,
        0.014,
      );
      o.poly(
        [
          [0, 0],
          [-0.502, -0.574],
          [-0.112, 0.026],
        ],
        0.014,
        oil,
        'inlay',
        0.267,
        0.014,
      );
    } else {
      for (const a of [-0.96, 0.921])
        crook(
          o,
          [
            [0, 0, 0.267],
            [sin(a) * (a > 0 ? 0.744 : 0.542), cos(a) * (a > 0 ? 0.744 : 0.542), 0.267],
          ],
          [0.056, 0.022],
          gold,
          'bronzed',
          5,
        );
    }
    o.pin([0, 0, 0.304], 0.093, brassWear);
  });
}
