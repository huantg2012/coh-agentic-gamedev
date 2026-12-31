/** Development-only changes between consecutive patrol candidates.
 * Capture every fixed severe attack for the initial candidate and every map
 * with a different full identity for a later one. Do not pool old journeys
 * into a synthetic score. The release check uses its own fresh campaign.
 *
 * CAPTURE_DIR=/tmp/run node --import tsx tools/field-routes/watch-iterations.mjs
 *   --capture c14 <generation-source-commit> > trial.jsonl
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_CONSTANTS } from '../../src/config/constants.ts';
import { checkExposure } from './environment-record.mjs';
import { compactTrip } from './compact-trip.mjs';
import { checkTrip } from './check-trip.mjs';
import { decisions, metGoal, offered, survived, tripKey } from './metrics.mjs';
import { jobs, worlds } from './jobs.mjs';

const read = (file) => readFileSync(file, 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const plans = jobs('attack').filter((j) => j.grade === 'severe');
const key = ({ world, grade, seed, route }) => [world, grade, seed, route].join('-');
const root = 'docs/qa/artifacts/rift-environment';
const controls = new Map(read(join(root, 'r16-weather-only.jsonl')).map((j) => [tripKey(j), j]));
const capture = process.argv[2] === '--capture';
const input = process.env.CAPTURE_DIR;
const replay = process.argv[2] === '--replay';
const stations = process.argv[2] === '--stations';
const records = capture ? [] :
  read(join(root, replay ? 'patrol-replay.jsonl' : stations ? 'patrol-stations.jsonl' : 'patrol-iterations.jsonl'));
if (stations) {
  // The station pass used the first deployed watch rule. Check both games
  // against their own frozen map and compare their actual starting conditions.
  function identities(path) {
    const [header, ...rows] = readFileSync('docs/qa/' + path + '.csv', 'utf8').trim().split(/\r?\n/);
    const cols = header.split(',');
    const ids = new Map();
    for (const row of rows) {
      const fields = row.split(',');
      assert.equal(fields.length, cols.length);
      const map = Object.fromEntries(cols.map((col,i) => [col, fields[i]]));
      if (map.grade === 'severe') ids.set(key({...map,route:'attack'}), map.identity);
    }
    assert.equal(ids.size, 30);
    return ids;
  }
  const earlier = identities('rift-space-r16-first');
  const current = identities('rift-space-r16');
  const attacks = read(join(root, 'r16-runs.jsonl')).filter(
    (j) => j.grade === 'severe' && j.options.route === 'attack',
  );
  const byName = new Map(attacks.map((j) => [tripKey(j), j]));
  assert.equal(byName.size, 30);
  assert.equal(records.length, byName.size);
  for (const { candidate, hash, name, trip } of records) {
    const final = byName.get(name);
    assert(final && candidate === 'release', name);
    assert.equal(hash, earlier.get(name), name);
    assert.equal(final.hash, current.get(name), name);
    assert.equal(trip.actual, final.actual, name);
    assert.equal(trip.goal, final.goal, name);
    assert.equal(trip.gradeRules, final.gradeRules, name);
    assert.deepEqual(trip.space.climate.weather, final.space.climate.weather, name);
    assert.deepEqual(trip.kit, final.kit, name);
    // The pilot freezes after the first live frame, then steps at 30 Hz.
    // Its timestamp, the weather and sight at that time cannot be shared.
    for (const key of ['at','hp','poll','assim','wear','load'])
      assert.deepEqual(trip.start[key], final.start[key], name);
    for (const j of [trip, final]) {
      assert(Number.isInteger(j.start.ms) && j.start.ms >= 0 && j.start.ms <= GAME_CONSTANTS.AI.DT_CLAMP_MS, name);
      checkExposure(j, final.space.climate.weather);
    }
    assert.equal(trip.start.front[2], final.start.front[2], name);
    assert(Math.abs(trip.start.forwardMetres - final.start.forwardMetres) < .04, name);
  }
}
if (replay) {
  assert.equal(records.length, 30);
  assert(records.every((entry) => entry.candidate === 'campaign'));
  const kept = read(join(root, 'patrol-iterations.jsonl')).filter((r) => r.candidate === 'c20');
  const geometry = ({ name, hash, groups }) => ({ name, hash, groups });
  assert.deepEqual(records.map(geometry), kept.map(geometry), 'rolled-back patrols differ from retained candidate');
}
if (capture) {
  const [, , , candidate, revision, previous] = process.argv;
  assert(input && candidate && revision);
  if (previous) records.push(...read(previous));
  const layout = read(join(input, candidate + '-posts.jsonl'));
  const rows = new Map(layout.map((m) => [m.world + '/' + m.seed, m]));
  assert.equal(layout.length, 30);
  assert.equal(rows.size, 30);
  const dir = join(input, candidate);
  const files = new Set(readdirSync(dir).filter((f) => f.endsWith('-attack.json')));
  for (const plan of plans) {
    const { identity: hash, groups } = rows.get(plan.world + '/' + plan.seed);
    const name = key(plan),
      file = name + '.json';
    let trip;
    if (files.delete(file)) trip = compactTrip(JSON.parse(readFileSync(join(dir, file), 'utf8')), true);
    records.push({ candidate, revision, name, hash, groups, trip });
  }
  assert.equal(files.size, 0);
}
assert(records.length > 0 && records.length % 30 === 0);
const seen = new Set(),
  last = new Map();
for (let i = 0; i < records.length; i += 30) {
  const batch = records.slice(i, i + 30);
  const { candidate, revision } = batch[0];
  assert(/^[a-z0-9-]+$/.test(candidate) && /^[0-9a-f]{40}$/.test(revision));
  assert(!seen.has(candidate));
  seen.add(candidate);
  const comparisons = [];
  for (const [index, plan] of plans.entries()) {
    const row = batch[index],
      name = key(plan),
      id = candidate + ' ' + name,
      before = last.get(name);
    assert.equal(row.candidate, candidate, id);
    assert.equal(row.revision, revision, id);
    assert.equal(row.name, name, id);
    assert(/^[0-9a-f]{8}$/.test(row.hash), id);
    assert(
      Array.isArray(row.groups) &&
        row.groups.length === new Set(row.groups).size &&
        row.groups.every((g) => Number.isSafeInteger(g) && g > 0),
      id,
    );
    const j = row.trip;
    assert.equal(!!j, !before || before.hash !== row.hash, id + ' must rerun exactly the changed maps');
    if (!j) continue;
    const control = controls.get(name);
    assert.equal(j.hash, row.hash, id);
    assert.equal(j.actual, control.actual, id);
    assert.equal(j.goal, control.goal, id);
    assert.equal(tripKey(j), name, id);
    assert.deepEqual(j.options, plan, id);
    assert.deepEqual(j.kit, control.kit, id);
    assert.deepEqual(j.start.at, control.start.at, id);
    assert.deepEqual(j.space.climate.weather, control.space.climate.weather, id);
    checkExposure(j, control.space.climate.weather);
    const unfinished = ['timeout', 'stranded', 'missed-exit'].includes(j.reason);
    assert(unfinished || (j.saved && j.returned && ['extract', 'player_died'].includes(j.reason)), id);
    checkTrip(j, id, unfinished);
    comparisons.push([before ?? control, j]);
    last.set(name, j);
  }
  const sum = (list) =>
    [offered, decisions, survived, (j) => metGoal(j) && survived(j)]
      .map((f) => list.filter(f).length)
      .join('/');
  for (const id of [...worlds, 'all']) {
    const rows = comparisons.filter(([, j]) => id === 'all' || j.world === id);
    if (rows.length)
      console.error(candidate, id, rows.length, sum(rows.map(([a]) => a)), '→', sum(rows.map(([, b]) => b)));
  }
}
if (capture) console.log(records.map((v) => JSON.stringify(v)).join('\n'));
