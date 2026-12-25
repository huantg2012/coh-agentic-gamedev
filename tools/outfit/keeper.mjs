/** Bind to the original keeper rest pose. We copy the keeper's exact inverse bind
 * matrices, hierarchy and animation samples only into the fitting studies. */
import { readFileSync } from 'node:fs';
import * as T from 'three';
const file=readFileSync('public/haven/keeper-v3.glb');
const headerEnd=20+file.readUInt32LE(12);
export const keeper=JSON.parse(file.subarray(20,headerEnd).toString());
const binary=file.subarray(headerEnd+8);
const skin=keeper.skins[0],joints=skin.joints;
export const bones=joints.map(i=>keeper.nodes[i].name);
function accessor(i) {
  const a=keeper.accessors[i], view=keeper.bufferViews[a.bufferView];
  const arrayType={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
  const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
  return new arrayType(binary.buffer,binary.byteOffset+(view.byteOffset??0)+(a.byteOffset??0),a.count*n);
}
const inv=accessor(skin.inverseBindMatrices);
export function jointOrigin(name) {
  const i=bones.indexOf(name);
  if(i<0)throw Error(name);
  return new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(inv,i*16).invert()).toArray();
}
export function keeperPart(name) {
  const p=keeper.meshes[0].primitives.find(p=>keeper.materials[p.material].name===name);
  const attr=Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,accessor(v)]));
  return {...attr,tri:accessor(p.indices)};
}
export function copyRig(doc,bin,animated) {
  const cache=new Map();
  function bring(i) {
    if(cache.has(i))return cache.get(i);
    const a=keeper.accessors[i];
    const j=bin(accessor(i),a.type,a.componentType,{...(a.min?{min:a.min,max:a.max}:{})});
    cache.set(i,j);return j;
  }
  // Joint indices can change on re-export. Map by source node, not by sorted labels.
  const sourceRoot=keeper.scenes[0].nodes.find(k=>keeper.nodes[k].name==='Keeper rig');
  const nodes=[sourceRoot,...joints], remap=i=>nodes.indexOf(i)+1;
  doc.nodes[0].skin=0;
  doc.scenes[0].nodes.push(remap(sourceRoot));
  doc.nodes.push(...nodes.map(i=>{
    const {name,children,translation,rotation,scale}=keeper.nodes[i];
    const descendants=(children||[]).filter(c=>nodes.includes(c)).map(remap);
    return {name,translation,rotation,scale,...(descendants.length?{children:descendants}:{})};
  }));
  doc.skins=[{inverseBindMatrices:bring(skin.inverseBindMatrices),joints:joints.map(remap),skeleton:remap(sourceRoot)}];
  if(!animated)return;
  doc.animations=keeper.animations.filter(a=>['慢走','跑步','举灯观察','原地转身'].includes(a.name)).map(a=>{
    const channels=[], samplers=[];
    for (const c of a.channels) {
      if(!nodes.includes(c.target.node))continue;
      const s=a.samplers[c.sampler];
      const data=accessor(s.output), stride=c.target.path==='rotation'?4:3;
      // Skip a constant track only if it equals the neutral joint transform.
      const base=keeper.nodes[c.target.node][c.target.path]??(c.target.path==='scale'?[1,1,1]:stride===4?[0,0,0,1]:[0,0,0]);
      if(data.every((n,i)=>Math.abs(n-base[i%stride])<1e-6))continue;
      channels.push({sampler:samplers.length,target:{node:remap(c.target.node),path:c.target.path}});
      samplers.push({...s,input:bring(s.input),output:bring(s.output)});
    }
    return {name:a.name,channels,samplers};
  });
}
// Smooth skin transfer from the keeper's garment, constrained to the same anatomical region.
const cells=new Map(), cell=.033;
const code=(x,y,z)=>(x+64)*65536+(y+64)*256+(z+64);
function makeIndex(){
  for (const name of ['cloth','cape','leather']) {
    const {POSITION:p,JOINTS_0:j,WEIGHTS_0:w}=keeperPart(name);
    for(let i=0;i<p.length/3;i++) {
      const x=p[i*3],y=p[i*3+1],z=p[i*3+2];
      if(y<.43||y>1.53 || z<-.20)continue;
      const ids=j.slice(i*4,i*4+4),dominant=bones[ids[0]];
      if(/thumb|hand|index|leg|finger|Lantern|Satchel|head|shin|wick|toe|foot|middle|little|ring/.test(dominant))continue;
      const k=code(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push({x,y,z,ids,weights:w.slice(i*4,i*4+4),arm:/arm/.test(dominant)});
    }
  }
}
export function weights(x,y,z,lock) {
  if(typeof lock==='function')lock=lock(x,y,z);
  if(lock && lock!=='arm' && lock!=='torso') {
    const pairs=typeof lock==='string'?[[lock,1]]:Object.entries(lock);
    return pairs.map(([key,w])=>{
      const id=bones.indexOf(key);if(id<0)throw Error(key);return [id,w];
    });
  }
  if(!cells.size)makeIndex();
  const qx=Math.floor(x/cell),qy=Math.floor(y/cell),qz=Math.floor(z/cell);
  let points=[];
  for(let r=1;r<=6;r++) {
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++) {
      if(r>1 && Math.max(Math.abs(i),Math.abs(j),Math.abs(k))<r)continue;
      const near=cells.get(code(qx+i,qy+j,qz+k));if(!near)continue;
      for(const p of near){
        if(lock==='torso' && p.arm || lock==='arm'&&!p.arm)continue;
        const d=(x-p.x)**2+(y-p.y)**2+(z-p.z)**2;
        points.push({p,d});
      }
    }
    if(points.length>=6)break;
  }
  if(!points.length)return [[bones.indexOf(y>1.10?'chest':'pelvis'),1]];
  const best=points.sort((a,b)=>a.d-b.d).slice(0,8),scores=new Map();
  for(const {p,d} of best)for(let i=0;i<4;i++){
    if(!p.weights[i])continue;
    scores.set(p.ids[i],(scores.get(p.ids[i])??0)+p.weights[i]/(d+.000065)**2);
  }
  const arr=[...scores].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=arr.reduce((n,p)=>n+p[1],0);
  return arr.map(([id,w])=>[id,w/sum]);
}

/** Sample the first held-lantern frame *after* the IK rig has captured bind
 * rotations. In particular, keeperCombat mirrors the already closed left fingers. */
export function keeperStand(callback) {
  const idle=keeper.animations.find(clip=>clip.name==='持灯待机');
  for(const {target,sampler} of idle.channels){
    const values=accessor(idle.samplers[sampler].output);
    callback(keeper.nodes[target.node].name,target.path,values.subarray(0,target.path==='rotation'?4:3));
  }
}
