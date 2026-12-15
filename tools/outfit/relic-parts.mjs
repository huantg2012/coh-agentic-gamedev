import * as T from 'three';
import {arc, rand, lerp, tau, pi, sin, cos, sides, signPow, ellipse, leather, brass, bright, black, ivory, bronze, cocoa, iron, steel, thread} from './sculpt.mjs';
export const O=[0,0,0], up=[pi/2,0,0], clay=0xb86e47, stone=0x827568, chalk=0xe3d4b9, timber=0x73452b,
  bone=0xcbb18e, glass=0x506368, felt=0x60524b, rope=0xb0895d;
export const at=(x,y,z)=>[x,y,z];
export const circle=(x,y,r,n=24)=>ellipse([x,y],[r,r],n).slice(0,-1);
export const flat=(x,y,w,h,n=26)=>ellipse([x,y],[w,h],n).slice(0,-1);
export function rock(o,p,r,c,m='stone',seed=4,detail=1,k=.85){
  const g=new T.IcosahedronGeometry(1,detail),a=g.attributes.position;
  for(let i=0;i<a.count;i++){
    const q=1+.072*sin(21*a.getX(i)+13*a.getZ(i)+seed)+.071*cos(19*a.getY(i)-seed*8);
    a.setXYZ(i,...[a.getX(i),a.getY(i),a.getZ(i)].map((x,k0)=>r[k0]*signPow(x,k)*q));
  }
  g.computeVertexNormals();
  o.add(g,c,m,p);
}
export function loop(o,x,y,z,r=.092,c=brass){
  o.ring([x,y,z],r,r*.192,c,'metal',O,22);
  o.disc([x,y-r,z],r*.54,r*.53,c,'metal',O,16);
}
export function boss(o,x,y,z,r=.032,c=brass){
  o.disc([x,y,z],r,r*.42,c,'metal',undefined,14);
  o.line([[x-r*.58,y-r*.36,z+r*.23],[x+r*.56,y+r*.33,z+r*.23]],.089*r,black,'hide',1,4);
}
export function dial(o,p,r,type){
  o.scope(p,O,r,()=>{
    o.disc(O,1,.248,bronze,'metal',undefined,type==='compass'?8:40);
    o.disc([0,0,.135],.893,.059,type==='compass'?bone:ivory,'linen',undefined,40);
    o.ring([0,0,.123],.931,.047,brass);
    o.ring([0,0,.173],.771,.007,timber,'hide',O,52);
    for(let i=0;i<60;i++){
      const t=i*pi/30,q=i%5===0?.697:.803;
      o.line([[q*sin(t),q*cos(t),.174],[.863*sin(t),.863*cos(t),.174]],i%5?.006:.014,iron,'metal',1,4);
    }
    if(type==='clock'){
      for(let i=1;i<=12;i++)o.scope([.613*sin(i*pi/6),.613*cos(i*pi/6),.17],[0,0,-i*pi/6],1,()=>{
        const nums=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][i-1];
        [...nums].forEach((letter,j)=>{
          const x=(j-(nums.length-1)/2)*.069;
          for(const s of letter==='I'?[0]:sides)o.line([[x+(letter==='X'?-1:0)*s*.026,-.075,0],[x+s*.024,.075,0]],.009,black,'soot',1,4);
        });
      });
    }
    const hand=(angle,len,c,z)=>o.scope([0,0,z],[0,0,angle],1,()=>{
      o.poly([[0,-.2],[.04,0],[.025,len*.68],[.07,len*.75],[0,len],[-.07,len*.75],[-.025,len*.68],[-.04,0]],.025,c,'metal',0,.004);
    });
    hand(type==='clock'?1.94:.0,.738,iron,.208);
    hand(type==='clock'?-1.161:pi,type==='clock'?.54:.57,type==='clock'?bronze:brass,.242);
    o.pin([0,0,.257],.079,brass);
  });
}
export function fold(o,color,width=.8,height=.7,thick=.29){
  const folded=(u,v)=>{
    const a=tau*u;
    const f=.015*sin(6*a+v*2)+.012*cos(10*a+v);
    return [width*(.5+f)*signPow(sin(a),.32),(v-.5)*height+.022*sin(4*a+v),thick*(.5+f)*signPow(cos(a),.45)+f*.4];
  };
  o.patch(48,13,folded,color,'hide',false,true);
  for(const v of [0,1]){
    o.band(t=>folded(t,v),50,.009,cocoa,'hide');
    o.oval([0,height*(v-.5),0],[width*.484,.032,thick*.469],color,'hide');
  }
  return folded;
}
export function tower(o,x,y,z,r) {
  o.scope([x,y,z],O,r,()=>{
    o.poly([[-.19,0],[.19,0],[.111,.772],[-.111,.772]],.031,0x433731,'stone',0,.002);
    for(const h of [.67,.74,.97])o.box([0,h,.006],[.344,.048,.043],bronze,'metal');
    o.box([0,.861,.011],[.212,.158,.067],bright,'light');
    o.poly([[-.196,.98],[.196,.98],[0,1.18]],.03,iron,'metal');
    for(const s of sides)o.line([[s*.13,.73,0],[s*.13,.953,0]],.018,black,'metal');
    for(let i=0;i<5;i++)o.line(arc(15,t=>[(t-.5)*(1.31-.066*i),-.12-i*.095+.027*sin(4*pi*t-i),.046]),.016,i===2?bright:brass,'metal',15,5);
  });
}
export function thorn(o,p,r,n=7) {
  for(let i=0;i<n;i++) {
    const a=tau*i/n;
    rock(o,[p[0]+r*.651*cos(a),p[1]+r*.651*sin(a),p[2]+.014*sin(i*2)], [r*.35,r*.38,r*.3],i%3?ivory:chalk,'stone',10+i,0);
  }
}
export function crack(o,p,q,w=.004,c=0x352722){
  const line=arc(9,(t,i)=>[lerp(p[0],q[0],t)+.02*(rand(i)-.5),lerp(p[1],q[1],t)+.018*(rand(i+47)-.5),lerp(p[2],q[2],t)]);
  o.line(line,[w,w*.84,.0009],c,'soot',11,4);
}
