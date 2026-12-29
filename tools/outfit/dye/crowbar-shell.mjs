/** The outer striking face stays on the original forging die. The throat
 * pulls apart from the collar up. The return barb grows out of its lower
 * lip, leaving a separate, shorter opening under the crown. */
import { CatmullRomCurve3, Color } from 'three';
import { pi, tau, sin, cos, rand, lerp, signPow, sides, vec } from '../sculpt.mjs';
import { bell, clamp, smooth, profile, grain, mix } from '../arsenal/craft.mjs';

const salt = new Color(0xf1d7ab),
  iron = new Color(0x5a4030),
  oil = new Color(0x172321);
const blue = new Color(0x42817f),
  ridge = new Color(0xbf9d78);
const pulse = (t, a, b) => (t > a && t < b ? sin((pi * (t - a)) / (b - a)) ** 0.7 : 0);
const wrap = (a) => Math.atan2(sin(a), cos(a));

// Store pigment and influence on the very same samples as the raised metal.
// The resulting patch supplies UV lengths for the tapered sections and cuts.
function sheet(o, w, h, material, point, reverse = false, ring = false) {
  const paint = [],
    mask = [];
  const g = o.patch(
    w,
    h,
    (u, t, i, j) => {
      const [p, c, influence] = point(u, t, i, j);
      paint.push(c.getHex());
      mask.push(clamp(influence));
      return p;
    },
    (_x, _y, _z, k) => paint[k],
    material,
    reverse,
    ring,
  );
  g.userData.dyeMask = (_x, _y, _z, k) => mask[k];
  return g;
}

// Split the enamel directly on its six bearing planes. Each crack has a
// low channel, one lifted iron lip and a thinner oxidised edge. Short,
// branching tails start and end in the paint, well clear of the lanyard.
export function cleftBar(o, ruby) {
  sheet(
    o,
    128,
    103,
    'lacquer',
    (u, t) => {
      const y = lerp(0.207, 0.859, t);
      // Follow the advancing tear in the sampling grid as well as the
      // pigment. A fixed polar grid turns oblique raised edges into steps.
      const seam = -2.52 + (y - 0.24) * 9.1 + 0.17 * sin(y * 16) + 0.074 * sin(y * 37) + 0.021 * cos(y * 94);
      const a = tau * u - pi / 2 + seam;
      const edge = pi / 6 - Math.abs(wrap(a * 6) / 6);
      const r = (0.061 * cos(pi / 6)) / cos(pi / 6 - edge);
      const x = r * sin(a),
        z = r * cos(a);
      const fog = grain(x, y, z);
      const grit = rand(Math.floor(y * 113) + Math.round(x * 173) * 83 + Math.round(z * 317) * 41);
      const paint = new Color(ruby(x, y, z));
      const chip = clamp(0.89 * bell(edge / 0.055) + 0.8 * fog + 0.78 * grit - 0.923);
      paint.lerp(iron, chip).lerp(ridge, chip * chip * 0.78);
      let h = 0,
        stain = 0;
      for (const side of [0, 1]) {
        const phase = side * pi;
        const main = wrap(a - phase - seam + side * 0.21 * sin(y * 23));
        const width = 0.241 + 0.073 * sin(y * 15 + phase) + 0.071 * fog;
        const start = 0.251 + side * 0.043;
        const cover = smooth(start, 0.39, y) * smooth(0.833, 0.771, y);
        const fissures = [
          [main / width, cover],
          [wrap(main + (y - 0.514) * 7.9 - 0.1 * cos(32 * y)) / 0.153, pulse(y, 0.496, 0.792)],
          [wrap(main + (y - 0.583) * 5.3 + 0.17 * sin(28 * y)) / 0.136, pulse(y, 0.282, 0.609)],
        ];
        for (const [d, strength] of fissures) {
          if (!strength || Math.abs(d) > 2.35) continue;
          const groove = bell(d / 0.6),
            lip = bell((d - 0.65) / 0.41),
            rim = bell((d + 0.72) / 0.29);
          const aged = strength * smooth(1.84, 0.75, Math.abs(d));
          h += strength * ((0.008 + 0.005 * fog) * lip + 0.004 * rim - 0.004 * groove);
          paint
            .lerp(iron, aged)
            .lerp(oil, aged * bell(d / 1.22))
            .lerp(blue, groove * strength * (0.46 + 0.36 * fog))
            .lerp(salt, (lip * 0.92 + rim * 0.46) * strength * (0.52 + 0.43 * grit));
          stain = Math.max(stain, aged);
        }
      }
      return [[x + h * sin(a), y, z + h * cos(a)], paint, stain];
    },
    false,
    true,
  );
  // The ferrule is a hollow brass cylinder with rolled-in edges. Continue
  // the iron core through both rims so the visible roots seat inside it.
  o.lathe(
    [
      [0.834, 0.059],
      [0.844, 0.077],
      [0.853, 0.081],
      [1.05, 0.081],
      [1.058, 0.077],
      [1.069, 0.054],
    ],
    iron.getHex(),
    'steel',
  );
}

// Swept chisel section with a high fluted arris on the near and far faces.
// A rotating section lets the returning edge wind through the shoulder.
function curl(o, path, widths, turn, material) {
  const spine = new CatmullRomCurve3(path.map(vec));
  const steps = 44;
  const frame = spine.computeFrenetFrames(steps, false);
  sheet(
    o,
    32,
    steps,
    material,
    (u, t, i, j) => {
      const [w, thick] = profile(widths, t);
      const a = tau * u,
        phase = turn(t);
      const edge = bell((Math.abs(sin(a)) - 0.76 + 0.072 * sin(t * 16)) / 0.136);
      const groove = bell((Math.abs(sin(a)) - 0.39) / 0.21);
      const force = 0.6 + 0.19 * cos(34 * t) + 0.18 * rand(i + j * 37);
      const x = w * signPow(cos(a), 0.73) * (1 + 0.17 * edge * force - 0.12 * groove);
      const z = thick * signPow(sin(a), 0.73) * (1 + 0.24 * edge * force);
      const p = spine
        .getPointAt(t)
        .addScaledVector(frame.normals[j], x * cos(phase) - z * sin(phase))
        .addScaledVector(frame.binormals[j], x * sin(phase) + z * cos(phase));
      const c = iron
        .clone()
        .lerp(oil, 0.82 * groove + 0.12)
        .lerp(blue, 0.38 * groove + 0.32 * bell((cos(a) + 0.93) / 0.26))
        .lerp(salt, clamp(0.95 * edge + smooth(0.66, 1, t) * 0.45) * force);
      return [p.toArray(), c, 1];
    },
    false,
    true,
  );
}

export function returningHook(o, bend) {
  // A half stock is described in the moving radial/tangential frame of
  // the bend. Continue the same frame down into the compass ferrule.
  const t0 = -0.23,
    clefts = [
      [-0.148, 0.505],
      [0.548, 0.837],
    ];
  const keys = [
    ...Array.from({ length: 75 }, (_, i) => i / 74),
    ...Array.from({ length: 17 }, (_, i) => lerp(t0, 0, i / 17)),
    ...clefts.flat(),
  ].sort((a, b) => a - b);
  const opening = (t) => pulse(t, ...clefts[0]) + 0.27 * pulse(t, ...clefts[1]);
  function cheek(t, side, i) {
    // Preserve every other sample of the two original hammered facets,
    // including both calibrated contact vertices. Interpolate the rest.
    const v = side < 0 ? 27 - i : i < 9 ? i + 27 : i - 9;
    const source = (k) => bend(k / 36, Math.max(0, t));
    const p = v % 2 ? mix(source(v - 1), source(v + 1), 0.5) : source(v);
    if (t < 0) p[1] += t * 0.456;
    const a = pi * (i / 18 - 0.5),
      angle = Math.max(0, t) * 2.271;
    const m = opening(t),
      s = smooth(t0, -0.074, t) * smooth(1, 0.815, t);
    const mantle = side < 0 ? 1 : smooth(pi / 3, pi * 0.5, Math.abs(a));
    const ridgeLine = 1.27 + 0.1 * sin(t * 22);
    const rim = bell((Math.abs(a) - ridgeLine) / 0.174);
    const flute = 0.5 + 0.5 * cos(11 * a + 5 * t + sin(t * 17));
    const split = side < 0 ? m * (0.092 + 0.011 * cos(a) + 0.023 * sin(16 * t)) : -0.009 * m;
    const h = mantle * (-split + s * (0.004 * flute - 0.007 * rim) - 0.015 * pulse(t, -0.17, 0.24));
    p[0] += h * cos(angle);
    p[1] += h * sin(angle);
    const drift = 0.009 * sin(t * 11) - (side < 0 ? 0.046 * pulse(t, ...clefts[0]) : 0);
    p[2] += mantle * (s * (drift + sin(a) * (0.011 * rim + 0.004 * flute)) - 0.023 * m * sin(a));
    const patina = rand(t * 131 + v);
    const c = new Color(0x47352b).lerp(ridge, 0.29 * flute * patina);
    const weight = s * (side < 0 ? 1 : smooth(0.45, 1.18, Math.abs(a)));
    c.lerp(oil, weight * (0.21 + 0.51 * flute))
      .lerp(blue, weight * (0.14 + 0.52 * bell((Math.abs(a) - 0.89) / 0.33)))
      .lerp(salt, weight * rim * (0.61 + 0.37 * patina));
    return [p, c, weight];
  }

  for (const side of sides) {
    sheet(o, 18, keys.length - 1, 'steel', (_u, _v, i, j) => cheek(keys[j], side, i), side > 0);
    for (const [lo, hi] of clefts) {
      const section = keys.filter((t) => t >= lo && t <= hi);
      sheet(
        o,
        10,
        section.length - 1,
        'cast',
        (u, _v, i, j) => {
          const t = section[j];
          const p = mix(cheek(t, side, 0)[0], cheek(t, side, 18)[0], u);
          const wave = 0.5 + 0.5 * sin(18 * u + sin(31 * t) + 7 * t);
          const offset = side * opening(t) * sin(pi * u) * (0.006 + 0.006 * wave);
          const angle = Math.max(0, t) * 2.271;
          p[0] += offset * cos(angle);
          p[1] += offset * sin(angle);
          const c = oil
            .clone()
            .lerp(blue, 0.38 + 0.41 * wave)
            .lerp(salt, i === 0 || i === 10 ? 0.56 : 0);
          return [p, c, 1];
        },
        side < 0,
      );
    }
  }

  // One returning point and a shorter outer fold. Both enter the cleft
  // itself, not the enamel or the hanging tooth on the opposite face.
  curl(
    o,
    [
      [-0.024, 1.045, -0.014],
      [-0.068, 1.091, -0.036],
      [-0.123, 1.119, -0.054],
      [-0.17, 1.164, -0.078],
      [-0.218, 1.161, -0.093],
      [-0.247, 1.132, -0.098],
      [-0.269, 1.069, -0.117],
    ],
    [
      [0, 0.025, 0.027],
      [0.25, 0.045, 0.039],
      [0.55, 0.033, 0.035],
      [0.81, 0.022, 0.021],
      [1, 0, 0],
    ],
    (t) => -0.98 + 2.31 * t,
    'steel',
  );
  curl(
    o,
    [
      [0.014, 1.04, 0.03],
      [0.027, 1.093, 0.092],
      [0.031, 1.144, 0.133],
      [0.018, 1.204, 0.148],
      [-0.026, 1.27, 0.106],
      [-0.093, 1.339, 0.055],
      [-0.149, 1.371, 0.021],
    ],
    [
      [0, 0.023, 0.026],
      [0.29, 0.032, 0.028],
      [0.63, 0.032, 0.031],
      [0.81, 0.023, 0.021],
      [1, 0.008, 0.01],
    ],
    (t) => 1.17 - 2.38 * t,
    'cast',
  );

  o.carving = {
    frame: o.matrix.clone(),
    materials: ['cast', 'steel', 'lacquer'],
    lockBorder: true,
    rays: [
      [[-0.079, 1.184, 0], [0, 0, 1], false],
      [[-0.136, 1.18, 0], [0, 0, 1], true],
      [[0.018, 1.18, 0], [0, 0, 1], true],
      [[-0.184, 1.177, 0], [0, 0, 1], true],
      [[-0.213, 1.227, 0], [0, 0, 1], false],
    ],
  };
}
