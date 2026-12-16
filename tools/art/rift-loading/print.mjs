// From the repo root: node tools/art/rift-loading/print.mjs [output directory] [ford|ridge|basin ...]
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { r, reset } from './press.mjs';
// Wide screens reveal an extra 320px of carved foreground on each side.
const width = 2560,
  height = 1200;
const plates = { ford: 177, ridge: 781, basin: 231 };
const [out = 'public/art/rift-loading', ...names] = process.argv.slice(2);
await mkdir(out, { recursive: true });
for (const name of names.length ? names : Object.keys(plates)) {
  if (!Object.hasOwn(plates, name)) throw Error(name);
  reset(plates[name]);
  const { draw } = await import(`./${name}.mjs`);
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><rect width="2560" height="1200" fill="#071419"/><g transform="translate(320 0)">${await draw()}</g></svg>`;
  const raw = { width, height, channels: 3 };
  const pixels = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer();
  await sharp(etch(pixels), { raw })
    .webp({ quality: 83, effort: 5 })
    .toFile(join(out, name + '.webp'));
  console.log(name);
}

// A little waviness in the cuts, worn spots in the ink, and coarser grain on the paper.
function etch(src) {
  const lut = Float32Array.from({ length: 65536 }, () => r(-1, 1));
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      idx = (i + j * 1391) & 65535;
    return (
      (lut[idx] * (1 - a) + lut[(idx + 1) & 65535] * a) * (1 - b) +
      (lut[(idx + 1391) & 65535] * (1 - a) + lut[(idx + 1392) & 65535] * a) * b
    );
  }
  const dst = Buffer.alloc(src.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const fiber = noise(x * 0.13, y * 0.46);
      const tooth = noise(x * 0.61, y * 0.53);
      const u = Math.round(x + noise(x * 0.063, y * 0.066) * 1.5 + tooth * 0.97 + r(-0.38, 0.38));
      const v = Math.round(y + noise(x * 0.032 + 23, y * 0.053) * 1.3 + fiber * 0.76 + r(-0.49, 0.49));
      const q = (Math.min(height - 1, Math.max(0, v)) * width + Math.min(width - 1, Math.max(0, u))) * 3;
      const wear = fiber * 0.4 + tooth * 0.36 + r(-0.43, 0.43);
      const uneven = noise(x / 82, y / 96) * 6 + noise(x / 28, y / 19) * 6 + noise(x / 6, y / 5) * 8;
      const grain = uneven + wear * 28 + r(-6, 6) + (wear > 0.72 ? 58 : wear < -0.75 ? -46 : 0);
      for (let ch = 0; ch < 3; ch++) {
        const tone = src[q + ch];
        dst[(y * width + x) * 3 + ch] = Math.max(
          0,
          Math.min(255, tone + grain * (0.52 + 0.56 * Math.sin(tone * 0.011))),
        );
      }
    }
  return dst;
}
