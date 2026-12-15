/** Offline, real-time worker workload. No clock substitution, cache priming or save writes.
 * tsx --tsconfig tools/contam-preview/tsconfig.json tools/qa/profile-generation.ts [--baseline] [severe:156 ...]
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { hydrateRiftGeneration, riftGenerationTransferables } from '@/generation/rift-generation-protocol';
import { RIFT_GENERATION_TIMEOUT_MS } from '@/generation/rift-generation-client';

// Pre-optimization receipts from dcdfac2e5. These assertions only inspect the
// result. No seed or prior candidate enters the solver through this table.
const references: Record<string, readonly [number, string, string]> = {
  'low:156': [0, 'e02ef353', 'c85c39a865276bdbe795'],
  'medium:156': [0, '31e679e4', 'fa077e23ce43b5e1e150'],
  'severe:156': [2, '48cbc513', '88513741f8d7ecb79bde'],
  'severe:14': [4, 'c9a59da7', '06aed2997f4065c192ba'],
};
const compare = process.argv.includes('--baseline');
const cases = process.argv.slice(2).filter(arg => arg !== '--baseline');
if (!cases.length) cases.push(...(compare ? Object.keys(references) : Object.keys(references).slice(0, 3)));
for (const arg of cases) {
  if (compare) assert(Object.hasOwn(references, arg), 'No historical receipt for ' + arg);
  const match = /^(low|medium|severe):(\d+)$/.exec(arg);
  assert(match, 'Expected grade:seed, e.g. severe:156');
  const grade = match[1] as 'low' | 'medium' | 'severe', seed = Number(match[2]);
  assert(Number.isInteger(seed) && seed <= 0xffffffff, 'Expected a uint32 seed');
  const cpu = process.cpuUsage(), start = performance.now();
  const generation = createR100ProductionRecipe('crystal-fibre', seed, grade);
  const ready = performance.now();
  try {
    const wire = executeRiftGeneration({ kind: 'departure', generation });
    const buffers = riftGenerationTransferables(wire);
    const bytes = buffers.reduce((total, buffer) => total + buffer.byteLength, 0);
    const received = structuredClone(wire, { transfer: buffers });
    const { world, layout } = hydrateRiftGeneration(received);
    const end = performance.now(), usage = process.cpuUsage(cpu);
    assert(world?.native);
    const { signature, attempt, rejected } = world.metadata;
    const hash = createHash('sha256').update(JSON.stringify(layout)).digest('hex').slice(0, 20);
    console.log(JSON.stringify({
      grade, seed, recipeMs: Math.round(ready - start), generationMs: Math.round(wire.generationMs),
      transferAndHydrateMs: Math.round(end - ready - wire.generationMs), totalMs: Math.round(end - start),
      cpuMs: Math.round((usage.user + usage.system) / 1000), transferMiB: +(bytes / 1048576).toFixed(2),
      projectionPixels: world.native.raster.width * world.native.raster.height,
      attempt, rejected: rejected.map(r => r.reason.slice(0, 96)), signature,
      layout: hash,
    }));
    if (compare) assert.deepEqual([attempt, signature, hash], references[arg], arg + ' changed the generated world');
    assert(end - ready < RIFT_GENERATION_TIMEOUT_MS, 'Generation and transfer exceeded the gameplay deadline');
  } catch (error) {
    console.error(arg, 'failed after', Math.round(performance.now() - start), 'ms');
    throw error;
  }
}
