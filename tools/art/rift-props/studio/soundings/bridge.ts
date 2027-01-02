import { rise, type SiteTool, type V, type P } from '../../../../../src/systems/crystal/sites/design';
import {
  barnacle,
  blend,
  brass,
  cable,
  clinker,
  copper,
  ferrule,
  flesh,
  heartwood,
  iron,
  line,
  oak,
  offset,
  oyster,
  patina,
  rib,
  rivet,
  sail,
  salts,
  seize,
  strap,
  tar,
  tau,
  vein,
  wale,
  web,
} from '../../../../../src/systems/crystal/sites/soundings/shipyard';

// Longitudinal cuts follow the terrain folds and the rebates for the two
// bronze runners. A caulked seam separates each pair of transverse boards.
// The fore rail has two narrow service bays outside the walking lane.
// Cut the boards back locally so the stock anchor and the whale ribs
// pass in front of the stringer, rather than through it.
const railWidth = (x: number) => ((x >= -128 && x <= -56) || (x >= 56 && x <= 124) ? 27.32 : 32);
function slipway(frame: SiteTool, deck: SiteTool) {
  const boards: P[] = [clinker, wale, oak, ['wood', 0x505754], ['wood', 0x675444], wale, ['wood', 0x51534b]];
  const cuts = [
    -32, -28, -24, -20, -16, -12, -11.16, -10.87, -9.13, -8.84, -8, -4, 0, 4, 8, 8.84, 9.13, 10.87, 11.16, 12,
    16, 20, 24, 28, 32,
  ];
  for (let x = -144; x < 144; x += 4) {
    const a = x % 8 === 0 && x !== -144 ? x + 0.16 : x;
    const b = (x + 4) % 8 === 0 && x !== 140 ? x + 3.84 : x + 4;
    const span = x >= -48 && x < 48;
    const boardEnd = (u: number, v: number, bevel = 0): V => {
      const edge = railWidth(x) + ((railWidth(x + 4) - railWidth(x)) * (u - x)) / 4;
      return [u, v <= 24 ? v : 24 + ((v - 24) * (edge - 24)) / 8, rise(u) - bevel];
    };
    const board = boards[Math.floor((x + 144) / 8) % boards.length]!;
    for (let i = 1; i < cuts.length; i++) {
      const v = cuts[i - 1]!,
        w = cuts[i]!,
        r = Math.abs((v + w) * 0.5);
      const mat =
        r > 8.84 && r < 11.16 ? (Math.abs(r - 10) > 0.85 ? brass : x % 24 === 0 ? patina : copper) : board;
      deck.quad(boardEnd(a, v), boardEnd(a, w), boardEnd(b, w), boardEnd(b, v), mat);
      for (const [u, edge] of [
        [a, x],
        [b, x + 4],
      ] as const)
        if (u !== edge)
          frame.quad(boardEnd(u, v), boardEnd(u, w), boardEnd(edge, w, 0.17), boardEnd(edge, v, 0.17), tar);
      if (span)
        frame.quad(
          [x, v, 41],
          [x, w, 41],
          [x + 4, w, 41],
          [x + 4, v, 41],
          r < 9.1 || r > 11.2 ? (x % 12 ? oak : tar) : iron,
        );
    }
    for (const side of [-1, 1]) {
      const edge = (u: number) => (side > 0 ? railWidth(u) : -32);
      const cut = (u: number): V[] => {
        const y = edge(u),
          lip = y - side * 0.86,
          cap = rise(u);
        const eave = Math.max(0, cap - 0.71),
          bottom = span ? 41 : Math.max(0, cap - 3.1);
        return [
          [u, y, cap],
          [u, y, eave],
          [u, lip, eave],
          [u, lip, bottom],
          [u, 26 * side, bottom],
        ];
      };
      const left = cut(x),
        right = cut(x + 4);
      const tint = [x % 8 ? heartwood : oak, tar, x % 12 ? oak : clinker, tar];
      for (let n = 0; n < 4; n++) frame.quad(left[n]!, right[n]!, right[n + 1]!, left[n + 1]!, tint[n]!);
      if (x % 8) {
        rivet(frame, [x, edge(x) - 0.79 * side, rise(x) - 1.37], 0.39, brass);
        frame.box([x, 24.25 * side, rise(x) + 0.11], [0.97, 1.65, 0.58], patina, 0.19);
      }
    }
  }
}

// U = ±48 is a solid landing all the way out to the two arrises at V = ±32.
// The iron shoe wraps around the corner; its chamfer is on the return face
// only, preserving the physical corner when seen through the underpass.
function landing(s: SiteTool, k: number) {
  for (let v = -32; v < 32; v += 4) {
    const colour = Math.abs(v + 2) > 28 ? iron : v % 12 ? clinker : oak;
    s.quad([48 * k, v, 0], [48 * k, v, 42.95], [48 * k, v + 3.78, 42.95], [48 * k, v + 3.78, 0], colour);
    s.quad([48 * k, v + 3.78, 0], [48 * k, v + 3.78, 42.95], [48 * k, v + 4, 42.95], [48 * k, v + 4, 0], tar);
  }
  for (const side of [-1, 1]) {
    const corner: V[] = [
      [48 * k, 32 * side, 0],
      [51.1 * k, 32 * side, 0],
      [52.4 * k, 31.18 * side, 0],
      [53 * k, 26.5 * side, 0],
    ];
    web(
      s,
      corner,
      corner.map(([u, v]) => [u, v, rise(u) - 0.5]),
      strap,
      false,
    );
    for (const h of [2, 7, 13, 26, 35, 39]) {
      s.box([50.48 * k, 29.25 * side, h], [4.34, 5.5, 1.24], patina, 0.18);
      rivet(s, [51.81 * k, 31.39 * side, h], 0.45, brass);
    }
    for (let j = 0; j < 3; j++) {
      const u = k * (58.3 + j * 24);
      const high = rise(u) - 4.2;
      s.beam([u, 27.39 * side, 1.25], [u, 27.34 * side, high], 1.14, 0.76, patina, 0.14);
      for (const h of [2.81, high - 0.61]) rivet(s, [u, 27.74 * side, h], 0.34, brass);
    }
    for (let i = 0; i < 15; i++) {
      const a = 52.5 + i * 5.97,
        b = a + 5.97;
      const y = side * (26.92 + 0.23 * Math.cos(i * 2.27 + k));
      const edge: V[] = [
        [k * a, 26.22 * side, 0],
        [k * (a + 0.27), y, 0],
        [k * (b - 0.22), y, 0],
        [k * b, 26.22 * side, 0],
      ];
      const crown = edge.map(([u, v]): V => [u, v, Math.max(0, rise(u) - 2.84)]);
      web(s, edge, crown, [wale, clinker, clinker, oak, wale][i % 5]!, false);
      const top = rise(b) - 3.7,
        mid = (a + b) * 0.5;
      if (top > 3) {
        s.box([k * mid, 26.51 * side, 1.13], [5.96, 0.77, 2.1], tar, 0.17);
        rivet(s, [k * mid, y, top], 0.37, copper);
        if (i % 3 === 1) salts(s, [k * (a + 0.6), y, top - 1], [k * (b - 0.48), y, top - 1.35], 0.54, side);
      }
    }
    for (let i = 0; i < 14; i++) {
      const u = (55 + 5.27 * i) * k;
      const r = 1.24 + 0.77 * Math.sin(i * 1.67);
      oyster(
        s,
        [u, side * 26.61, 0.84],
        2.07 * r,
        1.31 * r,
        0.42 * Math.cos(i * 3.84),
        side > 0 ? 0.14 : 3.25,
      );
      barnacle(s, [u + 1.51, 27 * side, 1.04], 1.04, [0.2, side, 0.65]);
      if (i % 3 === 0)
        oyster(s, [u - 0.91, side * 27.17, 1.36], 1.57 * r, 0.91 * r, -0.55, side > 0 ? 0.29 : 2.96);
    }
  }
  s.quad([48 * k, -26.3, 0], [48 * k, 26.3, 0], [144 * k, 26.3, 0], [144 * k, -26.3, 0], tar);
}

/** The shank leans sixteen degrees towards the bow. Both arms turn up
 * into forged palms. Each palm has a thick central ridge and bevelled
 * edges rather than a flat triangular cut-out. */
function stockAnchor(s: SiteTool) {
  const a = (16 * tau) / 360;
  const c = Math.cos(a),
    d = Math.sin(a);
  const at = (x: number, h: number, v = 30.12): V => [-72.3 + c * x - d * h, v, 6.34 + d * x + c * h];
  s.tube([at(0, 0), at(0, 4), at(0, 17), at(0, 26), at(0, 29.33)], [1.81, 1.58, 1.39, 1.39, 1.22], patina, 8);
  s.tube([at(-0.53, 1, 31.63), at(-0.53, 28.6, 31.34)], 0.178, brass, 5);
  for (const h of [5.35, 18.95, 24.81, 28.63]) {
    s.tube([at(0, h - 0.6), at(0, h + 0.6)], 1.79, h === 24.81 ? patina : copper, 10);
    rivet(s, at(0, h, 31.67), 0.41, brass);
  }
  s.ring(at(0, 32), 'v', 3.29, 0.74, iron, 22, 8);
  s.ring(at(0, 32, 30.79), 'v', 3.34, 0.19, copper, 22, 6);
  s.tube(
    [at(-10.37, 24.81), at(-2.31, 24.81), at(2.31, 24.81), at(10.37, 24.81)],
    [1.28, 1.55, 1.55, 1.28],
    heartwood,
    8,
  );
  for (const k of [-1, 1]) {
    for (const x of [2.39, 9.3]) {
      s.tube([at(k * x - 0.54, 24.81), at(k * x + 0.54, 24.81)], 1.62, patina, 8);
      rivet(s, at(k * x, 24.81, 31.55), 0.35, brass);
    }
    const arm: V[] = line(9, (t) => at(k * (21.21 * t - 7.91 * t * t), 0.83 + 3.25 * t + 8.14 * t * t));
    s.tube(arm, [1.77, 1.77, 1.75, 1.73, 1.71, 1.68, 1.66, 1.62, 1.59, 1.51], patina, 9);
    s.tube(
      arm.map(([x, v, h]) => [x, v + 1.47, h]),
      0.26,
      brass,
      6,
    );
    const palm: V[] = [at(k * 8, 10.42), at(k * 12.71, 11.16), at(k * 17, 10.98), at(k * 14.11, 18.69)];
    const shoulder = at(k * 13.31, 12.48, 31.64);
    const back = at(k * 13.31, 12.48, 28.63);
    for (let i = 0; i < 4; i++) {
      const p = palm[i]!,
        q = palm[(i + 1) % 4]!;
      s.tri(p, q, shoulder, i % 2 ? brass : patina);
      s.tri(q, p, back, iron);
      s.tube([p, q], 0.146, i === 2 ? brass : patina, 5);
    }
    rivet(s, shoulder, 0.46, brass);
  }
  rivet(s, at(0, 1.1, 31.54), 0.67, brass);
  // Space successive links by arc length so that the steep part of
  // the hanging chain is still connected.
  const chain = (left: V, right: V, sag: number) => {
    const samples = line(68, (t) => offset(blend(left, right, t), [0, 0, -sag * Math.sin(t * Math.PI)]));
    const distances = [0];
    for (let i = 1; i < samples.length; i++)
      distances.push(distances[i - 1]! + Math.hypot(...offset(samples[i]!, samples[i - 1]!, -1)));
    const total = distances[distances.length - 1]!;
    const n = Math.ceil(total / 2.29);
    let j = 1;
    for (let i = 0; i <= n; i++) {
      const m = (i * total) / n;
      while (j < samples.length - 1 && distances[j]! < m) j++;
      const p = samples[j - 1]!,
        q = samples[j]!;
      const f = (m - distances[j - 1]!) / (distances[j]! - distances[j - 1]!);
      const base = blend(p, q, f);
      const angle = Math.atan2(q[2] - p[2], q[0] - p[0]);
      const wire = line(14, (t) => {
        const x = 1.52 * Math.cos(t * tau),
          z = 0.91 * Math.sin(t * tau);
        return offset(base, [
          x * Math.cos(angle) - (i % 2 ? 0 : z * Math.sin(angle)),
          i % 2 ? z : 0,
          x * Math.sin(angle) + (i % 2 ? 0 : z * Math.cos(angle)),
        ]);
      });
      s.tube(wire, 0.364, i % 2 ? strap : iron, 6, false);
    }
  };
  for (const [u, h] of [
    [-115, 18],
    [-60.2, 37.11],
  ] as const) {
    ferrule(s, [u, 27.68, h], 2.37, 1.24, 1.68, 1, 6);
    chain([u, 29.13, h], at(u < -100 ? -2.68 : 2.68, 32, 29.87), u < -100 ? 10.31 : 4.21);
  }
}

// Overlapping broad strakes sweep into the raised stem. Their ends
// diverge towards the abutment. The copper rubbing strip sits on the
// upper edge and both rails terminate against it.
function prow(s: SiteTool, side: number) {
  const edge = (t: number, q: number, extra = 0): V => {
    const u = -128 + 73 * t;
    const low = 2.71 + 21.44 * (1 - t) ** 3.84;
    const top = 24.55 - 5.23 * t + 27.47 * t * t;
    const depth = 26.37 + 1.09 * Math.sin(t * Math.PI) + 0.69 * Math.sin(q * Math.PI) + extra;
    return [u, side * depth, low + q * (top - low)];
  };
  for (let i = 0; i < 6; i++) {
    const a = i / 6,
      b = (i + 1) / 6;
    const lip = (q: number, delta: number) => line(20, (t) => edge(t, q, delta));
    const bottom = lip(a, 0.31),
      top = lip(b, 0),
      rearBottom = lip(a, -1.27),
      rearTop = lip(b, -1.27);
    web(s, bottom, top, [tar, oak, heartwood, oak, clinker, wale][i]!, false);
    web(s, rearTop, rearBottom, oak, false);
    web(s, bottom, rearBottom, tar, false);
    web(s, top, rearTop, i === 5 ? brass : tar, false);
    for (const j of [0, 20]) s.quad(bottom[j]!, top[j]!, rearTop[j]!, rearBottom[j]!, strap);
    for (let j = 0; j < 8; j++) rivet(s, edge(0.17 + j * 0.11, a + 0.057, 0.24), 0.36, copper);
  }
  const crown = line(22, (t) => edge(t, 1));
  s.tube(crown, 1.1, patina, 8);
  s.tube(
    crown.map((p) => offset(p, [0, side * 0.95, 0.37])),
    0.245,
    brass,
    6,
  );
  s.tube(
    line(22, (t) => edge(t, 0, 0.43)),
    1.12,
    iron,
    9,
  );
  s.tube(
    line(22, (t) => edge(t, 0, 1.39)),
    0.228,
    copper,
    6,
  );
  const stem: V[] = [
    [-128.36, 26.8 * side, 24.76],
    [-109.22, 26.8 * side, 24.32],
    [-119.26, 26.8 * side, 18.79],
    [-122.2, 26.8 * side, 15.59],
  ];
  for (let i = 0; i < 4; i++) {
    s.tri(stem[i]!, stem[(i + 1) % 4]!, [-121.1, 28.83 * side, 21.91], i % 2 ? patina : copper);
    s.tri(stem[i]!, stem[(i + 1) % 4]!, [-121.1, 25.31 * side, 21.91], oak);
  }
  rivet(s, [-121.1, 28.71 * side, 21.91], 1.08, brass);
  if (side < 0) {
    for (let i = 0; i < 3; i++) {
      const u = -94 + 14.31 * i,
        h = 15 + i * 5;
      s.tube(
        [
          [u, -27, h],
          [u, -28.7, h],
        ],
        4.19,
        iron,
        22,
      );
      ferrule(s, [u, -28.13, h], 4.96, 3.39, 1.58, -1, 8);
      s.oval([u, -28.91, h], [3.44, 0.33, 3.44], ['glass', 0x294442], 20, 7);
    }
  }
}

function tornForeSail(s: SiteTool) {
  s.tube(
    [
      [42, 25.63, 45.56],
      [39.1, 26.27, 52.41],
      [34, 26.83, 62.42],
    ],
    [1.33, 1.17, 0.91],
    heartwood,
    11,
  );
  seize(s, [34.52, 26.8, 61.38], 1, 0.127);
  const points: V[] = [
    [14, 25.25, 52.89],
    [34, 26.83, 62.42],
    [63.04, 28.54, 56.03],
  ];
  for (let j = 0; j < 2; j++) {
    const sailAt = (t: number, f: number): V => {
      const u = blend(points[j]!, points[j + 1]!, t);
      const hem: V =
        j === 0 ? [14 + 23 * t, 26.38, 52.89 - 7.88 * t] : [37 + 14.23 * t, 26.14, 45 + 1.46 * t];
      const arc = Math.sin(t * Math.PI);
      return offset(blend(u, hem, f), [
        0,
        1.32 * Math.sin(Math.PI * f) * arc + 0.42 * Math.sin(17 * t) * arc,
        -arc * (1.21 + 1.37 * Math.sin(7 * t + f)),
      ]);
    };
    sail(
      s,
      5,
      4,
      sailAt,
      [
        [2, 2],
        [3, 1],
      ],
      0.19,
    );
    s.tube(
      line(18, (t) => sailAt(t, 0)),
      0.32,
      vein,
      5,
    );
    s.tube(
      line(16, (t) => offset(sailAt(t, 0.64 + 0.08 * Math.sin(t * Math.PI)), [0, 0.14, 0])),
      0.16,
      flesh,
      5,
    );
  }
}
// A torn section of whale membrane was pulled up with three ribs. The
// top edge is held at the tips, the loose hem is drawn back to the hull.
function catchOfTheTide(s: SiteTool) {
  const tops: V[] = [];
  for (let i = 0; i < 3; i++) {
    const x = 76 + 12 * i,
      scale = 1.042 - 0.115 * i;
    const crest: V[] = [
      [0, 28.7, 0],
      [1, 28.96, 6],
      [1.58, 29, 11],
      [1.81, 29.24, 18],
      [1.44, 29.31, 24],
      [0.23, 29.61, 30],
      [-1.3, 29.81, 36],
      [-4, 29.87, 42],
      [-6.67, 29.51, 46.89],
      [-9.54, 29.18, 50.12],
      [-12.96, 28.54, 52.11],
      [-16.32, 27.14, 52.22],
      [-18.33, 26.56, 51.12],
    ];
    const axis = crest.map(([du, v, h]): V => [x + du, v, 1.7 + scale * h]);
    const widths = [2.46, 2.35, 2.12, 1.92, 1.74, 1.68, 1.58, 1.46, 1.41, 1.24, 1.06, 0.8, 0.34];
    rib(s, axis, widths, [0, 1, 0]);
    tops.push(axis[10]!);
    s.tube([axis[0]!, [x, 28.7, 0]], [2.23, 2.79], iron, 12);
    const a = axis[2]!;
    for (let j = -1; j < 2; j++) {
      const h = a[2] + 1.58 * j;
      s.tube(
        [
          [a[0], 29, h - 0.74],
          [a[0] + 0.11, 29, h + 0.74],
        ],
        j === 0 ? 2.36 : 2.52,
        j === 0 ? patina : copper,
        14,
      );
    }
    for (let j = -1; j <= 1; j++) rivet(s, [a[0] + j * 1.37, 31.28 - 0.38 * Math.abs(j), a[2]], 0.36, brass);
    seize(s, axis[7]!, 1.63, 0.19, 3);
    oyster(s, [x - 0.87, 30, 0.45], 2.28, 1.18, -0.37, 0.18);
  }
  s.beam([51.23, 26.18, 42], [51.23, 26.18, 46.46], 1.29, 1.41, patina, 0.27);
  const tie: V[] = [[51.23, 26.18, 46.46], ...tops, [120, 27.21, 8.81]];
  for (let i = 0; i < 4; i++) {
    const at = (a: number, b: number): V => {
      const t = i + a;
      const cap = blend(tie[i]!, tie[i + 1]!, a);
      const pull = Math.sin((Math.PI * t) / 4);
      const toe: V = [51.23 + ((120 - 51.23) * t) / 4, 28.01, 46.46 - (37.65 * t) / 4 - 13.86 * pull];
      const arc = Math.sin(Math.PI * a);
      return offset(blend(cap, toe, b), [
        1.65 * pull * Math.sin(Math.PI * b),
        pull * (0.63 * Math.sin(Math.PI * b) + 0.69 * Math.cos(12 * t + b * 4)),
        -arc * (2.57 + 0.53 * Math.cos(4.2 * b)),
      ]);
    };
    sail(
      s,
      5,
      4,
      at,
      i === 0 || i === 3
        ? [[2, 2]]
        : [
            [1, 1],
            [3, 2],
            [1, 3],
          ],
      0.248,
    );
    for (const band of [0.21, 0.67])
      s.tube(
        line(14, (t) => offset(at(t, band + 0.082 * Math.sin(Math.PI * t)), [0, 0.13, 0])),
        0.139,
        band < 0.5 ? flesh : vein,
        5,
      );
    for (const branch of [0.27, 0.77])
      s.tube(
        line(13, (t) => at(branch + 0.11 * Math.sin(t * 4), t)),
        [0.19, 0.18, 0.17, 0.15, 0.14, 0.135, 0.14, 0.13, 0.12, 0.11, 0.1, 0.08, 0.075, 0.06],
        branch < 0.5 ? flesh : vein,
        5,
      );
    if (i > 0)
      for (let k = 0; k < 3; k++) {
        const a = (k + 1) / 5;
        const from = at(a, 1);
        const length = 3.36 + 2.2 * Math.sin(k * 3.71 + i);
        s.tube(
          [from, offset(from, [0.24, -0.21, -length * 0.52]), offset(from, [0.16, 0.33, -length])],
          [0.43, 0.26, 0.065],
          vein,
          5,
        );
      }
  }
  for (const p of [tie[0]!, tie[4]!]) rivet(s, p, 0.72, brass);
}

function rail(s: SiteTool, side: number) {
  const posts = [-130, -106, -82, -56, -40, -12, 14, 41, 55, 78, 104, 130];
  const centre = (x: number): V => [x, side * 25.26, rise(x) + 6.9];
  for (const [i, u] of posts.entries()) {
    const v = 25.26 * side,
      h = rise(u);
    s.box([u, v, h + 2.42], [1.89, 2.19, 7.97], strap, 0.27);
    s.box([u, v, h + 0.64], [3.46, 3.89, 1.08], patina, 0.17);
    s.ring(centre(u), 'v', 0.93, 0.38, copper, 14, 6);
    s.box([u, v, h + 4.98], [2.21, 2.39, 0.71], patina, 0.11);
    rivet(s, [u, v + 1.11 * side, h + 3.32], 0.36, brass);
    const next = posts[i + 1];
    if (next !== undefined) {
      const span = line(18, (t) =>
        offset(blend(centre(u), centre(next), t), [
          0,
          0.31 * side * Math.sin(t * Math.PI),
          -1.31 * Math.sin(t * Math.PI),
        ]),
      );
      cable(s, span, 0.41, [0, 1, 0], 6.72);
    }
  }
}

export function bridge(frame: SiteTool, deck: SiteTool) {
  slipway(frame, deck);
  for (const k of [-1, 1]) {
    landing(frame, k);
    rail(frame, k);
  }
  stockAnchor(frame);
  prow(frame, 1);
  prow(frame, -1);
  tornForeSail(frame);
  catchOfTheTide(frame);
}
