/** node --import tsx tools/map-workshop/check-search-review.mjs
 * No map generation, browser or persistent state. */
import assert from 'node:assert/strict';
import { rehearseApproach } from '../../src/dev/map-workshop/rehearsal.ts';
import { guideOffset, offsetText, routeGuide, stationGuide } from '../../src/dev/map-workshop/route-guide.ts';
import { searchArrival } from '../../src/dev/map-workshop/search-arrival.ts';
import {
  approachRisk,
  canCompareSeat,
  updateArrival,
  collectSearchReview,
  drawSearchReview,
  searchReviewPanel,
} from '../../src/dev/map-workshop/search-review.ts';

const gap = (id, x, startMs = 0) => ({
  id,
  startMs,
  durationMs: 2400,
  seat: { x, y: 100 },
});
const original = [gap('b', 204, 4300), gap('c', 260), gap('a', 100)];
const final = [gap('a', 100), gap('c', 292), gap('b', 204, 8200)];
const map = (searchWindows, patrolWindows) => ({
  layout: {
    kindlingNodes: [
      { id: 'home', tier: 'safe', position: { x: 12, y: 100 } },
      { id: 'a', tier: 'contested', position: { x: 100, y: 100 } },
      { id: 'b', tier: 'deep', position: { x: 196, y: 100 } },
    ],
    contaminantNodes: [{ id: 'c', tier: 'deep', position: { x: 276, y: 100 } }],
  },
  metadata: { searchWindows },
  native: { diagnostics: { expedition: { patrolWindows } } },
});
function field(data) {
  return {
    record: { searchReview: collectSearchReview(data) },
    pins: [
      { kind: 'loot', id: 'c', x: 1000, y: 900 },
      { kind: 'fuel', id: 'a', x: 100, y: 100 },
      { kind: 'fuel', id: 'manual', x: 196, y: 100 },
    ],
  };
}
assert.equal(searchReviewPanel(field(map(undefined, original)), {}), '');
assert.equal(searchReviewPanel(field(map([], original)), {}), '');
const f = field(map(final, original));
const list = f.record.searchReview;
assert.deepEqual(list.map((r) => r.id), ['b', 'c', 'a']);
assert.deepEqual(list.map((r) => [r.timeChanged, r.moved]), [[true, false], [false, true], [false, false]]);
const adjusted = map(final, original);
adjusted.metadata.searchTurns = [{ node: 'a', group: 10 }];
const restored = searchReviewPanel(field(adjusted), {});
assert.match(restored, /已调整第 11 组的折返点/);
assert.equal(restored.match(/data-changed/g)?.length, 3);
const snapshot = JSON.stringify(f);
const closed = searchReviewPanel(f);
assert.match(closed, /成图后翻找复核 · 3 处/);
assert.doesNotMatch(closed, /data-search-row/);
const html = searchReviewPanel(f, { index: 0 });
assert.match(html, /未警戒/);
assert.match(html, /2.4 秒/);
assert.match(html, /来自底图/);
assert.match(html, /按草案/);
assert.match(html, /data-search-row="0" aria-pressed="true"/);
assert.equal(html.match(/data-changed/g)?.length, 2);
assert.match(html, /空档 8\.2–10\.6 秒/);
assert.match(html, /原空档 4\.3–6\.7 秒/);
assert.match(html, /站位 \(292, 100\)，原为 \(260, 100\)/);
assert.match(html, /草案中已移除/);
assert.match(html, /草案中已移位/);
assert.doesNotMatch(searchReviewPanel(field(map(final)), {}), /原空档|原为|data-changed/);
assert.match(searchReviewPanel(field(map(final.slice(1), original)), {}), /缺少成图后的复核记录/);

const arcs = [];
const labels = [];
const noop = () => {};
const g = {
  save: noop,
  restore: noop,
  stroke: noop,
  beginPath: noop,
  moveTo: noop,
  lineTo: noop,
  strokeText: noop,
  fillText: (text) => labels.push(text),
  arc: (x, y, r) => arcs.push([x, y, r]),
};
drawSearchReview(g, list[1], 2, 5, -6);
assert.deepEqual(arcs, [[557, 194, 12], [589, 194, 5]]);
assert.deepEqual(labels, ['底图 · 深处 · 污染物 1', '复核站位 · 0.0–2.4 秒']);
arcs.length = 0;
drawSearchReview(g, list[2], 0.5, 0, 0);
assert.deepEqual(arcs, [[50, 50, 12], [50, 50, 5]]);
assert.equal(JSON.stringify(f), snapshot);

// A real TileGrid, body sweep, unalerted patrol and ray test in a small
// room. The published station opens at 0.0 s, before our 3.2 s arrival.
const cols = 48, rows = 28, n = cols * rows;
const floor = () => ({
  tiles: { cols, rows, tileSize: 8, tiles: Array.from({ length: rows }, () => Array(cols).fill(1)) },
  surface: {
    cols, rows, unit: 8, decks: [],
    heights: new Float32Array(n), cover: new Float32Array(n), ceiling: new Float32Array(n),
    ramps: new Uint8Array(n), blocked: new Uint8Array(n),
  },
  accessible: () => true, issues: [], invalid: new Set(), floating: 0,
});
const spawn = { kind: 'spawn', id: 'spawn', x: 36, y: 100 };
const item = { kind: 'loot', id: 'c', x: 276, y: 100 };
const guard = { kind: 'patrol', id: 'extra', name: '巡逻', x: 292, y: 100, end: { x: 300, y: 100 } };
const scene = {
  unit: 8, cols, rows, sightScale: 1,
  pins: [spawn, item],
  collision: { supports: () => true, displacementFraction: () => 1 },
  record: {
    ...f.record,
    meta: {}, species: [{ name: guard.name, substrate: 'flesh' }],
    patrols: [{ type: 'infiltrator', id: 'source', form: {}, spawn: { col: 10, row: 12 },
      patrol: { mode: 'pingpong', waypoints: [{ col: 10, row: 12 }, { col: 12, row: 12 }] } }],
  },
};
const row = list[1], open = floor();
const result = searchArrival(scene, open, row);
assert.equal(searchArrival(scene, open, row), result);
const { points, ...clock } = result;
assert.deepEqual(clock, { length: 256, arrivalMs: 3200, startMs: 3200 });
const approach = rehearseApproach(scene, open, points);
assert.equal(rehearseApproach(scene, open, points), approach);
assert.equal(approach.baseline.duration, clock.arrivalMs);
assert.deepEqual(approachRisk(scene, open, result), {
  exposedMs: approach.baseline.exposedMs,
  heardMs: approach.baseline.heardMs,
});
assert.equal(approachRisk(scene, open, { reason: '不可达' }), undefined);
assert.equal(approach.baseline.samples.at(-1).walked, clock.length);
assert(approach.baseline.samples.every((p) => !p.stop && p.layer === 0 && !p.heard && !p.exposed));
const guide = stationGuide(row.name, approach.baseline);
assert.equal(guide.destination, 'station');
assert.equal(guide.label, '至' + row.name);
assert.equal(guide.marks[0].x, spawn.x);
assert.equal(guide.marks.at(-1).x, row.after.seat.x);
assert.equal(guide.length, result.length);
// Both the live overlay and the replay use offsetText. On the route at
// departure, the station is still 256 units away, beyond the loot pin.
const here = { x: spawn.x, y: spawn.y, layer: 0 };
const seat = { ...row.after.seat, layer: 0 };
const reading = offsetText(guide, here, guideOffset(guide, here));
assert.equal(reading, '距同层参照线 0.0 米\n站位 · 水平直线 13.2 米');
assert.equal(offsetText(guide, here), reading);
assert.equal(
  offsetText(guide, { ...seat, x: seat.x - 80, y: seat.y + 60 }),
  '距同层参照线 3.1 米\n站位 · 水平直线 5.2 米',
);
assert.match(offsetText(guide, { ...item, layer: 0 }), /站位 · 水平直线 0\.8 米/);
assert.equal(offsetText(guide, seat), '距同层参照线 0.0 米\n站位 · 水平直线 0.0 米');
assert.match(offsetText(guide, { ...seat, x: seat.x + 0.1 }), /水平直线 不足 0\.1 米/);
assert.equal(offsetText(guide, { ...seat, layer: 1 }), '参照线在下层\n下层站位 · 水平直线 0.0 米');
const exitGuide = routeGuide('main', 'ground', approach.baseline);
assert.equal(offsetText(exitGuide, here), '距同层参照线 0.0 米');
assert.match(searchReviewPanel(scene, { index: 1, arrival: result }), /预演到这里的路线/);
assert.match(searchReviewPanel(scene, { index: 1, arrival: result }), /抵达后首个空档 3.2–5.6 秒/);
assert.match(searchReviewPanel(scene, { index: 1, arrival: result }), /抵达时已有空档/);
assert.match(
  searchReviewPanel(scene, { index: 1, arrival: { ...result, arrivalMs: 3120 } }),
  /抵达后不到 0\.1 秒就有空档/,
);
assert.match(searchReviewPanel(scene, { index: 1, arrival: { ...result, startMs: 5300 } }), /距空档约 2\.1 秒/);
drawSearchReview(g, row, 1, 0, 0, result);
assert.match(labels.at(-1), /3.2–5.6 秒/);
const guarded = searchArrival({ ...scene, pins: [spawn, item, guard] }, floor(), row);
assert.equal(guarded.arrivalMs, result.arrivalMs);
assert.equal(guarded.startMs, undefined);
assert.match(searchReviewPanel(scene, { index: 1, arrival: guarded }), /60 秒内未找到/);
// "Nearby" is an optional endpoint, with a separate clock. Switching
// neither edits a field nor replaces the original deployment window.
assert(!canCompareSeat(result));
assert(canCompareSeat(guarded));
assert(!canCompareSeat({ ...result, startMs: 5599 }));
assert(canCompareSeat({ ...result, startMs: 5600 }));
assert.match(searchReviewPanel(scene, { index: 1, arrival: guarded }), /id="compare-seat"/);
assert.doesNotMatch(searchReviewPanel(f, { index: 1, arrival: guarded }), /id="compare-seat"/);
const proposal = { length: 264, arrivalMs: 3300, startMs: 3500, points: [...points, {x: 292, y:108}] };
const selection = { index: 1, compare: { original: guarded, nearby: proposal, chosen: 'nearby' } };
updateArrival(selection, guarded);
assert.equal(selection.arrival, proposal);
assert.match(searchReviewPanel(scene, selection), /附近站位 \(292, 108\)/);
assert.match(searchReviewPanel(scene, selection), /一分钟内无空档/);
selection.compare.risk = {
  original: { exposedMs: 1510, heardMs: 2030 },
  nearby: { exposedMs: 40, heardMs: 0 },
};
assert.match(searchReviewPanel(scene, selection), /沿途进入视野 1\.5 秒 · 脚步可闻 2\.0 秒/);
assert.match(searchReviewPanel(scene, selection), /沿途进入视野 不足 0\.1 秒 · 脚步可闻 0\.0 秒/);
arcs.length = 0;
drawSearchReview(g, row, 1, 0, 0, selection.arrival);
assert.deepEqual(arcs.slice(-2), [[292, 100, 4], [292, 108, 5]]);
assert.match(labels.at(-1), /附近站位 · 3\.5–5\.9 秒/);
selection.compare.chosen = 'original';
updateArrival(selection, guarded);
assert.equal(selection.arrival, guarded);
assert.match(searchReviewPanel(scene, selection), /data-seat="original" aria-pressed="true"/);
selection.approach = true;
updateArrival(selection, result);
assert.equal(selection.compare, undefined);
assert.equal(selection.approach, false);
assert.equal(selection.arrival, result);
assert.equal(JSON.stringify(f), snapshot);
const wall = floor();
for (let j = 0; j < 16; j++) wall.surface.blocked[j * cols + 19] = 1;
const longer = searchArrival(scene, wall, row);
assert(longer.length > result.length && longer.startMs >= longer.arrivalMs);
const around = rehearseApproach(scene, wall, longer.points);
assert(Math.abs(around.baseline.duration - longer.arrivalMs) < 1e-6);
assert.notEqual(around, approach);
assert(around.baseline.samples.some((p) => p.y > 128));
assert.equal(offsetText(stationGuide(row.name, around.baseline), here), reading);
const blocked = floor();
for (let j = 0; j < rows; j++) blocked.surface.ramps[j * cols + 22] = 1;
assert.match(searchArrival(scene, blocked, row).reason, /地面路线/);
assert.doesNotMatch(searchReviewPanel(scene, { index: 1, arrival: searchArrival(scene, blocked, row) }), /预演到这里/);
const hidden = floor();
hidden.surface.cover[12 * cols + 35] = 25;
assert.match(searchArrival(scene, hidden, row).reason, /看不到/);
const reason = (...pins) => searchArrival({ ...scene, pins: [spawn, ...pins] }, floor(), row).reason;
assert.match(reason(), /移除/);
assert.match(reason({ ...item, x: 100 }), /移出/);
assert.match(reason(item, { kind: 'exit', x: 308, y: 100 }), /撤离/);
assert.match(reason(item, { ...item, id: 'tie', x: 308 }), /另一份物资/);
assert.equal(reason(item, { ...item, kind: 'fuel', id: 'tie', x: 308 }), undefined);
assert.match(searchArrival(scene, { ...floor(), accessible: () => false }, row).reason, /无法抵达/);
assert.match(searchArrival({
  ...scene, pins: [spawn, item, guard], record: { ...scene.record, patrols: [] },
}, floor(), row).reason, /巡逻规则/);
console.log('翻找复核通过。已检查旧稿、编辑隔离、站位、地面路径、交互优先级和抵达后的巡逻空档。');
