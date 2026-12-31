/** One compact plan per verified map. The standalone atlas renders these on a
 * canvas without a local server. The gameplay height field is never reimported
 * from the reduced colour bands. Run at the root and redirect stdout to a file. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { archivedWeather, archivedWatchRule, exitSamples } from '@/dev/map-workshop/archive';
import { workshopCohort } from './cohort';
import { exitPlate } from './exit-plate';
import { sourceOf } from '@/dev/map-workshop/draft';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { createR100DistrictRecipe, createR100EnvironmentRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { TileType, type Vector2 } from '@/types/game-types';

const exits = process.argv.includes('--exit');
const environment = exits || process.argv.includes('--environment');
const cohort = exits
  ? {
      files: exitSamples.map((group) => 'rift-space-r16-exit-' + group),
      count: 138,
    }
  : workshopCohort(!environment);
const maps = new Map();
const xy = (p: Vector2) => [p.x, p.y];
for (const file of cohort.files) {
  const rows = readFileSync('docs/qa/' + file + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/);
  const header = rows.shift()!.split(',');
  for (const line of rows) {
    const fields = line.split(',');
    const col = (id: string) => fields[header.indexOf(id)]!;
    const { world, grade, seed } = sourceOf(col('world'), col('grade'), Number(col('seed')));
    const recipe = environment
      ? createR100EnvironmentRecipe(world, seed, grade, archivedWeather(col), archivedWatchRule(col, grade))
      : createR100DistrictRecipe(world, seed, grade);
    const map = createR100ProductionMap(recipe);
    const { layout, native } = map;
    const s = native?.surface;
    assert(s && s.decks.length === 1);
    const id = generatedRiftIdentity(layout, recipe, map).signature;
    assert.equal(id, col('identity'));
    assert(!maps.has(id));
    const deck = s.decks[0]!;
    const band = new Uint8Array(s.cols * s.rows);
    const { tiles } = layout.tileMap;
    for (let i = 0; i < band.length; i++) {
      const tile = tiles[Math.floor(i / s.cols)]![i % s.cols]!;
      if (tile === TileType.VOID) continue;
      band[i] =
        tile === TileType.WALL ? 1 : 2 + Math.max(0, Math.min(24, Math.round((s.heights[i]! + 88) / 10)));
    }
    const route = (kind: 'main' | 'detour') =>
      s.districts.links.filter((l) => l.route === kind).flatMap((l) => l.points.map(xy));
    maps.set(id, {
      ...(exits ? exitPlate({ world, grade, seed }, recipe, map, col) : {}),
      cols: s.cols,
      rows: s.rows,
      unit: s.unit,
      terrain: Buffer.from(band).toString('base64'),
      buildings: s.structures.map((q) => [q.x, q.y, q.sizeX, q.sizeY, q.kind]),
      bridge: [
        deck.x,
        deck.y,
        deck.axis === 'x' ? deck.halfLength : deck.halfWidth,
        deck.axis === 'x' ? deck.halfWidth : deck.halfLength,
      ],
      name: deck.name,
      points: s.districts.places.map((p) => [p.x, p.y, p.role, p.name]),
      main: route('main'),
      branch: route('detour'),
      sites: [...layout.kindlingNodes, ...layout.contaminantNodes].map((n) => xy(n.position)),
    });
    if (maps.size % 9 === 0) console.error('地图缩略图已核对', maps.size);
  }
}
assert.equal(maps.size, cohort.count);
console.log(JSON.stringify(Object.fromEntries(maps)));
