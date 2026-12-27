import assert from 'node:assert/strict';

export async function checkWeaponStudy({ page, goto, click, wait, shot, loc, size }) {
  const route = 'weapon-motion.html?weapon=claw_hammer';
  const old = 'model-showroom.html?study=workshop&model=outfit%2Fclaw_hammer&stage=animation&view=attack';
  const time = async () => Number(await loc('#timeline').inputValue());
  const at = async (t) => assert.ok(Math.abs((await time()) - t) < 1e-5, '期望时间 ' + t);
  const cue = (label) => page.locator('#strike-cues').getByRole('button', { name: label }).click();
  const pick = (i) => loc('#clip').selectOption(String(i));
  const hasInk = () => loc('#joints').evaluate(async (canvas) => {
    // The trace button reveals the layer immediately. Its pixels arrive
    // in the workshop's next draw, even when playback is paused.
    await new Promise(requestAnimationFrame);
    return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((v) => v !== 0);
  });
  await goto('launcher.html');
  assert.equal(await loc('.tool.motion strong').innerText(), '武器动作工坊');
  await goto(route + '&draft=0&bones=1&speed=0.25');
  await wait('#strike-info', 65000);
  await page.waitForFunction(() => document.querySelector('#timeline').valueAsNumber > 0);
  assert.equal(await loc('#bones').textContent(), '骨架 · 38');
  assert.equal(await hasInk(), true);
  const rect = await loc('#timeline').boundingBox();
  await page.mouse.move(rect.x + rect.width * 0.2, rect.y + 10);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.5, rect.y + 10, { steps: 5 });
  await page.mouse.up();
  assert.equal(await loc('#play').textContent(), '播放');
  assert.ok(Math.abs((await time()) - 0.275) < 0.004);
  await cue('锤头最高');
  assert.ok((await time()) > 0 && (await time()) < 0.176);
  await cue('命中');
  await at(0.176);
  assert.match(await loc('#strike-phase').textContent(), /命中停顿/);
  const angle = await loc('#elbow-angle').textContent();
  assert.match(angle, /右肘 \d+\.\d°/);
  await click('#trace');
  await shot('hammer-impact');
  await click('#hammer-draft');
  await at(0.267);
  assert.equal(await loc('#play').textContent(), '播放');
  const strike = await loc('#elbow-angle').textContent();
  assert.match(strike, /右肘 14\d\.\d°/);
  await shot('hammer-draft-impact');
  await cue('停顿结束');
  await at(0.295);
  assert.equal(await loc('#elbow-angle').textContent(), strike);
  await pick(1);
  await at(0.295);
  assert.notEqual(await loc('#elbow-angle').textContent(), strike);
  await cue('挥空');
  assert.equal(await loc('#elbow-angle').textContent(), strike);
  await pick(2);
  await cue('命中');
  await at(0.957);
  assert.equal(await loc('#elbow-angle').textContent(), strike);
  await click('#hammer-game');
  await at(0.726);
  await pick(0);
  await cue('命中');
  assert.equal(await loc('#elbow-angle').textContent(), angle);
  await cue('停顿结束');
  await at(0.203);
  assert.equal(await loc('#elbow-angle').textContent(), angle);
  await pick(1);
  await at(0.203);
  assert.notEqual(await loc('#elbow-angle').textContent(), angle);
  await click('#arm-side');
  await click('#arm-only');
  await loc('#eye-frame').waitFor({ state: 'hidden' });
  await shot('hammer-side');
  await click('#previous');
  await at(12 / 60);
  await page.keyboard.press('ArrowRight');
  await at(13 / 60);
  await click('#expand');
  await shot('hammer-large');
  assert.ok(await loc('#eye-frame').isHidden());
  await page.keyboard.press('Escape');
  assert.ok(await loc('#ledger').isVisible());
  await click('#reset');
  await wait('#eye-frame');
  assert.equal(await loc('#arm-only').getAttribute('aria-pressed'), 'false');
  await pick(2);
  await cue('命中');
  await at(0.726);
  assert.match(await loc('#strike-phase').textContent(), /第 2 击/);
  await pick(3);
  await cue('命中');
  await at(0.1408);
  await click('#bones');
  assert.ok(await loc('#joints').isVisible());
  await click('#trace');
  assert.ok(await loc('#joints').isHidden());
  await page.goto(await loc('#archive').evaluate(a => a.href));
  await wait('#file3d');
  await wait('#clip');
  assert.deepEqual(await page.locator('#clip option').allTextContents(), ['命中', '挥空', '连续出手', '攻速提高']);
  assert.ok(await loc('#strike-info').isHidden());
  await click('#live');
  await wait('#turn:enabled');
  assert.ok(await loc('#motion').isHidden());
  assert.match(await loc('#attack').getAttribute('href'), /weapon-motion.html\?weapon=claw_hammer/);
  await click('[data-stage=review]');
  await click('#assets button:last-child');
  await wait('#picture');
  await click('#attack');
  await wait('#hammer-triple[aria-pressed=true]');
  assert.equal(await page.locator('#weapons [data-weapon]').count(), 28);
  assert.equal(await page.locator('#weapons [data-weapon=baton]').count(), 0);
  assert.equal(await page.locator('#motion-versions button').count(), 11);
  assert.deepEqual(await page.locator('#events small:last-child').allTextContents(),
    ['末速 12.77 m/s', '末速 10.88 m/s', '末速 15.33 m/s']);
  await click('#hammer-game');
  await size(1100, 740);
  await cue('命中');
  await shot('hammer-narrow');
  await size(1280, 900);
  await shot('hammer-panel');
  assert.ok((await loc('#stage').boundingBox()).width >= 640);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await loc('#timeline').press('ArrowLeft');
  await at(10 / 60);
  await loc('#timeline').press('Space');
  assert.equal(await loc('#play').textContent(), '暂停');
  await goto(old + '&clip=1&at=0.202&bones=0&trace=1');
  await wait('#strike-info', 65000);
  await at(0.202);
  assert.equal(await loc('#clip').inputValue(), '1');
  assert.equal(await loc('#play').textContent(), '播放');
  assert.equal(await loc('#bones').getAttribute('aria-pressed'), 'false');
  assert.equal(await loc('#trace').getAttribute('aria-pressed'), 'true');
  assert.equal(new URL(page.url()).pathname, '/weapon-motion.html');
  await goto(old + '&draft=1&bones=0&at=0.267');
  await wait('#hammer-draft', 65000);
  await at(0.267);
  assert.equal(await loc('#speed').inputValue(), '1');
  assert.equal(await loc('#elbow-angle').textContent(), strike);
  assert.equal(await loc('#hammer-draft').getAttribute('aria-pressed'), 'true');
  assert.ok(await loc('#joints').isHidden());
  await shot('hammer-draft-panel');
  await click('#hammer-heavy');
  await at(0.394);
  const heavy = await loc('#elbow-angle').textContent();
  assert.notEqual(heavy, strike);
  assert.equal(await loc('#strike-pad').getAttribute('aria-pressed'), 'true');
  await shot('hammer-heavy-contact');
  await cue('停顿结束');
  await at(0.442);
  assert.equal(await loc('#elbow-angle').textContent(), heavy);
  await click('#strike-pad');
  await at(0.442);
  await click('#next');
  await at(27 / 60);
  assert.notEqual(await loc('#elbow-angle').textContent(), heavy);
  await pick(1);
  assert.ok(await loc('#strike-pad').isHidden());
  await cue('挥空');
  await at(0.394);
  assert.equal(await loc('#elbow-angle').textContent(), heavy);
  await pick(2);
  await cue('命中');
  await at(1.424);
  assert.equal(await loc('#elbow-angle').textContent(), heavy);
  await pick(3);
  await cue('命中');
  await at(0.3152);
  assert.equal(await loc('#elbow-angle').textContent(), heavy);
  await click('#hammer-draft');
  await at(0.2136);
  await goto(route + '&draft=2&bones=0');
  await wait('#strike-pad', 65000);
  assert.equal(await loc('#hammer-heavy').getAttribute('aria-pressed'), 'true');
  assert.equal(await loc('#speed').inputValue(), '1');
  assert.equal(await loc('#play').textContent(), '暂停');
  await cue('锤头最高');
  assert.ok((await time()) > 0.30 && (await time()) < 0.33);
  await shot('hammer-heavy-windup');
  await cue('入画');
  assert.ok((await time()) > 0.34 && (await time()) < 0.36);
  await click('#arm-side');
  await click('#bones');
  await click('#trace');
  await shot('hammer-heavy-side');
  await cue('命中');
  await at(0.394);
  await click('#hammer-draft');
  await pick(3);
  await cue('命中');
  await at(0.2136);
  assert.equal(await loc('#elbow-angle').textContent(), strike);
  await goto(route + '&draft=2&side=1&trace=1&bones=1&at=0.394');
  await wait('#strike-pad', 65000);
  await loc('#eye-frame').waitFor({ state: 'hidden' });
  await at(0.394);
  assert.equal(await loc('#elbow-angle').textContent(), heavy);
  await click('#next');
  await click('#previous');
  await cue('命中');
  assert.equal(await loc('#elbow-angle').textContent(), heavy);
  await shot('hammer-heavy-side-contact');
  await click('#hammer-drive');
  await at(0.394);
  const driven = await loc('#elbow-angle').textContent();
  assert.match(driven, /右肘 15\d\.\d°/);
  await cue('肩最高');
  const shoulder = await time();
  await cue('肘最高');
  const elbow = await time();
  await cue('拳最高');
  const grip = await time();
  await cue('锤头最高');
  const face = await time();
  assert.ok(shoulder < elbow && elbow < grip && grip < face && face < 0.394);
  await shot('hammer-drive-side');
  await click('#hammer-heavy');
  await at(face);
  await cue('肘最高');
  assert.ok((await time()) > face);
  await click('#hammer-drive');
  await cue('入画');
  assert.ok((await time()) > face && (await time()) < 0.394);
  await cue('停顿结束');
  await at(0.442);
  assert.equal(await loc('#elbow-angle').textContent(), driven);
  for (const [index, seconds] of [[1, 0.394], [2, 1.424], [3, 0.3152]]) {
    await pick(index);
    await cue(index === 1 ? '挥空' : '命中');
    await at(seconds);
    assert.equal(await loc('#elbow-angle').textContent(), driven);
  }
  await goto(route + '&draft=3&bones=0&at=0.394');
  await wait('#hammer-drive', 65000);
  assert.equal(await loc('#hammer-drive').getAttribute('aria-pressed'), 'true');
  assert.equal(await loc('#elbow-angle').textContent(), driven);
  assert.equal(await loc('#strike-pad').getAttribute('aria-pressed'), 'true');
  assert.equal(await loc('#strike-cues').getByText('肘最高').count(), 0);
  await shot('hammer-drive-contact');
  await click('#bones');
  await cue('肘最高');
  await at(elbow);
  await size(1280, 988);
  await goto(route + '&draft=3&side=1&bones=1&rightOnly=1&at=0.300');
  await wait('#hammer-drive', 65000);
  await at(0.300);
  await cue('锤头最高');
  await at(face);
  await shot('hammer-drive-crest');
  const lines = page.locator('#velocity-plot polyline');
  const keys = page.locator('#velocity-keys button');
  const readSpeeds = async () => (await keys.locator('b').allTextContents()).map(Number);
  const beforeContact = (offsets, rate = 1) => loc('#timeline').evaluate((slider, { offsets, rate }) => {
    const contact = slider.value;
    const samples = offsets.map(ms => {
      slider.valueAsNumber = Number(contact) - ms / (1000 * rate);
      slider.dispatchEvent(new Event('input'));
      return Array.from(document.querySelectorAll('#velocity-keys b'), b => Number(b.textContent));
    });
    slider.value = contact;
    slider.dispatchEvent(new Event('input'));
    return samples;
  }, { offsets, rate });
  const approachSpeed = async () => (await beforeContact([.5]))[0][3];
  await wait('#velocity-plot');
  assert.equal(await lines.count(), 4);
  const peaks = [];
  for (let j = 0; j < 4; j++) {
    await keys.nth(j).click();
    const t = await time(), v = (await readSpeeds())[j];
    assert.match(await keys.nth(j).innerText(), new RegExp((t * 1000).toFixed(1) + ' ms'));
    peaks.push([t, v]);
  }
  console.log('V3 · 肩、肘、握点、锤面速度峰值 (s, m/s)', peaks);
  assert.ok(peaks.every(([t, v], j) => t < 0.394 && v > 0 &&
    (!j || (t > peaks[j - 1][0] && v > peaks[j - 1][1]))));
  await shot('hammer-speeds');
  await cue('命中');
  assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  await click('#next');
  assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  await pick(1);
  assert.ok((await readSpeeds())[3] > 0);
  await pick(2);
  await cue('命中');
  await at(1.424);
  assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  await pick(3);
  await keys.nth(3).click();
  await at(peaks[3][0] / 1.25);
  assert.ok(Math.abs((await readSpeeds())[3] - peaks[3][1] * 1.25) < 0.02);
  await pick(0);
  await loc('#speed').selectOption('0.25');
  await keys.nth(3).click();
  assert.equal((await readSpeeds())[3], peaks[3][1]);
  await click('#play');
  const graph = await loc('#velocity-plot').boundingBox();
  const pixel = t => graph.x + 40 + (graph.width - 60) * t / 1.03;
  await page.mouse.move(pixel(.31), graph.y + 30);
  await page.mouse.down();
  await page.mouse.move(pixel(.23), graph.y + 60, { steps: 3 });
  await page.mouse.up();
  assert.ok(Math.abs((await time()) - .23) < .002);
  assert.equal(await loc('#play').textContent(), '播放');
  await click('#previous');
  await at(13 / 60);
  const cursor = loc('#velocity-plot g');
  const x = async () => Number((await cursor.getAttribute('transform')).match(/[\d.]+/)[0]);
  assert.ok(Math.abs(await x() - pixel(13 / 60) + graph.x) < 1);
  await click('#hammer-heavy');
  assert.notEqual((await keys.nth(3).innerText()).includes(String(peaks[3][1])), true);
  await click('#velocity');
  assert.ok(await loc('#velocity-panel').isHidden());
  await click('#velocity');
  await click('#hammer-drive');
  await keys.nth(2).click();
  await size(1100, 740);
  await shot('hammer-speed-narrow');
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await goto(route + '&draft=4&side=1&rightOnly=1&bones=1&at=0.3765');
  await wait('#velocity-plot polyline', 65000);
  assert.equal(await loc('#hammer-release').getAttribute('aria-pressed'), 'true');
  await at(.3765);
  const revised = await readSpeeds();
  await click('#hammer-drive');
  await at(.3765);
  const original = await readSpeeds();
  assert.deepEqual(revised.slice(0, 2), original.slice(0, 2));
  assert.ok(revised[3] > original[3]);
  await click('#hammer-release');
  await at(.3765);
  assert.deepEqual(await readSpeeds(), revised);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await size(1280, 988);
  await shot('hammer-release-side');
  // Sample the same timeline used for scrubbing. A later peak alone
  // cannot rule out a second burst between the grip peak and contact.
  const release = await loc('#timeline').evaluate(slider => {
    const values = document.querySelectorAll('#velocity-keys b');
    return Array.from({ length: 64 }, (_, i) => {
      slider.valueAsNumber = (330.5 + i) / 1000;
      slider.dispatchEvent(new Event('input'));
      return [Number(values[2].textContent), Number(values[3].textContent)];
    });
  });
  const gripPeak = Math.max(...release.map(([hand]) => hand));
  assert.ok(gripPeak > release[0][0] && gripPeak > release.at(-1)[0]);
  assert.ok(release.every(([, head], i) => !i || head >= release[i - 1][1]));
  assert.ok(release.at(-1)[1] > 15);
  await cue('命中');
  await at(.394);
  assert.equal(await loc('#elbow-angle').textContent(), driven);
  assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  await pick(1);
  assert.ok((await readSpeeds())[3] > 15);
  await pick(2);
  await cue('命中');
  await at(1.424);
  assert.equal(await loc('#elbow-angle').textContent(), driven);
  await pick(3);
  await keys.nth(3).click();
  await at(.3935 / 1.25);

  await goto(route + '&draft=5&hand=R&contacts=1&bones=0&at=0.394&focus=1');
  await wait('#hammer-grip[aria-pressed=true]', 65000);
  await wait('#grip-readout');
  assert.equal(await loc('#expand').textContent(), '退出放大');
  await at(.394);
  await wait('#velocity-plot polyline');
  const readAngles = async () => (await keys.locator('b').allTextContents()).map(v => parseFloat(v));
  const gap = async () => (await page.locator('#grip-distances b').allTextContents()).map(Number);
  const checkGrip = async () => {
    const gaps = await gap();
    assert.equal(gaps.length, 6);
    assert.ok(gaps.every(x => Number.isFinite(x) && x < 1.5));
  };
  const dynamic = await readAngles();
  assert.ok(dynamic[0] < 16 && Math.abs(dynamic[1] - 70) < .1 && dynamic[2] < 10);
  assert.equal(await lines.count(), 4);
  await checkGrip();
  assert.ok(await hasInk());
  await shot('hammer-grip-contact');
  const little = page.locator('#grip-distances button').nth(3);
  await little.click();
  assert.equal(await little.getAttribute('aria-pressed'), 'true');
  await click('#hammer-release');
  await at(.394);
  const rigid = await readAngles();
  assert.ok(rigid[0] > 39 && rigid[1] === 90 && (await gap())[3] < -6);
  await click('#hammer-grip');
  assert.deepEqual(await readAngles(), dynamic);
  await little.click();
  assert.equal(await little.getAttribute('aria-pressed'), 'false');
  await click('#flip-hand');
  await click('#contacts');
  assert.ok(await loc('#joints').isHidden());
  await shot('hammer-grip-palm');
  const angleBox = await loc('#velocity-plot').boundingBox();
  const scrubbing = t => angleBox.x + 40 + (angleBox.width - 60) * t / 1.03;
  await page.mouse.move(scrubbing(.394), angleBox.y + 34);
  await page.mouse.down();
  await page.mouse.move(scrubbing(.308), angleBox.y + 50, { steps: 3 });
  await page.mouse.up();
  assert.ok(Math.abs((await time()) - .308) < .002);
  assert.ok((await readAngles())[1] > 91);
  await click('#focus-left');
  await click('#contacts');
  assert.match(await loc('#grip-stats').textContent(), /左腕/);
  assert.match(await loc('#elbow-angle').textContent(), /左肘/);
  await checkGrip();
  await shot('hammer-grip-lantern');
  await click('#focus-left');
  await wait('#eye-frame');
  assert.match(await loc('#elbow-angle').textContent(), /右肘/);
  await click('#focus-left');
  await click('#reset');
  await wait('#eye-frame');
  assert.equal(await loc('#focus-left').getAttribute('aria-pressed'), 'false');
  await cue('命中');
  await click('#contacts');
  await click('#angles');
  await size(1440, 1100);
  await shot('hammer-grip-eye');
  await click('#angles');
  await pick(1);
  await at(.394);
  await pick(2);
  await cue('命中');
  await at(1.424);
  assert.equal((await readAngles())[1], dynamic[1]);
  await pick(3);
  await cue('命中');
  await at(.394 / 1.25);
  assert.deepEqual(await readAngles(), dynamic);
  await click('#velocity');
  assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  await keys.nth(3).click();
  await at(.3935 / 1.25);
  await size(1280, 844);
  await click('#angles');
  await click('#focus-right');
  await click('#contacts');
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await shot('hammer-grip-detail');

  // Compare the silhouette from the right elbow preset with the exact
  // contact time and camera held constant across V5 and V6.
  await size(1440, 1100);
  await goto(route + '&draft=6&elbow=1&bones=1&at=.394&focus=1&angles=0&velocity=0');
  await wait('#hammer-sink[aria-pressed=true]', 65000);
  await wait('#elbow-height');
  await at(.394);
  assert.ok(await loc('#eye-frame').isHidden());
  const lowered = await loc('#elbow-height').innerText();
  assert.match(lowered, /肘低于肩|肘与肩齐平/);
  await shot('hammer-sink-elbow');
  await click('#hammer-grip');
  await at(.394);
  assert.equal(await loc('#elbow-height').innerText(), '肘高于肩 5.9 cm');
  await shot('hammer-grip-elbow');
  await click('#angles');
  assert.deepEqual(await readAngles(), dynamic);
  await click('#hammer-sink');
  await at(.394);
  const sunk = await readAngles();
  assert.ok(sunk[0] < dynamic[0] && sunk[1] < 60);
  assert.deepEqual(sunk.slice(2), dynamic.slice(2));
  await cue('停顿结束');
  await at(.442);
  // The right hand holds on contact. The lantern continues to swing just
  // as it does at this time in V5, while the fingers stay on the bail.
  const held = await readAngles();
  assert.deepEqual(held.slice(0, 2), sunk.slice(0, 2));
  assert.notEqual(held[2], sunk[2]);
  await click('#hammer-grip');
  assert.deepEqual((await readAngles()).slice(2), held.slice(2));
  await click('#hammer-sink');
  await pick(1);
  await cue('挥空');
  await at(.394);
  assert.deepEqual(await readAngles(), sunk);
  await pick(2);
  await cue('命中');
  await at(1.424);
  assert.deepEqual(await readAngles(), sunk);
  await pick(3);
  await cue('命中');
  await at(.394 / 1.25);
  assert.deepEqual(await readAngles(), sunk);
  await click('#velocity');
  await keys.nth(3).click();
  await at(.3935 / 1.25);
  await pick(0);
  await cue('命中');
  // Sample V6 from 156.5 ms to its last pre-impact chord. The sequence
  // may change the wind-up, but this part of the drive must survive intact.
  const offsets = [237.5, 207.5, 177.5, 147.5, 117.5, 87.5, 57.5, 37.5, 21.5, 9.5, .5];
  const overhead = await beforeContact(offsets);
  await click('#velocity');
  await click('#bones');
  assert.ok(await loc('#elbow-height').isHidden());
  await click('#reset');
  await wait('#eye-frame');
  await shot('hammer-sink-eye');
  await click('#arm-elbow');
  await loc('#eye-frame').waitFor({ state: 'hidden' });
  await click('#bones');
  assert.equal(await loc('#elbow-height').innerText(), lowered);
  await size(1280, 900);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));

  // The forehand is a stand-alone take. Keep the same clip IDs for links
  // and compare either half of an older pair with the matching single.
  await size(1440, 1050);
  const forehand = route + '&draft=7&focus=1';
  await goto(forehand);
  await wait('#hammer-forehand[aria-pressed=true]', 65000);
  await wait('#eye-frame');
  assert.equal(await loc('#speed').inputValue(), '1');
  assert.equal(await loc('#play').textContent(), '暂停');
  assert.ok(await loc('#joints').isHidden() && await loc('#velocity-panel').isHidden());
  assert.deepEqual(await page.locator('#clip option').allTextContents(), ['命中', '挥空', '攻速 ×1.25']);
  await cue('命中');
  const impact = await time();
  assert.ok(impact > 0 && impact < .394);
  assert.ok(await loc('#strike-pad').isVisible());
  await shot('hammer-forehand-eye');
  for (const [label, slot] of [['挥空', '1'], ['命中', '0']]) {
    await click('#hammer-sink');
    await at(.394);
    await pick(2);
    await cue(label);
    await click('#hammer-forehand');
    await at(impact);
    assert.equal(await loc('#clip').inputValue(), slot);
  }
  await click('#angles');
  const contactAngles = await readAngles();
  await cue('停顿结束');
  const releaseAt = await time();
  assert.ok(releaseAt > impact);
  const stopAngles = await readAngles();
  assert.deepEqual(stopAngles.slice(0, 2), contactAngles.slice(0, 2));
  assert.notDeepEqual(stopAngles.slice(2), contactAngles.slice(2));
  await click('#hammer-sink');
  await at(.442);
  await click('#hammer-forehand');
  await at(releaseAt);
  await cue('命中');
  await click('#contacts');
  await click('#focus-right');
  await checkGrip();
  await click('#focus-left');
  await checkGrip();
  await click('#reset');
  await click('#contacts');
  await click('#velocity');
  assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  const faceSpeed = await approachSpeed();
  await pick(1);
  await at(impact);
  assert.ok((await readSpeeds())[3] > 0);
  await cue('随挥最左');
  assert.ok((await time()) > impact);
  await click('#trace');
  await click('#bones');
  await click('#arm-side');
  assert.ok(await hasInk());
  await shot('hammer-forehand-path');
  await pick(3);
  await cue('命中');
  await at(impact / 1.25);
  // Capture the frame link without touching the host clipboard.
  async function copyLink() {
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async url => { window.copiedLink = url; } },
        configurable: true,
      });
      window.copiedLink = undefined;
    });
    await click('#copy');
    return page.evaluate(() => window.copiedLink);
  }
  const copied = await copyLink();
  assert.equal(new URL(copied).searchParams.get('side'), '1');
  await click('#hammer-sink');
  await at(.394 / 1.25);
  await size(1280, 900);
  await page.goto(copied, { waitUntil: 'domcontentloaded' });
  await wait('#hammer-forehand[aria-pressed=true]', 65000);
  assert.ok(await loc('#eye-frame').isHidden());
  assert.equal(await loc('#trace').getAttribute('aria-pressed'), 'true');
  assert.equal(await loc('#clip').inputValue(), '3');
  await at(impact / 1.25);
  await click('#angles');
  assert.deepEqual(await readAngles(), contactAngles);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await goto(forehand + '&clip=2&at=' + impact);
  await wait('#hammer-forehand[aria-pressed=true]', 65000);
  assert.equal(await loc('#clip').inputValue(), '0');
  await at(impact);

  // The backhand uses the fork. Switching versions must change both
  // the trajectory and the fourth readout, including on paused frames.
  await size(1440, 1050);
  await goto(route + '&draft=8&focus=1');
  await wait('#hammer-backhand[aria-pressed=true]', 65000);
  await wait('#eye-frame');
  assert.equal(await loc('#speed').inputValue(), '1');
  // This take starts across the body but ends in neutral guard. The
  // solo preview must not jump straight back to its low starting pose.
  assert.equal(await loc('#repeat').getAttribute('aria-pressed'), 'false');
  const endOfTake = () => page.waitForFunction(() => {
    const slider = document.querySelector('#timeline');
    return slider.valueAsNumber === Number(slider.max);
  });
  await endOfTake();
  assert.equal(await loc('#play').textContent(), '播放');
  await pick(1);
  assert.equal(await loc('#play').textContent(), '暂停');
  await click('#repeat');
  assert.equal(await loc('#repeat').getAttribute('aria-pressed'), 'true');
  await pick(0);
  assert.ok(await loc('#joints').isHidden() && await loc('#velocity-panel').isHidden());
  await cue('羊角最低');
  const low = await time();
  await cue('命中');
  const hook = await time();
  assert.ok(low < hook);
  assert.ok(await loc('#strike-pad').isVisible());
  await shot('hammer-backhand-eye');
  await click('#velocity');
  await click('#trace');
  assert.equal(await loc('#trace').textContent(), '羊角轨迹');
  assert.ok(await hasInk());
  assert.equal(await keys.nth(3).locator('span').textContent(), '羊角');
  assert.match(await loc('#velocity-plot').getAttribute('aria-label'), /羊角/);
  assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  const clawSpeed = await approachSpeed();
  await click('#hammer-forehand');
  await at(impact);
  assert.equal(await loc('#repeat').getAttribute('aria-pressed'), 'true');
  assert.match(await keys.nth(3).getAttribute('title'), /平锤面/);
  assert.equal(await loc('#trace').textContent(), '锤头轨迹');
  await click('#hammer-backhand');
  await at(hook);
  assert.equal(await loc('#repeat').getAttribute('aria-pressed'), 'false');
  await pick(1);
  await at(hook);
  assert.ok((await readSpeeds())[3] > 0);
  assert.match(await keys.nth(3).getAttribute('title'), /羊角/);
  await cue('随挥最右');
  assert.ok((await time()) > hook);
  await shot('hammer-backhand-path');
  await click('#trace');
  await cue('挥空');
  await click('#angles');
  const hooked = await readAngles();
  await pick(0);
  assert.deepEqual(await readAngles(), hooked);
  await cue('停顿结束');
  const unhooked = await readAngles();
  assert.deepEqual(unhooked.slice(0, 2), hooked.slice(0, 2));
  assert.notDeepEqual(unhooked.slice(2), hooked.slice(2));
  await pick(3);
  await cue('命中');
  await at(hook / 1.25);
  assert.deepEqual(await readAngles(), hooked);
  await click('#contacts');
  await click('#focus-left');
  await checkGrip();
  await click('#focus-right');
  await checkGrip();
  const clawLink = await copyLink();
  await page.goto(clawLink, { waitUntil: 'domcontentloaded' });
  await wait('#hammer-backhand[aria-pressed=true]', 65000);
  await wait('#grip-readout');
  await at(hook / 1.25);
  assert.equal(await loc('#clip').inputValue(), '3');
  assert.equal(await loc('#focus-right').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await readAngles(), hooked);

  // A connected forehand and return share a clock. Strike times can
  // depend on the preceding outcome. Compare the same branch at each rate.
  await goto(route + '&draft=9&hits=11&rate=1&focus=1&at=0');
  await wait('#hammer-pair[aria-pressed=true]', 65000);
  await wait('#eye-frame');
  assert.ok(await loc('#clip').isHidden() && await loc('#velocity-panel').isHidden());
  assert.ok(await loc('#combo-loop').isHidden());
  const outcomes = () => page.locator('button[id^=combo-hit-]:visible').evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-pressed') === 'true' ? '1' : '0').join(''));
  const comboRate = loc('#combo-rate');
  const checkOverhead = async (rate = 1) => {
    const rows = await beforeContact(offsets, rate);
    for (const [k, row] of rows.entries()) {
      assert.equal(row.length, 4);
      row.forEach((v, j) => assert.ok(Math.abs(v - overhead[k][j] * rate) < .02,
        '第 3 击相对 V6 偏差过大，接触前 ' + offsets[k] + ' ms，通道 ' + j + '，' + v + ' m/s'));
    }
  };
  const checkStrikes = async (hits, loop = false) => {
    assert.equal(await outcomes(), hits);
    let last = 0;
    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i] === '1';
      await cue((i + 1) + (hit ? ' 命中' : ' 挥空'));
      const t = await time();
      assert.ok(t > last);
      if (!i && !loop) await at(impact);
      last = t;
      assert.match(await keys.nth(3).locator('span').textContent(), i === 1 ? /羊角/ : /锤面/);
      if (i === 2) await checkOverhead();
      else assert.ok(Math.abs((await approachSpeed()) - (i === 1 ? clawSpeed : faceSpeed)) < .02);
      if (hit) assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
      else assert.ok((await readSpeeds())[3] > 0);
      assert.equal(await loc('#strike-cues').getByText((i + 1) + ' 停顿结束').count(), hit ? 1 : 0);
    }
    return last;
  };
  await click('#velocity');
  await click('#trace');
  await checkStrikes('11');
  assert.ok(await hasInk());
  await shot('hammer-pair-contacts');
  await click('#combo-hit-2');
  await checkStrikes('10');
  await click('#combo-hit-1');
  await checkStrikes('00');
  await click('#combo-hit-2');
  const second = await checkStrikes('01');
  for (const rate of [.8, 1.25]) {
    await comboRate.selectOption(String(rate));
    await at(second / rate);
    assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
  }
  await click('#angles');
  const pairAngles = await readAngles();
  assert.deepEqual(pairAngles.slice(0, 2), hooked.slice(0, 2));
  await click('#hammer-backhand');
  await at(hook / 1.25);
  await click('#hammer-pair');
  await at(second / 1.25);
  assert.equal(await outcomes(), '01');
  assert.equal(await comboRate.inputValue(), '1.25');
  assert.deepEqual(await readAngles(), pairAngles);
  await loc('#speed').selectOption('0.5');
  await click('#repeat');
  const pairLink = await copyLink();
  assert.equal(new URL(pairLink).searchParams.has('clip'), false);
  await size(1280, 900);
  await page.goto(pairLink, { waitUntil: 'domcontentloaded' });
  await wait('#hammer-pair[aria-pressed=true]', 65000);
  await at(second / 1.25);
  assert.equal(await outcomes(), '01');
  assert.equal(await comboRate.inputValue(), '1.25');
  assert.equal(await loc('#speed').inputValue(), '0.5');
  assert.equal(await loc('#repeat').getAttribute('aria-pressed'), 'false');
  assert.equal(await loc('#trace').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await readAngles(), pairAngles);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));

  await size(1440, 1100);
  await goto(route + '&draft=10&focus=1&at=0&repeat=0');
  await wait('#hammer-triple[aria-pressed=true]', 65000);
  await wait('#eye-frame');
  assert.equal(await comboRate.inputValue(), '1');
  assert.equal(await loc('#combo-loop').getAttribute('aria-pressed'), 'false');
  assert.ok(await loc('#joints').isHidden() && await loc('#velocity-panel').isHidden());
  await click('#angles');
  const idle = await readAngles();
  await click('#velocity');
  const third = await checkStrikes('111');
  await keys.nth(3).click();
  await at(third - .0005);
  await shot('hammer-triple-drive');
  await cue('3 命中');
  await click('#angles');
  assert.deepEqual(await readAngles(), sunk);
  await click('#bones');
  assert.equal(await loc('#elbow-height').innerText(), lowered);
  await click('#bones');
  await cue('3 停顿结束');
  assert.deepEqual(await readAngles(), held);
  await click('#play');
  await endOfTake();
  assert.equal(await loc('#play').textContent(), '播放');
  assert.deepEqual(await readAngles(), idle);
  await cue('3 命中');
  await click('#velocity');
  for (const rate of [.8, 1.25]) {
    await comboRate.selectOption(String(rate));
    await at(third / rate);
    await checkOverhead(rate);
  }
  await click('#angles');
  await click('#hammer-sink');
  await at(.394 / 1.25);
  assert.deepEqual(await readAngles(), sunk);
  await click('#hammer-triple');
  await at(third / 1.25);
  assert.deepEqual(await readAngles(), sunk);
  await comboRate.selectOption('1');
  await click('#velocity');
  // Change one switch at a time to cover all eight hit / miss combinations.
  for (const hits of ['011', '001', '101', '100', '000', '010', '110']) {
    const before = await outcomes();
    await click('#combo-hit-' + (1 + [...hits].findIndex((x, i) => x !== before[i])));
    await checkStrikes(hits);
  }
  const thirdMiss = await time();
  await click('#angles');
  assert.deepEqual(await readAngles(), sunk);
  await click('#hammer-sink');
  await at(.394);
  assert.equal(await loc('#clip').inputValue(), '1');
  await click('#hammer-triple');
  await at(thirdMiss);
  assert.equal(await outcomes(), '110');

  // A closed cycle crosses the period boundary while the hammer is still
  // moving. Compare both sides, then let the actual player wrap once.
  await click('#combo-loop');
  assert.equal(await loc('#repeat').getAttribute('aria-pressed'), 'true');
  await click('#velocity');
  await checkStrikes('110', true);
  await click('#combo-hit-3');
  await checkStrikes('111', true);
  await cue('接第一击');
  const period = Number(await loc('#timeline').getAttribute('max'));
  await at(period);
  const endSpeeds = await readSpeeds();
  assert.ok(endSpeeds[3] > 0);
  await click('#angles');
  const seam = await readAngles();
  assert.notDeepEqual(seam, idle);
  const seamElbow = await loc('#elbow-angle').textContent();
  await cue('起点');
  assert.deepEqual(await readAngles(), seam);
  assert.equal(await loc('#elbow-angle').textContent(), seamElbow);
  await click('#velocity');
  (await readSpeeds()).forEach((v, i) => assert.ok(Math.abs(v - endSpeeds[i]) < .2));
  await cue('接第一击');
  await click('#next');
  await at(1 / 60);
  await cue('起点');
  await click('#previous');
  assert.ok((await time()) > period - .03 && (await time()) < period);
  await click('#play');
  await page.waitForFunction(() => {
    const slider = document.querySelector('#timeline');
    return slider.valueAsNumber < Number(slider.max) / 2;
  });
  assert.equal(await loc('#play').textContent(), '暂停');
  await cue('3 命中');
  await click('#repeat');
  await click('#combo-hit-2');
  await comboRate.selectOption('0.8');
  const loopTime = await time();
  const loopLink = await copyLink();
  const query = new URL(loopLink).searchParams;
  assert.equal(query.get('loop'), '1');
  assert.equal(query.get('repeat'), '0');
  await size(1280, 844);
  await page.goto(loopLink, { waitUntil: 'domcontentloaded' });
  await wait('#hammer-triple[aria-pressed=true]', 65000);
  await wait('#combo-loop[aria-pressed=true]');
  await at(loopTime);
  assert.equal(await outcomes(), '101');
  assert.equal(await comboRate.inputValue(), '0.8');
  assert.equal(await loc('#repeat').getAttribute('aria-pressed'), 'false');
  await checkOverhead(.8);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.ok(await loc('#combo-tools').evaluate(panel => [...panel.querySelectorAll('button, select')].every(el => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
  })));
  await shot('hammer-triple-loop');

  // Review the iron hammer's deepest index contact from the player camera.
  await size(1440, 1100);
  await goto(route.replace('claw_hammer', 'iron_hammer') + '&draft=5&clip=1&angles=0&bones=0&at=.128&focus=1');
  await wait('#hammer-grip[aria-pressed=true]', 65000);
  await wait('#eye-frame');
  await at(.128);
  await shot('iron-grip-eye');
  await size(1200, 844);
  await goto(route.replace('claw_hammer', 'short_spear') + '&draft=5&hand=R&palm=1&angles=1&bones=0&at=.2');
  await wait('#motion-grip[aria-pressed=true]', 65000);
  assert.ok(await loc('#hammer-release').isHidden());
  assert.ok(await loc('#hammer-sink').isHidden());
  assert.ok(await loc('#hammer-forehand').isHidden());
  assert.ok(await loc('#hammer-backhand').isHidden());
  assert.ok(await loc('#hammer-pair').isHidden());
  assert.ok(await loc('#hammer-triple').isHidden());
  assert.ok(await loc('#arm-elbow').isVisible());
  assert.ok(await loc('#velocity').isVisible());
  await at(.2);
  await click('#motion-game');
  await at(.2);
  assert.equal((await readAngles())[1], 90);
  await click('#motion-grip');
  await at(.2);
  assert.ok((await readAngles())[1] < 80);
  await click('#velocity');
  assert.match(await keys.nth(3).textContent(), /矛尖/);
  assert.equal(await loc('#trace').innerText(), '矛尖轨迹');
  assert.equal(new URL(await copyLink()).searchParams.get('weapon'), 'short_spear');
  await size(1440, 900);
  // Verify the new backhand before comparing the archived takes.
  await goto('weapon-motion.html?weapon=short_spear&bones=0');
  await wait('#motion-triple[aria-pressed=true]', 65000);
  assert.equal(await loc('#motion-edition-turn').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await page.locator('#events b').allTextContents(), ['引肘正刺', '反手上刺', '高位突击']);
  assert.deepEqual(await page.locator('#events span').allTextContents(), ['302 ms', '906 ms', '1563 ms']);
  await cue('2 命中');
  await at(.906);
  await shot('spear-turn-at-chin');
  await cue('2 离靶');
  await at(.948);
  await click('#combo-hit-2');
  await at(.948);
  await click('#combo-hit-2');
  await at(.948);
  await click('#motion-low');
  await at(.414);
  await cue('肩部收住');
  await at(.487);
  await pick(1);
  await cue('前探最远');
  await at(.471);
  assert.ok(await loc('#impact-kick').isVisible());
  await pick(0);
  await click('#motion-pair');
  await cue('2 命中');
  await at(.906);
  await click('#motion-triple');
  await cue('3 命中');
  await at(1.563);
  await click('#motion-edition-drive');
  await at(1.043);
  assert.equal(await loc('#motion-edition-drive').getAttribute('aria-pressed'), 'true');
  assert.equal(await loc('#impact-kick').textContent(), '镜头跟进');
  assert.equal(await loc('#duration').textContent(), '1605 ms');
  assert.equal(await outcomes(), '111');
  assert.equal(await loc('#trace').textContent(), '矛尖轨迹');
  assert.deepEqual(await page.locator('#events b').allTextContents(), ['中线平刺', '沉身低刺', '提手重刺']);
  assert.deepEqual(await page.locator('#events small:last-child').allTextContents(),
    ['末速 7.34 m/s', '末速 6.96 m/s', '末速 9.44 m/s']);
  for (const [i, part] of ['level', 'low', 'high'].entries()) {
    await cue((i + 1) + ' 命中');
    await at([.238, .55, 1.043][i]);
    await shot('short-spear-' + part);
    await click('#motion-drive-' + part);
    await at([.238, .176, .354][i]);
    if (i === 2) {
      await cue('离靶');
      await at(.404);
      await shot('short-spear-drive-separation');
      await cue('矛尖停住');
      await at(.456);
      assert.match(await loc('#strike-phase').textContent(), /肩肘承力/);
      await cue('肩部收住');
      await at(.483);
      assert.match(await loc('#elbow-angle').textContent(), /129\.3°/);
      await shot('short-spear-drive-pressed');
      await click('#motion-edition-yield');
      await at(.483);
      await cue('离靶');
      await at(.372);
      await cue('矛尖停住');
      await at(.382);
      assert.match(await loc('#strike-phase').textContent(), /肩肘承力/);
      await cue('肩部收住');
      await at(.415);
      assert.match(await loc('#elbow-angle').textContent(), /133\.5°/);
      await shot('short-spear-high-pressed');
      await click('#motion-edition-planted');
      await at(.415);
      assert.match(await loc('#elbow-angle').textContent(), /143\.7°/);
      await click('#motion-edition-yield');
      await at(.415);
      await click('#motion-edition-drive');
      await at(.415);
      assert.match(await loc('#elbow-angle').textContent(), /148\.4°/);
      await cue('开始回抽');
    } else await cue('停顿结束');
    await at([.286, .216, .5][i]);
    await pick(1);
    assert.ok(await loc('#strike-pad').isHidden());
    await cue('前探最远');
    assert.ok((await time()) > [.238, .176, .354][i]);
    if (i === 2) {
      await at(.466);
      assert.ok(await loc('#impact-kick').isVisible());
      await shot('short-spear-drive-free');
    }
    await click('#motion-drive-triple');
  }
  await cue('矛尖停住');
  await at(1.145);
  await click('#combo-hit-3');
  await at(1.145);
  assert.equal(await outcomes(), '110');
  assert.match(await loc('#strike-phase').textContent(), /继续前探/);
  await cue('前探最远');
  await at(1.155);
  await shot('short-spear-high-past');
  await click('#combo-hit-3');
  await at(1.155);
  await cue('肩部收住');
  await at(1.172);
  await click('#motion-edition-yield');
  await at(1.172);
  await cue('肩部收住');
  await at(1.104);
  await click('#motion-edition-planted');
  await at(1.104);
  assert.equal(new URL(page.url()).searchParams.get('draft'), '10');
  await click('#motion-edition-yield');
  await at(1.104);
  assert.equal(await outcomes(), '111');
  await click('#combo-hit-2');
  await click('#combo-loop');
  await cue('3 命中');
  await at(1.03);
  await comboRate.selectOption('1.25');
  await at(.824);
  assert.equal(await outcomes(), '101');
  await click('#impact-kick');
  const spearLink = new URL(await copyLink()).searchParams;
  assert.deepEqual(['draft', 'loop', 'rate', 'hits', 'kick'].map(k => spearLink.get(k)), ['15', '1', '1.25', '101', '0']);
  await cue('离靶');
  await at(.8384);
  await cue('肩部收住');
  await at(.8728);
  await click('#motion-edition-drive');
  await at(.8728);
  await cue('离靶');
  await at(.864);
  await cue('肩部收住');
  await at(.9272);
  assert.equal(new URL(await copyLink()).searchParams.get('draft'), '20');
  await click('#impact-kick');
  await comboRate.selectOption('1');
  await click('#combo-hit-1');
  await click('#combo-hit-3');
  assert.ok(await loc('#strike-pad').isHidden());
  assert.ok(await loc('#impact-kick').isVisible());
  await cue('3 挥空');
  await at(1.015);
  await shot('short-spear-miss');
  await click('#motion-drive-pair');
  assert.equal(await outcomes(), '00');
  await click('#combo-hit-2');
  await cue('2 命中');
  await at(.535);
  // Compare the same paused player view, excluding the toolbar and its toggle.
  await click('#motion-drive-triple');
  await cue('起点');
  await wait('#eye-frame');
  const grid = loc('#floor-grid');
  assert.equal(await grid.textContent(), '地面网格');
  assert.equal(await grid.getAttribute('aria-pressed'), 'false');
  const bareView = await loc('#eye-frame').screenshot();
  await click('#floor-grid');
  assert.equal(await loc('#impact-kick').getAttribute('aria-pressed'), 'true');
  await at(0);
  await shot('short-spear-floor-grid');
  assert.ok(!bareView.equals(await loc('#eye-frame').screenshot()), '开启地面网格后画面没有变化');
  await click('#impact-kick');
  await click('#motion-edition-yield');
  assert.equal(await grid.getAttribute('aria-pressed'), 'true');
  const gridLink = await copyLink();
  assert.equal(new URL(gridLink).searchParams.get('grid'), '1');
  await page.goto(gridLink, { waitUntil: 'domcontentloaded' });
  await wait('#motion-edition-yield[aria-pressed=true]', 65000);
  assert.equal(await grid.getAttribute('aria-pressed'), 'true');
  assert.equal(await loc('#impact-kick').getAttribute('aria-pressed'), 'false');
  await click('#impact-kick');
  await loc('#category').selectOption('矛');
  await loc('#progress-filter').selectOption('ready');
  const spears = [
    ['long_spear', '矛尖'], ['trident', '中齿'], ['boar_spear', '刃尖'], ['hook_spear', '直尖'],
  ];
  assert.deepEqual(await page.locator('#weapons [data-weapon]:visible').evaluateAll(rows => rows.map(b => b.dataset.weapon)),
    ['short_spear', ...spears.map(([id]) => id)]);
  for (const [id, tip] of spears) {
    await click('#weapons [data-weapon=' + id + ']');
    await wait('#motion-edition-turn[aria-pressed=true]');
    assert.equal(await loc('#motion-triple').getAttribute('aria-pressed'), 'true');
    assert.equal(await loc('#impact-kick').textContent(), '镜头跟进');
    assert.equal(await loc('#impact-kick').getAttribute('aria-pressed'), 'true');
    assert.equal(await grid.getAttribute('aria-pressed'), 'true');
    assert.equal(await loc('#duration').textContent(), '2125 ms');
    assert.equal(await loc('#trace').textContent(), tip + '轨迹');
    assert.equal(await outcomes(), '111');
    if (id !== 'long_spear') await at(1.692);
    for (const [i, t] of [.302, .906, 1.563].entries()) {
      await cue((i + 1) + ' 命中');
      await at(t);
      assert.equal(await loc('#point-name').textContent(), tip);
      if (id === 'hook_spear' && i === 0) {
        await click('#contacts');
        await wait('#grip-readout');
        assert.match(await loc('#grip-stats').textContent(), /右腕 9\.0° · 前臂转角 51\.9°/);
        await click('#contacts');
      }
      await shot(id + '-thrust-' + (i + 1));
    }
    await cue('1 ' + tip + '停住');
    await at(.387);
    await cue('1 开始回抽');
    await at(.427);
    await cue('2 ' + tip + '停住');
    await at(.998);
    await cue('2 开始回抽');
    await at(1.04);
    await cue('3 ' + tip + '停住');
    await at(1.665);
    await cue('3 肩部收住');
    await at(1.692);
    await shot(id + '-drive');
    await click('#combo-hit-3');
    assert.equal(await outcomes(), '110');
    await cue('3 前探最远');
    await at(1.675);
    await shot(id + '-miss');
    const link = new URL(await copyLink()).searchParams;
    assert.deepEqual(['weapon', 'draft', 'hits', 'grid'].map(k => link.get(k)), [id, '25', '110', '1']);
    await click('#combo-hit-1');
    await click('#combo-hit-2');
    assert.equal(await outcomes(), '000');
    assert.ok(await loc('#strike-pad').isHidden());
    assert.ok(await loc('#impact-kick').isVisible());
    await click('#motion-high');
    await pick(1);
    await cue('前探最远');
    await at(.532);
    await pick(0);
    await cue('离靶');
    await at(.47);
    await click('#motion-triple');
    for (const i of [1, 2, 3]) if ((await outcomes())[i - 1] === '0') await click('#combo-hit-' + i);
    await cue('3 肩部收住');
    await at(1.692);
  }
  // Every blade has its own timing. A paused switch follows the same
  // strike even when its absolute clock changes with the weight.
  await loc('#category').selectOption('刀');
  const blades = [
    ['short_knife', -14], ['dagger', -15], ['machete', 21], ['sabre', 8], ['boning_knife', -8],
  ];
  assert.deepEqual(await page.locator('#weapons [data-weapon]:visible').evaluateAll(rows => rows.map(b => b.dataset.weapon)),
    blades.map(([id]) => id));
  assert.match(await loc('#library-summary').textContent(), /18 \/ 28/);
  for (const [id, extra] of blades) {
    await click('#weapons [data-weapon=' + id + ']');
    await wait('#motion-edition-cut[aria-pressed=true]');
    assert.equal(await loc('#motion-triple').getAttribute('aria-pressed'), 'true');
    assert.equal(await loc('#duration').textContent(), (1742 + 3 * extra) + ' ms');
    assert.equal(await loc('#impact-kick').textContent(), '镜头跟进');
    assert.equal(await loc('#trace').textContent(), '刃口轨迹');
    if (id !== 'short_knife') await at((634 + 2 * extra) / 1000);
    assert.equal(await outcomes(), '111');
    for (const [i, time] of [238 + extra, 634 + 2 * extra, 1195 + 3 * extra].entries()) {
      await cue((i + 1) + ' 命中');
      await at(time / 1000);
      assert.equal(await loc('#point-name').textContent(), i === 1 && id === 'dagger' ? '对侧刃' : '主刃');
      assert.match(await loc('#strike-phase').textContent(), /刃口受阻/);
      await shot(id + '-cut-' + (i + 1));
    }
    await cue('3 高位蓄势');
    await at((1047 + 3 * extra) / 1000);
    assert.match(await loc('#strike-phase').textContent(), /高位重斩/);
    await shot(id + '-cut-load');
    await cue('3 随挥对照');
    await at((1271 + 3 * extra) / 1000);
    await shot(id + '-cut-follow');
    await cue('2 随挥对照');
    await at((710 + 2 * extra) / 1000);
    await click('#combo-hit-2');
    await at((710 + 2 * extra) / 1000);
    assert.match(await loc('#strike-phase').textContent(), /顺势切出/);
    if (id === 'sabre') {
      await comboRate.selectOption('1.25');
      await at(.726 / 1.25);
      await comboRate.selectOption('1');
      await at(.726);
    }
    await cue('2 挥空');
    await at((634 + 2 * extra) / 1000);
    const link = new URL(await copyLink()).searchParams;
    assert.deepEqual(['weapon', 'draft', 'hits'].map(k => link.get(k)), [id, '25', '101']);
    await click('#combo-hit-2');
    await click('#motion-backhand');
    await cue('命中');
    await at((290 + extra) / 1000);
    await pick(1);
    await at((290 + extra) / 1000);
    assert.ok(await loc('#strike-pad').isHidden());
    assert.ok(await loc('#impact-kick').isVisible());
    await pick(0);
    await click('#motion-triple');
    await cue('2 命中');
  }
  await loc('#progress-filter').selectOption('');
  await loc('#category').selectOption('锤');
  assert.equal(await page.locator('#weapons [data-weapon]:visible').count(), 4);
  await loc('#progress-filter').selectOption('ready');
  assert.equal(await page.locator('#weapons [data-weapon]:visible').count(), 4);
  assert.equal(await loc('#weapons [data-weapon=flail]').count(), 0);
  for (const [id, front, back, interval] of [
    ['iron_hammer', '锤面', '背面', 1120], ['mallet', '槌面', '背面', 900], ['pick_hammer', '锤尖', '锤面', 900],
  ]) {
    await click('#weapons [data-weapon=' + id + ']');
    await wait('#hammer-triple[aria-pressed=true]');
    if (id === 'iron_hammer') {
      assert.equal(await grid.getAttribute('aria-pressed'), 'true');
      await click('#floor-grid');
      assert.equal(await grid.getAttribute('aria-pressed'), 'false');
    }
    assert.equal(await page.locator('#motion-versions button').count(), 7);
    assert.equal(await loc('#approval').textContent(), '裂隙已采用');
    assert.equal(await loc('#trace').textContent(), front + ' / ' + back + '轨迹');
    assert.deepEqual(await page.locator('#events span').allTextContents(), ['290 ms', '602 ms', '1165 ms']);
    for (const [i, point] of [front, back, front].entries()) {
      await cue((i + 1) + ' 命中');
      assert.equal(await loc('#point-name').textContent(), point);
      await shot(id + '-strike-' + (i + 1));
    }
    await click('#combo-hit-1');
    await click('#combo-loop');
    await cue('2 命中');
    await at(.537);
    await click('#velocity');
    assert.equal(await keys.nth(3).locator('span').textContent(), back);
    assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
    await click('#velocity');
    await click('#hammer-backhand');
    await at(hook);
    assert.equal(await loc('#trace').textContent(), back + '轨迹');
    assert.match(await loc('#strike-cues').textContent(), new RegExp(back + '最低'));
    await click('#hammer-pair');
    await at(.537);
    assert.equal(await outcomes(), '01');
    for (const button of ['#hammer-grip', '#hammer-game']) {
      await click(button);
      assert.equal(await loc('#duration').textContent(), interval + ' ms');
      assert.ok(await loc('#strike-pad').isHidden());
    }
  }
  // The clubs share one clock. The contact labels and the old field takes
  // still belong to each weapon. Only the crowbar has earlier editions.
  const clubs = [
    ['baseball_bat', '棒球棍', 900, '棒头轨迹', ['粗端外侧', '粗端反侧', '粗端下沿']],
    ['cane', '拐杖', 625, '杖身轨迹', ['杖端外侧', '杖身反侧', '杖端下沿']],
    ['telescopic_baton', '伸缩棍', 550, '末节轨迹', ['末节外侧', '末节反侧', '末节下沿']],
    ['crowbar', '撬棍', 625, '弯头轨迹', ['弯头外侧', '弯钩叉尖', '弯头背棱']],
  ];
  const clubIds = clubs.map(([id]) => id).sort();
  const shownWeapons = () => page.locator('#weapons [data-weapon]:visible').evaluateAll(rows => rows.map(b => b.dataset.weapon).sort());
  await loc('#category').selectOption('棍');
  assert.deepEqual(await shownWeapons(), clubIds);
  await loc('#category').selectOption('');
  await loc('#progress-filter').selectOption('');
  await loc('#search').fill('重击版');
  assert.deepEqual(await shownWeapons(), clubIds);
  await loc('#search').fill('蓄势版');
  assert.deepEqual(await shownWeapons(), clubIds);
  for (const [id, name, interval, trace, points] of clubs) {
    const crowbar = id === 'crowbar';
    await click('#weapons [data-weapon=' + id + ']');
    await wait('#motion-triple[aria-pressed=true]');
    assert.equal(await loc('#heading').textContent(), name);
    assert.equal(await loc('#version-name').textContent(), '重击版 · 三连击');
    assert.equal(await loc('#approval').textContent(), '裂隙已采用');
    assert.equal(new URL(page.url()).searchParams.get('draft'), '25');
    assert.equal(await loc('#duration').textContent(), '1721 ms');
    assert.equal(await loc('#motion-edition-impact').getAttribute('aria-pressed'), 'true');
    assert.ok(await loc('#impact-kick').isVisible());
    await click('#impact-kick');
    assert.equal(await loc('#impact-kick').getAttribute('aria-pressed'), 'false');
    assert.equal(new URL(await copyLink()).searchParams.get('kick'), '0');
    await click('#impact-kick');
    assert.deepEqual(await page.locator('#events span').allTextContents(), ['272 ms', '626 ms', '1065 ms']);
    assert.deepEqual(await page.locator('#events small:first-of-type').allTextContents(),
      points.map((point, i) => point + ' · 停顿 ' + [56, 48, 84][i] + ' ms'));
    const speeds = await page.locator('#events small:last-child').allTextContents();
    assert.ok(speeds.every((v, i) => Number(v.split(' ')[1]) > [16, 16.5, 19][i]));
    for (const [i, button] of ['forehand', 'backhand', 'drop'].entries()) {
      await cue((i + 1) + ' 命中');
      await at([.272, .626, 1.065][i]);
      assert.equal(await loc('#point-name').textContent(), points[i]);
      const elbow = await loc('#elbow-angle').textContent();
      await click('#motion-edition-windup');
      assert.ok(await loc('#impact-kick').isHidden());
      await at([.308, .7, 1.195][i]);
      assert.equal(await loc('#elbow-angle').textContent(), elbow);
      await click('#motion-edition-impact');
      await at([.272, .626, 1.065][i]);
      await click('#next');
      await shot(id + '-heavy-' + (i + 1));
      await click('#motion-' + button);
      assert.equal(new URL(page.url()).searchParams.get('draft'), String(21 + i));
      await cue('停顿结束');
      await at([.328, .254, .378][i]);
      await pick(1);
      assert.ok(await loc('#strike-pad').isHidden());
      await cue('挥空');
      await at([.272, .206, .294][i]);
      await click('#motion-triple');
    }
    for (const [i, pattern] of [[1, '011'], [3, '010'], [1, '110'], [2, '100'], [3, '101'], [1, '001'], [3, '000']]) {
      await click('#combo-hit-' + i);
      const second = pattern[0] === '1' ? 626 : 584;
      const third = second + (pattern[1] === '1' ? 439 : 402);
      assert.equal(await outcomes(), pattern);
      assert.deepEqual(await page.locator('#events span').allTextContents(), ['272 ms', second + ' ms', third + ' ms']);
    }
    assert.ok(await loc('#strike-pad').isHidden());
    assert.ok(await loc('#impact-kick').isHidden());
    assert.equal(await loc('#duration').textContent(), '1642 ms');
    await click('#combo-hit-2');
    await click('#combo-loop');
    await comboRate.selectOption('1.25');
    await cue('2 命中');
    await at(.584 / 1.25);
    await click('#motion-pair');
    await at(.584 / 1.25);
    assert.equal(await outcomes(), '01');
    assert.equal(new URL(page.url()).searchParams.get('draft'), '24');
    await click('#motion-triple');
    await cue('3 挥空');
    await at(1.023 / 1.25);
    await click('#combo-loop');
    await comboRate.selectOption('1');
    await click('#combo-hit-1');
    await click('#combo-hit-3');
    await at(1.065);
    await click('#motion-edition-windup');
    await at(1.195);
    assert.equal(await loc('#version-name').textContent(), '蓄势版 · 三连击');
    assert.equal(await loc('#approval').textContent(), '历史试作 · 仅工坊');
    assert.equal(await loc('#trace').textContent(), trace);
    assert.equal(await page.locator('#motion-versions button[data-draft]').count(), crowbar ? 22 : 12);
    assert.equal(await page.locator('#motion-edition-demo, #motion-edition-old').count(), crowbar ? 2 : 0);
    assert.ok(await loc('#strike-pad').isVisible());
    assert.deepEqual(await page.locator('#events span').allTextContents(), ['308 ms', '700 ms', '1195 ms']);
    await click('#velocity');
    assert.equal(new URL(page.url()).searchParams.get('draft'), '20');
    assert.equal(await loc('#motion-edition-windup').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await page.locator('#events b').allTextContents(), ['正手斜扫', '反手回扫', '向下挥落']);
    for (const [i, label] of points.entries()) {
      await cue((i + 1) + ' 命中');
      assert.equal(await loc('#point-name').textContent(), label);
      assert.equal(await keys.nth(3).locator('span').textContent(), label);
      assert.deepEqual(await readSpeeds(), [0, 0, 0, 0]);
      await shot(id + '-impact-' + (i + 1));
      if (!crowbar) continue;
      const elbow = await loc('#elbow-angle').textContent();
      await click('#motion-edition-demo');
      await wait('#motion-demo-triple[aria-pressed=true]');
      await at([.308, .7, 1.195][i]);
      assert.equal(await loc('#elbow-angle').textContent(), elbow);
      assert.equal(new URL(page.url()).searchParams.get('draft'), '15');
      await click('#motion-edition-old');
      await wait('#motion-old-triple[aria-pressed=true]');
      await at([.308, .7, 1.195][i]);
      assert.equal(await loc('#point-name').textContent(), ['弯头外棱', '弯头反侧', '弯背'][i]);
      assert.equal(new URL(page.url()).searchParams.get('draft'), '10');
      await click('#motion-edition-windup');
      await at([.308, .7, 1.195][i]);
      assert.equal(await loc('#point-name').textContent(), label);
    }
    await click('#velocity');
    if (crowbar) {
      await click('#expand');
      await size(864, 988);
      await cue('2 命中');
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      for (const id of ['#eye-frame', '#motion-edition-impact', '#motion-edition-windup', '#motion-edition-demo', '#motion-edition-old', '#combo-tools', '#hand-tools']) {
        const box = await loc(id).boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= 864, id + ' 超出放大预览');
      }
      await shot('crowbar-focused');
      for (const t of [.184, .553, 1.038]) {
        await loc('#timeline').evaluate((slider, t) => {
          slider.value = String(t);
          slider.dispatchEvent(new Event('input'));
        }, t);
        await at(t);
        const elbow = await loc('#elbow-angle').textContent();
        await click('#motion-edition-demo');
        await at(t);
        assert.notEqual(await loc('#elbow-angle').textContent(), elbow);
        await click('#motion-edition-windup');
        await at(t);
        assert.equal(await loc('#elbow-angle').textContent(), elbow);
      }
      await size(1440, 900);
      await click('#expand');
    }
    // Visit the other seven patterns with one toggle at a time. Each
    // strike's timing depends on the preceding swing, not its own result.
    for (const [i, pattern] of [[1, '011'], [3, '010'], [1, '110'], [2, '100'], [3, '101'], [1, '001'], [3, '000']]) {
      await click('#combo-hit-' + i);
      assert.equal(await outcomes(), pattern);
      const second = pattern[0] === '1' ? 700 : 658;
      const third = second + (pattern[1] === '1' ? 495 : 458);
      assert.deepEqual(await page.locator('#events span').allTextContents(), ['308 ms', second + ' ms', third + ' ms']);
    }
    assert.ok(await loc('#strike-pad').isHidden());
    await click('#velocity');
    for (const [i, label] of points.entries()) {
      await cue((i + 1) + ' 挥空');
      assert.equal(await loc('#point-name').textContent(), label);
      assert.ok((await readSpeeds())[3] > 0);
      await shot(id + '-miss-' + (i + 1));
    }
    await click('#velocity');
    for (const [i, [button, local]] of [['forehand', .308], ['backhand', .236], ['drop', .342]].entries()) {
      await cue((i + 1) + ' 挥空');
      await click('#motion-windup-' + button);
      await at(local);
      assert.equal(await loc('#clip').inputValue(), '1');
      assert.equal(await loc('#trace').textContent(), points[i] + '轨迹');
      assert.ok((await loc('#strike-cues').textContent()).includes(points[i]));
      assert.doesNotMatch(await loc('#strike-cues').textContent(), /锤头/);
      if (i === 2) assert.match(await loc('#strike-cues').textContent(), /随挥最低/);
      if (crowbar) {
        await click('#motion-edition-demo');
        await at(local);
        assert.equal(await loc('#clip').inputValue(), '1');
        assert.equal(new URL(page.url()).searchParams.get('draft'), String(11 + i));
        await click('#motion-edition-old');
        await at(local);
        assert.equal(await loc('#clip').inputValue(), '1');
        assert.equal(new URL(page.url()).searchParams.get('draft'), ['7', '8', '6'][i]);
        await click('#motion-edition-windup');
        await at(local);
      }
      assert.equal(new URL(page.url()).searchParams.get('draft'), String(16 + i));
      await pick(0);
      await at(local);
      assert.match(await loc('#strike-phase').textContent(), /命中停顿/);
      await click('#motion-windup-triple');
      assert.equal(await outcomes(), '000');
    }
    await click('#combo-hit-2');
    await click('#combo-loop');
    await cue('2 命中');
    await at(.658);
    await click('#motion-windup-pair');
    assert.equal(await outcomes(), '01');
    await at(.658);
    if (crowbar) {
      await click('#motion-edition-demo');
      assert.equal(new URL(page.url()).searchParams.get('draft'), '14');
      assert.equal(await outcomes(), '01');
      await click('#motion-edition-windup');
    }
    assert.equal(new URL(page.url()).searchParams.get('draft'), '19');
    await at(.658);
    await click('#motion-windup-triple');
    await comboRate.selectOption('1.25');
    await cue('3 挥空');
    await at(1.153 / 1.25);
    const review = new URL(await copyLink());
    assert.deepEqual(['weapon', 'draft', 'hits', 'loop'].map(k => review.searchParams.get(k)), [id, '20', '010', '1']);
    if (crowbar || id === 'cane') {
      await page.goto(review.href, { waitUntil: 'domcontentloaded' });
      await wait('#motion-windup-triple[aria-pressed=true]', 65000);
      await wait('#combo-loop[aria-pressed=true]');
      assert.equal(await outcomes(), '010');
      assert.equal(await comboRate.inputValue(), '1.25');
      await at(1.153 / 1.25);
    }
    for (const button of ['#motion-grip', '#motion-game']) {
      await click(button);
      assert.equal(await loc('#duration').textContent(), interval + ' ms');
      assert.ok(await loc('#strike-pad').isHidden());
    }
  }
  // Pausing between impact cues should retain that exact frame, including
  // the attack rate and viewing speed, while swapping among all four clubs.
  await click('#motion-edition-impact');
  await comboRate.selectOption('0.8');
  await loc('#speed').selectOption('0.5');
  await cue('2 命中');
  await click('#next');
  const pausedFrame = await time();
  await size(864, 988);
  for (const [id, , , , points] of clubs) {
    await click('#weapons [data-weapon=' + id + ']');
    await wait('#motion-triple[aria-pressed=true]');
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    for (const selector of ['#library', '#ledger', '#eye-frame', '#combo-tools', '#heading']) {
      const box = await loc(selector).boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= 864 && box.y >= 0 && box.y + box.height <= 989,
        id + ' 窄窗口下被截断 ' + selector);
    }
    assert.equal(await loc('#play').textContent(), '播放');
    await at(pausedFrame);
    assert.equal(await outcomes(), '010');
    assert.equal(await loc('#combo-loop').getAttribute('aria-pressed'), 'true');
    assert.equal(await comboRate.inputValue(), '0.8');
    assert.equal(await loc('#speed').inputValue(), '0.5');
    assert.equal(await loc('#point-name').textContent(), points[1]);
  }
  await size(1440, 900);
  await click('#motion-backhand');
  await pick(1);
  await cue('挥空');
  await click('#weapons [data-weapon=cane]');
  await wait('#motion-backhand[aria-pressed=true]');
  assert.equal(await loc('#clip').inputValue(), '1');
  await at(.206);
  await click('#play');
  await click('#weapons [data-weapon=crowbar]');
  await wait('#motion-triple[aria-pressed=true]');
  assert.equal(await outcomes(), '111');
  assert.equal(await loc('#play').textContent(), '暂停');
  await click('#motion-edition-demo');
  await cue('1 命中');
  await click('#weapons [data-weapon=baseball_bat]');
  await wait('#motion-triple[aria-pressed=true]');
  assert.equal(await loc('#play').textContent(), '暂停');
  await goto('weapon-motion.html?weapon=baton&draft=20&at=0.308');
  await wait('#motion-triple[aria-pressed=true]', 65000);
  assert.equal(await loc('#heading').textContent(), '撬棍');
  assert.equal(new URL(page.url()).searchParams.get('weapon'), 'crowbar');
  assert.equal(new URL(page.url()).searchParams.get('draft'), '25');
  await loc('#category').selectOption('');
  await loc('#progress-filter').selectOption('');
  await goto('weapon-motion.html?weapon=flail');
  await wait('#hammer-triple[aria-pressed=true]', 65000);
  assert.equal(await loc('#heading').textContent(), '羊角锤');
  assert.equal(new URL(page.url()).searchParams.get('weapon'), 'claw_hammer');
  for (const [name, point] of [['鱼枪', '枪叉'], ['链镰', '钩刃']]) {
    await loc('#search').fill(name);
    await click('#weapons [data-weapon]:visible');
    await wait('#motion-grip[aria-pressed=true]');
    assert.ok(await loc('#hammer-triple').isHidden());
    assert.equal(await loc('#point-name').textContent(), point);
    await click('#velocity');
    await cue('命中');
    assert.match(await keys.nth(3).textContent(), new RegExp(point));
    assert.ok((await readSpeeds()).every(Number.isFinite));
    assert.ok(await loc('#hand-tools').isVisible());
    assert.ok(await loc('#grip-readout').isHidden());
  }
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  console.log('武器动作工坊 · 旧链接、武器筛选、版本对照、握持、攻击点曲线、连击、变速和帧链接通过');
}
