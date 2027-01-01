import { rise, type P, type SiteTool, type V } from '../design';
import {
  barnacle,
  blend,
  brass,
  cable,
  clinker,
  copper,
  ferrule,
  iron,
  limpet,
  line,
  oak,
  offset,
  oyster,
  patina,
  pitch,
  rib,
  rivet,
  sail,
  salts,
  seize,
  strap,
  tar,
  tau,
  tide,
  vein,
  wale,
  web,
} from './shipyard';

const slope = 46 / 96;
const shoulder = 8 * slope;
const drains: [number, number][] = [
  [92, 6.4],
  [74.3, 19.12],
];
const bore = 3.67;

function walkway(frame: SiteTool, deck: SiteTool) {
  // Four-unit subdivisions sample the half cells and both folds. Keep all
  // metalwork and trim on the frame. The deck is the walking surface.
  const boards: P[] = [
    ['wood', 0x49514e],
    ['wood', 0x504e49],
    clinker,
    ['wood', 0x484743],
    ['wood', 0x52534c],
    clinker,
    ['wood', 0x554d43],
  ];
  for (let u = -144; u < 144; u += 4) {
    const cap = boards[Math.floor((u + 144) / 8) % boards.length]!;
    const span = u >= -48 && u < 48;
    const underside = (x: number) => (span ? 41 : Math.max(0, rise(x) - shoulder));
    const a = u % 8 === 0 && u > -144 ? u + 0.184 : u;
    const b = (u + 4) % 8 === 0 && u + 4 < 144 ? u + 3.816 : u + 4;
    for (let v = -32; v < 32; v += 4) {
      deck.quad([a, v, rise(a)], [a, v + 4, rise(a)], [b, v + 4, rise(b)], [b, v, rise(b)], cap);
      // Two narrow bevels meet in a shallow caulked joint. Nothing rises
      // above the travel plane in the 44-unit lane.
      for (const [x, r] of [
        [a, u],
        [b, u + 4],
      ] as const)
        if (x !== r) {
          frame.quad(
            [x, v, rise(x)],
            [x, v + 4, rise(x)],
            [r, v + 4, rise(r) - 0.19],
            [r, v, rise(r) - 0.19],
            tar,
          );
        }
      if (span)
        frame.quad([u, v, 41], [u, v + 4, 41], [u + 4, v + 4, 41], [u + 4, v, 41], v % 12 ? tar : oak);
    }
    for (const side of [-1, 1]) {
      const a = u,
        b = u + 4,
        v = side * 31.02;
      const lowerA = underside(a),
        lowerB = underside(b);
      frame.quad([a, v, rise(a)], [b, v, rise(b)], [b, v, lowerB], [a, v, lowerA], u % 24 ? oak : tar);
      const h = (x: number) => Math.max(0, rise(x) - 1.25);
      const edge = side * 32;
      frame.quad(
        [a, edge, rise(a)],
        [b, edge, rise(b)],
        [b, edge, h(b)],
        [a, edge, h(a)],
        u % 16 ? oak : tar,
      );
      frame.quad([a, edge, h(a)], [b, edge, h(b)], [b, v, h(b)], [a, v, h(a)], tar);
      if (!span)
        frame.quad([a, v, lowerA], [b, v, lowerB], [b, 26 * side, lowerB], [a, 26 * side, lowerA], tar);
    }
  }
  for (const sign of [-1, 1]) {
    // Vertical planks on the abutment line. The top rebate catches the
    // horizontal beams, leaving the underside exactly at H=41.
    for (let v = -32; v < 32; v += 4) {
      frame.quad(
        [48 * sign, v, 41],
        [48 * sign, v + 4, 41],
        [48 * sign, v + 4, 46 - shoulder],
        [48 * sign, v, 46 - shoulder],
        tar,
      );
      if (v >= 28 || v < -28) continue;
      const post: V[] = [
        [48.44 * sign, v, 0],
        [48 * sign, v + 0.2, 0],
        [48 * sign, v + 3.8, 0],
        [48.44 * sign, v + 4, 0],
      ];
      web(
        frame,
        post,
        post.map((p) => offset(p, [0, 0, 41.25])),
        v % 12 ? oak : tar,
        false,
      );
    }
    frame.quad(
      [48.44 * sign, -27, 0],
      [48.44 * sign, 27, 0],
      [48.44 * sign, 27, 41],
      [48.44 * sign, -27, 41],
      pitch,
    );
    frame.quad(
      [48 * sign, -27.19, 0],
      [48 * sign, 27.19, 0],
      [144 * sign, 27.19, 0],
      [144 * sign, -27.19, 0],
      tar,
    );
  }
}

/** Lapstrake planks on the two ramps. Each course ends against the
 * actual circular section of the scuppers. The forward and reverse
 * mouths connect across the entire hull. */
function abutment(s: SiteTool, sign: number, side: number) {
  const stock = [tar, clinker, oak, wale, pitch, clinker, oak, tar];
  const course = (46 - shoulder) / stock.length;
  const end = (z: number) => 136 - z / slope;
  for (let i = 0; i < stock.length; i++) {
    const low = i * course,
      high = low + course;
    const rows = [low, low + 0.23, high - 0.2, high];
    if (sign < 0)
      for (const [, h] of drains)
        for (let j = 0; j <= 12; j++) {
          const z = h + bore * Math.cos((j * Math.PI) / 12);
          if (low < z && z < high) rows.push(z);
        }
    rows.sort((a, b) => a - b);
    const plank = (x: number, h: number): V => {
      // Both lips return to the same rebate, including along each pipe cut.
      const lap = Math.max(0, Math.min(0.23, h - low, high - h));
      return [sign * x, side * (27.19 + lap * (2.3 - (0.82 * (h - low)) / course)), h];
    };
    for (let j = 1; j < rows.length; j++) {
      const a = rows[j - 1]!,
        b = rows[j]!;
      const pipe = sign < 0 ? drains.find(([, h]) => Math.abs(h - (a + b) / 2) < bore) : undefined;
      const p = j === 1 || j === rows.length - 1 ? pitch : stock[i]!;
      if (pipe) {
        const [x, h] = pipe;
        const width = (z: number) => Math.sqrt(Math.max(0, bore ** 2 - (z - h) ** 2));
        s.quad(plank(48, a), plank(x - width(a), a), plank(x - width(b), b), plank(48, b), p);
        s.quad(plank(x + width(a), a), plank(end(a), a), plank(end(b), b), plank(x + width(b), b), p);
      } else s.quad(plank(48, a), plank(end(a), a), plank(end(b), b), plank(48, b), p);
    }
    // Irregular scarf joints and the square heads of the spikes.
    for (let x = 63 + ((i * 11) % 23); x < end(high) - 2; x += 33) {
      if (sign < 0 && drains.some(([u, h]) => Math.abs(x - u) < 6 && Math.abs(low + 2 - h) < 8)) continue;
      s.beam(
        [sign * x, 27.62 * side, low + 0.28],
        [sign * (x + 0.83), 27.52 * side, high - 0.2],
        0.24,
        0.24,
        pitch,
      );
      for (const delta of [-0.46, 1.27])
        rivet(s, [sign * (x + delta), 27.68 * side, low + 2.55], 0.32, strap);
    }
  }
}

function scuppers(s: SiteTool) {
  for (const [x, h] of drains) {
    s.tube(
      [
        [-x, -28.34, h],
        [-x, 28.34, h],
      ],
      bore,
      iron,
      24,
      false,
    );
    // The downstream end bears the square clamping plate. There is
    // deliberately no such plate around the upstream bronze fitting.
    const rim = (v: number, square: boolean) =>
      Array.from({ length: 24 }, (_, i): V => {
        const a = (tau * i) / 24;
        const r = square ? 5.76 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : bore;
        return [-x + r * Math.cos(a), v, h + r * Math.sin(a)];
      });
    web(s, rim(-27.24, true), rim(-28.47, true), iron);
    web(s, rim(-28.47, true), rim(-28.47, false), strap);
    for (const du of [-4.66, 4.66])
      for (const dh of [-4.66, 4.66]) rivet(s, [-x + du, -28.54, h + dh], 0.59, copper);
    for (const side of [-1, 1]) {
      const v = side > 0 ? 27.51 : -28.42;
      ferrule(s, [-x, v, h], 4.79, bore, 0.98, side, 4);
      s.ring([-x, v + side * 0.09, h], 'v', 4.75, 0.22, patina, 22, 5);
      const tip: V = [-x - 0.46, v + side * 1.13, h - bore - 0.03];
      const drop = Math.min(tip[2] - 0.15, side === 1 ? 4.8 : 8.13);
      s.tube(
        [
          tip,
          offset(tip, [0.14, 0.18 * side, -0.16 * drop]),
          offset(tip, [0.02, 0.19 * side, -0.66 * drop]),
          offset(tip, [0.07, 0.16 * side, -drop]),
        ],
        [0.46, 0.31, 0.152, 0.04],
        tide,
        6,
      );
      for (const d of [-1, 1])
        s.tube(
          [offset(tip, [d * 0.84, 0, 0.09]), offset(tip, [d * 0.9, 0, -0.52 * drop])],
          [0.17, 0.025],
          patina,
          5,
        );
    }
  }
}

function mooring(s: SiteTool, u: number, h: number) {
  s.box([u, 28.36, h + 4.65], [5, 2.17, 5.02], iron, 0.29);
  s.box([u, 29.47, h + 4.65], [4.57, 0.41, 4.56], strap, 0.14);
  for (const x of [-1.58, 1.58]) for (const z of [3.04, 6.23]) rivet(s, [u + x, 29.75, h + z], 0.36);
  s.ring([u, 30.11, h + 4.71], 'u', 1.09, 0.55, iron, 12, 6);
  s.ring([u, 30.47, h], 'v', 4.92, 1.06, strap, 26, 9);
  s.tube(
    line(7, (t) => [u + 4.93 * Math.cos(3.5 + 1.46 * t), 30.49, h + 4.93 * Math.sin(3.5 + 1.46 * t)]),
    1.12,
    iron,
    8,
    false,
  );
  barnacle(s, [u - 2.15, 31.31, h - 4.61], 0.47, [0, 1, 0.13]);
}

/** Twin knees reach back into the abutment rather than into the arch.
 * Their flared feet are cut horizontally at ground level. */
function knees(s: SiteTool, sign: number, side: number) {
  for (const n of [0, 1]) {
    const x = 50.26 + 3.24 * n,
      v = side * (29.36 - 0.31 * n);
    const path = line(12, (t) => [
      sign * (x + 4 * t * (1 - t) * (5.42 - 0.78 * n) + 0.37 * t),
      v,
      1.53 + (40.41 - 2.55 * n) * t,
    ]);
    path.unshift([sign * x, v, 0]);
    const radii = path.map(
      (_, j) => 1.61 - 0.13 * n + 0.51 * Math.exp(-0.47 * j) + 0.24 * Math.sin(0.71 * j + n),
    );
    rib(s, path, radii, [0, side, 0]);
    for (const j of n === 0 ? [4, 12] : [7]) {
      const p = path[j]!;
      barnacle(s, offset(p, [0, 1.38 * side, -0.42]), 1.1, [0.35 * sign, side, 0.72]);
      barnacle(s, offset(p, [0.84 * sign, 1.53 * side, 1]), 0.58, [sign, side, 0.3]);
    }
  }
  for (let k = 0; k < 6; k++) {
    const u = sign * (50.39 + k * 1.76);
    const r = 1.56 + 0.56 * Math.sin(k * 1.44 + side);
    const joint: V = [u, side * (29.45 + 0.37 * Math.sin(k)), r * 0.66];
    if (k % 2) limpet(s, joint, r, [sign * 0.21, side, 1.55]);
    else barnacle(s, joint, r, [0.43 * sign, 0.42 * side, 1]);
  }
  limpet(s, [sign * 56.51, side * 29.82, 6.21], 2.34, [sign * 0.31, side, 0.39]);
  limpet(s, [sign * 58.04, side * 29.81, 18.74 - side * 2.69], 2.07, [sign * 0.28, side, 0.28]);
  // A cupped limpet hangs from the high-water band.
  oyster(s, [sign * 56.82, 29.97 * side, 11.7 + 2 * side], 3.01, 2.14, 3.71, side > 0 ? 0 : Math.PI);
}

function sailcloth(s: SiteTool, side: number) {
  // Three sections of skin have been stretched back between the
  // rising knees. The smaller back sheet is drawn down by iron toggles.
  const front = side > 0;
  const at = (i: number, t: number): V => {
    const u = front ? [56, 69.25, 86, 105][i]! : [57, 66.1, 86.14, 107.12][i]!;
    const head = [55.26, 77.51, 96.64, 116.2][i]!;
    const v = side * (28.36 + 0.14 * Math.sin(4 * t + i));
    const x = u + t * (head - u) + (front ? (i === 0 ? 3.36 : 1.57) : 0.62) * Math.sin(t * Math.PI);
    const lo = front ? 1.04 : i === 0 ? 10.11 : 4.17;
    return [x, v, lo + (rise(head) - 3.64 - lo) * t];
  };
  for (let i = 0; i < 3; i++) {
    const sheet = (x: number, y: number): V => {
      const a = blend(at(i, y), at(i + 1, y), x);
      const k = 4 * x * (1 - x);
      a[1] += k * side * (0.53 + 1.29 * Math.sin(4 * y) + 0.31 * Math.sin(14 * x + 11 * y + i));
      a[2] +=
        k *
        ((front ? 6.44 - i * 0.87 : 2.86) * (1 - y) ** 2 - 2.08 * y ** 3 + 0.51 * Math.sin(8 * x + 4 * y));
      return a;
    };
    const tears: [number, number][][] = [
      [
        [1, 2],
        [2, 1],
        [3, 4],
        [6, 5],
        [6, 1],
      ],
      [
        [2, 1],
        [4, 2],
        [5, 3],
        [6, 5],
        [7, 2],
      ],
      [
        [1, 4],
        [4, 1],
        [6, 2],
      ],
    ];
    sail(
      s,
      9,
      8,
      sheet,
      front
        ? tears[i]!
        : [
            [4, 2],
            [7, 1],
          ],
      0.17,
      true,
    );
    for (const q of [0.14, 0.81]) {
      const end = 0.37 + 0.15 * Math.sin(i);
      s.tube(
        line(10, (t) => sheet(t, q * (1 - t) + end * t + 0.09 * Math.sin(Math.PI * t))),
        0.11,
        vein,
        4,
      );
    }
    if (front)
      for (const q of [0.15, 0.36, 0.57]) {
        s.tube(
          line(8, (t) => sheet(q + (1 - q) * t, 0.1 + 0.36 * t * t)),
          [0.047, 0.08, 0.11, 0.15, 0.11, 0.088, 0.09, 0.12, 0.19],
          vein,
          4,
        );
      }
    for (const x of [0.25, 0.56, 0.76]) {
      const p = sheet(x, 0);
      s.tube(
        [p, offset(p, [0.24, 0.1 * side, -1.12]), offset(p, [0.12, 0.08 * side, -2.39])],
        [0.13, 0.081, 0.019],
        vein,
        4,
      );
    }
  }
  for (let i = 1; i <= 3; i++) {
    const path = line(10, (t) => at(i, t));
    if (front) {
      const r = path.map((_, j) => 1.89 - 0.063 * j - 0.11 * i);
      path.unshift([path[0]![0], path[0]![1], 0]);
      r.unshift(1.86);
      rib(s, path, r, [0, 1, 0]);
    } else {
      const [x] = path[0]!;
      s.tube(path, 1.09, tar, 7);
      s.tube(
        path.map((p) => offset(p, [0, -1.08, 0])),
        0.62,
        strap,
        6,
      );
      s.box([x, -28.21, 2.79], [5.22, 1.74, 4.98], iron, 0.27);
      for (const dx of [-1.61, 1.61]) rivet(s, [x + dx, -29.22, 2.46], 0.44, copper);
      s.ring([x, -29.67, 4.04], 'v', 1.22, 0.46, strap, 12, 6);
      s.ring([x, -29.89, 2.42], 'u', 0.94, 0.44, iron, 10, 6);
    }
  }

  if (!front) return;
  // A frayed corner of sail has been caught by the forward shrouds.
  const flag = (t: number, q: number): V => {
    const a: V = [71.79, side * 26.81, rise(72) + 6.48];
    const b: V = [96, side * 27.47, rise(96) + 1.27];
    const x = 103.9;
    const c: V = [x, side * 29.41, rise(x) + 18.76];
    const p = blend(a, blend(b, c, q), 0.018 + 0.982 * t);
    p[1] += side * Math.sin(t * Math.PI) * (0.87 + 0.33 * Math.cos(q * 19));
    p[2] -= Math.sin(t * Math.PI) * (2.71 + q * 2.24);
    p[0] -= 10.57 * q * (1 - q) * t;
    return p;
  };
  sail(
    s,
    10,
    6,
    flag,
    [
      [3, 4],
      [6, 1],
      [8, 3],
      [7, 5],
    ],
    0.14,
  );
  const tip = flag(1, 1);
  for (let i = 0; i < 3; i++) {
    const p = offset(tip, [-i * 0.54, 0, -i * 0.27]);
    s.tube([p, offset(p, [0.05, 0, -1.49 - i * 0.61])], [0.08, 0.013], vein, 4);
  }
}

function bollard(s: SiteTool, u: number, v: number) {
  const h = rise(u);
  const points = [-1.4, 0.66, 1.24, 1.46, 8.82, 9.21, 9.62, 10.78, 11.04].map((z): V => [u, v, h + z]);
  s.tube(points, [2.06, 2.14, 1.89, 1.53, 1.43, 1.68, 2.17, 2.1, 1.88], tar, 8);
  s.tube(
    [
      [u, v, h + 9.71],
      [u, v, h + 10.62],
    ],
    2.18,
    iron,
    8,
    false,
  );
  seize(s, [u, v, h + 7.82], 1.59, 0.38, 2);
}

function rails(s: SiteTool, side: number) {
  const v = side * 26.98;
  const stations = [-141, -120, -96, -72, -48, -24, 0, 24, 48, 72, 96, 120, 141];
  for (let i = 0; i < stations.length; i++) {
    const u = stations[i]!;
    bollard(s, u, v);
    if (!i) continue;
    const a = stations[i - 1]!;
    const droop = 2.68 + 0.51 * Math.cos(i * 2.42 + side);
    const swag = line(20, (t) => {
      const x = a + (u - a) * t;
      return [x, v + side * (0.51 + 0.17 * Math.sin(t * Math.PI)), rise(x) + 7.8 - droop * 4 * t * (1 - t)];
    });
    cable(s, swag, 0.63, [0, 1, 0], 6.29);
  }
  // A scallop caught in the central lashing.
  oyster(s, [0.23, side * 28.61, 54.3], 3.29, 2.27, 3.02, side > 0 ? 0 : Math.PI);
  for (let u = -136; u < 136; u += 8) {
    const edge = side * 30.04;
    const edgeBoard = (x: number): V[] => [
      [x, edge - side * 1.61, rise(x) - 0.08],
      [x, edge - side * 1.61, rise(x) + 0.37],
      [x, edge - side * 1.42, rise(x) + 0.55],
      [x, edge + side * 1.42, rise(x) + 0.55],
      [x, edge + side * 1.67, rise(x) + 0.3],
      [x, edge + side * 1.67, rise(x) - 0.08],
    ];
    const first = edgeBoard(u + 0.08),
      last = edgeBoard(u + 7.92);
    web(s, first, last, u % 24 ? oak : tar, false);
    for (const end of [first, last]) {
      s.quad(end[0]!, end[1]!, end[4]!, end[5]!, tar);
      s.quad(end[1]!, end[2]!, end[3]!, end[4]!, tar);
    }
    s.oval([u + 1.16, edge, rise(u + 1.16) + 0.56], [0.38, 0.38, 0.14], copper, 6, 3);
  }
  for (let u = -48; u < 48; u += 12) {
    s.box([u + 6, side * 31.29, 43.36], [11.94, 0.87, 2.43], tar, 0.145);
    rivet(s, [u + 6, side * 31.68, 43.4], 0.48, brass);
  }
}

export function bridge(frame: SiteTool, deck: SiteTool) {
  walkway(frame, deck);
  scuppers(frame);
  mooring(frame, -109, 7.42);
  mooring(frame, -63.74, 23.54);
  for (const side of [-1, 1]) {
    for (const sign of [-1, 1]) {
      abutment(frame, sign, side);
      knees(frame, sign, side);
    }
    // The drainage bank stays wet even above the tide. Broken shell
    // shelves also settle in the cracks between the outer ribs.
    for (const [x, h, l] of [
      [-126, 2.18, 12],
      [-96, 10.43, 6.84],
      [-88, 15.76, 9.62],
      [-75, 2.16, 13],
      [109, 2.13, 13],
      [62, 2.34, 7.82],
    ] as V[]) {
      salts(frame, [x, 27.72 * side, h], [x + l, 27.72 * side, h + 0.04], 1.17, side);
      const anchor = x + l * (0.45 + 0.29 * Math.sin(x * 0.7 + side));
      limpet(frame, [anchor, 28.02 * side, h], 1.39 + 0.33 * Math.sin(x), [0.25, side, 0.53]);
      barnacle(frame, [anchor + 1.28, 28.24 * side, h - 0.64], 0.88, [0.37, side, 0.73]);
    }
    sailcloth(frame, side);
    rails(frame, side);
  }
}
