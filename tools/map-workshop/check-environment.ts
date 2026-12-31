import assert from 'node:assert/strict';
import { archiveLocation, archivedWatchRule, findArchivedMap } from '@/dev/map-workshop/archive';
import { fromProduction } from '@/dev/map-workshop/model';
import { earlyPreview, serialize, readDraft } from '@/dev/map-workshop/draft';
import { loadWorkshopMap } from '@/dev/map-workshop/load';
import { earlyDraftClimate } from '@/dev/map-workshop/early-climate';
import { compileTrial } from '@/dev/map-workshop/trial-map';
import { readFileSync } from 'node:fs';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { hydrateRiftGeneration, riftGenerationTransferables } from '@/generation/rift-generation-protocol';
import {
  createR100EnvironmentRecipe,
  createR100ProductionRecipe,
  createR100DistrictRecipe,
  createR100WeatherPreviewRecipe,
  validR100ProductionRecipe,
} from '@/generation/world-study/r100-package';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { currentClimate, footstepScale, weatherAt } from '@/generation/world-study/rift-weather';
import { sampleClimate } from '@/generation/world-study/rift-climate';

assert.equal(archiveLocation('fixed-c01dab1e', 'low').path, '/docs/qa/rift-space-r16.csv');
assert.equal(archiveLocation('exitfixed-c01dab1e', 'severe').path, '/docs/qa/rift-space-r16-exit-fixed.csv');
for (const bad of ['exit-c01dab1e', 'exit../x-c01dab1e', 'exitfixed-01234567-more', 'egress-c01dab1e'])
  assert.throws(() => archiveLocation(bad, 'severe'));
assert.throws(() => archiveLocation('exitfixed-c01dab1e', 'medium'));

const lines = readFileSync('docs/qa/rift-space-r15.csv', 'utf8').trim().split('\n');
const header = lines.shift()!.split(',');
const oldMaps = lines.map((row) => Object.fromEntries(row.split(',').map((v, i) => [header[i]!, v])));
for (const [id, grade, seed] of [
  ['crystal-fibre', 'low', 156],
  ['cinder-ridge', 'medium', 92],
  ['ruptured-film', 'severe', 156],
] as const) {
  if (process.argv.includes('--early-draft') && grade !== 'low') continue;
  const old = createR100DistrictRecipe(id, seed, grade);
  const generation = createR100EnvironmentRecipe(id, seed, grade);
  assert(validR100ProductionRecipe(generation));
  assert.equal(generation.watchRule, 1);
  for (const bad of [null, 0, 4, 7, '2', '3', undefined]) {
    assert(!validR100ProductionRecipe({ ...generation, watchRule: bad }));
  }
  const current = createR100ProductionRecipe(id, seed, grade);
  assert(validR100ProductionRecipe(current));
  assert.equal(current.watchRule, grade === 'severe' ? 3 : 1);
  if (grade !== 'severe') {
    assert.deepEqual(current, generation);
    assert.throws(() => createR100EnvironmentRecipe(id, seed, grade, undefined, 2));
    assert.throws(() => archivedWatchRule(() => '2', grade));
    assert.throws(() => createR100EnvironmentRecipe(id, seed, grade, undefined, 3));
    assert.throws(() => archivedWatchRule(() => '3', grade));
  }
  for (const bad of ['0', '03', '3.0', ' 3', '4', '-2']) assert.throws(() => archivedWatchRule(() => bad, grade));
  assert(!validR100ProductionRecipe({ ...old, watchRule: 1 }));
  const weather = generation.weather!;
  assert(!validR100ProductionRecipe({ ...old, weather }));
  for (const bad of [
    undefined,
    { ...weather, intensity: weather.intensity + 1 },
    { ...weather, cycle: { ...weather.cycle, phase: 501 } },
  ])
    assert(!validR100ProductionRecipe({ ...generation, weather: bad }));

  const r15 = executeRiftGeneration({ kind: 'departure', generation: old });
  assert.equal(
    r15.identity.signature,
    oldMaps.find((m) => m.world === id && m.grade === grade && Number(m.seed) === seed)!.identity,
  );
  assert.equal(r15.world?.native?.surface?.weather, undefined);
  const original = executeRiftGeneration({ kind: 'departure', generation });
  const wire = structuredClone(original, { transfer: riftGenerationTransferables(original) });
  const { world, layout } = hydrateRiftGeneration(wire);
  const master = hydrateR100MasterWorld(world!.native!, layout);
  assert.equal(master.algorithmRevision, 16);
  const surface = master.surface!;
  assert.deepEqual(surface.weather, weather);
  const base = fromProduction({ world: id, grade, seed }, generation, world!, wire.generationMs);
  assert.deepEqual(base.weather, weather);
  assert.notEqual(base.weather.cycle, weather.cycle);
  const draft = serialize(base);
  assert(!earlyPreview(base));
  for (const bad of [0, 4, 7, '2', '3', null]) {
    assert.throws(() => readDraft(JSON.stringify({ ...draft, watchRule: bad })));
  }
  if (grade !== 'severe') {
    assert.throws(() => readDraft(JSON.stringify({ ...draft, watchRule: 2 })));
    assert.throws(() => readDraft(JSON.stringify({ ...draft, watchRule: 3 })));
  } else {
    const source = { world: id, seed, grade };
    const third = createR100EnvironmentRecipe(id, seed, grade, undefined, 3);
    assert.deepEqual(current, third);
    const fresh = executeRiftGeneration({ kind: 'departure', generation: current });
    const prior = createR100EnvironmentRecipe(id, seed, grade, undefined, 2);
    const secondRun = executeRiftGeneration({ kind: 'departure', generation: prior });
    const second = findArchivedMap(readFileSync('docs/qa/rift-space-r16.csv', 'utf8'), source, secondRun.identity.signature);
    assert.equal(second.watchRule, 2);
    assert.equal(archivedWatchRule(() => '3', grade), 3);
    assert.notEqual(fresh.identity.signature, secondRun.identity.signature);
    const secondDraft = serialize(fromProduction(source, prior, hydrateRiftGeneration(secondRun).world!, secondRun.generationMs));
    assert.equal(secondDraft.watchRule, 2);
    compileTrial(secondRun, JSON.stringify(secondDraft));
    const resumedOld = executeRiftGeneration({ kind: 'recovery', identity: JSON.parse(JSON.stringify(secondRun.identity)) });
    assert.equal(resumedOld.identity.signature, secondRun.identity.signature);
    assert.deepEqual(resumedOld.layout.enemySpawns, secondRun.layout.enemySpawns);
    const firstCsv = readFileSync('docs/qa/rift-space-r16-first.csv', 'utf8');
    const first = findArchivedMap(firstCsv, source, wire.identity.signature);
    assert.equal(first.watchRule, 1);
    assert.notEqual(fresh.identity.signature, wire.identity.signature);
    const saved = JSON.parse(JSON.stringify(fresh.identity));
    const resumed = executeRiftGeneration({ kind: 'recovery', identity: saved });
    assert.equal(resumed.identity.signature, fresh.identity.signature);
    assert.deepEqual(resumed.layout.enemySpawns, fresh.layout.enemySpawns);
    const next = fromProduction(source, third, hydrateRiftGeneration(fresh).world!, fresh.generationMs);
    const nextDraft = serialize(next);
    assert.equal(nextDraft.watchRule, 3);
    assert.throws(() => compileTrial(secondRun, JSON.stringify(nextDraft)));
    assert.throws(() => compileTrial(fresh, JSON.stringify(secondDraft)));
    assert.throws(() => readDraft(JSON.stringify({ ...nextDraft, watchRule: 2 })).restore(next));
    compileTrial(fresh, JSON.stringify(nextDraft));
    assert.throws(() => compileTrial(wire, JSON.stringify(nextDraft)));
    assert.throws(() => compileTrial(fresh, JSON.stringify(draft)));
    assert.throws(() => readDraft(JSON.stringify({ ...nextDraft, watchRule: 1 })).restore(next));

    // Reopen an old archive, an old draft, a new draft and a clean workshop.
    for (const [data, archive, expected] of [
      [undefined, first, wire],
      [draft, undefined, wire],
      [undefined, second, secondRun],
      [secondDraft, undefined, secondRun],
      [nextDraft, undefined, fresh],
      [undefined, undefined, fresh],
    ] as const) {
      const loaded = await loadWorkshopMap(
        {
          async generate(job) {
            assert.deepEqual(job, { kind: 'departure', generation: expected.identity.generation });
            return expected;
          },
        },
        source,
        new AbortController().signal,
        data && readDraft(JSON.stringify(data)),
        16,
        archive,
      );
      assert.equal(loaded.load.requests, 1);
      assert.equal(loaded.load.identity, expected.identity.signature);
      assert(expected.identity.generation?.version === 3);
      assert.equal(loaded.restored.record.watchRule, expected.identity.generation.watchRule);
    }
  }
  assert(world!.metadata.searchWindows?.length);
  {
    const { watchRule, ...without } = generation;
    assert.equal(watchRule, 1);
    assert(!validR100ProductionRecipe(without));
    const firstTable = earlyDraftClimate(id, grade)!;
    const preview = createR100WeatherPreviewRecipe(id, seed, grade, sampleClimate(firstTable, seed));
    assert(validR100ProductionRecipe(preview));
    assert(!validR100ProductionRecipe({ ...preview, watchRule: 1 }));
    const source = { world: id, seed, grade };
    const input = executeRiftGeneration({ kind: 'departure', generation: preview });
    assert.deepEqual(input.layout.enemySpawns, r15.layout.enemySpawns);
    assert.notEqual(input.identity.signature, wire.identity.signature);
    const early = fromProduction(source, preview, hydrateRiftGeneration(input).world!, 0);
    const text = JSON.stringify(serialize(early));
    const open = (data: string, first?: { recipe: typeof preview; result: typeof input }) =>
      loadWorkshopMap(
        {
          async generate(job) {
            const next = first;
            first = undefined;
            assert.deepEqual(job, { kind: 'departure', generation: next?.recipe ?? preview });
            return next?.result ?? input;
          },
        },
        source,
        new AbortController().signal,
        readDraft(data),
      );
    const loaded = await open(text);
    assert(earlyPreview(loaded.restored));
    assert.equal(loaded.load.requests, 1);
    assert.deepEqual(serialize(loaded.restored), serialize(early));
    assert.deepEqual(compileTrial(input, text).map.layout.enemySpawns, r15.layout.enemySpawns);
    assert.throws(() => compileTrial(wire, text), /不一致/);
    const wrongRule = { ...draft, watchRule: undefined, baseWeather: preview.weather };
    await assert.rejects(open(JSON.stringify(wrongRule)), /不一致/);
    if (grade === 'low') {
      // 2a9ce7283 saved the hand-edited weather but no original weather or watch rule.
      // Change the in-process table only, never the CSV or generated file.
      const live = currentClimate(id, grade);
      const saved = { ...live };
      const weather = { ...early.weather, light: 31 };
      const legacy = { ...serialize(early), baseWeather: undefined, weather };
      const oldText = JSON.stringify(legacy);
      try {
        Object.assign(live, firstTable);
        assert.equal((await open(oldText)).load.requests, 1);
        live.period++;
        const recipe = createR100WeatherPreviewRecipe(id, seed, grade);
        const result = executeRiftGeneration({ kind: 'departure', generation: recipe });
        const matched = { ...legacy, signature: result.world!.metadata.signature };
        assert.notEqual(matched.signature, legacy.signature);
        assert.equal((await open(JSON.stringify(matched), { recipe, result })).load.requests, 1);
        await assert.rejects(open(JSON.stringify({ ...matched, pins: [] }), { recipe, result }), /文件格式/);
        const recovered = await open(oldText, { recipe, result });
        assert.equal(recovered.load.requests, 2);
        assert.deepEqual(serialize(recovered.restored), { ...serialize(early), weather });
        assert.equal((await open(text)).load.requests, 1);
        const wrong = JSON.stringify({ ...legacy, signature: 'mismatch' });
        await assert.rejects(open(wrong, { recipe, result }), /不一致/);
        await assert.rejects(open(JSON.stringify({ ...legacy, pins: [] }), { recipe, result }), /文件格式/);

        for (const abort of [false, true]) {
          const controller = new AbortController();
          let calls = 0;
          await assert.rejects(
            loadWorkshopMap(
              {
                async generate() {
                  calls++;
                  if (!abort) throw Error('Generation timeout');
                  controller.abort();
                  return result;
                },
              },
              source,
              controller.signal,
              readDraft(oldText),
            ),
            abort ? { name: 'AbortError' } : /Generation timeout/,
          );
          assert.equal(calls, 1);
        }
      } finally {
        Object.assign(live, saved);
      }
    }
  }
  for (const bad of [undefined, { ...weather.cycle, mask: -1 }, { ...weather.cycle, swing: NaN }]) {
    assert.throws(() =>
      readDraft(JSON.stringify({ ...draft, weather: { ...weather, cycle: bad } })).restore(base),
    );
  }
  const edited = { ...draft, weather: { ...weather, cycle: { ...weather.cycle, phase: 50 } } };
  const text = JSON.stringify(edited);
  const trial = compileTrial(wire, text);
  assert.deepEqual(trial.map.native.surface.weather, edited.weather);
  assert.deepEqual(serialize(readDraft(text).restore(base)), edited);
  assert.deepEqual(wire.identity.generation, generation);
  assert.notEqual(wire.identity.signature, r15.identity.signature);
  const deck = surface.decks[0]!;
  const roof = surface.structures.find((m) => m.kind === 'roof')!;
  const time = 13370;
  assert(footstepScale(surface, deck.x, deck.y, 1, time) < 1);
  assert.equal(footstepScale(surface, deck.x, deck.y, 0, time), 1);
  assert.equal(footstepScale(surface, roof.x, roof.y, 0, time), 1);
  const saved = JSON.parse(JSON.stringify(wire.identity));
  const restored = executeRiftGeneration({ kind: 'recovery', identity: saved });
  assert.equal(restored.identity.signature, wire.identity.signature);
  assert.deepEqual(weatherAt(restored.world!.native!.surface!.weather!, time), weatherAt(weather, time));
  console.log(id, grade, seed, r15.identity.signature, wire.identity.signature, weather.sky);
}
