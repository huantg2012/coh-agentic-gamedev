// First assemble a working proof in a temporary directory. Publish a stage only
// after inspecting it. Never overwrite any workshop revision.
import { mkdirSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { archive, save, subjects, drawingSources, digest } from './archive.mjs';
import { prepare, pack } from './finish.mjs';
import { Sculpt } from './sculpt.mjs';
const [action='study',selection='mask',revision='01']=process.argv.slice(2);
const out=process.env.OUTFIT_PROOFS || join(tmpdir(),'coh-outfit-proof');
mkdirSync(out,{recursive:true});
const paths={mask:'masks',coat:'coats',bar:'bars',legacy:'archive-relics',sealed:'shells',relic:'relics'};
const animated=item=>item.group==='mask'||item.group==='coat';
const stages=item=>['body',...(animated(item)?['rig','animation']:[]),'surface'];
const files=subjects.filter(item=>selection==='all'||selection.split(',').some(key=>item.id===key||item.group===key));
if(!files.length)throw Error('No such outfit selection '+selection);
const designs=drawingSources();
for(const item of files){
  const {id,name,group}=item;
  const dir=join(out,id);
  mkdirSync(dir,{recursive:true});
  const get=file=>readFileSync(join(dir,file));
  const sourceArt=designs(id);
  const study=()=>({sourceArt, meshes:Object.fromEntries(stages(item).map(stage=>[stage,digest(get(stage+'.glb'))]))});
  if(action==='study'){
    const {default:make}=await import('./'+paths[group]+'.mjs');
    const shape=new Sculpt(id);make(shape,id);
    if(!shape.parts.length)throw Error('missing mesh '+id);
    const model=prepare(shape,item,animated(item));
    for(const stage of stages(item))writeFileSync(join(dir,stage+'.glb'),pack(model,stage));
    writeFileSync(join(dir,'study.json'),JSON.stringify(study(),null,2));
    console.log(id,model.p.length/3,'verts',model.indices.length/3,'triangles');
    continue;
  }
  if(action==='binding' && !animated(item)) continue;
  const proof=study();
  assert.deepEqual(proof,JSON.parse(get('study.json')),id+' 设计稿或模型变动，请重新制作试样');
  if(action!=='body'){
    const body=JSON.parse(readFileSync(join(archive(id,'body',revision),'record.json'),'utf8'));
    assert.deepEqual(body.sourceArt,sourceArt,id+' 已归档的素模对应另一套设计稿');
    const previous=action==='publish' && animated(item) ? ['body','rig','animation'] : ['body'];
    for(const step of previous){
      const file=join(archive(id,step,revision),step+'.glb');
      assert.equal(digest(readFileSync(file)),proof.meshes[step],file+' 与试样不符');
    }
    assert.deepEqual(JSON.parse(get('finish.json')),proof.meshes,id+' 请重新渲染穿戴和成品图');
  }
  if(action==='body'){
    save(item,'body','形体素模',item.detail+' 核对体块、外轮廓、厚度和附件间隙。',[['body.glb',name+' · 无材质',get('body.glb')]],revision,sourceArt);
  } else if(action==='binding' && animated(item)){
    const mask=group==='mask';
    const worn=get('worn.webp');
    save(item,'rig','关节与约束',mask?'头部单骨跟随，边带沿兜帽绕行，目镜对准原护目镜中心。':'共有守灯人骨架。布幅按躯干、上臂、衣摆分区传递权重，扣件随各自的受力点运动。',[['rig.glb',name+' · 骨架',get('rig.glb')]],revision);
    save(item,'animation','穿戴动作','按守灯人原动作检查四组姿态。单独播放衣物可见接缝与下摆形变，另附整身穿戴对照。',
      [['animation.glb',name+' · 动态素模',get('animation.glb')],['worn.webp','慢走、跑步、转身、举灯',worn]],revision);
  } else if(action==='publish'){
    const bytes=get('surface.glb');
    const icon=get('icon.webp'), review=get('review.webp');
    save(item,'surface','材质与纹理',item.detail+' 使用分材质粗糙度与金属度、局部磨损及烘焙接触阴影。',[['surface.glb',name+' · 材质',bytes]],revision);
    save(item,'review','整体验收','正式模型与收纳图。拖动可旋转观察，细部见转面。待制作人评审。',
      [['review.glb',name+' · 成品',bytes],['review.webp','正面、侧后、细节',review],['icon.webp','物品格预览',icon]],revision);
    mkdirSync('public/outfit/icons',{recursive:true});
    copyFileSync(join(dir,'surface.glb'),'public/outfit/'+id+'.glb');
    copyFileSync(join(dir,'icon.webp'),'public/outfit/icons/'+id+'.webp');
  } else throw Error(action);
}
