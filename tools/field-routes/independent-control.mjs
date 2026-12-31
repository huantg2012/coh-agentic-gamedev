/** Replay the previous production build on every held-out attack request.
 * A rejected layout is evidence too. Retain its result, omit it from pairing. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { independentPlans } from './independent.mjs';
import { replicationPlans } from './replication.mjs';
import { severeSeries } from './severe-series.mjs';
import { compactTrip } from './compact-trip.mjs';
import { checkTrip } from './check-trip.mjs';
import { archivedRecipe, checkExposure } from './environment-record.mjs';
import { offered, survived, metGoal, tripKey } from './metrics.mjs';

const { prefix, replication } = severeSeries(process.argv) ?? { prefix: 'r16-independent' };
const plans = (replication ? replicationPlans() : independentPlans()).filter((p) => p.route === 'attack');
if (process.argv.includes('--jobs')) {
  console.log(JSON.stringify(plans));
  process.exit(0);
}
const capture = process.argv.includes('--capture');
const dir = process.env.CAPTURE_DIR;
if (capture) assert(dir, 'Provide the directory containing all 30 original attack records');
const raw = (file) => readFileSync(file, 'utf8').trim();
const read = (name) =>
  raw('docs/qa/artifacts/rift-environment/' + name + '.jsonl')
    .split(/\r?\n/)
    .map(JSON.parse);
const key = (p) => [p.world, p.grade, p.seed, p.route].join('-');
const index = (trips) => {
  assert.equal(trips.length, 30);
  const m = new Map(trips.map((j) => [tripKey(j), j]));
  assert.equal(m.size, trips.length);
  return m;
};
const rows = capture
  ? plans.map((p) => compactTrip(JSON.parse(raw(join(dir, key(p) + '.json'))), true))
  : read(replication ? 'r15-replication-attacks' : 'r15-independent-attacks');
const prior = index(rows);
const current = index(read(prefix).filter((j) => j.options.route === 'attack'));
const [columns, ...data] = raw('docs/qa/rift-space-' + prefix + '-parity.csv').split(/\r?\n/);
const pairs = new Map(
  data.map((line) => {
    const cells = line.split(',');
    const row = Object.fromEntries(columns.split(',').map((col, i) => [col, cells[i]]));
    return [key({ ...row, route: 'attack' }), row];
  }),
);
assert.equal(data.length, 30);
assert.equal(pairs.size, 30);
const skipped = [],
  comparable = [];
for (const p of plans) {
  const id = key(p),
    before = prior.get(id),
    now = current.get(id),
    pair = pairs.get(id);
  assert(before && now && pair && ['0', '1'].includes(pair.same_layout), id);
  for (const [revision, j] of [
    [15, before],
    [16, now],
  ]) {
    assert.deepEqual(j.options, p, id);
    assert.equal(j.hash, pair['revision' + revision], id);
    assert.equal(j.space.revision, revision, id);
    const sky = j.space.climate?.weather;
    const recipe = archivedRecipe(j.world, j.requested, j.grade, revision, sky, j.space.climate?.watchRule);
    assert.equal(checkpointChecksum(recipe), j.space.recipe, id);
    if (revision === 16) checkExposure(j, sky);
    else assert.equal(sky, undefined, id);
    const unfinished = ['timeout', 'stranded', 'missed-exit'].includes(j.reason);
    assert(unfinished || (j.saved && j.returned && ['extract', 'player_died'].includes(j.reason)), id);
    checkTrip(j, id, unfinished);
  }
  assert.equal(before.gradeRules, now.gradeRules, id);
  assert.deepEqual(before.kit, now.kit, id);
  if (pair.same_layout === '0') {
    skipped.push(id);
    continue;
  }
  assert.equal(before.actual, now.actual, id);
  assert.equal(before.goal, now.goal, id);
  assert.deepEqual(before.start.at, now.start.at, id);
  for (const k of ['archetype', 'rooms', 'decks']) assert.equal(before.space[k], now.space[k], id);
  comparable.push(id);
}
assert.deepEqual(skipped, [
  replication ? 'cinder-ridge-severe-616303327-attack' : 'crystal-fibre-severe-2435346600-attack',
]);
assert.equal(comparable.length + skipped.length, 30);
if (capture) console.log(rows.map((j) => JSON.stringify(j)).join('\n'));
else {
  const total = (ledger) =>
    [offered, survived, (j) => survived(j) && metGoal(j)]
      .map((test) => comparable.filter((id) => test(ledger.get(id))).length)
      .join('/');
  console.log(
    replication ? '第二组留样' : '第一组请求',
    '保留全部 30 趟旧版进攻。' + comparable.length + ' 组同图的观察达标/撤离/带回两处目标',
    total(prior),
    '→',
    total(current),
    skipped.length ? '另列 ' + skipped.join('、') : '全部同图',
  );
}
