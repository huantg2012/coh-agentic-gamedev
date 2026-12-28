// The temporary fixture owns every changed input. No game startup or player state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { buildAssimilationModel } from './assimilation-model.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const page = 'docs/design-notes/assimilation-worlds.html';
const csv = 'data/assimilation.csv';
const read = file=>readFileSync(join(root,file),'utf8');
function load(html) {
  const script = html.match(/<script id="rules">([\s\S]*?)<\/script>/);
  assert.ok(script);
  return runInNewContext(script[1]+'\nassimilationModel');
}

test('the checked-in page and same-version guide agree without side effects', async () => {
  const current=await buildAssimilationModel({previousCsv:read(csv)});
  assert.ok(current.html===read(page),'Regenerate the offline page');
  assert.deepEqual(current.stale,[]);
  assert.deepEqual(current.changes,[]);
  for (const c of current.comparisons) for (const m of c.metrics) assert.equal(m.previous,m.current);
  const sim=load(current.html);
  const home=sim.ids.indexOf('crystal-fibre'), away=sim.ids.indexOf('cinder-ridge');
  const start=sim.ids.map((_,i)=>i===home?84:0);
  const options=sim.choices(start,home,'two',false);
  for (const row of current.example.rows) {
    const a=row.id==='keep'?start:options.find(x=>x.id===(row.id==='target'?'target'+home:row.id)).a;
    const winner=sim.candidates(a)[0]??null;
    const projection=sim.measure(a,winner,away,'severe',15);
    assert.equal(row.hit,projection.hit);
    assert.equal(row.points,projection.points);
    assert.equal(row.speed,Number((projection.speed*100).toFixed(4)));
    assert.equal(row.cost,sim.cost(row.id));
  }
});

test('a historical table changes only the comparison, never the live trial', async () => {
  const live=load(read(page));
  const tweak=live.rule.foreign_damage_gain+1;
  const historical=read(csv).replace(/^foreign_damage_gain,.*$/m,'foreign_damage_gain,'+tweak);
  const result=await buildAssimilationModel({previousCsv:historical});
  assert.equal(result.html===read(page),true);
  assert.deepEqual(result.changes,[{key:'foreign_damage_gain',previous:tweak,current:live.rule.foreign_damage_gain}]);
  const metrics=result.comparisons.find(c=>c.id==='keep').metrics;
  assert.ok(metrics.find(m=>m.key==='hit').previous > metrics.find(m=>m.key==='hit').current);
  assert.equal(metrics.find(m=>m.key==='speed').previous,metrics.find(m=>m.key==='speed').current);
  const partial=await buildAssimilationModel({previousCsv:'key,value\nmaximum,100\n'});
  assert.match(partial.comparisonNote,/无法/);
  assert.ok(partial.comparisons.every(c=>c.metrics.every(m=>m.previous===null)));
  await assert.rejects(()=>buildAssimilationModel({previousCsv:read(csv)+'\nmaximum,101'}));
});

// Link only untouched source trees. The fixture edits its own copies of the
// calculator, two CSVs and one TS unit conversion, never a symlink target.
test('source edits propagate in one refresh; stale generated types are reported', async t => {
  const isolated=mkdtempSync(join(tmpdir(),'coh-assimilation-'));
  t.after(()=>rmSync(isolated,{recursive:true,force:true}));
  const path=file=>join(isolated,file);
  for(const dir of ['src/config','data','docs/design-notes']) mkdirSync(path(dir),{recursive:true});
  for(const dir of ['generated','managers','systems','generation','utils','types'])
    symlinkSync(join(root,'src',dir),path('src/'+dir),'dir');
  for(const table of ['assimilation','rift-native-worlds','rift-world-selection','rift-expedition-grades','rift-field-pressure','rift-field-encounters'])
    copyFileSync(join(root,'data',table+'.csv'),path('data/'+table+'.csv'));
  const distance='src/config/rift-distance.ts';
  for(const file of ['tsconfig.json','src/config/constants.ts',distance,page])
    copyFileSync(join(root,file),path(file));
  const rebuild=()=>buildAssimilationModel({root:isolated,previousCsv:read(csv)});
  const first=await rebuild();
  assert.deepEqual(first.stale,[]);
  writeFileSync(path(csv),read(csv).replace(/^foreign_damage_gain,.*$/m,'foreign_damage_gain,0'));
  const pressure='data/rift-field-pressure.csv';
  const file=read(pressure).trim().split(/\r?\n/);
  const col=file[0].split(',').indexOf('damage');
  const edited=file.map(line=>{
    const fields=line.split(',');
    if (fields[0]==='severe') fields[col]=String(Number(fields[col])+1);
    return fields.join(',');
  });
  writeFileSync(path(pressure),edited.join('\n'));
  const tuned=await rebuild();
  assert.equal(tuned.stale.length,2);
  assert.ok(tuned.stale.some(v=>v.includes('assimilation-data.ts')));
  assert.ok(tuned.stale.some(v=>v.includes('rift-field-pressure.ts')));
  const updated=load(tuned.html);
  assert.equal(updated.rule.foreign_damage_gain,0);
  assert.equal(updated.grades.severe.damage,load(first.html).grades.severe.damage+1);
  assert.equal(tuned.example.rows[0].hit,updated.grades.severe.damage);
  writeFileSync(path(page),tuned.html);
  assert.ok((await rebuild()).html===tuned.html,'Re-rendering must not duplicate the generated block');
  writeFileSync(path(distance),read(distance).replace('units / riftUnitsPerMetre','2 * units / riftUnitsPerMetre'));
  const changed=await rebuild();
  assert.ok(Math.abs(changed.example.rows[0].sight-tuned.example.rows[0].sight*2)<.0002,
    'Changing the TS function must update both the guide and trial without changing the generator');
  assert.notEqual(load(changed.html).measure([84,0,0],0,0,'severe',15).sight,
    updated.measure([84,0,0],0,0,'severe',15).sight);
});
