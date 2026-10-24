import {add,sub,mul,type V3} from '../../../docs/art/demos/purification-last-light/model.ts';
import type {StudyPose} from './protocol.ts';

const TAU=Math.PI*2;
export const smoothMotion=(x:number):number=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
export const yawPoint=(p:V3,a:number):V3=>[p[0]*Math.cos(a)+p[2]*Math.sin(a),p[1],-p[0]*Math.sin(a)+p[2]*Math.cos(a)];
export const pitchPoint=(p:V3,a:number):V3=>[p[0],p[1]*Math.cos(a)-p[2]*Math.sin(a),p[1]*Math.sin(a)+p[2]*Math.cos(a)];
const blend=(a:V3,b:V3,t:number):V3=>add(mul(a,1-t),mul(b,t));
const step=(t:number,a:number,b:number):number=>smoothMotion((t-a)/(b-a));
/** Turn out, settle on both feet, then take two steps back. No orbit pivot. */
export const turnHeading=(t:number):number=>1.30*(step(t,.12,.43)-step(t,.60,.91));
function track(t:number,values:readonly number[]):number{
 const keys=[0,.26,.48,.65,1];
 for(let i=1;i<keys.length;i++)if(t<=keys[i]!)return values[i-1]!+(values[i]!-values[i-1]!)*step(t,keys[i-1]!,keys[i]!);
 return values[values.length-1]!;
}
function footTurn(t:number,front:boolean):{yaw:number;lift:number;stance:boolean}{
 const out=front?[.07,.25]:[.28,.46],back=front?[.76,.94]:[.55,.73];
 const q=step(t,out[0]!,out[1]!),r=step(t,back[0]!,back[1]!);
 const lift=.13*(Math.sin(Math.PI*q)+Math.sin(Math.PI*r));
 return {yaw:1.30*(q-r),lift,stance:lift<1e-7};
}
export interface MotionRig {
 pelvisYaw:number;chestYaw:number;pitch:number;armYaw:number;armPitch:number;raise:number;
 toWorld:(p:V3)=>V3;
 toLocal:(p:V3)=>V3;
 foot:(base:V3,offset:number)=>{point:V3;stance:boolean;map:(p:V3)=>V3};
}

/** Shared action intent for human and nonhuman bodies. Feet are solved in
 * world space independently; the trunk turns about its own centre. The maps
 * return local coordinates so downstream geometry is transformed only once. */
export function solveMotion(p:StudyPose):MotionRig{
 const a=p.attack,turn=p.turn;
 const frontTurn=turn===undefined?undefined:footTurn(turn,true);
 const rearTurn=turn===undefined?undefined:footTurn(turn,false);
 const load=(rearTurn?.lift??0)-(frontTurn?.lift??0);
 const localShift:V3=[track(a,[0,-.035,.045,.06,0])+load*.40,
  track(a,[0,-.075,-.025,-.045,0])-Math.abs(load)*.12,
  track(a,[0,-.065,.13,.16,0])];
 const shift=yawPoint(localShift,p.yaw);
 const toWorld=(v:V3):V3=>add(yawPoint(v,p.yaw),shift);
 const toLocal=(v:V3):V3=>yawPoint(sub(v,shift),-p.yaw);
 const lead=turn===undefined?0:.12*(step(turn,.02,.12)-step(turn,.30,.46)-step(turn,.50,.60)+step(turn,.78,.94));
 return {
  pelvisYaw:track(a,[0,-.18,.30,.36,0]),chestYaw:track(a,[0,-.44,.58,.72,0])+lead,
  pitch:track(a,[0,-.10,.22,.27,0]),
  // The shoulder carries the windup above the head; contact and recovery
  // retain their existing poses. This envelope is zero for every other clip.
  armYaw:track(a,[0,-.88,.66,.96,0]),armPitch:track(a,[0,-1.55,.14,.25,0]),raise:track(a,[0,1,0,0,0]),
  toWorld,toLocal,
  foot(base,offset){
   const q=p.gait/TAU+offset,cycle=Math.floor(q),u=q-cycle;
   const gaitLift=u<.64?0:.10*Math.sin(Math.PI*(u-.64)/.36);
   const z=(p.strideLength??.65)*(cycle-offset+.32+(u<.64?0:smoothMotion((u-.64)/.36)))-p.travel;
   const starting=add(base,mul([0,gaitLift,z],p.footMotionScale??1));
   const turning=offset===0?frontTurn:rearTurn;
   const angle=turning?(p.turnBaseYaw??0)+turning.yaw*(p.turnAngle??1.30)/1.30:p.yaw;
   let target=add(yawPoint(starting,angle),[0,turning?.lift??0,0]);
   let stance=u<.64&&(turning?.stance??true);
   if(offset===0&&a>0){
    const out=step(a,.28,.44),back=step(a,.74,.94);
    const lift=.10*(Math.sin(Math.PI*out)+Math.sin(Math.PI*back));
    target=add(target,yawPoint([.025*(out-back),lift,.18*(out-back)],p.yaw));
    stance=stance&&lift<1e-7;
   }
   return {point:toLocal(target),stance,map(v){return toLocal(add(target,yawPoint(sub(v,base),angle)));}};
  },
 };
}

/** Human trunk bends between a fixed foot region and a turning chest. */
export function humanTrunk(p:V3,rig:MotionRig):V3{
 const upper=smoothMotion((p[1]-.65)/.65),leg=smoothMotion((p[1]-.18)/.55);
 const pivot:V3=[0,.72,.03];
 const transformed=add(pivot,yawPoint(pitchPoint(sub(p,pivot),rig.pitch*upper),rig.pelvisYaw+(rig.chestYaw-rig.pelvisYaw)*upper));
 return blend(p,transformed,leg);
}
