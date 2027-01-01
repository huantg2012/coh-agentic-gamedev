import * as T from 'three';
import {
  deckPoint,
  deckRise,
  groundHeight,
  type RiftSurface,
  type RiftBlock,
  type RiftDeck,
} from '@/generation/world-study/rift-surface';
import { finishes, Parts, type Point, type Vertex } from './rift-site-parts';
import { cargoPlanks, crateLids, roofDivisions, roofLift } from './rift-roof';
export { bindStructureWeather } from './rift-site-parts';

/** The workshop and the field build the same three batches. All dimensions
 * are in plan units. No extra collision, lights, textures or animation. */
export type Construction = Pick<
  RiftSurface,
  'cols' | 'rows' | 'unit' | 'heights' | 'decks' | 'structures' | 'districts'
>;

export function buildRiftStructures(s: Construction, separateLoad = false) {
  const profile = s.districts.archetype,
    c = finishes[profile];
  const frame = new Parts(),
    inlay = new Parts(),
    deck = new Parts();
  // Material and coordinates are identical on the inspection turntable.
  // Only the turntable asks to lift the cargo out of its retaining frame.
  const cargo = separateLoad ? new Parts() : frame;
  const grove = profile === 'grove',
    kiln = profile === 'ridge';
  const lift = (x: number, z: number, h: number): Vertex => [x, groundHeight(s, x, z) + h, z];

  // The feet of wet ribs, and hardware below the high-water line.
  function shell(p: Point, x: number, z: number, y: number) {
    for (const [i, dx, dy, r] of [
      [0, -1.53, 0.74, 1.07],
      [1, 0.26, 2.06, 1.52],
      [2, 1.5, -0.2, 0.96],
      [3, -0.29, -0.41, 0.76],
    ] as const)
      frame.boss(p, x + dx, z, y + dy, r, 1 + i * 0.16, c.core, i % 2 ? c.pitch : c.ore);
  }

  /** Round over a bark roof, fold an iron roof around a vent, or turn up a
   * salvaged hull at both ends. The six-unit lintel includes every fitting.
   * Its bearing face always stays above the keeper's passage and window. */
  function roof(p: Point, l: number, w: number, base: number) {
    const columns = roofDivisions(l),
      rows = roofDivisions(w);
    const rx = l / 2,
      rz = w / 2;
    const height = (u: number, v: number) => roofLift(profile, u, v, rx, rz);
    const rim: Point = (x, z, h) => {
      // Recede into the plan at the corners. The front and rear edges are
      // within the eave, beyond the two actual rows of uprights.
      const edge = Math.max(0, Math.abs(x) - rx + 6) / 6;
      const cut = grove ? 1.29 + 2.56 * (z / rz) ** 2 : kiln ? 0 : 2.95 * (1 - (z / rz) ** 2);
      return p(x - Math.sign(x) * edge * cut, z, base + h);
    };
    const tile: Point = (x, v, y) => rim(x, v, height(x, v) + y);
    for (let i = 0; i < columns; i++)
      for (let j = 0; j < rows; j++) {
        const x = (i * l) / columns - rx,
          end = x + l / columns;
        const z = (j * w) / rows - rz,
          far = z + w / rows;
        const lo = 0.86;
        const a = tile(x, z, 0),
          b = tile(x, far, 0),
          d = tile(end, far, 0),
          e = tile(end, z, 0);
        frame.sheet(a, b, d, e, c.pitch, i, columns, j, rows);
        frame.sheet(
          rim(x, z, lo), rim(x, far, lo), rim(end, far, lo), rim(end, z, lo),
          c.pitch, i, columns, j, rows, 0.64,
        );
        if (i === 0 || i === columns - 1) {
          const u = i === 0 ? x : end;
          frame.sheet(tile(u, z, 0), tile(u, far, 0), rim(u, far, lo), rim(u, z, lo), c.cap, 0, 1, j, rows);
        }
        if (j === 0 || j === rows - 1) {
          const v = j === 0 ? z : far;
          frame.sheet(tile(x, v, 0), tile(end, v, 0), rim(end, v, lo), rim(x, v, lo), c.ore, 0, 1, i, columns);
        }
        if (grove) {
          // Each shingle has a ridged face and a hanging, chipped lip.
          // Neighbouring courses start half a tile apart.
          const half = (j % 2) * 3.74;
          const side = z < 0 ? -1 : 1,
            ridge = z < 0 ? far : z;
          const left = i === 0 ? x : x - half;
          const right = i === columns - 1 ? end : end - half;
          const width = right - left;
          const seed = Math.cos(i * 9.54 + j * 2.84);
          const q = (t: number, v: number, h: number) =>
            tile(left + width * t, ridge + side * Math.min(rz - Math.abs(ridge), v), h);
          const A = q(0, 0, 0.03),
            B = q(0.99, 0, 0.07),
            C = q(0.99, 6.41, 0.82);
          const D = q(0.1, 6.59, 0.87),
            E = q(0.77, 8.54 + seed, 1.13),
            F = q(0.28, 9.16, 1.31);
          const tint = seed > 0.47 ? 0x655744 : seed < -0.42 ? 0x39404a : 0x4e5759;
          frame.quad(A, B, C, D, tint);
          frame.quad(D, C, E, F, tint, 1.14);
          frame.quad(E, F, q(0.28, 9.16, -0.07), q(0.77, 8.54 + seed, -0.07), c.pitch);
          if (Math.abs(j - 0.5 * (rows - 1)) > rows * 0.5 - 1) {
            frame.quad(F, D, q(0.1, 6.59, 0), q(0.28, 9.16, -0.07), c.pitch);
            if (seed > 0.34)
              frame.load(rim, left + width * 0.5, side * (rz - 2.17), 1.14, 2.91, 1.6, 0x4e6c32, i);
          }
        }
      }
    if (kiln) {
      // Repairs alternate along the edges. The bank of shutters vents
      // under a low central hood instead of adding height above the roof.
      const hood = l * 0.43,
        width = w * 0.17;
      frame.panel(rim, 0, 0, hood, width, 2.47, 5.31, 0x181b20);
      frame.panel(rim, 0, 0, hood + 4, width + 3.2, 5.21, 6, 0x74533d);
      for (const sign of [-1, 1]) {
        const x = sign * (rx - 1.84);
        frame.panel(rim, x, 0, 3.65, w, 0, 1.31, c.ore);
        for (let i = 0; i < 10; i++) {
          const u = ((i + 0.5) / 10 - 0.5) * hood;
          frame.panel(rim, u, sign * width * 0.5, 1.56, 2.16, 2.54, 5.47, c.cap, 0.77);
          frame.panel(rim, u + 2, sign * (width * 0.5 + 0.19), 1.41, 0.47, 3.32, 4.25, 0xc26c26);
        }
        for (let j = 0; j < rows / 2; j++) {
          const z = (((j + 0.5) * w) / rows) * sign;
          const missing = j === rows / 2 - 1 ? l * 0.17 : 0;
          frame.panel(tile, sign * missing * 0.5, z, l - missing, w / rows - 0.26, -0.04, 0.61, c.cap);
        }
      }
    } else if (!grove) {
      // Long hull strakes rise at the two cut ends.
      for (let i = 0; i < columns; i++)
        for (let j = 0; j < rows; j++) {
          const x = ((i + 0.5) * l) / columns - rx,
            z = ((j + 0.5) * w) / rows - rz;
          const v = (w / rows - 0.23) * 0.5,
            u = (l / columns) * 0.5;
          const a = tile(x - u, z - v, 0.4),
            b = tile(x - u, z + v, 0.4),
            d = tile(x + u, z + v, 0.4),
            e = tile(x + u, z - v, 0.4);
          const tint = j % 3 ? c.face : 0x7b6b5f;
          frame.sheet(a, b, d, e, tint, i, columns);
          frame.sheet(a, e, tile(x + u, z - v, -0.12), tile(x - u, z - v, -0.12), c.pitch, 0, 1, i, columns);
        }
    }
    const ribs = Math.round(l / (kiln ? 15 : 21));
    for (let i = 0; i <= ribs; i++) {
      const x = (i / ribs - 0.5) * (l - 4.8);
      if (!kiln) {
        const across: Point = (u, v, h) => rim(v, u, h);
        // Flattened ribs spring from the tops of the load-bearing walls.
        frame.bow(across, [-rz + 1.4, x, 0.83], [0, x, 0.24], [rz - 1.4, x, 0.83], 0.53, c.face, 0.44, 10);
        if (grove) {
          const sway = i % 2 ? 1 : -1;
          frame.bow(
            across,
            [-rz + 1, x, 0.86],
            [0, x + sway * 1.69, 5.13],
            [rz - 1, x, 0.89],
            0.79,
            c.cap,
            0.67,
            11,
          );
          if (i < ribs)
            for (const sign of [-1, 1]) {
              const right = x + (l - 4.8) / ribs;
              frame.bow(
                rim,
                [x, sign * (rz - 6), 0.64],
                [(x + right) * 0.5, sign * 9, 0.41],
                [right, 0, 0.64],
                0.59,
                c.cap,
                0.36,
                5,
              );
            }
        } else {
          // The side of the roof keeps the recognizable upward sweep of
          // the bow. Pale ribs wrap the exposed planks at the two ends.
          const y = height(x, rz) + 0.35;
          frame.bow(across, [-rz + 1.23, x, y], [0, x, y + 3.43], [rz - 1.23, x, y], 1.22, 0xd4bda4, 1.16, 12);
          if (i === 0 || i === ribs) {
            frame.bow(across, [-rz + 1.1, x, 0.91], [0, x, 4.32], [rz - 1.1, x, 0.91], 0.84, c.cap, 0.72, 10);
          }
          for (const sign of [-1, 1])
            for (let k = 0; k < 3; k++) {
              const z = sign * (rz - 2.13 - k * 0.82);
              frame.rod(tile, [x - 1.6, z, 0.47], [x + 1.6, z, 0.56], 0.35, c.pitch);
            }
        }
      } else {
        for (let j = 0; j < rows; j++) {
          const z = ((j + 0.5) * w) / rows - rz;
          frame.panel(rim, x, z, 2.6, w / rows, 0, 1.09, c.ore);
          const patch = (i % 3 === 0 && j === rows - 1) || (i % 3 === 1 && j === 0);
          if (!patch) frame.panel(tile, x, z, 1.49, w / rows, 0.15, 1.14, c.ore);
        }
        for (const sign of [-1, 1]) {
          frame.panel(rim, x, sign * (rz - 1.3), 3.8, 2.46, 0.04, 2.73, c.cap);
          frame.boss(rim, x, sign * (rz - 0.37), 1.36, 0.76, sign * 0.36, c.edge);
        }
      }
    }
    for (const sign of [-1, 1]) {
      const v = sign * (rz - 1.34);
      // Expose the cut ends of the beams in front of the roof skin.
      // Neither the braces nor the rope cleats dip below the lintel.
      const end: Point = (u, d, y) => p(sign * (rx - d), u, base + y);
      if (grove) {
        frame.bow(end, [-rz + 1.3, 2.87, 1.03], [-8, 0.42, 5.97], [rz - 1.3, 2.54, 0.95], 0.91, c.cap, 0.78, 11);
        for (const hand of [-1, 1]) {
          frame.bow(
            end,
            [hand * (rz - 2.87), 1.67, 1.06],
            [hand * 26, 0.41, 5.74],
            [hand * 2, 1.15, 3.67],
            0.86,
            c.face,
            0.77,
            6,
          );
          frame.bow(
            end,
            [hand * (rz - 1.37), 2.29, 1.09],
            [hand * 16, 2.64, 1.18],
            [hand * 4, 1.14, 3.14],
            0.72,
            c.face,
            0.44,
            6,
          );
          for (let i = 0; i < 3; i++)
            frame.boss(end, hand * (19.8 + 1.16 * i), 1.57, 2.39 + i * 0.36, 1.07, -0.94, 0x536028);
        }
        frame.bow(rim, [-rx + 1, v, 0.83], [0, v, 0.78], [rx - 1, v, 0.92], 0.76, c.face, 0.68, 10);
      } else if (!kiln) {
        frame.bow(end, [-rz + 1.3, 1.3, 1.39], [0, 1.32, 6.48], [rz - 1.3, 1.3, 1.39], 1.19, 0xdebc8b, 1.22, 12);
        for (const hand of [-1, 1]) {
          const x = (rz - 7) * hand;
          for (let k = 0; k < 3; k++)
            frame.panel(end, x + hand * (k - 1), 1.64, 0.63, 2.91, 0.12, 3.88, 0x99643b, 0.42 * hand);
          frame.boss(end, hand * (rz - 13), 0.85, 2.13, 1.08, -0.77, c.ore, c.cap);
        }
        frame.bow(rim, [-rx + 1.2, v, 2.37], [0, v, -0.36], [rx - 1.2, v, 2.37], 0.96, c.cap, 0.92, 14);
      } else {
        frame.panel(rim, 0, v, l, 2.59, 0, 1.53, 0x3c3430);
      }
    }
  }

  /** Turn the approved rectangular post into a continuous, necked shaft.
   * Its foot and fork meet the two ends of the profile. All knees, knots
   * and bindings turn inward before reaching actual circulation space. */
  function rootWall(p: Point, l: number, h: number, wall: boolean, phase: number) {
    const sections = wall ? 4 : 1,
      step = l / sections;
    const edge = l / 2;
    if (wall) {
      // The blind wall stays solid behind the interlocking branches.
      const n = Math.ceil(l / 8);
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * l;
        frame.panel(p, x, 0, l / n, 8.6, -0.4, h, c.pitch);
      }
    } else {
      const trunk: Point = (x, z, y) => {
        const waist = Math.sin((Math.PI * y) / h);
        return p(x * (1 - 0.32 * waist) + phase * 1.36 * waist, z * (1 - 0.18 * waist), y);
      };
      // A tapered octagonal section replaces the four flat slab faces.
      const ring = (i: number, y: number) => {
        const theta = (i + 0.5) * Math.PI * 0.25;
        return trunk(Math.cos(theta) * 10.24, Math.sin(theta) * 6.23, y);
      };
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 6; j++) {
          const y = (j * h) / 6,
            top = y + h / 6;
          frame.quad(ring(i, y), ring(i + 1, y), ring(i + 1, top), ring(i, top), i % 2 ? c.face : c.pitch);
        }
    }
    for (const side of [-1, 1]) {
      const face: Point = (x, z, y) => p(x, side * z, Math.min(h, Math.max(-0.42, y)));
      const end: Point = (u, v, y) => p(side * v, u, Math.min(h, Math.max(-0.42, y)));
      for (let i = 0; i < sections; i++) {
        const x = (i + 0.5 - sections / 2) * step;
        const d = step / 2,
          turn = side * phase * (i % 2 ? 1 : -1);
        const waist = x + turn * d * 0.18;
        const joint: Vertex = [waist, 4.42, h * (0.43 + turn * 0.092)];
        const branch: Vertex = [waist + turn, 4.47, h * 0.61];
        // Two roots cross once below the knot, then divide to bear
        // opposite ends of the roof. Neither projects across the window.
        for (const sign of [-1, 1]) {
          const foot = x + sign * (d - 3.6);
          const fork = x + sign * (d - 2.67);
          frame.bow(
            face,
            [foot, 4.63, -0.35],
            [waist - sign * d * 0.3, 5.84, h * 0.14],
            joint,
            3.21,
            c.face,
            2.18,
            4,
          );
          frame.bow(
            face,
            joint,
            [waist + turn * 2, 4.36, h * 0.83],
            [fork, 5.13, h],
            2.41,
            sign === turn ? c.cap : c.face,
            2.36,
            5,
          );
          frame.bow(
            face,
            [foot, 5.5, 0.56],
            [x - sign * 2.37, 7.14, h * 0.18],
            [waist, 5.79, joint[2] + 4],
            1.38,
            c.cap,
            0.85,
            4,
          );
        }
        frame.bow(
          face,
          [x - turn * d * 0.48, 4.7, 0.45],
          [x + turn * d * 0.55, 6.34, h * 0.52],
          branch,
          1.78,
          c.face,
          1.27,
          5,
        );
        frame.bow(face, branch, [waist + 1, 6.76, h * 0.73], [x - turn * d * 0.68, 5.4, h], 1.32, c.face, 0.6, 4);
        frame.boss(face, waist, 6.13, joint[2], 1.99, 1.64, c.cap, c.pitch, 8);
        // Clipped wedges nest in a crook instead of drawing a vertical
        // luminous strip along each support.
        if (!wall || (i + side) % 3 !== 0) {
          const root = x - turn * 3;
          for (let k = 0; k < 3; k++) {
            const at = root + turn * (k - 1) * 1.79;
            const tip = h * 0.2 + 3.2 + 3.17 * Math.cos(i + k * 1.6 + side);
            frame.rod(face, [at, 6.52, h * 0.12], [at + turn * 1.1, 6.91, tip], 1.12, c.ore, 0.07, 4);
            inlay.rod(face, [at, 7.45, h * 0.13], [at + turn * 0.85, 7.18, tip - 1], 0.33, 0x559a89, 0.03, 4);
          }
        }
        for (let k = 0; k < 4; k++) {
          const at = waist + turn * (2.16 - k * 1.17);
          const y = joint[2] + 1.53 + Math.sin(i + k * 1.64);
          frame.boss(face, at, 6.52, y, 1.19 + k * 0.19, 1.04, k % 2 ? 0x465025 : 0x788047);
        }
      }
      // The short end is visible when crossing the threshold. Bent outer
      // roots clutch a narrowing shaft instead of covering it in panels.
      for (const sign of [-1, 1]) {
        const mid = wall ? edge - 1.82 : edge - 4.28;
        const u = sign * 4.86;
        frame.bow(
          end,
          [u, edge - 2.48, 0],
          [-u, mid - 2.1, h * 0.47],
          [u, edge - 2.32, h],
          2.22,
          0x64422d,
          2.16,
          6,
        );
        frame.bow(
          end,
          [u, edge - 1.97, 0.34],
          [u * 0.38, mid - 0.3, h * 0.51],
          [-u, edge - 1.64, h],
          1.42,
          c.cap,
          1.28,
          5,
        );
        frame.bow(
          end,
          [0, mid, h * 0.52],
          [sign * 2.2, mid - 0.65, h * 0.22],
          [u, edge - 1.76, 1.26],
          0.63,
          c.edge,
          0.85,
          4,
        );
      }
    }
  }

  function hullPost(p: Point, l: number, h: number) {
    // Two flared ships' knees and a short length of clinker cladding.
    // Narrow the waist between the port and starboard lashings.
    const bowed: Point = (u, v, y) => {
      const turn = Math.sin((Math.PI * y) / h);
      return p(u * (1 - 0.24 * turn), v * (1 - 0.19 * turn), y);
    };
    const edge = l / 2;
    for (let i = 0; i < 9; i++) {
      const lo = (i * h) / 9;
      frame.panel(bowed, 0, 0, l - 4, 11.23, lo, lo + h / 9, i % 3 ? c.face : c.cap);
    }
    for (const side of [-1, 1]) {
      const face: Point = (x, z, y) => p(x, side * z, Math.min(h, Math.max(-0.42, y)));
      const end: Point = (x, z, y) => p(side * z, x, Math.min(h, Math.max(-0.42, y)));
      for (const sign of [-1, 1]) {
        const x = sign * (edge - 2.42);
        frame.bow(face, [x, 5.47, 0], [x * 0.29, 4.13, h * 0.47], [x, 5.53, h], 2.26, 0xc4aa84, 2.03, 9);
        frame.bow(
          face,
          [x, 5.47, 1],
          [sign * 6, 5.42, h * 0.19],
          [-x, 5.48, h - 3],
          1.36,
          sign === side ? c.cap : c.face,
          0.9,
          7,
        );
        frame.bow(
          end,
          [sign * 4.72, edge - 2.34, 0],
          [sign * 2.17, edge - 6.59, h * 0.5],
          [sign * 4.72, edge - 2.22, h],
          2.03,
          c.edge,
          1.77,
          8,
        );
        frame.bow(
          end,
          [sign * 3.32, edge - 2, 1.55],
          [0, edge - 5.86, h * 0.45],
          [-sign * 4.87, edge - 1.84, h],
          0.85,
          c.cap,
          0.68,
        );
      }
      for (let j = 0; j < 4; j++) {
        const y = h * 0.68 + j * 0.9;
        frame.rod(face, [-8, 6, y], [8, 6.19, y + 0.67], 0.54, 0xd4ab6b);
        frame.rod(end, [-6.2, 8.41, y], [6.2, 8.49, y + 0.58], 0.54, 0xd4ab6b);
      }
      frame.boss(face, -4.81 * side, 6.04, h * 0.69, 1.81, 1.63, c.ore, c.edge);
      shell(face, 8 * side, 6.11, 1.47);
      shell(end, 3 * side, edge - 2, 1.7);
    }
  }

  function block(b: RiftBlock) {
    const wide = !b.sideways && b.sizeX >= b.sizeY,
      l = wide ? b.sizeX : b.sizeY,
      w = wide ? b.sizeY : b.sizeX;
    const sign = b.reversed ? -1 : 1;
    const p: Point = wide
      ? (u, v, h) => lift(b.x + sign * u, b.y + sign * v, h)
      : (u, v, h) => lift(b.x - sign * v, b.y + sign * u, h);
    if (b.kind === 'roof') {
      const first = frame.positions.length;
      roof(p, l, w, b.bottom);
      frame.shelter(first, b.x, b.y, b.sizeX * 0.5, b.sizeY * 0.5);
      return;
    }
    const supply = b.kind === 'supply',
      wall = b.kind === 'wall',
      high = wall || b.kind === 'post';
    const h = b.height,
      top = h - (supply ? (kiln ? 5 : 3) : 0),
      z = w * 0.5 - 3;
    if (high && grove) {
      const origin = b.patternOrigin ?? b;
      rootWall(p, l, h, wall, Math.sin((origin.x + origin.y) * 0.17) > 0 ? 1 : -1);
      return;
    }
    if (!grove && !kiln && b.kind === 'post') {
      hullPost(p, l, h);
      return;
    }
    const edge = l * 0.5 - (supply ? 2.1 : high ? 2 : 0);
    const count = Math.ceil(edge * 0.25);
    // Maintain a continuous core, even behind the wicker and cargo.
    for (let i = 0; i < count; i++) {
      const x = ((2 * (i + 0.5)) / count - 1) * edge;
      frame.panel(p, x, 0, (edge * 2) / count, z * 2, -0.6, top, kiln ? c.face : c.pitch);
    }

    if (supply) {
      if (kiln) {
        // The mound stays inside the actual sight-blocking volume.
        for (let i = 0; i < 11; i++)
          for (let j = 0; j < 3; j++) {
            const y = h - 0.18 - Math.sin(i * 4.6 + j) ** 2 * 2.28 - Math.abs(j - 1);
            cargo.load(
              p,
              (i - 5) * 3.56 + 0.63 * Math.cos(i + j),
              (j - 1) * 3.27,
              top - 0.11,
              y,
              2.46 + 0.52 * Math.sin(i + j * 5),
              (i + j) % 3 ? c.pitch : c.ore,
              i + j * 5,
            );
          }
      } else if (grove) {
        for (const x of crateLids.centres) {
          cargo.panel(p, x, 0, crateLids.width, crateLids.depth, top - 0.3, h - crateLids.drop, c.cap);
          for (const t of [-3.3, 3.3]) cargo.panel(p, x + t, 0, 1.06, 10, h - 0.86, h - 0.06, c.ore);
        }
        for (const x of [7, 14]) {
          cargo.load(p, x, 0, top - 0.31, h - 0.9, 4.04, c.edge, x);
          cargo.load(p, x + 0.24, 0, h - 1.23, h, 1.3, c.pitch, x);
        }
      } else {
        for (const v of cargoPlanks.centres)
          cargo.panel(p, 0, v, l - cargoPlanks.trim, cargoPlanks.depth, top - 0.4, h - cargoPlanks.drop, v ? c.face : c.cap);
        for (const x of [-17, 0, 17])
          for (const dx of [-0.88, 0, 0.88]) {
            const over: Point = (u, v, y) => p(x + dx + v, u, y);
            cargo.bow(over, [-7.21, 0, top - 1], [0, 0, h + 2.6], [7.21, 0, top - 1], 0.42, c.edge, 0.42, 8);
          }
      }
    }
    for (const side of [-1, 1]) {
      // Work in the outward-facing frame on both sides of a wall.
      const face: Point = (x, v, y) => p(x, side * v, Math.min(h, y));
      const end: Point = (x, v, y) => p(side * v, x, Math.min(h, y));
      const course = (v: number, length: number, depth: number, lo: number, hi: number, shade: number) => {
        if (b.kind === 'cover' && b.place !== 'trial')
          frame.sill(face, v, length, depth, lo, hi, shade, s.unit);
        else frame.panel(face, 0, v, length, depth, lo, hi, shade);
      };
      const sections = high ? (wall ? 4 : 1) : kiln ? 3 : 2;
      const step = (l - 5.8) / sections;
      if (grove) {
        for (let j = 0; j < 4; j++) {
          const y = 2 + j * 3.23;
          frame.bow(
            face,
            [-edge + 1.2, z + 0.8, y],
            [0, z + 2.24, y + (j % 2 ? -7 : 7)],
            [edge - 1.2, z + 0.8, y + 1.5],
            1.24,
            j % 2 ? c.cap : c.face,
            1.05,
            7,
          );
        }
      } else if (kiln && wall) {
        for (let i = 0; i < sections; i++) {
          const x = (i + 0.5 - sections / 2) * step;
          for (const sign of [-1, 1]) {
            const lean = sign * step * 0.94;
            frame.panel(face, x - lean * 0.5, z + 0.77, 2.72, 1.64, 2, h - 2, c.ore, lean);
          }
          frame.boss(face, x, z + 1.4, h * 0.5, 3.28, 1.16, c.ore, c.edge, 10);
        }
      } else if (!kiln) {
        const planks = Math.ceil(top / 5.2);
        for (let j = 0; j < planks; j++) {
          const y = (j * top) / planks;
          course(z + 0.3, 2 * edge, 0.89, y, y + top / planks - 0.24, j % 3 ? c.face : c.cap);
        }
        if (wall)
          for (let i = 0; i < sections; i++) {
            const x = (i + 0.5 - sections / 2) * step;
            frame.boss(face, x, z + 0.56, h * 0.56, 6.81, 1.41, c.edge, c.ore, 16);
            for (let k = 0; k < 6; k++) {
              const t = (k * Math.PI) / 3;
              frame.boss(
                face,
                x + 5.12 * Math.cos(t),
                z + 1.81,
                h * 0.56 + 5.12 * Math.sin(t),
                0.53,
                0.39,
                c.core,
              );
            }
          }
        if (supply)
          for (const sign of [-1, 1]) {
            frame.rod(
              face,
              [0, z + 2.2, top * 0.5 + sign * 5.2],
              [side * step, z + 2.2, top * 0.5 - sign * 5.2],
              0.6,
              c.edge,
            );
          }
      }

      for (let i = 0; i <= sections; i++) {
        const x = (i - sections / 2) * step;
        if (grove) {
          frame.rod(face, [x, z + 1, -0.2], [x + 0.42, z + 1, h - 0.24], 1.64, c.face, 1.35, 6);
        } else if (kiln) {
          frame.panel(face, x, z + 1, 3.24, 2.29, 0.12, h - 0.41, c.ore);
          frame.panel(face, x, z + 1.2, 4.08, 3.24, -0.21, high ? 5 : 2.21, c.pitch, 0, 0.46);
          if (high) {
            // Shoe and gusset sit behind the actual post boundary.
            const lean = i === sections ? -1 : 1;
            frame.panel(face, x + lean * 2.34, z + 1.53, 4.6, 2.46, 0.18, 12.61, c.ore, -lean * 2.16, 1.69);
            frame.panel(face, x, z + 1.36, 1.94, 2.47, h - 9, h - 0.2, c.ore, lean * 4.36);
            frame.panel(face, x + lean * 1.73, z + 1.47, 5.54, 2.31, h - 3.96, h, c.cap);
          }
          if (high || i === 0 || i === sections)
            frame.panel(
              face,
              x,
              z + 1,
              3.46,
              2.54,
              high ? h * 0.5 : h - 5.35,
              high ? h * 0.5 + 5 : h - 0.24,
              c.edge,
            );
          for (let k = 3; k < h - 1; k += 7.4) frame.boss(face, x, z + 2.1, k, 0.69, 0.67, c.cap);
        } else {
          if (high)
            frame.bow(
              face,
              [x, z + 0.94, 0.54],
              [x + (i === 0 ? 7.8 : -6.8), z + 0.94, h * 0.73],
              [x, z + 0.87, h - 0.38],
              1.98,
              c.edge,
              1.63,
            );
          else {
            frame.panel(face, x, z + 1.29, 3.31, 1.85, 0, h - 0.24, c.cap);
            frame.boss(face, x, z + 1.97, top - 1.7, 1.19, 0.95, c.ore, c.face);
          }
          if ((i + (side === 1 ? 1 : 0)) % 2 === 0 || supply) shell(face, x, z + 1.19, 1.57);
        }
        if (!kiln && !wall)
          for (let j = 0; j < 3; j++) {
            const y = (high ? h * 0.66 : top - 4) + j * 0.66;
            frame.rod(face, [x - 2.36, z + 2.27, y], [x + 2.36, z + 2.53, y + 0.23], 0.39, c.edge);
          }
      }
      if (kiln && b.kind === 'cover') {
        for (let x = -edge + 2; x < edge; x += 5.7)
          frame.panel(face, x, z + 0.41, 1.54, 1.56, 1, top - 0.47, c.ore);
      }
      const band = high ? 3.07 : 1.88;
      course(z + 0.46, l - 0.18, 1.98, top - band, top - 0.05, kiln ? c.ore : c.cap);
      course(z + 0.47, l - 0.18, 1.94, 0, 1.7, c.pitch);
      if (!high && !supply) {
        if (grove) {
          frame.bow(
            face,
            [-edge + 1, z + 1.42, h - 1.15],
            [0, z + 0.98, h - 2.13],
            [edge - 1, z + 1.14, h - 0.83],
            1.34,
            c.cap,
            1.43,
            6,
          );
          frame.bow(
            face,
            [-edge + 1, z + 1.24, h - 2.11],
            [2, z + 2, h - 4.17],
            [edge - 1, z + 1.42, h - 0.82],
            0.61,
            c.face,
            0.82,
          );
        } else course(z + 0.8, l - 0.05, 3.91, h - 1.54, h, c.edge);
      }
      if (high || supply) {
        frame.panel(end, 0, edge + 0.48, w - 1.68, 1.1, -0.3, top, kiln ? c.face : c.cap);
        if (grove && supply) {
          for (let i = 0; i < 3; i++)
            frame.bow(
              end,
              [-5.6, edge + 1.24, 1.24 + i * 4],
              [1, edge + 1.62, 5 + i * 4],
              [5.6, edge + 1.24, 2 + i * 4],
              0.69,
              c.face,
            );
        }
        if (kiln && supply) {
          frame.panel(end, 0, edge + 0.56, w - 1.7, 1.7, h - 5.73, h, c.edge);
          frame.bow(end, [-3.1, edge + 1, h - 6], [0, edge + 2.15, h - 14], [3.1, edge + 1, h - 6], 0.46, c.edge);
        } else {
          for (const sign of [-1, 1]) {
            const x = sign * (w * 0.5 - 2.7);
            frame.panel(end, x, edge + 0.98, 3, 1.78, -0.21, h - 0.12, kiln ? c.ore : c.face);
            if (kiln) {
              for (let k = 3; k < h - 1; k += 8) frame.boss(end, x, edge + 1.74, k, 0.71, 0.25, c.cap);
            } else if (high)
              frame.bow(
                end,
                [x, edge + 1.08, 1],
                [-x * 0.6, edge + 1.1, h * 0.73],
                [x, edge + 1, h - 0.42],
                0.91,
                grove ? c.cap : c.edge,
                0.7,
              );
          }
          if (kiln) {
            frame.panel(end, 0, edge + 1, w - 0.8, 1.94, h * 0.5, h * 0.5 + 5, c.edge);
            for (const x of [-2.1, 0, 2.1]) {
              frame.rod(end, [x, edge + 1.08, h * 0.5 + 4.9], [x, edge + 1.08, h - 0.38], 0.81, c.ore, 0.84, 6);
              for (const y of [h * 0.5 + 6.4, h * 0.87])
                frame.panel(end, x, edge + 1.18, 1.85, 1.56, y, y + 1.11, c.cap);
            }
          } else if (!grove) shell(end, -1, edge + 0.33, 1.6);
        }
      }
    }
  }

  function bridge(d: RiftDeck) {
    const { halfLength: l, halfWidth: w, span, rise } = d;
    const p: Point = (u, v, h) => {
      if (d.reversed) {
        u = -u;
        v = -v;
      }
      const a = deckPoint(d, u, d.axis === 'y' ? -v : v);
      // Even an outer rail cap takes its bearing on the centreline.
      const centre = deckPoint(d, u);
      return lift(a.x, a.y, h + deckRise(d, centre.x, centre.y));
    };
    function abutment(side: number, sign: number) {
      // Work in heights above the bank, not the ramp. Keep every
      // attachment behind the span cut and below the true walking plane.
      const bank: Point = (x, z, y) => {
        const u = sign * (span + x);
        const upper = rise * (1 - x / (l - span));
        return p(u, side * (w - 3 + z), Math.min(-0.26, y - upper));
      };
      if (grove) {
        frame.bow(bank, [3, 1.24, 0.48], [39, 0.76, 19], [3, 0.74, 43], 1.75, c.face, 1.86, 8);
        frame.bow(bank, [4, 1.02, 39], [36, 0.83, 28], [58, 0.6, 0.75], 1.91, c.cap, 1.45, 8);
        frame.bow(bank, [5, 1, 41], [5, 1, 16], [48, 0.86, 0.38], 1.68, c.face, 1.76, 8);
        frame.bow(bank, [12, 1.87, 33], [34, 1.55, 11], [67, 0.9, 0.5], 0.76, c.edge, 0.46, 7);
        frame.bow(bank, [8, 1.44, 6], [16, 1.66, 10], [17, 1.45, 28], 0.79, c.ore, 0.27);
        for (let j = 0; j < 3; j++) {
          const a: Vertex = [43 - j * 3, 1.31, 4 + j],
            b: Vertex = [24 + j * 1.93, 1.57, 13 + 4.31 * Math.sin(j * 4 + sign)];
          frame.rod(bank, a, b, 1.6, c.ore, 0.14, 4);
          inlay.rod(bank, [a[0], 2.48, a[2]], [b[0], 1.94, b[2]], 0.47, 0x6bc7b2, 0.045, 4);
        }
      } else if (kiln) {
        for (const x of [2.17, 21]) {
          frame.panel(bank, x + 19, 1.27, 3.37, 1.77, 4, 38 - x * 0.44, c.ore, -19);
          frame.panel(bank, x, 1.13, 3.8, 2.21, 0, 45 - x * 0.48, c.ore);
          for (let k = 3; k < 39 - x * 0.43; k += 7) frame.boss(bank, x, 2.15, k, 0.93, 0.64, c.cap);
        }
        frame.panel(bank, 25, 0.77, 35, 1.88, 0.48, 8.64, c.pitch);
        for (let i = 0; i < 12; i++) {
          const x = 9.4 + i * 2.83;
          frame.panel(bank, x, 1.8, 1.02, 1.17, 1, 8.62, c.ore);
          inlay.panel(bank, x + 1.4, 1.69, 1.27, 0.21, 1.4, 2.5 + 0.83 * Math.sin(i * 2), c.signal);
        }
        for (const y of [1.19, 7.61]) frame.panel(bank, 25, 1.54, 35.5, 1.94, y - 0.7, y + 0.7, c.cap);
      } else {
        for (let j = 0; j < 8; j++) {
          const far = ((rise - 5.1 * (j + 1)) * (l - span)) / rise;
          frame.panel(bank, far * 0.5 + 0.11, 0.06, far, 0.91, j * 5.1, j * 5.1 + 4.91, j % 3 ? c.face : c.cap);
        }
        for (const x of [3, 21]) {
          frame.bow(bank, [x + 15, 1.14, 0.38], [x + 4, 1.08, 23], [x, 1.36, 45 - x * 0.48], 1.75, c.edge, 1.45);
          for (let j = 0; j < 3; j++)
            frame.rod(bank, [x + 2, 2.27, 20 + j * 0.91], [x + 10, 2.46, 19 + j * 0.91], 0.47, c.cap);
          shell(bank, x + 12, 1.1, 2.14);
        }
        frame.panel(bank, 3, 1.09, 5.6, 1.86, 0, 44, c.cap);
        frame.boss(bank, 5.3, 1.54, 6.66, 3.86, 1.31, c.edge, c.pitch, 12);
        shell(bank, 3, 1.1, 1.84);
      }
    }

    const step = s.unit / 2;
    for (let a = -l; a < l; a += step) {
      const b = a + step,
        mid = (a + b) / 2,
        arch = Math.abs(mid) < span;
      const base = (u: number) => (arch ? -d.thickness : (-rise * (l - Math.abs(u))) / (l - span) - 0.4);
      const lowA = base(a),
        lowB = base(b);
      // Half-cell subdivisions include the sample centres and both ramp
      // folds. A quarter turn also swaps the triangle diagonal in plan.
      for (let v = -w; v < w; v += step) {
        deck.quad(
          p(a, v, 0),
          p(a, v + step, 0),
          p(b, v + step, 0),
          p(b, v, 0),
          c.cap,
          1,
          a,
          v,
          step,
          d.axis === 'y',
        );
        if (arch)
          frame.sheet(
            p(a, v, lowA),
            p(a, v + step, lowA),
            p(b, v + step, lowB),
            p(b, v, lowB),
            a % 16 ? c.pitch : c.cap,
            (a + span) / step,
            (2 * span) / step,
            (v + w) / step,
            (2 * w) / step,
            1,
            d.axis === 'y',
          );
        if (Math.abs(a) === span) {
          // Flush courses on the two abutments leave the full clear width
          // below the span. The side beacons sit inside the retaining wall.
          const band = (lo: number, hi: number, shade: number, batch = frame) =>
            batch.quad(p(a, v, lo), p(a, v + step, lo), p(a, v + step, hi), p(a, v, hi), shade);
          const end = !grove && Math.abs(v + step * 0.5) > w - 5;
          band(-rise - 0.4, 6.5 - rise, c.pitch);
          band(6.5 - rise, 8 - rise, end ? c.signal : c.ore, end ? inlay : frame);
          band(8 - rise, 32 - rise, end ? c.pitch : v % 12 ? c.face : c.cap);
          band(32 - rise, 34 - rise, end ? c.edge : c.pitch);
          band(34 - rise, 0, c.ore);
        }
      }
      for (const side of [-1, 1]) {
        const v = side * w;
        if (arch) {
          const signal = !grove && (Math.abs(mid) < 5 || Math.abs(mid) > span - 5);
          frame.quad(p(a, v, lowA), p(a, v, -3), p(b, v, -3), p(b, v, lowB), c.pitch);
          (signal ? inlay : frame).quad(
            p(a, v, -3),
            p(a, v, -1.87),
            p(b, v, -1.87),
            p(b, v, -3),
            signal ? c.signal : c.ore,
          );
          frame.quad(p(a, v, -1.87), p(a, v, 0), p(b, v, 0), p(b, v, -1.87), c.cap);
        } else {
          const inside = v - side * 3;
          frame.quad(p(a, inside, lowA), p(a, inside, 0), p(b, inside, 0), p(b, inside, lowB), c.face);
          const depth = (h: number) => Math.max(h, -3.66);
          frame.quad(p(a, v, depth(lowA)), p(a, v, 0), p(b, v, 0), p(b, v, depth(lowB)), kiln ? c.edge : c.cap);
          frame.quad(
            p(a, v, depth(lowA)),
            p(a, inside, depth(lowA)),
            p(b, inside, depth(lowB)),
            p(b, v, depth(lowB)),
            c.pitch,
          );
        }
        if (!grove && a % 8 === 0) {
          frame.panel(p, a + 4, side * (w - 2), 8, 3.54, -0.25, 1.71, c.pitch);
          if (a % 24 === 0) inlay.panel(p, a + 4, side * (w - 2), 4.3, 1.5, 1.65, 1.79, c.signal);
        }
      }
    }

    function braidedRail(side: number, pitch: number, bays: number) {
      const v = side * (w - 3.59);
      const socket = (i: number): Vertex => {
        const offset = (i % 2 ? 1 : -1) * 0.87;
        return [
          -l + 3 + i * pitch + offset,
          v + Math.sin(i * 2.84) * 0.61,
          13.67 + 2.62 * Math.cos(i * 1.43 + side),
        ];
      };
      for (let i = 0; i <= bays; i++) {
        const a = -l + 3 + i * pitch;
        const knot = socket(i);
        const turn = i % 2 ? 1 : -1;
        const main = Math.abs(Math.abs(a) - span) < 2;
        const y = knot[2];
        frame.bow(p, [a, v, 0.18], [a - 1.84 * turn, v, 5.61], knot, main ? 2.44 : 1.68, c.face, 1.22, 4);
        frame.bow(
          p,
          [a, v, 3.12],
          [a + 1.92 * turn, v - 0.58 * side, y - 0.87],
          [knot[0], v, y + 1.67],
          1.23,
          c.cap,
          0.24,
          4,
        );
        if (main || i % 3 === 1) {
          // A crystal chip grows on the inside of the fork. It does not
          // extend the branch past the eye band, including over a ramp.
          frame.rod(p, [a, v - side * 1.13, y - 2], [knot[0], v - side * 1.19, y + 2.68], 1.16, c.ore, 0.06, 4);
          inlay.rod(
            p,
            [a, v - side * 2.11, y - 0.97],
            [knot[0], v - side * 1.19, y + 2.35],
            0.36,
            0x84beaa,
            0.03,
            4,
          );
        }
        if (i === bays) continue;
        const end = socket(i + 1);
        const middle = a + pitch * 0.5;
        // Two strands take turns passing in front of one another. A
        // thinner runner forks from the foot and disappears into the knot.
        frame.bow(p, knot, [middle, v + side * 1.22, 7.31 + turn * 2.05], end, 1.14, 0x8c6041, 0.97, 6);
        frame.bow(p, [a, v, 2.6], [a + 18.5, v - side * 2.04, 12.4 - turn * 3.07], end, 1.02, 0x573c2f, 0.57, 4);
        frame.bow(p, knot, [a + 8.27, v + side * 1.34, 1.84], [a + pitch, v, 4.74], 0.83, 0x67573b, 0.53, 5);
        frame.bow(
          p,
          [a, v - side, 2.11],
          [a + 21, v + side * 1.69, -0.6],
          [a + pitch, v, 5.43],
          0.64,
          c.cap,
          0.42,
          5,
        );
        // A lifted root substitutes for a continuous curb of steel.
        frame.bow(
          p,
          [a, v, 0.37],
          [middle, v - side, 0.72 + turn * 0.55],
          [a + pitch, v, 0.78],
          1.83,
          0x3b3028,
          1.61,
          4,
        );
      }
    }

    const firstRail = frame.positions.length;
    const bays = 9,
      pitch = (l * 2 - 6) / bays;
    for (const side of [-1, 1]) {
      for (const sign of [-1, 1]) abutment(side, sign);
      if (grove) {
        braidedRail(side, pitch, bays);
        continue;
      }
      const v = side * (w - 2.8);
      for (let offset = 0; offset <= bays; offset++) {
        const a = -l + 3 + offset * pitch;
        const turn = offset % 2 ? 1 : -1;
        const next = a + pitch;
        const high = kiln ? 15.4 : 16;
        // The taller illuminated pier replaces the ordinary span socket.
        const pierSocket = Math.abs(Math.abs(a) - span) < 2;
        if (!pierSocket) {
          frame.panel(p, a, v, 3.18, 3.41, 0, high + 0.32, kiln ? c.ore : c.cap);
          if (kiln)
            for (const y of [4.31, 9, 13.6]) frame.boss(p, a, v + side * 1.57, y, 0.73, side * 0.75, c.cap);
          frame.panel(p, a, v, 3.7, 3.82, high - 0.8, high + 0.84, c.pitch);
          frame.panel(p, a, v, 3.24, 3.46, high + 0.86, high + 1.05, c.edge);
          for (const y of [2, 10.4, 11.6])
            frame.panel(p, a, v, 3.47, 3.65, y, y + 0.87, y === 2 ? c.pitch : c.edge);
        }
        if (next > l) continue;
        if (kiln) {
          frame.panel(p, a + pitch * 0.5, v, pitch, 1.75, 13.9, 15.6, c.cap);
          frame.panel(p, a + pitch * 0.5, v, pitch, 1.42, 5.8, 6.72, c.cap);
          frame.panel(p, a + pitch * 0.5 - turn * 12, v, 1.7, 1.11, 1.15, 14, c.ore, turn * 24);
          for (let k = 0; k < 3; k++) frame.panel(p, a + 4 + k * 2.86, v, 1.3, 1.84, 13.89, 15.63, c.pitch, 1.14);
        } else {
          // Double rope lifeline between the old stanchions, with a sag
          // rather than a solid plank rising into the player's sight line.
          for (const y of [8, 14.5]) {
            const at = (t: number): Vertex => [a + pitch * t, v, y - (4.46 + turn * 0.45) * 4 * t * (1 - t)];
            for (let k = 0; k < 4; k++) frame.rod(p, at(k / 4), at((k + 1) / 4), y === 8 ? 0.45 : 0.6, c.edge);
          }
        }
      }
      for (const sign of [-1, 1]) {
        const u = sign * span;
        frame.panel(p, u, v, 4.16, 4.2, 0, 12.7, c.pitch);
        inlay.panel(p, u, v, 3.5, 3.62, 12.7, 17.3, c.signal);
        frame.panel(p, u, v, 4.3, 4.26, 17.3, 18.2, c.pitch);
        frame.panel(p, u, v, 3.4, 3.4, 18.2, 18.8, c.edge);
        for (const k of [-1, 1]) frame.panel(p, u + k * 1.29, v, 0.31, 3.91, 12.65, 17.32, c.ore);
      }
    }
    frame.shelter(firstRail, d.x, d.y, d.axis === 'x' ? l : w, d.axis === 'x' ? w : l);
  }

  s.structures.forEach(block);
  s.decks.forEach(bridge);
  const meshes: T.Mesh[] = [];
  if (frame.positions.length) meshes.push(frame.mesh('facilities', profile));
  if (separateLoad && cargo.positions.length) meshes.push(cargo.mesh('cargo', profile));
  if (deck.positions.length) meshes.push(deck.mesh('crossing', profile));
  if (inlay.positions.length) meshes.push(inlay.mesh('thresholds', profile, true));
  return meshes;
}
