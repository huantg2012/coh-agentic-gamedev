/** Check frozen recipe inputs and the output fingerprints produced by
 * generation-cost.mjs against the maps that actually went to play. This is
 * an archive check. Rebuilding the worker comparison needs three checkouts. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const resolve = (path) => fileURLToPath(new URL('../../docs/qa/' + path, import.meta.url));
const read = (path) => readFileSync(resolve(path), 'utf8');
function rows(name) {
  const [head, ...body] = read(name + '.csv')
    .trim()
    .split(/\r?\n/);
  const fields = head.split(',');
  return body.map((line) => {
    const cells = line.split(',');
    assert.equal(cells.length, fields.length);
    return Object.fromEntries(fields.map((f, i) => [f, cells[i]]));
  });
}
const key = (r) => [r.world, r.grade, r.seed].join('/');
const spaces = (suffix) => rows('rift-space-r' + suffix);
const extensions = ['extra', 'holdout', 'independent', 'replication'].flatMap((tag) => spaces('16-' + tag));
assert.equal(extensions.length, 114);
const legacyKeys = [
  'crystal-fibre/low/156',
  'cinder-ridge/medium/92',
  'ruptured-film/severe/77',
  'crystal-fibre/severe/2',
  'cinder-ridge/severe/2',
  'ruptured-film/low/156',
];
const legacy = (revision) => spaces(revision).filter((r) => legacyKeys.includes(key(r)));
const originals = legacy(14);
for (const line of read('artifacts/keeper-field/grade-runs.jsonl').trim().split(/\r?\n/)) {
  const j = JSON.parse(line);
  const map = originals.find((r) => key(r) === [j.world, j.grade, j.requested].join('/'));
  if (!map) continue;
  if (map.identity) assert.deepEqual([String(j.actual), j.hash], [map.effective_seed, map.identity]);
  map.effective_seed = String(j.actual);
  map.identity = j.hash;
}
const seen = new Set();
function check(rows, expected, revision, count) {
  assert.equal(rows.length, count);
  const maps = new Map(expected.map((r) => [key(r), r]));
  assert.equal(maps.size, count);
  for (const r of rows) {
    const id = key(r);
    const map = maps.get(id);
    assert(map && !seen.has(revision + '/' + id), id);
    seen.add(revision + '/' + id);
    assert.equal(r.revision, String(revision));
    if (revision === 16) assert.equal(map.watch_rule, r.grade === 'severe' ? '2' : '1', id + ' patrol rule');
    assert.deepEqual(
      [r.effectiveSeed, r.retries, r.identity],
      [map.effective_seed, map.attempt, map.identity],
      id,
    );
    assert.match(r.identity, /^[0-9a-f]{8}$/);
    assert.match(r.wireSha256, /^[0-9a-f]{64}$/);
  }
}
const compat = rows('rift-generation-r16-compat');
assert.equal(compat.length, 126);
const byRevision = (rev) => compat.filter((r) => r.revision === String(rev));
check(byRevision(14), originals, 14, 6);
check(byRevision(15), legacy(15), 15, 6);
check(byRevision(16), extensions, 16, 114);
const flags = process.argv.slice(2);
assert(!flags.length || (flags.length === 1 && flags[0] === '--extensions'));
if (!flags.length) {
  const path = 'rift-generation-r16-final';
  check(rows(path), spaces(16), 16, 90);
  const command = fileURLToPath(new URL('generation-triplets.mjs', import.meta.url));
  const tables = execFileSync(process.execPath, [command, resolve(path + '.csv')], { encoding: 'utf8' });
  assert(read(path + '.md').includes(tables.trim()), 'Recompute the final paired timing tables');
  const sweep = 'rift-generation-r16-sweep';
  const outputs = (name) => rows(name).map((r) =>
    [key(r), r.revision, r.effectiveSeed, r.retries, r.identity, r.wireSha256]);
  assert.deepEqual(outputs(sweep), outputs(path), 'Changed worker output during the patrol sweep comparison');
  const sweepReport = fileURLToPath(new URL('generation-cost-report.mjs', import.meta.url));
  const pairs = execFileSync(process.execPath, [sweepReport, resolve(sweep + '.csv')], { encoding: 'utf8' });
  assert(read(path + '.md').includes(pairs.trim()), 'Recompute the patrol sweep comparison');
}
console.log(
  'Checked',
  seen.size,
  'worker fingerprints against requested maps, accepted seeds and retry counts',
);
