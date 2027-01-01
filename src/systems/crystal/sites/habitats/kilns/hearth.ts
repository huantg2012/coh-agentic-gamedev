import type { SiteTool } from '@/systems/crystal/sites/design';
import {
  asin,
  at,
  black,
  brass,
  brick,
  cast,
  cos,
  delta,
  facing,
  fireclay,
  glint,
  joint,
  lathe,
  lining,
  mix,
  mortar,
  pad,
  rust,
  scale,
  shift,
  sin,
  slag,
  soot,
  steel,
  stud,
  sweep,
  tangent,
  vary,
  type Plane,
} from './forge';

const service = 204;
const coal = 16.4;
const kiln: Plane = (x, y, r) => [x, Math.sqrt(r * r - x * x), y];
const rear: Plane = (x, y, r) => tangent(0, service, y)(x, 0, Math.sqrt(r * r - x * x));
const grateWidth = (h: number) =>
  h <= 5 ? 13.46 : 13.46 * Math.sqrt(Math.max(0, 1 - ((h - 5) / 6.74) ** 2));

function core(s: SiteTool) {
  // A closed blackened core behind BOTH recessed doors. A bar seen through
  // the broken wall has a solid brick throat behind it, never a sightline.
  s.tube(
    [
      [0, 0, 0],
      [0, 0, 63.77],
    ],
    coal,
    soot,
    44,
  );
  const spans = [
    { from: 0, to: 15, rows: 5, axis: 0, width: grateWidth },
    { from: 15, to: 33, rows: 6, axis: service, width: () => 9.45 },
    { from: 33, to: 64, rows: 10, axis: 0, width: () => 0 },
  ];
  for (const { from, to, rows, axis, width } of spans) {
    const arc = (h: number, r: number, t: number) => {
      const edge = asin(width(h) / r);
      return at(r, axis + mix(edge, 360 - edge, t), h);
    };
    const profile = (h: number, r: number) => Array.from({ length: 57 }, (_, j) => arc(h, r, j / 56));
    const low = profile(from, 23.43),
      high = profile(to, 23.43);
    if (from === 0 || axis === service) joint(s, profile(from, coal - 0.05), low, mortar, false);
    if (to === 64 || axis === service) joint(s, profile(to, coal - 0.05), high, mortar, false);
    let lower = low;
    const levels = from === 0 ? [5, 7, 9, 10, 11, 11.6, 11.74, 15] : [to];
    for (const h of levels) {
      const upper = profile(h, 23.43);
      joint(s, lower, upper, lining, false);
      lower = upper;
    }
    const height = (to - from) / rows;
    for (let i = 0; i < rows; i++) {
      const y = from + i * height,
        n = Math.round((360 - 2 * asin(width(y + height * 0.5) / 24)) / 14.4);
      const ticks = [0];
      for (let j = 1; j < n + (i % 2 ? 0.5 : 0); j++) ticks.push((j - (i % 2 ? 0.5 : 0)) / n);
      ticks.push(1);
      for (let j = 1; j < ticks.length; j++) {
        const lo = ticks[j - 1]!,
          hi = ticks[j]!,
          k = from * 100 + i * 31 + j,
          a = axis + (hi + lo) * 180;
        const dark =
          y > 54 || (Math.abs(delta(a - service)) < 21 && y > 28) || (Math.abs(delta(a)) < 30 && y < 21);
        const material = brick(k, dark || vary(k, 4) < 0.26 ? 'smoked' : 'fire');
        const p: Plane = (u, v, d) => arc(y + v * height, 23.43 + d, mix(lo, hi, u));
        facing(s, p, (hi - lo) * n * 6, height, 0.49 + 0.076 * vary(k, 9), material, k);
        // Spalled glaze slips down from the feed chamber, with a few
        // cooled drips stopped by the next horizontal joint.
        if (dark && y > 5 && y < 44 && vary(k, 13) > 0.64) {
          const centre = 0.22 + 0.56 * vary(k, 17);
          const a = p(centre - 0.14, 0.9, 0.46),
            b = p(centre + 0.15, 0.9, 0.45),
            tip = p(centre - 0.03, 0.21, 0.53);
          const ridge = p(centre, 0.71, 0.566);
          s.tri(a, b, ridge, slag);
          s.tri(a, ridge, tip, soot);
          s.tri(tip, ridge, b, slag);
        }
      }
    }
  }
  // A bonded cap remains on the furnace in the cutaway.
  s.tube(
    [
      [0, 0, 63.69],
      [0, 0, 63.84],
    ],
    23.41,
    mortar,
    48,
  );
  for (let j = 0; j < 22; j++) {
    const a = (j * 360) / 22,
      b = ((j + 1) * 360) / 22;
    const tile = (h: number, e: number) => [
      at(11.14, mix(a, b, e), h),
      at(23.88, mix(a, b, e), h),
      at(23.88, mix(b, a, e), h),
      at(11.14, mix(b, a, e), h),
    ];
    cast(s, [tile(63.8, 0.012).reverse(), tile(64.62, 0.028).reverse()], brick(882 + j, 'smoked'));
  }
  s.tube(
    [
      [0, 0, 63.79],
      [0, 0, 64.46],
    ],
    11.07,
    lining,
    30,
  );
  s.ring([0, 0, 64.41], 'h', 10.82, 0.184, scale, 36, 5);
}

function grate(s: SiteTool) {
  const foot = 5;
  const gate = (a: number, x: number, y: number, r: number) => kiln(x * sin(a), foot + y * cos(a), r);
  const lip = (a: number) => [
    gate(a, 13, 6, 16.1),
    gate(a, 13, 6, 23.54),
    gate(a, 13.23, 6.25, 23.96),
    gate(a, 14.24, 7.39, 23.96),
    gate(a, 14.61, 7.65, 23.51),
    gate(a, 14.61, 7.65, 16.1),
  ];
  sweep(s, 36, (t) => lip(-90 + t * 180), scale, true);
  for (const sign of [-1, 1]) {
    cast(
      s,
      [0, 5].map((h) => [
        kiln(sign * 13, h, 16.13),
        kiln(sign * 13, h, 23.6),
        kiln(sign * 13.21, h, 23.93),
        kiln(sign * 14.35, h, 23.93),
        kiln(sign * 14.55, h, 23.46),
        kiln(sign * 14.55, h, 16.13),
      ]),
      scale,
    );
    for (const h of [1.54, 3.86]) stud(s, kiln, 13.72 * sign, h, 23.68, 0.49, brass);
  }
  for (let a = -75; a <= 75; a += 15) stud(s, kiln, 13.8 * sin(a), 5 + 6.77 * cos(a), 23.74, 0.44, steel);
  const bars: number[] = [];
  for (let j = -5; j <= 5; j++) {
    const x = 2.19 * j,
      y = foot + 6 * Math.sqrt(1 - (x / 13) ** 2),
      bow = -0.136 * x;
    bars.push(x);
    const point = (t: number, r: number) => kiln(x + bow * sin(t * 180), y * t, r);
    s.tube(
      [point(0.095, 21.68), point(0.18, 21.72), point(0.5, 22.51), point(0.83, 22.39), point(1.05, 21.85)],
      [0.78, 0.59, 0.61, 0.56, 0.77],
      j % 3 === 0 ? rust : scale,
      8,
    );
  }
  for (const h of [0.41, 2.71, 4.27]) {
    sweep(
      s,
      24,
      (t) => [
        kiln(26 * t - 13, h - 0.33, 19.23),
        kiln(26 * t - 13, h - 0.33, 20.48),
        kiln(26 * t - 13, h + 0.33, 20.48),
        kiln(26 * t - 13, h + 0.33, 19.23),
      ],
      black,
      true,
    );
  }
  sweep(
    s,
    20,
    (t) => [
      kiln(26.6 * t - 13.3, 0, 16.15),
      kiln(26.6 * t - 13.3, 0, 23.92),
      kiln(26.6 * t - 13.3, 0.76, 23.84),
      kiln(26.6 * t - 13.3, 0.91, 16.12),
    ],
    rust,
    true,
  );
  for (const [i, x] of bars.entries()) {
    const h = 1.31 + vary(i) * 0.94;
    const v = kiln(x, h + 0.31, 17.58);
    s.oval(v, [0.98, 1.19, h], i % 2 ? slag : brick(i * 3, 'fire'), 7, 3);
  }
}

function feed(s: SiteTool) {
  // Half-open guillotine on the long route. All the mechanisms, even the
  // hand wheel, fit in the 24-unit radius which the moving body feels.
  const opening = (h: number, x: number, d: number) => rear(x, h, d);
  for (const sign of [-1, 1]) {
    const x = sign * 9.29;
    const track = (h: number) => [
      opening(h, x - 0.83, 16),
      opening(h, x + 0.83, 16),
      opening(h, x + 0.83, 23.65),
      opening(h, x + 0.62, 23.96),
      opening(h, x - 0.65, 23.96),
      opening(h, x - 0.83, 23.65),
    ];
    cast(s, [track(14.72), track(33.34)], steel);
    for (const h of [16.7, 22.2, 26.8, 31.28]) stud(s, rear, x, h, 23.71, 0.48, brass);
    s.tube([rear(x * 0.84, 14.86, 22.45), rear(x * 0.84, 33.1, 22.45)], 0.44, brass, 8);
  }
  for (const h of [15.37, 32.75]) {
    sweep(
      s,
      16,
      (t) => [
        rear(20 * t - 10, h - 0.78, 16),
        rear(20 * t - 10, h - 0.78, 23.54),
        rear(20 * t - 10, h - 0.46, 23.99),
        rear(20 * t - 10, h + 0.62, 23.97),
        rear(20 * t - 10, h + 0.88, 23.59),
        rear(20 * t - 10, h + 0.88, 16),
      ],
      h < 20 ? fireclay : black,
      true,
    );
  }
  pad(s, shift(rear, 0, 27.71, 0), 17.69, 10.16, 18.52, 1.32, scale, 0.55);
  for (let i = -2; i <= 2; i++) {
    pad(s, shift(rear, i * 3.26, 27.76, 0), 2.97, 8.94, 19.71, 0.39, i % 2 ? rust : scale, 0.23);
  }
  for (const y of [23.35, 31.33]) {
    pad(s, shift(rear, 0, y, 0), 16.93, 1.04, 20, 1.01, black, 0.12);
    for (const x of [-6.64, 6.64]) stud(s, rear, x, y, 21.05, 0.48, glint);
  }
  // Fused clinker still caught behind the sill. Fracture planes interrupt
  // the horizontal shutter and preserve a clear gap behind the half gate.
  for (const [j, [x, y, r, w, h]] of (
    [
      [-5.7, 16, 17.84, 3.82, 2.43],
      [-2.7, 16, 17.54, 4.71, 1.68],
      [0.23, 16, 17.74, 2.72, 2.59],
      [3.45, 16, 17.93, 5.63, 2],
      [6.08, 16, 18.1, 2.37, 1.32],
      [-4.47, 17.3, 18.3, 2.85, 1.72],
      [1.43, 17.72, 17.96, 2.79, 1.65],
      [4.78, 16.54, 19.44, 1.83, 1.23],
    ] as const
  ).entries()) {
    const cell = (a: number, b: number, c: number) => rear(x + w * a, y + h * b, r + c);
    cast(
      s,
      [
        [cell(-0.51, 0, -0.81), cell(0.43, 0, -0.78), cell(0.53, 0, 0.61), cell(-0.31, 0, 0.86)],
        [cell(-0.44, 0.62, -0.72), cell(0.35, 0.97, -0.6), cell(0.39, 0.59, 0.68), cell(-0.22, 0.57, 0.83)],
        [cell(-0.41, 0.72, -0.3), cell(0.17, 1, -0.32), cell(0.24, 0.86, 0.21), cell(-0.2, 0.87, 0.38)],
      ],
      j % 3 ? slag : soot,
    );
  }
  const hub = tangent(22.57, service, 27.3);
  lathe(
    s,
    hub,
    [
      [3.24, -0.43],
      [4.06, -0.43],
      [4.28, -0.14],
      [4.24, 0.23],
      [4.01, 0.41],
      [3.26, 0.41],
    ],
    rust,
    28,
  );
  for (let i = 0; i < 5; i++) {
    const a = 72 * i + 17;
    s.beam(
      hub(0.72 * sin(a), 0.72 * cos(a), -0.17),
      hub(3.71 * sin(a + 13), 3.71 * cos(a + 13), 0.03),
      0.72,
      0.58,
      brass,
      0.09,
    );
  }
  s.tube([hub(0, 0, -3.2), hub(0, 0, 0.54)], 1.02, black, 10);
  stud(s, hub, 0, 0, 0.51, 0.77, glint);
  // Worn ceramic loading sill with short cast-iron rack teeth.
  for (let i = -2; i <= 2; i++) {
    const x = i * 2.83;
    s.beam(rear(x, 16.34, 19.33), rear(x, 16.34, 23.82), 0.74, 0.32, i % 2 ? fireclay : steel, 0.07);
  }
}
export function furnace(body: SiteTool, fittings: SiteTool) {
  core(body);
  grate(fittings);
  feed(fittings);
}
