import * as T from 'three';
import { colony } from '../basin/colonies';
import { basinSpecies, kilnSpecies, type Species } from '@/generation/world-study/crystal-fauna';
import { kilnColony } from '../cinder/colonies';
import type { MasterGrade } from '@/generation/world-study/r100-master-world';
import { writeInlay, type Point } from './fauna-inlay';
import { randomStream } from './forest';

const { sin, cos, PI, pow } = Math;
const turn = 2 * PI;

// A single indexed skin per species. UV follow the growth direction, with
// separate channels for stained tissue, exposed nacre and light in the cut.
type Sample = (u: number, v: number) => [number, number, number, number, number, number];
export class Shell {
  private xyz: number[] = [];
  private uv: number[] = [];
  private layers: number[] = [];
  private indices: number[] = [];
  private anchor: number[] = [];
  private seed = 0;
  readonly stage: number;
  constructor(
    grade: MasterGrade,
    private readonly horizontal: number,
  ) {
    this.stage = grade === 'low' ? 0 : grade === 'medium' ? 1 : 2;
  }

  // The whole prism follows its buried foot. It retains planar faces when
  // the softer tissue pulses. Both share the field mask and one draw call.
  spar(start: Point, end: Point, radius: number) {
    const seed = this.seed++;
    writeInlay(
      start,
      end,
      radius,
      seed,
      (p, u, v, r, g, b) => {
        this.indices.push(this.xyz.length / 3);
        this.xyz.push(p.x, p.y, p.z);
        this.uv.push(u, v);
        this.layers.push(r, g, b);
        this.anchor.push(...start, seed + 1);
      },
      this.horizontal,
    );
  }

  patch(cols: number, rows: number, sample: Sample, rigid?: Point) {
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const u = c / cols,
          v = r / rows;
        const [x, y, z, stain, pearl, cut] = sample(u, v);
        const i = this.xyz.length / 3;
        this.xyz.push(x, y, z);
        this.uv.push(u, v);
        this.layers.push(stain, pearl, cut);
        if (rigid) this.anchor.push(...rigid, -1);
        else this.anchor.push(0, 0, 0, 0);
        if (r && c) this.indices.push(i - cols - 2, i - cols - 1, i, i - cols - 2, i, i - 1);
      }
    }
  }

  geometry() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('layers', new T.Float32BufferAttribute(this.layers, 3));
    geo.setAttribute('anchor', new T.Float32BufferAttribute(this.anchor, 4));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    return geo;
  }
}

// Pendulous amber bladder. The torn bracts grip it below the swollen shoulder.
function resin(s: Shell) {
  const k = s.stage;
  s.patch(16, 9, (u, v) => {
    const a = u * turn + 0.34 * v,
      groove = pow(cos(a * 4), 4);
    const r = pow(sin(PI * v), 0.59) * (0.69 + v * 0.63) * (2.91 + 0.24 * k - 0.36 * groove);
    return [
      r * cos(a) + v * v * (1.57 + 0.48 * k),
      0.9 + v * 12.6,
      r * sin(a) * 0.89,
      0.68 + 0.32 * v,
      0.05 * groove,
      (0.11 + 0.39 * groove) * sin(PI * v),
    ];
  });
  for (let j = 0; j < 6; j++) {
    const start = (j * turn) / 6,
      length = 6.8 + sin(2.3 * j) * 2.24;
    s.patch(4, 5, (u, v) => {
      const a = start + 0.28 * v + (u - 0.5) * 1.25 * (1 - v * v);
      const r = 1.3 + v * 3.5 + sin(v * PI) * 1.19 + 0.32 * sin(PI * u);
      return [
        r * cos(a),
        v * length + v * v * 1.8,
        r * sin(a),
        0.09 + 0.25 * v,
        u === 1 ? 0.91 * v : 0.16 * v * v,
        u === 0 ? 0.73 * v : 0,
      ];
    });
  }
  // A smaller sac droops under the larger shoulder. A film pulls from the
  // underside to a teardrop that is still attached when the bladder breathes.
  for (const sign of [-1, 1]) {
    s.patch(8, 6, (u, v) => {
      const a = u * turn;
      const r = 0.13 + (1.39 + 0.13 * k) * pow(sin(PI * v), 0.63) * (0.61 + 0.68 * v);
      return [
        -3.31 + 2.53 * v * v + r * cos(a),
        2.8 + v * (6.74 + sign),
        sign * (1.15 + v) + 0.81 * r * sin(a),
        0.72,
        0.06,
        0.42 - 0.32 * v,
      ];
    });
    s.patch(5, 5, (u, v) => {
      const r = 0.061 + 0.43 * pow(sin(PI * pow(v, 3.9)), 2);
      return [
        -3.31 + r * cos(turn * u),
        2.81 - 2.68 * v,
        sign * 1.15 + r * sin(turn * u),
        0.32,
        0.07,
        0.19 + 0.67 * v * v,
      ];
    });
  }
  s.spar([1.21, 9.66, 0], [2.42 + 1.38 * k, 15.39 + 2.54 * k, -1.81], 0.89 + 0.36 * k);
  if (k) {
    s.spar([1.39, 10.11, 0.56], [1.67, 15.36 + 1.29 * k, 2.26], 0.89);
    s.spar([0.52, 9.64, -0.76], [-1.37, 14.53, -3.09], 0.68);
  }
  if (k === 2) {
    s.spar([-1.37, 7.53, 0.32], [-4.17, 13.89, 1.13], 1.12);
    s.spar([1.17, 8.62, 1.87], [4.52, 12.74, 4.38], 0.81);
    s.spar([1.16, 10.28, -0.32], [6.28, 16.93, -0.57], 0.93);
  }
}

// The gills run continuously down the stalk, folding back over the lip.
function moss(s: Shell) {
  const stage = s.stage;
  for (let j = 0; j < 2; j++) {
    const k = j ? 0.63 : 1,
      tilt = j ? -1 : 1;
    s.patch(j ? 18 : 28, 7, (u, v) => {
      const a = u * turn - 0.5 * v;
      const rib = 0.5 + 0.5 * cos(turn * u * (j ? 9 : 14));
      const rim = v > 0.84,
        fold = 1 + 0.124 * sin(3 * a) + 0.084 * sin(5 * a);
      const r = (0.75 + (4.39 + 0.41 * stage) * pow(v, 2.45)) * (1 - 0.15 * rib) * fold;
      const h = 10.3 * v + v * v * (1.9 * sin(a) + 0.71 * sin(3 * a) - rib * 0.24);
      return [
        tilt * (v * 1.65 + r * k * cos(a)),
        k * (h - (v === 1 ? 2.1 : 0)),
        k * r * sin(a) * 0.83,
        0.32 + 0.48 * T.MathUtils.smoothstep(v, 0.42, 0.86),
        rib * v * 0.26,
        rib * 0.21 * v + (rim ? 0.42 : 0),
      ];
    });
    // A fleshy plug fills the throat and physically grips the roots even
    // when the folded lip opens above them.
    s.patch(10, 5, (u, v) => {
      const a = turn * u;
      const r = k * 1.68 * pow(sin(PI * v), 0.56);
      return [
        tilt * (1.06 + r * cos(a)),
        k * (4.84 + v * 3.34),
        0.81 * r * sin(a),
        0.06,
        0.09,
        0.03 + 0.16 * v,
      ];
    });
  }
  s.spar([1.17, 5.91, 0], [2.1 + stage * 1.24, 11.83 + stage * 2.87, 1.74], 0.81 + 0.36 * stage);
  if (stage) {
    s.spar([0.87, 6.58, -0.32], [-0.54, 13.33, -1.61], 0.71);
    s.spar([1.37, 7.03, 0.15], [1.93, 12.76, 3.11], 0.74);
    s.spar([-1.15, 4.23, 0], [-3.91, 9.06, -0.61], 0.69);
  }
  if (stage === 2) {
    s.spar([-1.21, 4.29, -0.21], [-1.71, 12.1, -3.41], 1.02);
    s.spar([1.26, 7.12, 0.21], [5.32, 13.81, -1.19], 1.06);
    s.spar([1.26, 7.12, 0.21], [-3.51, 12.1, 2.48], 0.69);
  }
}

// Longitudinal rhombic sections break the oily reflection on a hooked edge.
function slick(s: Shell) {
  const stage = s.stage;
  for (let j = 0; j < 5; j++) {
    const h = 5.4 + stage * 1.19 + cos(j * 2.4) * 3.48,
      dx = sin(j * 2.6) * 2.2;
    s.patch(6, 6, (u, v) => {
      const a = u * turn,
        r = pow(1 - v, 0.66) * (1.68 + 0.41 * sin(PI * v));
      const x = dx + 4.97 * v * v * v + r * cos(a);
      return [
        x,
        v * (h + 2.2),
        0.56 * r * sin(a) + (j - 2) * 1.63 + v * sin(j * 1.8),
        0.12 + 0.37 * sin(a) * sin(a),
        u === 0.5 ? 0.47 : 0.025,
        u === 0 || u === 1 ? 0.79 : 0.014,
      ];
    });
    if (Math.abs(j - 2) > stage) continue;
    const t = 0.42;
    const x = dx + 4.97 * t * t * t,
      z = (j - 2) * 1.63 + t * sin(j * 1.8);
    const base: Point = [x, t * (h + 2.2), z];
    const edge = j % 2 ? 1 : -1;
    s.spar(base, [x - 2.18 - stage * 1.15, h + 3.21 + stage * 1.77, z + 0.69 * edge], 0.79 + 0.22 * stage);
    if (j === 2 && stage) s.spar(base, [x - 3.14, h + 3.72, z + 1.47], 0.58);
  }
}

// Volume geometry uses local lobe radii on X/Z and world pixels on Y.
// The trough of each breaker unwinds into a set of ragged, trailing gills.
function brume(s: Shell) {
  const rand = randomStream(638);
  const stage = s.stage;
  for (let j = 0; j < 7; j++) {
    const x = rand() * 0.41 - 0.2,
      y = j * 4.15 + 4.7,
      z = sin(j * 2.8) * 0.3;
    const reach = 0.46 + 0.33 * rand(),
      sweep = 0.16 + rand() * 0.27;
    s.patch(11, 5, (u, v) => {
      const a = PI * (u * 0.94 + 0.045),
        tip = sin(a),
        roll = v * (3.15 + stage * 0.37);
      const edge = pow(tip, 0.66) * (0.94 + 0.06 * sin(a * 11));
      return [
        x - reach * cos(a) + 0.18 * v * tip,
        y + edge * (5.2 + 2.93 * sin(roll)) - (1 - u) * 3.24,
        z + edge * sweep * cos(roll) + 0.09 * cos(a * 4),
        0.06 + tip * 0.22,
        v === 0 ? 0.83 : 0.05,
        v === 1 ? 0.1 : pow(1 - v, 5) * 0.58 + 0.06 * tip,
      ];
    });
    // Follow the lip of the breaker. All roots share the displacement of
    // the leading edge rather than following the moving gaps independently.
    if (Math.abs(j - 5) <= stage + 1) {
      const u = 0.42 + 0.21 * cos(0.8 * j);
      const a = PI * (u * 0.94 + 0.045);
      const edge = pow(sin(a), 0.66) * (0.94 + 0.06 * sin(a * 11));
      const px = x - reach * cos(a),
        py = y + edge * 5.2 - (1 - u) * 3.24,
        pz = z + edge * sweep + 0.09 * cos(a * 4);
      const start: Point = [px, py, pz];
      const side = j % 2 === 0 ? 1 : -1;
      s.spar(
        start,
        [px + (0.19 + 0.06 * stage) * side, py + 5.24 + 5.06 * stage, pz + (j === 2 ? 0.2 : -0.16)],
        1.08 + 0.61 * stage,
      );
      if (stage) s.spar(start, [px + 0.11 * side, py + 7.29, pz + 0.16], 0.87);
      if (stage === 2) s.spar(start, [px + 0.39 * side, py + 7.84, pz + 0.06], 1.29);
    }
    for (let k = 0; k < 10; k++) {
      const u = 0.14 + rand() * 0.71,
        a = PI * (u * 0.94 + 0.045),
        tip = sin(a);
      const ox = x - reach * cos(a),
        oy = y + pow(tip, 0.66) * (0.94 + 0.06 * sin(a * 11)) * 5.2 - (1 - u) * 3.24;
      const oz = z + pow(tip, 0.66) * (0.94 + 0.06 * sin(a * 11)) * sweep + 0.09 * cos(a * 4);
      const drop = Math.min(oy, 0.8 + rand() * 8.7);
      s.patch(1, 3, (w, v) => [
        ox + (w - 0.5) * 0.021 * (1 - v) + 0.16 * v * v,
        oy - drop * v,
        oz + 0.09 * v,
        0.4,
        0.18,
        0.31 + v * 0.52,
      ]);
    }
  }
}

// Burnt, split leaf scales and incandescent flecks carried by one dust knot.
function cinder(s: Shell) {
  const rand = randomStream(306);
  const stage = s.stage;
  const pods = stage + 2;
  // Charred open seed cases rise through a helix of lighter scales. Their
  // bright inner coals can be seen through splits in the blackened lip.
  for (let j = 0; j < pods; j++) {
    const phi = j * 2.4;
    const x = cos(phi) * 0.32,
      z = sin(phi) * 0.34,
      y = 4 + (21 * (j + 0.5)) / pods;
    const width = 0.13 + 0.039 * stage;
    const root: Point = [x, y - 0.47, z];
    s.patch(
      12,
      6,
      (u, v) => {
        const a = turn * u + 0.81 * v;
        const r = width * (0.09 + sin(PI * v * 0.94)) * (1 - 0.21 * cos(3 * a));
        return [
          x + r * cos(a),
          y - 3.7 + v * 6.7 + v * v * 1.86 * cos(3 * a),
          z + r * sin(a),
          0.11 + 0.21 * v,
          0.16,
          v === 1 ? 1.24 : 0.06,
        ];
      },
      root,
    );
    s.spar(root, [x + 0.24 * sin(phi), y + 5.7 + stage * 3.71, z + 0.22 * cos(phi)], 1.14 + 0.48 * stage);
    if (stage) s.spar(root, [x - 0.17 * cos(phi), y + 7.1, z + 0.19 * sin(phi)], 1.04);
    if (stage === 2) s.spar(root, [x + 0.26 * sin(phi), y + 6.17, z - 0.21 * cos(phi)], 1.14);
  }
  for (let j = 0; j < 103; j++) {
    const a = rand() * turn,
      r = 0.08 + 0.73 * Math.sqrt(rand()),
      y = 3 + rand() * 22;
    const k = 0.12 + pow(rand(), 3) * 1.42,
      heat = pow(rand(), 3);
    const blade = rand() * turn;
    s.patch(
      3,
      2,
      (u, v) => {
        const across = (u - 0.5) * k * 0.14 * (v === 0.5 ? 1 : 0.19),
          bend = (v - 0.5) * k * 0.21;
        return [
          r * cos(a) + across * cos(blade) - bend * sin(blade),
          y + k * (v * 2.22 + sin(u * PI) * 0.48),
          r * sin(a) + across * sin(blade) + bend * cos(blade),
          0.14 + heat,
          v === 1 ? 0.22 : 0,
          u === 0 || v === 0 ? 0.74 + heat * 2.5 : heat * 0.53,
        ];
      },
      [r * cos(a), y, r * sin(a)],
    );
  }
}

// Overlapping radial mantle plates; each tassel starts under its own fold.
function veil(s: Shell) {
  const rand = randomStream(728);
  const stage = s.stage;
  // A thrumming inner bell is visible through the independently folded
  // outer veil. The crystal collar sits half inside the converging plates.
  s.patch(24, 9, (u, v) => {
    const a = turn * u + 0.54 * v;
    const r = (0.11 + 0.36 * sin(v * PI)) * (1 + 0.12 * cos(6 * a));
    return [r * cos(a), 24 + v * 22, r * sin(a), 0.23, 0.11, 0.21 + 0.34 * pow(cos(6 * a), 6)];
  });
  s.spar([0, 41.72, 0], [0.16, 51.39 + stage * 4.6, -0.14], 1.82 + 0.83 * stage);
  for (let i = 0; i < 4 + stage * 3; i++) {
    const a = (turn * i) / (4 + stage * 3),
      dx = cos(a),
      dz = sin(a);
    const radial = 0.41 + 0.18 * stage;
    const root: Point = [dx * 0.28, 45.83, dz * 0.28];
    const length = 4.06 + stage * 3.2 + 1.62 * sin(1.72 * i);
    s.spar(root, [dx * radial, 45.83 + length, dz * radial], 0.91 + 0.38 * stage);
    if (stage === 2) s.spar(root, [0.69 * dx + 0.06, 48.38 + 2.71 * sin(i), 0.69 * dz - 0.07], 0.72);
  }
  for (let j = 0; j < 15; j++) {
    const start = (j * turn) / 15,
      depth = 14 + rand() * 6;
    s.patch(7, 9, (u, v) => {
      const a = start + (u - 0.5) * 0.64 + v * 0.64,
        fold = sin(PI * u);
      const r = sin(v * 1.84) * (0.68 + 0.12 * fold + 0.04 * sin(3 * a));
      const hem = v * v * v * (3.7 * fold - (1.21 + 0.47 * stage) * sin(3 * a));
      return [
        r * cos(a),
        48 - depth * (1 - cos(v * 1.59)) + hem,
        r * sin(a),
        0.12 + 0.53 * fold,
        0.26 * (1 - fold),
        (u === 0 ? 0.69 : 0.029) + (v === 1 ? 0.91 : 0.012),
      ];
    });
    for (let k = 0; k < 3; k++) {
      const a = start + 0.86 + k * 0.12,
        radius = 0.21 + 0.15 * k;
      const drop = 17 + rand() * 17;
      s.patch(2, 12, (u, v) => {
        const angle = a - 0.8 * v + 0.17 * sin(v * 9 + j);
        const r = radius + v * (0.2 * sin(v * 7 + k) + 0.066) + sin(PI * u) * 0.03;
        const w = (u - 0.5) * (0.19 - k * 0.05) * (1 - v * v);
        return [
          r * cos(angle) - w * sin(angle),
          37 - drop * v,
          r * sin(angle) + w * cos(angle),
          0.4,
          0.07,
          (u === 0 ? 0.79 : 0.09) + v * v * 0.33,
        ];
      });
    }
  }
}

export function colonyShell(row: Species, grade: MasterGrade = 'medium'): T.BufferGeometry {
  const shell = new Shell(grade, row.kind === 'volume' ? 18 : 1);
  if (basinSpecies(row)) return colony(shell, row.id);
  if (kilnSpecies(row)) return kilnColony(shell, row.id);
  switch (row.id) {
    case 'Resin':
      resin(shell);
      break;
    case 'Moss':
      moss(shell);
      break;
    case 'Slick':
      slick(shell);
      break;
    case 'Brume':
      brume(shell);
      break;
    case 'Cinder':
      cinder(shell);
      break;
    case 'Veil':
      veil(shell);
      break;
  }
  return shell.geometry();
}
