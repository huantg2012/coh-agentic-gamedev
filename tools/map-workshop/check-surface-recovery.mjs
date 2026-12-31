// CAPTURE_DIR=/tmp/screens node tools/map-workshop/check-surface-recovery.mjs crystal-fibre [--shelter] [--hearing]
// Clean profile, normal departure and reloads. Only the DEV URL pins the recipe.
// The pilot reads routes and dispatches movement input. No pose, time or save writes.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { withRift } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';

const seed = 156;
const worlds = ['crystal-fibre', 'cinder-ridge', 'ruptured-film'];
if (process.argv.includes('--archive')) {
  // Only inspection records are archived. Keep the browser profile, save
  // transaction, random expedition id and starting inventory out of the file.
  const { weatherAt } = await import('../../src/generation/world-study/rift-weather.ts');
  const { archivedWeather } = await import('../../src/dev/map-workshop/archive.ts');
  const capture = process.argv.includes('--collect') && process.env.CAPTURE_DIR;
  const path = 'docs/qa/artifacts/rift-environment/r16-weather-recovery.jsonl';
  if (process.argv.includes('--collect')) assert(capture, 'Specify CAPTURE_DIR');
  const [columns, ...rows] = (await readFile('docs/qa/rift-space-r16.csv', 'utf8')).trim().split(/\r?\n/);
  const maps = rows.map((line) => {
    const values = line.split(',');
    return (key) => values[columns.split(',').indexOf(key)];
  });
  if (process.argv.includes('--hearing')) {
    const file = 'docs/qa/artifacts/rift-environment/r16-hearing.jsonl';
    const samples = capture
      ? await Promise.all(worlds.map(async (w) => JSON.parse(await readFile(join(capture, w + '-hearing.json'), 'utf8'))))
      : (await readFile(file, 'utf8')).trim().split(/\r?\n/).map(JSON.parse);
    assert.equal(samples.length, worlds.length);
    for (const [i, entry] of samples.entries()) {
      const world = worlds[i];
      assert.equal(entry.world, world);
      assert.equal(entry.seed, seed);
      const map = maps.find((get) => get('world') === world && get('grade') === 'low' && +get('seed') === seed);
      const weather = archivedWeather(map);
      assert.equal(entry.signature, map('identity'));
      assert.deepEqual(Object.keys(entry.sites).sort(), ['deck','open','roof','still','underpass']);
      for (const [zone, row] of Object.entries(entry.sites)) {
        const { updates, perceptions, min, sample } = row;
        const message = world + ' ' + zone;
        assert([updates, perceptions].every((n) => Number.isSafeInteger(n) && n > 0), message);
        assert(sample.ms >= 0 && Number.isFinite(sample.ms), message);
        const moving = zone !== 'still';
        const outside = zone === 'open' || zone === 'deck';
        assert.equal(sample.moving, moving, message);
        assert(sample.dry >= 0 && sample.radius >= 0 && (!moving || sample.dry > 0), message);
        const multiplier = outside ? weatherAt(weather, sample.ms).footstep : 1;
        assert(Math.abs(min - multiplier) < 1e-7, message);
        assert(Math.abs(sample.radius - sample.dry * multiplier) < 1e-7, message);
        assert(outside ? min < 1 : Math.abs(min - 1) < 1e-7, message);
        console.error(message, updates, perceptions, (100 * min).toFixed(2) + '%');
      }
    }
    if (capture) console.log(samples.map((r) => JSON.stringify(r)).join('\n'));
    process.exit(0);
  }
  const all = capture ? [] : (await readFile(path, 'utf8')).trim().split(/\r?\n/).map(JSON.parse);
  let index = 0;
  for (const world of worlds) {
    const map = maps.find((get) => get('world') === world && get('grade') === 'low' && +get('seed') === seed);
    assert(map);
    let elapsed = 0;
    for (const site of ['deck', 'underpass', 'room']) {
      if (capture) all.push(JSON.parse(await readFile(join(capture, world + '-' + site + '.json'), 'utf8')));
      const row = all[index++];
      assert.equal(row.world, world);
      assert.equal(row.site, site);
      const { before, restored, after } = row;
      assert(before.clock > elapsed && after.clock >= before.clock && after.clock - before.clock <= 100.001);
      elapsed = after.clock;
      for (const frame of [before, after]) {
        assert.equal(frame.signature, map('identity'));
        assert.deepEqual(frame.weather, archivedWeather(map));
        assert.equal(frame.sky, frame.weather.sky);
        const expected = weatherAt(frame.weather, frame.clock);
        assert.equal(frame.front.sky, expected.sky);
        for (const key of ['intensity', 'wind', 'drift', 'fog', 'light', 'footstep'])
          assert(Math.abs(frame.front[key] - expected[key]) < 1e-7, world + ' ' + key);
        checkFrame(frame, Number(site === 'deck'), site === 'room');
      }
      assert.equal(before.sounds, 1);
      assert(before.coatings.some((c) => c.values));
      assert.deepEqual(after.position, before.position);
      assert.equal(after.floor, before.floor);
      assert.deepEqual(restored, expectedRestore(before));
      console.error(world, site, before.signature, before.clock, before.footstep);
    }
  }
  assert.equal(index, all.length);
  if (capture) console.log(all.map((row) => JSON.stringify(row)).join('\n'));
  process.exit(0);
}
const world = process.argv[2] ?? 'crystal-fibre';
assert(worlds.includes(world));
process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Observe the actual consumer on each side of reload. Substitute neither
// game inputs nor results. Compute the expected curve from the checkpoint,
// independently of weatherAt, weatherFootsteps and the post-step trace.
function traceHearing() {
  const s = window.__game.scene.getScene('RiftScene');
  const { ai } = s;
  const { weather } = s.recovery.identity.generation;
  const { period, phase, swing, mask } = weather.cycle;
  const surface = s.devRuntime.world.surface;
  const rows = {};
  let step, issue;
  const update = ai.update, perceive = ai.perceive;
  const check = (what, actual, expected) => {
    if (!Number.isFinite(actual) || !Number.isFinite(expected) || Math.abs(actual - expected) > 1e-7)
      issue ??= { what, actual, expected, at: s.devElapsedMs, step };
  };
  ai.update = function (...args) {
    const [, { x, y }, moving, factor] = args;
    const deck = this.getPlayerLayer() === 1;
    const inside = surface.ceiling[Math.floor(y / surface.unit) * surface.cols + Math.floor(x / surface.unit)];
    const under = surface.decks.some((d) => {
      const dx = Math.abs(x - d.x), dy = Math.abs(y - d.y);
      return (d.axis === 'x' ? dx : dy) < d.halfLength && (d.axis === 'x' ? dy : dx) <= d.halfWidth;
    });
    const zone = !moving ? 'still' : deck ? 'deck' : inside ? 'roof' : under ? 'underpass' : 'open';
    const angle = 2 * Math.PI * (s.devElapsedMs / 1000 / period + phase / 100);
    const intensity = Math.max(0, Math.min(100, weather.intensity - swing * Math.cos(angle)));
    const exposed = zone === 'open' || zone === 'deck';
    const scale = exposed && weather.sky !== 'clear' ? 1 - mask * intensity / 10000 : 1;
    step = { zone, scale, moving };
    check('moving', Number(moving), Number(s.player.isMoving()));
    check('AI input', factor, scale);
    const row = rows[zone] ??= { updates: 0, perceptions: 0, min: 1 };
    row.updates++;
    const result = update.apply(this, args);
    check('active multiplier', this.stepScale, scale);
    return result;
  };
  ai.perceive = function (...args) {
    const result = perceive.apply(this, args);
    const [enemy] = args;
    const { profile, hearing } = enemy.config;
    const { hearingRadius, hearingStill, hasLineOfSight } = this.perception;
    const base = step.moving ? profile.hearingRange : profile.hearingStillRange;
    const dry = base * this.passiveRange(enemy) * this.getHearingRangeMultiplier() *
      (hasLineOfSight ? 1 : hearing.wallFactor);
    check('stationary hearing', Number(hearingStill), Number(!step.moving));
    check('perceived radius', hearingRadius, dry * step.scale);
    if (dry > 0 || !step.moving) {
      const row = rows[step.zone];
      row.perceptions++;
      const ratio = dry > 0 ? hearingRadius / dry : 1;
      if (!row.sample || ratio < row.min) {
        row.min = ratio;
        row.sample = { ms: s.devElapsedMs, moving: step.moving, dry, radius: hearingRadius };
      }
    }
    return result;
  };
  window.__stopHearing = () => {
    delete ai.update;
    delete ai.perceive;
    delete window.__stopHearing;
    return { rows, issue };
  };
}

async function walk(leg) {
  const game = window.__game, s = game.scene.getScene('RiftScene');
  const { navigation, dist, arc, yaw } = await import('/tools/field-routes/walk.mjs');
  const { deckPoint, deckLong, validSurfaceLayer } = await import('/src/generation/world-study/rift-surface.ts');
  const surface = s.devRuntime.world.surface, d = surface.decks[0];
  const sign = Math.sign(deckLong(d, s.devRuntime.world.layout.spawnPoint.x, s.devRuntime.world.layout.spawnPoint.y)) || 1;
  const approach = sign * (d.halfLength + 28), side = d.halfWidth + 20;
  const p = () => s.player.getPosition(), layer = () => s.ai.getPlayerLayer();
  const route = q => navigation(s).route({ ...p() }, q, 2);
  let points, face;
  if (leg === 'approach') {
    points = route(deckPoint(d, approach));
    face = d;
  } else if (leg === 'ascend') points = [deckPoint(d, 0)];
  else if (leg === 'descend') points = [deckPoint(d, -approach)];
  else if (leg === 'under') points = [...route(deckPoint(d, 0, -side)), deckPoint(d, 0)];
  else if (leg === 'exit') points = [deckPoint(d, 0, side)];
  else {
    // The nearest stocked room to the same bridge exit is stable across all
    // three legs even when the actual search node changes between worlds.
    const {kindlingNodes,contaminantNodes}=s.devRuntime.world.layout;
    const nodes=[...kindlingNodes,...contaminantNodes];
    const rest=deckPoint(d,0,side);
    const roof=surface.structures.filter(b=>b.kind==='roof' && nodes.some(({position:q})=>
        Math.abs(q.x-b.x)<b.sizeX/2 && Math.abs(q.y-b.y)<b.sizeY/2))
      .sort((a,b)=>dist(a,rest)-dist(b,rest))[0];
    if(!roof)throw Error('No sheltered supply');
    const alongX = roof.sizeX > roof.sizeY;
    const at = n => ({ x: roof.x + (alongX ? n : 0), y: roof.y + (alongX ? 0 : n) });
    const half = Math.max(roof.sizeX, roof.sizeY) / 2;
    if (leg === 'shelter') {
      points = route(at(-half - 16));
      face = roof;
    } else points = [at(leg === 'inside' ? 0 : half + 16)];
  }
  const layers = [layer()];
  let held = false, stopped = 0;
  const forward = on => {
    if (on === held) return;
    held = on;
    window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup',
      { key: 'w', code: 'KeyW', keyCode: 87, which: 87, bubbles: true, cancelable: true }));
  };
  return new Promise((resolve, reject) => {
    const end = error => {
      game.events.off('poststep', tick);
      clearTimeout(timer);
      forward(false);
      game.loop.sleep();
      if (error) reject(error);
      else resolve(layers);
    };
    const tick = () => {
      try {
        if (s.runController.isRunEnded() || s.frameCommit?.isBlocked() || !validSurfaceLayer(surface, p(), layer()))
          throw Error('Invalid step ' + JSON.stringify([leg, p(), layer()]));
        if (layer() !== layers.at(-1)) layers.push(layer());
        while (points.length && dist(p(), points[0]) < 5) points.shift();
        const target = points[0] ?? face;
        const dx = target && Math.round(arc(yaw(p(), target) - s.player.getFacingAngle()) / .0026);
        if (dx) {
          s.crystal.canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2 }));
          document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, buttons: 2 }));
          document.dispatchEvent(new MouseEvent('mouseup', { button: 2 }));
        }
        forward(!!points.length);
        if (!points.length && ++stopped >= 5 && !s.player.isMoving() && s.player.getSprite().body.velocity.lengthSq() === 0) end();
      } catch (e) { end(e); }
    };
    const timer = setTimeout(() => end(Error('Walk stalled ' + JSON.stringify([leg, p(), layer(), points]))), 90000);
    game.events.on('poststep', tick);
    game.loop.wake();
  });
}

async function readFrame() {
  const s = window.__game.scene.getScene('RiftScene');
  const { floorHeight } = await import('/src/generation/world-study/rift-surface.ts');
  const {weatherAt,weatherShelter}=await import('/src/generation/world-study/rift-weather.ts');
  const {audioManager}=await import('/src/managers/audio-manager.ts');
  const { keeperEyeHeight } = await import('/src/config/rift-distance.ts');
  const position = s.player.getPosition(), { x, y } = position, layer = s.ai.getPlayerLayer();
  const surface = s.devRuntime.world.surface, deck = surface.decks[0];
  const floor = floorHeight(surface, x, y, layer);
  const sky=surface.weather.sky, clock=s.devRuntime.exportRuntimeState().elapsedMs;
  const lit=s.devRuntime.scene.getObjectByName('rift/precipitation');
  const cloud=lit.geometry.attributes.position;
  const sound='amb-rift-'+sky;
  // Inspect the uniforms of materials actually compiled by the game. A
  // structure outside the frustum need not have a program in the new scene.
  const coatings = ['facilities', 'crossing'].map(name => {
    const mesh = s.devRuntime.scene.getObjectByName('rift/' + name);
    const material = mesh.material;
    const active = s.devRuntime.renderer.properties.get(material).uniforms?.siteWeather?.value;
    return { name, key: material.customProgramCacheKey(), values: active?.toArray() };
  });
  const voices=audioManager.getState().voices.filter(v=>v.key===sound);
  return {
    sky,weather:surface.weather, clock, front:weatherAt(surface.weather,clock),
    footstep:s.weatherFootsteps(), cover:weatherShelter(surface,x,y,layer)??'open',
    coatings, drops:lit.geometry.drawRange.count, vertex:Array.from(cloud.array.slice(0,6)),
    sounds:voices.length, loaded:window.__game.cache.audio.exists(sound),
    position, layer, floor, rise: floor - floorHeight(surface, x, y),
    view: s.devPresentation.player.position, eyeError: s.devRuntime.camera.position.y - floor - keeperEyeHeight,
    elapsed: s.devElapsedMs, signature: s.recovery.identity.signature, disk: JSON.parse(localStorage.getItem('coh-save-v1')).riftCheckpoint.sequence,
    distance: Math.hypot(x - deck.x, y - deck.y), expectedRise: layer * deck.rise,
  };
}

function checkWeather(frame,overhead){
  assert.equal(frame.cover,overhead);
  assert.equal(frame.clock,frame.elapsed);
  assert(frame.front.intensity>0 && frame.drops>0 && frame.vertex.every(Number.isFinite));
  assert(frame.front.footstep<1 && frame.footstep===(overhead==='open'?frame.front.footstep:1));
  assert(frame.loaded && frame.sounds<=1);
  const current = frame.front;
  const expected = ['rain','snow','ash'].map(sky => sky === frame.sky ? current.intensity * .01 : 0);
  expected.push(current.wind * .01);
  for (const { key, values } of frame.coatings) {
    assert(key.includes('/weather/'),key);
    if (values) assert.deepEqual(values,expected,key);
  }
}
function checkFrame(frame, layer, room=false) {
  checkWeather(frame,room?'roof':layer?'open':'bridge');
  assert.equal(frame.layer, layer);
  if(!room)assert(frame.distance < 10, 'Player must stand over the shared crossing');
  assert.equal(frame.view.layer, layer);
  assert.equal(frame.view.elevation, frame.floor);
  assert(Math.abs(frame.rise - frame.expectedRise) < .001);
  assert(Math.abs(frame.eyeError) < 1, 'First-person camera is on the wrong floor');
}

function expectedRestore(before) {
  const { position, layer, floor, elapsed, clock, footstep, vertex } = before;
  return { position, layer, floor, elapsed, clock, footstep, vertex };
}

async function resume(page, layer, room=false) {
  const site=room?'room':layer?'deck':'underpass';
  const before = await page.evaluate(readFrame);
  checkFrame(before, layer,room);
  assert.equal(before.sounds,1,'Expected a single weather voice on the walk');
  assert(before.coatings.some(c => c.values), 'Expected at least one rendered coating on approach');
  const capture = process.env.CAPTURE_DIR;
  if (capture) await page.screenshot({ path: join(capture, world + '-' + site + '.png') });
  // pagehide forces a final commit. Read what the title actually loaded.
  await page.reload();
  await page.waitForFunction(() => window.__game?.scene.isActive('MainMenuScene'));
  await page.locator('.joint-action:enabled').first().waitFor();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('coh-save-v1')).riftCheckpoint);
  assert(saved.sequence > before.disk && saved.runId);
  assert.equal(saved.identity.signature, before.signature);
  assert.equal(saved.identity.generation.package.algorithmRevision, 16);
  assert.deepEqual(saved.identity.generation.weather,before.weather);
  assert.equal(saved.elapsedMs, before.elapsed);
  assert.equal(saved.state.ai.playerLayer, layer);
  assert.deepEqual(saved.state.player.position, before.position);
  assert.deepEqual(saved.state.player.velocity, { x: 0, y: 0 });
  await freeze(page);
  await page.evaluate(() => {
    const game = window.__game;
    function observe() {
      const s = game.scene.getScene('RiftScene');
      if (!s?.nativeEntryFence?.isActive() || s.nativeEntryFence.preparedFrame == null) return;
      game.events.off('poststep', observe);
      window.__restoredFrame = { position: { ...s.player.getPosition() }, layer: s.ai.getPlayerLayer(),
        floor: s.devPresentation.player.position.elevation, elapsed: s.devElapsedMs,
        clock:s.devRuntime.exportRuntimeState().elapsedMs, footstep:s.weatherFootsteps(),
        vertex:Array.from(s.devRuntime.scene.getObjectByName('rift/precipitation').geometry.attributes.position.array.slice(0,6))
      };
    }
    game.events.on('poststep', observe);
  });
  await page.keyboard.press('Enter', { delay: 85 });
  await page.waitForFunction(() => window.__fieldReady);
  const source = await page.evaluate(() => window.__game.scene.getScene('RiftScene').recovery.checkpoint);
  assert.deepEqual(source, saved, 'The game must resume the exact committed checkpoint');
  assert.deepEqual(await page.evaluate(() => window.__restoredFrame), expectedRestore(before));
  const after = await page.evaluate(readFrame);
  checkFrame(after, layer,room);
  assert.deepEqual(after.weather,before.weather);
  assert.equal(after.signature, before.signature);
  assert.deepEqual(after.position, before.position);
  assert.equal(after.floor, before.floor);
  assert(after.elapsed >= saved.elapsedMs && after.elapsed - saved.elapsedMs <= 100.001);
  if (capture) {
    await page.screenshot({ path: join(capture, world + '-' + site + '-resumed.png') });
    await writeFile(join(capture, world + '-' + site + '.json'), JSON.stringify({
      world, site, before, restored: await page.evaluate(() => window.__restoredFrame), after
    },null,2) + '\n');
  }
  console.log('PASS', world, site,before.sky,'hearing', before.footstep,  saved.sequence, after.position, 'floor', after.floor, 'eye error', after.eyeError);
  return saved.runId;
}

const server = await createServer({
  logLevel: 'error', cacheDir: 'node_modules/.vite-surface-recovery',
  server: { host: '127.0.0.1', port: 0, strictPort: false, open: false, hmr: false, watch: null },
});
try {
  await server.listen();
  process.env.DEV_URL = 'http://127.0.0.1:'+server.httpServer.address().port;
  await withRift('low', async page => {
    page.setDefaultTimeout(180000);
    await page.waitForFunction(() => window.__fieldReady);
    // Gameplay is already frozen. Let the HTML departure curtain finish
    // its own fade without advancing the first controllable world frame.
    await page.locator('.rift-loading').waitFor({ state: 'detached' });
    const recipe = await page.evaluate(() => {
      const r = window.__game.scene.getScene('RiftScene').recovery.identity.generation;
      return [r.package.algorithmRevision, r.profile.id, r.requestedSeed, r.gradeDefinition.id];
    });
    assert.deepEqual(recipe, [16, world, seed, 'low']);
    const capture = async tag => {
      if (process.env.CAPTURE_DIR) await page.screenshot({ path: join(process.env.CAPTURE_DIR, world + '-' + tag + '.png') });
    };
    const hearing = process.argv.includes('--hearing');
    const logs = [];
    async function move(leg) {
      if (!hearing) return page.evaluate(walk, leg);
      await page.evaluate(traceHearing);
      try {
        return await page.evaluate(walk, leg);
      } finally {
        const { rows, issue } = await page.evaluate(() => window.__stopHearing());
        assert(!issue, leg + ' ' + JSON.stringify(issue));
        logs.push(rows);
      }
    }
    await capture('entry');
    assert.deepEqual(await move('approach'), [0]);
    await capture('approach');
    assert.deepEqual(await move('ascend'), [0, 1]);
    const run = await resume(page, 1);
    assert.deepEqual(await move('descend'), [1, 0]);
    assert.deepEqual(await move('under'), [0]);
    assert.equal(await resume(page, 0), run);
    assert.deepEqual(await move('exit'), [0]);
    console.log('PASS crossed the bridge and left the underpass on foot');
    if (process.argv.includes('--shelter')) for (const leg of ['shelter', 'inside', 'outside']) {
      assert.deepEqual(await move(leg), [0]);
      const pose = await page.evaluate(() => {
        const s = window.__game.scene.getScene('RiftScene'), surface = s.devRuntime.world.surface;
        const p = s.player.getPosition();
        const ceiling = surface.ceiling[Math.floor(p.y / surface.unit) * surface.cols + Math.floor(p.x / surface.unit)];
        return { p, ceiling, hp: s.combat.getHealth() };
      });
      assert.equal(pose.ceiling > 0, leg === 'inside');
      if(leg==='inside') assert.equal(await resume(page,0,true),run);
      await capture(leg);
      console.log('PASS', leg, pose);
    }
    if (hearing) {
      const signature = await page.evaluate(() => window.__game.scene.getScene('RiftScene').recovery.identity.signature);
      const receipt = { world, seed, signature, sites: {} };
      const zones = ['open', 'deck', 'underpass', 'still'];
      if (process.argv.includes('--shelter')) zones.push('roof');
      for (const zone of zones) {
        const rows = logs.map((log) => log[zone]).filter(Boolean);
        const total = (key) => rows.reduce((n, row) => n + row[key], 0);
        const min = Math.min(...rows.map((row) => row.min));
        assert(total('updates') > 0 && total('perceptions') > 0, 'No AI samples at ' + zone);
        assert(zone === 'open' || zone === 'deck' ? min < 1 : Math.abs(min - 1) < 1e-7);
        const sample = rows.find((r) => r.min === min && r.sample)?.sample;
        assert(sample, zone);
        receipt.sites[zone] = { updates: total('updates'), perceptions: total('perceptions'), min, sample };
        console.log('PASS live hearing', zone, total('updates'), 'updates', total('perceptions'), 'perceptions, min', min);
      }
      if (process.env.CAPTURE_DIR)
        await writeFile(join(process.env.CAPTURE_DIR, world + '-hearing.json'), JSON.stringify(receipt));
    }
  }, { walkToGate: true, world, seed, duringDeparture: freeze });
} finally {
  await server.close();
}
