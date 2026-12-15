/** Standalone glTF light stage. No game scene, input driver or save API. */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from 'esbuild';
import sharp from 'sharp';
import { subjects } from './archive.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const out=process.env.OUTFIT_PROOFS || join(tmpdir(),'coh-outfit-proof');
const [selection='mask',mode='preview']=process.argv.slice(2);
const files=subjects.filter(i=>selection==='all'||selection.split(',').some(key=>i.group===key||i.id===key));
const js=await build({entryPoints:['tools/outfit/studio.ts'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
const server=createServer((req,res)=>{
  const path=req.url;
  if(path==='/'){res.setHeader('content-type','text/html');return res.end('<body style="margin:0"><script type="module" src="/studio.js"></script>');}
  if(path==='/studio.js'){res.setHeader('content-type','application/javascript');return res.end(js.outputFiles[0].contents);}
  if(path==='/keeper.glb')return res.end(readFileSync('public/haven/keeper-v3.glb'));
  if(/^\/[a-z0-9_]+\/(body|rig|animation|surface)\.glb$/.test(path)&&existsSync(join(out,path)))return res.end(readFileSync(join(out,path)));
  res.writeHead(404).end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-timer-throttling']});
try {
  const page=await browser.newPage();
  page.on('pageerror',err=>console.error(err.message));
  page.on('console',m=>{if(m.type()==='error' && !m.text().includes('404'))console.error(m.text().slice(0,210));});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>!!window.renderProof,null,{timeout:30000});
  const pages=[];
  const parse=data=>Buffer.from(data.split(',')[1],'base64');
  for (const item of files) {
    const {id,group}=item;
    const images=await page.evaluate(args=>window.renderProof(...args),[id,group,mode]);
    const dir=join(out,id);
    const store=(name,data)=>writeFileSync(join(dir,name),data);
    if(mode==='finish'){
      store('review.webp',await sharp(parse(images.review)).webp({quality:94}).toBuffer());
      store('icon.webp',await sharp(parse(images.icon)).trim({threshold:4}).resize(180,180,{fit:'contain',background:'#00000000'}).webp({quality:96}).toBuffer());
      if(images.worn)store('worn.webp',await sharp(parse(images.worn)).webp({quality:93}).toBuffer());
      store('finish.json', JSON.stringify(JSON.parse(readFileSync(join(dir,'study.json'),'utf8')).meshes));
    }
    const pic=await sharp(parse(images.proof)).resize(400,400).png().toBuffer();
    store('proof.png',pic);
    pages.push(pic);
    console.log(id);
  }
  const cols=Math.min(4,pages.length),rows=Math.ceil(pages.length/cols);
  await sharp({create:{width:400*cols,height:400*rows,channels:3,background:'#192731'}})
    .composite(pages.map((input,k)=>({input,top:Math.floor(k/cols)*400,left:(k%cols)*400}))).png()
    .toFile(join(out,selection+'-'+mode+'.png'));
}finally{
  await browser.close();
  server.close();
}
