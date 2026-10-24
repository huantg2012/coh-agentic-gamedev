/** Approved two-family appearance adapter. No gameplay or save ownership. */
import {Model,type V3} from '../../../docs/art/demos/purification-last-light/model';
import {project} from '../../../docs/art/demos/purification-last-light/render';
import {buildContinuousJoint,blendJointFrames} from '../assimilation-joint/continuous';
import {renderJointFrame,sampleJointSurface} from '../assimilation-joint/render';
import {type JointFrame,type JointSurface} from '../assimilation-joint/protocol';
import {ASSIMILATION_SURFACE_STRIDE,AssimilationLookParameters,writeAssimilationSurface,sampleAssimilationSurface} from '../assimilation-appearance';
import {ASSIMILATION_MODEL_CAMERA,buildAssimilationModel} from './geometry';
import type {AssimilationModelFrame,AssimilationModelRequest,AssimilationModelSocket} from './protocol';
import {runtimeJointPose} from './motion';
const midpoint=(a:V3,b:V3):V3=>a.map((v,i)=>(v+b[i]!)/2) as unknown as V3;
function shadow(frame:JointFrame):number[][]{
 const groups=new Map<string,V3[]>();
 frame.model.triangles.forEach((t,i)=>{const s=frame.surfaces[i]!;if(s.kind==='tool'||s.kind==='lamp')return;const k=s.kind==='human'||s.kind==='legacy'?'human':s.part;const list=groups.get(k)??[];list.push(t.a,t.b,t.c);groups.set(k,list);});
 return [...groups.values()].slice(0,14).map(points=>{
  const lo=[0,1,2].map(k=>Math.min(...points.map(p=>p[k]!))),hi=[0,1,2].map(k=>Math.max(...points.map(p=>p[k]!)));
  const c=lo.map((v,k)=>(v+hi[k]!)/2),axis=[0,1,2].sort((a,b)=>(hi[b]!-lo[b]!)-(hi[a]!-lo[a]!))[0]!;
  const r=Math.max(.025,...[0,1,2].filter(k=>k!==axis).map(k=>(hi[k]!-lo[k]!)*.38));
  const a=[...c],b=[...c];a[axis]=Math.min(c[axis]!,lo[axis]!+r);b[axis]=Math.max(c[axis]!,hi[axis]!-r);
  return [...a,...b,r];
 });
}
export function bakeJointRuntime(request:AssimilationModelRequest):AssimilationModelFrame|null{
 const weights=request.joint,total=weights?weights.gel+weights.slab:0;
 if(!weights||total<=0||request.amount===0)return null;
 if(request.part==='arm'||request.part==='withoutArm')throw new Error('Joint bodies require whole-body actions');
 const start=performance.now(),pose=runtimeJointPose(request);
 const gel=weights.gel>0?buildContinuousJoint('gel-flow',pose):null;
 const slab=weights.slab>0?buildContinuousJoint('folded-slab',pose):null;
 let frame=gel&&slab?blendJointFrames(slab,gel,weights.gel/total):(gel??slab)!;
 const legacy=buildAssimilationModel({...request,joint:null});
 if(total<1-1e-8){
  const anchors={feet:[[0,0,-.05],[0,0,.10]] as V3[],lamp:legacy.meta.lamp as V3,grip:legacy.meta.wrist.world as V3,
   toolTip:(legacy.meta.toolTip?.world??frame.anchors.toolTip) as V3,pack:[0,.94,-.28] as V3};
  const base:JointFrame={model:legacy.model,restTriangles:legacy.model.triangles,surfaces:legacy.model.triangles.map(t=>({kind:'legacy',part:`legacy-${t.material}`,material:t.material,tint:t.tint})),root:[0,0,0],anchors,contacts:frame.contacts};
  frame=blendJointFrames(base,frame,total);
 }
 // Seated human landmarks bend at hips/knees; high bodies fold onto the seat.
 // This is a geometric pose, not a sprite translation; soles stay grounded.
 if(request.pose==='sit'){
  const h=request.seatHeight??.48,x=Math.max(0,Math.min(1,(request.amount-.5)*4)),high=x*x*(3-2*x);
  const c=Math.cos(request.yaw),s=Math.sin(request.yaw);
  const map=(p:V3):V3=>{
   const lx=p[0]*c-p[2]*s,lz=p[0]*s+p[2]*c,y=p[1];
   const knots=[0,.18,.40,.72,2],dy=[0,0,h+.02-.40,h-.68,h-.68],dz=[.38,.38,.36,-.06,-.06];
   let i=1;while(i<knots.length-1&&y>knots[i]!)i++;
   const t=Math.max(0,Math.min(1,(y-knots[i-1]!)/(knots[i]!-knots[i-1]!)));
   const yy=y+(1-high)*(dy[i-1]!+(dy[i]!-dy[i-1]!)*t)+high*h*Math.min(1,Math.max(0,y/.45));
   const zz=lz+(1-high)*(dz[i-1]!+(dz[i]!-dz[i-1]!)*t);
   return [lx*c+zz*s,yy,-lx*s+zz*c];
  };
  const m=new Model();for(const t of frame.model.triangles)m.triangle(map(t.a),map(t.b),map(t.c),t.material,t.tint);
  frame={...frame,model:m,anchors:{feet:frame.anchors.feet.map(map),lamp:map(frame.anchors.lamp),grip:map(frame.anchors.grip),toolTip:map(frame.anchors.toolTip),pack:map(frame.anchors.pack)}};
 }
 // Tools are the actual inventory item in Rift. Haven has no equipped weapon.
 const model=new Model(),refs:typeof frame.restTriangles[number][]=[],surfaces:JointSurface[]=[];
 frame.model.triangles.forEach((t,i)=>{if(frame.surfaces[i]!.kind==='tool')return;model.triangles.push(t);refs.push(frame.restTriangles[i]!);surfaces.push(frame.surfaces[i]!);});
 frame={...frame,model,restTriangles:refs,surfaces};
 const built=performance.now();
 const look=new AssimilationLookParameters();look.set(weights.legacy);
 const surfaceData=new Uint8Array(ASSIMILATION_SURFACE_STRIDE),sample=new Float32Array(5);
 const r=renderJointFrame(frame,'folded-slab','material','rift',true,{scale:ASSIMILATION_MODEL_CAMERA.scale,surface:(s,p)=>{
  if(s.kind!=='legacy'){
   if(s.gelMix!==undefined){
    const a=sampleJointSurface('folded-slab',s,p,'material',weights.slabPalette),b=sampleJointSurface('gel-flow',s,p,'material',weights.gelPalette),t=s.gelMix;
    return {color:a.color.map((v,i)=>v+(b.color[i]!-v)*t) as unknown as V3,roughness:a.roughness+(b.roughness-a.roughness)*t,emission:a.emission+(b.emission-a.emission)*t};
   }
   return sampleJointSurface(s.family??'folded-slab',s,p,'material',s.family==='gel-flow'?weights.gelPalette:weights.slabPalette);
  }
  const base=sampleJointSurface('folded-slab',{...s,kind:'human',infection:0},p,'material');
  writeAssimilationSurface(...p,Math.max(...base.color),base.emission,surfaceData,0);
  sampleAssimilationSurface(surfaceData,0,look,...base.color,sample);
  return {...base,color:[sample[0]!,sample[1]!,sample[2]!]};
 }});
 const depth=new Uint8Array(64*80*4),material=new Uint8Array(r.roughSpec);
 for(let i=0;i<5120;i++)if(r.albedo[i*4+3]){const d=Math.max(1,Math.min(65535,Math.round((r.depth[i]!+80)*256)));depth.set([d>>8,d&255,4,255],i*4);material[i*4+3]=r.roughSpec[i*4+2]!/2;material[i*4+2]=235;}
 const socket=(world:V3):AssimilationModelSocket=>{const p=project(world,ASSIMILATION_MODEL_CAMERA);return{world,screen:[p[0],p[1]]};};
 return {id:request.id,width:64,height:80,albedo:new Uint8Array(r.albedo),normal:new Uint8Array(r.normal),material,depth,
  meta:{...legacy.meta,materialBaked:true,feet:frame.anchors.feet,lamp:frame.anchors.lamp,wrist:socket(frame.anchors.grip),shoulder:socket(midpoint(frame.anchors.lamp,frame.anchors.grip)),toolTip:socket(frame.anchors.toolTip),shadowCapsules:shadow(frame)},
  buildMs:built-start,bakeMs:performance.now()-built,triangles:model.triangles.length};
}
