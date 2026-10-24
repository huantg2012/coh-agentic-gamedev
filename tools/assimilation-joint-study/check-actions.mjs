/** Bounded offline art checks; never loads a game scene, save or browser. */
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {buildReviewFrame} from './stages.ts';
import {renderJointFrame} from './render.ts';
import {STUDY_ACTIONS,STUDY_LEVELS,sampleAction} from './timeline.ts';

const out='docs/art/previews/assimilation-joint-bodies';
const families=['gel-flow','folded-slab'];
const hash=x=>createHash('sha256').update(x).digest('hex');
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const png=rgba=>sharp(rgba,{raw:{width:64,height:80,channels:4}}).png().toBuffer();
const bounds=rgba=>{const b=[64,80,-1,-1];for(let i=0;i<5120;i++)if(rgba[4*i+3]){b[0]=Math.min(b[0],i%64);b[1]=Math.min(b[1],Math.floor(i/64));b[2]=Math.max(b[2],i%64);b[3]=Math.max(b[3],Math.floor(i/64));}return b;};
const rows=[],boards={levels:[],attack:[]};let neutralHash;
for(const [fi,family] of families.entries()){
 const levelHashes=new Set();
 for(const [li,level] of STUDY_LEVELS.entries()){
  const rest=buildReviewFrame(family,sampleAction('idle',0,level/100).pose);
  const referenceHash=hash(JSON.stringify(rest.restTriangles));
  levelHashes.add(hash(JSON.stringify(rest.model.triangles)));
  if(level===0){const h=hash(JSON.stringify(rest.model.triangles));if(neutralHash)assert.equal(h,neutralHash,'A0 must share the same human model');neutralHash=h;}
  const toolLength=dist(rest.anchors.grip,rest.anchors.toolTip);
  let toolError=0,stanceDrift=0,minWeapon=Infinity;const allBounds=[64,80,-1,-1],ms=[];
  for(const action of STUDY_ACTIONS){
   assert.deepEqual(sampleAction(action.id,action.duration,level/100),sampleAction(action.id,action.duration+5,level/100),'clip must clamp, never loop');
   let prev;
   for(let n=0;n<=8;n++){
    const p=sampleAction(action.id,action.duration*n/8,level/100).pose,start=performance.now();
    const frame=buildReviewFrame(family,p),r=renderJointFrame(frame,family,'material','rift');ms.push(performance.now()-start);
    assert.equal(hash(JSON.stringify(frame.restTriangles)),referenceHash,'reference surface must not change with animation');
    assert.equal(frame.model.triangles.length,frame.surfaces.length);assert.equal(frame.restTriangles.length,frame.surfaces.length);
    for(const t of frame.model.triangles)for(const v of [t.a,t.b,t.c,t.normal])for(const x of v)assert(Number.isFinite(x));
    for(let i=0;i<5120;i++){assert.equal(r.rgba[4*i+3],r.albedo[4*i+3]);assert.equal(r.rgba[4*i+3],r.normal[4*i+3]);assert.equal(r.rgba[4*i+3],r.roughSpec[4*i+3]);assert.equal(Number.isFinite(r.depth[i]),Boolean(r.rgba[4*i+3]));}
    toolError=Math.max(toolError,Math.abs(toolLength-dist(frame.anchors.grip,frame.anchors.toolTip)));
    if(action.id==='walk'&&prev)for(const c of frame.contacts){const old=prev.contacts.find(x=>x.id===c.id);if(c.stance&&old.stance)stanceDrift=Math.max(stanceDrift,dist(c.point.map((v,i)=>v+frame.root[i]),old.point.map((v,i)=>v+prev.root[i])));}
    prev=frame;
    const b=bounds(r.rgba);assert(b[0]>0&&b[1]>0&&b[2]<63&&b[3]<79,`${family} A${level} ${action.id} ${n}: clipped ${b}`);
    allBounds[0]=Math.min(allBounds[0],b[0]);allBounds[1]=Math.min(allBounds[1],b[1]);allBounds[2]=Math.max(allBounds[2],b[2]);allBounds[3]=Math.max(allBounds[3],b[3]);
    minWeapon=Math.min(minWeapon,r.toolCoverage);
    if(action.id==='attack'&&n===4){assert(r.toolCoverage>=5,`${family} A${level}: contact weapon not readable`);boards.levels.push({input:await sharp(await png(r.rgba)).resize(192,240,{kernel:'nearest'}).png().toBuffer(),left:30+li*214,top:80+fi*306});}
    if(action.id==='attack'&&level===100&&[0,2,4,6,8].includes(n))boards.attack.push({input:await sharp(await png(r.rgba)).resize(192,240,{kernel:'nearest'}).png().toBuffer(),left:30+n/2*214,top:80+fi*306});
   }
  }
  assert(toolError<1e-8,'weapon must remain rigid');assert(stanceDrift<1e-8,`${family} A${level}: stance slips ${stanceDrift}`);
  ms.sort((a,b)=>a-b);rows.push({family,level,frames:54,triangles:rest.model.triangles.length,referenceHash,weaponLength:toolLength,toolLengthError:toolError,stanceDrift,minVisibleWeaponPixels:minWeapon,bounds:allBounds,cpuBuildShadeMs:{p50:ms[Math.floor(ms.length*.5)],p95:ms[Math.floor(ms.length*.95)]}});
 }
 assert.equal(levelHashes.size,5,'five levels must change model geometry');
}
for(const kind of ['levels','attack']){
 const labels=kind==='levels'?STUDY_LEVELS.map(v=>`${v}%`):['准备','蓄力','接触','收势','结束'];
 const svg=`<svg width="1120" height="710"><rect width="100%" height="100%" fill="#172125"/><g fill="#c9d3c9" font-family="sans-serif"><text x="28" y="30" font-size="20">${kind==='levels'?'同一挥击接触帧 · 五档模型':'100% 同化 · 持械挥击关键帧'} · 3× 最近邻</text>${['凝胶','层片'].map((v,i)=>`<text x="30" y="${68+i*306}" font-size="17">${v}</text>`).join('')}${families.flatMap((_,f)=>labels.map((v,i)=>`<text x="${100+i*214}" y="${346+f*306}" font-size="16">${v}</text>`)).join('')}<text x="28" y="695" font-size="14">离线五档造型检查点；不是完整连续变形或正式战斗动画。每档均实际持有同一撬棍。</text></g></svg>`;
 await sharp(Buffer.from(svg)).composite(boards[kind]).png().toFile(`${out}/${kind==='levels'?'action-levels':'attack-sequence'}.png`);
}
const hashes={};for(const p of ['stages.ts','weapon.ts','geometry.ts','render.ts','timeline.ts','viewer.ts','preview-worker.ts','protocol.ts','check-actions.mjs'])hashes[p]=hash(await fs.readFile(`tools/assimilation-joint-study/${p}`));
await fs.writeFile(`${out}/action-checks.json`,JSON.stringify({scope:'offline independent action viewer correction',date:'2026-10-24',frames:540,sourceHashes:hashes,checks:'6 clamped clips × 5 discrete levels × 2 families × 9 samples; finite geometry, stable reference surface, matching channels, frame bounds, rigid crowbar, attack contact visibility, walk stance lock',limitations:'Five authored checkpoints, not continuous 0–100 morph. CPU build/shade measurement, not game/GPU performance. No gameplay test. Art pending human review.',results:rows},null,2)+'\n');
console.log(JSON.stringify({frames:540,results:rows.map(({family,level,triangles,minVisibleWeaponPixels,bounds,cpuBuildShadeMs})=>({family,level,triangles,minVisibleWeaponPixels,bounds,cpuBuildShadeMs}))},null,2));
