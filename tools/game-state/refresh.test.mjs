import assert from 'node:assert/strict';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import test from 'node:test';

// Exercise the real generators in an isolated working directory. The test
// never edits sources or requires a local Git checkout for the fixture.
test('连续调参及撤销都能同步，手改和表结构变化不会被自动覆盖', t=>{
  const root=mkdtempSync(join(tmpdir(),'knowledge-tuning-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const csv='data/assimilation.csv',file='src/generated/assimilation-data.ts';
  const read=p=>readFileSync(join(root,p),'utf8'),write=(p,body)=>writeFileSync(join(root,p),body);
  for(const path of [csv,file,'src/generated/assimilation-family-data.ts','tools/game-state/refresh.mjs',
    'tools/csv-codegen/assimilation.mjs','tools/csv-codegen/assimilation-family.mjs',
    'data/assimilation-control-proposal.csv','data/assimilation-control-content-proposal.csv',
    'data/assimilation-family-proposal.csv','data/rift-native-worlds.csv']){
    mkdirSync(join(root,dirname(path)),{recursive:true});
    copyFileSync(path,join(root,path));
  }
  const refresh=(stamp='')=>execFileSync(process.execPath,['--input-type=module','-e',
    'import {tuningStamp,refreshTuning} from '+JSON.stringify(pathToFileURL(join(root,'tools/game-state/refresh.mjs')).href)+
    '; refreshTuning(process.argv[1]); console.log(tuningStamp())',stamp],
    {cwd:root,encoding:'utf8',stdio:'pipe'}).trim();
  const source=read(csv),before=read(file),initial=refresh();
  let stamp=initial;
  for(const value of [4.2,4.1]){
    write(csv,source.replace(/^foreign_damage_gain,.+$/m,'foreign_damage_gain,'+value));
    stamp=refresh(stamp);
    assert.ok(read(file).includes('"foreign_damage_gain": '+value));
    assert.equal(refresh(),stamp);
  }
  write(csv,source);
  assert.equal(refresh(stamp),initial);
  assert.equal(read(file),before);
  write(csv,source+'new_option,1\n');
  assert.throws(()=>refresh(initial));
  assert.equal(read(file),before);
  write(csv,source);
  write(file,before+'// local work\n');
  assert.throws(()=>refresh(initial));
  assert.equal(read(file),before+'// local work\n');
});
