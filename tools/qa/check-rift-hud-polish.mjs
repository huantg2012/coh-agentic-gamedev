/** Bounded production-component regression in an isolated browser document.
 * Uses a running Vite server; does not start the game or touch player storage.
 * Run: node tools/qa/check-rift-hud-polish.mjs
 * Optional: COH_QA_BASE_URL, COH_PLAYWRIGHT_MODULE, COH_CHROME_PATH.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let playwrightModule = process.env.COH_PLAYWRIGHT_MODULE;
if (!playwrightModule) {
  try { playwrightModule = require.resolve('playwright'); }
  catch { playwrightModule = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'); }
}
const { chromium } = require(playwrightModule);
const executablePath = process.env.COH_CHROME_PATH
  ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined);
const browser = await chromium.launch({ headless: true, executablePath });
const baseUrl = process.env.COH_QA_BASE_URL ?? 'http://127.0.0.1:3027';
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.route('**/qa-hud-refinement', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><style>*{margin:0;padding:0;box-sizing:border-box}</style></head><body style="margin:0;background:#0b100d"></body></html>' }));
  await page.goto(new URL('/qa-hud-refinement', baseUrl).href);
  const result = await page.evaluate(async () => {
    const { openInventory } = await import('/src/ui/inventory-presenter.ts');
    const presenterSource = await (await fetch('/src/ui/inventory-presenter.ts')).text();
    // Reuse Vite's exact HMR module URL; a plain import can create a second singleton.
    const panelMatch = presenterSource.match(/from "([^"]+inventory-panel[^"]*)"/);
    if (!panelMatch) throw new Error('Could not resolve the presenter inventory-panel module');
    const panelPath = panelMatch[1];
    const { inventoryPanel } = await import(panelPath);
    const { RiftHud } = await import('/src/ui/dom/rift-hud.ts');
    const { commitEffects, afterStateCommit } = await import('/src/core/commit-effects.ts');
    const read = () => [...document.querySelectorAll('.inventory-physiology-fact:not([hidden]) .inventory-physiology-value')].map(x => x.textContent);
    let a = 0, radius = 232;
    const bag = { mode: 'rift', getAssimilation: () => a, getFieldSight: () => radius, onClose() {} };
    openInventory({ ...bag, patrolSight: { sight:136, fieldSightScale:.76 } });
    const samples = [];
    for ([a, radius] of [[0, 232], [30, 284.7], [30, 116], [60, 155], [100, 155]]) {
      inventoryPanel.refreshPhysiology();
      samples.push({ a, radius, values: read(), comparison:document.querySelector('.inventory-physiology-comparison').innerText });
    }
    const header = document.querySelector('.inventory-title').textContent;
    const continuing = document.querySelector('.inventory-context').textContent;
    const bodyBounds = document.querySelector('.inventory-physiology').getBoundingClientRect().toJSON();
    const fits = [...document.querySelectorAll('.inventory-physiology-fact:not([hidden]),.inventory-patrol-note')]
      .every(x => x.scrollWidth <= x.clientWidth);
    const patrolNote = document.querySelector('.inventory-patrol-note').innerText;
    inventoryPanel.close();
    openInventory(bag);
    const withoutPatrol = read();
    a = null; radius = 224; inventoryPanel.refreshPhysiology();
    const legacySightOnly = !document.querySelector('.inventory-physiology').hidden &&
      read().join('|') === '11.6 米' && !document.querySelector('.inventory-physiology').innerText.includes('同化');
    inventoryPanel.close();
    let physiology = { assimilation: 30, forwardSight: '12.0 米', unprovokedPerceptionPercent: 82 };
    const items = Array.from({ length: 30 }, (_, i) => ({ id: `item-${i}`, kind: 'weapon', name: `物件 ${i}`, weight: 2, location: 'carried' }));
    inventoryPanel.open({ mode: 'rift', getSnapshot: () => ({ physiology, items, equipment: [], weight: 60, capacity: 100 }), getPhysiology: () => physiology, onAction() {}, onClose() {} });
    const list = document.querySelector('.inventory-list[data-lane="main"]');
    const row = list.children[8]; row.focus(); list.scrollTop = 180;
    const scroll = list.scrollTop;
    commitEffects.begin(); physiology = { ...physiology, assimilation: 60, forwardSight: '8.0 米' };
    afterStateCommit(() => inventoryPanel.refreshPhysiology());
    const deferred = read()[0] === '30.0%' && read()[1] === '12.0 米';
    commitEffects.flush();
    const retained = row === list.children[8] && document.activeElement === row && list.scrollTop === scroll;
    const updated = read()[0] === '60.0%' && read()[1] === '8.0 米';
    commitEffects.begin(); physiology = { ...physiology, assimilation: 100, forwardSight: '6.0 米' };
    afterStateCommit(() => inventoryPanel.refreshPhysiology()); commitEffects.discard();
    const discarded = read()[0] === '60.0%' && read()[1] === '8.0 米';
    window.__hudQA = { inventoryPanel, RiftHud, commitEffects, afterStateCommit };
    return { samples, header, continuing, bodyBounds, fits, patrolNote, withoutPatrol, legacySightOnly, retained, updated, deferred, discarded, scroll };
  });
  assert.deepEqual(result.samples.map(x => x.values), [
    ['0.0%', '12.0 米', '5.3 米'], ['30.0%', '14.7 米', '4.4 米'], ['30.0%', '6.0 米', '4.4 米'],
    ['60.0%', '8.0 米', '3.4 米'], ['100.0%', '8.0 米', '2.1 米'],
  ]);
  assert.deepEqual(result.samples.map(x => x.comparison),
    ['', '比未同化时短 18.0%', '比未同化时短 18.0%', '比未同化时短 36.0%', '比未同化时短 60.0%']);
  assert.match(result.patrolNote, /未追击.*无遮挡.*响声/);
  assert.deepEqual(result.withoutPatrol, ['100.0%', '8.0 米', '40.0%']);
  assert.equal(result.header, '背包'); assert(result.continuing.includes('世界仍在继续'));
  for (const key of ['fits', 'legacySightOnly', 'retained', 'updated', 'deferred', 'discarded']) assert(result[key], key);
  assert(result.scroll > 0);
  await page.keyboard.press('Tab'); assert.equal(await page.locator('#inventory-panel').count(), 0);
  // Read-only gear cannot join an exchange. A nearby item can be taken only
  // after the preview fits, and Escape must discard the proposal first.
  await page.evaluate(() => {
    const { inventoryPanel } = window.__hudQA;
    const gear = {id:'fixed', kind:'weapon', name:'普通撬棍', location:'carried', weight: 30, equippedLabel:'在手'};
    const items = [
      {id:'carried', kind:'apparel', name:'绗帆防护服', location:'carried', weight: 15},
      {id:'ground', kind:'apparel', name:'退潮螺面', location:'ground', weight: 12},
    ];
    const actions = window.__hudQA.actions = [];
    inventoryPanel.open({
      mode: 'rift', getSnapshot: () => ({items, fieldGear:[gear], equippedWeight:30, equipment:[], weight:45, capacity:50}),
      onAction: action => { actions.push(action); }, onClose() {},
    });
  });
  const accept = page.locator('.inventory-primary');
  assert(await accept.isDisabled());
  assert.match(await page.locator('.inventory-weight').innerText(), /4\.5.*5\.7.*5/);
  await page.locator('[data-gear-id=fixed]').click();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('.inventory-item.is-picked').count(),1);
  assert(await page.locator('.inventory-locked-note').isVisible());
  await page.locator('[data-item-id=carried].inventory-item').click();
  assert(await accept.isEnabled());
  assert.match(await page.locator('.inventory-weight').innerText(), /4\.5.*4\.2.*5/);
  await page.keyboard.press('Escape');
  assert(await page.locator('#inventory-panel').isVisible());
  assert.equal(await page.locator('.inventory-item.is-picked').count(),0);
  assert.deepEqual(await page.evaluate(() => window.__hudQA.actions), []);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#inventory-panel').count(),0);
  await page.evaluate(() => {
    const hud = new window.__hudQA.RiftHud(); window.__hud = hud;
    window.__assimilation = 30;
    window.__radius = 165;
    hud.create({ canExtract: () => false, isRunEnded: () => false, getAssimilation: () => window.__assimilation,
      getFieldSight: () => window.__radius, onInventory() {} });
    hud.restoreReadouts({ health: 100, maxHealth: 100, chaos: 100, kindling: 0 });
  });
  const pressure = await page.evaluate(() => {
    const color = selector => {
      // Each printed number run has its own ink. Sample the actual rendered foreground.
      return [...document.querySelectorAll(selector + ' > span')].map(span => {
        if (!span.getBoundingClientRect().width) throw Error('Invisible readout ' + selector);
        return '#' + getComputedStyle(span).color.match(/\d+/g).map(v => Number(v).toString(16).padStart(2, '0')).join('');
      });
    };
    const weight = [];
    for (const [w, cap] of [[30, 160], [140, 160], [160, 160], [160, 320]]) {
      window.__hud.setBurden(w, cap);
      weight.push({ text: document.querySelector('.hud-entry-weight').textContent, colors: color('.hud-entry-weight') });
    }
    const body = [];
    for (const a of [0, 60, 100]) {
      window.__assimilation = a; window.__hud.refreshFieldConditions();
      body.push(!a ? document.querySelector('#rift-hud-assimilation').hidden : color('.rift-assimilation-value'));
    }
    window.__assimilation = 30; window.__hud.refreshFieldConditions(); window.__hud.setBurden(30, 160);
    const rect=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();
    return {weight,body,entry:rect('#rift-hud-burden'),kindling:rect('#rift-hud-kindling')};
  });
  assert.deepEqual(pressure.weight.map(s => s.colors), [['#d4dad3','#acb7b5'],['#db9a86','#acb7b5'],['#dc8e78','#acb7b5'],['#d4dad3','#acb7b5']]);
  assert.deepEqual(pressure.weight.map(s => s.text), ['3.0 / 16.0', '14.0 / 16.0', '16.0 / 16.0', '16.0 / 32.0']);
  assert.deepEqual(pressure.body, [true,['#a9c8c2'],['#91beb8']]);
  assert(pressure.entry.right < pressure.kindling.left && pressure.kindling.right < 960);
  const middle=rect=>rect.top+rect.height/2;
  assert(Math.abs(middle(pressure.entry)-middle(pressure.kindling))<1,'weight and kindling align');
  assert.equal(await page.locator('#rift-hud-help').count(), 0);
  assert.equal(await page.locator('.rift-assimilation-value').textContent(), '30.0%');
  assert.equal(await page.locator('#rift-hud-assimilation').isVisible(), true);
  assert(!(await page.locator('#rift-hud-status').textContent()).includes('同化'));
  assert(!(await page.locator('#rift-hud-chaos').textContent()).includes('同化'));
  assert.equal(await page.locator('.rift-sight-value').innerText(), '8.5 米');
  const horizon = await page.evaluate(() => {
    const { commitEffects, afterStateCommit } = window.__hudQA;
    const label = document.querySelector('.rift-sight-value');
    const before = label.firstChild;
    window.__radius = 165.01;
    window.__hud.refreshFieldConditions();
    const stable = label.firstChild === before;
    commitEffects.begin(); window.__radius = 216;
    afterStateCommit(() => window.__hud.refreshFieldConditions());
    const pending = label.textContent;
    commitEffects.flush();
    const committed = label.textContent;
    commitEffects.begin(); window.__radius = 285;
    afterStateCommit(() => window.__hud.refreshFieldConditions()); commitEffects.discard();
    const discarded = label.textContent;
    window.__radius = 216;
    return { stable, pending, committed, discarded };
  });
  assert.deepEqual(horizon, { stable:true, pending:'8.5 米', committed:'11.2 米', discarded:'11.2 米' });
  const assimilation = await page.evaluate(() => {
    const { commitEffects, afterStateCommit, inventoryPanel } = window.__hudQA;
    const read = () => document.querySelector('.rift-assimilation-value').textContent;
    const samples = [];
    for (const a of [0, 100]) {
      window.__assimilation = a; window.__hud.refreshFieldConditions();
      samples.push({ a, text: read(), visible: !document.querySelector('#rift-hud-assimilation').hidden });
    }
    commitEffects.begin(); window.__assimilation = 60;
    afterStateCommit(() => window.__hud.refreshFieldConditions());
    const deferred = read() === '100.0%'; commitEffects.flush();
    const flushed = read() === '60.0%';
    commitEffects.begin(); window.__assimilation = 80;
    afterStateCommit(() => window.__hud.refreshFieldConditions()); commitEffects.discard();
    const discarded = read() === '60.0%';
    const node = document.querySelector('.rift-assimilation-value').firstChild;
    window.__assimilation = 60.001; window.__hud.refreshFieldConditions();
    const unchangedPrecisionPreservesNode = document.querySelector('.rift-assimilation-value').firstChild === node;
    inventoryPanel.open({ mode: 'rift', getSnapshot: () => ({ items: [], equipment: [], weight: 0, capacity: 100 }), onAction() {}, onClose() {} });
    const hiddenBehindPanel = getComputedStyle(document.querySelector('#rift-hud-assimilation')).display === 'none';
    inventoryPanel.close();
    return { samples, deferred, flushed, discarded, unchangedPrecisionPreservesNode, hiddenBehindPanel };
  });
  assert.deepEqual(assimilation.samples, [{ a: 0, text: '0.0%', visible: false }, { a: 100, text: '100.0%', visible: true }]);
  for (const key of ['deferred', 'flushed', 'discarded', 'unchangedPrecisionPreservesNode', 'hiddenBehindPanel']) assert(assimilation[key], key);
  assert((await page.locator('#rift-hud').textContent()).includes('临界'));
  const layout = await page.evaluate(() => {
    const gauge = document.querySelector('#rift-hud-status .field-gauge');
    const width = gauge.clientWidth;
    window.__hud.setActiveEffects([{label:'污染抗性', value:'+20%', remainingMs:18000}]);
    const stack = document.querySelector('#rift-hud-status-stack');
    const readout = document.querySelector('#rift-hud-assimilation').getBoundingClientRect();
    const entry = document.querySelector('#rift-hud-burden').getBoundingClientRect();
    const sight = document.querySelector('#rift-hud-sight').getBoundingClientRect();
    return { separate: sight.width > 0 && sight.right + 4 < readout.left, insideCanvas: readout.left >= 0 && readout.right <= 960 && readout.bottom <= 640,
      conditionsFit: stack.scrollWidth <= stack.clientWidth && stack.getBoundingClientRect().right < entry.left,
      stableGauge: width > 0 && width === gauge.clientWidth,
      aboveLife: readout.bottom < document.querySelector('#rift-hud-status').getBoundingClientRect().top,
      separatedFromEntry: readout.right < entry.left && entry.bottom < 640 };
  });
  for (const [key, pass] of Object.entries(layout)) assert(pass, key);
  await page.evaluate(() => { window.__hud.destroy(); window.__hud.create({ canExtract: () => false, isRunEnded: () => false, getAssimilation: () => null }); window.__hud.restoreReadouts({ health: 100, maxHealth: 100, chaos: 150, kindling: 0 }); });
  assert(await page.locator('#rift-hud-sight').isHidden());
  const legacyText = await page.locator('#rift-hud-chaos').textContent();
  assert(legacyText.includes('污染'));assert(legacyText.includes('150'));assert(!legacyText.includes('/ 100'));
  assert(await page.locator('.pressure-overflow .gauge-overflow').isVisible());
  assert(await page.locator('#rift-hud-status .rift-hud-state').isHidden());
  await page.evaluate(() => window.__hud.restoreReadouts({health:22,maxHealth:100,chaos:99,kindling:7}));
  assert(await page.locator('#rift-hud.critical .rift-hud-state').first().isVisible());
  assert.equal(await page.locator('#rift-hud-status .rift-hud-value').textContent(),'22 / 100');
  assert.equal(await page.locator('#rift-hud-status .gauge-fill').evaluate(el=>el.style.width),'22%');
  assert.equal(await page.locator('#rift-hud-assimilation').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ pass: true, scope: 'Production UI modules in isolated blank browser document, not production scene art QA', ...result, assimilation, layout, pressure }, null, 2));
} finally { await browser.close(); }
