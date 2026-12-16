import * as T from 'three';
import { Clay, TAU, type Point, sin, cos, paint, mix } from '../cinder/craft';
import { randomStream } from '../crystal/forest';
import { berth, nacre } from './nacre';
import { ringlet, rope, wrack } from './calcium';
import { span, veil, lattice } from './silk';
import { drop } from './salvage';

type Dice = () => number;
const oak = 0x4b382e,
  tar = 0x382328,
  edge = 0xc6ac88,
  salt = 0xd5c6af,
  brass = 0x937455;

// Cable links are sampled by distance along the sag, alternating planes
// as they turn at the bottom. Each ring physically passes through the next.
function chain(g: Clay, a: Point, b: Point, sag: number, d: number) {
  const at = (t: number) => {
    const p = mix(a, b, t);
    p[1] -= 4 * sag * t * (1 - t);
    return new T.Vector3(...p);
  };
  const curve = new T.CatmullRomCurve3(Array.from({ length: 19 }, (_, i) => at(i / 18)));
  const n = Math.max(2, Math.round(curve.getLength() / d));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const o = curve.getPointAt(t);
    const along = curve.getTangentAt(t);
    const out = along
      .clone()
      .cross(new T.Vector3(1, 0, 0))
      .normalize();
    const other = out.clone().cross(along);
    const a = 0.19 * sin(i * 0.11) + (i * Math.PI) / 2;
    const side = out.multiplyScalar(cos(a)).addScaledVector(other, sin(a));
    const ring = (j: number) =>
      o
        .clone()
        .addScaledVector(along, 0.68 * d * cos((TAU * j) / 10))
        .addScaledVector(side, 0.38 * d * sin((TAU * j) / 10))
        .toArray() as Point;
    for (let j = 0; j < 10; j++)
      g.rod(ring(j), ring(j + 1), 0.108 * d, j > 6 ? 0x583b30 : brass, 4, 0.102 * d, false);
  }
}

function bell() {
  const g = new Clay();
  const cross = [
    [0, 0],
    [2.6, -0.31],
    [4, -1.2],
    [4.74, -3.1],
    [4.63, -4.2],
    [5.16, -8],
    [6.6, -12],
    [8.23, -13.4],
    [8.41, -14.3],
    [7.73, -14.3],
    [5.4, -12.6],
    [4, -7.4],
    [3.5, -3.6],
    [0, -2.7],
  ] as const;
  const wrap = (a: number, y: number, r: number): Point => [r * cos(a), y, r * sin(a)];
  for (let i = 0; i < 34; i++) {
    const a = (TAU * i) / 34,
      b = (TAU * (i + 1)) / 34;
    for (let j = 1; j < cross.length; j++) {
      const [r, y] = cross[j - 1]!,
        [s, z] = cross[j]!;
      const patina = paint(j > 9 ? 0x402932 : 0x48665a, 0.71 + 0.21 * cos(i * 4.1));
      g.quad(
        wrap(a, y, r),
        wrap(b, y, r),
        wrap(b, z, s),
        wrap(a, z, s),
        patina,
        j === 7 || j === 4 ? 0xe0b266 : patina,
      );
      if ([4, 6, 8].includes(j)) g.rod(wrap(a, z, s), wrap(b, z, s), 0.22, brass, 5);
    }
  }
  g.rod([0, -1, 0], [0, -17, 0], 0.61, tar, 8);
  drop(g, [0, -15.9, 0], 1.29, brass, 12, 1.43);
  return g.geometry();
}

function wreck(g: Clay, shell: Clay, cloth: Clay, rand: Dice) {
  // +Z points at the bow. The inverted keel rises in the same direction
  // while every rib has a different break point below the waterline.
  const point = (u: number, v: number, s: number): Point => {
    const f = 1 - u * u;
    const bend = v * 2.38;
    const beam = (6 + 36 * f) * (1 - 0.41 * Math.max(0, u));
    const x = s * (beam * sin(bend) + 0.39 * cos(69 * u + 12 * v)) + 34 * u - 0.9 * v * 19;
    const y = 27 * sin(u * 0.97) + 56 * u + 11 * u * u - v * (83 - 35 * u * u) - 11 * sin(bend * 0.74) * v;
    return [x, y, 211 * u + 37 * v - 12 * sin(v * 3.2) + 5 * u * u];
  };
  const spine = (u: number) => point(u, 0, 1);
  const tip: Point = [54, 122, 246];
  const N = 31;
  for (let i = 0; i < N; i++) {
    const u = (i * 2) / N - 1,
      k = ((i + 1) * 2) / N - 1;
    g.rod(spine(u), spine(k), 5.6 - 1.91 * u * u, oak, 7, 5.8 - 1.91 * k * k);
    for (const s of [-1, 1]) {
      if (i > 6 || s < 0) g.rod(point(u, 0.06, s), point(k, 0.06, s), 1.37, edge, 5, 1.46);
      if (rand() < 0.81) {
        const p = spine(u);
        for (let j = 0; j < 5; j++) {
          ringlet(
            shell,
            rand,
            [p[0] + s * 3, p[1] + rand() * 5, p[2] + 5 * rand()],
            0.86 + rand() * 1.8,
            2.1 + rand() * 2.41,
            0xcebd9f,
            [s, 0.68, 0.15],
            6,
          );
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const u = -0.99 + i * 0.116;
      if (i > 1 && i < 8 && rand() > 0.82) continue;
      const end =
        Math.min(1.17, 0.51 + 0.67 * rand() + (i % 3 === 0 ? 0.31 : 0)) * (i < 4 ? 0.58 + 0.084 * i : 1);
      const scar = rand() * 0.17 - 0.069;
      const at = (v: number, off = 0) => point(u + scar * v * v + off, v * end, s);
      const n = 15;
      const start = at(0);
      let p = start;
      for (let j = 1; j <= n; j++) {
        const f = j / n;
        const q = at(f),
          w = 3.1 * (1 - 0.81 * f ** 4);
        const ink = paint(i % 3 > 0 ? 0x8b705a : 0x5a4337, 0.74 + rand() * 0.49);
        g.rod(p, q, w, ink, 5, w * (1 - 0.19 * f), false);
        g.rod(at(f - 1 / n, 0.009), at(f, 0.009), 0.66, edge, 4, 0.47);
        if (j < 11 && rand() > 0.51) {
          const r = 1.21 + 1.16 * rand();
          ringlet(shell, rand, [q[0] + s * 1.26, q[1] + 0.21, q[2]], r, 1.1 * r, salt, [s, 0.31, 0.27], 7);
        }
        if (j < 13 && rand() > 0.37)
          wrack(
            g,
            rand,
            q,
            5 + rand() ** 2 * 29,
            0.39 + rand() * 0.87,
            rand() > 0.37 ? 0x4a3928 : 0x767247,
            8,
          );
        p = q;
      }
      for (let j = 0; j < 5; j++) {
        const q: Point = [p[0] + s * (rand() * 8 - 6), p[1] - rand() * 12, p[2] + rand() * 6 - 3];
        g.rod(at(0.92), q, 0.79, j % 2 ? oak : edge, 4, 0.077);
      }
      if (i % 2) wrack(g, rand, p, 8 + rand() ** 2 * 14, 0.8, tar, 7);
      if (i === 0 || i === 5 || i === 13) {
        const r = at(0.51);
        lattice(cloth, rand, at(0.12), r, [r[0] - 13, r[1] - 21, r[2] + 23], 1.89);
      }
      if (i % 3 === 1 || i === 8) {
        const q = point(Math.min(1, u + 0.232), 0.56 + 0.17 * rand(), s);
        rope(g, at(0.62), q, 12 + rand() * 13, 0.49, tar, 21);
        rope(g, at(0.63), q, 13 + rand() * 19, 0.18, oak, 17);
      }
    }
    // Strakes are only continuous near the bow. Their broken ends show
    // splintered fibres instead of a vertical cut through the hull.
    for (let j = 0; j < 15; j++) {
      const f = j / 17;
      const first = j < 2 ? 2 : j < 4 ? 11 : j < 8 ? 23 : 27;
      for (let i = first; i < N; i++) {
        const u = (i * 2) / N - 1,
          k = ((i + 1) * 2) / N - 1;
        if (i < 28 && rand() < 0.17) continue;
        const f0 = f + 0.009 * cos(i + j),
          f1 = f + 0.057;
        const a = point(u, f0, s),
          b = point(k, f, s),
          c = point(k, f + 0.057, s),
          d = point(u, f1, s);
        const ink = paint(i > 26 ? oak : 0x695344, 0.71 + rand() * 0.42);
        g.quad(a, b, c, d, ink, paint(ink, 0.71));
        g.rod(c, d, 0.47, edge, 4, 0.49);
        if (i === first)
          for (let t = 0; t < 4; t++) {
            const q = mix(a, d, rand());
            g.rod(q, [q[0] + rand() * 4 - 2, q[1] - rand() * 3, q[2] - rand() * 16], 0.62, oak, 4, 0.036);
          }
      }
    }
    // Split lower rail. Leave room to see through the aft frames.
    const count = s > 0 ? 12 : 7;
    for (let i = 0; i < count; i++) {
      const u = 0.92 - (count - i) * 0.095;
      const a = point(u, 0.84, s),
        b = point(u + 0.095, 0.84, s);
      g.rod(a, b, 1.68, oak, 5, 2.01);
      g.rod(point(u, 0.81, s), point(u + 0.095, 0.81, s), 0.71, edge, 4);
      if (i === 0 || i === 5 || i === count - 2) {
        g.rod(a, point(u - 0.064, 0.33, s), 1.43, oak, 5, 0.74);
        rope(g, a, point(u + 0.09, 0.07, -s), 0.2, 0.59, tar);
        if (i === 0)
          for (let j = 0; j < 8; j++)
            g.rod(
              a,
              [a[0] + rand() * 5 - 2, a[1] - rand() * 11, a[2] - 2 - rand() * 17],
              0.71,
              oak,
              4,
              0.081,
            );
      }
      const q = mix(a, b, rand());
      wrack(g, rand, q, rand() * 19, 0.68, tar);
    }
    for (let i = 0; i < 21; i++) {
      const u = 0.64 + rand() * 0.36;
      wrack(g, rand, point(u, 0.29 + 0.44 * rand(), s), 9 + rand() * 29, 0.33 + 0.96 * rand(), 0x5a4435);
    }
    g.rod(point(0.94, 0.65, s), tip, 3.4, oak, 6, 1.92);
  }
  g.rod(spine(0.92), tip, 3.93, oak, 6, 1.7);
  const aft: Point = [10, -53, 26];
  g.rod(aft, point(0.71, 0.57, 1), 2.26, oak, 5, 1.48);
  rope(g, aft, point(-0.31, 0.39, 1), 11.1, 0.51, tar, 14);
  const mast: Point = [-9, -116, 67];
  g.rod(spine(0.42), mast, 4.32, 0x694937, 9, 2.61);
  g.rod([-12, -107, 71], [1, -127, 66], 1.91, edge, 5, 0.12);
  for (let j = 0; j < 11; j++) {
    const p = mix(spine(0.42), mast, 0.19 + j * 0.064);
    g.rod([p[0], p[1] + 0.32, p[2]], [p[0], p[1] - 0.44, p[2]], 4.02 - 0.11 * j, tar, 9);
    if (j % 3 === 0) wrack(g, rand, p, 17, 0.72, brass);
  }
  chain(g, point(0.27, 0.81, -1), mix(spine(0.92), tip, 0.29), 77, 5.38);
  const pin = point(0.78, 0.76, -1);
  const bell: Point = [pin[0], pin[1] - 39, pin[2]];
  chain(g, pin, bell, 0, 4.61);
  for (const i of [0, 1, 2]) {
    const a = point(i * 0.41 - 0.48, 0.28, -1);
    const b = point(i * 0.41 - 0.11, 0.37, -1);
    const c = mix(a, b, 0.69);
    c[1] -= 37 + rand() * 39;
    for (const p of [a, b]) rope(g, p, c, 4.67, 0.44, tar, 13);
    drop(g, c, 1.91, brass, 8, 1.86);
    drop(g, [c[0] - 1.1, c[1], c[2]], 0.88, tar, 7, 1.83);
    wrack(g, rand, c, 11, 0.43, tar);
  }
  lattice(cloth, rand, tip, point(0.83, 0.67, -1), [37, 7, 256], 5);
  lattice(cloth, rand, point(-0.17, 0.17, -1), point(-0.39, 0.27, -1), [-64, -76, -78], 4);
  for (let i = 0; i < 12; i++)
    wrack(g, rand, mix(tip, spine(1), rand()), 27 + rand() * 63, 0.72 + rand(), 0x943e3f, 11);
  return bell;
}

// Relative to the extraction side of the actual map. The stripped ribs
// are visible across the channel without occupying a single walking tile.
export function foundering(time: T.Uniform<number>, seed: number, sky = true) {
  const group = new T.Group();
  group.name = 'basin/whaler';
  const g = new Clay(),
    shell = new Clay(),
    scraps = new Clay(),
    rand = randomStream(seed ^ 0x4125b1);
  const pin = wreck(g, shell, scraps, rand);
  const timber = nacre('timber', time),
    porcelain = nacre('ivory', time);
  const chime = berth(group, bell(), timber, 'whaler/bell', pin, 1, 0, false);
  chime.matrixAutoUpdate = true;
  if (sky) {
    const film = new Clay(),
      cables = new Clay();
    const upper: Point = [83, 478, -478],
      low: Point = [8, 8, 25];
    span(film, g, rand, upper, low, 34, 141, -66, true);
    const skyMembrane = berth(group, film.geometry(), veil(time), 'whaler/wing', [0, 0, 0], 1, 0, false);
    skyMembrane.renderOrder = -5;
    lattice(scraps, rand, low, [-19, -18, -67], [-37, 88, -127], 4.9);
    for (const p of [low, upper, [54, 122, 246], [-29, -38, -136]] as Point[]) {
      const q: Point = [p[0] + 148, 1030, p[2] - 318];
      for (let i = 0; i < 3; i++) {
        const a: Point = [p[0] - 3 * i, p[1], p[2] + 1.71 * i];
        rope(cables, a, q, 34 * i, 0.87 - i * 0.21, i ? 0x93554f : 0xbe7767, 31);
      }
    }
    const cord = new T.ShaderMaterial({
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec4 fringe;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float a=(1.-smoothstep(310.,660.,position.y))*(1.-smoothstep(410.,1060.,-v.z));
        fringe=vec4(color*.51,.81*a);
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `varying vec4 fringe;void main(){gl_FragColor=fringe;}`,
    });
    cord.forceSinglePass = true;
    berth(group, cables.geometry(), cord, 'whaler/waifs', [0, 0, 0], 1, 0, false);
  }
  berth(group, g.geometry(), timber, 'whaler/frame', [0, 0, 0], 1, 0, false);
  berth(group, shell.geometry(), porcelain, 'whaler/salt', [0, 0, 0], 1, 0, false);
  const linen = berth(group, scraps.geometry(), veil(time, true), 'whaler/fray', [0, 0, 0], 1, 0, false);
  linen.renderOrder = -3;
  return {
    group,
    chime,
    tick(t: number) {
      chime.rotation.set(0.09 + 0.21 * sin(0.91 * t), 0.17 * cos(t * 0.81), 0.27 * sin(t * 1.19));
    },
  };
}
