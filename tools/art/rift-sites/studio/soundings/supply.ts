import type { SiteTool, V } from '../design';
import {
  barnacle,
  blend,
  bone,
  brass,
  cable,
  copper,
  ferrule,
  heartwood,
  hemp,
  line,
  oak,
  offset,
  oyster,
  patina,
  pitch,
  rivet,
  root,
  sail,
  seize,
  strap,
  tar,
  tau,
  vein,
  wale,
  web,
} from './shipyard';

/** The edge plank has a split on one end and two small tears where
 * the original knees were levered out. The indents run right through
 * the edge, exposing the broken end grain. */
function gunwale(s: SiteTool, side: number) {
  const profile: [number, number, number][] = [
    [-22.83, 0.24, 0.11],
    [-22.5, 0.02, 0.07],
    [-20.7, 0, 0],
    [-20.22, 0.11, 0.09],
    [-20.01, 0.76, 0.34],
    [-19.81, 0.17, 0.04],
    [-19.04, 0.11, 0],
    [-17.6, 0.04, 0.03],
    [-9.57, 0.12, 0.01],
    [-9.01, 0.32, 0.13],
    [-8.83, 0.27, 0.11],
    [-8.52, 0.56, 0.24],
    [-8.42, 0.11, 0.04],
    [-7.21, 0.13, 0.08],
    [-6.43, 0.06, 0],
    [-0.36, 0.11, 0.04],
    [6.31, 0.06, 0.01],
    [8.82, 0.18, 0.09],
    [9.37, 0.51, 0.18],
    [9.66, 0.33, 0.12],
    [9.74, 0.59, 0.21],
    [9.89, 0.12, 0.07],
    [10.48, 0, 0.03],
    [17.12, 0.09, 0],
    [20.51, 0.06, 0.09],
    [20.84, 0.32, 0.15],
  ];
  const edge = profile.map(
    ([x, dip, gap]): V => [side === 1 ? x : -x - 1.91, side * (7.14 - dip), 5.02 - gap],
  );
  const lip = edge.map((v) => offset(v, [0, 0.065 * side, -0.13]));
  const foot = edge.map(([u, v, h]): V => [u, v, 4.21 + (5.02 - h) * 0.23]);
  const deck = edge.map(([u]): V => [u, 3.52 * side, 5]);
  const underside = deck.map((p) => offset(p, [0, 0, -0.79]));
  web(s, deck, edge, oak, false);
  web(s, edge, lip, heartwood, false);
  web(s, lip, foot, tar, false);
  web(s, foot, underside, oak, false);
  for (const i of [0, edge.length - 1]) {
    s.quad(foot[i]!, underside[i]!, deck[i]!, lip[i]!, oak);
    s.tri(lip[i]!, deck[i]!, edge[i]!, heartwood);
  }
}

function repairs(s: SiteTool) {
  // Riveted return across the port corner, backed by two upright cleats.
  s.box([-22.34, 4.8, 2.71], [0.44, 4.34, 2.47], patina, 0.106);
  s.box([-21.51, 6.79, 2.71], [2.11, 0.61, 2.47], copper, 0.116);
  for (const h of [1.82, 3.61]) {
    rivet(s, [-20.85, 7.16, h], 0.223, brass);
    for (const v of [3.2, 6.38]) s.oval([-22.6, v, h], [0.12, 0.23, 0.23], brass, 6, 3);
  }
  for (const v of [-5.62, 2.86]) {
    s.box([-22.14, v, 2.34], [0.67, 0.98, 4.68], tar, 0.11);
    s.oval([-22.53, v, 4.14], [0.16, 0.23, 0.23], copper, 6, 3);
  }
  // A few oyster spat have caught on the likely runoff points.
  for (const [u, angle, r] of [
    [-16.18, 2.67, 1.26],
    [-15.46, 3.28, 0.81],
    [-14.92, 2.72, 0.92],
    [0.49, 3.56, 1.04],
    [12.24, 2.49, 1.35],
    [12.97, 2.81, 0.72],
  ] as V[]) {
    oyster(s, [u, 6.935, 4.88], r, 0.57 * r, angle, -0.21);
  }
  for (const [u, v, h] of [
    [-21.42, 7.16, 0.92],
    [-8.86, 6.85, 1.39],
    [8.48, 6.74, 2.26],
    [-17.26, -6.97, 0.78],
    [2.92, -7.19, 4.87],
    [4.02, -7.12, 4.7],
  ] as V[]) {
    barnacle(s, [u, v, h], 0.5, [0.21, Math.sign(v), 0.37]);
  }
}

function cradle(s: SiteTool) {
  // The three scallops are applied to solid stave ends. The shell's
  // silhouette dips to the floor but daylight cannot pass under the load.
  s.box([-0.8, 0, 2.15], [43.24, 12.5, 4.3], tar, 0.12);
  for (let k = 0; k < 24; k++) {
    const u = -22 + ((k + 0.5) * 42.84) / 24;
    const edge = 0.05 * Math.sin(k * 3.5);
    for (const side of [-1, 1]) {
      const strip: V[] = [
        [u - 0.9, side * 6.21, 0],
        [u - 0.81, side * (6.51 + edge), 0],
        [u + 0.78, side * (6.53 + edge), 0],
        [u + 0.9, side * 6.21, 0],
      ];
      web(
        s,
        strip,
        strip.map((p) => offset(p, [0, 0, 4.33])),
        k % 3 === 1 ? tar : oak,
        false,
      );
    }
  }
  const scupper = (k: number, t: number): V => [
    -22 + ((k + t) * 42.41) / 3,
    6.98,
    0.51 + 2.42 * 4 * t * (1 - t),
  ];
  for (let k = 0; k < 3; k++) {
    const arch = line(12, (t) => scupper(k, t));
    const upper = arch.map((p) => offset(p, [0, 0, 0.34]));
    const lower = arch.map((p) => offset(p, [0, 0, -0.31]));
    web(s, lower, upper, oak, false);
    web(
      s,
      lower,
      lower.map((p) => offset(p, [0, -0.59, 0])),
      tar,
      false,
    );
    web(
      s,
      upper,
      upper.map((p) => offset(p, [0, -0.59, 0])),
      heartwood,
      false,
    );
    s.tube(upper, 0.106, bone, 5);
    const centre = -22 + ((k + 0.5) * 42.41) / 3;
    if (k < 2) {
      s.box([centre, 6.59, 3.28], [9.16, 0.32, 1.89], patina, 0.08);
      for (const dx of [-4.13, 4.13])
        for (const h of [2.82, 3.92]) rivet(s, [centre + dx, 6.77, h], 0.2, brass);
    }
    for (const x of [0.03, 0.92, 0.98]) {
      const p = scupper(k, x);
      barnacle(s, offset(p, [0, 0.07, 0.32]), x > 0.94 ? 0.47 : 0.32);
    }
  }
  for (const u of [-22, -7.86, 6.27, 20.21]) s.box([u, 6.82, 0.32], [1.55, 1.17, 0.64], root, 0.11);

  // A pegged diagonal brace bridges each pair of posts on the back.
  s.box([-0.72, -6.79, 0.33], [43.65, 0.76, 0.66], oak, 0.09);
  for (let i = 0; i < 6; i++) {
    const u = -21.15 + 8.15 * i;
    s.box([u, -6.91, 2.45], [1.29, 1.14, 4.9], oak, 0.105);
    for (const h of [1.02, 4.08]) rivet(s, [u, -7.52, h], 0.36);
    if (i < 5) {
      const rise = i % 2 === 0;
      s.beam(
        [u, -6.86, rise ? 0.72 : 4.12],
        [u + 8.15, -6.86, rise ? 4.12 : 0.72],
        0.74,
        0.97,
        heartwood,
        0.085,
      );
    }
  }
  for (const side of [-1, 1]) {
    s.box([-0.91, side * 1.77, 4.61], [43.55, 3.51, 0.78], side < 0 ? wale : oak, 0.095);
    gunwale(s, side);
  }
  repairs(s);
  // Thin ground rail and exposed caulking carry the arches into the feet.
  s.box([-0.79, 6.71, 0.28], [43.68, 0.73, 0.56], tar, 0.088);
  for (const u of [-16.32, -14.87, 0.92, 2.02, 12.62]) {
    s.tube(
      [
        [u - 0.77, 7.05, 4.87],
        [u - 0.13, 7.12, 4.82],
        [u + 0.68, 7.13, 4.85],
      ],
      [0.032, 0.14, 0.038],
      bone,
      5,
    );
    s.tube(
      [
        [u - 0.13, 7.12, 4.82],
        [u - 0.08, 7.07, 4.19],
        [u - 0.09, 7.05, 3.71 + 0.29 * Math.sin(u)],
      ],
      [0.158, 0.082, 0.015],
      root,
      4,
    );
  }
  // The forward stems bend back towards the mast feet.
  for (const [u, v, h] of [
    [-2.48, 6.73, 8.94],
    [16.89, 6.69, 6.04],
  ] as V[]) {
    s.tube(
      [
        [u, v, 0.01],
        [u, v, 3.97],
        [u + 0.08, v - 0.24, 5.36],
        [u + 0.36, v - 0.84, h * 0.36 + 3.42],
        [u + 0.8, v - 1.94, h - 0.73],
        [u + 1.6, 1.1, h],
      ],
      [0.81, 0.69, 0.74, 0.74, 0.84, 0.6],
      oak,
      8,
    );
    s.tube(
      [
        [u - 0.21, v + 0.75, 0.24],
        [u - 0.18, v + 0.62, 3.91],
        [u - 0.13, v + 0.47, 5.36],
        [u + 0.18, v - 0.23, h * 0.36 + 3.64],
        [u + 0.53, v - 1.51, h - 0.26],
        [u + 1.24, 1.89, h + 0.33],
      ],
      [0.032, 0.092, 0.128, 0.094, 0.13, 0.02],
      heartwood,
      4,
    );
    rivet(s, [u, v + 0.78, 2.22], 0.3);
  }
}

/** Split mooring posts retain a stepped, jagged crown above the iron hoop. */
function bitt(s: SiteTool, u: number, v: number, height: number, r: number) {
  const count = 19;
  const course = (size: number, h: number, broken = false) =>
    Array.from({ length: count }, (_, i): V => {
      const a = (tau * i) / count;
      const split = broken && (i === 4 || i === 9 || i === 16);
      const radius = size * r * (1 + 0.052 * Math.sin(5 * a + u) - (split ? 0.19 : 0));
      const splinter = broken ? 0.12 * Math.sin(3 * a + v) + 0.15 * Math.cos(9 * a) + 0.21 * Math.sin(a) : 0;
      return [u + radius * Math.cos(a), v + radius * Math.sin(a), h + splinter - (split ? 0.57 : 0)];
    });
  const foot = course(1.07, 4.83);
  const waist = course(0.953, height - 1.68);
  const crown = course(1.04, height, true);
  const breakline = course(0.81, height - 0.07, true);
  const heart: V = [u + 0.14, v, height - 0.49];
  web(s, foot, waist, tar);
  web(s, waist, crown, oak);
  web(s, crown, breakline, heartwood);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    s.tri(breakline[i]!, breakline[j]!, heart, i % 4 === 0 ? pitch : oak);
    if (i % 3 === 0) s.tube([crown[i]!, waist[i]!, foot[i]!], [0.049, 0.12, 0.041], pitch, 4);
  }
  s.tube(
    [
      [u, v, height - 1.94],
      [u, v, height - 1.83],
      [u, v, height - 1.2],
      [u, v, height - 1.1],
    ],
    [r * 1.03, r * 1.12, r * 1.12, r * 1.03],
    strap,
    16,
    false,
  );
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    s.oval(
      [u + r * 1.12 * Math.sin(a), v + r * 1.12 * Math.cos(a), height - 1.51],
      [0.145, 0.145, 0.145],
      copper,
      6,
      3,
    );
  }
}

function hawse(s: SiteTool) {
  // The curved port cheek is genuinely pierced. There is enough room to
  // thread the rope all the way through both collars.
  const rim = (v: number, outer: boolean) =>
    Array.from({ length: 24 }, (_, i): V => {
      const a = (tau * i) / 24;
      const x = Math.cos(a),
        y = Math.sin(a);
      if (!outer) return [-19.72 + 1.64 * x, v, 7.5 + 1.64 * y];
      return [-19.72 + 3.91 * x, v, 7.5 + 3.84 * y + Math.max(0, y) * x * 1.39];
    });
  const back = rim(-0.9, true),
    front = rim(2.41, true);
  web(s, back, front, heartwood);
  web(s, rim(-0.9, false), rim(2.41, false), tar);
  web(s, front, rim(2.41, false), oak);
  web(s, back, rim(-0.9, false), oak);
  s.box([-20, 0.75, 2.69], [5.86, 3.27, 5.38], oak, 0.31);
  s.tube(
    [
      [-22.83, 0.74, 0],
      [-22.83, 0.74, 0.75],
      [-22.44, 0.74, 2.25],
      [-22.64, 0.74, 5.17],
      [-22.84, 0.74, 6.51],
    ],
    [0.98, 0.88, 0.79, 0.81, 0.69],
    tar,
    9,
  );
  for (const v of [1.68, 2.74, 3.51]) {
    barnacle(s, [-22.12, v, 0.58], v > 2 ? 0.55 : 0.69, [-0.87, 0.27, 1]);
  }
  for (const dir of [1, -1]) {
    const v = dir === 1 ? 2.41 : -0.9;
    ferrule(s, [-19.72, v, 7.5], 3.25, 1.67, 0.59, dir, 8);
    s.tube(rim(v, true).slice(1, 15), 0.14, tar, 5);
  }
}

function stem(s: SiteTool) {
  s.tube(
    [
      [18.24, -2.76, 0],
      [18.24, -2.76, 1.27],
      [18.91, 0.5, 5.17],
      [19.26, 0.03, 7.26],
      [19, -1.16, 9.52],
      [19.48, -2.17, 11.97],
      [20.42, -3.09, 13.81],
      [21.49, -3.24, 15.34],
    ],
    [2.02, 2.28, 2.71, 2.23, 1.6, 1.24, 1.13, 0.86],
    oak,
    12,
  );
  s.oval([21.49, -3.24, 15.34], [0.84, 0.74, 0.66], heartwood, 10, 4);
  s.tube(
    [
      [0.25, -1.72, 9.62],
      [1.17, -2.22, 11.51],
    ],
    [0.98, 0.72],
    oak,
    9,
  );
  s.tube(
    [
      [14.36, -1.78, 5.05],
      [16.97, -2.45, 7.81],
    ],
    [0.93, 0.52],
    oak,
    9,
  );
  s.tube(
    [
      [17.28, 4.94, 4.52],
      [18.85, 4.41, 6.41],
      [19.41, 2.77, 7.22],
      [19.04, 0.08, 8.46],
      [18.78, -1.21, 10.23],
      [19.46, -1.8, 12.7],
      [21.02, -2.95, 15.1],
    ],
    [1.47, 1.32, 0.86, 0.75, 0.68, 0.51, 0.18],
    tar,
    8,
  );
  // The cluster wraps the corner. Each hinge lies on the knee or the
  // staves behind it so the stack also reads from the short end.
  oyster(s, [20.72, 1.94, 0.79], 3.47, 2.36, 0.48, 1.34);
  oyster(s, [20.64, -2.13, 2.02], 3.37, 2.39, -0.36, 1.81);
  oyster(s, [20.49, 0.17, 3.63], 3.91, 3.21, 0.33, 1.42);
  oyster(s, [20.13, 2.78, 4.61], 3.61, 2.39, -0.73, 1.34);
  oyster(s, [19.36, 6.63, 0.69], 2.32, 1.39, 0.64, 0.57);
  oyster(s, [17.41, 6.39, 2.98], 3.55, 1.98, 0.86, 0.89);
  oyster(s, [17.92, 5.14, 4.97], 3.59, 2.21, 0.63, 0.47);
  oyster(s, [18.68, -2.22, 5.04], 4, 2.5, -0.48, 2.74);
  oyster(s, [18.13, 1.64, 6.53], 3.52, 1.67, 0.55, 0.21);
  oyster(s, [18.34, -0.02, 9.06], 2.51, 1.19, 0.46, 0.42);
  for (let i = 0; i < 8; i++) {
    const v = -5.8 + 1.55 * i;
    barnacle(s, [20.69, v, 0.74 + 0.42 * (i % 3)], 0.69 + 0.14 * Math.sin(i), [1, 0.31, 1]);
  }
}

function coils(s: SiteTool) {
  // The turns diminish slightly as the coil rises. The free end returns
  // over the upper turn, breaking the rhythm of the concentric loops.
  const lay = (turns: number) => {
    const laps = Math.floor(turns),
      t = turns - laps;
    return 5.53 + 1.24 * (laps + Math.max(0, (t - 0.61) / 0.39));
  };
  const tuck = (t: number) => Math.min(1, Math.max(0, (t - 0.938) / 0.062)) ** 2;
  cable(
    s,
    line(136, (t) => {
      const a = t * tau * 3.08 + 2.23;
      return [
        -9.85 + (6.92 - 0.48 * t - 2.28 * tuck(t)) * Math.sin(a),
        0.37 + (5.48 - 0.43 * t - 1.91 * tuck(t)) * Math.cos(a),
        lay(t * 3.08) - 1.94 * tuck(t) + 0.12 * Math.sin(a + 0.81) + 0.089 * Math.sin(3 * a),
      ];
    }),
    0.64,
    [0, 0, 1],
    5,
  );
  cable(
    s,
    line(116, (t) => {
      const a = t * tau * 3.11 + 1.92;
      return [
        7.17 + (4.93 - 0.2 * t - 1.88 * tuck(t)) * Math.sin(a),
        0.22 + (4.92 - 0.27 * t - 2.04 * tuck(t)) * Math.cos(a),
        lay(t * 3.11) - 2.21 * tuck(t) + 0.125 * Math.sin(2 * a + 0.3),
      ];
    }),
    0.63,
    [0, 0, 1],
    4.48,
  );
  cable(
    s,
    [
      [-15.38, -2.84, 5.41],
      [-16.46, -3.7, 5.51],
      [-17.31, -4.23, 5.56],
      [-18.45, -4.26, 5.86],
      [-19.43, -3.64, 6.31],
      [-19.72, -2.71, 6.73],
      [-19.72, -1.48, 6.91],
      [-19.72, -0.42, 7.07],
      [-19.72, 0.73, 7.08],
      [-19.72, 1.97, 7.07],
      [-19.72, 3.13, 7.01],
      [-19.63, 4.08, 6.98],
      [-19.13, 4.91, 6.97],
      [-18.42, 5.46, 6.9],
      [-17.52, 5.78, 6.9],
      [-16.56, 5.96, 7.04],
      [-15.54, 6.08, 7.18],
      [-14.49, 6.16, 7.23],
      [-13.46, 6.23, 7.44],
      [-12.45, 6.22, 7.55],
      [-11.4, 6.14, 7.84],
      [-10.37, 5.89, 8.19],
      [-9.44, 5.54, 8.56],
      [-8.59, 5.13, 8.87],
      [-7.74, 4.59, 9.06],
      [-6.9, 3.94, 9.24],
      [-6.41, 3.18, 9.27],
      [-6.18, 2.38, 8.97],
      [-6.22, 1.56, 8.42],
      [-6.38, 0.89, 7.67],
    ],
    0.7,
    [0, 0, 1],
    5.33,
  );
  cable(
    s,
    line(21, (t) => [
      11.26 - 8.44 * t,
      0.63 + 4.77 * Math.sin(Math.PI * t),
      6.83 + t * 1.02 + 1.69 * Math.sin(t * Math.PI),
    ]),
    0.62,
    [0, 0, 1],
    4.59,
  );
}

function pennant(s: SiteTool) {
  const tip: V = [21.15, -3.12, 15.03];
  const heel: V = [16.61, -2.37, 7.63];
  const head: V = [1.03, -2.15, 11.18];
  const cloth = (t: number, q: number): V => {
    const a = blend(head, blend(heel, tip, q), 0.025 + 0.975 * t);
    const slack = 4 * t * (1 - t);
    a[1] -= slack * (0.88 + 0.14 * Math.sin(16 * q) + 0.073 * Math.sin(29 * q + 6 * t));
    a[2] += slack * (0.42 - 1.73 * q) + 0.97 * t * q * (1 - q);
    a[0] -= t * 5 * q * (1 - q);
    return a;
  };
  sail(
    s,
    13,
    7,
    cloth,
    [
      [5, 5],
      [7, 6],
      [9, 6],
      [9, 3],
      [10, 1],
      [11, 6],
    ],
    0.087,
  );
  for (const j of [1, 3, 5])
    s.tube(
      line(13, (t) => cloth(t, j / 7)),
      0.054,
      vein,
      4,
    );
  for (const [p, r] of [
    [tip, 0.99],
    [heel, 0.6],
    [head, 0.76],
  ] as [V, number][]) {
    seize(s, p, r, 0.13);
    s.tube(
      [offset(p, [r, 0, 0.05]), offset(p, [r + 0.11, 0, -0.85]), offset(p, [r + 0.05, 0.04, -1.38])],
      [0.117, 0.084, 0.018],
      hemp,
      5,
    );
  }
  for (const i of [1, 3, 4, 6, 8, 11]) {
    const p = cloth(i / 13, 0);
    s.tube([p, offset(p, [0.1, 0.07, -0.44 - 0.13 * (i % 3)])], [0.068, 0.014], vein, 4);
  }
}

export function supply(frame: SiteTool, load: SiteTool) {
  cradle(frame);
  hawse(frame);
  bitt(frame, -12.93, -1.14, 12.58, 1.91);
  bitt(frame, -0.05, -1.08, 10.48, 1.59);
  bitt(frame, 14.48, 0.48, 8.61, 1.39);
  stem(frame);
  coils(load);
  pennant(load);
}
