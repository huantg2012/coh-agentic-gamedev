import assert from 'node:assert/strict';
import { climateError, editClimate, sampleClimate } from '@/generation/world-study/rift-climate';
import {
  createWeather,
  footstepScale,
  validWeather,
  weatherAt,
  weatherFloor,
  weatherShelter,
} from '@/generation/world-study/rift-weather';
import { lintelThickness, type RiftSurface } from '@/generation/world-study/rift-surface';

for (const [world, sky] of [
  ['crystal-fibre', 'snow'],
  ['cinder-ridge', 'ash'],
  ['ruptured-film', 'rain'],
] as const) {
  for (const grade of ['low', 'medium', 'severe'] as const) {
    const phases = new Set<number>();
    for (const seed of [0, 2, 49, 156, 0xffffffff]) {
      const w = createWeather(world, grade, seed);
      assert(validWeather(w, true));
      const rule = editClimate(world, grade, seed, w);
      assert.equal(climateError(rule), '');
      for (const next of [seed, 1234, 0xfffffffe]) {
        assert.deepEqual(sampleClimate(rule, next), createWeather(world, grade, next));
      }
      const edited = { ...w, wind: -w.wind, cycle: { ...w.cycle!, phase: 53 } };
      const shifted = editClimate(world, grade, seed, edited);
      assert.deepEqual(sampleClimate(shifted, seed), edited);
      const next = sampleClimate(shifted, seed + 1);
      const original = createWeather(world, grade, seed + 1);
      assert.equal(next.wind, -original.wind);
      assert.equal(
        (next.cycle!.phase + 100 - original.cycle!.phase) % 100,
        (53 + 100 - w.cycle!.phase) % 100,
      );
      assert(!validWeather(w, false));
      assert.equal(w.sky, sky);
      const { phase, period, swing, mask } = w.cycle!;
      phases.add(phase);
      const first = (100 - phase) * 10 * period;
      const lull = weatherAt(w, first);
      const peak = weatherAt(w, first + period * 500);
      assert.equal(peak.intensity, w.intensity + swing);
      assert.equal(lull.intensity, w.intensity - swing);
      assert(peak.light < lull.light && peak.fog > lull.fog);
      assert(peak.footstep >= 1 - mask / 100 && peak.footstep < lull.footstep);
      assert.deepEqual(weatherAt(w, 13500), weatherAt(JSON.parse(JSON.stringify(w)), 13500));
      assert.deepEqual(createWeather(world, grade, seed), w);
      for (const time of [0, 5000, 1234567]) {
        const now = weatherAt(w, time),
          next = weatherAt(w, time + 1);
        assert(Math.abs(next.drift - now.drift - now.wind / 1000) < 0.00001);
      }
    }
    assert(phases.size >= 3, world);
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
