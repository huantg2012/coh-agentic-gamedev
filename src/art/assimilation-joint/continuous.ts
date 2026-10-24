/** Continuous geometric correspondence between the approved checkpoints.
 * Shared reference triangles stay paired; appearing tissue unfolds from the
 * nearest functional support instead of dissolving or switching whole models. */
import {Model,add,mul,type V3,type Triangle} from '../../../docs/art/demos/purification-last-light/model';
import {buildReviewFrame} from './stages';
import type {JointFrame,JointSurface,StudyFamily,StudyPose} from './protocol';
const lerp=(a:V3,b:V3,t:number):V3=>a.map((v,i)=>v+(b[i]!-v)*t) as unknown as V3;
const key=(t:Triangle,s:JointSurface):string=>`${s.kind}:${s.part}:${t.material}:${JSON.stringify([t.a,t.b,t.c])}`;
const support=(f:JointFrame,t:Triangle,s:JointSurface):V3=>{
 if(s.kind==='lamp')return f.anchors.lamp;
 if(s.kind==='pack')return f.anchors.pack;
 if(s.kind==='tool'||s.part.includes('grip')||s.part.includes('arm'))return f.anchors.grip;
 const y=(t.a[1]+t.b[1]+t.c[1])/3,x=(t.a[0]+t.b[0]+t.c[0])/3;
 if(y<.65||s.part.includes('foot')||s.part.includes('support'))return f.anchors.feet[x<0?0:1]!;
 return add(mul(f.anchors.lamp,.5),mul(f.anchors.pack,.5));
};
export function blendJointFrames(a:JointFrame,b:JointFrame,t:number):JointFrame{
 if(t<=0)return a;if(t>=1)return b;
 const model=new Model(),restTriangles:Triangle[]=[],surfaces:JointSurface[]=[];
 const indexes=new Map<string,number[]>();
 b.restTriangles.forEach((r,i)=>{const k=key(r,b.surfaces[i]!);const list=indexes.get(k)??[];list.push(i);indexes.set(k,list);});
 const used=new Set<number>();
 const emit=(left:Triangle,right:Triangle,ref:Triangle,s:JointSurface)=>{
  model.triangle(lerp(left.a,right.a,t),lerp(left.b,right.b,t),lerp(left.c,right.c,t),left.material,left.tint+(right.tint-left.tint)*t);
  restTriangles.push(ref);surfaces.push(s);
 };
 a.model.triangles.forEach((tri,i)=>{
  const s=a.surfaces[i]!,r=a.restTriangles[i]!,j=indexes.get(key(r,s))?.shift();
  if(j!==undefined){used.add(j);const bs=b.surfaces[j]!;const ga=s.gelMix??(s.family==='gel-flow'?1:0),gb=bs.gelMix??(bs.family==='gel-flow'?1:0);emit(tri,b.model.triangles[j]!,r,{...s,gelMix:s.family&&bs.family?ga+(gb-ga)*t:undefined,infection:(s.infection??0)+((bs.infection??0)-(s.infection??0))*t});}
  else{const p=support(b,r,s);emit(tri,{...tri,a:p,b:p,c:p},r,s);}
 });
 b.model.triangles.forEach((tri,i)=>{if(used.has(i))return;const s=b.surfaces[i]!,r=b.restTriangles[i]!,p=support(a,r,s);emit({...tri,a:p,b:p,c:p},tri,r,s);});
 return {model,restTriangles,surfaces,root:lerp(a.root,b.root,t),anchors:{
  feet:a.anchors.feet.map((p,i)=>lerp(p,b.anchors.feet[i]!,t)),lamp:lerp(a.anchors.lamp,b.anchors.lamp,t),
  grip:lerp(a.anchors.grip,b.anchors.grip,t),toolTip:lerp(a.anchors.toolTip,b.anchors.toolTip,t),pack:lerp(a.anchors.pack,b.anchors.pack,t)},
  contacts:a.contacts.map((c,i)=>({...c,point:lerp(c.point,b.contacts[i]!.point,t),stance:c.stance&&b.contacts[i]!.stance}))};
}
export function buildContinuousJoint(family:StudyFamily,pose:StudyPose):JointFrame{
 const amount=Math.max(0,Math.min(1,pose.amount)),lo=Math.floor(amount*4)/4,hi=Math.min(1,lo+.25),fraction=(amount-lo)*4;
 const frame=buildReviewFrame(family,{...pose,amount:lo});
 const result=fraction<1e-8?frame:blendJointFrames(frame,buildReviewFrame(family,{...pose,amount:hi}),fraction*fraction*(3-2*fraction));
 // Identity is attached to tissue, not inferred from the currently visited map.
 return {...result,surfaces:result.surfaces.map(s=>({...s,family}))};
}
