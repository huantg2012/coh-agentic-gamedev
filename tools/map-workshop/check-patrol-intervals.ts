import assert from 'node:assert/strict';
import { contactIntervals, intervalHint } from '@/dev/map-workshop/patrol-intervals';

const step = (elapsed: number, flags: number[], audible: number[] = []) => ({
  elapsed,
  flags: Uint8Array.from(flags),
  audible: Int8Array.from(audible),
});
// Groups 1 and 2. Seeing a guard is not the guard seeing the player.
// One member looking away does not end the other member's contact.
const sample = [
  step(0, [2, 1, 1, 0]),
  step(100, [0, 0, 1, 2], [0, 1, -1]),
  step(200, [0, 0, 1, 2], [0, 0, -1]),
  step(300, [1, 1, 0, 0], [0, 0, 1]),
  step(400, [2, 0, 2, 0]),
];
const groups = [0, 0, 1, undefined];
const short = contactIntervals(sample, groups);
assert.deepEqual([...short], [[1, { previous: 1, first: 3, others: [0], quietMs: 100 }]]);
assert.equal(intervalHint(short.get(1)), '间隔短');
assert.equal(intervalHint(short.get(0)), '');
// Consecutive samples and actual overlap are two different observations.
const backToBack = contactIntervals([sample[1]!, sample[3]!], groups).get(1);
assert.equal(backToBack?.quietMs, 0);
assert.equal(intervalHint(backToBack), '间隔短');
const together = contactIntervals([step(140, [2, 0, 2, 0], [0, 1, 0, 1])], [5, 5, 2, 0]);
assert.equal(together.size, 3);
assert.deepEqual(together.get(2), { previous: 0, first: 0, others: [0, 5], quietMs: 0 });
for (const interval of together.values()) assert.equal(intervalHint(interval), '范围重叠');
const boundary = contactIntervals([sample[0]!, step(10, [0, 0]), step(760, [0, 2])], [0, 1]).get(1);
assert.equal(boundary?.quietMs, 750);
assert.equal(intervalHint(boundary), '');
console.log('巡逻间隔已核对同组交接、同时暴露、相邻采样、天气掩声和 0.75 秒边界。');
