/** node --import tsx tools/map-workshop/check-search-review.mjs
 * No map generation, browser or persistent state. */
import assert from 'node:assert/strict';
import {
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
const snapshot = JSON.stringify(f);
const closed = searchReviewPanel(f);
assert.match(closed, /成图后翻找复核 · 3 处/);
assert.doesNotMatch(closed, /data-search-row/);
const html = searchReviewPanel(f, { index: 0 });
assert.match(html, /未警戒/);
assert.match(html, /2.4 秒/);
assert.match(html, /不验证草案改动/);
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
console.log('翻找复核通过。已检查旧稿、按物资匹配的时间与站位、缺失记录、编辑隔离及平面定位。');
