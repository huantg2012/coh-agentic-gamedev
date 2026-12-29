import assert from 'node:assert/strict';
/** The review page creates an in-memory backend before boot. Seed only equipment and capture
 * bytes written by the real save manager. All menu, payment and scene transitions are live. */
async function fixture({ page, ev, goto, wait, click }, life = 1, extra = [], outfit) {
  // Use an audited encounter for the weapon sweep so every reach and
  // attack arc is tested against the same terrain and patrol. Cold and
  // extraction checks still include unseeded departures.
  const map = outfit ? '&rift=crystal-fibre&seed=156' : '';
  await goto('prepare-review.html?fixture=expanded' + map);
  await wait('[data-prepare-action=next]', 40000);
  await ev(
    async ({ life, extra, outfit }) => {
      const m = async (path) =>
        import(
          performance
            .getEntriesByType('resource')
            .map((e) => e.name)
            .reverse()
            .find((u) => u.includes('/src/' + path + '.ts')) ?? '/src/' + path + '.ts'
        );
      window.m = m;
      const { inventoryStore: s } = await m('systems/inventory-store');
      window.st = s;
      const { specimen } = await m('systems/arsenal/cases');
      const { catalog, bases, makeGear, rollGear, armorSlot, isWeapon } = await m('systems/arsenal/catalog');
      const { inventoryPanel: panel } = await m('ui/dom/inventory-panel');
      window.p = panel;
      const { saveManager } = await m('managers/save-manager');
      window.saves = {};
      window.dc = {};
      const write = localStorage.setItem.bind(localStorage);
      localStorage.setItem = function (k, v) {
        write(k, v);
        if (k.endsWith(':previous')) return;
        const c = JSON.parse(v).riftCheckpoint?.state?.combat;
        if (c?.field) {
          if (c.plan?.combo && c.plan.combo.to === 'rest') {
            const key = 'combo-' + (c.plan.combo.index + 1);
            if (!window.saves[key] || c.weaponUseCommitted) window.saves[key] = [k, v];
          }
          const saveId =
            c.field.cast?.kind ||
            (c.field.search
              ? 'search'
              : c.field.landing
                ? 'landing'
                : c.phase === 'idle'
                  ? c.field.serial
                    ? 'breached'
                    : 'rest'
                  : c.weaponId
                    ? c.phase
                    : 'cracked');
          if (!window.saves[saveId] || saveId === 'rest' || saveId === 'breached') window.saves[saveId] = [k, v];
          window.dc[saveId] = (window.dc[saveId] || 0) + 1;
        }
      };
      saveManager.setStorage(localStorage);
      const gs = s.getState();
      const eq = gs.equipment;
      if (!gs.items.length) throw Error('存档实例不匹配');
      for (const v of gs.items) if (v.location.kind === 'carried') v.location = { kind: 'stash' };
      eq.toolIds = eq.toolIds.map(() => null);
      for (const spec of outfit ?? [
        'long_spear spread',
        'hand_mesh cut',
        'mask_range rend',
        'head_steel',
        'coat_pilot',
        'leg_trousers',
        'foot_rain',
        'wrist_bracer',
        'waist_pouch',
        'trident bloodprice',
        'iron_hammer',
        'foot_lace',
        'sabre nick',
        'hand_suede pin',
      ]) {
        // Optional grade sweep uses the live roll generator. Pick a legal
        // numerical roll so that the whole set can be worn without bypassing
        // mechanism limits. Keep the base durability for the wear assertion.
        const sample = () => {
          if (typeof spec === 'string' || !spec.grade) return specimen(spec);
          const base = catalog[spec.id];
          for (let seed = 0; seed < 256; seed++) {
            const roll = rollGear(base, spec.grade - 1, seed);
            if (!roll.mechanism && roll.prefix?.id !== 'w_always_life')
              return specimen({ definitionId: spec.id, roll });
          }
          throw Error('未找到可用的自然词缀 ' + spec.id);
        };
        const i = sample();
        const b = catalog[(i.weapon || i.apparel).definitionId];
        if (!outfit && ['trident', 'iron_hammer', 'foot_lace', 'sabre', 'hand_suede'].includes(b.id))
          i.location.kind = 'stash';
        else eq[isWeapon(b) ? 'weaponId' : armorSlot(b) + 'Id'] = i.id;
        if (!outfit && i.id === 'sample-long_spear') {
          i.weapon.usesRemaining = life;
        }
        gs.items.push(i);
      }
      gs.items.push({
        ...makeGear(catalog.cane, 'want', rollGear(catalog.cane, 2, 3922)),
        location: { kind: 'stash' },
      });
      gs.arsenal = { seen: bases.map((x) => x.id) };
      if (!s.loadState(gs)) throw Error('载入失败');
      if (!outfit && !s.prepareTool('prepare-fixture-2', 0, 'heal').ok) throw Error('破封失败');
      const { createCatalogContaminant } = await m('systems/contaminant-catalog');
      for (const [j, definitionId] of extra.entries()) {
        const id = 'case-' + j;
        const c = createCatalogContaminant({
          id,
          definitionId,
          appearanceId: 'wax_parcel',
          offeringProfileId: 'resist_25',
          quality: 'ordinary',
          acquiredOrdinal: j + 100,
        });
        for (const result of [
          s.addContaminant(c),
          s.slotOffering(id, 0),
          s.finishOfferingImpact([id], 3, {}, 'grant-' + j),
        ]) {
          if (!result.ok) throw Error('grant ' + definitionId + ' ' + result.error);
        }
      }
      panel.update();
      if (s.getAssembly().conflicts.length) throw Error('构筑冲突');
    },
    { life, extra, outfit },
  );
  await click('[data-prepare-action=next]');
  await wait('.fit-display[data-ready]', 30000);
  const tap = async (q) =>
    await ev((q) => {
      let e = document.querySelector(q);
      if (!e) throw Error('找不到 ' + q);
      e.click();
    }, q);
  const report = () =>
    ev(() => [
      window.st.getEquipment(),
      window.p.snapshot.canDepart,
      document.querySelector('.inventory-message')?.innerText,
    ]);
  const tab = (x) => tap('[data-section="' + x + '"]');
  const slot = (x) => tap('.fit-slot[data-slot-id="' + x + '"]');
  const wear = (x) => tap('[data-fit-id="sample-' + x + '"]');

  return { tap, report, tab, slot, wear };
}
export async function checkFitting(api) {
  const { page, shot, sleep, ev, loc, wait } = api;
  const { tap, report, tab, slot, wear } = await fixture(api);
  await tab('total');
  const toggle = async (prefix) => {
    await tap('.fit-option[aria-label^="' + prefix + '"]');
    await page.waitForFunction(
      (x) => (st.getEquipment().disabled ?? []).includes('sample-long_spear') === x,
      prefix === '停用',
    );
  };
  await toggle('停用');
  await toggle('开启');

  await shot('fit8', 2300);
  await tab('total');
  await shot('fit-total', 800);
  const filled = async () =>
    ev(() => [...document.querySelectorAll('.fit-scenarios tbody tr:first-child td')].map((c) => c.innerText));
  const begin = await filled();
  assert.ok(begin.length === 4 && begin[0] === begin[1]);
  const full = page.getByRole('button', { name: '满载', exact: true });
  await full.click();
  const next = await filled();
  assert.ok(next[0] === begin[0] && Number(next[1]) > Number(begin[0]) && next[1] === next[3]);
  await shot('fit-loaded');
  await full.click();
  await slot('weapon');
  const find = loc('.gear-find');
  await page.keyboard.press('/');
  assert.equal(await ev(() => document.activeElement.matches('.gear-find')), true);
  await find.fill('矛 分击');
  assert.deepEqual(await ev(() => p.room.candidates.map((i) => i.name)), ['长矛·分击']);
  await page.keyboard.press('Escape');
  assert.equal(await find.inputValue(), '');
  await slot('0');
  await find.fill('回血');
  assert.equal(await ev(() => p.room.candidates.length), 4);
  await shot('fit-heal');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // Slot 0 already uses the healing breach. An invalid second healing
  // breach must not be presented as a forecast for a valid outfit.
  const beforeConflict = await ev(() => st.getEquipment());
  await slot('1');
  await find.fill('回血');
  await tap('.fit-choice:not([data-fit-id="prepare-fixture-2"])');
  await tab('body');
  assert.match(await loc('.fit-facts').innerText(), /这项破封已占用一个主动位/);
  assert.equal(await page.locator('[data-exposure]').count(), 0);
  assert.deepEqual(await ev(() => st.getEquipment()), beforeConflict);
  await tab('gear');
  await tap('.fit-cancel');
  assert.equal(await find.inputValue(), '');
  assert.deepEqual(await ev(() => st.getEquipment()), beforeConflict);
  await slot('weapon');
  await wear('trident');
  await shot('fit-trial', 1100);
  await tap('.fit-play');
  await shot('fit-hit', 640);
  await sleep(2200);
  await slot('foot');
  await tap('.fit-zoom');
  await shot('fit-boot', 1600);
  await slot('0');
  await shot('fit-mode', 900);
  await tap('.fit-options .fit-option:last-child');
  await tap('.fit-apply');
  await sleep(330);
  assert.equal((await report())[1], true);
  await slot('hand');
  await wear('hand_suede');
  await tap('.fit-apply');
  await sleep(330);
  await tab('total');
  assert.equal((await report())[1], true);
  await tab('wish');
  await shot('fit-wish');
  await page.locator('select[aria-label="武器偏好"]').selectOption({ label: '棍' });
  await page.locator('select[aria-label="武器具体物品"]').selectOption({ label: '拐杖' });
  await tap('.gear-choose button');
  await page.waitForFunction(() => st.getGearDiscovery().weapon?.base === 'cane');

  await ev(() => {
    p.close();
    const scene = __game.scene.getScene('PurificationScene');
    scene.cancelWorldInteraction();
    scene.openWorldInteraction('defense');
  });
  await wait('[data-id=want]', 16000);
  await loc('[data-id=want]').hover();
  await shot('direct1', 420);
  const selectGear = 'select[aria-label="选择替换效果"]';
  await wait(selectGear);
  await page.keyboard.press('r');
  assert.equal(await ev(() => document.activeElement.getAttribute('aria-label')), '选择替换效果');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await shot('direct2', 350);
  assert.equal(await ev(() => document.activeElement.tagName), 'BUTTON');
  await page.keyboard.press('Enter');
  await sleep(400);
  await shot('direct3');

  assert.deepEqual(
    await ev(() => [
      st.getItem('want').weapon.roll.directed,
      st.getItem('want').weapon.impactCharges,
      st.fittingCopy().loadState(st.getState()),
      st.getItem('want').location.kind,
    ]),
    [true, 0, true, 'stash'],
  );
  await page.keyboard.press('Enter');
  await sleep(170);
  assert.equal(await ev(() => st.getItem('want').location.kind), 'defense');
  const history = await ev(() => {
    const pay = (qty) => st.finishOfferingImpact(['want'], qty, {}, 'test-pay-' + qty);
    const before = pay(3);
    const step = st.getItem('want').weapon;
    const second = st.directGear('want', 'spread');
    const repeat = pay(3);
    const after = pay(1);
    const opened = st.getItem('want').weapon;
    return [
      before.ok,
      step.stage,
      step.impactCharges,
      second.ok,
      repeat.ok,
      after.ok,
      opened.stage,
      opened.impactCharges,
      st.fittingCopy().loadState(st.getState()),
    ];
  });
  assert.deepEqual(history, [true, 'defense', 3, false, true, true, 'tool', 4, true]);
  console.log('试装、破封模式切换、机制开关、偏好、键盘定向和 4 点供奉通过');
}

export async function depart(api, life, extra, slots, outfit) {
  const { page, ev, click, sleep } = api;
  await fixture(api, life, extra, outfit);
  await ev((pairs) => {
    for (const [slot, pair] of pairs.entries()) {
      const result = st.prepareTool(pair ? pair[0] : null, slot, pair?.[1]);
      if (!result.ok) throw Error('prepareTool ' + slot + ' ' + result.error);
    }
    p.update();
  }, slots);
  await click('[data-prepare-action=depart]');
  await page
    .waitForFunction(
      () => window.st?.getRun()?.status === 'active' || document.querySelector('#prepare-review-error'),
      null,
      { timeout: 60000 },
    )
    .catch(() => {});
  await sleep(outfit ? 430 : 2300);
  const diag = () =>
    ev(() => {
      window.r = window.__game.scene.getScene('RiftScene');
      return {
        scenes: window.__game.scene.getScenes(true).map((v) => v.scene.key),
        phase: r?.runController?.isRunEnded(),
        field: r?.arsenal?.state?.clock,
        run: st?.getRun()?.arsenalVersion,
        text: document.body.innerText.slice(-470),
      };
    });
  await diag();
  await page
    .waitForFunction(() => r?.arsenal?.state.clock > 0 || document.querySelector('#prepare-review-error'), null, {
      timeout: 35000,
    })
    .catch(() => {});
  await diag();

  if (!(await ev(() => !!r?.arsenal))) throw Error(JSON.stringify(await diag()));
  await ev(async () => {
    const { validateRiftRecoveryState: v } = await m('systems/rift-recovery-state');
    window.admit = v;
    window.validate = () => {
      try {
        const a = r.captureRuntimeCheckpoint(3),
          s = a.state,
          i = st.getState();
        return {
          valid: v(s, i, a.elapsedMs),
          validLoad: st.fittingCopy().loadState(i),
          combat: r.combat.validateRuntimeState(s.combat),
          search: r.search.validateRuntimeState(s.search),
          tool: r.toolSystem.validateRuntimeState(s.tools),
          blocked: r.frameCommit?.isBlocked(),
          phase: s.combat?.phase,
          cast: s.combat?.field?.cast?.kind,
        };
      } catch (e) {
        return 'Exception: ' + e.stack?.slice(0, 460);
      }
    };
    window.rlog = [];
    r.events.on('postupdate', () => {
      const v = validate(),
        key = JSON.stringify(v);
      if (key !== window.lastV) {
        window.rlog.push([Math.floor(r.arsenal?.state.clock), v]);
        window.lastV = key;
      }
    });
  });
  const clock = async (ms) =>
    page.waitForFunction(
      ({ ms }) => r.arsenal.state.clock >= ms || r.frameCommit?.isBlocked() || r.runController.isRunEnded(),
      { ms },
      { timeout: 28000 },
    );
  const after = async (duration) => clock((await ev(() => r.arsenal.state.clock)) + duration);
  const press = async (key) => {
    await page.keyboard.down(key);
    await after(85);
    await page.keyboard.up(key);
  };
  const aimEnemy = () =>
    ev(() => {
      const aim = () => {
        const p = r.player.getPosition(),
          e = [...r.combat.enemies.values()][0];
        if (e?.alive) {
          const v = e.view.getPosition();
          r.player.facingAngle = Math.atan2(v.y - p.y, v.x - p.x);
        }
      };
      aim();
      r.events.on('preupdate', aim);
      // EventEmitter.off returns the entire emitter, including the live
      // scene. Serializing it across Playwright can take a whole fight.
      r.stopAim = () => { r.events.off('preupdate', aim); };
    });
  const walk = async (key, ms) => {
    await page.keyboard.down(key);
    await after(ms);
    await page.keyboard.up(key);
  };

  const verify = async () => {
    const lost = await ev(() =>
      rlog.filter(([, v]) => !v.valid || !v.validLoad || !v.combat || !v.search || !v.tool || v.blocked),
    );
    assert.deepEqual(lost, []);
  };
  return { clock, press, after, verify, aimEnemy, walk };
}

export async function restore({ page, ev, goto, sleep, shot }, saves, which, loadHooks) {
  const data = saves[which];
  assert.ok(data, which);
  const before = JSON.parse(data[1]).riftCheckpoint;
  await page.goto(new URL('./equipment.html', page.url()).toString(), { waitUntil: 'domcontentloaded' });
  await ev(([k, v]) => {
    localStorage.clear();
    localStorage.setItem(k, v);
  }, data);
  await goto('index.html');
  const cracked = which === 'cracked' && before.state.combat.plan.start.weapon;
  const models = [];
  const recordModel = request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/outfit/' + cracked.definitionId) && path.endsWith('.glb')) models.push(path);
  };
  if (cracked) {
    page.on('request', recordModel);
    await page.waitForFunction(() => !!window.__game);
    await ev(id => {
      // Read the first rendered pose, before advancing the saved swing.
      // Capture a frame, then let combat finish without touching its clock.
      window.lastSwing = [];
      const watch = () => {
        const scene = __game.scene.getScene('RiftScene');
        const hands = scene?.devRuntime?.hands;
        if (!hands || (!lastSwing.length && !document.querySelector('[data-hand-focus="attack"]'))) return;
        const p = scene.combat.getWeaponVisualState();
        const bar = hands.scene.getObjectByName('bar');
        const mesh = bar.getObjectByName(id);
        lastSwing.push({ at: p.elapsedMs, phase: p.phase, visible: bar.visible, mesh: mesh?.uuid ?? null });
        if (lastSwing.length === 1) {
          window.gripReady = [hands.leftArm, hands.rightArm].every(arm =>
            !arm.cuff.visible && arm.brace.children.filter(group => group.children.length).length === 3);
          __game.loop.sleep();
        }
        if (p.phase === 'idle') __game.events.off('postrender', watch);
      };
      __game.events.on('postrender', watch);
    }, cracked.definitionId);
  }
  await page.getByText('继续游戏', { exact: true }).first().click({ timeout: 18000 });
  await page
    .waitForFunction(
      () =>
        window.__game?.scene?.getScene('RiftScene')?.arsenal?.state?.clock > 0 ||
        document.body.innerText.includes('放弃本趟'),
      null,
      { timeout: 45000 },
    )
    .catch(() => {});
  if (cracked) {
    await page.waitForFunction(() => lastSwing.length > 0);
    await shot('reloaded-last-strike', 20);
    await ev(() => __game.loop.wake());
  }
  if (loadHooks) await loadHooks(before);
  await page.waitForFunction(
    (t) => {
      const r = window.__game?.scene?.getScene('RiftScene');
      return r?.arsenal?.state.clock > t + 1510 || r?.frameCommit?.isBlocked();
    },
    before.state.combat.field.clock,
    { timeout: 35000 },
  );
  const r = await ev(() => {
    const r = (window.r = window.__game?.scene?.getScene('RiftScene'));
    const f = r?.arsenal;
    return {
      scenes: window.__game?.scene?.getScenes(true)?.map((s) => s.scene.key),
      hp: r?.combat?.getHealth(),
      seq: r?.combat?.attackSequence,
      phase: r?.combat?.phase,
      blocked: r?.frameCommit?.isBlocked(),
      log: f?.report.log,
      clock: f?.state.clock,
      belt: f?.store.getEquipment(),
      receipts: f?.store.getRun()?.actionReceipts,
      text: document.body.innerText.slice(-198),
    };
  });
  assert.deepEqual(r.scenes, ['RiftScene']);
  assert.ok(!r.blocked && r.clock > before.state.combat.field.clock);
  assert.equal(r.seq, before.state.combat.attackSequence);
  assert.equal(r.belt.toolIds[1], null);
  assert.equal(r.phase, 'idle');
  if (which.startsWith('combo-')) {
    assert.equal(r.belt.weaponId, before.state.combat.plan.id);
    if (before.state.combat.weaponUseCommitted)
      assert.deepEqual(r.receipts, JSON.parse(data[1]).inventory.run.actionReceipts);
  } else assert.equal(Object.keys(r.receipts).filter((x) => x.startsWith('open:')).length, 1);
  if (cracked) {
    page.off('request', recordModel);
    assert.deepEqual(models, ['/outfit/' + cracked.definitionId + '_d' + (cracked.roll.rank + 1) + '.glb']);
    assert.ok(await ev(() => gripReady), '恢复首帧缺少手套、护腕或衣袖');
    const frames = await ev(() => lastSwing);
    const first = frames[0];
    assert.equal(first.at, before.state.combat.swingElapsedMs);
    assert.ok(first.mesh && frames.slice(0, -1).every(f => f.mesh === first.mesh && f.visible), JSON.stringify(frames));
    assert.deepEqual(frames.at(-1), { at: 0, phase: 'idle', visible: false, mesh: null });
    assert.equal(r.belt.weaponId, null);
    assert.ok(r.receipts['strike:1']?.broken);
    assert.equal(r.log.filter((l) => l.includes('耐久')).length, 1);
  }
  if (!loadHooks) await shot('reloaded-' + which, 20);
  return r;
}

export async function checkRun(api) {
  const { ev, page, wait, shot } = api;
  const { press, after, verify, aimEnemy, walk } = await depart(
    api,
    1,
    [],
    [['prepare-fixture-2', 'trace'], ['prepare-fixture-0', 'purge'], ['prepare-fixture-1']],
  );
  // The first use is interrupted. No debit or release of carried weight.
  await press('f');
  await walk('a', 105);
  await after(120);
  assert.equal(await ev(() => !!r.arsenal.state.cast || r.arsenal.state.serial !== 0), false);
  await press('f');
  await after(1350);
  await page.keyboard.down('w');
  await page.waitForFunction(
    () => r.player.getPosition().x > 195 || r.combat.visibleStrike(() => true)?.victims?.length,
    null,
    { timeout: 4000 },
  );
  await page.keyboard.up('w');
  // Supply a fixed aim at the real first enemy. No damage/positions/world state are overridden.
  await aimEnemy();
  await page.waitForFunction(() => r.combat.visibleStrike(() => true)?.victims?.length);
  await press('Space');
  await after(950);
  await verify();
  const saves = await ev(() => window.saves);
  assert.ok(saves.cracked && saves.windup && saves.purge);
  const admission = await ev(() => {
    const c = JSON.parse(window.saves.cracked[1]),
      d = JSON.parse(window.saves.purge[1]);
    const test = ({ inventory, riftCheckpoint: a }) => window.admit(a.state, inventory, a.elapsedMs);
    const checks = [test(c), test(d)];
    const modify = (src, fn) => {
      const copy = structuredClone(src);
      fn(copy.riftCheckpoint.state.combat, copy.inventory);
      checks.push(!test(copy));
    };
    modify(c, (combat) => combat.plan.interval++);
    modify(c, (combat) => combat.plan.start.weapon.usesRemaining++);
    modify(c, (combat) => combat.plan.clean++);
    modify(c, (combat, i) => delete i.run.actionReceipts['strike:1']);
    modify(c, (combat) => (combat.field.report.totals.wear = 0));
    modify(d, (combat) => combat.field.cast.time--);
    modify(d, (combat) => (combat.field.cast.slot = 0));
    return checks;
  });
  assert.ok(admission.every(Boolean), JSON.stringify(admission));
  await restore(api, saves, 'purge');
  await restore(api, saves, 'windup');
  await restore(api, saves, 'cracked');
  await ev(() => r.runController.abandon());
  await wait('#rift-result-panel');
  await shot('return');
  await page.keyboard.press('2');
  await shot('transactions');
  await page.keyboard.press('3');
  await shot('lost');
  const settlement = await ev(() => {
    const run = r.arsenal.store.getRun();
    return [
      run.outcome,
      run.gearReport.totals.wear,
      run.gearReport.totals.openedTools,
      run.belongings.filter((x) => x.state === 'spent').length,
    ];
  });
  assert.deepEqual(settlement, ['abandon', 1, 1, 2]);
  console.log('破封中断、恢复起手、末击断裂、拒绝矛盾记录、标题读档、弃行清算通过');
  return saves.cracked;
}

export async function checkSearch(api) {
  const { ev, page, shot } = api;
  const belt = [['case-0', 'rush'], ['case-1', 'shield'], ['prepare-fixture-3'], ['prepare-fixture-2']];
  const { press, verify, aimEnemy, after } = await depart(api, 4, ['brass_back_buckle', 'waterlogged_spine'], belt);
  await press('f');
  await after(920);
  assert.ok(await ev(() => r.arsenal.state.shield > 0));
  await page.keyboard.down('w');
  await page.waitForFunction(() => !!r.arsenal.live.rushTarget(), null, { timeout: 6800 });
  await page.keyboard.up('w');
  await after(121);
  await page.keyboard.down('e');
  await after(210);
  const plan = await ev(() => r.arsenal.state.search);
  assert.ok(plan?.node && plan.duration === 1360 && plan.sound === 101 && plan.mutter === 24, JSON.stringify(plan));
  await shot('searching', 15);
  await after(plan.duration);
  await page.keyboard.up('e');
  assert.equal(await ev(() => r.arsenal.totals.searches), 1);
  await aimEnemy();
  // A patrol can still be outside thrust range when a pile finishes.
  // Close the distance and require the actual incoming guard before testing
  // the two strikes. Neither a fixed timer nor a camera lock implies contact.
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => {
        const p = r.player.getPosition(),
          target = [...r.combat.enemies.values()][0]?.view.getPosition();
        return r.arsenal.totals.protected > 0 || (target && Math.hypot(p.x - target.x, p.y - target.y) < 28);
      },
      null,
      { timeout: 12000 },
    );
  } finally {
    await page.keyboard.up('w');
  }
  await page.waitForFunction(() => r.arsenal.totals.protected > 0 || r.arsenal.state.shield === 0);
  assert.equal(await ev(() => r.arsenal.totals.protected), 8.1);
  for (let i = 0; i < 2; i++) {
    await page.waitForFunction(
      () => r.combat.phase === 'idle' && r.combat.visibleStrike(() => true)?.victims?.length,
    );
    await press('Space');
    await after(380);
    await shot(i ? 'kill' : 'strike', 0);
    await after(550);
  }
  await ev(() => r.stopAim());
  await press('g');
  await after(540);
  await verify();
  const report = await ev(() => r.arsenal.report);
  assert.equal(report.totals.kills, 1, JSON.stringify(report.log));
  assert.equal(report.totals.wear, 2);
  assert.ok(Math.abs(report.pollution['gear-hit'] - 8.8) < 1e-6);
  assert.ok(report.actions.some((r) => r.sound === 128 && r.line.includes('啼鸣') && r.line.includes('声音传出 6.6 米')));
  assert.doesNotMatch(report.log.join(' '), /声半径|毫秒|像素/);
  assert.equal(report.totals.protected, 8.1);
  const saves = await ev(() => window.saves);
  const resumed = await restore(api, saves, 'search');
  assert.equal(resumed.log.filter((l) => l.includes('翻找中断')).length, 1);
  assert.equal(await ev(() => r.arsenal.totals.searches), 0);
  assert.equal(await ev(() => r.arsenal.report.costs.mutter), 24);
  // Q on the same pile uses the rush mode, which pays the penalty but does
  // not count as a second regular search.
  // A patrol can interrupt the channel while the restored pile is in reach.
  // Retry after a real hit only if neither the item nor the node was charged.
  const attempt = () => ev(() => ({
    hp: r.combat.getHealth(), serial: r.arsenal.state.serial, cancelled: r.arsenal.totals.cancelled,
    receipts: r.arsenal.store.getRun().actionReceipts, item: r.arsenal.store.getEquipment().toolIds[0],
    pile: r.arsenal.live.rushTarget(), rushed: r.arsenal.totals.rushed, searched: r.arsenal.totals.searches,
  }));
  for (let turn = 0; turn < 2; turn++) {
    const before = await attempt();
    await page.keyboard.down('q');
    try {
      await page.waitForFunction(n => !!r.arsenal.state.cast || r.arsenal.state.serial > 1 ||
        r.arsenal.totals.cancelled > n, before.cancelled);
    } finally {
      await page.keyboard.up('q');
    }
    await page.waitForFunction(() => r.arsenal.state.serial > 1 || !r.arsenal.state.cast);
    const current = await attempt();
    if (current.rushed) break;
    assert.ok(current.hp < before.hp, '抢收不应在未受伤时中断');
    assert.deepEqual(current, { ...before, hp: current.hp, cancelled: before.cancelled + 1 });
  }
  const rushed = await ev(() => r.arsenal.report);
  assert.equal(rushed.totals.rushed, 1, JSON.stringify(rushed.log));
  assert.equal(rushed.totals.searches, 0);
  assert.ok(rushed.actions.some((l) => l.sound === 216));
  console.log('常规翻找及中途读档、抢收、代伤、两击结算、短冲落地付款通过');
}

export async function checkTerrain(api) {
  const { ev, page, shot } = api;
  const run = await depart(
    api,
    4,
    [],
    [['prepare-fixture-2', 'heal'], ['prepare-fixture-3', 'free'], ['prepare-fixture-1']],
  );
  const { press, after, verify, aimEnemy } = run;
  await press('f');
  await after(470);
  assert.equal(await ev(() => r.arsenal.state.serial), 0);
  // Deterministic field fixture. Feed an existing colony's contact into the
  // live exposure clock, as if the keeper stood on it for both frames.
  const active = await ev(() => {
    const zone = r.hosts.getCrystalExposure();
    const id = Object.keys(zone.population).find((k) => zone.population[k].slow > 0 && zone.population[k].damage > 0);
    if (!id) throw Error('缺少减速菌落');
    window.touch = () => zone.contact(id);
    r.events.on('preupdate', window.touch);
    return { ...zone.population[id], id };
  });
  await after(95);
  const base = await ev(() => [r.floorScale, r.combat.getHealth(), r.arsenal.report.hazards]);
  assert.equal(base[0], 1 - active.slow / 100);
  assert.ok(base[1] < 100 && base[2].groundLoss > 0);
  await press('f');
  await after(490);
  assert.ok(await ev(() => r.arsenal.state.freeMs > 0));
  await shot('release', 10);
  await ev(() => { r.events.off('preupdate', window.touch); });
  await after(90);
  await verify();
  const saves = await ev(() => window.saves);
  const result = await restore(api, saves, 'free', async (before) => {
    const restored = await ev(() => {
      const r = (window.r = window.__game.scene.getScene('RiftScene'));
      const zone = r.hosts.getCrystalExposure(),
        host = zone.export().host;
      if (host) r.events.on('preupdate', (window.touch = () => zone.contact(host)));
      return [r.floorScale, host, r.arsenal.state.clock];
    });
    assert.deepEqual(restored.slice(0, 2), [base[0], active.id], '必须在地面首次更新前还原减速');
    assert.equal(before.state.world.hosts.crystalExposure.host, active.id);
  });
  assert.ok(result.log.some((x) => x.includes('脱缚')));
  await ev(() => { r.events.off('preupdate', window.touch); });
  await after(290);
  await aimEnemy();
  // The patrol may never hear the cry on a random map. Approach on foot
  // when necessary and stop before using the original charge. The heal
  // must run while stationary, with a real enemy already in range.
  const inReach = () => r.combat.visibleStrike(() => true)?.victims.length > 0;
  if (!await ev(inReach)) {
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(inReach, null, { timeout: 14500 });
    } finally {
      await page.keyboard.up('w');
    }
    await after(150);
  }
  await page.waitForFunction(inReach, null, { timeout: 14500 });
  await press('g');
  await after(90);
  const delta = await ev(() => [r.combat.getHealth(), r.arsenal.totals.healed]);
  await press('q');
  await after(1780);
  await shot('healed', 40);
  const healed = await ev(() => [r.combat.getHealth(), r.arsenal.totals.healed, r.arsenal.report]);
  assert.ok(healed[1] > delta[1], JSON.stringify(healed[2].log));
  assert.ok(healed[2].costs.blood === 8);
  assert.equal(healed[2].totals.openedTools, 2);
  assert.equal(healed[2].totals.tools, 3);
  assert.equal(await ev(() => r.frameCommit.isBlocked()), false);
  console.log('平地拒绝、地面伤害、脱缚读档、缝肉实际恢复与付款通过');
}
