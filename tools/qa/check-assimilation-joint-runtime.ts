import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import sharp from 'sharp';
import {bakeAssimilationModel} from '../../src/art/assimilation-model/worker';
import {buildContinuousJoint,blendJointFrames} from '../../src/art/assimilation-joint/continuous';
import {cross,sub,dot} from '../../docs/art/demos/purification-last-light/model';
import {REST_POSE} from '../../src/art/assimilation-joint/protocol';
import {AssimilationStatePresentation} from '../../src/art/assimilation-state-presentation';
import {JointTurnPresentation,runtimeJointPose} from '../../src/art/assimilation-model/motion';
import {jointContactPixels} from '../../src/art/assimilation-model/contact';
import {sampleWorldMaterialLight} from '../../src/entities/form-renderers/d/world-material-light';
import {renderCrowbarPixels} from '../../src/art/crowbar-pixels';
import type {AssimilationModelRequest,AssimilationModelFrame,JointAppearance} from '../../src/art/assimilation-model/protocol';
const out=process.env.COH_JOINT_CHECK_DIR ?? 'docs/qa/artifacts/assimilation-joint-runtime-2026-10-24';
mkdirSync(out,{recursive:true});
const enabled=readFileSync('data/rift-native-worlds.csv','utf8').trim().split('\n').slice(1).map(l=>l.split(',')).filter(r=>r[3]==='true').map(r=>r[0]).sort();
assert.deepEqual(enabled,['cinder-ridge','crystal-fibre','ruptured-film']);
const lighting={lights:[{x:0,y:0,z:10,radius:100,intensity:1,color:[1,1,1] as const}]};
const diffuse:[number,number,number]=[0,0,0],specular:[number,number,number]=[0,0,0];
const oldLight=[...sampleWorldMaterialLight(lighting,0,0,0,0,0,1,true)];
sampleWorldMaterialLight(lighting,0,0,0,0,0,1,true,diffuse,specular,.32,[0,0,1]);
assert.deepEqual(diffuse,oldLight,'opt-in roughness preserves existing diffuse lighting');assert(specular.every(v=>v>0));
sampleWorldMaterialLight({...lighting,shadeAt:()=>0},0,0,0,0,0,1,true,diffuse,specular,.32,[0,0,1]);assert(specular.every(v=>v===0),'occluded lights cannot create wet highlights');
sampleWorldMaterialLight(lighting,0,0,0,0,0,1,true,diffuse,specular,1,[0,0,1]);assert(specular.every(v=>v===0),'rough surface cannot read as gel');
const projection=new AssimilationStatePresentation();
const joint=(worlds:Record<string,number>,amount=100):JointAppearance=>{
 projection.update(amount,{version:1,worlds,unattributed:0},0,false,false);
 return structuredClone(projection.joint);
};
for(const world of ['cinder-ridge','crystal-fibre','ruptured-film']){
 const j=joint({[world]:100});assert.equal(j.gel+j.slab,0,'three open worlds never impersonate newly admitted bodies');
}
assert.equal(joint({'gel-rafts':100}).gel,1);assert.equal(joint({'ash-strata':100}).slab,1);
const healed=joint({'gel-rafts':12,'ash-strata':8},20);assert.equal(healed.gel,.6);assert.equal(healed.slab,.4);
assert.equal(joint({},0).gel,0);
let id=0,frames=0,maxMs=0;
const base={amount:1,fibre:.5,structure:0,phase:null,breath:0,yaw:0} as const;
const poses=[{pose:'idle'},{pose:'walk',phase:Math.PI/3},{pose:'sit',seatHeight:.48},{part:'strike',attackSample:3},{part:'strike',attackSample:8},{pose:'turn',turnFromYaw:-Math.PI/4,turnDirection:1,turnStage:0}] as const;
const cards:{frame:AssimilationModelFrame;label:string;weapon:boolean}[]=[];
for(const [family,world] of [['gel-flow','gel-rafts'],['folded-slab','ash-strata']] as const){
 for(const amount of [0,.125,.25,.375,.5,.625,.75,.875,1])for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(let p=0;p<poses.length;p++){
  const request:AssimilationModelRequest={id:++id,...base,amount,yaw,...poses[p]!,joint:joint({[world]:100})};
  const f=bakeAssimilationModel(request);frames++;maxMs=Math.max(maxMs,f.buildMs+f.bakeMs);
  assert(f.triangles>100);assert(f.albedo.some((v,i)=>i%4===3&&v===255));
  for(let i=0;i<5120;i++)assert.equal(f.albedo[i*4+3],f.normal[i*4+3]);
  for(const socket of [f.meta.lamp,f.meta.wrist.world,f.meta.shoulder.world,...(f.meta.feet??[])])assert(socket.every(Number.isFinite));
  assert(f.meta.shadowCapsules.length<=14);
  if(f.meta.feet)assert(f.meta.feet.every(p=>p[1]>=-.03),'feet cannot pass through floor');
  if(amount>0)assert.equal(f.meta.materialBaked,true);
  if(yaw===0&&[0,.5,1].includes(amount)&&[0,2,3,4].includes(p))cards.push({frame:f,label:`${family==='gel-flow'?'GEL':'SLAB'} ${amount*100}% ${['IDLE','WALK','SIT','RAISE','HIT'][p]}`,weapon:p!==2});
 }
 // Check geometric continuity from both sides of the authored checkpoints.
 for(const amount of [.25,.5,.75]){
  const bounds=(a:number)=>{
   const f=buildContinuousJoint(family,{...REST_POSE,amount:a});
   const points=f.model.triangles.filter(t=>{const n=cross(sub(t.b,t.a),sub(t.c,t.a));return dot(n,n)>1e-16;}).flatMap(t=>[t.a,t.b,t.c]);
   return [0,1,2].flatMap(k=>[Math.min(...points.map(p=>p[k]!)),Math.max(...points.map(p=>p[k]!))]);
  };
  const a=bounds(amount-1e-6),b=bounds(amount+1e-6);assert(a.every((v,i)=>Math.abs(v-b[i]!)<.001));
 }
}
const mixedSkin=blendJointFrames(buildContinuousJoint('folded-slab',{...REST_POSE,amount:.5}),buildContinuousJoint('gel-flow',{...REST_POSE,amount:.5}),.8).surfaces.filter(s=>s.kind==='human'&&s.gelMix!==undefined);
assert(mixedSkin.length>100&&mixedSkin.every(s=>Math.abs(s.gelMix!-.8)<1e-9),'shared human skin must follow both family weights, not the first family');
for(const weights of [{gel:.5,slab:.5},{gel:.25,slab:0},{gel:0,slab:.3}]){
 const j={...joint({'gel-rafts':50,'ash-strata':50}),...weights};
 const f=bakeAssimilationModel({id:++id,...base,amount:.7,joint:j,part:'strike',attackSample:3});
 assert(f.meta.toolTip!.world[1]>f.meta.wrist.world[1],'raised tool points above hand in mixed body');frames++;
}
assert.throws(()=>bakeAssimilationModel({id:++id,...base,joint:{...healed,gel:NaN}}));
const turn=new JointTurnPresentation(),yaws=[0,Math.PI/2,Math.PI,Math.PI*1.5];
const idle={yaw:0,phase:null,breath:0} as const;
assert.equal(turn.select(idle,yaws,0).pose,undefined);
assert.equal(turn.select({...idle,yaw:Math.PI/2},yaws,10).turnStage,0);
assert.equal(turn.select({...idle,yaw:Math.PI/2},yaws,180).turnStage,1);
assert.equal(turn.select({...idle,yaw:Math.PI/2},yaws,400).pose,undefined);
assert.equal(turn.select({...idle,yaw:Math.PI,part:'strike'},yaws,410).pose,undefined,'combat never waits for turn completion');
const motion=runtimeJointPose({id:1,...base,phase:Math.PI,pose:'walk'});
assert.equal(motion.travel,.625,'half of the original travel cycle advances one new step');
const contact=jointContactPixels([[0,0,0]]),raised=jointContactPixels([[0,.2,0]]);assert(contact.some(v=>v>0));assert(raised.every(v=>v===0));
// Offline production buffers, one neutral inspection light; NOT gameplay capture.
const crowbar=renderCrowbarPixels('ordinary','standard','world');
const composites:sharp.OverlayOptions[]=[];
for(let n=0;n<cards.length;n++){
 const {frame:f,label,weapon}=cards[n]!,pixels=new Uint8Array(64*80*4);
 for(let i=0;i<5120;i++){
  if(!f.albedo[i*4+3])continue;
  const nx=f.normal[i*4]!/127.5-1,ny=f.normal[i*4+1]!/127.5-1,nz=f.normal[i*4+2]!/127.5-1;
  const light=.40+.65*Math.max(0,nx*-.35+ny*.75+nz*.55);
  for(let c=0;c<3;c++)pixels[i*4+c]=Math.min(255,f.albedo[i*4+c]!*light);pixels[i*4+3]=255;
 }
 if(weapon&&f.meta.toolTip){
  const grip=f.meta.wrist.screen,tip=f.meta.toolTip.screen,dx=tip[0]-grip[0],dy=tip[1]-grip[1],length=Math.hypot(dx,dy),scale=length/20;
  // Same inventory sprite, pivot and projected orientation as the runtime.
  const angle=Math.atan2(dy,dx)+Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
  for(let y=0;y<80;y++)for(let x=0;x<64;x++){
   const px=(x+.5-grip[0])/scale,py=(y+.5-grip[1])/scale;
   const tx=Math.floor(c*px+s*py+16),ty=Math.floor(-s*px+c*py+24);
   if(tx<0||ty<0||tx>=32||ty>=32)continue;const k=(ty*32+tx)*4;
   if(crowbar.data[k+3])pixels.set(crowbar.data.slice(k,k+4),(y*64+x)*4);
  }
 }
 const image=await sharp(pixels,{raw:{width:64,height:80,channels:4}}).resize(128,160,{kernel:'nearest'}).png().toBuffer();
 const col=n%6,row=Math.floor(n/6);composites.push({input:image,left:col*160+16,top:row*192+28});
 const labelSvg=Buffer.from(`<svg width="160" height="24"><text x="5" y="17" font-family="monospace" font-size="10" fill="#c9d1c8">${label}</text></svg>`);
 composites.push({input:labelSvg,left:col*160,top:row*192});
}
await sharp({create:{width:960,height:Math.ceil(cards.length/6)*192,channels:4,background:'#0d1518'}}).composite(composites).png().toFile(`${out}/production-frames.png`);
const report={pass:true,frames,maxOfflineFrameMs:Number(maxMs.toFixed(2)),threeWorldsRemainLocked:true,checks:['persistent family selection','healing source ratio','four material channels','finite sockets','ground contacts','midpoint continuity','mixed sources and shared-skin weights','live turn interruption','travel calibration','malformed request rejection','three-world CSV lock','real-light roughness and shadow parity'],limits:'Offline production baker and pure presentation scheduling only; no actual gameplay, browser Worker throughput, GPU, or runtime human acceptance.'};
writeFileSync(`${out}/checks.json`,JSON.stringify(report,null,2)+'\n');
writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>同化形体 · 正式管线离线检查</title><style>body{background:#0d1518;color:#c9d1c8;font:16px system-ui;max-width:1000px;margin:32px auto}img{width:960px;image-rendering:pixelated}</style><h1>同化形体 · 正式管线离线检查</h1><p>正式 Worker 输出的颜色、法线、深度与材质；固定检查光。不是游戏截图。举械采用实际撬棍贴图；尚未进行游戏实机验证。</p><p>GEL 凝胶 / SLAB 层片；IDLE 站立 / SIT 停驻 / RAISE 蓄力 / HIT 挥击。两族接入备用，三图锁定保持。</p><img src="production-frames.png"><p><a href="checks.json">限定检查结果</a></p>`);
console.log(JSON.stringify(report,null,2));
