import assert from 'node:assert/strict';
import { forecastSight } from '../../src/systems/rift-sight.ts';
import { riftMetres } from '../../src/config/rift-distance.ts';
import { FIELD_CURVES } from '../../src/generated/rift-field-pressure.ts';
import { GAME_CONSTANTS } from '../../src/config/constants.ts';
import { archivedWeather, archivedWatchRule } from '../../src/dev/map-workshop/archive.ts';
import {
  createR100DistrictRecipe,
  createR100EnvironmentRecipe,
} from '../../src/generation/world-study/r100-package.ts';
import { validWeather, weatherAt } from '../../src/generation/world-study/rift-weather.ts';

export function archivedRecipe(world, seed, grade, revision, weather, rule = 1) {
  if (revision === 15) return createR100DistrictRecipe(world, seed, grade);
  assert.equal(revision, 16);
  assert(validWeather(weather, true), 'Archived map has no valid frozen weather');
  return createR100EnvironmentRecipe(world, seed, grade, weather, rule);
}

export const frozenWatchRule = (row) => archivedWatchRule((key) => row[key], row.grade);
export const frozenWeather = (row) => archivedWeather((key) => row[key]);

// One live frame precedes fixed stepping. The severe fixture departs at
// 15 pollution, with 21% resistance and no sight gear. Intersect the
// recorded millisecond and pollution rounding intervals. The unrounded
// forward range has to agree with BOTH; an arbitrary 0.01 drift fails.
export function checkSevereOpening(r, name) {
  assert.equal(r.grade, 'severe', name);
  const { ms, poll, forwardMetres } = r.start;
  const max = GAME_CONSTANTS.AI.DT_CLAMP_MS;
  assert(Number.isInteger(ms) && ms >= 0 && ms <= max, name + ' first frame');
  assert.equal(r.start.assim, 0, name);
  assert.equal(poll, Math.round(poll * 100) / 100, name);
  const pollution = (t) => 15 + (FIELD_CURVES.severe.chaosStartRate * 0.79 * t) / 1000;
  const min = Math.max(poll - 0.005, pollution(Math.max(0, ms - 0.5)));
  const high = Math.min(poll + 0.005, pollution(Math.min(max, ms + 0.5)));
  assert(min <= high, name + ' entry pollution');
  const sight = (p) => riftMetres(forecastSight('severe', p, 0));
  assert(forwardMetres >= sight(high) - 1e-9 && forwardMetres <= sight(min) + 1e-9, name + ' entry sight');
}
export function checkPairedEntry(trip, reference, name) {
  for (const key of ['at', 'hp', 'assim', 'wear', 'load']) {
    assert.deepEqual(trip.start[key], reference.start[key], name);
  }
  for (const r of [trip, reference]) {
    checkSevereOpening(r, name);
    checkExposure(r, reference.space.climate.weather);
  }
  assert.equal(trip.start.front[2], reference.start.front[2], name);
  assert(Math.abs(trip.start.forwardMetres - reference.start.forwardMetres) < 0.04, name);
}

// The trace is sampled after the game's update and uses rounded milliseconds.
// Recompute the continuous front instead of inferring hearing from the sky.
export function checkExposure(r, weather) {
  const climate = r.space.climate;
  const name = r.hash;
  assert.deepEqual(climate.weather, weather, name);
  const { shelteredMs, movingMs, maskedMs, minHearing } = climate;
  assert(
    [shelteredMs, movingMs, maskedMs].every((n) => Number.isInteger(n) && n >= 0 && n <= r.end.ms),
    name,
  );
  assert(maskedMs <= movingMs && minHearing >= 75 && minHearing <= 100, name);
  function check(ms, [intensity, range, place]) {
    assert(['open', 'deck', 'roof', 'bridge'].includes(place), name);
    const current = weatherAt(weather, ms);
    const heard = place === 'roof' || place === 'bridge' ? 100 : 100 * current.footstep;
    // At a 12s period and swing 50, rounding 0.5ms costs at most .014 units.
    assert(
      Math.abs(current.intensity - intensity) <= 0.02 && Math.abs(heard - range) <= 0.01,
      name + ' ' + JSON.stringify({ ms, intensity, range, place, heard }),
    );
  }
  check(r.start.ms, r.start.front);
  check(r.end.ms, r.end.front);
  for (const [ms, event, p] of r.events) if (event === '位置') check(ms, p.slice(6));
}
