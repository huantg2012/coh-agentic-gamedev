/** Workshop-only section of a fold. Two pale, chipped lips enclose a wet
 * recessed nacre seam. The bottom is closed, so an arch can lift completely
 * away from the backing and show its underside in a held or dropped view. */
import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { cos, sin, pi, tau, rand, vec } from '../sculpt.mjs';

const pale = 0xd5c3a4, enamel = 0x243c38, nacre = 0x66958a, shadow = 0x152523;
// Circumference starts on the undercut edge, proceeds across both lips.
const flank = [
  [-1,-.07,0x322b2c],[-.86,.2,0x87725b],[-.71,.35,pale],[-.56,.24,0x725c47],
  [-.39,.08,shadow],[-.19,.13,enamel],[.04,.13,nacre],[.28,.14,0x3b6058],
  [.49,.28,shadow],[.63,.54,0xa5896b],[.73,.58,0xead7b5],[.87,.35,0x887358],
  [1,.08,0x534539],[.67,-.32,0x193334],[.1,-.51,0x2e6c64],[-.65,-.34,shadow],[-1,-.07,0x322b2c],
];
const blade=[[-1,-.18,0x3f3025],[-.58,.31,0xf4d295],[-.34,.19,0x443329],[.16,.26,0x2d8576],[.53,.64,0xe5c095],[1,-.09,0x604934],[0,-.59,0x143634],[-1,-.18,0x3f3025]];
function width(samples, t) {
  const k=(samples.length-1)*t, i=Math.min(Math.floor(k),samples.length-2);
  return samples[i]+(samples[i+1]-samples[i])*(k-i);
}
export function rib(o, points, widths, opt={}) {
  const {
    steps=Math.max(8,(points.length-1)*4), up=[0,0,1], depth=1,
    roll=0, fine=false, material=o.shellMaterial, tint=0x608b7e,
  }=opt;
  const path=new CatmullRomCurve3(points.map(vec)), grid=fine?blade:flank;
  const seed=o.parts.length*13.871;
  const frames=[];
  let right;
  for(let j=0;j<=steps;j++){
    const t=j/steps, p=path.getPointAt(t), tangent=path.getTangentAt(t);
    const z=vec(typeof up==='function'?up(t,p):up);
    const w=tangent.clone().cross(z);
    if(w.lengthSq()<.00001) {
      if(right)w.copy(right);
      else w.crossVectors(tangent,Math.abs(tangent.y)>.98?new Vector3(1,0,0):new Vector3(0,1,0));
    }
    if(right && w.dot(right)<0)w.negate();
    right=w.normalize();
    const x=right.clone().applyAxisAngle(tangent,typeof roll==='function'?roll(t):roll*(t-.5));
    const y=x.clone().cross(tangent).normalize();
    const r=typeof widths==='function'?widths(t):width(widths,t);
    frames.push({p,x,y,r});
  }
  const hue=new Color(), patina=new Color(tint);
  const color=(x,y,z,i)=>{
    const j=Math.floor(i/grid.length),k=i%grid.length;
    const r=rand((k%(grid.length-1))*4.451+j*631.13+seed);
    hue.setHex(grid[k][2]);
    if(k===6&&!fine)hue.lerp(patina,.36+.27*sin(j*.29));
    if((k===2||k===10)&&!fine&&r<.205)hue.multiplyScalar(.38);
    hue.multiplyScalar(.69+.49*r+.15*sin(j*2.41+seed));
    return hue.getHex();
  };
  const g=o.patch(grid.length-1,steps,(s,t,i,j)=>{
    const [a,b]=grid[i], {p,x,y,r}=frames[j];
    const e=rand(j+seed);
    const chip=rand(j*1.31+seed+3.22*(i%(grid.length-1)));
    const notch=1+.061*cos(t*7*pi+seed)+.12*(e-.5)+.062*(chip-.5);
    return p.clone().addScaledVector(x,a*r*notch).addScaledVector(y,(b+.129*(e-.5)+.09*(chip-.5))*depth*r).toArray();
  },color,material,false,true);
  return g;
}
export function spine(o,points,widths,opt={}) {
  return rib(o,points,widths,{fine:true,...opt});
}
/** A salt pit with a mother of pearl edge, oriented to the supporting panel. */
export function pit(o,at,axis,radius,ratio=.7,n=14) {
  const z=vec(axis).normalize();
  const x=new Vector3().crossVectors(z,Math.abs(z.y)>.98?new Vector3(1,0,0):new Vector3(0,1,0)).normalize(),y=z.clone().cross(x);
  const profile=[[1.1,-.42,0x242122],[1,.11,0x54442d],[.85,.29,0xd6af73],[.65,.35,pale],[.53,.23,0x159687],[.41,-.04,0x053736],[0,-.06,shadow]];
  return o.patch(n,6,(s,t,i,j)=>{
    const [w,h]=profile[j],a=tau*s;
    return vec(at).addScaledVector(x,cos(a)*w*radius*ratio).addScaledVector(y,sin(a)*w*radius).addScaledVector(z,radius*(h+.066*sin(a*5)*w)).toArray();
  },(a,b,c,i)=>profile[Math.floor(i/(n+1))][2],o.shellMaterial,false,true);
}
