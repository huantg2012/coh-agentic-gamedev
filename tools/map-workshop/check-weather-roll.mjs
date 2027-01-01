import assert from 'node:assert/strict';
import { withRift } from '../crystal/browser.mjs';

// Control only the next seed draw in an isolated browser context. A genuine
// random run may repeat the same weather and should never fail on that basis.
function nextDraw(values) {
  const original = crypto.getRandomValues;
  crypto.getRandomValues = function (array) {
    if (!(array instanceof Uint32Array) || array.length !== values.length)
      return original.call(this, array);
    delete crypto.getRandomValues;
    array.set(values);
    return array;
  };
}

export async function checkWeatherRoll(page, base, save, root) {
  await page.click('[data-stage=weather]');
  await page.waitForSelector('#front-clock:enabled');
  const name = () => page.textContent('#weather-kind');
  assert.equal(await name(), '细雨');
  await page.evaluate(nextDraw, [0]);
  await page.click('#roll-weather');
  assert.equal(await name(), '海雾');
  const { draft } = await save();
  assert.deepEqual(draft, { ...base, weather: draft.weather });
  assert.equal(draft.weather.sky, 'clear');
  await page.click('#undo');
  assert.equal(await name(), '细雨');
  await page.click('#redo');
  assert.equal(await name(), '海雾');
  await page.selectOption('#sky', 'rain');
  assert(Number(await page.inputValue('#intensity')) > 0);
  await page.click('#front-reset');
  assert.deepEqual((await save()).draft, base);
  await page.click('#undo');
  await page.click('#undo');
  assert.equal(await name(), '海雾');
  await page.click('#trial');
  const trial = await (await page.waitForSelector('#trial-window iframe')).contentFrame();
  await trial.waitForFunction(() => window.__mapTrial?.().probe?.elapsedMs > 0);
  assert.deepEqual(await trial.evaluate(() => window.__mapTrial().weather), draft.weather);
  await page.close();
  console.log('地图工坊从细雨重抽到海雾，撤销、恢复底图、导出和草案试玩一致。');

  process.env.DEV_URL = root;
  const read = () => {
    const scene = window.__game.scene.getScene('RiftScene');
    const { signature, generation } = scene.recovery.identity;
    return { signature, seed: generation.requestedSeed, weather: generation.weather };
  };
  await withRift('low', async game => {
    const entry = await game.evaluate(read);
    assert.equal(entry.seed, 156);
    assert.deepEqual(entry.weather, draft.weather);
    // A fresh request on this URL would roll rain. Continuing must keep fog.
    await game.goto(root + '?rift=ruptured-film&seed=156&weatherSeed=156');
    await game.locator('.joint-action:enabled').first().waitFor();
    await game.keyboard.press('Enter', { delay: 85 });
    await game.waitForFunction(() => {
      const scene = window.__game.scene.getScene('RiftScene');
      return scene?.devRuntime && scene.scene.isActive() && !scene.nativeEntryFence?.isActive();
    }, null, { timeout: 90000 });
    assert.deepEqual(await game.evaluate(read), entry);
    console.log('正式出发抽取海雾。继续时即使链接指定细雨，也保持同一份天气和地图。');
  }, {
    browser: page.context().browser(),
    world: 'ruptured-film', seed: 156, weatherSeed: null,
    beforeDeparture: game => game.evaluate(nextDraw, [156, 0]),
    duringDeparture: async game => {
      await game.getByText('海雾，脚步声照常传开。').waitFor();
    },
  });
}
