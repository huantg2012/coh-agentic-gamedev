import assert from 'node:assert/strict';

/** Observe the first controllable frame. No actor, clock or save writes. */
export async function freeze(page) {
  await page.evaluate(() => {
    const game = window.__game;
    function ready() {
      const s = game.scene.getScene('RiftScene');
      // POST_STEP sees the first completed picture before POST_RENDER
      // opens the fence and lets a live step correct a stale HUD.
      if (s?.nativeEntryFence?.isActive() && s.nativeEntryFence.preparedFrame != null) {
        window.__entrySight = {
          reach: s.visibility.getEffectiveRadius(0),
          hud: document.querySelector('.rift-sight-value')?.textContent,
          elapsed: s.devElapsedMs,
        };
      }
      if (
        !s?.devRuntime ||
        !s.scene.isActive() ||
        s.stagedEntry?.isActive() ||
        s.nativeEntryFence?.isActive() ||
        s.entryView.active ||
        !s.arsenal
      )
        return;
      game.events.off('poststep', ready);
      game.loop.sleep();
      window.__fieldReady = true;
    }
    game.events.on('poststep', ready);
  });
}

// Read both the durable checkpoint and the live world. The first
// controllable frame may have advanced by one capped step after load.
function read(mode) {
  const disk = JSON.parse(localStorage.getItem('coh-save-v1')).riftCheckpoint;
  if (mode === 'title') return disk;
  const s = window.__game.scene.getScene('RiftScene');
  const cp = mode === 'after' ? s.recovery.checkpoint : disk;
  const describe = ({ report: r, clock }) => ({
    clock,
    pace: r.pace,
    paid: r.pollution,
    wear: r.totals.wear,
    hits: r.totals.hits,
    full: r.totals.saturatedMs,
    assim: r.totals.assimilation,
    purged: r.totals.purged,
    uses: r.totals.tools,
    kills: r.totals.kills,
    searches: r.totals.searches,
  });
  const store = s.arsenal.store;
  return {
    source: mode === 'after' ? cp : undefined,
    saved: {
      hash: cp.identity.signature,
      sequence: cp.sequence,
      ms: cp.elapsedMs,
      v: cp.identity.generation.contentDefinition.hunt.version,
      ...describe(cp.state.combat.field),
      p: cp.state.chaos.value,
      pursuing: cp.state.chaos.chasingEnemyIds,
      titan: cp.state.world.titan,
    },
    now: {
      hash: s.recovery.identity.signature,
      sightClock: s.visibility.lightEaterState.elapsedMs,
      fieldClock: s.devElapsedMs,
      sightScale: s.fieldSightScale,
      ...describe(s.arsenal.capture()),
      p: s.chaos.getValue(),
      peak: s.chaos.getPeak(),
      pursuing: s.chaos.exportRuntimeState().chasingEnemyIds,
      hp: s.combat.getHealth(),
      position: s.player.getPosition(),
      fuel: s.search.getCarriedKindling(),
      load: store.getCarryWeight(),
      tools: store.getEquipment().toolIds,
      titan: s.titan?.exportState(),
    },
  };
}

export async function checkResume(page, job) {
  const before = await page.evaluate(read, 'before');
  assert.equal(before.saved.v, 2);
  assert(before.now.clock >= before.saved.clock && before.now.clock - before.saved.clock <= 500);
  await page.reload();
  await page.waitForFunction(() => window.__game?.scene.isActive('MainMenuScene'));
  await page.locator('.joint-action:enabled').first().waitFor();
  // Visibility loss and pagehide both force a checkpoint. Its sequence
  // may be ahead of the periodic commit by one or more writes. Compare
  // every saved field against the actual bytes the title screen loaded.
  const saved = await page.evaluate(read, 'title');
  assert(saved.sequence > before.saved.sequence && saved.runId);
  assert.equal(saved.elapsedMs, before.now.clock);
  assert.deepEqual(saved.state.combat.field.report.pace, before.now.pace);
  await freeze(page);
  await page.keyboard.press('Enter', { delay: 85 });
  await page.waitForFunction(() => window.__fieldReady);
  const after = await page.evaluate(read, 'after');
  const first = await page.evaluate(async () => {
    const { metresText, riftMetres } = await import('/src/config/rift-distance.ts');
    const { reach, hud, elapsed } = window.__entrySight;
    return { elapsed, hud, metres: riftMetres(reach), expected: metresText(reach) };
  });
  assert.equal(first.elapsed, saved.elapsedMs, '恢复视距不应提前推进时间');
  assert.equal(first.hud, first.expected, '续档首帧的视距应与存档对应');
  assert.deepEqual(after.source, saved, '标题页没有恢复同一帧');
  for (const view of [before.now, after.now]) {
    assert.equal(view.sightClock, view.fieldClock, '影响锁定的雾没有跟随行程时间');
    assert.equal(view.sightScale, (saved.identity.generation.gradeDefinition.fieldSightPercent ?? 100) / 100);
  }
  const result = {
    job,
    priorSequence: before.saved.sequence,
    checkpoint: after.saved,
    before: before.now,
    first,
    after: after.now,
  };
  validateResume(result);
  return result;
}

export function validateResume({ job, priorSequence, checkpoint, before: a, after: b }) {
  assert(checkpoint.v === 2 && checkpoint.sequence > priorSequence && checkpoint.ms === a.clock);
  for (const [key, value] of Object.entries(checkpoint)) {
    if (!['sequence', 'ms', 'v'].includes(key))
      assert.deepEqual(value, a[key], job.tag + ' ' + key + ' 退出前');
  }
  if (job.resumeAt === 'chase') {
    assert(a.pursuing.length && a.pace.pursuitMs > 0);
    assert(a.pace.leak > 0 && a.pace.hunger > 0);
  } else if (job.resumeAt === 'purge') {
    assert(
      a.pace.firstFullMs > 0 && a.full > 4900 && a.assim > 0 && a.purged > 0 && a.peak === 100 && a.p < 100,
    );
  } else assert(a.titan?.strikes?.length);

  const delta = b.clock - a.clock;
  assert(delta >= 0 && delta <= 100.001);
  for (const k of [
    'hash',
    'wear',
    'hits',
    'kills',
    'uses',
    'purged',
    'searches',
    'fuel',
    'load',
    'tools',
    'hp',
    'assim',
    'full',
    'pursuing',
    'titan',
  ]) {
    assert.deepEqual(b[k], a[k], job.tag + ' ' + k);
  }
  for (const k of ['hunger', 'sacrifice', 'firstFullMs']) assert.equal(a.pace[k], b.pace[k]);
  assert(Math.abs(b.pace.pursuitMs - a.pace.pursuitMs - (a.pursuing.length ? delta : 0)) < 0.001);
  assert(b.pace.leak >= a.pace.leak && b.pace.leak - a.pace.leak <= delta / 1000 + 0.001);
  assert(Math.abs(b.p - a.p - (b.paid.natural - a.paid.natural)) < 1e-6);
  assert(Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y) < 1);
  console.log('PASS', job.tag, a.hash, 'at', a.clock, 'resumed +', delta, 'ms');
}
