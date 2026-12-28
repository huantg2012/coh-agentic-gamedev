// node tools/qa/check-assimilation-comparison.mjs         Read the nine saved rows only.
// Add --run to replay in isolated contexts. --from DIR reduces an existing raw run to stdout.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import 'tsx/esm';
import { withRift, launchRiftBrowser } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';

const { GAME_CONSTANTS } = await import('../../src/config/constants.ts');
const { riftMetres } = await import('../../src/config/rift-distance.ts');
const { FIELD_CURVES, FIELD_PRESSURE } = await import('../../src/generated/rift-field-pressure.ts');
const { FIRST_CONTACT_POINTS, resolvePrimaryAssimilation, getPrimaryModulators } =
  await import('../../src/systems/assimilation-system.ts');
const { forecastPrimarySight, forecastPrimaryPatrolSight } = await import('../../src/systems/rift-sight.ts');
const archive = new URL('../../docs/qa/artifacts/assimilation-primary/comparison.json', import.meta.url);
const world = 'crystal-fibre', seed = 156;
const conditions = {
  world, seed, route: 'attack', fixed: true, hz: 30, limit: 180, mode: 'primary-v2',
  kit: [['crowbar', { version: 8, rank: 0, origin: 'relief' }]], hp: 100, pollution: 15, coreRate: .79,
  method: '每趟用独立空白存档，步行到门口并选图。只有两个满值组在出发前设置主源和点数。新档保留第二次翻找时的自然同化。',
  measurement: '在玩家首次能操作时读取视距、移速、污染速率和首名巡兵的正面识别距离。伤害取自玩家受击事件，实付和追击时间取自本趟记录。',
  criteria: '同档地图和行装必须一致。新档应完成两次翻找并撤离。满同源应能击杀巡兵、零追击且无伤撤离。满异源应在此路线阵亡，薪柴结算为零。',
  scope: '导航知道地形及目标，依据视野和追击调整行进。初次交还控制时可能有微小时间差。单个种子不能用于估算死亡率。',
};
const jobs = ['low', 'medium', 'severe'].flatMap(grade =>
  Object.entries({ fresh: null, friendly: world, foreign: 'cinder-ridge' }).map(([key, source]) =>
    ({ grade, source, file: grade + '-' + key + '.json' })));
const options = grade => ({ world, seed, grade, route: conditions.route, fixed: true, hz: 30, limit: conditions.limit });
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const round = n => Number(n.toFixed(5));

function compact({ start, hits, trip, estimate }, { grade, source }) {
  assert.deepEqual(trip.options, options(grade));
  assert.deepEqual(trip.kit, conditions.kit);
  assert.equal(start.mode, conditions.mode);
  assert.equal(start.world, 'r100-' + world);
  assert.equal(start.primary.primary, source);
  assert.equal(estimate, '预计视距 ' + start.meters);
  assert.equal(start.hp, conditions.hp);
  assert.equal(trip.multiplier, conditions.coreRate);
  assert.deepEqual([trip.world, trip.requested, trip.grade], [world, seed, grade]);
  const end = trip.end;
  assert.equal(end.searches, new Set(trip.collected).size);
  return {
    grade, actualSeed: trip.actual, hash: trip.hash, primary: source, points: start.primary.points,
    patrolId: start.guardId, startPollution: round(start.p), sightM: round(start.vision), patrolSightM: round(start.aggro),
    speedMps: round(riftMetres(start.speed)), pollutionPerSec: round(start.pollPerSec),
    hits: end.hits, weaponPollution: round(trip.paid['gear-hit'] ?? 0), pursuitMs: Math.round(end.pursuit),
    injuries: hits.map(({ ms, source, amount }) => ({ ms: Math.round(ms), source, amount })),
    searches: end.searches, kills: end.kills, elapsedMs: end.ms, hp: end.hp, pollution: end.poll,
    assimilation: end.assim, kindlingSettled: trip.settled, result: trip.reason, saved: trip.saved,
  };
}

function validate(data) {
  assert.deepEqual(data.conditions, conditions);
  assert.equal(data.rows.length, jobs.length);
  assert.equal(new Set(data.rows.map(row => row.hash)).size, 3);
  const close = (n, ref) => assert(Number.isFinite(n) && Math.abs(n - ref) < .0001, n + ' ≠ ' + ref);
  for (const [i, { grade, source }] of jobs.entries()) {
    const r = data.rows[i], reference = data.rows[i - i % 3];
    assert.deepEqual([r.grade, r.primary, r.points], [grade, source, source ? 100 : 0]);
    assert.match(r.hash, /^[a-f0-9]{8}$/);
    assert.deepEqual([r.hash, r.actualSeed, r.patrolId], [reference.hash, seed, 'ENM_INF_01']);
    const p = resolvePrimaryAssimilation({ version: 1, worlds: source ? { [source]: 100 } : {}, unattributed: 0 }, source, world);
    assert(r.startPollution >= conditions.pollution && r.startPollution < conditions.pollution + .2);
    close(r.sightM, riftMetres(forecastPrimarySight(grade, r.startPollution, p)));
    close(r.patrolSightM, riftMetres(forecastPrimaryPatrolSight(grade, p)));
    close(r.speedMps, riftMetres(GAME_CONSTANTS.PLAYER.SPEED * getPrimaryModulators(r.startPollution, p).speedMult));
    close(r.pollutionPerSec, FIELD_CURVES[grade].chaosStartRate * conditions.coreRate * p.pollutionFactor);
    close(r.weaponPollution, r.hits * 5 * p.pollutionFactor);
    const damage = FIELD_PRESSURE.find(x => x.grade === grade).damage * p.damageFactor;
    let hp = conditions.hp;
    for (const hit of r.injuries) {
      assert(hit.ms > 0 && hit.ms <= r.elapsedMs && hp > 0);
      assert.match(hit.source, /^ENM_(INF|REW)_\d+$/);
      close(hit.amount, damage);
      hp = Math.max(0, hp - hit.amount);
    }
    assert.equal(r.hp, hp);
    assert.equal(r.saved, true);
    assert(r.pursuitMs >= 0 && r.pursuitMs <= r.elapsedMs && r.elapsedMs <= conditions.limit * 1000);
    assert(r.pollution >= r.startPollution && r.pollution < 100);
    assert.equal(r.assimilation, source ? 100 : FIRST_CONTACT_POINTS);
    if (p.friendly) assert(r.kills > 0 && !r.injuries.length && r.pursuitMs === 0);
    else assert(r.pursuitMs > 0 && r.injuries.length);
    if (p.lethal) assert(r.result === 'player_died' && hp === 0 && r.kindlingSettled === 0);
    else assert(r.result === 'extract' && hp > 0 && r.searches >= 2 && r.kindlingSettled > 0);
  }
}

async function capture(browser, { grade, source }) {
  let estimate, result;
  await withRift(grade, async page => {
    await page.waitForFunction(() => window.__fieldReady);
    result = await page.evaluate(async opts => {
      const s = window.__game.scene.getScene('RiftScene');
      const { riftMetres, metresText } = await import('/src/config/rift-distance.ts');
      const guard = s.ai.enemies.find(e => e.spawnData.patrolRules && e.ai.state !== 'chase');
      const range = s.visibility.getEffectiveRadius(0);
      const start = {
        world: s.recovery.identity.generation.package.id, mode: s.chaos.exportRuntimeState().assimilationMode,
        primary: s.chaos.getPrimary(), vision: riftMetres(range), meters: metresText(range),
        speed: s.player.getEffectiveSpeed(), pollPerSec: s.chaos.getRate(), hp: s.combat.getHealth(), p: s.chaos.getValue(),
        guardId: guard.id, aggro: riftMetres(guard.config.sight.rangeCore * s.ai.passiveRange(guard)),
      };
      const { runTrip } = await import('/tools/field-routes/pilot.mjs');
      const { eventBus } = await import('/src/core/event-bus.ts');
      const { GameEvent } = await import('/src/types/events.ts');
      const hits = [], onHit = evt => hits.push({ ms: s.devElapsedMs, ...evt });
      eventBus.on(GameEvent.PLAYER_DAMAGED, onHit);
      try { return { start, hits, trip: await runTrip(opts) }; }
      finally { eventBus.off(GameEvent.PLAYER_DAMAGED, onHit); }
    }, options(grade));
  }, {
    browser, natural: true, walkToGate: true,
    beforeDeparture: page => page.evaluate(async ({ source, seed }) => {
      history.replaceState(null, '', '/?seed=' + seed);
      const path = '/src/managers/game-state.ts';
      const url = performance.getEntriesByType('resource').find(e => new URL(e.name).pathname === path)?.name ?? path;
      const { gameState } = await import(url);
      if (gameState.getAssimilation() !== 0) throw Error('Expected a fresh save');
      if (source) gameState.setAssimilation(100, source);
    }, { source, seed }),
    inspectGrade: async page => {
      await page.locator('[data-destination="' + world + '"]').click();
      assert.match(await page.locator('.rift-relation').innerText(), !source ? /首次/ : source === world ? /友好/ : /致命/);
      estimate = await page.locator('.inventory-grade-sight').innerText();
    },
    duringDeparture: async page => {
      if (source && source !== world) await page.getByRole('button', { name: '仍然出发' }).click();
      await freeze(page);
    },
  });
  return { ...result, estimate };
}

async function replay() {
  const dir = await mkdtemp(join(tmpdir(), 'coh-primary-'));
  console.log('本次实测目录', dir);
  process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
  if (process.platform === 'darwin') process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const { createServer } = await import('vite');
  const server = await createServer({ logLevel: 'error', cacheDir: join(dir, 'vite'),
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null } });
  let chrome;
  try {
    await server.listen();
    process.env.DEV_URL = server.resolvedUrls.local[0];
    chrome = await launchRiftBrowser();
    const browser = { async newContext(opts) {
      const context = await chrome.newContext(opts);
      context.setDefaultTimeout(90000);
      return context;
    } };
    for (const job of jobs) {
      console.log(job.file);
      await writeFile(join(dir, job.file), JSON.stringify(await capture(browser, job)));
    }
  } finally {
    await chrome?.close();
    await server.close();
  }
  return dir;
}

const [mode, input] = process.argv.slice(2);
assert(!mode || mode === '--run' || (mode === '--from' && input), 'Use --run or --from DIR');
const dir = mode === '--run' ? await replay() : input;
const data = dir ? { conditions, rows: await Promise.all(jobs.map(async job =>
  compact(await read(join(dir, job.file)), job))) } : await read(archive);
validate(data);
const json = JSON.stringify(data, null, 2) + '\n';
if (mode === '--from') process.stdout.write(json);
else {
  if (dir) await writeFile(join(dir, 'comparison.json'), json);
  console.log('通过九趟同图对照，三档视距、索敌、步速、污染实付、追击、受击和离场结算符合预期。');
}
