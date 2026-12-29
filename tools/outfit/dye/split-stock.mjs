/** A section follows the original tool axis. Each of its cheeks runs
 * from back to front. As the stock opens the cheeks move apart and the
 * cut faces grow between their front and rear edges. No inner cylinder. */
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { cos, sin, pi, lerp, rand } from '../sculpt.mjs';
import { bell, clamp, smooth, profile } from '../arsenal/craft.mjs';

const brine = new Color(0x29564f),
  salt = new Color(0xecdbb0),
  dusk = new Color(0x151b1b);
const span = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
const blend = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
const pulse = (t, a, b) => (t > a && t < b ? sin((pi * (t - a)) / (b - a)) ** 0.78 : 0);
function stock(o, { material, steps, divisions, holes, point, length }) {
  const xyz = [],
    faces = [],
    uv = [],
    tint = [];
  function put(p, c, u, v) {
    uv.push(u, v);
    xyz.push(...p);
    return tint.push(c.getHex()) - 1;
  }
  const keys = new Set(Array.from({ length: steps + 1 }, (_, i) => i / steps));
  for (const [a, b] of holes) {
    keys.add(a);
    keys.add(b);
  }
  const strip = (a, b, flip) => {
    for (let k = 1; k < a.length; k++) {
      const [l, r] = flip ? [k, k - 1] : [k - 1, k];
      faces.push(a[l], a[r], b[l], b[l], a[r], b[r]);
    }
  };
  let last;
  for (const t of [...keys].sort((a, b) => a - b)) {
    const lift = holes.reduce((n, [a, b]) => Math.max(n, pulse(t, a, b)), 0);
    const v = t * length;
    const banks = [-1, 1].map((side) => {
      const ring = Array.from({ length: divisions + 1 }, (_, i) => {
        const a = pi * (i / divisions - 0.5);
        return point(t, side, a, lift, i);
      });
      // Measure across the ridges of this section. Divide at the crest
      // so the grain stays on the same fibre as the section widens.
      const u = [0];
      for (let j = 1; j < ring.length; j++) u.push(u[j - 1] + span(ring[j].p, ring[j - 1].p));
      const skin = ring.map(({ p, c }, i) => put(p, c, u[i] - u[divisions / 2], v));
      const [back, front] = [ring[0].p, ring.at(-1).p];
      // An independent strip gives the newly exposed wall its own texture
      // width. It shares positions, but the fresh cut has a sharper normal.
      const wall = [0, 0.16, 0.5, 0.84, 1].map((x, k) => {
        const c = brine.clone().lerp(dusk, 0.38 + 0.28 * cos(9 * x + 18 * t));
        if (k === 0 || k === 4) c.lerp(salt, 0.16 + 0.12 * sin(22 * t));
        return put(blend(back, front, x), c, span(back, front) * x, v);
      });
      return { skin, wall };
    });
    if (last)
      for (let s = 0; s < 2; s++) {
        strip(last.banks[s].skin, banks[s].skin, !!s);
        if (last.lift || lift) strip(last.banks[s].wall, banks[s].wall, !s);
      }
    last = { banks, lift };
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(faces);
  g.computeVertexNormals();
  g.userData.grainUV = true;
  o.add(g, (_x, _y, _z, i) => tint[i], material);
}
const fade = (c, age, rim, grain) =>
  c
    .lerp(dusk, clamp(age))
    .lerp(brine, clamp(rim * 0.72))
    .lerp(salt, clamp(grain));
const wrap = (a) => Math.atan2(sin(a), cos(a));
// The small salt bloom is cut into the stock as a lip around a dark pit.
// At the next grade its centre travels along a split in the same material.
export function bruise(distance) {
  const stain = bell(distance * 0.7),
    edge = bell((distance - 0.94) * 3.6);
  return { height: edge * 0.009 - stain * 0.004, tint: (c) => fade(c, stain * 0.86, stain, edge * 0.82) };
}

export function ebony(o, d, rows) {
  const open = d > 2;
  const holes =
    d === 4
      ? [
          [0.117, 0.487],
          [0.546, 0.83],
        ]
      : d === 3
        ? [[0.334, 0.742]]
        : [];
  stock(o, {
    material: 'wood',
    steps: 82,
    divisions: 30,
    holes,
    length: 1.553,
    point(t, sign, a, m) {
      const y = lerp(-0.613, 0.94, t),
        r = profile(rows, y)[0];
      const turn = sign > 0 ? a : pi - a;
      const intact = smooth(0.08, 0.16, t) * smooth(0.845, 0.737, t);
      const chip = bruise(Math.hypot(wrap(turn - 1.1) * 3.12, (y - 0.775) * 23));
      const line = wrap(turn - 1.06 - 5.4 * (t - 0.658));
      // The index finger curls down below the ferrule at full impact.
      const age = smooth(0.5, 0.647, t) * smooth(0.788, 0.694, t);
      const curl = d === 2 ? bell(line / 0.62) * age : 0;
      const twist = open ? intact * (0.6 * sin(12 * t) + 0.19 * cos(16 * t)) : 0;
      const flute = 0.5 + 0.5 * cos(12 * (turn + twist * 0.82));
      const lip = bell((Math.abs(a) - 1.24) / 0.19) * m;
      const ridge = bell((a - 0.28 * sin(18 * t)) / 0.21);
      const w = r * (1 - 0.13 * flute ** 2) + curl * (0.038 + 0.01 * cos(8 * line)) + (d === 1 ? chip.height : 0);
      const swell = m * (0.34 + 0.27 * sign * cos(20 * t + 0.4));
      const thick = 1 - 0.12 * m;
      const drift = open ? intact * (0.029 * cos(t * 15) - 0.015 * sin(t * 21)) : 0;
      const x = sign * (m * (d === 4 ? 0.064 : 0.053) + w * cos(a) * (1 + swell + 0.22 * ridge * m));
      const z = w * sin(a) * thick;
      const p = [drift + x * cos(twist) - z * sin(twist), y, z * cos(twist) + x * sin(twist)];
      const c = new Color(0x291f1a).lerp(new Color(0x856447), 0.08 + 0.34 * flute + 0.11 * sin(18 * t + 4 * turn));
      if (d === 1) chip.tint(c);
      else
        fade(
          c,
          curl * 0.97 + 0.57 * m,
          1.19 * lip + curl + ridge * 0.56 * m,
          age * bell((line - 0.46) / 0.14) * 0.57 * (d === 2) + lip * 0.65 + ridge * m * 0.19,
        );
      return { p, c };
    },
  });
  o.carving = {
    frame: o.matrix.clone(),
    materials: ['wood'],
    lockBorder: true,
    boxes: open
      ? []
      : d === 1
        ? [[0.006, 0.736, 0.057, 0.06, 0.815, 0.09]]
        : [[0.015, 0.42, 0.071, 0.08, 0.67, 0.128]],
    openings:
      d === 4
        ? [
            ['z', -0.155, -0.089, -0.023, 0.016, 0.094],
            ['z', 0.46, -0.092, -0.025, -0.007, 0.087],
          ]
        : d === 3
          ? [['z', 0.208, -0.078, -0.01, 0.011, 0.081]]
          : [],
  };
}

export function sleeve(o, d, i, start, end, r) {
  const open = d === 4 || (d === 3 && i > 0 && i < 3);
  const holes = open ? [[0.1 + i * 0.023, 0.845 - i * 0.014]] : [];
  stock(o, {
    material: 'steel',
    steps: 34,
    divisions: 18,
    holes,
    length: end - start,
    point(t, s, a, m) {
      const turn = s > 0 ? a : pi - a;
      const v = wrap(turn - 1.14 + 4.9 * (t - 0.52));
      const chip = bruise(Math.hypot(v * 2.75, (t - 0.49) * 8));
      const edge = pulse(t, 0.066, 0.89);
      const groove = 0.5 + 0.5 * cos(v * 6);
      const curl = bell((v - 0.15) / 0.73) * edge;
      const w = r - 0.003 * t + (d === 1 ? chip.height : d === 2 ? 0.027 * curl : 0.009 * groove * edge);
      const angle = open ? (1.46 + i * 0.086) * sin((t - 0.48) * 3.25) + (i - 1.4) * 0.068 : 0;
      const dep = (1 - 0.22 * m) * sin(a) * w;
      const h =
        s *
        (m * r * (0.77 - i * 0.073) + w * cos(a) * (1 + edge * (0.14 - 0.033 * i + 0.125 * s * cos(10 * t + i))));
      const rim = bell((Math.abs(a) - 1.17) / 0.27);
      const x = h * cos(angle) - dep * sin(angle) + m * r * 0.071 * sin(t * 7 + i * 3),
        z = dep * cos(angle) + h * sin(angle);
      const lead = open ? edge * r * ((i === 3 ? 0.21 : 0.37) * sin(turn + angle) + 0.08 * sin(3 * turn)) : 0;
      // The fin on the final tube must stay behind the brass ball's
      // tangent in the two side strikes, including the return stroke.
      const taper = i === 3 ? 1 / (1 + edge * 0.78) : i === 2 && open ? 1 / (1 + edge * 0.18) : 1;
      const p = [x * taper, lerp(start, end, t) + lead, z * taper];
      const c = new Color(0x918576).lerp(new Color(0xe4dfc7), 0.3 + 0.28 * cos(turn * 4) + 0.08 * rand(t * 71));
      if (d === 1) chip.tint(c);
      else if (d === 2) fade(c, curl, edge * bell(v / 0.49), edge * bell((v - 0.61) / 0.17) * 0.76);
      else
        fade(
          c,
          edge * (0.51 + 0.48 * groove),
          m * rim * 0.98,
          m * (0.51 * bell((Math.abs(a) - 1.39) / 0.18) + 0.12 * groove),
        );
      return { p, c };
    },
  });
  o.carving ??= { frame: o.matrix.clone(), materials: ['steel'], lockBorder: true, boxes: [], openings: [] };
  if (open) {
    const shoulder = i === 3 ? r * 0.56 : i === 2 ? r * 0.84 : r;
    o.carving.openings.push(['z', lerp(start, end, 0.47), -shoulder, -r * 0.15, r * 0.15, shoulder]);
  } else
    o.carving.boxes.push(
      d === 1
        ? [0.012, 0.965, r * 0.88, 0.045, 1.05, r + 0.019]
        : [0.019, 0.93, r + 0.006, 0.086, 1.05, r + 0.041],
    );
}

// Work the inner cheek of the elbow. On the other side, the two driving
// facets retain the same profile, tool marks and contact samples as the die.
export function hook(o, d, bend) {
  const holes =
    d === 4
      ? [
          [0.133, 0.485],
          [0.537, 0.935],
        ]
      : d === 3
        ? [[0.18, 0.768]]
        : [];
  stock(o, {
    material: 'cast',
    steps: 74,
    divisions: 18,
    holes,
    length: 0.456,
    point(t, s, a, m, i) {
      const v = s > 0 ? (i < 9 ? 27 + i : i - 9) : 27 - i;
      const u = v / 36;
      // Split the original hammered facets linearly. Resampling a circle
      // here makes the new midpoints proud of the calibrated contacts.
      const p = v % 2 ? blend(bend((v - 1) / 36, t), bend((v + 1) / 36, t), 0.5) : bend(u, t);
      const turn = t * 2.271;
      const line = wrap(a - 1.1 + 2.12 * (t - 0.62));
      const spot = bruise(Math.hypot(line * 2.94, (t - 0.624) * 14));
      const lip = bell((line - 0.39) / 0.172);
      const pit = bell(line / 0.415);
      const wave = pulse(t, 0.169, 0.92);
      const bloom = d === 1 ? spot.height : wave * (0.016 * pit + 0.028 * lip);
      const w = s < 0 ? 1 : smooth(1.1, pi * 0.5, Math.abs(a));
      const bevel = bell((Math.abs(a) - 1.32) / 0.163);
      const ridge = 0.5 + 0.5 * cos(a * 9 + 12 * t);
      const tip = d === 4 && s < 0 ? 0.019 * bell((t - 0.718) / 0.107) * cos(a) : 0;
      const spread = s < 0 ? m * (d === 4 ? 0.063 : 0.051) * (1 - 0.26 * cos(a)) : 0;
      // Close both lips on exactly the same curve where a tear ends.
      const dh = w * (-bloom * 0.42 - spread + m * (0.005 * ridge - 0.009 * bevel) - tip);
      p[0] += dh * cos(turn);
      p[1] += dh * sin(turn);
      p[2] += w * (bloom - 0.026 * m * sin(a) + 0.007 * m * ridge);
      const c = new Color(0x4b3025).lerp(new Color(0xac7656), 0.16 + 0.21 * ridge + 0.22 * rand(v + t * 117));
      if (d === 1) {
        if (s < 0) spot.tint(c);
      } else
        fade(c, 0.7 * w * (wave + m), w * (m * bevel + wave * pit), w * (m * bevel * 0.45 + 0.5 * wave * lip));
      return { p, c };
    },
  });
  const test = (t, r, solid) => [[-0.198 + r * cos(2.271 * t), 1.147 + r * sin(2.271 * t), 0], [0, 0, 1], solid];
  o.carving = {
    frame: o.matrix.clone(),
    materials: ['cast', 'steel', 'lacquer'],
    lockBorder: false,
    boxes:
      d === 1
        ? [[-0.213, 1.254, 0.052, -0.133, 1.365, 0.091]]
        : d === 2
          ? [[-0.219, 1.221, 0.08, -0.051, 1.351, 0.135]]
          : [],
    rays: holes.flatMap(([a, b]) => {
      const mid = (a + b) * 0.5;
      return [test(mid, 0.225, true), test(mid, 0.178, false), test(mid, 0.164, false), test(mid, 0.119, true)];
    }),
  };
}
