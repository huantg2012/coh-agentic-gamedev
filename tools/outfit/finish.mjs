import { Color, Box3, Vector3 } from 'three';
import sharp from 'sharp';
import { weights, copyRig } from './keeper.mjs';
import { mat, rand, tau } from './sculpt.mjs';

// A tileable grain and scratch field in garment space. Direction follows the warp of the fabric.
async function patina() {
  const n = 256, pixels = Buffer.alloc(n*n*3);
  function noise(x,y,scale) {
    const u=x/scale,v=y/scale,i=Math.floor(u),j=Math.floor(v),d=n/scale;
    const salt=(a,b)=>rand(((i+a)%d)+91*((j+b)%d)+scale*251);
    const s=u-i,t=v-j;
    return (salt(0,0)*(1-s)+salt(1,0)*s)*(1-t)+(salt(0,1)*(1-s)+salt(1,1)*s)*t;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x, grit=rand(i);
    const stain=noise(x,y,32)*.42+noise(x,y,16)*.25+noise(x,y,4)*.18+grit*.15;
    const score=Math.sin(tau*(x*.125+y*.0078125+noise(x,y,16)*.12));
    const weave=(x%3===0?6:0)+(y%3===0?6:0);
    const l=Math.min(255,109+stain*126+grit*70+weave+(score>.98?36:0)-(stain<.34?58:0));
    pixels[i*3]=l;pixels[i*3+1]=l*(.997-.025*stain);pixels[i*3+2]=l*(.995-.049*stain);
  }
  const normals=Buffer.alloc(n*n*3);
  const height=(x,y)=>pixels[3*(((y+n)%n)*n+(x+n)%n)]/255;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=3*(y*n+x),v=new Vector3((height(x-1,y)-height(x+1,y))*2.8,(height(x,y-1)-height(x,y+1))*2.8,1).normalize();
    normals[i]=Math.round(127.5*(v.x+1));normals[i+1]=Math.round(127.5*(v.y+1));normals[i+2]=Math.round(127.5*(v.z+1));
  }
  return Promise.all([pixels,normals].map(data=>sharp(data,{raw:{width:n,height:n,channels:3}}).jpeg({quality:84}).toBuffer()));
}
const grain=await patina();

// Bake contact occlusion from orthographic depth maps. A recess under a turned lip
// or between overlapped plates keeps its shadow when the small object is rotating.
function occlusion(p,n,idx,box) {
  const size=144,count=p.length/3,c=box.getCenter(new Vector3());
  const scale=(size-6)/box.getSize(new Vector3()).length(), exposure=new Float32Array(count), total=exposure.slice();
  const u=exposure.slice(),v=u.slice(),z=u.slice(),depth=new Float32Array(size*size);
  for(let s=0;s<18;s++){
    const sy=1-(s+.5)/9,a=s*2.39996323,h=Math.sqrt(1-sy*sy);
    const axis=new Vector3(Math.sin(a)*h,sy,Math.cos(a)*h);
    const side=new Vector3(axis.z,0,-axis.x).normalize(),up=axis.clone().cross(side);
    depth.fill(-1e6);
    for(let i=0;i<count;i++){
      const x=(p[3*i]-c.x)*scale,y=(p[3*i+1]-c.y)*scale,w=(p[3*i+2]-c.z)*scale;
      u[i]=x*side.x+w*side.z+size*.5;v[i]=x*up.x+y*up.y+w*up.z+size*.5;
      z[i]=x*axis.x+y*axis.y+w*axis.z;
    }
    for(let k=0;k<idx.length;k+=3){
      const i=idx[k],j=idx[k+1],l=idx[k+2],ux=u[j]-u[i],uy=u[l]-u[i],vx=v[j]-v[i],vy=v[l]-v[i],d=ux*vy-uy*vx;
      if(Math.abs(d)<.00001)continue;
      const left=Math.ceil(Math.min(u[i],u[j],u[l])),right=Math.max(u[i],u[j],u[l]);
      const top=Math.ceil(Math.min(v[i],v[j],v[l])),bottom=Math.max(v[i],v[j],v[l]);
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const b=((x-u[i])*vy-(y-v[i])*uy)/d,e=((y-v[i])*ux-(x-u[i])*vx)/d;
        if(b<0||e<0||b+e>1)continue;
        const pos=y*size+x;depth[pos]=Math.max(depth[pos],z[i]*(1-b-e)+z[j]*b+z[l]*e);
      }
    }
    for(let i=0;i<count;i++){
      const q=n[3*i]*axis.x+n[3*i+1]*axis.y+n[3*i+2]*axis.z;
      if(q<=0)continue;
      total[i]+=q;
      if(depth[Math.round(v[i])*size+Math.round(u[i])]-z[i]<1.75)exposure[i]+=q;
    }
  }
  return exposure.map((x,i)=>total[i]? .26+.74*x/total[i]:.8);
}

export function prepare(o,item,rigged) {
  const p=[],n=[],clr=[],uv=[],joints=[],w=[],parts=new Map(),box=new Box3(),pt=new Vector3();
  for(const part of o.parts) {
    const {g,c,m,joint}=part,off=p.length/3,a=g.attributes.position,b=g.attributes.normal;
    if(!parts.has(m))parts.set(m,[]);
    const ix=parts.get(m);
    for(const i of g.index.array)ix.push(off+i);
    for(let i=0;i<a.count;i++) {
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
      if(!Number.isFinite(x+y+z))throw Error(item.id+' degenerate surface');
      box.expandByPoint(pt.set(x,y,z));p.push(x,y,z);
      const norm=new Vector3(b.getX(i),b.getY(i),b.getZ(i)).normalize();
      if(!norm.lengthSq())norm.set(0,1,0);
      n.push(norm.x,norm.y,norm.z);
      const color=new Color(typeof c==='function'?c(x,y,z,i):c);
      // A small amount of salt and bright edge wear breaks up glazed and painted surfaces.
      const freckle=rand(Math.floor(94*x)*1567+Math.floor(y*122)*392+Math.floor(z*151)*99);
      if(!mat[m][2] && freckle>.921) color.lerp(new Color(0xb39871), (freckle-.921)*(m==='linen'?1.18:2.66));
      clr.push(color.r,color.g,color.b);
      if(rigged){
        const skin=part.skin?.(i) ?? weights(x,y,z,joint);
        for(let k=0;k<4;k++){joints.push(skin[k]?.[0]??0);w.push(skin[k]?.[1]??0);}
      }
    }
  }
  const indices=[...parts.values()].flat(),f=3.8/box.getSize(new Vector3()).length();
  const shade=occlusion(p,n,indices,box);
  for(let i=0;i<p.length/3;i++){
    const x=p[i*3]*f,y=p[i*3+1]*f,z=p[i*3+2]*f;
    uv.push(x+.53*z,y-.67*z);
    const mottling=.97+.074*Math.sin(21*x+Math.sin(13*z)*2+5*y)+.08*rand(i);
    for(let k=0;k<3;k++)clr[i*3+k]=Math.min(1,clr[i*3+k]*shade[i]*mottling*1.16);
  }
  return {id:item.id,name:item.name,p,n,clr,uv,joints,w,parts,box,indices};
}

/** Small glTF 2.0 writer. Share attribute buffers across the material primitives.
 * Body carries geometry alone. Rig carries exact keeper joint weights. */
export function pack(model,stage) {
  const {id,name,p,n,clr,uv,joints,w,parts,box,indices}=model;
  const doc={asset:{version:'2.0',generator:'COH · 守灯人的行装'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name,mesh:0}],meshes:[{name:id,primitives:[]}],materials:[],buffers:[],bufferViews:[],accessors:[]};
  const blobs=[];let size=0;
  function buffer(data) {
    const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    const view=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:b.byteLength})-1;
    const pad=(4-b.byteLength%4)%4;
    blobs.push(b,Buffer.alloc(pad));size+=b.byteLength+pad;
    return view;
  }
  function bin(data,type,componentType,extra={}) {
    const count=data.length/{SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    return doc.accessors.push({bufferView:buffer(data),componentType,count,type,...extra})-1;
  }
  const attr={
    POSITION:bin(Float32Array.from(p),'VEC3',5126,{min:box.min.toArray().map(Math.fround),max:box.max.toArray().map(Math.fround)}),
    NORMAL:bin(Float32Array.from(n),'VEC3',5126)
  };
  const final=stage==='surface'||stage==='review';
  const skin=stage!=='body' && joints.length>0;
  if(skin) {
    attr.JOINTS_0=bin(Uint8Array.from(joints),'VEC4',5121);
    const bytes=Uint16Array.from(w,x=>Math.round(x*65535));
    for(let i=0;i<bytes.length;i+=4){
      let largest=i,sum=0;
      for(let k=i;k<i+4;k++){if(bytes[k]>bytes[largest])largest=k;sum+=bytes[k];}
      bytes[largest]+=65535-sum;
    }
    attr.WEIGHTS_0=bin(bytes,'VEC4',5123,{normalized:true});
    copyRig(doc,bin,stage==='animation'||stage==='review');
  }
  if(final) {
    const rgba = new Uint16Array(4*clr.length/3);
    for(let i=0;i<rgba.length;i++)rgba[i]=i%4===3?65535:Math.round(65535*clr[Math.floor(i/4)*3+i%4]);
    attr.COLOR_0=bin(rgba,'VEC4',5123,{normalized:true});
    attr.TEXCOORD_0=bin(Float32Array.from(uv),'VEC2',5126);
    doc.images=grain.map(img=>({mimeType:'image/jpeg',bufferView:buffer(img)}));doc.textures=[{source:0},{source:1}];
  }
  for(const [key,ix] of (final?parts:new Map([['素模',indices]]))) {
    const [roughnessFactor,metallicFactor,glow,opacity]=mat[key]??[.76,0,0];
    const pbrMetallicRoughness={roughnessFactor,metallicFactor};
    if(final&&key!=='lens'&&key!=='light')pbrMetallicRoughness.baseColorTexture={index:0};
    if(!final)pbrMetallicRoughness.baseColorFactor=[.54,.53,.5,1];
    const spec={name:key,pbrMetallicRoughness,doubleSided:true};
    if(final&&!glow)spec.normalTexture={index:1,scale:key==='linen'?.58:key==='hide'?.43:key==='gild'?.17:.34};
    if(glow)spec.emissiveFactor=key==='light'?[glow,.41*glow,.12*glow]:[.014,.032,.035];
    if(opacity){spec.alphaMode='BLEND';pbrMetallicRoughness.baseColorFactor=[1,1,1,opacity];}
    const small=p.length/3<65535;
    doc.meshes[0].primitives.push({attributes:attr,indices:bin(small?Uint16Array.from(ix):Uint32Array.from(ix),'SCALAR',small?5123:5125),material:doc.materials.push(spec)-1});
  }
  doc.buffers.push({byteLength:size});
  const text=Buffer.from(JSON.stringify(doc)),json=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
  const header=Buffer.from(Uint32Array.from([0x46546c67,2,28+json.length+size,json.length,0x4e4f534a]).buffer);
  return Buffer.concat([header,json,Buffer.from(Uint32Array.from([size,0x004e4942]).buffer),...blobs]);
}
