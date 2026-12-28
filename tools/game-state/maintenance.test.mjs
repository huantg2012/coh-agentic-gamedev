import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { checkMaintenance, reviewMaintenance } from './maintenance.mjs';

const dir = 'docs/game-state/';
const feature = 'DEMO';
const index = dir + 'knowledge/DEMO.json';
const checkpoint = dir + 'knowledge/DEMO.review.json';
const spec = '# Demo\n\nPurpose\n\n## Cost\n\nDecision\n\n## Unknown\n\nUnknowns\n\n' +
  '## First\n\nFirst lead\n\n- **TEST-01** First rule\n\n## Second\n\nSecond lead\n\n- **TEST-02** Second rule\n';
const main = "import { helper as work } from '@/bridge';\nexport class Hero { play() { return work(); } other() { return 2; } }";
const bridge = "import { leaf } from './leaf'; export function helper() { return leaf(); }";
const moduleText = (n, key = 'rate') => '// Generated from data/example.csv. Do not edit.\nexport const TABLE = {"' + key + '":' + n + '} as const;\n';
const contracts = "contract('TEST-01', () => {}); contract('TEST-02', () => {});";

// Isolated repositories give the check real staged, unstaged, untracked,
// historical and shallow-history cases without using this checkout's index.
async function fixture(t, approve = true) {
  const root = mkdtempSync(join(tmpdir(), 'maintenance-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = path => join(root, path);
  function write(path, value) {
    mkdirSync(dirname(file(path)), { recursive: true });
    writeFileSync(file(path), typeof value === 'string' ? value : JSON.stringify(value));
  }
  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=Test', '-c', 'user.email=qa@example.invalid',
    '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8' }).trim();
  function snapshot() {
    git('add', '.');
    git('commit', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  }
  git('init', '-q');
  write(index, {
    feature, spec: 'docs/spec.md', purpose: 'Demo', tradeoffs: ['Cost'], unknowns: ['Unknown'],
    contracts: ['TEST-01', 'TEST-02'], contractFile: 'tools/contracts.ts', evidence: ['E1'],
    journey: [
      { section: 'First', contracts: ['TEST-01'], code: ['src/main.ts#Hero.play', 'src/api.ts#state.save'],
        tests: ['tools/a.ts'], proof: ['docs/report.md#Checked'] },
      { section: 'Second', contracts: ['TEST-02'], code: ['src/rules.ts#setting', 'data/example.csv', 'src/generated/example.ts'],
        tests: ['tools/b.ts'], proof: ['proof.png'] },
    ],
  });
  write(dir + 'atlas.json', { featureFiles: ['features/sample.json'], evidenceFile: 'evidence.json' });
  write(dir + 'features/sample.json', [{ id: feature, title: 'Demo', evidence: ['E1', 'OLD'], sources: [{path:'prototype-gone'}] }]);
  write('src/main.ts', main);
  write('src/api.ts', 'export const state = { save() { return true; } };');
  write('src/bridge.ts', bridge);
  write('src/leaf.ts', 'export function leaf() { return 1; }');
  write('src/rules.ts', 'export function setting() { return true; }');
  write('data/example.csv', 'key,value\nrate,2\n');
  write('src/generated/example.ts', moduleText(2));
  write('tools/contracts.ts', contracts);
  write('tools/a.ts', 'export {};');
  write('tools/b.ts', 'export {};');
  write('docs/spec.md', spec);
  write('docs/report.md', '# Checked');
  write('proof.png', 'pixel');
  const revision = snapshot();
  write(dir + 'evidence.json', [
    { id: 'E1', revision, sources: [{ path: 'docs/report.md', role: 'doc' }, { path: 'tools/a.ts', role: 'test' }] },
    { id: 'OLD', sources: [{ path: 'prototype-gone', role: 'doc' }] },
  ]);
  snapshot();
  const check = options => checkMaintenance({root, feature, ...options});
  const audit = async () => (await check({full:true})).features[0];
  const record = params => reviewMaintenance({root, feature, reviewed:true, ...params});
  if (approve) {
    await record((await audit()).review);
    snapshot();
  }
  return { root, file, write, git, check, audit, record, snapshot, revision };
}

test('initial review is explicit, complete and pinned to actual content', async t => {
  const { file, audit, write, record } = await fixture(t, false);
  const { review, status } = await audit();
  assert.equal(status, 'review');
  assert.ok(review.paths.includes('src/bridge.ts'));
  assert.ok(!review.paths.includes('src/leaf.ts'));
  assert.ok(!review.paths.includes('prototype-gone'));
  await assert.rejects(record({...review, reviewed:false}), /明确复核/);
  await assert.rejects(record({...review, paths:review.paths.slice(1)}), /指纹/);
  write('src/main.ts', main.replace('work()', 'work() + 1'));
  await assert.rejects(record(review), /指纹/);
  assert.ok(!existsSync(file(checkpoint)));
  const baseline = await record((await audit()).review);
  assert.deepEqual(baseline.indirect, ['src/bridge.ts']);
  assert.equal((await audit()).status, 'ok');
  write('src/main.ts', main);
  assert.equal((await audit()).status, 'review', 'reverting an approved but dirty file must be noticed');
});

test('unrelated files, an old prototype and links outside active excerpts do not review rules', async t => {
  const { check, write, file } = await fixture(t);
  write('src/art.ts', '// unrelated');
  write(dir + 'knowledge/DEMO.html', 'derived');
  write('docs/spec.md', spec + '\n[Further reading](link.md)\n');
  const evidence = JSON.parse(readFileSync(file(dir + 'evidence.json')));
  evidence[1].revision = 'ignored';
  write(dir + 'evidence.json', evidence);
  const result = await check();
  assert.equal(result.exitCode, 0);
  assert.equal(result.stats.parsedFiles, 0);
  assert.equal(result.stats.dependencyFiles, 0);
  assert.deepEqual(result.features[0].affectedRules, []);
  write('docs/spec.md', spec + '\nA changed rule outside the lead.\n');
  assert.equal((await check()).exitCode, 2);
  write('docs/spec.md', spec.replace('Decision', 'Revised decision'));
  assert.deepEqual((await check()).features[0].review.paths, ['docs/spec.md']);
});

test('qualified symbols ignore other functions, but contract-bound imports require review', async t => {
  const { check, write, audit, record, snapshot, revision } = await fixture(t);
  write('src/main.ts', main.replace('return 2', 'return 3'));
  write('src/bridge.ts', bridge + ' export const unrelated = 42;');
  assert.equal((await check()).exitCode, 0);
  assert.equal((await audit()).evidenceState[0].state, 'unchanged');
  write('src/bridge.ts', bridge.replace('leaf()', 'leaf() * 2'));
  const feature = await audit();
  assert.equal(feature.status, 'review');
  assert.deepEqual(feature.affectedRules, ['TEST-01']);
  assert.deepEqual(feature.tests, ['tools/a.ts', 'tools/contracts.ts']);
  assert.deepEqual(feature.proof, ['docs/report.md#Checked']);
  assert.deepEqual(feature.review.paths, ['src/bridge.ts']);
  await record(feature.review);
  snapshot();
  const detail = (await check({since:'HEAD~1'})).features[0];
  assert.equal(detail.status, 'ok');
  assert.deepEqual(detail.affectedRules, ['TEST-01']);
  assert.equal(detail.evidenceState[0].revision, revision);
  assert.deepEqual(detail.evidenceState[0].changed, ['src/bridge.ts']);
  write('src/art.ts', 'export const color = 10;');
  const unrelated = await check();
  assert.deepEqual(unrelated.features[0].affectedRules, []);
  assert.equal(unrelated.stats.dependencyFiles, 0);
  assert.deepEqual(unrelated.features[0].evidenceState[0].changed, ['src/bridge.ts']);
});

test('second-hop changes stay advisory and archived proof is separate from production', async t => {
  const { check, write, git, revision } = await fixture(t);
  write('src/leaf.ts', 'export function leaf() { return 5; }');
  const light = await check();
  assert.equal(light.stats.dependencyFiles, 0);
  assert.equal(light.exitCode, 0);
  assert.deepEqual((await check({since:revision})).features[0].advisories, ['src/leaf.ts']);
  write('tools/a.ts', 'export const next = 1;');
  git('add', 'tools/a.ts');
  write('proof.png', 'new image');
  const report = await check();
  assert.equal(report.stats.dependencyFiles, 0);
  assert.deepEqual(report.features[0].review.paths, ['proof.png', 'tools/a.ts']);
  const {state,changed,archiveChanged} = report.features[0].evidenceState[0];
  assert.equal(state, 'unchanged');
  assert.deepEqual(changed, []);
  assert.deepEqual(archiveChanged, ['proof.png', 'tools/a.ts']);
  assert.deepEqual((await check({paths:['tools/a.ts']})).changed,['tools/a.ts']);
});

test('missing files, wrong owners, comments, non-call assertions and missing headings cannot pass', async t => {
  const { check, file, write, record } = await fixture(t);
  const before = readFileSync(file(checkpoint));
  write('src/main.ts', 'class Other { play() {} } // Hero.play');
  write('src/api.ts', "const state = {notSave() {return 'state.save()'}};");
  write('docs/report.md', '# Removed\n\n```\n# Checked\n```');
  write('tools/contracts.ts', "contract('TEST-02'); // contract('TEST-01', () => {})");
  renameSync(file('proof.png'), file('moved.png'));
  const result = await check();
  assert.equal(result.exitCode, 1);
  assert.deepEqual(result.issues.filter(i => i.code === 'missing-symbol').map(i => i.symbol).sort(), ['Checked','Hero.play','state.save']);
  assert.equal(result.issues.filter(i => i.code === 'contract-mismatch').length, 2);
  assert.ok(result.issues.some(i => i.code === 'missing-file' && i.path === 'proof.png'));
  assert.ok(result.changed.includes('moved.png'));
  await assert.rejects(record({fingerprint:'bad', paths:[]}), /修复引用/);
  assert.deepEqual(readFileSync(file(checkpoint)), before);
});

test('numeric tuning is nonblocking only for matching data, generated wrapper and keys', async t => {
  const { check, write } = await fixture(t);
  write('data/example.csv','key,value\nrate,3\n');
  const stale = await check();
  assert.equal(stale.exitCode, 1);
  assert.ok(stale.issues.some(i => i.code === 'stale-data'));
  write('src/generated/example.ts', moduleText(3));
  const result = await check();
  assert.equal(result.exitCode, 0);
  assert.equal(result.features[0].risk, 'tuning');
  assert.deepEqual(result.features[0].affectedRules, ['TEST-02']);
  assert.equal(result.features[0].evidenceState[0].state, 'changed');
  write('data/example.csv','key,value\nother,3\n');
  write('src/generated/example.ts', moduleText(3,'other'));
  assert.equal((await check()).exitCode, 2);
});

test('unknown revisions fail explicitly or fall back to aggregate comparison when Git history is absent', async t => {
  const { file, write, check } = await fixture(t);
  assert.equal((await check({since:'nonexistent'})).exitCode, 1);
  renameSync(file('.git'), file('history'));
  const result = await check();
  assert.equal(result.exitCode, 0);
  assert.equal(result.features[0].evidenceState[0].state, 'unknown');
  assert.ok(result.stats.dependencyFiles > 0);
  write('src/api.ts', 'export const state = { save() { return false; } };');
  assert.equal((await check()).exitCode, 2);
});

test('undeclared rules, lost evidence and files outside the project are hard errors', async t => {
  const { file, write, check } = await fixture(t);
  const knowledge = JSON.parse(readFileSync(file(index)));
  knowledge.journey[1].contracts = ['TEST-01'];
  assert.ok((await check({knowledge})).issues.some(i => i.code === 'contract-coverage'));
  assert.equal((await check({knowledge:{...knowledge, evidence:['missing']}})).exitCode, 1);
  renameSync(file('proof.png'), file('old.png'));
  symlinkSync(import.meta.filename, file('proof.png'));
  assert.equal((await check()).exitCode, 1);
});

test('an explicit comparison includes approved rule, test, evidence and index changes without reopening them', async t => {
  const { check, write, audit, record, snapshot, file } = await fixture(t);
  async function round(path, body, expectedRules) {
    const from = (await check()).features[0];
    assert.equal(from.status, 'ok');
    write(path, body);
    const before = await audit();
    assert.equal(before.status, 'review');
    await record(before.review);
    snapshot();
    const comparison = await check({since:'HEAD~1'});
    assert.equal(comparison.exitCode, 0);
    assert.deepEqual(comparison.features[0].affectedRules, expectedRules);
  }
  await round('tools/a.ts','export const a = 1;', ['TEST-01']);
  await round('proof.png','new scan', ['TEST-02']);
  await round('docs/spec.md',spec.replace('Purpose','Changed purpose'), ['TEST-01','TEST-02']);
  const k = JSON.parse(readFileSync(file(index)));
  k.journey[0].title = 'New title';
  await round(index,k,['TEST-01','TEST-02']);
  const e = JSON.parse(readFileSync(file(dir + 'evidence.json')));
  e[0].limitations = 'Updated scope';
  await round(dir + 'evidence.json', e, ['TEST-01','TEST-02']);
  e[1].limitations = 'An unrelated archive';
  write(dir + 'evidence.json',e);
  assert.deepEqual((await check({since:'HEAD'})).features[0].affectedRules, []);
});
