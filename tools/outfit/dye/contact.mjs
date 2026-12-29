/** Authoring check: every raised fold must meet the substrate or a fold that
 * already meets it. Broad phase on patches, narrow phase on actual triangles.
 * The weld tolerance is half a millimetre in the keeper's rest pose. */
import { Box3, Vector3, Ray, Triangle } from 'three';
const gap=.0005;
const a=new Vector3(),b=new Vector3(),c=new Vector3(),q=new Vector3();
const r=new Ray(),t=new Triangle();
function pierces([u,v,w],[x,y,z]){
  t.set(x,y,z);
  for(const [i,j] of [[u,v],[v,w],[w,u]]){
    t.closestPointToPoint(i,q);
    if(q.distanceToSquared(i)<gap*gap)return true;
    r.origin.copy(i);
    r.direction.subVectors(j,i);
    if(r.intersectTriangle(x,y,z,false,q) && q.distanceToSquared(i)<=i.distanceToSquared(j))return true;
  }
  return false;
}
function build(faces){
  const box=new Box3();
  for(const f of faces)box.union(f.box);
  if(faces.length<=8)return {box,faces};
  const size=box.getSize(a);
  const key=size.x>size.y&&size.x>size.z?'x':size.y>size.z?'y':'z';
  faces.sort((x,y)=>x.box.min[key]-y.box.min[key]);
  const mid=faces.length>>1;
  return {box,left:build(faces.slice(0,mid)),right:build(faces.slice(mid))};
}
function tree(g){
  const p=g.attributes.position,i=g.index.array,faces=[];
  for(let j=0;j<i.length;j+=3){
    a.fromBufferAttribute(p,i[j]);b.fromBufferAttribute(p,i[j+1]);c.fromBufferAttribute(p,i[j+2]);
    const v=[a.clone(),b.clone(),c.clone()];
    faces.push({v,box:new Box3().setFromPoints(v).expandByScalar(gap*.5)});
  }
  return build(faces);
}
function meets(l,h){
  if(!l.box.intersectsBox(h.box))return false;
  if(!l.faces)return meets(l.left,h)||meets(l.right,h);
  if(!h.faces)return meets(l,h.left)||meets(l,h.right);
  for(const u of l.faces)for(const v of h.faces){
    if(!u.box.intersectsBox(v.box))continue;
    if(pierces(u.v,v.v)||pierces(v.v,u.v))return true;
  }
  return false;
}

export function unanchored(parts,split){
  const all=parts.map(({g})=>{
    if(!g.boundingBox)g.computeBoundingBox();
    return {box:g.boundingBox.clone().expandByScalar(gap*.5),g};
  });
  const attached=all.slice(0,split);
  const remaining=new Set(all.slice(split));
  while(remaining.size){
    const n=remaining.size;
    for(const fold of remaining){
      for(const base of attached){
        if(!fold.box.intersectsBox(base.box))continue;
        if(!meets(fold.tree??=tree(fold.g),base.tree??=tree(base.g)))continue;
        attached.push(fold);
        remaining.delete(fold);
        break;
      }
    }
    if(remaining.size===n)break;
  }
  return [...remaining].map(p=>({part:all.indexOf(p)-split,at:p.box.getCenter(a).toArray().map(x=>Math.round(x*1000))}));
}
