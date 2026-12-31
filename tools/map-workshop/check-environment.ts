import assert from 'node:assert/strict';
import { fromProduction } from '@/dev/map-workshop/model';
import { earlyPreview, serialize, readDraft } from '@/dev/map-workshop/draft';
import { loadWorkshopMap } from '@/dev/map-workshop/load';
import { compileTrial } from '@/dev/map-workshop/trial-map';
import { readFileSync } from 'node:fs';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { hydrateRiftGeneration, riftGenerationTransferables } from '@/generation/rift-generation-protocol';
import {
  createR100EnvironmentRecipe,
  createR100DistrictRecipe,
  createR100WeatherPreviewRecipe,
  validR100ProductionRecipe,
} from '@/generation/world-study/r100-package';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { footstepScale, weatherAt } from '@/generation/world-study/rift-weather';

const lines = readFileSync('docs/qa/rift-space-r15.csv', 'utf8').trim().split('\n');
const header = lines.shift()!.split(',');
const oldMaps = lines.map((row) => Object.fromEntries(row.split(',').map((v, i) => [header[i]!, v])));
for (const [id, grade, seed] of [
  ['crystal-fibre', 'low', 156],
  ['cinder-ridge', 'medium', 92],
  ['ruptured-film', 'severe', 156],
] as const) {
  const old = createR100DistrictRecipe(id, seed, grade);
  const generation = createR100EnvironmentRecipe(id, seed, grade);
  assert(validR100ProductionRecipe(generation));
  assert.equal(generation.watchRule, grade === 'severe' ? 1 : undefined);
  assert(!validR100ProductionRecipe({ ...generation, watchRule: 7 }));
  assert(!validR100ProductionRecipe({ ...old, watchRule: 1 }));
  if (grade !== 'severe') assert(!validR100ProductionRecipe({ ...generation, watchRule: 1 }));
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
  assert.throws(() => readDraft(JSON.stringify({ ...draft, watchRule: 7 })));
  if (grade === 'severe') {
    const { watchRule, ...without } = generation;
    assert.equal(watchRule, 1);
    assert(!validR100ProductionRecipe(without));
    const preview = createR100WeatherPreviewRecipe(id, seed, grade);
    assert(validR100ProductionRecipe(preview));
    assert(!validR100ProductionRecipe({ ...preview, watchRule: 1 }));
    const source = { world: id, seed, grade };
    const input = executeRiftGeneration({ kind: 'departure', generation: preview });
    assert.deepEqual(input.layout.enemySpawns, r15.layout.enemySpawns);
    assert.notEqual(input.identity.signature, wire.identity.signature);
    const early = fromProduction(source, preview, hydrateRiftGeneration(input).world!, 0);
    const text = JSON.stringify(serialize(early));
    const open = (data: string) =>
      loadWorkshopMap(
        {
          async generate(job) {
            assert.deepEqual(job, { kind: 'departure', generation: preview });
            return input;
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
    await assert.rejects(open(JSON.stringify({ ...draft, watchRule: undefined })), /不一致/);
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
