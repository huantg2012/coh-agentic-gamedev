// Standalone projection of the official primary-v2 rules. No scene, storage,
// forecast generation or game bootstrap is reachable from the offline page.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { runInNewContext } from 'node:vm';
import { build, transformSync } from 'esbuild';

const project = fileURLToPath(new URL('../../', import.meta.url));
const calculator = 'docs/design-notes/assimilation-worlds.html';
const rulesBlock = /<script id="rules">[\s\S]*?<\/script>/g;
const read = (root, path) => readFileSync(join(root, path), 'utf8');

// These flat tables use the same unquoted columns as their production readers.
function records(text, name) {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const keys = header.split(',');
  if (new Set(keys).size !== keys.length || !lines.length) throw Error(name + ' 表头或数据为空');
  return lines.map((line, i) => {
    const values = line.split(',');
    if (values.length !== keys.length) throw Error(name + ' 第 ' + (i + 2) + ' 行列数不符');
    return Object.fromEntries(keys.map((key,j) => [key,values[j]]));
  });
}

function readRules(csv) {
  const values = {};
  for (const {key,value} of records(csv,'assimilation.csv')) {
    if (!key || !/^[a-z_]+$/.test(key) || key in values || !value?.trim()
        || !Number.isFinite(+value) || +value < 0) throw Error('同化参数无效或重复 ' + key);
    values[key] = +value;
  }
  return values;
}

// Read each generated module directly from disk. Import caching must not hide
// CSV/TS drift when a watcher regenerates the guide twice in the same process.
function generated(root, name) {
  const source = read(root,'src/generated/' + name + '.ts');
  const {code} = transformSync(source,{loader:'ts',format:'cjs'});
  return structuredClone(runInNewContext(code+'\nmodule.exports',{module:{}}));
}

function snapshot(root) {
  const csv = name => records(read(root,'data/' + name + '.csv'), name);
  const rule = readRules(read(root, 'data/assimilation.csv'));
  const ids = csv('rift-world-selection')[0].departure_world.split('|');
  const worlds = csv('rift-native-worlds');
  const names = ids.map(id => worlds.find(row => row.world_id===id)?.label);
  if (ids.length!==3 || new Set(ids).size!==3 || !names.every(Boolean))
    throw Error('同化试算需要三个已登记的开放世界');
  const labels = Object.fromEntries(csv('rift-expedition-grades').map(row => [row.grade_id,row.label]));
  const encounters = csv('rift-field-encounters');
  const grades = Object.fromEntries(csv('rift-field-pressure').map(({grade,sight,damage}) => {
    const air = encounters.find(row => row.grade===grade)?.fieldSightPercent;
    if (!labels[grade] || ![air,sight,damage].every(n => Number.isFinite(+n) && +n>0))
      throw Error('缺少档位或巡兵数据 ' + grade);
    return [grade,{fieldSightPercent:+air, sight:+sight, damage:+damage}];
  }));

  const stale = [];
  const check = (source, runtime, file) => {
    if (!isDeepStrictEqual(source,runtime)) stale.push('src/generated/'+file+'.ts 与策划表不一致');
  };
  check(rule,generated(root,'assimilation-data').ASSIMILATION_RULES,'assimilation-data');
  check(ids,generated(root,'r100-world-selection').R100_WORLD_SELECTION_POLICY.departureWorlds,'r100-world-selection');
  const native = generated(root,'r100-native-worlds').R100_NATIVE_WORLDS;
  check(names,ids.map(id=>native.find(world=>world.id===id)?.label),'r100-native-worlds');
  const expedition = generated(root,'rift-expedition-grade-data').R100_EXPEDITION_GRADES;
  check(labels,Object.fromEntries(expedition.map(row=>[row.grade_id,row.label])),'rift-expedition-grade-data');
  const {FIELD_PRESSURE,FIELD_CURVES} = generated(root,'rift-field-pressure');
  check(grades,Object.fromEntries(FIELD_PRESSURE.map(({grade,sight,damage}) =>
    [grade,{fieldSightPercent:FIELD_CURVES[grade]?.fieldSightPercent,sight,damage}])),'rift-field-pressure');
  return {rule,ids,names,grades,labels,stale};
}

// Only the read-side inputs used by getHealingPreview/getAssimilationAdjustment.
// Supplying a hypothetical return keeps eligibility, caps and projected shares
// inside the real preview functions without importing any mutable game manager.
const ledger = `
let sample;
export function useReturn(value) { sample=value; }
export const gameState = {
  getAssimilation:()=>sample.total, getAssimilationSources:()=>sample.sources,
  getAssimilationPrimary:()=>null, getAssimilationOpportunity:()=>sample.offer,
  getModule:()=>({hp:sample.hp}), getHealingCycles:()=>0
};
export const inventoryStore={getRun:()=>sample.run,hasFrameTransaction:()=>false};
export const saveManager={hasPendingSave:()=>false};
export const growthSystem={getLevel:()=>0}, impactSystem={getForecastReading:()=>null};
export const contaminantSystem=null,projectItemForPlayer=null,stabilityTracker=null,tideSystem=null;
`;

const adapter = `
import {ASSIMILATION_RULES as rule} from '@/generated/assimilation-data';
import {R100_WORLD_SELECTION_POLICY} from '@/generated/r100-world-selection';
import {primaryCandidates,resolvePrimaryAssimilation,getPrimaryModulators,assimilationPerMinute} from '@/systems/assimilation-system';
import {previewPrimary,resolvePrimary,emptyAssimilationProgress} from '@/managers/assimilation-progress';
import {getAssimilationAdjustment,getHealingPreview} from '@/managers/healing-cycle';
import {forecastPrimarySight,forecastPrimaryPatrolSight} from '@/systems/rift-sight';
import {riftMetres} from '@/config/rift-distance';
import {round2} from '@/systems/arsenal/events';
import {useReturn} from 'trial:ledger';
import {grades,labels,names} from 'trial:tables';

const ids = R100_WORLD_SELECTION_POLICY.departureWorlds;
const sum = a=>a.reduce((n,v)=>n+v,0);
function sources(a) {
  const worlds={};
  a.forEach((v,i)=>{if(v>0) worlds[ids[i]]=v;});
  return {version:1,worlds,unattributed:0};
}
const candidates = a=>primaryCandidates(sources(a)).map(id=>ids.indexOf(id));
function preview(current,a) {
  const next=previewPrimary(sources(current?.a??[]),ids[current?.primary]??null,sources(a));
  const group=next.candidates.map(id=>ids.indexOf(id));
  return {a,group,primary:next.primary===null?null:ids.indexOf(next.primary),pending:next.primary===null && group.length>1};
}
function confirmBody(current,a,random) {
  const next=preview(current,a);
  if(!next.pending) return next;
  const seed=Math.floor(random()*0x100000000);
  const state={...emptyAssimilationProgress(seed),primary:ids[current?.primary]??null};
  const chosen=resolvePrimary(state,sources(current?.a??[]),sources(a));
  return {...next,primary:ids.indexOf(chosen.primary),pending:false};
}
function measure(a,primary,world,grade,pollution) {
  const effect=resolvePrimaryAssimilation(sources(a),ids[primary]??null,ids[world]);
  return {...effect,
    sight:riftMetres(forecastPrimarySight(grade,pollution,effect)),
    patrol:riftMetres(forecastPrimaryPatrolSight(grade,effect)),
    perception:effect.perceptionFactor,speed:effect.speedFactor,
    speedWithPollution:getPrimaryModulators(pollution,effect).speedMult,
    hit:effect.friendly?0:round2(grades[grade].damage*effect.damageFactor)};
}
function choices(a,from,trip,broken) {
  const run={id:'offline',baseSettled:true,status:'settled',outcome:'extract',kindlingGained:trip==='none'?0:1};
  const offer=trip==='none'?null:{runId:run.id,worldId:ids[from],searches:trip==='one'?1:2,impactOccurred:trip!=='first'};
  useReturn({run,offer,sources:sources(a),total:sum(a),hp:broken?0:rule.healing_purifier_min_hp});
  const actions=[];
  function add(id,view,target) {
    if(view.available) actions.push({id,target,a:ids.map(id=>view.sources.worlds[id]??0)});
  }
  add('deepen',getAssimilationAdjustment('deepen'),from);
  ids.forEach((id,i)=>add('target'+i,getAssimilationAdjustment('target',id),i));
  add('broad',getHealingPreview());
  return actions;
}
function cost(id,opportunity=true) {
  if(id==='keep')return '不消耗归返机会或薪柴。';
  if(id==='broad')return '净化点承受一次冲击，薪柴 0。潮汐与供奉推进。'+(opportunity?'本次归返机会失效。':'');
  return '归返机会 1 次，薪柴 0，无额外冲击。';
}
export {rule,ids,names,labels,grades,sum,candidates,preview,confirmBody,measure,choices,cost,assimilationPerMinute};
`;

async function compile(root, tables) {
  const {rule,ids,grades,labels,names} = tables;
  const pressure = Object.entries(grades).map(([grade,data])=>({grade,...data}));
  const modules = new Map([
    ['@/generated/assimilation-data', 'export const ASSIMILATION_RULES='+JSON.stringify(rule)],
    ['@/generated/r100-world-selection', 'export const R100_WORLD_SELECTION_POLICY='+JSON.stringify({departureWorlds:ids})],
    ['@/generated/rift-field-pressure', 'export const FIELD_PRESSURE='+JSON.stringify(pressure)+',FIELD_CURVES='+JSON.stringify(grades)],
    ['trial:tables','export const {grades,labels,names}='+JSON.stringify({grades,labels,names})],
    ['trial:ledger',ledger],
  ]);
  const result = await build({
    absWorkingDir:root, stdin:{contents:adapter,resolveDir:root}, bundle:true,write:false,
    globalName:'assimilationModel',format:'iife',target:'es2020',minify:true,charset:'utf8',
    plugins:[{name:'offline-assimilation',setup(builder) {
      builder.onResolve({filter:/.*/},args=>{
        let path = args.path;
        if (args.importer.endsWith('/managers/healing-cycle.ts') && /^@\/(managers|systems)\//.test(path)
          && path!=='@/systems/assimilation-system') path='trial:ledger';
        if (modules.has(path)) return {path,namespace:'trial'};
        // round2 is independent of the arsenal catalog. Exclude the catalog's
        // initializers so the simulator neither ships nor executes that subsystem.
        if (args.importer.endsWith('/arsenal/events.ts') && path.startsWith('./'))
          return {path:resolve(dirname(args.importer),path+'.ts'),sideEffects:false};
      });
      builder.onLoad({filter:/.*/,namespace:'trial'},args=>({contents:modules.get(args.path)}));
    }}],
  });
  const code = result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
  const model = runInNewContext(code+'\nassimilationModel');
  const script = '// Generated by tools/game-state/assimilation-model.mjs. Edit the CSV or TS sources.\n'+
    code+'const {rule,ids,names,labels,grades,sum,candidates,preview,confirmBody,measure,choices,cost}=assimilationModel;';
  return {script,model};
}

function summarize(model) {
  const {ids,names,rule,labels,measure,choices,candidates,cost} = model;
  const home=ids.indexOf('crystal-fibre'), away=ids.indexOf('cinder-ridge');
  if (home<0 || away<0) throw Error('84 点示例需要晶化林床与余烬脊');
  // The fixed player and encounter are the assumptions of the design example,
  // not a reconstruction of a run, changing armour or following the tide.
  const body = Array.from(ids,(_,i)=>i===home?84:0);
  const actions = choices(body,home,'two',false);
  const condition = names[home]+'同化 84 点，搜满两处、带柴且经历归返冲击，净化器可用。下一地为'+
    names[away]+'，'+labels.severe+'，当前污染 15，生命 100，无甲、无额外减伤。';
  const rows = [['keep','保留'],['deepen','深化'],['target','定向疗愈'],['broad','广谱疗愈']].map(([id,label])=>{
    const a = id==='keep' ? body : actions.find(item=>item.id===(id==='target'?'target'+home:id))?.a;
    if (!a) throw Error('84 点示例无法模拟 '+label);
    const primary=candidates(a)[0]??null;
    const local=measure(a,primary,home,'severe',15), foreign=measure(a,primary,away,'severe',15);
    const status=m=>m.friendly?'友好':m.lethal?'致命排斥':m.relation==='neutral'?'无主源':
      m.relation==='matched'?'同源适应':'异源排斥';
    return {id,label,points:local.points,home:status(local),away:status(foreign),speed:foreign.speed*100,
      hit:foreign.hit,twice:Math.max(0,100-2*foreign.hit),cost:cost(id),
      sight:local.sight,patrol:local.patrol,awayPatrol:foreign.patrol,pollution:foreign.pollutionFactor};
  });
  const opening = {first:rule.first_contact_points,one:body[home]-choices(body,home,'one',false)
    .find(item=>item.id==='target'+home).a[home],purifier:rule.healing_purifier_min_hp,visits:rule.directed_visits,
    ...Object.fromEntries(Object.keys(labels).map(grade=>[grade,model.assimilationPerMinute(grade)]))};
  return {condition,rows,opening};
}

function comparisons(now,previous) {
  const metrics=(a,b,items)=>items.map(([key,label,unit=''])=>{
    const format = value => {
      if (typeof value==='string') return value;
      if (!Number.isFinite(value)) throw Error('试算缺少有效数值 '+key);
      return Number(value.toFixed(4));
    };
    return {key,label,unit,previous:b?format(b[key]):null,current:format(a[key])};
  });
  const examples = now.rows.map((row,i)=>({
    id:row.id,title:row.label,condition:now.condition,
    metrics:metrics(row,previous?.rows[i],[
      ['points','林床同化','点'],['home','回到林床'],['sight','林床视距','米'],['patrol','林床巡兵察觉','米'],
      ['away','前往余烬脊'],['awayPatrol','余烬脊巡兵察觉','米'],['pollution','新增污染','倍'],
      ['speed','相对移速','%'],['hit','巡兵一击','点'],['twice','两击后生命','点'],['cost','消耗']
    ])
  }));
  examples.push({id:'exposure',title:'接触与归返',condition:'无同化抗性。定向疗愈示例按林床 84 点、搜一处带薪柴归返且已受冲击计算。',
    metrics:metrics(now.opening,previous?.opening,[
      ['first','首次深入','点'],['low','低档满污久留','点/分钟'],['medium','中档满污久留','点/分钟'],
      ['severe','重档满污久留','点/分钟'],['one','单处定向疗愈','点'],['purifier','疗愈最低完整度','点'],['visits','自主去向','次']
    ])});
  return examples;
}

export async function buildAssimilationModel({root=project,previousCsv=null}={}) {
  root=resolve(root);
  const tables=snapshot(root);
  const {script,model}=await compile(root,tables);
  const template=read(root,calculator);
  if (template.match(rulesBlock)?.length!==1) throw Error('找不到唯一的同化计算区块');
  const html=template.replace(rulesBlock,()=>'<script id="rules">\n'+script+'\n</script>');
  const now=summarize(model);
  const before=previousCsv?.trim()?readRules(previousCsv):null;
  const changes=before ? Array.from(new Set([...Object.keys(tables.rule),...Object.keys(before)]))
    .filter(key=>before[key]!==tables.rule[key])
    .map(key=>({key,previous:before[key]??null,current:tables.rule[key]??null})) : [];
  const possible=before && Object.keys(tables.rule).every(key=>Object.hasOwn(before,key));
  const previous=possible ? summarize((await compile(root,{...tables,rule:before})).model) : null;
  const comparisonNote=!before?'未提供历史同化表，仅展示当前试算。':
    !possible?'历史同化表缺少现行主源参数，无法在同一条件下比较。':
    '使用现行规则、巡兵与档位数据，仅替换两版同化参数。结果用于比较调参影响。';
  const example={condition:now.condition,rows:now.rows.map(row=>Object.fromEntries(Object.entries(row)
    .map(([key,v])=>[key,typeof v==='number'?Number(v.toFixed(4)):v])))};
  return {html,example,comparisons:comparisons(now,previous),changes,comparisonNote,stale:tables.stale};
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const {html,stale}=await buildAssimilationModel();
  if (process.argv.includes('--check')) {
    if (html!==read(project,calculator)) stale.push('试算页已过期，运行 node tools/game-state/assimilation-model.mjs 同步');
    if (stale.length) throw Error(stale.join('\n'));
  } else {
    writeFileSync(join(project,calculator),html);
    if (stale.length) console.warn(stale.join('\n'));
  }
  console.log('同化试算页已与正式规则和 CSV 同步。');
}
