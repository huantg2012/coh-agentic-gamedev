/** Build a portable, offline reader from checked evidence. See docs/qa/rift-space-p01.md.
 * The plan is a low-resolution visual aid. Neither the reader nor this command
 * decodes real saves or supplies maps to the game. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { needsAlternative, stationEvidence } from './arrival-evidence.mjs';
import { firstChases } from '../field-routes/first-chases.mjs';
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
const sources = [
  ['fixed', rev, 90],
  ['extra', rev + '-extra', 27],
  ['holdout', rev + '-holdout', 27],
];
const severeSets = ['independent', 'replication'];
if (environment) for (const name of severeSets) sources.push([name, 'r16-' + name, 30]);
const total = sources.reduce((sum, [, , size]) => sum + size, 0);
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
function ledger(file, size = 270) {
  const records = read(file)
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  assert.equal(records.length, size, file);
  return index(records, (r) => recordKey(r) + '/' + r.options.route);
}
function trip(r) {
  const chases = environment ? firstChases(r) : [];
  return {
    ...(environment ? {
      pursuits: [
        chases.length,
        chases.filter(c => c.warningMs !== null).length,
        chases.filter(c => c.warningMs !== null && c.warningMs < 750).length,
      ],
    } : {}),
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
  const starts = environment ? firstChases(r) : [];
  // Only a first chase has a fifth field. A null means an unread group.
  // A number is the exact lead time in ms, independent of the displayed text.
  function add(at, label, position, group, warningMs) {
    assert(Number.isFinite(at) && at >= r.start.ms && at <= r.end.ms);
    if (position) assert(position.length === 2 && position.every(Number.isFinite));
    marks.push([
      at - r.start.ms,
      label,
      position ?? null,
      ...(environment && group !== undefined ? [group] : []),
      ...(warningMs !== undefined ? [warningMs] : []),
    ]);
  }
  for (const [i, c] of r.choices.entries()) {
    const more = environment ? ' · 第 ' + (c.g + 1) + ' 组 · ' + (c.lead / 1000).toFixed(1) + ' 秒' : '';
    add(c.last, '观察机会 ' + (i + 1) + more, c.atDecision, c.g);
  }
  for (const { group, ms, warningMs } of starts) {
    const reason = warningMs === null
      ? '此前无完整观察'
      : '观察完成后 ' + (warningMs < 1000 ? warningMs + ' 毫秒' : (warningMs / 1000).toFixed(2) + ' 秒');
    add(ms, '第 ' + (group + 1) + ' 组首次追击 · ' + reason, undefined, group, warningMs);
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
    if (e === '追击' && starts.some((start) => start.ms === ms)) continue;
    if (['追击', '脱身', '无通路'].includes(e)) add(ms, e === '追击' ? '遭到追击' : e);
  }
  return marks.sort((a, b) => a[0] - b[0]);
}
const previous = index(csv(environment ? 'r15' : 'r14', 90));
const maps = sources.flatMap(([cohort, file, size]) => csv(file, size).map((j) => ({ ...j, cohort })));
const sites = index(csv(rev + '-sites', total * 2), (j) => recordKey(j) + '/' + j.rule);
const travel = index(csv(rev + '-travel', total * 6), (j) => [recordKey(j), j.route, j.way].join('/'));
// Each ledger has its own timings and denominator. Both additional severe
// series have attack-only controls, with no weather-only games.
function loadBatch(name, size) {
  const file = name === 'fixed' ? rev : 'r16-' + name;
  return {
    preparation: index(csv(file + '-prepare', size), (j) => recordKey(j) + '/' + j.route),
    actual: ledger(base + file + (name === 'fixed' ? '-runs' : '') + '.jsonl', size),
  };
}
const runs = { fixed: loadBatch('fixed', 270) };
if (environment) {
  const existingSeeds = new Set(maps.filter((j) => !severeSets.includes(j.cohort)).map((j) => j.seed));
  for (const name of severeSets) {
    runs[name] = loadBatch(name, 90);
    const pool = maps.filter((j) => j.cohort === name);
    assert(pool.every((j) => j.grade === 'severe' && !existingSeeds.has(j.seed)));
    assert.equal(new Set(pool.map((j) => j.seed)).size, 10);
    for (const world of ['crystal-fibre', 'cinder-ridge', 'ruptured-film'])
      assert.equal(pool.filter((j) => j.world === world).length, 10);
    for (const j of pool) existingSeeds.add(j.seed);
  }
}
const parity =
  environment &&
  index([
    ...csv('r16-parity', 90),
    ...csv('r16-independent-parity', 30),
    ...csv('r16-replication-parity', 30),
    ...csv('r16-extensions-parity', 54),
  ]);
const stationRows =
  environment &&
  csv(
    'r16-arrivals',
    maps.reduce((n, j) => n + +j.stations, 0),
  );
// One alternative attempt per station with no gap or at least 2.4s to wait.
const arrivals =
  environment &&
  stationEvidence(
    maps,
    stationRows,
    parity,
    recordKey,
    csv('r16-seats', stationRows.filter(needsAlternative).length),
  );
const oldAttacks =
  environment &&
  Object.fromEntries(severeSets.map((name) => [name, ledger(base + 'r15-' + name + '-attacks.jsonl', 30)]));
const controls = environment && ledger(base + 'r16-weather-only.jsonl', 30);
const earlier = ledger(
  qa + (environment ? 'artifacts/rift-space/r15-runs.jsonl' : 'artifacts/keeper-field/grade-runs.jsonl'),
);
const existing = reread && read(target);
const original = reread && existing.match(/id="evidence">([A-Za-z0-9+/=]+)</)[1];
const data = reread ? JSON.parse(gunzipSync(Buffer.from(original, 'base64'))) : null;
const plans = reread
  ? Object.fromEntries(data.map((j) => [j.id, j.plan]))
  : JSON.parse(read(process.argv.slice(2).find((s) => !s.startsWith('--'))));
assert.equal(Object.keys(plans).length, total);
assert.equal(index(maps).size, total);
assert.equal(index(maps, (j) => j.identity).size, total);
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
          ? {
              heard: +t.heard_ms,
              masked: +t.masked_ms,
              forward: +t.forward_groups,
              ahead: +t.ahead_groups,
              overlaps: +t.overlap_groups,
              brief: +t.short_gap_groups,
            }
          : {}),
      };
      if (environment)
        assert(sample.ahead >= 0 && sample.forward >= sample.ahead && sample.forward <= sample.seen);
      if (environment)
        assert(sample.heard >= 0 && sample.masked >= 0 && sample.heard + sample.masked <= sample.time + 1);
      if (environment)
        assert(
          [sample.overlaps, sample.brief].every((n) => Number.isInteger(n) && n >= 0),
          k,
        );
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
  const fixed = j.cohort === 'fixed';
  const old = fixed && previous.get(k);
  if (environment) {
    const pair = parity.get(k);
    if (fixed) assert.equal(pair.revision15, old.identity, k);
    assert.equal(pair.revision16, j.identity, k);
    assert(/^\d+$/.test(pair.teams) && +pair.teams > 0, k);
    assert(/^\d+$/.test(pair.changed_teams) && +pair.changed_teams <= +pair.teams, k);
    const data = [
      +pair.windows,
      +pair.blocked_before,
      +pair.changed_time,
      +pair.changed_seat,
      +pair.missed_target,
      +pair.turned_groups,
      +pair.patrol_after_reposting,
    ];
    assert(
      data.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= +pair.windows),
      k,
    );
    assert(data[0] && data.slice(2).every((n) => n <= data[1]), k);
    assert(+pair.patrol_before >= +pair.patrol_after_reposting && +pair.patrol_before <= +pair.windows, k);
    assert(+pair.turned_groups <= +pair.changed_teams, k);
    assert.equal(+pair.windows, +j.stations, k);
    if (j.grade !== 'severe' && +pair.changed_teams) {
      assert(+pair.blocked_before > 0, k);
      assert.equal(pair.old_posts, pair.new_posts, k);
    }
    if (severeSets.includes(j.cohort)) {
      assert(['0', '1'].includes(pair.same_layout), k);
      if (pair.same_layout === '0') common.rerolled = true;
    }
    common.gaps = data;
    common.arrival = arrivals.get(k);
  }
  const batch = runs[j.cohort];
  if (!batch) return common;
  const { actual, preparation } = batch;
  const compare = routes.map((route) => {
    const key = k + '/' + route;
    const r = actual.get(key);
    assert(r, key);
    assert.equal(r.hash, j.identity, k);
    assert.equal(r.space.revision, environment ? 16 : 15, key);
    assert.equal(r.actual, +j.effective_seed, k);
    assert.equal(r.goal, j.cache);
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
    const elapsed = preparation.get(key);
    assert(+elapsed.elapsedMs >= +elapsed.generationMs && +elapsed.generationMs > 0, k);
    const time = [+elapsed.generationMs, +elapsed.elapsedMs];
    const comparison = {};
    if (fixed) {
      const p = earlier.get(key);
      assert.deepEqual(p.start.at, [+old.spawn_x, +old.spawn_y]);
      if (environment) assert.equal(p.hash, old.identity, key);
      comparison.prior = trip(p);
      // This was an attack-only experiment. Attach the control to that
      // single trip, never to the whole map, another route or a trace.
      if (environment && route === 'attack' && j.grade === 'severe') {
        const control = controls.get(key);
        assert(control, key + ' missing weather-only attack');
        for (const field of ['world', 'grade', 'seed', 'route', 'fixed'])
          assert.equal(control.options[field], r.options[field], key);
        assert.equal(control.space.revision, 16, key);
        assert.deepEqual(control.space.climate.weather, r.space.climate.weather, key);
        assert.equal(control.hash, parity.get(k).weather_only, key);
        assert.equal(control.actual, r.actual, key);
        assert.equal(control.goal, r.goal, key);
        assert.deepEqual(control.start.at, r.start.at, key);
        assert.deepEqual(control.kit, r.kit, key);
        comparison.weatherOnly = trip(control);
        comparison.changedTeams = +parity.get(k).changed_teams;
      }
    } else if (severeSets.includes(j.cohort) && route === 'attack') {
      const p = oldAttacks[j.cohort].get(key);
      assert(p && p.space.revision === 15, key);
      assert.equal(p.hash, parity.get(k).revision15, key);
      assert.deepEqual(p.options, r.options, key);
      assert.deepEqual(p.kit, r.kit, key);
      if (!common.rerolled) {
        assert.deepEqual(p.start.at, r.start.at, key);
        assert.equal(p.goal, r.goal, key);
        assert.equal(p.actual, r.actual, key);
        comparison.prior = trip(p);
      }
    }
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
      ...comparison,
    };
  });
  return { ...common, compare, paired: sameDecision(actual.get(k + '/attack'), actual.get(k + '/return')) };
});
if (environment) assert.equal(rows.filter((r) => r.compare?.[0].weatherOnly).length, controls.size);
let template = read('tools/map-workshop/atlas-template.html');
if (environment)
  template = template
    .replaceAll('修订 15', '修订 16')
    .replaceAll('修订 14', '修订 15')
    .replace(
      '<option value="vantage">',
      '<option value="unread">强攻中玩家未看清就被追击</option><option value="late">强攻中看清后不足 0.75 秒就被追击</option><option value="corrected">成图后修正过翻找点</option><option value="wait">抵达后仍要等至少 2.4 秒</option><option value="overlap">同时进入多组感知范围</option><option value="brief">两次暴露间隔不足 0.75 秒</option><option value="masked">沿线天气能掩盖脚步</option><option value="sheltered">实战经过遮蔽处</option><option value="vantage">',
    )
    .replace(
      '估算不含追击、听觉和战斗。',
      '重污染时，未警戒守卫的视距和听距降至基础值的 76%，移动脚步另计遮挡和降水。天气掩声只计原本会传入听距、在当前天气下无人听到的片段。估算不含追击、警戒累积和战斗。',
    )
    .replace('27 张保留到选址规则冻结后才验证', '27 张沿用上一版保留样本')
    .replace(
      '同一个请求种子和装备，地图、出发时间和其他系统可能不同，不能把全部变化归因于地形。',
      '同一个请求种子和装备，巡逻、天气和有效种子可能不同。天气下的听距按该位置和行程时钟计算，只影响移动脚步。',
    );
// Revision substitutions above must never relabel the reader's r15 control.
template = template.replace('<!--ATLAS_READER-->', () => read('tools/map-workshop/atlas-reader.mjs'));
const blob = original || gzipSync(JSON.stringify(rows), { level: 9 }).toString('base64');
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
if (environment) {
  console.log('另核对固定重污染 30 趟只换天气的强攻。');
  for (const name of severeSets) {
    const paired = rows.filter((r) => r.cohort === name && r.compare[0].prior).length;
    console.log(name, '另计 30 张图、180 次估算、90 趟实战和 30 趟旧版进攻，其中同图', paired, '对。');
  }
}
