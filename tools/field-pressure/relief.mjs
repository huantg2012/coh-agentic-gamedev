import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../../', import.meta.url);
const [header, ...lines] = readFileSync(new URL('data/rift-relief.csv', root), 'utf8').trim().split(/\r?\n/);
assert.equal(header, 'worldId,rise,scale,basinDepth,deckName,building,wallHeight,coverHeight,siteRule');
const limits = [null, [20,90], [128,320], [10,70], null, null, [48,90], [8,30], [3,3]];
const keys = header.split(',');
const rules = lines.map(line => {
  const cells = line.split(',');
  assert.equal(cells.length, keys.length);
  return Object.fromEntries(keys.map((key, i) => {
    const value = cells[i], limit = limits[i];
    assert(value && value.trim() === value && value.length <= 24);
    if (!limit) return [key, value];
    assert(/^\d+$/.test(value) && +value >= limit[0] && +value <= limit[1]);
    return [key, +value];
  }));
});
assert.deepEqual(rules.map(r => r.worldId), ['crystal-fibre', 'cinder-ridge', 'ruptured-film']);
const source = '// GENERATED from data/rift-relief.csv by tools/field-pressure/relief.mjs.\n' +
  'export const RIFT_RELIEF = ' + JSON.stringify(rules, null, 2) + ' as const;\n';
const target = new URL('src/generated/rift-relief.ts', root);
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), source);
else writeFileSync(target, source);
