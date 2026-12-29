/** Standalone glTF light stage. No game scene, input driver or save API. */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from 'esbuild';
import sharp from 'sharp';
import { nearGroups,nearSelection,upstream,proof,accept,checkPlate } from './near.mjs';
import { digest, matchesEdition, subjects } from './archive.mjs';
const out=process.env.OUTFIT_PROOFS || join(tmpdir(),'coh-outfit-proof');
const [selection='mask',command='preview',version]=process.argv.slice(2);
const checking = command === 'check-near';
const mode = checking ? 'near' : command;
if(mode==='accept-near'){
  accept(out,selection.split(','),process.argv[4]);
  process.exit(0);
}
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const files=subjects.filter(i=>mode==='near'?nearSelection(i,selection.split(',')):selection==='all'||selection.split(',').some(key=>i.group===key||i.id===key||matchesEdition(i,key)));
if(checking&&(!files.length||!version||files.some(i=>!nearGroups.has(i.group))))throw Error('请指定近景物件和已归档的版本号');
const sources=new Map();
if(mode==='finish'&&files.some(i=>i.grade&&i.group!=='weapon'&&nearGroups.has(i.group))){
  sources.set('crowbar',upstream('crowbar').bytes);
}
if(mode==='near')for(const id of new Set(['crowbar',...files.map(i=>i.id)])){
  sources.set(id,upstream(id).bytes);
}
const js=await build({entryPoints:['tools/outfit/studio.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',define:{'import.meta.env.BASE_URL':'"/"','import.meta.env.DEV':'false','import.meta.env.PROD':'true'}});
const server=createServer((req,res)=>{
  const path=req.url;
  if(path==='/'){res.setHeader('content-type','text/html');return res.end('<body style="margin:0"><script type="module" src="/studio.js"></script>');}
  if(path==='/studio.js'){res.setHeader('content-type','application/javascript');return res.end(js.outputFiles[0].contents);}
  if(path==='/crystal/arms.glb'||path==='/crystal/lantern.glb')return res.end(readFileSync('public'+path));
  const candidate=/^\/outfit\/([a-z0-9_]+)\.glb$/.exec(path);
  if(candidate&&sources.has(candidate[1]))return res.end(sources.get(candidate[1]));
  const camera=/^\/([a-z0-9_]+)\/surface\.glb$/.exec(path);
  if(camera&&sources.has(camera[1]))return res.end(sources.get(camera[1]));
  if(candidate&&files.some(item=>item.id===candidate[1]))return res.end(readFileSync(join(out,candidate[1],'surface.glb')));
  if(path==='/keeper.glb')return res.end(readFileSync('public/haven/keeper-v3.glb'));
  if(/^\/[a-z0-9_]+\/(body|rig|animation|surface)\.glb$/.test(path)&&existsSync(join(out,path)))return res.end(readFileSync(join(out,path)));
  res.writeHead(404).end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_BIN,
    channel: (checking || files.some(i=>i.grade && i.kind==='weapon')) && !process.env.CHROME_BIN ? 'chrome' : undefined,
    args: ['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-timer-throttling'],
  });
  const page=await browser.newPage();
  page.on('pageerror',err=>console.error(err.message));
  page.on('console',m=>{if(m.type()==='error' && !m.text().includes('404'))console.error(m.text().slice(0,210));});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>!!window.renderProof,null,{timeout:30000});
  const pages=[];
  let exact = 0;
  const parse=data=>Buffer.from(data.split(',')[1],'base64');
  for (const item of files) {
    const {id,group}=item;
    const images=await page.evaluate(args=>window.renderProof(...args),[id,group,mode,item.patternId??id]);
    const dir=join(out,id);
    const store=(name,data)=>writeFileSync(join(dir,name),data);
    if(mode==='near'){
      const image=await sharp(parse(images.firstPerson)).webp({quality:94}).toBuffer();
      if(checking) {
        if (await checkPlate(id, version, image, process.argv.includes('--exact'))) exact++;
        continue;
      }
      proof(dir,item,image);
      // Optional lossless comparison before WebP compression. Like every proof
      // this stays in the working folder and is never a published game asset.
      if (process.env.OUTFIT_CAPTURE_RAW === id) store('first-person.png', parse(images.firstPerson));
      pages.push(await sharp(parse(images.firstPerson)).resize(400,400,{fit:'contain',background:'#13272c'}).png().toBuffer());
      console.log(id);
      continue;
    }
    if(mode==='finish'){
      store('review.webp',await sharp(parse(images.review)).webp({quality:94}).toBuffer());
      store('icon.webp',await sharp(parse(images.icon)).trim({threshold:4}).resize(180,180,{fit:'contain',background:'#00000000'}).webp({quality:96}).toBuffer());
      if(images.worn)store('worn.webp',await sharp(parse(images.worn)).webp({quality:93}).toBuffer());
      if(images.firstPerson)store('first-person.webp',await sharp(parse(images.firstPerson)).webp({quality:94}).toBuffer());
      const study=JSON.parse(readFileSync(join(dir,'study.json'),'utf8'));
      store('finish.json', JSON.stringify(study.meshes));
      if(study.brief){
        const files=['review.webp','icon.webp','worn.webp','first-person.webp'];
        const hashes=Object.fromEntries(files.map(f=>[f,digest(readFileSync(join(dir,f)))]));
        store('captures.json',JSON.stringify({meshes:study.meshes,hashes}));
      }
    }
    const pic=await sharp(parse(images.proof)).resize(400,400).png().toBuffer();
    store('proof.png',pic);
    if(mode==='body')store('body-proof.png',pic);
    pages.push(pic);
    console.log(id);
  }
  if(checking) {
    console.log('工坊第一人称复拍通过 · 第', version, '版 ·', exact, '张逐字节一致，另', files.length - exact, '张在像素容差内');
  } else {
    const cols = Math.min(4, pages.length), rows = Math.ceil(pages.length / cols);
    await sharp({ create: { width: 400 * cols, height: 400 * rows, channels: 3, background: '#192731' } })
      .composite(pages.map((input, k) => ({ input, top: Math.floor(k / cols) * 400, left: (k % cols) * 400 })))
      .png()
      .toFile(join(out, selection + '-' + mode + '.png'));
  }
}finally{
  await browser?.close();
  server.close();
}
