import assert from 'node:assert/strict';
import {
  coreOnly,
  highSample,
  offered,
  remainingAtHigh,
  sameDecision,
  stats,
  survived,
  withdraw,
} from './metrics.mjs';

import { severeSeries } from './severe-series.mjs';

assert.equal(severeSeries(['--environment']), undefined);
assert.equal(severeSeries(['--first-independent']).archived, true);
assert.equal(severeSeries(['--environment', '--independent']).prefix, 'r16-independent');
assert.equal(severeSeries(['--replication']).replication, true);
assert.throws(() => severeSeries(['--replication', '--independent']));

// An unobserved cap or a lost trip is not an instantaneous cap or return.
assert.deepEqual(stats([null, NaN, undefined]), { count: 0, mid: null, p90: null });
assert.deepEqual(stats([1, 7, undefined, 6, null, 4]), { count: 4, mid: 5, p90: 7 });
const trip = { reason: 'extract', saved: true, returned: true, return: { ms: 500 }, end: { ms: 2600 } };
assert.equal(withdraw(trip), 2.1);
assert.equal(withdraw({ ...trip, reason: 'player_died' }), null);
assert.equal(survived({ ...trip, returned: false }), false);
const position = (ms, poll) => [ms, '位置', [0, 0, 100, poll]];
const jump = {
  pace: { firstFullMs: 1500 },
  events: [position(0, 74), position(1500, 100), position(2000, 83)],
};
assert.equal(highSample(jump), undefined);
assert.equal(remainingAtHigh(jump), null);
const high = { ...jump, events: [position(0, 75), ...jump.events.slice(1)] };
assert.equal(remainingAtHigh(high), 1.5);
assert.equal(remainingAtHigh({ ...high, pace: {} }), null);
assert.ok(coreOnly({ hit: [], contact: 0, noise: 90 }));
assert.ok(!coreOnly({ hit: [], contact: 0 }));
assert.ok(!coreOnly({ hit: ['one'], contact: 0, noise: 90 }));

// Do not pool opportunities across routes or pair a different haul.
const a = { kind: 'guard', form: 'single', ground: 80 },
  b = { ...a, form: 'pair' };
assert.ok(offered({ grade: 'low', choices: [a, a] }));
assert.ok(!offered({ grade: 'medium', choices: [a, a, a] }));
assert.ok(offered({ grade: 'medium', choices: [a, b, a] }));
assert.ok(!offered({ grade: 'severe', choices: [a, b, a] }));
assert.ok(offered({ grade: 'severe', choices: [a, a, a, { ...a, ground: 79 }] }));
const d = {
  wear: 56,
  hp: 79,
  load: 48,
  fuel: 1,
  assim: 0,
  hits: 4,
  kills: 1,
  searches: 1,
  calm: true,
  gain: ['coat'],
  at: [1, 1],
  poll: 39,
  ms: 9500,
};
const match = (patch) => sameDecision({ decision: d }, { decision: { ...d, ...patch } });
assert.ok(match({ ms: 9600, poll: 39.14, at: [4, 5] }));
for (const delta of [
  { wear: 55 },
  { at: [5, 5] },
  { gain: ['hat'] },
  { calm: false },
  { hp: 78 },
  { poll: 39.16 },
  { ms: 9601 },
  { hits: 3 },
  { load: 50 },
])
  assert.ok(!match(delta));

console.log('通过机会、收手配对、实付、满污和缺失样本检查');
