/** Recheck three comparable routes from a frozen, compact ledger. This is a
 * supplement to the older full field archive, whose weapon pool was different.
 * Run with node --import tsx, optionally setting CAPTURE_DIR and --write. */
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createR100AutomaticRecipe, createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { discernible } from '../../src/systems/crystal/field-focus.ts';
import { riftMetres } from '../../src/config/rift-distance.ts';
import { forecastSight } from '../../src/systems/rift-sight.ts';
import { FIELD_CURVES } from '../../src/generated/rift-field-pressure.ts';
import { validateResume } from './reload.mjs';
import { worlds, grades, jobs, seeds } from './jobs.mjs';
import { groupReport, survived, metGoal, offered, decisions, loss, percentile, round, sameDecision, tripKey } from './metrics.mjs';

const artifact = new URL('../../docs/qa/artifacts/keeper-field/grade-runs.jsonl', import.meta.url);
const manifest = new URL('grade-maps.jsonl', artifact);
const controls = new URL('grade-controls.json', artifact);
const folder = process.env.CAPTURE_DIR;
const write = process.argv.includes('--write');
const districts = process.argv.includes('--districts');
const districtFolder = process.env.DISTRICT_DIR ?? folder;
if (districts) {
  assert(districtFolder && process.env.DISTRICT_MAPS, 'Set DISTRICT_DIR and DISTRICT_MAPS to r15 results');
  assert(!process.argv.includes('--controls') && !process.argv.includes('--write-controls'));
} else if (write || process.argv.includes('--write-controls')) {
  assert.equal(createR100ProductionRecipe(worlds[0], seeds[0], grades[0]).package.algorithmRevision, 14,
    '历史行程只接受第 14 版地图。请用 district-runs.mjs 保存第 15 版对照。');
}
const selected = process.env.GRADE ? [process.env.GRADE] : grades;
assert(selected.every(g => grades.includes(g)) && (!write || selected.length === grades.length));
const plans = ['attack', 'avoid', 'return'].flatMap(jobs).filter(j => selected.includes(j.grade));
const name = (j) => [j.world, j.grade, j.seed, j.route].join('-');
const load = (j) => JSON.parse(readFileSync(join(folder, name(j) + '.json'), 'utf8'));
const lines = path => readFileSync(path, 'utf8').trim().split('\n').map(s => JSON.parse(s));
function districtMaps(path) {
  // Numeric and identifier-only columns from field-pressure/check-districts.ts.
  const [header, ...records] = readFileSync(path, 'utf8').trim().split(/\r?\n/);
  const names = header.split(',');
  const maps = records.map(line => {
    const cells = line.split(',');
    assert.equal(cells.length, names.length);
    const row = Object.fromEntries(names.map((key, i) => [key, cells[i]]));
    const {world: id, grade, identity: hash} = row, seed = Number(row.seed);
    assert(worlds.includes(id) && grades.includes(grade) && seeds.includes(seed));
    assert(Number(row.rooms) > 0 && Number(row.decks) > 0);
    const r = createR100ProductionRecipe(id, seed, grade);
    assert.equal(r.package.algorithmRevision, 15);
    assert.equal(r.districts.archetype, row.archetype);
    return {id, grade, seed, hash, cache: row.cache, archetype: row.archetype,
      recipe: checkpointChecksum(r), actual:Number(row.effective_seed),
      forwardMetres: riftMetres(forecastSight(grade, 15, 0)), rooms:Number(row.rooms), decks:Number(row.decks)};
  });
  assert.equal(maps.length, 90);
  assert.equal(new Set(maps.map(m => [m.id,m.grade,m.seed].join('/'))).size, maps.length);
  return maps;
}
const maps = districts ? districtMaps(process.env.DISTRICT_MAPS)
  : process.env.LAYOUT ? lines(process.env.LAYOUT) : folder ? [] : lines(manifest);
if (write) {
  assert(folder, 'Set CAPTURE_DIR to the trip directory');
  assert.equal(maps.length, worlds.length * grades.length * seeds.length, 'Set LAYOUT to the --all map record');
}
// This manifest belongs to the graded, first-person revision 14 cohort.
const recipe = (world, grade, seed) => checkpointChecksum(createR100AutomaticRecipe(world, seed, grade, true, true));
if (!folder && !districts) {
  assert.equal(maps.length, worlds.length * grades.length * seeds.length);
  for (const m of maps) {
    assert.equal(recipe(m.id, m.grade, m.seed), m.recipe, '出发规则已更新，需要重新验证行程');
    assert(m.forwardMetres > 0 && m.seen >= m.initialCount);
  }
}

// Keep the evidence that feeds the published metrics. Drop debug probes,
// per-frame tracking and screenshots. Death is a valid outcome, never a retry.
function keep(row) {
  const fields = ['world', 'grade', 'requested', 'actual', 'hash', 'options', 'gradeRules', 'kit',
    'goal', 'collected', 'fights', 'decision', 'reason', 'settled', 'saved', 'returned', 'hazards', 'pace', 'loot'];
  const result = Object.fromEntries(fields.map(k => [k, row[k]]));
  if (districts) Object.assign(result, { space: row.space, paid: row.paid, wall: row.wall });
  const pick = (o, keys) => o && Object.fromEntries(keys.split(' ').map(k => [k, o[k]]));
  result.start = pick(row.start, 'ms at hp poll assim wear load forwardMetres');
  result.return = pick(row.return, 'ms at hp poll load fuel');
  result.end = pick(row.end, 'ms at hp poll load fuel wear kills assim');
  result.totals = pick(row.totals, 'swings hits kills damage lostHp paid cancelled wear saturatedMs assimilation');
  result.choices = row.choices.map(c => pick(c, 'first last g form kind duty ground at atDecision distance range bearing lead minVisibility'));
  result.arrivals = row.arrivals;
  result.swings = row.swings.map(({ms, contact, hit}) => ({ms, contact, hit}));
  // A player may draw several patrols and take damage without landing
  // a hit. Preserve those contacts separately from attack-based fights.
  result.events = row.events.filter(([, e]) =>
    ['取到', '重新靠近出口', '追击', '脱身', '追上', '受伤'].includes(e)
    || (districts && ['绕开', '无通路', '阶段'].includes(e))
    // One-second waypoints power the player trace in the district atlas.
    // Older archives retain their original cap-only sampling policy.
    || (e === '位置' && (districts || row.pace.firstFullMs)));
  return result;
}

const output = districts ? join(districtFolder, 'r15-runs.jsonl') : artifact;
const rows = folder ? plans.map(load).map(keep) : lines(output).filter(j => selected.includes(j.grade));
const index = new Map(rows.map(r => [tripKey(r), r]));
assert.equal(rows.length, plans.length);
assert.equal(index.size, rows.length);
assert.equal(seeds.length, 10);
for (const plan of plans) {
  const id = name(plan);
  const j = index.get(id);
  const unfinished = districts && ['timeout','stranded','missed-exit'].includes(j?.reason);
  assert(unfinished || j && j.saved && j.returned && ['extract', 'player_died'].includes(j.reason), id);
  assert.deepEqual(j.options, plan);
  assert.equal(j.gradeRules, 2);
  if (maps.length) {
    const layout = maps.find(m => m.id === plan.world && m.seed === plan.seed && m.grade === plan.grade);
    assert(layout && layout.hash === j.hash && layout.actual === j.actual, 'Map or frozen rules changed: ' + id);
    if (districts) {
      assert.equal(j.space.revision, 15, id);
      assert.equal(j.space.recipe, layout.recipe, id);
      assert.equal(j.space.archetype, layout.archetype, id);
      assert.equal(j.goal, layout.cache, id);
      assert.equal(j.space.rooms, layout.rooms, id);
      assert.equal(j.space.decks, layout.decks, id);
      const {maxHeight, minHeight, metres, topMs, belowMs, indoorsMs} = j.space;
      assert([maxHeight, minHeight, metres].every(Number.isFinite) && maxHeight >= minHeight && metres >= 0, id);
      assert([topMs, belowMs, indoorsMs].every(t => Number.isInteger(t) && t >= 0 && t <= j.end.ms), id);
      assert(topMs + belowMs <= j.end.ms, id);
    }
    const sight = layout.forwardMetres ?? riftMetres(layout.openingSight.radiusPx);
    assert(Number.isFinite(j.start.forwardMetres) && Math.abs(j.start.forwardMetres - sight) < .04,
      '实测开场视距与地图预估不符 ' + id);
  }
  assert.deepEqual(j.kit, [['crowbar', { version:8, rank:0, origin:'relief' }]], id);
  assert(j.start.assim === 0 && Math.abs(j.start.poll - 15) < .1 && j.start.hp === 100 && j.start.wear === 60, id);
  // The fixed crowbar routes have no healing. An enemy-only counter
  // would understate the cost of crossing polluted terrain to avoid a fight.
  assert.equal(loss(j), j.start.hp - j.end.hp, id);
  if (unfinished) assert(!j.saved && !j.returned && !j.settled, id);
  else assert.equal(j.settled, survived(j) ? j.end.fuel : 0, id);
  assert.equal(j.fights.reduce((n, f) => n + f.hits, 0), j.totals.hits, id);
  const first = index.get(name({...plan,route:'attack'}));
  assert.equal(j.actual, first.actual, id);
  assert.equal(j.hash, first.hash, id);
  assert.deepEqual(j.start.at, first.start.at, id);
  assert.equal(j.goal, first.goal, id);
  assert.equal(new Set(j.choices.map(c => c.g)).size, j.choices.length, id);
  // Visibility itself is tested in the browser. Recheck spacing, time and
  // angle in the retained samples instead of counting distinct enemies.
  for (const [i, c] of j.choices.entries()) {
    assert(discernible(c.minVisibility) && c.minVisibility <= 1, '雾中轮廓不可辨认 ' + id);
    assert(c.lead >= 400 && c.distance >= 0 && c.distance <= 205 && c.range <= 165 && Math.abs(c.bearing) <= 45, id);
    const prev = j.choices[i - 1];
    // Coordinates recorded to the nearest world pixel.
    if (prev) assert(c.last - prev.last >= 1250 &&
      Math.hypot(prev.at[0] - c.atDecision[0], prev.at[1] - c.atDecision[1]) >= 111, id);
  }
}
const result = [];
for (const grade of selected) for (const world of worlds) {
  const group = groupReport(world, grade, rows);
  const route = key => seeds.map(seed => index.get(name({world,grade,seed,route:key})));
  const a = route('attack'), b = route('avoid'), c = route('return');
  const lacking = xs => xs.filter(j => !metGoal(j)).map(j => j.requested);
  const lost = xs => xs.filter(j => !survived(j)).map(j => j.requested);
  const delivered = xs => xs.filter(j => survived(j) && j.settled > 0).length;
  const fights = xs => xs.reduce((n,j) => n + j.fights.length, 0);
  const encounters = xs => xs.reduce((n,j) => n + j.choices.length, 0);
  const home = group.routes.return;
  const run = group.routes.attack;
  const avoid = group.routes.avoid;
  const stat = {
    world, grade, good:group.good, offeredEither:group.alternative, choices:encounters(a),
    recognizedMedian:run.options.mid, fights:fights(a), fightsAvoid:fights(b), decide:group.decide,
    pursued:[a,b,c].map(xs => xs.filter(j => j.events.some(([,e]) => e === '追击')).length),
    injured:[a,b,c].map(xs => xs.filter(j => j.totals.lostHp > 0).length),
    exit:[run.success, avoid.success, home.success], delivered:[delivered(a),delivered(b),delivered(c)],
    targets:[run.both,avoid.both], matchedReturn:group.leave, decision:group.choice,
    commonFirst:a.filter((j,i) => sameDecision(j,c[i])).length,
    missing:[lacking(a),lacking(b)], lost:[lost(a),lost(b),lost(c)], short:group.short,
    noChoice:group.noChoice, noLeave:group.noLeave, poll:run.poll, home:run.home, early:home.home,
    saturated:a.filter(j=>j.totals.saturatedMs>0).length,
    assimilation:round(a.reduce((n,j) => n + j.totals.assimilation, 0), 3),
  };
  assert.equal(group.good, a.filter(offered).length);
  assert.equal(group.decide, a.filter(decisions).length);
  if (districts) stat.trips = [a,b,c].map(xs => ({
    route: xs[0].options.route, fights:fights(xs), encounters:encounters(xs),
    kills:xs.reduce((n,j) => n + j.totals.kills, 0),
    unfinished:xs.filter(j => !j.saved).map(j => [j.requested,j.reason]),
    blocked:xs.filter(j => j.events.some(([,e]) => e === '无通路')).map(j => j.requested),
    onDeck:xs.filter(j => j.space.topMs > 0).length, below:xs.filter(j => j.space.belowMs > 0).length,
    indoors:xs.filter(j => j.space.indoorsMs > 0).length,
    metres:round(percentile(xs.map(j => j.space.metres))),
    heightRange:round(percentile(xs.map(j => j.space.maxHeight - j.space.minHeight))),
    full:group.routes[xs[0].options.route].full, home:group.routes[xs[0].options.route].home,
  }));
  result.push(stat);
}
if (write && districts) {
  writeFileSync(output, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
} else if (write) {
  const layouts = maps.map(({id, grade, seed, actual, hash, openingSight:sight}) => ({
    id, grade, seed, actual, hash, recipe:recipe(id, grade, seed),
    forwardMetres:round(riftMetres(sight.radiusPx), 3),
    initialCount:sight.initialCount, firstMs:sight.firstMs, seen:sight.seen, gapMs:sight.gapMs,
  }));
  writeFileSync(artifact, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
  writeFileSync(manifest, layouts.map(row => JSON.stringify(row)).join('\n') + '\n');
}
for (const row of result) console.log(JSON.stringify(row));

// Additional observations have different gear or a random map and real
// clock. They cannot replace losses, count towards the 270, or change which
// route is paired with a fixed attack.
if (process.argv.includes('--controls')) {
  assert.equal(selected.length, grades.length);
  const extra = process.env.CONTROL_DIR;
  const read = j => JSON.parse(readFileSync(join(extra, j.tag + '.json'), 'utf8'));
  const plans = [...jobs('goggles'), ...jobs('natural')];
  const bundle = extra ? {
    runs: plans.map(plan => {
      const r = read(plan);
      assert(r.choices.every(c => discernible(c.minVisibility)), plan.tag);
      return {
        job:r.options, world:r.world, grade:r.grade, seed:r.requested, actual:r.actual, hash:r.hash,
        kit:r.kit, startMetres:round(r.start.forwardMetres, 3),
        engaged:r.fights.length, choices:r.choices.length, offered:offered(r), decision:decisions(r),
        sightings:r.choices.map(c => ({
          group:c.g, firstMs:c.first, metres:round(riftMetres(c.distance), 3),
          leadMs:c.lead, minVisibility:round(c.minVisibility, 6),
        })),
        chases:r.events.filter(([,e]) => e === '追击').length, enemyDamage:r.totals.lostHp,
        endMs:r.end.ms, hp:r.end.hp, poll:r.end.poll, wear:r.end.wear,
        reason:r.reason, saved:r.saved, returned:r.returned, settled:r.settled,
        goal:r.goal, collected:r.collected, shots:r.shots,
      };
    }),
    reloads: jobs('reload').map(read),
  } : JSON.parse(readFileSync(controls, 'utf8'));
  assert.deepEqual(bundle.runs.map(r => r.job), plans);
  assert.deepEqual(bundle.reloads.map(r => r.job), jobs('reload'));
  for (const r of bundle.reloads) {
    validateResume(r);
    // The native entry fence presents the saved frame before the first
    // controllable step. Never substitute the later frame's sight or time.
    assert.equal(r.first.elapsed, r.checkpoint.ms, r.job.tag);
    assert(Number.isFinite(r.first.metres) && r.first.metres >= 0);
    assert.equal(r.first.expected, r.first.metres.toFixed(1) + ' 米', r.job.tag);
    assert.equal(r.first.hud, r.first.expected, r.job.tag);
    console.log(r.job.tag, '存档与首帧', round(r.first.elapsed), '毫秒，视距', r.first.hud,
      '交回控制权时另经过', round(r.after.clock - r.first.elapsed), '毫秒。');
    const { world, grade, seed } = r.job;
    assert.equal(r.checkpoint.hash, index.get(name({world, grade, seed, route:'attack'})).hash);
    for (const view of [r.before, r.after]) {
      assert.equal(view.sightClock, view.fieldClock);
      assert.equal(view.sightScale, FIELD_CURVES[grade].fieldSightPercent / 100);
    }
  }
  for (const r of bundle.runs) {
    assert(worlds.includes(r.world) && r.grade === r.job.grade && r.endMs > 0 && r.startMetres > 0);
    assert(r.saved && r.returned && ['player_died', 'extract'].includes(r.reason), r.job.tag);
    assert(r.kit.some(([id,roll]) => id === 'crowbar' && roll.origin === 'relief'));
    assert.equal(r.sightings.length, r.choices);
    assert.equal(new Set(r.sightings.map(c => c.group)).size, r.choices);
    for (const c of r.sightings) {
      assert(c.firstMs >= 0 && c.leadMs >= 400 && c.firstMs + c.leadMs <= r.endMs);
      assert(c.metres >= 0 && c.metres <= 10.6 && discernible(c.minVisibility));
    }
    if (r.job.natural) {
      assert(!r.job.fixed && r.shots?.length && r.kit.length === 1);
    } else {
      const control = index.get(name(r.job));
      assert.equal(r.hash, control.hash);
      assert.equal(r.actual, control.actual);
      assert(r.kit.length === 2 && r.kit.some(([id,roll]) => id === 'mask_watch' && !roll.affixes?.length));
      assert.equal(r.startMetres.toFixed(1), '9.7');
    }
  }
  if (extra && process.argv.includes('--write-controls'))
    writeFileSync(controls, JSON.stringify(bundle, null, 2) + '\n');
  // Pool raw observations before taking the median. The three maps
  // need not have the same number of subsequent encounters.
  for (const grade of selected) {
    const routes = rows.filter(j => j.grade === grade);
    const onward = routes.filter(j => j.options.route === 'attack')
      .flatMap(j => j.choices.slice(1).map(c => riftMetres(c.distance)));
    const distance = percentile(onward);
    console.log(grade, '首组之后', onward.length, '组，初见距离中位数',
      distance === null ? '无样本' : distance.toFixed(2) + ' 米');
    for (const route of ['attack', 'avoid', 'return']) {
      const trips = routes.filter(j => j.options.route === route);
      const damage = trips.map(j => j.totals.lostHp);
      const total = trips.map(loss);
      console.log(route, '敌袭受伤', damage.filter(x => x > 0).length, '趟，损失中位数', percentile(damage),
        '点。含环境伤害', total.filter(x => x > 0).length, '趟，损失中位数', percentile(total), '点。');
    }
  }
  // Match the same patrol in the same generated world. Comparing the nth
  // sighting instead would silently substitute a different group after a miss.
  const changes = [];
  for (const r of bundle.runs.filter(r => !r.job.natural)) {
    const base = index.get(name(r.job));
    for (const c of r.sightings) {
      const match = base.choices.find(v => v.g === c.group);
      if (match) changes.push(c.metres - round(riftMetres(match.distance), 3));
    }
  }
  assert(changes.length > 0 && changes.every(Number.isFinite));
  const n = changes.length, median = percentile(changes);
  console.log('两套行装均有观察机会的同组巡逻者', n, '组。戴护目镜时有', changes.filter(x => x > 0).length,
    '组在更远处看清。逐组初见距离差的中位数', median.toFixed(2), '米。');
  for (const natural of [false, true]) {
    const group = bundle.runs.filter(r => !!r.job.natural === natural);
    console.log(natural ? '随机世界，实时操作' : '重污染，另戴护目镜',
      group.length, '趟，撤离', group.filter(survived).length, '带回两处薪柴', group.filter(r => survived(r) && metGoal(r)).length);
  }
}
