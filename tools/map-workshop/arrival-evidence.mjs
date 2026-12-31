/** Arrival estimates are computed in the same draft presented to the author.
 * Keep them separate from both deployment-time intervals and real trips. */
import assert from 'node:assert/strict';

// The CSV preserves microseconds. Use its precision when comparing a
// walk against the 2.4 second search interval in every consumer.
export const waitMs = (row) =>
  row.next_ms === '' ? null : Math.round((+row.next_ms - +row.arrival_ms) * 1000) / 1000;

export function needsAlternative(row) {
  const wait = waitMs(row);
  return wait === null || wait >= 2400;
}

// Validate both successful and unsuccessful searches for another
// position. A longer walk cannot extend the original 60 second horizon.
function verifyOption(row, attempt) {
  const msg = row.identity + ' ' + row.station;
  assert(attempt && attempt.identity === row.identity && attempt.station === row.station, msg);
  const parts = ['x', 'y', 'extra_units', 'arrival_ms', 'next_ms', 'exposed_ms', 'heard_ms', 'masked_ms'];
  if (attempt.next_ms === '') {
    assert(
      parts.every((name) => attempt[name] === ''),
      msg,
    );
    return null;
  }
  assert(
    parts.every((name) => attempt[name] !== '' && Number.isFinite(+attempt[name]) && +attempt[name] >= 0),
    msg,
  );
  const x = +attempt.x,
    y = +attempt.y;
  const extra = Math.hypot(x - row.x, y - row.y);
  assert(extra > 0 && extra <= 96 && Math.abs(extra - attempt.extra_units) < 0.001, msg);
  const arrival = +attempt.arrival_ms;
  assert(Math.abs(arrival - +row.arrival_ms - (extra * 1000) / 80) < 0.0011, msg);
  const start = +attempt.next_ms;
  assert(start % 100 === 0 && start >= arrival && start + 2400 <= +row.arrival_ms + 60000, msg);
  if (row.next_ms) assert(start < +row.next_ms, msg);
  const exposed = +attempt.exposed_ms;
  const heard = +attempt.heard_ms;
  const masked = +attempt.masked_ms;
  assert(exposed <= arrival && heard + masked <= arrival + 0.0011, msg);
  return { x, y, arrival, start, exposed, heard, masked };
}

export function stationEvidence(maps, rows, parity, key, options) {
  const id = (row) => key(row) + '/' + row.station;
  const attempts = new Map(options.map((row) => [id(row), row]));
  assert.equal(attempts.size, options.length);
  const records = new Map(maps.map((m) => [key(m), []]));
  const summaries = new Map();
  for (const row of rows) {
    const group = records.get(key(row));
    assert(group, 'Unknown map for search estimate ' + key(row));
    group.push(row);
  }
  for (const m of maps) {
    const k = key(m);
    const stations = records.get(k);
    const prior = parity.get(k);
    assert.equal(stations.length, +m.stations, k + ' wrong station count');
    const seen = new Set();
    const teams = new Set();
    let moved = 0,
      retimed = 0,
      noGap = 0,
      delayed = 0,
      longest;
    for (const row of stations) {
      const msg = k + ' ' + row.station;
      assert.equal(row.identity, m.identity, msg);
      assert(/^r100-(kindling|contaminant)-(contested|deep)-\d+$/.test(row.station), msg);
      assert(!seen.has(row.station), msg);
      seen.add(row.station);
      for (const col of ['initial_x', 'initial_y', 'x', 'y'])
        assert(row[col] !== '' && Number.isSafeInteger(+row[col]) && +row[col] >= 0, msg);
      for (const col of ['initial_start_ms', 'start_ms']) {
        const t = +row[col];
        assert(row[col] !== '' && t % 100 === 0 && t >= 0 && t + 2400 <= 60000, msg);
      }
      if (row.initial_x !== row.x || row.initial_y !== row.y) moved++;
      if (row.initial_start_ms !== row.start_ms) retimed++;
      if (row.turn_group !== '') {
        assert(/^\d+$/.test(row.turn_group) && +row.turn_group < +prior.teams, msg);
        teams.add(row.turn_group);
      }
      // The recorded revision uses the base walking speed of 80 world
      // units/s. Both distance and time are rounded to three decimals.
      const arrival = +row.arrival_ms;
      assert(arrival > 0 && Math.abs(arrival - (+row.walk_units * 1000) / 80) < 0.01, msg);
      const exposed = +row.exposed_ms,
        heard = +row.heard_ms,
        masked = +row.masked_ms;
      const forward = +row.forward_groups,
        ahead = +row.ahead_groups;
      for (const col of ['exposed_ms', 'heard_ms', 'masked_ms', 'forward_groups', 'ahead_groups'])
        assert(row[col] !== '' && Number.isFinite(+row[col]) && +row[col] >= 0, msg);
      assert(exposed <= arrival && heard + masked <= arrival + 0.001, msg);
      assert(
        Number.isInteger(ahead) && Number.isInteger(forward) && ahead <= forward && forward <= +prior.teams,
        msg,
      );
      const wait = waitMs(row);
      if (wait === null) noGap++;
      else {
        const next = +row.next_ms;
        assert(next % 100 === 0 && next >= arrival && next + 2400 <= arrival + 60000, msg);
        if (wait >= 2400) delayed++;
      }
      let nearby = null;
      if (needsAlternative(row)) {
        nearby = verifyOption(row, attempts.get(id(row)));
        attempts.delete(id(row));
      }
      if (!longest || (longest.wait !== null && (wait === null || wait > longest.wait)))
        longest = { station: row.station, wait, arrival, exposed, heard, masked, forward, ahead, nearby };
    }
    assert.equal(moved, +prior.changed_seat, k);
    assert.equal(retimed, +prior.changed_time, k);
    assert.equal(teams.size, +prior.turned_groups, k);
    assert(longest, k);
    summaries.set(k, { delayed, noGap, ...longest });
  }
  assert.equal(attempts.size, 0, 'Extra alternative or mismatched original station');
  return summaries;
}
