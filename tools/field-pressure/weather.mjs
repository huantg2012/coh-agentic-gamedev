import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('../../', import.meta.url);
const [header, ...lines] = readFileSync(new URL('data/rift-weather.csv', root), 'utf8').trim().split(/\r?\n/);
assert.equal(header, 'worldId,grade,sky,light,fog,intensity,wind,period,swing,mask');
const climates = { 'crystal-fibre': 'snow', 'cinder-ridge': 'ash', 'ruptured-film': 'rain' };
const pairs = new Set(
  Object.keys(climates).flatMap((world) => ['low', 'medium', 'severe'].map((g) => world + '/' + g)),
);
const keys = header.split(',');
const limits = {
  light: [0, 100],
  fog: [0, 100],
  intensity: [0, 100],
  wind: [0, 74],
  period: [12, 120],
  swing: [0, 50],
  mask: [0, 25],
};
const rules = lines.map((line) => {
  const cells = line.split(',');
  assert.equal(cells.length, keys.length);
  const row = Object.fromEntries(
    keys.map((key, i) => {
      const v = cells[i];
      if (!Object.hasOwn(limits, key)) return [key, v];
      const [min, max] = limits[key];
      assert(/^\d+$/.test(v) && +v >= min && +v <= max, line + ' / ' + key);
      return [key, +v];
    }),
  );
  assert(pairs.delete(row.worldId + '/' + row.grade), line);
  assert.equal(row.sky, climates[row.worldId]);
  assert(row.intensity >= row.swing && row.intensity + row.swing <= 100, line);
  return row;
});
assert.equal(pairs.size, 0);
const source =
  '// GENERATED from data/rift-weather.csv by tools/field-pressure/weather.mjs.\n' +
  'export const RIFT_WEATHER = ' +
  JSON.stringify(rules, null, 2) +
  ' as const;\n';
const target = new URL('src/generated/rift-weather.ts', root);
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), source);
else writeFileSync(target, source);
