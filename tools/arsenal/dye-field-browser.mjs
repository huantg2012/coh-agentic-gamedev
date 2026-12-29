import assert from 'node:assert/strict';
import { depart } from './field-browser.mjs';

/** Inject deterministic item transactions after the real entry, independently
 * of the procedural map. The regular extract and run scenarios cover actual
 * kills, checkpoint admission, failure, reloading and return settlement. */
export async function checkDyeField(api) {
  const { page,ev,loc,shot,wait }=api;
  page.setDefaultNavigationTimeout(90000);
  const {verify}=await depart(api,undefined,[],[],['crowbar']);
  await verify();
  await ev(async ()=>{
    // Freeze movement so the same spot stays in reach during a slow capture.
    window.__game.loop.sleep();
    if(st.hasFrameTransaction()) r.frameCommit.finish(r.arsenal.state.clock);
    const {audioManager}=await m('managers/audio-manager');
    const {catalog,makeGear,rollGear}=await m('systems/arsenal/catalog');
    const ui=await m('ui/dom/panel-styles');
    const {drawGear}=await m('systems/arsenal/loot');
    const sounds=[];
    const play=audioManager.playSFX.bind(audioManager);
    audioManager.playSFX=(id,opts)=>{
      if(id.startsWith('sfx-gear-reveal-'))sounds.push([id,opts.priority,opts.volume]);
      return play(id,opts);
    };
    const getPosition=()=>({...r.player.getPosition()});
    const clear=()=>['field-loot','gear-ground'].forEach(c=>ui.clearToastInline(c));
    const put=(key,rank,point=getPosition())=>{
      const item=rank==='first'?drawGear(st.getRun(),key,'contested','weapon',105,true):
        makeGear(catalog.crowbar,key,rollGear(catalog.crowbar,rank,833));
      const result=st.revealBatch(key,[item],point);
      if(!result.ok)throw Error('投放失败 '+JSON.stringify(result));
      return st.getItem(item.id).location.kind;
    };
    // This tab owns a disposable memory store. Synthetic nodes must never
    // be offered to checkpoint recovery or affect subsequent scenarios.
    st.setPersistence(null);
    window.probe={sounds,clear,put,getPosition};
    clear();
  });
  const note='.toast-inline[data-channel="field-loot"]';
  const ground='.toast-inline[data-channel="gear-ground"]';
  const state=()=>ev(()=>probe.sounds);
  const mark=(selector,rank)=>selector+' .gear-mark[data-rank="'+rank+'"] path';
  const animation=selector=>loc(selector).evaluate(p=>[getComputedStyle(p).animationName,getComputedStyle(p).animationDuration]);
  const capture=async name=>{
    const safe=await ev(()=>{
      const r=document.querySelector('#dom-ui-root').getBoundingClientRect(),unit=r.width/960;
      return [...document.querySelectorAll('.toast-inline:is([data-channel=gear-ground],[data-channel=field-loot])')].every(n=>{
        const b=n.getBoundingClientRect();
        return b.left>=r.left+unit*366&&b.right<=r.left+unit*826&&n.scrollWidth<=n.clientWidth+1;
      });
    });
    assert(safe,'揭晓提示阻挡战况或方位 '+name);
    await shot('dye-'+name,110,'#dom-ui-root');
  };
  assert.equal(await ev(()=>probe.put('first','first')),'carried');
  await wait(note,1200);
  assert.match(await loc(note).innerText(),/侵染.*撬棍.*已收好.*22–28 → 29–35.*60 → 75/s);
  assert.deepEqual(await animation(mark(note,2)),['none','0s']);
  await capture('first');
  assert.equal(await ev(()=>{probe.clear();return probe.put('third',2);}),'carried');
  assert.deepEqual(await animation(mark(note,3)),['gear-tighten','0.3s']);
  await capture('third');
  const concealed=await ev(()=>{
    probe.clear();
    st.configure({capacity:st.getCarryWeight()});
    const p=probe.getPosition();
    const where=probe.put('behind',3,{x:p.x+6400,y:p.y+6400});
    st.noticeGroundGear(r.groundGearVisible);
    return [where,st.getRun().belongings?.some(x=>x.id==='behind')??false,probe.sounds.length];
  });
  assert.deepEqual(concealed,['ground',false,2]);
  assert.equal(await page.locator(ground).count(),0);
  assert.equal(await ev(()=>{
    const where=probe.put('full',3);
    st.noticeGroundGear(r.groundGearVisible);
    return where;
  }),'ground');
  await wait(ground);
  assert.match(await loc(ground).innerText(),/尽染.*留在脚边.*按 B 整理.*腾出 3\.0/s);
  assert.deepEqual(await animation(mark(ground,4)),['gear-fold','0.3s']);
  await capture('full');
  assert.equal(await ev(()=>st.take(['full'],()=>true).error),'overweight');
  // B opens the bag even if Tab is bound to target switching. Reading either
  // column must leave the pending exchange and the actual item locations intact.
  const key = value => page.keyboard.press(value);
  const close = loc('.inventory-close'), status = loc('.inventory-message[role=status]');
  const marked = () => page.locator('.inventory-item[aria-selected=true]').count();
  const inspect = async (lane, arrow) => {
    await key(arrow);
    assert.ok(await loc('.inventory-explanation[open] summary:focus').isVisible());
    assert.doesNotMatch(await loc('.inventory-primary').innerText(), /Enter/);
    assert.match(await loc('.inventory-key-help').innerText(), /Enter 展开或收起/);
    assert.ok(await loc('.inventory-bottom-row').evaluate(row =>
      row.scrollWidth <= row.clientWidth + 1 && row.querySelector('.inventory-key-help').offsetHeight <= 22));
    await key('End');
    await key('Enter');
    assert.equal(await loc('.inventory-explanation[open] summary:focus').innerText(), '异化征兆与应对');
    assert.equal(await marked(), 2);
    await key('ArrowLeft');
    assert.equal(await loc('.inventory-item:focus').getAttribute('data-lane'), lane);
    assert.match(await loc('.inventory-primary').innerText(), /Enter/);
  };
  await key('b');
  await wait('#inventory-panel.is-exchange', 3000);
  assert.equal(await close.getAttribute('aria-keyshortcuts'), 'Tab');
  assert.equal(await loc('.inventory-weight strong').innerText(), '9 / 9');
  assert.match(await status.ariaSnapshot(), /交换后负重 12 \/ 9，还需腾出 3/);
  const nearby = loc('.inventory-item[data-lane=nearby]');
  const spoken = await nearby.ariaSnapshot();
  assert.match(spoken, /加固撬棍·拦截，尽染，附近.*待供奉.*负重 3/);
  assert.equal(spoken.match(/尽染/g)?.length, 1);
  const breakdown = await loc('.inventory-detail').innerText();
  assert.match(breakdown, /出手后第几秒命中.*单击用时/s);
  assert.doesNotMatch(breakdown, /出手到命中/);
  assert.ok(await loc('.inventory-primary').isDisabled());
  await shot('dye-overweight', 240, '#dom-ui-root');
  await key('Space');
  assert.equal(await marked(), 2);
  assert.equal(await status.innerText(), '交换后负重不变');
  assert.equal(await loc('.inventory-weight strong').innerText(), '9 / 9');
  await inspect('main', 'ArrowRight');
  await key('ArrowLeft');
  await inspect('nearby', 'ArrowLeft');
  await shot('dye-read-exchange', 110, '#dom-ui-root');
  await key('ArrowLeft');
  await key('Escape');
  assert.equal(await marked(), 0);
  assert.equal(await loc('.inventory-item:focus').getAttribute('data-lane'), 'nearby');
  assert.equal(await loc('.inventory-close kbd').innerText(), 'Esc');
  assert.doesNotMatch(await loc('.inventory-key-help').innerText(), /取消/);
  await loc('.inventory-action').click();
  assert.equal(await marked(), 1);
  assert.equal(await loc('.inventory-item:focus').getAttribute('data-lane'), 'nearby');
  await key('Escape');
  await key('Escape');
  assert.ok(await close.isHidden());
  assert.equal(await ev(() => st.getItem('full').location.kind), 'ground');
  assert.equal(await ev(()=>{
    st.configure({capacity:300});
    return st.take(['full'],()=>true).ok;
  }),true);
  await wait(note);
  assert.equal(await page.locator(ground).count(),0);
  assert.match(await loc(note).innerText(),/尽染.*已收好.*36–44 → 46–56/s);
  assert.equal(await page.locator(note+' .gear-mark').count(),0);
  await capture('taken');
  assert.equal(await ev(()=>{
    probe.clear();
    const dropped=st.drop(['full'],probe.getPosition(),()=>true);
    st.noticeGroundGear(r.groundGearVisible);
    return dropped.ok&&st.take(['full'],()=>true).ok;
  }),true);
  assert.equal(await page.locator(note+','+ground).count(),0);
  assert.deepEqual((await state()).map(s=>s[0]),[2,3,4].map(i=>'sfx-gear-reveal-'+i));
  await page.emulateMedia({reducedMotion:'reduce'});
  const result=await ev(()=>{
    r.wasSpotted=true;
    st.beginFrameTransaction();
    probe.put('bundle-a',0);probe.put('bundle-b',3);probe.put('bundle-c',2);
    return st.commitFrameTransaction(()=>{});
  });
  assert.ok(result);
  assert.equal((await animation(mark(note,4)))[0],'none');
  assert.equal(await loc(mark(note,4)).evaluate(path=>path.getAnimations().length),0);
  assert.equal(await page.locator(note).count(),1);
  assert.equal(await page.locator(note+' small').count(),0);
  const calls=await state();
  assert.equal(calls.length,4);
  assert.deepEqual(calls.at(-1),['sfx-gear-reveal-4','low',.28]);
  await checkGroundView(api, ground);
  console.log('装备显露、首次比较、满载与视野、地面标记投影、双栏键鼠和读屏信息、回捡、批量提示、战斗音量、减少动态效果通过');
}

async function checkGroundView({ ev, loc, shot, page }, ground) {
  await ev(async selector => {
    // The manual scene steps below must also skip saving synthetic loot.
    r.frameCommit = null;
    probe.clear();
    st.configure({ capacity: st.getCarryWeight() });
    const p = probe.getPosition();
    const { bodyHasSupport } = await m('systems/ai/physical-grid');
    probe.move = (dx, dy) => {
      const flank = { x: p.x + dx, y: p.y + dy };
      if (!bodyHasSupport(r.formFloorGrid, flank, 12, 12)) throw Error('矿堆旁没有落脚处');
      r.player.getSprite().body.reset(flank.x, flank.y);
      r.player.postUpdate();
    };
    const seen = () => st.getGearHistory().byBase.crowbar.byGrade[4].seen;
    let id, point, before, start;
    probe.place = (key, yaw) => {
      id = key;
      point = { x: p.x + 70 * Math.cos(yaw), y: p.y + 70 * Math.sin(yaw) };
      before = seen();
      start = probe.sounds.length;
      if (probe.put(id, 3, point) !== 'ground' || r.fieldInventory.canTake(st.getItem(id)))
        throw Error('投放物须在拾取范围之外');
    };
    // The first search pile sits 64 units due east. Look beside it first.
    probe.place('horizon', Math.PI / 8);
    probe.look = (pitch, turn) => {
      const eye = probe.getPosition();
      r.crystal.pitch = pitch;
      r.player.facingAngle = Math.atan2(point.y - eye.y, point.x - eye.x) + turn;
      // Advance discovery and presentation together, then independently
      // project the rendered marker through the actual Three camera.
      r.onPostUpdate(r.time.now, 0);
      const { scene, camera } = r.devRuntime;
      const marker = scene.children.find(n =>
        n.name === 'ground-item' && n.position.x === point.x && n.position.z === point.y);
      if (!marker?.visible || r.fieldInventory.canTake(st.getItem(id)))
        throw Error('视角测试需要拾取范围之外的照亮标记');
      probe.model = marker.getObjectByName('workshop-slot');
      const { x, y, z } = marker.position.clone().project(camera);
      return {
        inFrame: Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 1,
        toast: !!document.querySelector(selector),
        seen: seen() - before,
        receipt: st.getRun().belongings.find(b => b.id === id)?.qualityRank ?? null,
        sounds: probe.sounds.slice(start).map(s => s[0]),
      };
    };
  }, ground);
  const look = (pitch, turn = 0) => ev(([pitch, turn]) => probe.look(pitch, turn), [pitch, turn]);
  const hidden = { inFrame: false, toast: false, seen: 0, receipt: null, sounds: [] };
  const visible = { inFrame: true, toast: true, seen: 1, receipt: 4, sounds: ['sfx-gear-reveal-4'] };
  const loaded = () => page.waitForFunction(() => probe.model.visible && probe.model.children.length > 0);
  assert.deepEqual(await look(Math.PI / 3), hidden);
  await loaded();
  await shot('dye-ground-above', 100, '#dom-ui-root');
  // At 20° up, the horizon is on screen while the drop is below the frame.
  assert.deepEqual(await look(Math.PI / 9), hidden);
  assert.deepEqual(await look(-1.25), hidden);
  assert.deepEqual(await look(-.4, Math.PI / 3), hidden);
  assert.deepEqual(await look(-.4), visible);
  assert.match(await loc(ground).innerText(), /尽染.*落在地上/s);
  await shot('dye-ground-seen', 100, '#dom-ui-root');
  assert.deepEqual(await look(Math.PI / 3), { ...visible, inFrame: false, toast: false });
  assert.deepEqual(await look(-.4), { ...visible, toast: false });
  // The other drop is lit and projects on screen, behind the actual pile.
  await ev(() => probe.place('covered', 0));
  assert.deepEqual(await look(-.4), { ...hidden, inFrame: true });
  await loaded();
  assert.deepEqual(await look(-.4), { ...hidden, inFrame: true });
  await shot('dye-ground-covered', 100, '#dom-ui-root');
  // A sliver of the bare marker shows under the arch. The weapon is hidden.
  await ev(() => probe.move(1, 12));
  assert.deepEqual(await look(-.4), { ...hidden, inFrame: true });
  await ev(() => probe.move(70, -70));
  assert.deepEqual(await look(-.4), visible);
  await shot('dye-ground-side', 100, '#dom-ui-root');
}
