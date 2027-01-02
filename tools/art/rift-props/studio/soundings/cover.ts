import type { SiteTool, V, P } from '../../../../../src/systems/crystal/sites/design';
import {
  barnacle,
  brass,
  cable,
  clinker,
  copper,
  heartwood,
  iron,
  line,
  oak,
  oyster,
  patina,
  rivet,
  salts,
  strap,
  tar,
  tau,
  wale,
  web,
} from '../../../../../src/systems/crystal/sites/soundings/shipyard';

const axis = (h: number): V => [-0.75, -0.65, h];
const polar = (r: number, a: number, h: number): V => [-0.75 + r * Math.cos(a), -0.65 + r * Math.sin(a), h];

function anchorBed(s: SiteTool) {
  s.box([0, 0, 0.34], [23.85, 23.85, 0.68], iron, 0.14);
  for (let i = 0; i < 8; i++) {
    const u = -10.5 + i * 3;
    s.box([u, 0, 1.78], [3, 23.21, 2.84], [wale, clinker, oak][i % 3]!, 0.13);
  }
  for (const k of [-1, 1]) {
    s.box([0, 11.46 * k, 1.82], [23.42, 0.92, 2.71], clinker, 0.14);
    s.box([0, 11.71 * k, 2.78], [24, 0.54, 0.65], patina, 0.09);
    s.box([11.64 * k, 0, 2.78], [0.66, 22.92, 0.65], copper, 0.09);
    for (const u of [-10.9, -6.03, 6.03, 10.9]) {
      s.box([u, k * 11.45, 1.79], [0.97, 1.1, 2.89], strap, 0.14);
      rivet(s, [u, k * 11.84, 1.63], 0.26, brass);
    }
    for (let i = 0; i < 9; i++) {
      const u = i * 2.42 - 9.68;
      s.oval([u, 11.46 * k, 3.17], [0.22, 0.22, 0.16], brass, 7, 3);
      s.oval([11.58 * k, u, 3.11], [0.22, 0.22, 0.16], brass, 7, 3);
    }
    for (const u of [-9.44, -8.67, -7.54, 6.79, 8.29]) {
      // Their roots sit on the top corner of the bed. Keep the curved
      // outer lip of each valve inside the collidable square.
      oyster(s, [u, k * 10.86, 3.1], 1.58, 0.89, Math.sin(u * 3.7) * 0.62, k < 0 ? 2.88 : -0.1);
      barnacle(s, [u + 0.65, k * 11.31, 3.16], 0.54, [0.22, 0.38 * k, 0.9]);
    }
    salts(s, [-4, 11.78 * k, 2.53], [3.3, 11.78 * k, 2.58], 0.35, k);
  }
  s.tube([axis(3.17), axis(3.64), axis(4.63), axis(5.08)], [9.87, 9.83, 9.42, 8.99], strap, 48);
  for (const h of [3.58, 4.59]) s.ring(axis(h), 'h', h < 4 ? 9.74 : 9.35, 0.176, copper, 48, 5);
  for (let i = 0; i < 28; i++) s.oval(polar(9.53, (i * tau) / 28, 4.04), [0.25, 0.25, 0.27], patina, 7, 3);
}

function drum(s: SiteTool) {
  // A continuous wrap, tucked under the head at its upper end. The line
  // emerges tangentially from the bight and turns through two iron dogs.
  const radius = (q: number) => 8.52 - 1.04 * Math.sin(Math.PI * q);
  s.tube(
    line(8, (t) => axis(4.36 + t * 11.88)),
    Array.from({ length: 9 }, (_, i) => radius(i / 8) - 0.44),
    tar,
    32,
  );
  const fall = line(10 * 72, (t) => polar(radius(t), Math.PI / 2 - 10 * t * tau, 5.19 + 10.29 * t));
  cable(s, fall, 0.595, [0, 0, 1], 3.76);
  cable(
    s,
    line(28, (t) => [
      -0.75 + 10.06 * t,
      7.87 + 3.28 * Math.sin((t * Math.PI) / 1.92),
      5.19 - 1.46 * Math.sin(Math.PI * 0.5 * t),
    ]),
    0.571,
    [0, 0, 1],
    4.2,
  );
  for (const u of [4.14, 7.75]) {
    s.beam([u, 9.51, 3.11], [u, 11.42, 4.46], 0.86, 0.79, strap, 0.18);
    s.box([u, 11.41, 3.25], [0.88, 1.09, 2.88], iron, 0.17);
    rivet(s, [u, 11.76, 2.63], 0.27, brass);
  }
}

function ratchet(s: SiteTool, h: number, r: number, height: number) {
  // The abrupt face catches the pawl. The back of the tooth lets it climb
  // the ramp when the anchorman takes in line.
  const count = 24;
  const ring = (z: number) =>
    Array.from({ length: count * 3 }, (_, i) => {
      const tooth = Math.floor(i / 3),
        j = i % 3;
      const a = (tau * (tooth + (j === 0 ? 0.02 : j === 1 ? 0.13 : 0.44))) / count;
      return polar(r * (j === 0 ? 0.87 : 1), a, z);
    });
  const lower = ring(h),
    upper = ring(h + height);
  web(s, lower, upper, strap);
  for (let i = 0; i < upper.length; i++) {
    const j = (i + 1) % upper.length;
    s.tri(axis(h + height), upper[i]!, upper[j]!, i % 3 === 0 ? iron : strap);
    s.tri(axis(h), lower[j]!, lower[i]!, iron);
  }
}

function head(s: SiteTool) {
  // Six entirely open bar sockets between the staves. Stop the outer wall
  // short of the slot, then build the two reveals, floor and lintel.
  s.tube([axis(16.16), axis(16.58), axis(19.31)], [9.56, 8.18, 8.18], oak, 48);
  s.ring(axis(16.19), 'h', 9.87, 0.24, strap, 48, 6);
  s.ring(axis(19.27), 'h', 9.93, 0.21, copper, 48, 5);
  const slot = 0.112;
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    const lip = (t: number) => a + slot + t * (tau / 6 - slot * 2);
    const arc = (r: number, z: number, start: number, stop: number) =>
      line(2, (t) => polar(r, lip(start + (stop - start) * t), z));
    for (let j = 0; j < 4; j++) {
      const p = j / 4 + 0.002,
        q = (j + 1) / 4 - 0.002;
      const shape: [number, number, P][] = [
        [8.04, 16.07, iron],
        [9.92, 16.07, strap],
        [10.19, 16.39, clinker],
        [10.19, 18.99, copper],
        [9.92, 19.45, j % 3 ? patina : brass],
        [8.84, 19.49, j % 2 ? wale : heartwood],
        [6.07, 19.51, oak],
        [6.07, 19.16, oak],
        [8.04, 16.07, oak],
      ];
      let prior = arc(shape[0]![0], shape[0]![1], p, q);
      for (let n = 1; n < shape.length; n++) {
        const [r, z] = shape[n]!;
        const next = arc(r, z, p, q);
        web(s, prior, next, shape[n - 1]![2], false);
        prior = next;
      }
      const angle = lip((p + q) * 0.5);
      s.oval(polar(8.39, angle, 19.5), [0.26, 0.26, 0.19], brass, 7, 3);
      s.oval(polar(10.14, angle, 18.5), [0.18, 0.18, 0.19], copper, 6, 3);
    }
    const strip = (ang: number, r: number, z: number) => polar(r, a + ang, z);
    for (const d of [-slot, slot]) {
      s.quad(
        strip(d, 8.08, 16.22),
        strip(d, 10.15, 16.22),
        strip(d, 10.15, 19.31),
        strip(d, 8.08, 19.31),
        strap,
      );
      s.tube([strip(d, 10.13, 16.24), strip(d, 10.13, 19.31), strip(d, 8.12, 19.42)], 0.135, copper, 5);
    }
    s.quad(
      strip(-slot, 8.04, 16.42),
      strip(slot, 8.04, 16.42),
      strip(slot, 10.16, 16.42),
      strip(-slot, 10.16, 16.42),
      iron,
    );
    s.quad(
      strip(-slot, 8.13, 16.42),
      strip(slot, 8.13, 16.42),
      strip(slot, 8.13, 19.38),
      strip(-slot, 8.13, 19.38),
      tar,
    );
    s.quad(
      strip(-slot, 8.12, 19.44),
      strip(slot, 8.12, 19.44),
      strip(slot, 5.21, 19.45),
      strip(-slot, 5.21, 19.45),
      heartwood,
    );
  }
  s.tube([axis(19.15), axis(19.4)], 7.82, strap, 36);
  ratchet(s, 19.42, 6.18, 1.24);
  s.tube([axis(20.59), axis(20.81), axis(21.06)], [4.52, 4.48, 3.95], patina, 36);
  for (let i = 0; i < 16; i++) s.oval(polar(3.71, (i * tau) / 16, 21.08), [0.22, 0.22, 0.17], brass, 7, 3);
  s.tube([axis(21.06), axis(21.39), axis(21.67)], [3.19, 3.19, 2.79], strap, 24);
  s.ring(axis(21.51), 'h', 2.86, 0.19, brass, 24, 6);
  s.tube([axis(21.53), axis(22.69), axis(23)], [1.81, 1.69, 1.39], copper, 10);
  s.tube([axis(22.91), axis(23)], 0.82, iron, 8);
}

function brake(s: SiteTool) {
  ratchet(s, 14.93, 9.95, 1.05);
  s.box([10.11, -0.52, 4.18], [3.42, 8.33, 2.14], strap, 0.29);
  for (const side of [-1, 1]) {
    const v = -0.52 + side * 1.46;
    s.beam([10.28, v, 4.54], [10.85, v, 10.21], 1.24, 1.79, strap, 0.22);
    s.box([10.3, v, 5.18], [2.68, 1.56, 1.62], iron, 0.24);
    s.oval([10.35, v + 1.57 * side, 5.28], [0.46, 0.46, 0.33], brass, 7, 4);
  }
  const arm: V[] = [
    [9.51, -0.52, 6.9],
    [10.28, -0.52, 9.87],
    [10.17, -0.52, 12.16],
    [9.48, -0.52, 14.61],
    [8.34, -0.52, 15.27],
  ];
  s.tube(arm, [0.91, 1.23, 1.24, 1.13, 0.64], strap, 8);
  s.tube(
    [
      [10.43, -3.22, 10.02],
      [10.43, 2.18, 10.02],
    ],
    1.1,
    iron,
    12,
  );
  for (const v of [-3.12, 2.08]) {
    s.ring([10.43, v, 10.02], 'v', 1.03, 0.21, copper, 16, 5);
    rivet(s, [10.43, v, 10.02], 0.83, patina);
  }
}

export function cover(frame: SiteTool, load: SiteTool) {
  anchorBed(frame);
  brake(frame);
  drum(load);
  head(load);
}
