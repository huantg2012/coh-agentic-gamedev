import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Hands } from '@/systems/crystal/equipment';
import { canopyReflection } from '@/systems/crystal/hand-lamp';
import { catalog } from '@/systems/arsenal/catalog';
import { describe,trial } from '@/systems/arsenal/describe';
import { poseAt } from '@/systems/arsenal/choreography';
import { poseKeeper } from '@/systems/arsenal/display';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { gradedModelId } from '@/systems/outfit/catalog';
import { previewSequence } from '@/arsenal/sequence';
import type { WornModels } from '@/systems/outfit/dressing';

const load = new GLTFLoader();
const empty = {weapon:null,mask:null,coat:null,charm:null,tools:[]};
type Parts=Record<string,string>&{weapon:string};

async function hands(parts:Parts,look:WornModels) {
  const bank=new Map();
  await Promise.all(['crystal/arms.glb','crystal/lantern.glb'].map(async key=>{
    const {scene,animations}=await load.loadAsync('/'+key);
    bank.set(key,{root:scene,clips:animations});
  }));
  const h=new Hands(bank,look);
  await h.ready;
  const view=createPresentationFrame();
  view.player.weaponDefinitionId=parts.weapon;
  view.player.facing=-Math.PI/2;
  const plan=describe(trial(catalog[parts.weapon]!,0)).a!;
  if (!plan.combo) throw Error('近战基准必须使用正式连击 '+parts.weapon);
  view.player.melee = true;
  const hits = previewSequence(plan, true), misses = previewSequence(plan, false);
  let elapsed = 0;
  return {
    scene:h.scene, camera:h.eye,
    sample(i:number){
      const phase=i%24, swing=Math.floor(i/24), hit=swing%6<3;
      const strike=(hit?hits:misses)[swing%3]!;
      const ms=strike.interval*(phase/24);
      view.player.attack=poseAt(strike,ms,hit,swing+1);
      view.elapsedMs=elapsed;
      elapsed+=strike.interval/24;
      h.sample(view,0,0);
      if (!h.scene.getObjectByName(parts.weapon)) throw Error('实物在动作期间被卸下');
    },
    dispose(){ h.disposeKit(); },
  };
}

async function outfit(parts:Parts,look:WornModels){
  const base=await load.loadAsync('/haven/keeper-v3.glb');
  const actor=clone(base.scene);
  actor.traverse(n=>{if(n instanceof T.Mesh)n.frustumCulled=false;});
  actor.getObjectByName('Wick')!.visible=false;
  const fit=poseKeeper(actor,base.animations,true);
  await fit.appearance.set(look);
  for(const key of Object.keys(parts)) if(!actor.getObjectByName(key==='weapon'?parts.weapon:'Worn-'+key))
    throw Error('试装缺件 '+key);
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(27,350/520,.05,10);
  camera.position.set(0,1.027,4.45);camera.lookAt(0,.9,0);
  scene.environment=canopyReflection();scene.environmentIntensity=.59;
  const key=new T.DirectionalLight(0xffdfa8,2.34);key.position.set(-2.4,3,3.2);
  const rim=new T.DirectionalLight(0x9adde9,4.1);rim.position.set(.93,1.37,-1.5);
  const edge=new T.DirectionalLight(0xffb457,1.29);edge.position.set(-1.9,.77,-2.1);
  scene.add(actor,key,rim,edge);
  return {
    scene, camera,
    sample(i:number){ actor.rotation.y=-.33+Math.sin(i*.06)*.42;fit.sample(860+i*32); },
    dispose(){fit.dispose();},
  };
}

/** Compare submitted AND completed work. A single pixel read on every
 * sample makes the timing include the GPU, rather than a queue of CPU
 * commands. This is a controlled workload, not a full-world FPS counter. */
export async function measure(parts:Parts,mode:'hands'|'outfit',rounds:number,rank=4,repeats=5){
  const near=mode==='hands',width=near?960:840,height=near?640:1248;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setSize(width,height,false);
  renderer.setClearColor(0x0c171a);
  if(!near){ renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15; }
  const gl=renderer.getContext(),pixel=new Uint8Array(4);
  const driver=gl.getExtension('WEBGL_debug_renderer_info');
  const gpu=driver?gl.getParameter(driver.UNMASKED_RENDERER_WEBGL):'masked';
  const expected=new Set<string>();
  async function create(grade:number){
    const look:WornModels={...empty};
    for(const [k,id] of Object.entries(parts)){
      if(near&&!['weapon','coat','hand','wrist'].includes(k)) continue;
      const file=grade?gradedModelId(id,grade):id;
      if(grade&&file===id)throw Error('试装缺少受染成品 '+id);
      expected.add('/outfit/'+file+'.glb');
      Object.assign(look,{[k]:file});
    }
    const obj=await (near?hands:outfit)(parts,look);
    const mats=new Set<T.Material>(),textures=new Set<T.Texture>(),geometry=new Set<T.BufferGeometry>();
    obj.scene.traverse(n=>{
      if(!(n instanceof T.Mesh))return;
      geometry.add(n.geometry);
      for(const mat of [n.material].flat()){
        mats.add(mat);
        for(const t of Object.values(mat))if(t instanceof T.Texture)textures.add(t);
      }
    });
    const ms:number[]=[];
    let calls=0,triangles=0,cursor=0;
    const play=(count:number,record:boolean)=>{
      for(let i=0;i<count;i++){
        const start=performance.now();
        obj.sample(cursor++);
        renderer.render(obj.scene,obj.camera);
        gl.readPixels(width>>1,height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const elapsed=performance.now()-start;
        if(!record)continue;
        ms.push(elapsed);
        const info=renderer.info;
        calls=Math.max(calls,info.render.calls);
        triangles=Math.max(triangles,info.render.triangles);
      }
    };
    const percentiles=(samples:number[])=>{
      samples.sort((a,b)=>a-b);
      const p=(v:number)=>+samples[Math.ceil(samples.length*v)-1]!.toFixed(2);
      return {samples:samples.length,p50:p(.5),p95:p(.95)};
    };
    return {play,dispose:obj.dispose,report(){
      const size=rounds*24;
      const blocks=Array.from({length:repeats},(_,i)=>percentiles(ms.slice(i*size,(i+1)*size)));
      // info.programs includes both kits. Count only the variants the
      // current kit actually compiled, outside the timed section.
      const shaders = new Set<unknown>();
      for (const mat of mats) {
        const state = renderer.properties.get(mat) as {programs?: Map<unknown,unknown>};
        for (const program of state.programs?.values() ?? []) shaders.add(program);
      }
      if (!shaders.size) throw Error('未能读取渲染器的着色器记录');
      return {...percentiles(ms),calls,triangles,programs:shaders.size,materials:mats.size,geometries:geometry.size,textures:textures.size,blocks};
    }};
  }
  const a=await create(0),b=await create(rank);
  const photos:Record<string,string>={};
  for(const [name,run] of [['original',a],['d'+rank,b]] as const){
    run.play(near?144:24,false);
    photos[name]=renderer.domElement.toDataURL();
  }
  for(let sample=0;sample<repeats;sample++) for(let i=0;i<rounds;i++){
    // Symmetric blocks keep the same animation phases on both sides
    // and alternate which kit runs first after a scheduling boundary.
    for(const kit of (i+sample)%2?[b,a,a,b]:[a,b,b,a]) kit.play(12,true);
    await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  const paths=performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname)
    .filter(p=>p.startsWith('/outfit/')&&p.endsWith('.glb'));
  const extraRequests=paths.filter(p=>!expected.delete(p));
  if(expected.size||gl.getError()!==gl.NO_ERROR)throw Error('装配检查失败 '+[...expected]);
  const before=a.report(),after=b.report();
  const paired=(key:'p50'|'p95')=>{
    const deltas=after.blocks.map((block,i)=>block[key]-before.blocks[i]![key]);
    return +deltas.sort((a,b)=>a-b)[Math.floor(repeats/2)]!.toFixed(2);
  };
  const pairedDelta={p50:paired('p50'),p95:paired('p95')};
  b.dispose();a.dispose();renderer.dispose();
  return {mode,parts,rank,gpu,width,height,before,after,pairedDelta,extraRequests,photos};
}
