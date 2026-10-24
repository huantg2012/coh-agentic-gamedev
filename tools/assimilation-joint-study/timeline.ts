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
