// Use the existing game-state schema, inventory, diagnostics, impact traversal and
// renderers. COH has tens of thousands of revision/path pairs. Read their blob
// IDs in one Git process instead of materialising a copy of every old asset.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { impact,loadModel } from '../../.agents/skills/game-state/scripts/game-state.mjs';
import { renderHtml,renderIndex } from '../../.agents/skills/game-state/scripts/render.mjs';
import { ids,describe } from './guide.mjs';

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

export function views(model,entries) {
  const links=entries.map(({id,title})=>`[${title} · ${id}](knowledge/${id}.html)`).join(' · ');
  const index=renderIndex(model).replace('\n\n',()=>`\n\n**玩法导览**　${links}　[维护方法](README.md)\n\n`);
  let html=renderHtml(model);
  for(const {id,title} of entries){
    const label=title.replaceAll('&','&amp;').replaceAll('<','&lt;');
    const link=`<a class="text-source" href="knowledge/${id}.html">${label} · 玩法导览 ↗</a>`;
    html=html.replace('</header>',()=>link+'</header>')
      .replace(new RegExp('(<article [^>]*data-detail="'+id+'"[^>]*>)'),m=>m+link);
  }
  return {index,html};
}

function run() {
  const {positionals:[action],values:{feature,since}}=parseArgs({allowPositionals:true,options:{feature:{type:'string'},since:{type:'string'}}});
  const model=batchModel('.');
  const {errors,warnings,stale,unowned}=model.diagnostics;
  if(errors.length)throw Error(errors.join('\n'));
  if(action==='impact'){
    const paths=since?execFileSync('git',['diff','--name-only','-z','--end-of-options',since,'--'],{encoding:'utf8'}).split('\0'):
      feature?[]:stale.filter(p=>model.fingerprints[p]||model.snapshot?.files?.[p]);
    const newFiles=execFileSync('git',['ls-files','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0');
    console.log(JSON.stringify(impact(model,[...new Set([...paths,...newFiles].filter(Boolean))],feature),null,2));
    return;
  }
  console.log(`${model.features.length} 项功能，${model.evidence.length} 条证据，${stale.length} 条来源变化，${unowned.length} 项未登记。`);
  for(const warning of warnings)console.log(warning);
  if(action==='check'){
    for(const [type,items] of Object.entries({stale,unowned}))for(const item of items)console.log(type,item);
    if(stale.length||unowned.length)process.exitCode=2;
  }else if(action==='view'||action==='index'){
    const {html,index}=views(model,ids().map(describe));
    writeFileSync('docs/game-state/INDEX.md',index);
    if(action==='view')writeFileSync('docs/game-state/atlas.html',html);
  }else throw Error('未知地图操作');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run();
