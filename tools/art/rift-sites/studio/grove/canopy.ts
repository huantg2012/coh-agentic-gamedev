import type { P, Room, SiteTool, V } from '../design';
import { add, blade, heart, noise, rosette, split, vein, vine, wet } from './fibres';
import { black, iron, oak, rust, tar, timber } from './waterworks';

const slates: P[] = [
  ['slate', 0x44515a],
  ['slate', 0x2c3a42],
  ['slate', 0x4b5051],
  ['slate', 0x38444c],
  ['slate', 0x5e5f5b],
];
const lap: P = ['slate', 0x282e30];
const ear: P = ['slate', 0x707579];

export function canopy(s: SiteTool, room: Room) {
  const R = room.roofLength / 2,
    F = room.depth / 2,
    H = room.height;
  const ridge = -0.31 * F;
  const eave = (u: number) => 3.52 + 0.47 * Math.sin(u * 0.12) + 0.00134 * Math.max(0, u) ** 2;
  const profile = (u: number) => 14.9 + 19.76 * ((u + R) / (2 * R)) ** 5 - 4.95 * Math.min(0, u / R) ** 2;
  const height = (u: number, v: number) => {
    const k = 1 - (v < ridge ? (ridge - v) / (F + ridge) : (v - ridge) / (F - ridge));
    return H + eave(u) + (profile(u) - eave(u)) * (k * 0.82 + 0.18 * k * k);
  };
  const at = (u: number, v: number, bias = 0): V => [u, v, height(u, v) + bias];
  // The bearing and the upper shingled shell are distinct. Cross members
  // and the underside of the planking remain readable from eye height.
  const bays = Math.ceil(R / 6);
  for (let j = 0; j < 2 * bays; j++) {
    const u = -R + ((j + 0.5) * R) / bays;
    s.box([u, 0, H + 2.02], [R / bays - 0.046, F * 2 - 0.45, 1.27], j % 3 === 0 ? timber : tar, 0.084);
    for (const t of [-1, 1]) {
      s.box([u, t * (F - 1.65), H + 1.57], [1.75, 3.09, 2.74], j % 4 === 0 ? oak : timber, 0.154);
      s.tube(
        [
          [u, t * (F - 0.2), H + 1.34],
          [u, t * (F - 0.026), H + 1.34],
        ],
        0.22,
        rust,
        6,
      );
    }
  }
  for (let j = 0; j <= bays; j++) {
    const u = (R - 1.81) * ((2 * j) / bays - 1);
    s.box([u, 0, H + 0.814], [3.52, 2 * F - 0.55, 1.603], j % 2 ? oak : timber, 0.186);
    for (const v of [F - 11, -F + 11]) {
      s.box([u, v, H + 1.51], [3.59, 1.49, 2.94], black, 0.057);
      s.tube(
        [
          [u, v, H + 0.23],
          [u, v, H + 0.006],
        ],
        0.49,
        iron,
        6,
      );
    }
  }
  for (const t of [-1, 1]) {
    const v = t * (F - 3.38);
    s.box([0, v, H + 1.43], [R * 2 - 0.6, 3.29, 2.86], timber, 0.16);
    const x = t * (R - 1.75);
    // End rafters carry a high ridge offset into the back half.
    s.beam([x, ridge, H + 1.44], at(x, ridge, -0.77), 2.6, 2.1, oak, 0.18);
    for (const j of [-1, 1]) {
      const tip = at(x, j * (F - 1.26), -0.11);
      s.beam(tip, at(x, ridge, -0.26), 2.37, 2.37, timber, 0.18);
      s.beam([x, ridge, H + 2.18], at(x, ridge + (j * F - ridge) * 0.59, -0.62), 1.7, 1.86, timber, 0.18);
      for (const k of [0.26, 0.68]) {
        const y = ridge + (j * (F - 1.26) - ridge) * k;
        s.beam([x, y, H + 1.6], at(x, y, -0.6), 1.66, 1.42, oak, 0.127);
        s.tube(
          [
            [x, y, H + 1.72],
            [x + t * 1.63, y, H + 1.72],
          ],
          0.382,
          iron,
          7,
        );
      }
    }
  }
  // Split, overlapping courses. Each stone has a chipped corner and a
  // dark returned lip. The shell below keeps the opened joints watertight.
  for (const sign of [-1, 1]) {
    const run = sign * F - ridge;
    const rows = Math.round(Math.abs(run) / 5.36);
    const cols = Math.ceil((R * 2) / 6.52);
    for (let j = 0; j < rows; j++) {
      const far = ridge + (run * j) / rows,
        near = ridge + (run * (j + 1)) / rows;
      for (let i = 0; i < cols; i++) {
        const x = -R + (2 * R * i) / cols,
          x1 = -R + (2 * R * (i + 1)) / cols;
        s.quad(at(x, far), at(x1, far), at(x1, near), at(x, near), lap);
        if (j === rows - 1) s.quad([x, near, H + 1.71], [x1, near, H + 1.71], at(x1, near), at(x, near), tar);
      }
      const half = (j % 2) * 0.5;
      for (let i = 0; i < cols + half; i++) {
        const seed = i * 31.18 + j * 6.5 + sign * 1.59;
        const a = Math.max(-R, -R + (2 * R * (i - half)) / cols) + 0.054;
        const b = Math.min(R, -R + (2 * R * (i + 1 - half)) / cols) - 0.054;
        const notch = 0.17 + noise(seed) * 0.89;
        const edge =
          j === rows - 1
            ? near - sign * noise(seed + 54) * 0.67
            : near + sign * (0.32 + noise(seed + 39) * 0.47);
        const up = 1.04 + noise(seed + 1.47) * 0.61;
        const tile = slates[Math.floor(noise(seed + 12.39) * slates.length)]!;
        const outline = [
          at(a, far, 0.19),
          at(b, far, 0.22),
          at(b, edge - sign * notch, up - 0.077),
          at(b - notch, edge, up),
          at(a + (b - a) * 0.36, edge - sign * noise(seed * 0.37) * 0.44, up + 0.09),
          at(a, edge - sign * 0.16, up),
        ];
        const centre = at((a + b) * 0.5, (far + edge) * 0.5, 0.64 * up);
        for (let m = 0; m < outline.length; m++) {
          const p = outline[m]!,
            q = outline[(m + 1) % outline.length]!;
          s.tri(p, q, centre, tile);
          if (m === 0) continue;
          const down: V = [0, 0, -0.92];
          s.quad(p, q, add(q, down), add(p, down), m === 2 ? ear : lap);
          if (m === 3 && noise(seed + 28) > 0.68) {
            const chipped = add(q, [0.8, 0, 0.028]);
            s.tri(p, chipped, add(q, [0.46, -sign * 0.39, 0.081]), ear);
          }
        }
      }
    }
  }
  // The long lode is pulled towards the blind wall. Its narrow point
  // projects above the returning eave; smaller blades poke through the slate.
  const apex: V = [R - 0.21, ridge, 95.93];
  blade(s, at(-R * 0.05, ridge, 1.63), apex, 3.45, 3.11, 1.4, [0, 0, 1]);
  blade(s, at(R * 0.13, ridge + 7, 0.66), [R - 0.58, ridge + 3.9, 92.02], 3.12, 2.41, 4.1, [0, 0, 1]);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const u0 = R * (0.09 + j * 0.075),
        u1 = R * (0.09 + (j + 1) * 0.075);
      const x0 = u0 / R,
        x1 = u1 / R;
      const edge = (u: number, t: number): V => [
        u,
        ridge + side * (1.6 - 1.24 * t),
        H + 17.23 + 20.82 * t ** 1.38,
      ];
      const low = (u: number, t: number) => at(u, ridge + side * (3.21 - 1.1 * t), 0.51);
      s.quad(low(u0, x0), edge(u0, x0), edge(u1, x1), low(u1, x1), j % 4 === 0 ? lap : slates[1]!);
    }
  }
  for (let j = 0; j < 8; j++) {
    const v = ridge + 4 + j * 2.72,
      u = R * 0.21 + j * 1.58;
    const tip = at(R - 0.84, v - 2.14, 3.01 + noise(j) * 3.47);
    blade(s, at(u, v + 2.4, 1.07), tip, 1.97, 1.24, j * 1.67, [0, 0, 1]);
  }
  for (let i = -1; i < 2; i++)
    vine(
      s,
      [
        at(-R + 1.6, ridge + 2.2 * i, 0.87),
        at(-R * 0.48, ridge + 3.77 * i, 1.65),
        at(-R * 0.05, ridge + 2.79 * i, 1.57),
        at(R * 0.51, ridge + 2.41 * i, 1.55),
        at(R * 0.87, ridge + 0.72 * i, 1.98),
        [R - 1.12, ridge + i, 94.68],
      ],
      1.51,
      0.22,
      1.23,
      3.77 * i,
      3,
      i === 0 ? wet : heart,
      4,
    );
  const attach = -room.length / 2 + 6;
  for (const side of [-1, 1]) {
    const line: V[] = [
      [attach, F * side - 4.72 * side, H + 2.85],
      at(attach - 3.09, side * (F - 8.25), 1.34),
      at(attach - 3.42, side * (F - 16.78), 2.41),
      at(-R * 0.74, side * 0.52 * F, 2.07),
      at(-R * 0.51, side * 0.21 * F, 2.18),
      at(-0.149 * R, ridge + side * 5.94, 1.93),
      at(0.29 * R, ridge + side * 1.45, 2.21),
      at(0.74 * R, ridge, 2.34),
    ];
    vine(s, line, 3.06, 0.78, 1.85, side * 4.92, 5, heart, 4);
    vine(
      s,
      line.map(([u, v, z], i) => [
        u + 2.31 * Math.sin(0.76 * i),
        v + 1.62 * side * Math.sin(i * 1.48),
        z + 1.73,
      ]),
      1.43,
      0.38,
      2.36,
      side * 1.04,
      3,
      vein,
    );
    vine(
      s,
      [
        at(attach - 1, side * (F - 4.62), 1.76),
        at(-R * 0.58, side * (F - 4.13), 1.91),
        at(-R * 0.26, side * (F - 9.14), 1.96),
        at(R * 0.18, side * F * 0.45, 1.64),
        at(R * 0.66, ridge + 2, 1.36),
      ],
      1.54,
      0.24,
      0.83,
      side,
      3,
      split,
      4,
    );
    for (let j = 0; j < 11; j++) {
      const u = j < 6 ? attach - 2.21 + noise(j) * 14 : -R + 5 + noise(j + 47) * (2 * R - 10);
      const v = side * (F - 3.24 - (j % 3) * 3.61);
      rosette(s, at(u, v, 1.76), 1.23 + noise(u) * 0.78, j + side * 1.26, side, 2.56);
    }
    // Torn mats trail from the wet drip edge, outside the central lane.
    for (let j = 0; j < 7; j++) {
      const u = j < 4 ? attach + 2.24 * j : -R * 0.62 + 1.22 * R * noise(j);
      const v = side * (F - 1.89);
      rosette(s, at(u, v, 1.68), 1.39, 1.72 * j, side, 6.19 + noise(u * 6) * 4.84);
    }
    for (let j = 0; j < 7; j++) {
      const u = -R * 0.77 + j * 0.214 * R;
      const v = ridge + side * (8.15 + noise(j * 2) * 16.37);
      const ps: V[] = [];
      for (let k = 0; k < 6; k++)
        ps.push(at(u + 2.61 * k, v + Math.sin(k * 0.86 + j * 1.11) * 1.43, 1.06 + noise(j + k) * 0.71));
      s.tube(ps, [0.82, 0.74, 0.51, 0.71, 0.32, 0.1], j % 2 ? wet : split, 6);
    }
  }
}
