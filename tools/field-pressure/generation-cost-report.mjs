// node tools/field-pressure/generation-cost-report.mjs docs/qa/rift-generation-r15-cost.csv [middle]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [header, ...lines] = readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/);
const columns = header.split(',');
const reference = process.argv[3] ?? 'base';
assert(reference === 'base' || reference === 'middle');
const records = lines.map(line => {
  const fields = line.split(',');
  assert.equal(fields.length, columns.length);
  const row = Object.fromEntries(columns.map((k, i) => [k, fields[i]]));
  if (reference === 'middle') {
    row.baseMs = row.middleMs;
    row.baseCpuMs = row.middleCpuMs;
  }
  for (const key of ['baseMs', 'baseCpuMs', 'currentMs', 'currentCpuMs']) assert(Number(row[key]) > 0);
  return row;
});
assert(records.length > 0);
const sum = (rows, k) => rows.reduce((n, r) => n + Number(r[k]), 0);
function stats(rows, key) {
  const ms = rows.map(row => Number(row[key])).sort((a, b) => a - b);
  const n = rows.length;
  return [(ms[(n-1) >> 1] + ms[n >> 1]) / 2, ms[Math.ceil(n * .9) - 1], ms[n - 1]];
}
function group(label, rows) {
  const a = stats(rows, 'baseMs'), b = stats(rows, 'currentMs');
  const pair = (x, y) => (x/1000).toFixed(3) + ' → ' + (y/1000).toFixed(3);
  const faster = rows.filter(r => Number(r.currentMs) < Number(r.baseMs)).length;
  const totals = pair(sum(rows, 'baseMs'), sum(rows, 'currentMs'));
  const cpu = pair(sum(rows, 'baseCpuMs'), sum(rows, 'currentCpuMs'));
  console.log('| ' + [label, faster + '/' + rows.length, ...a.map((v, i) => pair(v, b[i])), totals, cpu].join(' | ') + ' |');
}
console.log('| 世界和污染档位 | 加快的图数 | 中位数（秒） | P90（秒） | 最大值（秒） | 总计（秒） | 进程 CPU 合计（秒） |');
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
group('全部', records);
const byGroup = Map.groupBy(records, row => row.world + ' / ' + row.grade);
for (const [label, rows] of byGroup) group(label, rows);
