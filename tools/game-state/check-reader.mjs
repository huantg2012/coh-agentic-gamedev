// Exercise the checked-in reader under file:// with the network disabled.
// This never starts the game and uses a disposable browser profile.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(existsSync(chrome)?chrome:undefined)});
const errors=[];
const path=name=>pathToFileURL(resolve('docs/game-state/'+name+'.html')).href;
const map=path('atlas'), id='COH-F054';
try{
  const page=await browser.newPage({offline:true});
  page.on('pageerror',err=>{console.error(err);errors.push(err.message);});
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  page.setDefaultTimeout(4500);
  const click=sel=>page.locator(sel).first().click();
  const nav=key=>click('#map-nav [href="#'+key+'"]');
  const topic=key=>click('#manual nav [href="#'+id+'/'+key+'"]');
  const check=async tag=>{
    assert.equal(page.url().split('#')[0],map);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tag+' 超出窗口');
    if(process.env.GUIDE_SHOTS) await page.screenshot({path:resolve(process.env.GUIDE_SHOTS,tag+'.png')});
  };
  await page.goto(path('knowledge/'+id)+'#journey/4');
  await page.waitForURL(map+'#'+id+'/journey/4');
  await page.waitForSelector('.photo');
  const counts=await page.evaluate(id=>{
    const {features,guides,health,evidence}=JSON.parse(document.querySelector('#atlas-data').textContent);
    const guide=guides.find(g=>g.id===id);
    const owner=path=>evidence.findLast(e=>guide.evidence.some(record=>record.id===e.id)&&e.sources.some(s=>s.path===path)).id;
    return {systems:features.length,guides:guides.map(g=>g.id),assigned:health.groups[0].paths.length,
      photo:owner(guide.journey[4].photos[0]),sample:owner(guide.comparison)};
  },id);
  assert.ok(counts.guides.includes(id));
  {
    const width=1440;
    await page.setViewportSize({width,height:960});
    await page.goto(map+'#overview');
    await page.waitForSelector('.overview-cover');
    await check(width+'-overview');
    await click('[data-stage="2"]');
    await click('#loop-step [href="#'+id+'"]');
    await page.waitForSelector('.price');
    assert.equal(await page.locator('iframe:visible').count(),0);
    const costs=[/不消耗/,/归返机会/,/冲击/];
    assert.equal(await page.locator('[data-choice]').count(),costs.length);
    for(const [n,expected] of costs.entries()){
      await click('[data-choice="'+n+'"]');
      assert.match(await page.innerText('.price'),expected);
      if(n===2)await check(width+'-choice');
    }
    await click('#manual a[href="#'+id+'/journey/4"]');
    assert.ok((await page.innerText('#manual figcaption')).includes(counts.photo));
    await click('.thumbs button:nth-child(2)');
    await page.waitForSelector('.thumbs button:nth-child(2)[aria-pressed=true]');
    await click('.photo');
    await page.waitForSelector('dialog[open]');
    await page.keyboard.press('Escape');
    await check(width+'-journey');
    await click('#manual details summary');
    await page.waitForSelector('#manual details[open] table');
    await click('#manual a[href="#'+id+'/rules/ASSIM-06"]');
    await page.waitForSelector('#manual .refs a[href*="healing-readout"]');
    await click('#manual [data-feature]');
    await page.waitForSelector('.record');
    await click('.record-link');
    await page.waitForSelector('#manual [data-rule="ASSIM-06"]');
    await topic('rules');
    await page.waitForSelector('[data-rule="ASSIM-01"]');
    await page.fill('#manual input[type=search]','getDestination');
    assert.ok(await page.locator('[data-rule]:visible').count()>0);
    await check(width+'-rules');
    await topic('proof');
    await click('[data-grade=low]');
    assert.equal(await page.locator('.stat').count(),3);
    assert.ok((await page.locator('#manual .note').filter({hasText:'地图种子'}).innerText()).includes(counts.sample));
    await check(width+'-proof');
    await click('#manual a[href="#'+id+'/evidence/'+counts.sample+'"]');
    await page.waitForSelector('.evidence-body');
    await page.goBack();
    await page.waitForSelector('.stat');
    await topic('diff');
    await page.waitForSelector('#manual h2:has-text("生成时工作区")');
    await check(width+'-diff');
    await topic('sim');
    const f=page.frameLocator('iframe');
    await f.locator('#worlds button').nth(1).click();
    await f.locator('#worlds button[aria-pressed=true]').waitFor();
    await check(width+'-sim');
    await click('.record-link');
    await page.waitForSelector('.record');
    await click('[href="#'+id+'/code"]');
    await page.fill('#surface .local-search','assimilation-system.ts');
    assert.ok(await page.locator('#files a:visible').count());
    await click('[href="#'+id+'/tests"]');
    await page.waitForSelector('#files a[href*="assimilation-contracts"]');
    await click('[href="#'+id+'/relations"]');
    await page.waitForSelector('.flow [data-related="COH-F003"]');
    await check(width+'-relations');
    await click('.flow [data-related="COH-F003"]');
    await page.waitForSelector('.flow [data-related="'+id+'"]');
    await nav('systems');
    await page.waitForSelector('#search');
    await page.selectOption('#domain-filter','progression');
    await page.selectOption('#delivery-filter','production');
    for(const term of ['ASSIM-06','healingReadout',id]){
      await page.fill('#search',term);
      assert.equal(await page.locator('#feature-list a:visible').count(),1);
    }
    await page.fill('#search','no-such-feature');
    await page.waitForSelector('#empty-list');
    await click('#filters button[type=reset]');
    await page.waitForFunction(total=>document.querySelectorAll('#feature-list a:not([hidden])').length===total,counts.systems);
    await page.fill('#search','healingReadout');
    await check(width+'-systems');
    await click('#feature-list [data-feature="'+id+'"]');
    await page.waitForSelector('.price');
    await page.goBack();
    await page.waitForSelector('#search');
    assert.equal(await page.inputValue('#search'),'healingReadout');
    await page.goForward();
    await page.waitForSelector('.price');
    await nav('status');
    await page.waitForSelector('.metrics');
    await check(width+'-status');
    await click('summary:has-text("旧清单")');
    await page.waitForSelector('details[open] .file-list a');
    assert.equal(await page.locator('details[open] .file-list a:visible').count(),counts.assigned);
    await page.goto('about:blank');
  }
  assert.deepEqual(errors,[]);
  console.log('离线地图通过。已验桌面端、旧书签、搜索与历史、同化选择和消耗、图证、规则、试算、关系和归属。');
}finally{await browser.close();}
