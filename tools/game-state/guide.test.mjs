import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync,mkdtempSync,rmSync,writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadModel } from '../../.agents/skills/game-state/scripts/game-state.mjs';
import { describe,trace } from './guide.mjs';
import { batchModel,views } from './atlas.mjs';

test('the player journey and agent lookup share active rules, references and evidence',()=>{
  const doc=describe('COH-F054');
  for(const [id,rule] of Object.entries(doc.rules)){
    const match=trace(doc,id);
    assert.deepEqual(match.rules,{[id]:rule});
    assert.ok(rule && match.journey.length);
    for(const s of match.journey){
      assert.ok(s.lead && s.contracts.includes(id));
      for(const ref of [...s.code,...s.tests,...s.proof]){
        assert.ok(trace(doc,ref).journey.includes(s),ref);
      }
    }
  }
  assert.equal(trace(doc,'unknown#something').matched,false);
  assert.equal(trace(doc,doc.evidence.at(-1).id).journey.length,doc.journey.length);
  assert.equal(doc.decisions[0].entries.at(-1).id,'DEC-232');
  assert.ok(doc.decisions[0].entries.some(e=>e.id==='DEC-228'));
  // Screenshots and archived route comparisons may come from different versions.
  for (const path of doc.journey.flatMap(step=>step.photos)) {
    assert.ok(doc.proofIndex[path]?.caption, path);
    assert.ok(doc.evidence.some(e=>e.id===doc.proofIndex[path].id),path);
  }
  const comparison=doc.journey.flatMap(step=>step.proof).find(file=>file.endsWith('/comparison.json'));
  assert.ok(doc.evidence.some(e=>e.id===doc.proofIndex[comparison]?.id),comparison);
});

test('batch comparison agrees with game-state on changed, missing, unchanged and unknown sources',t=>{
  const root=mkdtempSync(join(tmpdir(),'atlas-check-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',['-C',root,'-c','user.name=QA','-c','user.email=qa@example.invalid','-c','core.hooksPath=/dev/null','-c','commit.gpgSign=false',...args],{encoding:'utf8'}).trim();
  const write=(name,data)=>writeFileSync(join(root,name),typeof data==='string'?data:JSON.stringify(data));
  git('init','-q');
  const dir='docs/game-state/';
  mkdirSync(join(root,dir),{recursive:true});
  const doc=describe('COH-F054');
  const paths=['src.ts','照片 1.png','new.ts','same.csv'];
  for(const file of paths.filter(p=>p!=='new.ts'))write(file,'old');
  git('add','.');git('commit','-qm','initial');
  const revision=git('rev-parse','HEAD');
  write('src.ts','edited');write('new.ts','added');
  write(dir+'atlas.json',{schemaVersion:1,project:{id:'test',title:'test',summary:'test'},domains:[{id:'loop',title:'test',note:'test',coverage:'mapped'}],
    evidenceFile:'records.json',featureFiles:['features.json'],constraints:[],inventory:[]});
  const features=paths.map((path,i)=>({id:i?'F'+i:doc.id,domain:'loop',title:'test',summary:'test',delivery:'dev',work:'active',entryPoints:[],
    dependsOn:[],unknowns:[],sources:[{path,role:'code'}],evidence:['E'+i]}));
  write(dir+'features.json',features);
  write(dir+'records.json',features.map((f,i)=>({id:'E'+i,revision:i===3?'unknown':revision,kind:'source',result:'pass',date:'2026-10-01',
    scope:'test',limitations:'test',sources:f.sources})));
  const expected=loadModel(root),actual=batchModel(root);
  assert.deepEqual(actual.diagnostics.errors,[]);
  assert.deepEqual(actual.fingerprints,expected.fingerprints);
  assert.deepEqual(actual.diagnostics.stale,expected.diagnostics.stale);
  for(const [id,e] of Object.entries(expected.evidenceFreshness)){
    assert.equal(actual.evidenceFreshness[id].state,e.state);
    assert.deepEqual(actual.evidenceFreshness[id].changed,e.changed);
  }
  const {index,html}=views(actual,[doc]);
  assert.ok(index.includes('atlas.html#'+doc.id));
  assert.ok(!index.includes('knowledge/'+doc.id+'.html'));
  const page=JSON.parse(html.match(/id="atlas-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(page.guides[0].id,doc.id);
  assert.equal(page.guides[0].journey.length,doc.journey.length);
  assert.equal(page.features[0].id,doc.id);
  assert.equal(html.includes(root),false);
});
