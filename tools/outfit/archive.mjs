import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function rows(file) {
  const [header,...rows] = readFileSync('data/'+file+'.csv','utf8').trim().split(/\r?\n/).map(line=>line.split(','));
  return rows.map(row=>Object.fromEntries(header.map((k,i)=>[k,row[i]])));
}
const barDetails = [
  '红漆磨出铁底，柄尾留旧皮缠带。','弯头套黄铜帽，柄顶双箍。','银色单羽与藏青螺纹缠带。','绿锈漆与细铜丝笼包住的墨绿滤胆。',
  '蓝铁上嵌灯塔盾章与三枚铜箭纹。','冰蓝漆、双羽和加长卷带。','青釉胆嵌在双铜箍里，杆身两道皮束。',
  '钴蓝珐琅上浮出浪花与月桂灯塔盾章。','三片青尖银羽，握柄蓝白交缠。','镂空金枝环抱青玉滤胆，孔雀绿旧漆。'
];
const legacy=new Map(rows('contaminants').map(r=>[r.id,r.display_name_tool]));
export const subjects = [
 ...rows('apparel').map(r=>({id:r.id,name:r.name,detail:r.detail,group:r.slot})),
 ...rows('weapons').map((r,i)=>({id:r.id,name:r.name,detail:barDetails[i],group:'bar'})),
 ...rows('contaminant-items').map(r=>({id:r.item_id,name:r.display_name,detail:r.icon_brief,group:'relic'})),
 ...rows('contaminant-appearances').map(r=>({id:r.appearance_id,name:r.display_name,detail:r.icon_brief,group:'sealed'})),
 ...rows('../docs/art/outfit/legacy').map(r=>({id:r.id,name:legacy.get(r.id),detail:r.detail,group:'legacy'}))
];
export const archive = (id,stage,version='01') => join('docs/art/workshop','outfit-'+id+'-'+stage+'-'+version);
export function save(item,stage,caption,note,files,version='01') {
  const dir = archive(item.id,stage,version);
  if (existsSync(join(dir,'record.json'))) throw Error('已留档，请保留历史记录 '+dir);
  const before = {views:'concept',body:'views',rig:'body',animation:'rig',surface:'body',review:'surface'}[stage];
  if (before && !existsSync(join(archive(item.id,before), 'record.json'))) throw Error('缺少前序产出 '+before);
  mkdirSync(dir,{recursive:true});
  const list = files.map(([file,name,content])=>{
    writeFileSync(join(dir,file),content);
    return {file, name};
  });
  const row = {model:'outfit/'+item.id,stage,title:item.name+' · '+caption,note,files:list,reviews:[],date:new Date().toISOString()};
  writeFileSync(join(dir,'record.json'),JSON.stringify(row,null,2)+'\n');
}
