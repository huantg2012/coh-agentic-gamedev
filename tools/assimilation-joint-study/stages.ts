import {Model,add,sub,mul,type V3,type Triangle} from '../../docs/art/demos/purification-last-light/model.ts';
import {buildActor,buildActorRightArm,ACTOR_LAMP_LOCAL,type ActorRightArmPose} from '../../docs/art/demos/purification-last-light/actor.ts';
import {buildJointFrame} from './geometry.ts';
import {buildReviewWeapon} from './weapon.ts';
import {REST_POSE,type StudyFamily,type StudyPose,type JointFrame,type JointSurface} from './protocol.ts';
import {STUDY_LEVELS} from './timeline.ts';

const neutral=new Model();buildActor(neutral,[0,0,0],0,0,undefined,0,null);
const armRest:ActorRightArmPose={shoulder:[.276,1.145,.008],elbow:[.36,.97,.18],wrist:[.39,.84,.30]};
const referenceArm=new Model();buildActorRightArm(referenceArm,armRest);
const highRest=new Map<StudyFamily,JointFrame>();
const mix=(a:V3,b:V3,t:number):V3=>add(mul(a,1-t),mul(b,t));
const smooth=(x:number):number=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
const rotate=(p:V3,yaw:number):V3=>[p[0]*Math.cos(yaw)+p[2]*Math.sin(yaw),p[1],-p[0]*Math.sin(yaw)+p[2]*Math.cos(yaw)];
const feet:V3[]=[[-.148,0,-.028],[.143,0,.127]];
function step(base:V3,offset:number,p:StudyPose):{point:V3;delta:V3;stance:boolean}{
 const q=p.gait/(2*Math.PI)+offset,cycle=Math.floor(q),u=q-cycle;
 const lift=u<.64?0:.10*Math.sin(Math.PI*(u-.64)/.36);
 const z=.65*(cycle-offset+.32+(u<.64?0:smooth((u-.64)/.36)))-p.travel;
 const delta:V3=[0,lift,z];return {point:add(base,delta),delta,stance:u<.64};
}
function hitAngle(t:number):number{return t<=0||t>=1?0:t<.28?-.82*smooth(t/.28):t<.5?-.82+1.38*smooth((t-.28)/.22):.56*(1-smooth((t-.5)/.5));}

/** Five authored checkpoints. Low/mid retain the accepted A actor; family
 * structures progressively occupy its torso. At 75 the remaining hood is
 * carried by the dominant nonhuman body. No claim of a finished continuous
 * topology transition between checkpoints, or production six-family blending. */
export function buildReviewFrame(family:StudyFamily,pose:StudyPose):JointFrame{
 if(!STUDY_LEVELS.some(a=>Math.abs(a/100-pose.amount)<1e-8))throw new Error('Select a supported assimilation checkpoint');
 const amount=pose.amount,high=buildJointFrame(family,{...pose,amount:1});
 if(amount===1)return buildReviewWeapon(high);
 const refHigh=highRest.get(family)??buildJointFrame(family,{...REST_POSE,amount:1});highRest.set(family,refHigh);
 const model=new Model(),rest:Triangle[]=[],surfaces:JointSurface[]=[];
 const push=(t:Triangle,r:Triangle,s:JointSurface):void=>{model.triangles.push(t);rest.push(r);surfaces.push(s);};
 const append=(source:Model,reference:readonly Triangle[],kind:JointSurface['kind'],infection:number):void=>{
  if(source.triangles.length!==reference.length)throw new Error('Unstable reference topology');
  source.triangles.forEach((t,i)=>push(t,reference[i]!,{kind,part:`human-${t.material}`,material:t.material,tint:t.tint,infection}));
 };
 if(amount===.75){
  high.model.triangles.forEach((t,i)=>push(t,high.restTriangles[i]!,high.surfaces[i]!));
  // A remnant hood is embedded in the upper body, not a complete second actor.
  const highPoint=family==='gel-flow'?[-.21,.88,-.10] as V3:[-.10,1.32,-.02] as V3;
  const humanCenter:V3=[0,1.47,.01],shape=new Model(),refs:Triangle[]=[];
  const attachment=add(high.anchors.lamp,rotate(sub(highPoint,refHigh.anchors.lamp),pose.yaw));
  for(const t of neutral.triangles){if(Math.min(t.a[1],t.b[1],t.c[1])<1.30)continue;
   const map=(p:V3):V3=>add(attachment,rotate(mul(sub(p,humanCenter),.52),pose.yaw));
   shape.triangle(map(t.a),map(t.b),map(t.c),t.material,t.tint);refs.push(t);
  }
  append(shape,refs,'human',.75);
  return buildReviewWeapon({...high,model,restTriangles:rest,surfaces});
 }
 const back=step(feet[0]!, .5,pose),front=step(feet[1]!,0,pose);
 const turnLift=.08*smooth(Math.abs(pose.yaw)/.25);back.delta=add(back.delta,[0,turnLift,0]);back.point=add(back.point,[0,turnLift,0]);if(turnLift>0)back.stance=false;
 const face=(p:V3):V3=>pose.yaw===0?p:add(front.point,rotate(sub(p,front.point),pose.yaw));
 const deform=(p:V3):V3=>{
  const upper=smooth((p[1]-.6)/.7),a=amount;
  // True geometry: gel bends and widens; slabs shear and thicken the trunk.
  return family==='gel-flow'?[p[0]*(1+.25*a*upper)-.12*a*upper,p[1]-.38*a*upper,p[2]+.24*a*upper]:[p[0]+.12*a*Math.sin(p[1]*8)*upper,p[1]-.16*a*upper,p[2]*(1+.45*a*upper)];
 };
 const bodyPoint=(p:V3):V3=>{
  const d=deform(p),sway=Math.sin(pose.gait)*pose.stride;
  if(p[1]<.73){const leg=p[0]<0?back:front;return add(d,mul(leg.delta,1-smooth((p[1]-.2)/.53)));}
  return add(d,[.012*sway,(pose.breath??0)-.13*pose.settle*smooth((p[1]-.65)/.6),.025*sway-.04*pose.settle]);
 };
 const posedHuman=new Model();
 for(const t of neutral.triangles)posedHuman.triangle(face(bodyPoint(t.a)),face(bodyPoint(t.b)),face(bodyPoint(t.c)),t.material,t.tint);
 append(posedHuman,neutral.triangles,'human',amount);
 const shoulder=bodyPoint(armRest.shoulder),baseWrist=bodyPoint(armRest.wrist);
 const angle=hitAngle(pose.attack),wrist=add(shoulder,rotate(sub(baseWrist,shoulder),angle));
 const elbow=mix(shoulder,wrist,.52),arm=new Model();
 const armPose:ActorRightArmPose={shoulder:face(shoulder),elbow:face(add(elbow,[.07,-.035,-.03])),wrist:face(wrist)};
 buildActorRightArm(arm,armPose);append(arm,referenceArm.triangles,'human',amount);
 // Family anatomy grows on torso supports; no additional ground feet or gear.
 if(amount>0){
  const unturned=pose.yaw===0?high:buildJointFrame(family,{...pose,yaw:0,amount:1});
  const scale=amount===.25?.33:.62,offset:V3=[0,family==='gel-flow'?.67:.30,0];
  high.model.triangles.forEach((t,i)=>{
   const surface=high.surfaces[i]!;
   if(surface.kind!=='body')return;
   if(amount===.25&&!['gel-rear','slab-upper','slab-middle'].includes(surface.part))return;
   const map=(p:V3):V3=>face(add(mul(p,scale),[offset[0],offset[1]-.13*pose.settle,offset[2]]));
   // Use the unturned high solver, avoiding a second yaw on embedded anatomy.
   const u=unturned.model.triangles[i]!;
   const m=new Model();m.triangle(map(u.a),map(u.b),map(u.c),t.material,t.tint);
   push(m.triangles[0]!,high.restTriangles[i]!,surface);
  });
 }
 const lamp=face(bodyPoint(ACTOR_LAMP_LOCAL)),grip=armPose.wrist;
 const direction=rotate([-.13,-.25,.96],angle+pose.yaw);
 return buildReviewWeapon({model,restTriangles:rest,surfaces,root:high.root,anchors:{feet:[face(back.point),face(front.point)],lamp,grip,toolTip:add(grip,mul(direction,.4)),pack:face(bodyPoint([0,.94,-.28]))},contacts:[{id:'back',point:face(back.point),stance:back.stance},{id:'front',point:face(front.point),stance:front.stance}]});
}
