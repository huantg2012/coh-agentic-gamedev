import * as T from 'three';
import type { CreatureLevel } from './creature-lod';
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
  private seams: number[] = [];
  readonly stage: number;
  constructor(
    grade: MasterGrade,
    private readonly horizontal: number,
    private readonly level: CreatureLevel,
  ) {
    this.stage = grade === 'low' ? 0 : grade === 'medium' ? 1 : 2;
  }

  get distant() {
    return this.level >= 1;
  }
  get remote() {
    return this.level === 2;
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
      this.remote,
    );
  }

  // At long range choose rings and spans for each anatomical part.
  // In particular, the 19-fold bells need a full 38 samples round the rim.
  patch(cols: number, rows: number, remote: [number, number], sample: Sample, rigid?: Point) {
    if (this.remote) [cols, rows] = remote;
    else if (this.distant) {
      if (cols > 3) cols = Math.max(3, Math.round(cols * 0.58));
      if (rows > 3) rows = Math.max(3, Math.round(rows * 0.55));
    }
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
        if (c === cols) {
          const at = (i - cols) * 3;
          if (
            Math.abs(x - this.xyz[at]!) + Math.abs(y - this.xyz[at + 1]!) + Math.abs(z - this.xyz[at + 2]!) <
            0.00001
          )
            this.seams.push(i - cols, i);
        }
        if (r && c) {
          const a = i - cols - 2;
          // Omit the zero-area half of a quad where the ring ends in a point.
          if (!this.remote || !this.samePoint(a, a + 1)) this.indices.push(a, a + 1, i);
          if (!this.remote || !this.samePoint(i, i - 1)) this.indices.push(a, i, i - 1);
        }
      }
    }
  }

  private samePoint(a: number, b: number) {
    for (let k = 0; k < 3; k++)
      if (Math.abs(this.xyz[3 * a + k]! - this.xyz[3 * b + k]!) > 1e-6) return false;
    return true;
  }

  geometry() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('layers', new T.Float32BufferAttribute(this.layers, 3));
    geo.setAttribute('anchor', new T.Float32BufferAttribute(this.anchor, 4));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const normal = geo.getAttribute('normal');
    const left = new T.Vector3(),
      right = new T.Vector3();
    for (let j = 0; j < this.seams.length; j += 2) {
      const a = this.seams[j]!,
        b = this.seams[j + 1]!;
      left.fromBufferAttribute(normal, a).add(right.fromBufferAttribute(normal, b)).normalize();
      if (left.lengthSq() < 0.5) continue;
      normal.setXYZ(a, left.x, left.y, left.z);
      normal.setXYZ(b, left.x, left.y, left.z);
    }
    return geo;
  }
}

// Amber pods with stretched tips. The webbing and the low root runners
// overlap gradually, so the base doesn't end in a row of cut cylinders.
function resin(s: Shell) {
  const k = s.stage;
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4,
      w = i ? 1.76 + 0.31 * cos(4 * i) : 3.34;
    const r = i ? 3.86 : 0,
      h = i ? 7.16 + 1.36 * cos(3 * i) + k * 0.45 : 11.29 + 0.42 * k;
    s.patch(i ? 9 : 18, i ? 6 : 10, i ? [5, 3] : [8, 5], (u, v) => {
      const phase = turn * u + 0.34 * v;
      const vein = pow((1 + cos(7 * phase)) * 0.5, 3);
      const d =
        w * pow(sin(PI * v), 0.65) * (1.63 - 1.37 * v) * (1 - 0.078 * vein + 0.032 * sin(phase * 5 + 22 * v));
      return [
        r * cos(a) + cos(phase) * d + 3.12 * v ** 5 * sin(2.13 + i),
        0.42 + v * h,
        r * sin(a) + sin(phase) * d + 0.8 * v * v,
        0.79 + 0.18 * v,
        0.14 * vein,
        0.19 + 0.28 * vein + 0.22 * v,
      ];
    });
  }
  for (let i = 0; i < 12; i++) {
    if (s.remote && i % 3 === 1) continue;
    const a = i * 2.39;
    const d = 4.51 + 2.61 * sin(i * 0.82);
    s.patch(3, 5, [1, 2], (u, v) => {
      const w = (u - 0.5) * (1.61 - 1.49 * v);
      const angle = a + 0.61 * sin(v * 4.3 + i) + w * (0.46 - 0.31 * v);
      const r = 1.17 + v * d;
      return [
        r * cos(angle),
        0.06 + (6.22 + 0.64 * sin(i)) * (1 - v) ** 3 + 0.54 * sin(u * PI),
        r * sin(angle),
        0.18,
        0.085,
        0.12 * (1 - v),
      ];
    });
  }
  s.spar([0.72, 4.8, 0.39], [4.13, 9.05 + k * 0.79, 1.53], 1.014 + 0.12 * k);
  if (k) s.spar([-0.74, 4.45, -0.51], [-3.51, 8.67, -1.77], 0.82);
  if (k === 2) s.spar([-0.14, 6.41, 0.31], [-1.59, 12.56, 1.1], 0.91);
}

// Funnel-shaped leaves. The raised midrib continues down the stem, and
// the thin outer lip opens into an asymmetric, fluted fan.
function moss(s: Shell) {
  const k = s.stage;
  for (let j = 0; j < 3; j++) {
    const theta = j * 2.39;
    const h = j ? 5.16 + 1.67 * sin(j * 2.6) + k * 0.53 : 10.46 + 0.48 * k;
    const radius = j ? 2.93 : 5.61;
    s.patch(j ? 14 : 30, j ? 6 : 9, j ? [5, 2] : [10, 4], (u, v) => {
      const a = turn * u + theta + 0.22 * sin(v * PI);
      const rib = 0.51 + 0.49 * cos(12 * turn * u);
      const flare = v ** 3.54;
      const r =
        radius *
        (0.173 + 0.076 * (1 - v) + 0.69 * flare + 0.058 * pow(v, 2) * sin(a * 3)) *
        (0.92 + 0.114 * clamp01(rib));
      const arc = cos(a) * r * 0.28 + 0.82 * sin(a * 4) * v * v;
      return [
        r * cos(a) + v * 2.23 * cos(theta),
        0.52 + h * v + v * arc + 0.181 * rib,
        r * sin(a) + v * 2.08 * sin(theta),
        0.38 + 0.47 * v,
        0.26 + 0.57 * v,
        0.067 + 0.28 * rib * v,
      ];
    });
  }
  for (let j = 0; j < (s.remote ? 6 : 7); j++) {
    const a = j * 2.39;
    s.patch(4, 5, [1, 3], (u, v) => {
      const w = (u - 0.5) * 3.6 * sin(v * PI) ** 0.52;
      const r = 0.57 + v * 6.48;
      return [
        r * cos(a) - w * sin(a),
        0.16 + 3.16 * sin(v * 2.32) + 0.59 * sin(u * 6 + 2 * v),
        r * sin(a) + w * cos(a),
        0.42,
        0.16,
        0.09,
      ];
    });
  }
  s.spar([1.16, 4.44, 1.17], [-2.76, 8.88, -0.97], 1.07);
  if (k) s.spar([1.24, 5.24, 1.21], [4.46, 8.29, 1.91], 0.81);
  if (k === 2) s.spar([1.43, 5.83, 1.53], [0.31, 12.72, 3.32], 1.06);
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// Blood crescents grow from long pooled roots and hook back over the
// footprint. Perforations, radial veins and the wet rim follow the curve.
function slick(s: Shell) {
  const k = s.stage;
  for (let j = 0; j < 4 + k; j++) {
    const f = j ? 0.47 + 0.27 * cos(2.4 * j) : 1;
    const off = j ? cos(j * 2.39) * 3.74 : 0;
    const z = j ? sin(j * 2.39) * 3.77 : 0;
    function point(u: number, v: number): Point {
      const a = v * 3.34 - 0.54;
      const w = (u - 0.5) * (2.95 + 1.47 * sin(v * PI)) * (1 - v ** 2) * (0.94 + 0.112 * sin(36 * v + 3 * j));
      const r = 5.63 + w;
      return [
        off + (r * sin(a) - 1.49 - 1.81 * v ** 4) * f,
        0.19 + (5.72 - r * cos(a) + 1.36 * v) * f,
        z + (0.71 * sin(u * PI) + w * 0.56 + 0.83 * sin(a * 2.6)) * f,
      ];
    }
    s.patch(j ? 5 : 9, j ? 9 : 15, j ? [2, 5] : [4, 7], (u, v) => [
      ...point(u, v),
      0.44 + 0.52 * sin(u * PI),
      0.043 + u ** 5 * 0.57,
      0.12 + 0.23 * (1 - u) ** 3,
    ]);
    if (j <= k) {
      const root = point(0.48, 0.25);
      s.spar(
        [root[0] - 0.35, root[1] - 0.57, root[2] - 0.14],
        [root[0] + 3.24 * f, root[1] + 5.21 * f, root[2] + 0.47 * f],
        0.92 * f,
      );
    }
  }
}

// One wave follows each moving fog lobe. A fine thread follows both lips
// of the main foil, instead of duplicating the entire wave along the bank.
function brume(s: Shell) {
  const k = s.stage;
  function crest(u: number, v: number): Point {
    const q = (v - 0.5) * 1.59;
    const w = (u - 0.5) * sin(PI * v) ** 0.37;
    const z = 0.41 * sin(v * 5.3) + w * (0.51 + 0.18 * cos(6.28 * v));
    return [
      q + 0.07 * sin(PI * u),
      7.41 + 3.61 * sin(5.58 * v - 0.73) + w * (13.32 + 3.6 * cos(PI * v)) + 0.54 * sin(29 * u + v * 5),
      z,
    ];
  }
  s.patch(10, 25, [5, 12], (u, v) => [...crest(u, v), 0.53, 0.57 + 0.23 * u, 0.24 + 0.31 * sin(PI * v)]);
  const rand = randomStream(3721);
  for (let i = 0; i < 13; i++) {
    const x = i % 2 ? -0.23 * rand() : 1 + 0.16 * rand();
    if (s.remote && i % 3 === 1) continue;
    s.patch(1, 17, [1, 8], (u, v) => {
      const q = crest(x, v);
      return [
        q[0] + 0.042 * sin(8 * v + i),
        q[1] + u * 0.14 + 0.76 * sin(6 * v + i),
        q[2] + 0.014 * u,
        0.51,
        0.74,
        0.36,
      ];
    });
  }
  for (let i = 0; i <= k; i++) {
    const base = crest(0.54, 0.38 + 0.13 * i);
    s.spar(
      [base[0], base[1] - 0.39, base[2]],
      [base[0] + 0.31, base[1] + 3.81, base[2] - 0.18],
      0.79 + 0.11 * i,
    );
  }
}

// Small paired fore- and hindwings share a body anchor. Do not duplicate
// a hero moth for every ember in a swarm.
function cinder(s: Shell) {
  const k = s.stage;
  const rand = randomStream(371);
  for (let i = 0; i < 14 + k * 6; i++) {
    const hero = i < 3;
    const a = i * 2.38;
    const d = 0.39 + 0.42 * rand();
    const q: Point = [d * cos(a), 4.26 + 24.7 * rand(), d * sin(a)];
    const r = hero ? 0.31 - 0.053 * i : 0.036 + 0.077 * rand();
    const yaw = (hero ? 0.36 : 0.81) * sin(i * 2.71);
    if (s.distant && !hero && i % 2) continue;
    function local(x: number, y: number, z: number): Point {
      return [
        q[0] + (cos(yaw) * x - sin(yaw) * z) * r,
        q[1] + 18 * y * r,
        q[2] + (cos(yaw) * z + sin(yaw) * x) * r,
      ];
    }
    for (const side of [-1, 1])
      for (let wing = 0; wing < (hero ? 2 : 1); wing++) {
        s.patch(
          hero ? 4 : 2,
          hero ? (s.distant ? 2 : 3) : 1,
          [2, 1],
          (u, v) => {
            const x = side * v * (wing ? 0.68 : 1.24) * (0.61 + 0.48 * sin(u * 2.63));
            const y = (u - 0.41) * (0.31 + 0.49 * v) + 0.37 * v - 0.42 * wing;
            const p = local(x, y, 0.18 * v - 0.12 * u - 0.41 * wing);
            return [...p, 0.93, 0.63 * u, 0.26 + 0.76 * v ** 3];
          },
          q,
        );
      }
    if (s.remote && !hero) continue;
    s.patch(
      4,
      hero ? 4 : 2,
      [3, 3],
      (u, v) => {
        const w = 0.104 * sin(PI * v);
        return [...local(w * cos(turn * u), v - 0.56, w * sin(turn * u)), 0.31, 0.24, 0.69];
      },
      q,
    );
  }
  for (let i = 0; i < 31 + 10 * k; i++) {
    const a = 0.74 * i,
      d = 0.16 + 0.46 * rand();
    const x = cos(a) * d,
      z = sin(a) * d,
      y = 5 + 23 * rand();
    if (s.distant && i % (s.remote ? 6 : 3)) continue;
    s.patch(1, 1, [1, 1], (u, v) => [x + 0.024 * u, y + 0.41 * v, z + 0.019 * v, 0.94, 0.87, 1.67], [
      x,
      y,
      z,
    ]);
  }
  s.patch(12, 6, [6, 3], (u, v) => {
    const d = 0.161 * sin(PI * v);
    return [cos(turn * u) * d, 9.1 + 9.3 * v, sin(turn * u) * d, 0.17, 0.21, 0.31];
  });
  for (let i = 0; i <= k; i++)
    s.spar([0, 13.72, 0], [0.174 * cos(i * 2.39), 22.1 + k * 1.19, 0.225 * sin(i * 2.39)], 1.16);
}

// Thin, relatively flat purple sail. Long streamers point downstream,
// leaving clear air between the central oral arms and the peripheral silk.
function veil(s: Shell) {
  const k = s.stage;
  s.patch(76, 10, [38, 5], (u, v) => {
    const a = turn * u;
    const fin = 0.5 + 0.5 * cos(19 * a);
    const r = 0.77 * v * (0.93 + 0.071 * fin);
    const y = 42.71 + 1.32 * sin(4 * a) * v ** 2 + 1.91 * fin * v - 3.66 * v ** 5;
    return [
      r * cos(a),
      y - 4 * cos(a) * v,
      r * sin(a),
      0.31 + 0.34 * v,
      0.22 + 0.41 * fin,
      0.14 + 0.42 * fin + 0.39 * (1 - v),
    ];
  });
  s.patch(20, 8, [11, 4], (u, v) => {
    const a = turn * u,
      d = 0.18 * sin(PI * v);
    return [d * cos(a), 34.86 + 10.38 * v, d * sin(a), 0.68, 0.72, 0.83];
  });
  for (let j = 0; j < 5 + k; j++) {
    const a = (turn * j) / (5 + k);
    s.patch(5, 18, [3, 10], (u, v) => {
      const r = 0.186 + 0.071 * sin(13 * v + j),
        w = (u - 0.5) * 0.238 * (1 - 0.81 * v);
      const x = r * cos(a) + 0.74 * v * v + w + 0.047 * cos(26 * v + 9 * u);
      const y = 39.76 - (32.14 + 3.66 * sin(j)) * v + 1.43 * cos(u * 11 + v * 23);
      return [x, y, r * sin(a) + 0.19 * sin(8 * v + j) + w * 0.48, 0.56, 0.37, 0.13 + 0.49 * absEdge(u)];
    });
  }
  for (let i = 0; i < 28 + 5 * k; i++) {
    if (s.distant && i % 2) continue;
    const a = 2.39 * i,
      r = 0.26 + 0.25 * sin(i * 0.62);
    s.patch(1, 15, [1, 7], (u, v) => [
      r * cos(a) + 0.71 * v * v + 0.13 * sin(v * 9 + i) + 0.014 * u,
      41.42 - v * (19.16 + 13 * sin(i * 4)),
      r * sin(a) + 0.17 * sin(11 * v + i) + 0.011 * u,
      0.47,
      0.67,
      0.46,
    ]);
  }
  for (let i = 0; i <= k; i++)
    s.spar([0.025, 39.73, 0.02], [0.51 - 0.24 * i, 46.36 + 1.71 * i, -0.21 + i * 0.24], 1.09);
}
const absEdge = (x: number) => Math.abs(x * 2 - 1);

const skins = new WeakMap<Species, Map<string, T.BufferGeometry>>();
// Only the motion attribute changes per host. Share immutable vertex/index
// streams between identical species, grades and LODs in a dense field.
export function colonyShell(
  row: Species,
  grade: MasterGrade = 'medium',
  level: CreatureLevel = 0,
): T.BufferGeometry {
  let table = skins.get(row);
  if (!table) skins.set(row, (table = new Map()));
  const key = grade + level;
  let source = table.get(key);
  if (!source) table.set(key, (source = makeShell(row, grade, level)));
  const geometry = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(source.index);
  return geometry;
}
function makeShell(row: Species, grade: MasterGrade, level: CreatureLevel): T.BufferGeometry {
  const shell = new Shell(grade, row.kind === 'volume' ? 18 : 1, level);
  // Young growth at the common root hides the contact with the live mat.
  if (row.kind === 'paint') {
    const count = shell.remote ? 2 : shell.distant ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const a = 2.397 * i,
        d = 4.36 + 1.36 * sin(4 * i);
      const w = 0.97 + 0.47 * cos(7 * i);
      shell.patch(4, 3, [4, 2], (u, v) => {
        const r = w * sin(PI * v) ** 0.56;
        return [
          cos(a) * d + r * cos(turn * u),
          0.14 + v * 2.62 * w,
          sin(a) * d + r * sin(turn * u),
          0.16,
          0.27,
          0.051,
        ];
      });
    }
  }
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
