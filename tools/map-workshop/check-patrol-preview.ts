import assert from 'node:assert/strict';
import { previewPatrols, beforeContact, previewLabel, focusTick, recognitionMargin } from '@/dev/map-workshop/patrol-preview';
import { partialPatrol } from '@/dev/map-workshop/rehearsal';
import type { Journey, Rehearsal, Reading } from '@/dev/map-workshop/rehearsal';

for (const sign of [-1, 1]) {
  const a = Float32Array.of(100, 20, sign * (Math.PI - .2));
  const b = Float32Array.of(180, 60, sign * (-Math.PI + .2));
  const p = partialPatrol(a, b, .25);
  assert.deepEqual([...p.slice(0, 2)], [120, 30]);
  assert(Math.abs(p[2]! - sign * (Math.PI - .1)) < 1e-6);
  assert(a[0] === 100 && b[0] === 180);
}

const guards = [0, 0, 1, 2, 3, 4, 5].map((group, i) => ({
  name: 'guard ' + i,
  id: 'g' + i,
  watch: { group, formation: 'single' as const, duty: 'crossing' as const },
}));
const frames = Array.from({ length: 9 }, (_, i) => ({
  xyAngle: Float32Array.from(guards.flatMap((_, j) => [i * 8 + (j === 4 ? -109 : 138), 0, 0])),
}));
const book: Pick<Rehearsal, 'guards' | 'frames'> = { guards, frames };
const samples: Reading[] = frames.map(({ xyAngle }, i) => ({
  xyAngle,
  x: i * 8,
  y: 0,
  layer: 0,
  walked: i * 8,
  elapsed: i * 100,
  flags: Uint8Array.of(i < 2 ? 1 : 0, i >= 2 ? 1 : 0, i === 5 ? 3 : 1, i === 2 ? 0 : 1, 1, 0, 0),
  audible: Int8Array.of(0, i === 5 ? 1 : -1, i === 4 ? 1 : 0, 0, 0, 1, 0),
  shelter: undefined,
  stepRange: 1,
  heard: 0,
  masked: 0,
  sees: 0,
  exposed: 0,
}));
const run = (rows: Reading[]) => {
  const path: Journey = {
    samples: rows,
    duration: 800,
    exposedMs: 0,
    clearMs: 0,
    heardMs: 0,
    maskedMs: 0,
    seen: 0,
    observers: 0,
  };
  const list = previewPatrols(path, book);
  assert.equal(previewPatrols(path, book), list);
  assert.equal(list.length, 6);
  return (id: number) => list.find((p) => p.group === id)!;
};
const preview = run(samples);
assert.equal(preview(0).count, 2);
assert.equal(focusTick(preview(0)), 4); // two members in the same watch
assert(beforeContact(preview(0)));
assert.equal(preview(1).ready, 4);
assert.equal(preview(1).hearing, 4);
assert.equal(preview(1).sight, 5);
assert.match(recognitionMargin({ samples }, preview(0)), /先看清，0.1 秒/);
assert.match(recognitionMargin({ samples }, preview(1)), /同一次采样/);
assert.match(recognitionMargin({ samples }, preview(2)), /未进入/);
assert.match(recognitionMargin({ samples }, preview(4)), /没有完整观察/);
assert.equal(recognitionMargin({ samples }, preview(5)), '');
assert.match(recognitionMargin({ samples }, { ...preview(1), hearing: 0 }), /又过 0.4 秒/);
assert(!beforeContact(preview(1))); // heard on the same tick
assert.equal(preview(2).ready, 7); // occlusion resets continuous sight
assert.equal(previewLabel(preview(3)), '需转头');
assert.equal(previewLabel(preview(4)), '只进感知范围');
assert.equal(focusTick(preview(4)), 0);
assert.equal(previewLabel(preview(5)), '未遇见');
assert(!Number.isFinite(focusTick(preview(5))));
const paused = run(samples.map((s, i) => (i === 4 ? { ...s, stop: 'search' } : s)));
assert.equal(paused(0).ready, undefined);
console.log('巡逻组接替、同时听见、短暂遮挡、侧后方、停步翻找和空档已核对。');

// A marker ready at entry may be unreachable for several seconds.
// Quantize upward, never borrow clear time before the traveller arrives.
const { nextR100StationGap } = await import('@/generation/world-study/r100-patrol-windows');
const world = { sight: { cols: 20, rows: 20, tileSize: 8, version: 0, isOpaque: () => false } };
const point = { x: 52, y: 52 };
assert.equal(nextR100StationGap(world, [], point, 0), 0);
assert.equal(nextR100StationGap(world, [], point, 10200), 10200);
assert.equal(nextR100StationGap(world, [], point, 10200.001), 10300);
assert.equal(nextR100StationGap(world, [], point, 200.001, 2400), undefined);
assert.equal(nextR100StationGap(world, [], point, Infinity), undefined);
