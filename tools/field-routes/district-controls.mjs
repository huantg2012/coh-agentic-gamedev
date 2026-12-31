/** Keep post-fix reruns separate from the original 270, including deaths
 * and missed searches. Real-time departures never pin a seed or a world. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { archivedRecipe, checkExposure } from './environment-record.mjs';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { arenas, jobs } from './jobs.mjs';
import { compactTrip } from './compact-trip.mjs';
import { metGoal, survived, tripKey } from './metrics.mjs';

const environment=process.argv.includes('--environment');
const revision=environment ? 16 : 15;
const ledger = new URL('../../docs/qa/artifacts/'+(environment?'rift-environment/':'rift-space/'), import.meta.url);
const parse = (file) =>
  readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
const smoke = jobs('attack').filter((j) => arenas[j.world] === j.seed);
const cases = [
  // Searches interrupted twice, despite reaching the target.
  ...[2, 77, 417].map((seed) => ['cinder-ridge', 'low', seed, 'attack']),
  ['crystal-fibre', 'low', 2, 'avoid'],
  // No first fight in the original pair.
  ['crystal-fibre', 'medium', 49, 'attack'],
  ['crystal-fibre', 'medium', 49, 'return'],
  // Trips observed on the upper deck, using different pilots.
  ['cinder-ridge', 'medium', 13, 'avoid'],
  ['ruptured-film', 'medium', 77, 'return'],
  // Alternative to the fatal smoke case.
  ['ruptured-film', 'severe', 156, 'avoid'],
].map(([world, grade, seed, route]) =>
  jobs(route).find((j) => j.world === world && j.grade === grade && j.seed === seed),
);
const natural = jobs('natural');
const plans = [...smoke, ...cases, ...natural];
const key = (j) => j.tag ?? [j.world, j.grade, j.seed, j.route].join('-');
assert(cases.every(Boolean));
assert.deepEqual([smoke.length, cases.length, natural.length], [9, 9, 9]);
assert.equal(new Set(plans.map(key)).size, plans.length);

const [mode, fixedDir, randomDir] = process.argv.slice(2).filter(v=>v!=='--environment');
if (mode === '--cases') {
  console.log(JSON.stringify(cases));
} else {
  assert(
    !mode || (mode === '--capture' && fixedDir && randomDir),
    'Use --cases, --capture FIXED NATURAL, or no arguments.',
  );
  const rows = mode
    ? plans.map((p) => {
        const file = join(p.natural ? randomDir : fixedDir, key(p) + '.json');
        const source = JSON.parse(readFileSync(file, 'utf8'));
        return compactTrip(source, true);
      })
    : parse(new URL('r'+revision+'-controls.jsonl', ledger));
  const first = mode ? null : new Map(parse(new URL('r'+revision+'-runs.jsonl', ledger)).map((r) => [tripKey(r), r]));
  assert.equal(rows.length, plans.length);
  for (const [i, r] of rows.entries()) {
    const p = plans[i],
      name = key(p);
    assert.deepEqual(r.options, p, name);
    assert.equal(r.grade, p.grade, name);
    assert.equal(r.space.revision, revision, name);
    if(environment) checkExposure(r,r.space.climate.weather);
    assert.equal(
      r.space.recipe,
      checkpointChecksum(archivedRecipe(r.world,r.requested,r.grade,revision,r.space.climate?.weather,r.space.climate?.watchRule)),
      name,
    );
    assert.equal(r.gradeRules, 2, name);
    assert.equal(r.start.hp, 100, name);
    assert.equal(r.start.assim, 0, name);
    assert.deepEqual(r.kit, [['crowbar', { version: 8, rank: 0, origin: 'relief' }]], name);
    assert(r.end.ms >= r.start.ms && Number.isFinite(r.end.poll), name);
    assert.equal(
      r.fights.reduce((n, f) => n + f.hits, 0),
      r.totals.hits,
      name,
    );
    if (['extract', 'player_died'].includes(r.reason)) {
      assert(r.saved && r.returned, name);
      assert.equal(r.settled, survived(r) ? r.end.fuel : 0, name);
    } else {
      assert(['timeout', 'stranded', 'missed-exit'].includes(r.reason) && !r.saved && !r.returned, name);
    }
    if (!p.natural) {
      assert.equal(r.world, p.world, name);
      assert.equal(r.requested, p.seed, name);
      if (first) {
        const baseline = first.get(name);
        for (const k of ['hash', 'actual', 'goal']) assert.equal(r[k], baseline[k], name);
        assert.deepEqual(r.start.at, baseline.start.at, name);
      }
    }
    if (!mode)
      console.log(
        name,
        r.world,
        r.requested,
        r.reason,
        '可选',
        r.choices.length,
        '接战',
        r.fights.length,
        '取齐',
        metGoal(r),
        '结算',
        r.settled ?? '—',
        '上桥毫秒',
        r.space.topMs,
      );
  }
  if (mode) console.log(rows.map((r) => JSON.stringify(r)).join('\n'));
}
