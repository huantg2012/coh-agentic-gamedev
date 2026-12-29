import { MeshoptSimplifier as simplify } from 'meshoptimizer';
import { Box3, Color, Ray, Vector3 } from 'three';
import { rand } from '../sculpt.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { archive } from '../archive.mjs';
import * as pilots from './pilot.mjs';
import { unanchored } from './contact.mjs';
import { holdLandmarks } from './landmarks.mjs';
await simplify.ready;

/** Each edition is sculpted on the ORIGINAL pattern, not on an exported GLB.
 * Only the reference budget is read from the old approved photo session. */
export function budget(id){
  const bytes=readFileSync(join(archive(id,'review','01'),'review.glb'));
  const j=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  const p=j.meshes.flatMap(m=>m.primitives);
  return {vertices:j.accessors[p[0].attributes.POSITION].count,triangles:p.reduce((n,x)=>n+j.accessors[x.indices].count/3,0),
    draws:p.length,bytes:bytes.length,images:j.images.length};
}
export async function engrave(o,item){
  // A replacement body already defines its cavities and material boundaries.
  // Validate it on the reduced mesh instead of adding a second shell.
  if (o.carving) return;
  const {patternId:id,grade}=item;
  const materials=new Set(o.parts.map(p=>p.m));
  o.shellMaterial=['steel','cast','metal','bronzed','gild','glaze','hide','linen'].find(k=>materials.has(k));
  assert(o.shellMaterial,'未找到可供回折使用的母材 '+id);
  const prior=o.parts.length;
  o.joint=null;
  if(pilots[id])pilots[id](o,grade);
  else {const mod=await import('./'+item.group+'.mjs');mod.default(o,id,grade);}
  assert(o.parts.length>prior,id+' 缺受染结构');
  for(const p of o.parts.slice(prior))assert(materials.has(p.m),id+' 不能为折层多开材质批次 '+p.m);
  const loose=unanchored(o.parts,prior);
  assert(!loose.length,item.id+' 异质结构须与母型相接（序号、毫米） '+JSON.stringify(loose));
  weatherSeam(o.parts.slice(0,prior),o.parts.slice(prior),grade,item.group);
}

// Stain the *original* material only around contact with the growing shell.
// The spatial index and local distances are discarded before packing the GLB.
function weatherSeam(substrate,shell,grade,group){
  const fine=['hand','wrist','mask','foot'].includes(group);
  const range=(fine?.010:.016)*(grade===1?.68:grade===4?1.28:1);
  const key=(x,y,z)=>(x*4096+y)*4096+z;
  const bins=new Map();
  const at=new Vector3(),color=new Color(),burnt=new Color(0x31251e),green=new Color(0x395e55);
  for(const {g} of shell){
    const a=g.attributes.position;
    for(let j=0;j<a.count;j++){
      const p=new Vector3().fromBufferAttribute(a,j);
      const i=key(Math.floor(p.x/range),Math.floor(p.y/range),Math.floor(p.z/range));
      if(!bins.has(i))bins.set(i,[]);
      bins.get(i).push(p);
    }
  }
  for(const part of substrate){
    if(['light','glass','lens'].includes(part.m))continue;
    const c=part.c;
    part.c=(x,y,z,i)=>{
      const pigment=typeof c==='function'?c(x,y,z,i):c;
      const px=Math.floor(x/range),py=Math.floor(y/range),pz=Math.floor(z/range);
      at.set(x,y,z);
      let sq=range*range;
      for(let a=px-1;a<=px+1;a++)for(let b=py-1;b<=py+1;b++)for(let d=pz-1;d<=pz+1;d++){
        const near=bins.get(key(a,b,d));
        if(near)for(const v of near)sq=Math.min(sq,at.distanceToSquared(v));
      }
      if(sq>=range*range)return pigment;
      const depth=1-Math.sqrt(sq)/range, grain=rand(331*x+71*y+237*z);
      const corrosion=grain*(.5+.5*Math.cos(y*665-z*410+x*149));
      return color.set(pigment).lerp(corrosion>.46?green:burnt,Math.min(.93,depth*(.68+.57*grain))).multiplyScalar(1-depth*.25).getHex();
    };
  }
}

// Vertex selection stays on the real surface. Cut subdivisions within each
// material independently, keeping the source normal, UVs, rig weights, sockets
// and material seams. Bake once in the workshop, never simplify on a game frame.
export function retopologise(m,item,sculpt){
  const limit=budget(item.patternId);
  assert(m.parts.size<=limit.draws,item.id+' 额外绘制批次');
  const pos=Float32Array.from(m.p);
  const lock=item.kind==='weapon'?holdLandmarks(item.patternId,pos):null;
  const data=new Float32Array(m.p.length*2);
  for(let i=0;i<m.p.length/3;i++){
    data.set([m.n[i*3],m.n[i*3+1],m.n[i*3+2],m.clr[i*3],m.clr[i*3+1],m.clr[i*3+2]],i*6);
  }
  const weights=[.033,.033,.033,.012,.015,.012];
  // Leave room for the locked seams shared by the painted and bare faces.
  const targetShare=sculpt.carving ? .75 : .79;
  const ratio=Math.min(.91,limit.triangles*3*targetShare/m.indices.length,limit.vertices*3*.8/m.p.length);
  const threshold=item.kind==='weapon'?.00145:.00108;
  let last;
  for(const pass of [1,1.7,2.6,4]){
    const map=new Map(),indices=[],parts=new Map();
    let absolute=0;
    for(const [key,group] of m.parts){
      const count=Math.max(3,Math.floor(group.length*ratio/3)*3);
      const flags=['Sparse','ErrorAbsolute'];
      if(sculpt.carving?.materials.includes(key))flags.push('LockBorder');
      const [tri,error]=simplify.simplifyWithAttributes(Uint32Array.from(group),pos,3,data,6,weights,lock,count,threshold*pass,flags);
      absolute=Math.max(error,absolute);
      assert(tri.length>=3,item.id+' 空材质 '+key);
      const part=[];
      for(const i of tri){
        if(!map.has(i))map.set(i,map.size);
        const n=map.get(i);part.push(n);indices.push(n);
      }
      parts.set(key,part);
    }
    last={vertices:map.size,triangles:indices.length/3,absolute};
    if(last.vertices>limit.vertices || last.triangles>limit.triangles)continue;
    if(item.group==='hand'){
      // Preserve authored panel order even after re-indexing by material.
      // The near hand discards the flexible lining, and rigidly mounts the
      // cuff. A threshold based on the former vertex density is unstable.
      const ids=[...map.keys()].sort((a,b)=>a-b);
      const remap=[];
      ids.forEach((id,i)=>{remap[map.get(id)]=i;});
      map.clear();
      ids.forEach((id,i)=>map.set(id,i));
      for(const group of [...parts.values(),indices])for(let i=0;i<group.length;i++)group[i]=remap[group[i]];
      const panel=i=>{
        const cutoff=sculpt.parts.slice(0,i).reduce((n,{g})=>n+g.attributes.position.count,0);
        return ids.findIndex(id=>id>=cutoff);
      };
      m.glovePanels={};
      for(const side of ['L','R']){
        const {start,palm}=sculpt.glovePanels[side];
        const first=panel(start),seam=panel(palm);
        assert(first>0 && first<seam,item.id+' 无法定位袖口 '+side);
        m.glovePanels[side]={first,seam};
      }
    }
    const fields={p:3,n:3,uv:2,clr:3,joints:4,w:4};
    for(const [field,size] of Object.entries(fields)){
      const source=m[field];if(!source.length)continue;
      const result=[];
      for(const i of map.keys())for(let j=0;j<size;j++)result.push(source[i*size+j]);
      m[field]=result;
    }
    m.indices=indices;m.parts=parts;
    const pt=new Vector3();
    m.box=new Box3();
    for(let i=0;i<m.p.length;i+=3)m.box.expandByPoint(pt.fromArray(m.p,i));
    if(sculpt.carving) verifyOpenings(m,sculpt.carving);
    return {...last,draws:parts.size,limit};
  }
  throw Error('需修正形体预算 '+JSON.stringify([item.id,limit,last]));
}

// A projected gap beside a solid body looks convincing at one angle.
// Probe both walls of the carved part after simplification, including paint.
function verifyOpenings(model, {frame, materials, openings}) {
  assert(openings.length && materials.length, model.id);
  const inverse = frame.clone().invert();
  const vertices = Array.from({length: model.p.length/3}, (_,i) =>
    new Vector3().fromArray(model.p,3*i).applyMatrix4(inverse));
  const faces = materials.map(key => {
    assert(model.parts.has(key), model.id+' 缺少 '+key);
    return model.parts.get(key);
  });
  const ray = new Ray(), hit = new Vector3();
  for (const [axis, height, left, start, end, right] of openings) {
    const other = axis === 'x' ? 'z' : 'x';
    ray.direction.set(0,0,0)[axis] = -1;
    ray.origin.y = height;
    ray.origin[axis] = 4;
    const blocked = at => {
      ray.origin[other] = at;
      for (const ix of faces) for(let k=0;k<ix.length;k+=3) {
        const a=vertices[ix[k]], b=vertices[ix[k+1]], c=vertices[ix[k+2]];
        if (ray.intersectTriangle(a,b,c,false,hit)) return true;
      }
      return false;
    };
    const label = model.id+' '+axis+' '+height+' ';
    assert(blocked(left) && blocked(right),label+'开孔两侧缺少实体');
    for (const t of [start,(start+end)/2,end]) assert(!blocked(t),label+'孔洞被封住 '+t);
  }
}
