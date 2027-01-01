// node --import tsx tools/map-workshop/check-rehearsal.ts [--all > /tmp/travel.csv]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_CONSTANTS } from '@/config/constants';
import { routeCamera } from '@/dev/map-workshop/route-camera';
import { keeperEyeHeight, riftMetres } from '@/config/rift-distance';
import { checkDirectExit } from './check-direct-exit';
import { workshopCohort } from './cohort';
import { sourceOf } from '@/dev/map-workshop/draft';
import { draftPatrols } from '@/dev/map-workshop/draft-patrols';
import { facilities } from '@/dev/map-workshop/facilities';
import { distance, fromProduction } from '@/dev/map-workshop/model';
import { intervalHint } from '@/dev/map-workshop/patrol-intervals';
import { previewPatrols, beforeContact } from '@/dev/map-workshop/patrol-preview';
import { rehearse } from '@/dev/map-workshop/rehearsal';
import { routeChange, signedDelta } from '@/dev/map-workshop/route-change';
import { routeGuide, guideOffset, offsetText } from '@/dev/map-workshop/route-guide';
import { appendVisit, newVisit, reviewVisit, walkthroughs } from '@/dev/map-workshop/walkthrough';
import { inspect } from '@/dev/map-workshop/terrain';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { archivedWeather, archivedWatchRule } from '@/dev/map-workshop/archive';
import {
  createR100DistrictRecipe,
  createR100EnvironmentRecipe,
  createR100ProductionRecipe,
} from '@/generation/world-study/r100-package';
import { habitatPlan } from '@/generation/world-study/rift-habitats';
import { bodyPathClear } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { patrolStepMs } from '@/generation/world-study/r100-patrol-windows';
import { footstepScale } from '@/generation/world-study/rift-weather';
import { createEnemyTypeConfig } from '@/entities/enemy-factory';
import { floorHeight, surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';

const all = process.argv.includes('--all');
const legacy = process.argv.includes('--r15');
const cohort = workshopCohort(legacy);
const near = (x: number, y: number) => assert(Math.abs(x - y) < 1e-4, x + ' ≠ ' + y);
const results = [
  'world,grade,seed,route,way,length_m,duration_ms,view_only_ms,exposed_ms,seen,observers,first_exposed_ms,while_searching_ms' +
    (legacy ? '' : ',heard_ms,masked_ms,forward_groups,ahead_groups,overlap_groups,short_gap_groups'),
];
let maps = 0;
for (const name of all ? cohort.files : cohort.files.slice(0, 1)) {
  const lines = readFileSync('docs/qa/' + name + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/);
  const header = lines.shift()!.split(',');
  for (const row of lines) {
    const cells = row.split(',');
    const col = (name: string) => cells[header.indexOf(name)]!;
    const source = sourceOf(col('world'), col('grade'), Number(col('seed')));
    const { world, seed, grade } = source;
    const reference = grade === 'low' && world === 'crystal-fibre' && seed === 156;
    if (
      !all &&
      !reference &&
      !(grade === 'severe' && world === 'ruptured-film' && seed === 156) &&
      !(grade === 'medium' && world === 'cinder-ridge' && seed === 92)
    )
      continue;
    const recipe = legacy
      ? createR100DistrictRecipe(world, seed, grade)
      : createR100EnvironmentRecipe(world, seed, grade, archivedWeather(col), archivedWatchRule(col, grade));
    const map = createR100ProductionMap(recipe);
    assert.equal(map.metadata.signature, col('signature'));
    assert.equal(generatedRiftIdentity(map.layout, recipe, map).signature, col('identity'));
    const f = fromProduction(source, recipe, map, 0);
    // Expected from the frozen grade, independent of the workshop helper.
    const factor = legacy ? 1 : Math.min(recipe.gradeDefinition.fieldSightPercent ?? 100, 100) / 100;
    if (!legacy) assert.equal(factor, grade === 'severe' ? 0.76 : 1);
    const c = inspect(f);
    assert.deepEqual(draftPatrols(f), map.layout.enemySpawns);
    if (!legacy) checkDirectExit(f, c, map, recipe, col);
    const s = c.surface!;
    const { spawnPoint, extractionPoint, enemySpawns } = map.layout;
    const senses = enemySpawns.map((g) => createEnemyTypeConfig(g.type, g.form, g.patrolRules));
    for (const route of ['main', 'detour'] as const) {
      const study = rehearse(f, c, route, 'bridge');
      assert(
        study && study.options.length === 3,
        JSON.stringify([source, c.issues, route, study?.options.map((o) => o.way)]),
      );
      assert.equal(rehearse(f, c, route, 'bridge'), study);
      const ground = rehearse(f, c, route, '')!;
      assert.equal(ground.baseline, study.baseline);
      assert.deepEqual(ground.options.map((o) => o.way), ['ground']);
      assert.equal(study.guards.length, enemySpawns.length);
      for (let i = 0; i < enemySpawns.length; i++) {
        const { spawn } = enemySpawns[i]!;
        const p: Float32Array = study.frames[0]!.xyAngle;
        assert.equal(p[i * 3], 8 * spawn.col + 4);
        assert.equal(p[i * 3 + 1], 8 * spawn.row + 4);
      }
      for (const { way, journey: j } of study.options) {
        const last = j.samples[j.samples.length - 1]!;
        near(distance(j.samples[0]!, spawnPoint), 0);
        near(distance(last, extractionPoint.position), 0);
        near(last.elapsed, j.duration);
        function eye(index: number, watchGroup?: number) {
          const reading = j.samples[index]!;
          const segment = { path: j, book: study!, index, watchGroup };
          const view = routeCamera(segment, s, watchGroup !== undefined);
          const { spot } = view;
          near(view.elapsed, reading.elapsed);
          near(distance(spot, reading), 0);
          assert.equal(spot.layer, reading.layer);
          assert.equal(spot.shelter, reading.shelter);
          near(spot.altitude - keeperEyeHeight, floorHeight(s, reading.x, reading.y, reading.layer));
          assert.equal(view.centers.length, reading.sees);
          if (watchGroup === undefined) {
            const first = j.samples[index+1];
            if (first && !reading.stop && distance(first, reading)) {
              assert(!view.stopped);
              near(spot.dx, (first.x - reading.x) / distance(first, reading));
              near(spot.dy, (first.y - reading.y) / distance(first, reading));
            }
          } else if (view.target) {
            const t = view.target;
            assert.equal(t.group, watchGroup);
            near(spot.dx * t.distance, t.x - reading.x);
            near(spot.dy * t.distance, t.y - reading.y);
          }
          return view;
        }
        eye(0);
        assert(eye(j.samples.length - 1).stopped);
        const pause = j.samples.findIndex(row => row.stop);
        if (pause >= 0) assert(eye(pause).stopped);
        const bridge = facilities(f).find(p => p.deck)!;
        const delta = routeChange(study.baseline, j, bridge, way);
        if (way === 'ground') assert(!delta);
        else {
          assert(delta && delta.tick >= 0);
          const point = j.samples[delta.tick]!;
          eye(delta.tick);
          if (way === 'over') assert.equal(point.layer, 1);
          else {
            assert.equal(point.layer, 0);
            assert.equal(point.shelter, 'bridge');
          }
          assert(distance(point, bridge) <= 5);
          near(delta.metres, riftMetres(last.walked - study.baseline.samples.at(-1)!.walked));
          near(delta.heard * 1000, j.heardMs - study.baseline.heardMs);
          near(delta.exposed * 1000, j.exposedMs - study.baseline.exposedMs);
          assert(!signedDelta(delta.metres, '米').includes('−0.0'));
        }
        assert.equal(
          j.samples.some((p) => p.layer === 1),
          way === 'over',
        );
        const stops = route === 'main' ? 1 : 2;
        const guide = routeGuide(route, way, j);
        assert.equal(guide.destination, 'exit');
        near(guide.length, last.walked);
        assert.equal(guide.marks.filter((m) => m.stop).length, stops);
        for (const mark of [guide.marks[0]!, guide.marks.at(-1)!]) near(guideOffset(guide, mark).distance, 0);
        assert(guide.marks.some((m) => m.direction !== undefined));
        if (way === 'over') {
          const bridge = s.decks[0]!;
          const point = { x: bridge.x, y: bridge.y, layer: 1 };
          assert(guideOffset(guide, point).distance <= bridge.halfWidth);
          const deck = guide.marks.find((m) => m.layer === 1)!;
          near(guideOffset(guide, deck).distance, 0);
          assert(!('flags' in deck));
        }
        near(
          j.duration,
          (1000 * last.walked) / GAME_CONSTANTS.PLAYER.SPEED + stops * GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS,
        );
        let heard = 0,
          masked = 0;
        let exposed = 0,
          clear = 0,
          searching = 0;
        const stopNames = new Set<string>();
        const watchers = new Set<number>(),
          seen = new Set<number>();
        for (const [i, p] of j.samples.entries()) {
          const dt = (j.samples[i + 1]?.elapsed ?? p.elapsed) - p.elapsed;
          assert(dt >= 0 && dt <= patrolStepMs);
          assert(validSurfaceLayer(s, p, p.layer));
          if (p.stop) stopNames.add(p.stop);
          if (p.exposed) {
            exposed += dt;
            if (p.stop) searching += dt;
          } else if (p.sees) clear += dt;
          const xy = p.xyAngle;
          const full: Float32Array = study.frames[i]!.xyAngle;
          if (legacy || p.elapsed === i * patrolStepMs) assert.equal(xy, full);
          else {
            assert.equal(p, last);
            const prior: Float32Array = study.frames[i - 1]!.xyAngle;
            const weight = (p.elapsed - (i - 1) * patrolStepMs) / patrolStepMs;
            assert(weight >= 0 && weight < 1);
            for (let k = 0; k < xy.length; k++) {
              const offset = full[k]! - prior[k]!;
              const arc = Math.atan2(Math.sin(offset), Math.cos(offset));
              const expected: number = prior[k]! + (k % 3 === 2 ? arc : offset) * weight;
              if (k % 3 === 2) near(Math.cos(expected - xy[k]!), 1);
              else assert.equal(xy[k], Math.fround(expected));
            }
          }
          if (p.stop || dt === 0) assert(!p.heard && !p.masked);
          assert.equal(p.stepRange, footstepScale(s, p.x, p.y, p.layer, p.elapsed));
          if (p.shelter) assert.equal(p.stepRange, 1);
          const expected: number[] = senses.map(({ profile, hearing, sight }, j): number => {
            const pos = { x: xy[3 * j]!, y: xy[3 * j + 1]! };
            const r = distance(p, pos);
            const bearing = Math.atan2(p.y - pos.y, p.x - pos.x) - xy[3 * j + 2]!;
            const off = Math.acos(Math.max(-1, Math.min(1, Math.cos(bearing))));
            const inside = r <= GAME_CONSTANTS.AI.ARRIVE_EPSILON ||
              (r <= factor * sight.rangeCore && off <= sight.halfAngleCore) ||
              (r <= factor * sight.rangePeripheral && off <= sight.halfAnglePeripheral);
            assert.equal(!!(p.flags[j]! & 2), inside && surfaceRay(s, p, pos, p.layer, 0));
            if (p.stop || dt <= 0 || r > profile.hearingRange * factor) return 0;
            const reach = profile.hearingRange * factor * (surfaceRay(s, pos, p, 0, p.layer) ? 1 : hearing.wallFactor);
            return r > reach ? 0 : r <= reach * p.stepRange ? 1 : -1;
          });
          assert.deepEqual(Array.from(p.audible), expected);
          assert.equal(p.heard, expected.filter((v) => v === 1).length);
          assert.equal(p.masked, expected.filter((v) => v === -1).length);
          if (p.heard) heard += dt;
          else if (p.masked) masked += dt;
          let a = 0,
            b = 0;
          for (const [index, flag] of p.flags.entries()) {
            if (!flag) continue;
            if (flag & 1) {
              a++;
              seen.add(index);
            }
            if (flag & 2) {
              b++;
              watchers.add(index);
            }
            assert(surfaceRay(s, p, { x: xy[index * 3]!, y: xy[index * 3 + 1]! }, p.layer, 0));
          }
          assert.equal(p.sees, a);
          assert.equal(p.exposed, b);
        }
        assert.equal(stopNames.size, stops);
        near(heard, j.heardMs);
        near(masked, j.maskedMs);
        if (legacy) assert.equal(masked, 0);
        near(exposed, j.exposedMs);
        near(clear, j.clearMs);
        assert.equal(j.seen, seen.size);
        assert.equal(j.observers, watchers.size);
        if (way === 'ground') near(last.walked, c.districts![route]!.length);
        const approaches = previewPatrols(j, study);
        assert.equal(approaches.length, new Set(enemySpawns.map((e) => e.watch?.group)).size);
        // Recompute the nearest earlier group by looking backwards through
        // individual frames. Include the first instant for simultaneous risk.
        for (const row of approaches) {
          const first = Math.min(row.sight ?? Infinity, row.hearing ?? Infinity);
          let expected;
          if (Number.isFinite(first)) {
            for (let previous = first; previous >= 0; previous--) {
              const seen = new Set<number>();
              const frame = j.samples[previous]!;
              for (const [i, enemy] of study.guards.entries()) {
                const other = enemy.watch?.group;
                if (other !== undefined && other !== row.group && (frame.flags[i]! & 2 || frame.audible[i] === 1))
                  seen.add(other);
              }
              if (!seen.size) continue;
              const quietMs = first === previous ? 0 : j.samples[first]!.elapsed - j.samples[previous + 1]!.elapsed;
              expected = { first, previous, others: [...seen].sort((a,b) => a-b), quietMs };
              break;
            }
          }
          assert.deepEqual(row.interval, expected);
        }
        const overlaps = approaches.filter(r => intervalHint(r.interval) === '范围重叠').length;
        const close = approaches.filter(r => intervalHint(r.interval) === '间隔短').length;
        const looked = approaches.filter((r) => r.ready !== undefined);
        const ahead = looked.filter(beforeContact);
        for (const row of looked) {
          const at = row.ready!;
          assert(j.samples[at]!.elapsed - j.samples[row.forward!]!.elapsed >= 400);
          assert(study.guards.some((g, i) => g.watch?.group === row.group && j.samples[at]!.flags[i]! & 1));
          assert(eye(at, row.group).target);
          const hidden = j.samples.findIndex((p) =>
            !study.guards.some((g, i) => g.watch?.group === row.group && p.flags[i]! & 1));
          if (hidden >= 0) assert.equal(eye(hidden, row.group).target, undefined);
          if (beforeContact(row)) assert(Math.min(row.hearing ?? Infinity, row.sight ?? Infinity) > at);
        }
        results.push(
          [
            world,
            grade,
            seed,
            route,
            way,
            riftMetres(last.walked).toFixed(2),
            Math.round(j.duration),
            Math.round(clear),
            Math.round(exposed),
            j.seen,
            j.observers,
            j.samples.find((p) => p.exposed)?.elapsed ?? '',
            Math.round(searching),
            ...(legacy ? [] : [Math.round(heard), Math.round(masked), looked.length, ahead.length, overlaps, close]),
          ].join(','),
        );
      }
    }
    if (reference) {
      const room = facilities(f).find((q) => q.type === 'building')!;
      // Detached trial samples use the true floor, exclude paused time and
      // stay attached only to the exact draft object.
      const d = s.decks[0]!;
      const start = {
        x: d.x,
        y: d.y,
        ms: 10,
        hp: 100,
        pollution: 15,
        fuel: 0,
        layer: 1,
        remaining: 4,
        engaged: 0,
      };
      const over = {
        label: '上桥',
        destination: 'exit' as const,
        length: 80,
        marks: [
          { x: d.x - 40, y: d.y, layer: 1, stop: false },
          { x: d.x + 40, y: d.y, layer: 1, stop: false },
        ],
      };
      near(guideOffset(over, start).distance, 0);
      near(guideOffset(over, { ...start, y: d.y + 24 }).distance, 24);
      assert.match(offsetText(over, { ...start, layer: 0 }), /桥面/);
      const visit = newVisit();
      appendVisit(visit, start);
      appendVisit(visit, { ...start, ms: NaN });
      appendVisit(visit, { ...start, hp: 10 });
      appendVisit(visit, { ...start, ms: 210, layer: 0, hp: 90, engaged: 1 });
      const opened = { ...start, ms: 510, layer: 0, x: room.x, y: room.y, hp: 90, remaining: 3, fuel: 1 };
      appendVisit(visit, opened);
      appendVisit(visit, { ...opened, ms: 910 });
      const walk = reviewVisit(s, visit, over);
      assert.equal(walk.guide, over);
      assert.deepEqual(
        walk.frames.map((p) => p.area),
        ['桥面', '桥下', '屋内', '屋内'],
      );
      if (!legacy) {
        assert(walk.frames[0]!.climate!.stepRange < 1);
        assert.deepEqual(
          walk.frames.slice(1).map((p) => p.climate?.stepRange),
          [1, 1, 1],
        );
      }
      assert.deepEqual(walk.events, [1, 2]);
      assert(walk.frames[1]!.hurt && walk.frames[2]!.searched);
      assert.equal(walk.frames[0]!.height - walk.frames[1]!.height, d.rise);
      assert.deepEqual([walk.upstairs, walk.underneath, walk.sheltered], [200, 300, 400]);
      near(walk.length, Math.hypot(room.x - d.x, room.y - d.y));
      walkthroughs.set(f, walk);
      assert(!walkthroughs.has({ ...f }));
      for (let ms = 1000; ms < 7000; ms++) appendVisit(visit, { ...start, ms });
      assert(visit.cropped && visit.samples.length <= 6000);
      const indoor = rehearse(f, c, 'main', room.id)!;
      assert.equal(indoor.baseline, rehearse(f, c, 'main', 'bridge')!.baseline);
      assert.notEqual(indoor.baseline, rehearse(f, c, 'detour', 'bridge')!.baseline);
      assert.deepEqual(
        indoor.options.map((o) => o.way),
        ['ground', 'through'],
      );
      const through = indoor.options[1]!.journey;
      const cut = routeChange(indoor.baseline, through, room, 'through');
      assert(cut && cut.tick >= 0);
      const inside = through.samples[cut.tick]!;
      assert.equal(inside.shelter, 'roof');
      assert.equal(inside.layer, 0);
      assert.equal(cut.place, '屋内');
      assert(!routeChange(indoor.baseline, through, { ...room, hidden: true }, 'through'));
      const empty = { ...f, pins: f.pins.filter((p) => p.kind !== 'patrol') };
      const vacant = rehearse(empty, inspect(empty), 'main', 'bridge')!;
      assert.notEqual(vacant.baseline, indoor.baseline);
      assert(
        !vacant.guards.length &&
          vacant.options.every((o) => o.journey.exposedMs === 0 && o.journey.clearMs === 0),
      );
      const missing = { ...f, pins: f.pins.filter((p) => p.id !== col('cache')) };
      assert(!rehearse(missing, inspect(missing), 'main', 'bridge'));
      const invalid = {
        ...f,
        pins: f.pins.map((p) => (p.kind === 'patrol' ? { ...p, end: { x: 0, y: 0 } } : p)),
      };
      assert(!rehearse(invalid, inspect(invalid), 'detour', 'bridge'));
    }
    maps++;
    if (!all || maps % 9 === 0) console.error('沿线观察通过', maps, world, grade, seed);
  }
}
// Keep the archived route comparison above on its signed recipe. The live
// fork adds a covered and an exposed passage, with turns between ticks.
if (!legacy) {
  const source = sourceOf('crystal-fibre', 'low', 156);
  const recipe = createR100ProductionRecipe(source.world, source.seed, source.grade);
  const f = fromProduction(source, recipe, createR100ProductionMap(recipe), 0);
  const c = inspect(f),
    room = facilities(f).find((p) => p.habitat)!;
  const grid = new TileGrid(c.tiles, c.surface);
  const book = rehearse(f, c, 'main', room.id)!;
  assert.deepEqual(book.options.map((o) => o.way), ['ground', 'through', 'alternate']);
  for (const { way, journey: path } of book.options.slice(1)) {
    const target = habitatPlan(room.habitat!.site).paths[way === 'through' ? 0 : 1];
    const jump = routeChange(book.baseline, path, room, way)!;
    assert.equal(jump.place, target.name);
    assert.equal(path.samples[jump.tick]!.shelter, way === 'through' ? 'roof' : undefined);
    const guide = routeGuide('main', way, path);
    assert(guide.label.includes(target.name));
    for (let i = 1; i < guide.marks.length; i++) {
      const a = guide.marks[i - 1]!,
        b = guide.marks[i]!;
      assert(bodyPathClear(grid, a, 10, 10, b.x - a.x, b.y - a.y));
    }
    const turn = path.samples.findIndex((q) => q.bends?.length);
    assert(turn > 0);
    const bend = path.samples[turn]!.bends![0]!;
    const { spot } = routeCamera({ book, path, index: turn - 1 }, c.surface!, false);
    const span = distance(spot, bend);
    near(spot.dx, (bend.x - spot.x) / span);
    near(spot.dy, (bend.y - spot.y) / span);
  }
}
assert.equal(maps, all ? cohort.count : 3);
assert.equal(results.length, 1 + maps * 6);
if (all) console.log(results.join('\n'));
