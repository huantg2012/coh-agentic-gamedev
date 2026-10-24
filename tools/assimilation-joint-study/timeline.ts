import { REST_POSE, type StudyPose } from './protocol.ts';

export const STUDY_DURATION = 20;
const TAU = Math.PI * 2;
const smooth = (x: number): number => { const q=Math.max(0,Math.min(1,x));return q*q*(3-2*q); };
/** One bounded joint probe; no game input or simulation. Continuous phase joins. */
export function sampleStudy(seconds: number): {pose:StudyPose;label:string;phase:string} {
  const elapsed=Math.max(0,seconds), loops=Math.floor(elapsed/STUDY_DURATION);
  const t=elapsed%STUDY_DURATION;
  const pose={...REST_POSE};
  let phase='walk',label='承重前行 → 停步';
  if(t<5){
    // Two cycles, eased root translation, then stop in the same grounded pose.
    const q=smooth(t/5)*2;
    pose.gait=q*TAU;pose.travel=q*.65;
    pose.stride=smooth(t/.5)*(1-smooth((t-4.5)/.5));
  } else {
    pose.gait=TAU*2;pose.travel=1.3;
    if(t<9){phase='turn';label='原地左右转向';const q=(t-5)/4;pose.yaw=Math.sin(smooth(q)*TAU)*1.25;}
    else if(t<12){phase='attack';label='蓄力 → 接触 → 收势';pose.attack=(t-9)/3;}
    else if(t<15){phase='settle';label='停驻收拢 → 恢复';pose.settle=Math.sin((t-12)/3*Math.PI)**2;}
    else {phase='amount';label='A100 → A90 → A100 · 局部形变';pose.amount=1-.1*Math.sin((t-15)/5*Math.PI)**2;}
  }
  pose.gait+=loops*2*TAU;pose.travel+=loops*1.3;
  return {pose,label,phase};
}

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
 if(action==='turn')pose.yaw=Math.sin(smooth(u)*TAU)*1.25;
 if(action==='attack')pose.attack=u;
 if(action==='settle')pose.settle=Math.sin(u*Math.PI)**2;
 return {pose,label:entry.label,phase:action};
}
