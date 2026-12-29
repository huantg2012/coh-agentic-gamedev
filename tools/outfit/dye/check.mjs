/** Check budgets on the shipped binary, including the actual triangles the
 * first-person glove and sleeve binders can select. Run with node --import tsx.
 * --proof checks private studio studies, without touching the archive. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { archive, digest, editions } from '../archive.mjs';
import { outfitBaseId, outfitModels, gearModelId } from '../../../src/systems/outfit/catalog.ts';
import { catalog } from '../../../src/systems/arsenal/catalog.ts';
import { checkWeapon } from './weapon.mjs';
import { trial } from '../../../src/systems/arsenal/describe.ts';
import { briefs } from './briefs.mjs';

const proof=process.argv.includes('--proof');
const root=process.env.OUTFIT_PROOFS??join(tmpdir(),'coh-outfit-proof');
const selection=process.argv.slice(2).filter(a=>!a.startsWith('--'));
const files=editions.filter(x=>!selection.length||selection.includes(x.id)||selection.includes(x.patternId)||selection.includes(x.group));
const makeWeapon=files.some(item=>item.kind==='weapon')?(await import('../arsenal/weapon.mjs')).default:null;
const attrs={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
function parse(bytes){
  const n=bytes.readUInt32LE(12),j=JSON.parse(bytes.subarray(20,20+n)),start=n+28;
  const array=i=>{
    const a=j.accessors[i],view=j.bufferViews[a.bufferView],Type=attrs[a.componentType];
    assert(!view.byteStride,'工坊应共用紧密排列的属性');
    const length=a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type]);
    assert(Type && length > 0, '不支持的工坊数据格式');
    return new Type(bytes.buffer,bytes.byteOffset+start+(view.byteOffset??0)+(a.byteOffset??0),length);
  };
  const prims=j.meshes.flatMap(m=>m.primitives);
  const {POSITION,JOINTS_0,WEIGHTS_0}=prims[0].attributes;
  const p=array(POSITION),skin=JOINTS_0!=null?array(JOINTS_0):null,wt=skin?array(WEIGHTS_0):null;
  const bones=j.skins?.[0]?.joints.map(i=>j.nodes[i].name.replaceAll('.',''));
  const stats={vertices:p.length/3,triangles:0,draws:prims.length,images:j.images?.length ?? 0,bytes:bytes.length};
  // Compare all local transforms and sockets, not just joint names. Only
  // the mesh node's translated title can differ between art editions.
  const binding={
    nodes:j.nodes.map(node=>node.mesh==null?node:{...node,name:undefined}),
    skins:j.skins?.map(s=>({...s,inverseBindMatrices:digest(array(s.inverseBindMatrices))})),
    morphs:j.meshes.map(m=>m.extras?.targetNames??[]),
    materials:j.materials,
    textureSizes:j.images?.map(i=>j.bufferViews[i.bufferView].byteLength),
  };
  const seenTargets=new Set();
  for(const m of j.meshes)for(const f of m.primitives){
    assert.equal(f.targets?.length??0,m.extras?.targetNames?.length??0);
    for(const t of f.targets??[]){
      if(seenTargets.has(t.POSITION))continue;
      seenTargets.add(t.POSITION);
      const x=array(t.POSITION);
      assert(x.length===p.length && x.every(Number.isFinite),'形变通道与模型不一致');
    }
  }
  const tris=prims.map(x=>{
    assert.equal(x.attributes.POSITION,POSITION);
    const ix=array(x.indices);
    assert(ix.length>=3&&ix.length%3===0);
    stats.triangles+=ix.length/3;
    return ix;
  });
  return {stats,tris,p,skin,wt,bones,binding,doc:j,binary:bytes.subarray(start),
    artStudy:j.asset.extras?.artStudy===1,layout:j.meshes[0].extras?.glovePanels,positions:digest(p)};
}
function checkBudget(id,asset,reference,label){
  for(const key of Object.keys(reference.stats))
    assert(asset.stats[key]<=reference.stats[key],id+' 超出'+label+'预算 '+key);
}
// Original editions have no explicit seams. Match the compatibility probe
// in splitGlove so the measured budget includes the old rigid cuffs.
function closeStats({tris,p,skin,wt,bones,layout},group,wholeCuff=false){
  if(!['hand','coat','wrist'].includes(group))return {};
  let closeDraws=0, closeTriangles=0;
  for(const hand of ['L','R']){
    let first=0,seam=-1;
    if(group==='hand'){
      if(layout)({first,seam}=layout[hand]);
      else {
        const palm=bones.indexOf('hand'+hand);
        for(let i=0;i<p.length/3;i++){
          if(skin[4*i]!==palm||wt[4*i]<65535){first=i+1;continue;}
          if(i-first<400)continue;
          const len=-.714*(Math.abs(p[3*i])-.564)+.697*(p[3*i+1]-.974)-.056*(p[3*i+2]-.013);
          if(len<-.066){seam=i;break;}
        }
      }
      assert(first>0&&seam>first,'缺少手部近景分界 '+hand);
    }
    const arm=bones.indexOf('forearm'+hand);
    const valid=bones.map(n=>n==='hand'+hand||(/^(index|middle|ring|little|thumb)0[123]/.test(n)&&n.endsWith(hand)));
    for(const f of tris){
      let cuff=false,palm=false;
      for(let k=0;k<f.length;k+=3){
        const v=f[k],a=v*4,b=f[k+1]*4,c=f[k+2]*4;
        if(group==='hand'){
          if(v<first||!valid[skin[a]]||skin[a]!==skin[b]||skin[a]!==skin[c]||Math.min(wt[a],wt[b],wt[c])<65535)continue;
          if(v<seam)cuff=true;else palm=true;
        }else{
          if(skin[a]!==arm||wt[a]<65535*.999||(!wholeCuff&&p[v*3+1]>1.18))continue;
          cuff=true;
        }
        closeTriangles++;
      }
      closeDraws+=Number(cuff)+Number(palm);
    }
  }
  return {closeDraws,closeTriangles};
}
const total={},before={},patterns=new Set(),models=new Set(),icons=new Set();
let last,source,over=0;
assert(files.length>0);
for(const item of files){
  const {id,patternId:base,grade,group}=item;
  if(last!==base){
    source=parse(readFileSync(join(archive(base,'review'),'review.glb')));
    Object.assign(source.stats,closeStats(source,group));
    last=base;
  }
  const bytes=readFileSync(proof?join(root,id,'surface.glb'):'public/outfit/'+id+'.glb');
  const asset=parse(bytes);
  const icon=digest(readFileSync(proof?join(root,id,'icon.webp'):'public/outfit/icons/'+id+'.webp'));
  assert(!models.has(asset.positions)&&asset.positions!==source.positions,id+' 与其他档位共用形体');
  assert(!icons.has(icon),id+' 图标未体现本档外形');
  icons.add(icon);models.add(asset.positions);
  if(group==='hand')assert(asset.layout,id+' 缺少手套分区');
  assert.deepEqual(asset.bones,source.bones);
  const live=proof&&item.kind==='weapon'&&asset.artStudy?parse(readFileSync('public/outfit/'+id+'.glb')):null;
  if(live)checkBudget(id,asset,live,'当前同档');
  const finishFrom=briefs[id]?.finishFrom;
  const refinished=asset.doc.asset.extras?.surfaceStudy===1;
  if(proof&&finishFrom)assert(refinished,id+' 缺少本轮材质试样标记');
  if(refinished){
    assert(item.kind==='weapon' && /^\d{2,}$/.test(finishFrom),id+' 缺少材质参考版本');
    assert(asset.artStudy,id+' 材质试样缺少高模烘焙记录');
    const previous=parse(readFileSync(join(archive(id,'surface',finishFrom),'surface.glb')));
    checkBudget(id,asset,previous,finishFrom+' 版试样');
    const {checkFinish}=await import('./check-finish.mjs');
    const recut=briefs[id].series && !briefs[id].materialOnly;
    let body;
    if(recut){
      const dir=proof ? join(root,id) : archive(id,'body',(await import('../near.mjs')).upstream(id).source.review);
      body=parse(readFileSync(join(dir,'body.glb')));
    }
    await checkFinish(id,asset,previous,source,live,body);
  }else{
    assert.deepEqual(asset.binding,source.binding,id+' 改变了绑定、物件层级、形变通道或材质');
    if(live)assert.deepEqual(asset.binding,live.binding,id+' 试样改变了运行时材质或绑定');
  }
  if(item.kind==='weapon'){
    if(proof && briefs[id])assert(asset.artStudy,id+' 缺少新版高模烘焙记录');
    checkWeapon({...item,artStudy:asset.artStudy},asset,makeWeapon);
    if(!proof && asset.artStudy && !briefs[id]?.materialOnly){
      const {inspectWeapon,tests}=await import('./inspect.mjs');
      const result=inspectWeapon(id,bytes,bytes,{tests:tests[id]});
      assert.deepEqual(result.errors,[],id+' '+result.errors.join('、'));
    }
  }
  // Match fitCuff. Charge the complete rigid wrist against the cropped original.
  const wholeCuff=group==='wrist'&&id!==base&&base!=='wrist_elbow';
  Object.assign(asset.stats,closeStats(asset,group,wholeCuff));
  const entry=outfitModels.get(id);
  assert.equal(entry?.name,item.name);
  assert.equal(outfitBaseId(id),base);
  if(!proof)assert.equal(gearModelId(trial(catalog[base],grade-1)),id,id+' 试装拿错成品');
  for(const [key,val] of Object.entries(asset.stats)){
    const ref=source.stats[key];
    if(val>ref){
      console.error(id,key,val,'>',ref);over++;
    }
    total[key]=(total[key]??0)+val;before[key]=(before[key]??0)+ref;
  }
  patterns.add(base);
}
console.log(JSON.stringify({items:patterns.size,editions:files.length,original:before,revised:total,over}));
assert.equal(over,0,'单个装备超出母型预算');
