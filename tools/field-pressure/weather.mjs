import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';
const { climateRows, climateSource, tablePath, sourcePath } = await tsImport('./climate-table.ts', import.meta.url);

const root = new URL('../../', import.meta.url);
const source = climateSource(climateRows(readFileSync(new URL(tablePath, root), 'utf8')));
const target = new URL(sourcePath, root);
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), source);
else writeFileSync(target, source);
