import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { detectImpact, liveModel, validateRegistry, views } from './atlas.mjs';
import { reconcile, validateLedger } from './migration.mjs';
import { checkInventory, findRecords } from './monitor.mjs';
import { buildOwnership } from './ownership.mjs';

const read=name=>JSON.parse(readFileSync('docs/game-state/'+name,'utf8'));
const start=read('coverage.json').start;

test('历史差异的分类与处理各覆盖原清单一次，归属缺口没有重复计算',()=>{
  const ledger=read('migration.json');
  assert.equal(ledger.total,4488);
  assert.equal(ledger.unowned.length,37);
  assert.equal(Object.keys(ledger.changedEvidence).length,116);
  assert.equal(ledger.scope.length,10);
  assert.equal(ledger.retired.length,4);
  const {files}=buildOwnership({paths:ledger.unowned});
  assert.equal(validateLedger(ledger,start,files).length,37);
  const bad=structuredClone(ledger);
  bad.dispositions[0].count++;
  assert.throws(()=>validateLedger(bad,start,files));
  assert.throws(()=>validateLedger(ledger,'bad',files));
  const inputs={meta:{revision:start},snapshot:{files:{'a.ts':'old','retired.ts':'old'}},
    fingerprints:{'a.ts':'new','data/b.csv':'new'},diagnostics:{errors:[],
      stale:['a.ts','data/b.csv','retired.ts','inventory:data'],unowned:['data: data/b.csv']},evidence:[]};
  const active=[{path:'a.ts',status:'explicit'},{path:'data/b.csv',primary:'B',owners:['B'],status:'rule'}];
  const receipt=reconcile(inputs,active,[]);
  assert.equal(receipt.total,4);
  assert.deepEqual(receipt.assignments,{B:['data/b.csv']});
  assert.equal(validateLedger(receipt,start,active).length,1);
  assert.throws(()=>reconcile(inputs,active.slice(1),[]),/尚未处理/);
});

test('完整扫描能发现缺失和冲突，跨系统模块保留单独归属',()=>{
  const report={issues:[],unowned:[],ambiguous:[]};
  const info=checkInventory(report,{files:[
    {path:'missing',status:'missing'},{path:'new',status:'unowned'},{path:'overlap',status:'ambiguous'},
    {path:'core',shared:true,status:'unowned'},{path:'auto',status:'rule'}]});
  assert.deepEqual(info,{paths:5,shared:1,inferred:1});
  assert.deepEqual(report.unowned.map(x=>x.path),['new']);
  assert.equal(report.ambiguous[0].path,'overlap');
  assert.equal(report.issues[0].severity,'error');
});

test('单功能影响分析不会混入工作区其他变更',()=>{
  const report={changed:['data/arsenal-actions.csv','CLAUDE.md','data/assimilation.csv'],features:[]};
  const result=detectImpact({feature:'COH-F054',report});
  assert.deepEqual(result.direct,['COH-F054']);
  assert.ok(result.dependents.includes('COH-F003'));
  const scoped=detectImpact({feature:'COH-F054',since:'HEAD',report});
  assert.deepEqual(scoped.changedPaths,['data/assimilation.csv']);
});

test('人和 Agent 使用相同的功能、依赖与实测范围，复核不会提升历史结论',()=>{
  const id='COH-F054', entry=findRecords({feature:id})[0];
  const model=liveModel({start,features:[{id,status:'review',review:{paths:['demo.ts']}}],unowned:[],ambiguous:[],issues:[]});
  const {index,html}=views(model,[entry]);
  assert.ok(index.includes('atlas.html#'+id));
  assert.ok(index.includes('1 项功能需要复核'));
  const data=JSON.parse(html.match(/id="atlas-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.health.features.find(x=>x.id===id).status,'review');
  assert.deepEqual(data.guides[0].rules,entry.rules);
  assert.deepEqual(data.evidence,read('evidence.json'));
  assert.equal(Object.values(data.freshness).filter(x=>x.state==='unchanged').length,0);
  assert.ok(entry.related.some(r=>r.id==='COH-F003'&&!r.upstream));
  assert.ok(entry.related.some(r=>r.id==='COH-F008'&&r.upstream));
  assert.ok(findRecords({find:'data/arsenal-actions.csv'}).some(r=>r.id==='COH-F009'));
  model.atlas.project.overview.loop[0].features.push('COH-bad');
  assert.throws(()=>validateRegistry(model),/不存在的功能/);
});
