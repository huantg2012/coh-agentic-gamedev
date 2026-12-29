// Sheet-metal returns and nacre inlays for flexible, curved clothing panels.
import { Matrix4 } from 'three';
import { Sculpt, vec } from '../sculpt.mjs';
import { mm } from '../arsenal/craft.mjs';
import { rib } from './fold.mjs';
import { bore } from './bore.mjs';

export function fold(o,points,widths,roll=0,opt={}){
  return rib(o,points.map(mm),widths.map(w=>w*.001),{roll,...opt});
}
// A thin layer of pale opal survives in the centre of the first salt scale.
export function opal(o,points,widths,up){
  rib(o,points,widths.map(w=>w*.001),{fine:true,up,roll:1.02,steps:12,depth:.59});
  const facets=[0x644e33,0xfce6be,0x92d4c6,0x4bb4a8,0xeff4d6,0xb3a06c,0x264e49,0x644e33];
  o.parts.at(-1).c=(x,y,z,i)=>facets[i%8];
}

// Work on the near wall only. A punch through the front of a belt must not
// leave a matching hole in the back. Refit both bevels to the curved cloth.
export function vent(o,panels,surface,w,h,tilt,half,n=16,singlePly=false){
  const center=vec(surface(0,0));
  const x=vec(surface(1,0)).sub(vec(surface(-1,0))).normalize();
  const z=x.clone().cross(vec(surface(0,1)).sub(vec(surface(0,-1)))).normalize();
  const y=z.clone().cross(x);
  const frame=new Matrix4().makeBasis(x,y,z).setPosition(center), inverse=frame.clone().invert();
  const die=new Sculpt(o.id);
  die.joint=o.joint;
  die.shellMaterial=o.shellMaterial;
  const cut=[];
  for(const part of panels){
    const g=part.g.clone().applyMatrix4(inverse), p=g.attributes.position;
    const face=[],rest=[],ix=g.index.array;
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i],b=ix[i+1],c=ix[i+2];
      const front=Math.max(p.getZ(a),p.getZ(b),p.getZ(c))>-.092;
      (front?face:rest).push(a,b,c);
    }
    if(!face.length)continue;
    g.setIndex(face);
    die.parts.push({g});
    cut.push({part,g,rest,count:p.count});
  }
  bore(die,cut.length,0,0,w*.001,h*.001,tilt,()=>half*.001,n);
  for(const {part,g,rest,count} of cut){
    if(g.attributes.position.count===count)continue;
    g.setIndex([...g.index.array,...rest]);
    part.g=g.applyMatrix4(frame);
  }
  const lining=die.parts.at(-1),g=lining.g,p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const X=p.getX(i),Y=p.getY(i);
    let u=1000*X,v=1000*Y,q;
    for(let k=0;k<5;k++){
      q=vec(surface(u,v)).applyMatrix4(inverse);
      u+=(X-q.x)*1000;
      v+=(Y-q.y)*1000;
    }
    // Roll both end courses under the leather, between the outer skins.
    // The apron is single ply. Turn its front lip right through to the back.
    const row=Math.floor(i/(n+1));
    const edge=row===0||row===g.userData.tailored.v;
    const turn=singlePly ? (row===0 ? -.82 : 1) : (edge ? .4 : 1);
    p.setZ(i,q.z+p.getZ(i)*turn);
  }
  g.computeVertexNormals();
  g.applyMatrix4(frame);
  o.parts.push(lining);
}
