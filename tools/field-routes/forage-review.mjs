/** Explore the fixed and first independent cohorts only. The second, third
 * and new forage samples are never opened by this investigation. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { carried, fulfilled, ready, recovered, relicId } from './exit-ledger.mjs';
import { tripKey, phaseAt, survived, metGoal, offered, decisions } from './metrics.mjs';
import { compactTrip } from './compact-trip.mjs';
import { checkTrip } from './check-trip.mjs';
import { checkPairedEntry } from './environment-record.mjs';

const path = new URL('../../docs/qa/artifacts/rift-environment/', import.meta.url);
const base = ['r16-runs', 'r16-independent'].flatMap((name) =>
  readFileSync(new URL(name + '.jsonl', path), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse)
    .filter((r) => r.grade === 'severe'),
);
assert.equal(base.length, 180);
const selected = (rows, route) => rows.filter((r) => r.options.route === route);
const filter = (rows, fn) => rows.filter(fn).length;
const hasFuel = (r) => r.collected.includes(r.goal);
const hasRelic = (r) => r.collected.includes(relicId);
const fmt = (rows) =>
  [
    rows.length,
    filter(rows, offered),
    filter(rows, (r) => ready(r)),
    filter(rows, decisions),
    filter(rows, survived),
    filter(rows, (r) => metGoal(r) && survived(r)),
    filter(rows, hasFuel),
    filter(rows, hasRelic),
    filter(rows, recovered),
    filter(rows, carried),
    filter(rows, fulfilled),
  ].join(' | ');
const header = () =>
  console.log(
    '| 行程 | 趟数 | 观察达标 | 余 0.75 秒 | 去留 | 撤出 | 带回两处薪柴 | 取争夺薪柴 | 取争夺污染物 | 两处争夺都取得 | 都带回 | 兼得观察 |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  );
const row = (label, items) => console.log('| ' + label + ' | ' + fmt(items) + ' |');
const classify = (r) => {
  const enter = phaseAt(r, 'relic');
  if (!Number.isFinite(enter)) return '未前往';
  const leave = phaseAt(r, 'back') ?? r.end.ms;
  const approach = r.events.find(([ms, e, v]) => e === '追上' && v[1] === 2 && ms >= enter && ms < leave);
  if (!approach) return '未开始追击';
  return approach[2][2] <= 64 ? '近处开始' : '远处开始';
};

const routes = { attack: '进攻', avoid: '避战', return: '早撤' };
if (process.argv.length === 2) {
  header();
  for (const [id, label] of Object.entries(routes)) {
    const trips = selected(base, id);
    row(label, trips);
    if (id !== 'return')
      for (const name of ['未前往', '近处开始', '远处开始', '未开始追击']) {
        const part = trips.filter((r) => classify(r) === name);
        if (part.length) row(label + ' · ' + name, part);
      }
  }
} else {
  const dir = process.argv[2];
  const checks = JSON.parse(readFileSync(dir + '-jobs.json', 'utf8'));
  const cases = checks.map((plan) => {
    const id = [plan.world, plan.grade, plan.seed, plan.route].join('-');
    const r = compactTrip(JSON.parse(readFileSync(join(dir, id + '.json'), 'utf8')), true);
    const before = base.find((t) => tripKey(t) === id);
    assert(before, id);
    assert.equal(tripKey(r), id);
    assert.deepEqual(r.options, before.options, id);
    assert.equal(r.actual, before.actual, id);
    assert.equal(r.goal, before.goal, id);
    checkPairedEntry(r, before, id);
    checkTrip(r, id, !r.saved);
    return { before, r, id };
  });
  assert.equal(new Set(cases.map((p) => p.id)).size, cases.length);
  header();
  for (const [id, label] of Object.entries(routes)) {
    const old = selected(
        cases.map((p) => p.before),
        id,
      ),
      now = selected(
        cases.map((p) => p.r),
        id,
      );
    if (!old.length) continue;
    row(label + ' · 第二套', old);
    row(label + ' · 试排', now);
  }
  if (process.env.FORAGE_SAVE) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(process.env.FORAGE_SAVE, cases.map((p) => JSON.stringify(p.r)).join('\n') + '\n');
  }
  const state = (r) =>
    [
      r.choices.length,
      Number(hasFuel(r)),
      Number(hasRelic(r)),
      r.reason === 'extract' ? r.end.hp : r.reason,
    ].join('/');
  for (const { before, r, id } of cases) console.log(id, state(before), '→', state(r));
}
