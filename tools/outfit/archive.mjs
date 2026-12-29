import { readFileSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tailoring } from './arsenal/plates.mjs';

export function rows(file) {
  const [header,...rows] = readFileSync('data/'+file+'.csv','utf8').trim().split(/\r?\n/).map(line=>line.split(','));
  return rows.map(row=>Object.fromEntries(header.map((k,i)=>[k,row[i]])));
}
const barDetails = {
  crowbar_plain: '红漆磨出铁底，柄尾留旧皮缠带。',
  crowbar_good_standard: '弯头套黄铜帽，柄顶双箍。',
  crowbar_good_light: '银色单羽与藏青螺纹缠带。',
  crowbar_good_resistant: '绿锈漆与细铜丝笼包住的墨绿滤胆。',
  crowbar_fine_standard: '蓝铁上嵌灯塔盾章与三枚铜箭纹。',
  crowbar_fine_light: '冰蓝漆、双羽和加长卷带。',
  crowbar_fine_resistant: '青釉胆嵌在双铜箍里，杆身两道皮束。',
  crowbar_excellent_standard: '钴蓝珐琅上浮出浪花与月桂灯塔盾章。',
  crowbar_excellent_light: '三片青尖银羽，握柄蓝白交缠。',
  crowbar_excellent_resistant: '镂空金枝环抱青玉滤胆，孔雀绿旧漆。',
};
const legacy=new Map(rows('contaminants').map(r=>[r.id,r.display_name_tool]));
const slots={头部:'head',面部:'mask',躯干:'coat',手腕:'wrist',手部:'hand',腰部:'waist',腿部:'leg',脚部:'foot'};
export const wearable=item=>item.kind==='apparel'||item.group==='mask'||item.group==='coat';
export const animated=item=>wearable(item)||item.kind==='weapon';
export const additions = [
 ...rows('arsenal-weapon-bases').map(r=>({...r,kind:'weapon',group:'weapon'})),
 ...rows('arsenal-armor-bases').filter(r=>!r.legacy_name).map(r=>({...r,kind:'apparel',group:slots[r.slot]})),
].map(item=>({...item,detail:tailoring[item.id]??(item.shape+'。'+(item.grip??item.wear)+'。')}));
const originals = [
 ...additions,
 ...rows('apparel').map(r=>({id:r.id,name:r.name,detail:r.detail,group:r.slot})),
 ...rows('weapons').map(r=>({id:r.id,name:r.name,detail:barDetails[r.id],group:'bar'})),
 ...rows('contaminant-items').map(r=>({id:r.item_id,name:r.display_name,detail:r.icon_brief,group:'relic'})),
 ...rows('contaminant-appearances').map(r=>({id:r.appearance_id,name:r.display_name,detail:r.icon_brief,group:'sealed'})),
 ...rows('../docs/art/outfit/legacy').map(r=>({id:r.id,name:legacy.get(r.id),detail:r.detail,group:'legacy'}))
];
// Each playable edition has its own seven-stage workshop trail. The old
// physical objects and their reviews remain accessible by their original IDs.
const liveWeapons = new Set(rows('arsenal-combos').map(r => r.id));
const protection = new Map(rows('arsenal-armor-bases').map(r=>[r.id,r]));
const grades = rows('weapon-qualities');
// Describe what survives on the actual workpiece when a generic grade
// description would name a material that the design does not use.
const editionDetails = {
  baseball_bat_d4: '梣木从皮握把上方沿木纹裂开，绕过白星，在棍头重新合拢。两道红漆随木片错开，孔壁露出青黑色的木芯。',
};
export const editions = originals.filter(o=>liveWeapons.has(o.id)||protection.has(o.id)).flatMap(o=>{
  const pattern=protection.get(o.id) ?? o;
  return grades.map(({quality_rank,dye_name})=>({
    ...o, id:o.id+'_d'+quality_rank, name:pattern.name+' · '+dye_name, patternId:o.id,
    grade:Number(quality_rank), gradeName:dye_name,
    detail:editionDetails[o.id+'_d'+quality_rank] ?? o.detail+' '+dye_name+'。'+(o.kind==='weapon'
      ? ['珠斑嵌入原有表面。','母材沿受染处局部掀起，显出青黑内层。','沿原有纹理分岔，回接出贯通的开口。','多处折面与原有结构回接，孔壁从正背两面可见。']
      : ['盐蚀附着在受力处。','异质材料沿接缝钻入，骨片单侧掀起。','层片分岔，拱起后与原结构重新咬合。','异质骨片回折成孔，接替原有受力结构。'])[quality_rank-1],
  }));
});
export const subjects = [...originals, ...editions];
// The group "weapon" also includes retired and ungraded weapons.
// Batch repairs must target only the editions generated from live combos.
export const matchesEdition = (item,key) => Boolean(item.grade) &&
  (key==='dye:'+item.patternId || key==='dye:weapon' && item.kind==='weapon' && liveWeapons.has(item.patternId));
const root = 'docs/art/workshop';
export const archive = (id,stage,version='01') => join(root,'outfit-'+id+'-'+stage+'-'+version);
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const read = dir => JSON.parse(readFileSync(join(root,dir,'record.json'),'utf8'));

// Browser uploads have UUID directories and numbered files. Read their records
// exactly as the workshop does, independent of the original plate filenames.
export function drawingSources() {
  const drawings = new Map();
  for (const dir of readdirSync(root)) {
    if (!/^[a-z0-9_-]+$/i.test(dir) || !existsSync(join(root,dir,'record.json'))) continue;
    const {model,stage,date} = read(dir);
    if (!model.startsWith('outfit/') || !['concept','views'].includes(stage)) continue;
    if (!drawings.has(model)) drawings.set(model,{});
    const item = drawings.get(model);
    if (!item[stage] || date > item[stage].date) item[stage] = {dir,date};
  }
  return id => {
    const pair = drawings.get('outfit/'+id);
    if (!pair?.concept || !pair.views || pair.concept.date > pair.views.date)
      throw Error(id+' 缺少原画或与当前原画配套的三视图');
    return readDrawings(id,pair.concept.dir,pair.views.dir);
  };
}

export function readDrawings(id,concept,views) {
  const result = {};
  for (const [stage,dir] of Object.entries({concept,views})) {
    if (!/^[a-z0-9_-]+$/i.test(dir)) throw Error('工坊版本无效 '+dir);
    const record = read(dir);
    const files = record.files.map(f=>f.file).filter(f=>/^[a-z0-9_-]+\.(png|jpe?g|webp)$/i.test(f));
    if (!files.length || record.model!=='outfit/'+id || record.stage!==stage) throw Error('缺少设计稿 '+dir);
    result[stage] = {dir, files, hashes:files.map(file=>{
      const bytes = readFileSync(join(root,dir,file));
      if (!bytes.length) throw Error('设计稿为空 '+dir+'/'+file);
      return digest(bytes);
    })};
  }
  return result;
}

export function save(item,stage,caption,note,files,version='01',sourceArt,nearSource,plate,study) {
  if (!/^\d{2,}$/.test(version) || Number(version) < 1) throw Error('版本号应为 01、02 等正整数');
  const dir = archive(item.id,stage,version);
  if (existsSync(join(dir,'record.json'))) throw Error('已留档，请保留历史记录 '+dir);
  const fit = animated(item);
  const before = {views:'concept',rig:'body',animation:'rig',surface:fit?'animation':'body',review:'surface'}[stage];
  if (stage==='body' && !sourceArt) throw Error('素模必须注明原画与三视图来源');
  if(nearSource){
    // A camera-only plate is allowed to reference its unchanged upstream model.
    if(stage!=='review'||!fit||Number(nearSource.review)>=Number(version))throw Error('近景记录只适用于已归档的装备验收');
    const prior=archive(item.id,'review',nearSource.review);
    for(const f of ['review.glb','review.webp','icon.webp']){
      const next=files.find(([path])=>path===f);
      if(!next||digest(next[2])!==digest(readFileSync(join(prior,f))))throw Error('近景记录不能修改 '+f);
    }
  }
  if (before && !existsSync(join(archive(item.id,before,nearSource?.review??version), 'record.json'))) throw Error('缺少本版前序产出 '+before);
  mkdirSync(dir,{recursive:true});
  const list = files.map(([file,name,content])=>{
    writeFileSync(join(dir,file),content);
    return {file, name};
  });
  const row = {model:'outfit/'+item.id,stage,title:item.name+' · '+caption,note,files:list,sourceArt,nearSource,plate,
    brief:study?.brief, inspection:study?.inspection, artStudy:study?.artStudy, reviews:[],date:new Date().toISOString()};
  writeFileSync(join(dir,'record.json'),JSON.stringify(row,null,2)+'\n');
}
