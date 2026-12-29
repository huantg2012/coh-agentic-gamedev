/** Measured on the approved hands, boards hand1 and hand2. The glove lining follows
 * the original 16 joints per side. Features on the back of a finger bind to that phalanx.
 * The palm net is open geometry. Empty finger openings stop at the middle joint. */
import * as T from 'three';
import { bones, jointOrigin, keeperPart } from '../keeper.mjs';
import { tau, pi, cos, sin, abs, lerp, sides, arc, rand, buckle } from '../sculpt.mjs';
import {
  clamp,
  smooth,
  bell,
  dye,
  add,
  mix,
  mm,
  profile,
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
const tints = {
  fingerless: [0x271c18, 0x643127],
  rubber: [0xd08a13, 0x773220],
  leather: [0x814423, 0x361b10],
  cotton: [0xe2c692, 0x806448],
  gauntlet: [0x281e19, 0x181819],
  suede: [0x655b4e, 0x4c453c],
  mesh: [0x493023, 0x362715],
};
const fingers = ['index', 'middle', 'ring', 'little', 'thumb'];
const navy = dye(0x303d48, 0xc4a47f, 0.26),
  oldGold = 0xb88a4d,
  red = 0x8f2616;
const front = [pi / 2, 0, 0];
function lining(o, d) {
  const { POSITION: p, NORMAL: n, JOINTS_0: j, WEIGHTS_0: w, tri } = keeperPart('leather');
  const [main, secondary] = tints[d],
    verts = [],
    nn = [],
    lookup = [],
    indices = [],
    map = new Map();
  const padded = d === 'cotton',
    thin = d === 'suede',
    open = d === 'fingerless';
  const chosen = (b) =>
    /^(?:hand|index|thumb|little|middle|ring)\./.test(b) && !(open && /\.0[23]\./.test(b)) && !(d === 'mesh' && b.startsWith('hand.'));
  for (let k = 0; k < tri.length; k += 3) {
    const corners = tri.subarray(k, k + 3);
    if (corners.some((i) => !chosen(bones[j[i * 4]]))) continue;
    for (const i of corners) {
      if (!map.has(i)) {
        map.set(i, lookup.length);
        lookup.push(i);
        const x = p[i * 3],
          y = p[i * 3 + 1],
          z = p[i * 3 + 2];
        const pad = padded ? 0.0041 : thin ? 0.00165 : 0.00252;
        const bump = (0.0008 * sin(y * 405 + z * 149) * sin(x * 406 - y * 121) + 0.001 * rand(i)) * (d === 'rubber' ? 0.19 : 1);
        const e = pad + bump;
        verts.push(x + n[i * 3] * e, y + n[3 * i + 1] * e, z + n[3 * i + 2] * e);
        nn.push(...n.subarray(3 * i, 3 * i + 3));
      }
      indices.push(map.get(i));
    }
  }
  const g = new T.BufferGeometry();
  g.userData.fingerWarp = true;
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3));
  g.setIndex(indices);
  const dyeMain = dye(main, padded ? 0x927950 : 0xae885a, 0.26),
    dyeThumb = dye(secondary, 0xbf8f57, 0.2);
  o.add(
    g,
    (x, y, z, i) => {
      const k = bones[j[lookup[i] * 4]],
        dot = 0.837 * (abs(x) - 0.55) + 0.547 * (z - 0.02);
      const patch = k.startsWith('thumb') || (k.startsWith('hand') && dot < 0.022 && y < 0.964);
      return (patch && d !== 'rubber' ? dyeThumb : dyeMain)(x, y, z);
    },
    padded || thin ? 'linen' : 'hide',
  );
  o.parts.at(-1).skin = (i) => arc(3, (_, k) => [j[4 * lookup[i] + k], w[4 * lookup[i] + k]]);
}
export default function sculpt(o, id) {
  const d = id.slice(5);
  lining(o, d);
  o.glovePanels={};
  for (const s of sides) {
    const side = s === 1 ? 'L' : 'R';
    o.scope(
      [0, 0, 0],
      [0, 0, 0],
      [s, 1, 1],
      () => {
        const start=o.parts.length;
        cuff(o, d, side);
        o.glovePanels[side]={start,palm:o.parts.length};
        palm(o, d, side);
        for (const name of fingers) finger(o, name, d, side);
      },
      'hand.' + side,
    );
  }
}
const cuts = [
    [0, 79, 57],
    [0.15, 80, 52],
    [0.35, 73, 47],
    [0.61, 55, 46],
    [0.88, 34, 42],
    [1, 31, 40],
  ];
export function palmPoint(u,v,extra=0){
    const [x, w] = profile(cuts, v);
    const q = (u - 0.5) * 2;
    const z = w * q - 14 + v * 11;
    const a = x + extra + 6 - (23 - 6 * cos(v * 7)) * q * q - (q > 0 ? 12 : 2) * q ** 6;
    return mm([550 + 0.837 * a - 0.547 * z, 886 + 97 * v, 20 + 0.547 * a + 0.837 * z]);
}
function palm(o, d) {
  const p=palmPoint;
  const sideMat = d === 'cotton' ? flax : leather;
  if (d !== 'mesh')
    for (const k of [0.09, 0.895]) {
      edge(o, (t) => p(k, t), 0.00134, sideMat, 'hide', 19);
      stitch(o, (t) => p(k + 0.022, t, 1.6), 15, d === 'suede' ? salt : thread, 0.00056);
    }
  if (d === 'gauntlet') {
    for (let i = 0; i < 3; i++) {
      const scale = [0.947, 1, 0.846][i];
      const face = (u, v) => {
        const t = (u - 0.5) * 2;
        const y = i * 0.292 + 0.39 * v + 0.022 * cos(3 * t * pi) + t * t * 0.039;
        return p(0.5 + 0.5 * t * scale, y, 2.71 + i * 2.66 + 3 * (1 - v) ** 2);
      };
      o.patch(25, 10, face, navy, 'metal', true);
      edge(o, (t) => face(t, 0), 0.00182, oldGold, 'metal', 24);
      for (const u of [0.05, 0.95]) rivet(o, face(u, 0.24), 0.00251, brass, [-0.376, 0.946, 0]);
    }
    const trident = (u, v) => p(u, v, 13);
    edge(o, (t) => trident(0.51, 0.274 + 0.61 * t), 0.0021, brass, 'gild', 12);
    for (const s of sides) edge(o, (t) => trident(0.51 + s * 0.184 * sin(t * pi * 0.51), 0.5 + t * t * 0.278), 0.0019, brass, 'gild', 12);
    for (let k = -1; k <= 1; k++) {
      const u = 0.51 + 0.18 * k;
      strand(
        o,
        (t) => trident(u, 0.754 + (0.099 + 0.041 * (1 - abs(k))) * t),
        (t) => 0.0042 * (1 - t) + 0.00008,
        honey,
        'metal',
        6,
        7,
      );
    }
  } else if (d === 'mesh') {
    // Weave both front and palm around a hollow core.
    const sleeve = (a, t) => {
      const [x, w] = profile(cuts, t);
      const z = sin(a) * w - 13 + t * 11;
      const depth = lerp(31, 38, t),
        dot = x - depth + 8 + depth * cos(a);
      return mm([550 + 0.837 * dot - 0.547 * z, 884 + 106 * t, 20 + 0.547 * dot + 0.837 * z]);
    };
    for (let i = 0; i < 12; i++)
      for (const s of sides) {
        const path = (t) => sleeve((i * tau) / 12 + s * t * 2.4, t);
        edge(o, path, 0.00233, dye(0x251c15, 0x958269, 0.24), 'linen', 28);
        if (s === 1) for (let j = 0; j <= 8; j++) o.oval(path(j / 9), [0.00345, 0.00355, 0.00388], tar, 'linen', [0, 0, 0], 6);
      }
    for (const side of sides) edge(o, (t) => sleeve(side * 1.57, t), 0.0039, 0x66582b, 'hide', 18);
  } else if (d === 'fingerless') {
    for (const u of [0.24, 0.479, 0.732]) {
      const q = p(u, 0.439, 2);
      o.scope(q, [-0.485, 1.08 + (u - 0.5) * 1.17, 0], 1, () => {
        o.disc([0, 0, 0], 0.0054, 0.002, 0x110f0e, 'soot', front, 14);
        o.ring([0, 0, 0.001], 0.0054, 0.0015, brass, 'gild', [0, 0, 0], 18);
      });
    }
    stitch(o, (t) => p(0.117 + 0.77 * t, 0.134 - 0.055 * sin(t * pi), 3), 14, salt, 0.00079);
  } else if (d === 'rubber') {
    const strip = (a, b) => edge(o, (t) => p(lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0.6), 0.0017, red, 'hide', 12);
    strip([0.19, 0.32], [0.5, 0.897]);
    strip([0.5, 0.897], [0.81, 0.32]);
    strip([0.81, 0.32], [0.19, 0.32]);
    strip([0.468, 0.399], [0.568, 0.556]);
    strip([0.568, 0.556], [0.439, 0.557]);
    strip([0.439, 0.557], [0.554, 0.734]);
  } else if (d === 'cotton') {
    for (let j = -4; j <= 4; j++)
      for (const s of sides) {
        const a = clamp(0.1 - 0.233 * j * s, 0.124, 0.876),
          b = clamp(0.932 - 0.233 * j * s, 0.124, 0.876);
        const v = (t) => lerp(a, b, t);
        const u = (t) => s * (v(t) - 0.5) + 0.5 + j * 0.233;
        if (b - a < 0.02 || Math.max(u(0), u(1)) > 1.03 || Math.min(u(0), u(1)) < -0.03) continue;
        edge(o, (t) => p(u(t), v(t), -0.1), 0.00086, 0x896742, 'linen', 14);
      }
    o.patch(8, 6, (u, v) => p(0.5 + (u - 0.5) * (0.221 - 0.114 * v), 0.26 + 0.381 * v, 3), red, 'linen', true);
    for (const v of [0.285, 0.619, 0.694]) edge(o, (t) => p(0.342 + 0.316 * t, v, 4.6), 0.00181, red, 'linen', 8);
    for (const s of sides) edge(o, (t) => p(0.501 + s * t * 0.161, 0.785 - t * 0.09, 4.8), 0.0016, red, 'linen', 8);
  } else if (d === 'leather') {
    for (let i = 0; i < 3; i++) {
      const line = (t) => p(0.112 + 0.76 * t, 0.192 + 0.165 * i + 0.18 * sin(pi * t), 1.28);
      edge(o, line, 0.00164, 0x522715, 'hide', 19);
      stitch(o, (t) => add(line(t), 0.0015, 0.0006, 0.001), 17, 0xecbe71, 0.00074);
    }
  } else {
    const c = 0x312721;
    edge(o, (t) => p(0.5, 0.16 + 0.667 * t), 0.0017, c, 'linen');
    for (const s of sides)
      for (let i = 0; i < 3; i++) {
        const v = 0.258 + 0.16 * i;
        strand(o, (t) => p(0.5 + s * (0.265 - i * 0.044) * sin(t * 1.66), v + 0.241 * t, 1.63), [0.0019, 0.00138, 0.0004], c, 'linen', 16);
        strand(o, (t) => p(0.5 + s * (0.129 + t * 0.154), v + 0.066 + t * 0.037, 1.63), [0.0012, 0.00027], c, 'linen', 10);
      }
  }
}

function cuff(o, d, side) {
  const main = tints[d][0];
  const fur = d === 'suede',
    broad = d === 'cotton' || d === 'rubber';
  const color = d === 'cotton' ? 0x394125 : d === 'rubber' ? 0x6c251b : d === 'gauntlet' ? navy : main;
  const shape = (u, t, r = 0) => {
    const a = tau * u;
    const radial = 0.047 + t * 0.021 + r + (broad ? 0.00144 * cos(32 * a) : 0);
    return [radial * sin(a), 0.0007 + (broad ? 0.053 : 0.042) * t, radial * cos(a)];
  };
  o.scope(
    [0.564, 0.974, 0.013],
    [-0.08, 0, 0.796],
    1,
    () => {
      const inner = (u, t) => mix([0.029 * sin(tau * u) - 0.008, -0.024, 0.032 * cos(tau * u) + 0.004], shape(u, 0), t);
      o.patch(64, 6, inner, main, broad ? 'linen' : 'hide', false, true);
      edge(o, (t) => inner(t, 0.023), 0.0027, main, 'hide', 52);
      o.patch(71, 8, (u, t) => shape(u, t), color, d === 'gauntlet' ? 'metal' : broad ? 'linen' : 'hide', false, true);
      for (const k of [0, 1]) {
        edge(o, (t) => shape(t, k), broad ? 0.0044 : 0.0029, d === 'gauntlet' ? oldGold : color, broad ? 'linen' : 'metal', 53);
        if (!broad) stitch(o, (t) => shape(t, k ? 0.914 : 0.086, 0.002), 43, flax);
      }
      if (broad) {
        for (let i = 0; i < 48; i++) edge(o, (t) => shape(i / 48, t, 0.0012), 0.0014, color, 'linen', 7);
        if (d === 'cotton') for (const t of [0.43, 0.69]) edge(o, (u) => shape(u, t, 0.003), 0.0032, salt, 'linen', 70);
      }
      if (fur) {
        const wool = dye(0xdfc297, 0xf4e3bd, 0.51);
        const tuft = (u, v) => {
          const t = v * tau;
          const p = shape(u, 0.829 + 0.26 * sin(t), 0.004 + 0.0095 * cos(t) + 0.0013 * sin(11 * t + 129 * u) + 0.0017 * cos(17 * t - u * 183));
          p[1] += 0.002 * sin(96 * u + t);
          return p;
        };
        o.patch(97, 19, tuft, wool, 'linen', false, true);
        for (let i = 0; i < 56; i++) edge(o, (t) => tuft(i / 56 + 0.008 * cos(t * tau), 0.06 * sin(t * tau)), 0.0016, wool, 'linen', 7);
        for (const s of sides) {
          const p = shape(0.13, 0.23, 0.008);
          const q = add(p, 0.011, -0.043, s * 0.013);
          o.line([p, add(p, 0.019, -0.01, s * 0.01), q], 0.0028, red, 'linen', 12);
          o.disc(q, 0.012, 0.003, brass, 'metal', [pi / 2, 0.96, 0], 21);
          o.ring(add(q, 0.002, 0, 0.001), 0.01, 0.0011, honey, 'gild', [0, 0.96, 0], 21);
        }
      }
      if (fur || d === 'mesh') for (const v of [0.21, 0.42]) cord(o, (t) => shape(t, v, 0.0032), 0.0036, red, 39);
      if (d === 'leather' || d === 'fingerless' || d === 'mesh') {
        if (d !== 'mesh') o.patch(44, 4, (u, t) => shape(u, 0.21 + t * 0.48, 0.003), tar, 'hide');
        o.scope(shape(0.148, d === 'mesh' ? 0.321 : 0.44, 0.007), [-0.35, 0.94, 0], 1, () => {
          if (d === 'leather') rivet(o, [0, 0, 0], 0.0075, brass);
          else buckle(o, 0, 0, 0.001, 0.03, 0.024);
        });
      }
    },
    'hand.' + side,
  );
}
function finger(o, name, d, side) {
  const keys = [1, 2, 3].map((k) => name + '.0' + k + '.' + side);
  const p = keys.map((k) => {
    const q = jointOrigin(k);
    q[0] = abs(q[0]);
    return new T.Vector3(...q);
  });
  const thumb = name === 'thumb',
    little = name === 'little';
  const r0 = thumb ? 0.017 : little ? 0.0111 : 0.014;
  p.push(p[2].clone().addScaledVector(p[2].clone().sub(p[1]).normalize(), thumb ? 0.024 : little ? 0.017 : 0.02));
  for (let i = 0; i < (d === 'fingerless' ? 1 : 3); i++) {
    const dir = p[i + 1].clone().sub(p[i]).normalize();
    const back = thumb ? new T.Vector3(-1, 0.1, 0.4) : new T.Vector3(0.84, 0.34, 0.54);
    const x = back.clone().cross(dir).normalize(),
      z = dir.clone().cross(x).normalize();
    const at = (a, t, extra = 0) => {
      const radius = r0 * (1 - i * 0.129 - 0.14 * t) + extra;
      return p[i]
        .clone()
        .lerp(p[i + 1], t)
        .addScaledVector(x, radius * sin(a))
        .addScaledVector(z, radius * cos(a))
        .toArray();
    };
    o.joint = keys[i];
    if (d === 'gauntlet') {
      const tile = (u, t) => at((u - 0.5) * 3.455, t * 1.033 - 0.025, 0.0027 + 0.00092 * t);
      o.patch(13, 7, tile, navy, 'metal');
      for (const s of [0, 1]) {
        edge(o, (t) => tile(t, s), 0.00097, oldGold, 'gild', 15);
        edge(o, (t) => tile(s, t), 0.00083, 0x85735c, 'metal', 9);
      }
      for (const u of [0.13, 0.87]) o.oval(tile(u, 0.764), [0.00149, 0.00149, 0.00149], honey, 'metal', [0, 0, 0], 6);
    }
    if (d === 'rubber' && i === 2)
      for (let k = 0; k < 5; k++) edge(o, (t) => at(tau * t, 0.037 + k * 0.17, 0.0017), 0.00124, 0x9e5214, 'hide', 16);
    if (d === 'mesh' || d === 'fingerless') {
      edge(o, (t) => at(tau * t, 0.919, 0.0015), 0.00182, brown, 'hide', 19);
      stitch(o, (t) => at(tau * t, 0.83, 0.0021), 12, flax, 0.00042);
    }
    if (d === 'suede' && name === 'index') {
      edge(o, (t) => at(1.1, t, 0.00062), 0.00099, wornHide, 'hide', 7);
      stitch(o, (t) => at(1.1, t, 0.00139), 4, salt, 0.00086);
    }
    if (d === 'leather' && i) edge(o, (t) => at((t - 0.5) * 2, 0.121, 0.0017), 0.00066, tar, 'hide', 12);
  }
}
