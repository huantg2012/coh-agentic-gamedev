import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('../../', import.meta.url);
const [header, ...lines] = readFileSync(new URL('data/rift-districts.csv', root), 'utf8').trim().split(/\r?\n/);
assert.equal(header, 'worldId,archetype,name,arrival,landmark,cache,depth,exit,branchPercent,cachePercent,returnPercent,detourPx');
const keys = header.split(',');
const districts = lines.map(line => {
  const cells = line.split(',');
  assert.equal(cells.length, keys.length);
  const row = Object.fromEntries(keys.map((key, i) => {
    const cell = cells[i];
    assert(cell && cell.trim() === cell && cell.length <= 24);
    if (i < 8) return [key, cell];
    assert(/^\d+$/.test(cell));
    return [key, Number(cell)];
  }));
  assert(row.branchPercent >= 20 && row.branchPercent <= 48);
  assert(row.cachePercent >= 30 && row.cachePercent <= 60);
  assert(row.returnPercent >= row.cachePercent + 15 && row.returnPercent <= 85);
  assert(row.detourPx >= 160 && row.detourPx <= 384);
  return row;
});
assert.deepEqual(districts.map(d => [d.worldId, d.archetype]), [
  ['crystal-fibre', 'grove'], ['cinder-ridge', 'ridge'], ['ruptured-film', 'inlet'],
]);
const source = '// GENERATED from data/rift-districts.csv by tools/field-pressure/districts.mjs.\n' +
  'export const RIFT_DISTRICTS = ' + JSON.stringify(districts, null, 2) + ' as const;\n';
const target = new URL('src/generated/rift-districts.ts', root);
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), source);
else writeFileSync(target, source);
