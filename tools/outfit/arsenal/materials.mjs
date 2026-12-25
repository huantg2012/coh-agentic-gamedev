/** Seamless face-specific fields. Colour, tangent normal and micro-roughness
 * are derived from the same wear, so bright exposed steel flashes when it turns. */
import sharp from 'sharp';
import { rand, sin, cos, tau, lerp } from '../sculpt.mjs';
import { clamp, bell } from './craft.mjs';

const n = 256;
function noise(x, y, xPeriod, yPeriod = xPeriod) {
  const a = (x * xPeriod) / n,
    b = (y * yPeriod) / n;
  const u = Math.floor(a),
    v = Math.floor(b);
  const sample = (i, j) => rand(((u + i + xPeriod) % xPeriod) + 91 * ((v + j + yPeriod) % yPeriod) + xPeriod * 203);
  const t = a - u,
    h = b - v;
  return lerp(lerp(sample(0, 0), sample(1, 0), t), lerp(sample(0, 1), sample(1, 1), t), h);
}
const grain = (x, y, seed = 0) =>
  noise(x, y, 4 + seed) * 0.45 + noise(x, y, 8 + seed) * 0.29 + noise(x, y, 24 + seed) * 0.16 + noise(x, y, 56 + seed) * 0.1;
function mill(x, y, k) {
  const storm = grain(x, y),
    mottle = grain(x, y, 9),
    stain = clamp((0.447 - storm) * 6),
    spark = rand(k + 13);
  const worn = clamp((mottle + spark * 0.231 - 0.796) * 12);
  const a = sin((tau * (23 * x - 3 * y)) / n + 0.129 * noise(x, y, 31));
  const b = sin((tau * (37 * x + y)) / n + 0.18 * storm),
    chip = 0.7 * clamp((a - 0.958) * 28) * clamp((mottle - 0.455) * 16) + clamp((b - 0.96) * 32) * stain;
  const pits = clamp((spark - 0.938) * 20) * clamp((stain - 0.53) * 4);
  const color = 210 + 13 * storm + 27 * spark - 56 * stain - 76 * pits + chip * 102 + worn * 37;
  return [
    color,
    color - 10 + 21 * stain,
    color - 21 + 21 * stain,
    0.25 * storm + 0.092 * mottle + 0.18 * spark - 0.48 * pits - 0.26 * chip,
    0.831 + 0.17 * stain - 0.26 * chip - 0.15 * worn,
  ];
}
function timber(x, y, k) {
  const u = noise(x, y, 7, 2),
    v = noise(x, y, 18, 4),
    q = noise(x, y, 65, 5),
    a = sin((tau * 19 * x) / n + 8 * u + 4 * v + 3 * q);
  const ring = clamp((a - 0.76) * 5),
    knot = clamp((u - 0.724) * 5);
  const splits = clamp((noise(x, y, 87, 7) - 0.759) * 6);
  const p = rand(k),
    l = 151 + 54 * q + 45 * v + 31 * p - 34 * ring - 39 * splits + 29 * knot;
  return [l, l - 9 - 8 * (1 - u), l - 19 - 6 * ring, 0.25 * q + 0.24 * p + 0.08 * a - 0.16 * splits, 0.91 + 0.05 * ring];
}
function skin(x, y, k) {
  const s = noise(x, y, 55, 31),
    leather = noise(x, y, 18),
    pores = rand(k),
    light = 181 + leather * 32 + s * 23 + pores * 32;
  const puncture = clamp((s - 0.742) * 7) * clamp((pores - 0.37) * 3);
  return [
    light - 56 * puncture,
    light - 56 * puncture - 7,
    light - 62 * puncture - 16,
    0.3 * pores + 0.17 * s + 0.12 * leather - 0.42 * puncture,
    0.89 + 0.11 * s,
  ];
}
function make(fn) {
  const color = Buffer.alloc(n * n * 3),
    normal = Buffer.alloc(n * n * 3),
    rough = Buffer.alloc(n * n * 3),
    heights = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = y * n + x,
        [r, g, b, h, l] = fn(x, y, k);
      heights[k] = h;
      color[3 * k] = clamp(r, 0, 255);
      color[3 * k + 1] = clamp(g, 0, 255);
      color[3 * k + 2] = clamp(b, 0, 255);
      rough[3 * k] = 255;
      rough[3 * k + 1] = 255 * clamp(l);
      rough[3 * k + 2] = 255;
    }
  const h = (x, y) => heights[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const j = 3 * (y * n + x),
        nx = (h(x - 1, y) - h(x + 1, y)) * 2.4,
        ny = (h(x, y - 1) - h(x, y + 1)) * 2.4,
        scale = 127 / Math.sqrt(1 + nx * nx + ny * ny);
      normal[j] = 128 + scale * nx;
      normal[j + 1] = 128 + scale * ny;
      normal[j + 2] = 128 + scale;
    }
  return Promise.all(
    [color, normal, rough].map((data) =>
      sharp(data, { raw: { width: n, height: n, channels: 3 } })
        .jpeg({ quality: 87, chromaSubsampling: '4:4:4' })
        .toBuffer(),
    ),
  );
}
export const surfaces = Object.fromEntries(
  await Promise.all(Object.entries({ mill, timber, skin }).map(async ([name, fn]) => [name, await make(fn)])),
);
export function surfaceKey(m) {
  if (m === 'wood') return 'timber';
  if (['hide', 'rawhide', 'twine', 'coal'].includes(m)) return 'skin';
  if (['keen', 'steel', 'bronzed', 'cast', 'metal', 'gild', 'inlay'].includes(m)) return 'mill';
}
