import type { P, SiteTool, V } from '../design';

export const scale: P = ['iron', 0x54443c];
export const rust: P = ['iron', 0x864b37];
export const steel: P = ['iron', 0x817069];
export const black: P = ['iron', 0x302c2c];
export const brass: P = ['bronze', 0x9d5e37];
export const glint: P = ['bronze', 0xb48566];
export const mortar: P = ['stone', 0x513930];
export const fireclay: P = ['ceramic', 0xd4b392];
export const cotton: P = ['cloth', 0xa13424];
export const turns = Math.PI * 2;

// Stable in drawing coordinates, independent of room-part and render order.
export function variation(i: number, j: number) {
  const v = Math.sin(i * 47.712 + j * 171.443) * 36419.7;
  return v - Math.floor(v);
}

const red = [0x8c4030, 0x9d4b35, 0x75362b, 0xa45944, 0x793f32, 0x60302a, 0x984d3c];
const bone = [0xdcaf8a, 0xc58b6d, 0xd0a588, 0xb08268];

export function brick(i: number, j: number, bloom: number): P {
  const salt = bloom + (variation(i, j) - 0.49) * 0.43;
  const clay = salt > 0.68 ? bone : red;
  return ['brick', clay[Math.floor(variation(j, i * 2.4) * clay.length)]!];
}

/** Connect corresponding edges. Each section has the same point count. */
export function join(s: SiteTool, a: V[], b: V[], p: P, closed = true) {
  for (let i = 0; i < a.length - (closed ? 0 : 1); i++) {
    const k = (i + 1) % a.length;
    s.quad(a[i]!, a[k]!, b[k]!, b[i]!, p);
  }
}

/** Profiles have convex ends, but can change their taper between stations. */
export function cast(s: SiteTool, sections: V[][], p: P, caps = true) {
  for (let i = 1; i < sections.length; i++) join(s, sections[i - 1]!, sections[i]!, p);
  if (!caps) return;
  const a = sections[0]!,
    b = sections[sections.length - 1]!;
  for (let i = 2; i < a.length; i++) {
    s.tri(a[0]!, a[i]!, a[i - 1]!, p);
    s.tri(b[0]!, b[i - 1]!, b[i]!, p);
  }
}

export function rect(u: number, v: number, h: number, w: number, d: number, cut = 0): V[] {
  const x = w / 2,
    z = d / 2;
  if (!cut)
    return [
      [u - x, v - z, h],
      [u + x, v - z, h],
      [u + x, v + z, h],
      [u - x, v + z, h],
    ];
  return [
    [u - x + cut, v - z, h],
    [u + x - cut, v - z, h],
    [u + x, v - z + cut, h],
    [u + x, v + z - cut, h],
    [u + x - cut, v + z, h],
    [u - x + cut, v + z, h],
    [u - x, v + z - cut, h],
    [u - x, v - z + cut, h],
  ];
}

export type Face = 'front' | 'back' | 'left' | 'top';

// In the plane of a mounting plate. X to the right, Y up, Z out of the plate.
export function mount([u, v, h]: V, face: Face) {
  return (x: number, y: number, z: number): V => {
    switch (face) {
      case 'left':
        return [u - z, v + x, h + y];
      case 'back':
        return [u - x, v - z, h + y];
      case 'top':
        return [u + x, v - y, h + z];
      default:
        return [u + x, v + z, h + y];
    }
  };
}

export function bolt(s: SiteTool, centre: V, face: Face, r: number, p: P = steel) {
  const at = mount(centre, face);
  const tip = at(0, 0, r * 0.65);
  const rim = (i: number) => at(r * Math.cos((i * turns) / 6), r * Math.sin((i * turns) / 6), -0.04 * r);
  let a = rim(0);
  for (let i = 1; i <= 6; i++) {
    const b = rim(i);
    s.tri(a, b, tip, p);
    a = b;
  }
}

/** Section of a hollow casting, rotated around a shaft. (radius, axial distance). */
export function lathe(
  s: SiteTool,
  centre: V,
  face: Face,
  path: [number, number][],
  p: P,
  count = 24,
  start = 0,
  end = turns,
) {
  const at = mount(centre, face);
  const sample = (a: number) => path.map(([r, z]) => at(r * Math.cos(a), r * Math.sin(a), z));
  let a = sample(start);
  for (let i = 1; i <= count; i++) {
    const b = sample(start + ((end - start) * i) / count);
    join(s, a, b, p);
    a = b;
  }
}

/** The front face of the rim is at centre. A cast hub and cotter project 0.14 R. */
export function wheel(
  s: SiteTool,
  centre: V,
  face: Face,
  r: number,
  spokes: number,
  p: P,
  teeth = 0,
  rotation = 0,
) {
  const at = mount(centre, face);
  const n = spokes * 4;
  const outline: [number, number][] = [
    [r * 0.84, -r * 0.135],
    [r * 0.976, -r * 0.135],
    [r, -r * 0.104],
    [r, -r * 0.019],
    [r * 0.976, 0],
    [r * 0.88, 0],
    [r * 0.84, -r * 0.04],
  ];
  lathe(s, centre, face, outline, p, n);
  if (!teeth)
    lathe(
      s,
      centre,
      face,
      [
        [r * 0.94, -r * 0.005],
        [r * 0.954, r * 0.012],
        [r * 0.975, -r * 0.005],
      ],
      steel,
      n,
    );
  for (let i = 0; i < spokes; i++) {
    const a = (turns * i) / spokes + rotation;
    const point = (x: number, y: number, z: number) =>
      at(r * (x * Math.cos(a) - y * Math.sin(a)), r * (x * Math.sin(a) + y * Math.cos(a)), r * z);
    const rib = (x: number, w: number, z: number) => [
      point(x, -w, -0.12),
      point(x, w, -0.12),
      point(x, w, z - 0.025),
      point(x, w * 0.75, z),
      point(x, -w * 0.75, z),
      point(x, -w, z - 0.025),
    ];
    cast(
      s,
      [rib(0.17, 0.11, 0.014), rib(0.34, 0.061, 0.002), rib(0.73, 0.053, -0.017), rib(0.87, 0.098, -0.014)],
      p,
      false,
    );
    bolt(s, point(0.91, 0, 0), face, 0.033 * r, steel);
    if (r > 8) {
      bolt(s, point(0.275, 0, 0.015), face, 0.027 * r, glint);
      bolt(s, point(0.84, 0.349, 0), face, 0.027 * r, steel);
    }
  }
  if (teeth) {
    for (let i = 0; i < teeth; i++) {
      const a = (i * turns) / teeth;
      const tooth = (x: number, w: number) =>
        [-0.126, -0.012].flatMap((z, k) =>
          [k ? w : -w, k ? -w : w].map((y) =>
            at(r * (x * Math.cos(a) - y * Math.sin(a)), r * (x * Math.sin(a) + y * Math.cos(a)), r * z),
          ),
        );
      cast(s, [tooth(0.98, 0.078), tooth(1.103, 0.052)], p);
    }
  }
  s.tube(
    [at(0, 0, -0.18 * r), at(0, 0, -0.012 * r), at(0, 0, 0.031 * r)],
    [0.231 * r, 0.235 * r, 0.197 * r],
    p,
    spokes * 2,
  );
  lathe(
    s,
    centre,
    face,
    [
      [r * 0.137, r * 0.031],
      [r * 0.162, r * 0.052],
      [r * 0.199, r * 0.031],
    ],
    steel,
    spokes * 2,
  );
  s.tube(
    [at(0, 0, 0.028 * r), at(0, 0, 0.085 * r), at(0, 0, 0.133 * r)],
    [0.123 * r, 0.12 * r, 0.095 * r],
    scale,
    8,
  );
  bolt(s, at(0, 0, r * 0.132), face, 0.047 * r, glint);
}

/** Two frayed tails separate past the first third. The hem has a folded ridge. */
export function pennant(s: SiteTool, [u, v, h]: V, length: number, width: number, lift: number, sweep = 0) {
  const station = (x: number, y: number, fold: number): V => [
    u + length * x,
    v + sweep * x + 0.057 * length * Math.sin(16 * x) + 0.29 * width * fold + 0.23 * y * Math.cos(12 * x),
    h + lift * x + width * (y + (0.13 + 0.16 * x) * Math.sin(18 * x) * x),
  ];
  for (const side of [-1, 1]) {
    const stripe = (x: number) => {
      const fade = 1 - x;
      const tear = Math.max(0, x - 0.28);
      const y = side * tear * 0.34;
      const w = side * Math.pow(fade, 0.69) * (0.49 + 0.091 * Math.sin(47 * x));
      return [station(x, y, 0), station(x, y + w * 0.52, side * fade * 0.64), station(x, y + w, 0)];
    };
    let a = stripe(0);
    const n = side < 0 ? 13 : 16;
    for (let i = 1; i <= n; i++) {
      const b = stripe(i / 17);
      join(s, a, b, cotton, false);
      if (i === 7 || i === 10) {
        s.tri(a[2]!, b[2]!, station(i / 17 + 0.13, side * 0.47, side * 0.2), cotton);
      }
      a = b;
    }
    const tip = station((n + 1) / 17, side * 0.25, 0.12);
    s.tri(a[0]!, a[1]!, tip, cotton);
    s.tri(a[1]!, a[2]!, tip, cotton);
  }
}
