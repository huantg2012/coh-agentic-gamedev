import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linkedWeatherSeed } from '@/generation/world-study/rift-climate';
import { climateRows } from '../field-pressure/climate-table';
import {
  createWeather,
  footstepScale,
  validWeather,
  weatherAt,
  weatherFloor,
  weatherShelter,
  weatherOptions,
  weatherName,
} from '@/generation/world-study/rift-weather';
import { lintelThickness, type RiftSurface } from '@/generation/world-study/rift-surface';

const csv = readFileSync('data/rift-weather.csv', 'utf8');
const rules = climateRows(csv);
const lines = csv.trim().split('\n');
for (const [id, value] of [[1, '重复'], [2, 'rain'], [3, '-2'], [4, '200'], [5, '5a'], [6, '20..10'], [9, '101'], [10, '11'], [11, '51'], [12, '26']] as const) {
  const columns = lines[1]!.split(',');
  columns[id] = id === 1 ? lines[2]!.split(',')[1]! : value;
  assert.throws(() => climateRows([lines[0], columns.join(','), ...lines.slice(2)].join('\n')));
}
assert.throws(() => climateRows(lines.slice(0, -1).join('\n')));
assert.equal(linkedWeatherSeed(new URLSearchParams('weatherSeed=0')), 0);
for (const seed of ['', '1.5', '4294967296', '-1', '1x']) {
  assert.equal(linkedWeatherSeed(new URLSearchParams('weatherSeed=' + seed)), undefined);
}

for (const [world, sky] of [
  ['crystal-fibre', 'snow'],
  ['cinder-ridge', 'ash'],
  ['ruptured-film', 'rain'],
] as const) {
  assert.deepEqual(weatherOptions(world), rules.filter((row) => row.worldId === world));
  for (const grade of ['low', 'medium', 'severe'] as const) {
    const choices = weatherOptions(world).filter((row) => row[grade]);
    const seen = new Set<string>();
    const winds = new Set<number>();
    // Pure weather rolls. No terrain, battles or playthroughs are created.
    for (let seed = 0; seed < 128; seed++) {
      const w = createWeather(world, grade, seed);
      assert(validWeather(w, true) && !validWeather(w, false));
      assert(w.sky === sky || w.sky === 'clear');
      const { phase, period, swing, mask } = w.cycle!;
      const inRange = (v: number, [a, b]: readonly number[]) => v >= a! && v <= b!;
      const row = choices.find((r) =>
        r.sky === w.sky && mask === r.mask && inRange(w.intensity, r.intensity)
        && inRange(w.light, r.light) && inRange(w.fog, r.fog) && inRange(swing, r.swing)
        && inRange(period, r.period) && inRange(Math.abs(w.wind), r.wind));
      assert(row);
      assert.equal(weatherName(world, w), row.name);
      seen.add(row.name);
      assert.deepEqual(createWeather(world, grade, seed), w);
      assert.deepEqual(weatherAt(w, 13500), weatherAt(JSON.parse(JSON.stringify(w)), 13500));
      const first = (100 - phase) * 10 * period;
      const lull = weatherAt(w, first), peak = weatherAt(w, first + period * 500);
      assert.equal(peak.intensity, w.intensity + swing);
      assert.equal(lull.intensity, w.intensity - swing);
      if (w.sky === 'clear') {
        assert.equal(peak.footstep, 1);
        assert.equal(peak.intensity, 0);
        continue;
      }
      winds.add(Math.sign(w.wind));
      assert(peak.light < lull.light && peak.fog > lull.fog);
      assert(peak.footstep >= 1 - mask / 100 && peak.footstep < lull.footstep);
      for (const time of [0, 5000, 1234567]) {
        const now = weatherAt(w, time), next = weatherAt(w, time + 1);
        assert(Math.abs(next.drift - now.drift - now.wind / 1000) < 0.00002);
      }
    }
    assert.deepEqual(seen, new Set(choices.map((v) => v.name)));
    assert.deepEqual(winds, new Set([-1, 1]));
  }
}
const legacy = { sky: 'rain', intensity: 74, wind: -7, fog: 20, light: 65 } as const;
assert(validWeather(legacy, false) && !validWeather(legacy, true));
assert.equal(weatherAt(legacy, 200).footstep, 1);
const weather = createWeather('ruptured-film', 'severe', 156);
for (const bad of [
  { mask: 26 },
  { period: 0 },
  { swing: -1 },
  { phase: 100 },
  { phase: null },
  { mask: NaN },
  { extra: 0 },
])
  assert(!validWeather({ ...weather, cycle: { ...weather.cycle!, ...bad } }, true));
const surface = {
  unit: 8,
  cols: 12,
  rows: 12,
  heights: new Float32Array(144).fill(12),
  cover: new Float32Array(144),
  ceiling: new Float32Array(144),
  weather,
  decks: [
    {
      x: 40,
      y: 40,
      halfLength: 30,
      halfWidth: 12,
      axis: 'x',
      span: 10,
      rise: 46,
      thickness: 5,
      name: 'test',
    },
  ],
} as RiftSurface;
surface.ceiling[13] = 52;
assert.equal(weatherFloor(surface, 12, 12), 12 + 52 + lintelThickness);
assert.equal(weatherFloor(surface, 40, 40), 12 + 46);
assert.equal(weatherShelter(surface, 40, 40, 0), 'bridge');
assert.equal(weatherShelter(surface, 12, 12, 0), 'roof');
assert.equal(footstepScale(surface, 12, 12, 0, 0), 1);
assert.equal(footstepScale(surface, 40, 40, 0, 0), 1);
assert(footstepScale(surface, 40, 40, 1, 0) < 1);
assert.equal(footstepScale(surface, 40, 40, 1, 0), footstepScale(surface, 80, 80, 0, 0));
assert.equal(footstepScale({ ...surface, weather: { ...weather, sky: 'clear' } }, 80, 80, 0, 0), 1);
assert.equal(footstepScale(undefined, 80, 80, 0, 0), 1);
console.log('天气周期、风向、听觉、屋内与高架分层通过。');
