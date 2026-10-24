import { REST_POSE, type StudyPose } from './protocol.ts';
import {turnHeading} from './motion.ts';

const TAU = Math.PI * 2;
const smooth = (x: number): number => { const q=Math.max(0,Math.min(1,x));return q*q*(3-2*q); };

export const STUDY_LEVELS = [0,25,50,75,100] as const;
export const STUDY_ACTIONS = [
  {id:'idle',label:'待机',duration:2.4},
  {id:'walk',label:'行走',duration:2.4},
  {id:'stop',label:'停步',duration:2},
  {id:'turn',label:'转身',duration:3},
  {id:'attack',label:'持械挥击',duration:1.4},
  {id:'settle',label:'收拢 / 恢复',duration:3},
] as const;
export type StudyAction = typeof STUDY_ACTIONS[number]['id'];
/** Manual action clips never advance into another action or wrap themselves. */
export function sampleAction(action:StudyAction,seconds:number,amount:number):{pose:StudyPose;label:string;phase:string}{
 const entry=STUDY_ACTIONS.find(a=>a.id===action);if(!entry)throw new Error('Unknown study action');
 if(!Number.isFinite(seconds)||!Number.isFinite(amount)||amount<0||amount>1)throw new Error('Invalid clip input');
 const t=Math.max(0,Math.min(entry.duration,seconds)),u=t/entry.duration,pose={...REST_POSE,amount};
 if(action==='idle')pose.breath=Math.sin(u*TAU)*.018;
 if(action==='walk'){pose.gait=u*TAU*2;pose.travel=u*1.3;pose.stride=1;}
 if(action==='stop'){const q=2*u-u*u;pose.gait=q*TAU;pose.travel=q*.65;pose.stride=1-smooth(u);}
 if(action==='turn'){pose.turn=u;pose.yaw=turnHeading(u);}
 if(action==='attack')pose.attack=u;
 if(action==='settle')pose.settle=Math.sin(u*Math.PI)**2;
 return {pose,label:entry.label,phase:action};
}
