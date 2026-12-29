// First assemble a working proof in a temporary directory. Publish a stage only
// after inspecting it. Never overwrite any workshop revision.
import { existsSync, mkdirSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { matchesEdition, archive, save, subjects, drawingSources, digest, wearable, animated } from './archive.mjs';
import { prepare, pack } from './finish.mjs';
import { Sculpt } from './sculpt.mjs';
import { briefs } from './dye/briefs.mjs';
import { direction, verifyEvidence, archiveSample, promote, audit } from './dye/candidate.mjs';
const [action='study',selection='mask',revision='01',...plates]=process.argv.slice(2);
const out=process.env.OUTFIT_PROOFS || join(tmpdir(),'coh-outfit-proof');
mkdirSync(out,{recursive:true});
const paths={mask:'masks',coat:'coats',bar:'bars',legacy:'archive-relics',sealed:'shells',relic:'relics'};
const stages=item=>['body',...(animated(item)?['rig','animation']:[]),'surface'];
const files=subjects.filter(item=>selection==='all'||selection.split(',').some(key=>item.id===key||matchesEdition(item,key)||item.group===key||key==='arsenal'&&item.kind||key==='apparel'&&item.kind==='apparel'));
if(!files.length)throw Error('No such outfit selection '+selection);
const gradedWeapon=item=>item.kind==='weapon' && item.grade;
// Old study files may still be reproduced. New work must start with a per-edition brief.
if(action!=='study') for(const item of files) if(gradedWeapon(item))direction(item.id);
const designs=drawingSources();
for(const original of files){
  const item=gradedWeapon(original) && briefs[original.id] ? {...original,artStudy:true,materialOnly:briefs[original.id].materialOnly,finishFrom:briefs[original.id].finishFrom} : original;
  const {id,name,group}=item;
  if(item.artStudy && action==='publish'){
    await promote(item,designs(id),revision);
    continue;
  }
  const dir=join(out,id);
  mkdirSync(dir,{recursive:true});
  const get=file=>readFileSync(join(dir,file));
  const sourceArt=designs(id);
  const brief=item.artStudy ? direction(id) : undefined;
  const study=()=>({sourceArt, ...(brief && {brief}), meshes:Object.fromEntries(stages(item).map(stage=>[stage,digest(get(stage+'.glb'))]))});
  if(action==='study'){
    const {default:make}=item.kind?await import('./arsenal/'+group+'.mjs'):await import('./'+paths[group]+'.mjs');
    const pattern=item.patternId??id;
    const shape=new Sculpt(pattern);
    make(shape,pattern,item);
    if(!shape.parts.length)throw Error('missing mesh '+id);
    const dye=item.grade?await import('./dye/sculpt.mjs'):null;
    if(dye)await dye.engrave(shape,item,make);
    const model=prepare(shape,item,wearable(item));
    const budget=dye?.retopologise(model,item,shape);
    if(brief?.finishFrom){
      const {refinish}=await import('./dye/refinish.mjs');
      await refinish(model,shape,brief.finishFrom);
    }
    if(item.kind||item.grade){
      const {min,max}=model.box;
      const extent=Math.max(max.x-min.x,max.y-min.y,max.z-min.z);
      assert(Number.isFinite(extent)&&extent>.04&&extent<4,id+' 尺度越界 '+extent);
      assert(model.p.every(Number.isFinite)&&model.n.every(Number.isFinite)&&model.uv.every(Number.isFinite),id+' 非有限网格');
      assert(model.indices.length%3===0&&model.indices.every(v=>v>=0&&v<model.p.length/3),id+' 错误三角形索引');
      if(wearable(item)){
        assert(min.y>-.03&&max.y<2&&min.z>-.55&&max.z<.55&&Math.max(max.x,-min.x)<.87,id+' 超出守灯人骨架范围');
        assert.equal(model.w.length,model.p.length/3*4,id+' 缺少绑定');
        assert(model.w.every(x=>Number.isFinite(x)&&x>=0&&x<=1.00001),id+' 权重越界');
        for(let j=0;j<model.w.length;j+=4)
          assert(Math.abs(model.w[j]+model.w[j+1]+model.w[j+2]+model.w[j+3]-1)<.00001,id+' 未归一化的权重');
      }
    }
    const bind=item.kind==='weapon'?(await import('./arsenal/grip.mjs')).grip:null;
    for(const stage of stages(item)){
      const rig=bind&&['rig','animation'].includes(stage)?bind(pattern,stage==='animation'):null;
      writeFileSync(join(dir,stage+'.glb'),pack(model,stage,rig));
    }
    if(budget){
      const bytes=get('surface.glb').length;
      assert(bytes<=budget.limit.bytes,id+' 超出模型体积预算 '+bytes+' / '+budget.limit.bytes);
      writeFileSync(join(dir,'budget.json'),JSON.stringify({...budget,bytes},null,2));
    }
    writeFileSync(join(dir,'study.json'),JSON.stringify(study(),null,2));
    console.log(id,model.p.length/3,'verts',model.indices.length/3,'triangles');
    continue;
  }
  if(action==='binding' && !animated(item)) continue;
  const proof=study();
  assert.deepEqual(proof,JSON.parse(get('study.json')),id+' 设计稿或模型变动，请重新制作试样');
  if(action==='audit' && item.artStudy){
    await audit(item,proof,dir,get,out);
    continue;
  }
  if(action!=='body'){
    const body=JSON.parse(readFileSync(join(archive(id,'body',revision),'record.json'),'utf8'));
    assert.deepEqual(body.sourceArt,sourceArt,id+' 已归档的素模对应另一套设计稿');
    const previous=['surface','publish'].includes(action) && animated(item) ? ['body','rig','animation'] : ['body'];
    for(const step of previous){
      const file=join(archive(id,step,revision),step+'.glb');
      assert.equal(digest(readFileSync(file)),proof.meshes[step],file+' 与试样不符');
    }
    assert.deepEqual(JSON.parse(get('finish.json')),proof.meshes,id+' 请重新渲染穿戴和成品图');
  }
  if(action==='body'){
    if(brief){
      verifyEvidence(id,proof,get);
      save(item,'body','形体素模', [brief.outline,brief.structure,brief.transition,brief.surface,brief.preserve].join(''),[
        ['body.glb',name+' · 无材质',get('body.glb')],
        ['form.webp','原画、三视与素模',get('form.webp')],
      ],revision,sourceArt,undefined,undefined,{brief});
      continue;
    }
    save(item,'body','形体素模',item.detail+' 核对体块、外轮廓、厚度和附件间隙。',[['body.glb',name+' · 无材质',get('body.glb')]],revision,sourceArt);
  } else if(action==='binding' && animated(item)){
    const mask=group==='mask';
    const jointStudy={
      weapon:item.grip+'。右手握具固定在手骨坐标系，左手控制提灯。',
      head:(item.patternId??id)==='head_hood'?'帽冠跟随头骨，短披肩按高度在颈部和胸骨之间过渡，左侧为呼吸管收窄。':'帽冠随头骨转动，核对帽沿与护目镜间隙。',
      wrist:'沿前臂、上臂分配约束，转动手腕时检查肘窝和袖口。',
      hand:'使用守灯人左右手掌与指骨，握持提灯和工具时检查指节。',
      waist:'扣件跟随骨盆，柔性下缘随身躯和跨步运动。',
      leg:'按骨盆、大腿与胫骨区分绑定，检查屈膝与跨步。',
      foot:'分别计算左右胫骨、脚掌与脚趾权重。抬跟时检查踝弯和前掌曲线。',
    };
    const worn=get('worn.webp');
    save(item,'rig','关节与约束',jointStudy[group]??(mask?'头部单骨跟随，边带沿兜帽绕行，目镜对准原护目镜中心。':'共有守灯人骨架。布幅按躯干、上臂、衣摆分区传递权重，扣件随各自的受力点运动。'),[['rig.glb',name+' · 骨架',get('rig.glb')]],revision);
    save(item,'animation',item.kind==='weapon'?'持握与出手':'穿戴动作',item.kind==='weapon'?[item.attack,item.on_hit,item.on_miss,item.lamp,'四段动画对应命中、挥空、连续出手和攻速提高。'].join('。'):'按守灯人原动作检查四组姿态。单独播放衣物可见接缝与下摆形变，另附整身穿戴对照。',
      [['animation.glb',name+' · 动态素模',get('animation.glb')],['worn.webp',item.kind==='weapon'?'持握、蓄力、接触、回收':'慢走、跑步、转身、举灯',worn],
        ...(item.kind==='weapon'||(item.grade&&['wrist','hand','coat'].includes(group))?[['first-person.webp','第一人称 · 持握、起手、命中与挥空',get('first-person.webp')]]:[])],revision);
  } else if(action==='surface' || action==='publish'){
    if(brief){
      await archiveSample(item,proof,dir,get,revision);
      continue;
    }
    const bytes=get('surface.glb');
    const icon=get('icon.webp'), review=get('review.webp');
    const surface=archive(id,'surface',revision);
    if(action==='publish' && existsSync(join(surface,'record.json'))){
      // A workshop sample can be promoted, but never silently replaced.
      assert.equal(digest(readFileSync(join(surface,'surface.glb'))),proof.meshes.surface,id+' 材质试样已变更，请另存新版本');
    }else{
      const files=[['surface.glb',name+' · 材质',bytes]];
      if(action==='surface'){
        for(const plate of plates){
          const match=/^([a-z0-9_-]+\.webp)=(.+)$/.exec(plate);
          assert(match && !files.some(([path])=>path===match[1]),'附图应为不重复的 文件名.webp=图名');
          files.push([match[1],match[2],get(match[1])]);
        }
      }
      save(item,'surface','材质与纹理',item.detail+' 使用分材质粗糙度与金属度、局部磨损及烘焙接触阴影。',files,revision);
    }
    if(action==='surface')continue;
    save(item,'review','整体验收','正式模型与收纳图。拖动可旋转观察，细部见转面。待制作人评审。',
      [['review.glb',name+' · 成品',bytes],['review.webp','正面、侧后、细节',review],['icon.webp','物品格预览',icon]],revision);
    mkdirSync('public/outfit/icons',{recursive:true});
    copyFileSync(join(archive(id,'review',revision),'review.glb'),'public/outfit/'+id+'.glb');
    copyFileSync(join(archive(id,'review',revision),'icon.webp'),'public/outfit/icons/'+id+'.webp');
  } else throw Error(action);
}
