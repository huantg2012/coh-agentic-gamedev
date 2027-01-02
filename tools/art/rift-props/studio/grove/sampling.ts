import type { P, SiteTool, V } from '../../../../../src/systems/crystal/sites/design';
import { blade, noise, spline, tau } from '../../../../../src/systems/crystal/sites/grove/fibres';
import {
  bronze,
  ivory,
  oak,
  oxide,
  timber,
  worn,
} from '../../../../../src/systems/crystal/sites/grove/waterworks';

const seal: P = ['cloth', 0x613a2b],
  wax: P = ['cloth', 0x45271d],
  cord: P = ['rope', 0xab895e];
const willow: P[] = [
  ['bark', 0x96633f],
  ['bark', 0x74482d],
  ['bark', 0xb68a5c],
  ['bark', 0x845535],
];
const hoop: P = ['bronze', 0xad7b45];
const dark: P = ['bark', 0x41281e];

// Two straight runs, joined by bent end hoops. The same distance parameter
// places uprights, weft and ferrules so that the plait really changes sides.
const knots = 56;
function outline(j: number, r: number, h: number): V {
  const k = ((j % knots) + knots) % knots;
  if (k < 16) return [-16 + 2 * k, r, h];
  if (k < 28) {
    const a = ((k - 16) * tau) / 24;
    return [16 + r * Math.sin(a), r * Math.cos(a), h];
  }
  if (k < 44) return [16 - 2 * (k - 28), -r, h];
  const a = ((k - 44) * tau) / 24;
  return [-16 - r * Math.sin(a), -r * Math.cos(a), h];
}

function bed(s: SiteTool) {
  // Wattle turns in at the foot under the weight of the sample pots.
  const flare = (h: number) => 7.03 - 1.27 * Math.exp(-h * 0.57) + h * 0.023;
  for (let i = 0; i < 5; i++) {
    const v = (i - 2) * 2.2;
    s.box([0, v, 0.57], [44.26 - 0.29 * v * v, 2.22, 1.07], i % 2 ? timber : oak, 0.153);
  }
  for (let j = 0; j < knots; j++) {
    const p = (n: number, k: number): V => outline(n, flare(k) - 0.37, k);
    for (const [h, t] of [
      [0.41, 2.65],
      [2.65, 10.32],
    ] as const) {
      s.quad(p(j, h), p(j + 1, h), p(j + 1, t), p(j, t), dark);
    }
  }
  for (let i = 0; i < 14; i++) {
    const path: V[] = [];
    for (let k = 0; k <= knots; k++) {
      const j = k % knots;
      const h = 0.63 + i * 0.694 + 0.064 * Math.sin(j * 1.3 + i);
      path.push(outline(j, flare(h) + 0.21 * Math.cos((j * tau) / 4 + i * Math.PI), h));
    }
    s.tube(path, 0.368, willow[((i % 3) + Number(i % 4 === 1)) % 4]!, 6, false);
  }
  for (let j = 0; j < knots; j += 2) {
    const rib: V[] = [];
    for (let i = 0; i < 15; i++) {
      const h = 0.64 + i * 0.69;
      rib.push(outline(j, flare(h) - 0.23 * Math.cos((j * tau) / 4 + i * Math.PI), h));
    }
    s.tube(rib, 0.249, willow[j % 3]!, 5);
    const path = [
      outline(j, 6.41, 0.21),
      outline(j, 7.29, 1.91),
      outline(j, 7.61, 4.23),
      outline(j, 7.69, 8),
      outline(j, 7.73, 10.68),
    ];
    s.tube(path, 0.266, j % 6 ? dark : seal, 6);
    for (const h of [1.91, 9.47]) {
      const r = h < 3 ? 7.1 : 7.56;
      s.tube([outline(j, r, h), outline(j, r + 0.44, h)], 0.141, worn, 6);
    }
  }
  for (const u of [-6.5, 6.5]) {
    s.box([u, 0, 5.08], [0.48, 13.56, 8.71], timber, 0.12);
    s.tube(
      [
        [u, -6.9, 9.42],
        [u, 6.9, 9.42],
      ],
      0.26,
      willow[1]!,
      8,
    );
  }
}

function rim(s: SiteTool) {
  // A folded strip on the mouth. Front lip, turned top, return and fixings.
  const section: [[number, number], ...[number, number][]] = [
    [6.51, 9.83],
    [6.51, 10.7],
    [6.66, 10.86],
    [7.75, 10.86],
    [7.92, 10.68],
    [7.92, 10.08],
    [7.78, 9.93],
  ];
  for (let j = 0; j < knots; j++) {
    for (let i = 0; i < section.length; i++) {
      const k = (i + 1) % section.length;
      const p = (j: number, i: number) => outline(j, ...section[i]!);
      const finish = i === 1 || i === 3 ? worn : i === 0 ? bronze : hoop;
      s.quad(p(j, i), p(j + 1, i), p(j + 1, k), p(j, k), finish);
    }
    if (j % 2 === 0) s.tube([outline(j, 7.87, 10.38), outline(j, 8, 10.38)], 0.149, worn, 6);
  }
}

function straps(s: SiteTool, f: number) {
  // A broad strap carries the bottom of the basket. Its lifting loop bends
  // in the U,H plane with both legs bedded into the outer binding.
  const arc = (a: number, d: number, v: number): V => [
    f * (21.8 + d * Math.cos(a)),
    v,
    14.86 + (d + 0.57) * Math.sin(a),
  ];
  const strap = (a: number, b: number, v: number, w: number): V[] => [
    arc(a, 1.94, v),
    arc(b, 1.94, w),
    arc(b, 1.41, w),
    arc(a, 1.41, v),
  ];
  for (let j = 0; j < 16; j++) {
    const a = (j * tau) / 32,
      b = ((j + 1) * tau) / 32;
    for (const v of [-0.96, 0.96]) {
      const [p, q, r, t] = strap(a, b, v, v) as [V, V, V, V];
      s.quad(p, q, r, t, timber);
    }
    for (const d of [1.41, 1.94]) {
      s.quad(arc(a, d, -0.96), arc(b, d, -0.96), arc(b, d, 0.96), arc(a, d, 0.96), d > 1.6 ? seal : wax);
      if (j % 2 === 0) for (const v of [-0.74, 0.74]) s.tube([arc(a, d, v), arc(b, d, v)], 0.053, cord, 4);
    }
  }
  s.box([20.12 * f, 0, 12.56], [0.55, 1.93, 4.69], wax, 0.072);
  s.box([23.47 * f, 0, 12.59], [0.55, 1.93, 4.65], seal, 0.071);
  // A saddle below the folded lip joins the inner leg to the outer strap.
  // Four through-pins carry the lifting force into the rim and the keel.
  s.box([21.55 * f, 0, 9.72], [3.72, 2.45, 1.42], timber, 0.16);
  s.box([21.43 * f, 0, 10.56], [3.65, 2.69, 0.64], hoop, 0.085);
  s.beam([20.14 * f, 0, 9.77], [21.54 * f, 0, 0.51], 1.8, 0.52, wax, 0.06);
  s.box([23.62 * f, 0, 7.16], [0.49, 1.86, 6.97], seal, 0.078);
  for (const h of [4.17, 7.63, 9.83, 11.37]) {
    s.tube(
      [
        [23.62 * f, 0, h],
        [24 * f, 0, h],
      ],
      0.237,
      worn,
      8,
    );
  }
  for (const d of [-1, 1]) {
    s.tube(
      [
        [20.11 * f, 1.17 * d, 9.89],
        [20.11 * f, 1.44 * d, 9.89],
      ],
      0.223,
      bronze,
      6,
    );
  }
  s.beam([21.6 * f, 0, 0.28], [23.69 * f, 0, 3.86], 1.86, 0.49, seal, 0.073);
  for (const d of [-1, 1]) {
    const v = d * 4.32;
    s.box([21.88 * f, v, 6.84], [0.96, 1.38, 8.49], seal, 0.159);
    s.box([22.14 * f, v, 8.93], [0.61, 1.95, 1.81], hoop, 0.116);
    s.box([22.49 * f, v, 8.94], [0.16, 1.35, 0.94], wax, 0.05);
    s.tube(
      [
        [22.55 * f, v - 0.55, 8.94],
        [22.55 * f, v + 0.12, 8.94],
      ],
      0.11,
      worn,
      6,
    );
    for (const h of [4.59, 7.16, 10.29])
      s.tube(
        [
          [22.26 * f, v, h],
          [22.55 * f, v, h],
        ],
        0.22,
        worn,
        6,
      );
    s.beam([21.81 * f, v, 2.69], [20.21 * f, v, 0.39], 1.26, 0.52, seal, 0.071);
    s.beam([20.28 * f, v, 0.29], [15 * f, v, 0.29], 1.24, 0.56, wax, 0.076);
  }
}

function sample(s: SiteTool, x: number) {
  const phase = x * 0.041;
  const point = (a: number, r: number, h: number): V => [x + r * Math.cos(a), r * Math.sin(a), h];
  const form: Array<[number, number, P]> = [
    [3.88, 1.09, ivory],
    [4.8, 1.36, ivory],
    [5.62, 2.61, ivory],
    [6.16, 5.7, ivory],
    [6.29, 8.92, ivory],
    [6.08, 10.98, oxide],
    [5.56, 12.43, ivory],
    [4.75, 13.54, ivory],
    [3.19, 14.62, ivory],
    [2.68, 14.81, ivory],
    [2.63, 15.29, ivory],
  ];
  // Revolve a single smooth shoulder. Keeping the glaze boundary on a
  // profile ring avoids a red decal floating off the curved pot.
  for (let j = 0; j < form.length - 1; j++) {
    const [a, y, p] = form[j]!,
      [b, z] = form[j + 1]!;
    s.tube(
      [
        [x, 0, y],
        [x, 0, z],
      ],
      [a, b],
      p,
      28,
      false,
    );
  }
  for (let i = 0; i < 21; i++) {
    const a = i * 0.95 + phase;
    const d = 0.41 + noise(10 * x + i) * 0.56;
    const lower = point(a, 6.089, 11.01);
    s.tri(lower, point(a + 0.069 * d, 6.102, 11.1), point(a + 0.021, 6.136 - 0.26 * d, 11 + d * 0.91), ivory);
    if (i % 4 === 1) {
      s.tube(
        [point(a, 5.605, 12.45), point(a + 0.043, 5.205, 12.99), point(a - 0.014, 4.763, 13.56)],
        0.029,
        oak,
        4,
      );
    }
  }
  // The gathered hide has a pinched skirt, raised folds and a stitched cross.
  const cap: V[] = [
    [x, 0, 14.93],
    [x, 0, 15.32],
    [x, 0, 16.58],
    [x, 0, 17.41],
    [x, 0, 17.88],
  ];
  s.tube(cap, [3.02, 2.61, 2.91, 2.83, 2.48], seal, 20);
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12 + phase;
    s.tube(
      [
        point(a, 3.05, 14.9),
        point(a + 0.05, 2.66, 15.33),
        point(a - 0.04, 2.92, 16.66),
        point(a, 2.76, 17.52),
        point(a + 0.04, 2.28, 17.84),
      ],
      [0.137, 0.109, 0.167, 0.136, 0.067],
      j % 3 ? wax : timber,
      5,
    );
  }
  for (const a of [phase, phase + tau / 4]) {
    s.tube(
      [
        point(a, 2.93, 16.45),
        point(a, 2.82, 17.48),
        point(a, 2.36, 17.89),
        point(a + Math.PI, 2.36, 17.89),
        point(a + Math.PI, 2.82, 17.48),
        point(a + Math.PI, 2.92, 16.43),
      ],
      0.109,
      wax,
      6,
    );
  }
  for (const h of [14.93, 15.34]) s.ring([x, 0, h], 'h', 2.965, 0.226, cord, 22, 6);
  const a = tau / 4 + phase;
  for (const f of [-1, 1]) {
    const path: V[] = [
      point(a, 3.06, 15),
      point(a + 0.14 * f, 3.85, 14.56),
      point(a + 0.22 * f, 4.83, 13.62),
      point(a + 0.27 * f, 5.86, 12.21),
      point(a + 0.26 * f, 6.25, 10.79),
      point(a + 0.27 * f, 6.21, 8.6),
    ];
    if (f === 1)
      path.splice(
        1,
        0,
        point(a + 0.37, 3.67, 15.03),
        point(a + 0.42, 4.29, 14.46),
        point(a + 0.25, 4.31, 14.29),
      );
    s.tube(spline(path, 2), 0.181, cord, 6);
  }
  s.oval(point(a, 3.23, 15.07), [0.46, 0.38, 0.45], cord, 8, 5);
}
export function supply(frame: SiteTool, load: SiteTool) {
  bed(frame);
  rim(frame);
  for (const f of [-1, 1]) straps(frame, f);
  for (let i = 0; i < 3; i++)
    blade(
      frame,
      [-18.54 + i * 0.38, 6.81, 3.81],
      [-16.86 + i * 1.22, 7.86, 8.15 + 0.65 * i],
      0.39,
      0.24,
      2.43 * i,
    );
  for (const u of [-13, 0, 13]) sample(load, u);
}
