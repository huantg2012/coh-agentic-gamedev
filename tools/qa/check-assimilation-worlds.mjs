// node tools/qa/check-assimilation-worlds.mjs [--screenshots EXISTING_DIRECTORY]
// The arithmetic check runs without a browser. Optional UI checks only open the
// local HTML in an offline temporary browser profile, never the game or saves.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { register } from 'tsx/esm/api';
import { buildAssimilationModel } from '../game-state/assimilation-model.mjs';

const unregister = register();
const { primaryCandidates, resolvePrimaryAssimilation, getPrimaryModulators, healingAfter } =
  await import('../../src/systems/assimilation-system.ts');
const { forecastPrimarySight, forecastPrimaryPatrolSight } = await import('../../src/systems/rift-sight.ts');
const { projectSources, previewPrimary } = await import('../../src/managers/assimilation-progress.ts');
const { round2 } = await import('../../src/systems/arsenal/events.ts');
const { riftMetres } = await import('../../src/config/rift-distance.ts');
const { R100_NATIVE_WORLDS } = await import('../../src/generated/r100-native-worlds.ts');
unregister();

const url = new URL('../../docs/design-notes/assimilation-worlds.html',import.meta.url);
const page = readFileSync(url,'utf8');
const built = await buildAssimilationModel();
assert.deepEqual(built.stale,[],'正式运行时与同化试算页使用的 CSV 不一致');
assert.ok(page===built.html,'离线试算页过期，请运行 node tools/game-state/assimilation-model.mjs');
assert.doesNotMatch(page, /<(?:script|img|link)\b[^>]*(?:src|href)\s*=|localStorage|sessionStorage|fetch\(/i);
const rules = page.match(/<script id="rules">([\s\S]*?)<\/script>/);
assert.ok(rules, '试算页缺少规则');
const { ids, names, rule, labels, grades, sum, candidates, preview, confirmBody, measure, choices } =
  runInNewContext(rules[1]+'\nassimilationModel');
const approx = (a,b) => { if (!(Math.abs(a-b)<1e-9)) assert.fail(a+' ≠ '+b); };
function csv(file) {
  const [header,...lines] = readFileSync(new URL('../../data/'+file+'.csv', import.meta.url),'utf8').trim().split(/\r?\n/);
  const keys = header.split(',');
  return lines.map(line => {
    const fields = line.split(',');
    assert.equal(fields.length,keys.length,file);
    return Object.fromEntries(keys.map((k,i)=>[k,fields[i]]));
  });
}
const data = Object.fromEntries(csv('assimilation').map(row=>[row.key,Number(row.value)]));
for (const [key,value] of Object.entries(rule)) assert.equal(value,data[key],key);
assert.equal(ids.join('|'),csv('rift-world-selection')[0].departure_world);
ids.forEach((id,i)=>assert.equal(names[i],R100_NATIVE_WORLDS.find(world=>world.id===id).label));
const gradeIds = Object.keys(grades);
assert.deepEqual(gradeIds, ['low','medium','severe']);
for (const grade of gradeIds) {
  const { label } = csv('rift-expedition-grades').find(row=>row.grade_id===grade);
  assert.equal(labels[grade],label);
  const { sight,damage } = csv('rift-field-pressure').find(row=>row.grade===grade);
  const { fieldSightPercent } = csv('rift-field-encounters').find(row=>row.grade===grade);
  assert.deepEqual({...grades[grade]}, {sight:+sight,damage:+damage,fieldSightPercent:+fieldSightPercent});
}
function sources(a) {
  const worlds = {};
  for (let i=0;i<3;i++) if (a[i]) worlds[ids[i]]=a[i];
  return {version:1,worlds,unattributed:0};
}
let cases = 0, compositions = 0;
function check(a,allGrades=false) {
  const spectrum = sources(a), winners = primaryCandidates(spectrum);
  assert.equal(candidates(a).map(i=>ids[i]).join(), winners.join());
  compositions++;
  for (const winner of winners.length ? winners : [null]) {
    const primary = winner===null ? null : ids.indexOf(winner);
    for (let w=0;w<3;w++) {
      const effect = resolvePrimaryAssimilation(spectrum,winner,ids[w]);
      const indexes = allGrades ? [0,1,2] : [(compositions+w)%3];
      for (const index of indexes) {
        const grade=gradeIds[index], pollution=allGrades ? [100,15,0][index] : (compositions*7+w)%101;
        const result = measure(a,primary,w,grade,pollution);
        for (const key of ['relation','points','friendly','lethal']) assert.equal(result[key],effect[key]);
        approx(result.sight,riftMetres(forecastPrimarySight(grade,pollution,effect)));
        approx(result.patrol,riftMetres(forecastPrimaryPatrolSight(grade,effect)));
        approx(result.perception,effect.perceptionFactor);
        approx(result.speed,effect.speedFactor);
        approx(result.speedWithPollution,getPrimaryModulators(pollution,effect).speedMult);
        approx(result.pollutionFactor,effect.pollutionFactor);
        approx(result.damageFactor,effect.damageFactor);
        approx(result.hit,effect.friendly ? 0 : round2(grades[grade].damage*effect.damageFactor));
        cases++;
      }
    }
  }
}
// All integer compositions, every possible winner of an equal-high tie, all three destinations.
for (let a=0;a<=100;a++) for (let b=0;b<=100-a;b++) for (let c=0;c<=100-a-b;c++) check([a,b,c]);
assert.equal(compositions,176851);
for (const a of [[0,0,0],[89.999,10,0],[90,10,0],[0,100,0],[30,30,30],[.4,12.5,7.5],
  [33.2,33.200000001,31],[33.2,33.20001,31],[0,0,99.99]]) check(a,true);
console.log('通过', cases, '组主源与目的地对照，距离、移速、污染、伤害和极值与正式算法一致。');

let draws = 0;
const draw = () => { draws++; return 4 / 0x100000000; };
const initial = confirmBody(null,[45,30,0],draw);
const pending = preview(initial,[45,45,0]);
assert.equal(pending.pending,true);
assert.equal(pending.primary,null);
assert.equal(draws,0);
const tie = confirmBody(initial,pending.a,draw);
assert.equal(tie.primary,1);
assert.equal(draws,1);
for (const a of [[45,45,0],[37.5,37.5,0],[30,30,1]]) {
  assert.equal(preview(tie,a).primary,1);
  assert.equal(confirmBody(tie,a,draw).primary,1);
}
assert.equal(draws,1);
const triple = confirmBody(tie,[30,30,30],draw);
assert.equal(triple.primary,2);
assert.equal(draws,2);
assert.equal(confirmBody(triple,[0,0,0],draw).primary,null);
assert.equal(draws,2);
for (const [body,trip,broken,expected] of [
  [[0,0,0],'none',false,''],
  [[6,0,0],'first',false,'deepen,broad'],
  [[0,10,0],'one',false,'target1,broad'],
  [[10,20,0],'two',true,'deepen'],
  [[50,50,0],'two',false,'target0,target1,broad'],
  [[100,0,0],'none',true,''],
]) assert.equal(choices(body,0,trip,broken).map(x=>x.id).join(),expected);
for (const a of [[0,0,0],[1.92,0,0],[23.1,23.1,5],[24,21,0],[21,21,21],[90,6,0],[99.9,0,0],[60,30,10]]) {
  const current=confirmBody(null,a,()=>.75), before=sum(a);
  for (const trip of ['one','two','none','first']) for (const source of [0,1,2]) {
    for (const action of choices(a,source,trip,false)) {
      const { id, target }=action;
      const amount = id==='broad' ? healingAfter(before) : id==='deepen' ? Math.min(100,before+data.deepen_points)
        : before-Math.min(a[target],trip==='one'?data.directed_heal_points:data.directed_deep_heal_points);
      approx(sum(action.a),amount);
      const old = sources(a);
      const next = projectSources(old,before,amount,ids[target]);
      action.a.forEach((n,i)=>approx(n,next.worlds[ids[i]]??0));
      const projection=previewPrimary(old,ids[current.primary]??null,next);
      const shown=preview(current,action.a);
      assert.equal(ids[shown.primary]??null,projection.primary);
      assert.equal(shown.group.map(i=>ids[i]).join(),projection.candidates.join());
    }
  }
}
console.log('通过并列确认、重复预览、容量上限、首次豁免、净化器失修、深化和两种疗愈的对照。');

const option = process.argv.indexOf('--screenshots');
if (option>=0) {
  const output=process.argv[option+1];
  assert.ok(output,'请指定已有截图目录');
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROME_PATH});
  try {
    const tab=await browser.newPage({offline:true,viewport:{width:1280,height:980}});
    const errors=[];
    tab.on('pageerror',error=>errors.push(error.message));
    tab.on('request',r=>{if(r.url()!==url.href)errors.push(r.url());});
    await tab.addInitScript(()=>{window.draws=0;Math.random=()=>{window.draws++;return 6 / 0x100000000;};});
    await tab.goto(url.href);
    const shot = name=>tab.screenshot({path:join(output,'assimilation-worlds-'+name+'.png'),fullPage:true});
    const text = selector=>tab.locator(selector).innerText();
    const rolls = ()=>tab.evaluate(()=>window.draws);
    const fit = async width=>{
      await tab.setViewportSize({width,height:width<700?844:980});
      assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'溢出页面 '+width);
    };
    const high=Math.max(rule.primary_friendly_threshold,rule.foreign_lethal_threshold);
    const initial=measure([high,0,0],0,1,'medium',15);
    assert.ok((await text('#primary')).includes(names[0]+' '+high));
    assert.ok((await text('#values')).includes(String(initial.hit)));
    assert.deepEqual(await tab.locator('#grade option').allTextContents(),Object.values(labels));
    assert.match(await text('#worlds'),/友好/);
    assert.match(await text('#worlds'),/致命/);
    assert.match(await text('#cost'),/一次冲击.*薪柴 0.*供奉.*归返机会失效/);
    await tab.selectOption('#trip','none');
    assert.doesNotMatch(await text('#cost'),/机会失效/);
    await tab.selectOption('#trip','two');
    await shot('desktop');
    await fit(390);
    await shot('mobile');
    await tab.locator('#examples button').nth(2).click();
    assert.match(await text('#primary'),/并列待定/);
    assert.equal(await rolls(),0);
    assert(await tab.locator('#apply').isDisabled());
    await tab.locator('#worlds button').first().click();
    await tab.selectOption('#grade','severe');
    await tab.fill('#pollution','100');
    assert.equal(await rolls(),0);
    await tab.click('#confirm');
    assert.equal(await rolls(),1);
    assert.ok((await text('#primary')).includes(names[1]+' 30'));
    for (let i=0;i<3;i++) {
      await tab.locator('#worlds button').nth(i).click();
      await tab.fill('#value'+i,'31');
    }
    await tab.click('#confirm');
    assert.equal(await rolls(),1);
    assert.ok((await text('#primary')).includes(names[1]+' 31'));
    await tab.locator('#examples button').nth(1).click();
    await tab.fill('#value0',String(21+rule.directed_heal_points));
    if (await tab.locator('#confirm').isEnabled()) await tab.click('#confirm');
    await tab.selectOption('#trip','one');
    await tab.selectOption('#action','target0');
    assert.match(await text('#cost'),/归返机会 1 次.*薪柴 0.*无额外冲击/);
    assert.match(await text('#columns'),/若为同源/);
    assert.match(await text('#columns'),/若为异源/);
    assert.equal(await rolls(),1);
    for (const width of [320,375,660,661,965,966,1280]) await fit(width);
    await shot('tie');
    await tab.click('#apply');
    assert.equal(await rolls(),2);
    assert.ok((await text('#primary')).includes(names[1]+' 21'));
    await tab.locator('#worlds button').last().click();
    await tab.click('#apply');
    assert.equal(await rolls(),2);
    await tab.locator('#examples button').first().click();
    assert.match(await text('#cost'),/归返机会 1 次.*薪柴 0.*无额外冲击/);
    assert.deepEqual(await tab.locator('#action option').evaluateAll(o=>o.map(item=>item.value)),['deepen','broad']);
    await tab.click('#apply');
    const deepened=choices([rule.first_contact_points,0,0],0,'first',false).find(a=>a.id==='deepen');
    assert.ok((await text('#primary')).includes(names[0]+' '+Number(deepened.a[0].toFixed(2))));
    assert.deepEqual(errors,[]);
    console.log('通过离线页面确认、预览、切图、模拟和窄屏检查。截图已写入',output);
  } finally { await browser.close(); }
}
