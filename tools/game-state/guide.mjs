// Build a portable, read-only view. The atlas owns features, the active spec owns prose.
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { activeSpec } from './maintenance.mjs';
import { createHash } from 'node:crypto';
import { refreshTuning, tuningStamp } from './refresh.mjs';

export const folder = 'docs/game-state/knowledge';
export const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
export const ids = () => readdirSync(folder).filter(p => /^[\w-]+\.json$/.test(p)).map(p => p.slice(0,-5)).sort();
const text = s => s.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*|`/g,'').trim();
const git = (...args) => execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trimEnd();
const historical = (revision,path) => {
  if (!revision || !/^[a-f0-9]{7,40}$/.test(revision)) return null;
  try { return git('show',revision+':'+path); } catch { return null; }
};
export function describe(id) {
  if (!ids().includes(id)) throw Error('未登记玩法导览 '+id);
  const k=json(`${folder}/${id}.json`);
  const atlas=json('docs/game-state/atlas.json');
  const features=atlas.featureFiles.flatMap(file=>json('docs/game-state/'+file));
  const feature=features.find(f=>f.id===id);
  const related=features.filter(f=>feature.dependsOn.includes(f.id)||f.dependsOn.includes(id))
    .map(f=>({id:f.id,title:f.title,upstream:feature.dependsOn.includes(f.id),summary:f.summary}));
  const records=json('docs/game-state/'+atlas.evidenceFile).filter(e=>k.evidence.includes(e.id));
  const evidence=records.map(({sources,...entry})=>entry);
  // A new UI capture must never re-date an older playthrough or comparison.
  const paths=new Set(k.journey.flatMap(step=>step.proof));
  const proofIndex=Object.fromEntries(records.flatMap(e=>e.sources.filter(s=>paths.has(s.path))
    .map(s=>[s.path,{id:e.id,caption:s.note}])));
  const spec=activeSpec(read(k.spec)),rules=Object.fromEntries(spec.principles);
  const extract = (title,lead) => {
    if (!spec.sections.has(title)) throw Error(k.spec+' 缺少标题 '+title);
    return spec.excerpt(title,lead)[1];
  };
  const lead = title => extract(title,true);
  const excerpt = title => ({title,body:extract(title,false)});
  const journey=k.journey.map(step=>({...step,lead:lead(step.section),detail:spec.detail(step.section),photos:step.proof.filter(p=>p.endsWith('.png'))}));
  const decisions=feature.sources.filter(s=>s.role==='decision').map(s=>{
    const items=[...read(s.path).matchAll(/^## (DEC-\d+) (.+)\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)];
    const ranges=[...((s.note||'')+' '+feature.summary).matchAll(/DEC-(\d+)(?:\s*(?:至|到|—|-)\s*DEC-(\d+))?/g)];
    const selected=items.filter(m=>ranges.some(([,start,end=start])=>{
      const n=Number(m[1].slice(4));
      return n>=Number(start)&&n<=Number(end);
    }));
    return {...s,entries:selected.map(([,id,title,body])=>({id,title,body:text(body.replace(/^<a .*$/gm,''))}))};
  });
  return {id,title:k.purpose,purpose:lead(k.purpose),spec:k.spec,contractFile:k.contractFile,
    rules:Object.fromEntries(k.contracts.map(key=>[key,rules[key]])),journey,related,decisions,evidence,proofIndex,
    tradeoffs:k.tradeoffs.map(excerpt),unknowns:k.unknowns.map(excerpt),delivery:feature.delivery,work:feature.work};
}

// Stable JSON for agents, including reverse lookup by rule, file, symbol or evidence.
export function trace(doc,query='') {
  const hit = value => (JSON.stringify(value)??'').toLowerCase().includes(query.toLowerCase());
  const all=hit([doc.id,doc.title,doc.contractFile,doc.spec,doc.evidence.map(e=>e.id)]);
  const journey=doc.journey.filter(s=>all||hit(s)||s.contracts.some(k=>hit(doc.rules[k])));
  const keys=new Set(Object.hasOwn(doc.rules,query)?[query]:journey.flatMap(s=>s.contracts));
  return {...doc,journey,rules:Object.fromEntries(Object.entries(doc.rules).filter(([k])=>keys.has(k))),
    related:doc.related.filter(item=>!query||all||journey.length||hit(item)),matched:all||journey.length>0||doc.related.some(hit)};
}

export function save(path,body,check) {
  if (existsSync(path)&&read(path)===body) return;
  if (check) throw Error(path+' 已过期，请运行 npm run state:guide');
  writeFileSync(path,body);
  console.log('已更新 '+path);
}

async function assets(doc) {
  const images={};
  const {default:sharp}=await import('sharp');
  for(const path of new Set(doc.journey.flatMap(s=>s.photos))) {
    const original=readFileSync(path);
    images[path]={sha:createHash('sha256').update(original).digest('hex'),
      url:'data:image/webp;base64,'+(await sharp(original).webp({quality:90}).toBuffer()).toString('base64')};
  }
  return images;
}

export async function buildGuide(id,{check=false,since,report}) {
  const doc=describe(id), detail=report.features.find(f=>f.id===id);
  const base=since?git('rev-parse','--verify','--end-of-options',since+'^{commit}'):doc.evidence.at(-1)?.revision;
  const old=historical(base,doc.spec);
  const older=old?Object.fromEntries(activeSpec(old).principles):{};
  doc.delta={base,custom:Boolean(since),hasRules:!!Object.keys(older).length,
    rules:Object.keys({...older,...doc.rules}).filter(k=>older[k]!==doc.rules[k]).map(k=>({id:k,previous:older[k],current:doc.rules[k]})),
    affected:detail.affectedRules,paths:detail.implementation,tests:detail.tests};
  doc.review=detail.status;
  doc.evidence=doc.evidence.map(e=>({...e,freshness:detail.evidenceState?.find(x=>x.id===e.id)?.state||'unknown'}));
  if (id==='COH-F054') {
    refreshTuning(); // With no prior stamp this is a read-only consistency check.
    doc.tuningStamp=tuningStamp();
    const {buildAssimilationModel}=await import('./assimilation-model.mjs');
    const {html,stale,example,comparisons,changes,comparisonNote}=await buildAssimilationModel({
      root:process.cwd(),previousCsv:historical(base,'data/assimilation.csv')});
    if (stale.length) throw Error(stale.join('\n'));
    if (!since) save('docs/design-notes/assimilation-worlds.html',html,check);
    const comparison=doc.journey.flatMap(s=>s.proof).find(p=>p.endsWith('/comparison.json'));
    Object.assign(doc,{example,sim:html,comparison,sample:comparison?json(comparison):null});
    Object.assign(doc.delta,{comparisons,changes,comparisonNote});
  }
  doc.images=await assets(doc);
  return doc;
}
