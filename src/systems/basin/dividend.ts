import { Clay, type Point, sin, cos, TAU, mix, paint } from '../cinder/craft';
import { randomStream } from '../crystal/forest';
import { rope, wrack, ringlet } from './calcium';

// The packet has settled by the stern. Everything except the free ends
// of the kelp follows the list of the wreck in its local frame.
export function dividend(seed: number) {
  const rng = randomStream(seed);
  const g = new Clay(),
    lights = new Clay();
  const oak = 0x382525,
    pitch = 0x231d23,
    rim = 0x92705b,
    line = 0x2d2527,
    salt = 0x796451;
  const plank = (x: number, f: number, side: number, out = 0): Point => {
    const fore = Math.max(0, -x / 87),
      aft = Math.max(0, x / 78);
    const beam = 19.4 - 18.5 * fore ** 3.4 - 5.86 * aft ** 1.86;
    const V = 0.035 + Math.sqrt(Math.max(0, 1 - (1 - f) ** 2)) * (1 - 0.44 * (1 - f) ** 3);
    return [
      x + 16 * fore ** 3.61 * (1 - f) ** 0.82 - 5.6 * (1 - f) * aft,
      -21.5 + 21.5 * f + 15.1 * fore ** 3.31 + 7.78 * aft ** 3.11,
      side * (beam * V + out),
    ];
  };
  const caulk = (x: number, side: number, y: number, over = 0): Point => {
    const p = plank(x, 1, side, over);
    p[1] += y;
    return p;
  };
  const steps = 34,
    level = 12;
  for (const s of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const x = -87 + (i * 165) / steps,
        u = x + 165 / steps;
      for (let k = 0; k < level; k++) {
        const f = (k / level) ** 1.46,
          t = ((k + 1) / level) ** 1.46;
        if (x > 62 && k < 6 && rng() < 0.3) continue;
        const wood = paint(k > 8 ? 0x443029 : 0x302527, 0.49 + 0.67 * rng());
        g.quad(plank(x, f, s), plank(u, f, s), plank(u, t, s), plank(x, t, s), wood, paint(wood, 1.37));
        if (k % 3 === 1) g.rod(plank(x, t, s, 0.18), plank(u, t, s, 0.18), k > 9 ? 0.43 : 0.22, 0x62473a, 4);
        if (i % 2 === 0 || i > 27) g.rod(plank(x, f, s, 0.36), plank(x, t, s, 0.36), 0.62, 0x50372d, 5, 0.75);
      }
      g.quad(caulk(x, s, 0), caulk(u, s, 0), caulk(u, s, 8), caulk(x, s, 8), pitch, paint(oak, 1.17));
      g.quad(caulk(x, s, 8), caulk(u, s, 8), caulk(u, 0, 8), caulk(x, 0, 8), 0x4f3f36);
      for (const k of [0, 1.25, 6.22, 8, 11.05])
        g.rod(caulk(x, s, k, 0.21), caulk(u, s, k, 0.21), k === 8 ? 0.54 : 0.28, k % 2 ? oak : rim, 4);
      for (let j = 0; j < 2; j++) {
        const q = x + j * 2.42;
        if (rng() > 0.19) g.rod(caulk(q, s, 8), caulk(q, s, 11.21), 0.3, salt, 4);
      }
      if (i % 2 === 0 && i > 2) {
        g.quad(
          caulk(x + 0.1, s, 1.4, 0.42),
          caulk(u - 0.81, s, 1.4, 0.42),
          caulk(u - 0.81, s, 5.4, 0.42),
          caulk(x + 0.1, s, 5.4, 0.42),
          0x0e0c11,
        );
        g.rod(caulk(x, s, 5.65, 0.63), caulk(u - 0.58, s, 5.65, 0.63), 0.36, salt, 4);
        if (i % 4 === 0)
          lights.quad(
            caulk(x + 0.34, s, 2, 0.47),
            caulk(u - 1.1, s, 2, 0.47),
            caulk(u - 1.1, s, 4.29, 0.47),
            caulk(x + 0.34, s, 4.29, 0.47),
            0xffc493,
          );
      }
      if (i % 3 === 1) {
        const start = plank(x, 0.2 + 0.59 * rng(), s, 0.26);
        for (let k = 0; k < 5; k++)
          ringlet(
            g,
            rng,
            [start[0] + rng() * 4, start[1] + rng() * 3, start[2]],
            0.56 + rng() * 1.02,
            1.36,
            0x91816f,
            [0, -0.31, s],
            5,
          );
      }
      if (rng() < 0.55)
        rope(
          g,
          caulk(x, s, 10),
          caulk(Math.min(78, x + 11 + rng() * 14), s, 9),
          4 + rng() * 12,
          0.17,
          salt,
          6,
        );
      for (let j = 0; j < 2; j++)
        if (rng() < 0.63)
          wrack(
            g,
            rng,
            plank(u, 0.15 + 0.85 * rng(), s, 0.81),
            2 + rng() ** 2 * 19,
            0.23 + rng() * 0.66,
            0x58412d,
            6,
          );
    }
    // The gallery aft has an overhanging balcony, gridded cabin lights
    // and broken tracery all the way round the transom.
    for (let i = 0; i < 7; i++) {
      const x = 51 + i * 4.2;
      const y = caulk(x, s, 8)[1];
      const b = 15.91 - i * 0.29;
      g.slab(x, y + 4.21, s * b, 4.42, 8.59, 0.79, oak);
      lights.slab(x, y + 4, s * (b + 0.45), 2.48, 4.22, 0.09, i === 3 || i === 4 ? 0x3d2923 : 0xffb076);
      for (let k = 0; k < 2; k++) g.slab(x, y + 3.33 + k * 1.36, s * (b + 0.61), 2.91, 0.26, 0.3, pitch);
      g.slab(x, y + 4, s * (b + 0.61), 0.26, 4.22, 0.3, oak);
      g.rod([x + 1.87, y, s * (b + 0.59)], [x + 1.87, y + 10.37, s * (b + 0.82)], 0.42, rim, 5, 0.24);
      if (i < 6) g.rod([x, y + 8.1, s * b], [x + 4.2, y + 9.1, s * (b - 0.29)], 0.56, rim);
    }
    for (let j = 0; j < 4; j++)
      g.rod([62, 9 - j * 4, s * 12], [81 + (j % 2), 12 - j * 3, s * (16 - j * 2)], 0.93, 0x46352c, 5, 0.27);
  }
  g.slab(78, 15.5, 0, 2, 16, 27, oak);
  for (let k = -3; k <= 3; k++) {
    lights.slab(79.1, 18, k * 3.76, 0.31, 4, 2.57, k === -1 ? pitch : 0xffbe78);
    g.slab(79.4, 18, k * 3.76, 0.25, 0.31, 2.85, oak);
    g.slab(79.4, 18, k * 3.76, 0.25, 4, 0.27, pitch);
    g.rod([76, 23, k * 3.76], [76, 26.5, k * 3.76], 0.41, salt);
  }
  for (const h of [11, 14, 21, 23, 26.5]) g.rod([79, h, -14.34], [79, h, 14.34], 0.47, rim, 5);
  for (let i = 0; i < 3; i++) {
    const x = [-46, -3, 39][i]!,
      height = [68, 88, 58][i]!;
    const mast = (y: number): Point => [x + y * 0.037, y, 0];
    const nest = height * 0.67;
    g.rod(mast(6), mast(height), 1.71, 0x452f24, 9, 0.42);
    g.rod(mast(nest - 3), mast(nest), 2.17, oak, 10, 4.35);
    for (let j = 0; j < 10; j++) {
      const m = mast(nest),
        ring = (k: number, h: number): Point => [
          m[0] + cos((TAU * k) / 10) * 4.13,
          nest + h,
          sin((TAU * k) / 10) * 4.13,
        ];
      g.rod(ring(j, 0), ring(j, 2.74), 0.23, salt, 4);
      g.rod(ring(j, 2.74), ring(j + 1, 2.74), 0.27, salt, 4);
    }
    for (const s of [-1, 1]) {
      const a = caulk(x - 8, s, 8),
        b = caulk(x + 12, s, 8);
      for (let k = 0; k < 6; k++) g.rod(mix(a, b, k / 5), mast(nest - 1), k === 0 ? 0.21 : 0.12, line, 4);
      for (let k = 1; k < 16; k++) {
        const f = k / 18;
        g.rod(mix(a, mast(nest - 1), f), mix(b, mast(nest - 1), f), 0.077, line, 3);
      }
      rope(g, caulk(x + s * 18, s, 10), mast(height * 0.95), 4, 0.15, line);
      rope(g, caulk(x - s * 31, s, 9), mast(nest + 1), 5.7, 0.14, line);
    }
    for (let j = 0; j < 2; j++) {
      const span = (j === 0 ? 29 : 19) * (i === 2 ? 0.81 : 1),
        tilt = rng() * 0.23 - 0.11;
      const yard = (u: number): Point => [
        x + 2 + u * span * 0.72,
        height * (j ? 0.86 : 0.59) + u * span * tilt,
        u * span * 0.7,
      ];
      g.rod(yard(-1), yard(1), j ? 0.49 : 0.86, oak, 6);
      for (const s of [-1, 1]) {
        rope(g, mast(height * (j ? 0.98 : 0.699)), yard(s), 0.91, 0.14, line);
        rope(g, yard(s), caulk(x + 19, s, 10), 6.1, 0.14, line);
      }
      // Torn, billowed canvas, with many separate tails, not flat quads.
      const cuts = 25,
        rows = 7;
      const billow = (u: number, v: number): Point => {
        const p = yard(u);
        return [
          p[0] - Math.sin(v * 2.94) * 4.1 + sin(u * 37 + 0.5) * 0.5 - v * 2.3,
          p[1] - span * 0.88 * v,
          p[2] - 0.71 * sin(u * 39 + v),
        ];
      };
      const cut = Array.from({ length: cuts + 1 }, (_, k) => {
        const depth =
          0.34 + 0.29 * sin((5.53 * k) / cuts + 2.3 * i - j) + 0.11 * cos(k * 1.29) + rng() ** 2 * 0.26;
        return Math.max(0.024, depth);
      });
      for (let k = 0; k < cuts; k++) {
        if (rng() > 0.93) continue;
        const a = (2 * k) / cuts - 1,
          b = (2 * (k + 1)) / cuts - 1;
        for (let l = 0; l < rows; l++) {
          const p = l / rows,
            q = (l + 1) / rows,
            u = cut[k]!,
            v = cut[k + 1]!;
          if (l > 1 && rng() < 0.079) continue;
          g.quad(
            billow(a, p * u),
            billow(b, p * v),
            billow(b, q * v),
            billow(a, q * u),
            paint(j ? 0x70503e : 0x533633, 0.55 + rng() * 0.42),
          );
        }
        if (k % 3 === 2) wrack(g, rng, billow(a, cut[k]!), 3 + 9 * rng(), 0.4, oak, 4);
      }
    }
    if (i < 2) {
      const next = i ? 39 : -3,
        top = i ? 58 : 88;
      for (let k = 0; k < 4; k++)
        rope(g, mast(height * (1 - 0.11 * k)), [next, top * (1 - 0.167 * k), 0], 3.3 + k * 2.4, 0.139, line);
    }
  }
  const bowsprit: Point = [-117, 38, 0];
  g.rod([-71, 14, 0], bowsprit, 1.75, oak, 8, 0.51);
  g.rod([-70, -5, 0], [-91, 21, 0], 2.34, oak, 7, 0.62);
  for (let k = 0; k < 5; k++)
    rope(g, [-45, 68 - k * 8, 0], mix(bowsprit, [-86, 18, 0], k / 6), 3.37 + k, 0.139, line);
  rope(g, bowsprit, [-72, -7, 0], 6.3, 0.24, rim);
  rope(g, [41, 58, 0], [78, 27, 0], 3.1, 0.24, rim);
  for (let i = 0; i < 21; i++) {
    const p = mix(bowsprit, [-87, 22, 0], rng());
    wrack(g, rng, p, rng() * 14, 0.23 + rng() * 0.44, pitch, 5);
  }
  return { hull: g.geometry(), lights: lights.geometry() };
}
