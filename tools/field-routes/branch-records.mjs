/** Exploratory builds recorded only the changed attack runs. The previous
 * starting conditions are frozen separately. Never enter these runs into
 * a fresh campaign, or score unchanged patrols as another playthrough.
 *
 * CAPTURE_DIR=... node --import tsx tools/field-routes/branch-records.mjs --capture lanes/fork1 banks/joint1 ...
 * Each pair selects a placement ledger and the corresponding browser run.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { checkExposure } from './environment-record.mjs';
import { checkTrip } from './check-trip.mjs';
import { compactTrip } from './compact-trip.mjs';
import { decisions, metGoal, offered, survived, tripKey } from './metrics.mjs';

const root = 'docs/qa/artifacts/rift-environment';
const read = (path) => readFileSync(path, 'utf8');
const records = (name) =>
  read(join(root, name + '.jsonl'))
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse);
const original = new Map();
for (const row of [...records('patrol-stations'), ...records('r16-first-independent')]) {
  const j = row.trip ?? row;
  if (j.options.route === 'attack') original.set(tripKey(j), j);
}
assert.equal(original.size, 60);
const batch = process.argv[2] === '--capture';
const base = process.env.CAPTURE_DIR;
function capture(pairs) {
  assert(base);
  return pairs.map((pair) => {
    const [ledger, name] = pair.split('/');
    assert(ledger && name);
    const files = new Set(readdirSync(join(base, name)).filter((f) => f.endsWith('-attack.json')));
    const rows = JSON.parse(read(join(base, ledger, 'positions-' + name + '.json'))).map((p) => {
      const key = [p.tag, 'severe', p.seed, 'attack'].join('-');
      const file = key + '.json';
      const positions = createHash('sha256').update(JSON.stringify(p.employment)).digest('hex');
      const trip = files.delete(file)
        ? compactTrip(JSON.parse(read(join(base, name, file))), true)
        : undefined;
      return { key, positions, changed: p.changed, trip };
    });
    assert.equal(files.size, 0);
    return { name, rows };
  });
}

const all = batch ? capture(process.argv.slice(3)) : records('patrol-branches');
assert(all.length);
assert.equal(new Set(all.map((r) => r.name)).size, all.length);
const known = new Map();
const departures = new Set();
for (const { name, rows } of all) {
  assert.equal(rows.length, original.size, name);
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length, name);
  const comparison = [];
  for (const { key, positions, changed, trip } of rows) {
    const control = original.get(key),
      id = name + ' ' + key;
    assert(control, id);
    assert(/^[0-9a-f]{64}$/.test(positions), id);
    assert.equal(new Set(changed).size, changed.length, id);
    assert(
      changed.every((n) => Number.isInteger(n) && n >= 3),
      id,
    );
    const ref = key + ' ' + positions;
    if (!changed.length) {
      assert(!trip, id);
      continue;
    }
    if (!trip) {
      assert.deepEqual(known.get(ref), changed, id + ' missing or inconsistent reused deployment');
      continue;
    }
    // The experimental recipe id stays fixed, but moving a guard always
    // changes the generated identity. Reused layouts aren't new evidence.
    const run = key + ' ' + trip.hash;
    assert.match(trip.hash, /^[a-f0-9]{8}$/, id);
    assert.notEqual(trip.hash, control.hash, id + ' unchanged map');
    assert(!departures.has(run) && !known.has(ref), id + ' repeated attack');
    departures.add(run);
    assert.equal(tripKey(trip), key, id);
    assert.deepEqual(trip.options, control.options, id);
    assert.equal(trip.actual, control.actual, id);
    assert.equal(trip.goal, control.goal, id);
    assert.equal(trip.gradeRules, control.gradeRules, id);
    // The first rendered sample can occur on a different millisecond.
    // Verify its position, kit and health exactly, its weather at its own
    // timestamp, and its contamination against the initial game value below.
    for (const key of ['at', 'hp', 'assim', 'load', 'wear']) {
      assert.deepEqual(trip.start[key], control.start[key], id);
    }
    assert.deepEqual(trip.kit, control.kit, id);
    checkExposure(trip, control.space.climate.weather);
    const unfinished = ['timeout', 'stranded', 'missed-exit'].includes(trip.reason);
    assert(
      unfinished || (trip.saved && trip.returned && ['extract', 'player_died'].includes(trip.reason)),
      id,
    );
    checkTrip(trip, id, unfinished);
    known.set(ref, changed);
    comparison.push([control, trip]);
  }
  const summary = (i) =>
    [offered, decisions, survived, (j) => metGoal(j) && survived(j)]
      .map((f) => comparison.filter((pair) => f(pair[i])).length)
      .join('/');
  console.error(name, 'fresh attacks', comparison.length, summary(0), '→', summary(1));
}
if (!batch) assert.equal(departures.size, 61);
if (batch) for (const row of all) console.log(JSON.stringify(row));
