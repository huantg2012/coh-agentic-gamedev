/** Modelling tools, in right-handed +Y up, +Z portrait coordinates.
 * Profiles and seams are authored as curves, not inferred from a rendered sprite. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const pi = Math.PI, tau = 2*pi, {sin,cos,abs,sqrt,pow}=Math;
export const vec = a=>new T.Vector3(...a);
export const lerp = (a,b,t)=>a+(b-a)*t;
export const mix = (a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
export const rand = n=>{ const q=sin(n*135.21+61.67)*38129.665;return q-Math.floor(q); };
export const sides = [-1,1];
export const signPow = (x,k)=>Math.sign(x)*Math.pow(Math.abs(x),k);
export function sample(list, t) {
  const n=list.length-1,u=Math.max(0,Math.min(1,t))*n,i=Math.min(n-1,Math.floor(u));
  return mix(list[i],list[i+1],u-i);
}
export function arc(n,fn) {return Array.from({length:n+1},(_,i)=>fn(i/n,i));}
export const brass=0xcb9050, bright=0xf4cc85, bronze=0x855133, rust=0x783624, steel=0x6f777d,
  iron=0x3e3d43, black=0x19191d, leather=0x62392c, cocoa=0x321f1b, thread=0xe0b57c,
  teal=0x34746f, patina=0x52968a, red=0xa43b2a, ivory=0xe2cfab, coal=0x17222c, slate=0x344958;
export const mat = {
  // factor, metal, glint, alpha
  metal:[.46,.68,0], gild:[.31,.72,0], linen:[.93,.01,0],
  hide:[.68,.045,0], stone:[.81,.03,0], glaze:[.32,.12,0],
  lens:[.14,.42,.23], glass:[.17,.09,.12,.37], light:[.27,.13,.7], soot:[.99,0,0],
};
const origin=[0,0,0];
export class Sculpt {
  parts=[];
  matrix=new T.Matrix4();
  joint=null;
  constructor(id){ this.id=id; }
  /** Store the current frame in the vertex coordinates. A rigid detail can lock to a joint. */
  scope(p,a,s,fn,joint) {
    const old=this.matrix,bone=this.joint;
    this.matrix=old.clone().multiply(new T.Matrix4().compose(vec(p),new T.Quaternion().setFromEuler(new T.Euler(...a)),vec(typeof s==='number'?[s,s,s]:s)));
    if(joint!==undefined)this.joint=joint;
    fn(this); this.matrix=old;this.joint=bone;
  }
  add(g,c,m='hide',p=origin,a=origin) {
    if(!mat[m])throw Error('Unknown material '+m);
    if(!g.index)g=mergeVertices(g,1e-6);
    if(!g.attributes.normal)g.computeVertexNormals();
    if(a.some(Boolean))g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...a)));
    g.translate(...p).applyMatrix4(this.matrix);
    if(this.matrix.determinant()<0)for(let i=0;i<g.index.count;i+=3) {
      const arr=g.index.array; [arr[i],arr[i+1]]=[arr[i+1],arr[i]];
    }
    this.parts.push({g,c,m,joint:this.joint,segment:this.segment});
    return g;
  }
  oval(p,scale,c,m='hide',a=origin,n=16) {
    return this.add(new T.SphereGeometry(1,n,Math.max(5,Math.floor(n*.65))).scale(...scale),c,m,p,a);
  }
  box(p,scale,c,m='hide',r=.01,a=origin) {
    return this.add(new RoundedBoxGeometry(...scale,1,Math.min(r,Math.min(...scale)*.48)),c,m,p,a);
  }
  disc(p,r,d,c,m='metal',a=[pi/2,0,0],n=28,rt=r) {
    return this.add(new T.CylinderGeometry(rt,r,d,n),c,m,p,a);
  }
  ring(p,r,w,c=brass,m='metal',a=origin,n=36,span=tau) {
    return this.add(new T.TorusGeometry(r,w,Math.max(5,Math.min(10,Math.floor(n/4))),n,span),c,m,p,a);
  }
  pin(p,r,c=bright,m='gild') {return this.oval(p,[r,r,r*.58],c,m,origin,8);}
  patch(u,v,fn,c,m='linen',flip=false,close=false) {
    const points=[],uv=[],indices=[];
    for(let j=0;j<=v;j++)for(let i=0;i<=u;i++){
      const a=j*(u+1)+i,b=a+1,e=a+u+1,d=e+1;
      points.push(...fn(i/u,j/v,i,j));uv.push(i/u,j/v);
      if(i<u && j<v)indices.push(...(flip?[a,e,b,e,d,b]:[a,b,e,e,b,d]));
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();
    g.userData.tailored = {u,v};
    if(close){
      const norm=g.attributes.normal;
      for(let j=0;j<=v;j++){
        const a=j*(u+1),b=a+u;
        const t=new T.Vector3().fromBufferAttribute(norm,a).add(new T.Vector3().fromBufferAttribute(norm,b)).normalize();
        norm.setXYZ(a,...t.toArray());norm.setXYZ(b,...t.toArray());
      }
    }
    return this.add(g,c,m);
  }
  /** [height, radius x, radius z, offset x, offset z], bottom to top. */
  lathe(profile,c,m='metal',n=32,k=1,alter=null) {
    return this.patch(n,profile.length-1,(u,v,i,j)=>{
      const [y,x,z=x,dx=0,dz=0]=profile[j],t=tau*u;
      const pt=[dx+x*signPow(sin(t),k),y,dz+z*signPow(cos(t),k)];
      return alter?alter(pt,t,v,j):pt;
    },c,m,false,true);
  }
  line(points,r,c,m='metal',n=Math.max(2,points.length*2),l=6) {
    const curve=new T.CatmullRomCurve3(points.map(vec));
    const g=new T.TubeGeometry(curve,n,typeof r==='number'?r:1,l,false);
    if(typeof r!=='number'){
      for(let i=0;i<=n;i++){
        const rad=typeof r==='function'?r(i/n):sample(r.map(x=>[x]),i/n)[0];
        const center=curve.getPointAt(i/n);
        for(let j=0;j<=l;j++){
          const k=i*(l+1)+j,delta=new T.Vector3().fromBufferAttribute(g.attributes.normal,k);
          g.attributes.position.setXYZ(k,...delta.multiplyScalar(rad).add(center).toArray());
        }
      }
      g.computeVertexNormals();
    }
    return this.add(g,c,m);
  }
  poly(contour,d,c,m='metal',z=0,bevel=.005,holes=[]) {
    const path=a=>a.map(([x,y])=>new T.Vector2(x,y));
    const shape=new T.Shape(path(contour));
    for(const points of holes)shape.holes.push(new T.Path(path(points)));
    const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,steps:1});
    return this.add(g,c,m,[0,0,z-d*.5]);
  }
  seam(fn,n,width,c=thread) {
    for(let i=0;i<n;i++)this.line([fn((i+.15)/n),fn((i+.75)/n)],width,c,'linen',1,4);
  }
  band(fn,n,w,c,m='metal') {this.line(arc(n,fn),w,c,m,n,6);}
}
export const ellipse=(p,r,n=30,a=0,b=tau)=>arc(n,t=>[p[0]+r[0]*cos(lerp(a,b,t)),p[1]+r[1]*sin(lerp(a,b,t))]);
export function buckle(o,x,y,z,w,h,c=brass) {
  const path=[[-1,-1],[1,-1],[1,1],[-1,1]],f=s=>path.map(([a,b])=>[x+a*(w*.5-s),y+b*(h*.5-s)]);
  o.poly(f(0),w*.05,c,'metal',z,w*.017,[f(w*.1)]);
  o.line([[x-w*.54,y,z+.04*w],[x+w*.1,y,z+.09*w]],.04*w,c,'metal',2);
}
