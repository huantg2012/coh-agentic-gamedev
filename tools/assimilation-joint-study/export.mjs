/** Offline art only. No game, scene, save or browser is loaded. */
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {buildJointFrame} from './geometry.ts';
import {renderJointFrame} from './render.ts';
import {sampleStudy} from './timeline.ts';
import {REST_POSE} from './protocol.ts';
import {dot,cross,sub} from '../../docs/art/demos/purification-last-light/model.ts';

const output='docs/art/previews/assimilation-joint-bodies';
await fs.mkdir(`${output}/assets`,{recursive:true});
const families=['gel-flow','folded-slab'],names=['凝胶 · 前撑与体积输送','层片 · 刚片与软连接'];
const times=[0,2.25,5,7.8,10.5,13.5,17.5];
const rgbaPNG=async(buffer,width=64,height=80)=>sharp(buffer,{raw:{width,height,channels:4}}).png().toBuffer();
const sha=x=>createHash('sha256').update(x).digest('hex');
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const bounds=rgba=>{const b=[64,80,-1,-1];for(let i=0;i<5120;i++)if(rgba[i*4+3]){b[0]=Math.min(b[0],i%64);b[1]=Math.min(b[1],Math.floor(i/64));b[2]=Math.max(b[2],i%64);b[3]=Math.max(b[3],Math.floor(i/64));}return b;};
function partVolumes(frame){const v={};frame.model.triangles.forEach((t,i)=>{if(frame.surfaces[i].kind==='body'||frame.surfaces[i].kind==='seam'){const part=frame.surfaces[i].part;v[part]=(v[part]??0)+dot(t.a,cross(t.b,t.c))/6;}});return Object.values(v).reduce((sum,v)=>sum+Math.abs(v),0);}
const results=[];const boards={material:[],markers:[],gray:[]};
for(let f=0;f<families.length;f++){
 const family=families[f],baseline=buildJointFrame(family,REST_POSE),ref=baseline.restTriangles;
 const baseVolume=partVolumes(baseline),baseTool=dist(baseline.anchors.grip,baseline.anchors.toolTip);
 let contactDrift=0,pivotDrift=0,rigidError=0,toolError=0,volumeMin=Infinity,volumeMax=0,minArea=Infinity,minY=Infinity;
 const durations=[],coverage=[],allBounds=[64,80,-1,-1];let prev;
 for(let n=0;n<=240;n++){
  const time=n/12,pose=sampleStudy(time).pose,start=performance.now();
  const frame=buildJointFrame(family,pose),render=renderJointFrame(frame,family,'material','rift');
  const ms=performance.now()-start;if(n>5)durations.push(ms);
  assert.equal(frame.restTriangles,ref,'reference surface must be cached and immutable');
  assert.equal(frame.surfaces.length,frame.model.triangles.length);
  const volume=partVolumes(frame)/baseVolume;volumeMin=Math.min(volumeMin,volume);volumeMax=Math.max(volumeMax,volume);
  toolError=Math.max(toolError,Math.abs(dist(frame.anchors.grip,frame.anchors.toolTip)-baseTool));
  for(let i=0;i<frame.model.triangles.length;i++){
   const t=frame.model.triangles[i],r=ref[i];
   for(const v of [t.a,t.b,t.c,t.normal])for(const x of v)assert(Number.isFinite(x));
   const area=Math.hypot(...cross(sub(t.b,t.a),sub(t.c,t.a)))/2;minArea=Math.min(minArea,area);
   if(frame.surfaces[i].kind==='body'||frame.surfaces[i].kind==='seam')for(const p of [t.a,t.b,t.c])minY=Math.min(minY,p[1]);
   if(['slab-lower','slab-middle','slab-upper','slab-crown'].includes(frame.surfaces[i].part)){
    rigidError=Math.max(rigidError,Math.abs(dist(t.a,t.b)-dist(r.a,r.b)),Math.abs(dist(t.b,t.c)-dist(r.b,r.c)),Math.abs(dist(t.c,t.a)-dist(r.c,r.a)));
   }
  }
  if(time<=5 && prev){for(const c of frame.contacts){const old=prev.contacts.find(o=>o.id===c.id);if(c.stance&&old.stance){contactDrift=Math.max(contactDrift,dist(c.point.map((x,i)=>x+frame.root[i]),old.point.map((x,i)=>x+prev.root[i])));}}}
  if(time>5&&time<=9&&prev){const a=frame.contacts.find(c=>c.id==='front'),b=prev.contacts.find(c=>c.id==='front');pivotDrift=Math.max(pivotDrift,dist(a.point,b.point));}
  prev=frame;
  for(let i=0;i<5120;i++){assert.equal(render.rgba[i*4+3],render.albedo[i*4+3]);assert.equal(render.rgba[i*4+3],render.normal[i*4+3]);assert.equal(render.rgba[i*4+3],render.roughSpec[i*4+3]);assert.equal(Number.isFinite(render.depth[i]),Boolean(render.rgba[i*4+3]));}
  const b=bounds(render.rgba);assert(b[0]>0&&b[1]>0&&b[2]<63&&b[3]<79,'native frame clipping');
  allBounds[0]=Math.min(allBounds[0],b[0]);allBounds[1]=Math.min(allBounds[1],b[1]);allBounds[2]=Math.max(allBounds[2],b[2]);allBounds[3]=Math.max(allBounds[3],b[3]);coverage.push(render.coverage);
 }
 assert(contactDrift<1e-5,`${family}: stance slips ${contactDrift}`);assert(pivotDrift<1e-8);assert(rigidError<1e-8);assert(toolError<1e-8);assert(minArea>1e-9);assert(minY>-.005);
 assert(volumeMin>.88&&volumeMax<1.12,`${family}: probe volume excursion ${volumeMin}..${volumeMax}`);
 durations.sort((a,b)=>a-b);
 results.push({family,triangles:ref.length,referenceHash:sha(JSON.stringify(ref)),sampledFrames:241,stanceDrift:contactDrift,pivotDrift,rigidEdgeError:rigidError,toolLengthError:toolError,bodyVolumeRatio:[volumeMin,volumeMax],minTriangleArea:minArea,minBodyY:minY,pixels:[Math.min(...coverage),Math.max(...coverage)],bounds:allBounds,cpuBuildAndShadeMs:{p50:durations[Math.floor(durations.length*.5)],p95:durations[Math.floor(durations.length*.95)]}});
 for(const mode of ['material','markers','gray'])for(let c=0;c<times.length;c++){
  const frame=buildJointFrame(family,sampleStudy(times[c]).pose),r=renderJointFrame(frame,family,mode,'rift');
  const png=await rgbaPNG(r.rgba);await fs.writeFile(`${output}/assets/${family}-${mode}-${c}.png`,png);
  const expanded=await sharp(png).resize(192,240,{kernel:'nearest'}).png().toBuffer();
  boards[mode].push({input:expanded,left:24+c*196,top:76+f*308});
  if(mode==='material'&&c===0){
   await fs.writeFile(`${output}/assets/${family}-normal.png`,await rgbaPNG(r.normal));
   await fs.writeFile(`${output}/assets/${family}-albedo.png`,await rgbaPNG(r.albedo));
   await fs.writeFile(`${output}/assets/${family}-rough-spec.png`,await rgbaPNG(r.roughSpec));
   const depthBytes=new Uint8ClampedArray(r.rgba.length),values=[...r.depth].filter(Number.isFinite),lo=Math.min(...values),hi=Math.max(...values);
   for(let i=0;i<5120;i++)if(Number.isFinite(r.depth[i])){const q=40+200*(r.depth[i]-lo)/(hi-lo||1);depthBytes.set([q,q,q,255],i*4);}
   await fs.writeFile(`${output}/assets/${family}-depth.png`,await rgbaPNG(depthBytes));
   const unlit=renderJointFrame(frame,family,mode,'rift',false);await fs.writeFile(`${output}/assets/${family}-lamp-off.png`,await rgbaPNG(unlit.rgba));
   const haven=renderJointFrame(frame,family,mode,'haven');await fs.writeFile(`${output}/assets/${family}-haven.png`,await rgbaPNG(haven.rgba));
  }
 }
}
const labels=['起步','承重前行','停步','转向','挥击接触','收拢','A90'];
for(const mode of ['material','markers','gray']){
 const title=mode==='material'?'家族材质 / 动作关键帧':mode==='markers'?'固定参考表面标记 / 检查纹理滑动':'同一几何 / 灰材检查';
 const svg=`<svg width="1420" height="710"><rect width="100%" height="100%" fill="#10181b"/><g fill="#c9d3c9" font-family="sans-serif"><text x="24" y="28" font-size="20">${title} · 3× 最近邻 · 离线样件</text>${names.map((n,f)=>`<text x="24" y="${65+f*308}" font-size="16">${n}</text>`).join('')}${names.flatMap((_,f)=>labels.map((l,i)=>`<text x="${40+i*196}" y="${338+f*308}" font-size="15">${l} / ${times[i]}s</text>`)).join('')}<text x="24" y="692" font-size="14">A90–100局部联验；代表光照灯架。非正式关卡截图；未进入游戏流程。</text></g></svg>`;
 await sharp(Buffer.from(svg)).composite(boards[mode]).png().toFile(`${output}/${mode}-sequence.png`);
}
const sources=['protocol.ts','geometry.ts','render.ts','timeline.ts','../assimilation-gray-bodies/model.ts','../../src/generated/enemy-world-materials.ts','../../src/generated/r100-world-appearance.ts'];const sourceHashes={};for(const p of sources)sourceHashes[p]=sha(await fs.readFile(`tools/assimilation-joint-study/${p}`));
await fs.writeFile(`${output}/manifest.json`,JSON.stringify({scope:'B0-art.1b-1 / offline two-family probe only',date:'2026-10-24',checks:'241 poses/family; stance, rigid edges, reference surface, finite geometry, tool length, volume, bounds, shared channel coverage',performanceScope:'Node CPU build+64x80 shade; warmed samples; not browser/GPU/game performance',sourceHashes,results},null,2)+'\n');
console.log(JSON.stringify(results,null,2));
