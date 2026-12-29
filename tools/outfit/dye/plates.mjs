/**
 * Separate a hand-composed source sheet into four workshop pairs. Each row
 * has a painted three-quarter study and a separate front/profile/back drawing.
 * Never accepts a model, a contact sheet from the studio, or a runtime asset.
 * Use the original photo gutters, which are often slightly off the 1/4 grid.
 */
import { readFileSync, existsSync } from 'node:fs';
import { basename } from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { archive, digest, editions, save } from '../archive.mjs';

const [patternId, file, version='01', switches=''] = process.argv.slice(2);
const items = editions.filter(item=>item.patternId===patternId);
assert.equal(items.length,4,'请选择在用器物的四档设计图板');
assert(file && /\.png$/.test(file), '请使用美术源画板 PNG');
const input = readFileSync(file);
const {data,info:{width,height}} = await sharp(input).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
assert(width>=1000 && height>=1000,'画板尺寸不足');
const ink = (x,y) => {
  const i=3*(x+width*y);
  return data[i]<199||data[i+1]<187||data[i+2]<167;
};
function gutter(total,at,count){
  const r=Math.floor(total*.062);
  let cut=0, score=Infinity;
  for(let n=Math.round(at)-r;n<=Math.round(at)+r;n++){
    const a=count(n);
    const s=a*100+Math.abs(n-at)/r;
    if(s<score){score=s;cut=n;}
  }
  return cut;
}
const rows=[0,...[1,2,3].map(i=>gutter(height,height*i/4,y=>{
  let v=0;for(let x=0;x<width;x++)v+=Number(ink(x,y));return v;
})),height];
if(process.env.OUTFIT_ROWS) rows.splice(0,5,...JSON.parse(process.env.OUTFIT_ROWS));
assert(rows.length===5&&rows[0]===0&&rows[4]===height);
const jobs=[];
for(const [i,item] of items.entries()){
  const top=rows[i],h=rows[i+1]-top;
  const sum=x=>{let v=0;for(let y=top;y<top+h;y++)v+=Number(ink(x,y));return v;};
  const split=process.env.OUTFIT_SPLITS?JSON.parse(process.env.OUTFIT_SPLITS)[i]:gutter(width,width*.26,sum);
  const sep=[split,...[1,2].map(n=>gutter(width,split+(width-split)*n/3,sum))];
  const edges=[0,...sep,width];
  const ratio=sep.map(sum).map(v=>v/h);
  const coverage=edges.slice(1).map((right,k)=>{
    let v=0;for(let x=edges[k];x<right;x++)v+=sum(x);return v/((right-edges[k])*h);
  });
  console.log(item.id,[width,height],top,h,split,'gutter',ratio.map(x=>x.toFixed(2)).join('/'),'ink',coverage.map(x=>x.toFixed(2)).join('/'));
  assert(h>=0.17*height&&split>width*.14&&split<width*.41&&coverage.every(v=>v>.014),'核对行高与四列画稿');
  assert(ratio[0]<.05&&ratio.slice(1).every(x=>x<.19),'核对分栏，原画或三视稿可能跨列');
  for(const [stage,left,right,title] of [['concept',0,split,'造型原画'],['views',split,width,'正侧背结构']]){
    const box={left,top,width:right-left,height:h};
    const bytes=await sharp(input).extract(box).webp({quality:97,effort:5}).toBuffer();
    const source={sheet:basename(file),sha256:digest(input),size:[width,height],box};
    const detail=item.detail+' '+(stage==='concept'?'校准母型、异常生长位置和材质。':'从左至右依次为正面、侧面和背面，校准厚度、受力和让位。');
    const dir=archive(item.id,stage,version);
    assert(!existsSync(dir),'已有记录，改版请另存 '+dir);
    jobs.push(()=>save(item,stage,title,detail,[[stage+'.webp',item.name+' · '+title,bytes]],version,undefined,undefined,source));
  }
}
if(switches==='--save')for(const write of jobs)write();
