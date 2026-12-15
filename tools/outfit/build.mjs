// First assemble a working proof in a temporary directory. Publish a stage only
// after inspecting it. Never overwrite any workshop revision.
import { mkdirSync, writeFileSync, readFileSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { archive, save, subjects } from './archive.mjs';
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
for(const item of files){
  const {id,name,group}=item;
  const dir=join(out,id);
  mkdirSync(dir,{recursive:true});
  const get=file=>readFileSync(join(dir,file));
  for(const key of ['concept','views']){
    const record=JSON.parse(readFileSync(join(archive(id,key),'record.json'),'utf8'));
    if(!existsSync(join(archive(id,key),record.files[0].file))||record.model!=='outfit/'+id)throw Error(id+' has not been designed');
  }
  if(action==='study'){
    const {default:make}=await import('./'+paths[group]+'.mjs');
    const shape=new Sculpt(id);make(shape,id);
    if(!shape.parts.length)throw Error('missing mesh '+id);
    const model=prepare(shape,item,animated(item));
    for(const stage of stages(item))writeFileSync(join(dir,stage+'.glb'),pack(model,stage));
    console.log(id,model.p.length/3,'verts',model.indices.length/3,'triangles');
  } else if(action==='body'){
    save(item,'body','形体素模',item.detail+' 核对体块、外轮廓、厚度和附件间隙。',[['body.glb',name+' · 无材质',get('body.glb')]],revision);
  } else if(action==='binding' && animated(item)){
    const mask=group==='mask';
    save(item,'rig','关节与约束',mask?'头部单骨跟随，边带沿兜帽绕行，目镜对准原护目镜中心。':'共有守灯人骨架。布幅按躯干、上臂、衣摆分区传递权重，扣件随各自的受力点运动。',[['rig.glb',name+' · 骨架',get('rig.glb')]],revision);
    save(item,'animation','穿戴动作','按守灯人原动作检查四组姿态。单独播放衣物可见接缝与下摆形变，另附整身穿戴对照。',
      [['animation.glb',name+' · 动态素模',get('animation.glb')],['worn.webp','慢走、跑步、转身、举灯',get('worn.webp')]],revision);
  } else if(action==='publish'){
    if(animated(item)&&!existsSync(join(archive(id,'animation',revision),'record.json')))throw Error(id+' missing fit');
    const bytes=get('surface.glb');
    const icon=get('icon.webp'), review=get('review.webp');
    save(item,'surface','材质与纹理',item.detail+' 使用分材质粗糙度与金属度、局部磨损及烘焙接触阴影。',[['surface.glb',name+' · 材质',bytes]],revision);
    save(item,'review','整体验收','正式模型与收纳图。拖动可旋转观察，细部见转面。待制作人评审。',
      [['review.glb',name+' · 成品',bytes],['review.webp','正面、侧后、细节',review],['icon.webp','物品格预览',icon]],revision);
    mkdirSync('public/outfit/icons',{recursive:true});
    copyFileSync(join(dir,'surface.glb'),'public/outfit/'+id+'.glb');
    copyFileSync(join(dir,'icon.webp'),'public/outfit/icons/'+id+'.webp');
  } else if(action!=='binding')throw Error(action);
}
