/** The field script starts after the game has already charged one frame. */
import assert from 'node:assert/strict';
import { checkSevereOpening } from './environment-record.mjs';

// Pairs from the same grade, relief equipment and weather profile.
// The measured sight range retains precision lost in the other columns.
const frames = [
  { ms: 20, poll: 15.01, forwardMetres: 8.48915546318364 },
  { ms: 42, poll: 15.02, forwardMetres: 8.488790595765298 },
];
for (const [i, start] of frames.entries()) {
  const check = (change) =>
    checkSevereOpening({ grade: 'severe', start: { ...start, assim: 0, ...change } }, 'frame ' + i);
  check({});
  const other = frames[1 - i];
  assert.throws(() => check({ poll: other.poll }), /pollution/);
  assert.throws(() => check({ ms: other.ms }), /pollution/);
  assert.throws(() => check({ forwardMetres: other.forwardMetres }), /sight/);
  assert.throws(() => check({ ms: 101 }), /first frame/);
}
console.log('Both first frames and eight inconsistent entry probes checked.');
