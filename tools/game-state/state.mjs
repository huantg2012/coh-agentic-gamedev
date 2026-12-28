import {parseArgs} from 'node:util';
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {accept,inspect,findRecords} from './monitor.mjs';
import {describe,buildGuide,ids,read,save} from './guide.mjs';
import {batchModel,detectImpact,liveModel,views} from './atlas.mjs';
import {refreshTuning} from './refresh.mjs';

const {values:flags,positionals:[action]}=parseArgs({allowPositionals:true,options:{
  feature:{type:'string'},since:{type:'string'},find:{type:'string'},json:{type:'boolean'},
  full:{type:'boolean'},reviewed:{type:'boolean'},fingerprint:{type:'string'}
}});
const {feature,since}=flags;
const auto=action==='auto';
const mapPath='docs/game-state/atlas.html';
const log=(...args)=>{if(!flags.json)console.log(...args);};
const output=value=>console.log(JSON.stringify(value,null,2));
function run(...args){
  execFileSync(process.execPath,args,{stdio:flags.json?'pipe':'inherit',
    env:{...process.env,TSX_TSCONFIG_PATH:'tools/contam-preview/tsconfig.json'}});
}
function print(report){
  if(flags.json)return output(report);
  const changed=new Set(report.changed);
  const draw=(rows,label)=>{if(rows?.length)log(label,rows.length,rows.slice(0,5).map(r=>r.path??r).join(' '),rows.length>5?'…':'');};
  for(const f of report.features){
    const outside=f.advisory?.filter(x=>x.reason==='outside-knowledge'&&(flags.full||changed.has(x.path)));
    const automatic=f.automatic?.filter(x=>changed.has(x.path));
    if(!feature&&f.status==='ok'&&!automatic?.length&&!f.affectedRules?.length&&!outside?.length&&!f.comparison?.length)continue;
    log(f.id,f.title||'',f.risk??f.status,(f.affectedRules??[]).join(' '));
    draw(f.review?.paths,f.status==='review'?'本次复核':'影响路径');draw(automatic,'自动分类');draw(f.comparison,'版本关联');
    draw(outside,'导览未直接覆盖');draw(f.advisories,'间接关联');draw(f.tests,'建议复跑');
    for(const e of f.evidenceState??[])log('历史证据',e.id,e.revision.slice(0,9),e.state,e.changed.join(' '));
    if(f.review?.fingerprint&&f.status==='review')log('复核指纹',f.review.fingerprint);
  }
  if(report.inventory)log('已检查来源',report.inventory.paths,'项，其中自动归属',report.inventory.inferred,'项，共享基础模块',report.inventory.shared,'项。');
  const materials=report.materials?.map(m=>m.paths.filter(p=>changed.has(p)).length).filter(Boolean);
  if(materials?.length)log('新增或修改的美术和验证资料',materials.length,'组，共',materials.reduce((a,b)=>a+b,0),'项。');
  draw(report.shared?.filter(r=>flags.full||changed.has(r.path)),'跨系统基础模块有变动，请核对使用方');
  draw(report.unowned,'无法确定功能');draw(report.ambiguous,'归属冲突');
  for(const i of report.issues)log(i.severity,i.path||'',i.message);
  log(`需复核 ${report.features.filter(f=>f.status==='review').length} 项功能，未归属 ${report.unowned.length} 项，归属冲突 ${report.ambiguous.length} 项。`);
}

function search(){
  const records=findRecords(flags);
  if(flags.json)output(records);
  else for(const d of records){
    log(d.id,d.title,d.purpose);
    if(d.journey){
      log(d.spec,d.contractFile);
      for(const [id,text] of Object.entries(d.rules))log(id,text);
      for(const s of d.journey)log('\n'+s.title,s.contracts.join(' '),'\n'+[...s.code,...s.tests,...s.proof].join('\n'));
      for(const e of d.evidence)log(e.id,e.revision,e.limitations);
      log('关联系统',d.related.map(f=>f.id+' '+f.title).join('、'));
    }else{
      log('关联功能',d.dependsOn.join(' '));
      if(flags.find||feature)log(d.paths.join('\n'));
    }
  }
  if(!records.length)log('未找到对应的登记。');
  return records.length?0:2;
}
const runContracts=id=>run('--import','tsx',describe(id).contractFile);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function savedMap(){
  const page=read(mapPath);
  const blob=page.match(/id="atlas-data">([\s\S]+?)<\/script>/);
  if(!blob)throw Error('地图缺少嵌入的系统资料，请执行 npm run state:view');
  return {...JSON.parse(blob[1]),failed:page.includes('id="stale-view" role="alert"')};
}
function flagStale(){
  // Retain the last working reader and any local edits when building fails.
  if(!existsSync(mapPath))return;
  const page=read(mapPath);
  const next=page.replace('id="stale-view" hidden role="alert"','id="stale-view" role="alert"');
  if(next!==page)save(mapPath,next);
}

async function publish(report,{check=false,indexOnly=false,compare,scoped=false,verified}={}){
  const docs=[];
  for(const id of ids()){
    if(scoped&&feature!==id)continue;
    if(indexOnly){docs.push(describe(id));continue;}
    if(id!==verified)runContracts(id);
    docs.push(await buildGuide(id,{check,since:compare,report}));
  }
  if(scoped){
    for(const d of docs)if(!same(savedMap().guides.find(x=>x.id===d.id),d))
      throw Error(d.id+' 的导览已过期，请执行 npm run state:sync');
    return;
  }
  const model=liveModel(report);
  const {index,html}=views(model,docs,{indexOnly});
  if(!indexOnly)save(compare?'docs/game-state/atlas.local.html':mapPath,html,check);
  if(!compare)save('docs/game-state/INDEX.md',index,check);
}

async function main(){
  if(action==='trace')return search();
  if(action==='history'){
    const receipt=JSON.parse(read('docs/game-state/migration.json'));
    if(flags.json)output(receipt);
    else{
      log('历史来源核账',receipt.revision,receipt.total);
      for(const g of receipt.groups)log(g.label,g.count);
      log('\n同一批变化的处理结果');
      for(const g of receipt.dispositions)log(g.label,g.count);
      log('原清单中的',receipt.unowned.length,'项漏登已分配给',Object.keys(receipt.assignments).length,'项功能。');
    }
    return 0;
  }
  if(!['view','index','guard','auto','check','audit','impact','sync','review'].includes(action))throw Error('未知操作');
  if(since&&!['audit','impact','view'].includes(action))throw Error('请使用 state:audit、state:view 或 state:impact 对照历史版本。');
  if(feature&&['view','sync','index','auto'].includes(action))throw Error('地图统一发布。单项检查请使用 state:audit -- --feature 功能号。');
  if(action==='sync'){
    run('tools/csv-codegen/assimilation.mjs');
    run('tools/csv-codegen/assimilation-family.mjs');
  }
  let prior;
  if(auto){
    try {prior=savedMap();} catch { /* Regenerate the missing or malformed offline view. */ }
    refreshTuning(prior?.guides?.find(d=>d.id==='COH-F054')?.tuningStamp);
  }
  const full=flags.full||['audit','review','view','sync','index'].includes(action);
  const report=await inspect({feature:action==='impact'?undefined:feature,full,since});
  if(report.status==='error'){print(report);return 1;}
  if(action==='impact'){output(detectImpact({feature,since,report}));return 0;}
  if(action==='audit'||action==='check'){
    if(action==='check'&&flags.full&&!feature){
      liveModel(report);
      const model=batchModel('.');
      if(model.diagnostics.errors.length)throw Error(model.diagnostics.errors.join('\n'));
      const ignored=spawnSync('git',['check-ignore','--stdin','-z'],{
        input:Object.keys(model.fingerprints).join('\0')+'\0',encoding:'utf8',maxBuffer:32*1024*1024});
      if(ignored.status!==1)throw Error(ignored.stderr||'共享来源被 Git 忽略，请改为登记归档或本机记录 '+ignored.stdout.split('\0').join(' '));
      report.registry={features:model.features.length,evidence:model.evidence.length,
        historical:model.diagnostics.warnings,legacyDifferences:model.diagnostics.stale.length};
      log('登记功能',model.features.length,'项，历史证据',model.evidence.length,'条。');
      for(const w of model.diagnostics.warnings)log(w);
    }
    print(report);return report.exitCode;
  }
  if(action==='review'){
    if(ids().includes(feature))runContracts(feature);
    await accept(report,flags);
    log('已仅更新该功能的复核记录。证据版本不变。');
    const current=await inspect({full:true});
    if(current.status==='error'){
      flagStale();
      log('另有来源错误，暂缓重新发布全图。');
    }else try { await publish(current,{verified:feature}); }
    catch(e){flagStale();throw Error('本项已复核。全图暂未刷新。'+e.message);}
    return 0;
  }
  if(report.exitCode||auto&&(report.shared?.length||report.features.some(f=>f.advisory?.some(r=>
    r.reason==='outside-knowledge'&&report.changed.includes(r.path)))))print(report);
  if(auto&&!prior?.failed&&prior?.meta?.fingerprint&&existsSync('docs/game-state/INDEX.md')&&
     prior.meta.fingerprint===liveModel(report).meta.fingerprint)return report.exitCode;
  await publish(report,{check:action==='guard',scoped:action==='guard'&&!!feature,indexOnly:action==='index',compare:since});
  if(report.exitCode)log('运行 npm run state:audit 查看受影响的功能。');
  return report.exitCode;
}
try{process.exitCode=await main();}catch(e){console.error(e.message);process.exitCode=1;}
if(auto&&process.exitCode){
  if(process.exitCode===1)try{flagStale();}catch(e){console.warn(e.message);}
  console.warn('Game State 存在待处理的改动。请查看 state:audit。游戏流程继续。');
  process.exitCode=0;
}
