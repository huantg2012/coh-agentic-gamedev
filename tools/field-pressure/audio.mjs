/** Original deterministic calls, bone/brick fractures and water impacts.
 * The master game mixer owns playback, pausing and volume. */
import { copyFileSync, readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../../', import.meta.url));
const ffmpeg = process.env.FFMPEG ?? root + 'tools/audio-placeholders/.bin/ffmpeg';
const sampleRate = 44100,
  tau = Math.PI * 2;
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
function synth(kind, call, seed) {
  const duration = call ? (kind === 'whale' ? 3.08 : 2.66) : kind === 'kiln' ? 1.07 : 1.64;
  const samples = new Float32Array(Math.round(sampleRate * duration));
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let b = 0,
    mid = 0,
    high = 0,
    phase = 0,
    sub = 0;
  const stag = kind === 'stag',
    kiln = kind === 'kiln';
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate,
      u = t / duration,
      n = rand() * 2 - 1;
    b += 0.011 * (n - b);
    mid += 0.077 * (n - mid);
    high += 0.37 * (n - high);
    const roar = 3.7 * (mid - b),
      air = high - mid;
    let sound;
    if (call) {
      const swell = smooth(t / 0.42) * smooth((1 - u) * 3.1);
      const f = stag
        ? 123 + 48 * Math.sin(u * 3.75) + 3.8 * Math.sin(t * 17)
        : kiln
          ? 61 + 9 * Math.sin(u * 5) + 4 * roar
          : 88 + 45 * Math.sin(u * 4.9 - 0.41);
      phase += (tau * (f + 0.73 * roar)) / sampleRate;
      sub += (tau * f * 0.5018) / sampleRate;
      const throat =
        0.25 * Math.sin(sub) +
        0.38 * Math.sin(phase) +
        0.26 * Math.sin(phase * 2.001) +
        0.09 * Math.sin(phase * 3.008);
      if (stag)
        sound =
          swell *
          (throat * 0.82 +
            0.12 * Math.sin(phase * 4.02 + Math.sin(t * 19) * 0.93) +
            air * 0.13 +
            roar * 0.08);
      else if (kiln)
        sound = swell * (0.52 * throat + 0.54 * roar * (0.87 + 0.32 * Math.sin(phase * 1.49)) + air * 0.17);
      else sound = swell * (throat + 0.18 * Math.sin(phase * 2.48 + 0.6 * Math.sin(t * 4)) + roar * 0.14);
    } else {
      phase += (tau * (48 + 116 * Math.exp(-t * 29))) / sampleRate;
      sound = (Math.sin(phase) * 0.92 + roar * 0.76 + air * 0.46) * Math.exp(-t * 5.83);
      sound += (kiln ? 0.41 : stag ? 0.22 : 0.77) * roar * Math.exp(-t * 1.86);
    }
    samples[i] = sound;
  }
  // A spreading glass chord, asynchronous ratchet, or ascending bubbles.
  const n = kiln ? (call ? 9 : 16) : stag ? 28 : 110;
  for (let j = 0; j < n; j++) {
    const start = Math.floor(samples.length * (call ? ((j + rand() * 0.46) / n) * 0.86 : rand() ** 2 * 0.31));
    const f = stag
      ? [684, 887, 1053, 1396, 1784][j % 5] * (0.98 + 0.04 * rand())
      : kiln
        ? 129 + rand() * 339
        : 236 + rand() * 1150;
    const length = stag ? 0.46 + rand() * 0.29 : kiln ? 0.28 + rand() * 0.58 : 0.028 + rand() * 0.096;
    for (let i = 0; i < sampleRate * length && start + i < samples.length; i++) {
      const t = i / sampleRate,
        a = t / length;
      const env = smooth(t / 0.004) * Math.exp(-a * 6) * smooth((1 - a) * 7);
      const angle = t * tau * f * (stag || kiln ? 1 : 1 + 0.25 * a);
      const clink = Math.sin(angle) + Math.sin(angle * 2.736) * 0.51 + 0.38 * (rand() * 2 - 1);
      samples[start + i] += clink * env * (stag ? 0.108 : kiln ? 0.34 : 0.061);
    }
  }
  let peak = 0.01;
  for (let i = 0; i < samples.length; i++) {
    const echo = (samples[i - 6703] ?? 0) * 0.27 + (samples[i - 10907] ?? 0) * 0.14;
    samples[i] = (samples[i] + echo) * smooth(i / 116) * smooth((samples.length - 1 - i) / 7900);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  for (let i = 0; i < samples.length; i++) samples[i] *= (call ? 0.46 : 0.62) / peak;
  return samples;
}
// A short draw of breath precedes a leap. The second tone of a sentry's
// rasp only sounds if the call has actually attracted another enemy.
function patrol(calling) {
  const duration = calling ? 0.82 : 0.338;
  const samples = new Float32Array(Math.round(sampleRate * duration));
  let seed = calling ? 5912 : 8641,
    phase = 0,
    bass = 0,
    hiss = 0;
  for (let i = 0; i < samples.length; i++) {
    const raw = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1;
    const t = i / sampleRate,
      u = t / duration;
    bass += (raw - bass) * 0.027;
    hiss += (raw - hiss) * 0.24;
    const air = hiss - bass;
    const beat = calling ? (t > 0.34 ? t - 0.34 : t) : t;
    const f = calling ? (t > 0.34 ? 191 : 134) + 32 * Math.sin(beat * 11) : 121 + u * 85;
    phase += (tau / sampleRate) * (f + 7 * Math.sin(t * 83) + 37 * bass);
    const jaw = Math.sin(phase) + 0.66 * Math.sin(phase * 2.01) + 0.32 * Math.sin(phase * 4.8);
    const onset = smooth(beat / 0.026);
    const ramp = calling ? Math.exp(-beat * 5.15) : 0.54 + 0.46 * Math.sin(u * 2.81);
    const pressure = 0.62 + 0.38 * Math.sin(phase * 0.26);
    const edge = onset * smooth((1 - u) * 5) * ramp;
    const breath = calling ? 0.24 * jaw + 0.36 * air : 0.11 * jaw + 0.89 * air;
    const clatter = calling
      ? 0
      : (raw - hiss) * (0.5 * Math.exp(-t * 76) + 0.36 * Math.exp(-Math.abs(t - 0.063) * 117));
    samples[i] = Math.tanh((breath * pressure + clatter) * edge * 1.41) * 0.64;
  }
  return samples;
}
const sounds = new Map();
for (const [i, kind] of ['stag', 'kiln', 'whale'].entries())
  for (const action of ['call', 'impact'])
    sounds.set('sfx-titan-' + kind + '-' + action, synth(kind, action === 'call', 1740 + i));
sounds.set('sfx-rift-enemy-pounce', patrol(false));
sounds.set('sfx-rift-enemy-rally', patrol(true));
for (const [key, samples] of sounds) {
  for (const codec of ['ogg', 'mp3']) {
    const path = 'assets/audio/sfx/enemy/' + key + '.' + codec;
    if (!process.argv.includes('--check')) {
      const dir = mkdtempSync(join(tmpdir(), 'coh-sfx-'));
      try {
        const pcm = join(dir, 'raw.f32'),
          file = join(dir, key + '.' + codec);
        writeFileSync(pcm, Buffer.from(samples.buffer));
        const result = spawnSync(
          ffmpeg,
          [
            '-nostdin',
            '-v',
            'error',
            '-y',
            '-f',
            'f32le',
            '-ar',
            String(sampleRate),
            '-ac',
            '1',
            '-i',
            pcm,
            '-c:a',
            codec === 'ogg' ? 'libvorbis' : 'libmp3lame',
            '-b:a',
            '128k',
            file,
          ],
          { timeout: 20000 },
        );
        assert.equal(result.status, 0, result.error?.message ?? result.stderr?.toString());
        assert(readFileSync(file).length > 3000);
        copyFileSync(file, root + path);
        copyFileSync(file, root + 'public/' + path);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
    const data = readFileSync(root + path);
    assert(data.length > 3000 && data.equals(readFileSync(root + 'public/' + path)));
    assert(readFileSync(root + 'src/managers/audio-catalog.ts', 'utf8').includes("'" + key + "'"));
  }
}
console.log('六种巨兽音效和两种猎手提示音的双格式资源与游戏副本一致。');
