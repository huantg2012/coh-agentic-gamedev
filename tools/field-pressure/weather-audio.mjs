/** The weather loops are original filtered noise and modal synthesis. Each
 * transient is independent of player actions. No alert intervals or samples. */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../../', import.meta.url));
const ffmpeg = process.env.FFMPEG ?? root + 'tools/audio-placeholders/.bin/ffmpeg';
const rate = 44100,
  tau = 2 * Math.PI;
const length = 1152 * 350,
  overlap = 26460;
function synth(kind, seed) {
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const noise = () => rnd() * 2 - 1;
  const pcm = new Float32Array(length + overlap);
  function lowPass(hz) {
    const coefficient = 1 - Math.exp((-tau * hz) / rate);
    let last = 0;
    return (input) => (last += (input - last) * coefficient);
  }
  const low = lowPass(95),
    air = lowPass(680),
    drizzle = lowPass(4900),
    hiss = lowPass(7600);
  const wave = lowPass(3),
    body = lowPass(200),
    grain = lowPass(2300),
    bass = lowPass(54);
  let edge = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / rate,
      w = noise(),
      v = noise();
    const rush = 0.76 + 0.13 * Math.sin(1.26 * t) + 0.1 * Math.sin(2.82 * t + 1.51) + wave(w) * 3;
    const rumble = body(v) - bass(v);
    const breath = air(w) - low(w);
    const spray = hiss(v) - grain(v);
    if (kind === 'snow') {
      // Wind through hollow trunks and a narrow whistling cavity.
      edge += (tau * (505 + 41 * rush + 14 * Math.sin(3.4 * t))) / rate;
      pcm[i] = rush * (0.98 * breath + 0.65 * rumble) + 0.031 * Math.sin(edge) * rush ** 3 + 0.047 * spray;
    } else if (kind === 'ash') {
      pcm[i] = rush * (1.9 * rumble + 0.27 * breath) + 0.12 * spray * rush * rush;
    } else {
      pcm[i] = 0.18 * breath + 0.4 * rumble + (0.81 + 0.14 * rush) * 0.32 * drizzle(w) + 0.22 * spray;
    }
  }

  // Aperiodic surface responses. Rain rises in pitch as a bubble contracts.
  const events = kind === 'rain' ? 1160 : kind === 'snow' ? 43 : 179;
  for (let k = 0; k < events; k++) {
    const start = Math.floor(rnd() * pcm.length),
      large = rnd() ** 4;
    const hz =
      kind === 'snow' ? 1650 + rnd() * 1980 : kind === 'ash' ? 730 + rnd() * 2110 : 650 + rnd() * 2930;
    const decay = kind === 'snow' ? 0.038 + rnd() * 0.135 : 0.003 + rnd() * 0.014;
    const gain =
      kind === 'snow' ? 0.015 + 0.045 * large : kind === 'ash' ? 0.1 + 0.28 * large : 0.055 + 0.26 * large;
    const filter = lowPass(hz);
    for (let j = 0; j < rate * decay * 6 && j + start < pcm.length; j++) {
      const t = j / rate,
        u = t / decay,
        phase = t * tau * hz;
      const envelope = Math.min(1, t * (kind === 'snow' ? 130 : 1350)) * Math.exp(-u);
      const response =
        kind === 'rain'
          ? 0.74 * Math.sin(phase * (1 + 0.055 * u)) + filter(noise())
          : kind === 'snow'
            ? Math.sin(phase) + 0.42 * Math.sin(phase * 1.568) + 0.24 * Math.sin(phase * 2.37)
            : 0.81 * noise() + 0.25 * Math.sin(phase) * Math.exp(-u);
      pcm[start + j] += envelope * gain * response;
    }
  }
  // Blend the tail into the attack. The first sample follows the last
  // sample in the original waveform. Equal power keeps the floor stable.
  for (let i = 0; i < overlap; i++) {
    const a = (i * tau) / (4 * overlap);
    pcm[i] = pcm[i] * Math.sin(a) + pcm[i + length] * Math.cos(a);
  }
  const loop = pcm.slice(0, length);
  const mean = loop.reduce((s, x) => s + x, 0) / length;
  const rms = Math.sqrt(loop.reduce((s, x) => s + (x - mean) ** 2, 0) / length);
  let peak = 0;
  for (let i = 0; i < length; i++) {
    loop[i] = (loop[i] - mean) * (0.123 / rms);
    peak = Math.max(peak, Math.abs(loop[i]));
  }
  assert(peak < 0.985 && peak > 0.25, kind + ' peak ' + peak);
  return Buffer.from(loop.buffer);
}
const catalog = readFileSync(root + 'src/managers/audio-catalog.ts', 'utf8');
for (const [kind, seed] of [
  ['rain', 946],
  ['snow', 612],
  ['ash', 3204],
]) {
  const key = 'amb-rift-' + kind;
  assert(catalog.includes("key: '" + key + "', dir: 'ambient', group: 'Ambient', loop: true"));
  const input = synth(kind, seed);
  for (const format of ['ogg', 'mp3']) {
    const file = 'assets/audio/ambient/' + key + '.' + format;
    if (!process.argv.includes('--check')) {
      const result = spawnSync(
        ffmpeg,
        [
          '-nostdin',
          '-v',
          'error',
          '-f',
          'f32le',
          '-ar',
          String(rate),
          '-ac',
          '1',
          '-i',
          'pipe:0',
          '-fflags',
          '+bitexact',
          '-c:a',
          format === 'ogg' ? 'libvorbis' : 'libmp3lame',
          '-b:a',
          '112k',
          '-f',
          format,
          '-y',
          root + file,
        ],
        { input, timeout: 20000 },
      );
      assert.equal(result.status, 0, result.error?.message ?? result.stderr.toString());
      const encoded = readFileSync(root + file);
      assert(encoded.length > 70000);
      writeFileSync(root + 'public/' + file, encoded);
    }
    const data = readFileSync(root + file);
    assert(data.length > 70000 && data.equals(readFileSync(root + 'public/' + file)));
    assert.equal(data.toString('ascii', 0, format === 'ogg' ? 4 : 3), format === 'ogg' ? 'OggS' : 'ID3');
  }
  console.log(key, (length / rate).toFixed(2) + ' 秒，双格式与发布资源一致。');
}
