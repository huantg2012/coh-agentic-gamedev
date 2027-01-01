/** Audit first attempts that spanned host suspension. Keep those attempts
 * in the score and the seven reruns here, outside all performance data.
 * --capture takes the root of two fresh browser directories, interruption-2
 * and interruption-3; --jobs 2 or --jobs 3 prints the original inputs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compactTrip } from './compact-trip.mjs';
import { checkPairedEntry } from './environment-record.mjs';
import { checkTrip } from './check-trip.mjs';
import { tripKey, offered, survived, metGoal } from './metrics.mjs';
const [flag, arg] = process.argv.slice(2);
const capture = flag === '--capture';
assert(!flag || ['--jobs', '--capture', '--check'].includes(flag));
const root = new URL('../../docs/qa/artifacts/rift-environment/', import.meta.url);
const read = (name) =>
  readFileSync(new URL(name + '.jsonl', root), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map(JSON.parse);
const stalled = (t) => Math.max(...t.wall) > 150000;
const attempts = ['r16-attack-repeat', 'r16-exit-fixed'].flatMap((name, i) => {
  const original = read(name).filter(stalled);
  assert.equal(original.length, [2, 5][i]);
  return original;
});
const rule = (t) => t.space.climate.watchRule;
if (flag === '--jobs') {
  const jobs = attempts.filter((t) => String(rule(t)) === arg).map((t) => t.options);
  assert(jobs.length);
  console.log(JSON.stringify(jobs));
  process.exit(0);
}
const replays = capture
  ? attempts.map((t) =>
      compactTrip(
        JSON.parse(readFileSync(join(arg, 'interruption-' + rule(t), tripKey(t) + '.json'), 'utf8')),
        true,
      ),
    )
  : read('r16-interruption');
assert.equal(replays.length, attempts.length);
const table = [];
const names = { 'crystal-fibre': '晶化林床', 'cinder-ridge': '余烬脊', 'ruptured-film': '破膜盆地' };
const routes = { attack: '进攻', avoid: '避战', return: '早撤' };
for (const [i, original] of attempts.entries()) {
  const r = replays[i],
    id = tripKey(original);
  assert(!stalled(r) && r.wall.length === 2 && r.wall.every((t) => Number.isFinite(t) && t >= 0), id);
  for (const field of [
    'options',
    'actual',
    'hash',
    'requested',
    'world',
    'grade',
    'gradeRules',
    'kit',
    'goal',
  ])
    assert.deepEqual(r[field], original[field], id);
  assert.equal(r.space.recipe, original.space.recipe, id);
  assert.equal(rule(r), rule(original), id);
  checkPairedEntry(r, original, id);
  const unfinished = ['timeout', 'missed-exit', 'stranded'].includes(r.reason);
  assert(unfinished || (r.saved && r.returned && ['extract', 'player_died'].includes(r.reason)), id);
  checkTrip(r, id, unfinished);
  const pair = (f) => [original, r].map(f).join(' → ');
  const detail = [
    rule(r),
    names[r.world],
    r.requested,
    routes[r.options.route],
    pair((t) => t.choices.length),
    pair((t) => (offered(t) ? '是' : '否')),
    pair((t) => (survived(t) ? '撤离' : t.reason === 'player_died' ? '失陷' : t.reason)),
    pair((t) => (metGoal(t) && survived(t) ? '是' : '否')),
    pair((t) => t.end.hp),
  ];
  table.push('| ' + detail.join(' | ') + ' |');
}
const body = table.join('\n');
if (capture) console.log(replays.map((r) => JSON.stringify(r)).join('\n'));
else if (flag === '--check')
  assert(readFileSync(new URL('../../rift-exit-coverage.md', root), 'utf8').includes(body));
else console.log('interrupted\n' + body);
