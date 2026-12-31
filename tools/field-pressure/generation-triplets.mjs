/** Report complete, balanced fixed-set comparisons from generation-cost.mjs.
 * One record per request. Pairwise gains must use the same chronological run.
 * node tools/field-pressure/generation-triplets.mjs docs/qa/rift-generation-r16-layout.csv */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rows = (path) => {
  const [first, ...rest] = readFileSync(path, 'utf8').trim().split(/\r?\n/);
  const names = first.split(',');
  assert.equal(new Set(names).size, names.length);
  return rest.map((line) => {
    const cells = line.split(',');
    assert.equal(cells.length, names.length);
    return Object.fromEntries(names.map((key, i) => [key, cells[i]]));
  });
};
const key = (r) => [r.world, r.grade, r.seed].join('/');
const expected = rows(new URL('../../docs/qa/rift-space-r15-prepare.csv', import.meta.url))
  .filter((r) => r.route === 'attack')
  .map(key);
const sample = rows(process.argv[2]);
const versions = ['base', 'middle', 'current'];
assert.equal(sample.length, 90);
assert.deepEqual(sample.map(key), expected);
assert.equal(new Set(sample.map((r) => r.revision)).size, 1);
for (const r of sample) {
  assert.match(r.identity, /^[a-f0-9]{8}$/);
  assert.match(r.wireSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(r.order.split('>').sort(), versions.toSorted());
  for (const v of versions) {
    for (const field of ['Ms', 'CpuMs']) {
      const time = Number(r[v + field]);
      assert(Number.isFinite(time) && time > 0);
      r[v + field] = time;
    }
  }
}
const orders = Map.groupBy(sample, (r) => r.order);
assert.equal(orders.size, 6);
for (const cases of orders.values()) assert.equal(cases.length, 15);
const byGroup = Map.groupBy(sample, (r) => r.world + '/' + r.grade);
const precedes = (a, b) => (r) => r.order.indexOf(a) < r.order.indexOf(b);
for (const cases of byGroup.values()) {
  assert.equal(cases.length, 10);
  for (const [a, b] of [
    ['base', 'middle'],
    ['base', 'current'],
    ['middle', 'current'],
  ])
    assert.equal(cases.filter(precedes(a, b)).length, 5);
}
const grades = { low: '低污染', medium: '中污染', severe: '重污染' };
const worlds = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const sum = (numbers) => numbers.reduce((acc, x) => acc + x, 0);
const timeline = (cases, v) => {
  const times = cases.map((r) => r[v + 'Ms']).sort((a, b) => a - b);
  const n = times.length;
  return [
    (times[(n - 1) >> 1] + times[n >> 1]) / 2,
    times[Math.ceil(0.9 * n) - 1],
    times.at(-1),
    sum(times),
    sum(cases.map((r) => r[v + 'CpuMs'])),
  ];
};
const title = () => {
  console.log(
    '| 范围 | 第二版快于第一版 / 第三版快于第二版 / 第三版快于第一版 | 中位数 | P90 | 最大值 | 合计 | 进程 CPU 合计 |',
  );
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
};
function group(label, cases) {
  const count = (a, b) => cases.filter((r) => r[b + 'Ms'] < r[a + 'Ms']).length;
  const wins = [count('base', 'middle'), count('middle', 'current'), count('base', 'current')].join(' / ');
  const fields = versions.map((v) => timeline(cases, v));
  const cells = fields[0].map((_, i) => fields.map((f) => (f[i] / 1000).toFixed(3)).join(' → '));
  console.log('| ' + [label + ' ' + cases.length + ' 张', wins, ...cells].join(' | ') + ' |');
}
title();
group('全部', sample);
for (const [grade, label] of Object.entries(grades))
  group(
    label,
    sample.filter((r) => r.grade === grade),
  );
console.log();
title();
for (const cases of byGroup.values()) group(worlds[cases[0].world] + ' · ' + grades[cases[0].grade], cases);
console.log();
console.log('| 两版比较 | 基线先跑的墙钟变化 | 基线后跑的墙钟变化 | 全部时间变化 | 进程 CPU 时间变化 |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for (const [a, b, name] of [
  ['base', 'middle', '第一版 → 第二版'],
  ['middle', 'current', '第二版 → 第三版'],
  ['base', 'current', '第一版 → 第三版'],
]) {
  const ratio = (cases, field = 'Ms') => {
    const total = (v) => sum(cases.map((r) => r[v + field]));
    return ((total(b) / total(a) - 1) * 100).toFixed(2) + '%';
  };
  const changes = [
    ratio(sample.filter(precedes(a, b))),
    ratio(sample.filter(precedes(b, a))),
    ratio(sample),
    ratio(sample, 'CpuMs'),
  ];
  console.log('| ' + [name, ...changes].join(' | ') + ' |');
}
