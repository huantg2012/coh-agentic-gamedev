// From the project root: node tools/field-routes/cache-contact.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { metGoal, offered, percentile, survived, tripKey } from './metrics.mjs';
import { timeAfterObservation } from './first-chases.mjs';

const file = (name) => 'docs/qa/artifacts/rift-environment/r16-' + name + '.jsonl';
// Only the two development cohorts, in their registered order.
const repeatPrefix = (count) =>
  readFileSync(file('attack-repeat'), 'utf8').split(/\r?\n/, count).map(JSON.parse);
const cohorts = ['runs', 'independent'].map((name) => {
  const rows = readFileSync(file(name), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse)
    .filter((r) => r.grade === 'severe');
  assert.equal(rows.length, 90);
  assert.equal(new Set(rows.map(tripKey)).size, 90);
  return rows;
});
function select(route) {
  return cohorts.flatMap((rows) => {
    const selected = rows.filter((r) => r.options.route === route);
    assert.equal(selected.length, 30);
    return selected;
  });
}
const base = select('attack');
assert.equal(new Set(base.map(tripKey)).size, 60);
const repeat = new Map(repeatPrefix(60).map((r) => [tripKey(r), r]));
assert.equal(repeat.size, 60);
const avoids = new Map(select('avoid').map((r) => [r.hash, r]));
assert.equal(avoids.size, 60);

function paired(r, other, route) {
  assert(other, tripKey(r));
  for (const k of ['world', 'grade', 'requested', 'actual', 'hash', 'goal', 'kit'])
    assert.deepEqual(other[k], r[k], tripKey(r) + ' ' + k);
  assert.deepEqual(other.options, { ...r.options, route });
  assert.equal(other.space.recipe, r.space.recipe);
  return other;
}

function summarize(r) {
  assert.equal(r.space.revision, 16);
  assert.equal(r.space.climate.watchRule, 2);
  const left = timeAfterObservation(r);
  const spare = r.choices.filter((c) => left(c) >= 750);
  const cache = r.choices.find((c) => c.g === 1);
  if (cache) assert(cache.duty === 'cache' && cache.form === 'abreast');
  assert.equal(r.goal, 'r100-kindling-contested-1');
  const taken = r.collected.includes(r.goal);
  const both = survived(r) && taken && r.collected.includes('r100-contaminant-contested-1');
  const arrivals = r.arrivals.filter(([, , g]) => g === 1);
  assert(arrivals.length <= 2 && new Set(arrivals.map(([, id]) => id)).size === arrivals.length);
  assert(arrivals.every(([, , , distance]) => Number.isFinite(distance) && distance <= 82));
  const gap = arrivals.length === 2 ? arrivals[1][0] - arrivals[0][0] : undefined;
  assert(gap === undefined || gap >= 0);
  const start = r.events.find(([, kind, value]) => kind === '阶段' && value === 'cache')?.[0];
  assert(Number.isFinite(start));
  const end =
    r.events.find(([ms, kind]) => ms > start && (kind === '阶段' || kind === '取到'))?.[0] ?? r.end.ms;
  const hurt = r.events.some(
    ([ms, kind, data]) => ms >= start && ms <= end && kind === '受伤' && data[0] > 15,
  );
  return {
    fuel: survived(r) && metGoal(r),
    both,
    taken,
    hurt,
    gap,
    offered: offered(r),
    ready: offered({ ...r, choices: spare }),
    seen: !!cache,
    short: !!cache && left(cache) < 750,
    enough: !!cache && left(cache) >= 750,
    shortReturn: r.choices.some((c) => c.g === 2 && left(c) < 750),
    missing: cache && left(cache) < 750 ? left(cache) : undefined,
  };
}
const attack = base.map(summarize);
const replay = base.map((r) => summarize(paired(r, repeat.get(tripKey(r)), 'attack')));
const avoid = base.map((r) => summarize(paired(r, avoids.get(r.hash), 'avoid')));
const count = (list, fn) => list.filter(fn).length;
const median = (list, key) => percentile(list.map((v) => v[key])) ?? '—';
const missed = (v) => v.both && v.offered && !v.ready;
const blocks = [];
function table(columns, rows) {
  const line = (cells) => '| ' + cells.join(' | ') + ' |';
  const header = columns.split(' ');
  blocks.push([header, header.map(() => '---'), ...rows].map(line).join('\n'));
}
const series = [
  ['进攻首跑', attack],
  ['进攻复跑', replay],
  ['避战首跑', avoid],
];
table(
  '路线 趟数 观察达标 余量达标 带回两处薪柴 带回两件争夺物 争夺物兼观察 争夺物兼余量',
  series.map(([label, rows]) => [
    label,
    rows.length,
    count(rows, (v) => v.offered),
    count(rows, (v) => v.ready),
    count(rows, (v) => v.fuel),
    count(rows, (v) => v.both),
    count(rows, (v) => v.both && v.offered),
    count(rows, (v) => v.both && v.ready),
  ]),
);
table(
  '路线 看清薪柴岗 余量不足 余量不足时的中位数（毫秒） 带回两件争夺物且观察达标但余量不足 其中薪柴岗不足 其中返程岗不足',
  series.map(([label, rows]) => {
    const lost = rows.filter(missed);
    return [
      label,
      count(rows, (v) => v.seen),
      count(rows, (v) => v.short),
      median(rows, 'missing'),
      lost.length,
      count(lost, (v) => v.short),
      count(lost, (v) => v.shortReturn),
    ];
  }),
);
const stable = attack.filter((v, i) => v.short && replay[i].short).length;
const short = attack.filter((v) => missed(v) && v.short).length;
const alternate = attack.filter((v, i) => missed(v) && v.short && avoid[i].enough).length;
blocks.push(
  '首跑与复跑均在薪柴岗余量不足的有 ' +
    stable +
    ' 张。首跑已带回两件争夺物且观察达标、但余量不足并涉及薪柴岗的 ' +
    short +
    ' 张中，同图避战有 ' +
    alternate +
    ' 张在该岗留足时间。两岗可能同时不足。',
);
table(
  '路线 争夺薪柴 趟数 两人均曾接近 首次接近间隔中位数（毫秒） 薪柴阶段单次失血超过15点的趟数',
  series.flatMap(([label, rows]) =>
    [false, true].map((taken) => {
      const part = rows.filter((v) => v.taken === taken);
      return [
        label,
        taken ? '取到' : '未取到',
        part.length,
        count(part, (v) => v.gap !== undefined),
        median(part, 'gap'),
        count(part, (v) => v.hurt),
      ];
    }),
  ),
);

if (process.argv.includes('--check')) {
  const report = readFileSync('docs/qa/rift-cache-contact.md', 'utf8');
  assert.equal(blocks.length, 4);
  for (const b of blocks) assert(report.includes(b), b);
  console.log('已复核双人岗的 60 张图、180 趟行程及三张对照表。');
} else console.log(blocks.join('\n\n'));
