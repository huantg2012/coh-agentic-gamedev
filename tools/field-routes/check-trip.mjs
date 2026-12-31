import assert from 'node:assert/strict';
import { discernible } from '../../src/systems/crystal/field-focus.ts';
import { loss, survived } from './metrics.mjs';

/** The same equipment, receipts and visibility checks apply to the fixed
 * nine groups, the independent set and the old-patrol weather control. */
export function checkTrip(j, id, unfinished = false) {
  assert.deepEqual(j.kit, [['crowbar', { version: 8, rank: 0, origin: 'relief' }]], id);
  assert(
    j.start.assim === 0 && Math.abs(j.start.poll - 15) < 0.1 && j.start.hp === 100 && j.start.wear === 60,
    id,
  );
  // The fixed crowbar routes have no healing. An enemy-only counter
  // would understate the cost of crossing polluted terrain to avoid a fight.
  assert.equal(loss(j), j.start.hp - j.end.hp, id);
  if (unfinished) assert(!j.saved && !j.returned && !j.settled, id);
  else assert.equal(j.settled, survived(j) ? j.end.fuel : 0, id);
  assert.equal(
    j.fights.reduce((n, f) => n + f.hits, 0),
    j.totals.hits,
    id,
  );
  assert.equal(new Set(j.choices.map((c) => c.g)).size, j.choices.length, id);
  // Visibility itself is tested in the browser. Recheck spacing, time and
  // angle in the retained samples instead of counting distinct enemies.
  for (const [i, c] of j.choices.entries()) {
    assert(discernible(c.minVisibility) && c.minVisibility <= 1, '雾中轮廓不可辨认 ' + id);
    assert(
      c.lead >= 400 && c.distance >= 0 && c.distance <= 205 && c.range <= 165 && Math.abs(c.bearing) <= 45,
      id,
    );
    const prev = j.choices[i - 1];
    // Coordinates recorded to the nearest world pixel.
    if (prev)
      assert(
        c.last - prev.last >= 1250 &&
          Math.hypot(prev.at[0] - c.atDecision[0], prev.at[1] - c.atDecision[1]) >= 111,
        id,
      );
  }
}
