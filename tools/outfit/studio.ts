import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { ApparelSlot } from '../../src/generated/outfit-data';
import { bindApparel } from '../../src/systems/outfit/bind';

import { detailOffset } from './dye/angles';
import { dyeAngles, forearmPortrait as frontOfArm } from '../../src/arsenal/portrait';
import { previewSequence } from '../../src/arsenal/sequence';
import { Hands } from '../../src/systems/crystal/equipment';
import { catalog } from '../../src/systems/arsenal/catalog';
import { describe,trial } from '../../src/systems/arsenal/describe';
import { poseAt } from '../../src/systems/arsenal/choreography';
import { createPresentationFrame } from '../../src/dev/spatial-study/stage/bridge';

const loader = new GLTFLoader();
const bank = new Map<string,{root:T.Object3D;clips:T.AnimationClip[]}>();
async function loadHands(){
  if(!bank.size)await Promise.all(['crystal/arms.glb','crystal/lantern.glb'].map(async path=>{
    const result=await loader.loadAsync('/'+path);
    bank.set(path,{root:result.scene,clips:result.animations});
  }));
}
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
async function shoot(file:string,group:string,mode:string,id=file){
  const m=await loader.loadAsync('/'+file+'/'+(mode==='body'?'body':'surface')+'.glb');
  const model=m.scene,wear=['head','mask','coat','hand','wrist','waist','leg','foot'].includes(group),mask=group==='mask',bar=group==='bar'||group==='weapon';
  const pair=/^leg_(wrap|knee|greaves)$/.test(id)||group==='foot'||group==='hand'||group==='wrist'&&!/dial|spool/.test(id);
  const display=pair?new T.Group():model;
  // The studio photographs one side of a pair in close-up. The complete pair stays bound to the rig.
  if(pair)model.traverse(p=>{
    if(!(p instanceof T.Mesh))return;
    const part=new T.BufferGeometry(),pos=p.geometry.getAttribute('position'),ix=p.geometry.getIndex();
    if(!ix)return;
    for(const key of Object.keys(p.geometry.attributes))part.setAttribute(key,p.geometry.getAttribute(key));
    const faces:number[]=[];
    for(let j=0;j<ix.count;j+=3){
      const a=ix.getX(j),b=ix.getX(j+1),c=ix.getX(j+2);
      if(pos.getX(a)+pos.getX(b)+pos.getX(c)>0)faces.push(a,b,c);
    }
    if(!faces.length)return;
    part.setIndex(faces);
    display.add(new T.Mesh(part,p.material));
  });
  model.updateMatrixWorld(true);
  const center=new T.Vector3(),size=new T.Vector3();
  const bounds=new T.Box3().setFromObject(display);
  if(pair){
    bounds.makeEmpty();
    const pt=new T.Vector3();
    display.traverse(p=>{
      if(!(p instanceof T.Mesh))return;
      const pos=p.geometry.getAttribute('position'),ix=p.geometry.getIndex()!;
      for(let j=0;j<ix.count;j++)bounds.expandByPoint(pt.fromBufferAttribute(pos,ix.getX(j)));
    });
    if(bounds.isEmpty())throw Error(id+' 缺少左边穿戴网格');
  }
  bounds.getCenter(center);bounds.getSize(size);
  const length=Math.max(size.x,size.y,size.z);
  const root=new T.Group();root.add(display);scene.add(root);
  display.position.sub(center);
  const forearmPortrait=file!==id&&frontOfArm(id);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;
  const sheet=(w:number,h:number,alpha=false)=>{
    canvas.width=w;canvas.height=h;
    if(alpha)return;
    const fade=ctx.createLinearGradient(0,0,0,h);fade.addColorStop(0,'#222f38');fade.addColorStop(.49,'#354449');fade.addColorStop(1,'#101b21');
    ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);
  };
  function frame(x:number,y:number,w:number,h:number,dist:number,yaw:number,raise:number,roll=0,target?:number[]){
    const fit=target===undefined&&group==='weapon'&&display.parent===root;
    target??=[0,0,0];
    if(render.domElement.width!==w||render.domElement.height!==h)render.setSize(w,h,false);
    // Undo the forearm's bind rotation before turning the dial, drum or elbow plate toward the lens.
    if(forearmPortrait&&roll!==0)root.rotation.set(.08,yaw,roll,'YZX');
    else root.rotation.set(0,yaw,roll,'ZXY');
    if(fit){
      root.updateMatrixWorld(true);
      const view=new T.Matrix4().makeRotationX(raise),box=new T.Box3();
      const v=new T.Vector3(),seen=new Set<T.BufferAttribute>();
      display.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        const p=node.geometry.getAttribute('position');
        if(seen.has(p))return;
        seen.add(p);
        const matrix=view.clone().multiply(node.matrixWorld);
        for(let i=0;i<p.count;i++)box.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(matrix));
      });
      const size=box.getSize(v);
      dist=Math.max(size.x*h/w,size.y)*1.128;
      target=box.getCenter(v).applyMatrix4(view.invert()).toArray();
    }
    camera.position.set(target[0]!,target[1]!+5*Math.sin(raise),target[2]!+5*Math.cos(raise));
    camera.lookAt(target[0]!,target[1]!,target[2]!);camera.left=-dist*w/h/2;camera.right=-camera.left;camera.bottom=-dist/2;camera.top=dist/2;
    camera.updateProjectionMatrix();render.render(scene,camera);
    ctx.drawImage(render.domElement,x,y);
  }
  const referencePose=id==='waist_tools'?.588:id==='waist_pouch'?.438:group==='leg'?-.321:id==='crowbar'?.271:group==='foot'?-.99:group==='hand'?-.995:id==='split_heel_boot'?-.94:id==='mask_tide'?.37:group==='wrist'?id==='wrist_spool'?.98:id==='wrist_elbow'?-1.7:id==='wrist_dial'?-1.07:-.632:mask?-.44:group==='coat'?-.29:bar?-.3:-.43;
  const pose=file!==id ? dyeAngles[id]??referencePose : referencePose;
  const elev=group==='waist'?.299:bar?.03:mask?.085:.195,rot=bar?-.57:group==='wrist'?id==='wrist_spool'?.796:-.796:group==='hand'?-.519:0;
  const lens=length*(group==='leg'||group==='waist'?1.137:mask?1.23:group==='coat'?1.38:bar?1.14:1.29);
  const capture=()=>canvas.toDataURL();
  sheet(512,512);frame(0,0,512,512,lens,pose,elev,rot);
  const res={proof:capture()} as Record<string,string>;
  const weapon=group==='weapon';
  if(mode==='near'||(mode==='finish'&&file!==id&&['wrist','hand','coat'].includes(group))){
    await loadHands();
    const weaponId=weapon?id:'crowbar';
    const hands=new Hands(bank,{weapon:weapon?file:weaponId,coat:group==='coat'?file:null,hand:group==='hand'?file:null,
      wrist:group==='wrist'?file:null,mask:null,tools:[],charm:null});
    await hands.ready;
    if(!hands.scene.getObjectByName(weaponId))throw Error(id+' 近景缺少武器');
    const view=createPresentationFrame(),a=describe(trial(catalog[weaponId]!,0)).a!;
    view.player.weaponDefinitionId=weaponId;view.player.facing=-Math.PI/2;
    const w=876,h=584;
    sheet(w*3,h*2);render.setSize(w,h,false);
    const mapping=render.toneMapping,light=render.toneMappingExposure;
    render.toneMapping=T.NoToneMapping;render.toneMappingExposure=1;
    // Keep the historical single-swing plate for ungraded archive studies.
    // Every released variant is photographed with the field grip and clock.
    const live = file!==id;
    view.player.melee=live;
    const series=previewSequence(a,true);
    if(live&&(!a.combo||series.length!==3))throw Error(id+' 缺少正式连击');
    const second=series[1]!,third=series[2]!;
    const tail=a.interval-a.contact;
    const frames=live?[0,a.contact*.654,a.contact,a.contact+tail*.208,second.contact,
      third.contact+(third.interval-third.contact)*.57]:[0,a.contact*.654,a.contact,a.contact+tail*.208,a.contact*.754,a.contact+tail*.758];
    for(let i=0;i<frames.length;i++){
      const ms=frames[i]!;
      const stroke=live&&i>=4?i-3:0;
      view.player.attack=poseAt(stroke?series[stroke]!:a,ms,i!==3,live?stroke+1:i<4?1:2);
      view.elapsedMs=ms+(stroke?series[0]!.interval:0)+(stroke>1?second.interval:0);
      hands.sample(view,0,0);
      render.render(hands.scene,hands.eye);
      ctx.drawImage(render.domElement,i%3*w,Math.floor(i/3)*h);
    }
    render.toneMapping=mapping;render.toneMappingExposure=light;
    ctx.fillStyle='#0e1c21';ctx.fillRect(w-1,0,2,2*h);ctx.fillRect(2*w-1,0,2,2*h);ctx.fillRect(0,h-1,3*w,2);
    res.firstPerson=capture();
    hands.disposeKit();hands.scene.environment?.dispose();
    hands.scene.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose();});
  }
  if(mode==='finish'){
    sheet(576,576,true);
    frame(0,0,576,576,lens*1.2,pose,elev,bar?-.8:forearmPortrait?rot:0);
    res.icon=capture();
    if(weapon){
      sheet(2048,1024);
      frame(0,0,1024,1024,length*1.134,pose,.045,rot);
      frame(1024,0,512,586,length*1.137,.01,.01);
      frame(1536,0,512,586,length*1.137,2.405,.079);
      const crop:Record<string,[number,number,number,number]>={
        crowbar:[.081,.234,.327,-.872],trident:[0,.176,.38,.1],short_spear:[0,.294,.413,.03],long_spear:[.06,.237,.388,.17],
        boar_spear:[0,.113,.389,-.14],hook_spear:[-.054,.23,.431,.24],
        flail:[-.17,-.12,.532,-.27],chain_sickle:[-.22,-.024,.573,-.19],
        short_knife:[0,.061,.383,-1.09],dagger:[0,-.05,.327,.063],machete:[0,.024,.431,-.3],
        sabre:[-.039,-.151,.382,-.41],boning_knife:[0,.012,.37,-1.21],
        sickle:[-.01,.202,.451,-.25],serrated_sickle:[0,.147,.48,-.457],long_sickle:[.046,.335,.322,.14],
        double_sickle:[0,.068,.542,-.16],baseball_bat:[0,.181,.34,-1.21],telescopic_baton:[0,.042,.317,-1.39],
        harpoon:[0,-.038,.314,-.083],gig:[0,.167,.314,.057],barbed_harpoon:[0,.249,.432,-.134],
        whaling_harpoon:[0,.231,.421,.227],cane:[0,.355,.331,-.06],baton:[.052,.228,.422,-.152],speargun:[0,-.036,.45,-1.44],
      };
      const [x,y,dist,angle]=crop[id]??[0,.28,.417,-.186];
      const focus=new T.Vector3(x,y,0).multiplyScalar(length).applyEuler(new T.Euler(0,-.47,angle,'ZXY'));
      frame(1024,586,1024,438,length*dist,-.47,.171,angle,focus.toArray());
    }else{
    sheet(1540,720);
    frame(0,0,740,720,lens,pose,elev,rot);
    frame(740,0,400,420,length*1.37,0,.03);
    frame(1140,0,400,420,length*1.37,2.55,.18);
    const detail=file!==id&&id!=='head_steel'&&(
      group==='head'||group==='mask'||group==='hand'||
      (['leg','foot','waist','wrist','coat'].includes(group)&&dyeAngles[id]!==undefined)
    );
    const glove=detail&&group==='hand';
    const offset=file!==id&&(detailOffset[file]??detailOffset[id])?.map(x=>x*length);
    frame(740,420,800,300,length*.43,detail?pose:bar?-.24:group==='foot'?-1.3:.41,glove?.06:.21,bar?-.84:0,offset||[0,length*(glove?.03:bar?.31:group==='foot'?-.116:.082),0]);
    }
    res.review=capture();
  }
  root.remove(display);
  if(pair)display.traverse(p=>{if(p instanceof T.Mesh)p.geometry.dispose();});
  if(weapon&&['finish','worn'].includes(mode)){
    // Reuse the actual baked joint tracks on the full resolution keeper. Each rigid prop
    // primitive receives its material version under the matching animation node.
    base??=await loader.loadAsync('/keeper.glb');
    const study=await loader.loadAsync('/'+file+'/animation.glb');
    const actor=clone(base.scene),held=study.scene.getObjectByName('keeperSocket')!;
    if(!held||study.animations.length!==4)throw Error(id+' 缺少出手验证');
    study.scene.traverse(node=>{
      if(!(node instanceof T.Bone))return;
      const mapped=actor.getObjectByName(node.name)!;
      mapped.position.copy(node.position);mapped.quaternion.copy(node.quaternion);mapped.scale.copy(node.scale);
    });
    actor.getObjectByName('handR')!.add(held);
    actor.getObjectByName('Wick')!.visible=false;
    for(const child of (held.getObjectByName('weaponFrame')??held.getObjectByName('grip')!).children){
      const match=model.children.find(n=>n.userData.weaponPart?.id===child.userData.weaponPart?.id);
      if(!match)throw Error(id+' 动件未绑定 '+child.name);
      child.traverse(n=>{if(n instanceof T.Mesh)n.material.visible=false;});
      const skin=match.clone();
      skin.traverse(n=>{n.name='surface_'+n.name;});
      child.add(skin);
    }
    const mixer=new T.AnimationMixer(actor);
    root.add(actor);root.rotation.set(0,0,0);actor.position.y=-1.01;
    sheet(2400,840);
    const clip=study.animations[0]!,contact=(study.parser.json.animations[0].extras.contact as number);
    mixer.clipAction(clip).setLoop(T.LoopOnce,1).play();
    for(let i=0;i<4;i++){
      mixer.setTime([0,.69*contact,contact,contact+(clip.duration-contact)*.367][i]!);
      const yaw=[-.55,-.32,.986,.44][i]!;
      const reach=new T.Vector3(i===3?.091:i===2?-.105:-.06,id==='long_spear'?.208:.049,i===2?.531:i===3?.257:.119);
      reach.applyAxisAngle(new T.Vector3(0,1,0),yaw);
      const throwShot=/harpoon|speargun|gig/.test(id)&&i>=2;
      if(throwShot){
        // Include the flying tip in the profile, not just the hand and sleeve.
        const bounds=new T.Box3(new T.Vector3(-.78,-1.049,-.5),new T.Vector3(.672,.987,.7));
        root.rotation.set(0,yaw,0);root.updateMatrixWorld(true);
        const v=new T.Vector3();
        held.traverse(n=>{
          if(!(n instanceof T.Mesh))return;
          const p=n.geometry.getAttribute('position'),ix=n.geometry.index;
          if(ix)for(let k=0;k<ix.count;k++)bounds.expandByPoint(v.fromBufferAttribute(p,ix.getX(k)).applyMatrix4(n.matrixWorld));
        });
        const size=bounds.getSize(v);
        frame(i*600,0,600,840,Math.max(size.y,size.x*1.4)*1.122,yaw,.05,0,bounds.getCenter(reach).toArray());
        continue;
      }
      frame(i*600,0,600,840,id==='long_spear'||id==='long_sickle'?2.98:i===2?2.68:2.46,yaw,.05,0,reach.toArray());
    }
    res.worn=capture();
    await loadHands();
    const hands=new Hands(bank,{weapon:file,coat:null,mask:null,tools:[],charm:null});
    await hands.ready;
    if(!hands.scene.getObjectByName(id))throw Error(id+' 缺少近景握持');
    const view=createPresentationFrame(),plan=describe(trial(catalog[id]!,0)).a!;
    view.player.weaponDefinitionId=id;view.player.facing=-Math.PI/2;
    view.player.melee=file!==id;
    const w=792,h=Math.round(w/hands.eye.aspect);
    sheet(w*2,h*2);render.setSize(w,h,false);
    const mapping=render.toneMapping,light=render.toneMappingExposure;
    render.toneMapping=T.NoToneMapping;render.toneMappingExposure=1;
    for(let i=0;i<4;i++){
      const ms=[0,.68*plan.contact,plan.contact,plan.contact+(plan.interval-plan.contact)*.301][i]!;
      view.player.attack=poseAt(plan,ms,i!==3);
      view.elapsedMs=ms;hands.sample(view,0,0);
      render.render(hands.scene,hands.eye);
      ctx.drawImage(render.domElement,i%2*w,Math.floor(i/2)*h);
    }
    render.toneMapping=mapping;render.toneMappingExposure=light;
    res.firstPerson=capture();
    hands.disposeKit();hands.scene.environment?.dispose();
    hands.scene.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose();});
    mixer.stopAllAction();root.remove(actor);
    study.scene.traverse(o=>{if(o instanceof T.Mesh){o.material.dispose();o.geometry.dispose();}});
    actor.traverse(n=>{if(n instanceof T.SkinnedMesh)n.skeleton.dispose();});
  }
  if(wear && ['finish','worn'].includes(mode)){
    base??=await loader.loadAsync('/keeper.glb');
    const actor=clone(base.scene),unmount=bindApparel(actor,model,group as ApparelSlot);
    const mixer=new T.AnimationMixer(actor);
    actor.getObjectByName('Wick')!.visible=false;
    root.add(actor);root.rotation.set(0,0,0);
    const clips=['慢走','跑步','原地转身','举灯观察'];
    sheet(1680,680);
    for(let i=0;i<4;i++){
      const clip=base.animations.find(c=>c.name===clips[i])!;
      mixer.stopAllAction();mixer.clipAction(clip).play();mixer.setTime(clip.duration*[.17,.41,.4,.6][i]!);
      const head=actor.getObjectByName('head')!;
      actor.position.set(0,0,0);root.updateMatrixWorld(true);
      const p=head.getWorldPosition(new T.Vector3()).applyMatrix4(root.matrixWorld.clone().invert());
      const close:Partial<Record<ApparelSlot,[string,number]>>={head:['head',.87],hand:['handL',.65],wrist:[id==='wrist_spool'?'forearmR':'forearmL',.95],waist:['spine',1.4],foot:['footL',1.08],leg:['shinL',1.5]};
      const crop=close[group as ApparelSlot];
      if(crop&&i!==2){
        actor.position.copy(actor.getObjectByName(crop[0])!.getWorldPosition(new T.Vector3()).applyMatrix4(root.matrixWorld.clone().invert())).multiplyScalar(-1);
        actor.position.y-=group==='foot'?.1:group==='wrist'?-.085:group==='head'?.13:0;
      }else if(mask){
        actor.position.copy(p).multiplyScalar(-1);
        actor.position.y-=.045;

      }else actor.position.y=-.91;
      frame(i*420,0,420,680,crop&&i!==2?crop[1]:mask?.83:2.08,[-.28,crop?-1.17:1.04,2.4,-.77][i]!,.06);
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
