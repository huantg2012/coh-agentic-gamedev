/** Offline hand-authored seamless PBR swatches. One texel space feeds
 * both the standard glTF at the desk and the texture arrays in a level. */
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stocks, type Stock } from '../../../src/systems/crystal/sites/design';
import { surfaces } from '../../../src/systems/crystal/sites/stock';

const size = 512;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fade = (t: number) => t * t * (3 - 2 * t);
const smooth = (a: number, b: number, x: number) => fade(clamp((x - a) / (b - a)));
const wrap = (x: number, n: number) => (x < 0 ? ((x % n) + n) % n : x % n);
const tau = 2 * Math.PI;
const ridge = (w: number, x: number) => 1 - smooth(0.08 * w, w, Math.abs(x));
const sin = (a: number) => Math.sin(a * tau);
function rand(x: number, y: number, k: number) {
  let a = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k, 83492791);
  a = Math.imul(a ^ (a >>> 15), 2246822519);
  a = Math.imul(a ^ (a >>> 13), 3266489917);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
function field(u: number, v: number, n: number, m = n, k = 1) {
  const x = u * n,
    y = v * m,
    i = Math.floor(x),
    j = Math.floor(y);
  const x0 = wrap(i, n),
    x1 = (x0 + 1) % n,
    y0 = wrap(j, m),
    y1 = (y0 + 1) % m;
  const a = fade(x - i),
    b = fade(y - j);
  return mix(mix(rand(x0, y0, k), rand(x1, y0, k), a), mix(rand(x0, y1, k), rand(x1, y1, k), a), b);
}
function cells(u: number, v: number, n: number, m = n) {
  const x = u * n,
    y = v * m,
    i = Math.floor(x),
    j = Math.floor(y);
  let a = 5,
    b = 5,
    value = 0;
  for (let q = i - 1; q <= i + 1; q++)
    for (let r = j - 1; r <= j + 1; r++) {
      const X = wrap(q, n),
        Y = wrap(r, m);
      const du = q + 0.14 + 0.72 * rand(X, Y, 73) - x,
        dv = r + 0.14 + 0.72 * rand(X, Y, 17) - y;
      const d = du * du + dv * dv;
      if (d < a) {
        b = a;
        a = d;
        value = rand(X, Y, 101);
      } else if (d < b) b = d;
    }
  return { gap: Math.sqrt(b) - Math.sqrt(a), value, r: Math.sqrt(a) };
}

function swatch(stock: Stock, id: number) {
  const base = Buffer.alloc(size * size * 3),
    normal = Buffer.alloc(base.length),
    spec = Buffer.alloc(base.length);
  const height = new Float32Array(size * size);
  const [physical] = surfaces[stock];
  const byte = (x: number) => Math.round(255 * clamp(x));
  for (let j = 0, k = 0; j < size; j++)
    for (let i = 0; i < size; i++, k++) {
      const u = i / size,
        v = j / size;
      const speck = rand(i, j, id + 3) - 0.5;
      const wide = field(u, v, 4, 4, id + 1) - 0.5,
        patch = field(u, v, 14, 14, id + 7) - 0.5;
      const micro = field(u, v, 131, 131, id + 13) - 0.5,
        chip = field(u, v, 56, 56, 7) - 0.5;
      const f = 0.43 * wide + 0.29 * patch + 0.18 * chip + 0.1 * micro;
      let light = 0.844 + 0.58 * f + 0.09 * micro + 0.055 * speck,
        a = 1,
        b = 1,
        c = 1;
      let h = 0.13 * f + 0.012 * micro + 0.0028 * speck,
        rough = 0.7,
        metal = 0;
      // Albedo modulation is in sRGB. Metallic and microsurface response
      // are linear. Relief dimensions below are in map units.
      if (stock === 'iron' || stock === 'bronze') {
        const rolled = field(u, v, 11, 213, 3) - 0.5;
        const scour = ridge(0.056, sin(v * 34 + u + patch * 0.18)) * smooth(0.31, 0.63, field(u, v, 9, 7, 8));
        const scale = field(u + 0.14 * f, v + 0.09 * f, 27, 24, 3);
        const edge = cells(u + 0.026 * f, v + 0.016 * patch, 24).gap;
        const stain = f + 0.22 * chip + 0.23 * (scale - 0.4) + 0.078 * micro;
        const coast = smooth(0.071, 0.173, stain);
        const flakes = coast * (0.78 + 0.22 * ridge(0.051, edge));
        const pit = smooth(0.19, 0.37, micro + 0.58 * f - 0.08 * speck) * (0.66 + 0.34 * coast);
        h += 0.08 * flakes - 0.064 * pit + 0.0032 * rolled - 0.009 * scour;
        if (stock === 'bronze') {
          a -= 0.78 * flakes;
          b += 0.26 * flakes;
          c += 0.51 * flakes;
          light += 0.094 * rolled + 0.146 * scour - 0.286 * pit;
          rough = 0.296 + 0.48 * flakes + 0.11 * scale + 0.06 * rolled;
          metal = 0.786 - 0.631 * flakes - 0.077 * rolled;
        } else {
          a += 0.34 * flakes;
          b -= 0.37 * flakes;
          c -= 0.579 * flakes;
          light += 0.116 * rolled + 0.22 * scour - 0.31 * pit - 0.121 * coast;
          rough = 0.33 + 0.42 * flakes + 0.21 * scale + 0.07 * speck;
          metal = 0.7 - 0.56 * flakes - 0.08 * rolled;
        }
      } else if (stock === 'wood' || stock === 'bark') {
        const bark = stock === 'bark';
        const q = field(u, v, 5, 13, 91);
        const sweep = v + 0.042 * wide + 0.016 * patch + 0.025 * sin(u + v * 3);
        // Deflect fibres around inclusions, never stretch a flat wood decal.
        const knot = cells(u + 0.031 * wide, v + 0.021 * patch, 3, 6);
        const knotMask = 1 - smooth(0.041, 0.29, knot.r);
        const w = sweep + 0.012 * field(u, sweep, 7, 35) + 0.012 * knotMask + 0.0021 * chip;
        const growth = sin(w * 32 + 0.32 * q + 0.095 * sin(4 * u + w) + knotMask * knot.r * 9);
        const fibre = field(u, w, 9, 164, 7) - 0.5;
        const open = smooth(0.57, 0.8, field(u, w, 8, 92, 31) + 0.043 * chip);
        const lines = ridge(0.23, growth + 0.15 * chip) * (0.34 + 0.66 * q);
        const pits = smooth(0.61, 0.86, field(u, w, 48, 221, 33) + 0.12 * micro);
        const crack = open * (0.55 + 0.45 * ridge(0.21, growth));
        const rings = knotMask * sin(11 * knot.r);
        const tick = cells(u + 0.031 * patch, w + 0.037 * chip, 7, 38);
        const scale = bark ? ridge(0.137, tick.gap) : 0.12 * ridge(0.096, tick.gap);
        const mildew = smooth(0.153, 0.273, f + 0.14 * micro + 0.16 * chip);
        a -= mildew * 0.27;
        b += mildew * 0.12;
        c -= mildew * 0.18;
        light +=
          0.34 * fibre -
          0.285 * crack -
          0.192 * lines +
          0.084 * rings -
          0.151 * pits -
          0.23 * scale +
          0.063 * growth;
        h +=
          (bark ? 0.144 : 0.074) * fibre -
          0.091 * crack -
          0.036 * lines +
          0.025 * rings -
          0.026 * pits -
          0.065 * scale;
        rough = (bark ? 0.68 : 0.586) + 0.16 * open + 0.14 * lines + 0.094 * micro - 0.194 * mildew;
      } else if (stock === 'rope' || stock === 'cloth') {
        const rope = stock === 'rope';
        const p = u + 0.002 * patch + 0.003 * sin(3 * v);
        const q = v + 0.002 * chip + 0.002 * sin(6 * u);
        const warp = sin(61 * p),
          weft = sin(61 * q);
        const pick = sin(30 * p) * sin(30 * q);
        const thread = (warp + weft) * 0.4 + pick * 0.31;
        const twist = sin(8 * p - 12 * q + 0.063 * wide);
        const lay = rope
          ? twist * 0.44 + 0.37 * sin(p * 41 - q * 60) + 0.19 * sin(p * 111 - q * 120)
          : thread;
        const fuzz = smooth(0.28, 0.46, speck) * ridge(0.178, warp);
        light += 0.165 * lay + 0.11 * fuzz + 0.078 * micro;
        h = (rope ? 0.068 : 0.013) * lay + 0.005 * fuzz + 0.014 * f;
        rough = 0.824 + 0.087 * lay + 0.051 * speck;
      } else if (stock === 'brick' || stock === 'stone' || stock === 'ceramic') {
        const splits = cells(u + 0.092 * f, v - 0.067 * f, stock === 'ceramic' ? 11 : 5);
        const hair = ridge(stock === 'ceramic' ? 0.034 : 0.062, splits.gap);
        const veins = hair * smooth(-0.081, 0.074, f + 0.072 * chip);
        const sand = cells(u, v, 74);
        const grit = smooth(0.73, 0.95, sand.value) * (1 - smooth(0.13, 0.39, sand.r));
        const pore = smooth(0.64, 0.81, 0.48 + micro + 0.22 * chip + 0.11 * speck + 0.14 * f);
        const lime = smooth(0.114, 0.23, f + 0.086 * micro + 0.117 * chip);
        if (stock === 'ceramic') {
          light += 0.054 * speck - 0.277 * veins - 0.081 * hair + 0.06 * lime;
          rough = 0.212 + 0.236 * veins + 0.09 * f + 0.09 * pore;
          h = 0.053 * f - 0.012 * hair - 0.01 * veins + 0.003 * micro;
        } else {
          const glaze = stock === 'brick' ? smooth(0.061, 0.28, f + patch * 0.41) : 0;
          light += 0.131 * micro + 0.108 * speck + 0.21 * grit - 0.258 * pore - 0.27 * veins + 0.21 * lime;
          b += 0.103 * lime;
          c += 0.17 * lime - 0.19 * glaze;
          rough = 0.763 + 0.13 * micro + 0.084 * pore - 0.27 * glaze;
          h += 0.096 * chip + 0.014 * speck + 0.076 * grit - 0.072 * pore - 0.077 * veins;
        }
      } else if (stock === 'slate' || stock === 'coal' || stock === 'jade') {
        const crystal = stock === 'jade',
          carbon = stock === 'coal';
        const p = u + 0.052 * f,
          q = v + 0.17 * wide + 0.034 * patch;
        const c1 = cells(p, q, carbon ? 16 : 5, crystal ? 15 : 10);
        const split = ridge(0.065, c1.gap),
          ridgelet = ridge(0.085, c1.gap - 0.077);
        const lines = field(p, q, 9, 72, 13) - 0.5;
        const layer = sin(q * 18 + u * 3 + f * 0.62);
        const silica = ridge(0.097, layer - 0.21) * smooth(0.19, 0.61, c1.value);
        if (crystal) {
          const fissure = split * smooth(0.14, 0.57, c1.value);
          light += 0.17 * lines + 0.22 * fissure + 0.08 * silica - 0.12 * (1 - c1.value);
          a -= 0.21 * (1 - c1.value);
          b += 0.138 * silica;
          c += 0.14 * ridgelet;
          rough = 0.164 + 0.15 * c1.value + 0.09 * split + 0.13 * lines;
          h = 0.036 * c1.value + 0.014 * lines - 0.022 * split + 0.014 * silica;
          metal = 0.193;
        } else if (carbon) {
          const ash = smooth(0.141, 0.267, f + 0.28 * chip + 0.083 * micro);
          light += 0.367 * (c1.value - 0.5) - 0.38 * split + 0.17 * ridgelet + 0.29 * ash + 0.095 * speck;
          rough = 0.34 + 0.33 * c1.value + 0.04 * speck + 0.18 * ash;
          h += 0.16 * c1.value + 0.054 * lines - 0.106 * split + 0.029 * ridgelet;
          metal = 0.174;
        } else {
          light += 0.229 * lines - 0.163 * split + 0.176 * silica + 0.17 * (c1.value - 0.5);
          a += 0.069 * silica;
          c -= 0.097 * silica;
          h += 0.076 * c1.value + 0.073 * lines - 0.053 * split + 0.033 * silica;
          rough = 0.518 + 0.156 * lines + 0.16 * c1.value - 0.147 * silica;
        }
      } else if (stock === 'moss') {
        const plant = cells(u + 0.061 * f, v + 0.042 * chip, 28);
        const flare = ridge(0.18, plant.r - 0.27);
        light += 0.21 * flare + 0.18 * chip + 0.14 * micro - 0.21 * ridge(0.13, plant.gap) + 0.12 * speck;
        a += 0.24 * chip;
        c -= 0.24 * patch;
        h += 0.079 * flare + 0.054 * micro + 0.12 * chip + 0.021 * speck;
        rough = 0.854 + 0.082 * micro;
      } else if (stock === 'shell') {
        const fluting = sin(v * 26 + 0.81 * sin(u) + 0.19 * patch);
        const band = sin(v * 7 + u * 2 + 0.62 * wide + 0.073 * chip);
        const calcite = smooth(0.136, 0.29, f + 0.28 * chip);
        light += 0.109 * fluting + 0.08 * band - 0.198 * calcite + 0.086 * micro;
        c -= 0.261 * calcite;
        h += 0.021 * fluting + 0.034 * band + 0.041 * chip - 0.064 * calcite;
        rough = 0.429 + 0.17 * calcite + 0.136 * chip;
      } else if (stock === 'membrane') {
        const p = u + 0.072 * f + 0.03 * patch,
          q = v + 0.061 * f;
        const cell = cells(p, q, 6, 9),
          small = cells(p + 0.02 * wide, q, 17, 23);
        const vein = ridge(0.079, cell.gap),
          blood = ridge(0.033, cell.gap);
        const threads = ridge(0.071, small.gap) * smooth(0.19, 0.58, cell.value);
        light += 0.14 * vein - 0.38 * blood - 0.13 * threads + 0.27 * (cell.value - 0.5);
        b -= 0.37 * vein;
        c -= 0.21 * vein;
        h += 0.133 * vein + 0.047 * threads + 0.012 * chip;
        rough = 0.291 + 0.115 * cell.value - 0.084 * vein;
      } else {
        const check = ridge(0.02, sin(6 * u - 11 * v + f * 0.039));
        light = 0.93 + 0.2 * f + 0.25 * check;
        h = 0.005 * micro - 0.012 * check;
        rough = 0.117 + 0.071 * micro + 0.263 * check;
        metal = 0.22;
      }
      base[k * 3] = byte(light * a);
      base[k * 3 + 1] = byte(light * b);
      base[k * 3 + 2] = byte(light * c);
      spec[k * 3] = byte(0.58 + 0.71 * h + 0.37 * f);
      spec[k * 3 + 1] = byte(rough);
      spec[k * 3 + 2] = byte(metal);
      height[k] = h;
    }
  const sample = (x: number, y: number) => height[wrap(y, size) * size + wrap(x, size)]!;
  for (let j = 0, k = 0; j < size; j++)
    for (let i = 0; i < size; i++, k++) {
      const dx = (sample(i - 1, j) - sample(i + 1, j)) * ((0.305 * size) / physical);
      const dy = (sample(i, j - 1) - sample(i, j + 1)) * ((0.305 * size) / physical);
      const m = 0.5 / Math.hypot(dx, dy, 1);
      normal[k * 3] = byte(dx * m + 0.5);
      normal[k * 3 + 1] = byte(dy * m + 0.5);
      normal[k * 3 + 2] = byte(m + 0.5);
    }
  return { base, normal, spec };
}

const out = process.argv[2];
if (!out) throw Error('Supply the staging folder for the texture studies.');
const raw = { width: size, height: size, channels: 3 as const };
const sheets = ['base', 'normal', 'spec'] as const;
await mkdir(join(out, 'tiles'), { recursive: true });
const packed: Record<string, sharp.OverlayOptions[]> = { base: [], normal: [], spec: [] };
for (const [i, key] of stocks.entries()) {
  const tile = swatch(key, i);
  for (const name of sheets) {
    const bytes = await sharp(tile[name], { raw })
      .jpeg({ quality: name === 'base' ? 92 : 96, chromaSubsampling: '4:4:4' })
      .toBuffer();
    await writeFile(join(out, 'tiles', key + '-' + name + '.jpg'), bytes);
    packed[name]!.push({ input: bytes, left: (i % 4) * size, top: Math.floor(i / 4) * size });
  }
}
for (const name of sheets) {
  const sheet = sharp({
    create: { ...raw, width: 4 * size, height: 4 * size, background: '#000000' },
  }).composite(packed[name]);
  // No second lossy encoding. Decode these same JPEG values for the live layers.
  await sheet
    .removeAlpha()
    .webp({ lossless: true, effort: 4 })
    .toFile(join(out, 'sites-' + name + '.webp'));
}
