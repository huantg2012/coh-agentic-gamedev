import {checkCoverage,reviewCoverage} from './coverage.mjs';
import {checkMaintenance,reviewMaintenance} from './maintenance.mjs';
import {ids,describe,trace} from './guide.mjs';
import {buildOwnership} from './ownership.mjs';

export const codeFor = status => ({error:1,review:2,ok:0})[status];

export function checkInventory(coverage,scope){
  const known=new Set([...coverage.unowned,...coverage.ambiguous,...coverage.issues].map(r=>r.path));
  for(const row of scope.files){
    if(known.has(row.path)||row.shared)continue;
    if(row.status==='missing')coverage.issues.push({severity:'error',path:row.path,message:'登记的来源已不存在'});
    else if(row.status==='unowned'||row.status==='ambiguous')coverage[row.status].push(row);
  }
  return {paths:scope.files.length,shared:scope.files.filter(r=>r.shared).length,
    inferred:scope.files.filter(r=>r.status==='rule').length};
}

export async function inspect({feature,full=false,since}={}){
  const coverage=await checkCoverage({feature,full,since});
  if(coverage.status==='error')return coverage;
  // A system with runnable principles has one reviewer. Its neighbours retain
  // visibility of shared changes without requiring a second approval.
  if(full&&!feature)coverage.inventory=checkInventory(coverage,buildOwnership());
  const complex=ids();
  const deep=!feature||complex.includes(feature)
    ? await checkMaintenance({feature,full,since,headChanges:since||full?undefined:coverage.changed})
    : {issues:[],features:[],stats:{}};
  const features=new Map(coverage.features.map(f=>[f.id,f]));
  for(const item of deep.features)features.set(item.id,{...features.get(item.id),...item});
  const issues=coverage.issues.concat(deep.issues);
  const status=issues.some(i=>i.severity==='error')?'error':
    [...features.values()].some(f=>f.status==='review')||coverage.unowned.length||coverage.ambiguous.length?'review':'ok';
  return {...coverage,status,exitCode:codeFor(status),issues,features:[...features.values()],
    stats:{...coverage.stats,knowledge:deep.stats}};
}

export async function accept(report,{feature,reviewed,fingerprint,since}){
  const item=report.features.find(x=>x.id===feature);
  if(!feature||!item||!reviewed||!fingerprint||since||item.status!=='review')
    throw Error('先运行 state:audit 查看待核内容，再指定 --feature、--reviewed 和 --fingerprint。');
  const review=ids().includes(feature)?reviewMaintenance:reviewCoverage;
  return review({feature,reviewed,paths:item.review.paths,fingerprint});
}

export function findRecords({feature,find=''}={}){
  const detailed=ids();
  const docs=detailed.filter(id=>!feature||feature===id)
    .map(id=>trace(describe(id),find)).filter(d=>d.matched);
  if(feature&&docs.length)return docs;
  const {features,files}=buildOwnership();
  const term=find.toLowerCase();
  const match=s=>s.toLowerCase().includes(term);
  const byId=new Map();
  for(const row of files)if(!find||match(row.path))for(const id of row.owners){
    if(!byId.has(id))byId.set(id,[]);
    byId.get(id).push(row.path);
  }
  for(const f of features){
    if(feature&&f.id!==feature||docs.some(d=>d.id===f.id))continue;
    const paths=byId.get(f.id)??[];
    if(find&&!paths.length&&![f.id,f.title,f.summary,...f.evidence].some(match))continue;
    docs.push({id:f.id,title:f.title,purpose:f.summary,delivery:f.delivery,work:f.work,
      evidence:f.evidence,dependsOn:f.dependsOn,paths,unknowns:f.unknowns});
  }
  return docs;
}
