import type { SiteTool, V, P } from '../../../../../src/systems/crystal/sites/design';
import {
  barnacle,
  brass,
  cable,
  clinker,
  copper,
  flesh,
  heartwood,
  hemp,
  iron,
  line,
  oak,
  oyster,
  patina,
  rib,
  rivet,
  salts,
  seize,
  strap,
  tar,
  tau,
  tow,
  vein,
  wale,
  web,
  wine,
} from '../../../../../src/systems/crystal/sites/soundings/shipyard';

// Tapered pieces of oiled hide sewn around a short neck. The pear profile
// is fuller below the waist. Six pairs of cords pull each lobe inward.
function skinFloat(s: SiteTool, x: number, j: number) {
  const profile = [
    [3.19, 0.8],
    [3.37, 1.79],
    [3.84, 2.52],
    [4.57, 3.08],
    [5.69, 3.34],
    [6.96, 3.38],
    [8.14, 3.07],
    [9.17, 2.62],
    [10.13, 2.09],
    [11.13, 1.36],
    [11.87, 0.73],
    [12.41, 0.52],
  ] as const;
  const phase = j * 0.53;
  function point(t: number, a: number, lift = 0): V {
    const n = Math.max(0, Math.min(profile.length - 2, Math.floor(t)));
    const [ha, ra] = profile[n]!,
      [hb, rb] = profile[n + 1]!;
    const h = ha + (hb - ha) * (t - n);
    const d = ra + (rb - ra) * (t - n);
    const angle = a + phase + 0.083 * Math.sin(0.73 * t);
    const radius = d * (1 - 0.049 * Math.cos(a * 6)) + 0.039 * Math.sin(7.2 * angle + 2.21 * t) + lift;
    return [
      x + radius * Math.cos(angle) + (0.33 * Math.sin(j * 4) * (h - 4)) / 9,
      0.25 * j + radius * Math.sin(angle),
      h + 0.058 * Math.sin(a * 4 + t),
    ];
  }
  const colors: P[] = [
    wine,
    ['membrane', 0x803939],
    wine,
    ['membrane', 0x863e40],
    wine,
    ['membrane', 0x904546],
  ];
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    const edge = (t: number) => line(5, (q) => point(t, a + (q * tau) / 6));
    for (let n = 0; n < profile.length - 1; n++)
      web(s, edge(n), edge(n + 1), n === 0 ? vein : colors[(i + j) % 6]!, false);
    s.tube(
      line(15, (t) => point(11 * t, a, 0.03)),
      0.065,
      vein,
      4,
    );
    for (let k = 0; k < 6; k++)
      s.tube(
        [point(3.6 + k * 0.88, a - 0.038, 0.07), point(3.7 + k * 0.88, a + 0.056, 0.089)],
        0.039,
        flesh,
        4,
      );
    // Opposing diagonals cross at the same nodes. One cord runs over and
    // under the other. Knots sit at the junctions on the loaded shoulder.
    for (const turn of [-1, 1]) {
      s.tube(
        line(28, (q) =>
          point(0.36 + q * 9.98, a + turn * 1.58 * q, 0.169 + 0.053 * turn * Math.cos(q * 3 * Math.PI)),
        ),
        0.113,
        turn < 0 ? hemp : tow,
        5,
      );
    }
    for (const r of [1, 2])
      s.oval(point(0.36 + (r * 9.98) / 3, a + (r * tau) / 12, 0.16), [0.207, 0.215, 0.242], hemp, 6, 3);
  }
  const cx = x + 0.33 * Math.sin(j * 4);
  const v = 0.25 * j;
  s.tube(
    [
      [cx, v, 11.8],
      [cx, v, 12.48],
    ],
    0.517,
    vein,
    9,
  );
  seize(s, [cx, v, 12.1], 0.64, 0.126);
  s.ring([cx, v, 12.95], 'v', 0.58, 0.21, tow, 13, 6);
  s.tube(
    [
      [cx, v - 0.45, 12.88],
      [cx, v + 0.41, 12.88],
    ],
    0.19,
    strap,
    6,
  );
  // The net tails return underneath the rail, not across the pickup face.
  for (const k of [-1, 1]) {
    const low: V = [cx + 1.81 * k, -6.13, 3.48];
    const tie: V = [cx + 0.89 * k, -6.35, 8.12];
    s.tube(
      [low, tie, [cx + 0.65 * k, -4.3, 8.38], point(6.1, -Math.PI / 2 - phase + k * 0.57, 0.19)],
      0.153,
      tow,
      5,
    );
  }
}

// The line spool is hollow between its cheek plates. Each cheek has
// cut-through spokes, a turned lip, a bearing and a raised row of rivets.
function spool(frame: SiteTool, load: SiteTool) {
  const hub = (x: number): V => [x, 0, 8.91];
  const radial = (x: number, a: number, r: number): V => [x, r * Math.cos(a), 8.91 + r * Math.sin(a)];
  frame.tube([hub(-22.31), hub(-3.07)], 0.66, iron, 14);
  for (const k of [-1, 1]) {
    const x = -11 + 7.34 * k;
    for (const side of [-1, 1]) {
      frame.beam([x, side * 3.64, 3.07], hub(x), 1.01, 1.36, patina, 0.19);
      frame.tube(
        [
          [x, side * 3.64, 3.17],
          [x, side * 3.39, 3.65],
        ],
        0.97,
        strap,
        8,
      );
      rivet(frame, [x, side * 3.41, 3.54], 0.27, brass);
    }
    frame.tube([hub(x - 0.64), hub(x + 0.64)], 1.31, copper, 14);
    frame.ring(hub(x + 0.59 * k), 'u', 0.85, 0.17, brass, 14, 5);
    const u = -11 + 6.14 * k;
    load.ring(hub(u), 'u', 4.95, 0.36, copper, 36, 7);
    load.ring(hub(u + 0.19 * k), 'u', 5.18, 0.143, brass, 36, 5);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      load.tube([radial(u, a, 0.69), radial(u, a, 2.48), radial(u, a, 4.95)], [0.47, 0.25, 0.43], patina, 7);
      load.oval(radial(u + 0.34 * k, a, 4.78), [0.146, 0.2, 0.2], brass, 6, 3);
    }
    load.tube([hub(u - 0.39), hub(u + 0.39)], 1.33, strap, 12);
  }
  load.tube([hub(-16.84), hub(-5.16)], 3.73, tar, 24);
  // One unbroken eleven-turn line. The live end falls into the forward
  // hawse and is made fast to the starboard rib.
  const plies = line(11 * 56, (t) =>
    radial(-16.34 + 10.68 * t, 0.47 + tau * 11 * t, 4.16 + 0.062 * Math.sin(t * 43)),
  );
  cable(load, plies, 0.57, [1, 0, 0], 3.2);
  const end = plies[plies.length - 1]!;
  cable(
    load,
    [
      end,
      [-5.51, 4.35, 9.14],
      [-5.18, 4.86, 7.68],
      [-4.53, 5.31, 6.06],
      [-3.97, 6.02, 5.13],
      [-3.48, 7.31, 4.89],
      [-2.78, 7.45, 4.9],
      ...line(24, (t) => [
        -2.31 + 23.75 * t,
        7.41 - 1.36 * t * t,
        4.92 + 0.52 * t - 0.24 * Math.sin(Math.PI * t),
      ]),
    ],
    0.33,
    [0, 1, 0],
    4.9,
  );
}

function hook(s: SiteTool, k: number, side: number) {
  const arm: V[] = [
    [21.8, 5.62, 0.16],
    [21.8, 5.62, 1.79],
    [21.33, 5.63, 4.36],
    [21.72, 5.81, 6.58],
    [22.17, 5.64, 8.79],
    [22.03, 5.47, 10.73],
    [21.43, 5.16, 12.62],
    [20.63, 4.46, 13.89],
    [19.57, 3.57, 14.89],
    [18.62, 2.95, 15.13],
    [17.61, 2.45, 14.83],
    [16.65, 2.09, 13.82],
  ];
  const axis = arm.map(([u, v, h]): V => [k * u, side * v, h]);
  rib(s, axis, [1.99, 1.86, 1.76, 1.71, 1.64, 1.54, 1.45, 1.28, 1.09, 0.81, 0.55, 0.16], [0, side, 0]);
  s.tube(
    [
      [21.54 * k, 5.67 * side, 4.49],
      [21.71 * k, 5.76 * side, 5.93],
    ],
    1.95,
    patina,
    14,
  );
  for (const h of [4.61, 5.86]) s.ring([21.65 * k, 5.69 * side, h], 'h', 1.91, 0.158, copper, 14, 5);
  for (const x of [-1, 1]) rivet(s, [21.56 * k + x, 7.39 * side, 5.31], 0.208, brass);
  for (let j = 0; j < 4; j++) {
    const a = 0.12 + j * 0.41;
    barnacle(
      s,
      [k * (21.61 + 1.57 * Math.sin(a)), side * (5.61 + 1.51 * Math.cos(a)), 0.8 + ((j * 1.83) % 2.66)],
      0.46,
      [0.43 * k, 0.91 * side, 0.54],
    );
  }
  oyster(s, [20.79 * k, 6.74 * side, 0.2], 1.78, 1.08, -0.5 * k, side < 0 ? Math.PI : 0.09);
}

export function supply(frame: SiteTool, load: SiteTool) {
  for (let i = 0; i < 6; i++)
    frame.box([0, -5.15 + 2.06 * i, 2.1], [43.84, 2.07, 2.21], i % 2 ? tar : oak, 0.14);
  for (const k of [-1, 1]) {
    frame.box([k * 21.87, 0, 1.62], [4.26, 13.58, 3.24], clinker, 0.37);
    frame.box([k * 22.02, 0, 2.86], [3.96, 13.15, 0.77], strap, 0.17);
    for (const side of [-1, 1]) hook(frame, k, side);
    frame.box([0, 6.45 * k, 2.35], [42.58, 1.21, 2.93], k < 0 ? wale : clinker, 0.16);
    frame.box([0, 6.43 * k, 3.7], [42.43, 1.31, 0.38], heartwood, 0.07);
    for (const u of [-19.4, -13.96, -5.77, 5.06, 18.91]) {
      frame.box([u, 6.47 * k, 2.33], [1.14, 1.47, 3.22], patina, 0.14);
      for (const h of [1.47, 3.16]) rivet(frame, [u, 7.23 * k, h], 0.21, brass);
    }
    salts(frame, [12.5, 7.06 * k, 2.49], [17.98, 7.06 * k, 2.21], 0.77, k);
    for (const x of [-18, -16.61, 15.42])
      oyster(frame, [x, 7.04 * k, 0.72], 1.34, 0.72, 0.4, k < 0 ? Math.PI : 0);
  }
  frame.box([8.2, -6.31, 8.06], [24.24, 0.97, 0.94], patina, 0.23);
  for (const u of [-3.66, 19.4]) frame.box([u, -6.31, 5.89], [1.01, 1.09, 5.22], iron, 0.16);
  const fairlead: V[] = [
    [-5.78, 7.16, 2.79],
    [-5.78, 7.16, 4.54],
    [-5.52, 7.16, 5.46],
    [-4.92, 7.16, 5.84],
    [-1.93, 7.16, 5.84],
    [-1.26, 7.16, 5.48],
    [-1, 7.16, 4.55],
    [-1, 7.16, 2.79],
  ];
  frame.tube(fairlead, 0.35, copper, 8);
  for (const u of [-5.78, -1]) rivet(frame, [u, 7.45, 2.78], 0.41, brass);
  for (let i = 0; i < 3; i++) skinFloat(load, 0.7 + 7.6 * i, i);
  spool(frame, load);
}
