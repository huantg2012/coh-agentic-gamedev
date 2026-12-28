import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(existsSync(chrome)?chrome:undefined)});
const errors=[];
try{
  const page=await browser.newPage({offline:true});
  page.on('pageerror',err=>{console.error(err);errors.push(err.message);});
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  page.setDefaultTimeout(3500);
  const path=pathToFileURL(resolve('docs/game-state/knowledge/COH-F054.html')).href;
  const click=sel=>page.locator(sel).first().click();
  const check=async tag=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tag+' 超出窗口');
    if(process.env.GUIDE_SHOTS) await page.screenshot({path:resolve(process.env.GUIDE_SHOTS,tag+'.png')});
  };
  await page.goto(pathToFileURL(resolve('docs/game-state/atlas.html')).href+'#COH-F054');
  await click('header a[href="knowledge/COH-F054.html"]');
  await page.waitForURL(path);
  await page.waitForSelector('.price');
  for(const width of [1280,375]){
    await page.setViewportSize({width,height:850});
    await page.goto(path+'#choice');
    await click('[data-choice="1"]');
    assert.match(await page.innerText('.price'),/归返机会/);
    await check(width+'-choice');
    await click('[data-choice="3"]');
    assert.match(await page.innerText('.price'),/冲击/);
    await click('a[href="#journey/4"]');
    await click('.thumbs button:nth-child(2)');
    await click('.photo');
    await page.waitForSelector('dialog[open]');
    await page.keyboard.press('Escape');
    await check(width+'-journey');
    await click('main details summary');
    await page.waitForSelector('main details[open] table');
    await click('a[href="#rules/ASSIM-06"]');
    await page.waitForSelector('main .refs a[href*="healing-readout"]');
    await click('[data-feature]');
    await page.waitForSelector('#relation article');
    await click('a[href="#rules"]');
    await page.waitForSelector('[data-rule="ASSIM-01"]');
    await page.fill('input[type=search]','getDestination');
    assert.ok(await page.locator('[data-rule]:visible').count()>0);
    await check(width+'-rules');
    await click('a[href="#proof"]');
    await click('[data-grade=low]');
    assert.equal(await page.locator('.stat').count(),3);
    await check(width+'-proof');
    await click('a[href="#diff"]');
    await page.waitForSelector('main h2:has-text("生成时工作区")');
    await check(width+'-diff');
    await click('a[href="#sim"]');
    const f=page.frameLocator('iframe');
    await f.locator('#worlds button').nth(1).click();
    await f.locator('#worlds button[aria-pressed=true]').waitFor();
    await check(width+'-sim');
    await page.goto('about:blank');
  }
  assert.deepEqual(errors,[]);
  console.log('离线导览通过，含桌面和窄屏、选择成本、步骤、放大、双向查找、实测、版本与试算。');
}finally{await browser.close();}
