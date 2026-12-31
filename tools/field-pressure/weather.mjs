import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { tsImport } from 'tsx/esm/api';
const { climateRows, climateSource, tablePath, sourcePath, withClimateLock } = await tsImport(
  './climate-table.ts',
  import.meta.url,
);

const root = new URL('../../', import.meta.url);
const csv = fileURLToPath(new URL(tablePath, root));
const source = () => climateSource(climateRows(readFileSync(csv, 'utf8')));
const target = new URL(sourcePath, root);
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), source());
else withClimateLock(csv, () => writeFileSync(target, source()));
