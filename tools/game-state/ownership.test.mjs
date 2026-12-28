import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildOwnership } from './ownership.mjs';

const project = fileURLToPath(new URL('../../',import.meta.url));
const byPath = model => new Map(model.files.map(file => [file.path,file]));
const gameState = 'docs/game-state/';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'ownership-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  function write(path,value='') {
    mkdirSync(dirname(join(root,path)),{recursive:true});
    writeFileSync(join(root,path),typeof value === 'string' ? value : JSON.stringify(value));
  }
  write(gameState+'atlas.json',{
    featureFiles:['features.json'],evidenceFile:'evidence.json',
    inventory:[{id:'screens',include:['src/**/*.ts'],exclude:['src/ignored/**']}],
    constraints:[{source:{path:'docs/decision.md'},featureIds:['A']}],
  });
  const shared = {path:'src/kit/shared.ts',role:'code'};
  write(gameState+'features.json',[
    {id:'A',sources:[shared],evidence:['case']},
    {id:'B',sources:[shared,{path:'src/kit/explicit.ts',role:'test'}],evidence:['case']},
  ]);
  write(gameState+'knowledge/A.json',{feature:'A'});
  write(gameState+'knowledge/A.review.json',{feature:'A',revision:'old'});
  write(gameState+'evidence.json',[{id:'case',sources:[
    {path:'docs/qa/log.md',role:'doc'},{path:'src/untested.ts',role:'code'}
  ]}]);
  const rule = {
    id:'kit',primary:'A',related:['B'],include:['src/kit/*.ts'],exclude:['src/kit/ignored.ts'],
    reason:'读取物件和装备。'
  };
  const setRules = rules => write(gameState+'ownership.json',{
    version:1,rules,watch:[{include:['docs/qa/**','docs/art/**']},{scan:true,include:['src/**/*.js']}]
  });
  setRules([rule,
    {id:'old',primary:'B',include:['src/kit/old-?.ts'],reason:'旧入口。'},
    {id:'proof',primary:'B',include:['docs/qa/artifacts/kit-*/**'],scan:false,reason:'试装截图。'},
  ]);
  const load = paths => buildOwnership({root,paths});
  return {root,write,rule,setRules,load};
}

test('已登记来源优先，重叠规则不能靠顺序指定归属，删除后仍能追溯', t => {
  const {write,load} = fixture(t);
  for (const path of ['src/kit/shared.ts','src/kit/explicit.ts','src/kit/new.ts','src/kit/old-1.ts',
    'src/kit/ignored.ts','src/kit/nested/unknown.ts','src/ignored/file.ts','src/untested.ts',
    'docs/qa/log.md','docs/decision.md','src/extra.js']) write(path);
  const full = load(), files = byPath(full);
  assert.deepEqual(full.knowledge,[{feature:'A',id:'A'}]);
  assert.deepEqual(files.get('src/kit/shared.ts').owners,['A','B']);
  assert.equal(files.get('src/kit/shared.ts').primary,'A');
  assert.equal(files.get('src/kit/explicit.ts').primary,'B');
  assert.equal(files.get('src/kit/explicit.ts').role,'test');
  assert.equal(files.get('src/kit/new.ts').match,'rule');
  assert.deepEqual(files.get('src/kit/new.ts').owners,['A','B']);
  assert.equal(files.get('src/kit/old-1.ts').match,'ambiguous');
  assert.deepEqual(files.get('src/kit/old-1.ts').rules,['kit','old']);
  assert.equal(files.get('src/kit/old-1.ts').primary,null);
  assert.equal(files.get('src/kit/ignored.ts').match,'unowned');
  assert.equal(files.get('src/kit/nested/unknown.ts').match,'unowned');
  assert.equal(files.has('src/ignored/file.ts'),false);
  assert.equal(files.get('src/extra.js').scope,'watch');
  assert.equal(files.get('src/untested.ts').match,'unowned');
  assert.equal(files.get('docs/qa/log.md').origin,'evidence');
  assert.deepEqual(files.get('docs/qa/log.md').owners,['A','B']);
  assert.equal(files.get('docs/qa/log.md').primary,null);
  assert.equal(files.get('docs/decision.md').role,'decision');
  assert.deepEqual(full.inventory[0].unowned,[
    'src/kit/ignored.ts','src/kit/nested/unknown.ts','src/kit/old-1.ts','src/untested.ts'
  ]);
  const changes = load(['src/kit/gone.ts','src/kit/new.ts','src/kit/new.ts','unrelated.md']);
  assert.deepEqual(changes.inventory[0].files,['src/kit/new.ts']);
  assert.equal(changes.files.length,2);
  const [gone,added] = changes.files;
  assert.equal(gone.status,'missing');
  assert.equal(gone.match,'rule');
  assert.equal(gone.primary,'A');
  assert.deepEqual(added,files.get(added.path));
});

test('增量目录只检查传入路径，美术和 QA 按批次聚合，空集合不当作全量扫描', t => {
  const {load,write} = fixture(t);
  const changes = ['docs/art/workshop/exp01/model.png','docs/art/workshop/exp02/model.png',
    'docs/qa/artifacts/kit-v2/frames/frame.png','docs/qa/artifacts/another/trace.json'];
  for (const path of changes) write(path);
  assert.deepEqual(load([]).files,[]);
  assert.equal(load([]).features.length,2);
  assert.ok(load().files.every(f => !changes.includes(f.path)));
  const [a,b,loose,proof] = load(changes).files;
  assert.equal(a.group,b.group);
  assert.equal(a.role,'art');
  assert.equal(loose.scope,'watch');
  assert.equal(loose.group,'docs/qa/artifacts/another');
  assert.equal(loose.risk,'low');
  assert.deepEqual(proof.owners,['B']);
  assert.equal(proof.role,'art');
});

test('拒绝无理由、无效、覆盖全域或者指向项目外的归属规则', t => {
  const {rule,setRules,load} = fixture(t);
  for (const [override,message] of [
    [{reason:''},/理由/],[{primary:'gone'},/未知功能/],[{risk:'unknown'},/风险/],
    [{include:['src/**/*.ts']},/过宽/],[{include:['data/*.csv']},/过宽/],
    [{include:['src/../data/*.csv']},/路径/],
  ]) {
    setRules([{...rule,...override}]);
    assert.throws(() => load([]),message);
  }
  setRules([rule, rule]);
  assert.throws(() => load([]),/重复/);
  setRules([rule]);
  assert.throws(() => load(['../src/kit/gone.ts']),/路径/);
});

test('原清单的界面和策划表可追溯至负责人，并保留相邻领域的边界', () => {
  const ledger = JSON.parse(readFileSync(join(project,gameState+'migration.json'),'utf8'));
  const files = byPath(buildOwnership({root:project}));
  assert.equal(ledger.unowned.length,37);
  for (const path of ledger.unowned) {
    const row = files.get(path);
    assert.ok(row?.primary,path);
    assert.ok(['rule','explicit'].includes(row.status),path);
    assert.equal(row.role,path.endsWith('.csv') ? 'data' : 'code',path);
    if (row.match === 'rule') assert.ok(row.reason?.trim(),path);
  }
  // The two example tables are consumed by cases.ts, not by melee.ts.
  for (const [path,id] of [
    ['data/arsenal-builds.csv','COH-F051'],['data/arsenal-routes.csv','COH-F051'],
    ['data/arsenal-combos.csv','COH-F009'],['data/arsenal-weapon-affixes.csv','COH-F022'],
    ['data/arsenal-tool-modes.csv','COH-F021'],['data/arsenal-armor-bases.csv','COH-F055'],
    ['data/rift-titans.csv','COH-F013'],['data/rift-creature-lod.csv','COH-F040'],
    ['src/ui/dom/gear-controls.ts','COH-F024'],['src/ui/dom/gear-receipt.ts','COH-F036'],
    ['src/ui/dom/boundary-styles.ts','COH-F045'],['src/ui/dom/rift-loading.ts','COH-F005']
  ]) assert.equal(files.get(path).primary,id,path);
  for (const path of ['data/rift-field-pressure.csv','data/rift-field-encounters.csv']) {
    assert.equal(files.get(path).primary,'COH-F013',path);
    assert.ok(files.get(path).owners.includes('COH-F054'),path);
  }
});

test('同类新增来源按规则归属，未知功能仍提醒，使用增量时不漏新证据', () => {
  const paths = ['data/arsenal-weapon-future.csv','data/example-fauna.csv','src/ui/dom/battle-hud-compact.ts',
    'src/systems/unknown-module.ts','data/unrelated.csv','docs/qa/artifacts/assimilation-demo/check.png',
    'docs/qa/assimilation-demo.md','README-unrelated.md'];
  const files = byPath(buildOwnership({root:project,paths}));
  assert.equal(files.get(paths[0]).primary,'COH-F022');
  assert.equal(files.get(paths[1]).primary,'COH-F015');
  assert.equal(files.get(paths[2]).primary,'COH-F032');
  for (const path of paths.slice(3,5)) {
    assert.equal(files.get(path).match,'unowned');
    assert.equal(files.get(path).risk,'high');
  }
  for (const path of paths.slice(5,7)) {
    assert.equal(files.get(path).primary,'COH-F054');
    assert.equal(files.get(path).risk,'low');
  }
  assert.equal(files.has(paths.at(-1)),false);
});

test('共享基础设施逐项标记，不给通用基础设施虚构归属或掩盖同目录的新文件', () => {
  const paths = ['src/core/event-bus.ts','src/core/new-game-rule.ts'];
  const files = byPath(buildOwnership({root:project,paths}));
  const bus = files.get(paths[0]);
  assert.equal(bus.shared,true);
  assert.equal(bus.scope,'watch');
  assert.equal(bus.match,'unowned');
  assert.equal(bus.risk,'high');
  assert.deepEqual(bus.owners,[]);
  assert.equal(files.get(paths[1]).shared,undefined);
  assert.equal(files.get(paths[1]).match,'unowned');
});
