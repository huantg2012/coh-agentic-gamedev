import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { checkMaintenance, reviewMaintenance } from './maintenance.mjs';
import { describe, generate, ids, trace } from './guide.mjs';

const {values:flags,positionals:[action]}=parseArgs({allowPositionals:true,options:{
  feature:{type:'string'},since:{type:'string'},find:{type:'string'},json:{type:'boolean'},
  full:{type:'boolean'},reviewed:{type:'boolean'},fingerprint:{type:'string'},auto:{type:'boolean'}
}});
const {feature,since}=flags;
const contracts = id => execFileSync(process.execPath,['--import','tsx',describe(id).contractFile],{
  stdio:'inherit',env:{...process.env,TSX_TSCONFIG_PATH:'tools/contam-preview/tsconfig.json'}
});
function print(report) {
  if(flags.json) return console.log(JSON.stringify(report,null,2));
  for(const item of report.features){
    console.log(item.id, item.risk, item.affectedRules.join(' '));
    if(item.review.paths.length)console.log(item.review.paths.join('\n'));
    if(item.advisories?.length)console.log('间接关联，供参考',item.advisories.join(' '));
    if(item.tests.length) console.log('建议复跑',item.tests.join(' '));
    for(const e of item.evidenceState) console.log('历史证据',e.id,e.revision.slice(0,9),e.state,e.changed.join(' '));
    if(item.review.fingerprint&&item.status==='review') console.log('复核指纹',item.review.fingerprint);
  }
  for(const i of report.issues)console.log(i.severity,i.path||'',i.message);
}
async function run(){
  if (action==='trace'){
    const records=(feature?[feature]:ids()).map(id=>trace(describe(id),flags.find)).filter(d=>d.matched);
    if(flags.json)console.log(JSON.stringify(records,null,2));
    else for(const d of records){
      console.log(d.id,d.title,d.purpose,'\n',d.spec,d.contractFile);
      for(const [id,text] of Object.entries(d.rules))console.log(id,text);
      for(const s of d.journey)console.log('\n'+s.title,s.contracts.join(' '),'\n'+[...s.code,...s.tests,...s.proof].join('\n'));
      for(const e of d.evidence)console.log(e.id,e.revision,e.limitations);
      console.log('关联系统',d.related.map(f=>f.id+' '+f.title).join('、'));
    }
    if(!records.length){if(!flags.json) console.log('未找到对应的玩法导览。');return 2;}
    return 0;
  }
  if(!['guard','guide','review','audit'].includes(action))throw Error('需要 guard、guide、review、audit 或 trace');
  const full=flags.full||action!=='guard';
  const report=await checkMaintenance({feature,since,full});
  if(action==='audit'||report.status==='error'){print(report);return report.exitCode;}
  if(action==='review'){
    if(!feature||!flags.reviewed||!flags.fingerprint||since)throw Error('复核前请用 state:audit 核对变更，指定 --feature、--reviewed 与 --fingerprint');
    contracts(feature);
    await reviewMaintenance({feature,reviewed:true,paths:report.features[0].review.paths,fingerprint:flags.fingerprint});
    console.log('已记录本功能复核范围。历史证据版本和全局基线保持不变。');
    return runGuide(await checkMaintenance({feature,full:true}),false,true);
  }
  if(action==='guard'&&since)throw Error('查看版本影响请运行 state:audit -- --since <版本>');
  if(action==='guard'&&!full&&!since&&report.status==='ok'&&!report.features.some(f=>f.affectedRules.length)&&
    !report.changed.some(p=>/^(tools\/game-state\/|docs\/game-state\/|docs\/design-notes\/assimilation-worlds\.html|data\/rift-|src\/generated\/rift-)/.test(p)))return 0;
  return runGuide(report,action==='guard');
}
async function runGuide(report,check,verified=false) {
  for(const f of report.features) {
    if(!verified)contracts(f.id);
    await generate(f.id,{since,check:check&&!since,report});
  }
  if(report.exitCode===2){
    print(report);
    console.warn('请核对受影响的环节。npm run state:audit 可查看复核范围。');
  }else console.log(check?'玩法导览和自动断言一致。':'已按当前规则生成离线导览。');
  return report.exitCode;
}
try{process.exitCode=await run();}catch(e){console.error(e.message);process.exitCode=1;}
// The regular game build is advisory. The dedicated guard and feature suite are strict.
if(flags.auto&&action==='guard'&&process.exitCode){
  console.warn('Game State 发现需要处理的变动。运行 npm run state:audit 查看范围，构建继续。');
  process.exitCode=0;
}
