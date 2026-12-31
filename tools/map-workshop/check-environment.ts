import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { hydrateRiftGeneration, riftGenerationTransferables } from '@/generation/rift-generation-protocol';
import {
  createR100EnvironmentRecipe,
  createR100DistrictRecipe,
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
