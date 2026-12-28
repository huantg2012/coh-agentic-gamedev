import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { checkCoverage, reviewCoverage } from './coverage.mjs';
import { checkMaintenance, reviewMaintenance } from './maintenance.mjs';

const dir = 'docs/game-state/';
const source = "export function choose() { return 'gain one'; }";
const prices = n => 'key,value\ngain,' + n + '\n';
const generated = n => '// Generated from data/prices.csv. Do not edit.\nexport const DATA = {"gain":' + n + '} as const;\n';
const pathsOf = list => list.map(row => row.path).sort();

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(),'coverage-')));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const file = p => join(root,p);
  const git = (...args) => execFileSync('git', ['-C',root,'-c','user.name=Test','-c','user.email=qa@example.invalid',
    '-c','core.hooksPath=/dev/null','-c','commit.gpgSign=false', ...args], {encoding:'utf8'}).trim();
  function snapshot() {
    git('add','.');
    git('commit','-qm','fixture');
    return git('rev-parse','HEAD');
  }
  function write(p,value) {
    mkdirSync(dirname(file(p)),{recursive:true});
    writeFileSync(file(p),typeof value === 'string' ? value : JSON.stringify(value));
  }
  git('init','-q');
  write('.gitignore','node_modules/\n');
  mkdirSync(file('node_modules'));
  write(dir+'atlas.json',{featureFiles:['features.json'],evidenceFile:'evidence.json',
    inventory:[{id:'modules',include:['src/**/*.ts']}]});
  write(dir+'ownership.json',{version:1,watch:[{include:['docs/qa/**']}],rules:[
    {id:'owned',primary:'A',reason:'A implementation',include:['src/owned/*.ts']},
    {id:'assets',primary:'A',reason:'A presentation',include:['public/assets/demo/*.png']},
    {id:'tables',primary:'A',reason:'A tables',include:['data/prices-*.csv']},
    {id:'second',primary:'B',reason:'B implementation',include:['src/owned/overlap*.ts']},
  ]});
  const emit = (id, list) => ({id,title:id,sources:list.map(([path,role='code'])=>({path,role}))});
  write(dir+'features.json',[
    emit('A',[['src/a.ts'],['src/shared.ts'],['data/prices.csv','data'],['src/generated/prices.ts'],
      ['docs/guide.md','doc'],['docs/a.md','spec'],['tools/test.ts','test'],['docs/k.md','spec'],['package.json']]),
    emit('B',[['src/b.ts'],['src/shared.ts']]),
    emit('K',[['src/k.ts'],['docs/k.md','spec']]),
  ]);
  write(dir+'knowledge/K.json',{feature:'K',spec:'docs/k.md'});
  write(dir+'evidence.json',[{id:'OLD', revision:'do-not-touch'}]);
  write(dir+'snapshot.json',{files:{ignored:'legacy'}});
  write('package.json',{scripts:{dev:'vite',predev:'node tools/ensure-deps.mjs','state:check':'node previous.mjs'}});
  for (const path of ['src/a.ts','src/b.ts','src/k.ts','src/shared.ts','src/owned/old-location-91.ts']) write(path,source);
  for (const path of ['docs/guide.md','docs/k.md','docs/a.md','tools/test.ts']) write(path,'old');
  write('data/prices.csv',prices(1));
  write('src/generated/prices.ts',generated(1));
  for (let i=0;i<24;i++) write('data/prices-'+i+'.csv',prices(1));
  const start = snapshot();
  write(dir+'coverage.json',{start});
  snapshot();
  const check = options => checkCoverage({root,...options});
  const approve = (review,options) => reviewCoverage({root,feature:'A',reviewed:true,...review,...options});
  return {root,git,file,write,snapshot,start,check,approve};
}

test('unrelated work does not read source contents, recheck a managed spec or block on unowned files', async t => {
  const {check,write} = fixture(t);
  write('README.md','unrelated');
  write('tools/game-state/local.mjs','tool');
  write('docs/k.md','old\n\n[See results](results.md)');
  write('src/k.ts','changed');
  write('src/foreign.ts','unassigned');
  write('src/owned/overlap.ts','ambiguous');
  const r = await check();
  assert.equal(r.exitCode,0);
  assert.ok(r.changed.includes('README.md'));
  assert.equal(r.stats.filesRead,1);
  assert.deepEqual(pathsOf(r.unowned),['src/foreign.ts']);
  assert.deepEqual(pathsOf(r.ambiguous),['src/owned/overlap.ts']);
  assert.deepEqual(r.features.map(f=>f.id),['K']);
  assert.equal(r.features[0].advisory[0].reason,'outside-knowledge');
  assert.equal((await check({feature:'K'})).features[0].review.fingerprint,null);
  assert.equal((await check({full:true})).features.length,3);
});

test('automatic maintenance checks numeric structure, literal whitespace, syntax and generated values', async t => {
  const {check,write,git} = fixture(t);
  write('src/a.ts',"// source only\nexport function choose(){return 'gain one';}");
  write('data/prices.csv',prices(3));
  write('src/generated/prices.ts',generated(3));
  write('docs/guide.md','new guide');
  write('tools/test.ts','new scenario');
  git('add','data/prices.csv','tools/test.ts');
  let result = await check();
  assert.equal(result.exitCode,0);
  assert.deepEqual(result.features[0].automatic.map(r=>r.reason).sort(),['format','material','material','tuning','tuning']);
  write('src/a.ts',source.replace('gain one','gain  one'));
  write('src/generated/prices.ts',generated(4));
  write('docs/a.md','change a rule');
  result = await check();
  assert.equal(result.exitCode,2);
  assert.deepEqual(result.features[0].review.paths,['docs/a.md','src/a.ts','src/generated/prices.ts']);
  write('data/prices.csv','key,value\nother,3\n');
  write('src/a.ts',"export function choose() { return\n 'gain one'; }");
  const changed = (await check()).features[0].review.paths;
  assert.ok(changed.includes('data/prices.csv') && changed.includes('src/a.ts'));
});

test('one selected review cannot accept omitted, stale, unrelated or future edits', async t => {
  const {check,write,file,approve,start,snapshot} = fixture(t);
  const original = ['snapshot','evidence','coverage'].map(p=>readFileSync(file(dir+p+'.json'),'utf8'));
  write('src/a.ts',source.replace('one','two'));
  write('src/b.ts',source.replace('one','four'));
  write('src/shared.ts','export const shared = true;');
  const a = (await check({feature:'A'})).features[0];
  assert.deepEqual(a.review.paths,['src/a.ts','src/shared.ts']);
  await assert.rejects(approve(a.review,{paths:['src/a.ts']}),/指纹/);
  await assert.rejects(approve(a.review,{reviewed:false}),/明确复核/);
  write('src/a.ts',source.replace('one','three'));
  await assert.rejects(approve(a.review),/指纹/);
  assert.ok(!existsSync(file(dir+'coverage/A.json')));
  const fresh = await check();
  const b = fresh.features.find(f=>f.id==='B');
  assert.deepEqual(b.review.paths,['src/b.ts']);
  assert.deepEqual(pathsOf(b.advisory),['src/shared.ts']);
  const record = await approve(fresh.features.find(f=>f.id==='A').review);
  assert.deepEqual(Object.keys(record.approved),['src/a.ts','src/shared.ts']);
  assert.equal((await check({feature:'A'})).exitCode,0);
  write('src/a.ts',source);
  assert.equal((await check({feature:'A'})).exitCode,2,'reverting a reviewed dirty edit is a new change');
  write('src/a.ts',source.replace('one','three'));
  snapshot();
  const historical = await check({feature:'A',since:start});
  assert.equal(historical.exitCode,0);
  assert.deepEqual(pathsOf(historical.features[0].comparison),['src/a.ts','src/shared.ts']);
  assert.deepEqual((await check()).changed,[]);
  assert.equal((await check()).exitCode,2,'B is still pending after commit');
  assert.ok(!existsSync(file(dir+'coverage/B.json')));
  assert.deepEqual(['snapshot','evidence','coverage'].map(p=>readFileSync(file(dir+p+'.json'),'utf8')),original);
});

test('only a byte-exact move with no remaining references is automatic', async t => {
  const {check,git,write} = fixture(t);
  git('mv','src/owned/old-location-91.ts','src/owned/renamed-91.ts');
  const ok = await check();
  assert.equal(ok.exitCode,0);
  assert.deepEqual(ok.features[0].automatic.map(r=>r.reason),['verified-move','verified-move']);
  write('src/importer.ts',"import './owned/old-location-91';");
  assert.equal((await check()).exitCode,2);
  git('mv','src/b.ts','src/renamed.ts');
  const broken = await check({feature:'B'});
  assert.equal(broken.exitCode,1);
  assert.ok(broken.issues.some(issue=>issue.code==='missing-source'));
  assert.equal((await check({feature:'A'})).exitCode,2);
});

test('cold history is batched, cache ignores edited inputs, full audits bypass it', async t => {
  const {check,git,write,snapshot} = fixture(t);
  for (let i=0;i<24;i++) write('data/prices-'+i+'.csv',prices(2));
  snapshot();
  const first = await check();
  assert.equal(first.exitCode,0);
  assert.equal(first.stats.classified,24);
  assert.ok(first.stats.gitCalls<10);
  assert.deepEqual(first.changed,[]);
  const warm = await check();
  assert.equal(warm.stats.cacheHits,24);
  assert.equal(warm.stats.filesRead,0);
  assert.equal(warm.stats.classified,0);
  write('README.md','an unrelated commit');
  snapshot();
  assert.equal((await check()).stats.cacheHits,24);
  write('data/prices-1.csv','key,value\nreplaced,1\n');
  const edit = await check();
  assert.equal(edit.exitCode,2);
  assert.equal(edit.stats.cacheHits,23);
  const audit = await check({full:true});
  assert.equal(audit.stats.cacheHits,0);
  assert.deepEqual(audit.features[0].review,edit.features[0].review);
  assert.equal(audit.features[0].automatic.length,23);
  assert.equal(git('status','--porcelain'),'M data/prices-1.csv');
  snapshot();
  const committed=await check();
  assert.equal(committed.exitCode,2);
  assert.equal(committed.stats.cacheHits,23);
  write(dir+'ownership.json',{version:1,rules:[]});
  assert.equal((await check()).stats.cacheHits,0);
});

test('invalid revisions, feature ids and review scope are never accepted', async t => {
  const {check,write,approve} = fixture(t);
  assert.equal((await check({since:'unknown'})).exitCode,1);
  assert.equal((await check({feature:'unknown'})).exitCode,1);
  assert.equal((await check({paths:['../outside']})).exitCode,1);
  await assert.rejects(approve({paths:[],fingerprint:'none'}),/明确复核/);
  write(dir+'coverage.json',{start:'HEAD'});
  assert.equal((await check()).exitCode,1);
});

test('maintenance hooks do not request a gameplay review, changing the application launcher does', async t => {
  const {check,write} = fixture(t);
  const commands = {dev:'vite',predev:'node tools/ensure-deps.mjs && node tools/game-state/state.mjs auto',
    'state:check':'node tools/game-state/state.mjs check','state:sync':'node tools/game-state/state.mjs sync'};
  write('package.json',{scripts:commands});
  const result = await check();
  assert.equal(result.exitCode,0);
  assert.equal(result.features[0].automatic[0].reason,'maintenance');
  write('package.json',{scripts:{...commands,dev:'run-new-game'}});
  assert.deepEqual((await check()).features[0].review.paths,['package.json']);
});

test('batch asset updates are grouped, ownership stays visible and binary contents are not read', async t => {
  const {check,write} = fixture(t);
  for (let i=0;i<200;i++) {
    write('docs/qa/artifacts/route-demo/frame-'+i+'.png','proof');
    write('public/assets/demo/sprite-'+i+'.png','asset');
  }
  const result = await check();
  assert.equal(result.exitCode,0);
  assert.equal(result.stats.filesRead,0);
  assert.equal(result.materials.length,1);
  assert.equal(result.materials[0].count,200);
  assert.match(result.materials[0].group,/route-demo/);
  assert.equal(result.unowned.length,0);
  assert.equal(result.features[0].id,'A');
  assert.equal(result.features[0].automatic.length,200);
  assert.ok(result.features[0].automatic.every(row=>row.reason==='material'));
});

test('COH-F054 uses the actual CSV generators and its existing knowledge approval only', async t => {
  const {root,file,write,snapshot,check} = fixture(t);
  const feature = 'COH-F054';
  const csv = 'data/assimilation.csv', module = 'src/generated/assimilation-data.ts';
  const family = 'src/generated/assimilation-family-data.ts';
  const scripts = ['tools/csv-codegen/assimilation.mjs','tools/csv-codegen/assimilation-family.mjs'];
  for (const path of [csv, module, family, ...scripts, 'data/assimilation-control-proposal.csv',
    'data/assimilation-control-content-proposal.csv','data/assimilation-family-proposal.csv','data/rift-native-worlds.csv'])
    write(path,readFileSync(new URL('../../'+path,import.meta.url),'utf8'));
  const featureFile = dir+'features.json';
  const list = JSON.parse(readFileSync(file(featureFile)));
  list.push({id:feature,title:'同化',evidence:['OLD'],sources:[{path:csv,role:'data'},{path:module,role:'code'},{path:family,role:'code'}]});
  write(featureFile,list);
  write(dir+'knowledge/'+feature+'.json',{feature,contracts:['ASSIM-01'],contractFile:'tools/contracts.ts',
    spec:'docs/assimilation.md',purpose:'同化',tradeoffs:[],unknowns:[],evidence:['OLD'],journey:[{
      section:'调整',contracts:['ASSIM-01'],code:[csv,module],tests:['tools/test.ts'],proof:['docs/guide.md'],
    }]});
  write('docs/assimilation.md','# 同化\n\n调整\n\n## 调整\n\n- **ASSIM-01** 确认适应与排斥');
  write('tools/contracts.ts',"contract('ASSIM-01',()=>{});");
  write(dir+'coverage.json',{start:snapshot()});
  const audit = () => checkMaintenance({root,feature,full:true});
  const initial = await audit();
  await reviewMaintenance({root,feature,reviewed:true,...initial.features[0].review});
  snapshot();
  const current = readFileSync(file(csv),'utf8');
  const tuned = current.replace(/first_contact_points,(\d+)/,(_,n) => 'first_contact_points,' + (n==='7'?8:7));
  assert.notEqual(tuned,current);
  const priorFamily = readFileSync(file(family),'utf8');
  write(csv,tuned);
  assert.ok((await audit()).issues.some(i=>i.code==='stale-data'));
  for (const script of scripts) execFileSync(process.execPath,[file(script)],{cwd:root});
  for (const script of scripts) execFileSync(process.execPath,[file(script),'--check'],{cwd:root});
  assert.ok(readFileSync(file(family),'utf8') !== priorFamily);
  const detailed = await audit();
  assert.equal(detailed.exitCode,0);
  assert.equal(detailed.features[0].risk,'tuning');
  const global = await check({full:true});
  assert.equal(global.exitCode,0);
  const item = global.features.find(f=>f.id===feature);
  assert.equal(item.review.fingerprint,null);
  assert.ok(item.automatic.some(row=>row.path===family && row.reason==='tuning'));
  assert.ok(item.advisory.every(row=>row.reason!=='outside-knowledge'));
  assert.ok(!existsSync(file(dir+'coverage/'+feature+'.json')));
  write(family,readFileSync(file(family),'utf8').replace('"algorithm": 1','"algorithm": 2'));
  assert.ok((await check({feature})).features[0].advisory.some(row=>row.reason==='outside-knowledge'));
});

test('a temporary worktree revert cannot smuggle an unreviewed commit into a different approval', async t => {
  const {check,write,snapshot,approve} = fixture(t);
  const committed = source.replace('one','unreviewed');
  write('src/a.ts',committed);
  snapshot();
  write('src/a.ts',source);
  write('src/shared.ts','export const unrelated = 2;');
  const audit = (await check({feature:'A'})).features[0];
  assert.deepEqual(audit.review.paths,['src/shared.ts']);
  const first = await approve(audit.review);
  assert.deepEqual(Object.keys(first.approved),['src/shared.ts']);
  write('src/a.ts',committed);
  const restored = (await check({feature:'A'})).features[0];
  assert.deepEqual(restored.review.paths,['src/a.ts']);
  await approve(restored.review);
  snapshot();
  assert.equal((await check({feature:'A'})).exitCode,0);
  write('src/a.ts',source);
  snapshot();
  const reverted = await check({feature:'A'});
  assert.equal(reverted.exitCode,2);
  assert.deepEqual(reverted.features[0].review.paths,['src/a.ts']);
});

test('new, untracked implementation remains individually traceable across removal', async t => {
  const {check,file,write,approve} = fixture(t);
  const path = 'src/owned/new.ts';
  write(path,'export const value = 2;');
  const added = (await check({feature:'A'})).features[0];
  assert.deepEqual(added.review.paths,[path]);
  await approve(added.review);
  rmSync(file(path));
  const removed = (await check({feature:'A'})).features[0];
  assert.equal(removed.required[0].reason,'removed');
  await approve(removed.review);
  assert.equal((await check({feature:'A'})).exitCode,0);
});

test('an indexed function body has one review while its signature and sibling code still matter', async t => {
  const {check,write,approve} = fixture(t);
  write(dir+'knowledge/K.json',{feature:'K',spec:'docs/k.md',journey:[{
    code:['src/shared.ts#choose'],tests:['tools/test.ts'],proof:['docs/guide.md'],
  }]});
  const next = source.replace('gain one','lose one');
  write('src/shared.ts', next);
  const body = (await check({feature:'A'})).features[0];
  assert.equal(body.status,'ok');
  assert.equal(body.advisory[0].reason,'knowledge');
  write('src/shared.ts',next.replace('choose()', 'choose(bonus:number)'));
  assert.equal((await check({feature:'A'})).exitCode,2);
  const extra = ' export function other() { return 1; }';
  write('src/shared.ts', next + extra);
  const sibling = (await check({feature:'A'})).features[0];
  assert.deepEqual(sibling.review.paths,['src/shared.ts']);
  await approve(sibling.review);
  write('src/shared.ts',source+extra);
  assert.equal((await check({feature:'A'})).exitCode,0);
  write('src/shared.ts',source+extra.replace('return 1','return 2'));
  assert.equal((await check({feature:'A'})).exitCode,2);
});

test('different feature approvals do not add per-revision git commands', async t => {
  const {check,write,snapshot,approve} = fixture(t);
  write('src/a.ts','export const a = 1;');
  snapshot();
  const a = await approve((await check({feature:'A'})).features[0].review);
  write('src/b.ts','export const b = 2;');
  snapshot();
  const b = await approve((await check({feature:'B'})).features[0].review,{feature:'B'});
  snapshot();
  assert.notEqual(a.revision,b.revision);
  assert.deepEqual(Object.keys(a.approved),['src/a.ts']);
  assert.deepEqual(Object.keys(b.approved),['src/b.ts']);
  const report = await check({full:true});
  assert.equal(report.exitCode,0);
  assert.equal(report.stats.gitCalls,5);
  write('src/a.ts',source);
  assert.deepEqual((await check()).features.map(f=>f.id),['A']);
});
