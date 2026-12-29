/** Offline, 28 cm square. The vertex colours carry the alloy and edge wear.
 * This tile describes the finish between the bevels. V follows the stock. */
import { clamp, smooth } from '../arsenal/craft.mjs';
import { rand, pi } from '../sculpt.mjs';

const size = 256;
let seed = 26109;
const random = () => rand(++seed);
const plane = () => new Float32Array(size * size);

// Evaluate each tool mark in its own frame. Wrap the destination only, so
// a stroke crossing a tile boundary keeps its original width and pressure.
function stamp(cx, cy, length, width, angle, apply) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const dx = Math.abs(length * c) + Math.abs(width * s);
  const dy = Math.abs(length * s) + Math.abs(width * c);
  for (let y = Math.ceil(cy - dy); y <= cy + dy; y++)
    for (let x = Math.ceil(cx - dx); x <= cx + dx; x++) {
      const u = ((x - cx) * c + (y - cy) * s) / length;
      const v = ((y - cy) * c - (x - cx) * s) / width;
      if (Math.abs(u) <= 1 && Math.abs(v) <= 1) apply((y & 255) * size + (x & 255), u, v);
    }
}

// Overlapping soft impressions avoid a grid under the oxide. Mean coverage
// of 15 gives unit variance for signed, squared falloffs over each ellipse.
function softGrain(length, width, spread = pi) {
  const field = plane();
  const count = (15 * field.length) / (pi * length * width);
  for (let i = 0; i < count; i++) {
    const weight = 2 * random() - 1;
    const angle = pi / 2 + spread * (random() - 0.5);
    stamp(random() * size, random() * size, length, width, angle, (k, u, v) => {
      const falloff = 1 - u * u - v * v;
      if (falloff > 0) field[k] += weight * falloff * falloff;
    });
  }
  return field;
}

const bloom = softGrain(52, 29),
  scale = softGrain(14, 8),
  grit = softGrain(3.7, 2.5);
const brush = softGrain(14, 1.24, 0.22);
const dent = plane(),
  pore = plane(),
  score = plane();

// Broad, shallow strikes have flatter floors than their sloping shoulders.
// Overlapping blows leave only the deepest cut at each point.
for (let i = 0; i < 166; i++) {
  const span = 5 + random() * 11;
  const depth = 0.11 + random() * 0.33;
  stamp(random() * size, random() * size, span, span * (0.42 + random() * 0.45), random() * pi, (k, u, v) => {
    const radius = u * u + v * v + grit[k] * 0.05;
    dent[k] = Math.max(dent[k], depth * smooth(1, 0.05, radius));
  });
}

// Pits spread from a breach of the oxide film. Each cluster follows an
// irregular path and only bites deeply where the steel is already tarnished.
for (let i = 0; i < 118; i++) {
  let x = random() * size,
    y = random() * size;
  const count = 3 + Math.floor(random() * 13);
  for (let j = 0; j < count; j++) {
    x += 8 * (random() - 0.5);
    y += 8 * (random() - 0.5);
    const span = 1 + 1.6 * random() ** 2;
    stamp(x, y, span, span * (0.53 + 0.46 * random()), pi * random(), (k, u, v) => {
      pore[k] = Math.max(pore[k], 1 - u * u - v * v);
    });
  }
}

// Scuffs arrive in small groups from a single pass. Shorter cross-cuts
// interrupt the long polishing grain, tapering as the tool lifts.
for (let i = 0; i < 141; i++) {
  const cross = random() < 0.53;
  const angle = cross ? pi * random() : pi / 2 + 0.31 * (random() - 0.5);
  const x = random() * size,
    y = random() * size;
  const count = 1 + Math.floor(random() ** 2 * 5);
  for (let j = 0; j < count; j++) {
    const span = (cross ? 14 : 26) * (0.24 + 0.76 * random());
    const width = 1.15 + 1.5 * random(),
      bend = random() - 0.5;
    const pressure = 0.4 + random() * 0.6;
    const cx = x + 12 * (random() - 0.5),
      cy = y + 12 * (random() - 0.5);
    stamp(cx, cy, span, width, angle + 0.06 * random(), (k, u, v) => {
      const groove = clamp(1 - 1.85 * Math.abs(v - bend * u * u));
      score[k] = Math.max(score[k], pressure * groove * (1 - u * u));
    });
  }
}

// Heights are measured in texels. A fresh cut strips the oxide and shines
// across its lip, skipping over the deeply pitted parts of the same pass.
export function metalField(x, y, k = y * size + x, id) {
  // Repeated striking erases the rolling direction on the hammer.
  const struck = id.startsWith('iron_hammer_d');
  const relief = dent[k] * (struck ? 1.45 : 1),
    grain = grit[k],
    polish = struck ? 0 : brush[k];
  const age = 0.41 * bloom[k] + 0.52 * scale[k] + 0.31 * grain + 1.58 * relief - 0.062 * polish;
  const pit = pore[k] * smooth(-0.28, 0.85, age);
  const nick = score[k] * (1 - pit);
  const oxide = smooth(struck ? 0.73 : 0.48, 1.49, age + pit) * (1 - nick);
  const bright = smooth(0.16, -1.28, age - 0.15 * polish);
  const height =
    -relief -
    0.56 * pit -
    0.27 * nick -
    0.145 * oxide -
    0.072 * scale[k] -
    (0.051 + 0.022 * oxide - 0.029 * bright) * grain +
    (0.022 - 0.016 * oxide) * polish;
  const light = 235 + 12 * bright - 5 * grain + 3 * polish - 49 * oxide - 7 * relief - 61 * pit + 53 * nick;
  const rough = 0.78 + 0.2 * oxide + 0.12 * pit - 0.2 * bright - 0.32 * nick - 0.024 * polish;
  return [
    clamp(light + 8 * oxide, 0, 255),
    clamp(light - 3 * oxide, 0, 255),
    clamp(light - 10 * oxide + 2 * bright, 0, 255),
    height,
    clamp(rough, 0.45, 1),
    clamp(1 - 0.44 * oxide - 0.49 * pit),
  ];
}
