// Cut each artist's four-view plate into the first two workshop stages.
// Manual gutters follow the original drawings. Never regenerate concept art from a mesh.
import sharp from 'sharp';
import { save, subjects } from './archive.mjs';
const [key,source] = process.argv.slice(2);
const cuts = {
  masks: [0,315,[0,295,600,907,1246]],
  coats: [4,313,[0,330,663,991,1330]],
  bars1: [8,393,[33,224,406,578,768,957]],
  bars2: [13,393,[33,224,406,578,768,957]],
  relics0: [18,278,[0,229,505,755,1026,1210,1536]],
};
const [offset,gutter,lines] = cuts[key];
const {width,height}=await sharp(source).metadata();
if (height<lines.at(-1) || width < 3*gutter) throw Error('画板尺寸变化');
for (let i=0;i<lines.length-1;i++) {
  const item=subjects[offset+i];
  for(const [stage,left,right,caption] of [['concept',0,gutter,'造型原画'],['views',gutter,width,'正侧背结构']]) {
    const box={left, width:right-left, top:lines[i]+1, height:lines[i+1]-lines[i]-2};
    const image=await sharp(source).extract(box).webp({quality:96,effort:5}).toBuffer();
    const note=item.detail+' · '+(stage==='concept'?'看材质、重心与局部识别点。':'从左至右为正面、侧面和背面，依此确定厚度及背部结构。');
    save(item,stage,caption,note,[[stage+'.webp',item.name+' · '+caption,image]]);
  }
}
console.log(key,lines.length-1);
