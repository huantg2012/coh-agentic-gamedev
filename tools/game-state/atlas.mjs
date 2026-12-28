// Use the existing game-state schema, inventory, diagnostics and impact traversal.
// COH has tens of thousands of revision/path pairs. Read their blob
// IDs in one Git process instead of materialising a copy of every old asset.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync,existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { impact,loadModel } from '../../.agents/skills/game-state/scripts/game-state.mjs';
import { renderMap } from './map.mjs';
import { buildOwnership } from './ownership.mjs';
import { describe,read } from './guide.mjs';
import { tuningStamp } from './refresh.mjs';
import {validateLedger} from './migration.mjs';

export function batchModel(root) {
  // First run only the framework's offline source scan. Restore the caller's
  // Git context before querying revisions. Never update the global snapshot.
  const prior=process.env.GIT_DIR;
  let model;
  try {
    process.env.GIT_DIR=resolve(root,'docs/game-state/atlas.json');
    model=loadModel(root);
  }finally{
    if(prior===undefined)delete process.env.GIT_DIR;
    else process.env.GIT_DIR=prior;
  }
  if(model.diagnostics.errors.length)return model;
  const git=(args,input)=>execFileSync('git',['-C',root,...args],{input,encoding:'utf8',maxBuffer:64*1024*1024});
  model.meta.revision=git(['rev-parse','HEAD']).trim();
  const algorithm=git(['rev-parse','--show-object-format']).trim();
  const groups=new Map(),keys=new Set();
  for(const e of model.evidence){
    if(!/^[a-f0-9]{7,40}$/.test(e.revision))continue;
    const code=new Set(model.features.filter(f=>f.evidence.includes(e.id))
      .flatMap(f=>f.sources.filter(s=>['code','data','art','audio'].includes(s.role)).map(s=>s.path)));
    groups.set(e,code);
    keys.add(e.revision+'^{commit}');
    for(const file of code)keys.add(e.revision+':'+file);
  }
  const requests=[...keys];
  const out=git(['cat-file','--batch-check=%(objectname) %(objecttype)'],requests.join('\n')+'\n').trimEnd().split('\n');
  if(out.length!==requests.length)throw Error('历史文件比对响应不完整');
  const objects=new Map(requests.map((key,i)=>[key,out[i]]));
  const blobs=new Map();
  for(const [e,paths] of groups){
    if(!objects.get(e.revision+'^{commit}').endsWith(' commit'))continue;
    const changed=[...paths].filter(file=>{
      if(!blobs.has(file)){
        const bytes=readFileSync(resolve(root,file));
        blobs.set(file,createHash(algorithm).update('blob '+bytes.length+'\0').update(bytes).digest('hex')+' blob');
      }
      return objects.get(e.revision+':'+file)!==blobs.get(file);
    });
    model.evidenceFreshness[e.id]={state:changed.length?'changed':'unchanged',
      note:changed.length?'关联实现已变，需重新判断历史证据的适用范围':'登记的关联实现未变，仍仅证明原范围',changed};
  }
  const states=Object.values(model.evidenceFreshness);
  const count=s=>states.filter(e=>e.state===s).length;
  const d=model.diagnostics;
  d.warnings=d.warnings.filter(w=>!w.startsWith('历史证据适用性'));
  if(count('changed')||count('unknown'))d.warnings.push(`历史证据适用性：${count('changed')} 条关联实现已变化，${count('unknown')} 条无法按版本比较。基线不改变此判断。`);
  return model;
}

const directory='docs/game-state/';
const registry = name => JSON.parse(read(directory+name));
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const unique = entries => [...new Set(entries)].sort();
const reason = {rule:'规格或决策有改动', implementation:'实现有改动',removed:'原有来源已移除'};
const names = {unknown:'待核实',production:'已接入',design:'设计阶段',dev:'开发工具',retired:'停用'};

// These inputs can affect the offline reader without changing a registered
// gameplay principle. Include them even after a branch switch or a revert.
const presentationInputs = [
  ...['guide.html','guide.mjs','reader.js','map.css','map.html','map.js','map.mjs','assimilation-model.mjs']
    .map(name=>'tools/game-state/'+name),
  ...['rift-field-pressure','rift-field-encounters','rift-world-selection','rift-native-worlds','rift-expedition-grades']
    .map(name=>'data/'+name+'.csv'),
  ...['rift-field-pressure','r100-world-selection','r100-native-worlds','rift-expedition-grade-data']
    .map(name=>'src/generated/'+name+'.ts'),
  'docs/design-notes/assimilation-worlds.html',
];

export function validateRegistry({atlas,features,evidence}){
  const checkIds = (items,subject)=>{
    const keys=new Set(items.map(x=>x.id));
    if(keys.size!==items.length||items.some(x=>!x.id))throw Error(subject+' 的编号重复或缺失');
    return keys;
  };
  const ids=checkIds(features,'功能'),records=checkIds(evidence,'证据'),domains=checkIds(atlas.domains,'领域');
  const check=(id,owner)=>{if(!ids.has(id))throw Error(owner+' 引用了不存在的功能 '+id);};
  const {loop,growth,experience,sources}=atlas.project.overview;
  for(const s of [...loop,...growth,...experience])for(const id of s.features)check(id,s.title);
  for(const s of sources)if(!existsSync(s.path))throw Error('全貌来源缺失 '+s.path);
  for(const f of features){
    if(!domains.has(f.domain))throw Error(f.id+' 缺少领域');
    for(const id of f.dependsOn)check(id,f.id);
    for(const id of f.evidence)if(!records.has(id))throw Error(f.id+' 缺少证据 '+id);
  }
  const decisions=checkIds(atlas.constraints,'决策');
  for (const c of atlas.constraints){
    for(const id of c.featureIds)check(id,c.id);
    if(c.status==='superseded'&&(!decisions.has(c.supersededBy)||c.id===c.supersededBy))
      throw Error(c.id+' 的替代决策无效');
  }
}

// Keep historical provenance separate from the active review queue. A render
// never upgrades an old observation or reruns the full historical comparison.
export function liveModel(report,ownership=buildOwnership()){
  const {atlas,features,files,inventory}=ownership;
  const ledger=registry('migration.json'), evidence=registry(atlas.evidenceFile);
  validateRegistry({atlas,features,evidence});
  const resolved=validateLedger(ledger,report.start,files);
  const byId=new Map(features.map(f=>[f.id,f]));
  const groups=new Map();
  function collect(title,path){
    if(!groups.has(title))groups.set(title,new Set());
    groups.get(title).add(path);
  }
  const unowned=new Set([...report.unowned,...report.ambiguous].map(row=>row.path));
  for(const row of files){
    if(row.status==='missing')throw Error('登记的来源已不存在 '+row.path);
    if(row.shared){collect('跨系统基础模块',row.path);continue;}
    if(row.status==='unowned'||row.status==='ambiguous'){
      if(row.scope==='watch'&&!unowned.has(row.path))collect('扩展扫描发现的旧来源，尚未确认归属',row.path);
      else unowned.add(row.path);
      continue;
    }
    if(row.status==='rule'){
      collect(row.group||'按目录或文件名归属',row.path);
      for(const id of row.owners){
        const f=byId.get(id);
        if(f&&!f.sources.some(s=>s.path===row.path))
          f.sources.push({path:row.path,role:row.role,note:'自动归属 · '+row.group});
      }
    }
  }
  const status=features.map(({id})=>{
    const f=report.features.find(x=>x.id===id);
    return {id,status:f?.status??'ok',paths:f?.status==='ok'?[]:f?.review?.paths??[],
      reasons:unique([...(f?.required??[]).map(r=>reason[r.reason]||r.reason),
        ...report.issues.filter(i=>i.feature===id).map(i=>i.message)])};
  });
  const health={features:status,unowned:unique(unowned),
    migration:ledger.groups.map(({label,count})=>({label,count})),
    dispositions:ledger.dispositions.map(({label,count})=>({label,count})),
    groups:[{title:'旧清单中的文件已匹配功能',count:resolved.length,paths:resolved.map(r=>r.path)},
      ...[...groups].map(([title,rows])=>({title,count:rows.size,paths:unique(rows)}))]};
  const evidenceFreshness={};
  for(const e of evidence){
    const current=report.features.flatMap(f=>f.evidenceState||[]).find(x=>x.id===e.id);
    const changed=ledger.changedEvidence[e.id]===e.revision;
    const state=current?.state??(changed?'changed':'unknown');
    const note=current?({unchanged:'登记的实现与记录一致，仅证明原范围',changed:'实现有变化，需重核范围',unknown:'无法核对该版本'})[state]:
      changed?'历史核账已发现相关实现变化，待复核':'保留原验证范围，当前适用性未确认';
    evidenceFreshness[e.id]={state,note,changed:current?.changed??[]};
  }
  const diagnostics={errors:[],unowned:health.unowned,stale:[],warnings:atlas.domains
    .filter(d=>d.coverage==='unreviewed').map(d=>'领域尚未核对 · '+d.title)};
  const fingerprint=digest([atlas,features,evidence,health,evidenceFreshness,tuningStamp(),
    presentationInputs.map(p=>digest(read(p))),
    report.features.filter(f=>f.inputDigest).map(f=>[f.id,f.inputDigest,describe(f.id).decisions])]);
  const featureLocations=Object.fromEntries(atlas.featureFiles.flatMap(file=>registry(file).map(f=>[f.id,file])));
  return {atlas,features,evidence,evidenceFreshness,featureLocations,health,inventory,diagnostics,
    meta:{revision:report.start,fingerprint,atlasPath:directory+'atlas.json',linkPrefix:'../../'}};
}

export function views(model,entries,{indexOnly=false}={}) {
  const {features,atlas,health}=model;
  const urls=new Set(entries.map(e=>e.id));
  const pending=health?.features.filter(f=>f.status!=='ok')??[];
  const lines=[`# ${atlas.project.title}`,'',
    '[游戏全貌](atlas.html#overview) · [系统关系](atlas.html#relations) · [知识状态](atlas.html#status) · [维护方式](README.md)','',
    atlas.project.summary,'',
    `共 ${features.length} 项功能，${model.evidence.length} 条历史证据。当前有 ${pending.length} 项功能需要复核。接入不代表已通过体验验收。`,'',
    '从功能号或文件查实现与证据，运行 `npm run -s state:trace -- --find 关键词`。查当前变更，运行 `npm run state:audit`。','','## 玩法详情','',
    ...entries.map(e=>`- [${e.title}](atlas.html#${e.id}) · [原则](atlas.html#${e.id}/rules) · [试算](atlas.html#${e.id}/sim) · [实测](atlas.html#${e.id}/proof)`),''];
  for(const d of atlas.domains){
    lines.push('## '+d.title,'',d.note,'');
    for(const f of features.filter(x=>x.domain===d.id)){
      const detail=urls.has(f.id)?' · 玩法详情':'';
      const label=pending.some(item=>item.id===f.id)?' · 待复核':'';
      const file=model.featureLocations[f.id];
      lines.push(`- [${f.id} · ${f.title}](atlas.html#${f.id})　${names[f.delivery]}${detail}${label}　[登记](${file})`);
    }
    lines.push('');
  }
  lines.push('[有效约束与历史决策](atlas.json) · [验证记录](evidence.json) · [来源归属](ownership.json) · [历史核账](migration.json)','');
  return {index:lines.join('\n'),html:indexOnly?null:renderMap(model,entries)};
}

export function detectImpact({feature,since,report}){
  const paths=since?report.changed:feature?[]:unique([...report.changed,...report.features.flatMap(f=>f.review.paths)]);
  const scope=buildOwnership({paths});
  const changed=feature?scope.files.filter(row=>row.owners.includes(feature)).map(row=>row.path):paths;
  const byId=new Map(scope.features.map(f=>[f.id,f]));
  for(const row of scope.files)for(const id of row.owners)byId.get(id)?.sources.push({path:row.path,role:row.role});
  const result=impact(scope,changed,feature);
  const related=new Set([...result.direct,...result.dependents,...result.readDependencies]);
  return {...result,needsReview:report.features.filter(f=>f.status!=='ok'&&(!feature||related.has(f.id))).map(f=>f.id)};
}
