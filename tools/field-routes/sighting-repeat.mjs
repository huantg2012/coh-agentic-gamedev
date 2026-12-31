/** A repeatability check, never a substitute for the first scored run.
 * Pass --jobs to print inputs. Use a fresh CAPTURE_DIR with browser.mjs,
 * then --capture to compact ten trips. Add --all to each command for the
 * complete severe attack set. No selection by result. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { jobs, worlds } from './jobs.mjs';
import { independentPlans } from './independent.mjs';
import { replicationPlans } from './replication.mjs';
import { compactTrip } from './compact-trip.mjs';
import { checkPairedEntry } from './environment-record.mjs';
import { checkTrip } from './check-trip.mjs';
import { firstChases } from './first-chases.mjs';
import { decisions, metGoal, offered, survived, tripKey } from './metrics.mjs';

const root = new URL('../../docs/qa/artifacts/rift-environment/', import.meta.url);
const jsonl = (n) =>
  readFileSync(new URL(n + '.jsonl', root), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse);
const flags = process.argv.slice(2);
const all = flags.includes('--all');
const modes = flags.filter((f) => f !== '--all');
assert(modes.length <= 1 && modes.every((f) => ['--capture', '--jobs', '--check'].includes(f)));
const flag = modes[0];
const attacks = (plans) => plans.filter((p) => p.grade === 'severe' && p.route === 'attack');
const batches = [
  ['固定组', 'r16-runs', attacks(jobs('attack'))],
  ['首组复测', 'r16-independent', attacks(independentPlans())],
  ['第二组留样', 'r16-replication', attacks(replicationPlans())],
];
const key = (p) => [p.world, p.grade, p.seed, p.route].join('-');
const source = batches[0][2].find((p) => p.world === 'cinder-ridge' && p.seed === 417);
assert(source?.fixed);
const plans = all
  ? batches.flatMap(([, , list]) => list)
  : Array.from({ length: 10 }, (_, i) => ({ ...source, tag: 'ridge-417-' + (i + 1) }));
for (const [, , list] of batches) {
  assert(list.every((p) => p.fixed && !p.tag));
  for (const w of worlds) assert.equal(list.filter((p) => p.world === w).length, 10);
}
assert.equal(new Set(plans.map((p) => p.tag ?? key(p))).size, all ? 90 : 10);
if (flag === '--jobs') {
  console.log(JSON.stringify(plans));
  process.exit(0);
}
const prior = new Map();
for (const [, name, list] of all ? batches : batches.slice(0, 1)) {
  const first = new Map(
    jsonl(name)
      .filter((t) => t.grade === 'severe' && t.options.route === 'attack')
      .map((r) => [tripKey(r), r]),
  );
  assert.equal(first.size, 30);
  for (const p of list) {
    const r = first.get(key(p));
    assert.deepEqual(r?.options, p, name + ' ' + key(p));
    prior.set(key(p), r);
  }
}
const capture = flag === '--capture';
const records = capture
  ? plans.map((p) =>
      compactTrip(
        JSON.parse(readFileSync(join(process.env.CAPTURE_DIR, (p.tag ?? key(p)) + '.json'), 'utf8')),
        true,
      ),
    )
  : jsonl(all ? 'r16-attack-repeat' : 'r16-ridge-417');
assert.equal(records.length, plans.length);
const pairs = [];
for (const [i, r] of records.entries()) {
  const name = plans[i].tag ?? key(plans[i]);
  const acting = prior.get(key(plans[i]));
  pairs.push([acting, r]);
  assert.deepEqual(r.options, plans[i], name);
  for (const k of ['world', 'grade', 'requested', 'actual', 'hash', 'kit', 'gradeRules', 'goal'])
    assert.deepEqual(r[k], acting[k], name);
  for (const k of ['revision', 'recipe', 'archetype', 'rooms', 'decks'])
    assert.equal(r.space[k], acting.space[k], name);
  assert.equal(r.space.climate.watchRule, 2);
  checkPairedEntry(r, acting, name);
  const unfinished = ['timeout', 'missed-exit', 'stranded'].includes(r.reason);
  assert(unfinished || (r.saved && r.returned && ['extract', 'player_died'].includes(r.reason)), name);
  checkTrip(r, name, unfinished);
  if (capture) console.log(JSON.stringify(r));
}
if (!capture) {
  const body = all
    ? cohortTable(pairs)
    : [pairs[0][0], ...records]
        .map((r, i) => {
          const chases = firstChases(r);
          const margin = (g) => {
            const chase = chases.find((c) => c.group + 1 === g);
            return !chase ? '未追击' : (chase.warningMs ?? '未看清');
          };
          const fields = [
            i || '正式',
            r.start.ms,
            r.choices.length,
            offered(r) ? '是' : '否',
            margin(2),
            margin(5),
            r.end.hp,
            survived(r) ? '撤离' : r.reason,
          ];
          return '| ' + fields.join(' | ') + ' |';
        })
        .join('\n');
  if (flag === '--check') {
    const doc = readFileSync(new URL('../../rift-environment.md', root), 'utf8');
    assert(
      doc.includes('\n' + body + '\n'),
      'Update repeatability results for ' + (all ? 'severe attacks' : 'ridge 417'),
    );
  } else console.log((all ? 'repeatSevere' : 'ridgeRepeat') + '\n' + body + '\n');
}

// Keep all three series separate and expose every disagreement. The
// earlier measurement remains the official one even if the replay improves.
function cohortTable(pairs) {
  const delivered = (r) => metGoal(r) && survived(r);
  return batches
    .map(([label, , jobs], i) => {
      const rows = pairs.slice(i * 30, i * 30 + jobs.length);
      const count = (fn) => rows.filter(([a, b]) => fn(a, b)).length;
      const compare = (fn) => count((a) => fn(a)) + ' → ' + count((a, b) => fn(b));
      const byWorld = (fn) => worlds.map((w) => count((a, b) => a.world === w && fn(b))).join('/');
      const changed = (fn) =>
        rows
          .filter(([a, b]) => fn(a, b))
          .map(([a]) => ['林', '脊', '盆'][worlds.indexOf(a.world)] + ' ' + a.requested)
          .join('、') || '无';
      return (
        '| ' +
        [
          label,
          compare(offered),
          byWorld(offered),
          count((a, b) => offered(a) && offered(b)),
          compare(decisions),
          compare(survived),
          compare(delivered),
          changed((a, b) => !offered(a) && offered(b)),
          changed((a, b) => offered(a) && !offered(b)),
        ].join(' | ') +
        ' |'
      );
    })
    .join('\n');
}
