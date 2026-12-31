/** Capture only preparation measurements from RIFT_TRACE logs. Keep browser
 * wall time, render time and worker computation separate. See README.md.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { stats } from './metrics.mjs';
import { severeSeries } from './severe-series.mjs';
const root = new URL('../../docs/qa/', import.meta.url);
const keys = ['generationMs', 'elapsedMs', 'hydrateMs', 'verifyMs', 'cacheMs'];
const runs = new Map();
const environment = process.argv.includes('--environment');
const independent = severeSeries(process.argv.slice(2));
assert(!independent || environment);
const args = process.argv.slice(2).filter((a) => a !== '--environment' && a !== independent?.flag);
assert(!independent?.archived || !args.length, 'The original independent series is read-only');
const prefix = independent?.prefix ?? (environment ? 'r16' : 'r15');
const raw = independent ? prefix + '.jsonl' : prefix + '-runs.jsonl';
const header = ['world', 'grade', 'seed', 'route', ...keys].join(',');
const read = (path) => readFileSync(path, 'utf8').trim().split(/\r?\n/);
function record(key, numbers) {
  assert(!runs.has(key), 'Duplicate preparation: ' + key);
  assert(numbers.length === keys.length && numbers.every((x) => Number.isFinite(x) && x >= 0), key);
  assert(numbers[1] >= numbers[0] && numbers[0] > 0, key);
  runs.set(key, numbers);
}
if (args.length) {
  for (const path of args) {
    let key, metrics;
    for (const line of read(path)) {
      if (line.startsWith('start ')) {
        assert(!key, 'Incomplete log for ' + key);
        key = basename(line.slice(6));
        metrics = undefined;
      } else if (line === 'preparation ms {') {
        assert(key && !metrics, 'Unpaired measurement');
        metrics = {};
      } else if (metrics) {
        if (line === '}') {
          record(
            key,
            keys.map((k) => Math.round(metrics[k] * 10) / 10),
          );
          key = metrics = undefined;
        } else {
          const m = line.match(/^\s+(\w+): ([\d.]+),?$/);
          assert(m, line);
          metrics[m[1]] = Number(m[2]);
        }
      }
    }
    assert(!key, 'Incomplete log for ' + key);
  }
} else {
  const [labels, ...records] = read(new URL('rift-space-' + prefix + '-prepare.csv', root));
  assert.equal(labels, header);
  for (const line of records) {
    const cells = line.split(',');
    record(cells.slice(0, 4).join('-'), cells.slice(4).map(Number));
  }
}
const source =
  args.length && process.env.CAPTURE_DIR
    ? join(process.env.CAPTURE_DIR, raw)
    : new URL((environment ? 'artifacts/rift-environment/' : 'artifacts/rift-space/') + raw, root);
const trips = read(source).map((s) => JSON.parse(s));
assert.equal(trips.length, independent ? 90 : 270);
assert.equal(
  new Set(trips.map((t) => [t.world, t.grade, t.requested, t.options.route].join('-'))).size,
  trips.length,
);
assert.equal(runs.size, trips.length);
if (args.length) console.log(header);
for (const trip of trips) {
  const cells = [trip.world, trip.grade, trip.requested, trip.options.route];
  const key = cells.join('-');
  const n = runs.get(key);
  assert(n && n[1] <= trip.wall[0] + 1, key);
  if (args.length) console.log([...cells, ...n].join(','));
}
if (!args.length) {
  for (const [i, k] of keys.entries()) {
    const ordered = [...runs].sort((a, b) => b[1][i] - a[1][i]);
    const [slowest, n] = ordered[0];
    console.log(k, stats(ordered.map(([, v]) => v[i])), 'max', n[i], slowest);
  }
}
