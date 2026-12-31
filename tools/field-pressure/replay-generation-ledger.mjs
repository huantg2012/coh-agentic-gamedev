// Replay the archived worker wire hashes. Independent of clock speed and
// of a checkout of the older generator. Does not update the ledger.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const root = fileURLToPath(new URL('../../', import.meta.url));
const rows = ['final', 'compat'].flatMap((part) =>
  readFileSync(new URL('../../docs/qa/rift-generation-r16-' + part + '.csv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(',').slice(0, 8)),
);
assert.equal(rows.length, 216);
// Send the exact archive row to the R16 worker. The workshop reader also
// checks world, grade, seed and identity before accepting the frozen weather.
const archive = new Map();
for (const suffix of ['', '-extra', '-holdout', '-independent', '-replication']) {
  const table = new URL('../../docs/qa/rift-space-r16' + suffix + '.csv', import.meta.url);
  const [header, ...lines] = readFileSync(table, 'utf8').trim().split(/\r?\n/);
  const index = header.split(',').indexOf('identity');
  for (const line of lines) {
    const identity = line.split(',')[index];
    assert(identity && !archive.has(identity), 'Missing or duplicate map identity ' + identity);
    archive.set(identity, { identity, csv: header + '\n' + line });
  }
}
assert.equal(archive.size, rows.filter(row => row[3] === '16').length);
const revisions = [16, 15, 14];
const keys = new Set();
let failed = 0;
for (const version of revisions) {
  const env = { ...process.env };
  delete env.RIFT_PROFILES;
  // The R16 ledger also predates later changes to the live departure.
  env.RIFT_REVISION = String(version);
  const child = fork(new URL('./generation-cost.mjs', import.meta.url), ['replay'], {
    cwd: root,
    execArgv: ['--expose-gc', '--import', 'tsx'],
    env,
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  const ended = once(child, 'exit').then(([code]) => {
    throw Error('Generation worker exited early (' + code + ')');
  });
  try {
    for (const [world, grade, seed, rev, ...expected] of rows.filter((row) => Number(row[3]) === version)) {
      const key = [world, grade, seed, rev].join('/');
      assert(!keys.has(key), 'Duplicate ' + key);
      keys.add(key);
      const job = [world, grade, Number(seed)];
      if (version === 16) {
        const identity = expected[2];
        assert(archive.has(identity), 'Missing archived weather for ' + key);
        job.push(archive.get(identity));
      }
      const next = once(child, 'message');
      child.send(job);
      const [{ map, error }] = await Promise.race([next, ended]);
      if (error) throw Error(error);
      if ([rev, ...expected].join() !== map.join()) {
        failed++;
        console.error('Mismatch', key, [rev, ...expected].join(), map.join());
      }
      if (keys.size % 10 === 0) console.log(keys.size + '/' + rows.length, 'differences', failed);
    }
  } finally {
    child.kill();
  }
}
assert.equal(keys.size, rows.length);
assert.equal(failed, 0);
console.log('已复核 ' + keys.size + ' 个请求的种子、重试次数、版本、地图签名与完整工作线程输出。');
