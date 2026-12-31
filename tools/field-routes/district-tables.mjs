/** Recalculate the expedition tables in rift-space-p01.md. No save or game server needed.
 * grade-report.mjs verifies the map identities, outcomes and observation windows first.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupReport, perRoute, round, survived, tripKey } from './metrics.mjs';

const qa = new URL('../../docs/qa/', import.meta.url);
const worlds = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const grades = { low: '低', medium: '中', severe: '重' };
const plans = { attack: '进攻', avoid: '避战', return: '早撤' };
const read = (file) => readFileSync(new URL(file, qa), 'utf8');
function ledger(file) {
  const rows = read('artifacts/' + file)
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  assert.equal(rows.length, 270);
  assert.equal(new Set(rows.map(tripKey)).size, rows.length);
  return rows;
}
const environment=process.argv.includes('--environment');
const rows = ledger(environment?'rift-environment/r16-runs.jsonl':'rift-space/r15-runs.jsonl');
const before = ledger(environment?'rift-space/r15-runs.jsonl':'keeper-field/grade-runs.jsonl');
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
const values = (xs) => xs.map((x) => x ?? '—').join(' / ');
const seeds = (xs) => (xs.length ? [...xs].sort((a, b) => a - b).join('、') : '—');
const distribution = (s) => (s.count ? values([s.mid.toFixed(1), s.p90.toFixed(1)]) : '—');
const tables = { outcomes: [], first: [], time: [], alternatives: [], visits: [], cost: [], failures: [] };

for (const [grade, g] of Object.entries(grades)) {
  const tier = rows.filter((j) => j.grade === grade);
  for (const [world, w] of Object.entries(worlds)) {
    const id = w + ' · ' + g;
    const r = groupReport(world, grade, rows),
      old = groupReport(world, grade, before);
    const match = tier.filter((j) => j.world === world && j.options.route === 'attack');
    const { attack: a, avoid: b, return: c } = r.routes,
      routes = [a, b, c];
    assert([a, b, c, old.routes.attack].every((q) => q.n === 10));
    const seq = (f) => values(routes.map(f));
    tables.outcomes.push([
      id,
      old.good + ' → ' + r.good,
      values([
        sum(match, (j) => j.choices.length),
        sum(match, (j) => j.fights.length),
        sum(match, (j) => j.totals.kills),
      ]),
      values([r.decide, r.leave]),
      seq((q) => q.success),
      values([a.both, b.both]),
    ]);
    const d = r.choice;
    tables.first.push([
      id,
      d.first.mid,
      d.fight.mid,
      d.find.mid,
      d.ready.mid,
      d.hp.mid,
      d.poll.mid,
      d.assim.mid,
      d.load.mid === null ? null : round(d.load.mid / 10),
      d.wear.mid,
    ]);
    tables.time.push([
      id,
      ...routes.map((q) => distribution(q.home)),
      distribution(a.poll),
      seq((q) => q.full.count),
      ...routes.map((q) => distribution(q.full)),
    ]);
    const m = r.matched;
    tables.alternatives.push([id, m.count, m.spent.mid, m.hp.mid, m.paid.mid, m.loot.mid, r.alternative]);
    tables.failures.push([
      id,
      ...[r.short, r.noChoice, r.noLeave, a.goalFailures, b.goalFailures, a.failed, b.failed, c.failed].map(
        seeds,
      ),
    ]);
  }
  for (const [plan, label] of Object.entries(plans)) {
    const group = tier.filter((j) => j.options.route === plan);
    const r = perRoute(group),
      id = g + ' · ' + label;
    const count = (f) => group.filter(f).length;
    const mean = (f) => round(sum(group, f) / group.length, 3);
    const paid = (key) => mean((j) => j.paid[key] ?? 0);
    assert.equal(group.length, 30);
    tables.visits.push([
      id,
      r.success,
      count((j) => survived(j) && j.settled > 0),
      plan === 'return' ? null : r.both,
      sum(group, (j) => j.choices.length),
      sum(group, (j) => j.fights.length),
      sum(group, (j) => j.totals.kills),
      count((j) => j.totals.lostHp > 0),
      count((j) => j.space.indoorsMs > 0),
      count((j) => j.space.topMs > 0),
      count((j) => j.space.belowMs > 0),
    ]);
    // Show other charges separately in case equipment or environmental rules change.
    const regular = ['natural', 'detection', 'gear-hit', 'ground'];
    const other = mean((j) => sum(Object.entries(j.paid), ([k, n]) => (regular.includes(k) ? 0 : n)));
    tables.cost.push([
      id,
      ...regular.map(paid),
      other,
      mean((j) => j.totals.paid),
      mean((j) => j.end.poll),
      mean((j) => j.totals.saturatedMs / 1000),
      mean((j) => j.totals.assimilation),
    ]);
  }
}
const check = process.argv.includes('--check');
const doc = check ? read(environment?'rift-environment.md':'rift-space-p01.md') : '';
for (const [name, lines] of Object.entries(tables)) {
  const body = lines.map((cells) => '| ' + cells.map((c) => c ?? '—').join(' | ') + ' |').join('\n');
  if (check) assert(doc.includes('\n' + body + '\n'), '验收表与归档不符 ' + name);
  else console.log(name + '\n' + body + '\n');
}
if (check) console.log('第 '+(environment?16:15)+' 版九组地图、三种路线的七张实战表与逐趟记录一致。');
