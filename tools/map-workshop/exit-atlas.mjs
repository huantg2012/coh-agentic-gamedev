/** Run with node --import tsx. Use the --exit output from atlas-maps.ts
 * as the first argument. A --check or --refresh-reader reuses the plates,
 * independently checking every number and event against the source files.
 * --survey <path> builds a static-only preview outside the published reader. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { riftMetres } from '../../src/config/rift-distance.ts';
import { exitLedger, goods, labels, routes } from '../field-routes/exit-ledger.mjs';
import { atlasRuns } from './atlas-runs.mjs';

const { trip, bookmarks, trajectory } = atlasRuns(true);
const args = process.argv.slice(2);
const verify = args.includes('--check');
const refresh = verify || args.includes('--refresh-reader');
const survey = args.indexOf('--survey');
const full = survey < 0;
const published = resolve('docs/qa/artifacts/rift-environment/exit.html');
const target = full ? published : resolve(args[survey + 1]);
if (!full) assert(!refresh && target !== published);
const read = (p) => readFileSync(p, 'utf8');
const old = refresh && read(target);
const source = refresh && old.match(/id="evidence">([A-Za-z0-9+/=]+)</)?.[1];
if (refresh) assert(source, 'Expected the archived plate bundle');
const content = refresh && JSON.parse(gunzipSync(Buffer.from(source, 'base64')));
const plates = refresh
  ? Object.fromEntries(content.rows.map((r) => [r.hash, r.plate]))
  : JSON.parse(read(args[0]));
const ledger = exitLedger(full);
assert.equal(Object.keys(plates).length, ledger.length);

function summary(r) {
  return { ...trip(r), ...goods(r), hits: r.totals.hits, hp: r.end.hp };
}
function evidence({ trip: r, prior }) {
  return {
    ...summary(r),
    duration: r.end.ms - r.start.ms,
    trace: trajectory(r, r.hash),
    marks: bookmarks(r, true),
    metres: r.space.metres,
    start: r.start.ms,
    prior: prior ? summary(prior) : null,
  };
}
function path(g, ticks, width, height) {
  const coords = Buffer.from(g.path, 'base64');
  assert.equal(coords.length, ticks * 4);
  assert(g.id && Number.isInteger(g.group) && g.group >= 0);
  for (let i = 0; i < coords.length; i += 4) {
    assert(coords.readUInt16LE(i) < width * 10 && coords.readUInt16LE(i + 2) < height * 10, g.id);
  }
}
function measure(plate, sight, before, map) {
  const ticks = plate.road.length;
  const data = before ? plate.before : plate.current;
  const list = sight === 'fog' ? data.front : data.wide;
  const gap = sight === 'fog' ? data.identified : data.reference;
  const prefix = (before ? 'rule2_' : '') + sight + '_';
  assert.equal(list.length, ticks);
  const seen = new Set();
  let start = 0,
    longest = { first: 0, length: 0 };
  for (const [i, visible] of list.entries()) {
    for (const j of visible) {
      assert(Number.isInteger(j) && j >= 0 && j < plate.current.guards.length);
      if (i + 1 < ticks) seen.add(j);
    }
    if (i + 1 === ticks) break;
    if (visible.length) start = i + 1;
    else if (i - start + 1 > longest.length) longest = { first: start, length: i - start + 1 };
  }
  assert.deepEqual(gap, longest);
  assert.equal(seen.size, +map[prefix + 'seen']);
  assert.equal(gap.length * 100, +map[prefix + 'gap_ms']);
  if (sight === 'fog' && !before) {
    assert.equal(list[0].length, +map.fog_initial_count);
    const first = list.slice(0, -1).findIndex((v) => v.length);
    assert.equal(first < 0 ? '' : String(first * 100), map.fog_first_ms);
  }
  return { seen: seen.size, first: gap.first, ticks: gap.length };
}
const rows = ledger.map(({ map, changed, group, id, runs, paired }) => {
  const p = plates[map.identity];
  assert(p, id);
  const { road, cols, rows, unit, current, before } = p;
  const width = cols * unit,
    height = rows * unit;
  assert.equal(Buffer.from(p.terrain, 'base64').length, cols * rows);
  assert.equal(road.length, 21 + Number(map.direct_walk_ms) / 100);
  assert.equal(current.guards.length, +map.patrols, id);
  assert.equal(current.guards.length, new Set(current.guards.map((g) => g.id)).size, id);
  for (const g of current.guards) path(g, road.length, width, height);
  assert(road.every(([x, y, a]) => x >= 0 && x < width && y >= 0 && y < height && Number.isFinite(a)));
  for (const [x, y] of road.slice(0, 21)) assert.deepEqual([x, y], [+map.spawn_x, +map.spawn_y]);
  assert.equal(p.targets.length, 3);
  assert.equal(!!before, changed);
  if (before) {
    for (const g of before.guards) {
      assert(current.guards.some((q) => q.id === g.id && q.group === g.group));
      path(g, road.length, width, height);
    }
    assert(before.guards.length > 0 && before.guards.length <= +map.changed_members);
  }
  const both = ['fog', 'reference'];
  const result = {
    world: map.world,
    seed: +map.seed,
    actual: +map.effective_seed,
    group,
    hash: map.identity,
    prior: map.rule2_identity,
    moved: changed ? map.changed_groups.split('+').map((n) => Number(n) + 1) : [],
    weather: map.weather,
    plate: p,
    metres: p.radii.map(riftMetres),
    now: both.map((s) => measure(p, s, false, map)),
    then: before ? both.map((s) => measure(p, s, true, map)) : null,
    trips: runs ? runs.map(evidence) : null,
    paired: paired ?? null,
  };
  if (runs)
    assert.deepEqual(
      runs.map((r) => r.trip.options.route),
      routes,
    );
  return result;
});
const book = JSON.parse(JSON.stringify({ rows, labels, routes }));
if (refresh) assert.deepEqual(book, content);
const blob = source || gzipSync(JSON.stringify(book), { level: 9 }).toString('base64');
const page = read('tools/map-workshop/exit-template.html')
  .replace('<!--CONTENT-->', () => blob)
  .replace('<!--READER-->', () => read('tools/map-workshop/exit-reader.mjs'));
assert(page.includes(blob));
if (verify) assert(old === page, 'The portable reader is out of date');
else writeFileSync(target, page);
console.log(
  '重污染搜撤图集 ·',
  rows.length,
  '张底图',
  rows.reduce((n, r) => n + r.plate.road.length - 1, 0),
  '次直达观察',
  rows.filter((r) => r.trips).length * 3,
  '趟实战，已核对天气、岗哨和物资结果。',
);
