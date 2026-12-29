/** Short, original one-shots. The arc/surface/weight layers are printed
 * into one voice per event so that hitting a crowd still leaves room for
 * the next hunter's warning. No microphone samples or runtime audio graph. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const local = root + 'tools/audio-placeholders/.bin/ffmpeg';
const ffmpeg = process.env.FFMPEG ?? (existsSync(local) ? local : 'ffmpeg');
const rate = 44100, tau = Math.PI * 2;
const decay = (x, length) => x < 0 ? 0 : Math.exp(-x / length);
const pulse = (x, a, b) => (1 - decay(Math.max(0, x), a)) * decay(x, b);
const bell = (x, width) => Math.exp(-Math.pow(x / width, 2));

// Moving resonant bandpass, driven by the same stream as the dry transient.
function resonator() {
  let y1 = 0, y2 = 0;
  return (x, hz, width) => {
    const r = Math.exp(-Math.PI * width / rate);
    const theta = hz * tau / rate;
    const y = x * 2 * Math.sin(theta) * Math.sqrt(1 - r) + 2 * r * Math.cos(theta) * y1 - r * r * y2;
    y2 = y1;
    y1 = y;
    return y;
  };
}
const modes = {
  club:   [228, 413, 765, 1377, 2103],
  spear:  [304, 596, 950, 1740, 3070],
  hammer: [196, 465, 996, 2027, 3485],
  blade:  [477, 959, 1704, 3357, 4801],
};
function print(family, part, seed) {
  const swing = part === 'air', heavy = part === 'finish';
  const blade = family === 'blade', thrust = family === 'spear', mallet = family === 'hammer';
  const mod = modes[family];
  const output = new Float32Array(Math.round(rate * (swing ? .29 : heavy ? .57 : .405)));
  let phase = 0, env = 0, last = 0, peak = 0;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648) - 1;
  const low = resonator(), body = resonator(), high = resonator(), grain = resonator();
  const cracks = Array.from({ length: 12 }, (_, j) => [
    .003 + j * (thrust ? .0047 : .0075) + rand() * .002, 650 + (rand() + 1) * 1620, .001 + (rand() + 1) * .0029,
  ]);
  const ring = mod.map((hz, i) => [
    hz * (heavy ? .86 : 1) * (1 + .013 * rand()), (.055 + i * .013) * (mallet || blade ? 1 : .47), tau * rand(),
  ]);
  for (let i = 0; i < output.length; i++) {
    const t = i / rate, n = rand(), flutter = rand();
    let x;
    if (swing) {
      // The leading cloth rustle gives way to pressure then a short tip whistle.
      const q = t - .074, u = .5 - .5 * Math.tanh(q * 16);
      const air = low(n, (blade ? 230 : mallet ? 108 : 159) + 314 * u, 142);
      const edge = body(n, (blade ? 914 : thrust ? 530 : 285) + 1610 * u, blade ? 438 : 801);
      const silk = high(n, 2140 + 2510 * u, 1750);
      const hiss = grain(flutter, 505 + mod[0] * (1 + 3 * u), thrust ? 137 : 66);
      x = air * bell(q, mallet ? .049 : .036) * (blade ? .16 : .31)
        + edge * bell(q - .014, thrust ? .021 : .037) * (blade ? .26 : .14)
        + silk * (.059 * bell(q + .023, .027) + .039 * bell(q - .062, .068))
        + hiss * (blade ? .104 : thrust ? .075 : .039) * bell(q - .015, .026);
      x += (.09 * air + .049 * edge) * bell(q - .065, .054);
    } else {
      // Weight, short brittle snap, secondary fractures, a shifting
      // scraping band and the decaying inharmonic modes of the implement.
      const mass = (mallet ? 1.24 : thrust ? 1.13 : blade ? .66 : 1) * (heavy ? 1.21 : 1);
      const frequency = (heavy ? 56 : 74) + 153 * decay(t, .012) + 23 * decay(t, .063);
      phase += tau / rate * frequency * (1 + flutter * .025);
      const core = low(n, 118 + 95 * decay(t, .018), 115);
      const crunch = body(n, mod[0] * 1.6 + 290 * decay(t, .051), 351);
      const snap = high(n, (blade ? 3120 : 2120) + 1350 * decay(t, .015), 2130);
      const scrape = grain(flutter, 674 + 1146 * decay(t, .077), 643);
      x = mass * (.47 * Math.sin(phase) + .25 * core) * pulse(t, .0026, heavy ? .082 : .056)
        + (.61 * crunch + .32 * snap + .19 * n) * pulse(t, .00065, thrust ? .018 : .025)
        + .18 * core * pulse(t - .034, .008, .058)
        + (scrape * .27 + snap * .13) * pulse(t - (thrust ? .034 : .014), .005, blade ? .064 : .027);
      if (thrust) {
        // The point cracks the surface, the shaft loads under pressure,
        // then the loose fragments drag down the metal as it comes free.
        const catchAt = heavy ? .094 : .079;
        x += (.32 * core + .18 * Math.sin(phase * 1.98)) * pulse(t - .016, .009, .078)
          + (.22 * crunch + .12 * scrape) * pulse(t - catchAt, .004, .036)
          + (.17 * scrape + .053 * snap) * bell(t - catchAt - .084, .026);
      }
      for (const [at, hz, life] of cracks) {
        const age = t - at;
        if (age >= 0 && age < life * 8) x += (.165 * Math.sin(tau * hz * age) + .31 * snap) *
          pulse(age, .0003, life) * decay(at, .086);
      }
      for (const [hz, life, angle] of ring) {
        x += (mallet ? .069 : blade ? .05 : .039) * Math.sin(tau * hz * t + angle) * pulse(t - .003, .0017, life);
      }
    }
    // Damp discontinuities before the short room return, then remove DC.
    x = Math.tanh(x * (heavy ? 1.76 : 1.41));
    env += .005 * (x - env);
    const dry = x - env;
    x = .68 * dry + .32 * last;
    last = dry;
    output[i] = (x + .11 * (output[i-1385] ?? 0) - .072 * (output[i-2301] ?? 0)
      + .055 * (output[i-3359] ?? 0)) * Math.min(1, i / 23, (output.length - 1 - i) / 1045);
    peak = Math.max(peak, Math.abs(output[i]));
  }
  assert(peak > .1 && Number.isFinite(peak));
  return output.map(x => x * (swing ? .51 : heavy ? .69 : .61) / peak);
}
// Close, dry cloth and leather in the right hand. The left hand stops
// the lantern a fraction later, seating its small metal bail twice.
function handling(metal) {
  let seed = metal ? 1061 : 2819, phase = 0, peak = 0, dc = 0;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648) - 1;
  const low = resonator(), mid = resonator(), high = resonator();
  const output = new Float32Array(Math.round(rate * (metal ? .45 : .42)));
  for (let i = 0; i < output.length; i++) {
    const t = i / rate, n = rand();
    let v = 0;
    if (metal) {
      for (const [offset, gain, tune] of [[0, 1, 1], [.041, .33, 1.024], [.094, .19, .984]]) {
        const time = t - offset;
        v += gain * (.39 * n * pulse(time, .0003, .0028)
          + .36 * Math.sin(tau * 518 * time) * pulse(time, .0007, .021)
          + .28 * Math.sin(tau * 1367 * tune * time) * pulse(time, .0004, .062)
          + .14 * Math.sin(tau * 2143 * tune * time) * pulse(time, .0004, .044)
          + .067 * Math.sin(tau * 3421 * time) * pulse(time, .0003, .083));
      }
      v += .055 * low(n, 307, 214) * pulse(t, .004, .024);
    } else {
      const rub = bell(t - .092, .041) + .74 * bell(t - .227, .057);
      phase += tau * (211 + 77 * Math.sin(17 * t) + 38 * rand()) / rate;
      const grain = .7 + .2 * Math.cos(241 * t) + .1 * Math.sin(123 * t);
      v = rub * grain * (.21 * low(n, 234 + 186 * rub, 204) + .11 * mid(rand(), 924 + 820 * rub, 970)
        + .044 * high(n, 3800, 1760)) + .054 * Math.sin(phase) * pulse(t - .067, .008, .046);
    }
    dc += .008 * (v - dc);
    output[i] = (v - dc) * Math.min(1, i / 15, (output.length - i - 1) / 780);
    peak = Math.max(peak, Math.abs(output[i]));
  }
  assert(peak > .1 && Number.isFinite(peak));
  return output.map(x => x * (metal ? .31 : .42) / peak);
}
// The same small contact deepens from one grade to the next. Print all
// layers into one non-spatial voice, quieter than a weapon or an alert.
function reveal(rank) {
  let seed = 13087, dc = 0, peak = 0;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648) - 1;
  const body = resonator(), edge = resonator(), dust = resonator();
  const output = new Float32Array(Math.round(rate * [.19, .235, .29, .32][rank - 1]));
  for (let i = 0; i < output.length; i++) {
    const t = i / rate, n = rand();
    const wood = body(n, 402 + 255 * decay(t, .009), 186);
    const metal = edge(n, 1951, 580), grit = dust(rand(), 3280, 1400);
    let x = (.35 * wood + .18 * metal + .135 * grit) * pulse(t, .0006, .012)
      + .2 * Math.sin(tau * 384 * t) * pulse(t, .0007, .018)
      + (.085 * wood + .043 * grit) * bell(t - .024, .009);
    if (rank === 2) {
      const u = t - .071;
      x += (.12 * metal + .19 * Math.sin(tau * 975 * u) + .084 * Math.sin(tau * 1747 * u))
        * pulse(u, .0018, .028);
    }
    if (rank >= 3) {
      // A hollow wooden shell briefly shares a partial with a metal strip.
      const u = t - .023, life = rank === 3 ? .059 : .112;
      const shell = .13 * Math.sin(tau * 419 * u) + .088 * Math.sin(tau * 1008 * u);
      const strip = .155 * Math.sin(tau * 1021 * u) + .058 * Math.sin(tau * 1751 * u);
      x += shell * pulse(u, .006, life) + strip * pulse(u - .014, .004, life);
      if (rank === 4) {
        x *= .5 - .5 * Math.tanh((t - .143) / .0025);
        const v = t - .216;
        x += (.135 * metal + .107 * grit + .145 * Math.sin(tau * 1290 * v)) * pulse(v, .0005, .011);
      }
    }
    dc += .009 * (x - dc);
    output[i] = (x - dc) * Math.min(1, i / 15, (output.length - i - 1) / 640);
    peak = Math.max(peak, Math.abs(output[i]));
  }
  assert(peak > .1 && Number.isFinite(peak));
  return output.map(x => x * .40 / peak);
}
const check = process.argv.includes('--check');
function emit(key, pcm) {
  for (const codec of ['ogg', 'mp3']) {
    const path = 'assets/audio/sfx/player/' + key + '.' + codec;
    if (!check) {
      const temp = mkdtempSync(join(tmpdir(), 'coh-foley-'));
      const file = join(temp, 'samples.raw');
      writeFileSync(file, Buffer.from(pcm.buffer));
      const r = spawnSync(ffmpeg, ['-nostdin', '-loglevel', 'error', '-f', 'f32le', '-ar', String(rate),
        '-ac', '1', '-i', file, '-c:a', codec === 'ogg' ? 'libvorbis' : 'libmp3lame', '-b:a', '128k',
        '-f', codec, 'pipe:1'], { timeout: 15000 });
      unlinkSync(file);
      rmdirSync(temp);
      assert.equal(r.status, 0, r.error?.message ?? r.stderr?.toString());
      for (const prefix of ['', 'public/']) writeFileSync(root + prefix + path, r.stdout);
    }
    const bytes = readFileSync(root + path);
    assert(bytes.length > 3000 && bytes.equals(readFileSync(root + 'public/' + path)), path);
  }
}
if (!process.argv.includes('--gear-only')) {
  let seed = 97;
  for (const family of Object.keys(modes)) for (const phase of ['air', 'hit', 'finish']) {
    emit('sfx-melee-' + family + '-' + phase, print(family, phase, ++seed));
  }
  emit('sfx-inspect-glove', handling(false));
  emit('sfx-inspect-bail', handling(true));
  console.log('四类武器的破风、接触、重击与灯下检视音效共 14 组，双格式游戏资源一致。');
}
for (let rank = 1; rank <= 4; rank++) emit('sfx-gear-reveal-' + rank, reveal(rank));
console.log('装备显露短音共 4 组，双格式游戏资源一致。');
