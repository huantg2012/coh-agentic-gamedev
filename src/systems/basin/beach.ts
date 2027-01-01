import { dressingRadius, habitatClearance } from '../crystal/habitat-ground';
import { drapeInstance } from '../crystal/terrain-drape';
import * as T from 'three';
import { TileType } from '@/types/game-types';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import { randomStream } from '../crystal/forest';
import { FieldBatch, fieldCellSize, fieldBounds } from '../crystal/forest-batch';
import { Clay, cos, sin, TAU, paint, type Point } from '../cinder/craft';
import { ringlet } from './calcium';

type Dice = () => number;
// Origin at the hinge, +Z across the lip. A cup develops from one mantle.
// The lip is returned round the back and real ribs interrupt every annulus.
export function cup(
  g: Clay,
  p: Point,
  w: number,
  d: number,
  h: number,
  angle: number,
  phase: number,
  res: number = 24,
  closed = false,
) {
  const layers = res > 30 ? 12 : res > 16 ? 6 : 3;
  const ribs = res > 30 ? 13 : res > 16 ? 8 : 4;
  const shape = (u: number, t: number, back: number): Point => {
    const a = (u - 0.5) * 2.67;
    const scallop = cos(u * TAU * ribs + phase);
    const frill = 0.58 * scallop + 0.38 * cos(43 * u + phase * 0.79) + 0.18 * cos(94 * u);
    const v = t * (1 + 0.037 * frill + 0.063 * sin(12 * u + phase));
    const x = w * v * sin(a) * (1 + 0.081 * sin(t * 5.9 + phase));
    const z = d * (v * (0.34 + 0.66 * cos(a)) + 0.021 * sin(t * 16 + phase) * v);
    const r = t * t * (0.26 + 0.67 * cos(a));
    const corrugation = 0.126 * frill * v + 0.027 * sin(v * 31 + u * 3) * v;
    const y =
      h *
      (t * (1.12 + 0.29 * scallop * 0.13) -
        1.61 * (1 - t) * r +
        (0.38 * cos(a * 2.43 + Math.PI) + 0.31) * v +
        corrugation -
        back * (0.13 + 0.17 * sin(t * 3)));
    return [p[0] + x * cos(angle) + z * sin(angle), p[1] + y, p[2] - x * sin(angle) + z * cos(angle)];
  };
  const faceLayers: number[][][] = [];
  for (let side = 0; side < (closed ? 2 : 1); side++) {
    const rows: number[][] = [];
    for (let j = 0; j <= layers; j++) {
      const t = j / layers,
        row: number[] = [];
      for (let i = 0; i <= res; i++) {
        const u = i / res;
        const light =
          0.63 +
          0.32 * t +
          0.24 * cos(u * TAU * ribs + phase) +
          0.14 * cos(t * 32.73 + phase + 0.43 * cos(u * 6.28));
        const c = paint(side ? 0x65493d : 0x773447).lerp(
          paint(side ? 0xc6b79c : 0xeab69e),
          Math.min(1, 0.92 * t + 0.14 * sin(u * 14 + phase)),
        );
        if (j === layers) c.lerp(paint(0xefe4cf), 0.54);
        row.push(g.point(shape(u, t, side), c.multiplyScalar(light), u, t));
        if (j && i) {
          const prev = rows[j - 1]!;
          if (side) g.face(prev[i - 1]!, prev[i]!, row[i]!, row[i - 1]!);
          else g.face(prev[i]!, prev[i - 1]!, row[i - 1]!, row[i]!);
        }
      }
      rows.push(row);
    }
    faceLayers.push(rows);
  }
  if (closed) {
    const front = faceLayers[0]!,
      back = faceLayers[1]!;
    for (const i of [0, res])
      for (let j = 1; j <= layers; j++)
        g.face(front[j - 1]![i]!, front[j]![i]!, back[j]![i]!, back[j - 1]![i]!);
    for (let i = 1; i <= res; i++)
      g.face(front[layers]![i - 1]!, front[layers]![i]!, back[layers]![i]!, back[layers]![i - 1]!);
  }
}

// Low articulated limpet, radial enamel with an eccentric apex.
export function limpet(g: Clay, p: Point, r: number, y: number, a: number, n = 16) {
  let last: number[] = [];
  for (let j = 0; j <= 3; j++) {
    const row: number[] = [];
    const top = [0, 0.47, 0.85, 1][j]! * y;
    for (let i = 0; i <= n; i++) {
      const u = (i * TAU) / n;
      const rim = r * (1.06 - (j / 3) ** 1.46 * 0.991) * (0.88 + 0.09 * cos(8 * u) + 0.04 * sin(u * 3));
      const v: Point = [
        p[0] + cos(u) * rim + top * cos(a) * 0.31,
        p[1] + top,
        p[2] + sin(u) * rim + top * sin(a) * 0.31,
      ];
      const color = paint(
        j === 2 ? 0xf2d9bb : j === 1 ? 0xb8977f : j ? 0x845d50 : 0x624739,
        0.61 + 0.46 * (i % 2) + 0.22 * cos(a + u),
      );
      row.push(g.point(v, color, i / n, j / 3));
      if (i && j) g.face(last[i]!, last[i - 1]!, row[i - 1]!, row[i]!);
    }
    last = row;
  }
}

export function beachCluster(kind: number) {
  const rand = randomStream(0x9b + kind * 27);
  const g = new Clay();
  if (kind === 0) {
    cup(g, [0, -0.21, -2.81], 3.38, 6.91, 1.68, 0.14, 0.13, 20, true);
    cup(g, [0.72, -0.27, -3.28], 2.86, 6.1, 2.32, -0.13, 1.71, 17);
    limpet(g, [-2, 0, -0.7], 1.3, 1.17, 0.5);
    ringlet(g, rand, [2, 0.2, -2], 0.86, 1.15, 0xa18a7c);
  } else if (kind === 1) {
    for (let i = 0; i < 5; i++) {
      const a = (TAU * i) / 5;
      limpet(g, [cos(a) * 1.68, -0.25, sin(a) * 1.17], 0.66 + rand() * 0.72, 0.51 + rand() * 0.89, a, 12);
    }
    ringlet(g, rand, [0, 0, 0], 1.3, 1.81, 0xaa917f);
  } else if (kind === 2) {
    for (let i = 0; i < 13; i++) {
      const a = TAU * rand(),
        x = rand() * 3,
        z = rand() * 1.33;
      const [s, c] = [sin(a), cos(a)];
      const f = 0.11 + rand() * 0.32,
        h = 1.34 + rand() ** 2 * 3.31;
      const tone = paint(i % 2 ? 0x8b4543 : 0x7a5334, 0.81 + rand() * 0.63);
      let l: Point = [x, -0.17, z],
        r: Point = [x + c * f, -0.17, z - s * f];
      for (let j = 0; j < 4; j++) {
        const v = (j + 1) / 4;
        const X = x + s * (h * 0.37 * v) + v * v,
          Y = h * v,
          Z = z + c * v * v;
        const A: Point = [X, Y, Z],
          B: Point = [X + c * f * (1 - v * 0.89), Y, Z - s * f * (1 - v * 0.89)];
        g.quad(l, r, B, A, paint(tone, 0.41 + v * 0.33), tone);
        l = A;
        r = B;
      }
    }
    cup(g, [-1, -0.33, 0], 1.94, 4, 1.21, 1.46, 2.18, 10);
  } else {
    for (let i = 0; i < 5; i++) {
      const x = (rand() - 0.5) * 17,
        z = rand() * 6;
      const f = 0.31 + rand() * 1.13;
      cup(g, [x, -0.18, z], f, 1.73 * f, 0.26 * f + 0.14, rand() * TAU, 1, 6);
    }
  }
  return g.geometry();
}

function sediment(
  world: MasterWorld,
  rand: Dice,
  add: (kind: number, x: number, y: number, z: number, scale: number, a: number) => void,
) {
  for (const mesh of world.meshes) {
    const { x, y, width, length, rotation } = mesh.spec;
    const solid = !!mesh.spec.blocking;

    const along = (u: number, v: number) =>
      [x + u * cos(rotation) - v * sin(rotation), y + u * sin(rotation) + v * cos(rotation)] as const;
    // Long cross beds are grown out of the native shoulders. Tops remain
    // low on the walkable fan; the shared mesh still defines the passage.
    for (const side of [-1, 1]) {
      for (let j = 0; j < length; j += 9 + rand() * 11) {
        const t = j / length;
        const [X, Z] = along(
          j - 0.5 * length,
          side * (0.27 + 0.19 * sin(t * Math.PI) + 0.23 * (rand() - 0.5)) * width,
        );
        add(
          0,
          X,
          -0.61,
          Z,
          (1.11 + rand() * 1.6) * (solid ? 1 : 0.44),
          -rotation + side * (0.66 + rand() * 1.59),
        );
        add(1, X + rand() * 8, -0.2, Z + rand() * 6, 1.18 + rand() ** 2 * 2.21, rand() * TAU);
      }
    }
  }
}

export function tideline(scene: T.Scene, world: MasterWorld, mat: T.Material) {
  const { tileMap: map, seed } = world.layout;
  const rand = randomStream(seed ^ 0x4fc62);
  const w = map.cols * map.tileSize,
    h = map.rows * map.tileSize;
  const entries = new Map<number, number[][]>();
  const size = fieldCellSize;
  const add = (kind: number, x: number, y: number, z: number, scale: number, a: number) => {
    const key = kind + 4 * (Math.floor(x / size) + 64 * Math.floor(z / size));
    const dst = entries.get(key);
    const item = [x, y, z, scale, a];
    if (dst) dst.push(item);
    else entries.set(key, [item]);
  };
  const small = (x: number, z: number, k: number) => {
    const a = rand() * TAU;
    for (let i = 0; i < k; i++) {
      const r = rand() ** 0.83 * 11;
      const X = x + r * cos(a + i * 2.71),
        Z = z + r * sin(a + i * 2.71);
      const kind = rand() < 0.24 ? 2 : rand() < 0.62 ? 1 : 0;
      add(kind, X, -0.24, Z, 0.31 + rand() ** 1.22 * 0.92, rand() * TAU);
    }
    add(3, x, 0.02, z, 1 + rand(), a);
  };
  for (let i = 0; i < (w * h) / 921; i++) {
    const x = rand() * w,
      z = rand() * h;
    if (map.tiles[Math.floor(z / map.tileSize)]?.[Math.floor(x / map.tileSize)] !== TileType.FLOOR) continue;
    const f =
      sin(x * 0.065 + sin(z * 0.021)) + cos(z * 0.115 + sin(x * 0.033)) + 0.37 * cos(z * 0.071 - x * 0.17);
    if (f > 1.12) small(x, z, 4);
    if (f > 0.07) add(3, x, -0.11, z, 0.39 + rand() * 0.54, -0.57 + rand() * 0.91);
  }
  for (const hollow of world.crystalSpace!.hollows) {
    for (const [a, b, x, z] of hollow.edges) {
      const r = 0.51 + rand() * 1.12;
      const X = (a + x) * 0.5 + (z - b) * r,
        Z = (b + z) * 0.5 - (x - a) * r;
      if (rand() < 0.41) small(X, Z, 4);
      if (rand() < 0.42) add(0, X, 0.13, Z, 0.72 + rand() ** 2 * 1.85, rand() * TAU);
      if (rand() < 0.29) add(1, X, 0.35, Z, 0.61 + rand() * 1.33, rand() * TAU);
    }
  }
  sediment(world, rand, add);
  const parts = Array.from({ length: 4 }, (_, k) => beachCluster(k));
  const clearance = habitatClearance(world.surface);
  const radii = clearance && parts.map(dressingRadius);
  const line = new T.Group();
  line.name = 'basin/strandline';
  line.matrixAutoUpdate = false;
  scene.add(line);
  const batches: { m: FieldBatch; x: number; z: number }[] = [];
  const matrix = new T.Matrix4(),
    s = new T.Vector3();
  for (const [key, items] of entries) {
    const part = ((key % 4) + 4) % 4;
    const cell = Math.floor(key / 4);
    const blocked = clearance && radii &&
      items.map((q) => clearance(q[0]!, q[2]!) < 1.01 * q[3]! * radii[part]!);
    const count = items.length - (blocked?.filter(Boolean).length ?? 0);
    if (!count) {
      // Consume the same height, colour and brightness draws as a visible batch.
      for (let i = 0; i < items.length * 3; i++) rand();
      continue;
    }
    const m = new FieldBatch(parts[part]!, mat, count);
    m.name = 'basin/midden';
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.enableTiles();
    const box = fieldBounds(m.name, m.geometry)!;
    let slot = 0;
    items.forEach((q, i) => {
      const unit = q[3]!;
      matrix
        .makeRotationY(q[4]!)
        .scale(s.set(unit, unit * (0.79 + rand() * 0.22), unit))
        .setPosition(q[0]!, q[1]!, q[2]!);
      const color = paint(rand() > 0.63 ? 0x947275 : 0xc1bdb9, 0.44 + 0.49 * rand());
      if (blocked?.[i]) return;
      if (world.surface) drapeInstance(matrix, world.surface, true);
      m.setMatrixAt(slot, matrix);
      m.setColorAt(slot, color);
      m.include(slot++, box.clone().applyMatrix4(matrix), matrix);
    });
    batches.push({ m, x: ((cell % 64) + 0.5) * size, z: (Math.floor(cell / 64) + 0.5) * size });
    line.add(m);
  }
  return (x: number, z: number, walk: boolean) => {
    for (const { m, x: X, z: Z } of batches) {
      m.visible =
        Math.max(0, Math.abs(x - X) - 0.5 * size) ** 2 + Math.max(0, Math.abs(z - Z) - 0.5 * size) ** 2 <
        (walk ? 193 : 355) ** 2;
    }
  };
}
