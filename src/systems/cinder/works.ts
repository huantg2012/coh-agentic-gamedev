import { drapeGeometry, terrainLift } from '../crystal/terrain-drape';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import * as T from 'three';
import { Clay, TAU, cos, paint, polar, seat, sin, type Point } from './craft';
import { inversion } from './inversion';
import { fired } from './fired';
import { randomStream } from '../crystal/forest';

const iron = 0x443431,
  rust = 0x8a4327,
  baked = 0x9d4833;

// Courses are set in a lathe, with a full-thickness broken lip. The
// soot-black inlet is recessed into the missing sector of the wall.
export function kilnModel(variant: number) {
  const clay = new Clay(),
    fittings = new Clay(),
    coal = new Clay();
  const rand = randomStream(741 + variant * 43);
  const broken = variant === 1;
  const count = 44,
    span = TAU / count;
  const levels = [
    [-8, 48],
    [1, 46],
    [6, 45],
    [14, 44.5],
    [20, 44],
    [26, 43.6],
    [32, 42.7],
    [38, 41],
    [45, 39],
    [52, 36.7],
    [60, 33],
    [67, 29.4],
    [76, 25.8],
    [88, 22.7],
    [99, 21.1],
    [108, 20.4],
    [117, 20.1],
    [121, 21],
    [123, 22],
  ] as const;
  const chips = Array.from({ length: count }, () => rand() - 0.5);
  for (let j = 0; j < count; j++) {
    const th = j * span;
    const rim = broken ? 11 + Math.round(2.5 * sin(th * 2.1) + 2.3 * rand()) : levels.length - 1;
    const edge = Math.min(j, count - j - 1);
    const phase = chips[j]!;
    const p = (i: number, k: number, r: number) => {
      const [y, l] = levels[i]!;
      const t = (j + k) * span;
      const flaw = chips[(j + k) % count]! * Math.min(1.1, (i + 1) * 0.09);
      return polar(0.015 * y, y + flaw * sin(i * 0.65 + t), -0.016 * y, l + r + flaw, t);
    };
    for (let i = 0; i < rim; i++) {
      const y = levels[i]![0];
      const a = (j + 0.5) * span;
      const inlet = Math.cos(a) > 0.73 && Math.hypot(Math.sin(a) * 42, Math.max(0, y - 13)) < 17.5;
      if (inlet) continue;
      const tone = paint(
        baked,
        (0.836 + 0.243 * rand()) * (1 - (0.49 * i) / levels.length) * (edge < 3 ? 0.81 : 1),
      );
      const at = (di: number, dj: number) => {
        const level = levels[i + di]![0];
        return clay.point(p(i + di, dj, 0), tone, (j + dj) * 1.62, level * 0.463);
      };
      clay.face(at(0, 0), at(0, 1), at(1, 1), at(1, 0));
      if (i === rim - 1 || (broken && i > 6)) {
        fittings.quad(p(i + 1, 0, -4.6), p(i + 1, 1, -4.6), p(i, 1, -4.6), p(i, 0, -4.6), 0x241f23);
        if (i === rim - 1) {
          fittings.quad(p(i + 1, 0, 0), p(i + 1, 1, 0), p(i + 1, 1, -4.6), p(i + 1, 0, -4.6), 0x83584a);
          fittings.quad(p(i, 0, -4.6), p(i, 0, 0), p(i + 1, 0, 0), p(i + 1, 0, -4.6), rust);
          fittings.quad(p(i, 1, 0), p(i, 1, -4.6), p(i + 1, 1, -4.6), p(i + 1, 1, 0), rust);
        }
      }
    }
    if (!broken || j % 6 !== 1) {
      const y = levels[rim]![0] + phase * 0.88;
      const rad = levels[rim]![1];
      fittings.brick(
        th,
        th + span * 0.985,
        y - 0.78,
        y + 1.44 + rand(),
        rad + 1.37,
        rad + 1.87,
        6.9,
        paint(0x9b5f46, 0.75 + 0.48 * rand()),
      );
    }
    if (broken && j % 5 === 0) {
      const p0 = p(rim, 0, -1.4);
      fittings.rod(p0, [p0[0] + rand() * 4, p0[1] + 2 + rand() * 9, p0[2]], 0.34, iron, 5);
    }
  }
  // A radial crown of tapering lintel blocks wraps over the mouth.
  const radial = (r: number, t: number, depth: number): Point => [
    r * cos(t),
    13 + r * sin(t),
    Math.sqrt(Math.max(4, 44.3 ** 2 - (r * cos(t)) ** 2)) + depth - 2.16 * sin(t),
  ];
  for (let i = 0; i < 21; i++) {
    const a = (Math.PI * i) / 21,
      b = a + (Math.PI * 0.985) / 21;
    const d = 2 + rand() * 0.86,
      col = paint(i % 3 === 0 ? 0xba8764 : 0x8c4d39, 0.67 + rand() * 0.59);
    fittings.block(
      radial(15, a, d),
      radial(21, a, d),
      radial(21, b, d),
      radial(15, b, d),
      radial(15, a, -12),
      radial(21, a, -12),
      radial(21, b, -12),
      radial(15, b, -12),
      col,
    );
  }
  const dark = 0x150e10;
  fittings.slab(0, 12, 27, 36, 37, 2, dark);
  fittings.slab(0, 1.8, 36, 33, 2.4, 26, 0x44322d);
  const hot = randomStream(962);
  for (const k of [-1, 1]) {
    for (let j = 0; j < 5; j++)
      fittings.slab(
        k * 17.8,
        1.45 + j * 2.92,
        38,
        5.9,
        2.84,
        14 + rand(),
        paint(0x85422c, 0.68 + rand() * 0.68),
        k * 0.21,
      );
    fittings.slab(16 * k, 9, 33, 1.72, 17, 18, dark);
  }
  for (let j = 0; j < 18; j++) {
    const x = rand() * 24 - 12;
    const z = 32.4 + rand() * 4,
      hotSpot = rand() ** 2;
    const high = 2.94 + hotSpot;
    fittings.slab(x, 3.06, z, 1.75, 1.4, 1.21, 0x24100b, hot() * 2);
    coal.rod(
      [x - 0.39, 3.7, z + 0.48],
      [x + 0.46, high + 0.87, z + 0.59],
      0.14 + 0.37 * rand(),
      hotSpot > 0.6 ? 0xff772a : 0x9e2712,
      5,
      0.07,
    );
    for (let k = 0; k < 6; k++) {
      const px = x + (hot() - 0.5) * 2.8,
        py = 3 + hot() * 1.2 + 1.7 * hotSpot,
        pz = z + 0.22 + hot() * 2;
      coal.slab(
        px,
        py,
        pz,
        0.12 + 0.44 * hot(),
        0.07 + 0.19 * hot(),
        0.16,
        hot() > 0.8 ? 0xffae54 : 0xe7420d,
        hot() * 2,
      );
    }
  }
  const courses = broken ? [7, 10] : [7, 8, 11, 15, 17];
  for (const i of courses) {
    const [y, r] = levels[i]!;
    fittings.band(y - 1, 1.81, r + 1.4, 1.92, iron, 38);
    fittings.band(y + 0.76, 0.27, r + 1.56, 1.67, rust, 38);
    for (let j = 0; j < 11; j++) {
      const t = (TAU * (j + 0.32 * i)) / 11;
      fittings.slab(...polar(0, y, 0, r + 1.8, t), 2.65, 5.76, 0.86, iron, t);
      for (const h of [-1.7, 1.57])
        fittings.slab(...polar(0, y + h, 0, r + 2.25, t), 0.66, 0.66, 0.44, 0xb0734f, t);
    }
  }
  // Shattered talus and spent firebrick hide the junction with the bank.
  for (let i = 0; i < 56; i++) {
    const t = rand() * TAU,
      r = 42 + rand() * 7;
    fittings.slab(
      ...polar(0, rand() * 1.3, 0, r, t),
      2.2 + rand() * 5,
      3.8 + rand() * 2.47,
      1.5 + rand() * 4,
      paint(0x753421, 0.52 + rand() * 0.87),
      rand() * 5.8,
    );
  }
  return { wall: clay.geometry(), frame: fittings.geometry(), coals: coal.geometry() };
}

/** Ragged upper kiln drifting over a vertical aperture. Meshes have inner
 * walls, so the muzzle still reads as brick when seen directly from below. */
export function throat(variant: number) {
  const g = new Clay(),
    rand = randomStream(4325 + 109 * variant);
  const count = 31,
    da = TAU / count;
  for (let j = 0; j < count; j++) {
    const a = j * da;
    const fall = Math.max(0, Math.round(3 + sin(a * 2.7 + variant) * 1.43 + sin(a * 4) + rand() * 1.41));
    for (let i = 0; i < fall; i++) {
      const t = a + (i % 2) * da * 0.5 + rand() * 0.004;
      const r = 43 - i * 1.77 + rand();
      g.brick(
        t,
        t + da * 0.977,
        -5.42 * i - 5.43 + rand() * 0.33,
        -i * 5.42,
        r - 1.56,
        r,
        6.99 + rand(),
        paint(i % 3 === 1 ? 0x91513c : 0x975f46, 0.52 + rand() * 0.77),
      );
    }
    g.brick(a, a + da * 0.99, 0, 5.2 + rand() * 1.1, 44.8, 46.39, 8.6, paint(0xae7759, 0.7 + rand() * 0.48));
    if (j % 2 === 0) {
      g.brick(a, a + da * 0.91, 5.31, 9.4 + rand() * 3.72, 43, 42, 6, paint(0x603126, 0.6 + rand() * 0.35));
    }
  }
  g.band(-2, 1.52, 44.66, 2.17, iron);
  g.band(4.4, 1.4, 46.94, 2.6, iron);
  for (let j = 0; j < 11; j++) {
    const t = (j * TAU) / 11;
    g.slab(...polar(0, 2, 0, 46.31, t), 2.82, 9.2, 2.25, iron, t);
    for (const h of [-1.15, 5.03]) g.slab(...polar(0, h, 0, 47.5, t), 0.85, 0.9, 0.47, 0xcf9260, t);
  }
  return g.geometry();
}

export function gantry() {
  const g = new Clay();
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      const line = (k: number): Point => [side * (16 - 10 * k), 108 * k, face * (11 - 6.75 * k)];
      g.slab(...line(0), 8, 21, 8, 0x57443d);
      g.rod(line(0), line(1), 2.18, iron, 4, 1.61);
      for (let i = 0; i < 6; i++) {
        const a = line(i / 6),
          b = line((i + 1) / 6);
        g.rod(a, [-b[0], b[1], b[2]], 0.83, 0x633626, 4);
        g.rod(a, [b[0], b[1], -b[2]], 0.64, iron, 4);
        g.rod(a, [-a[0], a[1], a[2]], 0.73, 0x49302d, 4);
        g.slab(...b, 4.3, 3.8, 2.71, 0x623826);
      }
    }
  g.slab(0, 106, 0, 51, 5.45, 6.21, iron);
  g.slab(0, 109, 0, 54, 1.1, 8.1, 0x98482c);
  for (const x of [-22, -10, 10, 22]) {
    const r = Math.abs(x) === 22 ? 5.8 : 3.77;
    const pt = (t: number): Point => [x + cos(t) * r, 110 + sin(t) * r, 4.4];
    for (let j = 0; j < 16; j++) {
      const p = pt((j * TAU) / 16);
      g.rod(p, pt(((j + 1) * TAU) / 16), 0.59, iron, 5);
      if (j % 2 === 0) g.rod(p, [x, 110, 4.4], 0.27, rust, 4);
    }
    g.rod([x, 110, 1], [x, 110, 6.3], 1.48, rust, 8);
  }
  return g.geometry();
}

export function skip() {
  const g = new Clay();
  for (const k of [-1, 1]) {
    g.rod([0, 0, k * 0.82], [0, -4.28, k * 3.67], 0.27, iron, 5);
    g.rod([k * 2.21, 0, -0.74], [k * 2.21, 0, 0.74], 1.06, iron, 9);
    g.slab(k * 2.24, 0, 0.76, 1.04, 0.61, 0.19, rust);
  }
  g.slab(0, -0.68, 0.54, 6, 0.74, 1, 0x452f28);
  for (let i = 0; i < 8; i++) {
    g.brick((i * TAU) / 8, ((i + 1) * TAU) / 8, -10, -4.2, 2.48, 4.13, 0.3, i % 2 ? 0x6e3327 : 0x8a4227);
    g.slab(...polar(0, -4.66, 0, 4.02, (i * TAU) / 8), 0.31, 1.62, 0.32, iron, (i * TAU) / 8);
  }
  g.band(-4.8, 0.86, 4.23, 0.46, iron, 8);
  g.rod([0, -10.3, 0], [0, -9.88, 0], 2.44, iron, 8);
  return g.geometry();
}

export function windsock() {
  const g = new Clay(),
    flags = new Clay(),
    rand = randomStream(423);
  g.rod([0, -2, 0], [0, 33, 0], 0.49, iron, 7, 0.298);
  g.rod([0, 32.33, -6], [0, 32.33, 6.78], 0.28, iron, 6);
  g.rod([0, 32.33, 5.5], [0, 32.33, 9.35], 1.61, 0x7f3a22, 3, 0.061);
  for (const j of [-1, 1]) {
    g.quad([0, 32.33, -5], [0, 32.33, -8], [0, 32.33 + j * 1.36, -6.87], [0, 32.33 + j * 1.36, -3.59], rust);
  }
  for (let i = 0; i < 4; i++)
    g.rod([0, 26.1 + i * 0.77, 0], [0, 26.66 + i * 0.77, 0], 0.75, i % 2 ? iron : 0x84261a, 7);
  for (let i = 0; i < 5; i++) {
    const length = 13 + rand() * 19;
    const count = 19;
    let prev = 0;
    for (let j = 0; j <= count; j++) {
      const u = j / count;
      const z = length * u;
      const y = 29 - i * 0.73 - (2.83 + i * 0.75) * u + sin(8 * u + i * 0.39) * u;
      const x = 0.5 + 1.34 * sin(z * 0.17) * u + i * 0.061;
      const w = (1 - u ** 4) * (0.46 + rand() * 0.5);
      const col = paint(i === 2 ? 0x8a2219 : 0x731b13, 0.65 + 0.84 * rand());
      const a = flags.point([x, y, z], col, u, i * 0.2);
      const b = flags.point([x + 0.11, y - w, z], col, u, (i + 1) * 0.2);
      if (j && !(u > 0.72 && rand() < 0.14)) flags.face(prev, a, b, prev + 1);
      prev = a;
    }
  }
  return { base: g.geometry(), cloth: flags.geometry() };
}

export function windCloth(time: T.Uniform<number>) {
  const m = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.94, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.gale = time;
    s.vertexShader =
      'uniform float gale;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float amt=uv.x*(1.48+uv.y);
      transformed.x+=amt*(sin(uv.x*9.-gale*3.1)+.4*cos(uv.x*22.-gale*5.73+uv.y));
      transformed.y+=amt*(.36*cos(uv.x*12.-gale*4.6+uv.y)+.4*sin(gale*2.+uv.y));
    `,
      );
  };
  return m;
}

/** Firebrick flume carrying the old draft from kiln to kiln. A voussoir has
 * two different soffits and a solid haunch, casting stepped shadows when
 * viewed from the bank. The endpoints are real kiln centres. */
export function gallery(span: number, height: number, seed: number) {
  const g = new Clay(),
    rand = randomStream(seed);
  const count = Math.max(2, Math.round(span / 83));
  const pitch = span / count;
  const rx = pitch * 0.395,
    ry = Math.min(height * 0.41, rx * 1.17);
  const spring = height - ry - 12;
  const point = (x: number, y: number, z: number): Point => [x - span / 2, y, z];
  for (let j = 0; j <= count; j++) {
    const x = j * pitch;
    const r = pitch - 2 * rx;
    if (j > 0 && j < count) {
      g.slab(...point(x, spring * 0.5 - 6, 0), r, spring + 12, 21, 0x6c3c32);
      g.slab(...point(x, 13, 0), r * 1.31, 39, 28, 0x67392b);
      for (const sign of [-1, 1]) {
        const a = point(x, -7, sign * 15),
          b = point(x, spring + 8, sign * 9);
        g.rod(a, b, 6.81, paint(0x6d3f31, 0.86), 4, 4.7);
      }
      for (const y of [spring - 4, spring + 0.41]) g.slab(...point(x, y, 0), r + 4, 2.41, 26, 0x865844);
    }
    if (j === count) continue;
    const center = x + pitch * 0.5;
    const arc = (a: number, z: number, offset = 0): Point =>
      point(center + (rx + offset) * cos(a), spring + (ry + offset) * sin(a), z);
    for (let i = 0; i < 17; i++) {
      const a = (i * Math.PI) / 17,
        b = ((i + 1) * Math.PI) / 17;
      const ink = paint(i === 8 ? 0xb58b66 : 0x8b523e, 0.61 + rand() * 0.66);
      const d = 10.5 + 2.39 * rand();
      g.block(
        arc(a, d),
        arc(b, d),
        arc(b, d, 7),
        arc(a, d, 7),
        arc(a, -d),
        arc(b, -d),
        arc(b, -d, 7),
        arc(a, -d, 7),
        ink,
      );
      for (const k of [-9, 9]) {
        const first = arc(a, k, 5),
          last = arc(b, k, 5);
        g.quad(first, last, [last[0], height, k], [first[0], height, k], 0x633c2e);
      }
    }
    for (const k of [-1, 1])
      g.slab(
        center - span * 0.5 + k * (pitch * 0.5 + rx) * 0.5,
        spring + (height - spring) * 0.5,
        0,
        pitch * 0.5 - rx,
        height - spring,
        18,
        0x55332c,
      );
    g.slab(center - span * 0.5, height, 0, pitch, 6.7, 21, 0x54342d);
    for (const k of [-9, 9]) {
      g.slab(center - span * 0.5, height + 2, k, pitch, 1.52, 4, 0x925a3b);
      for (let i = 0; i < 6; i++) {
        const px = x + (pitch * i) / 6;
        if (rand() > 0.81) continue;
        g.slab(
          ...point(px + pitch / 12, height + 4.8, k),
          pitch / 6 - 0.31,
          3.1 + rand() * 2,
          3.9,
          paint(0x8b492e, 0.61 + 0.68 * rand()),
        );
      }
    }
  }
  return g.geometry();
}

/** One continuous line of ironwork per crossing. Never sample a random
 * obstacle centre as a support. Both feet live beyond the surveyed shore. */
export function buildWorks(
  scene: T.Scene,
  w: number,
  h: number,
  start: { x: number; y: number },
  margin: (x: number, z: number) => number,
  seed: number,
  time: T.Uniform<number>,
  lift=0,
  terrain?: RiftSurface,
) {
  const intact = kilnModel(0),
    cut = kilnModel(1),
    tower = gantry(),
    bucket = skip(),
    sock = windsock();
  const clay = fired('brick', true),
    metal = fired('iron', true),
    ceramic = fired('kiln', true);
  const flame = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false });
  const hanging=inversion(scene,start,lift,bucket,metal,intact,clay,ceramic,flame);
  const banners = windCloth(time);
  const rand = randomStream(seed ^ 0x291ab);
  const seats: { x: number; z: number; r: number; broken: boolean }[] = [];
  const sights = new Map<string, { x: number; y: number; z: number; size: number; angle: number }>();
  function register(id: string, x: number, y: number, z: number, size: number, angle: number) {
    const previous = sights.get(id);
    if (
      !previous ||
      Math.hypot(previous.x - start.x, previous.z - start.y) > Math.hypot(x - start.x, z - start.y)
    )
      sights.set(id, { x, y, z, size, angle });
  }
  function chimney(x: number, z: number, scale: number, angle: number, broken: boolean) {
    const r = 54 * scale;
    if (margin(x, z) > -r * 1.2 - 4 || seats.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + r + 25))
      return false;
    seats.push({ x, z, r, broken });
    const set = broken ? cut : intact;
    const key = broken ? 'ruin' : 'bottle';
    const level = scale * 1.8 + Math.max(0, -margin(x, z) - r) * 0.062 + terrainLift(terrain, x, z);
    seat(scene, set.wall, clay, key, x, level, z, scale, angle, false);
    seat(scene, set.frame, ceramic, 'hoops', x, level, z, scale, angle, false);
    seat(scene, set.coals, flame, 'draft', x, level, z, scale, angle, false);
    register(key, x, level, z, scale, angle);
    return true;
  }
  // A high and a broken flue bracket the approach, independent of the
  // orientation selected by the shoreline generator.
  const sign = start.y < h * 0.5 ? -1 : 1;
  for (const side of [sign, -sign]) {
    const x = start.x + (side === sign ? 234 : 407);
    for (let offset = 210; offset < 757; offset += 24) {
      const z = start.y + offset * side;
      if (!chimney(x, z, side === sign ? 1.88 : 1.48, Math.atan2(start.x + 70 - x, start.y - z), false))
        continue;
      if (side === sign) {
        // Build the next flue along the contour, leaving a full arch span
        // between the two broad feet. Do not bridge across a playable inlet.
        const X = x + 321;
        for (let p = 0; p <= 226; p += 14) {
          const Z = z + p * side;
          if (margin(X, Z) > -126) continue;
          if (
            ![0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84].every(
              (f) => margin(x + 321 * f, z + side * p * f) < -57,
            )
          )
            continue;
          if (chimney(X, Z, 1.57, Math.atan2(start.x - X, start.y - Z), false)) break;
        }
      }
      break;
    }
  }
  for (let i = 0; i < 256; i++) {
    const x = rand() * (w + 752) - 376,
      z = rand() * (h + 752) - 376;
    const inward = Math.atan2(margin(x + 9, z) - margin(x - 9, z), margin(x, z + 9) - margin(x, z - 9));
    const m = margin(x, z);
    if (m > -97 || m < -496) continue;
    chimney(x, z, 1.04 + rand() * 1.63, inward + (rand() - 0.5) * 1.7, i % 3 === 1);
  }
  // The line between any two anchors must remain off the map even where
  // the active shore folds inwards. A socket carries only one high flume.
  const used = new Set<number>();
  for (let i = 0; i < seats.length; i++) {
    if (used.has(i)) continue;
    const a = seats[i]!;
    const distance = (b: typeof a) => Math.hypot(b.x - a.x, b.z - a.z);
    const candidates = seats
      .map((seat, index) => ({ seat, index }))
      .filter(({ seat: b, index }) => index > i && !used.has(index) && distance(b) < 443)
      .sort((u, v) => distance(u.seat) - distance(v.seat));
    const peer = (
      i === 0
        ? [...candidates.filter((p) => p.index === 1), ...candidates.filter((p) => p.index !== 1)]
        : candidates
    ).find(({ seat: b }) => {
      const d = distance(b),
        n = Math.ceil(d / 11);
      for (let j = 0; j <= n; j++) {
        const t = j / n;
        if (margin(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > -43) return false;
      }
      return true;
    });
    if (!peer) continue;
    const b = peer.seat;
    const height = Math.min(a.r * (a.broken ? 1.04 : 1.39), b.r * (b.broken ? 1.01 : 1.41));
    const d = distance(b),
      x = (a.x + b.x) * 0.5,
      z = (a.z + b.z) * 0.5;
    const yaw = Math.atan2(a.z - b.z, b.x - a.x);
    const arches = gallery(d, height, seed + i);
    if (terrain) drapeGeometry(arches.rotateY(yaw), terrain, x, z);
    seat(scene, arches, ceramic, 'arches', x, 0, z, 1, terrain ? 0 : yaw, false);
    const toward = sin(yaw) * (start.x - x) + cos(yaw) * (start.y - z) > 0 ? yaw : yaw + Math.PI;
    const sight = { x, y: height * 0.22 + terrainLift(terrain, x, z), z, size: d / 207, angle: toward };
    if (!sights.has('arches') || i === 0) sights.set('arches', sight);
    used.add(i);
    used.add(peer.index);
  }
  const skyline = new Clay();
  // Smothered industrial stacks at a second scale behind the bottle kilns.
  for (let i = 0; i < 123; i++) {
    const x = rand() * (w + 1060) - 530,
      z = rand() * (h + 1060) - 530;
    const m = margin(x, z);
    if (m > -213 || m < -688 || seats.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 25)) continue;
    const y = 131 + rand() ** 1.3 * 245,
      r = 6 + rand() * 15;
    const ink = paint(0x3c2d2d, 0.51 + rand() * 1.08);
    skyline.rod([x, -2, z], [x, y, z], r * 1.16, ink, 9, r * 0.62);
    skyline.rod([x, y * 0.22, z], [x, y * 0.441, z], r * 1.73, ink, 9, r * 0.9);
    for (const f of [0.82, 0.971]) skyline.rod([x, y * f, z], [x, y * f + 4, z], r * 0.81, iron, 9);
    skyline.slab(x, 28, z, r * 3.26, 71, r * 3.44, ink);
  }
  seat(scene, drapeGeometry(skyline.geometry(), terrain), ceramic, 'chimneys', 0, 0, 0, 1, 0, false);
  const suspension = new Clay();
  const buckets: { mesh: T.Mesh; phase: number }[] = [];
  function support(x: number, z: number, k: number) {
    let y = z;
    while (margin(x, y) > -65 || seats.some((p) => Math.hypot(x - p.x, y - p.z) < p.r + 38)) y += 11 * k;
    return y;
  }
  for (let x = start.x + 81; x < w + 92; x += 534 + rand() * 286) {
    const a = support(x, Math.min(h * 0.21, 186), -1),
      b = support(x, Math.max(h * 0.79, h - 186), 1);
    const scale = 1.31 + rand() * 0.55;
    let height = scale * 110;
    const firstLift = terrainLift(terrain, x, a), lastLift = terrainLift(terrain, x, b);
    // Raise both towers together so the lower cable, including the hanging
    // skips, clears the highest part of its span without changing its sag.
    if (terrain) {
      for (let z = a; z <= b; z += terrain.unit) {
        const u = (z - a) / (b - a);
        const base = (1-u)*firstLift + u*lastLift + (lift===.5 ? 28*sin(3*Math.PI*u) : 0);
        const sag = Math.max(.23, .33*(1-2*lift)) * 4*u*(1-u);
        for (const dx of [-16, 0, 16])
          height = Math.max(height, (62 + terrainLift(terrain, x + dx, z) - base) / (1 - sag));
      }
    }
    for (const z of [a, b]) {
      const foot = z === a ? firstLift : lastLift;
      const pole = seat(scene, tower, metal, 'headstock', x, foot, z, scale, Math.PI * 0.5, false);
      if (terrain) { pole.scale.y = height / 110; pole.updateMatrix(); }
      register('headstock', x, foot, z, scale, z === a ? 0 : Math.PI);
    }
    for (let line = 0; line < 2; line++) {
      const sag = height * (line ? 0.23 : 0.33)*(1-2*lift);
      function at(u: number): Point {
        return [x + (line ? 5.8 : -5.8), height + (1-u)*firstLift + u*lastLift - sag * 4 * u * (1 - u) + (lift===.5?28*sin(3*Math.PI*u):0), a + (b - a) * u];
      }
      for (let i = 0; i < 50; i++)
        suspension.rod(at(i / 50), at((i + 1) / 50), line ? 0.29 : 0.44, 0x2b2222, 4, undefined, false);
      if (!line)
        for (let n = 54 + rand() * 88; n < b - a; n += 109 + rand() * 66) {
          const p = at(n / (b - a));
          const m = seat(scene, bucket, metal, 'skip', ...p, scale, Math.PI * 0.5, false);
          buckets.push({ mesh: m, phase: rand() * TAU });
          register('skip', ...p, scale, Math.PI * 0.5);
        }
    }
  }
  seat(scene, suspension.geometry(), metal, 'wire', 0, 0, 0, 1, 0, false);
  function vane(x: number, y: number, z: number, size: number) {
    seat(scene, sock.base, metal, 'vane', x, y, z, size, 0.27);
    seat(scene, sock.cloth, banners, 'streamer', x, y, z, size, 0.27, false);
    register('vane', x, y, z, size, 0.27);
  }
  const flags: { x: number; z: number }[] = [];
  for (let i = 0; i < 427; i++) {
    const x = rand() * w,
      z = rand() * h;
    const marginAt = margin(x, z);
    if (marginAt < -32 || marginAt > -6) continue;
    const scale = 0.91 + rand() ** 1.63 * 1.14;
    if (flags.some((p) => Math.hypot(x - p.x, z - p.z) < 73)) continue;
    flags.push({ x, z });
    vane(x, terrainLift(terrain, x, z), z, scale);
  }
  function animate(t: number) {
    hanging(t);
    for (const { mesh, phase } of buckets) {
      mesh.rotation.z = sin(t * 1.04 + phase) * (0.07+.26*lift) + (lift===1?Math.PI:lift?sin(phase)*.9:.071);
      mesh.rotation.x = sin(t * 0.89 + phase) * 0.044;
      mesh.updateMatrix();
    }
  }
  const setback = (x: number, z: number) =>
    seats.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z) - p.r), Infinity);
  return { vane, animate, sights, setback };
}
