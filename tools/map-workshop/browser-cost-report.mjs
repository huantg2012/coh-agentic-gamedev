/** Recompute the paired timing tables and check all trial IDs against the
 * two archived map manifests, including the identity after restoring R15. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { percentile } from '../field-routes/metrics.mjs';

const base = new URL('../../docs/qa/', import.meta.url);
const csv = (file) => {
  const [head, ...rows] = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const names = head.split(',');
  return rows.map((line) => {
    const values = line.split(',');
    assert.equal(values.length, names.length);
    return Object.fromEntries(names.map((key, i) => [key, values[i]]));
  });
};
const key = (r) => [r.world, r.grade, r.seed].join('/');
const manifest = (v) => new Map(csv(new URL('rift-space-r' + v + '.csv', base)).map((r) => [key(r), r]));
const prior = manifest(15);
const current = manifest(16);
const crossing = process.argv.includes('--exit');
if (crossing) {
  const severe = manifest('16-exit-fixed');
  assert.equal(severe.size, 30);
  for (const [k, map] of severe) {
    assert.equal(map.rule2_identity, current.get(k).identity);
    assert.equal(map.watch_rule, '3');
    current.set(k, map);
  }
}
const check = process.argv.includes('--check');
const source = process.argv.slice(2).find((s) => !s.startsWith('--'));
const name = 'rift-generation-r16' + (crossing ? '-exit' : '') + '-browser';
const rows = csv(check || !source ? new URL(name + '.csv', base) : source);
const sum = (values) => values.reduce((a, b) => a + b, 0);
const stages = ['terrainMs', 'masterMs', 'deploymentMs', 'routesMs', 'surfaceMs', 'identityMs'];
const count = (list, p) => list.filter(p).length;
const groups = new Map();
for (const r of rows) {
  const k = key(r);
  const release = r.arm === 'current';
  const ref = (release ? current : prior).get(k);
  assert.equal(r.revision, release ? '16' : '15', k);
  for (const field of ['attempt', 'signature', 'identity', 'effectiveSeed'])
    assert.equal(r[field], ref[field === 'effectiveSeed' ? 'effective_seed' : field], k + ' ' + field);
  for (const field of [
    'workerMs',
    'recipeMs',
    'computeMs',
    'hydrateMs',
    'totalMs',
    'load1m',
    'attempt',
    'validationMs',
    ...stages,
    'discardMs',
    'finalLandMs',
    'lastRollMs',
    'terrainCount',
  ]) {
    if (
      !release &&
      ['validationMs', ...stages, 'discardMs', 'finalLandMs', 'lastRollMs', 'terrainCount'].includes(field)
    ) {
      assert.equal(r[field], '');
      continue;
    }
    assert(r[field] !== '' && Number.isFinite(+r[field]) && +r[field] >= 0, k + ' ' + field);
    r[field] = +r[field];
  }
  assert(r.computeMs > 0 && r.totalMs + 1 >= r.recipeMs + r.computeMs + r.hydrateMs);
  if (release) {
    assert(Number.isInteger(r.terrainCount) && r.terrainCount >= 1 && r.terrainCount <= r.attempt + 1);
    assert(Math.abs(sum(stages.map((s) => r[s])) + r.validationMs - r.computeMs) < 0.1, k);
    assert(Math.abs(r.discardMs + r.finalLandMs + r.validationMs - r.computeMs) < 0.1, k);
    assert((r.terrainCount === 1) === (r.discardMs === 0));
    assert(r.lastRollMs > 0 && r.lastRollMs <= r.finalLandMs + 0.1);
  }
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(r);
}
const orders = new Map();
const maps = [...groups.values()].map((list) => {
  const order = list.map((r) => r.arm).join('>');
  assert(list.every((r) => r.order === order));
  orders.set(order, (orders.get(order) ?? 0) + 1);
  assert.deepEqual(list.map((r) => r.arm).sort(), ['baseline', 'current', 'replay']);
  return Object.fromEntries(list.map((r) => [r.arm, r]));
});
assert.equal(maps.length, 90);
assert.deepEqual([...orders.values()], [15, 15, 15, 15, 15, 15]);
const arms = ['baseline', 'replay', 'current'];
const worldNames = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const grades = { low: '低', medium: '中', severe: '重' };
const byGrade = Object.entries(grades).map(([k, label]) => [
  label,
  maps.filter((m) => m.current.grade === k),
]);
const summary = [['全部', maps], ...byGrade];
const detail = [];
for (const [grade, label] of Object.entries(grades)) {
  for (const [world, name] of Object.entries(worldNames)) {
    const group = maps.filter((m) => m.current.grade === grade && m.current.world === world);
    assert.equal(group.length, 10);
    for (const [i, a] of arms.entries())
      for (const b of arms.slice(i + 1)) {
        assert.equal(
          count(group, (m) => m.current.order.indexOf(a) < m.current.order.indexOf(b)),
          5,
        );
      }
    detail.push([name + ' · ' + label, group]);
  }
}
const seconds = (n) => (n / 1000).toFixed(3);
const series = (list, key, q = 0.5) =>
  arms
    .map((a) =>
      seconds(
        percentile(
          list.map((m) => m[a][key]),
          q,
        ),
      ),
    )
    .join(' / ');
const report = {};
report.release = summary.map(([label, g]) => [
  label,
  series(g, 'computeMs'),
  series(g, 'computeMs', 0.9),
  series(g, 'totalMs'),
  series(g, 'totalMs', 0.9),
  series(g, 'totalMs', 1),
  arms.map((a) => count(g, (m) => m[a].totalMs > 5000)).join(' / '),
]);
report.savings = [...summary, ...detail].map(([label, g]) => {
  const total = (a) => sum(g.map((m) => m[a].computeMs));
  const change = (a, b) => ((total(b) / total(a) - 1) * 100).toFixed(1) + '%';
  return [
    label,
    arms.map((a) => seconds(total(a))).join(' / '),
    change('baseline', 'replay'),
    change('replay', 'current'),
    change('baseline', 'current'),
    count(g, (m) => m.current.totalMs < m.baseline.totalMs) + ' / ' + g.length,
    seconds(percentile(g.map((m) => m.baseline.totalMs - m.current.totalMs))),
  ];
});
report.retries = summary.map(([label, g]) => {
  const spent = (field) => sum(g.map((m) => m.current[field]));
  const share = (field) => ((100 * spent(field)) / spent('computeMs')).toFixed(1) + '%';
  return [
    label,
    seconds(spent('computeMs')),
    share('terrainMs'),
    share('masterMs'),
    share('deploymentMs'),
    share('routesMs'),
    share('surfaceMs'),
    count(g, (m) => m.current.terrainCount > 1),
    share('discardMs'),
    seconds(spent('finalLandMs') - spent('lastRollMs')),
  ];
});
report.longest = [...maps]
  .sort((a, b) => b.current.totalMs - a.current.totalMs)
  .slice(0, 5)
  .map(({ current: r, baseline: b, replay: p }) => [
    worldNames[r.world] + ' · ' + grades[r.grade],
    r.seed,
    [b, p, r].map((v) => seconds(v.totalMs)).join(' / '),
    r.terrainCount,
    r.attempt + 1 - r.terrainCount,
    seconds(r.discardMs),
    seconds(r.finalLandMs),
    seconds(r.lastRollMs),
  ]);
const doc = check ? readFileSync(new URL(name + '.md', base), 'utf8') : '';
for (const [section, lines] of Object.entries(report)) {
  const body = lines.map((r) => '| ' + r.join(' | ') + ' |').join('\n');
  if (check) assert(doc.includes('\n' + body + '\n'), section);
  else console.log(section + '\n' + body + '\n');
}
if (check) console.log('打包浏览器九十组三版工作线程、签名、顺序、分段和耗时表均一致。');
