// node --import tsx tools/map-workshop/check.ts
// Match the nine reference departures in tools/field-routes/layout.ts. No game session or save slot.
import assert from 'node:assert/strict';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { createR100AutomaticRecipe, createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { readDraft, serialize, sourceOf } from '@/dev/map-workshop/draft';
import {
  cell,
  center,
  colonyArea,
  fromProduction,
  labels,
  placeRocks,
  type Field,
  type Kind,
} from '@/dev/map-workshop/model';
import { generationReport } from '@/dev/map-workshop/generation-report';
import { placeNames } from '@/dev/map-workshop/plan-survey';
import { editFacility, facilities } from '@/dev/map-workshop/facilities';
import { riftMetres } from '@/config/rift-distance';
import { bridgeView, sightCutoff } from '@/dev/map-workshop/vantage';
import { approachPoint, traceSight } from '@/dev/map-workshop/survey';
import { inspect, regenerateRelief, relief, scatter, stamp } from '@/dev/map-workshop/terrain';
import type { Vector2 } from '@/types/game-types';

function rejectMalformed(base: Field) {
  const data = serialize(base);
  const reject = (patch: Partial<typeof data>) =>
    assert.throws(() => readDraft(JSON.stringify({ ...data, ...patch })).restore(base));
  reject({ format: 'unknown' });
  reject({ revision: 14 });
  reject({ locks: '0' });
  reject({ locks: '2' + data.locks.slice(1) });
  const entry = { id: 'bridge', x: 16, y: 16, turns: 1, hidden: false };
  for (const wrong of [{ id: 'not-real' }, { x: 7 }, { turns: 4 }, { x: -8 }])
    reject({ edits: [{ ...entry, ...wrong }] });
  reject({ edits: [entry, entry] });
  reject({ signature: 'different' });
  reject({ seed: -1 });
  reject({ land: '2' + data.land.slice(1) });
  reject({ heights: data.heights.map((h, i) => (i === 0 ? 181 : h)) });
  reject({ weather: { ...data.weather, fog: 101 } });
  reject({ rocks: data.rocks.slice(1) });
  reject({ pins: data.pins.filter((p) => p.kind !== 'exit') });
  reject({ pins: [...data.pins, data.pins[0]!] });
  reject({ pins: data.pins.map((p) => (p.kind === 'patrol' ? { ...p, name: '未知物种' } : p)) });
  reject({ pins: data.pins.map((p) => (p.kind === 'patrol' ? { ...p, end: { x: -1, y: 0 } } : p)) });
}

function checkDraft(base: Field, body: ReturnType<typeof nativeBodyCollision>) {
  const before = structuredClone(serialize(base));
  const report = generationReport(base.record);
  assert(report);
  assert.equal(report.steps.length, base.record.meta.attempt + 1);
  assert.equal(report.proposals + report.rerolls, report.steps.length);
  const last = report.steps.at(-1)!;
  assert.equal(last.geometry, base.record.spatial.automaticConstruction.geometrySeed);
  assert.equal(last.content, base.record.spatial.automaticConstruction.contentSeed);
  assert(!last.reason);
  if (base.world === 'ruptured-film' && base.grade === 'severe' && base.seed === 156) {
    assert.equal(report.proposals, 5);
    assert.equal(report.rerolls, 3);
    assert.equal(report.steps[0]!.content, undefined);
    assert.equal(report.steps[3]!.geometry, 864864199);
    assert.equal(report.steps[3]!.content, 156);
    assert.equal(report.steps[4]!.content, 3581552226);
  }
  const check = inspect(base);
  assert.deepEqual([...check.invalid], []);
  assert.equal(check.floating, 0);
  assert.deepEqual(check.issues, []);
  assert(check.upper > 0 && check.districts?.main && check.districts.detour);
  const measure = (name: string) => name.length * 13;
  const narrow = { width: 360, height: 278, measure };
  const fit = Math.min(334 / (base.cols * base.unit), 245 / (base.rows * base.unit));
  const seen = new Set<string>();
  placeNames(check, { districts: true }, [], fit, 13, 16, narrow, (name, x, y) => {
    assert(x - measure(name) / 2 >= 4 && x + measure(name) / 2 <= narrow.width - 4);
    assert(y >= 16 && y <= narrow.height - 6);
    seen.add(name);
  });
  assert.equal(seen.size, check.districts.places.length);
  placeNames(check, { districts: true }, [], fit, -500, 0, narrow, () => assert.fail('panned out of view'));
  const deck = facilities(base).find((p) => p.type === 'deck')!;
  assert(approachPoint(base, check, deck));
  const view = bridgeView(base, check);
  assert(view && view.gained > 0 && view.common > 0);
  assert.equal(bridgeView(base, check), view);
  const expected = (p: Vector2) =>
    [0, 1].reduce(
      (mask, layer) =>
        mask +
        (traceSight(check.surface!, { ...deck, layer }, { ...p, layer: 0 }, base.sightScale).visible
          ? 1 << layer
          : 0),
      0,
    );
  const totals = [0, 0, 0, 0];
  for (let i = 0; i < view.mask.length; i++) {
    const pos = center(base, i),
      d = Math.hypot(pos.x - deck.x, pos.y - deck.y);
    const state = check.prev[i]! >= 0 && d >= sightCutoff && d <= view.radius ? expected(pos) : 0;
    assert.equal(view.mask[i], state, '视野图与同坐标遮挡探针不一致');
    totals[state] = totals[state]! + 1;
  }
  const area = riftMetres(base.unit) ** 2;
  assert.deepEqual(
    [view.lost, view.gained, view.common],
    totals.slice(1).map((n) => n * area),
  );
  assert.equal(view.posts.length, base.pins.filter((p) => p.kind === 'patrol').length);
  for (const q of view.posts) assert.equal(q.state, expected(q.point));
  if (base.world === 'crystal-fibre' && base.grade === 'low' && base.seed === 156)
    assert.equal(view.posts[0]!.state, 2);
  const probe = traceSight(check.surface!, { ...deck, layer: 1 }, { ...deck, layer: 0 }, base.sightScale);
  assert(!probe.sight && !probe.high && !probe.waist && !probe.visible && probe.diff === -deck.deck!.rise);
  assert.deepEqual(regenerateRelief(base, check).heights, base.heights);
  const turned = editFacility(base, deck.id, 'turn');
  assert.notEqual(facilities(turned)[0]!.deck!.axis, deck.deck!.axis);
  const removed = editFacility(turned, deck.id, 'toggle');
  assert.equal(inspect(removed).upper, 0);
  assert.equal(bridgeView(removed, inspect(removed)), undefined);
  const wrong = editFacility(removed, deck.id, { x: base.unit, y: 0 });
  assert(inspect(wrong).issues.some((item) => item.id === deck.id));
  assert.deepEqual(serialize(readDraft(JSON.stringify(serialize(wrong))).restore(base)), serialize(wrong));
  const reset = editFacility(wrong, deck.id, 'reset');
  assert.deepEqual(serialize(reset), before);
  assert(check.route.length > 1);
  assert(check.route.every((i) => body.supports(center(base, i), 10, 10)));
  const index = (kind: Kind) => cell(base, base.pins.find((p) => p.kind === kind)!);
  const start = index('spawn'),
    exit = index('exit');
  assert.equal(check.route[0], exit);
  assert.equal(check.route[check.route.length - 1], start);

  // Isolate the start with a steep step, then cut and restore its ground.
  const edit = relief({ ...base, land: base.land.slice(), locks: base.locks.slice() }, 'flat', 0);
  const brush = (tool: Parameters<typeof stamp>[1]) => stamp(edit, tool, center(edit, start), 16, 20);
  brush('raise');
  assert.equal(edit.heights[start], 20);
  brush('lock');
  brush('cut');
  brush('lower');
  assert(edit.land[start] === 1 && edit.heights[start] === 20);
  assert.equal(relief(edit, 'bowl', 70).heights[start], 20);
  assert.equal(regenerateRelief(edit, check).heights[start], 20);
  assert.deepEqual(readDraft(JSON.stringify(serialize(edit))).restore(base).locks, edit.locks);
  brush('unlock');
  assert.equal(inspect(edit).route.length, 0);
  brush('lower');
  assert.deepEqual(inspect(edit).route, check.route);
  brush('cut');
  assert(inspect(edit).invalid.has('spawn'));
  brush('fill');
  assert.deepEqual(inspect(edit).route, check.route);

  let draft = scatter(edit, check, 'cover', labels.cover, 3);
  const creature = base.choices.find((p) => p.kind === 'patrol')!;
  draft = scatter(draft, inspect(draft), creature.kind, creature.name, 2);
  assert.equal(draft.pins.length, base.pins.length + 5);
  const scattered = inspect(draft);
  assert.deepEqual(scattered.route, check.route);
  assert.deepEqual([...scattered.invalid], []);
  assert(draft.pins.slice(-2).every((p) => p.end && p.name === creature.name));

  const cover = draft.pins.find((p) => p.kind === 'cover')!;
  const duplicate = { ...cover, id: 'overlapping-cover' };
  const stacked = inspect({ ...draft, pins: [...draft.pins, duplicate] });
  assert(stacked.invalid.has(cover.id) && stacked.invalid.has(duplicate.id));
  const onDeck = { ...duplicate, x: deck.x, y: deck.y };
  assert(inspect({ ...base, pins: [...base.pins, onDeck] }).invalid.has(duplicate.id));
  // A hand-drawn step at the side of the bridge must block the whole body
  // even if the centre line of the slope itself is still open.
  const side = { ...base, heights: base.heights.slice() };
  const flank =
    deck.deck!.axis === 'x' ? { x: deck.x + 88, y: deck.y + 12 } : { x: deck.x + 12, y: deck.y + 88 };
  side.heights[cell(side, flank)]! += 20;
  assert(inspect(side).issues.some((q) => q.id === deck.id));
  for (const kind of ['paint', 'mist'] as const) {
    const choice = base.choices.find((p) => p.kind === kind)!;
    const added = scatter(base, check, kind, choice.name, 3);
    assert(added.pins.length > base.pins.length);
    const result = inspect(added);
    for (const pin of added.pins.slice(base.pins.length)) {
      const { x, y, w, h } = colonyArea(base, pin);
      assert.deepEqual([pin.x, pin.y], [x + w / 2, y + h / 2]);
      assert(!result.invalid.has(pin.id));
    }
  }
  const rock = base.meshes.find((m) => m.spec.blocking)!;
  const { id, x, y } = rock.spec,
    original = rock.positions.slice();
  draft = placeRocks(base, draft, new Map([[id, { x: x + 32, y }]]));
  const moved = draft.meshes.find((m) => m.spec.id === id)!;
  assert.equal(moved.positions[0], Math.fround(original[0]! + 32));
  assert(draft.solids.some((value, i) => value !== base.solids[i]));
  draft = relief(draft, 'ridge', 42);
  assert(inspect(draft).max > 0);
  stamp(draft, 'cut', center(draft, exit), 16, 0);
  assert.equal(draft.heights[exit], 0);
  assert(inspect(draft).invalid.has('exit'));
  draft.weather = { ...draft.weather, sky: 'rain', fog: 55, intensity: 70, light: 42, wind: -60 };
  const imported = readDraft(JSON.stringify(serialize(draft)));
  assert.deepEqual(imported.source, sourceOf(base.world, base.grade, base.seed));
  const restored = imported.restore(base);
  assert.deepEqual(serialize(restored), serialize(draft));
  assert.deepEqual(restored.solids, draft.solids);
  assert.deepEqual(restored.meshes.find((m) => m.spec.id === id)!.positions, moved.positions);
  assert.deepEqual(rock.positions, original);
  assert.deepEqual(serialize(base), before);
}

// The former workshop exported no revision, facility transforms or terrain locks.
{
  const source = sourceOf('crystal-fibre', 'low', 156);
  const recipe = createR100AutomaticRecipe(source.world, source.seed, source.grade, true, true);
  const base = fromProduction(source, recipe, createR100ProductionMap(recipe), 0);
  const { locks, edits, revision, ...legacy } = serialize(base);
  assert.equal(revision, 14);
  const old = readDraft(JSON.stringify({ ...legacy, format: 'coh-map-draft-v1' }));
  assert.equal(old.revision, 14);
  assert.deepEqual(serialize(old.restore(base)), serialize(base));
  assert(!old.restore(base).surface);
}

const xy = ({ x, y }: Vector2) => [x, y];
for (const world of ['crystal-fibre', 'cinder-ridge', 'ruptured-film'] as const) {
  for (const grade of ['low', 'medium', 'severe'] as const) {
    const seed = world === 'cinder-ridge' ? 92 : 156;
    const recipe = createR100ProductionRecipe(world, seed, grade);
    const map = createR100ProductionMap(recipe);
    const { layout, native } = map;
    if (!native?.crystalPopulation) throw new Error('缺少正式物种分布');
    const base = fromProduction({ world, grade, seed }, recipe, map, 0);
    assert.equal(base.record.spatial.automaticConstruction.contentSeed, map.metadata.effectiveSeed);
    assert.equal(base.record.area, recipe.contentDefinition.hunt!.patrol.area);
    assert.equal(base.record.titan, recipe.contentDefinition.hunt!.titan?.name);
    const { core, blocks, spatial } = base.record;
    assert(spatial.gates.geometry.metrics.walkAreaPx2 > 0);
    assert(core.every((v, i) => !v || base.land[i]));
    assert(core.some((v, i) => !v && base.land[i]));
    assert(core.some((v, i) => !v && blocks[i]));
    assert(blocks[cell(base, layout.spawnPoint)]);
    const pins = (kind: Kind) => base.pins.filter((p) => p.kind === kind);
    assert.deepEqual(pins('spawn').map(xy), [xy(layout.spawnPoint)]);
    assert.deepEqual(pins('exit').map(xy), [xy(layout.extractionPoint.position)]);
    assert.deepEqual(
      pins('fuel').map(xy),
      layout.kindlingNodes.map((n) => xy(n.position)),
    );
    assert.deepEqual(
      pins('loot').map(xy),
      layout.contaminantNodes.map((n) => xy(n.position)),
    );
    const patrols = pins('patrol');
    assert.equal(patrols.length, recipe.contentDefinition.hunt!.patrol.patrols);
    for (const enemy of layout.enemySpawns) {
      const pin = patrols.find((p) => p.id === enemy.id)!;
      assert.deepEqual(
        [xy(pin), xy(pin.end!)],
        enemy.patrol.waypoints.map(({ col, row }) => [8 * col + 4, 8 * row + 4]),
      );
    }
    const { paintFloors, corridorAabbs } = layout.contaminationPins;
    assert.deepEqual(
      pins('paint').map(xy),
      paintFloors.map((p) => [32 * p.floorCol + 16, 32 * p.floorRow + 16]),
    );
    assert.deepEqual(
      pins('mist').map(xy),
      corridorAabbs.map((p) => [16 * (p.minCol + p.maxCol + 1), 16 * (p.minRow + p.maxRow + 1)]),
    );
    for (const p of [...patrols, ...pins('paint'), ...pins('mist')])
      assert.equal(p.name, native.crystalPopulation[p.id]!.name);
    checkDraft(base, nativeBodyCollision(native, layout));
    if (world === 'crystal-fibre' && grade === 'low') rejectMalformed(base);
    console.log(
      `${world} / ${grade} / ${seed}　${base.pins.length} 个点位，${patrols.length} 条巡逻路线，草案检查通过`,
    );
  }
}
