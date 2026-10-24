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
const rows=[],boards={levels:[],windup:[],attack:[],turn:[]};let neutralHash;
const centre=frame=>{const p=[0,0,0];let count=0;frame.model.triangles.forEach((t,i)=>{if(['body','human'].includes(frame.surfaces[i].kind)){for(const v of [t.a,t.b,t.c]){v.forEach((n,k)=>p[k]+=n);count++;}}});return p.map(v=>v/count);};
for(const [fi,family] of families.entries()){
 const levelHashes=new Set();
 for(const [li,level] of STUDY_LEVELS.entries()){
  const rest=buildReviewFrame(family,sampleAction('idle',0,level/100).pose);
  const referenceHash=hash(JSON.stringify(rest.restTriangles));
  levelHashes.add(hash(JSON.stringify(rest.model.triangles)));
  if(level===0){const h=hash(JSON.stringify(rest.model.triangles));if(neutralHash)assert.equal(h,neutralHash,'A0 must share the same human model');neutralHash=h;}
  const toolLength=dist(rest.anchors.grip,rest.anchors.toolTip);
  const raised=buildReviewFrame(family,sampleAction('attack',1.4*.26,level/100).pose);
  const raisedRender=renderJointFrame(raised,family,'material','rift');
  const bodyTop=Math.max(...raised.model.triangles.flatMap((t,i)=>['body','human'].includes(raised.surfaces[i].kind)?[t.a[1],t.b[1],t.c[1]]:[]));
  const windup={tipAboveBody:raised.anchors.toolTip[1]-bodyTop,gripRise:raised.anchors.grip[1]-rest.anchors.grip[1],visibleWeaponPixels:raisedRender.toolCoverage,bounds:bounds(raisedRender.rgba)};
  assert(windup.tipAboveBody>.18&&windup.gripRise>.15,`${family} A${level}: windup must raise both grip and crowbar above the body`);
  assert(windup.visibleWeaponPixels>=20,`${family} A${level}: raised weapon must read in native pixels`);
  assert(windup.bounds[0]>0&&windup.bounds[1]>0&&windup.bounds[2]<63&&windup.bounds[3]<79,'raised weapon clipped');
  boards.windup.push({input:await sharp(await png(raisedRender.rgba)).resize(192,240,{kernel:'nearest'}).png().toBuffer(),left:30+li*214,top:80+fi*306});
  let toolError=0,stanceDrift=0,turnDrift=0,bodyTravel=0,lampTravel=0,packTravel=0,minWeapon=Infinity;
  const footTravel=[0,0],footLift=[0,0],allBounds=[64,80,-1,-1],ms=[],baseCentre=centre(rest);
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
    if(action.id==='turn')for(const [j,c] of frame.contacts.entries()){
     footTravel[j]=Math.max(footTravel[j],dist(c.point,rest.contacts[j].point));footLift[j]=Math.max(footLift[j],c.point[1]);
     const old=prev?.contacts[j];if(c.stance&&old?.stance)turnDrift=Math.max(turnDrift,dist(c.point,old.point));
    }
    if(action.id==='attack'){bodyTravel=Math.max(bodyTravel,dist(centre(frame),baseCentre));lampTravel=Math.max(lampTravel,dist(frame.anchors.lamp,rest.anchors.lamp));packTravel=Math.max(packTravel,dist(frame.anchors.pack,rest.anchors.pack));}
    prev=frame;
    const b=bounds(r.rgba);assert(b[0]>0&&b[1]>0&&b[2]<63&&b[3]<79,`${family} A${level} ${action.id} ${n}: clipped ${b}`);
    allBounds[0]=Math.min(allBounds[0],b[0]);allBounds[1]=Math.min(allBounds[1],b[1]);allBounds[2]=Math.max(allBounds[2],b[2]);allBounds[3]=Math.max(allBounds[3],b[3]);
    minWeapon=Math.min(minWeapon,r.toolCoverage);
    if(action.id==='attack'&&n===4){assert(r.toolCoverage>=5,`${family} A${level}: contact weapon not readable`);boards.levels.push({input:await sharp(await png(r.rgba)).resize(192,240,{kernel:'nearest'}).png().toBuffer(),left:30+li*214,top:80+fi*306});}
    if(['attack','turn'].includes(action.id)&&[0,100].includes(level)&&[0,2,4,6,8].includes(n))boards[action.id].push({input:await sharp(await png(r.rgba)).resize(192,240,{kernel:'nearest'}).png().toBuffer(),left:30+n/2*214,top:80+(fi*2+(level===100?1:0))*306});
   }
  }
  assert(toolError<1e-8,'weapon must remain rigid');assert(stanceDrift<1e-8,`${family} A${level}: stance slips ${stanceDrift}`);
  assert(turnDrift<1e-8,`${family} A${level}: turn stance slips`);for(let j=0;j<2;j++){assert(footTravel[j]>.1,'both feet must reposition');assert(footLift[j]>.05,'both feet must lift');}
  assert(bodyTravel>.04&&lampTravel>.045&&packTravel>.045,`${family} A${level}: strike must move the body and attachments`);
  ms.sort((a,b)=>a-b);rows.push({family,level,frames:55,triangles:rest.model.triangles.length,referenceHash,weaponLength:toolLength,toolLengthError:toolError,stanceDrift,turn:{stanceDrift:turnDrift,footTravel,footLift},attack:{bodyTravel,lampTravel,packTravel,windup},minVisibleWeaponPixels:minWeapon,bounds:allBounds,cpuBuildShadeMs:{p50:ms[Math.floor(ms.length*.5)],p95:ms[Math.floor(ms.length*.95)]}});
 }
 assert.equal(levelHashes.size,5,'five levels must change model geometry');
}
for(const kind of ['levels','windup','attack','turn']){
 const fiveLevels=['levels','windup'].includes(kind);
 const labels=fiveLevels?STUDY_LEVELS.map(v=>`${v}%`):kind==='attack'?['准备','蓄力','接触','收势','结束']:['准备','第一步','双足落地','返转跟步','结束'];
 const names=fiveLevels?['凝胶','层片']:['凝胶 · 0%','凝胶 · 100%','层片 · 0%','层片 · 100%'];
 const height=fiveLevels?710:1322;
 const svg=`<svg width="1120" height="${height}"><rect width="100%" height="100%" fill="#172125"/><g fill="#c9d3c9" font-family="sans-serif"><text x="28" y="30" font-size="20">${kind==='windup'?'举械蓄力 · 两族五档':kind==='levels'?'同一挥击接触帧 · 五档模型':kind==='attack'?'全身持械挥击 · 人体与深同化':'交替迈步转身 · 人体与深同化'} · 3× 最近邻</text>${names.map((v,i)=>`<text x="30" y="${68+i*306}" font-size="17">${v}</text>`).join('')}${names.flatMap((_,f)=>labels.map((v,i)=>`<text x="${80+i*214}" y="${346+f*306}" font-size="16">${v}</text>`)).join('')}<text x="28" y="${height-15}" font-size="14">离线五档造型检查点；不是完整连续变形或正式战斗动画。每档均实际持有同一撬棍。</text></g></svg>`;
 await sharp(Buffer.from(svg)).composite(boards[kind]).png().toFile(`${out}/${kind==='levels'?'action-levels':kind==='windup'?'windup-levels':kind+'-sequence'}.png`);
}
const hashes={};for(const p of ['motion.ts','stages.ts','weapon.ts','geometry.ts','render.ts','timeline.ts','viewer.ts','preview-worker.ts','protocol.ts','check-actions.mjs'])hashes[p]=hash(await fs.readFile(`tools/assimilation-joint-study/${p}`));
await fs.writeFile(`${out}/action-checks.json`,JSON.stringify({scope:'offline raised-windup correction; approved turn retained',date:'2026-10-24',frames:550,sourceHashes:hashes,checks:'6 clamped clips × 5 discrete levels × 2 families × 9 samples plus 10 exact windup peaks; finite geometry, stable reference surface, matching channels, frame bounds, rigid crowbar, contact/raised weapon visibility, raised grip and tip above body, walk/turn stance lock, both turn feet reposition/lift, full-body strike participation',limitations:'Five authored checkpoints, not continuous 0–100 morph. CPU build/shade measurement, not game/GPU performance. No gameplay test. Turn approved; raised attack pending human review.',results:rows},null,2)+'\n');
console.log(JSON.stringify({frames:550,results:rows.map(({family,level,attack})=>({family,level,windup:attack.windup}))},null,2));
