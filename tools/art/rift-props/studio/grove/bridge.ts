import { rise, type P, type SiteTool, type V } from '../../../../../src/systems/crystal/sites/design';
import {
  blade,
  bone,
  moss,
  noise,
  rosette,
  tau,
  vein,
  vine,
} from '../../../../../src/systems/crystal/sites/grove/fibres';
import {
  bronze,
  earth,
  floodScale,
  iron,
  patina,
  rust,
  socket,
  worn,
} from '../../../../../src/systems/crystal/sites/grove/waterworks';
import { foundations } from './abutments';

const bleached: P = ['bark', 0xb2a184];
const barrel: P = ['bronze', 0x805334];
const cinch: P = ['bronze', 0xb59461];

function flywheel(s: SiteTool) {
  const hub = (v: number): V => [-78, v, 15];
  const rim = (a: number, r: number, v: number): V => [-78 + r * Math.cos(a), v, 15 + r * Math.sin(a)];
  const arc = (a: number, r: number, v: number, dr: number, dv: number, p: P) => {
    const corner = (k: number, x: number, y: number) => rim(a + (k * tau) / 48, r + x * dr, v + y * dv);
    s.quad(corner(0, 0, 0), corner(1, 0, 0), corner(1, 1, 1), corner(0, 1, 1), p);
  };
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    // Flat broad tyre, turned outer lip, undercut inner edge and two rigid faces.
    arc(a, 14.84, 26.72, 0, 2.16, i % 11 ? barrel : patina);
    arc(a, 14.84, 28.88, -0.32, 0.28, worn);
    arc(a, 14.52, 29.16, -1.74, 0, i % 7 ? bronze : rust);
    arc(a, 12.78, 29.16, -0.2, -0.19, cinch);
    arc(a, 12.58, 28.97, 0, -2.25, rust);
    arc(a, 12.58, 26.72, 2.26, 0, rust);
    if (i % 2 === 0) s.tube([rim(a, 13.69, 29.1), rim(a, 13.69, 29.55)], 0.32, i % 6 ? iron : worn, 6);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6 + 0.19;
    s.beam(rim(a, 2.5, 27.89), rim(a, 13.27, 27.89), 1.65, 2.21, barrel, 0.195);
    s.beam(rim(a, 4.1, 28.74), rim(a, 12.69, 28.74), 0.34, 0.63, bronze, 0.08);
    s.tube([rim(a, 11.6, 28.5), rim(a, 11.6, 29.25)], 0.34, worn, 6);
  }
  s.tube([hub(23), hub(26), hub(28.6), hub(29.57)], [5.3, 4.7, 4.58, 4.29], bronze, 24);
  s.ring(hub(29.51), 'v', 4.18, 0.188, cinch, 26, 5);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    s.tube([rim(a, 3.45, 29.4), rim(a, 3.45, 29.96)], 0.37, i === 6 ? patina : iron, 6);
  }
  s.box([-78, 29.55, 1.43], [11, 4.85, 2.86], rust, 0.25);
  for (const f of [-1, 1]) {
    const foot: V = [-78 + f * 3.37, 30.81, 2.3];
    s.beam(foot, [-78 + f * 1.1, 30.81, 15], 1.81, 2.07, bronze, 0.24);
    s.tube(
      [
        [-78 + f * 4.2, 31.7, 1.45],
        [-78 + f * 4.2, 32, 1.45],
      ],
      0.56,
      iron,
      6,
    );
  }
  s.tube([hub(29), hub(31.47)], 2.7, iron, 16);
  s.ring(hub(31.42), 'v', 2.55, 0.18, worn, 18, 5);
  s.tube([hub(31.4), hub(32)], 1.62, bronze, 6);
  s.box([-58, 27.26, 19.4], [9, 6.72, 38.8], earth, 0.49);
  floodScale(s, [-58, 31.03, 2], 36, 7, 2);
}

function siphons(s: SiteTool) {
  // The lower line has its own inboard elbow. Both lines drop into a
  // common foot atop the flanged return at each end of the culvert.
  for (const high of [false, true]) {
    const h = high ? 61 : 52,
      x = high ? 58 : 53.7,
      r = high ? 8 : 5.25;
    const pipe = high ? 2.01 : 1.4;
    const bend = (f: number): V[] => {
      const path: V[] = [[x * f, -28, 35]];
      for (let i = 0; i <= 8; i++) {
        const a = (i * tau) / 32;
        path.push([(x - r * (1 - Math.cos(a))) * f, -28, h - r * (1 - Math.sin(a))]);
      }
      return path;
    };
    s.tube([...bend(-1), ...bend(1).reverse()], pipe, high ? barrel : patina, 16);
    for (let i = -3; i <= 3; i++) {
      const u = i * 16;
      s.tube(
        [
          [u - 0.86, -28, h],
          [u + 0.86, -28, h],
        ],
        pipe + 0.38,
        high ? rust : iron,
        16,
      );
      for (const f of [-1, 1]) s.ring([u + f * 0.79, -28, h], 'u', pipe + 0.29, 0.17, worn, 16, 5);
    }
    for (const f of [-1, 1]) {
      const u = f * x;
      for (const y of high ? [43.5, 50.7] : [44]) {
        s.tube(
          [
            [u, -28, y - 0.65],
            [u, -28, y + 0.65],
          ],
          pipe + 0.76,
          bronze,
          16,
        );
        s.ring([u, -28, y + 0.6], 'h', pipe + 0.64, 0.15, worn, 16, 5);
      }
    }
  }
  for (let i = -3; i <= 3; i++) {
    const u = i * 16;
    s.box([u, -25.29, 53.8], [1.25, 1.19, 16.45], iron, 0.17);
    s.box([u, -25.63, 47.12], [2.6, 2.52, 2.45], rust, 0.15);
    for (const h of [52, 61]) s.box([u, -26.21, h], [1.69, 2.22, 1.1], bronze, 0.08);
  }
  for (const f of [-1, 1]) {
    const u = f * 58;
    s.tube(
      [
        [u, -28, 10],
        [u, -28, 41],
      ],
      2.14,
      patina,
      14,
    );
    s.box([u - f * 1.75, -27.92, 38.58], [8.14, 6.18, 4.09], rust, 0.44);
    for (const y of [21, 34]) {
      s.box([u, -26.57, y], [6.3, 5.95, 1.83], iron, 0.27);
      s.ring([u, -28, y], 'h', 2.26, 0.39, bronze, 16, 5);
    }
    s.tube(
      [
        [u, -23, 10],
        [u, -29.75, 10],
      ],
      5.83,
      bronze,
      24,
    );
    socket(s, [u, -29.75, 10], 5.21, -1);
    for (let j = -2; j <= 2; j++)
      s.box([u, -30.84, 10 + j * 1.25], [7.63 - j * j * 0.36, 0.68, 0.52], iron, 0.063);
  }
}

function restraint(s: SiteTool) {
  for (let i = -3; i <= 3; i++) {
    const u = 16 * i;
    s.box([u, 28, 47.25], [3.84, 4.65, 2.78], rust, 0.27);
    s.tube(
      [
        [u, 28, 48],
        [u, 28, 59.64],
      ],
      [1.14, 0.87],
      iron,
      8,
    );
    s.tube(
      [
        [u, 28, 53.38],
        [u, 28, 56.62],
      ],
      1.61,
      bronze,
      10,
    );
    s.oval([u, 28, 59.7], [1.39, 1.37, 1.27], cinch, 10, 5);
    s.tube(
      [
        [u, 29.48, 55],
        [u, 30.16, 55],
      ],
      0.69,
      worn,
      6,
    );
  }
  for (const f of [-1, 1]) {
    const path: V[] = [];
    for (let j = 0; j <= 48; j++) {
      const a = (j * tau) / 16;
      path.push([
        -48 + 2 * j,
        28 + f * 1.21 * Math.cos(a),
        55 + f * 4.43 * Math.sin(a) - 0.47 * Math.sin(a * 0.5) ** 2,
      ]);
    }
    vine(s, path, 1.27, 1.02, 3.4, f > 0 ? 0.15 : 3.3, 3, f > 0 ? bleached : bone, 1);
    vine(
      s,
      [
        [48 * f, 28, 55],
        [52 * f, 28.65, 52],
        [55 * f, 28.21, 47.8],
        [58 * f, 28.2, 40.3],
      ],
      1.2,
      0.74,
      0.68,
      1.63 * f,
      3,
      bleached,
    );
  }
}

function rootWedge(s: SiteTool) {
  for (let j = 0; j < 7; j++) {
    const n = noise(j * 5.2),
      u = 54 + j * 3.47,
      cap = 61 + j * 2.61;
    const v = j % 2 ? 27.41 : 29.34;
    const knots: V[] = [
      [u, 25.81, 1.72],
      [u + 1.6, v, 4.96],
      [u + 8 * n, v, 12.64],
      [cap + 1.71 + 2 * Math.cos(j), v - 1, 20 + 3.9 * n],
      [cap + 4.52 * n, v, 27 + 5.3 * n],
      [cap, 28.31, rise(cap) + 1.31],
      [cap - 3.92, 26.06, rise(cap - 3.92) + 1],
    ];
    vine(s, knots, 1.72, 0.91, 1.31 + n, j * 0.91, 3, j % 3 === 0 ? vein : bleached);
    if (j % 2 === 0)
      vine(
        s,
        [knots[4]!, [cap + 3, 30, 23], [u + 3.5, 28.8, 13.52], [u + 10, 28.91, 1.04]],
        0.85,
        0.29,
        1.25,
        j,
        2,
        bone,
      );
  }
  for (let j = 0; j < 7; j++) {
    const n = noise(44.7 * j);
    const x = 76 + 2.42 * j;
    blade(s, [x, 28.72, 1.49], [x + 10 + 6 * n, 29.66, 12.9 + 10.31 * n], 1.92 - n * 0.37, 1.23, 19.62 + j);
  }
  for (let j = 0; j < 6; j++) {
    const u = 82 + j * 4;
    s.box([u, 27.35, 1.71], [4.42, 6.13 + noise(u), 3.42], earth, 0.66);
    s.oval([u + 0.41, 28.38, 3.48], [2.2, 2.18, 0.74], moss, 7, 4);
  }
  for (const [u, v, h] of [
    [-112, 27, 2],
    [-67, 28, 2],
    [68, 29, 2],
    [103, 29, 4],
    [-64, -28, 2],
    [70, -26, 1.7],
  ] as V[]) {
    rosette(s, [u, v, h], 1.71, u, Math.sign(v));
  }
}
export function bridge(frame: SiteTool, deck: SiteTool) {
  foundations(frame, deck);
  flywheel(frame);
  siphons(frame);
  restraint(frame);
  rootWedge(frame);
}
