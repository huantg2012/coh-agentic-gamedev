/** B0-art.1 only. No scene, simulation, save, or browser is loaded.
 * Reproduce: node --import tsx tools/assimilation-gray-bodies/export.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { Model, unit, dot } from '../../docs/art/demos/purification-last-light/model.ts';
import { renderMaterialBuffers, project } from '../../docs/art/demos/purification-last-light/render.ts';
import { buildActor } from '../../docs/art/demos/purification-last-light/actor.ts';
import { LAST_LIGHT_PLAYER_CAMERA, RIFT_PLAYER_PRESENTATION_SCALE } from '../../src/entities/player-last-light-math.ts';
import { GRAY_FAMILIES, buildGrayBody } from './model.ts';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const output=path.join(root,'docs/art/previews/assimilation-gray-bodies');
const assets=path.join(output,'assets');
const camera={...LAST_LIGHT_PLAYER_CAMERA};
const yaw=Math.atan2(camera.direction[0],camera.direction[2])-.48;
const light=unit([-1,1.6,2]);
const hash=data=>createHash('sha256').update(data).digest('hex');
const round=x=>Math.round(x*10000)/10000;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
await fs.mkdir(assets,{recursive:true});

function rotate(p){const c=Math.cos(yaw),s=Math.sin(yaw);return [p[0]*c+p[2]*s,p[1],-p[0]*s+p[2]*c];}
function grayModel(source,bodyOnly=false){
  const m=new Model();
  for(const t of source.triangles){
    if(bodyOnly&&t.object!==81)continue;
    m.object=t.object;m.layer='haven';
    // Uniform rough clay, with no material texture/normal bumps or emission.
    m.triangle(rotate(t.a),rotate(t.b),rotate(t.c),'cloth',1);
  }
  return m;
}
function bake(model,cam=camera){
  const frame=renderMaterialBuffers(model,cam);
  const gray=new Uint8ClampedArray(cam.width*cam.height*4),silhouette=gray.slice();
  const depth=gray.slice();let pixels=0;
  const bounds=[cam.width,cam.height,-1,-1];
  for(let i=0;i<cam.width*cam.height;i++){
    const o=i*4;if(!frame.normal[o+3])continue;
    const n=unit([frame.normal[o]/127.5-1,frame.normal[o+1]/127.5-1,frame.normal[o+2]/127.5-1]);
    const ao=frame.roughSpec[o+2]/255;
    const value=Math.round((69+148*Math.max(0,dot(n,light)))*(.45+.55*ao)/6)*6;
    gray.set([value,value,value,255],o);silhouette.set([194,194,188,255],o);
    const d=Math.max(1,Math.min(65535,Math.round((frame.opaqueDepth[i]+80)*256)));
    depth.set([d>>8,d&255,4,255],o);
    pixels++;const x=i%cam.width,y=Math.floor(i/cam.width);
    bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);
  }
  return {gray,silhouette,normal:frame.normal,depth,pixels,bounds};
}
async function png(data,w=64,h=80){return sharp(Buffer.from(data),{raw:{width:w,height:h,channels:4}}).png().toBuffer();}
async function save(name,data,w=64,h=80){const bytes=await png(data,w,h);await fs.writeFile(path.join(assets,name),bytes);return hash(bytes);}
function boundsOf(triangles){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const t of triangles)for(const p of [t.a,t.b,t.c])for(let k=0;k<3;k++){assert(Number.isFinite(p[k]));lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}
  return {lo:lo.map(round),hi:hi.map(round)};
}
function nearestVertex(point,triangles){let result=Infinity;for(const t of triangles)for(const p of [t.a,t.b,t.c])result=Math.min(result,Math.hypot(...p.map((v,k)=>v-point[k])));return round(result);}
const silhouettes=[],entries=[];
for(const family of GRAY_FAMILIES){
  const started=performance.now();const built=buildGrayBody(family),source=built.model;
  assert(source.triangles.length>100&&source.triangles.length<12000,`${family}: bounded geometry`);
  const body=source.triangles.filter(t=>t.object===81),bounds=boundsOf(source.triangles),bodyBounds=boundsOf(body);
  assert(body.length>50,`${family}: authored body`);
  assert(bodyBounds.lo[1]>=-.025&&bodyBounds.lo[1]<=.08,`${family}: grounded body`);
  assert(bodyBounds.hi[1]<=1.85,`${family}: retain player scale`);
  for(const t of source.triangles)assert(t.normal.every(Number.isFinite),`${family}: finite normals`);
  for(const p of Object.values(built.anchors).flatMap(x=>Array.isArray(x[0])?x:[x]))assert(p.length===3&&p.every(Number.isFinite),`${family}: finite sockets`);
  const frame=bake(grayModel(source));const bodyFrame=bake(grayModel(source,true));
  assert(frame.bounds[0]>0&&frame.bounds[1]>0&&frame.bounds[2]<63&&frame.bounds[3]<79,`${family}: unclipped native frame`);
  assert(bodyFrame.pixels>100,`${family}: visible body`);
  const footDistances=built.anchors.feet.map(p=>nearestVertex(p,body));
  assert(footDistances.every(x=>x<=.23),`${family}: support socket near actual body`);
  const channels={};
  for(const [key,data] of Object.entries({gray:frame.gray,silhouette:frame.silhouette,body:bodyFrame.silhouette,normal:frame.normal,depth:frame.depth}))channels[key]={file:`assets/${family}-${key}.png`,sha256:await save(`${family}-${key}.png`,data)};
  // Re-raster at the exact production geometry multiplier. This is an offline
  // size reference, not a captured runtime frame or a replacement shader.
  const game=bake(grayModel(source),{...camera,scale:camera.scale*RIFT_PLAYER_PRESENTATION_SCALE});
  channels.game={file:`assets/${family}-game.png`,sha256:await save(`${family}-game.png`,game.gray)};
  silhouettes.push({family,mask:bodyFrame.silhouette});
  entries.push({family,...built.design,channels,triangles:source.triangles.length,bodyTriangles:body.length,bounds,bodyBounds,alphaBounds:frame.bounds,bodyPixels:bodyFrame.pixels,supportVertexDistances:footDistances,anchors:built.anchors,projectedAnchors:Object.fromEntries(Object.entries(built.anchors).map(([k,v])=>[k,k==='feet'?v.map(p=>project(rotate(p),camera).map(round)):k==='forward'?project(rotate(v),camera).map((x,i)=>round(x-project([0,0,0],camera)[i])):project(rotate(v),camera).map(round)])),offlineBuildAndExportMs:round(performance.now()-started)});
}
const pairwise=[];
for(let a=0;a<silhouettes.length;a++)for(let b=a+1;b<silhouettes.length;b++){
 let union=0,intersection=0;for(let i=3;i<64*80*4;i+=4){const x=!!silhouettes[a].mask[i],y=!!silhouettes[b].mask[i];if(x||y)union++;if(x&&y)intersection++;}
 const iou=round(intersection/union);assert(iou<.95,'Different families cannot share an effectively identical body silhouette');pairwise.push({a:silhouettes[a].family,b:silhouettes[b].family,iou});
}
const base=new Model();buildActor(base,[0,0,0],0,0);for(const t of base.triangles)t.object=81;
await save('human-gray.png',bake(grayModel(base)).gray);
await save('human-game.png',bake(grayModel(base),{...camera,scale:camera.scale*RIFT_PLAYER_PRESENTATION_SCALE}).gray);

// A single static board; all enlarged images use nearest-neighbour integer scale.
const svg=(w,h,content)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><style>text{font-family:Arial,'PingFang SC','Noto Sans CJK SC',sans-serif}</style>${content}</svg>`);
const W=1128,H=918,composites=[];
let captions='<rect width="1128" height="918" fill="#11191c"/><text x="28" y="40" fill="#e0dfd6" font-size="25">六族身体构型</text><text x="28" y="69" fill="#95a5a5" font-size="14">纯源 100% · 同角度 · 静态灰材 / 只审形体，尚无动作与最终材质</text>';
for(let i=0;i<entries.length;i++){
 const e=entries[i],x=24+(i%3)*368,y=92+Math.floor(i/3)*330;
 captions+=`<path d="M${x} ${y}h344" stroke="#344344"/><text x="${x+4}" y="${y+27}" fill="#dfddd1" font-size="18">${escape(e.label)}</text><text x="${x+220}" y="${y+56}" fill="#8b9b99" font-size="11">纯身体剪影 2×</text><text x="${x+4}" y="${y+302}" fill="#91a09e" font-size="12">3× 作者像素 · 相同光照 / 灯与工具均不发光</text>`;
 composites.push({input:await sharp(path.join(output,e.channels.gray.file)).resize(192,240,{kernel:'nearest'}).png().toBuffer(),left:x+6,top:y+45});
 composites.push({input:await sharp(path.join(output,e.channels.body.file)).resize(128,160,{kernel:'nearest'}).png().toBuffer(),left:x+214,top:y+68});
}
captions+='<path d="M28 767h1072" stroke="#344344"/><text x="28" y="795" fill="#bbbfb8" font-size="14">等效游戏尺寸 0.8× · 原角色与六族 / 同脚点、同相机</text>';
const strip=['human',...entries.map(e=>e.family)];
for(let i=0;i<strip.length;i++){
 composites.push({input:path.join(assets,`${strip[i]}-game.png`),left:230+i*115,top:802});
 captions+=`<text x="${230+i*115+32}" y="899" text-anchor="middle" fill="#82938f" font-size="12">${i===0?'原角色':escape(entries[i-1].label.split('｜')[0])}</text>`;
}
await sharp(svg(W,H,captions)).composite(composites).png().toFile(path.join(output,'overview.png'));
const cards=entries.map(e=>`<article><h2>${escape(e.label)}</h2><p>${escape(e.shape)}</p><div class="models"><figure><img class="large" src="${e.channels.gray.file}" alt="${escape(e.label)}灰材"><figcaption>3× 作者像素</figcaption></figure><figure><img class="sil" src="${e.channels.body.file}" alt="无道具身体剪影"><figcaption>2× 纯身体剪影</figcaption></figure></div><p class="dim">${escape(e.negativeSpace)}</p><div class="small"><img src="${e.channels.gray.file}" alt="1倍原像素"><span>1× 作者像素 · 64 × 80</span></div><details><summary>功能锚点与检查数据</summary><pre>${escape(JSON.stringify({anchors:e.anchors,triangles:e.triangles,bodyPixels:e.bodyPixels,bodyBounds:e.bodyBounds},null,2))}</pre><a href="${e.channels.normal.file}">同源法线</a> · <a href="${e.channels.depth.file}">同源深度</a></details></article>`).join('');
await fs.writeFile(path.join(output,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>六族身体构型 · B0-art.1</title><style>body{margin:0;background:#11191c;color:#dfdfd4;font:16px/1.65 system-ui,sans-serif}main{max-width:1128px;margin:36px auto;padding:0 24px}h1{font-size:30px;margin:0}header p{max-width:880px;color:#a1b0ad}a{color:#b9cec4}nav{margin:18px 0}section{display:grid;grid-template-columns:repeat(3,1fr);gap:24px}article{border-top:1px solid #3b4c4a;padding:14px 0}h2{font-size:21px;margin:0}article p{min-height:52px;margin:8px 0;font-size:14px}.models{display:flex;align-items:center;height:270px;gap:8px}figure{margin:0;text-align:center}img{image-rendering:pixelated;image-rendering:crisp-edges}.large{width:192px;height:240px}.sil{width:128px;height:160px}figcaption,.dim{font-size:12px;color:#8c9f9a}.small{display:flex;align-items:center;gap:12px;font-size:12px;color:#8c9f9a}.small img{width:64px;height:80px}details{font-size:12px;margin-top:12px;color:#99aaa6}pre{white-space:pre-wrap}.strip{display:flex;gap:40px;align-items:end;margin:20px 0 34px;padding:20px 0;border-bottom:1px solid #3b4c4a}.strip img{width:64px;height:80px}footer{margin:30px 0;color:#96a49f;font-size:13px}button{font:inherit}</style><main><header><h1>六族身体构型</h1><p>纯源同化 100%，同一个正斜视角。先看身体怎样站住、哪里被掏空、怎样握住工具。此页只展示静态灰材模型；动作、连续混合和最终皮肤留到后续批次。</p></header><nav><a href="overview.png">完整对照图</a> · <a href="manifest.json">模型与检查清单</a> · <a href="../../assimilation-appearance-study.md#six-family-body-design">设计正文</a></nav><h3>等效游戏尺寸</h3><p class="dim">原相机与 0.8 显示倍率重新栅格；用于尺度对照，非正式游戏截图。下方大图均为整数倍像素放大。</p><div class="strip">${strip.map((s,i)=>`<figure><img src="assets/${s}-game.png" alt="等效尺寸"><figcaption>${i===0?'原角色':escape(entries[i-1].label.split('｜')[0])}</figcaption></figure>`).join('')}</div><section>${cards}</section><footer>本批未进入关卡；没有加载游戏或存档。纯身体剪影移除灯、工具和背包，检查差异是否来自身体本身。灰材只采用几何法线与遮蔽，不以颜色、纹理、发光制造差异。<br>静态结构检查不代表战斗可用性、全向动画或艺术终审。</footer></main></html>`);
const sourceFiles=['tools/assimilation-gray-bodies/model.ts','tools/assimilation-gray-bodies/export.mjs','docs/art/demos/purification-last-light/model.ts','docs/art/demos/purification-last-light/render.ts','docs/art/demos/purification-last-light/actor.ts','src/entities/player-last-light-math.ts'];
const sourceHashes=Object.fromEntries(await Promise.all(sourceFiles.map(async p=>[p,hash(await fs.readFile(path.join(root,p)))])));
const manifest={version:1,status:'offline-static-candidate-not-integrated',scope:'B0-art.1: six pure families, A100, one shared pose/view',camera,yaw,riftScale:RIFT_PLAYER_PRESENTATION_SCALE,grayLight:light,entries,pairwiseSilhouetteIoU:pairwise,sourceHashes,checks:{finiteGeometry:true,grounded:true,unclipped:true,boundedTriangleCount:true,supportSocketsNearBody:true,nonIdenticalSilhouettes:true},limitations:['No animation, mixture, gameplay mounting or save changes.','Offline build/export times are not runtime/GPU budgets.','Grey inspection lighting is not production visibility or final materials.','Geometry sockets are initial author anchors, not certified attack/collision contracts.']};
await fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({output:path.relative(root,output),entries:entries.map(e=>({family:e.family,triangles:e.triangles,pixels:e.bodyPixels,ms:e.offlineBuildAndExportMs})),pairs:pairwise},null,2));
