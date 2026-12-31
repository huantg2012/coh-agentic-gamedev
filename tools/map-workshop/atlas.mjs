/** Build a portable, offline reader from checked evidence. See docs/qa/rift-space-p01.md.
 * The plan is a low-resolution visual aid. Neither the reader nor this command
 * decodes real saves or supplies maps to the game. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { decisions, loss, metGoal, offered, sameDecision, survived } from '../field-routes/metrics.mjs';

const read = (path) => readFileSync(path, 'utf8');
const environment = process.argv.includes('--environment');
const rev = environment ? 'r16' : 'r15';
const qa = 'docs/qa/',
  base = qa + 'artifacts/' + (environment ? 'rift-environment/' : 'rift-space/'),
  target = base + 'index.html';
const check = process.argv.includes('--check');
const reread = check || process.argv.includes('--refresh-reader');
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
  for (const [i, c] of r.choices.entries()) {
    const more = environment ? ' · 第 ' + (c.g + 1) + ' 组 · ' + (c.lead / 1000).toFixed(1) + ' 秒' : '';
    add(c.last, '观察机会 ' + (i + 1) + more, c.atDecision);
  }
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
const previous = index(csv(environment ? 'r15' : 'r14', 90));
const preparation = index(csv(rev + '-prepare', 270), (j) => recordKey(j) + '/' + j.route);
const maps = [rev, rev + '-extra', rev + '-holdout'].flatMap((file, i) =>
  csv(file, i ? 27 : 90).map((j) => ({ ...j, cohort: source[i] })),
);
const sites = index(csv(rev + '-sites', 288), (j) => recordKey(j) + '/' + j.rule);
const travel = index(csv(rev + '-travel', 864), (j) => [recordKey(j), j.route, j.way].join('/'));
const earlier = ledger(
  qa + (environment ? 'artifacts/rift-space/r15-runs.jsonl' : 'artifacts/keeper-field/grade-runs.jsonl'),
);
const actual = ledger(base + rev + '-runs.jsonl');
const existing = reread && read(target);
const data = reread
  ? JSON.parse(gunzipSync(Buffer.from(existing.match(/id="evidence">([A-Za-z0-9+/=]+)</)[1], 'base64')))
  : null;
const plans = reread
  ? Object.fromEntries(data.map((j) => [j.id, j.plan]))
  : JSON.parse(read(process.argv.slice(2).find((s) => !s.startsWith('--'))));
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
        ...(environment
          ? { heard: +t.heard_ms, masked: +t.masked_ms, forward: +t.forward_groups, ahead: +t.ahead_groups }
          : {}),
      };
      if (environment)
        assert(sample.ahead >= 0 && sample.forward >= sample.ahead && sample.forward <= sample.seen);
      if (environment)
        assert(sample.heard >= 0 && sample.masked >= 0 && sample.heard + sample.masked <= sample.time + 1);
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
    ...(environment
      ? {
          weather: {
            sky: j.sky,
            period: +j.period,
            swing: +j.swing,
            intensity: +j.intensity,
            phase: +j.phase,
            mask: +j.mask,
          },
        }
      : {}),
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
    const trace = [[0, ...r.start.at, r.start.hp, r.start.poll, ...(environment ? r.start.front : [])]];
    for (const [ms, event, point] of r.events)
      if (event === '位置') {
        trace.push([ms - r.start.ms, ...point.slice(0, 4), ...(environment ? point.slice(6) : [])]);
      }
    trace.push([
      r.end.ms - r.start.ms,
      ...r.end.at,
      r.end.hp,
      r.end.poll,
      ...(environment ? r.end.front : []),
    ]);
    assert(
      trace.length > 2 &&
        trace.every(
          (a, i) =>
            a.length === (environment ? 8 : 5) &&
            a.slice(0, environment ? 7 : 5).every(Number.isFinite) &&
            (!environment || ['open', 'deck', 'bridge', 'roof'].includes(a[7])) &&
            a[0] >= (trace[i - 1]?.[0] ?? 0),
        ),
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
      ...(environment
        ? {
            maskedMs: r.space.climate.maskedMs,
            movingMs: r.space.climate.movingMs,
            shelteredMs: r.space.climate.shelteredMs,
          }
        : {}),
      prior: trip(p),
    };
  });
  return { ...common, compare, paired: sameDecision(actual.get(k + '/attack'), actual.get(k + '/return')) };
});
let template = read('tools/map-workshop/atlas-template.html').replace('<!--ATLAS_READER-->', () =>
  read('tools/map-workshop/atlas-reader.mjs'),
);
if (environment)
  template = template
    .replaceAll('修订 15', '修订 16')
    .replaceAll('修订 14', '修订 15')
    .replace('未参与调参', '上版保留组')
    .replace(
      '<option value="vantage">',
      '<option value="masked">沿线天气能掩盖脚步</option><option value="sheltered">实战经过遮蔽处</option><option value="vantage">',
    )
    .replace(
      '估算不含追击、听觉和战斗。',
      '下方单列守卫能听到移动脚步的时长。天气掩声只计原本会传入听距、在当前天气下无人听到的片段。估算不含追击、警戒累积和战斗。',
    )
    .replace('27 张保留到选址规则冻结后才验证', '27 张沿用上一版保留样本')
    .replace(
      '同一个请求种子和装备，地图、出发时间和其他系统可能不同，不能把全部变化归因于地形。',
      '同一个请求种子和装备，巡逻、天气和有效种子可能不同。天气下的听距按该位置和行程时钟计算，只影响移动脚步。',
    );
const blob = gzipSync(JSON.stringify(rows), { level: 9 }).toString('base64');
const output = template.replace('<!--ATLAS_DATA-->', blob);
assert(output.includes(blob));
if (reread) assert.deepEqual(rows, data);
if (check) {
  assert.equal(
    existing.replace(/id="evidence">[A-Za-z0-9+/=]+</, 'id="evidence"><'),
    template.replace('<!--ATLAS_DATA-->', ''),
  );
} else writeFileSync(target, output);
console.log('裂隙图集 · 144 张图、864 次沿线估算、270 趟实战及 270 趟旧版对照已核对。');
