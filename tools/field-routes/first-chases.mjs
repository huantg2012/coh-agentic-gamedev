import { tripKey } from './metrics.mjs';

// '追上' is the observer's per-enemy transition to the chase state.
// Count a group once, even if it has partners or re-engages. A glimpse
// after the first pursuit cannot retroactively give the player warning.
export function firstChases(j) {
  const completed = new Map(j.choices.map((c) => [c.g, c.last]));
  const starts = new Map();
  for (const [ms, kind, detail] of j.events) {
    if (kind !== '追上') continue;
    const group = detail[1];
    if (!Number.isInteger(group) || group < 0 || !Number.isFinite(ms))
      throw Error('Invalid group pursuit event in ' + tripKey(j));
    if (starts.has(group)) continue;
    const prior = completed.get(group);
    starts.set(group, { group, ms, warningMs: prior < ms ? ms - prior : null });
  }
  return [...starts.values()];
}
