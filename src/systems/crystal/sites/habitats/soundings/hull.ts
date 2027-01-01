import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import {
  bone,
  brass,
  clinker,
  copper,
  crest,
  ferrule,
  heartwood,
  iron,
  line,
  oak,
  offset,
  patina,
  strap as ironBand,
  tar,
  web,
} from '@/systems/crystal/sites/soundings/shipyard';
import {
  H,
  U,
  VAxis,
  board,
  calcite,
  circle,
  clip,
  exposed,
  exterior,
  green,
  loft,
  mix,
  mould,
  pin,
  profile,
  rust,
  sea,
  seq,
  sine,
  spent,
  spline,
  strap,
  streak,
  sub,
  truss,
  type Skin,
} from './yard';

const paints = [clinker, green, sea, green, clinker, sea] as const;
const ground = () => 0;
type Level = (x: number) => number;
type Pair = [number, number];

/** Each course is scribed on the same fair curve as the one beneath.
 * A second plank behind the tongues closes the hollow on chipped edges. */
function lay(s: SiteTool, k: Skin, a: number, b: number, base: Level, top: Level, n: number, phase = 0) {
  const knots = seq(Math.max(2, Math.ceil((b - a) / 8)), (t) => mix(a, b, t));
  const row = (x: number, i: number) =>
    mix(base(x), top(x), i / n) + 0.32 * sine(i / n) * Math.sin(0.087 * x + 2.32 * i);
  for (let i = 0; i < n; i++) {
    const split = (i * 3 + phase) % 7;
    const runs: number[][] = [[]];
    for (const [j, x] of knots.entries()) {
      runs[runs.length - 1]!.push(x);
      if (j > 1 && j < knots.length - 2 && (j + split) % 7 === 0) runs.push([x]);
    }
    for (const [j, run] of runs.entries()) {
      board(
        s,
        k,
        run,
        (x) => row(x, i),
        (x) => row(x, i + 1),
        paints[(i + phase + 2 * j) % paints.length]!,
      );
      if (j) {
        const x = run[0]!,
          a = row(x, i),
          b = row(x, i + 1);
        s.tube(
          [k.at(x, a + 0.16, 0.11), k.at(x + 0.09, (b + a) / 2, 0.16), k.at(x, b - 0.2, 0.135)],
          0.13,
          tar,
          4,
        );
        pin(s, k.at(x - 1.06, mix(a, b, 0.44), 0.08), k.normal, 0.38);
      }
    }
  }
  // Inner skin is staggered relative to the outside scarves.
  const count = Math.ceil(n * 0.7);
  for (let i = 0; i < count; i++)
    board(
      s,
      k,
      knots,
      (x) => mix(base(x), top(x), i / count),
      (x) => mix(base(x), top(x), (i + 1) / count),
      [tar, oak, spent, clinker][(phase + i) % 4]!,
      -3.88,
      -4.83,
      0.26,
    );
}

function capRail(s: SiteTool, k: Skin, a: number, b: number, h: Level, width = 5.42, thick = 1.82) {
  const stations = seq(Math.max(2, Math.ceil((b - a) / 7)), (t) => mix(a, b, t));
  const rail = stations.map((x) => k.at(x, h(x) - thick * 0.27, -2.31));
  mould(s, rail, k.normal, width, thick, heartwood, 0.36);
  const lip = rail.map((p) => offset(offset(p, k.normal, width * 0.43), H, thick * 0.38));
  // A shallow splinter ridge breaks up the long, sawn capping line.
  for (let i = 1; i < rail.length; i++) {
    const p = rail[i - 1]!,
      q = rail[i]!;
    const phase = 0.53 + 0.37 * Math.cos(p[0] * 0.714 + p[1]);
    const foot = offset(p, H, thick * 0.38),
      end = offset(q, H, thick * 0.38);
    const mid = offset(foot, sub(end, foot), phase);
    const crown = offset(offset(mid, k.normal, width * 0.21), H, thick < 1.5 ? 0.21 : 0.44 + 1.4 * phase);
    s.tri(offset(foot, k.normal, -width * 0.21), offset(end, k.normal, -width * 0.24), crown, heartwood);
    s.tri(offset(foot, k.normal, width * 0.32), offset(end, k.normal, width * 0.38), crown, exposed);
    s.tri(offset(foot, k.normal, width * 0.32), offset(foot, k.normal, -width * 0.21), crown, spent);
    s.tri(offset(end, k.normal, width * 0.38), offset(end, k.normal, -width * 0.24), crown, spent);
  }
  s.tube(lip, 0.26, exposed, 6);
  for (const [i, p] of rail.entries()) if (i % 2) pin(s, offset(p, H, thick * 0.48), H, 0.58, ironBand);
}

function frame(s: SiteTool, k: Skin, x: number, h: number, lean: number, inside = true, width = 3.45) {
  const at = (t: number) => k.at(x + lean * (t * t - 0.4), 0.2 + t * (h - 0.48), inside ? -5.04 : 0.7);
  const rail = line(h < 32 ? 4 : 6, at);
  const n = offset([0, 0, 0], k.normal, inside ? -1 : 1);
  mould(s, rail, k.normal, inside ? 1.65 : 1.81, width, inside ? heartwood : ironBand, 0.24);
  const edge = rail.map((p) => offset(offset(p, n, 0.8), k.axis, -width * 0.31));
  s.tube(edge, 0.135, inside ? exposed : rust, 4);
  for (const f of h < 32 ? [0.21, 0.79] : [0.14, 0.38, 0.71, 0.925])
    pin(s, offset(at(f), n, 0.9), n, 0.59, inside ? ironBand : copper);
}

function shackle(s: SiteTool, k: Skin, x: number, y: number, d = 1.79) {
  const w = 4.73;
  const path = [k.at(x - 0.16, y - 1.94, d), k.at(x + 0.18, y + 1.94, d)];
  mould(s, path, k.normal, 0.89, w, rust, 0.23);
  pin(s, k.at(x, y, d + 0.45), k.normal, 0.82, brass);
  for (const dx of [-1.61, 1.61]) pin(s, k.at(x + dx, y, d + 0.44), k.normal, 0.32, ironBand);
}

/** A true opening in the thickness of a canted strake. The jamb and
 * bore use common radial stations all the way to the reverse ferrule. */
function light(
  s: SiteTool,
  k: Skin,
  left: number,
  right: number,
  low: Level,
  high: Level,
  x: number,
  h: number,
  r: number,
  bore: number,
  paint: P,
) {
  const point = (u: number, z: number): Pair => [u, z];
  const perimeter = [
    point(left, low(left)),
    point(right, low(right)),
    point(right, high(right)),
    point(left, high(left)),
  ];
  const inset = (d: number) =>
    circle(28, (_, i) => {
      const j = Math.floor(i / 7),
        a = perimeter[j]!,
        b = perimeter[(j + 1) % 4]!,
        t = i / 7 - j;
      return k.at(mix(a[0], b[0], t), mix(a[1], b[1], t), d);
    });
  const throat = (d: number) =>
    inset(d).map(([u, , z]) => {
      const len = Math.hypot(u - x, z - h);
      return k.at(x + (bore * (u - x)) / len, h + (bore * (z - h)) / len, d);
    });
  const out = inset(0.02),
    inside = inset(-4.81),
    a = throat(0.05),
    b = throat(-4.83);
  web(s, a, out, paint);
  web(s, inside, b, oak);
  web(s, b, a, iron);
  web(s, out, inside, exposed);
  const side = k.normal[1];
  ferrule(s, k.at(x, h, 0.02), r, bore, 1.38, side, 8);
  s.ring(k.at(x, h, -4.87), 'v', bore + 0.46, 0.54, patina, 22, 6);
  s.ring(k.at(x, h, -5.12), 'v', bore + 0.11, 0.23, brass, 22, 5);
}

const aftHeight = (x: number) =>
  39 +
  10.53 * (1 - Math.exp(-(x + 109) / 37)) +
  4.23 * clip((x - 7) / 47) ** 1.45 +
  0.72 * Math.cos(0.084 * x);
const lowHeight = (x: number) => 13.15 + 2 * clip((x + 24) / 48) + 0.39 * Math.sin(0.29 * x);
const shoulderHeight = (x: number) => 23 + 15.7 * clip((x - 24) / 13) ** 0.57 + 0.6 * Math.sin(0.78 * x);
const wale = (x: number) => 47.35 + 0.553 * (Math.min(x, 96) - 78);
const foreHeight = (x: number) =>
  Math.min(75.48, 52 + 0.078 * (x - 40) + 0.00647 * (x - 40) ** 2 + 0.046 * Math.max(0, x - 75));

function port(s: SiteTool, k: Skin) {
  lay(s, k, 40, 110, ground, wale, 9, 2);
  const high = (x: number) => wale(x) + 11.5;
  lay(s, k, 40, 72, wale, high, 2);
  light(s, k, 72, 84, wale, high, 78, 53.1, 4.6, 2.71, sea);
  light(s, k, 84, 95, wale, high, 89.5, 59.46, 4.21, 2.58, green);
  lay(s, k, 95, 110, wale, high, 2);
  lay(s, k, 40, 110, high, foreHeight, 2, 3);
  capRail(s, k, 40, 110, foreHeight, 5.87, 2.34);
  const a = seq(10, (t) => mix(41, 108, t));
  strap(
    s,
    k,
    a.map((x) => [x, wale(x) - 0.38]),
    0.58,
    2.47,
    1.52,
    heartwood,
    0.53,
  );
  strap(
    s,
    k,
    a.map((x) => [x, foreHeight(x) - 6]),
    0.69,
    2.52,
    1.51,
    rust,
    0.57,
  );
  strap(
    s,
    k,
    a.map((x) => [x, wale(x) * 0.52]),
    0.35,
    1.54,
    1.12,
    oak,
  );
  for (const [x, lean] of [
    [51, -3.2],
    [68, -3.4],
    [84, -0.65],
    [96, -3.2],
    [106, -1.3],
  ] as Pair[]) {
    frame(s, k, x, foreHeight(x), lean, false, x === 84 ? 2.12 : 3.81);
    shackle(s, k, x + lean * 0.43, foreHeight(x) - 6.3);
  }
  for (const x of [43, 55, 68, 83.9, 96.6])
    frame(s, k, x, foreHeight(x) - 1.2, x > 60 ? -1.6 : 0.6, true, x === 83.9 ? 2.1 : 3.31);
  for (const y of [9, 24])
    strap(
      s,
      k,
      a.map((x) => [x, y + 0.133 * (x - 42)]),
      -5.26,
      2.14,
      1.12,
      oak,
    );
  for (const [x, h] of [
    [46, 43],
    [79, 33],
    [53, 26],
    [82, 46],
    [89, 69],
  ] as Pair[])
    streak(s, k, [x, h], 9, 3, 0.08, 0.19, exposed);
}

function lowSide(s: SiteTool, k: Skin) {
  lay(s, k, -24, 24, ground, lowHeight, 3, 2);
  capRail(s, k, -23.44, 23.59, lowHeight, 6.14, 1.36);
  for (const x of [-20, -4, 12, 22]) {
    frame(s, k, x, lowHeight(x) - 0.11, -1, false, 2.78);
    frame(s, k, x + 0.63, lowHeight(x), 0.32, true, 2.56);
  }
  // The scarf climbed the next bay as the hull split. Short fibres
  // project from the broken tops, never into the ground-level breach.
  lay(s, k, 24, 40, ground, shoulderHeight, 7, 2);
  capRail(s, k, 24.9, 39.8, shoulderHeight);
  frame(s, k, 34, 36.4, -3, false);
  frame(s, k, 28, 31, 2.36, true);
  for (const [x, z, dx, dy] of [
    [27, 24, -2.5, 3],
    [33, 33, -3.4, 4],
    [39, 37, -4, 2.83],
    [43, 49, -2, 5.3],
  ] as const) {
    const base = k.at(x, z, -2.45);
    const end = offset(base, [dx, 1.8, dy]);
    s.tube([base, offset(base, [0.15, 0.61, dy * 0.41]), end], [2.18, 1.45, 0.14], exposed, 6);
    s.tube([offset(base, [0.7, -1.2, 0]), offset(end, [0.5, -2.44, -1])], [1.2, 0.05], oak, 6);
  }
  strap(
    s,
    k,
    [
      [25.33, 21],
      [32, 26.2],
      [39.8, 28.2],
    ],
    0.63,
    2.85,
    1.62,
    ironBand,
    0.62,
  );
  for (const x of [-22, 38, 42]) {
    const n = x === -22 ? 12 : x === 38 ? 39 : 51;
    s.tube([k.at(x, 1, -2), k.at(x, n * 0.74, -1.2), k.at(x - 1, n, -2)], [1.74, 1.59, 0.86], oak, 8);
  }
}

function aft(s: SiteTool, k: Skin) {
  lay(s, k, -112, 56, ground, aftHeight, 9);
  capRail(s, k, -111.5, 55.68, aftHeight);
  for (const [a, b] of [
    [16.2, 8.4],
    [32, 11.1],
  ] as Pair[]) {
    const points = seq(13, (t) => mix(-111, 55, t)).map((x): Pair => [x, a + b * ((x + 111) / 166) ** 1.61]);
    strap(s, k, points, 0.58, 2.65, 1.62, heartwood, 0.46);
    strap(s, k, points, -4.93, 2.46, 1.21, oak);
  }
  for (const [x, lean] of [
    [-105, -2.3],
    [-97, -2.75],
    [-78, -2],
    [-49, -1.9],
    [-29, -0.86],
    [-5, 0.7],
    [21, 2.83],
    [37, 4.49],
    [52, 1.1],
  ] as Pair[]) {
    frame(s, k, x, aftHeight(x), lean, false);
    shackle(s, k, x + lean * 0.34, 32 + 11.1 * ((x + 111) / 166) ** 1.61);
    if (x > -96) shackle(s, k, x - lean * 0.18, 16.2 + 8.4 * ((x + 111) / 166) ** 1.61);
  }
  for (const [x, lean] of [
    [-99, -4],
    [-79, -3],
    [-58, -2.9],
    [-36, -1.3],
    [-16, 1],
    [7, 1.2],
    [27, 1.9],
    [49, 2.1],
  ] as Pair[]) {
    frame(s, k, x, aftHeight(x) - 0.8, lean, true, 3.95);
    // Short knees land on the lining instead of crossing the passage.
    if (x < 37) {
      const h = aftHeight(x);
      mould(
        s,
        [
          k.at(x, h - 12, -5.78),
          k.at(x + 3, h - 6, -5.58),
          k.at(x + 7, h - 2, -5.62),
          k.at(x + 10, h - 0.99, -4.22),
        ],
        k.normal,
        1.4,
        2.1,
        heartwood,
      );
      pin(s, k.at(x + 3, h - 6, -6.32), VAxis, 0.5);
    }
  }
  for (const [x, z, span] of [
    [-103, 27, 14],
    [-68, 23, 12],
    [-46, 40, 14],
    [-21, 31, 13],
    [-32, 8, 9],
    [21, 26, 12],
    [36, 36, 17],
  ] as const)
    streak(s, k, [x, z], span, 0.21, 0.07, 0.17, exposed);
  // Splintered inboard face visible as soon as the bow exit is taken.
  const post = k.at(53.45, 0.32, -1.4);
  s.beam(post, k.at(52.1, 53, -1.7), 3.76, 3.61, oak, 0.31);
  for (const h of [6, 28, 46])
    strap(
      s,
      k,
      [
        [49, h],
        [55.4, h + 0.67],
      ],
      1.03,
      2.68,
      1.47,
      rust,
      0.49,
    );
}

function parting(s: SiteTool, p: V, across: V, into: V, r: number, d: number) {
  const a = offset(p, into, -0.81 * d),
    b = offset(p, into, 0.98 * d);
  const loops = [0.98, 1, 0.83].map((z, i) => {
    const centre = i === 0 ? a : i === 1 ? p : b;
    return profile(centre, across, H, 2 * r * z, 2 * r * z, 0.42);
  });
  loft(s, loops, rust);
  pin(s, b, into, 0.66 * r, brass);
}

function transom(s: SiteTool, k: Skin) {
  const back = exterior(-1, true);
  const transomTop = (v: number) => 38.1 + 4.74 * Math.sin(0.055 * v) + 2.33 * Math.cos(0.159 * v);
  const tip = (v: number) => 39 - 0.08 * (v + 55);
  for (const [a, b, h] of [
    [-67, -48, tip],
    [-8, 67, transomTop],
  ] as [number, number, Level][]) {
    lay(s, back, a, b, ground, h, 8, 3);
    capRail(s, back, a + 0.92, b - 0.91, h);
    const stations = seq(4, (t) => mix(a + 1, b - 1, t));
    for (const y of [13, 27]) {
      strap(
        s,
        back,
        stations.map((x) => [x, y - 0.032 * x]),
        0.64,
        2.8,
        1.82,
        heartwood,
        0.58,
      );
      strap(
        s,
        back,
        stations.map((x) => [x, y + 0.68]),
        -4.97,
        2.12,
        0.97,
        oak,
      );
    }
    for (const v of b < 0 ? [-62, -52] : [-4, 16, 39, 58]) {
      frame(s, back, v, h(v) - 0.9, 0.45, true);
      frame(s, back, v, h(v) - 1.1, -1.72, false);
    }
  }
  // A short, loose rudder. The pintles still engage their gudgeons on
  // one side of the break at V=-8. The opposite socket is empty.
  for (const v of [-4, -53]) {
    const n = back.normal;
    for (const z of [9, 28]) {
      const c = back.at(v, z, 2.91);
      parting(s, back.at(v, z, 1.64), VAxis, n, 1.81, 1.43);
      s.ring(c, 'h', 1.4, 0.52, copper, 13, 6);
      s.tube([offset(c, H, -1.74), offset(c, H, 1.73)], 1.14, ironBand, 11);
    }
  }
  const blade = [
    [-116.35, -3, 1.2],
    [-117.37, -4, 11],
    [-118, -3.3, 22],
    [-117.5, -3, 36],
  ] as V[];
  s.tube(blade, [1.72, 1.45, 1.5, 0.73], oak, 9);
  for (const a of [2.2, 6.3, 10.5, 14.68]) {
    const root = offset([-117, 0, 1.5], VAxis, a),
      heel = offset(root, [1, 1.35, 30 - 0.92 * a]);
    const wood = [
      profile(root, U, VAxis, 2.56, 4.12, 0.29),
      profile(offset(heel, [-0.3, 0, -3.2]), U, VAxis, 2.21, 4.11, 0.27),
      profile(heel, U, VAxis, 2.09, 2.4, 0.2),
    ];
    loft(s, wood, a < 8 ? heartwood : spent);
  }
  for (const z of [7, 19]) {
    s.beam([-118.6, -3.2, z], [-118.31, 15, z - 3.48], 1.19, 2.27, ironBand, 0.23);
    for (const v of [1.7, 7.9, 13.9]) pin(s, [-118.95, v, z - 0.19 * (v + 3.2)], back.normal, 0.57);
  }
  s.tube(
    spline(
      [
        [-117.5, -3, 33],
        [-116, 5, 35],
        [-115, 13, 35],
        [-114, 21, 31],
      ],
      3,
    ),
    1.18,
    heartwood,
    8,
  );
  const endTop = (u: number) => 32 + 8 * clip((u + 115) / 11);
  lay(s, k, -115.6, -104, ground, endTop, 7);
  capRail(s, k, -115.1, -104.62, endTop);
  strap(
    s,
    k,
    [
      [-114.7, 18],
      [-111, 18.5],
      [-105, 20],
    ],
    0.52,
    2.36,
    1.55,
    ironBand,
    0.53,
  );
  frame(s, k, -107.32, 35, 1.33, true, 2.4);
  frame(s, k, -113, 32, 1.9, false);
  // Close the corner where the cut lining meets the transom.
  for (const sign of [-1, 1]) {
    const path: V[] = [
      [-110, sign * 61, 0.5],
      [-111, sign * 61.85, 15],
      [-112.8, sign * 63.42, 36],
    ];
    mould(s, path, U, 8.3, 8.1, oak, 0.71);
    for (const y of [7, 22, 31])
      s.beam([-112.8, sign * 65, y], [-108.12, sign * 64, y + 0.6], 2.25, 2.51, rust, 0.31);
  }
}

function bows(s: SiteTool) {
  const k = exterior(1, true);
  const field = (v: number) => 92.54 - 37.32 * (Math.abs(v) / 68) ** 1.19;
  const upper = (v: number) => 106 - 12.38 * (Math.abs(v) / 46) ** 0.83;
  const vlist = seq(18, (t) => mix(-68, 68, t));
  lay(s, k, -68, 68, ground, field, 13, 1);
  // A raised forecastle, its clinker joints flush with the lower cheeks.
  lay(s, k, -46, 46, field, upper, 3, 3);
  capRail(s, k, -45.93, 45.93, upper, 5.42, 2.16);
  for (const sign of [-1, 1]) {
    const a = sign === 1 ? 46 : -68;
    capRail(s, k, a, a + 21.7, field, 5.7, 2.1);
  }
  for (const rise of [0.34, 0.71, 0.965]) {
    const rail = vlist.map((v): Pair => [v, field(v) * rise]);
    strap(s, k, rail, 0.6, rise > 0.9 ? 3.4 : 2.84, 1.61, heartwood, 0.53);
    strap(s, k, rail, -4.97, 2.69, 1.03, oak);
  }
  for (const sign of [-1, 1]) {
    for (const y of [19, 35, 54, 64.5]) {
      const v = y * sign;
      frame(s, k, v, field(v) - 1, -2.7 * sign, false);
      frame(s, k, v, field(v) - 1, -2.2 * sign, true);
      shackle(s, k, v, field(v) * 0.707);
      shackle(s, k, v + sign * 0.69, field(v) * 0.34);
    }
    strap(
      s,
      k,
      [
        [6 * sign, 88],
        [20 * sign, 84],
        [31 * sign, 79],
        [44 * sign, 74],
      ],
      0.63,
      2.84,
      1.49,
      ironBand,
      0.75,
    );
    strap(
      s,
      k,
      [
        [8 * sign, 101],
        [18 * sign, 99],
        [29 * sign, 96],
        [44 * sign, 92],
      ],
      0.71,
      2.6,
      1.63,
      heartwood,
      0.61,
    );
    const patch = seq(5, (t) => 52 + t * 15);
    const cheek: Skin = {
      normal: [0, sign, 0],
      axis: U,
      at: (u, h, d = 0) => [u, sign * (47.1 + 12 * clip((80 - h) / 26) + d), h],
    };
    const l = (x: number) => 75.89 + 0.082 * (x - 94),
      r = (x: number) => 95.3 + 0.19 * (x - 94);
    light(s, cheek, 94, 113, l, r, 103.7, 86.4, 8.28, 4.69, sign > 0 ? sea : spent);
    // The hollow under each hawse narrows into a long, swept knee.
    // Four returns join it to the rising shoulder of the stem. The
    // far lower cheek is cut back to U104 to reveal the entire exit.
    const transition = [0, 1, 2, 3, 4].map((i): V[] => {
      const t = i / 4;
      const lo = mix(sign < 0 ? 105 : 94, 94, t * t),
        hi = mix(112, 113, t);
      const v = mix(65.21, 48.54, t ** 1.35),
        z = mix(52.21, 76.72, t);
      return [
        [lo, v * sign, z],
        [hi, (v - 0.21) * sign, z + 1.61],
        [hi, (v - 5.97) * sign, z + 1.9],
        [lo, (v - 5.63) * sign, z + 0.52],
      ];
    });
    loft(s, transition, sign > 0 ? sea : spent);
    for (const f of [0.22, 0.41, 0.63, 0.84]) {
      const v = mix(65.21, 48.54, f ** 1.35);
      const lo = mix(sign < 0 ? 105 : 94, 94, f * f);
      const z = mix(52.21, 76.72, f);
      s.tube(
        [
          [lo, v * sign, z],
          [105, (v + 0.06) * sign, z + 0.7],
          [111, v * sign, z + 1.6],
        ],
        0.28,
        tar,
        5,
      );
    }
    const ties: V[] = [
      [112.41, sign * 41.7, 70.16],
      [112.1, sign * 44, 79.2],
      [111.66, sign * 45, 88.61],
      [110.36, sign * 44.19, 95.31],
      [108.73, sign * 40.23, 99.22],
    ];
    mould(s, ties, U, 5.16, 4.56, oak, 0.48);
    const braceInner: V[] = [
      [106.1, sign * 41.26, 48.21],
      [106.97, sign * 41.12, 57.3],
      [109.38, sign * 44.21, 68.23],
      [109.19, sign * 44.48, 76.26],
    ];
    mould(s, braceInner, U, 3.77, 5.1, heartwood, 0.43);
    const inside: V[] = [
      [95.1, sign * 46, 76.81],
      [100.2, sign * 46.81, 76.96],
      [111.7, sign * 44, 77.21],
      [112.8, sign * 36, 78.76],
    ];
    s.tube(inside, [1.32, 1.74, 1.91, 0.71], copper, 7);
    // The lower roll flares outward from the eye and settles into the
    // sternmost strake of the forecastle on both sides.
    for (const u of [95.64, 111.5]) {
      const lower = u < 100 ? 96 : 109.1;
      const base: V = [sign < 0 ? 108 : lower, sign * 64, sign < 0 ? 35 : 48];
      const rail: V[] = [
        base,
        [sign < 0 ? 108 : lower, sign * 64.1, 59],
        [sign < 0 ? 108 : lower, sign * 59, 69],
        cheek.at(u, 78, -0.94),
        cheek.at(u, 87, -0.98),
        cheek.at(u, 93, -0.94),
        cheek.at(103 + (u - 103) * 0.71, 97, -1.5),
      ];
      truss(s, rail, [0.67, 1.46, 2.29, 2.71, 1.66, 2.45, 0.56], heartwood, calcite, cheek.normal, 9);
    }
    const tip: V[] = [
      [85, sign * 42.4, 94],
      [91, sign * 47, 96],
      [100, sign * 46, 98],
      [109, sign * 40, 101],
      [114, sign * 29, 103.7],
      [116, sign * 19, 105.82],
      [117, sign * 7, 108],
    ];
    truss(s, tip, [0.27, 1.81, 3.06, 3.2, 2.91, 2.85, 1.29], heartwood, crest, H, 11);
    s.tube(
      [
        [88, sign * 45, 94.8],
        [97, sign * 48.45, 97.7],
        [108, sign * 42.1, 101],
        [114, sign * 31, 103],
      ],
      [0.17, 0.81, 0.56, 0.09],
      bone,
      7,
    );
    const spur: V[] = [
      [111, sign * 46, 88],
      [115, sign * 46.5, 90.8],
      [119.64, sign * 45.4, 93.4],
    ];
    s.tube(spur, [2.76, 1.8, 0.24], exposed, 8);
    // Beneath each eye the long corner timber closes the hollow to the
    // floor. The part on the exit side never crosses U=104 below H48.
    const edge: V[] = [
      [108, sign * 62.8, 0.23],
      [109, sign * 63, 29],
      [109.6, sign * 63.9, 52],
      [109, sign * 58, 68],
      [108, sign * 47, 79],
    ];
    mould(s, edge, U, 7.46, 8.22, spent, 0.69);
    const brace = patch.map((v) => k.at(v * sign, field(v) - 0.72, 0.63));
    s.tube(brace, 0.62, calcite, 6);
    const heel: V[] = [
      [112, sign * 64, 0.29],
      [113, sign * 65, 26],
      [113.5, sign * 64.8, 44],
      [113.9, sign * 62, 59],
      [113.48, sign * 49, 78],
      [112, sign * 46, 88],
    ];
    truss(s, heel, [4.78, 3.42, 2.65, 2.6, 2.28, 0.47], oak, calcite, U, 10);
  }
  // The cutwater is a single scarfed baulk, held by five V straps.
  const knee: V[] = [
    [111.9, 0, 0.12],
    [112.31, 0, 16],
    [113.88, 0.15, 34],
    [114.6, -0.58, 56],
    [114.7, 0.3, 78],
    [115.2, 0.16, 96],
    [116.7, -0.38, 105],
    [119.548, 0.16, 111.94],
  ];
  const widths = [27, 22, 23, 21, 18, 15, 9.5, 0.5];
  const depth = [11.9, 10.1, 9.31, 8.46, 8.33, 7.4, 5.15, 0.5];
  loft(
    s,
    knee.map((p, i) => profile(p, U, VAxis, depth[i]!, widths[i]!, 0.67)),
    oak,
  );
  for (const sign of [-1, 1]) {
    const line = knee.map((p, i) => offset(offset(p, U, depth[i]! * 0.465), VAxis, sign * widths[i]! * 0.31));
    s.tube(line, [0.72, 0.6, 0.46, 0.65, 0.52, 0.6, 0.48, 0.05], exposed, 6);
  }
  const arris = knee.map((p, i) => offset(p, U, depth[i]! * 0.46));
  s.tube(arris, [1.31, 1.35, 1.04, 0.98, 0.99, 1.16, 0.67, 0.2], ironBand, 9);
  for (const [i, h] of [8, 29, 54, 71, 91].entries()) {
    const p = arris[i]!,
      r = widths[i]! * 0.5;
    const d = Math.min(119.27, p[0] + 0.29);
    const v: V[] = [
      [d - 3, -r, h],
      [d, -r * 0.72, h + 0.56],
      [d, 0, h + 3.14],
      [d, r * 0.72, h + 0.56],
      [d - 3, r, h],
    ];
    mould(s, v, U, 0.97, 3.66, rust, 0.26);
    for (const j of [1, 2, 3]) pin(s, offset(v[j]!, U, 0.48), U, 0.68, brass);
  }
}

export function hull(s: SiteTool) {
  const k = exterior(1);
  aft(s, exterior(-1));
  lowSide(s, k);
  port(s, k);
  transom(s, k);
  bows(s);
}
