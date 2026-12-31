/** Separate the effect of the new weather from the later patrol changes.
 * The weather-only departure is the frozen workshop preview, not a second
 * live route. Capture all 30 original jobs before changing the patrol rule. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { createR100WeatherPreviewRecipe } from '../../src/generation/world-study/r100-package.ts';
import { checkTrip } from './check-trip.mjs';
import { checkExposure } from './environment-record.mjs';
import { compactTrip } from './compact-trip.mjs';
import { jobs, worlds } from './jobs.mjs';
import { decisions, metGoal, offered, survived, tripKey } from './metrics.mjs';

const root = 'docs/qa/artifacts/rift-environment';
const capture = process.argv.includes('--capture') && process.env.CAPTURE_DIR;
if (process.argv.includes('--capture')) assert(capture, 'Specify a weather-only CAPTURE_DIR');
const plans = jobs('attack').filter((j) => j.grade === 'severe');
const source = (p) => [p.world, p.grade, p.seed, p.route].join('-');
const rows = (file) =>
  readFileSync(file, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((s) => JSON.parse(s));
const index = (list) => {
  const selected = list.filter((j) => j.grade === 'severe' && j.options.route === 'attack');
  const pairs = new Map(selected.map((j) => [tripKey(j), j]));
  assert.equal(selected.length, 30);
  assert.equal(pairs.size, selected.length);
  return pairs;
};
const base = index(rows('docs/qa/artifacts/rift-space/r15-runs.jsonl'));
const control = capture
  ? plans.map((p) => compactTrip(JSON.parse(readFileSync(join(capture, source(p) + '.json'), 'utf8')), true))
  : rows(join(root, 'r16-weather-only.jsonl'));
assert.equal(control.length, 30);
const weather = index(control);
const revised = capture ? undefined : index(rows(join(root, 'r16-runs.jsonl')));
const audit = capture ? [] : readFileSync('docs/qa/rift-space-r16-parity.csv', 'utf8').trim().split(/\r?\n/);
const columns = audit.shift()?.split(',');
const changed = new Map(
  audit.map((row) => {
    const fields = row.split(',');
    const get = (k) => fields[columns.indexOf(k)];
    return [
      [get('world'), get('grade'), get('seed'), 'attack'].join('-'),
      {
        before: get('revision15'),
        preview: get('weather_only'),
        after: get('revision16'),
        teams: Number(get('changed_teams')),
      },
    ];
  }),
);
for (const plan of plans) {
  const id = source(plan),
    original = base.get(id),
    j = weather.get(id);
  assert(original && j, id);
  assert.deepEqual(j.options, plan, id);
  assert.equal(j.space.revision, 16, id);
  assert.equal(j.gradeRules, original.gradeRules, id);
  const sky = j.space.climate.weather;
  const expected = createR100WeatherPreviewRecipe(j.world, j.requested, j.grade, sky);
  assert.equal(checkpointChecksum(expected), j.space.recipe, id);
  checkExposure(j, sky);
  const unfinished = ['timeout', 'stranded', 'missed-exit'].includes(j.reason);
  assert(unfinished || (j.saved && j.returned && ['extract', 'player_died'].includes(j.reason)), id);
  checkTrip(j, id, unfinished);
  const now = revised?.get(id);
  for (const trip of [j, ...(now ? [now] : [])]) {
    assert.equal(trip.actual, original.actual, id);
    assert.equal(trip.goal, original.goal, id);
    assert.deepEqual(trip.start.at, original.start.at, id);
    assert.deepEqual(trip.kit, original.kit, id);
    for (const key of ['archetype', 'rooms', 'decks']) assert.equal(trip.space[key], original.space[key], id);
  }
  if (!capture) {
    const check = changed.get(id);
    assert(now && check && Number.isInteger(check.teams) && check.teams >= 0, id);
    assert.deepEqual([original.hash, j.hash, now.hash], [check.before, check.preview, check.after], id);
    assert.deepEqual(now.space.climate.weather, sky, id);
    assert.notEqual(now.space.recipe, j.space.recipe, id);
  }
}
if (capture) console.log(control.map((j) => JSON.stringify(j)).join('\n'));
else
  for (const world of worlds) {
    const sample = plans.filter((p) => p.world === world).map(source);
    const summary = (group) => {
      const trips = sample.map((k) => group.get(k));
      return [offered, decisions, survived, (j) => metGoal(j) && survived(j)]
        .map((f) => trips.filter(f).length)
        .join('/');
    };
    const transitions = (a, b) =>
      sample
        .filter((k) => offered(a.get(k)) !== offered(b.get(k)))
        .map((k) => (offered(b.get(k)) ? '+' : '-') + b.get(k).requested)
        .join(' ') || '无';
    const seats = sample.filter((k) => changed.get(k).teams > 0).length;
    console.log(
      world,
      '观察达标/再决策/生还/带齐两处目标',
      summary(base),
      '→',
      summary(weather),
      '→',
      summary(revised),
      '换岗',
      seats,
      '图，天气阶段观察达标变化',
      transitions(base, weather),
      '换岗阶段',
      transitions(weather, revised),
    );
  }
