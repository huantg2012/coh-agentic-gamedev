import assert from 'node:assert/strict';

// The smoke test and the full return/healing test both use a 1152 × 768
// viewport. Read only the position and heading. Move by WASD and dragging.
export function havenControls(page) {
  const wait = n => page.waitForTimeout(n);
  const scene = () =>
    page.evaluate(() => {
      const s = window.__game.scene.getScene('PurificationScene'),
        h = s.chamber;
      return {
        ...s.probeJourneyState(),
        yaw: h.yaw,
        pitch: h.pitch,
        target: h.target,
        visible: h.actor.root.visible,
      };
    });
  // Climb from spawn with real mouse and keyboard events, no relocation.
  // Let the previous step finish braking before computing a new heading.
  // Aiming mid-stride drifts far enough to miss the next ramp landing.
  const stop = () => page.waitForFunction(
    () => window.__game.scene.getScene('PurificationScene').locomotion.pace === 0,
    null, { timeout: 2500 },
  );
  const facePoint = async (x, z) => {
    await stop();
    const { worldPlayer: p, yaw } = await scene();
    const delta = Math.atan2(p.x - x, p.z - z) - yaw;
    const dx = -Math.round(Math.atan2(Math.sin(delta), Math.cos(delta)) / 0.005);
    // Keep the pointer inside the logical viewport during a half-turn.
    for (let left = dx; left !== 0;) {
      const drag = Math.max(-450, Math.min(450, left));
      await page.mouse.move(576, 384);
      await page.mouse.down();
      await page.mouse.move(576 + drag, 384, { steps: 5 });
      await page.mouse.up();
      left -= drag;
    }
    await wait(240);
  };
  const forwardUntil = async (z) => {
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(
        (limit) => window.__game.scene.getScene('PurificationScene').locomotion.getWorldPosition().z < limit,
        z,
        { timeout: 8500 },
      );
    } finally {
      await page.keyboard.up('w');
    }
  };
  const go = async (x, z, adjustments = 4) => {
    await stop();
    const p = (await scene()).worldPlayer;
    const distance = Math.hypot(x - p.x, z - p.z);
    if (distance < 0.115) return;
    await facePoint(x, z);
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(
        ([x, z, dx, dz]) => {
          const movement = window.__game.scene.getScene('PurificationScene').locomotion;
          const at = movement.getWorldPosition();
          const speed = movement.pace;
          // Use the current pace even for a short correction. Walking
          // brakes from 1.18 m/s in .30 s. Leave 1/30 s for key delivery.
          // Project onto the path so a delayed sample past the mark stops
          // the walk instead of waiting to enter a circle already behind us.
          const remaining = (x - at.x) * dx + (z - at.z) * dz;
          const stopping = speed * speed / (2 * 1.18 / .30);
          return remaining <= stopping + speed / 30;
        },
        [x, z, (x - p.x) / distance, (z - p.z) / distance],
        { timeout: 8500 },
      );
    } catch (error) {
      console.error('Missed waypoint', x, z, (await scene()).worldPlayer);
      throw error;
    } finally {
      await page.keyboard.up('w');
    }
    await stop();
    const at = (await scene()).worldPlayer;
    if (Math.hypot(at.x - x, at.z - z) >= 0.115) {
      // A busy browser can deliver keyup late. Correct with a short step.
      assert(adjustments > 0, 'Failed to settle on waypoint ' + [x, z, at.x, at.z]);
      await go(x, z, adjustments - 1);
    }
  };
  const approach = async key => {
    const {
      approach: [x, , z],
      position: [tx, , tz],
    } = await page.evaluate(async (key) => {
      const { LAST_LIGHT_STATIONS } = await import('/src/systems/last-light-layout.ts');
      return LAST_LIGHT_STATIONS.find((s) => s.key === key);
    }, key);
    // Aim just inside the front edge of the interaction zone.
    await go(x + (tx - x) * 0.1, z + (tz - z) * 0.1);
    await facePoint(tx, tz);
    await wait(775);
    assert.equal((await scene()).nearTarget, key === 'offering' ? 'defense' : key);
  };
  return { scene, facePoint, forwardUntil, go, approach };
}


// The title screen resumes a settled run at the hearth. Walk upstairs to
// cultivation and switch to the healing tab using the player's controls.
export async function openHealingFromHearth(page) {
  const {scene, facePoint, forwardUntil} = havenControls(page);
  assert.equal((await scene()).nearTarget, 'rest');
  await facePoint(5.6, -.15);
  await forwardUntil(0);
  await facePoint(8.96, -4.63);
  await forwardUntil(-4.36);
  assert.equal((await scene()).route, 'upper');
  const target = await page.evaluate(async () =>
    (await import('/src/systems/last-light-layout.ts')).LAST_LIGHT_STATIONS.find(s => s.key === 'growth'));
  await facePoint(target.position[0], target.position[2]);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() =>
      window.__game.scene.getScene('PurificationScene').probeJourneyState().nearTarget === 'growth',
      null, {timeout:12000});
  } finally { await page.keyboard.up('w'); }
  await page.waitForTimeout(650);
  assert.equal((await scene()).nearTarget, 'growth');
  await page.keyboard.press('e', {delay:110});
  await page.locator('#growth-panel').waitFor();
  await page.keyboard.press('Tab', {delay:110});
  await page.locator('#healing-confirm-btn').waitFor();
}
