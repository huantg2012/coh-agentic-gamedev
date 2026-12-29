/** Cut an aperture into a solid part before weathering. The oval is a convex
 * polygon, extruded along local Z. Each bisected triangle is split in order
 * to keep continuous normals and the original scaled UV grid. The opening
 * gets a wall with a chamfer and an inset course on each face. */
import { Float32BufferAttribute,Vector3 } from 'three';
import { tau,cos,sin } from '../sculpt.mjs';

export function bore(o,baseCount,cx,cy,w,h,angle,depth,n=22){
  const C=cos(angle),S=sin(angle);
  const at=(a,k=1)=>[cx+w*k*cos(a)*C-h*k*sin(a)*S,cy+w*k*cos(a)*S+h*k*sin(a)*C];
  const contour=Array.from({length:n},(_,i)=>{
    const [x,y]=at(tau*i/n),[u,v]=at(tau*(i+1)/n);
    return [(x-u)*y-(y-v)*x,y-v,u-x];
  });
  const p=new Vector3(cx,cy,0).applyMatrix4(o.matrix);
  const inverse=o.matrix.clone().invert();
  const hw=Math.hypot(w*C,h*S),hh=Math.hypot(w*S,h*C);
  for(const {g} of o.parts.slice(0,baseCount)){
    g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    if(max.x<p.x-hw||min.x>p.x+hw||max.y<p.y-hh||min.y>p.y+hh)continue;
    const a=g.attributes.position,b=g.attributes.normal,uv=g.attributes.uv;
    const points=Array.from({length:a.count},(_,i)=>new Vector3().fromBufferAttribute(a,i).applyMatrix4(inverse));
    const ix=g.index.array,kept=[],extra=[],cache=new Map();
    let altered=false;
    function cut(i,j,t,k){
      const key=k+':'+Math.min(i,j)+':'+Math.max(i,j);
      if(cache.has(key))return cache.get(key);
      const v=points.length;
      points.push(points[i].clone().lerp(points[j],t));
      const norm=id=>id<a.count?new Vector3().fromBufferAttribute(b,id):extra[id-a.count].normal.clone();
      const tex=id=>id<a.count?[uv.getX(id),uv.getY(id)]:extra[id-a.count].tex;
      const aa=tex(i),bb=tex(j);
      extra.push({normal:norm(i).lerp(norm(j),t).normalize(),tex:aa.map((u,l)=>u+(bb[l]-u)*t)});
      cache.set(key,v);
      return v;
    }
    function add(poly){
      for(let j=1;j+1<poly.length;j++)kept.push(poly[0],poly[j],poly[j+1]);
    }
    for(let k=0;k<ix.length;k+=3){
      let inside=[ix[k],ix[k+1],ix[k+2]];
      const side=([d,x,y],i)=>d+x*points[i].x+y*points[i].y;
      if(contour.some(plane=>inside.every(i=>side(plane,i)<=1e-9))){add(inside);continue;}
      altered=true;
      for(let m=0;m<n && inside.length>=3;m++){
        const outer=[],inner=[],plane=contour[m];
        for(let j=0;j<inside.length;j++){
          const i=inside[j],l=inside[(j+1)%inside.length];
          const d=side(plane,i),e=side(plane,l);
          if(d>=-1e-9)inner.push(i);
          if(d<=1e-9)outer.push(i);
          if((d>1e-9&&e< -1e-9)||(d< -1e-9&&e>1e-9)){
            const split=cut(i,l,d/(d-e),m);
            outer.push(split);inner.push(split);
          }
        }
        add(outer);
        inside=inner;
      }
    }
    if(!altered)continue;
    if(extra.length){
      const arr=Array.from(a.array),norms=Array.from(b.array),coords=Array.from(uv.array);
      for(let i=0;i<extra.length;i++){
        arr.push(...points[i+a.count].applyMatrix4(o.matrix).toArray());
        norms.push(...extra[i].normal.toArray());coords.push(...extra[i].tex);
      }
      for(const [name,vals,size] of [['position',arr,3],['normal',norms,3],['uv',coords,2]])g.setAttribute(name,new Float32BufferAttribute(vals,size));
    }
    g.setIndex(kept);
  }
  // Surface positions follow the section of the underlying barrel or forging.
  const wall=[[1.19,1,0x392d26],[1.078,1.044,0x9a7857],[.987,1.061,0xe0cfad],[.876,1.01,0x4c392c],
    [.82,.885,0x294541],[.79,.48,0x10201f],[.74,0,0x201b19]];
  const section=[...wall,...wall.slice(0,-1).reverse().map(([r,t,c])=>[r,-t,c])];
  o.patch(n,section.length-1,(s,t,i,j)=>{
    const [r,l]=section[j],a=s*tau;
    const [x,y]=at(a,r);
    return [x,y,depth(x,y)*l];
  },(x,y,z,i)=>section[Math.floor(i/(n+1))][2],o.shellMaterial,false,true);
}
