/** Reproduce a collision at a precise filesystem boundary, without starting
 * a server. Both processes write only in a disposable project copy. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ChangedClimate,
  climateCsv,
  climateRows,
  climateSource,
  generateClimate,
  replaceClimate,
  sourcePath,
  tablePath,
} from '../field-pressure/climate-table.ts';

const project = fileURLToPath(new URL('../../', import.meta.url));
const root = fs.mkdtempSync(join(project, 'tools', '.vite-climate-lock-'));
const csv = join(root, tablePath);
const source = join(root, sourcePath);
const lock = csv + '.lock';
const generator = 'tools/field-pressure/weather.mjs';
const read = (file) => fs.readFileSync(file, 'utf8');
const child = (...args) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 15000 });
function intercept(name, before, run) {
  const original = fs[name];
  fs[name] = (...args) => {
    before(...args);
    return original(...args);
  };
  syncBuiltinESMExports();
  try {
    run();
  } finally {
    fs[name] = original;
    syncBuiltinESMExports();
  }
}

try {
  for (const file of [
    tablePath,
    sourcePath,
    generator,
    'tools/field-pressure/climate-table.ts',
    'src/generation/world-study/rift-climate.ts',
  ]) {
    fs.mkdirSync(dirname(join(root, file)), { recursive: true });
    fs.copyFileSync(join(project, file), join(root, file));
  }
  const initial = read(csv);
  const [before, ...rest] = climateRows(initial);
  const after = { ...before, period: before.period === 60 ? 59 : 60 };
  const changed = climateCsv([after, ...rest]);
  const publish = () => replaceClimate(root, before, after);
  const conflict = (error) => error instanceof ChangedClimate && error.current === undefined;
  const pair = (text) => {
    assert.equal(read(csv), text);
    assert.equal(read(source), climateSource(climateRows(text)));
    assert(!fs.existsSync(lock));
  };
  pair(initial);

  // No marker means an owner may still be starting. Neither writer may
  // read even a malformed CSV until it owns the lock.
  fs.mkdirSync(lock);
  fs.writeFileSync(csv, 'partial');
  assert.throws(publish, (error) => conflict(error) && /天气表正在写入/.test(error.message));
  assert.match(child(generator).stderr, /天气表正在写入/);
  assert.deepEqual(fs.readdirSync(lock), []);
  fs.rmdirSync(lock);

  // A changed CSV with stale generated code must not supply a live row.
  fs.writeFileSync(csv, changed);
  assert.throws(publish, conflict);
  assert(!fs.existsSync(lock));
  fs.writeFileSync(csv, initial);

  // Simulate a non-cooperating edit between the two renames. Roll back
  // only our CSV, preserve the edited source and release our own lock.
  const original = read(source);
  intercept('renameSync', (_, target) => {
    if (target === csv && read(csv) === initial) fs.writeFileSync(source, '// external');
  }, () => assert.throws(publish, conflict));
  assert.equal(read(csv), initial);
  assert.equal(read(source), '// external');
  assert(!fs.existsSync(lock));
  const generated = child(generator);
  assert.equal(generated.status, 0, generated.stderr);
  pair(initial);

  // An editor may change the CSV before or during the source rename.
  // In neither case may we acknowledge a mismatched pair or undo the edit.
  const external = climateCsv([{ ...before, period: before.period === 61 ? 62 : 61 }, ...rest]);
  intercept('writeFileSync', (file) => {
    if (file.startsWith(source + '.')) fs.writeFileSync(csv, external);
  }, () => assert.throws(publish, conflict));
  assert.equal(read(csv), external);
  assert.equal(read(source), original);
  fs.writeFileSync(csv, initial);
  pair(initial);
  const editDuringRename = (_, target) => {
    if (target === source) fs.writeFileSync(csv, external);
  };
  intercept('renameSync', editDuringRename, () => assert.throws(publish, conflict));
  assert.equal(read(csv), external);
  assert.equal(read(source), climateSource(climateRows(changed)));
  assert(!fs.existsSync(lock));
  fs.writeFileSync(csv, initial);
  intercept('renameSync', editDuringRename, () => assert.throws(() => generateClimate(root), conflict));
  assert.equal(read(csv), external);
  fs.writeFileSync(csv, initial);
  pair(initial);

  // The CLI may replace an outdated build but not a newer local edit.
  fs.writeFileSync(source, '// stale');
  intercept('writeFileSync', (file) => {
    if (file.startsWith(source + '.')) fs.writeFileSync(source, '// edited');
  }, () => assert.throws(() => generateClimate(root), conflict));
  assert.equal(read(source), '// edited');
  assert.deepEqual(fs.readdirSync(dirname(source)), ['rift-weather.ts']);
  assert(!fs.existsSync(lock));

  // Links to another checkout must not redirect or truncate a generator
  // write. Simulate that checkout inside the same disposable directory.
  const other = join(root, 'other-generated');
  const otherFile = join(other, 'rift-weather.ts');
  fs.renameSync(dirname(source), other);
  fs.writeFileSync(otherFile, '// another checkout');
  fs.symlinkSync(other, dirname(source), 'dir');
  assert.match(child(generator).stderr, /天气文件必须在项目内/);
  assert.equal(read(otherFile), '// another checkout');
  fs.unlinkSync(dirname(source));
  assert.notEqual(child(generator, '--check').status, 0);
  assert(!fs.existsSync(dirname(source)));
  assert.equal(child(generator).status, 0);
  pair(initial);
  fs.unlinkSync(source);
  fs.symlinkSync(otherFile, source);
  assert.match(child(generator).stderr, /天气文件必须在项目内/);
  assert.throws(publish, /天气文件必须在项目内/);
  fs.unlinkSync(source);
  fs.linkSync(otherFile, source);
  assert.equal(child(generator).status, 0);
  assert.equal(read(otherFile), '// another checkout');
  pair(initial);

  // Both a second workshop and the CLI reach the same files while the
  // first writer has checked the old CSV but has not yet renamed it.
  let collisions = 0;
  intercept('renameSync', (_, target) => {
    if (target !== csv) return;
    collisions++;
    const owners = fs.readdirSync(lock);
    const server = child('--import', 'tsx', '--input-type=module', '-e', `
      import { replaceClimate } from './tools/field-pressure/climate-table.ts';
      replaceClimate('.', ${JSON.stringify(before)}, ${JSON.stringify({ ...after, period: 57 })});
    `);
    for (const result of [server, child(generator)]) {
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /天气表正在写入/);
    }
    const check = child(generator, '--check');
    assert.equal(check.status, 0, check.stderr);
    assert.deepEqual(fs.readdirSync(lock), owners);
    assert.equal(read(csv), initial);
    assert.equal(read(source), original);
  }, publish);
  assert.equal(collisions, 1);
  pair(changed);
  assert.throws(publish, (error) => error instanceof ChangedClimate && error.current?.period === after.period);
  pair(changed);

  // A process exits without finally. Another writer wins recovery after
  // we checked the dead PID, before we remove its unique owner marker.
  const crash = child('--import', 'tsx', '--input-type=module', '-e', `
    import { withClimateLock, tablePath } from './tools/field-pressure/climate-table.ts';
    withClimateLock(tablePath, () => process.exit(23));
  `);
  assert.equal(crash.status, 23, crash.stderr);
  const [dead] = fs.readdirSync(lock);
  const next = dead.replace(/^\d+/, String(process.pid));
  const restore = () => replaceClimate(root, after, before);
  intercept('rmdirSync', (dir) => {
    if (dir === join(lock, dead)) fs.renameSync(dir, join(lock, next));
  }, () => assert.throws(restore, conflict));
  assert.deepEqual(fs.readdirSync(lock), [next]);
  assert.equal(read(csv), changed);
  fs.renameSync(join(lock, next), join(lock, dead));
  restore();
  pair(initial);
  console.log('天气表副本通过未同步拒写、异常回滚、跨进程互斥、外部冲突、链接保护、首次生成、只读核对及失效锁回收。');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
