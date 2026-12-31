import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { climateRows, climateSource, tablePath, sourcePath } from './climate-table.ts';

const root = new URL('../../', import.meta.url);
const source = climateSource(climateRows(readFileSync(new URL(tablePath, root), 'utf8')));
const target = new URL(sourcePath, root);
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8'), source);
else writeFileSync(target, source);
