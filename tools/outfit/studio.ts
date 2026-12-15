import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bindApparel } from '../../src/systems/outfit/bind';

const loader = new GLTFLoader();
const render = new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
render.outputColorSpace = T.SRGBColorSpace;
render.toneMapping=T.ACESFilmicToneMapping; render.toneMappingExposure=1.10;
const scene=new T.Scene();
const env=new T.PMREMGenerator(render),room=new RoomEnvironment();
scene.environment=env.fromScene(room,.05).texture;
scene.environmentIntensity=.44;
env.dispose();room.dispose();
function lamp(c:number,p:number,x:number,y:number,z:number){
  const key=new T.DirectionalLight(c,p);key.position.set(x,y,z);scene.add(key);
}
lamp(0xffe0bd,2.24,-3,4,4);
lamp(0x7ed2ff,2.18,3,2,-3);
lamp(0xffdb97,1.6,-2,2,-3);
lamp(0xb2dced,.69,3,1,3);
const camera=new T.OrthographicCamera(-1,1,1,-1,.005,40);
let base: Awaited<ReturnType<typeof loader.loadAsync>>;
async function shoot(id:string,group:string,mode:string){
  const m=await loader.loadAsync('/'+id+'/'+(mode==='body'?'body':'surface')+'.glb');
  const model=m.scene,wear=group==='mask'||group==='coat',mask=group==='mask',bar=group==='bar';
  model.updateMatrixWorld(true);
  const center=new T.Vector3(),size=new T.Vector3();
  const bounds=new T.Box3().setFromObject(model);
  bounds.getCenter(center);bounds.getSize(size);
  const length=Math.max(size.x,size.y,size.z);
  const root=new T.Group();root.add(model);scene.add(root);
  model.position.sub(center);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;
  const sheet=(w:number,h:number,alpha=false)=>{
    canvas.width=w;canvas.height=h;
    if(alpha)return;
    const fade=ctx.createLinearGradient(0,0,0,h);fade.addColorStop(0,'#222f38');fade.addColorStop(.49,'#354449');fade.addColorStop(1,'#101b21');
    ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);
  };
  function frame(x:number,y:number,w:number,h:number,dist:number,yaw:number,raise:number,roll=0,target=[0,0,0]){
    if(render.domElement.width!==w||render.domElement.height!==h)render.setSize(w,h,false);
    root.rotation.set(0,yaw,roll,'ZXY');
    camera.position.set(target[0],target[1]+5*Math.sin(raise),target[2]+5*Math.cos(raise));
    camera.lookAt(...target);camera.left=-dist*w/h/2;camera.right=-camera.left;camera.bottom=-dist/2;camera.top=dist/2;
    camera.updateProjectionMatrix();render.render(scene,camera);
    ctx.drawImage(render.domElement,x,y);
  }
  const pose=id==='split_heel_boot'?-.94:id==='mask_tide'?.37:mask?-.44:group==='coat'?-.29:bar?-.3:-.43;
  const elev=bar?.03:mask?.085:.195,rot=bar?-.57:0;
  const lens=length*(mask?1.18:group==='coat'?1.085:bar?1:1.24);
  const capture=()=>canvas.toDataURL();
  sheet(512,512);frame(0,0,512,512,lens,pose,elev,rot);
  const res={proof:capture()} as Record<string,string>;
  if(mode==='finish'){
    sheet(576,576,true);
    frame(0,0,576,576,lens*1.2,pose,elev,bar?-.8:0);
    res.icon=capture();
    sheet(1540,720);
    frame(0,0,740,720,lens,pose,elev,rot);
    frame(740,0,400,420,length*1.37,0,.03);
    frame(1140,0,400,420,length*1.37,2.55,.18);
    frame(740,420,800,300,length*.43,bar?-.24:.41,.21,bar?-.84:0,[0,length*(bar?.31:.082),0]);
    res.review=capture();
  }
  root.remove(model);
  if(wear && ['finish','worn'].includes(mode)){
    base??=await loader.loadAsync('/keeper.glb');
    const actor=clone(base.scene),unmount=bindApparel(actor,model,group);
    const mixer=new T.AnimationMixer(actor);
    actor.getObjectByName('Wick')!.visible=false;
    root.add(actor);root.rotation.set(0,0,0);
    const clips=['慢走','跑步','原地转身','举灯观察'];
    sheet(1680,680);
    for(let i=0;i<4;i++){
      const clip=base.animations.find(c=>c.name===clips[i])!;
      mixer.stopAllAction();mixer.clipAction(clip).play();mixer.setTime(clip.duration*[.17,.41,.4,.6][i]);
      const head=actor.getObjectByName('head')!;
      actor.position.set(0,0,0);root.updateMatrixWorld(true);
      const p=head.getWorldPosition(new T.Vector3()).applyMatrix4(root.matrixWorld.clone().invert());
      if(mask){
        actor.position.copy(p).multiplyScalar(-1);
        actor.position.y-=.045;

      }else actor.position.y=-.91;
      frame(i*420,0,420,680,mask?.83:2.08,[-.28,1.04,2.4,-.77][i],.06);
    }
    res.worn=capture();
    if(mode==='worn') {
      const src=document.createElement('canvas');src.width=840;src.height=680;src.getContext('2d')!.drawImage(canvas,0,0);
      sheet(800,800);ctx.drawImage(src,0,76,800,648);res.proof=capture();
    }
    mixer.stopAllAction();unmount();root.remove(actor);
  }
  scene.remove(root);
  const textures=new Set<T.Texture>();
  model.traverse(o=>{if(o instanceof T.Mesh){
    for(const v of Object.values(o.material))if(v instanceof T.Texture)textures.add(v);
    o.material.dispose();o.geometry.dispose();if(o instanceof T.SkinnedMesh)o.skeleton.dispose();
  }});
  for(const t of textures)t.dispose();
  return res;
}
Object.assign(window,{renderProof:shoot});
