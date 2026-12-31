/** Build a portable, offline reader from checked evidence. See docs/qa/rift-space-p01.md.
 * The plan is a low-resolution visual aid. Neither the reader nor this command
 * decodes real saves or supplies maps to the game. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { decisions, loss, metGoal, offered, sameDecision, survived } from '../field-routes/metrics.mjs';

const read = (path) => readFileSync(path, 'utf8');
const qa = 'docs/qa/',
  base = qa + 'artifacts/rift-space/',
  target = base + 'index.html';
const check = process.argv.includes('--check');
const routes = ['attack', 'avoid', 'return'];
const source = ['fixed', 'extra', 'holdout'];
const recordKey = (j) => [j.world, j.grade, j.seed ?? j.requested].join('/');
function csv(suffix, size) {
  const [header, ...lines] = read(qa + 'rift-space-' + suffix + '.csv')
    .trim()
    .split(/\r?\n/);
  assert.equal(lines.length, size, suffix);
  const keys = header.split(',');
  return lines.map((line) => {
    const values = line.split(',');
    assert.equal(keys.length, values.length);
    return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
  });
}
function index(list, key = recordKey) {
  const out = new Map(list.map((o) => [key(o), o]));
  assert.equal(out.size, list.length, 'Repeated sample');
  return out;
}
function ledger(file) {
  const records = read(file)
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  assert.equal(records.length, 270);
  return index(records, (r) => recordKey(r) + '/' + r.options.route);
}
function trip(r) {
  return {
    outcome: r.reason,
    home: survived(r),
    both: metGoal(r) && survived(r),
    fights: r.fights.length,
    choices: r.choices.length,
    enough: offered(r),
    decision: decisions(r),
    kills: r.totals.kills,
    loss: loss(r),
    poll: r.end.poll,
    fuel: r.settled,
    duration: r.end.ms - r.start.ms,
  };
}
// A waypoint records the player's state roughly once a second. Keep exact
// event times and positions separate. In particular a search is recorded
// by its resource id and has no exact player coordinates.
function bookmarks(r) {
  const marks = [];
  function add(at, label, position) {
    assert(Number.isFinite(at) && at >= r.start.ms && at <= r.end.ms);
    if (position) assert(position.length === 2 && position.every(Number.isFinite));
    marks.push([at - r.start.ms, label, position ?? null]);
  }
  for (const [i, c] of r.choices.entries()) add(c.last, '观察机会 ' + (i + 1), c.atDecision);
  for (const f of r.fights) add(f.ms, '本轮首次命中');
  if (decisions(r)) add(r.decision.ms, '首战后可决定去留', r.decision.at);
  if (r.return) add(r.return.ms, '转身撤回', r.return.at);
  for (const [ms, e, value] of r.events) {
    if (e === '受伤') add(ms, '受伤 −' + value[0] + '，剩余 ' + value[1], value.slice(2, 4));
    if (e === '取到')
      add(
        ms,
        value === r.goal
          ? '取到争夺目标'
          : value === 'r100-kindling-safe-1'
            ? '取到安全补给'
            : '取到额外物资',
      );
    if (['追击', '脱身', '无通路'].includes(e)) add(ms, e === '追击' ? '遭到追击' : e);
  }
  return marks.sort((a, b) => a[0] - b[0]);
}
const previous = index(csv('r14', 90));
const preparation = index(csv('r15-prepare', 270), (j) => recordKey(j) + '/' + j.route);
const maps = ['r15', 'r15-extra', 'r15-holdout'].flatMap((file, i) =>
  csv(file, i ? 27 : 90).map((j) => ({ ...j, cohort: source[i] })),
);
const sites = index(csv('r15-sites', 288), (j) => recordKey(j) + '/' + j.rule);
const travel = index(csv('r15-travel', 864), (j) => [recordKey(j), j.route, j.way].join('/'));
const earlier = ledger(qa + 'artifacts/keeper-field/grade-runs.jsonl');
const actual = ledger(base + 'r15-runs.jsonl');
const existing = check && read(target);
const data = check
  ? JSON.parse(gunzipSync(Buffer.from(existing.match(/id="evidence">([A-Za-z0-9+/=]+)</)[1], 'base64')))
  : null;
const plans = check ? Object.fromEntries(data.map((j) => [j.id, j.plan])) : JSON.parse(read(process.argv[2]));
assert.equal(Object.keys(plans).length, 144);
assert.equal(index(maps).size, 144);
assert.equal(index(maps, (j) => j.identity).size, 144);
const rows = maps.map((j) => {
  const k = recordKey(j),
    plan = plans[j.identity];
  assert(plan && plan.points.length === 5 && plan.main.length && plan.branch.length, k);
  assert.equal(Buffer.from(plan.terrain, 'base64').length, plan.cols * plan.rows);
  const [before, after] = ['1', '2'].map((rule) => sites.get(k + '/' + rule));
  assert.equal(j.sheltered, after.stock);
  assert.equal(j.rooms, after.rooms);
  assert.deepEqual(plan.bridge.slice(0, 2), [+after.bridge_x, +after.bridge_y]);
  const space = {
    rooms: +j.rooms,
    stock: +j.sheltered,
    priorStock: +before.stock,
    shared: +j.shared_pct,
    gain: +after.gained_posts,
    lost: +after.lost_posts,
    area: +after.gained_m2,
    priorGain: +before.gained_posts,
    first: +j.fog_first_ms,
    attempts: +j.attempt,
    main: +j.main_m,
    branch: +j.branch_m,
  };
  const samples = ['main', 'detour'].map((route) =>
    ['ground', 'over', 'under'].map((way) => {
      const t = travel.get([k, route, way].join('/'));
      assert(t && +t.exposed_ms <= +t.duration_ms && +t.duration_ms > 0);
      const sample = {
        length: +t.length_m,
        time: +t.duration_ms,
        seen: +t.seen,
        exposed: +t.exposed_ms,
        free: +t.view_only_ms,
        search: +t.while_searching_ms,
      };
      if (way === 'ground') assert.equal(sample.length, route === 'main' ? space.main : space.branch, k);
      return sample;
    }),
  );
  const common = {
    id: j.identity,
    world: j.world,
    grade: j.grade,
    seed: +j.seed,
    cohort: j.cohort,
    retry: +j.attempt,
    plan,
    space,
    samples,
  };
  if (j.cohort !== 'fixed') return common;
  const old = previous.get(k);
  const compare = routes.map((route) => {
    const r = actual.get(k + '/' + route),
      p = earlier.get(k + '/' + route);
    assert.equal(r.hash, j.identity, k);
    assert.equal(r.actual, +j.effective_seed, k);
    assert.equal(r.goal, j.cache);
    assert.deepEqual(p.start.at, [+old.spawn_x, +old.spawn_y]);
    assert.deepEqual(r.start.at, [+j.spawn_x, +j.spawn_y]);
    const trace = [[0, ...r.start.at, r.start.hp, r.start.poll]];
    for (const [ms, event, point] of r.events)
      if (event === '位置') {
        trace.push([ms - r.start.ms, ...point.slice(0, 4)]);
      }
    trace.push([r.end.ms - r.start.ms, ...r.end.at, r.end.hp, r.end.poll]);
    assert(
      trace.length > 2 &&
        trace.every((a, i) => a.length === 5 && a.every(Number.isFinite) && a[0] >= (trace[i - 1]?.[0] ?? 0)),
      k,
    );
    const { topMs, belowMs, indoorsMs, metres } = r.space;
    const elapsed = preparation.get(k + '/' + route);
    assert(+elapsed.elapsedMs >= +elapsed.generationMs && +elapsed.generationMs > 0, k);
    const time = [+elapsed.generationMs, +elapsed.elapsedMs];
    return {
      ...trip(r),
      time,
      topMs,
      belowMs,
      indoorsMs,
      metres,
      trace,
      marks: bookmarks(r),
      prior: trip(p),
    };
  });
  return { ...common, compare, paired: sameDecision(actual.get(k + '/attack'), actual.get(k + '/return')) };
});
const template = read('tools/map-workshop/atlas-template.html').replace('<!--ATLAS_READER-->', () =>
  read('tools/map-workshop/atlas-reader.mjs'),
);
const blob = gzipSync(JSON.stringify(rows), { level: 9 }).toString('base64');
const output = template.replace('<!--ATLAS_DATA-->', blob);
assert(output.includes(blob));
if (check) {
  assert.deepEqual(rows, data);
  assert.equal(
    existing.replace(/id="evidence">[A-Za-z0-9+/=]+</, 'id="evidence"><'),
    template.replace('<!--ATLAS_DATA-->', ''),
  );
} else writeFileSync(target, output);
console.log('裂隙图集 · 144 张图、864 次沿线估算、270 趟实战及 270 趟旧版对照已核对。');
