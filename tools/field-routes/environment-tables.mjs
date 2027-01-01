/** Paired deployment, measured shelter and held-out evidence in rift-environment.md.
 * Run after grade-report and district-timings. The fixed runs and the independent
 * series have separate controls. Never pool requests or substitute later runs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firstChases, timeAfterObservation } from './first-chases.mjs';
import { severeSeries } from './severe-series.mjs';
import { stationEvidence, waitMs } from '../map-workshop/arrival-evidence.mjs';
import {
  decisions,
  groupReport,
  metGoal,
  offered,
  percentile,
  round,
  survived,
  tripKey,
} from './metrics.mjs';

const base = new URL('../../docs/qa/', import.meta.url);
const read = (path) => readFileSync(new URL(path, base), 'utf8');
const lines = (path) => read(path).trim().split(/\r?\n/);
const journeys = (name) => lines('artifacts/' + name + '.jsonl').map(JSON.parse);
function csv(name) {
  const [head, ...body] = lines('rift-space-' + name + '.csv');
  const cols = head.split(',');
  return body.map((line) => {
    const cells = line.split(',');
    assert.equal(cells.length, cols.length);
    return Object.fromEntries(cols.map((k, i) => [k, cells[i]]));
  });
}
const series = severeSeries(process.argv);
const independent = !!series;
const prefix = series?.prefix ?? 'r16';
const seriesLabel = series?.replication ? '第二组留样' : series?.archived ? '首组初测' : '首组复测';
const sectionPrefix = series?.replication ? 'replication' : series?.archived ? 'original' : '';
const check = process.argv.includes('--check');
const doc = check ? read('rift-environment.md') : '';
const kinds = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const grades = { low: '低', medium: '中', severe: '重' };
const current = journeys('rift-environment/' + (independent ? prefix : 'r16-runs'));
const timing = csv(prefix + '-prepare');
const attacks = (items) =>
  new Map(
    items.filter((j) => j.grade === 'severe' && j.options.route === 'attack').map((j) => [tripKey(j), j]),
  );
const tables = {};
// Include all requests in this table, even when a rejected layout was
// replaced. This describes the runs, not a causal estimate for same terrain.
function chases(label, attacks) {
  assert.equal(attacks.size, 30);
  const trips = [...attacks.values()].map((j) => ({ j, starts: firstChases(j) }));
  const events = trips.flatMap((t) => t.starts);
  const warned = events.map((e) => e.warningMs).filter(Number.isFinite);
  const missed = trips.filter((t) => t.starts.some((e) => e.warningMs === null));
  return [
    label,
    events.length,
    warned.length,
    events.length - warned.length,
    warned.filter((ms) => ms < 750).length,
    warned.length ? (percentile(warned) / 1000).toFixed(2) : '—',
    missed.length,
    missed.filter((t) => offered(t.j)).length,
  ];
}
// A sensitivity check. Keep the pilot, the observed events and their
// variety unchanged, but ask how much time remains after recognition.
// A group never chasing is bounded by the end of the trip.
function leadTime(label, attacks) {
  const journeys = [...attacks.values()].map((j) => ({ j, left: timeAfterObservation(j) }));
  function remaining(ms) {
    const sample = journeys.map(({ j, left }) => ({ ...j, choices: j.choices.filter((c) => left(c) >= ms) }));
    const counts = Object.keys(kinds).map(
      (world) => sample.filter((j) => j.world === world && offered(j)).length,
    );
    return sample.filter(offered).length + '（' + counts.join(' / ') + '）';
  }
  const available = (ms) =>
    journeys.reduce((n, { j, left }) => n + j.choices.filter((c) => left(c) >= ms).length, 0);
  return [
    label,
    [...attacks.values()].filter(offered).length,
    available(750),
    remaining(400),
    remaining(750),
    remaining(1250),
  ];
}

const list = (items) => items.join(' / ');
const seeds = (items) => [...items].sort((a, b) => a - b).join('、') || '—';
const sum = (xs, f) => xs.reduce((total, a) => total + f(a), 0);
const success = (a) => a.filter((j) => metGoal(j) && survived(j)).length;
assert.equal(current.length, independent ? 90 : 270);
assert.equal(current.length, timing.length);
assert.equal(new Set(current.map(tripKey)).size, current.length);
if (independent) {
  tables.independent = [];
  tables.matched = [];
  const old = attacks(
    journeys(
      'rift-environment/' + (series.replication ? 'r15-replication-attacks' : 'r15-independent-attacks'),
    ),
  );
  const actual = attacks(current);
  tables.approach = [
    ...(series.archived || series.replication
      ? [chases((series.replication ? '第二组' : '首组') + ' · 第 15 版', old)]
      : []),
    chases(seriesLabel, actual),
  ];
  tables.allowance = [
    ...(series.archived || series.replication
      ? [leadTime((series.replication ? '第二组' : '首组') + ' · 第 15 版', old)]
      : []),
    leadTime(seriesLabel, actual),
  ];
  const paired = csv(prefix + '-parity').filter((r) => r.same_layout === '1');
  assert.equal(paired.length, 29);
  for (const [world, label] of Object.entries(kinds)) {
    const sample = paired.filter((r) => r.world === world);
    const [before, now] = [old, actual].map((data, i) =>
      sample.map((p) => {
        const j = data.get([p.world, p.grade, p.seed, 'attack'].join('-'));
        assert.equal(j.hash, i ? p.revision16 : p.revision15);
        return j;
      }),
    );
    const pairs = (fn) => list([before.filter(fn).length, now.filter(fn).length]);
    const changes = (gained) =>
      seeds(
        sample
          .filter((_, i) => offered(before[i]) !== gained && offered(now[i]) === gained)
          .map((p) => +p.seed),
      );
    tables.matched.push([
      label,
      sample.length,
      pairs(offered),
      pairs(decisions),
      pairs(survived),
      list([success(before), success(now)]),
      changes(true),
      changes(false),
    ]);
    const r = groupReport(world, 'severe', current);
    const { attack, avoid, return: early } = r.routes;
    const routes = [attack, avoid, early];
    assert(routes.every((d) => d.n === 10));
    tables.independent.push([
      label,
      r.good,
      list([r.decide, r.leave]),
      list(routes.map((q) => q.success)),
      list([attack.both, avoid.both]),
      seeds(r.short),
      seeds(r.noChoice),
      list(routes.map((q) => seeds(q.failed))),
    ]);
  }
} else {
  const old = attacks(journeys('rift-space/r15-runs'));
  const weather = attacks(journeys('rift-environment/r16-weather-only'));
  const final = attacks(current);
  tables.chases = [chases('第 15 版', old), chases('只加天气', weather), chases('第 16 版', final)];
  tables.headroom = [
    leadTime('固定 · 第 15 版', old),
    leadTime('固定 · 只加天气', weather),
    leadTime('固定 · 第 16 版', final),
  ];
  const parity = csv('r16-parity');
  tables.interventions = [];
  for (const [world, label] of Object.entries(kinds)) {
    const rows = parity.filter((x) => x.world === world && x.grade === 'severe');
    assert.equal(rows.length, 10);
    const stages = [old, weather, final].map((source, n) =>
      rows.map((p) => {
        const trip = source.get([p.world, p.grade, p.seed, 'attack'].join('-'));
        assert.equal(trip.hash, [p.revision15, p.weather_only, p.revision16][n]);
        return trip;
      }),
    );
    const counts = (f) => list(stages.map((js) => js.filter(f).length));
    const flips = (improved) =>
      seeds(
        rows
          .filter((_, i) => offered(stages[1][i]) !== improved && offered(stages[2][i]) === improved)
          .map((r) => +r.seed),
      );
    tables.interventions.push([
      label,
      list([
        rows.filter((r) => +r.changed_teams > 0).length,
        sum(rows, (r) => +r.changed_teams),
        sum(rows, (r) => +r.changed_members),
      ]),
      counts(offered),
      counts(decisions),
      counts(survived),
      list(stages.map(success)),
      flips(true),
      flips(false),
    ]);
  }
  tables.hearingRanges = journeys('rift-environment/r16-hearing').map(({ world, sites }) => [
    kinds[world],
    ...['open', 'deck', 'underpass', 'roof', 'still'].map((zone) => {
      const { min, perceptions } = sites[zone];
      return (100 * min).toFixed(2) + '%（' + perceptions + '）';
    }),
  ]);
  tables.exposure = [];
  for (const [world, label] of Object.entries(kinds)) {
    for (const [grade, g] of Object.entries(grades)) {
      const js = current.filter((j) => j.world === world && j.grade === grade);
      assert.equal(js.length, 30);
      const cs = js.map((j) => j.space.climate);
      const seconds = (key) => round(percentile(cs.map((c) => c[key])) / 1000, 1);
      const sheltered = cs.filter((c) => c.shelteredMs > 0);
      tables.exposure.push([
        label + ' · ' + g,
        seconds('movingMs'),
        seconds('maskedMs'),
        round(percentile(cs.map((c) => c.minHearing)), 1) + '%',
        sheltered.length,
        sheltered.length ? round(percentile(sheltered.map((c) => c.shelteredMs)) / 1000, 1) : '—',
      ]);
    }
  }
}
const duration = (items, key) => {
  const values = items.map((r) => +r[key] / 1000);
  assert(values.every(Number.isFinite));
  return list([percentile(values), percentile(values, 0.9), Math.max(...values)].map((n) => n.toFixed(2)));
};
const costs = (source, label) => [
  label,
  source.length,
  duration(source, 'generationMs'),
  duration(source, 'elapsedMs'),
  source.filter((s) => +s.elapsedMs > 5000).length,
];
if (independent) tables.independentCost = [costs(timing, seriesLabel)];
else {
  // The four runs use identical, previously archived requests. Measure
  // the median within a pair as well as medians of the two populations.
  const plans = csv('r16');
  // Keep the old measurement without progress callbacks on the exact
  // rule-1 maps it measured. Each arm has its own frozen identity.
  function prewarmTable(standby, standbyPlans) {
    assert.equal(standby.length, 72);
    const table = [];
    for (const [build, label] of [
      ['release', '打包'],
      ['dev', '开发'],
    ]) {
      for (const pack of ['0', '1000']) {
        const source = standby.filter((r) => r.bundle === build && r.packingMs === pack);
        assert.equal(source.length, 18);
        const pairs = [];
        const cases = new Set();
        for (let i = 0; i < source.length; i += 2) {
          const pair = source.slice(i, i + 2);
          assert.deepEqual(
            pair.map((r) => r.standby),
            i % 4 ? ['true', 'false'] : ['false', 'true'],
          );
          const [a, b] = pair.sort((x, y) => Number(x.standby === 'true') - Number(y.standby === 'true'));
          assert.equal(a.identity, b.identity);
          for (const r of pair) {
            const plan = standbyPlans.find(
              (p) => p.world === r.world && p.grade === r.grade && p.seed === r.seed,
            );
            assert(plan && plan.identity === r.identity);
            assert.equal(r.seed, r.world === 'cinder-ridge' ? '92' : '156');
            const parts = ['recipe', 'worker', 'compute', 'transfer', 'hydrate'];
            for (const part of [...parts, 'total']) {
              assert(r[part] && Number.isFinite(+r[part]));
              if (part !== 'transfer') assert(+r[part] >= 0);
            }
            assert(+r.compute > 0 && Math.abs(sum(parts, (k) => +r[k]) - +r.total) < 0.31);
          }
          cases.add(a.world + '/' + a.grade);
          pairs.push([a, b]);
        }
        assert.equal(cases.size, 9);
        const med = (f) => percentile(pairs.map(([a, b]) => f(a, b))).toFixed(1);
        const step = (k) => list([med((a) => +a[k]), med((_, b) => +b[k])]);
        table.push([
          label + (pack === '0' ? ' · 立即确认' : ' · 整理 1 秒'),
          step('worker'),
          step('compute'),
          step('total'),
          med((a, b) => +a.total - +b.total),
          pairs.filter(([a, b]) => +b.total < +a.total).length + '/9',
        ]);
      }
    }
    return table;
  }
  tables.earlyStandby = prewarmTable(csv('r16-standby'), csv('r16-first'));
  tables.standby = prewarmTable(csv('r16-current-standby'), plans);
  const arrivals = csv('r16-arrivals');
  const options = csv('r16-seats');
  const key = (p) => [p.world, p.grade, p.seed].join('/');
  const station = (p) => key(p) + '/' + p.station;
  const extension = [...csv('r16-extra'), ...csv('r16-holdout')];
  const independent = csv('r16-independent');
  const replication = csv('r16-replication');
  const groups = [plans, extension, independent, replication],
    maps = groups.flat();
  const parityRows = [
    'r16-parity',
    'r16-extensions-parity',
    'r16-independent-parity',
    'r16-replication-parity',
  ].flatMap(csv);
  const parity = new Map(parityRows.map((r) => [key(r), r]));
  assert.equal(parity.size, 204);
  const travel = csv('r16-travel');
  const legs = new Map(travel.map((r) => [[key(r), r.route, r.way].join('/'), r]));
  assert.equal(legs.size, maps.length * 6);
  assert.equal(legs.size, travel.length);
  tables.crossing = [];
  for (const [route, label] of [
    ['main', '补给短线'],
    ['detour', '深入支路'],
  ]) {
    for (const [way, name] of [
      ['over', '桥面'],
      ['under', '桥下'],
    ]) {
      const differences = maps.map((r) => {
        const segment = (way) => legs.get([key(r), route, way].join('/'));
        const diff = (field) => Number(segment(way)[field]) - Number(segment('ground')[field]);
        const length = diff('length_m'),
          exposed = diff('exposed_ms'),
          heard = diff('heard_ms');
        assert([length, exposed, heard].every(Number.isFinite));
        return { length, exposed, heard };
      });
      const median = (field, unit) => (percentile(differences.map((d) => d[field])) / unit).toFixed(2);
      const count = (f) => differences.filter(f).length;
      tables.crossing.push([
        label + ' · ' + name,
        median('length', 1),
        median('exposed', 1000),
        median('heard', 1000),
        count((d) => d.length <= 0),
        count((d) => d.exposed <= -2000),
        count((d) => d.exposed >= 2000),
        count((d) => d.exposed <= -2000 && d.heard <= 0),
      ]);
    }
  }
  const checked = stationEvidence(maps, arrivals, parity, key, options);
  assert.equal(checked.size, 204);
  const alternative = new Map(options.map((r) => [station(r), r]));
  const improved = (r) => !!alternative.get(station(r))?.next_ms;
  const later = (r) => !!r.next_ms && waitMs(r) >= 2400;
  const absent = (r) => !r.next_ms;
  tables.arrival = [];
  tables.seats = [];
  for (const [label, subset] of [
    ['固定组', plans],
    ['补充与留样', extension],
    ['首组复测', independent],
    ['第二组留样', replication],
    ['合计', maps],
  ]) {
    const ids = new Set(subset.map(key));
    const rows = arrivals.filter((r) => ids.has(key(r)));
    const count = (fn) => rows.filter(fn).length;
    const delay = rows.filter(later);
    const missing = rows.filter(absent);
    const shifted = delay.filter(improved);
    const gained = shifted.map((r) => (+r.next_ms - alternative.get(station(r)).next_ms) / 1000);
    const helped = rows.filter(improved);
    const near = helped.map((r) => alternative.get(station(r)));
    const number = (fn) => new Set(rows.filter(fn).map(key)).size;
    const risk = (part) =>
      list(['exposed_ms', 'heard_ms', 'masked_ms'].map((k) => part.filter((r) => +r[k] > 0).length));
    const corrected = (r) =>
      r.initial_x !== r.x || r.initial_y !== r.y || r.initial_start_ms !== r.start_ms || r.turn_group !== '';
    tables.arrival.push([
      label,
      ids.size,
      rows.length,
      count(corrected),
      risk(rows),
      list([delay.length, missing.length]),
      number((r) => later(r) || absent(r)),
    ]);
    tables.seats.push([
      label,
      delay.length + missing.length,
      shifted.length,
      missing.filter(improved).length,
      number(improved),
      percentile(gained).toFixed(1),
      (percentile(near.map(waitMs)) / 1000).toFixed(1),
      near.filter(later).length,
      near.filter((r, i) => +r.exposed_ms > +helped[i].exposed_ms).length,
      near.filter((r, i) => +r.heard_ms > +helped[i].heard_ms).length,
    ]);
  }
  const prior = csv('r15-prepare');
  tables.preparation = [];
  for (const [grade, label] of Object.entries(grades)) {
    for (const [version, data] of [
      [15, prior],
      [16, timing],
    ]) {
      const rows = data.filter((r) => r.grade === grade);
      assert.equal(rows.length, 90);
      tables.preparation.push(costs(rows, label + ' · 第 ' + version + ' 版'));
    }
  }
  for (const [version, data] of [
    [15, prior],
    [16, timing],
  ])
    tables.preparation.push(costs(data, '合计 · 第 ' + version + ' 版'));
}
for (const [section, rows] of Object.entries(tables)) {
  const body = rows.map((r) => '| ' + r.join(' | ') + ' |').join('\n');
  if (check) assert(doc.includes('\n' + body + '\n'), '验收表与行程不符 ' + section);
  else
    console.log(
      (sectionPrefix ? sectionPrefix + section[0].toUpperCase() + section.slice(1) : section) +
        '\n' +
        body +
        '\n',
    );
}
if (check) console.log('已核对' + (independent ? seriesLabel : '固定组') + '的天气、行程或准备时间表。');
