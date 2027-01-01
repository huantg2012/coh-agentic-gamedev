/** Third deployment. Use the common district manifest for low and medium.
 * The experimental browser pairs never substitute for the shipped timings. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const folder = new URL('../../docs/qa/', import.meta.url);
const file = (name) => fileURLToPath(new URL(name, folder));
const read = (name) => readFileSync(file(name), 'utf8');
const csv = (name) => {
  const [title, ...lines] = read(name + '.csv')
    .trim()
    .split(/\r?\n/);
  const keys = title.split(',');
  return lines.map((line) => {
    const cells = line.split(',');
    assert.equal(cells.length, keys.length);
    return Object.fromEntries(keys.map((k, i) => [k, cells[i]]));
  });
};
const key = (r) => [r.world, r.grade, r.seed].join('/');
const manifest = new Map(csv('rift-space-r16').map((r) => [key(r), r]));
for (const row of csv('rift-space-r16-exit-fixed')) {
  assert.equal(row.rule2_identity, manifest.get(key(row)).identity);
  assert.equal(row.watch_rule, '3');
  manifest.set(key(row), row);
}
assert.equal(manifest.size, 90);
function check(r, pair) {
  const m = manifest.get(key(r));
  assert(m && m.identity === r.identity, key(r));
  assert.equal(m.attempt, pair ? r.attempt : r.retries);
  assert.equal(m.effective_seed, r.effectiveSeed);
  if (pair) assert.equal(m.signature, r.signature);
  else assert.equal(r.revision, '16');
  assert.match(pair ? r.digest : r.wireSha256, /^[\da-f]{64}$/);
}
const byMap = new Map();
const pairs = csv('rift-generation-r16-terrain-pair');
assert.equal(pairs.length, 120);
for (const r of pairs) {
  assert.equal(r.grade, 'severe');
  check(r, true);
  assert(Number(r.totalMs) > Number(r.computeMs) && Number(r.computeMs) > 0);
  assert.equal(r.cores, '14');
  for (const k of ['launched', 'used', 'transferred', 'failed']) {
    assert.match(r[k], /^\d+$/);
    if (r.arm === 'solo') assert.equal(r[k], '0');
  }
  assert(Number(r.used) + Number(r.failed) <= Number(r.launched));
  assert(Number(r.transferred) <= Number(r.used));
  const map = byMap.get(key(r)) ?? [];
  map.push(r);
  byMap.set(key(r), map);
}
assert.equal(byMap.size, 30);
for (const map of byMap.values()) {
  assert.equal(map.length, 4);
  assert.equal(new Set(map.map((r) => r.digest)).size, 1);
  for (const start of [0, 2]) {
    const first = map[start],
      second = map[start + 1];
    assert.equal(first.order, second.order);
    assert.equal(first.order, first.arm + '>' + second.arm);
    assert.deepEqual([first.arm, second.arm].sort(), ['pair', 'solo']);
    assert.equal(first.run, String(start / 2 + 1));
    assert.equal(first.run, second.run);
  }
  assert.notEqual(map[0].order, map[2].order);
}
const stats = (values) => {
  const times = values.slice().sort((a, b) => a - b);
  assert.equal(times.length, 30);
  return [(times[14] + times[15]) / 2, times[26], times[29], times.reduce((a, b) => a + b, 0)];
};
const table = [1, 2]
  .map((n) => {
    const trials = pairs.filter((r) => Number(r.run) === n);
    const series = (arm) =>
      Array.from(byMap.values(), (map) =>
        Number(map.find((r) => Number(r.run) === n && r.arm === arm).totalMs),
      );
    const a = series('solo'),
      b = series('pair'),
      base = stats(a),
      newer = stats(b);
    const sum = (k) => trials.reduce((v, r) => v + Number(r[k]), 0);
    const fmt = (v) => (v / 1000).toFixed(3);
    const values = [
      n,
      a.filter((ms, i) => b[i] < ms).length + '/30',
      ...base.map((v, i) => fmt(v) + ' → ' + fmt(newer[i])),
      ...['launched', 'used', 'transferred', 'failed'].map(sum),
    ];
    return '| ' + values.join(' | ') + ' |';
  })
  .join('\n');
const checkDoc = process.argv.includes('--check');
function output(id, body) {
  if (checkDoc) assert(read('rift-generation-r16-exit-cost.md').includes('\n' + body + '\n'), id);
  else console.log(id + '\n' + body + '\n');
}
output('pairs', table);
if (!process.argv.includes('--pairs')) {
  const path = 'rift-generation-r16-exit-cost';
  const rows = csv(path);
  assert.equal(rows.length, 90);
  assert.equal(new Set(rows.map(key)).size, 90);
  for (const [i, row] of rows.entries()) {
    check(row, false);
    assert.equal(row.first, i % 2 ? 'current' : 'base');
  }
  const report = fileURLToPath(new URL('generation-cost-report.mjs', import.meta.url));
  const body = execFileSync(process.execPath, [report, file(path + '.csv')], { encoding: 'utf8' }).trim();
  const labels = {
    'crystal-fibre': '晶化林床',
    'cinder-ridge': '余烬脊',
    'ruptured-film': '破膜盆地',
    low: '低污染',
    medium: '中污染',
    severe: '重污染',
  };
  output(
    'changes',
    body.replace(
      /(crystal-fibre|cinder-ridge|ruptured-film) \/ (low|medium|severe)/g,
      (_, world, grade) => labels[world] + ' · ' + labels[grade],
    ),
  );
}
